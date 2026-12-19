import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import Joi from 'joi';
import { db, type Db } from '../db.ts';
import { recordEvent } from '../audit.ts';
import { permissionsOf } from '../auth.ts';
import { PERMISSION } from '../permissions.ts';
import { dateOnly, parseDateOnly } from '../dates.ts';
import { badRequest, conflict, notFound, param, sha256 } from '../http.ts';
import { choice, customMessage, requiredText, validate } from '../validation.ts';
import { config } from '../config.ts';
import { Prisma } from '../generated/prisma/client.ts';
import { judgeReading } from '../templates/judge.ts';
import { nextSlot, resolveDue, type DueMeasure, type DueSet } from '../templates/resolver.ts';
import type { TemplateDefinition } from '../templates/types.ts';

type SessionRecord = Prisma.InspectionSessionGetPayload<object>;
type UnitRecord = Prisma.SessionUnitGetPayload<object>;
type MeasurementRecord = Prisma.MeasurementGetPayload<object>;
type SignatureRecord = Prisma.SessionSignatureGetPayload<object>;
type CheckEventRecord = Prisma.CheckEventGetPayload<object>;
type RecordEventRecord = Prisma.RecordEventGetPayload<object>;

const SESSION_STATUSES = ['open', 'submitted', 'signed', 'void'] as const;
const SESSION_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SESSION_DATE = /^\d{4}-\d{2}-\d{2}$/;

