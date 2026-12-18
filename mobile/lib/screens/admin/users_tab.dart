import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import 'package:flutter/services.dart';
import 'package:get/get.dart';

import '../../controllers/users_controller.dart';
import '../../core/routing/app_routes.dart';
import '../../core/services/share_service.dart';
import '../../core/utils/formatters.dart';
import '../../data/models/admin.dart';
import '../../widgets/app_banner.dart';
import '../../widgets/app_button.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/open_sheet_reminder.dart';
import '../../widgets/role_choices.dart';
import '../../widgets/section_card.dart';
import '../../widgets/status_pill.dart';

class UsersTab extends StatelessWidget {
  const UsersTab({super.key});

  Future<void> _invite(BuildContext context, UsersController controller) async {
    final created = await showDialog<CreatedInvitation>(
      context: context,
      builder: (context) => _InviteDialog(controller: controller),
    );
    if (created == null || !context.mounted) return;
    await showDialog<void>(
      context: context,
      builder: (context) => _InviteCreatedDialog(created: created),
    );
  }

  Future<void> _revoke(
    BuildContext context,
    UsersController controller,
    Invitation invitation,
  ) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Revoke this invitation?'),
        content: Text(
          '${invitation.email} will no longer be able to use this invitation link.',
        ),
        actions: <Widget>[
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Revoke'),
          ),
        ],
      ),
    );
    if (confirmed == true) {
      await controller.revokeInvitation(invitation.id);
    }
  }

  @override
  Widget build(BuildContext context) {
    final controller = Get.find<UsersController>();
    final theme = Theme.of(context);

    return Obx(() {
      final users = controller.users;
      final invitations = controller.invitations;
      final email = controller.emailSettings.value;

      return RefreshIndicator(
        onRefresh: controller.reload,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: <Widget>[
            const OpenSheetReminder(),
            Row(
              children: <Widget>[
                Expanded(
                  child: AppButton(
                    label: 'Create user',
                    icon: Icons.person_add_alt_1,
                    onPressed: () async {
                      await Get.toNamed<dynamic>(AppRoute.createUser);
                      await controller.reload();
                    },
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: AppButton(
                    label: 'Invite user',
                    icon: Icons.mail_outline,
                    style: AppButtonStyle.outlined,
                    onPressed: () => _invite(context, controller),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            if (controller.error.value != null)
              AppBanner(
                message: controller.error.value!,
                tone: BannerTone.error,
              ),
            if (controller.notice.value != null)
              AppBanner(
                message: controller.notice.value!,
                tone: BannerTone.success,
              ),
            if (controller.loading.value && !controller.ready.value)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 24),
                child: Center(child: CircularProgressIndicator()),
              ),
            SectionCard(
              title: 'Users (${users.length})',
              child: users.isEmpty
                  ? Text('No users found.', style: theme.textTheme.bodySmall)
                  : Column(
                      children: <Widget>[
                        for (final user in users)
                          _UserRow(
                            user: user,
                            roleLabel: controller.roleLabel,
                            onTap: () async {
                              await Get.toNamed<dynamic>(
                                AppRoute.user,
                                arguments: user.id,
                              );
                              await controller.reload();
                            },
                          ),
                      ],
                    ),
            ),
            SectionCard(
              title: 'Invitations (${invitations.length})',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  if (email != null)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Text(
                        email.configured
                            ? 'Invitation email is sent through ${email.provider} from ${email.from}.'
                            : 'Email delivery is not configured (${email.provider}), so '
                                  'copy or share the invitation link by hand.',
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ),
                  if (invitations.isEmpty)
                    Text(
                      'No pending invitations.',
                      style: theme.textTheme.bodySmall,
                    )
                  else
                    for (final invitation in invitations)
                      Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: brandBorder),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Text(
                              invitation.name.isEmpty
                                  ? invitation.email
                                  : '${invitation.name} · ${invitation.email}',
                              style: theme.textTheme.bodyMedium?.copyWith(
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              'Roles: ${invitation.roles.map(controller.roleLabel).join(', ')}'
                              '${invitation.badge == null ? '' : ' · badge ${invitation.badge}'}',
                              style: theme.textTheme.bodySmall,
                            ),
                            Text(
                              'Expires ${formatDateTime(invitation.expiresAt)}'
                              '${invitation.invitedBy == null ? '' : ' · invited by ${invitation.invitedBy}'}',
                              style: theme.textTheme.bodySmall?.copyWith(
                                color: theme.colorScheme.onSurfaceVariant,
                              ),
                            ),
                            Align(
                              alignment: Alignment.centerRight,
                              child: TextButton.icon(
                                onPressed: () =>
                                    _revoke(context, controller, invitation),
                                icon: const Icon(Icons.link_off, size: 17),
                                label: const Text('Revoke'),
                              ),
                            ),
                          ],
                        ),
                      ),
                ],
              ),
            ),
            if (users.isEmpty && invitations.isEmpty && controller.ready.value)
              const EmptyState(
                title: 'No accounts yet',
                hint: 'Create a user or send an invitation to get started.',
                icon: Icons.group_outlined,
              ),
          ],
        ),
      );
    });
  }
}

class _UserRow extends StatelessWidget {
  const _UserRow({
    required this.user,
    required this.roleLabel,
    required this.onTap,
  });

