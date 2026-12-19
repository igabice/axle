/// Data shapes returned by the Axle Manager API for templates and sessions.
library;

double? _double(Object? value) => value is num ? value.toDouble() : null;

int? _int(Object? value) => value is num ? value.toInt() : null;

String? _string(Object? value) => value is String ? value : null;

Map<String, dynamic> _map(Object? value) =>
    value is Map<String, dynamic> ? value : const <String, dynamic>{};

class DueMeasure {
  const DueMeasure({
    required this.measureId,
    required this.lsl,
    required this.usl,
    required this.decimals,
    this.unit,
    this.prefix,
    this.digits,
    this.readings = const <String>[],
    this.note,
  });

  factory DueMeasure.fromJson(Map<String, dynamic> json) {
    return DueMeasure(
      measureId: _string(json['measureId']) ?? '',
      lsl: _double(json['lsl']),
      usl: _double(json['usl']),
      decimals: _int(json['decimals']) ?? 3,
      unit: _string(json['unit']),
      prefix: _string(json['prefix']),
      digits: _int(json['digits']),
      readings: (json['readings'] as List<dynamic>? ?? const <dynamic>[])
          .map((entry) => entry.toString())
          .toList(growable: false),
      note: _string(json['note']),
    );
  }

  final String measureId;
  final double? lsl;
  final double? usl;
  final int decimals;
  final String? unit;
  final String? prefix;
  final int? digits;
  final List<String> readings;
  final String? note;

  String get toleranceLabel {
    final suffix = unit == null || unit!.isEmpty ? '' : ' ${unit!}';
    if (lsl != null && usl != null) {
      return '${_fmt(lsl!)} – ${_fmt(usl!)}$suffix';
    }
    if (usl != null) return 'max ${_fmt(usl!)}$suffix';
    if (lsl != null) return 'min ${_fmt(lsl!)}$suffix';
    return '—';
  }

  /// A local hint only. The server re-derives the verdict from the limits it
  /// snapshots, so this may colour the field but never decides anything.
  bool? judgeHint(double value) {
    var passed = true;
    if (lsl != null && value < lsl!) passed = false;
    if (usl != null && value > usl!) passed = false;
    return passed;
  }

  String _fmt(double value) => value.toStringAsFixed(decimals);
}

class DueCharacteristic {
  const DueCharacteristic({
    required this.no,
    required this.id,
    required this.label,
    required this.type,
    required this.ends,
    required this.measures,
    this.instrument,
    this.expected,
    this.rule,
    this.frequency,
  });

  factory DueCharacteristic.fromJson(Map<String, dynamic> json) {
    return DueCharacteristic(
      no: _int(json['no']) ?? 0,
      id: _string(json['id']) ?? '',
      label: _string(json['label']) ?? '',
      type: _string(json['type']) ?? 'measure',
      ends: (json['ends'] as List<dynamic>? ?? const <dynamic>['ST', 'NST'])
          .map((entry) => entry.toString())
          .toList(growable: false),
      measures: (json['measures'] as List<dynamic>? ?? const <dynamic>[])
          .map((entry) => DueMeasure.fromJson(_map(entry)))
          .toList(growable: false),
      instrument: _string(json['instrument']),
      expected: _string(json['expected']),
      rule: _string(json['rule']),
      frequency: _string(json['frequency']),
    );
  }

  final int no;
  final String id;
  final String label;
  final String type;
  final List<String> ends;
  final List<DueMeasure> measures;
  final String? instrument;
  final String? expected;
  final String? rule;
  final String? frequency;

  bool get isMeasurement => type == 'measure';
}

class DueSet {
  const DueSet({
    required this.role,
    required this.column,
    required this.position,
    required this.verdictOnly,
    required this.characteristics,
    required this.notes,
  });

  factory DueSet.fromJson(Map<String, dynamic> json) {
    return DueSet(
      role: _string(json['role']) ?? 'full_check',
      column: _int(json['column']) ?? 1,
      position: _int(json['position']) ?? 1,
      verdictOnly: json['verdictOnly'] == true,
      characteristics:
          (json['characteristics'] as List<dynamic>? ?? const <dynamic>[])
              .map((entry) => DueCharacteristic.fromJson(_map(entry)))
              .toList(growable: false),
      notes: (json['notes'] as List<dynamic>? ?? const <dynamic>[])
          .map((entry) => entry.toString())
          .toList(growable: false),
    );
  }

