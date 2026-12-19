import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';

// Fresh database for every run. DATA_DIR is set by the test script.
await rm(process.env.DATA_DIR ?? './.data/test', { recursive: true, force: true });
// Never let a developer's real Resend key mail an invitation out of a test run.
process.env.EMAIL_PROVIDER = 'log';

const { migrate } = await import('../src/migrate.ts');
const { createApp } = await import('../src/app.ts');
const { db, closeDb } = await import('../src/db.ts');
const { hashSecret } = await import('../src/auth.ts');
const { loadTemplateFiles, upsertTemplate } = await import('../src/templates/loader.ts');

await migrate();
for (const def of await loadTemplateFiles()) await upsertTemplate(db(), def);

async function makeUser(badge: string, name: string, pin: string, roles: string[]) {
  const user = await db().appUser.create({
    data: { badge, displayName: name, pinHash: hashSecret(pin) },
    select: { id: true },
  });
  await db().appUserRole.createMany({
    data: roles.map((role) => ({ userId: user.id, role })),
  });
  return user.id;
}

await makeUser('OP-900', 'Test Operator', '1234', ['operator']);
await makeUser('SUP-900', 'Test Supervisor', '4321', ['supervisor']);
await makeUser('QA-900', 'Test Quality', '1111', ['quality']);
await db().device.create({ data: { deviceUid: 'DEV-TEST', label: 'test tablet' } });

const server = createApp().listen(0);
const port = (server.address() as AddressInfo).port;
const base = `http://127.0.0.1:${port}`;

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await closeDb();
});

async function api(path: string, init: RequestInit & { token?: string } = {}) {
  const { token, ...rest } = init;
  const response = await fetch(`${base}${path}`, {
    ...rest,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(rest.headers ?? {}),
    },
  });
  const body: any = await response.json().catch(() => null);
  return { status: response.status, body };
}

async function loginPin(badge: string, pin: string) {
  const { status, body } = await api('/api/auth/pin', {
    method: 'POST',
    body: JSON.stringify({ badge, pin, deviceId: 'DEV-TEST' }),
  });
  assert.equal(status, 200, JSON.stringify(body));
  return body.token as string;
}

/** Readings for every due field — the way the app would build them. */
function readingsFor(due: any) {
  const readings: any[] = [];
  for (const characteristic of due.characteristics) {
    if (!characteristic.measures.length) {
      for (const end of characteristic.ends) {
        readings.push({ characteristicNo: characteristic.no, endSide: end, textValue: 'pass' });
      }
      continue;
    }
    for (const measure of characteristic.measures) {
      const value =
        measure.lsl !== null && measure.usl !== null
          ? (measure.lsl + measure.usl) / 2
          : measure.usl !== null
            ? measure.usl
            : measure.lsl;
      const indexes = measure.readings?.length ? [1, 2] : [1];
      for (const end of characteristic.ends) {
        for (const index of indexes) {
          readings.push({
            characteristicNo: characteristic.no,
            measureId: measure.measureId,
            endSide: end,
            readingIndex: index,
            value,
          });
        }
      }
    }
  }
  return readings;
}

/** The sheet date is always today (UTC), as the insights dashboard reads it. */
const TODAY = new Date().toISOString().slice(0, 10);

let operatorToken = '';
let supervisorToken = '';
let qualityToken = '';
let sessionId = '';

test('the floor logs in with a badge and PIN on an enrolled device', async () => {
  operatorToken = await loginPin('OP-900', '1234');
  supervisorToken = await loginPin('SUP-900', '4321');
  qualityToken = await loginPin('QA-900', '1111');

  const bad = await api('/api/auth/pin', {
    method: 'POST',
    body: JSON.stringify({ badge: 'OP-900', pin: '0000', deviceId: 'DEV-TEST' }),
  });
  assert.equal(bad.status, 401);

  const unknownDevice = await api('/api/auth/pin', {
    method: 'POST',
    body: JSON.stringify({ badge: 'OP-900', pin: '1234', deviceId: 'DEV-OTHER' }),
  });
  assert.equal(unknownDevice.status, 403);
});

test('a sheet opens and the first axle is a full check', async () => {
  const opened = await api('/api/sessions', {
    method: 'POST',
    token: operatorToken,
    body: JSON.stringify({ sessionDate: TODAY, shift: 'day', wheelsetSize: 'R' }),
  });
  assert.equal(opened.status, 201, JSON.stringify(opened.body));
  sessionId = opened.body.session.id;
  assert.equal(opened.body.session.status, 'open');

  const scan = await api(`/api/sessions/${sessionId}/scan`, {
    method: 'POST',
    token: operatorToken,
    body: JSON.stringify({ serial: 'AX-0001' }),
  });
  assert.equal(scan.status, 201, JSON.stringify(scan.body));
  assert.equal(scan.body.due.role, 'full_check');
  assert.equal(scan.body.due.characteristics.length, 11);
  assert.equal(scan.body.unit.position, 1);
  assert.equal(scan.body.unit.column, 1);
});

test('readings are judged by the server and the limits are snapshotted', async () => {
  const session = await api(`/api/sessions/${sessionId}`, { token: operatorToken });
  const unit = session.body.units[0];

  const recorded = await api(`/api/sessions/${sessionId}/units/${unit.id}/readings`, {
    method: 'PUT',
    token: operatorToken,
    body: JSON.stringify({ readings: readingsFor(unit.due) }),
  });
  assert.equal(recorded.status, 200, JSON.stringify(recorded.body));
  assert.deepEqual(recorded.body.missing, []);
  assert.equal(recorded.body.verdict, 'acc');

  const reloaded = await api(`/api/sessions/${sessionId}`, { token: operatorToken });
  const journal = reloaded.body.units[0].readings.find(
    (r: any) => r.measureId === 'brg_journal_dia_rough' && r.endSide === 'ST',
  );
  assert.deepEqual(journal.limits.lsl, 6.2012);
  assert.deepEqual(journal.limits.usl, 6.2062);
  assert.equal(journal.passed, true);
});

