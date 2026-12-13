import test from 'node:test';
import assert from 'node:assert/strict';
import { judgeReading } from '../src/templates/judge.ts';
import type { DueMeasure } from '../src/templates/resolver.ts';

const journal: DueMeasure = { measureId: 'brg_journal_dia_rough', lsl: 6.2012, usl: 6.2062, decimals: 4 };
const roundness: DueMeasure = { measureId: 'wheel_seat_roundness', lsl: null, usl: 0.015, decimals: 4 };
const taperInboard: DueMeasure = { measureId: 'taper_inboard', lsl: 0, usl: 0.002, decimals: 3 };

test('the bounds themselves pass, and anything outside fails', () => {
  assert.equal(judgeReading(journal, { value: 6.2012 }).passed, true);
  assert.equal(judgeReading(journal, { value: 6.2062 }).passed, true);
  assert.equal(judgeReading(journal, { value: 6.206 }).passed, true);
  assert.equal(judgeReading(journal, { value: 6.2063 }).passed, false);
  assert.equal(judgeReading(journal, { value: 6.2011 }).passed, false);
});

test('a max-only limit does not invent a lower bound', () => {
  assert.equal(judgeReading(roundness, { value: 0.015 }).passed, true);
  assert.equal(judgeReading(roundness, { value: 0.016 }).passed, false);
});

test('taper must not run outboard', () => {
  assert.equal(judgeReading(taperInboard, { value: 0.001 }).passed, true);
  assert.equal(judgeReading(taperInboard, { value: 0 }).passed, true);
  assert.equal(judgeReading(taperInboard, { value: -0.001 }).passed, false);
  assert.equal(judgeReading(taperInboard, { value: 0.003 }).passed, false);
});

test('attributes are judged by their recorded verdict', () => {
  const characteristic: DueMeasure = { measureId: 'gouges_axle_body', lsl: null, usl: null, decimals: 0 };
  assert.equal(judgeReading(characteristic, { textValue: 'pass' }).passed, true);
  assert.equal(judgeReading(characteristic, { textValue: 'fail' }).passed, false);
  assert.equal(judgeReading(characteristic, {}).passed, null);
});

test('the limits that judged the reading are returned for the record', () => {
  const result = judgeReading(journal, { value: 6.204 });
  assert.deepEqual(result.limits, {
    lsl: 6.2012,
    usl: 6.2062,
    unit: 'in',
    decimals: 4,
    policy: 'between',
  });
});
