import 'dart:async';

import 'package:get/get.dart';

import '../core/api/api_client.dart';
import '../data/models/admin.dart';
import 'auth_controller.dart';

class RolesController extends GetxController {
  RolesController({ApiClient? api, AuthController? auth})
    : _api = api ?? Get.find<ApiClient>(),
      _auth = auth ?? Get.find<AuthController>();

  final ApiClient _api;
  final AuthController _auth;

  final RxList<RoleEntry> roles = <RoleEntry>[].obs;
  final RxList<PermissionEntry> permissions = <PermissionEntry>[].obs;
  final RxBool ready = false.obs;
  final RxBool busy = false.obs;
  final RxnString error = RxnString();
  final RxnString notice = RxnString();

  @override
  void onInit() {
    super.onInit();
    unawaited(reload());
  }

  Future<void> reload() async {
    error.value = null;
    try {
      final results = await Future.wait<Map<String, dynamic>>(
        <Future<Map<String, dynamic>>>[_api.listRoles(), _api.permissions()],
      );
      final rawRoles = results[0]['roles'];
      roles.assignAll(
        rawRoles is List<dynamic>
            ? rawRoles
                  .whereType<Map<String, dynamic>>()
                  .map(RoleEntry.fromJson)
                  .toList(growable: false)
            : const <RoleEntry>[],
      );
      final rawPermissions = results[1]['permissions'];
      permissions.assignAll(
        rawPermissions is List<dynamic>
            ? rawPermissions
                  .whereType<Map<String, dynamic>>()
                  .map(PermissionEntry.fromJson)
                  .toList(growable: false)
            : const <PermissionEntry>[],
      );
    } on ApiException catch (exception) {
      error.value = exception.message;
    } on NetworkException catch (exception) {
      error.value = exception.message;
    } finally {
      ready.value = true;
    }
  }

  String permissionLabel(String key) {
    for (final permission in permissions) {
      if (permission.key == key) return permission.label;
    }
    return key;
  }

  String roleLabel(String key) {
    for (final role in roles) {
      if (role.key == key) return role.label;
    }
    return key;
  }

  Future<String?> createRole({
    required String label,
    required String summary,
    String? key,
    required List<String> selectedPermissions,
  }) async {
    busy.value = true;
    error.value = null;
    notice.value = null;
    try {
      final json = await _api.createRole(<String, dynamic>{
        'label': label,
        'summary': summary,
        if (key != null && key.trim().isNotEmpty) 'key': key.trim(),
        'permissions': selectedPermissions,
      });
      final role = RoleEntry.fromJson(json['role'] as Map<String, dynamic>);
      notice.value = '${role.label} created. Assign it under Users.';
      await reload();
      return null;
    } on ApiException catch (exception) {
      error.value = exception.message;
      return exception.message;
    } on NetworkException catch (exception) {
      error.value = exception.message;
      return exception.message;
    } finally {
      busy.value = false;
    }
  }

  Future<String?> updateRole(
    String roleKey, {
    required String label,
    required String summary,
    required List<String> selectedPermissions,
  }) async {
    busy.value = true;
    error.value = null;
    notice.value = null;
    try {
      final json = await _api.updateRole(roleKey, <String, dynamic>{
        'label': label,
        'summary': summary,
        'permissions': selectedPermissions,
      });
      final saved = RoleEntry.fromJson(json['role'] as Map<String, dynamic>);
      notice.value =
          '${saved.label} saved. The change applies on the next request.';
      try {
        await _auth.refreshMe();
      } catch (_) {
        // The role saved; keep the current user if reload fails.
      }
      await reload();
      return null;
    } on ApiException catch (exception) {
      error.value = exception.message;
      return exception.message;
    } on NetworkException catch (exception) {
      error.value = exception.message;
      return exception.message;
    } finally {
      busy.value = false;
    }
  }

  Future<String?> deleteRole(RoleEntry role) async {
    busy.value = true;
    error.value = null;
    notice.value = null;
    try {
      await _api.deleteRole(role.key);
      notice.value = '${role.label} deleted.';
      await reload();
      return null;
    } on ApiException catch (exception) {
      error.value = exception.message;
      return exception.message;
    } on NetworkException catch (exception) {
      error.value = exception.message;
      return exception.message;
    } finally {
      busy.value = false;
    }
  }
}
