class QueueRow {
  const QueueRow({
    required this.id,
    required this.sessionDate,
    required this.shift,
    required this.operatorInitial,
    required this.wheelsetSize,
    required this.status,
    required this.startedAt,
    required this.submittedAt,
    required this.signedAt,
    required this.templateKey,
    required this.documentNumber,
    required this.documentRevision,
    required this.unitCount,
    required this.rejectCount,
    required this.openedBy,
    required this.openedByName,
  });

  factory QueueRow.fromJson(Map<String, dynamic> json) {
    return QueueRow(
      id: _string(json['id']) ?? '',
      sessionDate: _string(json['session_date']) ?? '',
      shift: _string(json['shift']),
      operatorInitial: _string(json['operator_initial']),
      wheelsetSize: _string(json['wheelset_size']),
      status: _string(json['status']) ?? 'open',
      startedAt: _string(json['started_at']),
      submittedAt: _string(json['submitted_at']),
      signedAt: _string(json['signed_at']),
      templateKey: _string(json['template_key']) ?? '',
      documentNumber: _string(json['document_number']) ?? '',
      documentRevision: _string(json['document_revision']) ?? '',
      unitCount: _int(json['unit_count']) ?? 0,
      rejectCount: _int(json['reject_count']) ?? 0,
      openedBy: _string(json['opened_by']),
      openedByName: _string(json['opened_by_name']),
    );
  }

  final String id;
  final String sessionDate;
  final String? shift;
  final String? operatorInitial;
  final String? wheelsetSize;
  final String status;
  final String? startedAt;
  final String? submittedAt;
  final String? signedAt;
  final String templateKey;
  final String documentNumber;
  final String documentRevision;
  final int unitCount;
  final int rejectCount;
  final String? openedBy;
  final String? openedByName;

  bool get hasRejects => rejectCount > 0;
}

class SessionPage {
  const SessionPage({
    required this.sessions,
    required this.total,
    required this.limit,
    required this.offset,
  });

  factory SessionPage.fromJson(Map<String, dynamic> json) {
    return SessionPage(
      sessions: (json['sessions'] as List<dynamic>? ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(QueueRow.fromJson)
          .toList(growable: false),
      total: _int(json['total']) ?? 0,
      limit: _int(json['limit']) ?? 25,
      offset: _int(json['offset']) ?? 0,
    );
  }

  final List<QueueRow> sessions;
  final int total;
  final int limit;
  final int offset;
}

class ShiftSheet {
  const ShiftSheet({
    required this.id,
    required this.sessionDate,
    required this.shift,
    required this.status,
    required this.openedBy,
    required this.startedAt,
    required this.submittedAt,
    required this.signedAt,
  });

  factory ShiftSheet.fromJson(Map<String, dynamic> json) {
    return ShiftSheet(
      id: _string(json['id']) ?? '',
      sessionDate: _string(json['sessionDate']) ?? '',
      shift: _string(json['shift']),
      status: _string(json['status']) ?? 'open',
      openedBy: _string(json['openedBy']),
      startedAt: _string(json['startedAt']),
      submittedAt: _string(json['submittedAt']),
      signedAt: _string(json['signedAt']),
    );
  }

  /// Builds the summary from a records-list row, used for the caller's own
  /// open sheet reminder.
  factory ShiftSheet.fromRow(QueueRow row) {
    return ShiftSheet(
      id: row.id,
      sessionDate: row.sessionDate,
      shift: row.shift,
      status: row.status,
      openedBy: row.openedByName,
      startedAt: row.startedAt,
      submittedAt: row.submittedAt,
      signedAt: row.signedAt,
    );
  }

  final String id;
  final String sessionDate;
  final String? shift;
  final String status;
  final String? openedBy;
  final String? startedAt;
  final String? submittedAt;
  final String? signedAt;

  String get statusLabel {
    return switch (status) {
      'open' => 'open (not submitted)',
      'submitted' => 'awaiting review',
      'signed' => 'signed off',
      'void' => 'void',
      _ => status,
    };
  }
}

class RecordOwner {
  const RecordOwner({required this.id, required this.name});

  factory RecordOwner.fromJson(Map<String, dynamic> json) {
    return RecordOwner(
      id: _string(json['id']) ?? '',
      name: _string(json['name']) ?? '',
    );
  }

  final String id;
  final String name;
}

class RecordHit {
  const RecordHit({
    required this.sessionId,
    required this.sessionDate,
    required this.status,
    required this.wheelsetSize,
    required this.documentNumber,
    required this.documentRevision,
    required this.role,
    required this.verdict,
    required this.column,
    required this.position,
  });

  factory RecordHit.fromJson(Map<String, dynamic> json) {
    return RecordHit(
      sessionId: _string(json['sessionId']) ?? '',
      sessionDate: _string(json['sessionDate']) ?? '',
      status: _string(json['status']) ?? 'open',
      wheelsetSize: _string(json['wheelsetSize']),
      documentNumber: _string(json['documentNumber']) ?? '',
      documentRevision: _string(json['documentRevision']) ?? '',
      role: _string(json['role']) ?? 'follower',
      verdict: _string(json['verdict']),
      column: _int(json['column']) ?? 1,
      position: _int(json['position']) ?? 1,
    );
  }

  final String sessionId;
  final String sessionDate;
  final String status;
  final String? wheelsetSize;
  final String documentNumber;
  final String documentRevision;
  final String role;
  final String? verdict;
  final int column;
  final int position;

  bool get isFullCheck => role == 'full_check';
  bool get isRejected => verdict == 'rej';
}

String? _string(Object? value) => value is String ? value : null;

int? _int(Object? value) => value is num ? value.toInt() : null;
