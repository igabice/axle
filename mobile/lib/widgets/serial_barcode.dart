import 'package:barcode_widget/barcode_widget.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/theme/app_theme.dart';

class SerialBarcode extends StatelessWidget {
  const SerialBarcode({
    super.key,
    required this.serial,
    this.height = 58,
    this.shareText,
    this.showCopy = true,
  });

  final String serial;
  final double height;
  final String? shareText;
  final bool showCopy;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 8),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: brandBorder),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(
                child: Text(
                  serial,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                    letterSpacing: 0.6,
                  ),
                ),
              ),
              if (showCopy)
                IconButton(
                  tooltip: 'Copy serial',
                  visualDensity: VisualDensity.compact,
                  icon: const Icon(Icons.copy, size: 18),
                  onPressed: () async {
                    await Clipboard.setData(ClipboardData(text: serial));
                    if (context.mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('Serial copied.')),
                      );
                    }
                  },
                ),
            ],
          ),
          const SizedBox(height: 4),
          BarcodeWidget(
            barcode: Barcode.code128(),
            data: serial,
            height: height,
            drawText: false,
            color: brandCharcoal,
            errorBuilder: (context, error) => SizedBox(
              height: height,
              child: Center(
                child: Text(
                  'No barcode for this serial',
                  style: theme.textTheme.bodySmall,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
