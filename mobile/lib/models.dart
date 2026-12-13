/// Data shapes returned by the axle QA API.
///
/// These mirror api/src/routes/sessions.ts and api/src/templates/resolver.ts
/// exactly; the API is the authority for every field below.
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

  /// Printed under every field, because the operator should never have to
  /// remember a tolerance.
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

class UnitRecord {
  const UnitRecord({
    required this.id,
    required this.column,
    required this.position,
    required this.role,
    required this.serial,
    required this.verdict,
    required this.due,
    required this.readingCount,
  });

  factory UnitRecord.fromJson(Map<String, dynamic> json) {
    return UnitRecord(
      id: _string(json['id']) ?? '',
      column: _int(json['column']) ?? 1,
      position: _int(json['position']) ?? 1,
      role: _string(json['role']) ?? 'follower',
      serial: _string(json['serial']),
      verdict: _string(json['verdict']),
      due: json['due'] is Map<String, dynamic>
          ? DueSet.fromJson(_map(json['due']))
          : null,
      readingCount:
          (json['readings'] as List<dynamic>? ?? const <dynamic>[]).length,
    );
  }

  final String id;
  final int column;
  final int position;
  final String role;
  final String? serial;
  final String? verdict;
  final DueSet? due;
  final int readingCount;

  bool get isFullCheck => role == 'full_check';
}

class SessionHeader {
  const SessionHeader({
    required this.id,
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
  });

  factory SessionHeader.fromJson(Map<String, dynamic> json) {
    return SessionHeader(
      id: _string(json['id']) ?? '',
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
    );
  }

  final String id;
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

  bool get isOpen => status == 'open';
}

class SessionRecord {
  const SessionRecord({
    required this.header,
    required this.title,
    required this.units,
    required this.globalNotes,
  });

  factory SessionRecord.fromJson(Map<String, dynamic> json) {
    final template = _map(json['template']);
    return SessionRecord(
      header: SessionHeader.fromJson(_map(json['session'])),
      title: _string(template['title']) ?? 'Process control sheet',
      units: (json['units'] as List<dynamic>? ?? const <dynamic>[])
          .map((entry) => UnitRecord.fromJson(_map(entry)))
          .toList(growable: false),
      globalNotes: (template['globalNotes'] as List<dynamic>? ?? const <dynamic>[])
          .map((entry) => entry.toString())
          .toList(growable: false),
    );
  }

  final SessionHeader header;
  final String title;
  final List<UnitRecord> units;
  final List<String> globalNotes;

  int get axleCount => units.length;
  int get rejectCount => units.where((unit) => unit.verdict == 'rej').length;

  /// Column and position of the next free cell, or null when the sheet is full.
  ({int column, int position})? get nextSlot {
    if (units.length >= 30) return null;
    return (
      column: (units.length ~/ 10) + 1,
      position: (units.length % 10) + 1,
    );
  }

  UnitRecord? get openUnit {
    for (final unit in units) {
      if (unit.verdict == null) return unit;
    }
    return null;
  }
}

class ScanResult {
  const ScanResult({
    required this.unitId,
    required this.column,
    required this.position,
    required this.serial,
    required this.due,
    required this.previousRecords,
  });

  factory ScanResult.fromJson(Map<String, dynamic> json) {
    final unit = _map(json['unit']);
    return ScanResult(
      unitId: _string(unit['id']) ?? '',
      column: _int(unit['column']) ?? 1,
      position: _int(unit['position']) ?? 1,
      serial: _string(unit['serial']) ?? '',
      due: DueSet.fromJson(_map(json['due'])),
      previousRecords: _int(json['previousRecords']) ?? 0,
    );
  }

  final String unitId;
  final int column;
  final int position;
  final String serial;
  final DueSet due;
  final int previousRecords;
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

class AuthUser {
  const AuthUser({required this.id, required this.name, required this.roles});

  factory AuthUser.fromJson(Map<String, dynamic> json) {
    return AuthUser(
      id: _string(json['id']) ?? '',
      name: _string(json['name']) ?? '',
      roles: (json['roles'] as List<dynamic>? ?? const <dynamic>[])
          .map((entry) => entry.toString())
          .toList(growable: false),
    );
  }

  final String id;
  final String name;
  final List<String> roles;

  Map<String, dynamic> toJson() =>
      <String, dynamic>{'id': id, 'name': name, 'roles': roles};

  String get initials {
    final parts = name.split(RegExp(r'\s+')).where((part) => part.isNotEmpty);
    return parts.map((part) => part[0].toUpperCase()).take(3).join();
  }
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