const openSheetSchema = Joi.object({
  templateKey: Joi.string().allow('', null),
  sessionDate: Joi.string().allow('', null),
  shift: choice('shift', ['day', 'afternoon']),
  wheelsetSize: choice('wheelsetSize', ['R', 'OS']),
  startup: Joi.boolean().strict().default(false),
  clientUid: Joi.string()
    .trim()
    .pattern(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
    .allow('', null)
    .messages({
      'string.base': 'clientUid must be a UUID',
      'string.pattern.base': 'clientUid must be a UUID',
    }),
});

const scanSchema = Joi.object({
  serial: requiredText('serial', 80),
});

const readingItemSchema = Joi.object({
  characteristicNo: Joi.any(),
  measureId: Joi.any(),
  endSide: choice('endSide', ['ST', 'NST']).allow(null),
  readingIndex: Joi.number().integer().min(1),
  value: Joi.number().allow(null).messages({ 'number.base': 'value must be a number' }),
  textValue: choice('textValue', ['pass', 'fail']).allow(null),
}).unknown(true);

const checkItemSchema = Joi.object({
  characteristicNo: Joi.any(),
  passed: Joi.any(),
}).unknown(true);

const readingsSchema = Joi.object({
  readings: Joi.array().items(readingItemSchema).default([]),
  checks: Joi.array().items(checkItemSchema).default([]),
  enteredAtDevice: Joi.string().allow(null),
  verdict: choice('verdict', ['acc', 'rej']),
  comment: Joi.string()
    .max(500)
    .allow('', null)
    .messages({
      'string.base': 'comment must be text',
      'string.max': 'comment must be 500 characters or fewer',
    }),
})
  .unknown(true)
  .custom((value, helpers) => {
    if (!value.readings.length && !value.checks.length && !value.verdict) {
      return customMessage(helpers, 'nothing to record');
    }
    return value;
  });

const signatureSchema = Joi.object({
  meaning: choice('meaning', ['reviewed', 'approved']).required(),
  comment: Joi.string()
    .max(500)
    .allow('', null)
    .messages({
      'string.base': 'comment must be text',
      'string.max': 'comment must be 500 characters or fewer',
    }),
});

const voidSchema = Joi.object({
  reason: requiredText('reason', 500),
});

const toolChangeSchema = Joi.object({
  axlesSince: Joi.number().integer().allow(null),
});

const listQuerySchema = Joi.object({
  status: choice('status', SESSION_STATUSES, { trim: true }).allow('', null),
  openedBy: Joi.string()
    .trim()
    .pattern(SESSION_UUID)
    .allow('', null)
    .messages({
      'string.base': 'openedBy must be a user id',
      'string.pattern.base': 'openedBy must be a user id',
    }),
  rejects: choice('rejects', ['yes', 'no'], {
    message: 'rejects must be yes or no',
    trim: true,
  }).allow('', null),
  from: Joi.string()
    .trim()
    .pattern(SESSION_DATE)
    .allow('', null)
    .messages({
      'string.base': 'from must be YYYY-MM-DD',
      'string.pattern.base': 'from must be YYYY-MM-DD',
    }),
  to: Joi.string()
    .trim()
    .pattern(SESSION_DATE)
    .allow('', null)
    .messages({
      'string.base': 'to must be YYYY-MM-DD',
      'string.pattern.base': 'to must be YYYY-MM-DD',
    }),
  limit: Joi.any()
    .default(50)
    .custom((value) => Math.min(Math.max(Number(value) || 50, 1), 200)),
  offset: Joi.any()
    .default(0)
    .custom((value) => Math.max(Number(value) || 0, 0)),
});

const sameShiftQuerySchema = Joi.object({
  date: Joi.string()
    .trim()
    .pattern(SESSION_DATE)
    .required()
    .messages({
      'any.required': 'date must be YYYY-MM-DD',
      'string.base': 'date must be YYYY-MM-DD',
      'string.empty': 'date must be YYYY-MM-DD',
      'string.pattern.base': 'date must be YYYY-MM-DD',
    }),
  shift: choice('shift', ['day', 'afternoon'], {
    message: 'shift must be day or afternoon',
    trim: true,
  }).required(),
});

interface OpenSheetBody {
  templateKey?: string | null;
  sessionDate?: string | null;
  shift?: 'day' | 'afternoon';
  wheelsetSize?: 'R' | 'OS';
  startup: boolean;
  clientUid?: string | null;
}

interface ReadingInput {
  characteristicNo?: unknown;
  measureId?: unknown;
  endSide?: 'ST' | 'NST' | null;
  readingIndex?: number;
  value?: number | null;
  textValue?: 'pass' | 'fail' | null;
}

interface CheckInput {
  characteristicNo?: unknown;
  passed?: unknown;
}

interface ReadingsBody {
  readings: ReadingInput[];
  checks: CheckInput[];
  enteredAtDevice?: string | null;
  verdict?: 'acc' | 'rej';
  comment?: string | null;
}

interface SessionListQuery {
  status?: string | null;
  openedBy?: string | null;
  rejects?: string | null;
  from?: string | null;
  to?: string | null;
  limit: number;
  offset: number;
}

/**
 * Tells which unique index a P2002 error came from. Prisma adapters report the
 * fields in different places: `meta.target`, the driver adapter's constraint,
 * or the error message.
 */
function uniqueViolationText(error: Prisma.PrismaClientKnownRequestError): string {
  const meta = error.meta as
    | {
        target?: unknown;
        driverAdapterError?: {
          cause?: {
            constraint?: { fields?: unknown };
            originalMessage?: string;
          };
        };
      }
    | undefined;
  const parts: string[] = [error.message];
  if (meta?.target) {
    parts.push(Array.isArray(meta.target) ? meta.target.join(',') : String(meta.target));
  }
  const cause = meta?.driverAdapterError?.cause;
  if (Array.isArray(cause?.constraint?.fields)) {
    parts.push(cause.constraint.fields.join(','));
  }
  if (typeof cause?.originalMessage === 'string') parts.push(cause.originalMessage);
  return parts.join(' ').toLowerCase();
}

async function sessionOr404(database: Db, id: string): Promise<SessionRecord> {
  const row = await database.inspectionSession.findUnique({ where: { id } });
  if (!row) notFound('session not found');
  return row;
}

async function templateOf(database: Db, templateId: string) {
  const row = await database.inspectionTemplate.findUnique({ where: { id: templateId } });
  if (!row) notFound('template not found');
  return row;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0]!.toUpperCase())
    .slice(0, 3)
    .join('');
}

function mapReading(row: MeasurementRecord) {
  return {
    id: row.id,
    characteristicNo: row.characteristicNo,
    measureId: row.measureId,
    endSide: row.endSide as 'ST' | 'NST',
    readingIndex: row.readingIndex,
    value: row.value === null ? null : row.value.toNumber(),
    textValue: row.textValue,
    passed: row.passed,
    limits: row.limits as Record<string, unknown>,
    instrument: row.instrument,
    enteredAt: row.enteredAt,
    enteredAtDevice: row.enteredAtDevice,
  };
}