  final String role;
  final int column;
  final int position;
  final bool verdictOnly;
  final List<DueCharacteristic> characteristics;
  final List<String> notes;

  bool get isFullCheck => role == 'full_check';
}

class ReadingLimits {
  const ReadingLimits({
    required this.lsl,
    required this.usl,
    required this.unit,
    required this.decimals,
    required this.policy,
  });

  factory ReadingLimits.fromJson(Map<String, dynamic> json) {
    return ReadingLimits(
      lsl: _double(json['lsl']),
      usl: _double(json['usl']),
      unit: _string(json['unit']),
      decimals: _int(json['decimals']) ?? 3,
      policy: _string(json['policy']),
    );
  }

  final double? lsl;
  final double? usl;
  final String? unit;
  final int decimals;
  final String? policy;

  String get toleranceLabel {
    final suffix = unit == null || unit!.isEmpty || unit == 'in'
        ? ''
        : ' ${unit!}';
    String fmt(double value) => value.toStringAsFixed(decimals);
    if (lsl != null && usl != null) return '${fmt(lsl!)} – ${fmt(usl!)}$suffix';
    if (usl != null) return 'max ${fmt(usl!)}$suffix';
    if (lsl != null) return 'min ${fmt(lsl!)}$suffix';
    return '—';
  }
}

class ReadingRecord {
  const ReadingRecord({
    required this.id,
    required this.characteristicNo,
    required this.measureId,
    required this.endSide,
    required this.readingIndex,
    required this.value,
    required this.textValue,
    required this.passed,
    required this.limits,
    required this.instrument,
    required this.enteredAt,
    required this.enteredAtDevice,
  });

  factory ReadingRecord.fromJson(Map<String, dynamic> json) {
    return ReadingRecord(
      id: _string(json['id']) ?? '',
      characteristicNo: _int(json['characteristicNo']) ?? 0,
      measureId: _string(json['measureId']) ?? '',
      endSide: _string(json['endSide']) ?? 'ST',
      readingIndex: _int(json['readingIndex']) ?? 1,
      value: _double(json['value']),
      textValue: _string(json['textValue']),
      passed: json['passed'] is bool ? json['passed'] as bool : null,
      limits: json['limits'] is Map<String, dynamic>
          ? ReadingLimits.fromJson(_map(json['limits']))
          : null,
      instrument: _string(json['instrument']),
      enteredAt: _string(json['enteredAt']),
      enteredAtDevice: _string(json['enteredAtDevice']),
    );
  }

  final String id;
  final int characteristicNo;
  final String measureId;
  final String endSide;
  final int readingIndex;
  final double? value;
  final String? textValue;
  final bool? passed;
  final ReadingLimits? limits;
  final String? instrument;
  final String? enteredAt;
  final String? enteredAtDevice;

  bool get failed => passed == false;
}

class UnitRecord {
  const UnitRecord({
    required this.id,
    required this.column,
    required this.position,
    required this.role,
    required this.serial,
    required this.verdict,
    required this.serialRecordedOn,
    required this.comment,
    required this.due,
    required this.readings,
  });

  factory UnitRecord.fromJson(Map<String, dynamic> json) {
    return UnitRecord(
      id: _string(json['id']) ?? '',
      column: _int(json['column']) ?? 1,
      position: _int(json['position']) ?? 1,
      role: _string(json['role']) ?? 'follower',
      serial: _string(json['serial']),
      verdict: _string(json['verdict']),
      serialRecordedOn: _string(json['serialRecordedOn']),
      comment: _string(json['comment']),
      due: json['due'] is Map<String, dynamic>
          ? DueSet.fromJson(_map(json['due']))
          : null,
      readings: (json['readings'] as List<dynamic>? ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(ReadingRecord.fromJson)
          .toList(growable: false),
    );
  }

  final String id;
  final int column;
  final int position;
  final String role;
  final String? serial;
  final String? verdict;
  final String? serialRecordedOn;
  final String? comment;
  final DueSet? due;
  final List<ReadingRecord> readings;

  bool get isFullCheck => role == 'full_check';
  int get readingCount => readings.length;
}

class SignatureRecord {
  const SignatureRecord({
    required this.id,
    required this.role,
    required this.signerName,
    required this.signedAt,
    required this.method,
    required this.meaning,
    required this.recordHash,
    required this.userId,
    this.comment,
  });

