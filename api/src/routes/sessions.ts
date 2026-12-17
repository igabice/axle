import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { db, type Queryable } from '../db.ts';
import { requireAuth, requirePermission } from '../auth.ts';
import { PERMISSION } from '../permissions.ts';
import {
  asNumber,
  asString,
  badRequest,
  conflict,
  notFound,
  oneOf,
  param,
  sha256,
} from '../http.ts';
import { config } from '../config.ts';
import { judgeReading } from '../templates/judge.ts';
import { nextSlot, resolveDue, type DueMeasure, type DueSet } from '../templates/resolver.ts';
import type { TemplateDefinition, UserRole } from '../templates/types.ts';

export const sessionsRouter = Router();

interface SessionRow {
  id: string;
  template_id: string;
  session_date: string;
  shift: string | null;
  operator_initial: string;
  wheelset_size: 'R' | 'OS' | null;
  startup: boolean;
  status: 'open' | 'submitted' | 'signed' | 'void';
  started_at: Date;
  submitted_at: Date | null;
  signed_at: Date | null;
  client_uid: string;
  supersedes_id: string | null;
  opened_by: string | null;
  record_hash: string | null;
}

interface UnitRow {
  id: string;
  session_id: string;
  column_no: number;
  position: number;
  role: 'full_check' | 'follower';
  serial: string | null;
  verdict: 'acc' | 'rej' | null;
  due_snapshot: DueSet | null;
  serial_recorded_on: string | null;
}

interface SignatureRow {
  id: string;
  session_id: string;
  role: string;
  signer_name: string;
  signed_at: Date;
  method: string;
  meaning: 'recorded' | 'reviewed' | 'approved' | null;
  record_hash: string | null;
  user_id: string | null;
}

interface MeasurementRow {
  id: string;
  session_unit_id: string;
  characteristic_no: number;
  measure_id: string;
  end_side: 'ST' | 'NST';
  reading_index: number;
  value: string | number | null;
  text_value: string | null;
  passed: boolean | null;
  limits: Record<string, unknown>;
  instrument: string | null;
  entered_at: Date;
  entered_at_device: Date | null;
}

async function sessionOr404(database: Queryable, id: string): Promise<SessionRow> {
  const { rows } = await database.query<SessionRow>('select * from inspection_session where id = $1', [id]);
  if (!rows[0]) notFound('session not found');
  return rows[0];
}

async function templateOf(database: Queryable, templateId: string) {
  const { rows } = await database.query<{
    id: string;
    template_key: string;
    document_number: string;
    document_revision: string;
    definition: TemplateDefinition;
  }>(
    `select id, template_key, document_number, document_revision, definition
       from inspection_template where id = $1`,
    [templateId],
  );
  if (!rows[0]) notFound('template not found');
  return rows[0];
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0]!.toUpperCase())
    .slice(0, 3)
    .join('');
}

function mapReading(row: MeasurementRow) {
  return {
    id: row.id,
    characteristicNo: row.characteristic_no,
    measureId: row.measure_id,
    endSide: row.end_side,
    readingIndex: row.reading_index,
    value: row.value === null ? null : Number(row.value),
    textValue: row.text_value,
    passed: row.passed,
    limits: row.limits,
    instrument: row.instrument,
    enteredAt: row.entered_at,
    enteredAtDevice: row.entered_at_device,
  };
}

function mapSession(row: SessionRow, template?: { document_number: string; document_revision: string; template_key: string }) {
  return {
    id: row.id,
    templateId: row.template_id,
    templateKey: template?.template_key,
    documentNumber: template?.document_number,
    documentRevision: template?.document_revision,
    sessionDate: row.session_date,
    shift: row.shift,
    operatorInitial: row.operator_initial,
    wheelsetSize: row.wheelset_size,
    startup: row.startup,
    status: row.status,
    startedAt: row.started_at,
    submittedAt: row.submitted_at,
    signedAt: row.signed_at,
    clientUid: row.client_uid,
    supersedesId: row.supersedes_id,
    openedBy: row.opened_by,
    recordHash: row.record_hash,
  };
}

