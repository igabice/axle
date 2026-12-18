import 'dart:async';

import 'package:get/get.dart';

import '../core/api/api_client.dart';
import '../data/models/records.dart';
import 'sheet_controller.dart';

class RecordsController extends GetxController {
  RecordsController({ApiClient? api}) : _api = api ?? Get.find<ApiClient>();

  final ApiClient _api;

  static const int pageSize = 25;

  final RxList<QueueRow> rows = <QueueRow>[].obs;
  final RxList<RecordOwner> openers = <RecordOwner>[].obs;
  final RxInt total = 0.obs;
  final RxInt page = 1.obs;
  final RxBool loading = false.obs;
  final RxBool loadedOnce = false.obs;
  final RxnString error = RxnString();
  final RxnString notice = RxnString();

  final RxString openedBy = RxString('');
  final RxString status = RxString('');
  final RxString rejects = RxString('');
  final RxString from = RxString('');
  final RxString to = RxString('');

  bool get filtered =>
      openedBy.value.isNotEmpty ||
      status.value.isNotEmpty ||
      rejects.value.isNotEmpty ||
      from.value.isNotEmpty ||
      to.value.isNotEmpty;

  int get totalPages {
    if (total.value == 0) return 1;
    return (total.value / pageSize).ceil();
  }

  int get firstRow {
    if (total.value == 0) return 0;
    return ((page.value - 1) * pageSize) + 1;
  }

  int get lastRow {
    final last = page.value * pageSize;
    return last > total.value ? total.value : last;
  }

  @override
  void onInit() {
    super.onInit();
    unawaited(loadOpeners());
    unawaited(reload());
  }

  Future<void> loadOpeners() async {
    try {
      final json = await _api.openers();
      final raw = json['openers'];
      openers.assignAll(
        raw is List<dynamic>
            ? raw
                  .whereType<Map<String, dynamic>>()
                  .map(RecordOwner.fromJson)
                  .toList(growable: false)
            : const <RecordOwner>[],
      );
    } catch (_) {
      openers.clear();
    }
  }

  Future<void> reload() async {
    loading.value = true;
    error.value = null;
    final offset = (page.value - 1) * pageSize;
    try {
      final json = await _api.listSessions(
        limit: pageSize,
        offset: offset,
        openedBy: openedBy.value,
        status: status.value,
        rejects: rejects.value,
        from: from.value,
        to: to.value,
      );
      final result = SessionPage.fromJson(json);
      rows.assignAll(result.sessions);
      total.value = result.total;
      loadedOnce.value = true;
    } on ApiException catch (exception) {
      error.value = exception.message;
    } on NetworkException catch (exception) {
      error.value = exception.message;
    } finally {
      loading.value = false;
    }
  }

  void _filterChanged() {
    page.value = 1;
    unawaited(reload());
  }

  void setOpenedBy(String value) {
    openedBy.value = value;
    _filterChanged();
  }

  void setStatus(String value) {
    status.value = value;
    _filterChanged();
  }

  void setRejects(String value) {
    rejects.value = value;
    _filterChanged();
  }

  void setFrom(String value) {
    from.value = value;
    _filterChanged();
  }

  void setTo(String value) {
    to.value = value;
    _filterChanged();
  }

  void clearFilters() {
    openedBy.value = '';
    status.value = '';
    rejects.value = '';
    from.value = '';
    to.value = '';
    _filterChanged();
  }

  void goToPage(int target) {
    if (target < 1 || target > totalPages) return;
    page.value = target;
    unawaited(reload());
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