function mapSignature(row: SignatureRecord) {
  return {
    id: row.id,
    session_id: row.sessionId,
    role: row.role,
    signer_name: row.signerName,
    signed_at: row.signedAt,
    method: row.method,
    meaning: row.meaning,
    comment: row.comment,
    record_hash: row.recordHash,
    user_id: row.userId,
  };
}

function mapCheckEvent(row: CheckEventRecord) {
  return {
    id: row.id,
    kind: row.kind,
    session_id: row.sessionId,
    session_unit_id: row.sessionUnitId,
    operator: row.operator,
    axles_since: row.axlesSince,
    note: row.note,
    occurred_at: row.occurredAt,
  };
}

function mapRecordEvent(row: RecordEventRecord) {
  return {
    id: row.id.toString(),
    entity: row.entity,
    entity_id: row.entityId,
    action: row.action,
    actor: row.actor,
    payload: row.payload,
    occurred_at: row.occurredAt,
    request_id: row.requestId,
    before: row.before,
    after: row.after,
  };
}

function mapSession(
  row: SessionRecord,
  template?: { templateKey: string; documentNumber: string; documentRevision: string },
) {
  return {
    id: row.id,
    templateId: row.templateId,
    templateKey: template?.templateKey,
    documentNumber: template?.documentNumber,
    documentRevision: template?.documentRevision,
    sessionDate: dateOnly(row.sessionDate),
    shift: row.shift as 'day' | 'afternoon' | null,
    operatorInitial: row.operatorInitial,
    wheelsetSize: row.wheelsetSize as 'R' | 'OS' | null,
    startup: row.startup,
    status: row.status as 'open' | 'submitted' | 'signed' | 'void',
    startedAt: row.startedAt,
    submittedAt: row.submittedAt,
    signedAt: row.signedAt,
    clientUid: row.clientUid,
    supersedesId: row.supersedesId,
    openedBy: row.openedBy,
    recordHash: row.recordHash,
  };
}

/** The whole record: the sheet, its units, every reading, and who signed it. */
async function loadRecord(id: string, database: Db = db()) {
  const session = await sessionOr404(database, id);
  const template = await templateOf(database, session.templateId);
  const def = template.definition as unknown as TemplateDefinition;

  const units = await database.sessionUnit.findMany({
    where: { sessionId: id },
    orderBy: [{ columnNo: 'asc' }, { position: 'asc' }],
    include: {
      measurements: {
        orderBy: [{ characteristicNo: 'asc' }, { endSide: 'asc' }, { readingIndex: 'asc' }],
      },
    },
  });

  const signatures = await database.sessionSignature.findMany({
    where: { sessionId: id },
    orderBy: { signedAt: 'asc' },
  });

  return {
    session: mapSession(session, {
      templateKey: template.templateKey,
      documentNumber: template.documentNumber,
      documentRevision: template.documentRevision,
    }),
    template: {
      key: template.templateKey,
      documentNumber: template.documentNumber,
      revision: template.documentRevision,
      title: def.title,
      units: def.units,
      document: def.document,
      globalNotes: def.globalNotes,
      sampling: def.sampling,
      appliesTo: def.appliesTo,
      characteristics: def.characteristics,
      signOff: def.signOff,
    },
    units: units.map((unit) => ({
      id: unit.id,
      column: unit.columnNo,
      position: unit.position,
      role: unit.role as 'full_check' | 'follower',
      serial: unit.serial,
      verdict: unit.verdict as 'acc' | 'rej' | null,
      serialRecordedOn: unit.serialRecordedOn,
      comment: unit.comment,
      due: unit.dueSnapshot as unknown as DueSet | null,
      readings: unit.measurements.map(mapReading),
    })),
    signatures: signatures.map(mapSignature),
  };
}

async function audit(
  database: Db,
  entity: string,
  entityId: string,
  action: string,
  actor: string | undefined,
  payload?: unknown,
) {
  await recordEvent(database, entity, entityId, action, actor, payload);
}

// ---------------------------------------------------------------------------
// Open a sheet
// ---------------------------------------------------------------------------

