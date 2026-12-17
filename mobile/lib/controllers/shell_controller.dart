import 'package:get/get.dart';
import 'package:persistent_bottom_nav_bar_v2/persistent_bottom_nav_bar_v2.dart';

import 'auth_controller.dart';

enum ShellSection { insights, queue, sheet, records, admin, account }

class ShellController extends GetxController {
  final PersistentTabController tabController = PersistentTabController(
    initialIndex: 0,
  );

  final RxList<ShellSection> sections = <ShellSection>[].obs;

  List<ShellSection> sectionsFor(AuthController auth) {
    final result = <ShellSection>[];
    if (auth.can('insights.read')) result.add(ShellSection.insights);
    if (auth.can('records.read') ||
        auth.canAny(<String>['sheets.open', 'sheets.enter'])) {
      result.add(ShellSection.queue);
    }
    if (auth.canAny(<String>['sheets.open', 'sheets.enter'])) {
      result.add(ShellSection.sheet);
    }
    if (auth.can('records.read')) result.add(ShellSection.records);
    if (auth.canAny(<String>['users.manage', 'roles.manage'])) {
      result.add(ShellSection.admin);
    }
    result.add(ShellSection.account);
    return result;
  }

  void sync(AuthController auth) {
    final next = sectionsFor(auth);
    if (next.length != sections.length ||
        !List<int>.generate(
          next.length,
          (i) => i,
        ).every((i) => next[i] == sections[i])) {
      sections.assignAll(next);
    }
    if (next.isNotEmpty && tabController.index >= next.length) {
      tabController.jumpToTab(next.length - 1);
    }
  }

  void goTo(ShellSection section) {
    final index = sections.indexOf(section);
    if (index >= 0) tabController.jumpToTab(index);
  }

  @override
  void onClose() {
    tabController.dispose();
    super.onClose();
  }
}