test('an out-of-tolerance reading rejects the axle', async () => {
  const scan = await api(`/api/sessions/${sessionId}/scan`, {
    method: 'POST',
    token: operatorToken,
    body: JSON.stringify({ serial: 'AX-0002' }),
  });
  assert.equal(scan.body.due.role, 'follower');
  assert.equal(scan.body.unit.position, 2);

  const rejected = await api(`/api/sessions/${sessionId}/units/${scan.body.unit.id}/readings`, {
    method: 'PUT',
    token: operatorToken,
    body: JSON.stringify({ verdict: 'rej' }),
  });
  assert.equal(rejected.status, 200, JSON.stringify(rejected.body));
  assert.equal(rejected.body.verdict, 'rej');
});

test('an axle cannot be scanned twice onto the same sheet', async () => {
  const scan = await api(`/api/sessions/${sessionId}/scan`, {
    method: 'POST',
    token: operatorToken,
    body: JSON.stringify({ serial: 'AX-0001' }),
  });
  assert.equal(scan.status, 409);
});

test('a submitted sheet is signed off by someone other than the recorder', async () => {
  const submitted = await api(`/api/sessions/${sessionId}/submit`, {
    method: 'POST',
    token: operatorToken,
  });
  assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
  assert.equal(submitted.body.session.status, 'submitted');

  const operatorSigns = await api(`/api/sessions/${sessionId}/signatures`, {
    method: 'POST',
    token: operatorToken,
    body: JSON.stringify({ meaning: 'reviewed' }),
  });
  assert.equal(operatorSigns.status, 403);

  const reviewed = await api(`/api/sessions/${sessionId}/signatures`, {
    method: 'POST',
    token: supervisorToken,
    body: JSON.stringify({ meaning: 'reviewed', comment: 'Checked the readings.' }),
  });
  assert.equal(reviewed.status, 201, JSON.stringify(reviewed.body));
  assert.equal(reviewed.body.signatures[0].comment, 'Checked the readings.');

  const approved = await api(`/api/sessions/${sessionId}/signatures`, {
    method: 'POST',
    token: qualityToken,
    body: JSON.stringify({ meaning: 'approved' }),
  });
  assert.equal(approved.status, 201, JSON.stringify(approved.body));
  assert.equal(approved.body.session.status, 'signed');
  assert.equal(approved.body.signatures.length, 2);
  assert.ok(approved.body.signatures[0].record_hash);
});

test('a record comes back from an axle serial', async () => {
  const found = await api('/api/records?serial=AX-0001', { token: qualityToken });
  assert.equal(found.status, 200);
  assert.equal(found.body.records.length, 1);
  assert.equal(found.body.records[0].sessionId, sessionId);
  assert.equal(found.body.records[0].verdict, 'acc');

  const rejected = await api('/api/records?serial=AX-0002', { token: qualityToken });
  assert.equal(rejected.body.records[0].verdict, 'rej');
});

test('an operator can view submitted sheets and look them up', async () => {
  const list = await api('/api/sessions?status=submitted', { token: operatorToken });
  assert.equal(list.status, 200, JSON.stringify(list.body));

  const detail = await api(`/api/sessions/${sessionId}`, { token: operatorToken });
  assert.equal(detail.status, 200, JSON.stringify(detail.body));
  assert.equal(detail.body.session.id, sessionId);

  const openers = await api('/api/sessions/openers', { token: operatorToken });
  assert.equal(openers.status, 200, JSON.stringify(openers.body));

  const lookup = await api('/api/records?serial=AX-0001', { token: operatorToken });
  assert.equal(lookup.status, 200, JSON.stringify(lookup.body));
  assert.equal(lookup.body.records[0].sessionId, sessionId);
});

test('a signed sheet refuses further readings', async () => {
  const scan = await api(`/api/sessions/${sessionId}/scan`, {
    method: 'POST',
    token: operatorToken,
    body: JSON.stringify({ serial: 'AX-0003' }),
  });
  assert.equal(scan.status, 409);
});

async function exportPdf(id: string, token: string) {
  const response = await fetch(`${base}/api/sessions/${id}/record.pdf`, {
    headers: { authorization: `Bearer ${token}` },
  });
  return { response, bytes: new Uint8Array(await response.arrayBuffer()) };
}

test('a signed record exports as a PDF/A copy of both pages', async () => {
  const { response, bytes } = await exportPdf(sessionId, qualityToken);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/pdf');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.match(response.headers.get('content-disposition') ?? '', /inline/);

  const raw = Buffer.from(bytes).toString('latin1');
  assert.ok(raw.startsWith('%PDF-1.7'), raw.slice(0, 8));
  for (const marker of [
    '<pdfaid:part>2</pdfaid:part>',
    '<pdfaid:conformance>B</pdfaid:conformance>',
    'GTS_PDFA1',
    'sRGB IEC61966-2.1',
    '/OutputIntents',
    '/FontFile2',
    '/Metadata',
  ]) {
    assert.ok(raw.includes(marker), `the PDF is missing ${marker}`);
  }
  // Both faces are embedded subsets, not the standard 14.
  assert.equal((raw.match(/\/FontFile2/g) ?? []).length, 2);

  const { PDFDocument, PDFName } = await import('pdf-lib');
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 2);
  assert.equal(Math.round(pdf.getPage(0).getWidth()), 792);
  assert.equal(Math.round(pdf.getPage(1).getWidth()), 612);
  assert.ok(pdf.catalog.get(PDFName.of('OutputIntents')));
  assert.ok(pdf.catalog.get(PDFName.of('Metadata')));
  assert.match(pdf.getTitle() ?? '', /QAF 7\.1-A31/);
  assert.match(pdf.getSubject() ?? '', new RegExp(sessionId));
  assert.match(pdf.getSubject() ?? '', /SHA-256/);
});