  factory SignatureRecord.fromJson(Map<String, dynamic> json) {
    return SignatureRecord(
      id: _string(json['id']) ?? '',
      role: _string(json['role']) ?? '',
      signerName:
          _string(json['signer_name']) ?? _string(json['signerName']) ?? '',
      signedAt: _string(json['signed_at']) ?? _string(json['signedAt']),
      method: _string(json['method']) ?? '',
      meaning: _string(json['meaning']) ?? '',
      comment: _string(json['comment']),
      recordHash: _string(json['record_hash']) ?? _string(json['recordHash']),
      userId: _string(json['user_id']) ?? _string(json['userId']),
    );
  }

  final String id;
  final String role;
  final String signerName;
  final String? signedAt;
  final String method;
  final String meaning;
  final String? comment;
  final String? recordHash;
  final String? userId;
}

class DocumentControl {
  const DocumentControl({
    required this.number,
    required this.reference,
    required this.revision,
    required this.pages,
    required this.controlNote,
  });

  factory DocumentControl.fromJson(Map<String, dynamic> json) {
    return DocumentControl(
      number: _string(json['number']) ?? '',
      reference: _string(json['reference']),
      revision: _string(json['revision']) ?? '',
      pages: _int(json['pages']) ?? 2,
      controlNote: _string(json['controlNote']),
    );
  }

  final String number;
  final String? reference;
  final String revision;
  final int pages;
  final String? controlNote;
}

class SamplingInfo {
  const SamplingInfo({
    required this.rule,
    required this.lotSize,
    required this.columns,
  });

  factory SamplingInfo.fromJson(Map<String, dynamic> json) {
    return SamplingInfo(
      rule: _string(json['rule']) ?? '',
      lotSize: _int(json['lotSize']) ?? 10,
      columns: _int(json['columns']) ?? 3,
    );
  }

  final String rule;
  final int lotSize;
  final int columns;
}

class TemplateSummary {
  const TemplateSummary({
    required this.key,
    required this.documentNumber,
    required this.revision,
    required this.title,
    required this.units,
    required this.document,
    required this.globalNotes,
    required this.sampling,
  });

  factory TemplateSummary.fromJson(Map<String, dynamic> json) {
    return TemplateSummary(
      key: _string(json['key']) ?? '',
      documentNumber: _string(json['documentNumber']) ?? '',
      revision: _string(json['revision']) ?? '',
      title: _string(json['title']) ?? 'Process control sheet',
      units: _string(json['units']) ?? '',
      document: DocumentControl.fromJson(_map(json['document'])),
      globalNotes: (json['globalNotes'] as List<dynamic>? ?? const <dynamic>[])
          .map((entry) => entry.toString())
          .toList(growable: false),
      sampling: SamplingInfo.fromJson(_map(json['sampling'])),
    );
  }

  final String key;
  final String documentNumber;
  final String revision;
  final String title;
  final String units;
  final DocumentControl document;
  final List<String> globalNotes;
  final SamplingInfo sampling;
}

class SessionHeader {
  const SessionHeader({
    required this.id,
    required this.templateId,
    required this.templateKey,
    required this.documentNumber,
    required this.documentRevision,
    required this.sessionDate,
    required this.shift,
    required this.wheelsetSize,
    required this.operatorInitial,
    required this.startup,
    required this.status,
    required this.clientUid,
    required this.startedAt,
    required this.submittedAt,
    required this.signedAt,
    required this.openedBy,
    required this.supersedesId,
    required this.recordHash,
  });

