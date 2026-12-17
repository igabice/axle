import 'package:flutter/material.dart';

import '../core/theme/app_theme.dart';
import 'ronsco_logo.dart';

/// Ronsco logo with the Axle Manager title. Used on the sign-in and About screens.
class BrandHeader extends StatelessWidget {
  const BrandHeader({
    super.key,
    required this.title,
    required this.subtitle,
    this.logoHeight = 34,
    this.trailing,
  });

  final String title;
  final String subtitle;
  final double logoHeight;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Row(
          children: <Widget>[
            Expanded(child: RonscoLogo(height: logoHeight)),
            ?trailing,
          ],
        ),
        const SizedBox(height: 14),
        Container(
          width: 48,
          height: 3,
          decoration: BoxDecoration(
            color: brandYellow,
            borderRadius: BorderRadius.circular(2),
          ),
        ),
        const SizedBox(height: 12),
        Text(
          title,
          style: theme.textTheme.headlineSmall?.copyWith(
            fontWeight: FontWeight.w800,
          ),
        ),
        Text(
          subtitle,
          style: theme.textTheme.bodySmall?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
      ],
    );
  }
}
