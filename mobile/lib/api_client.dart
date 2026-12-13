import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

/// Android emulator reaches the host machine on 10.0.2.2.
/// iOS simulator: http://127.0.0.1:4000
/// Real device on the shop network: `http://<laptop-ip>:4000`
const String apiBaseUrl = 'http://10.0.2.2:4000';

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
  ApiClient({http.Client? client}) : _client = client ?? http.Client();

  final http.Client _client;
  String? token;

  static const Duration _timeout = Duration(seconds: 12);

  Future<Map<String, dynamic>> _send(
    String method,
    String path, {
    Object? body,
  }) async {
    final uri = Uri.parse('$apiBaseUrl$path');
    final headers = <String, String>{
      'content-type': 'application/json',
      if (token != null) 'authorization': 'Bearer $token',
    };

    http.Response response;
    try {
      final request = http.Request(method, uri)..headers.addAll(headers);
      if (body != null) request.body = jsonEncode(body);
      final streamed = await _client.send(request).timeout(_timeout);
      response = await http.Response.fromStream(streamed);
    } on TimeoutException {
      throw const NetworkException('The server did not answer. Check the wifi.');
    } catch (_) {
      throw const NetworkException('No connection to the QA server.');
    }

    Map<String, dynamic> decoded = const <String, dynamic>{};
    if (response.body.isNotEmpty) {
      try {
        final parsed = jsonDecode(response.body);
        if (parsed is Map<String, dynamic>) decoded = parsed;
      } catch (_) {
        // Non-JSON bodies only matter for the status code below.
      }
    }

    if (response.statusCode >= 200 && response.statusCode < 300) {
      return decoded;
    }

    final message = decoded['error'] is String
        ? decoded['error'] as String
        : 'Request failed (${response.statusCode})';
    throw ApiException(response.statusCode, message, decoded['details']);
  }

  Future<Map<String, dynamic>> loginPin({
    required String badge,
    required String pin,
    required String deviceId,
  }) {
    return _send(
      'POST',
      '/api/auth/pin',
      body: <String, dynamic>{'badge': badge, 'pin': pin, 'deviceId': deviceId},
    );
  }

  Future<Map<String, dynamic>> getSession(String sessionId) {
    return _send('GET', '/api/sessions/$sessionId');
  }

  Future<Map<String, dynamic>> openSession({
    required String clientUid,
    required String shift,
    required String wheelsetSize,
    required bool startup,
  }) {
    return _send(
      'POST',
      '/api/sessions',
      body: <String, dynamic>{
        'clientUid': clientUid,
        'shift': shift,
        'wheelsetSize': wheelsetSize,
        'startup': startup,
      },
    );
  }

  Future<Map<String, dynamic>> scan({
    required String sessionId,
    required String serial,
  }) {
    return _send(
      'POST',
      '/api/sessions/$sessionId/scan',
      body: <String, dynamic>{'serial': serial},
    );
  }

  Future<Map<String, dynamic>> send(String method, String path, Object? body) {
    return _send(method, path, body: body);
  }
}
