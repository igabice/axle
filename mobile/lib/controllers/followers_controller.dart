import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../core/api/api_client.dart';
import '../data/models/axle_entry_args.dart';
import '../data/models/session.dart';
import 'sheet_controller.dart';

class FollowersController extends GetxController {
  FollowersController(this.args) : due = args.due {
    for (final characteristic in due.characteristics) {
      final readings = args.existingReadings.where(
        (reading) => reading.characteristicNo == characteristic.no,
      );
      if (readings.isNotEmpty) {
        passed[characteristic.no] = readings.every(
          (reading) => reading.passed != false,
        );
      }
    }
  }

  final AxleEntryArgs args;
  final DueSet due;
  final RxMap<int, bool> passed = <int, bool>{}.obs;
  final RxBool busy = false.obs;
  final RxnString error = RxnString();
  final Rxn<ReadingsResult> result = Rxn<ReadingsResult>();
  final RxSet<String> missingKeys = <String>{}.obs;
  late final TextEditingController commentController = TextEditingController(
    text: args.comment ?? '',
  );

  bool isPassed(int no) => passed[no] ?? true;

  void setPassed(int no, bool value) {
    passed[no] = value;
    missingKeys.removeWhere((key) => key.startsWith('$no|'));
  }

  bool isMissingCharacteristic(int no) =>
      missingKeys.any((key) => key.startsWith('$no|'));

  Future<void> decide(String verdict) async {
    busy.value = true;
    error.value = null;
    final checks = <Map<String, dynamic>>[
      for (final characteristic in due.characteristics)
        <String, dynamic>{
          'characteristicNo': characteristic.no,
          'passed': isPassed(characteristic.no),
        },
    ];

    try {
      final saved = await Get.find<SheetController>().recordReadings(
        unitId: args.unitId,
        due: due,
        checks: checks,
        verdict: verdict,
        comment: commentController.text.trim(),
      );
      result.value = saved;
      missingKeys.assignAll(saved.missing);
    } on ApiException catch (exception) {
      error.value = exception.message;
    } on NetworkException catch (exception) {
      error.value = exception.message;
    } finally {
      busy.value = false;
    }
  }

  @override
  void onClose() {
    commentController.dispose();
    super.onClose();
  }
}
