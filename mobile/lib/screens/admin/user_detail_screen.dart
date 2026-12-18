import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../controllers/user_detail_controller.dart';
import '../../core/routing/app_routes.dart';
import '../../core/utils/formatters.dart';
import '../../core/utils/validators.dart';
import '../../data/models/admin.dart';
import '../../widgets/app_banner.dart';
import '../../widgets/app_button.dart';
import '../../widgets/metric_tile.dart';
import '../../widgets/role_choices.dart';
import '../../widgets/section_card.dart';
import '../../widgets/status_pill.dart';

class UserDetailScreen extends StatelessWidget {
  const UserDetailScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = Get.find<UserDetailController>();
    final theme = Theme.of(context);

    return Scaffold(
      appBar: AppBar(
        title: Obx(() => Text(controller.detail.value?.user.name ?? 'User')),
      ),
      body: SafeArea(
        child: Obx(() {
          final detail = controller.detail.value;
          if (detail == null) {
            return ListView(
              padding: const EdgeInsets.all(16),
              children: <Widget>[
                if (controller.error.value != null)
                  AppBanner(
                    message: controller.error.value!,
                    tone: BannerTone.error,
                  ),
                if (!controller.loaded.value)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 32),
                    child: Center(child: CircularProgressIndicator()),
                  )
                else
                  AppButton(
                    label: 'Try again',
                    style: AppButtonStyle.outlined,
                    onPressed: controller.reload,
                  ),
              ],
            );
          }

          final user = detail.user;
          final busy = controller.busyField.value != null;
          return RefreshIndicator(
            onRefresh: controller.reload,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: <Widget>[
                if (controller.error.value != null)
                  AppBanner(
                    message: controller.error.value!,
                    tone: BannerTone.error,
                  ),
                SectionCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Row(
                        children: <Widget>[
                          CircleAvatar(
                            radius: 22,
                            child: Text(
                              user.name.isEmpty
                                  ? '?'
                                  : user.name[0].toUpperCase(),
                              style: const TextStyle(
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
                                Text(
                                  user.signInLabel,
                                  style: theme.textTheme.bodySmall?.copyWith(
                                    color: theme.colorScheme.onSurfaceVariant,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          StatusPill(
                            status: user.active ? 'active' : 'inactive',
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 16,
                        runSpacing: 6,
                        children: <Widget>[
                          for (final role in user.roles)
                            Chip(
                              label: Text(controller.roleLabel(role)),
                              visualDensity: VisualDensity.compact,
                            ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      Text(
                        'Created ${formatDateTime(user.createdAt)}'
                        '${user.lastLoginAt == null ? '' : ' · last login ${formatDateTime(user.lastLoginAt)}'}',
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                      const SizedBox(height: 8),
                      SwitchListTile(
                        contentPadding: EdgeInsets.zero,
                        value: user.active,
                        onChanged: busy
                            ? null
                            : (value) async {
                                final ok = await controller.setActive(value);
                                if (ok && context.mounted) {
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    SnackBar(
                                      content: Text(
                                        value
                                            ? 'Account enabled.'
                                            : 'Account disabled.',
                                      ),
                                    ),
                                  );
                                }
                              },
                        title: const Text('Account active'),
                        subtitle: const Text(
                          'Disabled accounts cannot sign in.',
                        ),
                      ),
                    ],
                  ),
                ),
                SectionCard(
                  title: 'Activity',
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Wrap(
                        spacing: 10,
                        runSpacing: 10,
                        children: <Widget>[
                          _Tile(
                            child: MetricTile(
                              label: 'RECORDS OPENED',
                              value: '${detail.activity.records}',
                            ),
                          ),
                          _Tile(
                            child: MetricTile(
                              label: 'AXLES',
                              value: '${detail.activity.axles}',
                            ),
                          ),
                          _Tile(
                            child: MetricTile(
                              label: 'REJECTS',
                              value: '${detail.activity.rejects}',
                            ),
                          ),
                          _Tile(
                            child: MetricTile(
                              label: 'SUBMITTED',
                              value: '${detail.activity.submitted}',
                            ),
                          ),
                          _Tile(
                            child: MetricTile(
                              label: 'OPEN',
                              value: '${detail.activity.open}',
                            ),
                          ),
                          _Tile(
                            child: MetricTile(
                              label: 'SIGNED',
                              value: '${detail.activity.signed}',
                            ),
                          ),
                          _Tile(
                            child: MetricTile(
                              label: 'SIGNATURES',
                              value: '${detail.activity.signatures}',
                            ),
                          ),
                          _Tile(
                            child: MetricTile(
                              label: 'VOIDS',
                              value: '${detail.activity.voids}',
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                SectionCard(
                  title: 'Manage account',
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: <Widget>[
                      _RolesEditor(controller: controller, user: user),
                      const Divider(height: 24),
                      _ActionRow(
                        label: 'Change name',
                        icon: Icons.badge_outlined,
                        enabled: !busy,
                        onTap: () => _changeName(context, controller, user),
                      ),
                      _ActionRow(
                        label: 'Set floor PIN',
                        icon: Icons.pin_outlined,
                        enabled: !busy,
                        onTap: () => _setPin(context, controller),
                      ),
                      _ActionRow(
                        label: 'Reset password',
                        icon: Icons.lock_reset,
                        enabled: !busy,
                        onTap: () => _resetPassword(context, controller),
                      ),
                    ],
                  ),
                ),
                SectionCard(
                  title:
                      'Records opened by this user (${detail.records.length})',
                  child: detail.records.isEmpty
                      ? Text(
                          'No records opened yet.',
                          style: theme.textTheme.bodySmall,
                        )
                      : Column(
                          children: <Widget>[
                            for (final row in detail.records.take(15))
                              ListTile(
                                dense: true,
                                contentPadding: EdgeInsets.zero,
                                title: Text(
                                  '${formatDate(row.sessionDate)} · ${row.shift ?? '—'} shift',
                                ),
                                subtitle: Text(
                                  '${row.documentNumber} rev ${row.documentRevision} · '
                                  '${row.unitCount} axles · ${row.rejectCount} rejects',
                                ),
                                trailing: StatusPill(
                                  status: row.status,
                                  compact: true,
                                ),
                                onTap: () => Get.toNamed(
                                  AppRoute.record,
                                  arguments: row.id,
                                ),
                              ),
                          ],
                        ),
                ),
                SectionCard(
                  title: 'Account activity (${detail.events.length})',
                  child: detail.events.isEmpty
                      ? Text(
                          'No account activity recorded.',
                          style: theme.textTheme.bodySmall,
                        )
                      : Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            for (final event in detail.events)
                              Padding(
                                padding: const EdgeInsets.only(bottom: 6),
                                child: Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: <Widget>[
                                    SizedBox(
                                      width: 130,
                                      child: Text(
                                        formatDateTime(event.occurredAt),
                                        style: theme.textTheme.bodySmall
                                            ?.copyWith(
                                              color: theme
                                                  .colorScheme
                                                  .onSurfaceVariant,
                                            ),
                                      ),
                                    ),
                                    Expanded(
                                      child: Text(
                                        '${humanise(event.action)}'
                                        '${event.actor == null ? '' : ' · ${event.actor}'}',
                                        style: theme.textTheme.bodySmall,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                          ],
                        ),
                ),
                const SizedBox(height: 20),
              ],
            ),
          );
        }),
      ),
    );
  }

  Future<void> _changeName(
    BuildContext context,
    UserDetailController controller,
    AdminUser user,
  ) async {
    final input = TextEditingController(text: user.name);
    final value = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Change name'),
        content: TextField(
          controller: input,
          autofocus: true,
          textCapitalization: TextCapitalization.words,
          decoration: const InputDecoration(labelText: 'Full name'),
        ),
        actions: <Widget>[
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, input.text.trim()),
            child: const Text('Save'),
          ),
        ],
      ),
    );
    input.dispose();
    if (value == null) return;
    if (value.isEmpty) {
      if (context.mounted) {
        _snack(context, 'Name is required.');
      }
      return;
    }
    final ok = await controller.saveName(value);
    if (context.mounted) {
      _snack(
        context,
        ok ? 'Name saved.' : (controller.error.value ?? 'Could not save.'),
      );
    }
  }

  Future<void> _setPin(
    BuildContext context,
    UserDetailController controller,
  ) async {
    final input = TextEditingController();
    String? validation;
    final pin = await showDialog<String>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setState) => AlertDialog(
          title: const Text('Set floor PIN'),
          content: TextField(
            controller: input,
            autofocus: true,
            obscureText: true,
            keyboardType: TextInputType.number,
            maxLength: 12,
            decoration: InputDecoration(
              labelText: 'New PIN',
              helperText: '4 to 12 digits.',
              errorText: validation,
            ),
          ),
          actions: <Widget>[
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () {
                if (!isValidPin(input.text.trim())) {
                  setState(() => validation = 'Use 4 to 12 digits.');
                  return;
                }
                Navigator.pop(context, input.text.trim());
              },
              child: const Text('Save PIN'),
            ),
          ],
        ),
      ),
    );
    input.dispose();
    if (pin == null) return;
    final ok = await controller.savePin(pin);
    if (context.mounted) {
      _snack(
        context,
        ok ? 'Floor PIN saved.' : (controller.error.value ?? 'Could not save.'),
      );
    }
  }

  Future<void> _resetPassword(
    BuildContext context,
    UserDetailController controller,
  ) async {
    final password = TextEditingController();
    final confirm = TextEditingController();
    String? validation;
    final value = await showDialog<String>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setState) => AlertDialog(
          title: const Text('Reset password'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              TextField(
                controller: password,
                autofocus: true,
                obscureText: true,
                decoration: InputDecoration(
                  labelText: 'New password',
                  helperText: 'At least $passwordMinLength characters.',
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: confirm,
                obscureText: true,
                decoration: InputDecoration(
                  labelText: 'Confirm password',
                  errorText: validation,
                ),
              ),
            ],
          ),
          actions: <Widget>[
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () {
                final problem = passwordError(password.text, confirm.text);
                if (problem != null) {
                  setState(() => validation = problem);
                  return;
                }
                Navigator.pop(context, password.text);
              },
              child: const Text('Save password'),
            ),
          ],
        ),
      ),
    );
    password.dispose();
    confirm.dispose();
    if (value == null) return;
    final ok = await controller.savePassword(value);
    if (context.mounted) {
      _snack(
        context,
        ok ? 'Password saved.' : (controller.error.value ?? 'Could not save.'),
      );
    }
  }

  void _snack(BuildContext context, String message) {
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }
}

