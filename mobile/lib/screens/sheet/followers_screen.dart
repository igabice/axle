import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../controllers/followers_controller.dart';
import '../../controllers/sheet_controller.dart';
import '../../core/theme/app_theme.dart';
import '../../widgets/app_banner.dart';
import '../../widgets/app_button.dart';
import '../../widgets/axle_summary_card.dart';
import '../../widgets/readings_result_card.dart';

class FollowersScreen extends StatelessWidget {
  const FollowersScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = Get.find<FollowersController>();
    final theme = Theme.of(context);

    return Scaffold(
      appBar: AppBar(title: Text('Verso · ${controller.args.serial}')),
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Expanded(
              child: Obx(() {
                final result = controller.result.value;
                return ListView(
                  padding: const EdgeInsets.all(16),
                  children: <Widget>[
                    AxleSummaryCard(args: controller.args, fullCheck: false),
                    if (controller.due.characteristics.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 6),
                        child: Text(
                          '100% checks',
                          style: theme.textTheme.titleSmall,
                        ),
                      ),
                    for (final characteristic in controller.due.characteristics)
                      Builder(
                        builder: (context) {
                          final missing = controller.isMissingCharacteristic(
                            characteristic.no,
                          );
                          return Card(
                            shape: missing
                                ? RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(12),
                                    side: const BorderSide(
                                      color: failColor,
                                      width: 2,
                                    ),
                                  )
                                : null,
                            child: Padding(
                              padding: const EdgeInsets.fromLTRB(
                                14,
                                10,
                                14,
                                10,
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: <Widget>[
                                  Row(
                                    children: <Widget>[
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: <Widget>[
                                            Text(
                                              '${characteristic.no}. ${characteristic.label}',
                                              style: theme.textTheme.bodyMedium
                                                  ?.copyWith(
                                                    fontWeight: FontWeight.w600,
                                                  ),
                                            ),
                                            if (characteristic.instrument !=
                                                null)
                                              Text(
                                                characteristic.instrument!,
                                                style: theme.textTheme.bodySmall
                                                    ?.copyWith(
                                                      color: theme
                                                          .colorScheme
                                                          .onSurfaceVariant,
                                                    ),
                                              ),
                                          ],
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      SegmentedButton<bool>(
                                        showSelectedIcon: false,
                                        style: const ButtonStyle(
                                          visualDensity: VisualDensity.compact,
                                        ),
                                        segments: const <ButtonSegment<bool>>[
                                          ButtonSegment<bool>(
                                            value: true,
                                            label: Text('Pass'),
                                          ),
                                          ButtonSegment<bool>(
                                            value: false,
                                            label: Text('Fail'),
                                          ),
                                        ],
                                        selected: <bool>{
                                          controller.isPassed(
                                            characteristic.no,
                                          ),
                                        },
                                        onSelectionChanged: (selection) =>
                                            controller.setPassed(
                                              characteristic.no,
                                              selection.first,
                                            ),
                                      ),
                                    ],
                                  ),
                                  if (missing)
                                    Padding(
                                      padding: const EdgeInsets.only(top: 6),
                                      child: Text(
                                        'Choose Pass or Fail. This check is required.',
                                        style: theme.textTheme.bodySmall
                                            ?.copyWith(
                                              color: failColor,
                                              fontWeight: FontWeight.w600,
                                            ),
                                      ),
                                    ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(14, 12, 14, 14),
                        child: TextField(
                          controller: controller.commentController,
                          maxLength: 500,
                          maxLines: 3,
                          minLines: 2,
                          textCapitalization: TextCapitalization.sentences,
                          decoration: const InputDecoration(
                            labelText: 'Comment (optional)',
                            alignLabelWithHint: true,
                            counterText: '',
                          ),
                        ),
                      ),
                    ),
                    if (result != null)
                      ReadingsResultCard(
                        result: result,
                        pending: Get.find<SheetController>().pending.value,
                        due: controller.due,
                      ),
                    if (controller.error.value != null)
                      AppBanner(
                        message: controller.error.value!,
                        tone: BannerTone.error,
                      ),
                    const SizedBox(height: 12),
                    Text(
                      'One verdict per axle. ACC records the axle as within summarised '
                      'accuracy; REJ flags it for quarantine.',
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                );
              }),
            ),
            Container(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 16),
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(top: BorderSide(color: brandBorder)),
              ),
              child: Obx(() {
                final result = controller.result.value;
                if (result != null) {
                  return AppButton(
                    label: 'Done',
                    icon: Icons.check,
                    onPressed: () => Navigator.pop(context, true),
                  );
                }
                final busy = controller.busy.value;
                return Row(
                  children: <Widget>[
                    Expanded(
                      child: AppButton(
                        label: 'REJ',
                        icon: Icons.close,
                        style: AppButtonStyle.danger,
                        onPressed: busy ? null : () => controller.decide('rej'),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      flex: 2,
                      child: AppButton(
                        label: 'ACC',
                        icon: Icons.check,
                        color: passColor,
                        busy: busy,
                        onPressed: busy ? null : () => controller.decide('acc'),
                      ),
                    ),
                  ],
                );
              }),
            ),
          ],
        ),
      ),
    );
  }
}
