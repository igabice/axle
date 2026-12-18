import 'dart:async';
import 'dart:convert';

import 'package:get/get.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../core/api/api_client.dart';
import '../data/models/auth_user.dart';
import 'sheet_controller.dart';

class AuthController extends GetxController {
  AuthController({
    ApiClient? api,
    SharedPreferences? prefs,
    SheetController? sheet,
  }) : _api = api ?? Get.find<ApiClient>(),
       _prefs = prefs ?? Get.find<SharedPreferences>(),
       _sheet = sheet ?? Get.find<SheetController>();

  final ApiClient _api;
  final SharedPreferences _prefs;
  final SheetController _sheet;

  final Rx<AuthUser?> user = Rx<AuthUser?>(null);
  final RxBool initialising = true.obs;
  final RxBool busy = false.obs;
  final RxnString error = RxnString();

  bool get signedIn => user.value != null;

  bool can(String permission) => user.value?.can(permission) ?? false;

  bool canAny(List<String> permissions) =>
      user.value?.canAny(permissions) ?? false;

  Future<void> bootstrap() async {
    _api.onUnauthorized = () {
      unawaited(signOut());
    };

    final token = _prefs.getString('token');
    final userJson = _prefs.getString('user');
    if (token != null && userJson != null) {
      _api.token = token;
      try {
        user.value = AuthUser.fromJson(
          jsonDecode(userJson) as Map<String, dynamic>,
        );
      } catch (_) {
        user.value = null;
      }
    }
    initialising.value = false;

    if (_api.token != null && user.value != null) {
      unawaited(_sheet.onSignedIn());
      unawaited(_sheet.refreshOwnOpenSheet(userId: user.value!.id));
      try {
        await refreshMe();
      } on ApiException catch (exception) {
        if (exception.status == 401) await signOut();
      } catch (_) {
        // Keep the stored session when the network is down.
      }
    }
  }

  Future<void> refreshMe() async {
    final json = await _api.me();
    final raw = json['user'];
    if (raw is! Map<String, dynamic>) return;
    final next = AuthUser.fromJson(raw);
    user.value = next;
    await _prefs.setString('user', jsonEncode(next.toJson()));
  }

  Future<bool> signInPin({
    required String badge,
    required String pin,
    required String deviceId,
  }) async {
    return _runSignIn(
      () => _api.loginPin(badge: badge, pin: pin, deviceId: deviceId),
    );
  }

  Future<bool> signInEmail({
    required String email,
    required String password,
  }) async {
    return _runSignIn(() => _api.loginEmail(email: email, password: password));
  }

  Future<bool> _runSignIn(
    Future<Map<String, dynamic>> Function() request,
  ) async {
    busy.value = true;
    error.value = null;
    try {
      final json = await request();
      await _applyAuth(json);
      await _sheet.onSignedIn();
      unawaited(_sheet.refreshOwnOpenSheet(userId: user.value!.id));
      return true;
    } on ApiException catch (exception) {
      error.value = exception.message;
      return false;
    } on NetworkException catch (exception) {
      error.value = exception.message;
      return false;
    } finally {
      busy.value = false;
    }
  }

  Future<bool> acceptInvitation({
    required String token,
    required String password,
  }) {
    return _runSignIn(
      () => _api.acceptInvite(token: token, password: password),
    );
  }

  Future<void> _applyAuth(Map<String, dynamic> json) async {
    final token = json['token'] as String;
    final userJson = json['user'] as Map<String, dynamic>;
    _api.token = token;
    final next = AuthUser.fromJson(userJson);
    user.value = next;
    await _prefs.setString('token', token);
    await _prefs.setString('user', jsonEncode(userJson));
  }

  Future<void> signOut() async {
    _api.token = null;
    user.value = null;
    error.value = null;
    _sheet.resetForSignOut();
    await _prefs.remove('token');
    await _prefs.remove('user');
    if (Get.key.currentState != null) {
      Get.until((route) => route.isFirst);
    }
  }

  void clearError() {
    error.value = null;
  }
}
