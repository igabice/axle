import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../core/api/api_client.dart';
import '../core/utils/validators.dart';
import '../data/models/admin.dart';

class CreateUserController extends GetxController {
  CreateUserController({ApiClient? api}) : _api = api ?? Get.find<ApiClient>();

  final ApiClient _api;

  final TextEditingController nameController = TextEditingController();
  final TextEditingController emailController = TextEditingController();
  final TextEditingController badgeController = TextEditingController();
  final TextEditingController passwordController = TextEditingController();
  final TextEditingController pinController = TextEditingController();

  final RxList<RoleEntry> roles = <RoleEntry>[].obs;
  final RxList<String> selectedRoles = <String>['operator'].obs;
  final RxBool busy = false.obs;
  final RxnString error = RxnString();
  final Rxn<AdminUser> created = Rxn<AdminUser>();

  @override
  void onInit() {
    super.onInit();
    for (final controller in <TextEditingController>[
      nameController,
      emailController,
      badgeController,
      passwordController,
      pinController,
    ]) {
      controller.addListener(_onChanged);
    }
    loadRoles();
  }

  @override
  void onClose() {
    for (final controller in <TextEditingController>[
      nameController,
      emailController,
      badgeController,
      passwordController,
      pinController,
    ]) {
      controller.removeListener(_onChanged);
      controller.dispose();
    }
    super.onClose();
  }

  void _onChanged() => update();

  Future<void> loadRoles() async {
    try {
      final json = await _api.listRoles();
      final raw = json['roles'];
      roles.assignAll(
        raw is List<dynamic>
            ? raw
                  .whereType<Map<String, dynamic>>()
                  .map(RoleEntry.fromJson)
                  .toList(growable: false)
            : const <RoleEntry>[],
      );
    } catch (_) {
      roles.clear();
    }
  }

  bool get officeReady =>
      emailController.text.trim().isNotEmpty &&
      passwordController.text.length >= passwordMinLength;

  bool get floorReady =>
      badgeController.text.trim().isNotEmpty &&
      isValidPin(pinController.text.trim());

  bool get canCreate =>
      nameController.text.trim().isNotEmpty &&
      selectedRoles.isNotEmpty &&
      (officeReady || floorReady);

  void toggleRole(String key) {
    if (selectedRoles.contains(key)) {
      selectedRoles.remove(key);
    } else {
      selectedRoles.add(key);
    }
  }

  Future<bool> submit() async {
    if (!canCreate) return false;
    busy.value = true;
    error.value = null;
    created.value = null;
    final email = emailController.text.trim();
    final badge = badgeController.text.trim();
    final password = passwordController.text;
    final pin = pinController.text.trim();
    try {
      final json = await _api.createUser(<String, dynamic>{
        'name': nameController.text.trim(),
        'roles': selectedRoles.toList(growable: false),
        if (email.isNotEmpty) 'email': email,
        if (badge.isNotEmpty) 'badge': badge,
        if (password.isNotEmpty) 'password': password,
        if (pin.isNotEmpty) 'pin': pin,
      });
      final user = AdminUser.fromJson(json['user'] as Map<String, dynamic>);
      created.value = user;
      nameController.clear();
      emailController.clear();
      badgeController.clear();
      passwordController.clear();
      pinController.clear();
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
}