/** The whole record: the sheet, its units, every reading, and who signed it. */
async function loadRecord(id: string, database: Queryable = db()) {
  const session = await sessionOr404(database, id);
  const template = await templateOf(database, session.template_id);

  const units = (
    await database.query<UnitRow>(
      'select * from session_unit where session_id = $1 order by column_no, position',
      [id],
    )
  ).rows;

  const readings = (
    await database.query<MeasurementRow>(
      `select m.* from measurement m
         join session_unit u on u.id = m.session_unit_id
        where u.session_id = $1
        order by u.column_no, u.position, m.characteristic_no, m.end_side, m.reading_index`,
      [id],
    )
  ).rows;

  const signatures = (
    await database.query<SignatureRow>(
      'select * from session_signature where session_id = $1 order by signed_at',
      [id],
    )
  ).rows;

  const byUnit = new Map<string, MeasurementRow[]>();
  for (const reading of readings) {
    const list = byUnit.get(reading.session_unit_id) ?? [];
    list.push(reading);
    byUnit.set(reading.session_unit_id, list);
  }

  return {
    session: mapSession(session, template),
    template: {
      key: template.template_key,
      documentNumber: template.document_number,
      revision: template.document_revision,
      title: template.definition.title,
      units: template.definition.units,
      document: template.definition.document,
      globalNotes: template.definition.globalNotes,
      sampling: template.definition.sampling,
      appliesTo: template.definition.appliesTo,
      characteristics: template.definition.characteristics,
      signOff: template.definition.signOff,
    },
    units: units.map((unit) => ({
      id: unit.id,
      column: unit.column_no,
      position: unit.position,
      role: unit.role,
      serial: unit.serial,
      verdict: unit.verdict,
      serialRecordedOn: unit.serial_recorded_on,
      due: unit.due_snapshot,
      readings: (byUnit.get(unit.id) ?? []).map(mapReading),
    })),
    signatures,
  };
}

async function audit(
  database: Queryable,
  entity: string,
  entityId: string,
  action: string,
  actor: string | undefined,
  payload?: unknown,
) {
  await database.query(
    `insert into record_event (entity, entity_id, action, actor, payload)
     values ($1, $2, $3, $4, $5)`,
    [entity, entityId, action, actor ?? null, payload ? JSON.stringify(payload) : null],
  );
}

// ---------------------------------------------------------------------------
// Open a sheet
// ---------------------------------------------------------------------------

sessionsRouter.post('/', requireAuth, requirePermission(PERMISSION.sheetsOpen), async (req, res) => {
  const database = db();
  const key = typeof req.body?.templateKey === 'string' ? req.body.templateKey : config.defaultTemplateKey;
  const sessionDate = typeof req.body?.sessionDate === 'string' ? req.body.sessionDate : null;
  const shift = req.body?.shift === undefined ? null : oneOf(req.body.shift, ['day', 'afternoon'] as const, 'shift');
  const wheelsetSize =
    req.body?.wheelsetSize === undefined
      ? null
      : oneOf(req.body.wheelsetSize, ['R', 'OS'] as const, 'wheelsetSize');
  const startup = req.body?.startup === true;
  // Offline retries are recognised by this key, so the client owns it.
  const requestedUid = req.body?.clientUid;
  const clientUid =
    typeof requestedUid === 'string' && requestedUid.trim()
      ? /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestedUid.trim())
        ? requestedUid.trim()
        : badRequest('clientUid must be a UUID')
      : randomUUID();

  const { rows } = await database.query<{
    id: string;
    document_number: string;
    document_revision: string;
    definition: TemplateDefinition;
  }>(
    `select id, document_number, document_revision, definition
       from inspection_template
      where template_key = $1 and retired_at is null
      order by effective_from desc, document_revision desc
      limit 1`,
    [key],
  );
  const template = rows[0];
  if (!template) notFound(`no template with key ${key}`);

  const existing = await database.query('select id from inspection_session where client_uid = $1', [clientUid]);
  if (existing.rows[0]) {
    res.status(200).json(await loadRecord((existing.rows[0] as { id: string }).id));
    return;
  }

  const inserted = await database.query<SessionRow>(
    `insert into inspection_session
       (template_id, session_date, shift, operator_initial, wheelset_size,
        column_count, startup, client_uid, opened_by)
     values ($1, coalesce($2::date, current_date), $3, $4, $5, $6, $7, $8, $9)
     returning *`,
    [
      template.id,
      sessionDate,
      shift,
      req.user!.name ? initials(req.user!.name) : 'OP',
      wheelsetSize,
      template.definition.sampling.columns,
      startup,
      clientUid,
      req.user!.id,
    ],
  );
  await audit(database, 'inspection_session', inserted.rows[0].id, 'opened', req.user!.name);
  res.status(201).json(await loadRecord(inserted.rows[0].id));
});

