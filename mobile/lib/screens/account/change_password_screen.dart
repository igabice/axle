import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../controllers/change_password_controller.dart';
import '../../core/utils/validators.dart';
import '../../widgets/app_banner.dart';
import '../../widgets/app_button.dart';
import '../../widgets/section_card.dart';

class ChangePasswordScreen extends StatelessWidget {
  const ChangePasswordScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = Get.find<ChangePasswordController>();
    final theme = Theme.of(context);

    return Scaffold(
      appBar: AppBar(title: const Text('Change password')),
      body: SafeArea(
        child: Obx(() {
          final done = controller.done.value;
          return ListView(
            padding: const EdgeInsets.all(16),
            children: <Widget>[
              Text(
                'For office logins. Floor PINs are reset by a supervisor or quality user.',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 12),
              if (done) ...<Widget>[
                const AppBanner(
                  tone: BannerTone.success,
                  message:
                      'Password changed. Use the new password at your next sign-in.',
                ),
                AppButton(
                  label: 'Back to account',
                  style: AppButtonStyle.outlined,
                  onPressed: () => Get.back(),
                ),
                const SizedBox(height: 12),
              ],
              SectionCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: <Widget>[
                    TextField(
                      controller: controller.currentController,
                      obscureText: true,
                      decoration: const InputDecoration(
                        labelText: 'Current password',
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: controller.newController,
                      obscureText: true,
                      decoration: InputDecoration(
                        labelText: 'New password',
                        helperText: 'At least $passwordMinLength characters.',
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: controller.confirmController,
                      obscureText: true,
                      decoration: InputDecoration(
                        labelText: 'Confirm new password',
                        errorText: controller.fieldError.value,
                      ),
                      onSubmitted: (_) => controller.submit(),
                    ),
                    if (controller.error.value != null) ...<Widget>[
                      const SizedBox(height: 12),
                      AppBanner(
                        message: controller.error.value!,
                        tone: BannerTone.error,
                        margin: EdgeInsets.zero,
                      ),
                    ],
                    const SizedBox(height: 16),
                    AppButton(
                      label: 'Change password',
                      busyLabel: 'Saving…',
                      busy: controller.busy.value,
                      icon: Icons.lock_reset,
                      onPressed: controller.submit,
                    ),
                  ],
                ),
              ),
            ],
          );
        }),
      ),
    );
  }
}
