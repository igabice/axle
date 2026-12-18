import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../controllers/auth_controller.dart';
import '../controllers/sheet_controller.dart';
import '../core/routing/app_routes.dart';

class AppBarActions extends StatelessWidget {
  const AppBarActions({super.key, this.showPending = true});

  final bool showPending;

  @override
  Widget build(BuildContext context) {
    final auth = Get.find<AuthController>();
    final hasSheet = Get.isRegistered<SheetController>();
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        if (showPending && hasSheet)
          Obx(() {
            final sheet = Get.find<SheetController>();
            final pending = sheet.pending.value;
            if (pending == 0) return const SizedBox.shrink();
            return Padding(
              padding: const EdgeInsets.only(right: 2),
              child: ActionChip(
                avatar: sheet.syncing.value
                    ? const SizedBox(
                        width: 14,
                        height: 14,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.cloud_off, size: 16),
                label: Text('$pending pending'),
                onPressed: sheet.syncing.value ? null : sheet.sync,
              ),
            );
          }),
        PopupMenuButton<String>(
          tooltip: 'Account',
          onSelected: (value) async {
            if (value == 'password') {
              Get.toNamed(AppRoute.changePassword);
            } else if (value == 'about') {
              Get.toNamed(AppRoute.about);
            } else if (value == 'invite') {
              Get.toNamed(AppRoute.invite);
            } else if (value == 'logout') {
              await auth.signOut();
            }
          },
          itemBuilder: (_) => <PopupMenuEntry<String>>[
            if (auth.user.value != null)
              PopupMenuItem<String>(
                enabled: false,
                child: Text(
                  '${auth.user.value!.name}\n${auth.user.value!.roleLabel}',
                ),
              ),
            const PopupMenuItem<String>(
              value: 'password',
              child: Text('Change password'),
            ),
            const PopupMenuItem<String>(
              value: 'about',
              child: Text('About Axle Manager'),
            ),
            const PopupMenuItem<String>(
              value: 'invite',
              child: Text('Accept invitation'),
            ),
            const PopupMenuDivider(),
            const PopupMenuItem<String>(
              value: 'logout',
              child: Text('Sign out'),
            ),
          ],
        ),
      ],
    );
  }
}
