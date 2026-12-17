import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:get/get.dart';

import '../../controllers/full_check_controller.dart';
import '../../controllers/sheet_controller.dart';
import '../../core/theme/app_theme.dart';
import '../../data/models/session.dart';
import '../../widgets/app_banner.dart';
import '../../widgets/app_button.dart';
import '../../widgets/axle_summary_card.dart';
import '../../widgets/readings_result_card.dart';

class FullCheckScreen extends StatelessWidget {
  const FullCheckScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = Get.find<FullCheckController>();
    final due = controller.due;
    final theme = Theme.of(context);

    return Scaffold(
      appBar: AppBar(title: Text('Full check · ${controller.args.serial}')),
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Expanded(
              child: Obx(() {
                final result = controller.result.value;
                return ListView(
                  padding: const EdgeInsets.all(16),
                  children: <Widget>[
                    AxleSummaryCard(args: controller.args, fullCheck: true),
                    for (final note in due.notes)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Text(
                          note,
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                      ),
                    for (final characteristic in due.characteristics)
                      characteristic.isMeasurement
                          ? _MeasurementCard(
                              characteristic: characteristic,
                              controller: controller,
                            )
                          : _AttributeCard(
                              characteristic: characteristic,
                              controller: controller,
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
                        due: due,
                      ),
                    if (controller.error.value != null)
                      AppBanner(
                        message: controller.error.value!,
                        tone: BannerTone.error,
                      ),
                    const SizedBox(height: 8),
                  ],
                );
              }),
            ),
            _BottomBar(controller: controller),
          ],
        ),
      ),
    );
  }
}

class _MeasurementCard extends StatelessWidget {
  const _MeasurementCard({
    required this.characteristic,
    required this.controller,
  });

  final DueCharacteristic characteristic;
  final FullCheckController controller;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 12, 14, 14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            _CharacteristicHeader(characteristic: characteristic),
            const SizedBox(height: 10),
            for (final end in characteristic.ends)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      '$end end',
                      style: theme.textTheme.labelMedium?.copyWith(
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.5,
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        for (
                          var index = 0;
                          index < characteristic.measures.length;
                          index++
                        )
                          Expanded(
                            child: Padding(
                              padding: EdgeInsets.only(
                                right:
                                    index == characteristic.measures.length - 1
                                    ? 0
                                    : 8,
                              ),
                              child: _MeasureField(
                                characteristic: characteristic,
                                measure: characteristic.measures[index],
                                end: end,
                                controller: controller,
                              ),
                            ),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _MeasureField extends StatelessWidget {
  const _MeasureField({
    required this.characteristic,
    required this.measure,
    required this.end,
    required this.controller,
  });

  final DueCharacteristic characteristic;
  final DueMeasure measure;
  final String end;
  final FullCheckController controller;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final indexes = measure.readings.isEmpty
        ? const <int>[1]
        : List<int>.generate(measure.readings.length, (index) => index + 1);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        for (final index in indexes)
          Padding(
            padding: EdgeInsets.only(bottom: index == indexes.last ? 0 : 8),
            child: Obx(() {
              final key = readingKey(
                characteristic.no,
                measure.measureId,
                end,
                index,
              );
              final missing = controller.missingKeys.contains(key);
              return Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  if (indexes.length > 1)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 4),
                      child: Text(
                        measureTitle(measure, index).toUpperCase(),
                        style: theme.textTheme.labelSmall?.copyWith(
                          letterSpacing: 0.5,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  _Field(
                    characteristic: characteristic,
                    measure: measure,
                    end: end,
                    index: index,
                    controller: controller,
                    missing: missing,
                  ),
                  const SizedBox(height: 4),
                  Text(
                    measure.toleranceLabel,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  if (missing)
                    Padding(
                      padding: const EdgeInsets.only(top: 2),
                      child: Text(
                        'This value is required.',
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: failColor,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                ],
              );
            }),
          ),
      ],
    );
  }
}

class _Field extends StatelessWidget {
  const _Field({
    required this.characteristic,
    required this.measure,
    required this.end,
    required this.index,
    required this.controller,
    required this.missing,
  });

  final DueCharacteristic characteristic;
  final DueMeasure measure;
  final String end;
  final int index;
  final FullCheckController controller;
  final bool missing;

  @override
  Widget build(BuildContext context) {
    final key = readingKey(characteristic.no, measure.measureId, end, index);
    final textController = controller.controllers[key]!;

    return Obx(() {
      final raw = controller.values[key] ?? '';
      final parsed = controller.parseValue(measure, raw);
      final hint = parsed == null ? null : measure.judgeHint(parsed);
      final borderColor = missing
          ? failColor
          : hint == null
          ? brandBorder
          : (hint ? passColor : failColor);

      return TextField(
        controller: textController,
        keyboardType: TextInputType.numberWithOptions(
          decimal: measure.prefix == null,
          signed: measure.prefix == null,
        ),
        inputFormatters: measure.prefix != null
            ? <TextInputFormatter>[
                FilteringTextInputFormatter.digitsOnly,
                LengthLimitingTextInputFormatter(measure.digits ?? 3),
              ]
            : <TextInputFormatter>[
                FilteringTextInputFormatter.allow(RegExp(r'[0-9.\-]')),
              ],
        style: const TextStyle(
          fontSize: 22,
          fontWeight: FontWeight.w700,
          letterSpacing: 0.8,
        ),
        onChanged: (value) => controller.setValue(key, value),
        decoration: InputDecoration(
          prefixText: measure.prefix,
          prefixStyle: const TextStyle(
            fontSize: 22,
            fontWeight: FontWeight.w600,
            color: brandGrey,
          ),
          hintText: measure.prefix == null ? '0.000' : '••',
          hintStyle: const TextStyle(color: brandGrey),
          contentPadding: const EdgeInsets.symmetric(
            horizontal: 10,
            vertical: 12,
          ),
          enabledBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(10),
            borderSide: BorderSide(
              color: missing
                  ? failColor
                  : hint == null
                  ? brandBorder
                  : borderColor,
              width: missing || hint != null ? 2 : 1,
            ),
          ),
          focusedBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(10),
            borderSide: BorderSide(
              color: missing
                  ? failColor
                  : hint == null
                  ? fullCheckColor
                  : borderColor,
              width: 2,
            ),
          ),
        ),
      );
    });
  }
}

