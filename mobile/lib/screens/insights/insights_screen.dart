import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../controllers/auth_controller.dart';
import '../../controllers/insights_controller.dart';
import '../../core/routing/app_routes.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/formatters.dart';
import '../../data/models/insights.dart';
import '../../widgets/app_bar_actions.dart';
import '../../widgets/app_banner.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/insights_charts.dart';
import '../../widgets/metric_tile.dart';
import '../../widgets/open_sheet_fab.dart';
import '../../widgets/open_sheet_reminder.dart';
import '../../widgets/section_card.dart';

class InsightsScreen extends StatelessWidget {
  const InsightsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = Get.find<InsightsController>();
    final auth = Get.find<AuthController>();
    final theme = Theme.of(context);
    final canOpenSheet = auth.canAny(const <String>[
      'sheets.open',
      'sheets.enter',
    ]);

    return Scaffold(
      floatingActionButton: canOpenSheet ? const OpenSheetFab() : null,
      appBar: AppBar(
        title: const Text('Insights'),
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
          final data = controller.data.value;
          return RefreshIndicator(
            onRefresh: controller.reload,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: <Widget>[
                const OpenSheetReminder(),
                SegmentedButton<String>(
                  segments: const <ButtonSegment<String>>[
                    ButtonSegment<String>(value: 'day', label: Text('Daily')),
                    ButtonSegment<String>(value: 'week', label: Text('Weekly')),
                    ButtonSegment<String>(
                      value: 'month',
                      label: Text('Monthly'),
                    ),
                  ],
                  selected: <String>{controller.granularity.value},
                  onSelectionChanged: (selection) =>
                      controller.setGranularity(selection.first),
                ),
                const SizedBox(height: 14),
                if (controller.error.value != null)
                  AppBanner(
                    message: controller.error.value!,
                    tone: BannerTone.error,
                  ),
                if (data == null)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 40),
                    child: Center(
                      child: controller.loading.value
                          ? const CircularProgressIndicator()
                          : const Text('No insight data yet.'),
                    ),
                  )
                else ...<Widget>[
                  Text(
                    '${data.rangeLabel} window ${formatDate(data.windowCurrentFrom)} – '
                    '${formatDate(data.windowCurrentTo)}, compared with '
                    '${formatDate(data.windowPreviousFrom)} – ${formatDate(data.windowPreviousTo)}.',
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: 12),
                  _TotalsGrid(
                    current: data.totalsCurrent,
                    previous: data.totalsPrevious,
                    noun: data.noun,
                  ),
                  const SizedBox(height: 4),
                  SectionCard(
                    title: 'Records per ${data.noun}',
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(
                          '${data.rangeLabel} · '
                          '${formatDate(data.windowCurrentFrom)} – '
                          '${formatDate(data.windowCurrentTo)} compared with '
                          '${formatDate(data.windowPreviousFrom)} – '
                          '${formatDate(data.windowPreviousTo)}',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                        const SizedBox(height: 8),
                        RecordsComparisonChart(buckets: data.buckets),
                      ],
                    ),
                  ),
                  SectionCard(
                    title: 'Reject rate',
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(
                          'Share of inspected axles rejected',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                        const SizedBox(height: 8),
                        RejectRateChart(buckets: data.buckets),
                      ],
                    ),
                  ),
                  SectionCard(
                    title: 'Axle verdicts',
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(
                          'Current window',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                        const SizedBox(height: 12),
                        Center(
                          child: VerdictDoughnutChart(
                            accepted: data.totalsCurrent.accepted,
                            rejected: data.totalsCurrent.rejects,
                          ),
                        ),
                      ],
                    ),
                  ),
                  _OpenSheetsCard(data: data),
                  const SizedBox(height: 8),
                  Text(
                    'Generated ${formatDateTime(data.generatedAt)}. '
                    'Open sheets are shown as of now, not as of the window.',
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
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

class _TotalsGrid extends StatelessWidget {
  const _TotalsGrid({
    required this.current,
    required this.previous,
    required this.noun,
  });

  final InsightTotals current;
  final InsightTotals previous;
  final String noun;

  String _delta(int now, int before) => percentChange(now, before);

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final rate = current.rejectRate;
    final previousRate = previous.rejectRate;
    final rateDetail = rate == null
        ? 'No axles in this window'
        : '${rate.toStringAsFixed(1)}%'
              '${previousRate == null ? '' : ' (was ${previousRate.toStringAsFixed(1)}%)'}';

    final tiles = <Widget>[
      MetricTile(
        label: 'RECORDS',
        value: formatNumber(current.records, 0),
        detail: _delta(current.records, previous.records),
      ),
      MetricTile(
        label: 'AXLES',
        value: formatNumber(current.axles, 0),
        detail: _delta(current.axles, previous.axles),
      ),
      MetricTile(
        label: 'REJECTS',
        value: formatNumber(current.rejects, 0),
        detail: _delta(current.rejects, previous.rejects),
        detailColor: current.rejects > 0 ? failColor : null,
      ),
      MetricTile(
        label: 'REJECT RATE',
        value: rate == null ? '—' : '${rate.toStringAsFixed(1)}%',
        detail: rateDetail,
        detailColor: rate != null && rate > 0 ? failColor : null,
      ),
      MetricTile(
        label: 'ACCEPTED',
        value: formatNumber(current.accepted, 0),
        detail: _delta(current.accepted, previous.accepted),
      ),
      MetricTile(
        label: 'SIGNED OFF',
        value: formatNumber(current.signed, 0),
        detail: _delta(current.signed, previous.signed),
      ),
      MetricTile(
        label: 'VOIDS',
        value: formatNumber(current.voids, 0),
        detail: _delta(current.voids, previous.voids),
        detailColor: current.voids > 0 ? brandInfoText : null,
      ),
    ];

    return LayoutBuilder(
      builder: (context, constraints) {
        final width = (constraints.maxWidth - 10) / 2;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Wrap(
              spacing: 10,
              runSpacing: 10,
              children: <Widget>[
                for (final tile in tiles) SizedBox(width: width, child: tile),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              'Previous window: ${formatNumber(previous.records, 0)} records, '
              '${formatNumber(previous.axles, 0)} axles, '
              '${formatNumber(previous.rejects, 0)} rejects, '
              '${formatNumber(previous.signed, 0)} signed.',
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        );
      },
    );
  }
}

class _OpenSheetsCard extends StatelessWidget {
  const _OpenSheetsCard({required this.data});

  final InsightsData data;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SectionCard(
      title: 'Open sheets on the floor (${data.openTotal})',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          if (data.openStaleTotal > 0)
            AppBanner(
              tone: BannerTone.warning,
              message:
                  '${data.openStaleTotal} open sheet(s) have been open for more '
                  'than 8 hours. Ask the operator to submit or discard them.',
            ),
          if (data.openSheets.isEmpty)
            const EmptyState(
              title: 'No open sheets',
              hint: 'The floor has no sheet open right now.',
              icon: Icons.inbox_outlined,
            )
          else
            for (final sheet in data.openSheets)
              InkWell(
                onTap: () => Get.toNamed(AppRoute.record, arguments: sheet.id),
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 7),
                  child: Row(
                    children: <Widget>[
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Text(
                              '${formatDate(sheet.sessionDate)} · '
                              '${sheet.shift ?? '—'} shift · '
                              '${sheet.openedBy ?? 'Unknown'}',
                              style: theme.textTheme.bodyMedium?.copyWith(
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            Text(
                              '${sheet.axles} axles · ${sheet.rejects} rejects · '
                              '${sheet.undecided} undecided · '
                              'started ${formatAge(sheet.startedAt)} ago'
                              '${sheet.stale ? ' · STALE' : ''}',
                              style: theme.textTheme.bodySmall?.copyWith(
                                color: sheet.stale
                                    ? brandInfoText
                                    : theme.colorScheme.onSurfaceVariant,
                                fontWeight: sheet.stale
                                    ? FontWeight.w700
                                    : null,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const Icon(Icons.chevron_right),
                    ],
                  ),
                ),
              ),
          if (data.openTotal > data.openSheets.length)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(
                'Showing the first ${data.openSheets.length} of ${data.openTotal}.',
                style: theme.textTheme.labelSmall,
              ),
            ),
        ],
      ),
    );
  }
}
