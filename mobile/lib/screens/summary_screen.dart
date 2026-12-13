import 'package:flutter/material.dart';

import '../api_client.dart';
import '../app_state.dart';
import '../models.dart';
import '../theme.dart';

class SummaryScreen extends StatefulWidget {
  const SummaryScreen({super.key, required this.state});

  final AppState state;

  @override
  State<SummaryScreen> createState() => _SummaryScreenState();
}

class _SummaryScreenState extends State<SummaryScreen> {
  bool _busy = false;
  bool _done = false;
  bool _queued = false;
  String? _error;

  Future<void> _submit() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final online = await widget.state.submitSheet();
      if (!mounted) return;
      setState(() {
        _done = true;
        _queued = !online;
      });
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
    final session = widget.state.session;

    if (session == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Sheet')),
        body: const Center(child: Text('No sheet open.')),
      );
    }

    final undecided =
        session.units.where((unit) => unit.verdict == null).toList(growable: false);

    return Scaffold(
      appBar: AppBar(title: const Text('Submit sheet')),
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
                      child: Row(
                        children: <Widget>[
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: <Widget>[
                                Text(
                                  session.header.documentNumber,
                                  style: theme.textTheme.titleLarge?.copyWith(
                                    fontWeight: FontWeight.w800,
                                  ),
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
                                style: theme.textTheme.headlineSmall?.copyWith(
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                              Text(
                                'axles',
                                style: theme.textTheme.labelSmall,
                              ),
                            ],
                          ),
                          const SizedBox(width: 18),
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: <Widget>[
                              Text(
                                '${session.rejectCount}',
                                style: theme.textTheme.headlineSmall?.copyWith(
                                  fontWeight: FontWeight.w800,
                                  color: session.rejectCount > 0
                                      ? failColor
                                      : null,
                                ),
                              ),
                              Text('rejects', style: theme.textTheme.labelSmall),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                  if (undecided.isNotEmpty)
                    Container(
                      margin: const EdgeInsets.only(bottom: 12),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFFF4CE),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(
                        '${undecided.length} axle(s) have no verdict yet. '
                        'Finish them before submitting.',
                        style: const TextStyle(color: Color(0xFF6B5200)),
                      ),
                    ),
                  for (final unit in session.units) _UnitRow(unit: unit),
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
                  if (_done)
                    Container(
                      margin: const EdgeInsets.only(top: 16),
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: passColor.withValues(alpha: 0.08),
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(
                          color: passColor.withValues(alpha: 0.4),
                        ),
                      ),
                      child: Text(
                        _queued
                            ? 'Queued on this device. It will be submitted when '
                                'the network returns.'
                            : 'Sheet submitted. Your supervisor will review and '
                                'sign it.',
                        style: const TextStyle(
                          color: passColor,
                          fontWeight: FontWeight.w600,
                        ),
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
              child: _done
                  ? Row(
                      children: <Widget>[
                        Expanded(
                          child: OutlinedButton(
                            onPressed: () => Navigator.pop(context, 'sheet'),
                            child: const Text('Back to sheet'),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          flex: 2,
                          child: FilledButton(
                            onPressed: () => Navigator.pop(context, 'new'),
                            child: const Text('Start next sheet'),
                          ),
                        ),
                      ],
                    )
                  : FilledButton(
                      onPressed: (_busy || undecided.isNotEmpty || !session.header.isOpen)
                          ? null
                          : _submit,
                      child: _busy
                          ? const SizedBox(
                              height: 22,
                              width: 22,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : Text(
                              session.header.isOpen
                                  ? 'Submit sheet'
                                  : 'Sheet is ${session.header.status}',
                            ),
                    ),
            ),
          ],
        ),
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
    final color = verdict == null
        ? const Color(0xFF8A94A3)
        : (verdict == 'acc' ? passColor : failColor);

    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5, horizontal: 4),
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
          const SizedBox(width: 14),
          Container(
            width: 54,
            alignment: Alignment.center,
            padding: const EdgeInsets.symmetric(vertical: 4),
            decoration: BoxDecoration(
              color: color.withValues(alpha: 0.1),
              borderRadius: BorderRadius.circular(4),
            ),
            child: Text(
              verdict == null ? '—' : verdict.toUpperCase(),
              style: TextStyle(
                color: color,
                fontSize: 11,
                fontWeight: FontWeight.w800,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
