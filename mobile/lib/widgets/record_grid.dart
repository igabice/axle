import 'package:flutter/material.dart';

import '../core/theme/app_theme.dart';
import '../data/models/session.dart';
import 'status_pill.dart';

class RecordGrid extends StatelessWidget {
  const RecordGrid({
    super.key,
    required this.session,
    this.selectedUnitId,
    this.onUnitTap,
    this.onEmptySlotTap,
    this.highlightNext = false,
  });

  final SessionRecord session;
  final String? selectedUnitId;
  final ValueChanged<UnitRecord>? onUnitTap;
  final void Function(int column, int position)? onEmptySlotTap;
  final bool highlightNext;

  @override
  Widget build(BuildContext context) {
    final columns = session.template.sampling.columns;
    final lotSize = session.template.sampling.lotSize;
    final next = highlightNext ? session.nextSlot : null;

    return LayoutBuilder(
      builder: (context, constraints) {
        final wide = constraints.maxWidth >= 600;
        if (wide) {
          return Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              for (var column = 1; column <= columns; column++)
                Expanded(
                  child: Padding(
                    padding: EdgeInsets.only(right: column == columns ? 0 : 8),
                    child: _GroupColumn(
                      session: session,
                      column: column,
                      lotSize: lotSize,
                      next: next,
                      selectedUnitId: selectedUnitId,
                      onUnitTap: onUnitTap,
                      onEmptySlotTap: onEmptySlotTap,
                    ),
                  ),
                ),
            ],
          );
        }
        return Column(
          children: <Widget>[
            for (var column = 1; column <= columns; column++)
              Padding(
                padding: EdgeInsets.only(bottom: column == columns ? 0 : 8),
                child: _GroupColumn(
                  session: session,
                  column: column,
                  lotSize: lotSize,
                  next: next,
                  selectedUnitId: selectedUnitId,
                  onUnitTap: onUnitTap,
                  onEmptySlotTap: onEmptySlotTap,
                  wrap: true,
                ),
              ),
          ],
        );
      },
    );
  }
}

class _GroupColumn extends StatelessWidget {
  const _GroupColumn({
    required this.session,
    required this.column,
    required this.lotSize,
    required this.next,
    required this.selectedUnitId,
    required this.onUnitTap,
    required this.onEmptySlotTap,
    this.wrap = false,
  });

  final SessionRecord session;
  final int column;
  final int lotSize;
  final ({int column, int position})? next;
  final String? selectedUnitId;
  final ValueChanged<UnitRecord>? onUnitTap;
  final void Function(int column, int position)? onEmptySlotTap;
  final bool wrap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final fullCheck = session.units
        .where((unit) => unit.column == column && unit.isFullCheck)
        .firstOrNull;
    final cells = <Widget>[
      for (var position = 1; position <= lotSize; position++)
        _cell(context, position, fullCheck),
    ];

    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: brandLightGrey,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: brandBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Text(
                'Group $column',
                style: theme.textTheme.labelLarge?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
              const Spacer(),
              Flexible(
                child: Text(
                  fullCheck?.serial == null
                      ? 'axles ${(column - 1) * lotSize + 1}–${column * lotSize}'
                      : 'FC ${fullCheck!.serial}',
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.labelSmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          if (wrap)
            LayoutBuilder(
              builder: (context, constraints) {
                final cellWidth = (constraints.maxWidth - 6) / 2;
                return Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: <Widget>[
                    for (final cell in cells)
                      SizedBox(width: cellWidth, child: cell),
                  ],
                );
              },
            )
          else
            Column(children: cells),
        ],
      ),
    );
  }

  Widget _cell(BuildContext context, int position, UnitRecord? fullCheck) {
    for (final unit in session.units) {
      if (unit.column == column && unit.position == position) {
        return Padding(
          padding: const EdgeInsets.only(bottom: 5),
          child: RecordCell(
            position: position,
            unit: unit,
            isFullCheck: unit.isFullCheck,
            isNext: false,
            isSelected: unit.id == selectedUnitId,
            onTap: onUnitTap == null ? null : () => onUnitTap!(unit),
          ),
        );
      }
    }
    final isNext = next?.column == column && next?.position == position;
    return Padding(
      padding: const EdgeInsets.only(bottom: 5),
      child: RecordCell(
        position: position,
        unit: null,
        isFullCheck: position == 1,
        isNext: isNext,
        isSelected: false,
        onTap: isNext && onEmptySlotTap != null
            ? () => onEmptySlotTap!(column, position)
            : null,
      ),
    );
  }
}

class RecordCell extends StatelessWidget {
  const RecordCell({
    super.key,
    required this.position,
    required this.unit,
    required this.isFullCheck,
    required this.isNext,
    required this.isSelected,
    this.onTap,
  });

  final int position;
  final UnitRecord? unit;
  final bool isFullCheck;
  final bool isNext;
  final bool isSelected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final current = unit;
    final rejected = current?.verdict == 'rej';
    Color border = brandBorder;
    Color background = Colors.white;
    if (isNext) {
      border = theme.colorScheme.primary;
      background = theme.colorScheme.primary.withValues(alpha: 0.06);
    }
    if (isFullCheck) border = fullCheckColor.withValues(alpha: 0.55);
    if (rejected) border = failColor.withValues(alpha: 0.55);
    if (isSelected) {
      border = theme.colorScheme.primary;
      background = theme.colorScheme.primary.withValues(alpha: 0.1);
    }

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(8),
      child: Container(
        height: 50,
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
        decoration: BoxDecoration(
          color: background,
          borderRadius: BorderRadius.circular(8),
          border: Border.all(
            color: border,
            width: isSelected || isNext ? 2 : (isFullCheck ? 1.5 : 1),
          ),
        ),
        child: Row(
          children: <Widget>[
            SizedBox(
              width: 20,
              child: Text(
                '$position',
                style: theme.textTheme.labelSmall?.copyWith(
                  color: isFullCheck ? fullCheckColor : brandGrey,
                  fontWeight: isFullCheck ? FontWeight.w800 : FontWeight.w500,
                ),
              ),
            ),
            Expanded(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    current?.serial ?? (isNext ? 'next' : '—'),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.bodySmall?.copyWith(
                      fontWeight: current == null
                          ? FontWeight.w400
                          : FontWeight.w600,
                      color: current == null && isNext
                          ? theme.colorScheme.primary
                          : null,
                    ),
                  ),
                  if (isFullCheck)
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
            if (current != null) VerdictBadge(verdict: current.verdict),
          ],
        ),
      ),
    );
  }
}