  final AdminUser user;
  final String Function(String key) roleLabel;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            CircleAvatar(
              radius: 18,
              child: Text(
                user.name.isEmpty ? '?' : user.name[0].toUpperCase(),
                style: const TextStyle(fontWeight: FontWeight.w800),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      Expanded(
                        child: Text(
                          user.name,
                          style: theme.textTheme.bodyMedium?.copyWith(
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      StatusPill(
                        status: user.active ? 'active' : 'inactive',
                        compact: true,
                      ),
                    ],
                  ),
                  Text(
                    user.signInLabel,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    user.roles.map(roleLabel).join(' · '),
                    style: theme.textTheme.bodySmall,
                  ),
                  if (user.lastLoginAt != null)
                    Text(
                      'Last login ${formatDateTime(user.lastLoginAt)}',
                      style: theme.textTheme.labelSmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                ],
              ),
            ),
            const Icon(Icons.chevron_right),
          ],
        ),
      ),
    );
  }
}

class _InviteDialog extends StatefulWidget {
  const _InviteDialog({required this.controller});

  final UsersController controller;

  @override
  State<_InviteDialog> createState() => _InviteDialogState();
}

class _InviteDialogState extends State<_InviteDialog> {
  final TextEditingController _name = TextEditingController();
  final TextEditingController _email = TextEditingController();
  final TextEditingController _badge = TextEditingController();
  final List<String> _roles = <String>['operator'];
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _badge.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final name = _name.text.trim();
    final email = _email.text.trim();
    final badge = _badge.text.trim();
    if (name.isEmpty || email.isEmpty) {
      setState(() => _error = 'Name and email are required.');
      return;
    }
    if (!email.contains('@')) {
      setState(() => _error = 'Enter a valid email address.');
      return;
    }
    if (_roles.isEmpty) {
      setState(() => _error = 'Choose at least one role.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final created = await widget.controller.invite(
      name: name,
      email: email,
      badge: badge.isEmpty ? null : badge,
      selectedRoles: List<String>.from(_roles),
    );
    if (!mounted) return;
    if (created == null) {
      setState(() {
        _busy = false;
        _error =
            widget.controller.error.value ?? 'Could not create the invitation.';
      });
      return;
    }
    Navigator.pop(context, created);
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Invite a user'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            const Text(
              'They receive a link to set their own password. The link expires in 7 days.',
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _name,
              decoration: const InputDecoration(labelText: 'Full name'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _email,
              keyboardType: TextInputType.emailAddress,
              autocorrect: false,
              decoration: const InputDecoration(labelText: 'Email'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _badge,
              textCapitalization: TextCapitalization.characters,
              decoration: const InputDecoration(
                labelText: 'Badge (optional)',
                helperText: 'Lets them sign in on the floor with a PIN.',
              ),
            ),
            const SizedBox(height: 12),
            Text('Roles', style: Theme.of(context).textTheme.labelLarge),
            const SizedBox(height: 6),
            RoleChoices(
              roles: widget.controller.roles,
              selected: _roles,
              onToggle: (key) {
                setState(() {
                  if (_roles.contains(key)) {
                    _roles.remove(key);
                  } else {
                    _roles.add(key);
                  }
                });
              },
            ),
            if (_error != null) ...<Widget>[
              const SizedBox(height: 10),
              AppBanner(
                message: _error!,
                tone: BannerTone.error,
                margin: EdgeInsets.zero,
              ),
            ],
          ],
        ),
      ),
      actions: <Widget>[
        TextButton(
          onPressed: _busy ? null : () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: _busy ? null : _submit,
          child: Text(_busy ? 'Sending…' : 'Create invitation'),
        ),
      ],
    );
  }
}

class _InviteCreatedDialog extends StatelessWidget {
  const _InviteCreatedDialog({required this.created});

  final CreatedInvitation created;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final link = created.acceptUrl;
    final sent = created.email.status == 'sent';
    return AlertDialog(
      title: const Text('Invitation created'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Text(
              sent
                  ? 'The invitation was emailed to ${created.invitation.email}.'
                  : 'Email was not sent (${created.email.provider}). Share this link '
                        'with ${created.invitation.email} yourself.',
              style: theme.textTheme.bodyMedium,
            ),
            if (created.email.error != null) ...<Widget>[
              const SizedBox(height: 4),
              Text(
                created.email.error!,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.error,
                ),
              ),
            ],
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: brandLightGrey,
                borderRadius: BorderRadius.circular(8),
              ),
              child: SelectableText(link, style: theme.textTheme.bodySmall),
            ),
          ],
        ),
      ),
      actions: <Widget>[
        TextButton(
          onPressed: () async {
            await Clipboard.setData(ClipboardData(text: link));
            if (context.mounted) {
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Invitation link copied.')),
              );
            }
          },
          child: const Text('Copy link'),
        ),
        FilledButton.icon(
          onPressed: () => ShareService.instance.shareText(
            title: 'Axle Manager invitation',
            text:
                'You are invited to Axle Manager (${created.invitation.email}). '
                'Open this link to set your password: $link',
          ),
          icon: const Icon(Icons.ios_share, size: 18),
          label: const Text('Share link'),
        ),
      ],
    );
  }
}
