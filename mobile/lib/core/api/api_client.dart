import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';

/// Hosted API. To use a local API instead, pass
/// `--dart-define=API_BASE_URL=http://<host>:4000`.
const String defaultApiBaseUrl = String.fromEnvironment(
  'API_BASE_URL',
  defaultValue: 'https://ronsco.invoyse.com',
);

class ApiException implements Exception {
  const ApiException(this.status, this.message, [this.details]);

  final int status;
  final String message;
  final Object? details;

  @override
  String toString() => message;
}

class NetworkException implements Exception {
  const NetworkException(this.message);

  final String message;

  @override
  String toString() => message;
}

class ApiClient {
  ApiClient({Dio? client, String? baseUrl})
    : _client = client ?? Dio(),
      baseUrl = baseUrl ?? defaultApiBaseUrl {
    _client.options = _client.options.copyWith(
      baseUrl: this.baseUrl,
      contentType: Headers.jsonContentType,
      connectTimeout: _timeout,
      receiveTimeout: _timeout,
      sendTimeout: _timeout,
      validateStatus: (_) => true,
    );
  }

  final Dio _client;
  String baseUrl;
  String? token;
  void Function()? onUnauthorized;

  static const Duration _timeout = Duration(seconds: 12);

  Future<Map<String, dynamic>> send(String method, String path, Object? body) {
    return _send(method, path, body);
  }

  Future<Map<String, dynamic>> _send(
    String method,
    String path, [
    Object? body,
  ]) async {
    final response = await _request<String>(
      method,
      path,
      body: body,
      responseType: ResponseType.plain,
    );
    return _decode(response, path);
  }

  Future<Response<T>> _request<T>(
    String method,
    String path, {
    Object? body,
    required ResponseType responseType,
  }) async {
    try {
      return await _client.request<T>(
        path,
        data: body,
        options: Options(
          method: method,
          responseType: responseType,
          headers: <String, String>{
            if (token != null) 'authorization': 'Bearer $token',
          },
        ),
      );
    } on DioException catch (error) {
      switch (error.type) {
        case DioExceptionType.connectionTimeout:
        case DioExceptionType.sendTimeout:
        case DioExceptionType.receiveTimeout:
          throw const NetworkException(
            'The server did not answer. Check the wifi.',
          );
        default:
          throw const NetworkException('No connection to the QA server.');
      }
    } catch (_) {
      throw const NetworkException('No connection to the QA server.');
    }
  }

  Map<String, dynamic> _decode(Response<Object?> response, String path) {
    final status = response.statusCode ?? 0;
    final body = _bodyText(response);
    Map<String, dynamic> decoded = const <String, dynamic>{};
    if (body.isNotEmpty) {
      try {
        final parsed = jsonDecode(body);
        if (parsed is Map<String, dynamic>) decoded = parsed;
      } catch (_) {
        // Non-JSON bodies only matter for the status code below.
      }
    }

    if (status >= 200 && status < 300) {
      return decoded;
    }

    if (status == 401 &&
        !path.startsWith('/api/auth/login') &&
        !path.startsWith('/api/auth/pin')) {
      onUnauthorized?.call();
    }

    final message = decoded['error'] is String
        ? decoded['error'] as String
        : 'Request failed ($status)';
    throw ApiException(status, message, decoded['details']);
  }

  String _bodyText(Response<Object?> response) {
    final data = response.data;
    if (data == null) return '';
    if (data is String) return data;
    if (data is List<int>) return utf8.decode(data, allowMalformed: true);
    return data.toString();
  }

  Future<Uint8List> getBytes(String path) async {
    final response = await _request<List<int>>(
      'GET',
      path,
      responseType: ResponseType.bytes,
    );
    final status = response.statusCode ?? 0;
    if (status >= 200 && status < 300) {
      return Uint8List.fromList(response.data ?? const <int>[]);
    }
    _decode(response, path);
    // Unreachable: _decode always throws on a non-2xx response.
    throw ApiException(status, '');
  }

  Future<Map<String, dynamic>> loginPin({
    required String badge,
    required String pin,
    required String deviceId,
  }) {
    return _send('POST', '/api/auth/pin', <String, dynamic>{
      'badge': badge,
      'pin': pin,
      'deviceId': deviceId,
    });
  }

  Future<Map<String, dynamic>> loginEmail({
    required String email,
    required String password,
  }) {
    return _send('POST', '/api/auth/login', <String, dynamic>{
      'email': email,
      'password': password,
    });
  }

  Future<Map<String, dynamic>> me() => _send('GET', '/api/auth/me');

  Future<Map<String, dynamic>> changePassword({
    required String currentPassword,
    required String newPassword,
  }) {
    return _send('POST', '/api/auth/change-password', <String, dynamic>{
      'currentPassword': currentPassword,
      'newPassword': newPassword,
    });
  }

  Future<Map<String, dynamic>> getInvitation(String token) {
    return _send('GET', '/api/auth/invitation/${Uri.encodeComponent(token)}');
  }

  Future<Map<String, dynamic>> acceptInvite({
    required String token,
    required String password,
  }) {
    return _send('POST', '/api/auth/accept-invite', <String, dynamic>{
      'token': token,
      'password': password,
    });
  }

  Future<Map<String, dynamic>> getSession(String sessionId) {
    return _send('GET', '/api/sessions/$sessionId');
  }

