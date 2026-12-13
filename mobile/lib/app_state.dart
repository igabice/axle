import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api_client.dart';
import 'models.dart';
import 'queue.dart';
import 'uuid.dart';

/// Everything the floor app knows: who is signed in, which sheet is open, and
/// what has not reached the server yet.
class AppState extends ChangeNotifier {
  AppState({
    required this.api,
    required this.prefs,
    required this.queue,
  });

  final ApiClient api;
  final SharedPreferences prefs;
  final WriteQueue queue;

  AuthUser? user;
  SessionRecord? session;
  bool initialising = true;
  bool busy = false;
  bool syncing = false;
  String? error;
  String? notice;

  int get pending => queue.length;
  bool get signedIn => user != null;

  static Future<AppState> bootstrap() async {
    final prefs = await SharedPreferences.getInstance();
    final queue = await WriteQueue.load();
    final state = AppState(api: ApiClient(), prefs: prefs, queue: queue);
    await state.restore();
    return state;
  }

  Future<void> restore() async {
    final token = prefs.getString('token');
    final userJson = prefs.getString('user');
    if (token != null && userJson != null) {
      api.token = token;
      try {
        user = AuthUser.fromJson(jsonDecode(userJson) as Map<String, dynamic>);
      } catch (_) {
        user = null;
      }
      final sessionId = prefs.getString('current_session');
      if (sessionId != null && user != null) {
        try {
          await refreshSession();
        } catch (_) {
          // Offline, or the sheet was voided elsewhere. The id stays so a
          // later refresh can pick it up.
        }
      }
    }
    initialising = false;
    notifyListeners();
    // Anything written before the app was closed is drained as soon as we can.
    if (queue.isNotEmpty) unawaited(sync());
  }

  Future<bool> signIn({
    required String badge,
    required String pin,
    required String deviceId,
  }) async {
    busy = true;
    error = null;
    notifyListeners();
    try {
      final json = await api.loginPin(badge: badge, pin: pin, deviceId: deviceId);
      final token = json['token'] as String;
      final userJson = json['user'] as Map<String, dynamic>;
      api.token = token;
      user = AuthUser.fromJson(userJson);
      await prefs.setString('token', token);
      await prefs.setString('user', jsonEncode(userJson));
      final sessionId = prefs.getString('current_session');
      if (sessionId != null) {
        try {
          await refreshSession();
        } catch (_) {
          session = null;
        }
      }
      if (queue.isNotEmpty) unawaited(sync());
      return true;
    } on ApiException catch (exception) {
      error = exception.message;
      return false;
    } on NetworkException catch (exception) {
      error = exception.message;
      return false;
    } finally {
      busy = false;
      notifyListeners();
    }
  }

  Future<void> signOut() async {
    api.token = null;
    user = null;
    session = null;
    await prefs.remove('token');
    await prefs.remove('user');
    await prefs.remove('current_session');
    notifyListeners();
  }

  Future<void> refreshSession() async {
    final id = session?.header.id ?? prefs.getString('current_session');
    if (id == null) return;
    final json = await api.getSession(id);
    _applySession(json);
    notifyListeners();
  }

  void _applySession(Map<String, dynamic> json) {
    session = SessionRecord.fromJson(json);
  }

  /// Opening a sheet carries a client-generated UUID, so a retried open that
  /// actually succeeded the first time resolves to the same session.
  Future<void> openSheet({
    required String shift,
    required String wheelsetSize,
    required bool startup,
  }) async {
    busy = true;
    error = null;
    notice = null;
    notifyListeners();
    final clientUid = uuidV4();
    final body = <String, dynamic>{
      'clientUid': clientUid,
      'shift': shift,
      'wheelsetSize': wheelsetSize,
      'startup': startup,
    };
    try {
      final json = await api.send('POST', '/api/sessions', body);
      _applySession(json);
      await prefs.setString('current_session', session!.header.id);
    } on NetworkException {
      await queue.enqueue(
        PendingWrite(
          id: uuidV4(),
          kind: 'open',
          method: 'POST',
          path: '/api/sessions',
          body: body,
          sessionId: '',
        ),
      );
      notice = 'Sheet queued — it will open when the network returns.';
    } finally {
      busy = false;
      notifyListeners();
    }
  }

