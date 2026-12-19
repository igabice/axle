import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import 'package:get/get.dart';

import '../../controllers/auth_controller.dart';
import '../../controllers/sheet_controller.dart';
import '../../core/routing/app_routes.dart';
import '../../core/utils/formatters.dart';
import '../../data/models/axle_entry_args.dart';
import '../../data/models/session.dart';
import '../../widgets/app_bar_actions.dart';
import '../../widgets/app_banner.dart';
import '../../widgets/app_button.dart';
import '../../widgets/date_field.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/record_grid.dart';
import '../../widgets/section_card.dart';
import '../../widgets/status_pill.dart';
import '../../widgets/void_sheet_dialog.dart';

class SheetScreen extends StatelessWidget {
  const SheetScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final sheet = Get.find<SheetController>();
    final auth = Get.find<AuthController>();
    return Scaffold(
      appBar: AppBar(
        title: const Text('Sheet'),
        actions: const <Widget>[AppBarActions()],
      ),
      body: SafeArea(
        child: Obx(() {
          final session = sheet.session.value;
          if (session == null) {
            return _OpenSheetForm(sheet: sheet, auth: auth);
          }
          return _OpenSheetView(
            sheet: sheet,
            auth: auth,
            session: session,
            context: context,
          );
        }),
      ),
    );
  }
}

class _OpenSheetForm extends StatefulWidget {
  const _OpenSheetForm({required this.sheet, required this.auth});

  final SheetController sheet;
  final AuthController auth;

  @override
  State<_OpenSheetForm> createState() => _OpenSheetFormState();
}

class _OpenSheetFormState extends State<_OpenSheetForm> {
  @override
  void initState() {
    super.initState();
    // Load the caller's open sheet and this date/shift as soon as the form opens.
    if (widget.auth.can('sheets.open')) {
      unawaited(widget.sheet.loadShiftSheets());
    }
  }

  Future<void> _openRecord(String id) async {
    await Get.toNamed(AppRoute.record, arguments: id);
    await widget.sheet.loadShiftSheets();
  }

