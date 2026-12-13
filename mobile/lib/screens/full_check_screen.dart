import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../api_client.dart';
import '../app_state.dart';
import '../models.dart';
import '../theme.dart';

class FullCheckScreen extends StatefulWidget {
  const FullCheckScreen({super.key, required this.state, required this.scan});

  final AppState state;
  final ScanResult scan;

  @override
  State<FullCheckScreen> createState() => _FullCheckScreenState();
}

class _FullCheckScreenState extends State<FullCheckScreen> {
  final Map<String, TextEditingController> _controllers =
      <String, TextEditingController>{};
  final Map<int, bool> _attributeResults = <int, bool>{};

  bool _saving = false;
  String? _error;
  ReadingsResult? _result;

  DueSet get _due => widget.scan.due;

  @override
  void initState() {
    super.initState();
    for (final characteristic in _due.characteristics) {
      if (!characteristic.isMeasurement) continue;
      for (final measure in characteristic.measures) {
        final indexes = measure.readings.isEmpty
            ? const <int>[1]
            : List<int>.generate(measure.readings.length, (index) => index + 1);
        for (final end in characteristic.ends) {
          for (final index in indexes) {
            _controllers[_keyFor(characteristic, measure.measureId, end, index)] =
                TextEditingController();
          }
        }
      }
    }
  }

  @override
  void dispose() {
    for (final controller in _controllers.values) {
      controller.dispose();
    }
    super.dispose();
  }

  String _keyFor(
    DueCharacteristic characteristic,
    String measureId,
    String end,
    int index,
  ) {
    return '${characteristic.no}|$measureId|$end|$index';
  }

  double? _parse(DueMeasure measure, String raw) {
    final text = raw.trim();
    if (text.isEmpty) return null;
    // With a prefix (e.g. "6.20") the operator types only the last digits.
    return double.tryParse('${measure.prefix ?? ''}$text');
  }

  List<Map<String, dynamic>> _buildReadings() {
    final readings = <Map<String, dynamic>>[];
    for (final characteristic in _due.characteristics) {
      if (!characteristic.isMeasurement) continue;
      for (final measure in characteristic.measures) {
        final indexes = measure.readings.isEmpty
            ? const <int>[1]
            : List<int>.generate(measure.readings.length, (index) => index + 1);
        for (final end in characteristic.ends) {
          for (final index in indexes) {
            final controller =
                _controllers[_keyFor(characteristic, measure.measureId, end, index)];
            final value = _parse(measure, controller?.text ?? '');
            if (value == null) continue;
            readings.add(<String, dynamic>{
              'characteristicNo': characteristic.no,
              'measureId': measure.measureId,
              'endSide': end,
              'readingIndex': index,
              'value': value,
            });
          }
        }
      }
    }
    return readings;
  }

  List<Map<String, dynamic>> _buildChecks() {
    final checks = <Map<String, dynamic>>[];
    for (final characteristic in _due.characteristics) {
      if (characteristic.isMeasurement) continue;
      final passed = _attributeResults[characteristic.no];
      if (passed == null) continue;
      checks.add(<String, dynamic>{
        'characteristicNo': characteristic.no,
        'passed': passed,
      });
    }
    return checks;
  }