  Future<ScanResult> scan(String serial) async {
    final id = session?.header.id;
    if (id == null) {
      throw const ApiException(400, 'Open a sheet before scanning an axle.');
    }
    final json = await api.scan(sessionId: id, serial: serial);
    return ScanResult.fromJson(json);
  }

  Future<ReadingsResult> recordReadings({
    required String unitId,
    required DueSet due,
    List<Map<String, dynamic>> readings = const <Map<String, dynamic>>[],
    List<Map<String, dynamic>> checks = const <Map<String, dynamic>>[],
    String? verdict,
  }) async {
    final id = session?.header.id;
    if (id == null) {
      throw const ApiException(400, 'No open sheet.');
    }
    final path = '/api/sessions/$id/units/$unitId/readings';
    final body = <String, dynamic>{
      'readings': readings,
      'checks': checks,
      'verdict': ?verdict,
      'enteredAtDevice': DateTime.now().toUtc().toIso8601String(),
    };

    try {
      final json = await api.send('PUT', path, body);
      await refreshSession();
      return ReadingsResult.fromJson(json);
    } on NetworkException {
      await queue.enqueue(
        PendingWrite(
          id: uuidV4(),
          kind: verdict == null ? 'readings' : 'verdict',
          method: 'PUT',
          path: path,
          body: body,
          sessionId: id,
        ),
      );
      notifyListeners();
      return const ReadingsResult.queued();
    }
  }

  Future<bool> submitSheet() async {
    final id = session?.header.id;
    if (id == null) {
      throw const ApiException(400, 'No open sheet.');
    }
    final path = '/api/sessions/$id/submit';
    try {
      final json = await api.send('POST', path, <String, dynamic>{});
      _applySession(json);
      notifyListeners();
      return true;
    } on NetworkException {
      await queue.enqueue(
        PendingWrite(
          id: uuidV4(),
          kind: 'submit',
          method: 'POST',
          path: path,
          body: const <String, dynamic>{},
          sessionId: id,
        ),
      );
      notifyListeners();
      return false;
    }
  }

  /// Drains the queue in order, stopping at the first write that cannot land.
  Future<void> sync() async {
    if (syncing || queue.isEmpty) return;
    syncing = true;
    notifyListeners();
    var adoptedOpen = false;
    try {
      while (queue.isNotEmpty) {
        final write = queue.first;
        write.attempts += 1;
        try {
          final json = await api.send(write.method, write.path, write.body);
          if (write.kind == 'open' && json['session'] is Map<String, dynamic>) {
            _applySession(json);
            adoptedOpen = true;
          }
          await queue.removeFirst();
        } on ApiException catch (exception) {
          // A submission that already landed is not a failure.
          if (write.kind == 'submit' && exception.status == 409) {
            await queue.removeFirst();
            continue;
          }
          write.lastError = exception.message;
          await queue.save();
          error = exception.message;
          break;
        } on NetworkException catch (exception) {
          write.lastError = exception.message;
          await queue.save();
          break;
        }
      }
      if (adoptedOpen && session != null) {
        await prefs.setString('current_session', session!.header.id);
      }
      if (session != null) {
        try {
          await refreshSession();
        } catch (_) {
          // Reading back is optional; the writes are what must not be lost.
        }
      }
    } finally {
      syncing = false;
      notifyListeners();
    }
  }

  void clearNotice() {
    notice = null;
    error = null;
    notifyListeners();
  }

  void clearSession() {
    session = null;
    prefs.remove('current_session');
    notifyListeners();
  }
}
