import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
  type ChartConfiguration,
  type ChartType,
} from 'chart.js';
import { Link } from 'react-router-dom';
import { STALE_OPEN_HOURS, formatAge, formatDate, formatDateTime } from '../format';
import { useInsights } from '../hooks/useInsights';
import type { InsightGranularity, InsightTotals } from '../types';

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler,
);

Chart.defaults.font.family = "'Helvetica Neue', Helvetica, Arial, system-ui, sans-serif";
Chart.defaults.font.size = 11;
Chart.defaults.color = '#54626f';

const RANGE_LABELS: Record<InsightGranularity, string> = {
  day: 'Daily',
  week: 'Weekly',
  month: 'Monthly',
};

const CURRENT_COLOR = '#0e7490';
const PREVIOUS_COLOR = '#b9c6d1';
const REJECT_COLOR = '#b3261e';
const ACCEPT_COLOR = '#15803d';

function rate(totals: InsightTotals): number | null {
  if (!totals.axles) return null;
  return Number(((totals.rejects / totals.axles) * 100).toFixed(1));
}

function change(current: number, previous: number): { text: string; tone: 'up' | 'down' | 'flat' } {
  if (!previous) {
    return {
      text: current ? 'nothing in the previous period' : 'nothing in either period',
      tone: 'flat',
    };
  }
  const percent = ((current - previous) / previous) * 100;
  return {
    text: `${percent >= 0 ? '+' : ''}${percent.toFixed(0)}% vs previous period`,
    tone: percent > 0 ? 'up' : percent < 0 ? 'down' : 'flat',
  };
}

