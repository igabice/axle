import 'session.dart';

/// Arguments for the full-check and follower entry screens.
///
/// A new scan and an existing unit (edited from the sheet) both use the same
/// two screens, so the route takes this shape.
class AxleEntryArgs {
  const AxleEntryArgs({
    required this.unitId,
    required this.serial,
    required this.column,
    required this.position,
    required this.due,
    required this.previousRecords,
    required this.previousSheets,
    required this.existingReadings,
    required this.editing,
    this.comment,
  });

  factory AxleEntryArgs.fromScan(ScanResult scan) {
    return AxleEntryArgs(
      unitId: scan.unitId,
      serial: scan.serial,
      column: scan.column,
      position: scan.position,
      due: scan.due,
      previousRecords: scan.previousRecords,
      previousSheets: scan.previousSheets,
      existingReadings: const <ReadingRecord>[],
      editing: false,
      comment: null,
    );
  }

  factory AxleEntryArgs.fromUnit(UnitRecord unit) {
    return AxleEntryArgs(
      unitId: unit.id,
      serial: unit.serial ?? '—',
      column: unit.column,
      position: unit.position,
      due: unit.due!,
      previousRecords: 0,
      previousSheets: const <ScanPreviousSheet>[],
      existingReadings: unit.readings,
      editing: true,
      comment: unit.comment,
    );
  }

  final String unitId;
  final String serial;
  final int column;
  final int position;
  final DueSet due;
  final int previousRecords;
  final List<ScanPreviousSheet> previousSheets;
  final List<ReadingRecord> existingReadings;
  final bool editing;
  final String? comment;
}
