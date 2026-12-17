import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../core/api/api_client.dart';
import '../core/utils/validators.dart';

class ChangePasswordController extends GetxController {
  ChangePasswordController({ApiClient? api})
    : _api = api ?? Get.find<ApiClient>();

  final ApiClient _api;

  final TextEditingController currentController = TextEditingController();
  final TextEditingController newController = TextEditingController();
  final TextEditingController confirmController = TextEditingController();

  final RxBool busy = false.obs;
  final RxBool done = false.obs;
  final RxnString error = RxnString();
  final RxnString fieldError = RxnString();

  @override
  void onClose() {
    currentController.dispose();
    newController.dispose();
    confirmController.dispose();
    super.onClose();
  }

  Future<void> submit() async {
    if (currentController.text.isEmpty) {
      fieldError.value = 'Enter your current password.';
      return;
    }
    final problem = passwordError(newController.text, confirmController.text);
    if (problem != null) {
      fieldError.value = problem;
      return;
    }
    fieldError.value = null;
    busy.value = true;
    error.value = null;
    done.value = false;
    try {
      await _api.changePassword(
        currentPassword: currentController.text,
        newPassword: newController.text,
      );
      done.value = true;
      currentController.clear();
      newController.clear();
      confirmController.clear();
    } on ApiException catch (exception) {
      error.value = exception.message;
    } on NetworkException catch (exception) {
      error.value = exception.message;
    } finally {
      busy.value = false;
    }
  }
}