async function seedSheet(daysAgo: number, verdicts: ('acc' | 'rej' | null)[]) {
  const template = await db().inspectionTemplate.findFirst({ select: { id: true } });
  const day = new Date();
  day.setUTCHours(0, 0, 0, 0);
  day.setUTCDate(day.getUTCDate() - daysAgo);
  const session = await db().inspectionSession.create({
    data: {
      templateId: template!.id,
      sessionDate: day,
      operatorInitial: 'TT',
      clientUid: randomUUID(),
      status: 'submitted',
      submittedAt: new Date(),
    },
    select: { id: true },
  });
  const id = session.id;
  if (verdicts.length) {
    await db().sessionUnit.createMany({
      data: verdicts.map((verdict, index) => ({
        sessionId: id,
        columnNo: Math.floor(index / 10) + 1,
        position: (index % 10) + 1,
        role: index % 10 === 0 ? 'full_check' : 'follower',
        serial: `TT-${daysAgo}-${index}`,
        verdict: verdict ?? null,
      })),
    });
  }
  return id;
}

test('insights bucket records and compare with the previous window', async () => {
  await seedSheet(0, ['acc', 'rej', 'acc']);
  await seedSheet(15, ['acc', 'acc']);

  const daily = await api('/api/insights?granularity=day', { token: qualityToken });
  assert.equal(daily.status, 200, JSON.stringify(daily.body));
  assert.equal(daily.body.granularity, 'day');
  assert.equal(daily.body.buckets.length, 14);
  assert.equal(daily.body.buckets[0].previous.records, 0);

  const today = daily.body.buckets[13];
  assert.ok(today.current.records >= 1);
  assert.ok(today.current.axles >= 3);
  assert.ok(today.current.rejects >= 1);

  // Fifteen days back sits in bucket 12 of the previous window.
  assert.equal(daily.body.buckets[12].previous.records, 1);
  assert.equal(daily.body.buckets[12].previous.axles, 2);
  assert.equal(daily.body.buckets[12].current.records, 0);

  const summed = daily.body.buckets.reduce(
    (sum: number, bucket: any) => sum + bucket.current.records,
    0,
  );
  assert.equal(daily.body.totals.current.records, summed);

  const weekly = await api('/api/insights?granularity=week', { token: qualityToken });
  assert.equal(weekly.status, 200);
  assert.equal(weekly.body.buckets.length, 8);
  assert.ok(weekly.body.totals.current.records >= 1);

  const monthly = await api('/api/insights?granularity=month', { token: qualityToken });
  assert.equal(monthly.status, 200);
  assert.equal(monthly.body.buckets.length, 6);

  assert.equal((await api('/api/insights?granularity=day')).status, 401);
  assert.equal((await api('/api/insights?granularity=day', { token: operatorToken })).status, 403);
  assert.equal(
    (await api('/api/insights?granularity=year', { token: qualityToken })).status,
    400,
  );
});

test('the export refuses an open sheet, an operator, and logs every copy', async () => {
  const open = await api('/api/sessions', {
    method: 'POST',
    token: operatorToken,
    body: JSON.stringify({ sessionDate: TODAY, shift: 'day' }),
  });
  const refused = await exportPdf(open.body.session.id, qualityToken);
  assert.equal(refused.response.status, 409);

  const asOperator = await exportPdf(sessionId, operatorToken);
  assert.equal(asOperator.response.status, 403);

  const audit = await api(`/api/sessions/${sessionId}/audit`, { token: qualityToken });
  const exported = audit.body.events.filter((event: any) => event.action === 'record_exported');
  assert.equal(exported.length, 1);
  assert.equal(exported[0].payload.hashMatches, true);
  assert.equal(exported[0].payload.recordRevision, 1);

  const cleaned = await api(`/api/sessions/${open.body.session.id}/void`, {
    method: 'POST',
    token: qualityToken,
    body: JSON.stringify({ reason: 'test cleanup' }),
  });
  assert.equal(cleaned.status, 200, JSON.stringify(cleaned.body));
});

test('a user can have only one open sheet at a time', async () => {
  const firstUid = randomUUID();
  const first = await api('/api/sessions', {
    method: 'POST',
    token: operatorToken,
    body: JSON.stringify({ sessionDate: TODAY, shift: 'day', wheelsetSize: 'R', clientUid: firstUid }),
  });
  assert.equal(first.status, 201, JSON.stringify(first.body));
  const firstId = first.body.session.id;

  const second = await api('/api/sessions', {
    method: 'POST',
    token: operatorToken,
    body: JSON.stringify({ sessionDate: TODAY, shift: 'day', wheelsetSize: 'R' }),
  });
  assert.equal(second.status, 409, JSON.stringify(second.body));
  assert.match(second.body.error, /already have an open sheet/);
  assert.equal(second.body.details.sessionId, firstId);

  // A retry of the same open request still returns the sheet it created.
  const retry = await api('/api/sessions', {
    method: 'POST',
    token: operatorToken,
    body: JSON.stringify({ sessionDate: TODAY, shift: 'day', wheelsetSize: 'R', clientUid: firstUid }),
  });
  assert.equal(retry.status, 200, JSON.stringify(retry.body));
  assert.equal(retry.body.session.id, firstId);

  // Another user can still open a sheet of their own.
  const supervisorSheet = await api('/api/sessions', {
    method: 'POST',
    token: supervisorToken,
    body: JSON.stringify({ sessionDate: TODAY, shift: 'afternoon', wheelsetSize: 'R' }),
  });
  assert.equal(supervisorSheet.status, 201, JSON.stringify(supervisorSheet.body));
  const supervisorId = supervisorSheet.body.session.id;

  // The start-form lookup reports the caller's own open sheet.
  const own = await api(`/api/sessions/same-shift?date=${TODAY}&shift=day`, { token: operatorToken });
  assert.equal(own.status, 200, JSON.stringify(own.body));
  assert.equal(own.body.openSheet.id, firstId);
  const other = await api(`/api/sessions/same-shift?date=${TODAY}&shift=day`, {
    token: supervisorToken,
  });
  assert.equal(other.body.openSheet.id, supervisorId);

  // After the operator's sheet is voided, the operator can open a new one.
  const voided = await api(`/api/sessions/${firstId}/void`, {
    method: 'POST',
    token: qualityToken,
    body: JSON.stringify({ reason: 'test cleanup' }),
  });
  assert.equal(voided.status, 200, JSON.stringify(voided.body));

  const after = await api('/api/sessions', {
    method: 'POST',
    token: operatorToken,
    body: JSON.stringify({ sessionDate: TODAY, shift: 'day', wheelsetSize: 'R' }),
  });
  assert.equal(after.status, 201, JSON.stringify(after.body));
  assert.notEqual(after.body.session.id, firstId);

  for (const id of [after.body.session.id, supervisorId]) {
    const cleaned = await api(`/api/sessions/${id}/void`, {
      method: 'POST',
      token: qualityToken,
      body: JSON.stringify({ reason: 'test cleanup' }),
    });
    assert.equal(cleaned.status, 200, JSON.stringify(cleaned.body));
  }
});

