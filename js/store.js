// Browser persistence: load, save, and repair GradePoint state.

import {
  BONUS_TYPES,
  DEFAULT_BONUSES,
  FOCUS_OPTIONS,
  GRADE_MODES,
  LIMITS,
  SCALES,
  TYPE_ORDER,
  WEIGHTINGS,
  createDefaultMapping,
  createDefaultSettings,
  createDefaultState,
  createExampleCourses,
  makeId,
} from './gpa.js';

export const STORAGE_KEY = 'gradepoint.state.v1';

function asString(value, fallback = '') {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return fallback;
}

function normalizeMapping(raw) {
  if (!Array.isArray(raw)) return createDefaultMapping();
  const rows = [];
  const seenIds = new Set();
  for (const item of raw.slice(0, LIMITS.mappingRowsMax)) {
    if (!item || typeof item !== 'object') continue;
    let id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!id || seenIds.has(id)) id = makeId('grade', [...seenIds]);
    seenIds.add(id);
    rows.push({
      id,
      label: asString(item.label),
      min: asString(item.min),
      points: asString(item.points),
    });
  }
  // A stored list that became empty because of junk data falls back to defaults.
  if (raw.length > 0 && rows.length === 0) return createDefaultMapping();
  return rows;
}

function normalizeCourses(raw) {
  if (!Array.isArray(raw)) return createExampleCourses();
  const courses = [];
  const seenIds = new Set();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    let id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!id || seenIds.has(id)) id = makeId('course', [...seenIds]);
    seenIds.add(id);
    courses.push({
      id,
      name: asString(item.name),
      type: TYPE_ORDER.includes(item.type) ? item.type : 'regular',
      gradeMode: GRADE_MODES.includes(item.gradeMode) ? item.gradeMode : 'letter',
      letterId: asString(item.letterId),
      numeric: asString(item.numeric),
      credits: asString(item.credits, '1'),
      weight: asString(item.weight, '1'),
    });
  }
  return courses;
}

function normalizeSettings(raw) {
  const defaults = createDefaultSettings();
  if (!raw || typeof raw !== 'object') return defaults;
  const bonusesRaw = raw.bonuses && typeof raw.bonuses === 'object' ? raw.bonuses : {};
  const bonuses = {};
  for (const type of BONUS_TYPES) bonuses[type] = asString(bonusesRaw[type], DEFAULT_BONUSES[type]);

  const scale = SCALES.includes(raw.scale) ? raw.scale : defaults.scale;
  let maxGPA = asString(raw.maxGPA, defaults.maxGPA);
  if (scale === '4.0') maxGPA = '4';
  if (scale === '5.0') maxGPA = '5';

  return {
    scale,
    maxGPA,
    weighting: WEIGHTINGS.includes(raw.weighting) ? raw.weighting : defaults.weighting,
    focus: FOCUS_OPTIONS.includes(raw.focus) ? raw.focus : defaults.focus,
    bonuses,
    mapping: normalizeMapping(raw.mapping),
  };
}

/** Turn unknown stored data into a complete, safe state object. */
export function normalizeState(raw) {
  if (!raw || typeof raw !== 'object') return createDefaultState();
  return {
    version: 1,
    settings: normalizeSettings(raw.settings),
    courses: normalizeCourses(raw.courses),
    ui: { settingsOpen: Boolean(raw.ui && raw.ui.settingsOpen) },
  };
}

/**
 * Read state from a Storage object (or null).
 * Never throws. Corrupt data falls back to defaults.
 */
export function readStoredState(storage) {
  let text = null;
  try {
    if (!storage) return { state: createDefaultState(), available: false, restored: false };
    text = storage.getItem(STORAGE_KEY);
  } catch {
    return { state: createDefaultState(), available: false, restored: false };
  }
  if (!text) return { state: createDefaultState(), available: true, restored: false };
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object') throw new Error('Invalid stored state');
    return { state: normalizeState(parsed), available: true, restored: true };
  } catch {
    return { state: createDefaultState(), available: true, restored: false, corrupt: true };
  }
}

/** Write state. Returns false when storage is blocked or full. */
export function writeState(state, storage) {
  try {
    if (!storage) return false;
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