// ---------------------------------------------------------------------------
// Scan an axle: this is the /due resolver in use
// ---------------------------------------------------------------------------

sessionsRouter.post('/:id/scan', requireAuth, requirePermission(PERMISSION.sheetsEnter), async (req, res) => {
  const database = db();
  const session = await sessionOr404(database, param(req, 'id'));
  if (session.status !== 'open') conflict(`this sheet is ${session.status}`);
  const serial = asString(req.body?.serial, 'serial', 80);

  const template = await templateOf(database, session.template_id);
  const def = template.definition;

  const taken = await database.query<{ n: number }>(
    'select count(*)::int as n from session_unit where session_id = $1',
    [session.id],
  );
  const unitsTaken = Number(taken.rows[0]?.n ?? 0);
  const slot = nextSlot(unitsTaken, def.sampling.columns, def.sampling.lotSize);
  if (slot.full) conflict('this sheet already holds three groups of ten');

  const duplicate = await database.query(
    'select 1 from session_unit where session_id = $1 and serial = $2',
    [session.id, serial],
  );
  if (duplicate.rows.length) conflict(`serial ${serial} is already on this sheet`);

  // A serial seen on another sheet is a warning, not a refusal. Void sheets
  // are not records, so they do not count as an earlier sighting.
  const elsewhere = await database.query<{
    id: string;
    session_id: string;
    session_date: string;
    shift: string | null;
    status: string;
    column_no: number;
    position: number;
    opened_by: string | null;
    total: number;
  }>(
    `select u.id, u.session_id, s.session_date::text as session_date, s.shift, s.status,
            u.column_no, u.position, au.display_name as opened_by,
            count(*) over ()::int as total
       from session_unit u
       join inspection_session s on s.id = u.session_id
       left join app_user au on au.id = s.opened_by
      where u.serial = $1 and u.session_id <> $2 and s.status <> 'void'
      order by s.session_date desc, s.started_at desc
      limit 5`,
    [serial, session.id],
  );

  const due = resolveDue(def, {
    column: slot.column,
    position: slot.position,
    startup: session.startup,
    isFirstUnit: unitsTaken === 0,
    wheelsetSize: session.wheelset_size,
  });

  const inserted = await database.query<UnitRow>(
    `insert into session_unit
       (session_id, column_no, position, role, serial, serial_recorded_on, due_snapshot)
     values ($1, $2, $3, $4, $5, $6, $7)
     returning *`,
    [
      session.id,
      slot.column,
      slot.position,
      due.role,
      serial,
      due.role === 'full_check' ? 'front' : 'verso',
      JSON.stringify(due),
    ],
  );

  await audit(database, 'session_unit', inserted.rows[0].id, 'scanned', req.user!.name, { serial });

  res.status(201).json({
    unit: {
      id: inserted.rows[0].id,
      column: slot.column,
      position: slot.position,
      role: due.role,
      serial,
      verdict: null,
      serialRecordedOn: inserted.rows[0].serial_recorded_on,
    },
    due,
    previousRecords: Number(elsewhere.rows[0]?.total ?? 0),
    previousSheets: elsewhere.rows.map((row) => ({
      unitId: row.id,
      sessionId: row.session_id,
      sessionDate: row.session_date,
      shift: row.shift,
      status: row.status,
      column: row.column_no,
      position: row.position,
      openedBy: row.opened_by,
    })),
  });
});

// ---------------------------------------------------------------------------
// Record readings, judge them, freeze the limits
// ---------------------------------------------------------------------------