test('an operator can discard their own open sheet only', async () => {
  // Another person's open sheet stays closed to an operator.
  const other = await api('/api/sessions', {
    method: 'POST',
    token: supervisorToken,
    body: JSON.stringify({ sessionDate: TODAY, shift: 'day', wheelsetSize: 'R' }),
  });
  assert.equal(other.status, 201, JSON.stringify(other.body));
  const otherId = other.body.session.id;
  const foreign = await api(`/api/sessions/${otherId}/void`, {
    method: 'POST',
    token: operatorToken,
    body: JSON.stringify({ reason: 'not mine' }),
  });
  assert.equal(foreign.status, 403, JSON.stringify(foreign.body));

  // The operator discards their own open sheet with a reason.
  const own = await api('/api/sessions', {
    method: 'POST',
    token: operatorToken,
    body: JSON.stringify({ sessionDate: TODAY, shift: 'day', wheelsetSize: 'R' }),
  });
  assert.equal(own.status, 201, JSON.stringify(own.body));
  const ownId = own.body.session.id;
  const discarded = await api(`/api/sessions/${ownId}/void`, {
    method: 'POST',
    token: operatorToken,
    body: JSON.stringify({ reason: 'opened by mistake' }),
  });
  assert.equal(discarded.status, 200, JSON.stringify(discarded.body));
  assert.equal(discarded.body.session.status, 'void');

  const audit = await api(`/api/sessions/${ownId}/audit`, { token: qualityToken });
  const voided = audit.body.events.find((event: any) => event.action === 'voided');
  assert.equal(voided.actor, 'Test Operator');
  assert.equal(voided.payload.reason, 'opened by mistake');

  // Their own sheet can no longer be discarded after submission.
  const submitted = await api('/api/sessions', {
    method: 'POST',
    token: operatorToken,
    body: JSON.stringify({ sessionDate: TODAY, shift: 'day', wheelsetSize: 'R' }),
  });
  assert.equal(submitted.status, 201, JSON.stringify(submitted.body));
  const submittedId = submitted.body.session.id;
  await db().inspectionSession.update({
    where: { id: submittedId },
    data: { status: 'submitted', submittedAt: new Date() },
  });
  const late = await api(`/api/sessions/${submittedId}/void`, {
    method: 'POST',
    token: operatorToken,
    body: JSON.stringify({ reason: 'too late' }),
  });
  assert.equal(late.status, 403, JSON.stringify(late.body));

  for (const id of [otherId, submittedId]) {
    const cleaned = await api(`/api/sessions/${id}/void`, {
      method: 'POST',
      token: qualityToken,
      body: JSON.stringify({ reason: 'test cleanup' }),
    });
    assert.equal(cleaned.status, 200, JSON.stringify(cleaned.body));
  }
});

test('the database itself refuses a second open sheet for the same user', async () => {
  const opened = await api('/api/sessions', {
    method: 'POST',
    token: operatorToken,
    body: JSON.stringify({ sessionDate: TODAY, shift: 'day', wheelsetSize: 'R' }),
  });
  assert.equal(opened.status, 201, JSON.stringify(opened.body));
  const firstId = opened.body.session.id;

  const template = await db().inspectionTemplate.findFirst({ select: { id: true } });
  const operator = await db().appUser.findUnique({
    where: { badge: 'OP-900' },
    select: { id: true },
  });
  // A direct insert skips the controller's pre-check, so only the index can stop it.
  await assert.rejects(
    () =>
      db().inspectionSession.create({
        data: {
          templateId: template!.id,
          sessionDate: new Date(),
          operatorInitial: 'TT',
          clientUid: randomUUID(),
          openedBy: operator!.id,
          status: 'open',
        },
      }),
    (error: any) => error?.code === 'P2002',
  );

  const cleanedFirst = await api(`/api/sessions/${firstId}/void`, {
    method: 'POST',
    token: qualityToken,
    body: JSON.stringify({ reason: 'test cleanup' }),
  });
  assert.equal(cleanedFirst.status, 200, JSON.stringify(cleanedFirst.body));

  // Two open requests at the same time: one sheet opens, the other gets a 409.
  const [a, b] = await Promise.all([
    api('/api/sessions', {
      method: 'POST',
      token: operatorToken,
      body: JSON.stringify({ sessionDate: TODAY, shift: 'day', wheelsetSize: 'R' }),
    }),
    api('/api/sessions', {
      method: 'POST',
      token: operatorToken,
      body: JSON.stringify({ sessionDate: TODAY, shift: 'day', wheelsetSize: 'R' }),
    }),
  ]);
  assert.deepEqual([a.status, b.status].sort(), [201, 409], `${JSON.stringify(a.body)} ${JSON.stringify(b.body)}`);
  const refused = a.status === 409 ? a.body : b.body;
  assert.match(refused.error, /already have an open sheet/);
  const winnerId = (a.status === 201 ? a.body : b.body).session.id;

  const cleanedWinner = await api(`/api/sessions/${winnerId}/void`, {
    method: 'POST',
    token: qualityToken,
    body: JSON.stringify({ reason: 'test cleanup' }),
  });
  assert.equal(cleanedWinner.status, 200, JSON.stringify(cleanedWinner.body));
});

// ---------------------------------------------------------------------------
// People and roles
// ---------------------------------------------------------------------------

const adminId = await makeUser('ADM-900', 'Test Admin', '9999', ['admin']);
const adminToken = await loginPin('ADM-900', '9999');

async function userIdByBadge(badge: string): Promise<string> {
  const user = await db().appUser.findUnique({ where: { badge }, select: { id: true } });
  return user!.id;
}