export async function openSheet(req: Request, res: Response) {
  const database = db();
  const body = validate<OpenSheetBody>(openSheetSchema, req.body ?? {});
  const key = body.templateKey ?? config.defaultTemplateKey;
  const sessionDate = body.sessionDate ?? null;
  const shift = body.shift ?? null;
  const wheelsetSize = body.wheelsetSize ?? null;
  const startup = body.startup;
  // Offline retries are recognised by this key, so the client owns it.
  const clientUid = body.clientUid || randomUUID();

  const template = await database.inspectionTemplate.findFirst({
    where: { templateKey: key, retiredAt: null },
    orderBy: [{ effectiveFrom: 'desc' }, { documentRevision: 'desc' }],
  });
  if (!template) notFound(`no template with key ${key}`);
  const def = template.definition as unknown as TemplateDefinition;

  const existing = await database.inspectionSession.findFirst({
    where: { clientUid, openedBy: req.user!.id },
    select: { id: true },
  });
  if (existing) {
    res.status(200).json(await loadRecord(existing.id));
    return;
  }

  let inserted: { id: string };
  try {
    inserted = await database.inspectionSession.create({
      data: {
        templateId: template.id,
        sessionDate: sessionDate ? parseDateOnly(sessionDate) : parseDateOnly(dateOnly(new Date())),
        shift,
        operatorInitial: req.user!.name ? initials(req.user!.name) : 'OP',
        wheelsetSize,
        columnCount: def.sampling.columns,
        startup,
        clientUid,
        openedBy: req.user!.id,
      },
      select: { id: true },
    });
  } catch (error) {
    // The partial unique index on (opened_by) where status = 'open' allows only
    // one open sheet per user, even when two open requests arrive together.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      const target = uniqueViolationText(error);
      if (target.includes('opened_by') || target.includes('one_open')) {
        const open = await database.inspectionSession.findFirst({
          where: { openedBy: req.user!.id, status: 'open' },
          orderBy: { startedAt: 'desc' },
          select: { id: true },
        });
        conflict('You already have an open sheet. Submit or discard it before you open a new sheet.', {
          sessionId: open?.id ?? null,
        });
      }
      if (target.includes('client_uid')) {
        const same = await database.inspectionSession.findFirst({
          where: { clientUid, openedBy: req.user!.id },
          select: { id: true },
        });
        if (same) {
          res.status(200).json(await loadRecord(same.id));
          return;
        }
      }
    }
    throw error;
  }
  await audit(database, 'inspection_session', inserted.id, 'opened', req.user!.name);
  res.status(201).json(await loadRecord(inserted.id));
}

// ---------------------------------------------------------------------------
// Scan an axle: this is the /due resolver in use
// ---------------------------------------------------------------------------