  factory SessionHeader.fromJson(Map<String, dynamic> json) {
    return SessionHeader(
      id: _string(json['id']) ?? '',
      templateId: _string(json['templateId']) ?? '',
      templateKey: _string(json['templateKey']) ?? '',
      documentNumber: _string(json['documentNumber']) ?? '',
      documentRevision: _string(json['documentRevision']) ?? '',
      sessionDate: _string(json['sessionDate']) ?? '',
      shift: _string(json['shift']),
      wheelsetSize: _string(json['wheelsetSize']),
      operatorInitial: _string(json['operatorInitial']),
      startup: json['startup'] == true,
      status: _string(json['status']) ?? 'open',
      clientUid: _string(json['clientUid']) ?? '',
      startedAt: _string(json['startedAt']),
      submittedAt: _string(json['submittedAt']),
      signedAt: _string(json['signedAt']),
      openedBy: _string(json['openedBy']),
      supersedesId: _string(json['supersedesId']),
      recordHash: _string(json['recordHash']),
    );
  }

  final String id;
  final String templateId;
  final String templateKey;
  final String documentNumber;
  final String documentRevision;
  final String sessionDate;
  final String? shift;
  final String? wheelsetSize;
  final String? operatorInitial;
  final bool startup;
  final String status;
  final String clientUid;
  final String? startedAt;
  final String? submittedAt;
  final String? signedAt;
  final String? openedBy;
  final String? supersedesId;
  final String? recordHash;

  bool get isOpen => status == 'open';

  String get wheelsetLabel {
    if (wheelsetSize == 'R') return 'R — Regular';
    if (wheelsetSize == 'OS') return 'OS — Oversize';
    return '—';
  }
}

class SessionRecord {
  const SessionRecord({
    required this.header,
    required this.template,
    required this.units,
    required this.signatures,
  });