test('administration is open only to an administrator', async () => {
  assert.equal((await api('/api/admin/users')).status, 401);
  assert.equal((await api('/api/admin/users', { token: operatorToken })).status, 403);
  assert.equal((await api('/api/admin/roles', { token: operatorToken })).status, 403);
  assert.equal((await api('/api/admin/invitations', { token: operatorToken })).status, 403);

  const users = await api('/api/admin/users', { token: adminToken });
  assert.equal(users.status, 200, JSON.stringify(users.body));
  const admin = users.body.users.find((user: any) => user.id === adminId);
  assert.deepEqual(admin.roles, ['admin']);
  assert.equal(admin.active, true);
  // The floor account keeps its badge and its role.
  const operator = users.body.users.find((user: any) => user.badge === 'OP-900');
  assert.deepEqual(operator.roles, ['operator']);
  assert.equal(operator.email, null);
});

test('a user detail view reports the records that account opened', async () => {
  const operatorId = await userIdByBadge('OP-900');

  assert.equal((await api(`/api/admin/users/${operatorId}`)).status, 401);
  assert.equal((await api(`/api/admin/users/${operatorId}`, { token: operatorToken })).status, 403);

  const detail = await api(`/api/admin/users/${operatorId}`, { token: adminToken });
  assert.equal(detail.status, 200, JSON.stringify(detail.body));
  assert.equal(detail.body.user.badge, 'OP-900');
  assert.equal(detail.body.user.name, 'Test Operator');

  // The operator opened a sheet earlier in this run, so the activity is real.
  assert.ok(detail.body.activity.records >= 1, JSON.stringify(detail.body.activity));
  assert.ok(detail.body.activity.records >= detail.body.records.length);
  assert.ok(detail.body.records.length <= 50);
  for (const record of detail.body.records) {
    assert.ok(record.id && record.documentNumber && record.status);
    assert.equal(typeof record.unitCount, 'number');
  }
  assert.ok(detail.body.records.every((record: any) => record.id !== undefined));
  assert.ok(Array.isArray(detail.body.events));

  // An unknown account and a malformed id are both "not found", not a 500.
  const ghost = await api('/api/admin/users/00000000-0000-0000-0000-000000000000', {
    token: adminToken,
  });
  assert.equal(ghost.status, 404);
  const junk = await api('/api/admin/users/not-a-uuid', { token: adminToken });
  assert.equal(junk.status, 404);
});

test('an invitation creates an account with exactly the roles it names', async () => {
  const created = await api('/api/admin/invitations', {
    method: 'POST',
    token: adminToken,
    body: JSON.stringify({
      email: 'Invitee@Ronsco.local',
      name: 'Invitee Person',
      badge: 'op-955',
      roles: ['quality_engineer'],
    }),
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.invitation.email, 'invitee@ronsco.local');
  assert.match(created.body.acceptPath, /^\/invite\/[A-Za-z0-9_-]{20,}$/);
  // With no provider key the invitation is created and reported as not emailed,
  // so the admin still gets the link instead of a silent failure.
  assert.equal(created.body.email.status, 'skipped');
  assert.match(created.body.acceptUrl, /\/invite\/[A-Za-z0-9_-]{20,}$/);
  const token = created.body.acceptPath.slice('/invite/'.length);

  const pending = await api('/api/admin/invitations', { token: adminToken });
  assert.equal(pending.body.invitations.length, 1);
  assert.equal(pending.body.invitations[0].email, 'invitee@ronsco.local');
  assert.equal(pending.body.invitations[0].invitedBy, 'Test Admin');
  assert.deepEqual(pending.body.invitations[0].roles, ['quality_engineer']);

  // Only a hash is at rest: the stored value cannot be turned back into a link.
  const stored = await db().userInvitation.findFirst({ select: { tokenHash: true } });
  assert.notEqual(stored!.tokenHash, token);
  assert.equal(stored!.tokenHash.length, 64);

  const preview = await api(`/api/auth/invitation/${token}`);
  assert.equal(preview.status, 200);
  assert.equal(preview.body.name, 'Invitee Person');
  assert.deepEqual(preview.body.roles, ['quality_engineer']);

  const weak = await api('/api/auth/accept-invite', {
    method: 'POST',
    body: JSON.stringify({ token, password: 'short' }),
  });
  assert.equal(weak.status, 400);

  const accepted = await api('/api/auth/accept-invite', {
    method: 'POST',
    body: JSON.stringify({ token, password: 'invitee-pass-1' }),
  });
  assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
  assert.equal(accepted.body.user.name, 'Invitee Person');
  assert.deepEqual(accepted.body.user.roles, ['quality_engineer']);

  const signIn = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'invitee@ronsco.local', password: 'invitee-pass-1' }),
  });
  assert.equal(signIn.status, 200);
  const inviteeToken = signIn.body.token;
  // Quality engineer reads records but cannot enter or sign a sheet.
  assert.equal((await api('/api/insights?granularity=day', { token: inviteeToken })).status, 200);
  assert.equal(
    (await api('/api/sessions', { method: 'POST', token: inviteeToken, body: JSON.stringify({}) })).status,
    403,
  );

  // The badge travels with the invitation, but the PIN is set by an admin.
  const roster = await api('/api/admin/users', { token: adminToken });
  const invitee = roster.body.users.find((user: any) => user.email === 'invitee@ronsco.local');
  assert.equal(invitee.badge, 'OP-955');
  assert.equal(invitee.hasPin, false);
  const noPin = await api('/api/auth/pin', {
    method: 'POST',
    body: JSON.stringify({ badge: 'OP-955', pin: '1234', deviceId: 'DEV-TEST' }),
  });
  assert.equal(noPin.status, 401);

  const weakPin = await api(`/api/admin/users/${invitee.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: JSON.stringify({ pin: '12' }),
  });
  assert.equal(weakPin.status, 400);
  const pinSet = await api(`/api/admin/users/${invitee.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: JSON.stringify({ pin: '4821' }),
  });
  assert.equal(pinSet.status, 200, JSON.stringify(pinSet.body));
  assert.equal(pinSet.body.user.hasPin, true);
  const floor = await api('/api/auth/pin', {
    method: 'POST',
    body: JSON.stringify({ badge: 'OP-955', pin: '4821', deviceId: 'DEV-TEST' }),
  });
  assert.equal(floor.status, 200, JSON.stringify(floor.body));
  assert.deepEqual(floor.body.user.roles, ['quality_engineer']);

  // The link is spent, and the account is no longer a pending invitation.
  assert.equal((await api(`/api/auth/invitation/${token}`)).status, 404);
  assert.equal(
    (
      await api('/api/auth/accept-invite', {
        method: 'POST',
        body: JSON.stringify({ token, password: 'another-pass-1' }),
      })
    ).status,
    404,
  );
  const after = await api('/api/admin/invitations', { token: adminToken });
  assert.equal(after.body.invitations.length, 0);
});