  Future<void> _open(BuildContext context) async {
    final sheet = widget.sheet;
    if (sheet.ownOpenSheet.value != null) return;
    if (sheet.shiftSheets.isNotEmpty) {
      final proceed = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('A sheet already exists for this date and shift'),
          content: Text(
            '${formatDate(sheet.draftDate.value)}, ${sheet.draftShift.value} shift '
            'already has ${sheet.shiftSheets.length == 1 ? 'a sheet' : '${sheet.shiftSheets.length} sheets'}. '
            'You can have only one open sheet at a time. '
            'Open the existing sheet first if it covers the same work.',
          ),
          actions: <Widget>[
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Open sheet'),
            ),
          ],
        ),
      );
      if (proceed != true) return;
    }
    await sheet.openDraftSheet();
  }

  @override
  Widget build(BuildContext context) {
    final sheet = widget.sheet;
    final auth = widget.auth;
    final theme = Theme.of(context);
    if (!auth.can('sheets.open')) {
      return ListView(
        padding: const EdgeInsets.all(16),
        children: const <Widget>[
          AppBanner(
            tone: BannerTone.warning,
            message:
                'Recording needs an operator or supervisor login. '
                'Quality, audit and admin logins can review, sign and export, but not record.',
          ),
        ],
      );
    }

    return RefreshIndicator(
      onRefresh: sheet.loadShiftSheets,
      child: Obx(
        () => ListView(
          padding: const EdgeInsets.all(16),
          children: <Widget>[
            Text('No sheet open', style: theme.textTheme.titleLarge),
            const SizedBox(height: 6),
            Text(
              'Open a sheet before scanning. One sheet holds three groups of ten axles. '
              'Every tenth axle is measured in full; the other nine get one verdict.',
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: 16),
            SectionCard(
              title: 'Sheet header',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  DatePickerField(
                    label: 'Date',
                    value: sheet.draftDate.value,
                    onChanged: sheet.setDraftDate,
                  ),
                  const SizedBox(height: 12),
                  Text('Shift', style: theme.textTheme.labelLarge),
                  const SizedBox(height: 6),
                  SegmentedButton<String>(
                    segments: const <ButtonSegment<String>>[
                      ButtonSegment<String>(value: 'day', label: Text('Day')),
                      ButtonSegment<String>(
                        value: 'afternoon',
                        label: Text('Afternoon'),
                      ),
                    ],
                    selected: <String>{sheet.draftShift.value},
                    onSelectionChanged: (selection) =>
                        sheet.setDraftShift(selection.first),
                  ),
                  const SizedBox(height: 14),
                  Text('Wheelset size', style: theme.textTheme.labelLarge),
                  const SizedBox(height: 6),
                  SegmentedButton<String>(
                    segments: const <ButtonSegment<String>>[
                      ButtonSegment<String>(value: 'R', label: Text('Regular')),
                      ButtonSegment<String>(
                        value: 'OS',
                        label: Text('Oversize'),
                      ),
                    ],
                    selected: <String>{sheet.draftWheelset.value},
                    onSelectionChanged: (selection) =>
                        sheet.setDraftWheelset(selection.first),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Drives the wheel seat tolerance: R 8.735–8.765, OS 8.860–8.890.',
                    style: theme.textTheme.bodySmall,
                  ),
                  const SizedBox(height: 4),
                  SwitchListTile(
                    value: sheet.draftStartup.value,
                    onChanged: sheet.setDraftStartup,
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Start-up / first-off check'),
                    subtitle: const Text(
                      'Forces a full check on the first axle.',
                    ),
                  ),
                ],
              ),
            ),
            if (sheet.ownOpenSheet.value != null)
              SectionCard(
                title: 'You already have an open sheet',
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    const Text(
                      'Submit or discard it before you open a new sheet.',
                    ),
                    const SizedBox(height: 6),
                    ListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      leading: const Icon(Icons.description_outlined),
                      title: Text(
                        '${formatDate(sheet.ownOpenSheet.value!.sessionDate)}'
                        '${sheet.ownOpenSheet.value!.shift == null ? '' : ', ${sheet.ownOpenSheet.value!.shift} shift'}',
                      ),
                      subtitle: Text(
                        '${sheet.ownOpenSheet.value!.statusLabel} · started '
                        '${formatDateTime(sheet.ownOpenSheet.value!.startedAt)}',
                      ),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => _openRecord(sheet.ownOpenSheet.value!.id),
                    ),
                  ],
                ),
              ),
            if (sheet.ownOpenSheet.value == null &&
                sheet.shiftSheets.isNotEmpty)
              SectionCard(
                title: sheet.shiftSheets.length == 1
                    ? 'A sheet already exists for this date and shift'
                    : '${sheet.shiftSheets.length} sheets already exist for this date and shift',
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    const Text(
                      'You can have only one open sheet at a time. '
                      'Open the existing sheet first if it covers the same work.',
                    ),
                    const SizedBox(height: 6),
                    for (final existing in sheet.shiftSheets)
                      ListTile(
                        dense: true,
                        contentPadding: EdgeInsets.zero,
                        leading: const Icon(Icons.description_outlined),
                        title: Text(existing.openedBy ?? 'Unknown opener'),
                        subtitle: Text(
                          '${existing.statusLabel} · started ${formatDateTime(existing.startedAt)}',
                        ),
                        trailing: const Icon(Icons.chevron_right),
                        onTap: () => _openRecord(existing.id),
                      ),
                  ],
                ),
              ),
            Obx(() {
              final notice = sheet.notice.value;
              if (notice == null) return const SizedBox.shrink();
              return AppBanner(message: notice, tone: BannerTone.info);
            }),
            Obx(() {
              final error = sheet.error.value;
              if (error == null) return const SizedBox.shrink();
              return AppBanner(message: error, tone: BannerTone.error);
            }),
            const SizedBox(height: 4),
            Obx(
              () => AppButton(
                label: 'Open sheet',
                busyLabel: 'Opening…',
                busy: sheet.busy.value,
                icon: Icons.add_box_outlined,
                onPressed: sheet.ownOpenSheet.value == null
                    ? () => _open(context)
                    : null,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _OpenSheetView extends StatelessWidget {
  const _OpenSheetView({
    required this.sheet,
    required this.auth,
    required this.session,
    required this.context,
  });

  final SheetController sheet;
  final AuthController auth;
  final SessionRecord session;
  final BuildContext context;

  Future<void> _refresh() async {
    try {
      await sheet.refreshSession();
    } catch (error) {
      if (context.mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Could not refresh: $error')));
      }
    }
  }

  Future<void> _submit() async {
    final next = await Get.toNamed<dynamic>(AppRoute.summary);
    if (next == 'new') {
      await sheet.clearSession();
    }
  }

  Future<void> _scan() async {
    await Get.toNamed<dynamic>(AppRoute.scan);
  }

  Future<void> _editUnit(UnitRecord unit) async {
    if (!session.header.isOpen || !auth.can('sheets.enter')) return;
    if (unit.due == null) {
      Get.snackbar(
        'Cannot edit',
        'This unit has no due snapshot, so it cannot be edited here.',
      );
      return;
    }
    final args = AxleEntryArgs.fromUnit(unit);
    await Get.toNamed<dynamic>(
      AppRoute.axleEntry(fullCheck: unit.isFullCheck),
      arguments: args,
    );
  }

  Future<void> _discard() async {
    final reason = await showVoidSheetDialog(
      context,
      title: session.header.status == 'open'
          ? 'Discard this open sheet?'
          : 'Void this sheet?',
    );
    if (reason == null) return;
    await sheet.voidCurrent(reason);
  }

  Future<void> _toolChange() async {
    final controller = TextEditingController();
    final result = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Record a tool change'),
        content: TextField(
          controller: controller,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(
            labelText: 'Axles since the last tool change (optional)',
          ),
        ),
        actions: <Widget>[
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Record'),
          ),
        ],
      ),
    );
    final axles = int.tryParse(controller.text.trim());
    controller.dispose();
    if (result == true) await sheet.recordToolChange(axles);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final header = session.header;
    final canEnter = auth.can('sheets.enter') && header.isOpen;
    final canScan = canEnter && session.nextSlot != null;
    final ownOpen =
        header.status == 'open' &&
        header.openedBy != null &&
        header.openedBy == auth.user.value?.id;
    final canDiscardOwn =
        ownOpen && auth.canAny(const <String>['sheets.open', 'sheets.enter']);
    final canVoid =
        (auth.can('sheets.void') &&
            (header.status == 'open' || header.status == 'submitted')) ||
        canDiscardOwn;

    return Column(
      children: <Widget>[
        Expanded(
          child: RefreshIndicator(
            onRefresh: _refresh,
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
                        session.template.title,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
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
                            label: 'Operator',
                            value: header.operatorInitial ?? '—',
                          ),
                          MetaItem(
                            label: 'Axles',
                            value:
                                '${session.axleCount} / ${session.totalSlots}',
                          ),
                          MetaItem(
                            label: 'Rejects',
                            value: '${session.rejectCount}',
                            emphasise: session.rejectCount > 0,
                          ),
                        ],
                      ),
                      if (canVoid || auth.can('sheets.enter')) ...<Widget>[
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: <Widget>[
                            if (auth.can('sheets.enter') &&
                                header.status == 'open')
                              OutlinedButton.icon(
                                onPressed: _toolChange,
                                icon: const Icon(
                                  Icons.build_outlined,
                                  size: 18,
                                ),
                                label: const Text('Tool change'),
                              ),
                            if (canVoid)
                              OutlinedButton.icon(
                                onPressed: _discard,
                                icon: const Icon(Icons.block, size: 18),
                                label: Text(
                                  header.status == 'open'
                                      ? 'Discard sheet'
                                      : 'Void sheet',
                                ),
                              ),
                          ],
                        ),
                      ],
                    ],
                  ),
                ),
                if (isStaleOpen(header.startedAt))
                  AppBanner(
                    tone: BannerTone.warning,
                    message:
                        'This sheet has been open for ${formatAge(header.startedAt)}. '
                        'Submit it if the work is done, or discard it if it was opened by mistake.',
                  ),
                Obx(() {
                  final notice = sheet.notice.value;
                  if (notice == null) return const SizedBox.shrink();
                  return AppBanner(message: notice, tone: BannerTone.info);
                }),
                Obx(() {
                  final error = sheet.error.value;
                  if (error == null) return const SizedBox.shrink();
                  return AppBanner(message: error, tone: BannerTone.error);
                }),
                RecordGrid(
                  session: session,
                  highlightNext: header.isOpen,
                  onUnitTap: canEnter ? _editUnit : null,
                  onEmptySlotTap: canScan ? (_, _) => _scan() : null,
                ),
                const SizedBox(height: 8),
                if (session.globalNotes.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(left: 4, bottom: 8),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text('Sheet notes', style: theme.textTheme.labelMedium),
                        const SizedBox(height: 4),
                        for (final note in session.globalNotes)
                          Text(
                            '• $note',
                            style: theme.textTheme.bodySmall?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                      ],
                    ),
                  ),
                if (session.units.isEmpty)
                  const EmptyState(
                    title: 'No axles on this sheet yet',
                    hint:
                        'Scan the first axle to begin the first group of ten.',
                    icon: Icons.qr_code_scanner,
                  ),
              ],
            ),
          ),
        ),
        Container(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 16),
          decoration: const BoxDecoration(
            color: Colors.white,
            border: Border(top: BorderSide(color: brandBorder)),
          ),
          child: Row(
            children: <Widget>[
              Expanded(
                flex: 3,
                child: AppButton(
                  label: canScan
                      ? 'Scan next axle'
                      : (session.nextSlot == null ? 'Sheet full' : 'Scan axle'),
                  icon: Icons.qr_code_scanner,
                  onPressed: canScan ? _scan : null,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                flex: 2,
                child: AppButton(
                  label: 'Submit',
                  icon: Icons.fact_check_outlined,
                  style: AppButtonStyle.outlined,
                  onPressed: _submit,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
