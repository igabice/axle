import 'dart:async';

import 'package:get/get.dart';

import '../core/api/api_client.dart';
import '../core/routing/app_routes.dart';
import '../core/services/share_service.dart';
import '../core/utils/formatters.dart';
import '../data/models/audit_event.dart';
import '../data/models/session.dart';
import 'auth_controller.dart';
import 'sheet_controller.dart';

class RecordDetailController extends GetxController {
  RecordDetailController({
    required this.id,
    ApiClient? api,
    AuthController? auth,
    ShareService? share,
  }) : _api = api ?? Get.find<ApiClient>(),
       _auth = auth ?? Get.find<AuthController>(),
       _share = share ?? ShareService.instance;

  final String id;
  final ApiClient _api;
  final AuthController _auth;
  final ShareService _share;

  final Rx<SessionRecord?> record = Rx<SessionRecord?>(null);
  final RxList<AuditEvent> audit = <AuditEvent>[].obs;
  final RxString selectedUnitId = RxString('');
  final RxBool loading = false.obs;
  final RxBool exporting = false.obs;
  final RxBool voiding = false.obs;
  final RxnString signingMeaning = RxnString();
  final RxnString loadError = RxnString();
  final RxnString actionError = RxnString();
  final RxnString exportError = RxnString();
  final RxnString notice = RxnString();

  @override
  void onInit() {
    super.onInit();
    unawaited(reload());
  }

  Future<void> reload() async {
    loading.value = true;
    loadError.value = null;
    try {
      final json = await _api.getSession(id);
      record.value = SessionRecord.fromJson(json);
      if (_auth.can('audit.read')) await _reloadAudit();
    } on ApiException catch (exception) {
      loadError.value = exception.message;
    } on NetworkException catch (exception) {
      loadError.value = exception.message;
    } finally {
      loading.value = false;
    }
  }

  Future<void> _reloadAudit() async {
    try {
      final json = await _api.sessionAudit(id);
      final raw = json['events'];
      audit.assignAll(
        raw is List<dynamic>
            ? raw
                  .whereType<Map<String, dynamic>>()
                  .map(AuditEvent.fromJson)
                  .toList(growable: false)
            : const <AuditEvent>[],
      );
    } catch (_) {
      audit.clear();
    }
  }

  void selectUnit(String unitId) {
    selectedUnitId.value = selectedUnitId.value == unitId ? '' : unitId;
  }

  UnitRecord? get selectedUnit {
    for (final unit in record.value?.units ?? const <UnitRecord>[]) {
      if (unit.id == selectedUnitId.value) return unit;
    }
    return null;
  }

  Future<void> sign(String meaning, {String? comment}) async {
    signingMeaning.value = meaning;
    actionError.value = null;
    notice.value = null;
    try {
      final json = await _api.signSession(
        sessionId: id,
        meaning: meaning,
        comment: comment,
      );
      record.value = SessionRecord.fromJson(json);
      await _reloadAudit();
      notice.value = meaning == 'approved'
          ? 'Sheet approved.'
          : 'Sheet marked reviewed.';
    } on ApiException catch (exception) {
      actionError.value = exception.message;
    } on NetworkException catch (exception) {
      actionError.value = exception.message;
    } finally {
      signingMeaning.value = null;
    }
  }

  Future<bool> voidSheet(String reason) async {
    voiding.value = true;
    actionError.value = null;
    notice.value = null;
    try {
      final json = await _api.voidSession(sessionId: id, reason: reason);
      record.value = SessionRecord.fromJson(json);
      final sheet = Get.find<SheetController>();
      if (sheet.session.value?.header.id == id) {
        await sheet.clearSession();
      } else {
        sheet.forgetOwnOpenSheet(id);
        unawaited(sheet.refreshOwnOpenSheet());
      }
      await _reloadAudit();
      notice.value = 'Sheet voided.';
      return true;
    } on ApiException catch (exception) {
      actionError.value = exception.message;
      return false;
    } on NetworkException catch (exception) {
      actionError.value = exception.message;
      return false;
    } finally {
      voiding.value = false;
    }
  }

  Future<void> exportPdf() async {
    exporting.value = true;
    exportError.value = null;
    try {
      final bytes = await _api.recordPdf(id);
      final current = record.value;
      final doc = current?.template.documentNumber.isNotEmpty == true
          ? current!.template.documentNumber
          : (current?.header.documentNumber ?? 'QAF-7.1-A31');
      final safeDoc = doc.replaceAll(RegExp(r'[^A-Za-z0-9.-]+'), '-');
      final filename = '${safeDoc}_$id.pdf';
      await _share.shareRecordPdf(
        bytes: bytes,
        filename: filename,
        text:
            'Signed Axle Manager record ${current?.header.documentNumber ?? doc}',
      );
    } on ApiException catch (exception) {
      exportError.value = exception.message;
    } on NetworkException catch (exception) {
      exportError.value = exception.message;
    } catch (_) {
      exportError.value = 'The export failed.';
    } finally {
      exporting.value = false;
    }
  }

  Future<void> continueOnSheet() async {
    actionError.value = null;
    try {
      await Get.find<SheetController>().adoptSession(id);
      Get.until((route) => route.isFirst);
      await Get.toNamed(AppRoute.sheet);
    } on ApiException catch (exception) {
      actionError.value = exception.message;
    } on NetworkException catch (exception) {
      actionError.value = exception.message;
    }
  }

  String exportFilenameHint() {
    final current = record.value;
    final doc = current?.template.documentNumber.isNotEmpty == true
        ? current!.template.documentNumber
        : (current?.header.documentNumber ?? 'QAF-7.1-A31');
    return '${doc.replaceAll(RegExp(r'[^A-Za-z0-9.-]+'), '-')}_$id.pdf';
  }

  String formatTime(String? value) => formatDateTime(value);
}
