import 'package:flutter/material.dart';

import '../core/theme/app_theme.dart';

enum BannerTone { info, error, success, warning }

class AppBanner extends StatelessWidget {
  const AppBanner({
    super.key,
    required this.message,
    this.tone = BannerTone.info,
    this.margin = const EdgeInsets.only(bottom: 12),
  });

  final String message;
  final BannerTone tone;
  final EdgeInsetsGeometry margin;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final (Color background, Color foreground, IconData icon) = switch (tone) {
      BannerTone.error => (
        scheme.errorContainer,
        scheme.onErrorContainer,
        Icons.error_outline,
      ),
      BannerTone.success => (
        passColor.withValues(alpha: 0.1),
        passColor,
        Icons.check_circle_outline,
      ),
      BannerTone.warning => (
        brandInfoBackground,
        brandInfoText,
        Icons.warning_amber_rounded,
      ),
      BannerTone.info => (
        brandInfoBackground,
        brandInfoText,
        Icons.info_outline,
      ),
    };

    return Container(
      margin: margin,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: foreground.withValues(alpha: 0.25)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Icon(icon, color: foreground, size: 20),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              message,
              style: TextStyle(color: foreground, fontWeight: FontWeight.w500),
            ),
          ),
        ],
      ),
    );
  }
}