export async function scanAxle(req: Request, res: Response) {
  const database = db();
  const session = await sessionOr404(database, param(req, 'id'));
  if (session.status !== 'open') conflict(`this sheet is ${session.status}`);
  const { serial } = validate<{ serial: string }>(scanSchema, req.body ?? {});

  const template = await templateOf(database, session.templateId);
  const def = template.definition as unknown as TemplateDefinition;

  const unitsTaken = await database.sessionUnit.count({ where: { sessionId: session.id } });
  const slot = nextSlot(unitsTaken, def.sampling.columns, def.sampling.lotSize);
  if (slot.full) conflict('this sheet already holds three groups of ten');

  const duplicate = await database.sessionUnit.findFirst({
    where: { sessionId: session.id, serial },
    select: { id: true },
  });
  if (duplicate) conflict(`serial ${serial} is already on this sheet`);

  // A serial seen on another sheet is a warning, not a refusal. Void sheets
  // are not records, so they do not count as an earlier sighting.
  const elsewhereWhere: Prisma.SessionUnitWhereInput = {
    serial,
    sessionId: { not: session.id },
    session: { is: { status: { not: 'void' } } },
  };
  const previousRecords = await database.sessionUnit.count({ where: elsewhereWhere });
  const elsewhere = await database.sessionUnit.findMany({
    where: elsewhereWhere,
    orderBy: [{ session: { sessionDate: 'desc' } }, { session: { startedAt: 'desc' } }],
    take: 5,
    select: {
      id: true,
      sessionId: true,
      columnNo: true,
      position: true,
      session: {
        select: {
          sessionDate: true,
          shift: true,
          status: true,
          opener: { select: { displayName: true } },
        },
      },
    },
  });

  const due = resolveDue(def, {
    column: slot.column,
    position: slot.position,
    startup: session.startup,
    isFirstUnit: unitsTaken === 0,
    wheelsetSize: session.wheelsetSize as 'R' | 'OS' | null,
  });

  const inserted = await database.sessionUnit.create({
    data: {
      sessionId: session.id,
      columnNo: slot.column,
      position: slot.position,
      role: due.role,
      serial,
      serialRecordedOn: due.role === 'full_check' ? 'front' : 'verso',
      dueSnapshot: due as unknown as Prisma.InputJsonValue,
    },
  });

  await audit(database, 'session_unit', inserted.id, 'scanned', req.user!.name, { serial });

  res.status(201).json({
    unit: {
      id: inserted.id,
      column: slot.column,
      position: slot.position,
      role: due.role,
      serial,
      verdict: null,
      serialRecordedOn: inserted.serialRecordedOn,
    },
    due,
    previousRecords,
    previousSheets: elsewhere.map((row) => ({
      unitId: row.id,
      sessionId: row.sessionId,
      sessionDate: dateOnly(row.session.sessionDate),
      shift: row.session.shift,
      status: row.session.status,
      column: row.columnNo,
      position: row.position,
      openedBy: row.session.opener?.displayName ?? null,
    })),
  });
}

// ---------------------------------------------------------------------------
// Record readings, judge them, freeze the limits
// ---------------------------------------------------------------------------

export async function recordReadings(req: Request, res: Response) {
  const database = db();
  const session = await sessionOr404(database, param(req, 'id'));
  if (session.status !== 'open') conflict(`this sheet is ${session.status}`);

  const unit = await database.sessionUnit.findFirst({
    where: { id: param(req, 'unitId'), sessionId: session.id },
  });
  if (!unit) notFound('unit not found on this sheet');
  const due = unit.dueSnapshot as unknown as DueSet | null;
  if (!due) badRequest('this unit has no due snapshot');

  const byNumber = new Map(due.characteristics.map((c) => [c.no, c]));
  const body = validate<ReadingsBody>(readingsSchema, req.body ?? {});
  const readings = body.readings;
  const checks = body.checks;
  const comment = body.comment === undefined ? undefined : (body.comment?.trim() || null);
  const deviceTime = typeof body.enteredAtDevice === 'string' ? new Date(body.enteredAtDevice) : null;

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
    const limits = judgement.limits as unknown as Prisma.InputJsonValue;
    await database.measurement.upsert({
      where: {
        sessionUnitId_characteristicNo_measureId_endSide_readingIndex: {
          sessionUnitId: unit.id,
          characteristicNo,
          measureId,
          endSide,
          readingIndex,
        },
      },
      create: {
        sessionUnitId: unit.id,
        characteristicNo,
        measureId,
        endSide,
        readingIndex,
        value,
        textValue,
        passed: judgement.passed,
        limits,
        instrument,
        enteredAtDevice: deviceTime,
      },
      update: {
        value,
        textValue,
        passed: judgement.passed,
        limits,
        instrument,
        enteredAtDevice: deviceTime,
      },
    });
  };

  for (const reading of readings) {
    const no = Number(reading.characteristicNo);
    const characteristic = byNumber.get(no);
    if (!characteristic) badRequest(`characteristic ${reading.characteristicNo} is not due on this axle`);
    const endSide = (reading.endSide ?? 'ST') as 'ST' | 'NST';
    if (!characteristic.ends.includes(endSide)) {
      badRequest(`characteristic ${no} is not recorded on the ${endSide} end`);
    }

    if (characteristic.type === 'measure') {
      const measure = characteristic.measures.find((m) => m.measureId === reading.measureId);
      if (!measure) badRequest(`measure ${reading.measureId} is not due on characteristic ${no}`);
      const value = reading.value === undefined || reading.value === null ? null : reading.value;
      if (value === null) badRequest(`a value is required for ${measure.measureId}`);
      const index = reading.readingIndex === undefined ? 1 : reading.readingIndex;
      await write(no, measure.measureId, endSide, index, value, null, measure, characteristic.instrument ?? null);
    } else {
      const textValue = (reading.textValue ?? 'pass') as 'pass' | 'fail';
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
    const no = Number(check.characteristicNo);
    const characteristic = byNumber.get(no);
    if (!characteristic) badRequest(`characteristic ${check.characteristicNo} is not due on this axle`);
    if (characteristic.type === 'measure') badRequest(`characteristic ${no} needs a measurement, not a check`);
    const passed = check.passed === true;
    const target: DueMeasure = { measureId: characteristic.id, lsl: null, usl: null, decimals: 3 };
    for (const end of characteristic.ends) {
      await write(no, characteristic.id, end, 1, null, passed ? 'pass' : 'fail', target, characteristic.instrument ?? null);
    }
  }

  // Completeness is computed from what is stored, not from what was sent.
  const stored = await database.measurement.findMany({
    where: { sessionUnitId: unit.id },
    select: { characteristicNo: true, measureId: true, endSide: true, readingIndex: true, passed: true },
  });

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
    stored.map((row) => `${row.characteristicNo}|${row.measureId}|${row.endSide}|${row.readingIndex}`),
  );
  const missing = [...required].filter((key) => !have.has(key));
  const anyFailed = stored.some((row) => row.passed === false);

  let verdict: 'acc' | 'rej' | null = null;
  if (due.verdictOnly || unit.role === 'follower') {
    const requested = body.verdict;
    if (requested !== undefined) {
      verdict = requested;
    } else if (checks.length) {
      verdict = checks.some((check) => check.passed !== true) ? 'rej' : 'acc';
    } else if (stored.length && !missing.length) {
      verdict = anyFailed ? 'rej' : 'acc';
    }
  } else if (!missing.length && stored.length) {
    verdict = anyFailed ? 'rej' : 'acc';
  }

  await database.sessionUnit.update({
    where: { id: unit.id },
    data: comment === undefined ? { verdict } : { verdict, comment },
  });

  res.json({
    unit: {
      id: unit.id,
      column: unit.columnNo,
      position: unit.position,
      role: unit.role,
      serial: unit.serial,
      verdict,
    },
    verdict,
    saved: stored.length,
    missing,
    passed: verdict === 'acc' ? true : verdict === 'rej' ? false : null,
  });
}

