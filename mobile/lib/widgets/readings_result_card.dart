import 'package:flutter/material.dart';

import '../core/theme/app_theme.dart';
import '../data/models/session.dart';

class ReadingsResultCard extends StatelessWidget {
  const ReadingsResultCard({
    super.key,
    required this.result,
    this.pending = 0,
    this.due,
  });

  final ReadingsResult result;
  final int pending;
  final DueSet? due;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final queued = result.queued;
    final accepted = result.verdict == 'acc';
    final color = queued ? brandInfoText : (accepted ? passColor : failColor);
    final title = queued
        ? 'Saved on this device'
        : accepted
        ? 'ACCEPTED — ACC'
        : 'REJECTED — REJ';

    return Card(
      color: color.withValues(alpha: 0.07),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(color: color.withValues(alpha: 0.5), width: 2),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(
              title,
              style: theme.textTheme.titleMedium?.copyWith(
                color: color,
                fontWeight: FontWeight.w800,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              queued
                  ? 'It will sync automatically. $pending write(s) pending.'
                  : '${result.saved} reading(s) stored. Server verdict: '
                        '${result.verdict?.toUpperCase() ?? '—'}.',
              style: theme.textTheme.bodySmall,
            ),
            if (result.missing.isNotEmpty && due != null) ...<Widget>[
              const SizedBox(height: 12),
              Text(
                'Still required:',
                style: theme.textTheme.labelLarge?.copyWith(
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 4),
              for (final key in result.missing)
                Padding(
                  padding: const EdgeInsets.only(bottom: 2),
                  child: Text(
                    '• ${describeMissing(key, due!)}',
                    style: theme.textTheme.bodySmall,
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}
