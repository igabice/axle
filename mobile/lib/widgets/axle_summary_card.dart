import 'package:flutter/material.dart';

import '../core/theme/app_theme.dart';
import '../data/models/axle_entry_args.dart';
import 'serial_barcode.dart';

class AxleSummaryCard extends StatelessWidget {
  const AxleSummaryCard({
    super.key,
    required this.args,
    required this.fullCheck,
  });

  final AxleEntryArgs args;
  final bool fullCheck;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final color = fullCheck ? fullCheckColor : brandGrey;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Row(
              children: <Widget>[
                Expanded(
                  child: Text(
                    args.editing ? 'Correct readings' : 'Record axle',
                    style: theme.textTheme.labelLarge?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 9,
                    vertical: 5,
                  ),
                  decoration: BoxDecoration(
                    color: color.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Text(
                    fullCheck ? 'FULL CHECK' : 'VERSO',
                    style: TextStyle(
                      color: color,
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                      letterSpacing: 0.5,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            SerialBarcode(serial: args.serial, height: 46, showCopy: false),
            const SizedBox(height: 8),
            Text(
              'Group ${args.column} · axle ${args.position} of 10',
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            if (args.previousRecords > 0) ...<Widget>[
              const SizedBox(height: 6),
              Text(
                'Seen before on ${args.previousRecords} earlier record(s).',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: brandInfoText,
                  fontWeight: FontWeight.w600,
                ),
              ),
              for (final sheet in args.previousSheets.take(3))
                Padding(
                  padding: const EdgeInsets.only(top: 2),
                  child: Text(
                    '• ${sheet.sessionDate} · ${sheet.shift ?? '—'} shift · ${sheet.status}'
                    '${sheet.openedBy == null ? '' : ' · opened by ${sheet.openedBy}'}',
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}
