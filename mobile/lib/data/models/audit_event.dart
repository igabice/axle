class AuditEvent {
  const AuditEvent({
    required this.id,
    required this.entity,
    required this.entityId,
    required this.action,
    required this.actor,
    required this.payload,
    required this.occurredAt,
  });

  factory AuditEvent.fromJson(Map<String, dynamic> json) {
    return AuditEvent(
      id: (json['id'] ?? '').toString(),
      entity: json['entity'] is String ? json['entity'] as String : null,
      entityId: json['entity_id'] is String
          ? json['entity_id'] as String
          : null,
      action: json['action'] is String ? json['action'] as String : '',
      actor: json['actor'] is String ? json['actor'] as String : null,
      payload: json['payload'],
      occurredAt: json['occurred_at'] is String
          ? json['occurred_at'] as String
          : null,
    );
  }

  final String id;
  final String? entity;
  final String? entityId;
  final String action;
  final String? actor;
  final Object? payload;
  final String? occurredAt;
}