  factory SessionRecord.fromJson(Map<String, dynamic> json) {
    final template = _map(json['template']);
    final session = _map(json['session']);
    final header = SessionHeader.fromJson(session);
    return SessionRecord(
      header: header,
      template: TemplateSummary.fromJson(<String, dynamic>{
        ...template,
        'key': template['key'] ?? header.templateKey,
        'documentNumber': template['documentNumber'] ?? header.documentNumber,
        'revision': template['revision'] ?? header.documentRevision,
      }),
      units: (json['units'] as List<dynamic>? ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(UnitRecord.fromJson)
          .toList(growable: false),
      signatures: (json['signatures'] as List<dynamic>? ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(SignatureRecord.fromJson)
          .toList(growable: false),
    );
  }

  final SessionHeader header;
  final TemplateSummary template;
  final List<UnitRecord> units;
  final List<SignatureRecord> signatures;

  List<String> get globalNotes => template.globalNotes;
  int get axleCount => units.length;
  int get rejectCount => units.where((unit) => unit.verdict == 'rej').length;
  int get undecidedCount => units.where((unit) => unit.verdict == null).length;
  int get totalSlots => template.sampling.columns * template.sampling.lotSize;

  /// Column and position of the next free cell, or null when the sheet is full.
  ({int column, int position})? get nextSlot {
    final lotSize = template.sampling.lotSize;
    final total = totalSlots;
    if (units.length >= total) return null;
    return (
      column: (units.length ~/ lotSize) + 1,
      position: (units.length % lotSize) + 1,
    );
  }

  UnitRecord? get openUnit {
    for (final unit in units) {
      if (unit.verdict == null) return unit;
    }
    return null;
  }
}

class ScanPreviousSheet {
  const ScanPreviousSheet({
    required this.unitId,
    required this.sessionId,
    required this.sessionDate,
    required this.shift,
    required this.status,
    required this.column,
    required this.position,
    required this.openedBy,
  });

  factory ScanPreviousSheet.fromJson(Map<String, dynamic> json) {
    return ScanPreviousSheet(
      unitId: _string(json['unitId']) ?? '',
      sessionId: _string(json['sessionId']) ?? '',
      sessionDate: _string(json['sessionDate']) ?? '',
      shift: _string(json['shift']),
      status: _string(json['status']) ?? '',
      column: _int(json['column']) ?? 1,
      position: _int(json['position']) ?? 1,
      openedBy: _string(json['openedBy']),
    );
  }

  final String unitId;
  final String sessionId;
  final String sessionDate;
  final String? shift;
  final String status;
  final int column;
  final int position;
  final String? openedBy;
}

class ScanResult {
  const ScanResult({
    required this.unitId,
    required this.column,
    required this.position,
    required this.role,
    required this.serial,
    required this.due,
    required this.previousRecords,
    required this.previousSheets,
  });

  factory ScanResult.fromJson(Map<String, dynamic> json) {
    final unit = _map(json['unit']);
    return ScanResult(
      unitId: _string(unit['id']) ?? '',
      column: _int(unit['column']) ?? 1,
      position: _int(unit['position']) ?? 1,
      role: _string(unit['role']) ?? 'full_check',
      serial: _string(unit['serial']) ?? '',
      due: DueSet.fromJson(_map(json['due'])),
      previousRecords: _int(json['previousRecords']) ?? 0,
      previousSheets:
          (json['previousSheets'] as List<dynamic>? ?? const <dynamic>[])
              .whereType<Map<String, dynamic>>()
              .map(ScanPreviousSheet.fromJson)
              .toList(growable: false),
    );
  }

  final String unitId;
  final int column;
  final int position;
  final String role;
  final String serial;
  final DueSet due;
  final int previousRecords;
  final List<ScanPreviousSheet> previousSheets;
}

class ReadingsResult {
  const ReadingsResult({
    required this.verdict,
    required this.saved,
    required this.missing,
    required this.queued,
  });

  factory ReadingsResult.fromJson(Map<String, dynamic> json) {
    return ReadingsResult(
      verdict: _string(json['verdict']),
      saved: _int(json['saved']) ?? 0,
      missing: (json['missing'] as List<dynamic>? ?? const <dynamic>[])
          .map((entry) => entry.toString())
          .toList(growable: false),
      queued: false,
    );
  }

  const ReadingsResult.queued()
    : verdict = null,
      saved = 0,
      missing = const <String>[],
      queued = true;

  final String? verdict;
  final int saved;
  final List<String> missing;
  final bool queued;

  bool get accepted => verdict == 'acc';
}

/// Turns "5|brg_journal_dia_rough|NST|1" from the API into something an
/// operator can act on.
String describeMissing(String key, DueSet due) {
  final parts = key.split('|');
  if (parts.length < 3) return key;
  final no = int.tryParse(parts[0]);
  final measureId = parts[1];
  final end = parts[2];
  DueCharacteristic? characteristic;
  for (final candidate in due.characteristics) {
    if (candidate.no == no) characteristic = candidate;
  }
  final label = characteristic?.label ?? 'Characteristic $no';
  final measure = measureLabel(measureId, characteristic);
  return '$label — $end${measure == null ? '' : ' — $measure'}';
}

String? measureLabel(String measureId, DueCharacteristic? characteristic) {
  const known = <String, String>{
    'overall_length_o': 'O dimension',
    'brg_journal_dia_rough': 'journal dia.',
    'dust_guard_seat_dia': 'seat dia.',
    'wheel_seat_dia': 'diameter',
    'wheel_seat_roundness': 'roundness',
    'taper_outboard': 'outboard',
    'taper_inboard': 'inboard',
    'surface_finish': 'finish',
    'u_dimension': 'U dimension',
  };
  final direct = known[measureId];
  if (direct != null) return direct;
  if (characteristic != null && characteristic.measures.length > 1) {
    return measureId;
  }
  return null;
}

String measureTitle(DueMeasure measure, int index) {
  if (measure.readings.isNotEmpty && index <= measure.readings.length) {
    final label = measure.readings[index - 1];
    return label[0].toUpperCase() + label.substring(1);
  }
  const known = <String, String>{
    'overall_length_o': 'O dimension',
    'brg_journal_dia_rough': 'Journal dia.',
    'dust_guard_seat_dia': 'Seat dia.',
    'wheel_seat_dia': 'Diameter',
    'wheel_seat_roundness': 'Roundness',
    'taper_outboard': 'Outboard',
    'taper_inboard': 'Inboard',
    'surface_finish': 'Finish',
    'u_dimension': 'U dimension',
  };
  return known[measure.measureId] ?? measure.measureId;
}