sessionsRouter.put('/:id/units/:unitId/readings', requireAuth, requirePermission(PERMISSION.sheetsEnter), async (req, res) => {
  const database = db();
  const session = await sessionOr404(database, param(req, 'id'));
  if (session.status !== 'open') conflict(`this sheet is ${session.status}`);

  const unit = await database.query<UnitRow>(
    'select * from session_unit where id = $1 and session_id = $2',
    [param(req, 'unitId'), session.id],
  );
  if (!unit.rows[0]) notFound('unit not found on this sheet');
  const unitRow = unit.rows[0];
  const due = unitRow.due_snapshot;
  if (!due) badRequest('this unit has no due snapshot');

  const byNumber = new Map(due.characteristics.map((c) => [c.no, c]));
  const readings = Array.isArray(req.body?.readings) ? req.body.readings : [];
  const checks = Array.isArray(req.body?.checks) ? req.body.checks : [];
  const deviceTime = typeof req.body?.enteredAtDevice === 'string' ? req.body.enteredAtDevice : null;

  if (!readings.length && !checks.length && !req.body?.verdict) {
    badRequest('nothing to record');
  }

  const write = async (
    characteristicNo: number,
    measureId: string,
    endSide: 'ST' | 'NST',
    readingIndex: number,
    value: number | null,
    textValue: string | null,
    target: DueMeasure,
    instrument: string | null,
  ) => {
    const judgement = judgeReading(target, { value, textValue });
    await database.query(
      `insert into measurement
         (session_unit_id, characteristic_no, measure_id, end_side, reading_index,
          value, text_value, passed, limits, instrument, entered_at_device)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       on conflict (session_unit_id, characteristic_no, measure_id, end_side, reading_index)
       do update set value = excluded.value,
                     text_value = excluded.text_value,
                     passed = excluded.passed,
                     limits = excluded.limits,
                     instrument = excluded.instrument,
                     entered_at_device = excluded.entered_at_device`,
      [
        unitRow.id,
        characteristicNo,
        measureId,
        endSide,
        readingIndex,
        value,
        textValue,
        judgement.passed,
        JSON.stringify(judgement.limits),
        instrument,
        deviceTime,
      ],
    );
  };

  for (const reading of readings) {
    const no = Number(reading?.characteristicNo);
    const characteristic = byNumber.get(no);
    if (!characteristic) badRequest(`characteristic ${reading?.characteristicNo} is not due on this axle`);
    const endSide = oneOf(reading?.endSide ?? 'ST', ['ST', 'NST'] as const, 'endSide');
    if (!characteristic.ends.includes(endSide)) {
      badRequest(`characteristic ${no} is not recorded on the ${endSide} end`);
    }

    if (characteristic.type === 'measure') {
      const measure = characteristic.measures.find((m) => m.measureId === reading?.measureId);
      if (!measure) badRequest(`measure ${reading?.measureId} is not due on characteristic ${no}`);
      const value = reading?.value === undefined || reading?.value === null
        ? null
        : asNumber(reading.value, 'value');
      if (value === null) badRequest(`a value is required for ${measure.measureId}`);
      const index = reading?.readingIndex === undefined ? 1 : Number(reading.readingIndex);
      await write(no, measure.measureId, endSide, index, value, null, measure, characteristic.instrument ?? null);
    } else {
      const textValue = oneOf(reading?.textValue ?? 'pass', ['pass', 'fail'] as const, 'textValue');
      const target: DueMeasure = {
        measureId: characteristic.id,
        lsl: null,
        usl: null,
        decimals: 3,
      };
      await write(no, characteristic.id, endSide, 1, null, textValue, target, characteristic.instrument ?? null);
    }
  }

  for (const check of checks) {
    const no = Number(check?.characteristicNo);
    const characteristic = byNumber.get(no);
    if (!characteristic) badRequest(`characteristic ${check?.characteristicNo} is not due on this axle`);
    if (characteristic.type === 'measure') badRequest(`characteristic ${no} needs a measurement, not a check`);
    const passed = check?.passed === true;
    const target: DueMeasure = { measureId: characteristic.id, lsl: null, usl: null, decimals: 3 };
    for (const end of characteristic.ends) {
      await write(no, characteristic.id, end, 1, null, passed ? 'pass' : 'fail', target, characteristic.instrument ?? null);
    }
  }

  // Completeness is computed from what is stored, not from what was sent.
  const stored = await database.query<{
    characteristic_no: number;
    measure_id: string;
    end_side: 'ST' | 'NST';
    reading_index: number;
    passed: boolean | null;
  }>(
    `select characteristic_no, measure_id, end_side, reading_index, passed
       from measurement where session_unit_id = $1`,
    [unitRow.id],
  );

  const required = new Set<string>();
  for (const characteristic of due.characteristics) {
    if (!characteristic.measures.length) {
      for (const end of characteristic.ends) required.add(`${characteristic.no}|${characteristic.id}|${end}|1`);
      continue;
    }
    for (const measure of characteristic.measures) {
      for (const end of characteristic.ends) {
        const indexes = measure.readings?.length ? measure.readings.map((_, i) => i + 1) : [1];
        for (const index of indexes) required.add(`${characteristic.no}|${measure.measureId}|${end}|${index}`);
      }
    }
  }

  const have = new Set(
    stored.rows.map((row) => `${row.characteristic_no}|${row.measure_id}|${row.end_side}|${row.reading_index}`),
  );
  const missing = [...required].filter((key) => !have.has(key));
  const anyFailed = stored.rows.some((row) => row.passed === false);

  let verdict: 'acc' | 'rej' | null = null;
  if (due.verdictOnly || unitRow.role === 'follower') {
    const requested = req.body?.verdict;
    if (requested !== undefined) {
      verdict = oneOf(requested, ['acc', 'rej'] as const, 'verdict');
    } else if (checks.length) {
      verdict = checks.some((check: { passed?: boolean }) => check.passed !== true) ? 'rej' : 'acc';
    } else if (stored.rows.length && !missing.length) {
      verdict = anyFailed ? 'rej' : 'acc';
    }
  } else if (!missing.length && stored.rows.length) {
    verdict = anyFailed ? 'rej' : 'acc';
  }

  await database.query('update session_unit set verdict = $2 where id = $1', [unitRow.id, verdict]);

  res.json({
    unit: {
      id: unitRow.id,
      column: unitRow.column_no,
      position: unitRow.position,
      role: unitRow.role,
      serial: unitRow.serial,
      verdict,
    },
    verdict,
    saved: stored.rows.length,
    missing,
    passed: verdict === 'acc' ? true : verdict === 'rej' ? false : null,
  });
});

