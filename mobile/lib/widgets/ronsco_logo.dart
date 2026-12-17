import 'package:flutter/material.dart';

enum RonscoLogoVariant { dark, light }

/// The Ronsco wordmark. [dark] shows charcoal text for light backgrounds.
/// [light] shows white text for dark backgrounds and photos.
class RonscoLogo extends StatelessWidget {
  const RonscoLogo({
    super.key,
    this.height = 32,
    this.variant = RonscoLogoVariant.dark,
  });

  final double height;
  final RonscoLogoVariant variant;

  @override
  Widget build(BuildContext context) {
    final asset = variant == RonscoLogoVariant.light
        ? 'assets/branding/ronsco_logo_white.png'
        : 'assets/branding/ronsco_logo_dark.png';
    return Image.asset(
      asset,
      height: height,
      fit: BoxFit.contain,
      semanticLabel: 'Ronsco',
    );
  }
}
