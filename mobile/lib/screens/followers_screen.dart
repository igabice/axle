import 'package:flutter/material.dart';

import '../api_client.dart';
import '../app_state.dart';
import '../models.dart';
import '../theme.dart';

/// Axles 2–10 of a group: the verso of the sheet. The serial is already
/// recorded; what is left is the 100% checks and one ACC/REJ verdict.
class FollowersScreen extends StatefulWidget {
  const FollowersScreen({super.key, required this.state, required this.scan});

  final AppState state;
  final ScanResult scan;

  @override
  State<FollowersScreen> createState() => _FollowersScreenState();
}

class _FollowersScreenState extends State<FollowersScreen> {
  final Map<int, bool> _passed = <int, bool>{};
  bool _busy = false;
  String? _error;
  ReadingsResult? _result;

  DueSet get _due => widget.scan.due;

  bool _isPassed(int no) => _passed[no] ?? true;

  Future<void> _decide(String verdict) async {
    setState(() {
      _busy = true;
      _error = null;
    });

    final checks = <Map<String, dynamic>>[
      for (final characteristic in _due.characteristics)
        <String, dynamic>{
          'characteristicNo': characteristic.no,
          'passed': _isPassed(characteristic.no),
        },
    ];

    try {
      final result = await widget.state.recordReadings(
        unitId: widget.scan.unitId,
        due: _due,
        checks: checks,
        verdict: verdict,
      );
      if (!mounted) return;
      setState(() => _result = result);
    } on ApiException catch (exception) {
      if (mounted) setState(() => _error = exception.message);
    } on NetworkException catch (exception) {
      if (mounted) setState(() => _error = exception.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final result = _result;

    return Scaffold(
      appBar: AppBar(title: Text('Verso · ${widget.scan.serial}')),
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Expanded(
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: <Widget>[
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Text(
                            widget.scan.serial,
                            style: theme.textTheme.titleLarge?.copyWith(
                              fontWeight: FontWeight.w800,
                              letterSpacing: 0.5,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            'Group ${widget.scan.column} · axle ${widget.scan.position} of 10',
                            style: theme.textTheme.bodySmall?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                          if (widget.scan.previousRecords > 0)
                            Padding(
                              padding: const EdgeInsets.only(top: 4),
                              child: Text(
                                'Seen before on ${widget.scan.previousRecords} earlier record(s).',
                                style: theme.textTheme.bodySmall?.copyWith(
                                  color: const Color(0xFF9A6700),
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                  if (_due.characteristics.isNotEmpty)
                    Text(
                      '100% checks',
                      style: theme.textTheme.labelLarge?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  const SizedBox(height: 6),
                  for (final characteristic in _due.characteristics)
                    _CheckRow(
                      characteristic: characteristic,
                      passed: _isPassed(characteristic.no),
                      onChanged: (value) => setState(
                        () => _passed[characteristic.no] = value,
                      ),
                    ),
                  if (result != null) _resultCard(result),
                  if (_error != null)
                    Container(
                      margin: const EdgeInsets.only(top: 12),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: theme.colorScheme.errorContainer,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(
                        _error!,
                        style: TextStyle(
                          color: theme.colorScheme.onErrorContainer,
                        ),
                      ),
                    ),
                  const SizedBox(height: 12),
                  Text(
                    'One verdict per axle. ACC records the axle as within '
                    'summarised accuracy; REJ flags it for quarantine.',
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
            Container(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 16),
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(top: BorderSide(color: Color(0xFFD5DAE1))),
              ),
              child: result == null
                  ? Row(
                      children: <Widget>[
                        Expanded(
                          child: OutlinedButton(
                            style: OutlinedButton.styleFrom(
                              foregroundColor: failColor,
                              side: const BorderSide(color: failColor),
                            ),
                            onPressed: _busy ? null : () => _decide('rej'),
                            child: const Row(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: <Widget>[
                                Icon(Icons.close, size: 20),
                                SizedBox(width: 8),
                                Text('REJ'),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          flex: 2,
                          child: FilledButton(
                            style: FilledButton.styleFrom(
                              backgroundColor: passColor,
                            ),
                            onPressed: _busy ? null : () => _decide('acc'),
                            child: _busy
                                ? const SizedBox(
                                    height: 22,
                                    width: 22,
                                    child:
                                        CircularProgressIndicator(strokeWidth: 2),
                                  )
                                : const Row(
                                    mainAxisAlignment: MainAxisAlignment.center,
                                    children: <Widget>[
                                      Icon(Icons.check, size: 20),
                                      SizedBox(width: 8),
                                      Text('ACC'),
                                    ],
                                  ),
                          ),
                        ),
                      ],
                    )
                  : FilledButton(
                      onPressed: () => Navigator.pop(context, true),
                      child: const Text('Done'),
                    ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _resultCard(ReadingsResult result) {
    final theme = Theme.of(context);
    final color = result.queued
        ? const Color(0xFF9A6700)
        : (result.verdict == 'acc' ? passColor : failColor);
    final title = result.queued
        ? 'Saved on this device'
        : (result.verdict == 'acc' ? 'ACCEPTED — ACC' : 'REJECTED — REJ');

    return Card(
      color: color.withValues(alpha: 0.07),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(color: color.withValues(alpha: 0.5), width: 2),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Text(
          '$title\n${result.queued ? '${widget.state.pending} write(s) pending.' : '${result.saved} check(s) stored.'}',
          style: theme.textTheme.bodyMedium?.copyWith(
            color: color,
            fontWeight: FontWeight.w700,
            height: 1.5,
          ),
        ),
      ),
    );
  }
}

class _CheckRow extends StatelessWidget {
  const _CheckRow({
    required this.characteristic,
    required this.passed,
    required this.onChanged,
  });

  final DueCharacteristic characteristic;
  final bool passed;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
        child: Row(
          children: <Widget>[
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    '${characteristic.no}. ${characteristic.label}',
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  if (characteristic.instrument != null)
                    Text(
                      characteristic.instrument!,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(width: 10),
            SegmentedButton<bool>(
              showSelectedIcon: false,
              style: const ButtonStyle(
                visualDensity: VisualDensity.compact,
              ),
              segments: const <ButtonSegment<bool>>[
                ButtonSegment<bool>(value: true, label: Text('Pass')),
                ButtonSegment<bool>(
                  value: false,
                  label: Text('Fail'),
                ),
              ],
              selected: <bool>{passed},
              onSelectionChanged: (selection) => onChanged(selection.first),
            ),
          ],
        ),
      ),
    );
  }
}