  Future<void> _save() async {
    final readings = _buildReadings();
    final checks = _buildChecks();
    if (readings.isEmpty && checks.isEmpty) {
      setState(() => _error = 'Record at least one value before saving.');
      return;
    }

    setState(() {
      _saving = true;
      _error = null;
    });

    try {
      final result = await widget.state.recordReadings(
        unitId: widget.scan.unitId,
        due: _due,
        readings: readings,
        checks: checks,
      );
      if (!mounted) return;
      setState(() => _result = result);
    } on ApiException catch (exception) {
      if (mounted) setState(() => _error = exception.message);
    } on NetworkException catch (exception) {
      if (mounted) setState(() => _error = exception.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final result = _result;

    return Scaffold(
      appBar: AppBar(
        title: Text('Full check · ${widget.scan.serial}'),
      ),
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Expanded(
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: <Widget>[
                  _SummaryHeader(scan: widget.scan),
                  for (final note in _due.notes)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Text(
                        note,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ),
                  const SizedBox(height: 4),
                  for (final characteristic in _due.characteristics)
                    characteristic.isMeasurement
                        ? _measurementCard(characteristic)
                        : _attributeCard(characteristic),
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
                        style:
                            TextStyle(color: theme.colorScheme.onErrorContainer),
                      ),
                    ),
                  const SizedBox(height: 8),
                ],
              ),
            ),
            _BottomBar(
              result: result,
              saving: _saving,
              onSave: _save,
              onDone: () => Navigator.pop(context, true),
              onFix: () => setState(() => _result = null),
            ),
          ],
        ),
      ),
    );
  }

  // -------------------------------------------------------------------------

  Widget _measurementCard(DueCharacteristic characteristic) {
    final theme = Theme.of(context);
    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            _CardHeader(characteristic: characteristic),
            const SizedBox(height: 12),
            for (final end in characteristic.ends)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      '$end end',
                      style: theme.textTheme.labelMedium?.copyWith(
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.6,
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        for (var index = 0;
                            index < characteristic.measures.length;
                            index++)
                          Expanded(
                            child: Padding(
                              padding: EdgeInsets.only(
                                right: index == characteristic.measures.length - 1
                                    ? 0
                                    : 10,
                              ),
                              child: _measureField(
                                characteristic,
                                characteristic.measures[index],
                                end,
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

  Widget _measureField(
    DueCharacteristic characteristic,
    DueMeasure measure,
    String end,
  ) {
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
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                if (indexes.length > 1)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 4),
                    child: Text(
                      _measureTitle(measure, index).toUpperCase(),
                      style: theme.textTheme.labelSmall?.copyWith(
                        letterSpacing: 0.6,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                _field(characteristic, measure, end, index),
                const SizedBox(height: 4),
                Text(
                  measure.toleranceLabel,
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

  Widget _field(
    DueCharacteristic characteristic,
    DueMeasure measure,
    String end,
    int index,
  ) {
    final controller =
        _controllers[_keyFor(characteristic, measure.measureId, end, index)];
    final parsed = _parse(measure, controller?.text ?? '');
    final hint = parsed == null ? null : measure.judgeHint(parsed);
    final borderColor = hint == null
        ? const Color(0xFFB6BEC9)
        : (hint ? passColor : failColor);

    return TextField(
      controller: controller,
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
        fontSize: 24,
        fontWeight: FontWeight.w700,
        letterSpacing: 1,
      ),
      onChanged: (_) => setState(() {}),
      decoration: InputDecoration(
        prefixText: measure.prefix,
        prefixStyle: const TextStyle(
          fontSize: 24,
          fontWeight: FontWeight.w600,
          color: Color(0xFF6B7684),
          letterSpacing: 1,
        ),
        hintText: measure.prefix == null ? '0.000' : '••',
        hintStyle: const TextStyle(color: Color(0xFFB6BEC9)),
        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: BorderSide(
            color: hint == null ? const Color(0xFFB6BEC9) : borderColor,
            width: hint == null ? 1 : 2,
          ),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: BorderSide(
            color: hint == null ? const Color(0xFF1F4E79) : borderColor,
            width: 2,
          ),
        ),
      ),
    );
  }

  Widget _attributeCard(DueCharacteristic characteristic) {
    final theme = Theme.of(context);
    final selected = _attributeResults[characteristic.no];

    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            _CardHeader(characteristic: characteristic),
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
              const SizedBox(height: 6),
              Text(
                'Recorded once for the axle — it covers both ends.',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ],
            const SizedBox(height: 12),
            Row(
              children: <Widget>[
                _judgementButton(
                  no: characteristic.no,
                  label: 'Pass',
                  value: true,
                  color: passColor,
                  selected: selected == true,
                ),
                const SizedBox(width: 12),
                _judgementButton(
                  no: characteristic.no,
                  label: 'Fail',
                  value: false,
                  color: failColor,
                  selected: selected == false,
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _judgementButton({
    required int no,
    required String label,
    required bool value,
    required Color color,
    required bool selected,
  }) {
    return Expanded(
      child: OutlinedButton(
        style: OutlinedButton.styleFrom(
          backgroundColor: selected ? color : Colors.white,
          foregroundColor: selected ? Colors.white : color,
          side: BorderSide(color: color, width: selected ? 2 : 1),
        ),
        onPressed: () => setState(() => _attributeResults[no] = value),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: <Widget>[
            Icon(
              value ? Icons.check : Icons.close,
              size: 20,
            ),
            const SizedBox(width: 8),
            Text(label),
          ],
        ),
      ),
    );
  }

  Widget _resultCard(ReadingsResult result) {
    final theme = Theme.of(context);
    final queued = result.queued;
    final accepted = result.verdict == 'acc';
    final color = queued
        ? const Color(0xFF9A6700)
        : (accepted ? passColor : failColor);
    final title = queued
        ? 'Saved on this device'
        : accepted
            ? 'ACCEPTED — ACC'
            : 'REJECTED — REJ';

    return Card(
      color: color.withValues(alpha: 0.07),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(color: color.withValues(alpha: 0.5), width: 2),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(
              title,
              style: theme.textTheme.titleMedium?.copyWith(
                color: color,
                fontWeight: FontWeight.w800,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              queued
                  ? 'It will sync automatically. ${widget.state.pending} write(s) pending.'
                  : '${result.saved} reading(s) stored. Server verdict: ${result.verdict?.toUpperCase() ?? '—'}.',
              style: theme.textTheme.bodySmall,
            ),
            if (result.missing.isNotEmpty) ...<Widget>[
              const SizedBox(height: 12),
              Text(
                'Still required:',
                style: theme.textTheme.labelLarge
                    ?.copyWith(fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 4),
              for (final key in result.missing)
                Padding(
                  padding: const EdgeInsets.only(bottom: 2),
                  child: Text(
                    '• ${describeMissing(key, _due)}',
                    style: theme.textTheme.bodySmall,
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------

class _SummaryHeader extends StatelessWidget {
  const _SummaryHeader({required this.scan});

  final ScanResult scan;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          children: <Widget>[
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    scan.serial,
                    style: theme.textTheme.titleLarge?.copyWith(
                      fontWeight: FontWeight.w800,
                      letterSpacing: 0.5,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    'Group ${scan.column} · axle ${scan.position} of 10',
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  if (scan.previousRecords > 0)
                    Text(
                      'Seen before on ${scan.previousRecords} earlier record(s).',
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: const Color(0xFF9A6700),
                      ),
                    ),
                ],
              ),
            ),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                color: fullCheckColor.withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(20),
              ),
              child: const Text(
                'FULL CHECK',
                style: TextStyle(
                  color: fullCheckColor,
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 0.6,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _CardHeader extends StatelessWidget {
  const _CardHeader({required this.characteristic});

  final DueCharacteristic characteristic;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Container(
          width: 30,
          height: 30,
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
              fontSize: 13,
            ),
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(
                characteristic.label,
                style: theme.textTheme.titleSmall?.copyWith(
                  fontWeight: FontWeight.w700,
                ),
              ),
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
  const _BottomBar({
    required this.result,
    required this.saving,
    required this.onSave,
    required this.onDone,
    required this.onFix,
  });

  final ReadingsResult? result;
  final bool saving;
  final VoidCallback onSave;
  final VoidCallback onDone;
  final VoidCallback onFix;

  @override
  Widget build(BuildContext context) {
    final current = result;
    final done = current != null && current.missing.isEmpty;

    return Container(
      padding: const EdgeInsets.fromLTRB(16, 10, 16, 16),
      decoration: const BoxDecoration(
        color: Colors.white,
        border: Border(top: BorderSide(color: Color(0xFFD5DAE1))),
      ),
      child: Row(
        children: <Widget>[
          if (current != null && !done)
            Expanded(
              child: OutlinedButton(
                onPressed: onFix,
                child: const Text('Fix fields'),
              ),
            )
          else if (current == null)
            Expanded(
              child: FilledButton(
                onPressed: saving ? null : onSave,
                child: saving
                    ? const SizedBox(
                        height: 22,
                        width: 22,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Text('Save readings'),
              ),
            ),
          if (current != null) ...<Widget>[
            if (!done) const SizedBox(width: 12),
            Expanded(
              flex: 2,
              child: FilledButton(
                onPressed: done ? onDone : null,
                child: const Text('Done'),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

String _measureTitle(DueMeasure measure, int index) {
  if (measure.readings.isNotEmpty && index <= measure.readings.length) {
    final label = measure.readings[index - 1];
    return label[0].toUpperCase() + label.substring(1);
  }
  const known = <String, String>{
    'overall_length_o': 'O dimension',
    'brg_journal_dia_rough': 'Journal dia.',
    'dust_guard_seat_dia': 'Seat dia.',
    'wheel_seat_dia': 'Diameter',
    'wheel_seat_roundness': 'Roundness',
    'taper_outboard': 'Outboard',
    'taper_inboard': 'Inboard',
    'surface_finish': 'Finish',
    'u_dimension': 'U dimension',
  };
  return known[measure.measureId] ?? measure.measureId;
}