// ---------------------------------------------------------------------------
// Submit and sign
// ---------------------------------------------------------------------------

export async function submitSheet(req: Request, res: Response) {
  const database = db();
  const session = await sessionOr404(database, param(req, 'id'));
  if (session.status !== 'open') conflict(`this sheet is ${session.status}`);

  const units = await database.sessionUnit.findMany({
    where: { sessionId: session.id },
    orderBy: [{ columnNo: 'asc' }, { position: 'asc' }],
  });
  if (!units.length) conflict('nothing recorded on this sheet');
  const undecided = units.filter((unit) => !unit.verdict);
  if (undecided.length) {
    conflict(`${undecided.length} axle(s) on this sheet have no verdict yet`, undecided.map((u) => u.serial));
  }

  const record = await loadRecord(session.id, database);
  const hash = sha256(record.units);
  await database.inspectionSession.update({
    where: { id: session.id },
    data: { status: 'submitted', submittedAt: new Date(), recordHash: hash },
  });
  await audit(database, 'inspection_session', session.id, 'submitted', req.user!.name, { hash });
  res.json(await loadRecord(session.id));
}

export async function signSheet(req: Request, res: Response) {
  const database = db();
  const session = await sessionOr404(database, param(req, 'id'));
  if (session.status === 'void') conflict('this sheet is void');
  if (session.status === 'open') conflict('submit the sheet before signing it');

  const { meaning, comment } = validate<{
    meaning: 'reviewed' | 'approved';
    comment?: string | null;
  }>(signatureSchema, req.body ?? {});
  const note = comment?.trim() || null;
  if (meaning === 'approved' && !req.user!.roles.includes('quality')) {
    badRequest('only a quality manager can approve a record');
  }
  // Segregation of duties: the person who recorded cannot be the only approver.
  if (session.openedBy && session.openedBy === req.user!.id) {
    conflict('the person who recorded this sheet cannot also sign it off');
  }

  const record = await loadRecord(session.id, database);
  const hash = session.recordHash ?? sha256(record.units);
  const role = req.user!.roles.includes('quality') ? 'quality' : 'supervisor';

  await database.sessionSignature.create({
    data: {
      sessionId: session.id,
      role,
      signerName: req.user!.name,
      method: 'pin',
      meaning,
      comment: note,
      recordHash: hash,
      userId: req.user!.id,
    },
  });

  if (meaning === 'approved') {
    await database.inspectionSession.update({
      where: { id: session.id },
      data: { status: 'signed', signedAt: new Date() },
    });
  }

  await audit(database, 'inspection_session', session.id, meaning, req.user!.name, {
    hash,
    ...(note ? { comment: note } : {}),
  });
  res.status(201).json(await loadRecord(session.id));
}

