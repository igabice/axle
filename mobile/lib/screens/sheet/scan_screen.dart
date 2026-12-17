import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:get/get.dart';

import '../../controllers/scan_controller.dart';
import '../../controllers/sheet_controller.dart';
import '../../widgets/app_banner.dart';
import '../../widgets/app_button.dart';
import '../../widgets/barcode_data_card.dart';

class ScanScreen extends StatelessWidget {
  const ScanScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = Get.find<ScanController>();
    final sheet = Get.find<SheetController>();
    final theme = Theme.of(context);

    return Scaffold(
      appBar: AppBar(title: const Text('Scan axle')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: <Widget>[
            Obx(() {
              final next = sheet.session.value?.nextSlot;
              return Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    next == null
                        ? 'This sheet is full. Submit it and open a new one.'
                        : 'Next: group ${next.column}, axle ${next.position} of 10',
                    style: theme.textTheme.titleMedium,
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Scan the barcode, or type the serial and press Enter.',
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              );
            }),
            const SizedBox(height: 20),
            TextField(
              controller: controller.serialController,
              focusNode: controller.focusNode,
              autofocus: true,
              textInputAction: TextInputAction.done,
              textCapitalization: TextCapitalization.characters,
              inputFormatters: <TextInputFormatter>[
                FilteringTextInputFormatter.allow(RegExp(r'[A-Za-z0-9 _\-]')),
              ],
              style: const TextStyle(
                fontSize: 28,
                fontWeight: FontWeight.w700,
                letterSpacing: 1.5,
              ),
              decoration: const InputDecoration(
                labelText: 'Serial number',
                hintText: 'AX-0001',
                contentPadding: EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 18,
                ),
              ),
              onChanged: controller.onSerialChanged,
              onSubmitted: (_) => controller.scan(),
            ),
            const SizedBox(height: 12),
            OutlinedButton.icon(
              onPressed: controller.scanWithCamera,
              icon: const Icon(Icons.camera_alt_outlined),
              label: const Text('Scan barcode with camera'),
            ),
            const SizedBox(height: 12),
            Obx(() {
              final error = controller.error.value;
              if (error == null) return const SizedBox.shrink();
              return AppBanner(message: error, tone: BannerTone.error);
            }),
            Obx(() {
              final barcode = controller.scannedBarcode.value;
              if (barcode == null) return const SizedBox.shrink();
              return BarcodeDataCard(barcode: barcode);
            }),
            Obx(
              () => AppButton(
                label: 'Record axle',
                busyLabel: 'Checking…',
                busy: controller.busy.value,
                icon: Icons.check_circle_outline,
                onPressed: controller.scan,
              ),
            ),
            const SizedBox(height: 20),
            Text(
              'Axle 1 of each ten is measured in full. Axles 2–10 are recorded '
              'with the serial and one verdict.',
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
