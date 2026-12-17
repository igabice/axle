import 'package:flutter/material.dart';
import 'package:get/get.dart';

import 'bindings/bindings.dart';
import 'core/theme/app_theme.dart';
import 'screens/account/about_screen.dart';
import 'screens/account/change_password_screen.dart';
import 'screens/admin/create_user_screen.dart';
import 'screens/admin/user_detail_screen.dart';
import 'screens/auth/auth_gate.dart';
import 'screens/auth/invite_screen.dart';
import 'screens/records/lookup_screen.dart';
import 'screens/records/record_detail_screen.dart';
import 'screens/sheet/followers_screen.dart';
import 'screens/sheet/full_check_screen.dart';
import 'screens/sheet/scan_screen.dart';
import 'screens/sheet/summary_screen.dart';

class AxleManagerApp extends StatelessWidget {
  const AxleManagerApp({super.key});

  @override
  Widget build(BuildContext context) {
    return GetMaterialApp(
      title: 'Axle Manager',
      debugShowCheckedModeBanner: false,
      theme: buildTheme(),
      home: const AuthGate(),
      getPages: <GetPage<dynamic>>[
        GetPage<dynamic>(
          name: '/scan',
          page: () => const ScanScreen(),
          binding: ScanBinding(),
        ),
        GetPage<dynamic>(
          name: '/full-check',
          page: () => const FullCheckScreen(),
          binding: FullCheckBinding(),
        ),
        GetPage<dynamic>(
          name: '/followers',
          page: () => const FollowersScreen(),
          binding: FollowersBinding(),
        ),
        GetPage<dynamic>(
          name: '/summary',
          page: () => const SummaryScreen(),
          binding: SummaryBinding(),
        ),
        GetPage<dynamic>(
          name: '/record',
          page: () => const RecordDetailScreen(),
          binding: RecordDetailBinding(),
        ),
        GetPage<dynamic>(
          name: '/lookup',
          page: () => const LookupScreen(),
          binding: LookupBinding(),
        ),
        GetPage<dynamic>(
          name: '/create-user',
          page: () => const CreateUserScreen(),
          binding: CreateUserBinding(),
        ),
        GetPage<dynamic>(
          name: '/user',
          page: () => const UserDetailScreen(),
          binding: UserDetailBinding(),
        ),
        GetPage<dynamic>(
          name: '/account/password',
          page: () => const ChangePasswordScreen(),
          binding: ChangePasswordBinding(),
        ),
        GetPage<dynamic>(
          name: '/invite',
          page: () => const InviteScreen(),
          binding: InviteBinding(),
        ),
        GetPage<dynamic>(name: '/about', page: () => const AboutScreen()),
      ],
    );
  }
}
