import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../core/theme/app_theme.dart';
import '../data/models/insights.dart';

const Color chartCurrentColor = brandCharcoal;
const Color chartPreviousColor = brandGrey;
const Color chartRejectColor = failColor;
const Color chartAcceptColor = passColor;
const Color _gridColor = brandBorder;
const Color _labelColor = brandGrey;

/// Records per bucket: this period against the previous period.
class RecordsComparisonChart extends StatelessWidget {
  const RecordsComparisonChart({super.key, required this.buckets});

  final List<InsightBucket> buckets;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    var hasData = false;
    for (final bucket in buckets) {
      if (bucket.current.records > 0 || bucket.previous.records > 0) {
        hasData = true;
        break;
      }
    }
    if (buckets.isEmpty || !hasData) {
      return Text(
        'No records in this window.',
        style: theme.textTheme.bodySmall?.copyWith(color: _labelColor),
      );
    }
    final labelStyle =
        theme.textTheme.labelSmall?.copyWith(color: _labelColor) ??
        const TextStyle(fontSize: 10, color: _labelColor);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Semantics(
          label:
              'Bar chart of records per period, this period against the '
              'previous period.',
          child: SizedBox(
            height: 240,
            width: double.infinity,
            child: CustomPaint(
              painter: _RecordsBarPainter(
                buckets: buckets,
                labelStyle: labelStyle,
              ),
            ),
          ),
        ),
        const SizedBox(height: 10),
        const Wrap(
          spacing: 16,
          runSpacing: 6,
          children: <Widget>[
            _LegendItem(color: chartCurrentColor, label: 'This period'),
            _LegendItem(color: chartPreviousColor, label: 'Previous period'),
          ],
        ),
      ],
    );
  }
}

/// Reject rate per bucket: this period solid, previous period dashed.
class RejectRateChart extends StatelessWidget {
  const RejectRateChart({super.key, required this.buckets});

  final List<InsightBucket> buckets;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    var hasData = false;
    for (final bucket in buckets) {
      if (bucket.current.rejectRate != null ||
          bucket.previous.rejectRate != null) {
        hasData = true;
        break;
      }
    }
    if (buckets.isEmpty || !hasData) {
      return Text(
        'No axles were inspected in this window.',
        style: theme.textTheme.bodySmall?.copyWith(color: _labelColor),
      );
    }
    final labelStyle =
        theme.textTheme.labelSmall?.copyWith(color: _labelColor) ??
        const TextStyle(fontSize: 10, color: _labelColor);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Semantics(
          label:
              'Line chart of reject rate per period, this period against '
              'the previous period.',
          child: SizedBox(
            height: 220,
            width: double.infinity,
            child: CustomPaint(
              painter: _RejectRatePainter(
                buckets: buckets,
                labelStyle: labelStyle,
              ),
            ),
          ),
        ),
        const SizedBox(height: 10),
        const Wrap(
          spacing: 16,
          runSpacing: 6,
          children: <Widget>[
            _LegendItem(color: chartRejectColor, label: 'This period'),
            _LegendItem(color: chartPreviousColor, label: 'Previous period'),
          ],
        ),
      ],
    );
  }
}

/// Accepted against rejected axles for the current window.
class VerdictDoughnutChart extends StatelessWidget {
  const VerdictDoughnutChart({
    super.key,
    required this.accepted,
    required this.rejected,
  });

  final int accepted;
  final int rejected;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final safeAccepted = math.max(0, accepted);
    final safeRejected = math.max(0, rejected);
    final total = safeAccepted + safeRejected;
    if (total == 0) {
      return Text(
        'No axles were inspected in this window.',
        style: theme.textTheme.bodySmall?.copyWith(color: _labelColor),
      );
    }
    final labelStyle =
        theme.textTheme.labelSmall?.copyWith(color: _labelColor) ??
        const TextStyle(fontSize: 10, color: _labelColor);
    return Column(
      children: <Widget>[
        Semantics(
          label:
              'Doughnut chart: $safeAccepted accepted and $safeRejected rejected axles.',
          child: SizedBox(
            width: 200,
            height: 200,
            child: CustomPaint(
              painter: _VerdictDoughnutPainter(
                accepted: safeAccepted,
                rejected: safeRejected,
                labelStyle: labelStyle,
              ),
            ),
          ),
        ),
        const SizedBox(height: 12),
        Wrap(
          alignment: WrapAlignment.center,
          spacing: 16,
          runSpacing: 6,
          children: <Widget>[
            _LegendItem(
              color: chartAcceptColor,
              label: 'Accepted: $safeAccepted',
            ),
            _LegendItem(
              color: chartRejectColor,
              label: 'Rejected: $safeRejected',
            ),
          ],
        ),
      ],
    );
  }
}

