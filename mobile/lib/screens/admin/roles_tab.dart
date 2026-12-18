import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import 'package:get/get.dart';

import '../../controllers/roles_controller.dart';
import '../../data/models/admin.dart';
import '../../widgets/app_banner.dart';
import '../../widgets/app_button.dart';
import '../../widgets/open_sheet_reminder.dart';
import '../../widgets/role_choices.dart';
import '../../widgets/section_card.dart';

class RolesTab extends StatelessWidget {
  const RolesTab({super.key});

  Future<void> _edit(
    BuildContext context,
    RolesController controller,
    RoleEntry? role,
  ) async {
    final saved = await showDialog<bool>(
      context: context,
      builder: (context) =>
          _RoleEditorDialog(controller: controller, role: role),
    );
    if (saved == true && context.mounted) {
      // Controller notice and reload already ran.
    }
  }

  Future<void> _delete(
    BuildContext context,
    RolesController controller,
    RoleEntry role,
  ) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text('Delete ${role.label}?'),
        content: Text(
          role.members.isEmpty
              ? 'This role is not assigned to any user.'
              : 'This role is assigned to ${role.members.length} user(s). '
                    'Users who hold only this role may lose access.',
        ),
        actions: <Widget>[
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: failColor),
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Delete role'),
          ),
        ],
      ),
    );
    if (confirmed == true) await controller.deleteRole(role);
  }

  @override
  Widget build(BuildContext context) {
    final controller = Get.find<RolesController>();
    final theme = Theme.of(context);

    return Obx(() {
      return RefreshIndicator(
        onRefresh: controller.reload,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: <Widget>[
            const OpenSheetReminder(),
            Text(
              'Roles bundle permissions. A change applies on the next request from '
              'each signed-in user.',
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
            if (controller.notice.value != null)
              AppBanner(
                message: controller.notice.value!,
                tone: BannerTone.success,
              ),
            AppButton(
              label: 'New role',
              icon: Icons.add,
              onPressed: controller.busy.value
                  ? null
                  : () => _edit(context, controller, null),
            ),
            const SizedBox(height: 12),
            if (!controller.ready.value)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 24),
                child: Center(child: CircularProgressIndicator()),
              ),
            for (final role in controller.roles)
              SectionCard(
                title: role.label,
                trailing: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 7,
                    vertical: 3,
                  ),
                  decoration: BoxDecoration(
                    color: brandLightGrey,
                    borderRadius: BorderRadius.circular(5),
                  ),
                  child: Text(
                    role.isSystem ? 'Built-in' : 'Custom',
                    style: theme.textTheme.labelSmall?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      role.key,
                      style: theme.textTheme.labelSmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                    if (role.summary.isNotEmpty) ...<Widget>[
                      const SizedBox(height: 3),
                      Text(role.summary, style: theme.textTheme.bodySmall),
                    ],
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: <Widget>[
                        for (final permission in role.permissions)
                          Chip(
                            label: Text(
                              controller.permissionLabel(permission),
                              style: const TextStyle(fontSize: 11),
                            ),
                            visualDensity: VisualDensity.compact,
                            materialTapTargetSize:
                                MaterialTapTargetSize.shrinkWrap,
                          ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(
                      role.members.isEmpty
                          ? 'No members'
                          : '${role.members.length} member(s): '
                                '${role.members.map((member) => member.name).join(', ')}',
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: <Widget>[
                        OutlinedButton.icon(
                          onPressed: controller.busy.value
                              ? null
                              : () => _edit(context, controller, role),
                          icon: const Icon(Icons.edit_outlined, size: 17),
                          label: const Text('Edit'),
                        ),
                        if (!role.isSystem) ...<Widget>[
                          const SizedBox(width: 8),
                          OutlinedButton.icon(
                            onPressed: controller.busy.value
                                ? null
                                : () => _delete(context, controller, role),
                            style: OutlinedButton.styleFrom(
                              foregroundColor: failColor,
                            ),
                            icon: const Icon(Icons.delete_outline, size: 17),
                            label: const Text('Delete'),
                          ),
                        ],
                      ],
                    ),
                  ],
                ),
              ),
            if (controller.permissions.isNotEmpty)
              SectionCard(
                title: 'Permission catalogue',
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    for (final permission in controller.permissions)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Text(
                              '${permission.label} · ${permission.group}',
                              style: theme.textTheme.bodySmall?.copyWith(
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            Text(
                              permission.key,
                              style: theme.textTheme.labelSmall?.copyWith(
                                color: theme.colorScheme.onSurfaceVariant,
                              ),
                            ),
                            if (permission.description.isNotEmpty)
                              Text(
                                permission.description,
                                style: theme.textTheme.bodySmall,
                              ),
                            Text(
                              permission.roles.isEmpty
                                  ? 'No role has this permission.'
                                  : 'Roles: ${permission.roles.map(controller.roleLabel).join(', ')}',
                              style: theme.textTheme.labelSmall?.copyWith(
                                color: theme.colorScheme.onSurfaceVariant,
                              ),
                            ),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
          ],
        ),
      );
    });
  }
}

