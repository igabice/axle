import 'package:get/get.dart';

import '../core/api/api_client.dart';
import 'sheet_controller.dart';

class SummaryController extends GetxController {
  final SheetController sheet = Get.find<SheetController>();

  final RxBool busy = false.obs;
  final RxBool done = false.obs;
  final RxBool queued = false.obs;
  final RxnString error = RxnString();

  Future<void> submit() async {
    busy.value = true;
    error.value = null;
    try {
      final online = await sheet.submitSheet();
      done.value = true;
      queued.value = !online;
    } on ApiException catch (exception) {
      error.value = exception.message;
    } on NetworkException catch (exception) {
      error.value = exception.message;
    } finally {
      busy.value = false;
    }
  }
}
