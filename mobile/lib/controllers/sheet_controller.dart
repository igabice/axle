import 'dart:async';

import 'package:get/get.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../core/api/api_client.dart';
import '../core/utils/formatters.dart';
import '../core/utils/uuid.dart';
import '../data/models/records.dart';
import '../data/models/session.dart';
import '../data/services/write_queue.dart';

/// The floor sheet: who is signed in, which sheet is open, and what has not
/// reached the server yet.
class SheetController extends GetxController {
  SheetController({ApiClient? api, SharedPreferences? prefs, WriteQueue? queue})
    : _api = api ?? Get.find<ApiClient>(),
      _prefs = prefs ?? Get.find<SharedPreferences>(),
      _queue = queue ?? Get.find<WriteQueue>();

  final ApiClient _api;
  final SharedPreferences _prefs;
  final WriteQueue _queue;

  final Rx<SessionRecord?> session = Rx<SessionRecord?>(null);
  final RxBool busy = false.obs;
  final RxBool syncing = false.obs;
  final RxnString error = RxnString();
  final RxnString notice = RxnString();
  final RxInt pending = 0.obs;

  final RxString draftDate = RxString(todayDateString());
  final RxString draftShift = RxString('day');
  final RxString draftWheelset = RxString('R');
  final RxBool draftStartup = false.obs;
  final RxList<ShiftSheet> shiftSheets = <ShiftSheet>[].obs;
  final Rx<ShiftSheet?> ownOpenSheet = Rx<ShiftSheet?>(null);
  String? _ownerId;
  int _ownSheetRequest = 0;

  Future<void> restore() async {
    pending.value = _queue.length;
    final id = _prefs.getString('current_session');
    if (_api.token != null && id != null) {
      try {
        await refreshSession();
      } catch (_) {
        // Offline, or the sheet was voided elsewhere. The id stays so a
        // later refresh can pick it up.
      }
    }
    if (_api.token != null && _queue.isNotEmpty) unawaited(sync());
  }

  Future<void> onSignedIn() async {
    pending.value = _queue.length;
    if (session.value == null && _prefs.getString('current_session') != null) {
      try {
        await refreshSession();
      } catch (_) {
        session.value = null;
      }
    }
    if (_queue.isNotEmpty) unawaited(sync());
  }

  void resetForSignOut() {
    session.value = null;
    _ownSheetRequest += 1;
    ownOpenSheet.value = null;
    _ownerId = null;
    shiftSheets.clear();
    error.value = null;
    notice.value = null;
    pending.value = _queue.length;
    unawaited(_prefs.remove('current_session'));
  }

  Future<void> refreshSession() async {
    final id = session.value?.header.id ?? _prefs.getString('current_session');
    if (id == null) return;
    final json = await _api.getSession(id);
    await _applySession(json);
  }

  Future<void> adoptSession(String id) async {
    final json = await _api.getSession(id);
    await _applySession(json);
  }

  Future<SessionRecord> _applySession(Map<String, dynamic> json) async {
    final record = SessionRecord.fromJson(json);
    session.value = record;
    await _prefs.setString('current_session', record.header.id);
    return record;
  }

  void setDraftDate(String value) {
    draftDate.value = value;
    unawaited(loadShiftSheets());
  }

  void setDraftShift(String value) {
    draftShift.value = value;
    unawaited(loadShiftSheets());
  }

  void setDraftWheelset(String value) {
    draftWheelset.value = value;
  }

  void setDraftStartup(bool value) {
    draftStartup.value = value;
  }

  /// Drops the reminder right away when the open sheet closes. A later refresh
  /// cannot bring it back.
  void forgetOwnOpenSheet(String id) {
    if (ownOpenSheet.value?.id != id) return;
    _ownSheetRequest += 1;
    ownOpenSheet.value = null;
  }

  /// Sets the reminder from a session response, so opening a sheet does not
  /// need another request.
  void _rememberOwnOpenSheet(SessionRecord record) {
    final header = record.header;
    if (!header.isOpen) return;
    _ownSheetRequest += 1;
    ownOpenSheet.value = ShiftSheet(
      id: header.id,
      sessionDate: header.sessionDate,
      shift: header.shift,
      status: header.status,
      openedBy: null,
      startedAt: header.startedAt,
      submittedAt: header.submittedAt,
      signedAt: header.signedAt,
    );
  }

