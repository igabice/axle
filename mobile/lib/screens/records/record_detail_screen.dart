import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../controllers/auth_controller.dart';
import '../../controllers/record_detail_controller.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/formatters.dart';
import '../../data/models/audit_event.dart';
import '../../data/models/session.dart';
import '../../widgets/app_banner.dart';
import '../../widgets/app_button.dart';
import '../../widgets/confirm_note_dialog.dart';
import '../../widgets/record_grid.dart';
import '../../widgets/section_card.dart';
import '../../widgets/serial_barcode.dart';
import '../../widgets/status_pill.dart';
import '../../widgets/void_sheet_dialog.dart';

class RecordDetailScreen extends StatelessWidget {
  const RecordDetailScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = Get.find<RecordDetailController>();
    final auth = Get.find<AuthController>();
    final theme = Theme.of(context);

    return Scaffold(
      appBar: AppBar(
        title: Obx(() {
          final header = controller.record.value?.header;
          if (header == null) return const Text('Record');
          return Text(
            '${header.documentNumber} · ${formatDate(header.sessionDate)}',
            overflow: TextOverflow.ellipsis,
          );
        }),
      ),
      body: SafeArea(
        child: Obx(() {
          final record = controller.record.value;
          if (record == null) {
            if (controller.loading.value) {
              return const Center(child: CircularProgressIndicator());
            }
            return ListView(
              padding: const EdgeInsets.all(16),
              children: <Widget>[
                AppBanner(
                  message:
                      controller.loadError.value ??
                      'Could not load this sheet.',
                  tone: BannerTone.error,
                ),
                AppButton(
                  label: 'Try again',
                  style: AppButtonStyle.outlined,
                  onPressed: controller.reload,
                ),
              ],
            );
          }

          final header = record.header;
          final canSign = auth.can('sheets.sign');
          final canExport = auth.can('records.export');
          final canVoid = auth.can('sheets.void');
          final ownOpen =
              header.status == 'open' &&
              header.openedBy != null &&
              header.openedBy == auth.user.value?.id;
          final canDiscardOwn =
              ownOpen &&
              auth.canAny(const <String>['sheets.open', 'sheets.enter']);
          final canDiscard = canVoid || canDiscardOwn;
          final canAudit = auth.can('audit.read');
          final canEnter = auth.can('sheets.enter');
          final selected = controller.selectedUnit;

          return RefreshIndicator(
            onRefresh: controller.reload,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: <Widget>[
                SectionCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Row(
                        children: <Widget>[
                          Expanded(
                            child: Text(
                              '${header.documentNumber}  ·  rev ${header.documentRevision}',
                              style: theme.textTheme.titleMedium,
                            ),
                          ),
                          StatusPill(status: header.status),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text(
                        record.template.title,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                      if (record.template.document.controlNote !=
                          null) ...<Widget>[
                        const SizedBox(height: 2),
                        Text(
                          record.template.document.controlNote!,
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                      ],
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 20,
                        runSpacing: 10,
                        children: <Widget>[
                          MetaItem(
                            label: 'Date',
                            value: formatDate(header.sessionDate),
                          ),
                          MetaItem(label: 'Shift', value: header.shift ?? '—'),
                          MetaItem(
                            label: 'Wheelset',
                            value: header.wheelsetSize ?? '—',
                          ),
                          MetaItem(
                            label: 'Operator initial',
                            value: header.operatorInitial ?? '—',
                          ),
                          MetaItem(
                            label: 'Axles recorded',
                            value:
                                '${record.axleCount} of ${record.totalSlots}',
                          ),
                          MetaItem(
                            label: 'Rejects',
                            value: '${record.rejectCount}',
                            emphasise: record.rejectCount > 0,
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                if (isStaleOpen(header.startedAt) && header.status == 'open')
                  AppBanner(
                    tone: BannerTone.warning,
                    message:
                        'This sheet has been open for ${formatAge(header.startedAt)}. '
                        'Submit it if the work is done, or discard it if it was opened by mistake.',
                  ),
                if (controller.notice.value != null)
                  AppBanner(
                    message: controller.notice.value!,
                    tone: BannerTone.success,
                  ),
                if (controller.actionError.value != null)
                  AppBanner(
                    message: controller.actionError.value!,
                    tone: BannerTone.error,
                  ),
                if (controller.exportError.value != null)
                  AppBanner(
                    message: controller.exportError.value!,
                    tone: BannerTone.error,
                  ),
                if (header.status == 'open' && canEnter)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: AppButton(
                      label: 'Continue on sheet',
                      icon: Icons.edit_outlined,
                      onPressed: controller.continueOnSheet,
                    ),
                  ),
                if (canExport || canDiscard) ...<Widget>[
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: Wrap(
                      spacing: 10,
                      runSpacing: 8,
                      children: <Widget>[
                        if (canExport)
                          OutlinedButton.icon(
                            onPressed:
                                controller.exporting.value ||
                                    header.status == 'open'
                                ? null
                                : controller.exportPdf,
                            icon: controller.exporting.value
                                ? const SizedBox(
                                    width: 16,
                                    height: 16,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                    ),
                                  )
                                : const Icon(Icons.picture_as_pdf_outlined),
                            label: Text(
                              controller.exporting.value
                                  ? 'Preparing PDF…'
                                  : 'Export PDF',
                            ),
                          ),
                        if (canDiscard &&
                            (header.status == 'open' ||
                                header.status == 'submitted'))
                          OutlinedButton.icon(
                            onPressed: () async {
                              final reason = await showVoidSheetDialog(
                                context,
                                title: header.status == 'open'
                                    ? 'Discard this open sheet?'
                                    : 'Void this sheet?',
                              );
                              if (reason == null) return;
                              await controller.voidSheet(reason);
                            },
                            icon: const Icon(Icons.block, size: 18),
                            label: Text(
                              header.status == 'open'
                                  ? 'Discard sheet'
                                  : 'Void sheet',
                            ),
                          ),
                      ],
                    ),
                  ),
                ],
                RecordGrid(
                  session: record,
                  selectedUnitId: controller.selectedUnitId.value,
                  onUnitTap: (unit) => controller.selectUnit(unit.id),
                ),
                const SizedBox(height: 12),
                if (selected != null)
                  _UnitDetail(unit: selected)
                else
                  Text(
                    'Select an axle to see its readings. Position 1 of each group is '
                    'measured in full; positions 2–10 are recorded on the verso with a single verdict.',
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                const SizedBox(height: 12),
                SectionCard(
                  title: 'Notes on this form',
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      for (final note in record.globalNotes)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 4),
                          child: Text(
                            '• $note',
                            style: theme.textTheme.bodySmall,
                          ),
                        ),
                      const SizedBox(height: 6),
                      Text(
                        'Record hash: ${header.recordHash ?? 'not hashed'}',
                        style: theme.textTheme.bodySmall,
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Signed copies export as PDF/A: ${header.documentNumber} rev '
                        '${header.documentRevision}, both pages, with the record id, revision, '
                        'signature block and hash.',
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
                if (canSign ||
                    (canVoid &&
                        (header.status == 'open' ||
                            header.status == 'submitted')))
                  _SignOffCard(controller: controller, canSign: canSign),
                _SignatureTrail(signatures: record.signatures),
                if (canAudit) _AuditTrail(events: controller.audit),
                const SizedBox(height: 20),
              ],
            ),
          );
        }),
      ),
    );
  }
}

class _SignOffCard extends StatelessWidget {
  const _SignOffCard({required this.controller, required this.canSign});

  final RecordDetailController controller;
  final bool canSign;

  Future<void> _confirmSign(BuildContext context, String meaning) async {
    final approved = meaning == 'approved';
    final comment = await showConfirmNoteDialog(
      context,
      title: approved ? 'Approve this sheet?' : 'Mark sheet reviewed?',
      message: approved
          ? 'The sheet is approved and closed. It cannot change after this. '
                'Add a comment to explain your approval.'
          : 'Your signature stores your name, role, time and hash. '
                'Add a comment to explain your review.',
      confirmLabel: approved ? 'Approve' : 'Mark reviewed',
      noteLabel: approved
          ? 'Approver comment (optional)'
          : 'Reviewer comment (optional)',
    );
    if (comment == null) return;
    await controller.sign(meaning, comment: comment.isEmpty ? null : comment);
  }

  @override
  Widget build(BuildContext context) {
    final record = controller.record.value;
    if (record == null) return const SizedBox.shrink();
    final status = record.header.status;
    final theme = Theme.of(context);

    return SectionCard(
      title: 'Sign-off',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            switch (status) {
              'signed' => 'Approved and closed. The record cannot change now.',
              'void' => 'This sheet was voided.',
              'open' => 'The operator has not submitted this sheet yet.',
              _ =>
                'Review the readings, then mark the sheet reviewed or approve it.',
            },
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: 10),
          Row(
            children: <Widget>[
              Expanded(
                child: AppButton(
                  label: controller.signingMeaning.value == 'reviewed'
                      ? 'Saving…'
                      : 'Mark reviewed',
                  style: AppButtonStyle.outlined,
                  onPressed:
                      !canSign ||
                          controller.signingMeaning.value != null ||
                          status != 'submitted'
                      ? null
                      : () => _confirmSign(context, 'reviewed'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: AppButton(
                  label: controller.signingMeaning.value == 'approved'
                      ? 'Approving…'
                      : 'Approve',
                  busy: controller.signingMeaning.value == 'approved',
                  onPressed:
                      !canSign ||
                          controller.signingMeaning.value != null ||
                          status != 'submitted'
                      ? null
                      : () => _confirmSign(context, 'approved'),
                ),
              ),
            ],
          ),
          if (!canSign) ...<Widget>[
            const SizedBox(height: 6),
            Text(
              'Your role cannot sign quality records.',
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _SignatureTrail extends StatelessWidget {
  const _SignatureTrail({required this.signatures});

  final List<SignatureRecord> signatures;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SectionCard(
      title: 'Signature trail',
      child: signatures.isEmpty
          ? Text(
              'No signatures yet.',
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            )
          : Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                for (final signature in signatures)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Row(
                          children: <Widget>[
                            Text(
                              signature.meaning,
                              style: theme.textTheme.labelLarge?.copyWith(
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            const Spacer(),
                            Text(
                              formatDateTime(signature.signedAt),
                              style: theme.textTheme.bodySmall,
                            ),
                          ],
                        ),
                        Text(
                          signature.signerName,
                          style: theme.textTheme.bodyMedium,
                        ),
                        Text(
                          '${signature.role} · ${signature.method}'
                          '${signature.recordHash == null ? '' : ' · ${signature.recordHash!.substring(0, signature.recordHash!.length < 12 ? signature.recordHash!.length : 12)}'}',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                        if (signature.comment?.isNotEmpty == true)
                          Padding(
                            padding: const EdgeInsets.only(top: 4),
                            child: Text(
                              signature.comment!,
                              style: theme.textTheme.bodySmall,
                            ),
                          ),
                      ],
                    ),
                  ),
              ],
            ),
    );
  }
}

class _AuditTrail extends StatelessWidget {
  const _AuditTrail({required this.events});

  final List<AuditEvent> events;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SectionCard(
      title: 'Audit trail',
      child: events.isEmpty
          ? Text(
              'No audit events yet.',
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            )
          : Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                for (final event in events)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 6),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        SizedBox(
                          width: 130,
                          child: Text(
                            formatDateTime(event.occurredAt),
                            style: theme.textTheme.bodySmall?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                        ),
                        Expanded(
                          child: Text(
                            '${humanise(event.action)} · ${event.actor ?? '—'}',
                            style: theme.textTheme.bodySmall,
                          ),
                        ),
                      ],
                    ),
                  ),
              ],
            ),
    );
  }
}

