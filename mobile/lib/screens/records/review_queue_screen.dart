import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import 'package:get/get.dart';

import '../../controllers/auth_controller.dart';
import '../../controllers/review_queue_controller.dart';
import '../../core/routing/app_routes.dart';
import '../../core/utils/formatters.dart';
import '../../data/models/records.dart';
import '../../widgets/app_bar_actions.dart';
import '../../widgets/app_banner.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/open_sheet_fab.dart';
import '../../widgets/open_sheet_reminder.dart';
import '../../widgets/status_pill.dart';
import '../../widgets/void_sheet_dialog.dart';

class ReviewQueueScreen extends StatelessWidget {
  const ReviewQueueScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = Get.find<ReviewQueueController>();
    final auth = Get.find<AuthController>();
    final canVoid = auth.can('sheets.void');
    final canOpenSheet = auth.canAny(const <String>[
      'sheets.open',
      'sheets.enter',
    ]);

    return Scaffold(
      floatingActionButton: canOpenSheet ? const OpenSheetFab() : null,
      appBar: AppBar(
        title: const Text('Review queue'),
        actions: <Widget>[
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
                  'Sheets submitted from the floor and awaiting review. Rejects are marked in red.',
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: 12),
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
                else if (rows.isEmpty)
                  const EmptyState(
                    title: 'Nothing is waiting for review',
                    hint:
                        'Submitted sheets appear here as soon as the operator closes a session on the floor.',
                    icon: Icons.fact_check_outlined,
                  )
                else
                  for (final row in rows)
                    _QueueCard(
                      row: row,
                      canVoid: canVoid,
                      onOpen: () =>
                          Get.toNamed(AppRoute.record, arguments: row.id),
                      onVoid: () async {
                        final reason = await showVoidSheetDialog(
                          context,
                          title: 'Void this sheet?',
                        );
                        if (reason == null) return;
                        await controller.voidSheet(row.id, reason);
                      },
                    ),
              ],
            ),
          );
        }),
      ),
    );
  }
}

class _QueueCard extends StatelessWidget {
  const _QueueCard({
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
    return Card(
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(
          color: row.hasRejects
              ? failColor.withValues(alpha: 0.55)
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
                '${row.shift ?? '—'} shift · ${row.wheelsetSize ?? '—'} · '
                '${row.documentNumber} rev ${row.documentRevision}',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 16,
                runSpacing: 6,
                children: <Widget>[
                  Text('Operator ${row.operatorInitial ?? '—'}'),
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
              if (canVoid) ...<Widget>[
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
