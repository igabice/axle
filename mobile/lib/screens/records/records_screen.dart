import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import 'package:get/get.dart';

import '../../controllers/auth_controller.dart';
import '../../controllers/records_controller.dart';
import '../../core/routing/app_routes.dart';
import '../../core/utils/formatters.dart';
import '../../data/models/records.dart';
import '../../widgets/app_bar_actions.dart';
import '../../widgets/app_banner.dart';
import '../../widgets/date_field.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/open_sheet_fab.dart';
import '../../widgets/open_sheet_reminder.dart';
import '../../widgets/status_pill.dart';
import '../../widgets/void_sheet_dialog.dart';

class RecordsScreen extends StatelessWidget {
  const RecordsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = Get.find<RecordsController>();
    final auth = Get.find<AuthController>();
    final canVoid = auth.can('sheets.void');
    final canOpenSheet = auth.canAny(const <String>[
      'sheets.open',
      'sheets.enter',
    ]);
    final theme = Theme.of(context);

    return Scaffold(
      floatingActionButton: canOpenSheet ? const OpenSheetFab() : null,
      appBar: AppBar(
        title: const Text('Records'),
        actions: <Widget>[
          IconButton(
            tooltip: 'Record lookup',
            icon: const Icon(Icons.search),
            onPressed: () => Get.toNamed(AppRoute.lookup),
          ),
          IconButton(
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh),
            onPressed: controller.loading.value ? null : controller.reload,
          ),
          const AppBarActions(),
        ],
      ),
      body: SafeArea(
        child: Obx(() {
          final rows = controller.rows;
          return RefreshIndicator(
            onRefresh: controller.reload,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: <Widget>[
                const OpenSheetReminder(),
                Text(
                  'Every sheet in the system, newest first. Filter by who opened it, '
                  'its sign-off state, rejected axles and the sheet date.',
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: 12),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: <Widget>[
                        _DropdownField(
                          label: 'Opened by',
                          value: controller.openedBy.value,
                          items: <DropdownMenuItem<String>>[
                            const DropdownMenuItem<String>(
                              value: '',
                              child: Text('Anyone'),
                            ),
                            for (final opener in controller.openers)
                              DropdownMenuItem<String>(
                                value: opener.id,
                                child: Text(
                                  opener.name,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                          ],
                          onChanged: controller.setOpenedBy,
                        ),
                        const SizedBox(height: 10),
                        _DropdownField(
                          label: 'Sign-off',
                          value: controller.status.value,
                          items: const <DropdownMenuItem<String>>[
                            DropdownMenuItem<String>(
                              value: '',
                              child: Text('Any sign-off'),
                            ),
                            DropdownMenuItem<String>(
                              value: 'open',
                              child: Text('Open'),
                            ),
                            DropdownMenuItem<String>(
                              value: 'submitted',
                              child: Text('Awaiting review'),
                            ),
                            DropdownMenuItem<String>(
                              value: 'signed',
                              child: Text('Signed off'),
                            ),
                            DropdownMenuItem<String>(
                              value: 'void',
                              child: Text('Voided'),
                            ),
                          ],
                          onChanged: controller.setStatus,
                        ),
                        const SizedBox(height: 10),
                        _DropdownField(
                          label: 'Rejected axles',
                          value: controller.rejects.value,
                          items: const <DropdownMenuItem<String>>[
                            DropdownMenuItem<String>(
                              value: '',
                              child: Text('Any verdict'),
                            ),
                            DropdownMenuItem<String>(
                              value: 'yes',
                              child: Text('Has rejected axles'),
                            ),
                            DropdownMenuItem<String>(
                              value: 'no',
                              child: Text('No rejects'),
                            ),
                          ],
                          onChanged: controller.setRejects,
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: <Widget>[
                            Expanded(
                              child: DatePickerField(
                                label: 'Sheet date from',
                                value: controller.from.value,
                                clearable: true,
                                onChanged: controller.setFrom,
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: DatePickerField(
                                label: 'Sheet date to',
                                value: controller.to.value,
                                clearable: true,
                                onChanged: controller.setTo,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Align(
                          alignment: Alignment.centerLeft,
                          child: OutlinedButton(
                            onPressed: controller.filtered
                                ? controller.clearFilters
                                : null,
                            child: const Text('Clear filters'),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                if (controller.error.value != null)
                  AppBanner(
                    message: controller.error.value!,
                    tone: BannerTone.error,
                  ),
                if (controller.notice.value != null)
                  AppBanner(
                    message: controller.notice.value!,
                    tone: BannerTone.success,
                  ),
                if (controller.loading.value && rows.isEmpty)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 32),
                    child: Center(child: CircularProgressIndicator()),
                  )
                else if (controller.loadedOnce.value && rows.isEmpty)
                  EmptyState(
                    title: 'No sheets match these filters',
                    hint: controller.filtered
                        ? 'Widen the date range or clear a filter to see more.'
                        : 'Sheets appear here as soon as an operator opens one on the floor.',
                    icon: Icons.table_rows_outlined,
                  )
                else ...<Widget>[
                  for (final row in rows)
                    _RecordCard(
                      row: row,
                      canVoid: canVoid,
                      onOpen: () =>
                          Get.toNamed(AppRoute.record, arguments: row.id),
                      onVoid: () async {
                        final reason = await showVoidSheetDialog(
                          context,
                          title: row.status == 'open'
                              ? 'Discard this open sheet?'
                              : 'Void this sheet?',
                        );
                        if (reason == null) return;
                        await controller.voidSheet(row.id, reason);
                      },
                    ),
                  const SizedBox(height: 6),
                  Row(
                    children: <Widget>[
                      Expanded(
                        child: Text(
                          'Showing ${controller.firstRow}–${controller.lastRow} of ${controller.total.value}',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                      ),
                      OutlinedButton(
                        onPressed:
                            controller.page.value <= 1 ||
                                controller.loading.value
                            ? null
                            : () => controller.goToPage(
                                controller.page.value - 1,
                              ),
                        child: const Text('Previous'),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        'Page ${controller.page.value} of ${controller.totalPages}',
                        style: theme.textTheme.bodySmall,
                      ),
                      const SizedBox(width: 8),
                      OutlinedButton(
                        onPressed:
                            controller.page.value >= controller.totalPages ||
                                controller.loading.value
                            ? null
                            : () => controller.goToPage(
                                controller.page.value + 1,
                              ),
                        child: const Text('Next'),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          );
        }),
      ),
    );
  }
}

class _DropdownField extends StatelessWidget {
  const _DropdownField({
    required this.label,
    required this.value,
    required this.items,
    required this.onChanged,
  });

  final String label;
  final String value;
  final List<DropdownMenuItem<String>> items;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    return InputDecorator(
      decoration: InputDecoration(
        labelText: label,
        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
      ),
      child: DropdownButtonHideUnderline(
        child: DropdownButton<String>(
          value: value,
          isExpanded: true,
          items: items,
          onChanged: (next) {
            if (next != null) onChanged(next);
          },
        ),
      ),
    );
  }
}

class _RecordCard extends StatelessWidget {
  const _RecordCard({
    required this.row,
    required this.canVoid,
    required this.onOpen,
    required this.onVoid,
  });

  final QueueRow row;
  final bool canVoid;
  final VoidCallback onOpen;
  final VoidCallback onVoid;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final canVoidRow =
        canVoid && (row.status == 'open' || row.status == 'submitted');
    return Card(
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(
          color: row.hasRejects
              ? failColor.withValues(alpha: 0.5)
              : brandBorder,
        ),
      ),
      child: InkWell(
        onTap: onOpen,
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Row(
                children: <Widget>[
                  Expanded(
                    child: Text(
                      formatDate(row.sessionDate),
                      style: theme.textTheme.titleMedium,
                    ),
                  ),
                  StatusPill(status: row.status),
                ],
              ),
              const SizedBox(height: 4),
              Text(
                '${row.openedByName ?? 'Unknown'} · ${row.operatorInitial ?? '—'}',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                '${row.documentNumber} rev ${row.documentRevision}',
                style: theme.textTheme.bodySmall,
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 16,
                runSpacing: 4,
                children: <Widget>[
                  Text('${row.unitCount} axles'),
                  Text(
                    '${row.rejectCount} rejects',
                    style: TextStyle(
                      color: row.hasRejects ? failColor : null,
                      fontWeight: row.hasRejects ? FontWeight.w700 : null,
                    ),
                  ),
                  Text('Submitted ${formatDateTime(row.submittedAt)}'),
                ],
              ),
              if (canVoidRow) ...<Widget>[
                const SizedBox(height: 8),
                Align(
                  alignment: Alignment.centerRight,
                  child: OutlinedButton.icon(
                    onPressed: onVoid,
                    icon: const Icon(Icons.block, size: 17),
                    label: const Text('Void'),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
