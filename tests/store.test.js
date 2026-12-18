import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STORAGE_KEY,
  normalizeState,
  readStoredState,
  writeState,
} from '../js/store.js';
import { createDefaultState, evaluate, formatGPA } from '../js/gpa.js';

class MemoryStorage {
  constructor() {
    this.map = new Map();
    this.failWrites = false;
    this.failReads = false;
  }
  getItem(key) {
    if (this.failReads) throw new Error('blocked');
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    if (this.failWrites) throw new Error('quota');
    this.map.set(key, String(value));
  }
  removeItem(key) {
    this.map.delete(key);
  }
}

test('state persists and restores through storage', () => {
  const storage = new MemoryStorage();
  const state = createDefaultState();
  state.settings.scale = 'custom';
  state.settings.maxGPA = '4.3';
  state.settings.weighting = 'custom';
  state.settings.focus = 'weighted';
  state.settings.bonuses.ap = '1.25';
  state.settings.mapping.push({ id: 'g-1', label: 'E', min: '', points: '0.5' });
  state.courses[0].name = 'Calculus, "Honors"';
  state.courses[0].credits = '3.5';
  state.ui.settingsOpen = true;

  assert.equal(writeState(state, storage), true);
  const loaded = readStoredState(storage);
  assert.equal(loaded.available, true);
  assert.equal(loaded.restored, true);
  assert.deepEqual(loaded.state, state);
  const result = evaluate(loaded.state);
  assert.equal(result.weighting, 'custom');
  assert.equal(result.focus, 'weighted');
  assert.equal(result.maxGPA, 4.3);
  assert.equal(loaded.state.courses[0].name, 'Calculus, "Honors"');
});

test('missing storage returns defaults', () => {
  const storage = new MemoryStorage();
  const loaded = readStoredState(storage);
  assert.equal(loaded.restored, false);
  assert.equal(loaded.available, true);
  assert.deepEqual(loaded.state, createDefaultState());
});

test('corrupt JSON falls back to defaults without throwing', () => {
  const storage = new MemoryStorage();
  storage.map.set(STORAGE_KEY, '{not valid json');
  const loaded = readStoredState(storage);
  assert.equal(loaded.corrupt, true);
  assert.equal(loaded.available, true);
  assert.deepEqual(loaded.state, createDefaultState());
});

test('blocked storage is reported and writes return false', () => {
  assert.equal(readStoredState(null).available, false);
  const blockedRead = new MemoryStorage();
  blockedRead.failReads = true;
  assert.equal(readStoredState(blockedRead).available, false);
  const blockedWrite = new MemoryStorage();
  blockedWrite.failWrites = true;
  assert.equal(writeState(createDefaultState(), blockedWrite), false);
});

test('normalizeState repairs junk fields and keeps good data', () => {
  const normalized = normalizeState({
    settings: {
      scale: 'nonsense',
      maxGPA: '4.5',
      weighting: 'weird',
      focus: 'weighted',
      bonuses: { honors: 0.25, ap: null, ib: 'x', custom: undefined },
      mapping: [
        { id: 'a', label: 'A', min: 93, points: 4 },
        'junk',
        { id: 'a', label: 'B', points: 3 },
      ],
    },
    courses: [
      { id: 'c1', name: 'Math', type: 'unknown', gradeMode: 'weird', credits: 3, weight: 2 },
      null,
      { id: 'c1', name: 'Second' },
    ],
    ui: 'nope',
  });

  assert.equal(normalized.version, 1);
  assert.equal(normalized.settings.scale, '5.0');
  assert.equal(normalized.settings.maxGPA, '5'); // preset scale wins
  assert.equal(normalized.settings.weighting, 'credits');
  assert.equal(normalized.settings.focus, 'weighted');
  assert.equal(normalized.settings.bonuses.honors, '0.25');
  assert.equal(normalized.settings.bonuses.ap, '1');
  assert.equal(normalized.settings.mapping.length, 2);
  assert.notEqual(normalized.settings.mapping[0].id, normalized.settings.mapping[1].id);
  assert.equal(normalized.settings.mapping[0].label, 'A');
  assert.equal(normalized.courses.length, 2);
  assert.equal(normalized.courses[0].type, 'regular');
  assert.equal(normalized.courses[0].gradeMode, 'letter');
  assert.equal(normalized.courses[0].credits, '3');
  assert.equal(normalized.courses[0].weight, '2');
  assert.equal(normalized.courses[1].credits, '1'); // missing credits fall back to 1
  assert.notEqual(normalized.courses[0].id, normalized.courses[1].id);
  assert.equal(normalized.ui.settingsOpen, false);
});

test('normalizeState keeps an intentionally empty course list', () => {
  const normalized = normalizeState({ courses: [] });
  assert.deepEqual(normalized.courses, []);
  assert.equal(evaluate(normalized).count, 0);
});

test('normalizeState keeps preset max GPA consistent and preserves custom max', () => {
  const custom = normalizeState({ settings: { scale: 'custom', maxGPA: '4.25' } });
  assert.equal(custom.settings.scale, 'custom');
  assert.equal(custom.settings.maxGPA, '4.25');
  const four = normalizeState({ settings: { scale: '4.0', maxGPA: '9' } });
  assert.equal(four.settings.maxGPA, '4');
  const saved = normalizeState({ settings: { scale: 'custom', maxGPA: '4.25' }, courses: [] });
  const result = evaluate(saved);
  assert.equal(formatGPA(result.weightedCap), '4.25');
});

test('normalizeState handles a completely invalid payload', () => {
  assert.deepEqual(normalizeState(null), createDefaultState());
  assert.deepEqual(normalizeState('hello'), createDefaultState());
  assert.deepEqual(normalizeState([]), createDefaultState());
});
