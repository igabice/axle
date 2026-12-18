import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../controllers/sheet_controller.dart';
import '../core/routing/app_routes.dart';
import '../core/theme/app_theme.dart';
import '../core/utils/formatters.dart';

/// Reminder shown on every main tab while the signed-in user has an open sheet.
class OpenSheetReminder extends StatelessWidget {
  const OpenSheetReminder({super.key});

  @override
  Widget build(BuildContext context) {
    final sheet = Get.find<SheetController>();
    return Obx(() {
      final open = sheet.ownOpenSheet.value;
      if (open == null) return const SizedBox.shrink();
      final shift = open.shift == null ? '' : ', ${open.shift} shift';
      return Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: Material(
          color: brandInfoBackground,
          borderRadius: BorderRadius.circular(10),
          child: InkWell(
            borderRadius: BorderRadius.circular(10),
            onTap: () => Get.toNamed(AppRoute.record, arguments: open.id),
            child: Container(
              padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(10),
                border: Border.all(
                  color: brandInfoText.withValues(alpha: 0.25),
                ),
              ),
              child: Row(
                children: <Widget>[
                  const Icon(
                    Icons.info_outline,
                    color: brandInfoText,
                    size: 20,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'You have an open sheet · ${formatDate(open.sessionDate)}$shift',
                      style: const TextStyle(
                        color: brandInfoText,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  const SizedBox(width: 6),
                  const Text(
                    'Open',
                    style: TextStyle(
                      color: brandInfoText,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const Icon(
                    Icons.chevron_right,
                    color: brandInfoText,
                    size: 20,
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    });
  }
}
