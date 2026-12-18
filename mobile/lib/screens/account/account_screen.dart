import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../controllers/auth_controller.dart';
import '../../controllers/sheet_controller.dart';
import '../../core/routing/app_routes.dart';
import '../../core/services/share_service.dart';
import '../../core/utils/formatters.dart';
import '../../widgets/app_bar_actions.dart';
import '../../widgets/app_banner.dart';
import '../../widgets/app_button.dart';
import '../../widgets/open_sheet_fab.dart';
import '../../widgets/open_sheet_reminder.dart';
import '../../widgets/section_card.dart';

class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key});

  Future<void> _confirmSignOut(
    BuildContext context,
    AuthController auth,
  ) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Sign out?'),
        content: const Text(
          'An open sheet stays on the server. Unsent writes stay on this device '
          'until you sign in again.',
        ),
        actions: <Widget>[
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Sign out'),
          ),
        ],
      ),
    );
    if (confirmed == true) await auth.signOut();
  }

  @override
  Widget build(BuildContext context) {
    final auth = Get.find<AuthController>();
    final sheet = Get.find<SheetController>();
    final theme = Theme.of(context);
    final canOpenSheet = auth.canAny(const <String>[
      'sheets.open',
      'sheets.enter',
    ]);

    return Scaffold(
      floatingActionButton: canOpenSheet ? const OpenSheetFab() : null,
      appBar: AppBar(
        title: const Text('Account'),
        actions: const <Widget>[AppBarActions(showPending: false)],
      ),
      body: SafeArea(
        child: Obx(() {
          final user = auth.user.value;
          if (user == null) {
            return const Center(child: Text('Not signed in.'));
          }
          final pending = sheet.pending.value;
          return ListView(
            padding: const EdgeInsets.all(16),
            children: <Widget>[
              const OpenSheetReminder(),
              SectionCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Row(
                      children: <Widget>[
                        CircleAvatar(
                          radius: 26,
                          child: Text(
                            user.initials,
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Text(
                                user.name,
                                style: theme.textTheme.titleLarge,
                              ),
                              if (user.email != null)
                                Text(
                                  user.email!,
                                  style: theme.textTheme.bodySmall?.copyWith(
                                    color: theme.colorScheme.onSurfaceVariant,
                                  ),
                                ),
                              Text(
                                user.roleLabel,
                                style: theme.textTheme.bodySmall,
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              SectionCard(
                title: 'This login can',
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    if (user.permissions.isEmpty)
                      const Text('No permissions are assigned.')
                    else
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: <Widget>[
                          for (final permission in user.permissions)
                            Chip(
                              label: Text(
                                humanise(permission.replaceAll('.', ' ')),
                                style: const TextStyle(fontSize: 11),
                              ),
                              visualDensity: VisualDensity.compact,
                              materialTapTargetSize:
                                  MaterialTapTargetSize.shrinkWrap,
                            ),
                        ],
                      ),
                  ],
                ),
              ),
              SectionCard(
                title: 'Offline writes',
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      pending == 0
                          ? 'No writes are waiting to sync.'
                          : '$pending write(s) are waiting to sync.',
                      style: theme.textTheme.bodySmall,
                    ),
                    if (pending > 0) ...<Widget>[
                      const SizedBox(height: 8),
                      AppButton(
                        label: sheet.syncing.value ? 'Syncing…' : 'Sync now',
                        icon: Icons.sync,
                        style: AppButtonStyle.outlined,
                        busy: sheet.syncing.value,
                        onPressed: sheet.sync,
                      ),
                    ],
                    if (sheet.notice.value != null) ...<Widget>[
                      const SizedBox(height: 8),
                      AppBanner(
                        message: sheet.notice.value!,
                        tone: BannerTone.info,
                        margin: EdgeInsets.zero,
                      ),
                    ],
                    if (sheet.error.value != null) ...<Widget>[
                      const SizedBox(height: 8),
                      AppBanner(
                        message: sheet.error.value!,
                        tone: BannerTone.error,
                        margin: EdgeInsets.zero,
                      ),
                    ],
                  ],
                ),
              ),
              SectionCard(
                title: 'App',
                child: Column(
                  children: <Widget>[
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: const Icon(Icons.lock_outline),
                      title: const Text('Change password'),
                      subtitle: const Text('Office login password'),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => Get.toNamed(AppRoute.changePassword),
                    ),
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: const Icon(Icons.ios_share),
                      title: const Text('Share Axle Manager'),
                      subtitle: const Text('Tell a colleague about the app'),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => ShareService.instance.shareApp(),
                    ),
                    // ListTile(
                    //   contentPadding: EdgeInsets.zero,
                    //   leading: const Icon(Icons.mail_outline),
                    //   title: const Text('Accept an invitation'),
                    //   subtitle: const Text(
                    //     'Use an invitation link from a supervisor',
                    //   ),
                    //   trailing: const Icon(Icons.chevron_right),
                    //   onTap: () => Get.toNamed(AppRoute.invite),
                    // ),
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: const Icon(Icons.info_outline),
                      title: const Text('About Axle Manager'),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => Get.toNamed(AppRoute.about),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 4),
              AppButton(
                label: 'Sign out',
                icon: Icons.logout,
                style: AppButtonStyle.danger,
                onPressed: () => _confirmSignOut(context, auth),
              ),
            ],
          );
        }),
      ),
    );
  }
}
