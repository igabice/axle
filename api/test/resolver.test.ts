import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { nextSlot, resolveDue } from '../src/templates/resolver.ts';
import type { TemplateDefinition } from '../src/templates/types.ts';

const def = JSON.parse(
  await readFile(new URL('../src/templates/qaf-7.1-a31.template.json', import.meta.url), 'utf8'),
) as TemplateDefinition;

test('the first axle of a group is a full check', () => {
  const due = resolveDue(def, {
    column: 1,
    position: 1,
    startup: false,
    isFirstUnit: true,
    wheelsetSize: 'R',
  });
  assert.equal(due.role, 'full_check');
  assert.equal(due.verdictOnly, false);
  assert.equal(due.characteristics.length, 11);
});

test('positions 2 to 10 are followers with a single verdict', () => {
  const due = resolveDue(def, {
    column: 1,
    position: 4,
    startup: false,
    isFirstUnit: false,
    wheelsetSize: 'R',
  });
  assert.equal(due.role, 'follower');
  assert.equal(due.verdictOnly, true);
  // The verso records serial + ACC/REJ, but the 100% checks still apply.
  assert.deepEqual(
    due.characteristics.map((c) => c.no),
    [1, 3, 4, 10],
  );
  assert.ok(due.characteristics.every((c) => c.measures.length === 0));
});

test('a start-up check forces a full check at any position', () => {
  const due = resolveDue(def, {
    column: 1,
    position: 6,
    startup: true,
    isFirstUnit: true,
    wheelsetSize: 'OS',
  });
  assert.equal(due.role, 'full_check');
  assert.match(due.notes.join(' '), /start-up/i);
});

test('wheel seat limits follow the wheelset size, not the sheet', () => {
  const wheelSeat = (wheelsetSize: 'R' | 'OS') => {
    const due = resolveDue(def, { column: 1, position: 1, startup: false, isFirstUnit: true, wheelsetSize });
    const characteristic = due.characteristics.find((c) => c.no === 7)!;
    return characteristic.measures.find((m) => m.measureId === 'wheel_seat_dia')!;
  };
  assert.deepEqual([wheelSeat('R').lsl, wheelSeat('R').usl], [8.735, 8.765]);
  assert.deepEqual([wheelSeat('OS').lsl, wheelSeat('OS').usl], [8.86, 8.89]);
});

test('a max-only measure keeps its one-sided limit', () => {
  const due = resolveDue(def, { column: 1, position: 1, startup: false, isFirstUnit: true, wheelsetSize: 'R' });
  const roundness = due.characteristics
    .find((c) => c.no === 7)!
    .measures.find((m) => m.measureId === 'wheel_seat_roundness')!;
  assert.equal(roundness.lsl, null);
  assert.equal(roundness.usl, 0.015);
});

test('the sheet fills three groups of ten and then refuses', () => {
  assert.deepEqual(nextSlot(0), { column: 1, position: 1, full: false });
  assert.deepEqual(nextSlot(9), { column: 1, position: 10, full: false });
  assert.deepEqual(nextSlot(10), { column: 2, position: 1, full: false });
  assert.deepEqual(nextSlot(29), { column: 3, position: 10, full: false });
  assert.equal(nextSlot(30).full, true);
});