  /// Loads the signed-in user's own open sheet, if there is one. Used by the
  /// reminder banner on every main tab. Offline errors keep the last value, and
  /// an older answer never overwrites a newer one.
  Future<void> refreshOwnOpenSheet({String? userId}) async {
    if (userId != null && userId.isNotEmpty) _ownerId = userId;
    final id = _ownerId;
    if (id == null || id.isEmpty) return;
    final request = ++_ownSheetRequest;
    if (_api.token == null) {
      ownOpenSheet.value = null;
      return;
    }
    try {
      final json = await _api.listSessions(
        limit: 1,
        offset: 0,
        openedBy: id,
        status: 'open',
      );
      if (request != _ownSheetRequest) return;
      final raw = json['sessions'];
      final rows = raw is List<dynamic>
          ? raw
                .whereType<Map<String, dynamic>>()
                .map(QueueRow.fromJson)
                .toList(growable: false)
          : const <QueueRow>[];
      ownOpenSheet.value = rows.isEmpty ? null : ShiftSheet.fromRow(rows.first);
    } catch (_) {
      // Keep the last known open sheet while the network is down.
    }
  }

  Future<void> loadShiftSheets() async {
    try {
      final json = await _api.sameShift(
        date: draftDate.value,
        shift: draftShift.value,
      );
      final raw = json['sheets'];
      shiftSheets.assignAll(
        raw is List<dynamic>
            ? raw
                  .whereType<Map<String, dynamic>>()
                  .map(ShiftSheet.fromJson)
                  .toList(growable: false)
            : const <ShiftSheet>[],
      );
      // The same-shift answer includes the caller's own open sheet.
      _ownSheetRequest += 1;
      final own = json['openSheet'];
      ownOpenSheet.value = own is Map<String, dynamic>
          ? ShiftSheet.fromJson(own)
          : null;
    } catch (_) {
      shiftSheets.clear();
    }
  }

  /// Opening a sheet carries a client-generated UUID, so a retried open that
  /// actually succeeded the first time resolves to the same session.
  Future<bool> openDraftSheet() {
    return openSheet(
      shift: draftShift.value,
      wheelsetSize: draftWheelset.value,
      startup: draftStartup.value,
      sessionDate: draftDate.value,
    );
  }

  Future<bool> openSheet({
    required String shift,
    required String wheelsetSize,
    required bool startup,
    String? sessionDate,
    String? templateKey,
  }) async {
    busy.value = true;
    error.value = null;
    notice.value = null;
    final clientUid = uuidV4();
    final body = <String, dynamic>{
      'clientUid': clientUid,
      'shift': shift,
      'wheelsetSize': wheelsetSize,
      'startup': startup,
      'sessionDate': ?sessionDate,
      'templateKey': ?templateKey,
    };
    try {
      final json = await _api.send('POST', '/api/sessions', body);
      _rememberOwnOpenSheet(await _applySession(json));
      pending.value = _queue.length;
      return true;
    } on NetworkException {
      await _queue.enqueue(
        PendingWrite(
          id: uuidV4(),
          kind: 'open',
          method: 'POST',
          path: '/api/sessions',
          body: body,
          sessionId: '',
        ),
      );
      pending.value = _queue.length;
      notice.value = 'Sheet queued — it will open when the network returns.';
      return false;
    } on ApiException catch (exception) {
      error.value = exception.message;
      unawaited(loadShiftSheets());
      return false;
    } finally {
      busy.value = false;
    }
  }

  Future<ScanResult> scan(String serial) async {
    final id = session.value?.header.id;
    if (id == null) {
      throw const ApiException(400, 'Open a sheet before scanning an axle.');
    }
    final json = await _api.scan(sessionId: id, serial: serial);
    return ScanResult.fromJson(json);
  }

  Future<ReadingsResult> recordReadings({
    required String unitId,
    required DueSet due,
    List<Map<String, dynamic>> readings = const <Map<String, dynamic>>[],
    List<Map<String, dynamic>> checks = const <Map<String, dynamic>>[],
    String? verdict,
    String? comment,
  }) async {
    final id = session.value?.header.id;
    if (id == null) {
      throw const ApiException(400, 'No open sheet.');
    }
    final path = '/api/sessions/$id/units/$unitId/readings';
    final body = <String, dynamic>{
      'readings': readings,
      'checks': checks,
      'verdict': ?verdict,
      'comment': ?comment,
      'enteredAtDevice': DateTime.now().toUtc().toIso8601String(),
    };

    try {
      final json = await _api.send('PUT', path, body);
      await refreshSession();
      return ReadingsResult.fromJson(json);
    } on NetworkException {
      await _queue.enqueue(
        PendingWrite(
          id: uuidV4(),
          kind: verdict == null ? 'readings' : 'verdict',
          method: 'PUT',
          path: path,
          body: body,
          sessionId: id,
        ),
      );
      pending.value = _queue.length;
      return const ReadingsResult.queued();
    }
  }

