import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../core/api/api_client.dart';
import '../core/services/barcode_scanner_service.dart';
import '../data/models/records.dart';
import '../data/models/scanned_barcode.dart';

class LookupController extends GetxController {
  LookupController({ApiClient? api, BarcodeScannerService? scanner})
    : _api = api ?? Get.find<ApiClient>(),
      _scanner = scanner ?? BarcodeScannerService.instance;

  final ApiClient _api;
  final BarcodeScannerService _scanner;

  final TextEditingController serialController = TextEditingController();
  final RxList<RecordHit> records = <RecordHit>[].obs;
  final RxBool busy = false.obs;
  final RxBool searched = false.obs;
  final RxString searchedSerial = RxString('');
  final RxnString error = RxnString();
  final Rx<ScannedBarcode?> scannedBarcode = Rx<ScannedBarcode?>(null);

  @override
  void onClose() {
    serialController.dispose();
    super.onClose();
  }

  Future<void> search([String? value]) async {
    final serial = (value ?? serialController.text).trim();
    if (serial.isEmpty) {
      error.value = 'Enter an axle serial.';
      return;
    }
    FocusScope.of(Get.context!).unfocus();
    busy.value = true;
    error.value = null;
    searched.value = true;
    searchedSerial.value = serial;
    try {
      final json = await _api.lookupRecords(serial);
      final raw = json['records'];
      records.assignAll(
        raw is List<dynamic>
            ? raw
                  .whereType<Map<String, dynamic>>()
                  .map(RecordHit.fromJson)
                  .toList(growable: false)
            : const <RecordHit>[],
      );
    } on ApiException catch (exception) {
      error.value = exception.message;
      records.clear();
    } on NetworkException catch (exception) {
      error.value = exception.message;
      records.clear();
    } finally {
      busy.value = false;
    }
  }

  Future<void> scanWithCamera() async {
    error.value = null;
    try {
      final raw = await _scanner.scan();
      if (raw == null || raw.trim().isEmpty) return;
      final barcode = ScannedBarcode.parse(raw);
      scannedBarcode.value = barcode.isStructured ? barcode : null;
      final serial = ScannedBarcode.serialFrom(raw) ?? raw.trim().toUpperCase();
      serialController.text = serial;
      await search(serial);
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
