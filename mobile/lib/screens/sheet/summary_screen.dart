import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../controllers/summary_controller.dart';
import '../../core/theme/app_theme.dart';
import '../../data/models/session.dart';
import '../../widgets/app_banner.dart';
import '../../widgets/app_button.dart';
import '../../widgets/status_pill.dart';

class SummaryScreen extends StatelessWidget {
  const SummaryScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = Get.find<SummaryController>();
    final theme = Theme.of(context);

    return Scaffold(
      appBar: AppBar(title: const Text('Submit sheet')),
      body: SafeArea(
        child: Obx(() {
          final session = controller.sheet.session.value;
          if (session == null) {
            return const Center(child: Text('No sheet open.'));
          }
          final undecided = session.units
              .where((unit) => unit.verdict == null)
              .toList(growable: false);

          return Column(
            children: <Widget>[
              Expanded(
                child: ListView(
                  padding: const EdgeInsets.all(16),
                  children: <Widget>[
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Row(
                          children: <Widget>[
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: <Widget>[
                                  Text(
                                    session.header.documentNumber,
                                    style: theme.textTheme.titleLarge,
                                  ),
                                  Text(
                                    '${session.header.sessionDate} · '
                                    '${session.header.shift ?? '—'} shift · '
                                    'wheelset ${session.header.wheelsetSize ?? '—'}',
                                    style: theme.textTheme.bodySmall,
                                  ),
                                ],
                              ),
                            ),
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.end,
                              children: <Widget>[
                                Text(
                                  '${session.axleCount}',
                                  style: theme.textTheme.headlineSmall,
                                ),
                                const Text(
                                  'axles',
                                  style: TextStyle(fontSize: 11),
                                ),
                              ],
                            ),
                            const SizedBox(width: 16),
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.end,
                              children: <Widget>[
                                Text(
                                  '${session.rejectCount}',
                                  style: theme.textTheme.headlineSmall
                                      ?.copyWith(
                                        color: session.rejectCount > 0
                                            ? failColor
                                            : null,
                                      ),
                                ),
                                const Text(
                                  'rejects',
                                  style: TextStyle(fontSize: 11),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ),
                    if (undecided.isNotEmpty)
                      AppBanner(
                        tone: BannerTone.warning,
                        message:
                            '${undecided.length} axle(s) have no verdict yet. '
                            'Finish them before submitting.',
                      ),
                    for (final unit in session.units) _UnitRow(unit: unit),
                    if (controller.error.value != null)
                      AppBanner(
                        message: controller.error.value!,
                        tone: BannerTone.error,
                      ),
                    if (controller.done.value) ...<Widget>[
                      const SizedBox(height: 8),
                      AppBanner(
                        tone: BannerTone.success,
                        message: controller.queued.value
                            ? 'Queued on this device. It will be submitted when the '
                                  'network returns.'
                            : 'Sheet submitted. Your supervisor will review and sign it.',
                      ),
                    ],
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 16),
                decoration: const BoxDecoration(
                  color: Colors.white,
                  border: Border(top: BorderSide(color: brandBorder)),
                ),
                child: controller.done.value
                    ? Row(
                        children: <Widget>[
                          Expanded(
                            child: AppButton(
                              label: 'Back to sheet',
                              style: AppButtonStyle.outlined,
                              onPressed: () => Navigator.pop(context, 'sheet'),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            flex: 2,
                            child: AppButton(
                              label: 'Start next sheet',
                              onPressed: () => Navigator.pop(context, 'new'),
                            ),
                          ),
                        ],
                      )
                    : AppButton(
                        label: session.header.isOpen
                            ? 'Submit sheet'
                            : 'Sheet is ${session.header.status}',
                        busyLabel: 'Submitting…',
                        busy: controller.busy.value,
                        onPressed:
                            (controller.busy.value ||
                                undecided.isNotEmpty ||
                                !session.header.isOpen)
                            ? null
                            : controller.submit,
                      ),
              ),
            ],
          );
        }),
      ),
    );
  }
}

class _UnitRow extends StatelessWidget {
  const _UnitRow({required this.unit});

  final UnitRecord unit;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final verdict = unit.verdict;

    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5, horizontal: 2),
      child: Row(
        children: <Widget>[
          SizedBox(
            width: 56,
            child: Text(
              'G${unit.column}·${unit.position}',
              style: theme.textTheme.labelMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ),
          Expanded(
            child: Text(
              unit.serial ?? '—',
              style: theme.textTheme.bodyMedium?.copyWith(
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
          Text(
            unit.isFullCheck ? 'full' : 'verso',
            style: theme.textTheme.labelSmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(width: 12),
          StatusPill(status: verdict ?? 'open', compact: true),
        ],
      ),
    );
  }
}
