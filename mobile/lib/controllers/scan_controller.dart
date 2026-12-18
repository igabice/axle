import 'dart:async';

import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../core/api/api_client.dart';
import '../core/routing/app_routes.dart';
import '../core/services/barcode_scanner_service.dart';
import '../data/models/axle_entry_args.dart';
import '../data/models/scanned_barcode.dart';
import 'sheet_controller.dart';

class ScanController extends GetxController {
  ScanController({SheetController? sheet, BarcodeScannerService? scanner})
    : _sheet = sheet ?? Get.find<SheetController>(),
      _scanner = scanner ?? BarcodeScannerService.instance;

  final SheetController _sheet;
  final BarcodeScannerService _scanner;

  final TextEditingController serialController = TextEditingController();
  final FocusNode focusNode = FocusNode();
  final RxBool busy = false.obs;
  final RxnString error = RxnString();
  final Rx<ScannedBarcode?> scannedBarcode = Rx<ScannedBarcode?>(null);

  @override
  void onClose() {
    serialController.dispose();
    focusNode.dispose();
    super.onClose();
  }

  Future<void> scan() async {
    final serial = serialController.text.trim();
    if (serial.isEmpty) {
      error.value = 'Enter or scan a serial number.';
      return;
    }

    busy.value = true;
    error.value = null;

    try {
      final result = await _sheet.scan(serial);
      serialController.clear();
      scannedBarcode.value = null;
      final args = AxleEntryArgs.fromScan(result);
      final saved = await Get.toNamed<dynamic>(
        AppRoute.axleEntry(fullCheck: result.due.isFullCheck),
        arguments: args,
      );
      if (saved == true) {
        Get.back(result: true);
      }
    } on ApiException catch (exception) {
      error.value = exception.message;
    } on NetworkException catch (exception) {
      error.value =
          '${exception.message} '
          'Scanning needs the server — readings already saved stay queued.';
    } finally {
      busy.value = false;
      focusNode.requestFocus();
    }
  }

  Future<void> scanWithCamera() async {
    error.value = null;
    try {
      final raw = await _scanner.scan();
      if (raw == null || raw.trim().isEmpty) return;
      final barcode = ScannedBarcode.parse(raw);
      scannedBarcode.value = barcode.isStructured ? barcode : null;
      serialController.text =
          ScannedBarcode.serialFrom(raw) ?? raw.trim().toUpperCase();
      focusNode.requestFocus();
    } on ScannerException catch (exception) {
      error.value = '${exception.message} Type the serial instead.';
    } catch (_) {
      error.value =
          'Could not open the camera scanner. Type the serial instead.';
    }
  }

  /// Hides the barcode card when the serial is edited by hand.
  void onSerialChanged(String value) {
    final barcode = scannedBarcode.value;
    if (barcode != null && value.trim() != (barcode.serial ?? '')) {
      scannedBarcode.value = null;
    }
  }
}
