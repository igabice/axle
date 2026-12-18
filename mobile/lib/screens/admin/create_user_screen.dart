import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../controllers/create_user_controller.dart';
import '../../core/routing/app_routes.dart';
import '../../core/utils/validators.dart';
import '../../widgets/app_banner.dart';
import '../../widgets/app_button.dart';
import '../../widgets/role_choices.dart';
import '../../widgets/section_card.dart';

class CreateUserScreen extends StatelessWidget {
  const CreateUserScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = Get.find<CreateUserController>();
    final theme = Theme.of(context);

    return Scaffold(
      appBar: AppBar(title: const Text('Create user')),
      body: SafeArea(
        child: Obx(() {
          final created = controller.created.value;
          final passwordText = controller.passwordController.text;
          final pinText = controller.pinController.text.trim();
          return ListView(
            padding: const EdgeInsets.all(16),
            children: <Widget>[
              if (created != null) ...<Widget>[
                AppBanner(
                  tone: BannerTone.success,
                  message: '${created.name} was created.',
                ),
                Row(
                  children: <Widget>[
                    Expanded(
                      child: OutlinedButton(
                        onPressed: () => Get.back(),
                        child: const Text('Back to users'),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: FilledButton(
                        onPressed: () =>
                            Get.offNamed(AppRoute.user, arguments: created.id),
                        child: const Text('View user'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
              ],
              Text(
                'Create an account directly. Set an email and password for office '
                'login, and a badge and PIN for floor login. An account can hold both.',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 12),
              SectionCard(
                title: 'Identity',
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: <Widget>[
                    TextField(
                      controller: controller.nameController,
                      textCapitalization: TextCapitalization.words,
                      decoration: const InputDecoration(labelText: 'Full name'),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: controller.badgeController,
                      textCapitalization: TextCapitalization.characters,
                      decoration: const InputDecoration(
                        labelText: 'Badge (floor login)',
                        helperText:
                            'Use the badge the operator types on the shop tablet.',
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: controller.emailController,
                      keyboardType: TextInputType.emailAddress,
                      autocorrect: false,
                      decoration: const InputDecoration(
                        labelText: 'Email (office login)',
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: controller.passwordController,
                      obscureText: true,
                      decoration: InputDecoration(
                        labelText: 'Password',
                        helperText: 'At least $passwordMinLength characters.',
                        errorText:
                            passwordText.isNotEmpty &&
                                passwordText.length < passwordMinLength
                            ? 'Use at least $passwordMinLength characters.'
                            : null,
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: controller.pinController,
                      obscureText: true,
                      keyboardType: TextInputType.number,
                      maxLength: 12,
                      decoration: InputDecoration(
                        labelText: 'Floor PIN',
                        helperText: '4 to 12 digits.',
                        errorText: pinText.isNotEmpty && !isValidPin(pinText)
                            ? 'Use 4 to 12 digits.'
                            : null,
                      ),
                    ),
                  ],
                ),
              ),
              SectionCard(
                title: 'Roles',
                child: controller.roles.isEmpty
                    ? const Text('Roles could not be loaded.')
                    : RoleChoices(
                        roles: controller.roles,
                        selected: controller.selectedRoles,
                        onToggle: controller.toggleRole,
                      ),
              ),
              if (controller.error.value != null)
                AppBanner(
                  message: controller.error.value!,
                  tone: BannerTone.error,
                ),
              AppButton(
                label: 'Create user',
                busyLabel: 'Creating…',
                busy: controller.busy.value,
                icon: Icons.person_add_alt_1,
                onPressed: controller.canCreate
                    ? () async {
                        final ok = await controller.submit();
                        if (ok && context.mounted) {
                          FocusScope.of(context).unfocus();
                        }
                      }
                    : null,
              ),
              const SizedBox(height: 8),
              Text(
                'Email and password must be set together, and badge and PIN must be set '
                'together. Fill at least one pair.',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ],
          );
        }),
      ),
    );
  }
}