  Future<Map<String, dynamic>> openSession({
    required String clientUid,
    required String shift,
    required String wheelsetSize,
    required bool startup,
    String? sessionDate,
    String? templateKey,
  }) {
    return _send('POST', '/api/sessions', <String, dynamic>{
      'clientUid': clientUid,
      'shift': shift,
      'wheelsetSize': wheelsetSize,
      'startup': startup,
      'sessionDate': ?sessionDate,
      'templateKey': ?templateKey,
    });
  }

  Future<Map<String, dynamic>> scan({
    required String sessionId,
    required String serial,
  }) {
    return _send('POST', '/api/sessions/$sessionId/scan', <String, dynamic>{
      'serial': serial,
    });
  }

  Future<Map<String, dynamic>> saveReadings({
    required String sessionId,
    required String unitId,
    required Map<String, dynamic> body,
  }) {
    return _send(
      'PUT',
      '/api/sessions/$sessionId/units/$unitId/readings',
      body,
    );
  }

  Future<Map<String, dynamic>> submitSession(String sessionId) {
    return _send(
      'POST',
      '/api/sessions/$sessionId/submit',
      <String, dynamic>{},
    );
  }

  Future<Map<String, dynamic>> signSession({
    required String sessionId,
    required String meaning,
    String? comment,
  }) {
    return _send(
      'POST',
      '/api/sessions/$sessionId/signatures',
      <String, dynamic>{'meaning': meaning, 'comment': ?comment},
    );
  }

  Future<Map<String, dynamic>> voidSession({
    required String sessionId,
    required String reason,
  }) {
    return _send('POST', '/api/sessions/$sessionId/void', <String, dynamic>{
      'reason': reason,
    });
  }

  Future<Map<String, dynamic>> toolChange({
    required String sessionId,
    int? axlesSince,
  }) {
    return _send(
      'POST',
      '/api/sessions/$sessionId/tool-change',
      <String, dynamic>{'axlesSince': axlesSince},
    );
  }

  Future<Map<String, dynamic>> sessionAudit(String sessionId) {
    return _send('GET', '/api/sessions/$sessionId/audit');
  }

  Future<Map<String, dynamic>> listSessions({
    int limit = 25,
    int offset = 0,
    String? openedBy,
    String? status,
    String? rejects,
    String? from,
    String? to,
  }) {
    final query = <String, String>{
      'limit': '$limit',
      'offset': '$offset',
      if (openedBy != null && openedBy.isNotEmpty) 'openedBy': openedBy,
      if (status != null && status.isNotEmpty) 'status': status,
      if (rejects != null && rejects.isNotEmpty) 'rejects': rejects,
      if (from != null && from.isNotEmpty) 'from': from,
      if (to != null && to.isNotEmpty) 'to': to,
    };
    final queryString = Uri(queryParameters: query).query;
    return _send('GET', '/api/sessions?$queryString');
  }

  Future<Map<String, dynamic>> sameShift({
    required String date,
    required String shift,
  }) {
    final query = Uri(
      queryParameters: <String, String>{'date': date, 'shift': shift},
    ).query;
    return _send('GET', '/api/sessions/same-shift?$query');
  }

  Future<Map<String, dynamic>> openers() =>
      _send('GET', '/api/sessions/openers');

  Future<Map<String, dynamic>> lookupRecords(String serial) {
    final query = Uri(
      queryParameters: <String, String>{'serial': serial},
    ).query;
    return _send('GET', '/api/records?$query');
  }

  Future<Map<String, dynamic>> insights(String granularity) {
    return _send('GET', '/api/insights?granularity=$granularity');
  }

  Future<Uint8List> recordPdf(String sessionId) {
    return getBytes('/api/sessions/$sessionId/record.pdf');
  }

  Future<Map<String, dynamic>> listUsers() => _send('GET', '/api/admin/users');

  Future<Map<String, dynamic>> createUser(Map<String, dynamic> body) {
    return _send('POST', '/api/admin/users', body);
  }

  Future<Map<String, dynamic>> getUser(String id) {
    return _send('GET', '/api/admin/users/$id');
  }

  Future<Map<String, dynamic>> updateUser(
    String id,
    Map<String, dynamic> body,
  ) {
    return _send('PATCH', '/api/admin/users/$id', body);
  }

  Future<Map<String, dynamic>> listInvitations() {
    return _send('GET', '/api/admin/invitations');
  }

  Future<Map<String, dynamic>> createInvitation(Map<String, dynamic> body) {
    return _send('POST', '/api/admin/invitations', body);
  }

  Future<Map<String, dynamic>> revokeInvitation(String id) {
    return _send('DELETE', '/api/admin/invitations/$id', null);
  }

  Future<Map<String, dynamic>> emailSettings() {
    return _send('GET', '/api/admin/email');
  }

  Future<Map<String, dynamic>> listRoles() => _send('GET', '/api/admin/roles');

  Future<Map<String, dynamic>> createRole(Map<String, dynamic> body) {
    return _send('POST', '/api/admin/roles', body);
  }

  Future<Map<String, dynamic>> updateRole(
    String key,
    Map<String, dynamic> body,
  ) {
    return _send('PATCH', '/api/admin/roles/$key', body);
  }

  Future<Map<String, dynamic>> deleteRole(String key) {
    return _send('DELETE', '/api/admin/roles/$key', null);
  }

  Future<Map<String, dynamic>> permissions() {
    return _send('GET', '/api/admin/permissions');
  }
}
