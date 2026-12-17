class InsightTotals {
  const InsightTotals({
    required this.records,
    required this.axles,
    required this.rejects,
    required this.signed,
    this.voids = 0,
  });

  factory InsightTotals.fromJson(Map<String, dynamic> json) {
    return InsightTotals(
      records: _int(json['records']) ?? 0,
      axles: _int(json['axles']) ?? 0,
      rejects: _int(json['rejects']) ?? 0,
      signed: _int(json['signed']) ?? 0,
      voids: _int(json['voids']) ?? 0,
    );
  }

  final int records;
  final int axles;
  final int rejects;
  final int signed;
  final int voids;

  double? get rejectRate {
    if (axles == 0) return null;
    return double.parse(((rejects / axles) * 100).toStringAsFixed(1));
  }

  int get accepted => axles - rejects;
}

class InsightBucket {
  const InsightBucket({
    required this.key,
    required this.label,
    required this.previousKey,
    required this.current,
    required this.previous,
  });

  factory InsightBucket.fromJson(Map<String, dynamic> json) {
    return InsightBucket(
      key: _string(json['key']) ?? '',
      label: _string(json['label']) ?? '',
      previousKey: _string(json['previousKey']) ?? '',
      current: InsightTotals.fromJson(_map(json['current'])),
      previous: InsightTotals.fromJson(_map(json['previous'])),
    );
  }

  final String key;
  final String label;
  final String previousKey;
  final InsightTotals current;
  final InsightTotals previous;
}

class InsightOpenSheet {
  const InsightOpenSheet({
    required this.id,
    required this.sessionDate,
    required this.shift,
    required this.openedBy,
    required this.axles,
    required this.rejects,
    required this.undecided,
    required this.startedAt,
    required this.stale,
  });

  factory InsightOpenSheet.fromJson(Map<String, dynamic> json) {
    return InsightOpenSheet(
      id: _string(json['id']) ?? '',
      sessionDate: _string(json['sessionDate']) ?? '',
      shift: _string(json['shift']),
      openedBy: _string(json['openedBy']),
      axles: _int(json['axles']) ?? 0,
      rejects: _int(json['rejects']) ?? 0,
      undecided: _int(json['undecided']) ?? 0,
      startedAt: _string(json['startedAt']),
      stale: json['stale'] == true,
    );
  }

  final String id;
  final String sessionDate;
  final String? shift;
  final String? openedBy;
  final int axles;
  final int rejects;
  final int undecided;
  final String? startedAt;
  final bool stale;
}

class InsightsData {
  const InsightsData({
    required this.granularity,
    required this.today,
    required this.generatedAt,
    required this.windowCurrentFrom,
    required this.windowCurrentTo,
    required this.windowPreviousFrom,
    required this.windowPreviousTo,
    required this.totalsCurrent,
    required this.totalsPrevious,
    required this.buckets,
    required this.openTotal,
    required this.openLimit,
    required this.openStaleTotal,
    required this.openSheets,
  });

  factory InsightsData.fromJson(Map<String, dynamic> json) {
    final windows = _map(json['windows']);
    final currentWindow = _map(windows['current']);
    final previousWindow = _map(windows['previous']);
    final totals = _map(json['totals']);
    final open = _map(json['open']);
    return InsightsData(
      granularity: _string(json['granularity']) ?? 'day',
      today: _string(json['today']) ?? '',
      generatedAt: _string(json['generatedAt']) ?? '',
      windowCurrentFrom: _string(currentWindow['from']) ?? '',
      windowCurrentTo: _string(currentWindow['to']) ?? '',
      windowPreviousFrom: _string(previousWindow['from']) ?? '',
      windowPreviousTo: _string(previousWindow['to']) ?? '',
      totalsCurrent: InsightTotals.fromJson(_map(totals['current'])),
      totalsPrevious: InsightTotals.fromJson(_map(totals['previous'])),
      buckets: (json['buckets'] as List<dynamic>? ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(InsightBucket.fromJson)
          .toList(growable: false),
      openTotal: _int(open['total']) ?? 0,
      openLimit: _int(open['limit']) ?? 25,
      openStaleTotal: _int(open['staleTotal']) ?? 0,
      openSheets: (open['sheets'] as List<dynamic>? ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(InsightOpenSheet.fromJson)
          .toList(growable: false),
    );
  }

  final String granularity;
  final String today;
  final String generatedAt;
  final String windowCurrentFrom;
  final String windowCurrentTo;
  final String windowPreviousFrom;
  final String windowPreviousTo;
  final InsightTotals totalsCurrent;
  final InsightTotals totalsPrevious;
  final List<InsightBucket> buckets;
  final int openTotal;
  final int openLimit;
  final int openStaleTotal;
  final List<InsightOpenSheet> openSheets;

  String get noun => switch (granularity) {
    'week' => 'week',
    'month' => 'month',
    _ => 'day',
  };

  String get rangeLabel => switch (granularity) {
    'week' => 'Weekly',
    'month' => 'Monthly',
    _ => 'Daily',
  };
}

Map<String, dynamic> _map(Object? value) =>
    value is Map<String, dynamic> ? value : const <String, dynamic>{};

String? _string(Object? value) => value is String ? value : null;

int? _int(Object? value) => value is num ? value.toInt() : null;