export async function voidSheet(req: Request, res: Response) {
  const database = db();
  const session = await sessionOr404(database, param(req, 'id'));
  const held = new Set(await permissionsOf(req.user!.id, database));
  // A void permission voids any sheet. An operator can discard their own open
  // sheet by mistake, but not a submitted sheet or another person's sheet.
  const canVoid = held.has(PERMISSION.sheetsVoid);
  const canDiscardOwn =
    session.status === 'open' &&
    session.openedBy === req.user!.id &&
    (held.has(PERMISSION.sheetsOpen) || held.has(PERMISSION.sheetsEnter));
  if (!canVoid && !canDiscardOwn) {
    res.status(403).json({ error: `requires one of: ${PERMISSION.sheetsVoid}` });
    return;
  }
  if (session.status === 'void') conflict('already void');
  const { reason } = validate<{ reason: string }>(voidSchema, req.body ?? {});
  await database.inspectionSession.update({
    where: { id: session.id },
    data: { status: 'void' },
  });
  await audit(database, 'inspection_session', session.id, 'voided', req.user!.name, { reason });
  res.json(await loadRecord(session.id));
}

export async function recordToolChange(req: Request, res: Response) {
  const database = db();
  const session = await sessionOr404(database, param(req, 'id'));
  const body = validate<{ axlesSince?: number | null }>(toolChangeSchema, req.body ?? {});
  const axlesSince = body.axlesSince === undefined ? null : Number(body.axlesSince);
  const created = await database.checkEvent.create({
    data: {
      kind: 'tool_change',
      sessionId: session.id,
      operator: req.user!.name,
      axlesSince,
    },
  });
  res.status(201).json({ checkEvent: mapCheckEvent(created) });
}

// ---------------------------------------------------------------------------
// Reading records back
// ---------------------------------------------------------------------------

/**
 * The sheet list. Filters are applied in the query so paging is honest: the
 * response carries the total for the current filter, not just the page.
 *
 * `rejects` is not a status — a signed sheet can still contain rejected axles —
 * so it asks whether any `session_unit` in the session was rejected.
 */