class _UnitDetail extends StatelessWidget {
  const _UnitDetail({required this.unit});

  final UnitRecord unit;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final due = unit.due;
    final characteristics = due?.characteristics ?? const <DueCharacteristic>[];

    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      'Group ${unit.column}, position ${unit.position} · '
                      '${unit.isFullCheck ? 'Full check — front page' : 'Follower — verso'}',
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
              VerdictBadge(verdict: unit.verdict),
            ],
          ),
          if (unit.serial != null && unit.serial!.isNotEmpty) ...<Widget>[
            const SizedBox(height: 8),
            SerialBarcode(serial: unit.serial!, height: 44),
          ],
          if (due != null && due.notes.isNotEmpty) ...<Widget>[
            const SizedBox(height: 8),
            for (final note in due.notes)
              Text(
                '• $note',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
          ],
          const SizedBox(height: 10),
          Text(
            'COMMENT',
            style: theme.textTheme.labelSmall?.copyWith(
              letterSpacing: 0.7,
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            unit.comment?.trim().isNotEmpty == true
                ? unit.comment!.trim()
                : '—',
            style: theme.textTheme.bodySmall,
          ),
          const SizedBox(height: 10),
          if (characteristics.isEmpty)
            Text(
              'No characteristic definition is stored on this unit.',
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            )
          else
            for (final characteristic in characteristics)
              _CharacteristicReadings(
                characteristic: characteristic,
                readings: unit.readings
                    .where(
                      (reading) =>
                          reading.characteristicNo == characteristic.no,
                    )
                    .toList(growable: false),
              ),
        ],
      ),
    );
  }
}

