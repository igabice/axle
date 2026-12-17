const List<String> _months = <String>[
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/// Formats a calendar day without shifting it across time zones.
String formatDate(String? value) {
  if (value == null || value.isEmpty) return '—';
  final match = RegExp(r'^(\d{4})-(\d{2})-(\d{2})').firstMatch(value);
  if (match != null) {
    final year = match.group(1)!;
    final month = int.parse(match.group(2)!);
    final day = match.group(3)!;
    if (month >= 1 && month <= 12) {
      return '$day ${_months[month - 1]} $year';
    }
  }
  final parsed = DateTime.tryParse(value);
  if (parsed == null) return value;
  final local = parsed.toLocal();
  return '${local.day.toString().padLeft(2, '0')} ${_months[local.month - 1]} ${local.year}';
}

String formatDateTime(String? value) {
  if (value == null || value.isEmpty) return '—';
  final parsed = DateTime.tryParse(value);
  if (parsed == null) return value;
  final local = parsed.toLocal();
  final hour = local.hour.toString().padLeft(2, '0');
  final minute = local.minute.toString().padLeft(2, '0');
  return '${local.day.toString().padLeft(2, '0')} ${_months[local.month - 1]} ${local.year}, $hour:$minute';
}

String verdictLabel(String? verdict) {
  if (verdict == 'acc') return 'ACC';
  if (verdict == 'rej') return 'REJ';
  return '—';
}

String formatNumber(num? value, [int decimals = 3]) {
  if (value == null) return '—';
  return value.toStringAsFixed(decimals);
}

String humanise(String value) {
  final spaced = value.replaceAll('_', ' ');
  if (spaced.isEmpty) return spaced;
  return spaced[0].toUpperCase() + spaced.substring(1);
}

const int staleOpenHours = 8;

bool isStaleOpen(String? startedAt) {
  if (startedAt == null) return false;
  final started = DateTime.tryParse(startedAt);
  if (started == null) return false;
  return DateTime.now().difference(started).inHours >= staleOpenHours;
}

String formatAge(String? startedAt) {
  if (startedAt == null) return '—';
  final started = DateTime.tryParse(startedAt);
  if (started == null) return '—';
  final minutes = DateTime.now()
      .difference(started)
      .inMinutes
      .clamp(0, 1000000);
  if (minutes < 60) return '$minutes min';
  final hours = minutes ~/ 60;
  if (hours < 48) return '$hours h';
  return '${hours ~/ 24} days';
}

String todayDateString([DateTime? now]) {
  final value = now ?? DateTime.now();
  final month = value.month.toString().padLeft(2, '0');
  final day = value.day.toString().padLeft(2, '0');
  return '${value.year}-$month-$day';
}

String percentChange(int current, int previous) {
  if (previous == 0) {
    return current == 0
        ? 'nothing in either period'
        : 'nothing in the previous period';
  }
  final percent = ((current - previous) / previous) * 100;
  final sign = percent >= 0 ? '+' : '';
  return '$sign${percent.toStringAsFixed(0)}% vs previous period';
}
