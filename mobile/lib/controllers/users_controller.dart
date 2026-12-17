import 'dart:async';

import 'package:get/get.dart';

import '../core/api/api_client.dart';
import '../data/models/admin.dart';

class UsersController extends GetxController {
  UsersController({ApiClient? api}) : _api = api ?? Get.find<ApiClient>();

  final ApiClient _api;

  final RxList<AdminUser> users = <AdminUser>[].obs;
  final RxList<Invitation> invitations = <Invitation>[].obs;
  final RxList<RoleEntry> roles = <RoleEntry>[].obs;
  final Rx<EmailSettings?> emailSettings = Rx<EmailSettings?>(null);
  final RxBool ready = false.obs;
  final RxBool loading = false.obs;
  final RxnString error = RxnString();
  final RxnString notice = RxnString();

  @override
  void onInit() {
    super.onInit();
    unawaited(reload());
  }

  Future<void> reload() async {
    loading.value = true;
    error.value = null;
    try {
      final results = await Future.wait<Map<String, dynamic>>(
        <Future<Map<String, dynamic>>>[
          _api.listUsers(),
          _api.listRoles(),
          _api.listInvitations(),
          _api.emailSettings(),
        ],
      );
      _parseUsers(results[0]);
      _parseRoles(results[1]);
      _parseInvitations(results[2]);
      final email = results[3]['email'];
      if (email is Map<String, dynamic>) {
        emailSettings.value = EmailSettings.fromJson(email);
      }
    } on ApiException catch (exception) {
      error.value = exception.message;
    } on NetworkException catch (exception) {
      error.value = exception.message;
    } finally {
      ready.value = true;
      loading.value = false;
    }
  }

  void _parseUsers(Map<String, dynamic> json) {
    final raw = json['users'];
    users.assignAll(
      raw is List<dynamic>
          ? raw
                .whereType<Map<String, dynamic>>()
                .map(AdminUser.fromJson)
                .toList(growable: false)
          : const <AdminUser>[],
    );
  }

  void _parseRoles(Map<String, dynamic> json) {
    final raw = json['roles'];
    roles.assignAll(
      raw is List<dynamic>
          ? raw
                .whereType<Map<String, dynamic>>()
                .map(RoleEntry.fromJson)
                .toList(growable: false)
          : const <RoleEntry>[],
    );
  }

  void _parseInvitations(Map<String, dynamic> json) {
    final raw = json['invitations'];
    invitations.assignAll(
      raw is List<dynamic>
          ? raw
                .whereType<Map<String, dynamic>>()
                .map(Invitation.fromJson)
                .toList(growable: false)
          : const <Invitation>[],
    );
  }

  String roleLabel(String key) {
    for (final role in roles) {
      if (role.key == key) return role.label;
    }
    return key.replaceAll('_', ' ');
  }

  Future<CreatedInvitation?> invite({
    required String name,
    required String email,
    String? badge,
    required List<String> selectedRoles,
  }) async {
    error.value = null;
    notice.value = null;
    try {
      final json = await _api.createInvitation(<String, dynamic>{
        'name': name,
        'email': email,
        'badge': ?badge,
        'roles': selectedRoles,
      });
      final created = CreatedInvitation.fromJson(json);
      notice.value = 'Invitation ready for ${created.invitation.email}.';
      await reload();
      return created;
    } on ApiException catch (exception) {
      error.value = exception.message;
      return null;
    } on NetworkException catch (exception) {
      error.value = exception.message;
      return null;
    }
  }

  Future<String?> revokeInvitation(String id) async {
    error.value = null;
    notice.value = null;
    try {
      await _api.revokeInvitation(id);
      notice.value = 'Invitation revoked.';
      await reload();
      return null;
    } on ApiException catch (exception) {
      error.value = exception.message;
      return exception.message;
    } on NetworkException catch (exception) {
      error.value = exception.message;
      return exception.message;
    }
  }

  Future<String?> updateRoles(String id, List<String> next) async {
    return _patch(id, <String, dynamic>{'roles': next}, 'Roles saved.');
  }

  Future<String?> updatePin(String id, String pin) async {
    return _patch(id, <String, dynamic>{'pin': pin}, 'Floor PIN saved.');
  }

  Future<String?> resetPassword(String id, String password) async {
    return _patch(id, <String, dynamic>{
      'password': password,
    }, 'Password saved.');
  }

  Future<String?> setActive(String id, bool active) async {
    return _patch(id, <String, dynamic>{
      'isActive': active,
    }, active ? 'Account enabled.' : 'Account disabled.');
  }

  Future<String?> _patch(
    String id,
    Map<String, dynamic> body,
    String okNotice,
  ) async {
    error.value = null;
    notice.value = null;
    try {
      await _api.updateUser(id, body);
      notice.value = okNotice;
      await reload();
      return null;
    } on ApiException catch (exception) {
      error.value = exception.message;
      return exception.message;
    } on NetworkException catch (exception) {
      error.value = exception.message;
      return exception.message;
    }
  }
}
