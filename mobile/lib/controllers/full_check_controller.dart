import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../core/api/api_client.dart';
import '../data/models/axle_entry_args.dart';
import '../data/models/session.dart';
import 'sheet_controller.dart';

String readingKey(int no, String measureId, String end, int index) =>
    '$no|$measureId|$end|$index';

class FullCheckController extends GetxController {
  FullCheckController(this.args) : due = args.due {
    _initFields();
  }

  final AxleEntryArgs args;
  final DueSet due;

  final Map<String, TextEditingController> controllers =
      <String, TextEditingController>{};
  final RxMap<String, String> values = <String, String>{}.obs;
  final RxMap<int, bool> attributes = <int, bool>{}.obs;
  final RxBool saving = false.obs;
  final RxnString error = RxnString();
  final Rxn<ReadingsResult> result = Rxn<ReadingsResult>();
  final RxSet<String> missingKeys = <String>{}.obs;
  late final TextEditingController commentController = TextEditingController(
    text: args.comment ?? '',
  );

  void _initFields() {
    for (final characteristic in due.characteristics) {
      if (!characteristic.isMeasurement) {
        final readings = args.existingReadings.where(
          (r) => r.characteristicNo == characteristic.no,
        );
        if (readings.isNotEmpty) {
          attributes[characteristic.no] = readings.every(
            (r) => r.passed != false,
          );
        }
        continue;
      }
      for (final measure in characteristic.measures) {
        final indexes = _indexes(measure);
        for (final end in characteristic.ends) {
          for (final index in indexes) {
            final key = readingKey(
              characteristic.no,
              measure.measureId,
              end,
              index,
            );
            final controller = TextEditingController();
            final existing = _findReading(
              characteristic.no,
              measure.measureId,
              end,
              index,
            );
            if (existing != null && existing.value != null) {
              controller.text = _seedText(measure, existing.value!);
              values[key] = controller.text;
            }
            controllers[key] = controller;
          }
        }
      }
    }
  }

  ReadingRecord? _findReading(int no, String measureId, String end, int index) {
    for (final reading in args.existingReadings) {
      if (reading.characteristicNo == no &&
          reading.measureId == measureId &&
          reading.endSide == end &&
          reading.readingIndex == index) {
        return reading;
      }
    }
    return null;
  }

  String _seedText(DueMeasure measure, double value) {
    final formatted = value.toStringAsFixed(measure.decimals);
    if (measure.prefix != null &&
        measure.prefix!.isNotEmpty &&
        formatted.startsWith(measure.prefix!)) {
      return formatted.substring(measure.prefix!.length);
    }
    return formatted;
  }

  List<int> _indexes(DueMeasure measure) {
    if (measure.readings.isEmpty) return const <int>[1];
    return List<int>.generate(measure.readings.length, (index) => index + 1);
  }

  double? parseValue(DueMeasure measure, String raw) {
    final text = raw.trim();
    if (text.isEmpty) return null;
    return double.tryParse('${measure.prefix ?? ''}$text');
  }

  double? parsedFor(String key, DueMeasure measure) {
    return parseValue(measure, values[key] ?? '');
  }

  void setValue(String key, String value) {
    values[key] = value;
    if (value.trim().isNotEmpty) missingKeys.remove(key);
  }

  void setAttribute(int no, bool value) {
    attributes[no] = value;
    missingKeys.removeWhere((key) => key.startsWith('$no|'));
  }

  bool isMissingCharacteristic(int no) =>
      missingKeys.any((key) => key.startsWith('$no|'));

  List<Map<String, dynamic>> buildReadings() {
    final readings = <Map<String, dynamic>>[];
    for (final characteristic in due.characteristics) {
      if (!characteristic.isMeasurement) continue;
      for (final measure in characteristic.measures) {
        for (final end in characteristic.ends) {
          for (final index in _indexes(measure)) {
            final key = readingKey(
              characteristic.no,
              measure.measureId,
              end,
              index,
            );
            final value = parseValue(measure, controllers[key]?.text ?? '');
            if (value == null) continue;
            readings.add(<String, dynamic>{
              'characteristicNo': characteristic.no,
              'measureId': measure.measureId,
              'endSide': end,
              'readingIndex': index,
              'value': value,
            });
          }
        }
      }
    }
    return readings;
  }

  List<Map<String, dynamic>> buildChecks() {
    final checks = <Map<String, dynamic>>[];
    for (final characteristic in due.characteristics) {
      if (characteristic.isMeasurement) continue;
      final passed = attributes[characteristic.no];
      if (passed == null) continue;
      checks.add(<String, dynamic>{
        'characteristicNo': characteristic.no,
        'passed': passed,
      });
    }
    return checks;
  }

  Future<void> save() async {
    final readings = buildReadings();
    final checks = buildChecks();
    if (readings.isEmpty && checks.isEmpty) {
      error.value = 'Record at least one value before saving.';
      return;
    }

    saving.value = true;
    error.value = null;
    try {
      final saved = await Get.find<SheetController>().recordReadings(
        unitId: args.unitId,
        due: due,
        readings: readings,
        checks: checks,
        comment: commentController.text.trim(),
      );
      result.value = saved;
      missingKeys.assignAll(saved.missing);
    } on ApiException catch (exception) {
      error.value = exception.message;
    } on NetworkException catch (exception) {
      error.value = exception.message;
    } finally {
      saving.value = false;
    }
  }

  void editAgain() {
    result.value = null;
  }

  @override
  void onClose() {
    for (final controller in controllers.values) {
      controller.dispose();
    }
    commentController.dispose();
    super.onClose();
  }
}
