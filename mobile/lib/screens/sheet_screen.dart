import 'package:flutter/material.dart';

import '../app_state.dart';
import '../models.dart';
import '../theme.dart';
import 'scan_screen.dart';
import 'summary_screen.dart';

class SheetScreen extends StatefulWidget {
  const SheetScreen({super.key, required this.state});

  final AppState state;

  @override
  State<SheetScreen> createState() => _SheetScreenState();
}

class _SheetScreenState extends State<SheetScreen> {
  Future<void> _refresh() async {
    try {
      await widget.state.refreshSession();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Could not refresh: $error')),
      );
    }
  }

  Future<void> _scan() async {
    await Navigator.push<bool>(
      context,
      MaterialPageRoute<bool>(
        builder: (_) => ScanScreen(state: widget.state),
      ),
    );
  }

  Future<void> _submit() async {
    final next = await Navigator.push<String>(
      context,
      MaterialPageRoute<String>(
        builder: (_) => SummaryScreen(state: widget.state),
      ),
    );
    if (next == 'new' && mounted) widget.state.clearSession();
  }

  @override
  Widget build(BuildContext context) {
    final state = widget.state;
    final session = state.session;

    return Scaffold(
      appBar: AppBar(
        title: Text(
          session == null
              ? 'Axle QA'
              : '${session.header.documentNumber} · ${session.header.sessionDate}',
        ),
        actions: <Widget>[
          if (state.pending > 0)
            Padding(
              padding: const EdgeInsets.only(right: 4),
              child: ActionChip(
                avatar: state.syncing
                    ? const SizedBox(
                        width: 14,
                        height: 14,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.cloud_off, size: 16),
                label: Text('${state.pending} pending'),
                onPressed: state.syncing ? null : state.sync,
              ),
            ),
          PopupMenuButton<String>(
            onSelected: (value) {
              if (value == 'logout') state.signOut();
            },
            itemBuilder: (_) => <PopupMenuEntry<String>>[
              PopupMenuItem<String>(
                value: 'logout',
                child: Text('Sign out${state.user == null ? '' : ' — ${state.user!.name}'}'),
              ),
            ],
          ),
        ],
      ),
      body: SafeArea(
        child: session == null
            ? _OpenSheetForm(state: state)
            : Column(
                children: <Widget>[
                  Expanded(
                    child: RefreshIndicator(
                      onRefresh: _refresh,
                      child: ListView(
                        padding: const EdgeInsets.all(16),
                        children: <Widget>[
                          _HeaderCard(session: session),
                          if (state.notice != null)
                            _Notice(message: state.notice!, tone: _Tone.info),
                          if (state.error != null)
                            _Notice(message: state.error!, tone: _Tone.error),
                          const SizedBox(height: 4),
                          _SheetGrid(session: session),
                          const SizedBox(height: 8),
                          if (session.globalNotes.isNotEmpty)
                            _Notes(notes: session.globalNotes),
                        ],
                      ),
                    ),
                  ),
                  _Actions(
                    canScan: session.nextSlot != null && session.header.isOpen,
                    onScan: _scan,
                    onSubmit: _submit,
                  ),
                ],
              ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------

class _OpenSheetForm extends StatefulWidget {
  const _OpenSheetForm({required this.state});

  final AppState state;

  @override
  State<_OpenSheetForm> createState() => _OpenSheetFormState();
}

class _OpenSheetFormState extends State<_OpenSheetForm> {
  String _shift = 'day';
  String _wheelset = 'R';
  bool _startup = false;

  @override
  Widget build(BuildContext context) {
    final state = widget.state;
    final theme = Theme.of(context);

    return ListView(
      padding: const EdgeInsets.all(16),
      children: <Widget>[
        Text('No sheet open', style: theme.textTheme.titleLarge),
        const SizedBox(height: 6),
        Text(
          'Open a sheet before scanning. One sheet holds three groups of ten axles.',
          style: theme.textTheme.bodyMedium?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: 20),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const _FieldLabel('Shift'),
                const SizedBox(height: 8),
                SegmentedButton<String>(
                  segments: const <ButtonSegment<String>>[
                    ButtonSegment<String>(value: 'day', label: Text('Day')),
                    ButtonSegment<String>(
                      value: 'afternoon',
                      label: Text('Afternoon'),
                    ),
                  ],
                  selected: <String>{_shift},
                  onSelectionChanged: (selection) =>
                      setState(() => _shift = selection.first),
                ),
                const SizedBox(height: 20),
                const _FieldLabel('Wheelset size'),
                const SizedBox(height: 8),
                SegmentedButton<String>(
                  segments: const <ButtonSegment<String>>[
                    ButtonSegment<String>(value: 'R', label: Text('Regular')),
                    ButtonSegment<String>(value: 'OS', label: Text('Oversize')),
                  ],
                  selected: <String>{_wheelset},
                  onSelectionChanged: (selection) =>
                      setState(() => _wheelset = selection.first),
                ),
                const SizedBox(height: 8),
                Text(
                  'Drives the wheel seat tolerance: R 8.735–8.765, OS 8.860–8.890.',
                  style: theme.textTheme.bodySmall,
                ),
                const SizedBox(height: 12),
                SwitchListTile(
                  value: _startup,
                  onChanged: (value) => setState(() => _startup = value),
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Start-up / first-off check'),
                  subtitle: const Text('Forces a full check on the first axle.'),
                ),
              ],
            ),
          ),
        ),
        if (state.notice != null) _Notice(message: state.notice!, tone: _Tone.info),
        if (state.error != null)
          _Notice(message: state.error!, tone: _Tone.error),
        const SizedBox(height: 8),
        FilledButton(
          onPressed: state.busy
              ? null
              : () => state.openSheet(
                    shift: _shift,
                    wheelsetSize: _wheelset,
                    startup: _startup,
                  ),
          child: state.busy
              ? const SizedBox(
                  height: 22,
                  width: 22,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : const Text('Open sheet'),
        ),
      ],
    );
  }
}

// ---------------------------------------------------------------------------

class _HeaderCard extends StatelessWidget {
  const _HeaderCard({required this.session});

  final SessionRecord session;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final header = session.header;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Row(
              children: <Widget>[
                Expanded(
                  child: Text(
                    '${header.documentNumber}  ·  rev ${header.documentRevision}',
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                _StatusChip(status: header.status),
              ],
            ),
            const SizedBox(height: 4),
            Text(
              session.title,
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: 14),
            Wrap(
              spacing: 22,
              runSpacing: 10,
              children: <Widget>[
                _Meta(label: 'Date', value: header.sessionDate),
                _Meta(label: 'Shift', value: header.shift ?? '—'),
                _Meta(
                  label: 'Wheelset',
                  value: header.wheelsetSize ?? '—',
                ),
                _Meta(label: 'Operator', value: header.operatorInitial ?? '—'),
                _Meta(
                  label: 'Axles',
                  value: '${session.axleCount} / 30',
                ),
                _Meta(
                  label: 'Rejects',
                  value: '${session.rejectCount}',
                  emphasise: session.rejectCount > 0,
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _Meta extends StatelessWidget {
  const _Meta({
    required this.label,
    required this.value,
    this.emphasise = false,
  });

  final String label;
  final String value;
  final bool emphasise;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Text(
          label.toUpperCase(),
          style: theme.textTheme.labelSmall?.copyWith(
            letterSpacing: 0.8,
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        Text(
          value,
          style: theme.textTheme.titleSmall?.copyWith(
            fontWeight: FontWeight.w700,
            color: emphasise ? failColor : null,
          ),
        ),
      ],
    );
  }
}

class _StatusChip extends StatelessWidget {
  const _StatusChip({required this.status});

  final String status;

  @override
  Widget build(BuildContext context) {
    final (Color color, String label) = switch (status) {
      'open' => (const Color(0xFF42526B), 'OPEN'),
      'submitted' => (const Color(0xFF9A6700), 'SUBMITTED'),
      'signed' => (passColor, 'SIGNED'),
      'void' => (failColor, 'VOID'),
      _ => (const Color(0xFF42526B), status.toUpperCase()),
    };

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: color.withValues(alpha: 0.4)),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: color,
          fontWeight: FontWeight.w700,
          fontSize: 12,
          letterSpacing: 0.6,
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------

class _SheetGrid extends StatelessWidget {
  const _SheetGrid({required this.session});

  final SessionRecord session;

  @override
  Widget build(BuildContext context) {
    final next = session.nextSlot;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: LayoutBuilder(
          builder: (context, constraints) {
            final narrow = constraints.maxWidth < 560;
            final columnWidth =
                narrow ? 118.0 : (constraints.maxWidth - 16) / 3;
            final columns = <Widget>[
              for (var column = 1; column <= 3; column++)
                SizedBox(
                  width: columnWidth,
                  child: _GroupColumn(
                    column: column,
                    units: session.units
                        .where((unit) => unit.column == column)
                        .toList(growable: false),
                    next: next,
                  ),
                ),
            ];

            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Row(
                  children: <Widget>[
                    for (var index = 0; index < 3; index++)
                      SizedBox(
                        width: columnWidth,
                        child: Padding(
                          padding: const EdgeInsets.only(bottom: 6, left: 2),
                          child: Text(
                            'Group ${index + 1}',
                            style: Theme.of(context)
                                .textTheme
                                .labelMedium
                                ?.copyWith(fontWeight: FontWeight.w700),
                          ),
                        ),
                      ),
                  ],
                ),
                if (narrow)
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(children: columns),
                  )
                else
                  Row(children: columns),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _GroupColumn extends StatelessWidget {
  const _GroupColumn({
    required this.column,
    required this.units,
    required this.next,
  });

  final int column;
  final List<UnitRecord> units;
  final ({int column, int position})? next;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: <Widget>[
        for (var position = 1; position <= 10; position++)
          _Cell(
            position: position,
            unit: units.where((unit) => unit.position == position).firstOrNull,
            isNext: next != null &&
                next!.column == column &&
                next!.position == position,
          ),
      ],
    );
  }
}

class _Cell extends StatelessWidget {
  const _Cell({
    required this.position,
    required this.unit,
    required this.isNext,
  });

  final int position;
  final UnitRecord? unit;
  final bool isNext;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final fullCheck = position == 1;
    final unit = this.unit;

    Color border = const Color(0xFFD5DAE1);
    Color background = Colors.white;
    if (isNext) {
      border = theme.colorScheme.primary;
      background = theme.colorScheme.primary.withValues(alpha: 0.06);
    }
    if (fullCheck) border = fullCheckColor.withValues(alpha: 0.55);

    return Container(
      height: 54,
      margin: const EdgeInsets.all(2),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(
          color: border,
          width: isNext ? 2 : (fullCheck ? 1.5 : 1),
        ),
      ),
      child: Row(
        children: <Widget>[
          SizedBox(
            width: 18,
            child: Text(
              '$position',
              style: theme.textTheme.labelSmall?.copyWith(
                color: fullCheck ? fullCheckColor : const Color(0xFF8A94A3),
                fontWeight: fullCheck ? FontWeight.w800 : FontWeight.w500,
              ),
            ),
          ),
          Expanded(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  unit?.serial ?? (isNext ? 'next' : ''),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodySmall?.copyWith(
                    fontWeight: unit == null ? FontWeight.w400 : FontWeight.w600,
                    color: unit == null && isNext
                        ? theme.colorScheme.primary
                        : null,
                  ),
                ),
                if (fullCheck)
                  Text(
                    'full check',
                    style: theme.textTheme.labelSmall?.copyWith(
                      fontSize: 9,
                      color: fullCheckColor,
                      letterSpacing: 0.3,
                    ),
                  ),
              ],
            ),
          ),
          if (unit?.verdict != null) _VerdictBadge(verdict: unit!.verdict!),
        ],
      ),
    );
  }
}

class _VerdictBadge extends StatelessWidget {
  const _VerdictBadge({required this.verdict});

  final String verdict;

  @override
  Widget build(BuildContext context) {
    final accepted = verdict == 'acc';
    final color = accepted ? passColor : failColor;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(4),
      ),
      child: Text(
        accepted ? 'ACC' : 'REJ',
        style: TextStyle(
          color: color,
          fontSize: 10,
          fontWeight: FontWeight.w800,
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------

class _Actions extends StatelessWidget {
  const _Actions({
    required this.canScan,
    required this.onScan,
    required this.onSubmit,
  });

  final bool canScan;
  final VoidCallback onScan;
  final VoidCallback onSubmit;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 10, 16, 16),
      decoration: const BoxDecoration(
        color: Colors.white,
        border: Border(top: BorderSide(color: Color(0xFFD5DAE1))),
      ),
      child: Row(
        children: <Widget>[
          Expanded(
            flex: 3,
            child: FilledButton.icon(
              onPressed: canScan ? onScan : null,
              icon: const Icon(Icons.qr_code_scanner),
              label: Text(canScan ? 'Scan next axle' : 'Sheet full'),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            flex: 2,
            child: OutlinedButton.icon(
              onPressed: onSubmit,
              icon: const Icon(Icons.fact_check_outlined),
              label: const Text('Submit'),
            ),
          ),
        ],
      ),
    );
  }
}

class _Notes extends StatelessWidget {
  const _Notes({required this.notes});

  final List<String> notes;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(top: 4, left: 4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            'Sheet notes',
            style: theme.textTheme.labelMedium
                ?.copyWith(fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 4),
          for (final note in notes)
            Padding(
              padding: const EdgeInsets.only(bottom: 2),
              child: Text(
                '• $note',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ),
        ],
      ),
    );
  }
}

// ---------------------------------------------------------------------------

enum _Tone { info, error }

class _Notice extends StatelessWidget {
  const _Notice({required this.message, required this.tone});

  final String message;
  final _Tone tone;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final isError = tone == _Tone.error;
    final background = isError ? scheme.errorContainer : const Color(0xFFFFF4CE);
    final foreground = isError ? scheme.onErrorContainer : const Color(0xFF6B5200);

    return Container(
      margin: const EdgeInsets.only(top: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(10),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Icon(
            isError ? Icons.error_outline : Icons.info_outline,
            color: foreground,
            size: 20,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(message, style: TextStyle(color: foreground)),
          ),
        ],
      ),
    );
  }
}

class _FieldLabel extends StatelessWidget {
  const _FieldLabel(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    return Text(
      text,
      style: Theme.of(context).textTheme.labelLarge?.copyWith(
            fontWeight: FontWeight.w700,
          ),
    );
  }
}