// ---------------------------------------------------------------------------
// Submit and sign
// ---------------------------------------------------------------------------

sessionsRouter.post('/:id/submit', requireAuth, requirePermission(PERMISSION.sheetsEnter), async (req, res) => {
  const database = db();
  const session = await sessionOr404(database, param(req, 'id'));
  if (session.status !== 'open') conflict(`this sheet is ${session.status}`);

  const units = await database.query<UnitRow>(
    'select * from session_unit where session_id = $1 order by column_no, position',
    [session.id],
  );
  if (!units.rows.length) conflict('nothing recorded on this sheet');
  const undecided = units.rows.filter((unit) => !unit.verdict);
  if (undecided.length) {
    conflict(`${undecided.length} axle(s) on this sheet have no verdict yet`, undecided.map((u) => u.serial));
  }

  const record = await loadRecord(session.id, database);
  const hash = sha256(record.units);
  await database.query(
    `update inspection_session
        set status = 'submitted', submitted_at = now(), record_hash = $2
      where id = $1`,
    [session.id, hash],
  );
  await audit(database, 'inspection_session', session.id, 'submitted', req.user!.name, { hash });
  res.json(await loadRecord(session.id));
});

sessionsRouter.post('/:id/signatures', requireAuth, requirePermission(PERMISSION.sheetsSign), async (req, res) => {
  const database = db();
  const session = await sessionOr404(database, param(req, 'id'));
  if (session.status === 'void') conflict('this sheet is void');
  if (session.status === 'open') conflict('submit the sheet before signing it');

  const meaning = oneOf(req.body?.meaning, ['reviewed', 'approved'] as const, 'meaning');
  if (meaning === 'approved' && !req.user!.roles.includes('quality')) {
    badRequest('only a quality manager can approve a record');
  }
  // Segregation of duties: the person who recorded cannot be the only approver.
  if (session.opened_by && session.opened_by === req.user!.id) {
    conflict('the person who recorded this sheet cannot also sign it off');
  }

  const record = await loadRecord(session.id, database);
  const hash = session.record_hash ?? sha256(record.units);
  const role = req.user!.roles.includes('quality') ? 'quality' : 'supervisor';

  await database.query(
    `insert into session_signature (session_id, role, signer_name, method, meaning, record_hash, user_id)
     values ($1, $2, $3, 'pin', $4, $5, $6)`,
    [session.id, role, req.user!.name, meaning, hash, req.user!.id],
  );

  if (meaning === 'approved') {
    await database.query(
      `update inspection_session set status = 'signed', signed_at = now() where id = $1`,
      [session.id],
    );
  }

  await audit(database, 'inspection_session', session.id, meaning, req.user!.name, { hash });
  res.status(201).json(await loadRecord(session.id));
});