export async function listSessions(req: Request, res: Response) {
  const database = db();
  const query = validate<SessionListQuery>(listQuerySchema, req.query);
  const status = query.status || null;
  const openedBy = query.openedBy || null;
  const rejects = query.rejects || null;
  const from = query.from || null;
  const to = query.to || null;
  const { limit, offset } = query;

  const where: Prisma.InspectionSessionWhereInput = {};
  if (status) where.status = status;
  if (openedBy) where.openedBy = openedBy;
  if (from || to) {
    where.sessionDate = {
      ...(from ? { gte: parseDateOnly(from) } : {}),
      ...(to ? { lte: parseDateOnly(to) } : {}),
    };
  }
  if (rejects === 'yes') where.units = { some: { verdict: 'rej' } };
  if (rejects === 'no') where.units = { none: { verdict: 'rej' } };

  const listQuery = {
    where,
    orderBy: [{ sessionDate: 'desc' }, { startedAt: 'desc' }],
    include: {
      template: { select: { templateKey: true, documentNumber: true, documentRevision: true } },
      opener: { select: { displayName: true } },
      units: { select: { verdict: true } },
    },
  } satisfies Prisma.InspectionSessionFindManyArgs;

  // The API speaks `limit` + `offset`; the extension speaks `limit` + `page`.
  // When the offset sits inside a page, drop the rows before it and, if that
  // leaves the page short, top it up from the next page.
  const page = Math.floor(offset / limit) + 1;
  const leading = offset % limit;
  const [pageRows, meta] = await database.inspectionSession
    .paginate(listQuery)
    .withPages({ limit, page, includePageCount: true });
  let rows = leading ? pageRows.slice(leading) : pageRows;
  if (leading && rows.length < limit && meta.nextPage !== null) {
    const [nextRows] = await database.inspectionSession
      .paginate(listQuery)
      .withPages({ limit, page: meta.nextPage });
    rows = [...rows, ...nextRows.slice(0, limit - rows.length)];
  }
  const total = meta.totalCount;

  res.json({
    sessions: rows.map((row) => ({
      id: row.id,
      template_id: row.templateId,
      session_date: dateOnly(row.sessionDate),
      shift: row.shift,
      operator_initial: row.operatorInitial,
      wheelset_size: row.wheelsetSize,
      column_count: row.columnCount,
      status: row.status,
      started_at: row.startedAt,
      submitted_at: row.submittedAt,
      signed_at: row.signedAt,
      client_uid: row.clientUid,
      supersedes_id: row.supersedesId,
      opened_by: row.openedBy,
      startup: row.startup,
      record_hash: row.recordHash,
      template_key: row.template.templateKey,
      document_number: row.template.documentNumber,
      document_revision: row.template.documentRevision,
      opened_by_name: row.opener?.displayName ?? null,
      unit_count: row.units.length,
      reject_count: row.units.filter((unit) => unit.verdict === 'rej').length,
    })),
    total,
    limit,
    offset,
  });
}

/**
 * Non-void sheets already on one date and shift, plus the caller's own open
 * sheet (on any date and shift). A user can have only one open sheet at a time.
 */
export async function sameShift(req: Request, res: Response) {
  const database = db();
  const { date, shift } = validate<{ date: string; shift: 'day' | 'afternoon' }>(
    sameShiftQuerySchema,
    req.query,
  );

  const [rows, ownOpen] = await Promise.all([
    database.inspectionSession.findMany({
      where: { sessionDate: parseDateOnly(date), shift, status: { not: 'void' } },
      orderBy: { startedAt: 'asc' },
      include: { opener: { select: { displayName: true } } },
    }),
    database.inspectionSession.findFirst({
      where: { openedBy: req.user!.id, status: 'open' },
      orderBy: { startedAt: 'desc' },
      include: { opener: { select: { displayName: true } } },
    }),
  ]);

  type ShiftRow = (typeof rows)[number];
  const mapShiftSheet = (row: ShiftRow) => ({
    id: row.id,
    sessionDate: dateOnly(row.sessionDate),
    shift: row.shift,
    status: row.status,
    openedBy: row.opener?.displayName ?? null,
    startedAt: row.startedAt,
    submittedAt: row.submittedAt,
    signedAt: row.signedAt,
  });

  res.json({
    sheets: rows.map(mapShiftSheet),
    openSheet: ownOpen ? mapShiftSheet(ownOpen) : null,
  });
}

/** The people who have opened a sheet: the user filter's list, nothing more. */
export async function listOpeners(_req: Request, res: Response) {
  const rows = await db().appUser.findMany({
    where: { sessionsOpened: { some: {} } },
    select: { id: true, displayName: true },
    orderBy: { displayName: 'asc' },
  });
  res.json({ openers: rows.map((row) => ({ id: row.id, name: row.displayName })) });
}

export async function getSession(req: Request, res: Response) {
  res.json(await loadRecord(param(req, 'id')));
}

export async function getSessionAudit(req: Request, res: Response) {
  const id = param(req, 'id');
  const units = await db().sessionUnit.findMany({
    where: { sessionId: id },
    select: { id: true },
  });
  const events = await db().recordEvent.findMany({
    where: {
      OR: [
        { entity: 'inspection_session', entityId: id },
        { entityId: { in: units.map((unit) => unit.id) } },
      ],
    },
    orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
  });
  res.json({ events: events.map(mapRecordEvent) });
}

export { loadRecord, audit };
