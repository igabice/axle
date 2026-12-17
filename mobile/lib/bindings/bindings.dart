import 'package:get/get.dart';

import '../controllers/change_password_controller.dart';
import '../controllers/create_user_controller.dart';
import '../controllers/followers_controller.dart';
import '../controllers/full_check_controller.dart';
import '../controllers/invite_controller.dart';
import '../controllers/lookup_controller.dart';
import '../controllers/record_detail_controller.dart';
import '../controllers/scan_controller.dart';
import '../controllers/sheet_controller.dart';
import '../controllers/summary_controller.dart';
import '../controllers/user_detail_controller.dart';
import '../data/models/axle_entry_args.dart';

class ScanBinding extends Bindings {
  @override
  void dependencies() {
    Get.lazyPut(() => ScanController(sheet: Get.find<SheetController>()));
  }
}

class FullCheckBinding extends Bindings {
  @override
  void dependencies() {
    final args = Get.arguments as AxleEntryArgs;
    Get.lazyPut(() => FullCheckController(args));
  }
}

class FollowersBinding extends Bindings {
  @override
  void dependencies() {
    final args = Get.arguments as AxleEntryArgs;
    Get.lazyPut(() => FollowersController(args));
  }
}

class SummaryBinding extends Bindings {
  @override
  void dependencies() {
    Get.lazyPut(() => SummaryController());
  }
}

class RecordDetailBinding extends Bindings {
  @override
  void dependencies() {
    final id = Get.arguments as String;
    Get.lazyPut(() => RecordDetailController(id: id));
  }
}

class LookupBinding extends Bindings {
  @override
  void dependencies() {
    Get.lazyPut(() => LookupController());
  }
}

class CreateUserBinding extends Bindings {
  @override
  void dependencies() {
    Get.lazyPut(() => CreateUserController());
  }
}

class UserDetailBinding extends Bindings {
  @override
  void dependencies() {
    final id = Get.arguments as String;
    Get.lazyPut(() => UserDetailController(id: id));
  }
}

class ChangePasswordBinding extends Bindings {
  @override
  void dependencies() {
    Get.lazyPut(() => ChangePasswordController());
  }
}

class InviteBinding extends Bindings {
  @override
  void dependencies() {
    Get.lazyPut(() => InviteController());
  }
}