export default function InsightsPage() {
  const [granularity, setGranularity] = useState<InsightGranularity>('day');
  const { data, loading, error } = useInsights(granularity);

  const recordsChart = useMemo<ChartConfiguration<'bar'> | null>(() => {
    if (!data) return null;
    return {
      type: 'bar',
      data: {
        labels: data.buckets.map((bucket) => bucket.label),
        datasets: [
          {
            label: 'This period',
            data: data.buckets.map((bucket) => bucket.current.records),
            backgroundColor: CURRENT_COLOR,
            maxBarThickness: 28,
            borderRadius: 0,
          },
          {
            label: 'Previous period',
            data: data.buckets.map((bucket) => bucket.previous.records),
            backgroundColor: PREVIOUS_COLOR,
            maxBarThickness: 28,
            borderRadius: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 9, boxHeight: 9 } },
        },
        scales: {
          x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 12 } },
          y: {
            beginAtZero: true,
            ticks: { precision: 0, stepSize: 1 },
            grid: { color: '#e4eaf0' },
          },
        },
      },
    };
  }, [data]);

  const rejectRateChart = useMemo<ChartConfiguration<'line'> | null>(() => {
    if (!data) return null;
    return {
      type: 'line',
      data: {
        labels: data.buckets.map((bucket) => bucket.label),
        datasets: [
          {
            label: 'This period',
            data: data.buckets.map((bucket) => rate(bucket.current)),
            borderColor: REJECT_COLOR,
            backgroundColor: 'rgba(179, 38, 30, 0.10)',
            fill: true,
            tension: 0,
            pointRadius: 2.5,
            pointBackgroundColor: REJECT_COLOR,
            spanGaps: true,
          },
          {
            label: 'Previous period',
            data: data.buckets.map((bucket) => rate(bucket.previous)),
            borderColor: PREVIOUS_COLOR,
            borderDash: [4, 3],
            fill: false,
            tension: 0,
            pointRadius: 2,
            pointBackgroundColor: PREVIOUS_COLOR,
            spanGaps: true,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 9, boxHeight: 9 } },
          tooltip: {
            callbacks: {
              label: (item) =>
                `${item.dataset.label}: ${item.parsed.y === null ? 'no axles' : `${item.parsed.y}% rejected`}`,
            },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 12 } },
          y: {
            beginAtZero: true,
            ticks: { callback: (value) => `${value}%` },
            grid: { color: '#e4eaf0' },
          },
        },
      },
    };
  }, [data]);

  const verdictChart = useMemo<ChartConfiguration<'doughnut'> | null>(() => {
    if (!data) return null;
    const accepted = data.totals.current.axles - data.totals.current.rejects;
    return {
      type: 'doughnut',
      data: {
        labels: ['Accepted', 'Rejected'],
        datasets: [
          {
            data: [accepted, data.totals.current.rejects],
            backgroundColor: [ACCEPT_COLOR, REJECT_COLOR],
            borderColor: '#ffffff',
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 9, boxHeight: 9 } },
          tooltip: {
            callbacks: {
              label: (item) => `${item.label}: ${item.parsed} axle(s)`,
            },
          },
        },
      },
    };
  }, [data]);

  const totals = data?.totals;
  const currentRate = totals ? rate(totals.current) : null;
  const previousRate = totals ? rate(totals.previous) : null;
  const noun = granularity === 'day' ? 'day' : granularity === 'week' ? 'week' : 'month';
  const staleCount = data ? data.open.sheets.filter((sheet) => sheet.stale).length : 0;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Insights</h1>
          <p className="subtitle">
            Submitted and signed sheets, bucketed by {noun}, with the same bucket from the previous
            window beside it. Open sheets are listed separately, and void sheets are excluded from
            the counts.
          </p>
        </div>
        <div className="segmented" role="group" aria-label="Reporting period">
          {(['day', 'week', 'month'] as const).map((option) => (
            <button
              key={option}
              type="button"
              className={granularity === option ? 'is-on' : undefined}
              onClick={() => setGranularity(option)}
            >
              {RANGE_LABELS[option]}
            </button>
          ))}
        </div>
      </header>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {!data && !error && <p className="hint">Loading insights…</p>}

      {data && totals && (
        <>
          <div className="kpis">
            <KpiCard
              label="Sheets"
              value={String(totals.current.records)}
              previous={totals.previous.records}
              current={totals.current.records}
            />
            <KpiCard
              label="Axles inspected"
              value={String(totals.current.axles)}
              previous={totals.previous.axles}
              current={totals.current.axles}
            />
            <KpiCard
              label="Rejected axles"
              value={String(totals.current.rejects)}
              previous={totals.previous.rejects}
              current={totals.current.rejects}
              invert
            />
            <KpiCard
              label="Reject rate"
              value={currentRate === null ? '—' : `${currentRate}%`}
              previous={previousRate ?? 0}
              current={currentRate ?? 0}
              invert
            />
          </div>

          <div className="charts">
            <section className="chart-card wide">
              <header className="chart-head">
                <h2>Records per {noun}</h2>
                <span className="hint small">
                  {RANGE_LABELS[granularity]} · {formatDate(data.windows.current.from)} –{' '}
                  {formatDate(data.windows.current.to)} compared with{' '}
                  {formatDate(data.windows.previous.from)} – {formatDate(data.windows.previous.to)}
                </span>
              </header>
              <ChartCanvas
                label={`Records per ${noun}, this period against the previous period`}
                config={recordsChart}
                height={300}
              />
            </section>

            <section className="chart-card">
              <header className="chart-head">
                <h2>Reject rate</h2>
                <span className="hint small">Share of inspected axles rejected</span>
              </header>
              <ChartCanvas
                label="Reject rate per bucket, this period against the previous period"
                config={rejectRateChart}
                height={240}
              />
            </section>

            <section className="chart-card">
              <header className="chart-head">
                <h2>Axle verdicts</h2>
                <span className="hint small">Current window</span>
              </header>
              {totals.current.axles === 0 ? (
                <p className="hint chart-empty">No axles were inspected in this window.</p>
              ) : (
                <ChartCanvas
                  label="Accepted against rejected axles in the current window"
                  config={verdictChart}
                  height={240}
                />
              )}
            </section>

            <section className="chart-card wide">
              <header className="chart-head">
                <h2>
                  Unsubmitted sheets <span className="hint">{data.open.total}</span>
                </h2>
                <span className="hint small">
                  Open sheets on the floor, oldest first. Not counted above.
                </span>
              </header>
              {staleCount > 0 && (
                <div className="warn-box" role="status">
                  <strong>
                    {staleCount === 1
                      ? `1 open sheet has waited more than ${STALE_OPEN_HOURS} hours.`
                      : `${staleCount} open sheets have waited more than ${STALE_OPEN_HOURS} hours.`}
                  </strong>
                  <p>Submit them or discard them if they are no longer needed.</p>
                </div>
              )}
              {data.open.sheets.length === 0 ? (
                <p className="hint chart-empty">No sheet is waiting to be submitted.</p>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Shift</th>
                        <th>Opened by</th>
                        <th className="num">Axles</th>
                        <th className="num">Rejects</th>
                        <th className="num">No verdict</th>
                        <th>Started</th>
                        <th>Open for</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.open.sheets.map((sheet) => (
                        <tr key={sheet.id}>
                          <td>
                            <Link to={`/records/${sheet.id}`} className="row-link">
                              {formatDate(sheet.sessionDate)}
                            </Link>
                          </td>
                          <td className="capitalise">{sheet.shift ?? '—'}</td>
                          <td>{sheet.openedBy ?? '—'}</td>
                          <td className="num mono">{sheet.axles}</td>
                          <td className="num mono">
                            {sheet.rejects > 0 ? (
                              <span className="pill rej">{sheet.rejects}</span>
                            ) : (
                              <span className="muted">0</span>
                            )}
                          </td>
                          <td className="num mono">{sheet.undecided}</td>
                          <td className="muted">{formatDateTime(sheet.startedAt)}</td>
                          <td className="muted">
                            {formatAge(sheet.startedAt)}{' '}
                            {sheet.stale && <span className="pill stale">Stale</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {data.open.total > data.open.sheets.length && (
                <p className="hint small">
                  Showing the oldest {data.open.sheets.length} of {data.open.total} open sheets.
                </p>
              )}
            </section>
          </div>

          <p className="hint small">
            {totals.current.signed} sheet(s) signed off in this window ·{' '}
            {totals.current.voids} voided · {data.open.total} open (not submitted). The current{' '}
            {noun} is still in progress, so the last bar is compared with a complete period.{' '}
            {loading ? 'Refreshing…' : ''}
          </p>
        </>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  current,
  previous,
  invert,
}: {
  label: string;
  value: string;
  current: number;
  previous: number;
  invert?: boolean;
}) {
  const delta = change(current, previous);
  const tone = invert
    ? delta.tone === 'up'
      ? 'down'
      : delta.tone === 'down'
        ? 'up'
        : 'flat'
    : delta.tone;
  return (
    <div className="kpi">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      <div className={`kpi-delta ${tone}`}>{delta.text}</div>
    </div>
  );
}

function ChartCanvas<T extends ChartType>({
  config,
  height,
  label,
}: {
  config: ChartConfiguration<T> | null;
  height: number;
  label: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvas.current || !config) return;
    const chart = new Chart(canvas.current, config);
    return () => chart.destroy();
  }, [config]);

  return (
    <div className="chart-frame" style={{ height }}>
      <canvas ref={canvas} role="img" aria-label={label} />
    </div>
  );
}
