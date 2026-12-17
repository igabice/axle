import 'audit_event.dart';

class AdminUser {
  const AdminUser({
    required this.id,
    required this.name,
    required this.email,
    required this.badge,
    required this.hasPin,
    required this.active,
    required this.roles,
    required this.createdAt,
    required this.lastLoginAt,
  });

  factory AdminUser.fromJson(Map<String, dynamic> json) {
    return AdminUser(
      id: _string(json['id']) ?? '',
      name: _string(json['name']) ?? '',
      email: _string(json['email']),
      badge: _string(json['badge']),
      hasPin: json['hasPin'] == true,
      active: json['active'] == true,
      roles: _stringList(json['roles']),
      createdAt: _string(json['createdAt']),
      lastLoginAt: _string(json['lastLoginAt']),
    );
  }

  final String id;
  final String name;
  final String? email;
  final String? badge;
  final bool hasPin;
  final bool active;
  final List<String> roles;
  final String? createdAt;
  final String? lastLoginAt;

  String get signInLabel {
    if (email != null && badge != null) return '$email · $badge';
    return email ?? (badge == null ? '—' : 'Badge $badge');
  }
}

class UserRecordRow {
  const UserRecordRow({
    required this.id,
    required this.sessionDate,
    required this.status,
    required this.shift,
    required this.wheelsetSize,
    required this.documentNumber,
    required this.documentRevision,
    required this.unitCount,
    required this.rejectCount,
    required this.startedAt,
    required this.submittedAt,
    required this.signedAt,
  });

  factory UserRecordRow.fromJson(Map<String, dynamic> json) {
    return UserRecordRow(
      id: _string(json['id']) ?? '',
      sessionDate: _string(json['sessionDate']) ?? '',
      status: _string(json['status']) ?? 'open',
      shift: _string(json['shift']),
      wheelsetSize: _string(json['wheelsetSize']),
      documentNumber: _string(json['documentNumber']) ?? '',
      documentRevision: _string(json['documentRevision']) ?? '',
      unitCount: _int(json['unitCount']) ?? 0,
      rejectCount: _int(json['rejectCount']) ?? 0,
      startedAt: _string(json['startedAt']),
      submittedAt: _string(json['submittedAt']),
      signedAt: _string(json['signedAt']),
    );
  }

  final String id;
  final String sessionDate;
  final String status;
  final String? shift;
  final String? wheelsetSize;
  final String documentNumber;
  final String documentRevision;
  final int unitCount;
  final int rejectCount;
  final String? startedAt;
  final String? submittedAt;
  final String? signedAt;
}

class UserActivity {
  const UserActivity({
    required this.records,
    required this.signed,
    required this.submitted,
    required this.open,
    required this.voids,
    required this.axles,
    required this.rejects,
    required this.signatures,
  });

  factory UserActivity.fromJson(Map<String, dynamic> json) {
    return UserActivity(
      records: _int(json['records']) ?? 0,
      signed: _int(json['signed']) ?? 0,
      submitted: _int(json['submitted']) ?? 0,
      open: _int(json['open']) ?? 0,
      voids: _int(json['voids']) ?? 0,
      axles: _int(json['axles']) ?? 0,
      rejects: _int(json['rejects']) ?? 0,
      signatures: _int(json['signatures']) ?? 0,
    );
  }

  final int records;
  final int signed;
  final int submitted;
  final int open;
  final int voids;
  final int axles;
  final int rejects;
  final int signatures;
}

class UserDetailData {
  const UserDetailData({
    required this.user,
    required this.activity,
    required this.records,
    required this.events,
  });