  Future<bool> submitSheet() async {
    final id = session.value?.header.id;
    if (id == null) {
      throw const ApiException(400, 'No open sheet.');
    }
    final path = '/api/sessions/$id/submit';
    try {
      final json = await _api.send('POST', path, <String, dynamic>{});
      forgetOwnOpenSheet((await _applySession(json)).header.id);
      return true;
    } on NetworkException {
      await _queue.enqueue(
        PendingWrite(
          id: uuidV4(),
          kind: 'submit',
          method: 'POST',
          path: path,
          body: const <String, dynamic>{},
          sessionId: id,
        ),
      );
      pending.value = _queue.length;
      return false;
    }
  }

  Future<bool> voidCurrent(String reason) async {
    final id = session.value?.header.id;
    if (id == null) return false;
    error.value = null;
    try {
      await _api.voidSession(sessionId: id, reason: reason);
      forgetOwnOpenSheet(id);
      // A discarded sheet is no longer the open sheet on this device.
      if (session.value?.header.id == id) await clearSession();
      return true;
    } on ApiException catch (exception) {
      error.value = exception.message;
      return false;
    } on NetworkException catch (exception) {
      error.value = exception.message;
      return false;
    }
  }

  Future<bool> recordToolChange(int? axlesSince) async {
    final id = session.value?.header.id;
    if (id == null) return false;
    error.value = null;
    notice.value = null;
    try {
      await _api.toolChange(sessionId: id, axlesSince: axlesSince);
      notice.value = 'Tool change recorded.';
      return true;
    } on ApiException catch (exception) {
      error.value = exception.message;
      return false;
    } on NetworkException catch (exception) {
      error.value = exception.message;
      return false;
    }
  }

  /// Drains the queue in order, stopping at the first write that cannot land.
  Future<void> sync() async {
    if (syncing.value || _queue.isEmpty) return;
    syncing.value = true;
    pending.value = _queue.length;
    try {
      while (_queue.isNotEmpty) {
        final write = _queue.first;
        write.attempts += 1;
        try {
          final json = await _api.send(write.method, write.path, write.body);
          if (write.kind == 'open' && json['session'] is Map<String, dynamic>) {
            _rememberOwnOpenSheet(await _applySession(json));
          }
          await _queue.removeFirst();
          pending.value = _queue.length;
        } on ApiException catch (exception) {
          // A submission that already landed is not a failure.
          if (write.kind == 'submit' && exception.status == 409) {
            await _queue.removeFirst();
            pending.value = _queue.length;
            continue;
          }
          // A queued open that meets the one-open-sheet rule: adopt the sheet
          // the user already has instead of blocking the queue for ever.
          if (write.kind == 'open' && exception.status == 409) {
            await _queue.removeFirst();
            pending.value = _queue.length;
            final details = exception.details;
            final rawId = details is Map<String, dynamic>
                ? details['sessionId']
                : null;
            final id = rawId is String ? rawId : null;
            if (id != null) {
              try {
                await adoptSession(id);
              } catch (_) {
                // The open sheet stays reachable in Records.
              }
            }
            notice.value = id != null
                ? 'You already have an open sheet. It is open now instead.'
                : 'You already have an open sheet. Submit or discard it before you open a new sheet.';
            continue;
          }
          write.lastError = exception.message;
          await _queue.save();
          error.value = exception.message;
          pending.value = _queue.length;
          break;
        } on NetworkException catch (exception) {
          write.lastError = exception.message;
          await _queue.save();
          pending.value = _queue.length;
          break;
        }
      }
      if (session.value != null) {
        try {
          await refreshSession();
        } catch (_) {
          // Reading back is optional; the writes are what must not be lost.
        }
      }
      await refreshOwnOpenSheet();
    } finally {
      syncing.value = false;
      pending.value = _queue.length;
    }
  }

  void clearNotice() {
    notice.value = null;
    error.value = null;
  }

  Future<void> clearSession() async {
    session.value = null;
    _ownSheetRequest += 1;
    ownOpenSheet.value = null;
    await _prefs.remove('current_session');
  }
}
