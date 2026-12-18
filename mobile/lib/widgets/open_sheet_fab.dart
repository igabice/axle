import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../core/routing/app_routes.dart';
import '../core/theme/app_theme.dart';

/// Floating action button that opens the floor sheet screen.
class OpenSheetFab extends StatelessWidget {
  const OpenSheetFab({super.key});

  @override
  Widget build(BuildContext context) {
    return FloatingActionButton(
      // Each tab has its own Scaffold, so the button must not share a hero tag.
      heroTag: null,
      tooltip: 'Open sheet',
      backgroundColor: brandYellow,
      foregroundColor: brandCharcoal,
      onPressed: () => Get.toNamed(AppRoute.sheet),
      child: const Icon(Icons.qr_code_scanner),
    );
  }
}
