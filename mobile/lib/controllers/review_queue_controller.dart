import 'dart:async';

import 'package:get/get.dart';

import '../core/api/api_client.dart';
import '../data/models/records.dart';
import 'sheet_controller.dart';

class ReviewQueueController extends GetxController {
  ReviewQueueController({ApiClient? api}) : _api = api ?? Get.find<ApiClient>();

  final ApiClient _api;

  final RxList<QueueRow> rows = <QueueRow>[].obs;
  final RxBool loading = false.obs;
  final RxnString error = RxnString();
  final RxnString notice = RxnString();

  @override
  void onInit() {
    super.onInit();
    unawaited(reload());
  }

  Future<void> reload() async {
    loading.value = true;
    error.value = null;
    try {
      final json = await _api.listSessions(status: 'submitted');
      final raw = json['sessions'];
      rows.assignAll(
        raw is List<dynamic>
            ? raw
                  .whereType<Map<String, dynamic>>()
                  .map(QueueRow.fromJson)
                  .toList(growable: false)
            : const <QueueRow>[],
      );
    } on ApiException catch (exception) {
      error.value = exception.message;
    } on NetworkException catch (exception) {
      error.value = exception.message;
    } finally {
      loading.value = false;
    }
  }

  Future<void> voidSheet(String id, String reason) async {
    error.value = null;
    notice.value = null;
    try {
      await _api.voidSession(sessionId: id, reason: reason);
      notice.value = 'Sheet voided.';
      if (Get.isRegistered<SheetController>()) {
        final sheet = Get.find<SheetController>();
        sheet.forgetOwnOpenSheet(id);
        unawaited(sheet.refreshOwnOpenSheet());
      }
      await reload();
    } on ApiException catch (exception) {
      error.value = exception.message;
    } on NetworkException catch (exception) {
      error.value = exception.message;
    }
  }
}