class _CharacteristicReadings extends StatelessWidget {
  const _CharacteristicReadings({
    required this.characteristic,
    required this.readings,
  });

  final DueCharacteristic characteristic;
  final List<ReadingRecord> readings;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Container(
                width: 26,
                height: 26,
                alignment: Alignment.center,
                decoration: const BoxDecoration(
                  color: fullCheckColor,
                  shape: BoxShape.circle,
                ),
                child: Text(
                  '${characteristic.no}',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      characteristic.label,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    if (characteristic.instrument != null)
                      Text(
                        characteristic.instrument!,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          if (readings.isEmpty)
            Padding(
              padding: const EdgeInsets.only(left: 34),
              child: Text(
                'Not recorded.',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            )
          else
            for (final reading in readings)
              _ReadingLine(reading: reading, characteristic: characteristic),
        ],
      ),
    );
  }
}

class _ReadingLine extends StatelessWidget {
  const _ReadingLine({required this.reading, required this.characteristic});

  final ReadingRecord reading;
  final DueCharacteristic characteristic;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    DueMeasure? measure;
    for (final candidate in characteristic.measures) {
      if (candidate.measureId == reading.measureId) measure = candidate;
    }
    final indexLabel =
        measure != null &&
            measure.readings.isNotEmpty &&
            reading.readingIndex >= 1 &&
            reading.readingIndex <= measure.readings.length
        ? measure.readings[reading.readingIndex - 1]
        : null;
    final decimals = reading.limits?.decimals ?? measure?.decimals ?? 3;
    final value = reading.value != null
        ? formatNumber(reading.value, decimals)
        : (reading.textValue ?? '—');
    final tolerance =
        reading.limits?.toleranceLabel ?? measure?.toleranceLabel ?? '—';
    final result = reading.passed == true
        ? 'Pass'
        : reading.passed == false
        ? 'Fail'
        : '—';
    final resultColor = reading.passed == true
        ? passColor
        : reading.passed == false
        ? failColor
        : theme.colorScheme.onSurfaceVariant;

    return Container(
      margin: const EdgeInsets.only(left: 34, top: 5),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
      decoration: BoxDecoration(
        color: reading.passed == false
            ? failColor.withValues(alpha: 0.06)
            : brandLightGrey,
        borderRadius: BorderRadius.circular(6),
      ),
      child: Row(
        children: <Widget>[
          SizedBox(
            width: 36,
            child: Text(reading.endSide, style: theme.textTheme.labelSmall),
          ),
          Expanded(
            flex: 2,
            child: Text(
              '${humanise(reading.measureId)}${indexLabel == null ? '' : ' ($indexLabel)'}',
              style: theme.textTheme.bodySmall,
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: theme.textTheme.bodySmall?.copyWith(
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          Expanded(
            child: Text(
              tolerance,
              style: theme.textTheme.labelSmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ),
          SizedBox(
            width: 36,
            child: Text(
              result,
              textAlign: TextAlign.right,
              style: theme.textTheme.labelSmall?.copyWith(
                color: resultColor,
                fontWeight: FontWeight.w800,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