class _Tile extends StatelessWidget {
  const _Tile({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: (MediaQuery.of(context).size.width - 62) / 2,
      child: child,
    );
  }
}

class _ActionRow extends StatelessWidget {
  const _ActionRow({
    required this.label,
    required this.icon,
    required this.enabled,
    required this.onTap,
  });

  final String label;
  final IconData icon;
  final bool enabled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return ListTile(
      dense: true,
      contentPadding: EdgeInsets.zero,
      leading: Icon(icon),
      title: Text(label),
      trailing: const Icon(Icons.chevron_right),
      enabled: enabled,
      onTap: enabled ? onTap : null,
    );
  }
}

class _RolesEditor extends StatefulWidget {
  const _RolesEditor({required this.controller, required this.user});

  final UserDetailController controller;
  final AdminUser user;

  @override
  State<_RolesEditor> createState() => _RolesEditorState();
}

class _RolesEditorState extends State<_RolesEditor> {
  late List<String> _selected;

  @override
  void initState() {
    super.initState();
    _selected = List<String>.from(widget.user.roles);
  }

  @override
  void didUpdateWidget(covariant _RolesEditor oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.user.id != widget.user.id ||
        oldWidget.user.roles.join(',') != widget.user.roles.join(',')) {
      _selected = List<String>.from(widget.user.roles);
    }
  }

  Future<void> _save() async {
    if (_selected.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Choose at least one role.')),
      );
      return;
    }
    final ok = await widget.controller.saveRoles(List<String>.from(_selected));
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          ok
              ? 'Roles saved.'
              : (widget.controller.error.value ?? 'Could not save.'),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final busy = widget.controller.busyField.value != null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Text('Roles', style: Theme.of(context).textTheme.labelLarge),
        const SizedBox(height: 6),
        RoleChoices(
          roles: widget.controller.catalogue,
          selected: _selected,
          disabled: busy,
          onToggle: (key) {
            setState(() {
              if (_selected.contains(key)) {
                _selected.remove(key);
              } else {
                _selected.add(key);
              }
            });
          },
        ),
        const SizedBox(height: 8),
        AppButton(
          label: 'Save roles',
          style: AppButtonStyle.outlined,
          busy: widget.controller.busyField.value == 'roles',
          onPressed: busy ? null : _save,
        ),
      ],
    );
  }
}
