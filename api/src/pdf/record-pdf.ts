import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import fontkit from '@pdf-lib/fontkit';
import {
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFString,
  degrees,
  rgb,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib';
import type { DueCharacteristic, DueSet } from '../templates/resolver.ts';
import type { EndSide } from '../templates/types.ts';

/**
 * The signed record export.
 *
 * It mirrors QAF 7.1-A31: page one is the measurement record (three groups,
 * eleven characteristics, both axle ends), page two is the traceability
 * register, the form's own revision history and the sign-off block. What the
 * paper cannot carry — the record id, its revision, the sealed hash and the
 * hash check — sits in the identity block underneath the signatures.
 *
 * The file targets PDF/A-2b (ISO 19005-2): every font is embedded as a subset,
 * an sRGB output intent is present, and XMP declares the conformance level.
 */

export interface PdfLimits {
  lsl?: number | null;
  usl?: number | null;
  decimals?: number | null;
  unit?: string | null;
  policy?: string | null;
}

export interface PdfReading {
  characteristicNo: number;
  measureId: string;
  endSide: EndSide;
  readingIndex: number;
  value: number | string | null;
  textValue: string | null;
  passed: boolean | null;
  limits: PdfLimits;
}

export interface PdfUnit {
  id: string;
  column: number;
  position: number;
  role: 'full_check' | 'follower';
  serial: string | null;
  verdict: 'acc' | 'rej' | null;
  comment?: string | null;
  due: DueSet | null;
  readings: PdfReading[];
}

export interface PdfSignature {
  role: string;
  signer_name: string;
  signed_at: string | Date;
  method: string;
  meaning: string | null;
  comment?: string | null;
  record_hash: string | null;
}

export interface PdfRevisionEntry {
  page: string;
  reason: string;
  date: string;
  reviewer: string;
  position: string;
}

export interface RecordPdfInput {
  session: {
    id: string;
    status: 'open' | 'submitted' | 'signed' | 'void';
    sessionDate: string | Date;
    shift: string | null;
    operatorInitial: string;
    wheelsetSize: string | null;
    startup: boolean;
    startedAt: string | Date;
    submittedAt: string | Date | null;
    signedAt: string | Date | null;
    recordHash: string | null;
    supersedesId: string | null;
  };
  template: {
    key: string;
    documentNumber: string;
    revision: string;
    title: string;
    units: string;
    document: {
      number: string;
      reference?: string;
      revision: string;
      issued?: string;
      preparedBy?: string;
      approvedBy?: string;
      controlNote?: string;
      revisionHistory?: PdfRevisionEntry[];
    };
    globalNotes: string[];
    appliesTo?: { partNumber?: string; drawingNumber?: string };
    sampling: { columns: number; lotSize: number; rule: string };
    characteristics?: { no: number; label: string; ends?: EndSide[] }[];
  };
  units: PdfUnit[];
  signatures: PdfSignature[];
  /** 1 for the first issue, 2 for the amendment that supersedes it, and so on. */
  recordRevision: number;
  supersededBy: string | null;
  integrity: { expected: string | null; actual: string; matches: boolean };
  exportedBy: string;
  generatedAt: Date;
}

const ink = rgb(0.1, 0.12, 0.14);
const muted = rgb(0.42, 0.45, 0.48);
const accent = rgb(0.11, 0.31, 0.5);
const rule = rgb(0.79, 0.81, 0.84);
const tint = rgb(0.965, 0.972, 0.98);
const zebra = rgb(0.985, 0.988, 0.992);
const bad = rgb(0.66, 0.09, 0.13);

const LETTER = { width: 612, height: 792 };
const LANDSCAPE = { width: 792, height: 612 };
const CONTENT_TOP = 88;

type Color = ReturnType<typeof rgb>;

interface Assets {
  regular: Uint8Array;
  bold: Uint8Array;
  icc: Uint8Array;
}

let cached: Assets | null = null;

async function assets(): Promise<Assets> {
  if (!cached) {
    cached = {
      regular: await readFile(new URL('../../assets/fonts/DejaVuSans.ttf', import.meta.url)),
      bold: await readFile(new URL('../../assets/fonts/DejaVuSans-Bold.ttf', import.meta.url)),
      icc: await readFile(new URL('../../assets/icc/sRGB-v2-magic.icc', import.meta.url)),
    };
  }
  return cached;
}

// ---------------------------------------------------------------------------
// Drawing primitives — top-down coordinates, because the form is laid out that
// way. Every helper converts once, at the page's own height.
// ---------------------------------------------------------------------------

function text(
  page: PDFPage,
  font: PDFFont,
  value: string,
  x: number,
  top: number,
  size: number,
  color: Color = ink,
) {
  page.drawText(value, { x, y: page.getHeight() - top - size * 0.82, size, font, color });
}

function textRight(
  page: PDFPage,
  font: PDFFont,
  value: string,
  right: number,
  top: number,
  size: number,
  color: Color = ink,
) {
  text(page, font, value, right - font.widthOfTextAtSize(value, size), top, size, color);
}

function textCenter(
  page: PDFPage,
  font: PDFFont,
  value: string,
  left: number,
  width: number,
  top: number,
  size: number,
  color: Color = ink,
) {
  text(page, font, value, left + (width - font.widthOfTextAtSize(value, size)) / 2, top, size, color);
}

function rect(
  page: PDFPage,
  x: number,
  top: number,
  width: number,
  height: number,
  options: { fill?: Color; border?: Color; borderWidth?: number } = {},
) {
  page.drawRectangle({
    x,
    y: page.getHeight() - top - height,
    width,
    height,
    color: options.fill,
    borderColor: options.border,
    borderWidth: options.borderWidth ?? 0,
  });
}

function hrule(page: PDFPage, x: number, top: number, width: number, color: Color = rule, thickness = 0.5) {
  page.drawLine({
    start: { x, y: page.getHeight() - top },
    end: { x: x + width, y: page.getHeight() - top },
    thickness,
    color,
  });
}

function wrap(font: PDFFont, value: string, size: number, maxWidth: number): string[] {
  const words = value.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (!line || font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function fit(font: PDFFont, value: string, size: number, maxWidth: number): string {
  if (font.widthOfTextAtSize(value, size) <= maxWidth) return value;
  let out = value;
  while (out.length > 1 && font.widthOfTextAtSize(`${out}…`, size) > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function wrapFit(
  font: PDFFont,
  value: string,
  size: number,
  maxWidth: number,
  maxLines: number,
): string[] {
  const lines = wrap(font, value, size, maxWidth);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = fit(font, `${kept[maxLines - 1]} ${lines.slice(maxLines).join(' ')}`, size, maxWidth);
  return kept;
}

function lineBlock(
  page: PDFPage,
  font: PDFFont,
  lines: string[],
  x: number,
  top: number,
  size: number,
  leading: number,
  color: Color = ink,
) {
  lines.forEach((line, index) => text(page, font, line, x, top + index * leading, size, color));
}

// ---------------------------------------------------------------------------
// Record shaping
// ---------------------------------------------------------------------------

function numberText(value: number | string | null, decimals: number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const n = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(n)) return String(value);
  return n.toFixed(Math.max(0, Math.min(6, decimals ?? 3)));
}

function dateText(value: string | Date | null | undefined): string {
  if (!value) return '—';
  if (typeof value === 'string') {
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(value);
    if (match) return match[1]!;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString().slice(0, 10);
}

function utcText(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

function shiftText(value: string | null): string {
  if (!value) return '—';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function wheelsetText(value: string | null): string {
  if (value === 'R') return 'R — Regular';
  if (value === 'OS') return 'OS — Oversize';
  return '—';
}

interface Cell {
  lines: string[];
  failed: boolean;
  done: boolean;
}

function cellFor(unit: PdfUnit, characteristic: DueCharacteristic, end: EndSide): Cell {
  const readings = unit.readings.filter(
    (reading) => reading.characteristicNo === characteristic.no && reading.endSide === end,
  );
  if (!readings.length) return { lines: ['—'], failed: false, done: false };

  if (characteristic.type === 'measure' && characteristic.measures.length) {
    const lines: string[] = [];
    let failed = false;
    let done = false;
    for (const measure of characteristic.measures) {
      const values = readings
        .filter((reading) => reading.measureId === measure.measureId)
        .sort((a, b) => a.readingIndex - b.readingIndex);
      if (!values.length) {
        lines.push('—');
        continue;
      }
      done = true;
      const decimals = values[0]?.limits?.decimals ?? measure.decimals ?? 3;
      lines.push(values.map((value) => numberText(value.value, decimals)).join('  '));
      if (values.some((value) => value.passed === false)) failed = true;
    }
    return { lines, failed, done };
  }

  const reading = readings[0]!;
  const pass = reading.passed === true || reading.textValue === 'pass';
  const fail = reading.passed === false || reading.textValue === 'fail';
  return {
    lines: [fail ? 'FAIL' : pass ? 'PASS' : '—'],
    failed: fail,
    done: pass || fail,
  };
}

function rowVerdict(st: Cell, nst: Cell): 'acc' | 'rej' | null {
  if (st.failed || nst.failed) return 'rej';
  if (st.done && nst.done) return 'acc';
  return null;
}

// ---------------------------------------------------------------------------
// Chrome
// ---------------------------------------------------------------------------

function statusLabel(status: RecordPdfInput['session']['status']): { label: string; color: Color } {
  if (status === 'signed') return { label: 'SIGNED — APPROVED', color: accent };
  if (status === 'void') return { label: 'VOID', color: bad };
  return { label: 'DRAFT — NOT SIGNED', color: bad };
}

function drawChrome(
  page: PDFPage,
  index: number,
  total: number,
  input: RecordPdfInput,
  pageLabel: string,
) {
  const width = page.getWidth();
  const margin = width > 700 ? 34 : 40;
  const right = width - margin;
  const document = input.template.document;
  const status = statusLabel(input.session.status);

  text(page, chromeFonts.bold, 'RONSCON INC. · WHEEL & AXLE SHOP', margin, 28, 6.6, accent);
  textRight(
    page,
    chromeFonts.bold,
    `${document.number.toUpperCase()} · REVISION ${document.revision}`,
    right,
    28,
    6.6,
    accent,
  );

  text(page, chromeFonts.bold, input.template.title, margin, 41, 13, ink);
  textRight(page, chromeFonts.bold, status.label, right, 44, 6.4, status.color);

  const prepared = document.preparedBy ? `Prepared ${document.preparedBy}` : null;
  const approved = document.approvedBy ? `Approved ${document.approvedBy}` : null;
  const meta = [
    document.reference ? `Ref ${document.reference}` : null,
    document.issued ? `Issued ${document.issued}` : null,
    prepared,
    approved,
  ]
    .filter(Boolean)
    .join(' · ');
  text(page, chromeFonts.regular, meta, margin, 60, 6.6, muted);
  textRight(page, chromeFonts.regular, `Page ${index + 1} of ${total} — ${pageLabel}`, right, 60, 6.6, muted);

  hrule(page, margin, 74, width - margin * 2, accent, 0.9);

  hrule(page, margin, page.getHeight() - 34, width - margin * 2);
  const hashShort = (input.session.recordHash ?? input.integrity.actual).slice(0, 24);
  const left = `Digital record copy · record ${input.session.id} · revision ${input.recordRevision} · SHA-256 ${hashShort}…`;
  text(page, chromeFonts.regular, fit(chromeFonts.regular, left, 5.6, width - margin * 2 - 200), margin, page.getHeight() - 26, 5.6, muted);
  textRight(
    page,
    chromeFonts.regular,
    `${utcText(input.generatedAt)} · PDF/A-2b`,
    right,
    page.getHeight() - 26,
    5.6,
    muted,
  );

  if (input.session.status === 'void') {
    page.drawText('VOID', {
      x: width / 2 - 110,
      y: page.getHeight() / 2 - 60,
      size: 120,
      font: chromeFonts.bold,
      color: rgb(0.88, 0.89, 0.91),
      rotate: degrees(28),
    });
  }
}

/**
 * Set once per document, immediately before the synchronous drawing pass. No
 * await sits between that assignment and the last draw call, so concurrent
 * exports cannot interleave their fonts.
 */
let chromeFonts: { regular: PDFFont; bold: PDFFont };

// ---------------------------------------------------------------------------
// Page one — measurements, three groups across
// ---------------------------------------------------------------------------

function drawIdentification(page: PDFPage, x: number, top: number, width: number, input: RecordPdfInput) {
  const units = input.units;
  const rejects = units.filter((unit) => unit.verdict === 'rej').length;
  const slots = input.template.sampling.columns * input.template.sampling.lotSize;
  const fields: [string, string][] = [
    ['DATE', dateText(input.session.sessionDate)],
    ['SHIFT', shiftText(input.session.shift)],
    ['WHEELSET SIZE', wheelsetText(input.session.wheelsetSize)],
    ['OPERATOR INITIAL', input.session.operatorInitial || '—'],
    ['PART #', input.template.appliesTo?.partNumber ?? '—'],
    ['DWR #', input.template.appliesTo?.drawingNumber ?? '—'],
    ['AXLES / REJECTS', `${units.length} of ${slots} · ${rejects} REJ`],
  ];
  const weights = [86, 86, 120, 96, 96, 96, 144];
  const totalWeight = weights.reduce((sum, value) => sum + value, 0);
  const gap = 8;
  const usable = width - gap * (fields.length - 1);
  let cursor = x;

  fields.forEach(([label, value], index) => {
    const fieldWidth = (usable * weights[index]!) / totalWeight;
    text(page, chromeFonts.bold, label, cursor, top, 5.2, muted);
    text(page, chromeFonts.bold, fit(chromeFonts.bold, value, 8.4, fieldWidth), cursor, top + 9, 8.4, ink);
    hrule(page, cursor, top + 24, fieldWidth);
    cursor += fieldWidth + gap;
  });

  return 28;
}

function drawMeasureBlock(
  page: PDFPage,
  x: number,
  top: number,
  width: number,
  unit: PdfUnit | null,
  column: number,
  grid: { no: number; label: string; ends?: EndSide[] }[],
) {
  const pad = 4;
  const headHeight = 26;
  const headerHeight = 14;
  const rowHeight = 31;

  rect(page, x, top, width, headHeight, { fill: tint });
  rect(page, x, top, width, headHeight, { border: rule, borderWidth: 0.5 });

  text(page, chromeFonts.bold, `GROUP ${column}`, x + pad + 1, top + 4, 6.6, accent);
  textRight(
    page,
    chromeFonts.bold,
    unit ? (unit.role === 'full_check' ? 'FULL CHECK' : 'FOLLOWER') : 'EMPTY',
    x + width - pad,
    top + 4,
    5.2,
    muted,
  );
  text(page, chromeFonts.bold, unit?.serial ?? '—', x + pad + 1, top + 12, 9, unit ? ink : muted);

  if (unit?.verdict) {
    const label = unit.verdict === 'acc' ? 'ACC' : 'REJ';
    const color = unit.verdict === 'acc' ? accent : bad;
    const boxWidth = 24;
    rect(page, x + width - pad - boxWidth, top + 13, boxWidth, 10, { border: color, borderWidth: 0.7 });
    textCenter(page, chromeFonts.bold, label, x + width - pad - boxWidth, boxWidth, top + 14, 5.8, color);
  }

  const tableTop = top + headHeight;
  rect(page, x, tableTop, width, headerHeight, { fill: tint });
  hrule(page, x, tableTop, width, rule);
  hrule(page, x, tableTop + headerHeight, width, rule);

  const columns = {
    no: { x: x + pad, width: 11 },
    label: { x: x + 18, width: 86 },
    st: { x: x + 106, width: 46 },
    nst: { x: x + 154, width: 46 },
    acc: { x: x + 203, width: 11 },
    rej: { x: x + 217, width: 11 },
  };

  textRight(page, chromeFonts.bold, '#', columns.no.x + columns.no.width, tableTop + 4, 5.2, muted);
  text(page, chromeFonts.bold, 'CHARACTERISTIC', columns.label.x, tableTop + 4, 5.2, muted);
  textCenter(page, chromeFonts.bold, 'ST', columns.st.x, columns.st.width, tableTop + 4, 5.2, muted);
  textCenter(page, chromeFonts.bold, 'NST', columns.nst.x, columns.nst.width, tableTop + 4, 5.2, muted);
  textCenter(page, chromeFonts.bold, 'ACC', columns.acc.x - 3, 17, tableTop + 4, 4.6, muted);
  textCenter(page, chromeFonts.bold, 'REJ', columns.rej.x - 2, 17, tableTop + 4, 4.6, muted);

  let rowTop = tableTop + headerHeight;

  if (!unit || !unit.due) {
    for (let index = 0; index < 11; index += 1) {
      const row = grid[index];
      if (index % 2 === 1) rect(page, x, rowTop, width, rowHeight, { fill: zebra });
      if (row) {
        textRight(page, chromeFonts.regular, String(row.no), columns.no.x + columns.no.width, rowTop + 5, 5.7, muted);
        lineBlock(page, chromeFonts.regular, wrapFit(chromeFonts.regular, row.label, 5.7, columns.label.width, 3), columns.label.x, rowTop + 5, 5.7, 7, ink);
      }
      hrule(page, x, rowTop + rowHeight, width);
      rowTop += rowHeight;
    }
    rect(page, x, top, width, rowTop - top, { border: rule, borderWidth: 0.5 });
    return rowTop - top;
  }

  for (const characteristic of unit.due.characteristics) {
    const st = cellFor(unit, characteristic, 'ST');
    const nst = cellFor(unit, characteristic, 'NST');
    const verdict = rowVerdict(st, nst);
    const failed = st.failed || nst.failed;

    if (verdict === 'rej') rect(page, x, rowTop, width, rowHeight, { fill: rgb(0.995, 0.96, 0.96) });
    else if (characteristic.no % 2 === 0) rect(page, x, rowTop, width, rowHeight, { fill: zebra });

    textRight(
      page,
      failed ? chromeFonts.bold : chromeFonts.regular,
      String(characteristic.no),
      columns.no.x + columns.no.width,
      rowTop + 5,
      5.7,
      failed ? bad : muted,
    );
    lineBlock(
      page,
      chromeFonts.regular,
      wrapFit(chromeFonts.regular, characteristic.label, 5.7, columns.label.width, 3),
      columns.label.x,
      rowTop + 5,
      5.7,
      7,
      ink,
    );

    const drawValues = (cell: Cell, column: { x: number; width: number }) => {
      const lines = cell.lines.slice(0, 3);
      const blockHeight = lines.length * 7;
      const start = rowTop + (rowHeight - blockHeight) / 2 - 1;
      const font = cell.failed ? chromeFonts.bold : chromeFonts.regular;
      lines.forEach((line, index) => {
        textCenter(
          page,
          font,
          fit(font, line, 5.7, column.width),
          column.x,
          column.width,
          start + index * 7,
          5.7,
          cell.failed ? bad : ink,
        );
      });
    };

    drawValues(st, columns.st);
    drawValues(nst, columns.nst);

    const boxTop = rowTop + 10.5;
    if (verdict === 'acc') {
      rect(page, columns.acc.x, boxTop, 9, 9, { border: accent, borderWidth: 0.7 });
      textCenter(page, chromeFonts.bold, '✓', columns.acc.x, 9, boxTop + 0.4, 7.2, accent);
    } else {
      rect(page, columns.acc.x, boxTop, 9, 9, { border: rule, borderWidth: 0.5 });
    }
    if (verdict === 'rej') {
      rect(page, columns.rej.x, boxTop, 9, 9, { border: bad, borderWidth: 0.7 });
      textCenter(page, chromeFonts.bold, '✓', columns.rej.x, 9, boxTop + 0.4, 7.2, bad);
    } else {
      rect(page, columns.rej.x, boxTop, 9, 9, { border: rule, borderWidth: 0.5 });
    }

    hrule(page, x, rowTop + rowHeight, width);
    rowTop += rowHeight;
  }

  rect(page, x, top, width, rowTop - top, { border: rule, borderWidth: 0.5 });
  return rowTop - top;
}

// ---------------------------------------------------------------------------
// Page two — register, revision history, sign-off, identity
// ---------------------------------------------------------------------------

function drawRegister(page: PDFPage, x: number, top: number, width: number, input: RecordPdfInput) {
  const columns = input.template.sampling.columns;
  const lotSize = input.template.sampling.lotSize;
  const gap = 12;
  const blockWidth = (width - gap * (columns - 1)) / columns;
  const rowHeight = 16;

  for (let column = 1; column <= columns; column += 1) {
    const left = x + (column - 1) * (blockWidth + gap);
    const fullCheck = input.units.find((unit) => unit.column === column && unit.role === 'full_check');

    rect(page, left, top, blockWidth, 22, { fill: tint });
    text(page, chromeFonts.bold, `GROUP ${column}`, left + 4, top + 3, 6.4, accent);
    textRight(
      page,
      chromeFonts.regular,
      fit(chromeFonts.regular, fullCheck?.serial ? `FC ${fullCheck.serial}` : 'no full check', 5.4, blockWidth - 46),
      left + blockWidth - 4,
      top + 4,
      5.4,
      muted,
    );
    text(
      page,
      chromeFonts.regular,
      `positions ${(column - 1) * lotSize + 1}–${column * lotSize}`,
      left + 4,
      top + 11,
      5.2,
      muted,
    );

    const tableTop = top + 22;
    rect(page, left, tableTop, blockWidth, 12, { fill: tint });
    textRight(page, chromeFonts.bold, '#', left + 14, tableTop + 3, 5, muted);
    text(page, chromeFonts.bold, 'SERIAL', left + 17, tableTop + 3, 5, muted);
    textCenter(page, chromeFonts.bold, 'ACC', left + blockWidth - 47, 20, tableTop + 3, 5, muted);
    textCenter(page, chromeFonts.bold, 'REJ', left + blockWidth - 23, 20, tableTop + 3, 5, muted);

    let rowTop = tableTop + 12;
    for (let position = 1; position <= lotSize; position += 1) {
      const unit = input.units.find(
        (candidate) => candidate.column === column && candidate.position === position,
      );
      if (unit?.verdict === 'rej') rect(page, left, rowTop, blockWidth, rowHeight, { fill: rgb(0.995, 0.96, 0.96) });
      else if (position % 2 === 0) rect(page, left, rowTop, blockWidth, rowHeight, { fill: zebra });

      textRight(page, chromeFonts.regular, String(position), left + 14, rowTop + 4, 5.8, muted);
      text(
        page,
        chromeFonts.bold,
        unit?.serial ? fit(chromeFonts.bold, unit.serial, 6.6, blockWidth - 66) : '—',
        left + 17,
        rowTop + 3.5,
        6.6,
        unit ? ink : muted,
      );

      const accX = left + blockWidth - 47;
      const rejX = left + blockWidth - 23;
      const boxTop = rowTop + 4;
      if (unit?.verdict === 'acc') {
        rect(page, accX, boxTop, 9, 9, { border: accent, borderWidth: 0.7 });
        textCenter(page, chromeFonts.bold, '✓', accX, 9, boxTop + 0.4, 7, accent);
      } else {
        rect(page, accX, boxTop, 9, 9, { border: rule, borderWidth: 0.5 });
      }
      if (unit?.verdict === 'rej') {
        rect(page, rejX, boxTop, 9, 9, { border: bad, borderWidth: 0.7 });
        textCenter(page, chromeFonts.bold, '✓', rejX, 9, boxTop + 0.4, 7, bad);
      } else {
        rect(page, rejX, boxTop, 9, 9, { border: rule, borderWidth: 0.5 });
      }

      hrule(page, left, rowTop + rowHeight, blockWidth);
      rowTop += rowHeight;
    }

    rect(page, left, top, blockWidth, rowTop - top, { border: rule, borderWidth: 0.5 });
  }

  return 22 + 12 + lotSize * rowHeight;
}

// ---------------------------------------------------------------------------
// Axle comments
// ---------------------------------------------------------------------------

function drawCommentsPageHeading(
  page: PDFPage,
  margin: number,
  top: number,
  width: number,
  continued: boolean,
) {
  text(
    page,
    chromeFonts.bold,
    continued ? 'Axle comments (continued)' : 'Axle comments',
    margin,
    top,
    9,
    ink,
  );
  textRight(
    page,
    chromeFonts.regular,
    'Comments recorded against each axle',
    margin + width,
    top + 1,
    6,
    muted,
  );
  hrule(page, margin, top + 12, width, accent, 0.7);
}

/**
 * Full comments for every axle that has one. The register has one short row per
 * axle, so comments get their own pages with wrapping instead of being cut off.
 */
function drawCommentPages(
  document: PDFDocument,
  input: RecordPdfInput,
  pages: PDFPage[],
  pageLabels: string[],
) {
  const lotSize = input.template.sampling.lotSize;
  const commented = input.units
    .filter((unit) => unit.comment?.trim())
    .sort((a, b) => a.column - b.column || a.position - b.position);
  if (!commented.length) return;

  const margin = 40;
  const width = LETTER.width - margin * 2;
  const bodyTop = CONTENT_TOP;
  const bodyBottom = LETTER.height - 50;
  let page: PDFPage | null = null;
  let top = bodyTop;

  const startPage = (continued: boolean) => {
    page = document.addPage([LETTER.width, LETTER.height]);
    pages.push(page);
    pageLabels.push('axle comments');
    drawCommentsPageHeading(page, margin, bodyTop, width, continued);
    top = bodyTop + 22;
  };

  for (const unit of commented) {
    const comment = unit.comment!.trim().replace(/\r\n/g, '\n');
    const lines = comment
      .split('\n')
      .flatMap((paragraph) => (paragraph.trim() ? wrap(chromeFonts.regular, paragraph, 7.4, width) : ['']));
    const blockHeight = 22 + lines.length * 10 + 8;

    if (!page || top + blockHeight > bodyBottom) startPage(page !== null);
    const current = page!;

    text(
      current,
      chromeFonts.bold,
      `GROUP ${unit.column} · AXLE ${unit.position} OF ${lotSize} · ${
        unit.role === 'full_check' ? 'FULL CHECK' : 'FOLLOWER'
      }`,
      margin,
      top,
      6.2,
      accent,
    );
    if (unit.verdict) {
      const label = unit.verdict === 'acc' ? 'ACC' : 'REJ';
      const color = unit.verdict === 'acc' ? accent : bad;
      const boxWidth = 24;
      rect(current, margin + width - boxWidth, top - 1, boxWidth, 10, { border: color, borderWidth: 0.7 });
      textCenter(current, chromeFonts.bold, label, margin + width - boxWidth, boxWidth, top, 5.8, color);
    }
    text(current, chromeFonts.bold, unit.serial ?? '—', margin, top + 8, 8.8, ink);
    lineBlock(current, chromeFonts.regular, lines, margin, top + 21, 7.4, 10, ink);
    top += blockHeight;
    hrule(current, margin, top - 5, width, rgb(0.9, 0.91, 0.93), 0.4);
  }
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------
export async function renderRecordPdf(input: RecordPdfInput): Promise<Uint8Array> {
  const { regular, bold, icc } = await assets();
  const document = await PDFDocument.create();
  document.registerFontkit(fontkit);

  const font = await document.embedFont(regular, { subset: true });
  const fontBold = await document.embedFont(bold, { subset: true });
  chromeFonts = { regular: font, bold: fontBold };

  const fullChecks = input.units
    .filter((unit) => unit.role === 'full_check')
    .sort((a, b) => a.column - b.column || a.position - b.position);
  const grid =
    input.template.characteristics?.map((characteristic) => ({
      no: characteristic.no,
      label: characteristic.label,
      ends: characteristic.ends,
    })) ?? [];

  const measurementPages = Math.max(1, Math.ceil(fullChecks.length / 3));
  const pages: PDFPage[] = [];
  const pageLabels: string[] = [];

  for (let index = 0; index < measurementPages; index += 1) {
    const page = document.addPage([LANDSCAPE.width, LANDSCAPE.height]);
    pages.push(page);
    pageLabels.push('measurement record');

    const margin = 34;
    const width = LANDSCAPE.width - margin * 2;
    drawIdentification(page, margin, CONTENT_TOP, width, input);

    const blockTop = CONTENT_TOP + 42;
    const blockGap = 12;
    const blockWidth = (width - blockGap * 2) / 3;

    for (let position = 0; position < 3; position += 1) {
      const unit = fullChecks[index * 3 + position] ?? null;
      drawMeasureBlock(
        page,
        margin + position * (blockWidth + blockGap),
        blockTop,
        blockWidth,
        unit,
        position + 1,
        grid,
      );
    }

    const legendTop = blockTop + 26 + 14 + 11 * 31 + 8;
    const legend = [
      'ST — axle end with the serial number stamped; NST — end without.',
      `All dimensions in ${input.template.units}.`,
      'Values in bold with a red ACC/REJ box fall outside the limits recorded with the reading.',
      'Position 1 of each group is measured in full; positions 2–10 carry serial and one summary verdict on page 2.',
    ].join('  ');
    lineBlock(
      page,
      font,
      wrapFit(font, legend, 5.6, width, 2),
      margin,
      legendTop,
      5.6,
      7.2,
      muted,
    );
  }

  const register = document.addPage([LETTER.width, LETTER.height]);
  pages.push(register);
  pageLabels.push('traceability register and sign-off');

  const margin = 40;
  const width = LETTER.width - margin * 2;
  let top = CONTENT_TOP;

  text(register, fontBold, 'Traceability register', margin, top, 9, ink);
  textRight(register, font, 'Serial number and one summary verdict per axle', LETTER.width - margin, top + 1, 6, muted);
  hrule(register, margin, top + 12, width, accent, 0.7);
  top += 18;

  const registerHeight = drawRegister(register, margin, top, width, input);
  top += registerHeight + 12;

  // --- revision history ----------------------------------------------------
  const history = input.template.document.revisionHistory ?? [];
  if (history.length) {
    text(register, fontBold, 'Revision history', margin, top, 8.4, ink);
    textRight(register, font, 'As printed on the form', LETTER.width - margin, top + 1, 5.8, muted);
    hrule(register, margin, top + 11, width);
    top += 15;

    const cols = { page: 26, reason: 210, date: 62, reviewer: 82, position: 152 };
    const headerTop = top;
    text(register, fontBold, 'PAGE', margin, headerTop, 5, muted);
    text(register, fontBold, 'REASON', margin + 28, headerTop, 5, muted);
    text(register, fontBold, 'DATE', margin + 242, headerTop, 5, muted);
    text(register, fontBold, 'REVIEWER', margin + 306, headerTop, 5, muted);
    text(register, fontBold, 'POSITION', margin + 392, headerTop, 5, muted);
    top += 9;
    hrule(register, margin, top, width);

    for (const entry of history) {
      text(register, font, entry.page, margin, top + 2, 5.6, ink);
      text(register, font, fit(font, entry.reason, 5.6, cols.reason), margin + 28, top + 2, 5.6, ink);
      text(register, font, entry.date, margin + 242, top + 2, 5.6, ink);
      text(register, font, fit(font, entry.reviewer, 5.6, cols.reviewer), margin + 306, top + 2, 5.6, ink);
      text(register, font, fit(font, entry.position, 5.6, cols.position), margin + 392, top + 2, 5.6, ink);
      top += 12;
      hrule(register, margin, top, width, rgb(0.9, 0.91, 0.93), 0.4);
    }
    top += 10;
  }

  // --- signatures ----------------------------------------------------------
  text(register, fontBold, 'Sign-off', margin, top, 8.4, ink);
  textRight(register, font, 'QA review and approval', LETTER.width - margin, top + 1, 5.8, muted);
  hrule(register, margin, top + 11, width);
  top += 15;

  const sigColumns = [
    { key: 'role', label: 'ROLE', x: 0, width: 58 },
    { key: 'signer', label: 'SIGNER', x: 58, width: 132 },
    { key: 'meaning', label: 'MEANING', x: 190, width: 62 },
    { key: 'method', label: 'METHOD', x: 252, width: 48 },
    { key: 'signed', label: 'SIGNED (UTC)', x: 300, width: 116 },
    { key: 'hash', label: 'HASH AT SIGNING', x: 416, width: 116 },
  ];
  sigColumns.forEach((column) => text(register, fontBold, column.label, margin + column.x, top, 5, muted));
  top += 9;
  hrule(register, margin, top, width);

  const signatureRows = input.signatures.length
    ? input.signatures
    : [{ role: '—', signer_name: 'Not signed', signed_at: null, method: '—', meaning: null, comment: null, record_hash: null }];
  // Reserve space below the table for the statement, identity block and control note.
  const signaturesBottom = LETTER.height - 50 - 210;
  let shownSignatures = 0;

  for (const signature of signatureRows) {
    if (shownSignatures >= 6) break;
    const comment = signature.comment?.trim().replace(/\s+/g, ' ');
    const noteLines = comment ? wrapFit(font, `Note: ${comment}`, 5.4, width, 2) : [];
    const noteHeight = noteLines.length ? 2 + noteLines.length * 6.6 : 0;
    if (shownSignatures > 0 && top + 14 + noteHeight > signaturesBottom) break;

    text(register, fontBold, signature.role, margin, top + 2, 6, ink);
    text(register, font, fit(font, signature.signer_name, 6, 128), margin + 58, top + 2, 6, ink);
    text(register, font, signature.meaning ?? '—', margin + 190, top + 2, 6, ink);
    text(register, font, signature.method, margin + 252, top + 2, 6, ink);
    text(register, font, utcText(signature.signed_at), margin + 300, top + 2, 5.8, ink);
    text(
      register,
      font,
      signature.record_hash ? `${signature.record_hash.slice(0, 16)}…` : '—',
      margin + 416,
      top + 2,
      5.8,
      muted,
    );
    top += 14;
    if (noteLines.length) {
      lineBlock(register, font, noteLines, margin + 58, top + 1, 5.4, 6.6, muted);
      top += noteHeight;
    }
    hrule(register, margin, top, width, rgb(0.9, 0.91, 0.93), 0.4);
    shownSignatures += 1;
  }

  if (shownSignatures < signatureRows.length) {
    text(
      register,
      font,
      `${signatureRows.length - shownSignatures} further signature(s) are held in the record's audit trail.`,
      margin,
      top + 1,
      5.4,
      muted,
    );
    top += 8;
  }

  top += 4;
  const statement =
    'Each signature above is an attributable electronic signature over the record hash shown in the identity block; ' +
    'an amendment supersedes this record rather than editing it. Where a physical stamp is required, this printed copy ' +
    'is controlled by that hash and the signature timestamps.';
  lineBlock(register, font, wrapFit(font, statement, 5.6, width, 2), margin, top, 5.6, 7, muted);
  top += 24;
  hrule(register, margin, top - 8, width);

  // --- identity and integrity ---------------------------------------------
  text(register, fontBold, 'Record identity and integrity', margin, top, 8.4, ink);
  hrule(register, margin, top + 11, width);
  top += 15;

  const hash = input.session.recordHash ?? input.integrity.actual;
  const integrityText = !input.integrity.expected
    ? 'No sealed hash on this record.'
    : input.integrity.matches
      ? 'Verified — the stored readings hash to the value sealed at submission.'
      : 'MISMATCH — the stored readings no longer hash to the sealed value. Do not rely on this copy.';

  const identity: [string, string][] = [
    ['Record ID', input.session.id],
    ['Record revision', `${input.recordRevision}${input.supersededBy ? ` · superseded by ${input.supersededBy}` : ''}`],
    ['Status', input.session.status === 'signed' ? 'Signed and approved' : input.session.status === 'void' ? 'Void' : 'Submitted, awaiting approval'],
    ['Form / revision', `${input.template.documentNumber} · ${input.template.document.revision}`],
    ['Template', `${input.template.key}${input.session.startup ? ' · start-up sheet' : ''}`],
    ['Session', `${dateText(input.session.sessionDate)} · ${shiftText(input.session.shift)} · ${wheelsetText(input.session.wheelsetSize)} · operator ${input.session.operatorInitial}`],
    ['Opened / submitted', `${utcText(input.session.startedAt)} · ${utcText(input.session.submittedAt)}`],
    ['Signed', utcText(input.session.signedAt)],
    ['Supersedes', input.session.supersedesId ?? '—'],
    ['Record hash (SHA-256)', hash],
    ['Integrity', integrityText],
    ['Export', `${input.exportedBy} · ${utcText(input.generatedAt)} · PDF/A-2b`],
  ];

  for (const [label, value] of identity) {
    text(register, fontBold, label, margin, top + 1, 5.6, muted);
    text(register, font, fit(font, value, 5.8, width - 122), margin + 122, top + 1, 5.8, ink);
    top += 11.5;
  }

  top += 4;
  hrule(register, margin, top, width);
  top += 5;
  const control = [
    input.template.document.controlNote ? `${input.template.document.controlNote} ` : '',
    'This PDF is the digital record copy; the controlled original of the form is the blue-paper issue. ',
    'The document number and revision above are those of the template in force when the readings were taken, ' +
      'not those in force today.',
  ].join('');
  lineBlock(register, font, wrapFit(font, control, 5.4, width, 3), margin, top, 5.4, 6.8, muted);

  // --- comments pages (full text for each commented axle) -------------------
  drawCommentPages(document, input, pages, pageLabels);

  // --- chrome (needs the final page count) ---------------------------------
  pages.forEach((page, index) => {
    drawChrome(page, index, pages.length, input, pageLabels[index]!);
  });

  // --- identification, metadata and PDF/A furniture ------------------------
  const title = `${input.template.documentNumber} ${input.template.document.revision} — ${input.template.title}`;
  const subject = `Signed inspection record ${input.session.id}${hash ? ` · SHA-256 ${hash}` : ''}`;

  document.setTitle(title);
  document.setSubject(subject);
  document.setAuthor('Ronsco Inc.');
  document.setCreator('Axle Manager API');
  document.setProducer('Axle Manager API (PDF/A-2b)');
  document.setKeywords([
    input.template.documentNumber,
    input.session.id,
    'PDF/A-2b',
    'inspection record',
  ]);
  document.setCreationDate(input.generatedAt);
  document.setModificationDate(input.generatedAt);

  const created = input.generatedAt.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const xmp = `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="axle-manager">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/">
   <pdfaid:part>2</pdfaid:part>
   <pdfaid:conformance>B</pdfaid:conformance>
  </rdf:Description>
  <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">
   <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${xml(title)}</rdf:li></rdf:Alt></dc:title>
   <dc:creator><rdf:Seq><rdf:li>Ronsco Inc.</rdf:li></rdf:Seq></dc:creator>
   <dc:description><rdf:Alt><rdf:li xml:lang="x-default">${xml(subject)}</rdf:li></rdf:Alt></dc:description>
  </rdf:Description>
  <rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/">
   <xmp:CreateDate>${created}</xmp:CreateDate>
   <xmp:ModifyDate>${created}</xmp:ModifyDate>
   <xmp:CreatorTool>Axle Manager API</xmp:CreatorTool>
  </rdf:Description>
  <rdf:Description rdf:about="" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">
   <pdf:Producer>Axle Manager API (PDF/A-2b)</pdf:Producer>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;

  const metadata = document.context.stream(xmp, {
    Type: PDFName.of('Metadata'),
    Subtype: PDFName.of('XML'),
  });
  document.catalog.set(PDFName.of('Metadata'), document.context.register(metadata));

  const profile = document.context.stream(icc, {
    N: PDFNumber.of(3),
    Alternate: PDFName.of('DeviceRGB'),
  });
  const outputIntent = document.context.obj({
    Type: PDFName.of('OutputIntent'),
    S: PDFName.of('GTS_PDFA1'),
    OutputConditionIdentifier: PDFString.of('sRGB IEC61966-2.1'),
    Info: PDFString.of('sRGB IEC61966-2.1'),
    DestOutputProfile: document.context.register(profile),
  });
  document.catalog.set(
    PDFName.of('OutputIntents'),
    document.context.obj([document.context.register(outputIntent)]),
  );

  const identifier = PDFHexString.of(
    createHash('sha256')
      .update(`${input.session.id}:${hash}:${created}`)
      .digest('hex')
      .slice(0, 32)
      .toUpperCase(),
  );
  document.context.trailerInfo.ID = document.context.obj([identifier, identifier]);

  return document.save({ useObjectStreams: false });
}

function xml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