class _LegendItem extends StatelessWidget {
  const _LegendItem({required this.color, required this.label});

  final Color color;
  final String label;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Container(
          width: 10,
          height: 10,
          decoration: BoxDecoration(
            color: color,
            borderRadius: BorderRadius.circular(2),
          ),
        ),
        const SizedBox(width: 6),
        Text(
          label,
          style: theme.textTheme.labelSmall?.copyWith(color: _labelColor),
        ),
      ],
    );
  }
}

class _RecordsBarPainter extends CustomPainter {
  _RecordsBarPainter({required this.buckets, required this.labelStyle});

  final List<InsightBucket> buckets;
  final TextStyle labelStyle;

  @override
  void paint(Canvas canvas, Size size) {
    final plot = _plotRect(size);
    var maxRecords = 0;
    for (final bucket in buckets) {
      maxRecords = math.max(
        maxRecords,
        math.max(bucket.current.records, bucket.previous.records),
      );
    }
    final axis = _niceAxis(maxRecords.toDouble());

    _paintGrid(canvas, plot, axis);
    _paintYLabels(
      canvas,
      plot,
      axis,
      labelStyle,
      (value) => value.toStringAsFixed(axis.decimals),
    );

    final count = buckets.length;
    final slot = plot.width / count;
    final barWidth = math.min(14.0, slot * 0.28);
    final gap = math.min(2.0, slot * 0.06);
    final currentPaint = Paint()..color = chartCurrentColor;
    final previousPaint = Paint()..color = chartPreviousColor;

    for (var i = 0; i < count; i++) {
      final bucket = buckets[i];
      final centerX = plot.left + slot * (i + 0.5);
      _paintBar(
        canvas,
        plot,
        axis,
        centerX - gap / 2 - barWidth,
        barWidth,
        bucket.current.records.toDouble(),
        currentPaint,
      );
      _paintBar(
        canvas,
        plot,
        axis,
        centerX + gap / 2,
        barWidth,
        bucket.previous.records.toDouble(),
        previousPaint,
      );
    }

    _paintXLabels(
      canvas,
      size,
      plot,
      buckets.map((bucket) => bucket.label).toList(growable: false),
    );
  }

  void _paintBar(
    Canvas canvas,
    Rect plot,
    _Axis axis,
    double left,
    double width,
    double value,
    Paint paint,
  ) {
    if (value <= 0) return;
    final height = (value / axis.max) * plot.height;
    final rect = Rect.fromLTWH(left, plot.bottom - height, width, height);
    final radius = Radius.circular(math.min(2, width / 3));
    canvas.drawRRect(
      RRect.fromRectAndCorners(rect, topLeft: radius, topRight: radius),
      paint,
    );
  }

  @override
  bool shouldRepaint(covariant _RecordsBarPainter oldDelegate) {
    return oldDelegate.buckets != buckets ||
        oldDelegate.labelStyle != labelStyle;
  }
}

class _RejectRatePainter extends CustomPainter {
  _RejectRatePainter({required this.buckets, required this.labelStyle});

  final List<InsightBucket> buckets;
  final TextStyle labelStyle;

