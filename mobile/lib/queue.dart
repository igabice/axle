import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// One write that has not reached the server yet.
///
/// The queue is persisted before anything is attempted, so killing the app
/// never loses a reading. Order is preserved: a submission never overtakes the
/// readings that belong to it.
class PendingWrite {
  PendingWrite({
    required this.id,
    required this.kind,
    required this.method,
    required this.path,
    required this.body,
    required this.sessionId,
    this.lastError,
  });

  factory PendingWrite.fromJson(Map<String, dynamic> json) {
    return PendingWrite(
      id: json['id'] as String,
      kind: json['kind'] as String,
      method: json['method'] as String,
      path: json['path'] as String,
      body: (json['body'] as Map<String, dynamic>?) ?? <String, dynamic>{},
      sessionId: (json['sessionId'] as String?) ?? '',
      lastError: json['lastError'] as String?,
    );
  }

  final String id;
  final String kind; // 'open' | 'readings' | 'verdict' | 'submit'
  final String method;
  final String path;
  final Map<String, dynamic> body;
  final String sessionId;
  String? lastError;
  int attempts = 0;

  Map<String, dynamic> toJson() => <String, dynamic>{
        'id': id,
        'kind': kind,
        'method': method,
        'path': path,
        'body': body,
        'sessionId': sessionId,
        'lastError': lastError,
      };
}

class WriteQueue {
  WriteQueue(this._prefs) {
    _read();
  }

  static const String _key = 'pending_writes';

  final SharedPreferences _prefs;
  final List<PendingWrite> _items = <PendingWrite>[];

  static Future<WriteQueue> load() async {
    final prefs = await SharedPreferences.getInstance();
    return WriteQueue(prefs);
  }

  List<PendingWrite> get items => List<PendingWrite>.unmodifiable(_items);
  int get length => _items.length;
  bool get isEmpty => _items.isEmpty;
  bool get isNotEmpty => _items.isNotEmpty;
  PendingWrite get first => _items.first;

  void _read() {
    final raw = _prefs.getString(_key);
    if (raw == null || raw.isEmpty) return;
    try {
      final decoded = jsonDecode(raw);
      if (decoded is List<dynamic>) {
        for (final entry in decoded) {
          if (entry is Map<String, dynamic>) {
            _items.add(PendingWrite.fromJson(entry));
          }
        }
      }
    } catch (_) {
      // A corrupt queue is not worth crashing over; the operator can rescan.
      _items.clear();
    }
  }

  Future<void> enqueue(PendingWrite write) async {
    _items.add(write);
    await save();
  }

  Future<void> removeFirst() async {
    if (_items.isNotEmpty) _items.removeAt(0);
    await save();
  }

  Future<void> clear() async {
    _items.clear();
    await save();
  }

  Future<void> save() async {
    final encoded = jsonEncode(
      _items.map((item) => item.toJson()).toList(growable: false),
    );
    await _prefs.setString(_key, encoded);
  }
}
