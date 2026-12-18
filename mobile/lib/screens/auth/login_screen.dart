import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:get/get.dart';

import '../../controllers/auth_controller.dart';
import '../../core/routing/app_routes.dart';
import '../../widgets/app_banner.dart';
import '../../widgets/app_button.dart';
import '../../widgets/brand_header.dart';
import '../../widgets/section_card.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final AuthController _auth = Get.find<AuthController>();
  final TextEditingController _badge = TextEditingController();
  final TextEditingController _pin = TextEditingController();
  final TextEditingController _device = TextEditingController(
    text: 'DEV-TABLET-01',
  );
  final TextEditingController _email = TextEditingController(
    text: 'manager@ronsco.local',
  );
  final TextEditingController _password = TextEditingController();

  bool _office = false;

  @override
  void dispose() {
    _badge.dispose();
    _pin.dispose();
    _device.dispose();
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _signIn() async {
    FocusScope.of(context).unfocus();
    _auth.clearError();
    if (_office) {
      await _auth.signInEmail(
        email: _email.text.trim(),
        password: _password.text.trim(),
      );
    } else {
      await _auth.signInPin(
        badge: _badge.text.trim(),
        pin: _pin.text.trim(),
        deviceId: _device.text.trim(),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  BrandHeader(
                    title: 'Axle Manager',
                    subtitle: 'Quality records · QAF 7.1',
                    trailing: TextButton(
                      onPressed: () => Get.toNamed(AppRoute.about),
                      child: const Text('About'),
                    ),
                  ),
                  const SizedBox(height: 24),
                  SegmentedButton<bool>(
                    segments: const <ButtonSegment<bool>>[
                      ButtonSegment<bool>(
                        value: false,
                        label: Text('Floor PIN'),
                      ),
                      ButtonSegment<bool>(
                        value: true,
                        label: Text('Office login'),
                      ),
                    ],
                    selected: <bool>{_office},
                    onSelectionChanged: (selection) {
                      setState(() => _office = selection.first);
                      _auth.clearError();
                    },
                  ),
                  const SizedBox(height: 18),
                  SectionCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: <Widget>[
                        Text(
                          _office ? 'Office access' : 'Floor access',
                          style: theme.textTheme.titleMedium,
                        ),
                        const SizedBox(height: 2),
                        Text(
                          _office
                              ? 'Email and password for office accounts.'
                              : 'Badge and PIN on an enrolled shop tablet.',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                        const SizedBox(height: 14),
                        if (_office) ...<Widget>[
                          TextField(
                            controller: _email,
                            keyboardType: TextInputType.emailAddress,
                            autocorrect: false,
                            decoration: const InputDecoration(
                              labelText: 'Email',
                            ),
                            onSubmitted: (_) => _signIn(),
                          ),
                          const SizedBox(height: 12),
                          TextField(
                            controller: _password,
                            obscureText: true,
                            decoration: const InputDecoration(
                              labelText: 'Password',
                            ),
                            onSubmitted: (_) => _signIn(),
                          ),
                        ] else ...<Widget>[
                          TextField(
                            controller: _badge,
                            textCapitalization: TextCapitalization.characters,
                            autofocus: true,
                            style: const TextStyle(fontSize: 20),
                            decoration: const InputDecoration(
                              labelText: 'Badge',
                              hintText: 'OP-101',
                            ),
                            onSubmitted: (_) => _signIn(),
                          ),
                          const SizedBox(height: 12),
                          TextField(
                            controller: _pin,
                            obscureText: true,
                            keyboardType: TextInputType.number,
                            inputFormatters: <TextInputFormatter>[
                              FilteringTextInputFormatter.digitsOnly,
                              LengthLimitingTextInputFormatter(12),
                            ],
                            style: const TextStyle(
                              fontSize: 20,
                              letterSpacing: 5,
                            ),
                            decoration: const InputDecoration(labelText: 'PIN'),
                            onSubmitted: (_) => _signIn(),
                          ),
                          const SizedBox(height: 12),
                          TextField(
                            controller: _device,
                            decoration: const InputDecoration(
                              labelText: 'Device',
                              helperText:
                                  'This tablet must be enrolled by a supervisor.',
                            ),
                          ),
                        ],
                        const SizedBox(height: 16),
                        Obx(() {
                          final error = _auth.error.value;
                          if (error == null) return const SizedBox.shrink();
                          return AppBanner(
                            message: error,
                            tone: BannerTone.error,
                          );
                        }),
                        Obx(
                          () => AppButton(
                            label: 'Sign in',
                            busyLabel: 'Signing in…',
                            busy: _auth.busy.value,
                            icon: Icons.login,
                            onPressed: _signIn,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 4),
                  TextButton(
                    onPressed: () => Get.toNamed(AppRoute.invite),
                    child: const Text('I have an invitation'),
                  ),
                  const SizedBox(height: 8),
                  SectionCard(
                    title: 'Development accounts',
                    child: Text(
                      'Floor (device DEV-TABLET-01)\n'
                      'OP-101 / 1234   operator\n'
                      'SUP-201 / 4321  supervisor\n'
                      'QA-301 / 1111   quality\n\n'
                      'Office\n'
                      'supervisor@ronsco.local / supervisor123\n'
                      'manager@ronsco.local / quality123\n'
                      'auditor@customer.example / auditor123\n'
                      'admin@ronsco.local / admin123',
                      style: theme.textTheme.bodySmall?.copyWith(
                        fontFamily: 'monospace',
                        height: 1.5,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
