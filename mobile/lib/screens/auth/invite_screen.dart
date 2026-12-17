import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../controllers/invite_controller.dart';
import '../../core/utils/formatters.dart';
import '../../core/utils/validators.dart';
import '../../widgets/app_banner.dart';
import '../../widgets/app_button.dart';
import '../../widgets/section_card.dart';

class InviteScreen extends StatelessWidget {
  const InviteScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = Get.find<InviteController>();
    final theme = Theme.of(context);

    return Scaffold(
      appBar: AppBar(title: const Text('Accept invitation')),
      body: SafeArea(
        child: Obx(() {
          final preview = controller.preview.value;
          return ListView(
            padding: const EdgeInsets.all(16),
            children: <Widget>[
              Text(
                'Paste the invitation link or token from your email. You will set a '
                'password for office login.',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 12),
              if (controller.error.value != null)
                AppBanner(
                  message: controller.error.value!,
                  tone: BannerTone.error,
                ),
              SectionCard(
                title: 'Invitation',
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: <Widget>[
                    TextField(
                      controller: controller.tokenController,
                      autocorrect: false,
                      decoration: const InputDecoration(
                        labelText: 'Invitation link or token',
                      ),
                      onChanged: (_) {
                        if (controller.preview.value != null) {
                          controller.clearPreview();
                        }
                      },
                      onSubmitted: (_) => controller.checkToken(),
                    ),
                    const SizedBox(height: 10),
                    AppButton(
                      label: 'Check invitation',
                      busyLabel: 'Checking…',
                      busy: controller.checking.value,
                      style: AppButtonStyle.outlined,
                      icon: Icons.verified_outlined,
                      onPressed: controller.preview.value == null
                          ? controller.checkToken
                          : controller.clearPreview,
                    ),
                  ],
                ),
              ),
              if (preview != null) ...<Widget>[
                SectionCard(
                  title: 'You are invited',
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(preview.name, style: theme.textTheme.titleMedium),
                      Text(preview.email, style: theme.textTheme.bodySmall),
                      const SizedBox(height: 6),
                      Text(
                        'Roles: ${preview.roles.map(humanise).join(', ')}',
                        style: theme.textTheme.bodySmall,
                      ),
                      if (preview.expiresAt != null)
                        Text(
                          'Invitation expires ${formatDateTime(preview.expiresAt)}',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                    ],
                  ),
                ),
                SectionCard(
                  title: 'Set your password',
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: <Widget>[
                      TextField(
                        controller: controller.passwordController,
                        obscureText: true,
                        decoration: InputDecoration(
                          labelText: 'Password',
                          helperText: 'At least $passwordMinLength characters.',
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        controller: controller.confirmController,
                        obscureText: true,
                        decoration: InputDecoration(
                          labelText: 'Confirm password',
                          errorText: controller.fieldError.value,
                        ),
                        onSubmitted: (_) => _accept(controller),
                      ),
                      const SizedBox(height: 12),
                      AppButton(
                        label: 'Accept and sign in',
                        busyLabel: 'Creating account…',
                        busy: controller.accepting.value,
                        icon: Icons.check,
                        onPressed: () => _accept(controller),
                      ),
                    ],
                  ),
                ),
              ],
            ],
          );
        }),
      ),
    );
  }

  Future<void> _accept(InviteController controller) async {
    final ok = await controller.accept();
    if (ok) {
      Get.until((route) => route.isFirst);
    }
  }
}