test('an invitation is refused for an existing account, a live duplicate or no role', async () => {
  const existing = await api('/api/admin/invitations', {
    method: 'POST',
    token: adminToken,
    body: JSON.stringify({ email: 'invitee@ronsco.local', name: 'Again', roles: ['operator'] }),
  });
  assert.equal(existing.status, 409);

  const first = await api('/api/admin/invitations', {
    method: 'POST',
    token: adminToken,
    body: JSON.stringify({ email: 'twice@ronsco.local', name: 'Twice', roles: ['supervisor'] }),
  });
  assert.equal(first.status, 201);
  const duplicate = await api('/api/admin/invitations', {
    method: 'POST',
    token: adminToken,
    body: JSON.stringify({ email: 'twice@ronsco.local', name: 'Twice', roles: ['operator'] }),
  });
  assert.equal(duplicate.status, 409);

  assert.equal(
    (
      await api('/api/admin/invitations', {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ email: 'nobody@ronsco.local', name: 'Nobody', roles: [] }),
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await api('/api/admin/invitations', {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ email: 'not-an-email', name: 'Nobody', roles: ['operator'] }),
      })
    ).status,
    400,
  );

  const pending = await api('/api/admin/invitations', { token: adminToken });
  assert.equal(pending.body.invitations.length, 1);
  assert.equal(pending.body.invitations[0].email, 'twice@ronsco.local');
});

test('a revoked invitation cannot be redeemed', async () => {
  const created = await api('/api/admin/invitations', {
    method: 'POST',
    token: adminToken,
    body: JSON.stringify({ email: 'revoked@ronsco.local', name: 'Gone', roles: ['auditor'] }),
  });
  assert.equal(created.status, 201);
  const token = created.body.acceptPath.slice('/invite/'.length);

  const revoked = await api(`/api/admin/invitations/${created.body.invitation.id}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(revoked.status, 200, JSON.stringify(revoked.body));

  assert.equal((await api(`/api/auth/invitation/${token}`)).status, 404);
  const accept = await api('/api/auth/accept-invite', {
    method: 'POST',
    body: JSON.stringify({ token, password: 'revoked-pass-1' }),
  });
  assert.equal(accept.status, 404);

  const pending = await api('/api/admin/invitations', { token: adminToken });
  assert.ok(!pending.body.invitations.some((invitation: any) => invitation.email === 'revoked@ronsco.local'));
});

test('a role change applies to existing sessions on the next request', async () => {
  const operatorId = await userIdByBadge('OP-900');
  const promoted = await api(`/api/admin/users/${operatorId}`, {
    method: 'PATCH',
    token: adminToken,
    body: JSON.stringify({ roles: ['operator', 'supervisor'] }),
  });
  assert.equal(promoted.status, 200, JSON.stringify(promoted.body));
  assert.deepEqual(promoted.body.user.roles, ['operator', 'supervisor']);

  const fresh = await loginPin('OP-900', '1234');
  assert.equal((await api('/api/insights?granularity=day', { token: fresh })).status, 200);
  // Permissions are read from the rows per request, so a grant reaches a session
  // that is already open — and, more importantly, a revocation does too.
  assert.equal((await api('/api/insights?granularity=day', { token: operatorToken })).status, 200);

  await api(`/api/admin/users/${operatorId}`, {
    method: 'PATCH',
    token: adminToken,
    body: JSON.stringify({ roles: ['operator'] }),
  });
  assert.equal((await api('/api/insights?granularity=day', { token: operatorToken })).status, 403);
  const back = await loginPin('OP-900', '1234');
  assert.equal((await api('/api/insights?granularity=day', { token: back })).status, 403);

  const noRoles = await api(`/api/admin/users/${operatorId}`, {
    method: 'PATCH',
    token: adminToken,
    body: JSON.stringify({ roles: [] }),
  });
  assert.equal(noRoles.status, 400);
});

test('an administrator cannot lock the shop out of itself', async () => {
  const demote = await api(`/api/admin/users/${adminId}`, {
    method: 'PATCH',
    token: adminToken,
    body: JSON.stringify({ roles: ['auditor'] }),
  });
  assert.equal(demote.status, 400);

  const deactivate = await api(`/api/admin/users/${adminId}`, {
    method: 'PATCH',
    token: adminToken,
    body: JSON.stringify({ isActive: false }),
  });
  assert.equal(deactivate.status, 400);

  // A floor PIN without a badge would be unusable, so it is refused.
  const pinless = await db().appUser.create({
    data: { email: 'pinless@ronsco.local', displayName: 'Pinless Person' },
    select: { id: true },
  });
  const pinWithoutBadge = await api(`/api/admin/users/${pinless.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: JSON.stringify({ pin: '1234' }),
  });
  assert.equal(pinWithoutBadge.status, 400);

  // Somebody else can still be switched off, and then cannot sign in.
  const operatorId = await userIdByBadge('OP-900');
  assert.equal((await api('/api/sessions', { token: operatorToken })).status, 200);
  const off = await api(`/api/admin/users/${operatorId}`, {
    method: 'PATCH',
    token: adminToken,
    body: JSON.stringify({ isActive: false }),
  });
  assert.equal(off.status, 200);
  assert.equal(off.body.user.active, false);

  // The token the operator already holds is refused on its next request, so
  // disabling is a revocation rather than a sign-in gate.
  assert.equal((await api('/api/sessions', { token: operatorToken })).status, 401);

  const refused = await api('/api/auth/pin', {
    method: 'POST',
    body: JSON.stringify({ badge: 'OP-900', pin: '1234', deviceId: 'DEV-TEST' }),
  });
  assert.equal(refused.status, 401);

  await api(`/api/admin/users/${operatorId}`, {
    method: 'PATCH',
    token: adminToken,
    body: JSON.stringify({ isActive: true }),
  });
  assert.ok(await loginPin('OP-900', '1234'));
  // Re-enabling lets the same token through again, without a new sign-in.
  assert.equal((await api('/api/sessions', { token: operatorToken })).status, 200);
});

