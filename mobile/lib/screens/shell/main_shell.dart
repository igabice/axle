import 'dart:async';

import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:persistent_bottom_nav_bar_v2/persistent_bottom_nav_bar_v2.dart';

import '../../controllers/auth_controller.dart';
import '../../controllers/insights_controller.dart';
import '../../controllers/records_controller.dart';
import '../../controllers/review_queue_controller.dart';
import '../../controllers/roles_controller.dart';
import '../../controllers/shell_controller.dart';
import '../../controllers/users_controller.dart';
import '../../core/theme/app_theme.dart';
import '../account/account_screen.dart';
import '../admin/admin_screen.dart';
import '../insights/insights_screen.dart';
import '../records/records_screen.dart';
import '../records/review_queue_screen.dart';
import '../sheet/sheet_screen.dart';

class MainShell extends StatefulWidget {
  const MainShell({super.key});

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> with WidgetsBindingObserver {
  late final ShellController _shell;
  late final AuthController _auth;
  late final Worker _authWorker;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    final auth = Get.find<AuthController>();
    _auth = auth;
    _shell = Get.put(ShellController());
    _shell.sync(auth);
    _authWorker = ever(auth.user, (_) => _shell.sync(auth));
    final sections = _shell.sections;
    if (sections.contains(ShellSection.queue)) {
      Get.put(ReviewQueueController());
    }
    if (sections.contains(ShellSection.insights)) {
      Get.put(InsightsController());
    }
    if (sections.contains(ShellSection.records)) {
      Get.put(RecordsController());
    }
    if (sections.contains(ShellSection.admin)) {
      if (auth.can('users.manage')) Get.put(UsersController());
      if (auth.can('roles.manage')) Get.put(RolesController());
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _auth.signedIn) {
      unawaited(_refreshUser());
    }
  }

  /// Picks up role or permission changes made on another device or in the web
  /// app. Offline failures keep the current session.
  Future<void> _refreshUser() async {
    try {
      await _auth.refreshMe();
    } catch (_) {
      // Keep the stored user while the network is down.
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _authWorker.dispose();
    if (Get.isRegistered<ReviewQueueController>()) {
      Get.delete<ReviewQueueController>(force: true);
    }
    if (Get.isRegistered<InsightsController>()) {
      Get.delete<InsightsController>(force: true);
    }
    if (Get.isRegistered<RecordsController>()) {
      Get.delete<RecordsController>(force: true);
    }
    if (Get.isRegistered<UsersController>()) {
      Get.delete<UsersController>(force: true);
    }
    if (Get.isRegistered<RolesController>()) {
      Get.delete<RolesController>(force: true);
    }
    if (Get.isRegistered<ShellController>()) {
      Get.delete<ShellController>(force: true);
    }
    super.dispose();
  }

  Widget _screenFor(ShellSection section) {
    return switch (section) {
      ShellSection.insights => const InsightsScreen(),
      ShellSection.queue => const ReviewQueueScreen(),
      ShellSection.sheet => const SheetScreen(),
      ShellSection.records => const RecordsScreen(),
      ShellSection.admin => const AdminScreen(),
      ShellSection.account => const AccountScreen(),
    };
  }

  IconData _iconFor(ShellSection section) {
    return switch (section) {
      ShellSection.insights => Icons.insights_outlined,
      ShellSection.queue => Icons.fact_check_outlined,
      ShellSection.sheet => Icons.qr_code_scanner,
      ShellSection.records => Icons.table_rows_outlined,
      ShellSection.admin => Icons.admin_panel_settings_outlined,
      ShellSection.account => Icons.person_outline,
    };
  }

  String _titleFor(ShellSection section) {
    return switch (section) {
      ShellSection.insights => 'Insights',
      ShellSection.queue => 'Review',
      ShellSection.sheet => 'Sheet',
      ShellSection.records => 'Records',
      ShellSection.admin => 'Admin',
      ShellSection.account => 'Account',
    };
  }

  @override
  Widget build(BuildContext context) {
    return Obx(() {
      final sections = _shell.sections;
      if (sections.isEmpty) {
        return const Scaffold(body: Center(child: CircularProgressIndicator()));
      }
      return PersistentTabView(
        controller: _shell.tabController,
        tabs: <PersistentTabConfig>[
          for (final section in sections)
            PersistentTabConfig(
              screen: _screenFor(section),
              item: ItemConfig(
                icon: Icon(_iconFor(section)),
                title: _titleFor(section),
                activeForegroundColor: brandCharcoal,
                inactiveForegroundColor: brandGrey,
                activeColorSecondary: brandYellow,
                textStyle: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
        ],
        navBarBuilder: (navBarConfig) => Style2BottomNavBar(
          navBarConfig: navBarConfig,
          navBarDecoration: const NavBarDecoration(
            color: Colors.white,
            border: Border(top: BorderSide(color: brandBorder)),
          ),
        ),
        stateManagement: true,
        resizeToAvoidBottomInset: true,
        handleAndroidBackButtonPress: true,
      );
    });
  }
}