  @override
  void paint(Canvas canvas, Size size) {
    final plot = _plotRect(size);
    var maxRate = 0.0;
    for (final bucket in buckets) {
      for (final rate in <double?>[
        bucket.current.rejectRate,
        bucket.previous.rejectRate,
      ]) {
        if (rate != null && rate > maxRate) maxRate = rate;
      }
    }
    final axis = _niceAxis(maxRate);

    _paintGrid(canvas, plot, axis);
    _paintYLabels(
      canvas,
      plot,
      axis,
      labelStyle,
      (value) => '${value.toStringAsFixed(axis.decimals)}%',
    );

    final count = buckets.length;
    final slot = plot.width / count;
    Offset pointFor(int index, double rate) {
      final x = plot.left + slot * (index + 0.5);
      final y = plot.bottom - (rate / axis.max) * plot.height;
      return Offset(x, y);
    }

    final previousPoints = <Offset>[];
    final currentPoints = <Offset>[];
    for (var i = 0; i < count; i++) {
      final currentRate = buckets[i].current.rejectRate;
      if (currentRate != null) {
        currentPoints.add(pointFor(i, currentRate));
      }
      final previousRate = buckets[i].previous.rejectRate;
      if (previousRate != null) {
        previousPoints.add(pointFor(i, previousRate));
      }
    }

    final previousPaint = Paint()
      ..color = chartPreviousColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2;
    final currentPaint = Paint()
      ..color = chartRejectColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2;

    _paintLine(canvas, previousPoints, previousPaint, dashed: true);
    _paintLine(canvas, currentPoints, currentPaint);
    _paintDots(canvas, previousPoints, chartPreviousColor, 2);
    _paintDots(canvas, currentPoints, chartRejectColor, 2.5);

    _paintXLabels(
      canvas,
      size,
      plot,
      buckets.map((bucket) => bucket.label).toList(growable: false),
    );
  }

  void _paintLine(
    Canvas canvas,
    List<Offset> points,
    Paint paint, {
    bool dashed = false,
  }) {
    if (points.length < 2) return;
    final path = Path()..moveTo(points.first.dx, points.first.dy);
    for (final point in points.skip(1)) {
      path.lineTo(point.dx, point.dy);
    }
    if (!dashed) {
      canvas.drawPath(path, paint);
      return;
    }
    for (final metric in path.computeMetrics()) {
      var distance = 0.0;
      while (distance < metric.length) {
        final end = math.min(distance + 4, metric.length);
        canvas.drawPath(metric.extractPath(distance, end), paint);
        distance = end + 3;
      }
    }
  }

  void _paintDots(
    Canvas canvas,
    List<Offset> points,
    Color color,
    double radius,
  ) {
    final paint = Paint()..color = color;
    for (final point in points) {
      canvas.drawCircle(point, radius, paint);
    }
  }

  @override
  bool shouldRepaint(covariant _RejectRatePainter oldDelegate) {
    return oldDelegate.buckets != buckets ||
        oldDelegate.labelStyle != labelStyle;
  }
}

class _VerdictDoughnutPainter extends CustomPainter {
  _VerdictDoughnutPainter({
    required this.accepted,
    required this.rejected,
    required this.labelStyle,
  });

  final int accepted;
  final int rejected;
  final TextStyle labelStyle;

  @override
  void paint(Canvas canvas, Size size) {
    final total = accepted + rejected;
    if (total == 0) return;
    final center = size.center(Offset.zero);
    final outerRadius = size.shortestSide / 2;
    final strokeWidth = outerRadius * 0.38;
    final radius = outerRadius - strokeWidth / 2;
    final rect = Rect.fromCircle(center: center, radius: radius);
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeWidth;

    const start = -math.pi / 2;
    final acceptSweep = 2 * math.pi * (accepted / total);
    if (accepted > 0) {
      canvas.drawArc(
        rect,
        start,
        acceptSweep,
        false,
        paint..color = chartAcceptColor,
      );
    }
    if (rejected > 0) {
      canvas.drawArc(
        rect,
        start + acceptSweep,
        2 * math.pi * (rejected / total),
        false,
        paint..color = chartRejectColor,
      );
    }

    final valuePainter = TextPainter(
      text: TextSpan(
        text: '$total',
        style: const TextStyle(
          fontSize: 22,
          fontWeight: FontWeight.w800,
          color: brandCharcoal,
        ),
      ),
      textDirection: TextDirection.ltr,
    )..layout();
    valuePainter.paint(
      canvas,
      Offset(
        center.dx - valuePainter.width / 2,
        center.dy - valuePainter.height,
      ),
    );

    final labelPainter = TextPainter(
      text: TextSpan(text: total == 1 ? 'axle' : 'axles', style: labelStyle),
      textDirection: TextDirection.ltr,
    )..layout();
    labelPainter.paint(
      canvas,
      Offset(center.dx - labelPainter.width / 2, center.dy + 2),
    );
  }