sessionsRouter.post('/:id/void', requireAuth, requirePermission(PERMISSION.sheetsVoid), async (req, res) => {
  const database = db();
  const session = await sessionOr404(database, param(req, 'id'));
  if (session.status === 'void') conflict('already void');
  const reason = asString(req.body?.reason, 'reason', 500);
  await database.query(`update inspection_session set status = 'void' where id = $1`, [session.id]);
  await audit(database, 'inspection_session', session.id, 'voided', req.user!.name, { reason });
  res.json(await loadRecord(session.id));
});

sessionsRouter.post('/:id/tool-change', requireAuth, requirePermission(PERMISSION.sheetsEnter), async (req, res) => {
  const database = db();
  const session = await sessionOr404(database, param(req, 'id'));
  const axlesSince = req.body?.axlesSince === undefined ? null : Number(req.body.axlesSince);
  const { rows } = await database.query(
    `insert into check_event (kind, session_id, operator, axles_since)
     values ('tool_change', $1, $2, $3) returning *`,
    [session.id, req.user!.name, axlesSince],
  );
  res.status(201).json({ checkEvent: rows[0] });
});

// ---------------------------------------------------------------------------
// Reading records back
// ---------------------------------------------------------------------------

const SESSION_STATUSES = ['open', 'submitted', 'signed', 'void'] as const;
const SESSION_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SESSION_DATE = /^\d{4}-\d{2}-\d{2}$/;

function filterText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/**
 * The sheet list. Filters are applied in SQL so paging is honest: the response
 * carries the total for the current filter, not just the page.
 *
 * `rejects` is not a status — a signed sheet can still contain rejected axles —
 * so it asks whether any `session_unit` in the session was rejected.
 */
