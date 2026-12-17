import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../controllers/auth_controller.dart';
import '../../widgets/app_bar_actions.dart';
import 'roles_tab.dart';
import 'users_tab.dart';

class AdminScreen extends StatelessWidget {
  const AdminScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = Get.find<AuthController>();
    final canUsers = auth.can('users.manage');
    final canRoles = auth.can('roles.manage');

    final tabs = <Widget>[
      if (canUsers) const UsersTab(),
      if (canRoles) const RolesTab(),
    ];

    if (tabs.length <= 1) {
      return Scaffold(
        appBar: AppBar(
          title: Text(canUsers ? 'Users' : 'Roles & permissions'),
          actions: const <Widget>[AppBarActions()],
        ),
        body: SafeArea(child: tabs.first),
      );
    }

    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Administration'),
          actions: const <Widget>[AppBarActions()],
          bottom: const TabBar(
            tabs: <Widget>[
              Tab(text: 'Users & invites'),
              Tab(text: 'Roles & permissions'),
            ],
          ),
        ),
        body: const SafeArea(
          child: TabBarView(children: <Widget>[UsersTab(), RolesTab()]),
        ),
      ),
    );
  }
}
