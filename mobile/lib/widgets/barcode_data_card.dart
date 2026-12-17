import 'package:flutter/material.dart';

import '../data/models/scanned_barcode.dart';
import 'section_card.dart';

/// Shows every field read from a scanned axle barcode.
class BarcodeDataCard extends StatelessWidget {
  const BarcodeDataCard({super.key, required this.barcode});

  final ScannedBarcode barcode;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final serial = barcode.serial;
    return SectionCard(
      title: 'Scanned barcode',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          if (serial != null) ...<Widget>[
            Text(
              'SERIAL',
              style: theme.textTheme.labelSmall?.copyWith(
                letterSpacing: 0.7,
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: 2),
            SelectableText(
              serial,
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w800,
              ),
            ),
            const SizedBox(height: 8),
            const Divider(),
            const SizedBox(height: 6),
          ],
          for (final field in barcode.fields)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 3),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  SizedBox(
                    width: 112,
                    child: Text(
                      field.tag,
                      style: theme.textTheme.labelSmall?.copyWith(
                        letterSpacing: 0.4,
                        fontWeight: FontWeight.w700,
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ),
                  Expanded(
                    child: SelectableText(
                      field.value.isEmpty ? '—' : field.value,
                      style: theme.textTheme.bodySmall?.copyWith(
                        fontWeight:
                            field.tag == 'COMPANYCODE' ||
                                field.tag == 'IDNUMBER'
                            ? FontWeight.w700
                            : null,
                        color: field.value.isEmpty
                            ? theme.colorScheme.onSurfaceVariant
                            : null,
                      ),
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