class _RoleEditorDialog extends StatefulWidget {
  const _RoleEditorDialog({required this.controller, required this.role});

  final RolesController controller;
  final RoleEntry? role;

  @override
  State<_RoleEditorDialog> createState() => _RoleEditorDialogState();
}

class _RoleEditorDialogState extends State<_RoleEditorDialog> {
  late final TextEditingController _label;
  late final TextEditingController _summary;
  late final TextEditingController _key;
  late final List<String> _permissions;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final role = widget.role;
    _label = TextEditingController(text: role?.label ?? '');
    _summary = TextEditingController(text: role?.summary ?? '');
    _key = TextEditingController(text: role?.key ?? '');
    _permissions = List<String>.from(role?.permissions ?? const <String>[]);
  }

  @override
  void dispose() {
    _label.dispose();
    _summary.dispose();
    _key.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final label = _label.text.trim();
    final summary = _summary.text.trim();
    if (label.isEmpty) {
      setState(() => _error = 'Role name is required.');
      return;
    }
    if (_permissions.isEmpty) {
      setState(() => _error = 'Choose at least one permission.');
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    final String? problem;
    if (widget.role == null) {
      problem = await widget.controller.createRole(
        label: label,
        summary: summary,
        key: _key.text.trim().isEmpty ? null : _key.text.trim(),
        selectedPermissions: List<String>.from(_permissions),
      );
    } else {
      problem = await widget.controller.updateRole(
        widget.role!.key,
        label: label,
        summary: summary,
        selectedPermissions: List<String>.from(_permissions),
      );
    }
    if (!mounted) return;
    if (problem != null) {
      setState(() {
        _saving = false;
        _error = problem;
      });
      return;
    }
    Navigator.pop(context, true);
  }

  @override
  Widget build(BuildContext context) {
    final isNew = widget.role == null;
    return AlertDialog(
      title: Text(isNew ? 'New role' : 'Edit ${widget.role!.label}'),
      content: SizedBox(
        width: 520,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              TextField(
                controller: _label,
                decoration: const InputDecoration(labelText: 'Role name'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _summary,
                maxLines: 2,
                decoration: const InputDecoration(
                  labelText: 'Summary',
                  helperText: 'One sentence shown on the role card.',
                ),
              ),
              if (isNew) ...<Widget>[
                const SizedBox(height: 10),
                TextField(
                  controller: _key,
                  decoration: const InputDecoration(
                    labelText: 'Key (optional)',
                    helperText:
                        'Lower-case letters, digits and underscores. Left blank, it is built from the name.',
                  ),
                ),
              ],
              const SizedBox(height: 12),
              Text(
                'Permissions',
                style: Theme.of(context).textTheme.labelLarge,
              ),
              PermissionChecklist(
                permissions: widget.controller.permissions,
                selected: _permissions,
                onToggle: (key) {
                  setState(() {
                    if (_permissions.contains(key)) {
                      _permissions.remove(key);
                    } else {
                      _permissions.add(key);
                    }
                  });
                },
              ),
              if (_error != null) ...<Widget>[
                const SizedBox(height: 8),
                AppBanner(
                  message: _error!,
                  tone: BannerTone.error,
                  margin: EdgeInsets.zero,
                ),
              ],
            ],
          ),
        ),
      ),
      actions: <Widget>[
        TextButton(
          onPressed: _saving ? null : () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: _saving ? null : _save,
          child: Text(_saving ? 'Saving…' : 'Save role'),
        ),
      ],
    );
  }
}