test('the role catalogue names every role, what it grants and who holds it', async () => {
  const { status, body } = await api('/api/admin/roles', { token: adminToken });
  assert.equal(status, 200, JSON.stringify(body));
  assert.deepEqual(
    body.roles.map((role: any) => role.key),
    ['admin', 'auditor', 'operator', 'quality', 'quality_engineer', 'supervisor'],
  );
  for (const role of body.roles) {
    assert.ok(role.permissions.length > 0, `${role.key} grants nothing`);
    assert.ok(role.summary.length > 0);
    assert.equal(role.isSystem, true);
  }
  const admin = body.roles.find((role: any) => role.key === 'admin');
  assert.ok(admin.members.some((member: any) => member.id === adminId));
  assert.ok(admin.permissions.includes('roles.manage'));
  const operator = body.roles.find((role: any) => role.key === 'operator');
  assert.deepEqual([...operator.permissions].sort(), [
    'records.read',
    'sheets.enter',
    'sheets.open',
  ]);
});

// ---------------------------------------------------------------------------
// Roles and permissions as data
// ---------------------------------------------------------------------------

test('a role can be created with permissions and the API honours them at once', async () => {
  const created = await api('/api/admin/roles', {
    method: 'POST',
    token: adminToken,
    body: JSON.stringify({
      label: 'Night shift lead',
      summary: 'Covers the floor after 22:00',
      permissions: ['insights.read', 'records.read'],
    }),
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.role.key, 'night_shift_lead');
  assert.equal(created.body.role.isSystem, false);
  assert.deepEqual(
    [...created.body.role.permissions].sort(),
    ['insights.read', 'records.read'],
  );

  await makeUser('NIGHT-900', 'Night Lead', '2468', ['night_shift_lead']);
  const token = await loginPin('NIGHT-900', '2468');
  assert.equal((await api('/api/insights?granularity=day', { token })).status, 200);
  assert.equal((await api('/api/records?serial=AX-0001', { token })).status, 200);
  // Two permissions are not three: no sheet entry and no audit trail.
  assert.equal(
    (await api('/api/sessions', { method: 'POST', token, body: JSON.stringify({}) })).status,
    403,
  );
  assert.equal((await api(`/api/sessions/${sessionId}/audit`, { token })).status, 403);

  const narrowed = await api('/api/admin/roles/night_shift_lead', {
    method: 'PATCH',
    token: adminToken,
    body: JSON.stringify({ permissions: ['records.read'] }),
  });
  assert.equal(narrowed.status, 200, JSON.stringify(narrowed.body));
  assert.deepEqual(narrowed.body.role.permissions, ['records.read']);
  // Permissions are read per request, so the change lands without a new token.
  assert.equal((await api('/api/insights?granularity=day', { token })).status, 403);
  assert.equal((await api('/api/records?serial=AX-0001', { token })).status, 200);

  const unknownPermission = await api('/api/admin/roles/night_shift_lead', {
    method: 'PATCH',
    token: adminToken,
    body: JSON.stringify({ permissions: ['records.read', 'records.destroy'] }),
  });
  assert.equal(unknownPermission.status, 400);
});

test('deleting a role is refused while it is held or offered by an invitation', async () => {
  assert.equal(
    (await api('/api/admin/roles/admin', { method: 'DELETE', token: adminToken })).status,
    400,
  );

  const held = await api('/api/admin/roles/night_shift_lead', {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(held.status, 409, JSON.stringify(held.body));

  const role = await api('/api/admin/roles', {
    method: 'POST',
    token: adminToken,
    body: JSON.stringify({ label: 'Temp role', summary: '', permissions: [] }),
  });
  assert.equal(role.status, 201, JSON.stringify(role.body));

  const invitation = await api('/api/admin/invitations', {
    method: 'POST',
    token: adminToken,
    body: JSON.stringify({ email: 'temp@ronsco.local', name: 'Temp Person', roles: ['temp_role'] }),
  });
  assert.equal(invitation.status, 201, JSON.stringify(invitation.body));

  const offered = await api('/api/admin/roles/temp_role', {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(offered.status, 409, JSON.stringify(offered.body));

  await api(`/api/admin/invitations/${invitation.body.invitation.id}`, {
    method: 'DELETE',
    token: adminToken,
  });
  const deleted = await api('/api/admin/roles/temp_role', {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.body));
  assert.equal((await api('/api/admin/roles', { token: adminToken })).body.roles.some(
    (entry: any) => entry.key === 'temp_role',
  ), false);
});

test('a role edit cannot leave the editor without role management', async () => {
  const stripped = await api('/api/admin/roles/admin', {
    method: 'PATCH',
    token: adminToken,
    body: JSON.stringify({ permissions: ['users.manage'] }),
  });
  assert.equal(stripped.status, 400, JSON.stringify(stripped.body));

  // The administrator role is the way back in; it keeps both doors.
  const kept = await api('/api/admin/roles', { token: adminToken });
  assert.equal(kept.status, 200, JSON.stringify(kept.body));
  const adminRole = kept.body.roles.find((role: any) => role.key === 'admin');
  assert.ok(adminRole.permissions.includes('roles.manage'));
});

test('the permission catalogue is fixed in code and cannot be edited over HTTP', async () => {
  const listed = await api('/api/admin/permissions', { token: adminToken });
  assert.equal(listed.status, 200, JSON.stringify(listed.body));
  assert.deepEqual(
    listed.body.permissions.map((entry: any) => entry.key).sort(),
    [
      'audit.read',
      'insights.read',
      'records.export',
      'records.read',
      'roles.manage',
      'sheets.enter',
      'sheets.open',
      'sheets.sign',
      'sheets.void',
      'templates.manage',
      'users.manage',
    ],
  );

  // Each field carries the wording the API uses and the roles that grant it.
  const recordsRead = listed.body.permissions.find((entry: any) => entry.key === 'records.read');
  assert.ok(recordsRead.label.length > 0);
  assert.ok(recordsRead.group.length > 0);
  assert.ok(recordsRead.roles.includes('quality'));

  // A permission is a field of a role, not a resource of its own.
  const added = await api('/api/admin/permissions', {
    method: 'POST',
    token: adminToken,
    body: JSON.stringify({ label: 'Approve rework', description: 'Not a route' }),
  });
  assert.equal(added.status, 404, JSON.stringify(added.body));
  for (const method of ['PATCH', 'DELETE']) {
    const refused = await api('/api/admin/permissions/records.read', {
      method,
      token: adminToken,
      ...(method === 'PATCH' ? { body: JSON.stringify({ label: 'Anything' }) } : {}),
    });
    assert.equal(refused.status, 404, `${method} ${JSON.stringify(refused.body)}`);
  }

  // Nor can a role name a key the catalogue does not hold.
  const invented = await api('/api/admin/roles', {
    method: 'POST',
    token: adminToken,
    body: JSON.stringify({ label: 'Ghost role', permissions: ['records.destroy'] }),
  });
  assert.equal(invented.status, 400, JSON.stringify(invented.body));

  // Reviewing roles is not managing them.
  assert.equal((await api('/api/admin/permissions', { token: supervisorToken })).status, 403);
});

test('an assignment to a role that does not exist is refused', async () => {
  const operatorId = await userIdByBadge('OP-900');
  const ghost = await api(`/api/admin/users/${operatorId}`, {
    method: 'PATCH',
    token: adminToken,
    body: JSON.stringify({ roles: ['ghost_role'] }),
  });
  assert.equal(ghost.status, 400, JSON.stringify(ghost.body));
  const roster = await api('/api/admin/users', { token: adminToken });
  const operator = roster.body.users.find((user: any) => user.id === operatorId);
  assert.deepEqual(operator.roles, ['operator']);
});

test('the records list filters by opener, sign-off, rejects and date, and pages honestly', async () => {
  // One more sheet so there is something to page through.
  const opened = await api('/api/sessions', {
    method: 'POST',
    token: operatorToken,
    body: JSON.stringify({ sessionDate: TODAY, shift: 'day', wheelsetSize: 'R' }),
  });
  assert.equal(opened.status, 201, JSON.stringify(opened.body));

  const all = await api('/api/sessions', { token: adminToken });
  assert.equal(all.status, 200, JSON.stringify(all.body));
  assert.ok(all.body.total >= 2, `expected at least two sheets, got ${all.body.total}`);
  assert.equal(all.body.limit, 50);
  assert.equal(all.body.offset, 0);

  const operatorId = await userIdByBadge('OP-900');
  const mine = await api(`/api/sessions?openedBy=${operatorId}`, { token: adminToken });
  assert.ok(mine.body.total >= 1);
  assert.ok(mine.body.sessions.every((row: any) => row.opened_by === operatorId));
  assert.ok(mine.body.sessions.every((row: any) => row.opened_by_name === 'Test Operator'));

  // "Rejected" is a property of the axles, so the two answers partition the list.
  const withRejects = await api('/api/sessions?rejects=yes', { token: adminToken });
  const withoutRejects = await api('/api/sessions?rejects=no', { token: adminToken });
  assert.ok(withRejects.body.sessions.every((row: any) => row.reject_count > 0));
  assert.ok(withoutRejects.body.sessions.every((row: any) => row.reject_count === 0));
  assert.equal(withRejects.body.total + withoutRejects.body.total, all.body.total);

  const signed = await api('/api/sessions?status=signed', { token: adminToken });
  assert.ok(signed.body.sessions.every((row: any) => row.status === 'signed'));

  const today = await api(`/api/sessions?from=${TODAY}&to=${TODAY}`, { token: adminToken });
  assert.ok(
    today.body.sessions.every((row: any) => String(row.session_date).slice(0, 10) === TODAY),
  );

  // Paging reports the total for the filter, not the size of the page.
  const firstPage = await api('/api/sessions?limit=1&offset=0', { token: adminToken });
  assert.equal(firstPage.body.sessions.length, 1);
  assert.equal(firstPage.body.total, all.body.total);
  assert.equal(firstPage.body.limit, 1);
  const secondPage = await api('/api/sessions?limit=1&offset=1', { token: adminToken });
  assert.notEqual(secondPage.body.sessions[0].id, firstPage.body.sessions[0].id);
  assert.equal(secondPage.body.offset, 1);

  for (const bad of ['status=bogus', 'rejects=maybe', 'from=yesterday', 'openedBy=nope']) {
    assert.equal((await api(`/api/sessions?${bad}`, { token: adminToken })).status, 400, bad);
  }

  const openers = await api('/api/sessions/openers', { token: adminToken });
  assert.equal(openers.status, 200, JSON.stringify(openers.body));
  assert.ok(openers.body.openers.some((row: any) => row.id === operatorId));
});

test('the records list keeps offset paging exact inside a page', async () => {
  const all = await api('/api/sessions?limit=200&offset=0', { token: adminToken });
  assert.equal(all.status, 200, JSON.stringify(all.body));
  assert.ok(all.body.total >= 3, `need at least three sheets, got ${all.body.total}`);
  const allIds = all.body.sessions.map((row: any) => row.id);

  for (const [offset, limit] of [[1, 2], [2, 2], [3, 2]] as const) {
    const page = await api(`/api/sessions?limit=${limit}&offset=${offset}`, { token: adminToken });
    assert.equal(page.status, 200, JSON.stringify(page.body));
    assert.equal(page.body.offset, offset);
    assert.equal(page.body.limit, limit);
    assert.equal(page.body.total, all.body.total);
    assert.deepEqual(
      page.body.sessions.map((row: any) => row.id),
      allIds.slice(offset, offset + limit),
      `offset ${offset} limit ${limit}`,
    );
  }
});