  factory UserDetailData.fromJson(Map<String, dynamic> json) {
    return UserDetailData(
      user: AdminUser.fromJson(_map(json['user'])),
      activity: UserActivity.fromJson(_map(json['activity'])),
      records: (json['records'] as List<dynamic>? ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(UserRecordRow.fromJson)
          .toList(growable: false),
      events: (json['events'] as List<dynamic>? ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(_userEventFromJson)
          .toList(growable: false),
    );
  }

  final AdminUser user;
  final UserActivity activity;
  final List<UserRecordRow> records;
  final List<AuditEvent> events;
}

AuditEvent _userEventFromJson(Map<String, dynamic> json) {
  return AuditEvent(
    id: (json['id'] ?? '').toString(),
    entity: 'app_user',
    entityId: null,
    action: _string(json['action']) ?? '',
    actor: _string(json['actor']),
    payload: json['payload'],
    occurredAt: _string(json['occurredAt']),
  );
}

class RoleMember {
  const RoleMember({
    required this.id,
    required this.name,
    required this.active,
  });

  factory RoleMember.fromJson(Map<String, dynamic> json) {
    return RoleMember(
      id: _string(json['id']) ?? '',
      name: _string(json['name']) ?? '',
      active: json['active'] == true,
    );
  }

  final String id;
  final String name;
  final bool active;
}

class RoleEntry {
  const RoleEntry({
    required this.key,
    required this.label,
    required this.summary,
    required this.isSystem,
    required this.permissions,
    required this.members,
  });

  factory RoleEntry.fromJson(Map<String, dynamic> json) {
    return RoleEntry(
      key: _string(json['key']) ?? '',
      label: _string(json['label']) ?? '',
      summary: _string(json['summary']) ?? '',
      isSystem: json['isSystem'] == true,
      permissions: _stringList(json['permissions']),
      members: (json['members'] as List<dynamic>? ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(RoleMember.fromJson)
          .toList(growable: false),
    );
  }

  final String key;
  final String label;
  final String summary;
  final bool isSystem;
  final List<String> permissions;
  final List<RoleMember> members;
}

class PermissionEntry {
  const PermissionEntry({
    required this.key,
    required this.label,
    required this.description,
    required this.group,
    required this.roles,
    required this.sortOrder,
  });

  factory PermissionEntry.fromJson(Map<String, dynamic> json) {
    return PermissionEntry(
      key: _string(json['key']) ?? '',
      label: _string(json['label']) ?? '',
      description: _string(json['description']) ?? '',
      group: _string(json['group']) ?? '',
      roles: _stringList(json['roles']),
      sortOrder: _int(json['sortOrder']) ?? 0,
    );
  }

  final String key;
  final String label;
  final String description;
  final String group;
  final List<String> roles;
  final int sortOrder;
}

class Invitation {
  const Invitation({
    required this.id,
    required this.email,
    required this.name,
    required this.badge,
    required this.roles,
    required this.createdAt,
    required this.expiresAt,
    this.invitedBy,
  });

  factory Invitation.fromJson(Map<String, dynamic> json) {
    return Invitation(
      id: _string(json['id']) ?? '',
      email: _string(json['email']) ?? '',
      name: _string(json['name']) ?? '',
      badge: _string(json['badge']),
      roles: _stringList(json['roles']),
      createdAt: _string(json['createdAt']),
      expiresAt: _string(json['expiresAt']),
      invitedBy: _string(json['invitedBy']),
    );
  }

  final String id;
  final String email;
  final String name;
  final String? badge;
  final List<String> roles;
  final String? createdAt;
  final String? expiresAt;
  final String? invitedBy;
}

class EmailDelivery {
  const EmailDelivery({
    required this.status,
    required this.provider,
    this.id,
    this.error,
  });

  factory EmailDelivery.fromJson(Map<String, dynamic> json) {
    return EmailDelivery(
      status: _string(json['status']) ?? 'skipped',
      provider: _string(json['provider']) ?? 'log',
      id: _string(json['id']),
      error: _string(json['error']),
    );
  }

  final String status;
  final String provider;
  final String? id;
  final String? error;
}

class CreatedInvitation {
  const CreatedInvitation({
    required this.invitation,
    required this.acceptPath,
    required this.acceptUrl,
    required this.email,
  });

  factory CreatedInvitation.fromJson(Map<String, dynamic> json) {
    return CreatedInvitation(
      invitation: Invitation.fromJson(_map(json['invitation'])),
      acceptPath: _string(json['acceptPath']) ?? '',
      acceptUrl: _string(json['acceptUrl']) ?? '',
      email: EmailDelivery.fromJson(_map(json['email'])),
    );
  }

  final Invitation invitation;
  final String acceptPath;
  final String acceptUrl;
  final EmailDelivery email;
}

class EmailSettings {
  const EmailSettings({
    required this.provider,
    required this.configured,
    required this.from,
    required this.replyTo,
  });

  factory EmailSettings.fromJson(Map<String, dynamic> json) {
    return EmailSettings(
      provider: _string(json['provider']) ?? 'log',
      configured: json['configured'] == true,
      from: _string(json['from']) ?? '',
      replyTo: _string(json['replyTo']),
    );
  }

  final String provider;
  final bool configured;
  final String from;
  final String? replyTo;
}

class InvitationPreview {
  const InvitationPreview({
    required this.email,
    required this.name,
    required this.roles,
    required this.expiresAt,
  });

  factory InvitationPreview.fromJson(Map<String, dynamic> json) {
    return InvitationPreview(
      email: _string(json['email']) ?? '',
      name: _string(json['name']) ?? '',
      roles: _stringList(json['roles']),
      expiresAt: _string(json['expiresAt']),
    );
  }

  final String email;
  final String name;
  final List<String> roles;
  final String? expiresAt;
}

Map<String, dynamic> _map(Object? value) =>
    value is Map<String, dynamic> ? value : const <String, dynamic>{};

String? _string(Object? value) => value is String ? value : null;

int? _int(Object? value) => value is num ? value.toInt() : null;

List<String> _stringList(Object? value) {
  if (value is! List<dynamic>) return const <String>[];
  return value.map((entry) => entry.toString()).toList(growable: false);
}
