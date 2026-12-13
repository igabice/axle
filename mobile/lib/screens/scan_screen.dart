import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../api_client.dart';
import '../app_state.dart';
import 'followers_screen.dart';
import 'full_check_screen.dart';

class ScanScreen extends StatefulWidget {
  const ScanScreen({super.key, required this.state});

  final AppState state;

  @override
  State<ScanScreen> createState() => _ScanScreenState();
}

class _ScanScreenState extends State<ScanScreen> {
  final TextEditingController _serial = TextEditingController();
  final FocusNode _focus = FocusNode();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _serial.dispose();
    _focus.dispose();
    super.dispose();
  }

  Future<void> _scan() async {
    final serial = _serial.text.trim();
    if (serial.isEmpty) {
      setState(() => _error = 'Enter or scan a serial number.');
      return;
    }

    setState(() {
      _busy = true;
      _error = null;
    });

    try {
      final result = await widget.state.scan(serial);
      if (!mounted) return;
      _serial.clear();
      await Navigator.push<bool>(
        context,
        MaterialPageRoute<bool>(
          builder: (_) => result.due.isFullCheck
              ? FullCheckScreen(state: widget.state, scan: result)
              : FollowersScreen(state: widget.state, scan: result),
        ),
      );
      if (!mounted) return;
      Navigator.pop(context, true);
      return;
    } on ApiException catch (exception) {
      if (mounted) setState(() => _error = exception.message);
    } on NetworkException catch (exception) {
      if (mounted) {
        setState(
          () => _error = '${exception.message} '
              'Scanning needs the server — readings already saved stay queued.',
        );
      }
    } finally {
      if (mounted) {
        setState(() => _busy = false);
        _focus.requestFocus();
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final session = widget.state.session;
    final next = session?.nextSlot;

    return Scaffold(
      appBar: AppBar(title: const Text('Scan axle')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: <Widget>[
            Text(
              next == null
                  ? 'This sheet is full. Submit it and open a new one.'
                  : 'Next: group ${next.column}, axle ${next.position} of 10',
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              'Scan the barcode, or type the serial and press Enter.',
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: 24),
            TextField(
              controller: _serial,
              focusNode: _focus,
              autofocus: true,
              textInputAction: TextInputAction.done,
              textCapitalization: TextCapitalization.characters,
              keyboardType: TextInputType.text,
              inputFormatters: <TextInputFormatter>[
                FilteringTextInputFormatter.deny(RegExp(r'\s')),
              ],
              style: const TextStyle(
                fontSize: 30,
                fontWeight: FontWeight.w700,
                letterSpacing: 2,
              ),
              decoration: const InputDecoration(
                labelText: 'Serial number',
                hintText: 'AX-0001',
                contentPadding: EdgeInsets.symmetric(horizontal: 18, vertical: 20),
              ),
              onSubmitted: (_) => _scan(),
            ),
            const SizedBox(height: 16),
            if (_error != null)
              Container(
                margin: const EdgeInsets.only(bottom: 16),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: theme.colorScheme.errorContainer,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(
                  _error!,
                  style: TextStyle(color: theme.colorScheme.onErrorContainer),
                ),
              ),
            FilledButton.icon(
              onPressed: _busy ? null : _scan,
              icon: _busy
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.check_circle_outline),
              label: Text(_busy ? 'Checking…' : 'Record axle'),
            ),
            const SizedBox(height: 24),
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
