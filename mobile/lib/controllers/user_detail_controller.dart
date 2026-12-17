import 'dart:async';

import 'package:get/get.dart';

import '../core/api/api_client.dart';
import '../data/models/admin.dart';
import 'auth_controller.dart';

class UserDetailController extends GetxController {
  UserDetailController({required this.id, ApiClient? api, AuthController? auth})
    : _api = api ?? Get.find<ApiClient>(),
      _auth = auth ?? Get.find<AuthController>();

  final String id;
  final ApiClient _api;
  final AuthController _auth;

  final Rx<UserDetailData?> detail = Rx<UserDetailData?>(null);
  final RxList<RoleEntry> catalogue = <RoleEntry>[].obs;
  final RxnString error = RxnString();
  final RxnString busyField = RxnString();
  final RxBool loaded = false.obs;

  @override
  void onInit() {
    super.onInit();
    unawaited(reload());
  }

  Future<void> reload() async {
    error.value = null;
    try {
      final results = await Future.wait<Map<String, dynamic>>(
        <Future<Map<String, dynamic>>>[_api.getUser(id), _api.listRoles()],
      );
      detail.value = UserDetailData.fromJson(results[0]);
      final raw = results[1]['roles'];
      catalogue.assignAll(
        raw is List<dynamic>
            ? raw
                  .whereType<Map<String, dynamic>>()
                  .map(RoleEntry.fromJson)
                  .toList(growable: false)
            : const <RoleEntry>[],
      );
    } on ApiException catch (exception) {
      error.value = exception.message;
    } on NetworkException catch (exception) {
      error.value = exception.message;
    } finally {
      loaded.value = true;
    }
  }

  String roleLabel(String key) {
    for (final role in catalogue) {
      if (role.key == key) return role.label;
    }
    return key.replaceAll('_', ' ');
  }

  Future<bool> _patch(String field, Map<String, dynamic> body) async {
    busyField.value = field;
    error.value = null;
    try {
      await _api.updateUser(id, body);
      if (id == _auth.user.value?.id) {
        try {
          await _auth.refreshMe();
        } catch (_) {
          // The update landed; keep the current user if reload fails.
        }
      }
      await reload();
      return true;
    } on ApiException catch (exception) {
      error.value = exception.message;
      return false;
    } on NetworkException catch (exception) {
      error.value = exception.message;
      return false;
    } finally {
      busyField.value = null;
    }
  }

  Future<bool> saveName(String name) =>
      _patch('name', <String, dynamic>{'name': name});

  Future<bool> saveRoles(List<String> roles) =>
      _patch('roles', <String, dynamic>{'roles': roles});

  Future<bool> savePin(String pin) =>
      _patch('pin', <String, dynamic>{'pin': pin});

  Future<bool> savePassword(String password) =>
      _patch('password', <String, dynamic>{'password': password});

  Future<bool> setActive(bool active) =>
      _patch('active', <String, dynamic>{'isActive': active});
}