class _AttributeCard extends StatelessWidget {
  const _AttributeCard({
    required this.characteristic,
    required this.controller,
  });

  final DueCharacteristic characteristic;
  final FullCheckController controller;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Obx(() {
      final missing = controller.isMissingCharacteristic(characteristic.no);
      return Card(
        shape: missing
            ? RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
                side: const BorderSide(color: failColor, width: 2),
              )
            : null,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(14, 12, 14, 14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              _CharacteristicHeader(characteristic: characteristic),
              if (characteristic.rule != null) ...<Widget>[
                const SizedBox(height: 6),
                Text(
                  characteristic.rule!,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
              if (characteristic.ends.length > 1) ...<Widget>[
                const SizedBox(height: 4),
                Text(
                  'Recorded once for the axle — it covers both ends.',
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
              const SizedBox(height: 10),
              Obx(() {
                final selected = controller.attributes[characteristic.no];
                return Row(
                  children: <Widget>[
                    Expanded(
                      child: _DecisionButton(
                        label: 'Pass',
                        icon: Icons.check,
                        color: passColor,
                        selected: selected == true,
                        onTap: () =>
                            controller.setAttribute(characteristic.no, true),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: _DecisionButton(
                        label: 'Fail',
                        icon: Icons.close,
                        color: failColor,
                        selected: selected == false,
                        onTap: () =>
                            controller.setAttribute(characteristic.no, false),
                      ),
                    ),
                  ],
                );
              }),
              if (missing)
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Text(
                    'Choose Pass or Fail. This check is required.',
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: failColor,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
            ],
          ),
        ),
      );
    });
  }
}

class _DecisionButton extends StatelessWidget {
  const _DecisionButton({
    required this.label,
    required this.icon,
    required this.color,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final IconData icon;
  final Color color;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return OutlinedButton(
      style: OutlinedButton.styleFrom(
        backgroundColor: selected ? color : Colors.white,
        foregroundColor: selected ? Colors.white : color,
        side: BorderSide(color: color, width: selected ? 2 : 1),
        minimumSize: const Size.fromHeight(48),
      ),
      onPressed: onTap,
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: <Widget>[
          Icon(icon, size: 19),
          const SizedBox(width: 6),
          Text(label),
        ],
      ),
    );
  }
}

class _CharacteristicHeader extends StatelessWidget {
  const _CharacteristicHeader({required this.characteristic});

  final DueCharacteristic characteristic;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Container(
          width: 28,
          height: 28,
          alignment: Alignment.center,
          decoration: const BoxDecoration(
            color: fullCheckColor,
            shape: BoxShape.circle,
          ),
          child: Text(
            '${characteristic.no}',
            style: const TextStyle(
              color: Colors.white,
              fontWeight: FontWeight.w800,
              fontSize: 12,
            ),
          ),
        ),
        const SizedBox(width: 9),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(characteristic.label, style: theme.textTheme.titleSmall),
              if (characteristic.instrument != null)
                Text(
                  characteristic.instrument!,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              if (characteristic.expected != null)
                Text(
                  'Expected ${characteristic.expected}',
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

class _BottomBar extends StatelessWidget {
  const _BottomBar({required this.controller});

  final FullCheckController controller;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 10, 16, 16),
      decoration: const BoxDecoration(
        color: Colors.white,
        border: Border(top: BorderSide(color: brandBorder)),
      ),
      child: Obx(() {
        final result = controller.result.value;
        final done = result != null && result.missing.isEmpty;
        final saving = controller.saving.value;

        if (result != null && !done) {
          return AppButton(
            label: 'Fix fields',
            style: AppButtonStyle.outlined,
            onPressed: controller.editAgain,
          );
        }
        if (result == null) {
          return AppButton(
            label: 'Save readings',
            busyLabel: 'Saving…',
            busy: saving,
            onPressed: controller.save,
          );
        }
        return AppButton(
          label: 'Done',
          icon: Icons.check,
          onPressed: () => Navigator.pop(context, true),
        );
      }),
    );
  }
}
