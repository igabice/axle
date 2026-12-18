import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import 'package:flutter/services.dart';
import 'package:get/get.dart';

import '../../controllers/lookup_controller.dart';
import '../../core/routing/app_routes.dart';
import '../../core/utils/formatters.dart';
import '../../data/models/records.dart';
import '../../widgets/app_banner.dart';
import '../../widgets/app_button.dart';
import '../../widgets/barcode_data_card.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/serial_barcode.dart';
import '../../widgets/status_pill.dart';

class LookupScreen extends StatelessWidget {
  const LookupScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = Get.find<LookupController>();
    final theme = Theme.of(context);

    return Scaffold(
      appBar: AppBar(title: const Text('Record lookup')),
      body: SafeArea(
        child: Obx(() {
          final records = controller.records;
          return ListView(
            padding: const EdgeInsets.all(16),
            children: <Widget>[
              Text(
                'Every sheet an axle appears on, retrieved from the record as it stood on the day.',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: controller.serialController,
                autofocus: true,
                textCapitalization: TextCapitalization.characters,
                textInputAction: TextInputAction.search,
                inputFormatters: <TextInputFormatter>[
                  FilteringTextInputFormatter.allow(RegExp(r'[A-Za-z0-9 _\-]')),
                ],
                style: const TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 1,
                ),
                decoration: const InputDecoration(
                  labelText: 'Axle serial',
                  hintText: 'AX-0001',
                ),
                onChanged: controller.onSerialChanged,
                onSubmitted: (_) => controller.search(),
              ),
              const SizedBox(height: 10),
              Row(
                children: <Widget>[
                  Expanded(
                    child: AppButton(
                      label: 'Search',
                      busyLabel: 'Searching…',
                      busy: controller.busy.value,
                      icon: Icons.search,
                      onPressed: controller.search,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: AppButton(
                      label: 'Scan barcode',
                      icon: Icons.camera_alt_outlined,
                      style: AppButtonStyle.outlined,
                      onPressed: controller.busy.value
                          ? null
                          : controller.scanWithCamera,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              if (controller.error.value != null)
                AppBanner(
                  message: controller.error.value!,
                  tone: BannerTone.error,
                ),
              if (controller.scannedBarcode.value != null)
                BarcodeDataCard(barcode: controller.scannedBarcode.value!),
              if (records.isNotEmpty) ...<Widget>[
                SerialBarcode(serial: controller.searchedSerial.value),
                const SizedBox(height: 12),
              ],
              if (controller.searched.value &&
                  !controller.busy.value &&
                  controller.error.value == null &&
                  records.isEmpty)
                EmptyState(
                  title: 'No record for ${controller.searchedSerial.value}',
                  hint:
                      'Check the serial, or confirm the axle has been through QA.',
                  icon: Icons.search_off,
                ),
              for (final hit in records) _HitCard(hit: hit),
            ],
          );
        }),
      ),
    );
  }
}

class _HitCard extends StatelessWidget {
  const _HitCard({required this.hit});

  final RecordHit hit;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(
          color: hit.isRejected
              ? failColor.withValues(alpha: 0.5)
              : brandBorder,
        ),
      ),
      child: InkWell(
        onTap: () => Get.toNamed(AppRoute.record, arguments: hit.sessionId),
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
                      formatDate(hit.sessionDate),
                      style: theme.textTheme.titleMedium,
                    ),
                  ),
                  VerdictBadge(verdict: hit.verdict),
                ],
              ),
              const SizedBox(height: 4),
              Text(
                '${hit.documentNumber} · ${hit.documentRevision}',
                style: theme.textTheme.bodySmall,
              ),
              const SizedBox(height: 4),
              Text(
                'Group ${hit.column}, position ${hit.position} · '
                '${hit.isFullCheck ? 'Full check' : 'Follower'}',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 8),
              Row(
                children: <Widget>[
                  StatusPill(status: hit.status, compact: true),
                  const Spacer(),
                  Text(
                    'Open record',
                    style: theme.textTheme.labelLarge?.copyWith(
                      color: theme.colorScheme.primary,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const Icon(Icons.chevron_right, size: 18),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
