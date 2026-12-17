import 'package:flutter/material.dart';

import '../core/theme/app_theme.dart';

class StatusPill extends StatelessWidget {
  const StatusPill({super.key, required this.status, this.compact = false});

  final String status;
  final bool compact;

  Color get _color => switch (status) {
    'open' => brandGrey,
    'submitted' => brandInfoText,
    'signed' => passColor,
    'void' => failColor,
    'acc' => passColor,
    'rej' => failColor,
    'active' => passColor,
    'inactive' => failColor,
    _ => brandGrey,
  };

  String get _label => switch (status) {
    'open' => 'OPEN',
    'submitted' => 'SUBMITTED',
    'signed' => 'SIGNED',
    'void' => 'VOID',
    'acc' => 'ACC',
    'rej' => 'REJ',
    'active' => 'ACTIVE',
    'inactive' => 'DISABLED',
    _ => status.toUpperCase(),
  };

  @override
  Widget build(BuildContext context) {
    final color = _color;
    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: compact ? 6 : 10,
        vertical: compact ? 2 : 5,
      ),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: color.withValues(alpha: 0.4)),
      ),
      child: Text(
        _label,
        style: TextStyle(
          color: color,
          fontWeight: FontWeight.w700,
          fontSize: compact ? 10 : 12,
          letterSpacing: 0.5,
        ),
      ),
    );
  }
}

class VerdictBadge extends StatelessWidget {
  const VerdictBadge({super.key, required this.verdict});

  final String? verdict;

  @override
  Widget build(BuildContext context) {
    if (verdict == null || verdict!.isEmpty) {
      return Text(
        '—',
        style: TextStyle(
          color: Theme.of(context).colorScheme.onSurfaceVariant,
          fontWeight: FontWeight.w600,
        ),
      );
    }
    final accepted = verdict == 'acc';
    final color = accepted ? passColor : failColor;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(5),
      ),
      child: Text(
        accepted ? 'ACC' : 'REJ',
        style: TextStyle(
          color: color,
          fontSize: 11,
          fontWeight: FontWeight.w800,
        ),
      ),
    );
  }
}