sessionsRouter.get('/', requireAuth, async (req, res) => {
  const database = db();

  const status = filterText(req.query.status);
  if (status && !(SESSION_STATUSES as readonly string[]).includes(status)) {
    badRequest(`status must be one of: ${SESSION_STATUSES.join(', ')}`);
  }

  const openedBy = filterText(req.query.openedBy);
  if (openedBy && !SESSION_UUID.test(openedBy)) badRequest('openedBy must be a user id');

  const rejects = filterText(req.query.rejects);
  if (rejects && rejects !== 'yes' && rejects !== 'no') badRequest('rejects must be yes or no');

  const from = filterText(req.query.from);
  if (from && !SESSION_DATE.test(from)) badRequest('from must be YYYY-MM-DD');
  const to = filterText(req.query.to);
  if (to && !SESSION_DATE.test(to)) badRequest('to must be YYYY-MM-DD');

  const limit = Math.min(Math.max(Number(req.query.limit ?? 50) || 50, 1), 200);
  const offset = Math.max(Number(req.query.offset ?? 0) || 0, 0);

  const conditions: string[] = [];
  const params: unknown[] = [];
  const test = (sql: (placeholder: string) => string, value: unknown) => {
    params.push(value);
    conditions.push(sql(`$${params.length}`));
  };

  if (status) test((p) => `s.status = ${p}`, status);
  if (openedBy) test((p) => `s.opened_by = ${p}`, openedBy);
  if (from) test((p) => `s.session_date >= ${p}::date`, from);
  if (to) test((p) => `s.session_date <= ${p}::date`, to);
  if (rejects === 'yes') {
    conditions.push(
      `exists (select 1 from session_unit ru where ru.session_id = s.id and ru.verdict = 'rej')`,
    );
  }
  if (rejects === 'no') {
    conditions.push(
      `not exists (select 1 from session_unit ru where ru.session_id = s.id and ru.verdict = 'rej')`,
    );
  }

  const where = conditions.length ? `where ${conditions.join(' and ')}` : '';

  const { rows } = await database.query(
    `select s.*, t.template_key, t.document_number, t.document_revision,
            au.display_name as opened_by_name,
            (select count(*)::int from session_unit u where u.session_id = s.id) as unit_count,
            (select count(*)::int from session_unit u where u.session_id = s.id and u.verdict = 'rej') as reject_count
       from inspection_session s
       join inspection_template t on t.id = s.template_id
       left join app_user au on au.id = s.opened_by
       ${where}
      order by s.session_date desc, s.started_at desc
      limit $${params.length + 1} offset $${params.length + 2}`,
    [...params, limit, offset],
  );

  const { rows: counted } = await database.query<{ total: number }>(
    `select count(*)::int as total from inspection_session s ${where}`,
    params,
  );

  res.json({ sessions: rows, total: counted[0]?.total ?? 0, limit, offset });
});

/**
 * Non-void sheets already on one date and shift. The start form asks before
 * it opens a second sheet for the same day and shift.
 */
sessionsRouter.get(
  '/same-shift',
  requireAuth,
  requirePermission(PERMISSION.sheetsOpen),
  async (req, res) => {
    const database = db();
    const date = filterText(req.query.date);
    if (!date || !SESSION_DATE.test(date)) badRequest('date must be YYYY-MM-DD');
    const shift = filterText(req.query.shift);
    if (shift !== 'day' && shift !== 'afternoon') badRequest('shift must be day or afternoon');

    const { rows } = await database.query<{
      id: string;
      session_date: string;
      shift: string | null;
      status: string;
      started_at: Date;
      submitted_at: Date | null;
      signed_at: Date | null;
      opened_by: string | null;
    }>(
      `select s.id, s.session_date::text as session_date, s.shift, s.status,
              s.started_at, s.submitted_at, s.signed_at, au.display_name as opened_by
         from inspection_session s
         left join app_user au on au.id = s.opened_by
        where s.session_date = $1::date and s.shift = $2 and s.status <> 'void'
        order by s.started_at`,
      [date, shift],
    );

    res.json({
      sheets: rows.map((row) => ({
        id: row.id,
        sessionDate: row.session_date,
        shift: row.shift,
        status: row.status,
        openedBy: row.opened_by,
        startedAt: row.started_at,
        submittedAt: row.submitted_at,
        signedAt: row.signed_at,
      })),
    });
  },
);

/** The people who have opened a sheet: the user filter's list, nothing more. */
sessionsRouter.get('/openers', requireAuth, requirePermission(PERMISSION.recordsRead), async (_req, res) => {
  const { rows } = await db().query<{ id: string; name: string }>(
    `select distinct s.opened_by as id, au.display_name as name
       from inspection_session s
       join app_user au on au.id = s.opened_by
      order by name`,
  );
  res.json({ openers: rows });
});

sessionsRouter.get('/:id', requireAuth, async (req, res) => {
  res.json(await loadRecord(param(req, 'id')));
});

sessionsRouter.get('/:id/audit', requireAuth, requirePermission(PERMISSION.auditRead), async (req, res) => {
  const { rows } = await db().query(
    `select * from record_event
      where (entity = 'inspection_session' and entity_id = $1::text)
         or entity_id in (select id::text from session_unit where session_id = $1::uuid)
      order by occurred_at`,
    [param(req, 'id')],
  );
  res.json({ events: rows });
});

export { loadRecord, audit };
