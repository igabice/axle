import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../core/api/api_client.dart';
import '../core/utils/validators.dart';
import '../data/models/admin.dart';
import 'auth_controller.dart';

class InviteController extends GetxController {
  InviteController({ApiClient? api, AuthController? auth})
    : _api = api ?? Get.find<ApiClient>(),
      _auth = auth ?? Get.find<AuthController>();

  final ApiClient _api;
  final AuthController _auth;

  final TextEditingController tokenController = TextEditingController();
  final TextEditingController passwordController = TextEditingController();
  final TextEditingController confirmController = TextEditingController();

  final Rx<InvitationPreview?> preview = Rx<InvitationPreview?>(null);
  final RxnString previewToken = RxnString();
  final RxBool checking = false.obs;
  final RxBool accepting = false.obs;
  final RxnString error = RxnString();
  final RxnString fieldError = RxnString();

  @override
  void onInit() {
    super.onInit();
    final args = Get.arguments;
    if (args is String && args.trim().isNotEmpty) {
      tokenController.text = _extractToken(args);
      checkToken();
    }
  }

  @override
  void onClose() {
    tokenController.dispose();
    passwordController.dispose();
    confirmController.dispose();
    super.onClose();
  }

  String _extractToken(String raw) {
    final text = raw.trim();
    final marker = '/invite/';
    final index = text.lastIndexOf(marker);
    if (index < 0) return text;
    var token = text.substring(index + marker.length);
    final cut = token.indexOf(RegExp(r'[?#/]'));
    if (cut >= 0) token = token.substring(0, cut);
    return token;
  }

  void clearPreview() {
    preview.value = null;
    previewToken.value = null;
    error.value = null;
    fieldError.value = null;
    passwordController.clear();
    confirmController.clear();
  }

  Future<void> checkToken() async {
    final token = _extractToken(tokenController.text);
    if (token.isEmpty) {
      error.value = 'Paste the invitation link or token.';
      return;
    }
    checking.value = true;
    error.value = null;
    fieldError.value = null;
    try {
      final json = await _api.getInvitation(token);
      final invitation = json['invitation'];
      if (invitation is! Map<String, dynamic>) {
        error.value = 'This invitation link is not valid.';
        preview.value = null;
        return;
      }
      preview.value = InvitationPreview.fromJson(invitation);
      previewToken.value = token;
    } on ApiException catch (exception) {
      preview.value = null;
      error.value = exception.message;
    } on NetworkException catch (exception) {
      preview.value = null;
      error.value = exception.message;
    } finally {
      checking.value = false;
    }
  }

  Future<bool> accept() async {
    final token = previewToken.value;
    if (token == null) return false;
    final problem = passwordError(
      passwordController.text,
      confirmController.text,
    );
    if (passwordController.text.length < passwordMinLength || problem != null) {
      fieldError.value =
          problem ?? 'Use at least $passwordMinLength characters.';
      return false;
    }
    fieldError.value = null;
    error.value = null;
    accepting.value = true;
    try {
      final ok = await _auth.acceptInvitation(
        token: token,
        password: passwordController.text,
      );
      if (!ok) {
        error.value = _auth.error.value ?? 'Could not accept this invitation.';
      }
      return ok;
    } finally {
      accepting.value = false;
    }
  }
}
