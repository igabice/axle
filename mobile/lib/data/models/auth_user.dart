class AuthUser {
  const AuthUser({
    required this.id,
    required this.name,
    required this.email,
    required this.roles,
    required this.permissions,
  });

  factory AuthUser.fromJson(Map<String, dynamic> json) {
    return AuthUser(
      id: _string(json['id']) ?? '',
      name: _string(json['name']) ?? '',
      email: _string(json['email']),
      roles: _stringList(json['roles']),
      permissions: _stringList(json['permissions']),
    );
  }

  final String id;
  final String name;
  final String? email;
  final List<String> roles;
  final List<String> permissions;

  Map<String, dynamic> toJson() => <String, dynamic>{
    'id': id,
    'name': name,
    'email': email,
    'roles': roles,
    'permissions': permissions,
  };

  bool can(String permission) => permissions.contains(permission);

  bool canAny(List<String> wanted) => wanted.any(permissions.contains);

  String get initials {
    final parts = name.split(RegExp(r'\s+')).where((part) => part.isNotEmpty);
    return parts.map((part) => part[0].toUpperCase()).take(3).join();
  }

  String get roleLabel =>
      roles.map((role) => role.replaceAll('_', ' ')).join(' · ');
}

String? _string(Object? value) => value is String ? value : null;

List<String> _stringList(Object? value) {
  if (value is! List<dynamic>) return const <String>[];
  return value.map((entry) => entry.toString()).toList(growable: false);
}
