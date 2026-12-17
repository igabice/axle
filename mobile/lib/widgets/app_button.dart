import 'package:flutter/material.dart';

import '../core/theme/app_theme.dart';

enum AppButtonStyle { filled, outlined, danger }

class AppButton extends StatelessWidget {
  const AppButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.busy = false,
    this.icon,
    this.style = AppButtonStyle.filled,
    this.color,
    this.busyLabel,
  });

  final String label;
  final VoidCallback? onPressed;
  final bool busy;
  final IconData? icon;
  final AppButtonStyle style;
  final Color? color;
  final String? busyLabel;

  @override
  Widget build(BuildContext context) {
    final spinner = SizedBox(
      height: 20,
      width: 20,
      child: CircularProgressIndicator(
        strokeWidth: 2,
        color: style == AppButtonStyle.filled ? brandCharcoal : null,
      ),
    );
    final text = Text(busy ? (busyLabel ?? label) : label);
    final child = icon == null
        ? (busy ? spinner : text)
        : Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: <Widget>[
              busy ? spinner : Icon(icon, size: 20),
              const SizedBox(width: 8),
              text,
            ],
          );

    if (style == AppButtonStyle.outlined) {
      return OutlinedButton(
        style: OutlinedButton.styleFrom(
          foregroundColor: color,
          side: color == null ? null : BorderSide(color: color!),
        ),
        onPressed: busy ? null : onPressed,
        child: child,
      );
    }
    if (style == AppButtonStyle.danger) {
      return OutlinedButton(
        style: OutlinedButton.styleFrom(
          foregroundColor: color ?? failColor,
          side: BorderSide(color: color ?? failColor),
        ),
        onPressed: busy ? null : onPressed,
        child: child,
      );
    }
    return FilledButton(
      style: color == null
          ? null
          : FilledButton.styleFrom(backgroundColor: color),
      onPressed: busy ? null : onPressed,
      child: child,
    );
  }
}
