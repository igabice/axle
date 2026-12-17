import 'package:flutter/material.dart';

import '../../core/services/share_service.dart';
import '../../widgets/app_button.dart';
import '../../widgets/brand_header.dart';
import '../../widgets/section_card.dart';

class AboutScreen extends StatelessWidget {
  const AboutScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('About Axle Manager')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: <Widget>[
            SectionCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  const BrandHeader(
                    title: 'Axle Manager',
                    subtitle: 'Axle inspection records · QAF 7.1-A31',
                    logoHeight: 32,
                  ),
                  const SizedBox(height: 12),
                  const Text(
                    'Axle Manager holds the QAF 7.1-A31 axle inspection records for Ronsco. '
                    'Operators scan axle serials and record readings on the shop floor. '
                    'Supervisors and quality review, sign and export the sheets.',
                  ),
                ],
              ),
            ),
            const SizedBox(height: 4),
            AppButton(
              label: 'Share Axle Manager',
              icon: Icons.ios_share,
              onPressed: () => ShareService.instance.shareApp(),
            ),
            const SizedBox(height: 16),
            SectionCard(
              title: 'How a sheet works',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  _Step(
                    number: '1',
                    title: 'Open a sheet',
                    body:
                        'Pick the date, shift and wheelset size. A start-up sheet '
                        'forces a full check on the first axle.',
                  ),
                  _Step(
                    number: '2',
                    title: 'Scan and record',
                    body:
                        'Each sheet has three groups of ten axles. Axle 1 of each group '
                        'is measured in full. Axles 2–10 get one ACC or REJ verdict.',
                  ),
                  _Step(
                    number: '3',
                    title: 'Submit the sheet',
                    body:
                        'Every recorded axle needs a verdict. Submit closes the sheet '
                        'and sends it to the review queue.',
                  ),
                  _Step(
                    number: '4',
                    title: 'Review, sign and export',
                    body:
                        'Supervisors and quality mark sheets reviewed or approved, or '
                        'void a sheet with a reason. A signed record exports as PDF/A '
                        'with both pages, signatures and the record hash.',
                  ),
                ],
              ),
            ),
            SectionCard(
              title: 'Roles and access',
              child: Text(
                '• Operator — opens sheets and records axles.\n'
                '• Supervisor — records, reviews, signs, voids, reads records and insights, and exports PDF copies.\n'
                '• Quality — records, signs, voids, reads records and audit trails, manages users, and exports PDF copies.\n'
                '• Quality engineer — reads records and insights, and exports PDF copies.\n'
                '• Auditor — reads records, audit trails and insights, and exports PDF copies.\n'
                '• Admin — full access, including roles and permissions.',
                style: theme.textTheme.bodySmall?.copyWith(height: 1.5),
              ),
            ),
            SectionCard(
              title: 'Data and devices',
              child: Text(
                'Shop tablets sign in floor users with a badge and PIN. Office users '
                'sign in with an email and password. Readings that cannot reach the '
                'server stay queued on the device and sync when the network returns. '
                'Axle serials are scanned with the camera or typed by hand, and shown '
                'as Code 128 barcodes. No axle data is stored outside the QA server.',
                style: theme.textTheme.bodySmall?.copyWith(height: 1.5),
              ),
            ),
            const SizedBox(height: 4),
            Center(
              child: Text(
                'Axle Manager mobile · QAF 7.1-A31 rev 5',
                style: theme.textTheme.labelSmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ),
            const SizedBox(height: 16),
          ],
        ),
      ),
    );
  }
}

class _Step extends StatelessWidget {
  const _Step({required this.number, required this.title, required this.body});

  final String number;
  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Container(
            width: 24,
            height: 24,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: theme.colorScheme.primary.withValues(alpha: 0.12),
              shape: BoxShape.circle,
            ),
            child: Text(
              number,
              style: TextStyle(
                color: theme.colorScheme.primary,
                fontSize: 12,
                fontWeight: FontWeight.w800,
              ),
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  title,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 2),
                Text(body, style: theme.textTheme.bodySmall),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
