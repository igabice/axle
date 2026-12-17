import 'package:flutter/material.dart';

import '../data/models/admin.dart';

class RoleChoices extends StatelessWidget {
  const RoleChoices({
    super.key,
    required this.roles,
    required this.selected,
    required this.onToggle,
    this.disabled = false,
  });

  final List<RoleEntry> roles;
  final List<String> selected;
  final ValueChanged<String> onToggle;
  final bool disabled;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: <Widget>[
        for (final role in roles)
          FilterChip(
            label: Text(role.label),
            selected: selected.contains(role.key),
            onSelected: disabled ? null : (_) => onToggle(role.key),
          ),
      ],
    );
  }
}

class PermissionChecklist extends StatelessWidget {
  const PermissionChecklist({
    super.key,
    required this.permissions,
    required this.selected,
    required this.onToggle,
    this.disabled = false,
  });

  final List<PermissionEntry> permissions;
  final List<String> selected;
  final ValueChanged<String> onToggle;
  final bool disabled;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final groups = <String, List<PermissionEntry>>{};
    for (final permission in permissions) {
      groups
          .putIfAbsent(permission.group, () => <PermissionEntry>[])
          .add(permission);
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        for (final entry in groups.entries) ...<Widget>[
          Padding(
            padding: const EdgeInsets.only(top: 6, bottom: 4),
            child: Text(
              entry.key,
              style: theme.textTheme.labelLarge?.copyWith(
                fontWeight: FontWeight.w800,
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ),
          for (final permission in entry.value)
            CheckboxListTile(
              value: selected.contains(permission.key),
              onChanged: disabled ? null : (_) => onToggle(permission.key),
              contentPadding: EdgeInsets.zero,
              dense: true,
              controlAffinity: ListTileControlAffinity.leading,
              title: Text(permission.label),
              subtitle: permission.description.isEmpty
                  ? null
                  : Text('${permission.key} — ${permission.description}'),
            ),
        ],
      ],
    );
  }
}