  @override
  bool shouldRepaint(covariant _VerdictDoughnutPainter oldDelegate) {
    return oldDelegate.accepted != accepted ||
        oldDelegate.rejected != rejected ||
        oldDelegate.labelStyle != labelStyle;
  }
}

const double _padLeft = 36;
const double _padRight = 6;
const double _padTop = 8;
const double _padBottom = 24;

Rect _plotRect(Size size) {
  return Rect.fromLTRB(
    _padLeft,
    _padTop,
    size.width - _padRight,
    size.height - _padBottom,
  );
}

class _Axis {
  const _Axis({required this.max, required this.step, required this.decimals});

  final double max;
  final double step;
  final int decimals;
}

_Axis _niceAxis(double rawMax, {int divisions = 4}) {
  final safeMax = rawMax <= 0 ? 1.0 : rawMax;
  final rough = safeMax / divisions;
  final magnitude = math
      .pow(10, (math.log(rough) / math.ln10).floor())
      .toDouble();
  final normalized = rough / magnitude;
  final double nice;
  if (normalized <= 1) {
    nice = 1;
  } else if (normalized <= 2) {
    nice = 2;
  } else if (normalized <= 2.5) {
    nice = 2.5;
  } else if (normalized <= 5) {
    nice = 5;
  } else {
    nice = 10;
  }
  final step = nice * magnitude;
  var decimals = 0;
  var scaled = step;
  while ((scaled - scaled.roundToDouble()).abs() > 1e-9 && decimals < 2) {
    scaled *= 10;
    decimals++;
  }
  return _Axis(max: step * divisions, step: step, decimals: decimals);
}

void _paintGrid(Canvas canvas, Rect plot, _Axis axis) {
  final gridPaint = Paint()
    ..color = _gridColor
    ..strokeWidth = 1;
  for (var i = 0; i <= 4; i++) {
    final value = axis.step * i;
    final y = plot.bottom - (value / axis.max) * plot.height;
    canvas.drawLine(Offset(plot.left, y), Offset(plot.right, y), gridPaint);
  }
}

/// Shared by the bar and line painters to draw y-axis labels.
void _paintYLabels(
  Canvas canvas,
  Rect plot,
  _Axis axis,
  TextStyle style,
  String Function(double value) format,
) {
  for (var i = 0; i <= 4; i++) {
    final value = axis.step * i;
    final y = plot.bottom - (value / axis.max) * plot.height;
    final painter = TextPainter(
      text: TextSpan(text: format(value), style: style),
      textDirection: TextDirection.ltr,
      maxLines: 1,
    )..layout(maxWidth: _padLeft - 8);
    painter.paint(
      canvas,
      Offset(plot.left - 6 - painter.width, y - painter.height / 2),
    );
  }
}

void _paintXLabels(Canvas canvas, Size size, Rect plot, List<String> labels) {
  if (labels.isEmpty) return;
  final count = labels.length;
  final maxLabels = math.max(1, (plot.width / 52).floor());
  final step = math.max(1, (count / maxLabels).ceil());
  final slot = plot.width / count;
  final style = TextStyle(fontSize: 10, color: _labelColor);
  for (var i = 0; i < count; i += step) {
    final painter = TextPainter(
      text: TextSpan(text: labels[i], style: style),
      textDirection: TextDirection.ltr,
      maxLines: 1,
      ellipsis: '…',
    )..layout(maxWidth: slot * step);
    final centerX = plot.left + slot * (i + 0.5);
    final x = (centerX - painter.width / 2)
        .clamp(0.0, math.max(0.0, size.width - painter.width))
        .toDouble();
    painter.paint(canvas, Offset(x, plot.bottom + 6));
  }
}
