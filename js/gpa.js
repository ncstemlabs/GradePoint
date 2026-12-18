// Pure GPA logic for GradePoint. No DOM or storage code lives here.

export const TYPE_ORDER = ['regular', 'honors', 'ap', 'ib', 'custom'];
export const TYPE_LABELS = {
  regular: 'Regular',
  honors: 'Honors',
  ap: 'AP',
  ib: 'IB',
  custom: 'Custom',
};
export const BONUS_TYPES = ['honors', 'ap', 'ib', 'custom'];
export const SCALES = ['4.0', '5.0', 'custom'];
export const WEIGHTINGS = ['credits', 'equal', 'custom'];
export const FOCUS_OPTIONS = ['unweighted', 'weighted'];
export const GRADE_MODES = ['letter', 'numeric'];

export const LIMITS = {
  creditsMax: 1000,
  weightMax: 1000,
  pointsMax: 1000,
  bonusMax: 1000,
  maxGPAMax: 1000,
  numericMax: 100,
  minPercentMax: 100,
  mappingRowsMax: 50,
  nameMax: 80,
  labelMax: 16,
};

export const DEFAULT_SCALE = '5.0';
export const DEFAULT_MAX_GPA = '5';
export const DEFAULT_WEIGHTING = 'credits';
export const DEFAULT_FOCUS = 'unweighted';
export const DEFAULT_BONUSES = Object.freeze({
  honors: '0.5',
  ap: '1',
  ib: '1',
  custom: '0.5',
});

export const STANDARD_MAPPING = Object.freeze([
  { id: 'a+', label: 'A+', min: '97', points: '4.0' },
  { id: 'a', label: 'A', min: '93', points: '4.0' },
  { id: 'a-', label: 'A-', min: '90', points: '3.7' },
  { id: 'b+', label: 'B+', min: '87', points: '3.3' },
  { id: 'b', label: 'B', min: '83', points: '3.0' },
  { id: 'b-', label: 'B-', min: '80', points: '2.7' },
  { id: 'c+', label: 'C+', min: '77', points: '2.3' },
  { id: 'c', label: 'C', min: '73', points: '2.0' },
  { id: 'c-', label: 'C-', min: '70', points: '1.7' },
  { id: 'd+', label: 'D+', min: '67', points: '1.3' },
  { id: 'd', label: 'D', min: '63', points: '1.0' },
  { id: 'd-', label: 'D-', min: '60', points: '0.7' },
  { id: 'f', label: 'F', min: '0', points: '0.0' },
]);

export const SIMPLE_MAPPING = Object.freeze([
  { id: 'a', label: 'A', min: '90', points: '4.0' },
  { id: 'b', label: 'B', min: '80', points: '3.0' },
  { id: 'c', label: 'C', min: '70', points: '2.0' },
  { id: 'd', label: 'D', min: '60', points: '1.0' },
  { id: 'f', label: 'F', min: '0', points: '0.0' },
]);

export const MAPPING_PRESETS = Object.freeze({
  standard: { name: 'Standard', rows: STANDARD_MAPPING },
  simple: { name: 'Simple', rows: SIMPLE_MAPPING },
});

let idCounter = 0;

/** Make an id that does not collide with any id in `existing`. */
export function makeId(prefix, existing = []) {
  const taken = new Set(existing);
  let id = '';
  do {
    idCounter += 1;
    id = `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
  } while (taken.has(id));
  return id;
}

export function createDefaultMapping() {
  return STANDARD_MAPPING.map((row) => ({ ...row }));
}

export function createPresetMapping(key) {
  const preset = MAPPING_PRESETS[key] || MAPPING_PRESETS.standard;
  return preset.rows.map((row) => ({ ...row }));
}

export function createDefaultSettings() {
  return {
    scale: DEFAULT_SCALE,
    maxGPA: DEFAULT_MAX_GPA,
    weighting: DEFAULT_WEIGHTING,
    focus: DEFAULT_FOCUS,
    bonuses: { ...DEFAULT_BONUSES },
    mapping: createDefaultMapping(),
  };
}

export function createExampleCourses() {
  return [
    { id: 'course-1', name: 'English Literature', type: 'regular', gradeMode: 'letter', letterId: 'a', numeric: '', credits: '4', weight: '1' },
    { id: 'course-2', name: 'AP Calculus AB', type: 'ap', gradeMode: 'letter', letterId: 'a-', numeric: '', credits: '4', weight: '1' },
    { id: 'course-3', name: 'Physics', type: 'honors', gradeMode: 'letter', letterId: 'b+', numeric: '', credits: '4', weight: '1' },
    { id: 'course-4', name: 'World History', type: 'regular', gradeMode: 'letter', letterId: 'a-', numeric: '', credits: '3', weight: '1' },
    { id: 'course-5', name: 'Spanish', type: 'regular', gradeMode: 'letter', letterId: 'b+', numeric: '', credits: '3', weight: '1' },
  ];
}

export function createDefaultState() {
  return {
    version: 1,
    settings: createDefaultSettings(),
    courses: createExampleCourses(),
    ui: { settingsOpen: false },
  };
}

/** A blank course row. Credits and grade mode follow the existing list. */
export function createCourse(existingCourses = []) {
  const ids = existingCourses.map((c) => c.id);
  const creditCounts = new Map();
  for (const course of existingCourses) {
    const parsed = parseNumber(course.credits);
    if (parsed.valid && parsed.value > 0 && parsed.value <= LIMITS.creditsMax) {
      const key = String(roundTo(parsed.value, 4));
      creditCounts.set(key, (creditCounts.get(key) || 0) + 1);
    }
  }
  let credits = '1';
  let best = 0;
  for (const [key, count] of creditCounts) {
    if (count > best) {
      best = count;
      credits = key;
    }
  }
  let gradeMode = 'letter';
  for (let i = existingCourses.length - 1; i >= 0; i -= 1) {
    if (GRADE_MODES.includes(existingCourses[i].gradeMode)) {
      gradeMode = existingCourses[i].gradeMode;
      break;
    }
  }
  return {
    id: makeId('course', ids),
    name: 'New course',
    type: 'regular',
    gradeMode,
    letterId: '',
    numeric: '',
    credits,
    weight: '1',
  };
}

export function createMappingRow(existingRows = []) {
  return {
    id: makeId('grade', existingRows.map((r) => r.id)),
    label: '',
    min: '',
    points: '',
  };
}

const NUMBER_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

/**
 * Parse a decimal input string. Returns { empty, valid, value }.
 * Accepts plain decimals only, so "12abc" never becomes a number.
 */
export function parseNumber(raw) {
  if (typeof raw === 'number') {
    return Number.isFinite(raw)
      ? { empty: false, valid: true, value: raw }
      : { empty: false, valid: false, value: NaN };
  }
  if (typeof raw !== 'string') return { empty: true, valid: false, value: NaN };
  const text = raw.trim();
  if (text === '') return { empty: true, valid: false, value: NaN };
  if (!NUMBER_PATTERN.test(text)) return { empty: false, valid: false, value: NaN };
  const value = Number(text);
  if (!Number.isFinite(value)) return { empty: false, valid: false, value: NaN };
  return { empty: false, valid: true, value };
}

/** Round half-up after cleaning tiny binary float noise. */
export function roundTo(value, decimals) {
  if (!Number.isFinite(value)) return NaN;
  const factor = 10 ** decimals;
  return Math.round(Number((value * factor).toPrecision(12))) / factor;
}

/** GPA display value: always two decimals, or an em dash when not available. */
export function formatGPA(value) {
  if (!Number.isFinite(value)) return '—';
  const rounded = roundTo(value, 2);
  return (Object.is(rounded, -0) ? 0 : rounded).toFixed(2);
}

/** General decimal formatting: up to `maxDecimals` places, no trailing zeros. */
export function formatDecimal(value, maxDecimals = 4) {
  if (!Number.isFinite(value)) return '—';
  const rounded = roundTo(value, maxDecimals);
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

/** Grade point formatting: keeps at least one decimal (4 -> "4.0"). */
export function formatPoints(value) {
  if (!Number.isFinite(value)) return '—';
  const rounded = roundTo(value, 4);
  const text = String(Object.is(rounded, -0) ? 0 : rounded);
  return text.includes('.') || text.includes('e') ? text : `${text}.0`;
}

export function scaleSummary(scale, maxGPA) {
  if (scale === '4.0') return '4.0 scale';
  if (scale === '5.0') return '5.0 weighted scale';
  return Number.isFinite(maxGPA) ? `Custom scale (max ${formatDecimal(maxGPA)})` : 'Custom scale';
}

export function weightingSummary(weighting) {
  if (weighting === 'equal') return 'Equal weighting';
  if (weighting === 'custom') return 'Custom weights';
  return 'Course credits';
}

/**
 * Validate every row of the grade scale.
 * A row can be usable for letter grades, numeric grades, both, or neither.
 */
export function validateMapping(mapping) {
  const list = Array.isArray(mapping) ? mapping : [];

  const base = list.map((row, index) => {
    const safe = row && typeof row === 'object' ? row : {};
    const label = typeof safe.label === 'string' ? safe.label : '';
    const minRaw = typeof safe.min === 'string' ? safe.min : '';
    const pointsRaw = typeof safe.points === 'string' ? safe.points : '';
    const labelTrim = label.trim();
    const minTrim = minRaw.trim();
    const pointsTrim = pointsRaw.trim();
    const minParsed = minTrim === '' ? { empty: true, valid: false, value: NaN } : parseNumber(minTrim);
    const pointsParsed = parseNumber(pointsTrim);
    return {
      id: typeof safe.id === 'string' ? safe.id : '',
      index,
      label,
      labelTrim,
      minRaw,
      minTrim,
      minParsed,
      minValue: minParsed.valid ? minParsed.value : NaN,
      pointsRaw,
      pointsTrim,
      pointsParsed,
      pointsValue: pointsParsed.valid ? pointsParsed.value : NaN,
    };
  });

  const labelCounts = new Map();
  const minCounts = new Map();
  for (const row of base) {
    if (row.labelTrim) {
      const key = row.labelTrim.toLowerCase();
      labelCounts.set(key, (labelCounts.get(key) || 0) + 1);
    }
    if (row.minTrim !== '' && row.minParsed.valid) {
      const key = String(row.minValue);
      minCounts.set(key, (minCounts.get(key) || 0) + 1);
    }
  }

  let issueCount = 0;
  const rows = base.map((row) => {
    let labelError = '';
    let minError = '';
    let pointsError = '';

    if (!row.labelTrim) {
      labelError = 'Enter a label.';
    } else if (row.labelTrim.length > LIMITS.labelMax) {
      labelError = `Use ${LIMITS.labelMax} characters or fewer.`;
    } else if (labelCounts.get(row.labelTrim.toLowerCase()) > 1) {
      labelError = 'Already used.';
    }

    if (row.minTrim !== '') {
      if (!row.minParsed.valid) minError = 'Enter a number.';
      else if (row.minValue < 0 || row.minValue > LIMITS.minPercentMax) minError = 'Use 0 to 100.';
      else if (minCounts.get(String(row.minValue)) > 1) minError = 'Already used.';
    }

    if (row.pointsParsed.empty) pointsError = 'Required.';
    else if (!row.pointsParsed.valid) pointsError = 'Enter a number.';
    else if (row.pointsValue < 0 || row.pointsValue > LIMITS.pointsMax) pointsError = 'Use 0 to 1000.';

    if (labelError) issueCount += 1;
    if (minError) issueCount += 1;
    if (pointsError) issueCount += 1;

    const labelOk = !labelError;
    const minOk = row.minTrim === '' || !minError;
    const pointsOk = !pointsError;
    // One rule for every use: a row must be fully valid to award points.
    const valid = labelOk && minOk && pointsOk;

    return {
      ...row,
      labelError,
      minError,
      pointsError,
      labelOk,
      minOk,
      pointsOk,
      valid,
      usableForLetters: valid,
      usableForNumeric: valid && row.minTrim !== '',
    };
  });

  // Numeric bands, highest minimum first. Every row that names a numeric
  // minimum claims that score range, even if the row has an error. A broken or
  // duplicated band resolves to no grade, so a score never falls through to a
  // lower, unrelated band.
  const candidates = rows
    .filter((row) => row.minTrim !== '' && row.minParsed.valid && row.minValue >= 0 && row.minValue <= LIMITS.minPercentMax)
    .sort((a, b) => b.minValue - a.minValue || a.index - b.index);
  const bands = [];
  for (const row of candidates) {
    const last = bands[bands.length - 1];
    if (last && last.minValue === row.minValue) {
      last.row = null;
    } else {
      bands.push({ minValue: row.minValue, row: row.valid ? row : null });
    }
  }

  return { rows, bands, issueCount };
}

/** Pick the grade band for a numeric score (0 to 100). */
export function findNumericBand(bands, score) {
  for (const band of bands) {
    if (band.minValue <= score) return band.row;
  }
  return null;
}

/** Bonus points for one course type. Invalid bonuses fall back to 0. */
export function bonusForType(type, bonuses) {
  if (type === 'regular') return { value: 0, valid: true, error: '' };
  const raw = bonuses && typeof bonuses === 'object' ? bonuses[type] : '';
  const parsed = parseNumber(raw);
  if (parsed.empty) return { value: 0, valid: false, error: 'Enter a bonus.' };
  if (!parsed.valid) return { value: 0, valid: false, error: 'Enter a number.' };
  if (parsed.value < 0 || parsed.value > LIMITS.bonusMax) {
    return { value: 0, valid: false, error: `Use 0 to ${LIMITS.bonusMax}.` };
  }
  return { value: parsed.value, valid: true, error: '' };
}

/** Detect which built-in mapping preset the current grade scale matches. */
export function detectPreset(mapping) {
  if (!Array.isArray(mapping)) return 'custom';
  for (const [key, preset] of Object.entries(MAPPING_PRESETS)) {
    if (mappingMatchesPreset(mapping, preset.rows)) return key;
  }
  return 'custom';
}

function mappingMatchesPreset(mapping, presetRows) {
  if (mapping.length !== presetRows.length) return false;
  for (let i = 0; i < presetRows.length; i += 1) {
    const row = mapping[i];
    const preset = presetRows[i];
    if (!row || typeof row !== 'object') return false;
    const label = typeof row.label === 'string' ? row.label.trim() : '';
    if (label !== preset.label) return false;
    const minRaw = typeof row.min === 'string' ? row.min.trim() : '';
    if (minRaw === '') {
      if (preset.min !== '') return false;
    } else {
      const minParsed = parseNumber(minRaw);
      if (!minParsed.valid || minParsed.value !== Number(preset.min)) return false;
    }
    const pointsParsed = parseNumber(typeof row.points === 'string' ? row.points : '');
    if (!pointsParsed.valid || pointsParsed.value !== Number(preset.points)) return false;
  }
  return true;
}

/** Evaluate one course against the current scale, bonuses, and weighting. */
export function evaluateCourse(course, context) {
  const safe = course && typeof course === 'object' ? course : {};
  const mode = safe.gradeMode === 'numeric' ? 'numeric' : 'letter';
  const type = TYPE_ORDER.includes(safe.type) ? safe.type : 'regular';
  const rawName = typeof safe.name === 'string' ? safe.name : '';
  const name = rawName.trim();
  const nameError = name ? '' : 'Course name is required.';

  let gradeError = '';
  let gradeHint = '';
  let points = NaN;
  let gradeLabel = '';
  let gradeKey = '';

  if (mode === 'numeric') {
    const raw = typeof safe.numeric === 'string' ? safe.numeric : '';
    const parsed = parseNumber(raw);
    gradeKey = raw.trim();
    if (parsed.empty) {
      gradeHint = 'Add a grade to count this course.';
    } else if (!parsed.valid) {
      gradeError = 'Enter a number from 0 to 100.';
    } else if (parsed.value < 0 || parsed.value > LIMITS.numericMax) {
      gradeError = 'Grade must be between 0 and 100.';
    } else {
      const band = findNumericBand(context.bands, parsed.value);
      if (!band) {
        gradeError = 'No grade band matches this score. Check Settings.';
      } else {
        points = band.pointsValue;
        gradeLabel = band.labelTrim;
      }
    }
  } else {
    const row = context.rowsById.get(safe.letterId);
    if (typeof safe.letterId !== 'string' || safe.letterId === '') {
      gradeHint = 'Choose a grade to count this course.';
    } else if (!row) {
      gradeError = 'This grade is not in your scale. Pick another.';
    } else if (!row.usableForLetters) {
      gradeError = 'This grade has an error in Settings.';
    } else {
      points = row.pointsValue;
      gradeLabel = row.labelTrim;
      gradeKey = row.labelTrim;
    }
  }

  const creditsParsed = parseNumber(safe.credits);
  let creditsError = '';
  if (creditsParsed.empty) creditsError = 'Enter credits.';
  else if (!creditsParsed.valid) creditsError = 'Enter a number.';
  else if (creditsParsed.value <= 0) creditsError = 'Credits must be greater than 0.';
  else if (creditsParsed.value > LIMITS.creditsMax) creditsError = `Credits must be ${LIMITS.creditsMax} or less.`;
  const credits = creditsError ? NaN : creditsParsed.value;

  let weightError = '';
  let weight = NaN;
  if (context.weighting === 'custom') {
    const weightParsed = parseNumber(safe.weight);
    if (weightParsed.empty) weightError = 'Enter a weight.';
    else if (!weightParsed.valid) weightError = 'Enter a number.';
    else if (weightParsed.value <= 0) weightError = 'Weight must be greater than 0.';
    else if (weightParsed.value > LIMITS.weightMax) weightError = `Weight must be ${LIMITS.weightMax} or less.`;
    else weight = weightParsed.value;
  }

  const bonusInfo = type === 'regular' ? { value: 0 } : context.bonuses[type];
  const bonus = bonusInfo ? bonusInfo.value : 0;

  let weightedPoints = NaN;
  if (Number.isFinite(points) && Number.isFinite(context.maxGPA)) {
    // The cap never pulls a course below its own unweighted points.
    const cap = Math.max(context.maxGPA, points);
    weightedPoints = Math.min(points + bonus, cap);
  }

  let gpaWeight = NaN;
  if (context.weighting === 'equal') gpaWeight = 1;
  else if (context.weighting === 'custom') gpaWeight = weight;
  else gpaWeight = credits;

  const messages = [];
  if (nameError) messages.push(nameError);
  if (gradeError) messages.push(gradeError);
  else if (gradeHint) messages.push(gradeHint);
  if (creditsError) messages.push(creditsError);
  if (weightError) messages.push(weightError);

  // Weighted points depend on the maximum GPA. An invalid maximum disables
  // weighted GPA only, so it never makes a course invalid for unweighted GPA.
  const valid =
    messages.length === 0 &&
    Number.isFinite(points) &&
    Number.isFinite(credits) &&
    Number.isFinite(gpaWeight) &&
    gpaWeight > 0;

  return {
    id: safe.id,
    course: safe,
    name,
    mode,
    type,
    bonus,
    valid,
    nameError,
    gradeError,
    gradeHint,
    creditsError,
    weightError,
    gradeKey,
    gradeLabel,
    points,
    weightedPoints,
    credits,
    gpaWeight: valid ? gpaWeight : NaN,
    messages,
  };
}

/** Evaluate the whole state: courses, totals, GPAs, and settings issues. */
export function evaluate(state) {
  const safeState = state && typeof state === 'object' ? state : {};
  const settings = safeState.settings && typeof safeState.settings === 'object' ? safeState.settings : {};
  const courses = Array.isArray(safeState.courses) ? safeState.courses : [];

  const mappingInfo = validateMapping(settings.mapping);
  const rowsById = new Map(mappingInfo.rows.map((row) => [row.id, row]));

  const scale = SCALES.includes(settings.scale) ? settings.scale : DEFAULT_SCALE;
  const weighting = WEIGHTINGS.includes(settings.weighting) ? settings.weighting : DEFAULT_WEIGHTING;
  const focus = FOCUS_OPTIONS.includes(settings.focus) ? settings.focus : DEFAULT_FOCUS;

  const maxParsed = parseNumber(settings.maxGPA);
  let maxGPAError = '';
  if (maxParsed.empty) maxGPAError = 'Enter a maximum GPA.';
  else if (!maxParsed.valid) maxGPAError = 'Enter a number.';
  else if (maxParsed.value <= 0 || maxParsed.value > LIMITS.maxGPAMax) {
    maxGPAError = `Use a value greater than 0 and up to ${LIMITS.maxGPAMax}.`;
  }
  const maxGPA = maxGPAError ? NaN : maxParsed.value;

  const bonuses = {};
  for (const type of BONUS_TYPES) bonuses[type] = bonusForType(type, settings.bonuses);

  // Only rows that are fully valid can award points, so broken rows never
  // change the GPA caps or the meter.
  const pointRows = mappingInfo.rows.filter((row) => row.valid);
  const maxPoints = pointRows.length ? Math.max(...pointRows.map((row) => row.pointsValue)) : NaN;
  const maxPointsForCap = Number.isFinite(maxPoints) ? Math.max(0, maxPoints) : 0;
  const unweightedCap = Number.isFinite(maxPoints) && maxPoints > 0 ? maxPoints : NaN;
  const weightedCap = Number.isFinite(maxGPA) ? Math.max(maxGPA, maxPointsForCap) : NaN;

  const context = {
    rowsById,
    bands: mappingInfo.bands,
    bonuses,
    weighting,
    maxGPA,
  };

  const courseResults = courses.map((course) => evaluateCourse(course, context));
  const counted = courseResults.filter((course) => course.valid);

  let totalWeight = 0;
  let unweightedSum = 0;
  let weightedSum = 0;
  let totalCredits = 0;
  let weightedReady = Number.isFinite(maxGPA);
  for (const course of counted) {
    totalWeight += course.gpaWeight;
    unweightedSum += course.points * course.gpaWeight;
    totalCredits += course.credits;
    if (Number.isFinite(course.weightedPoints)) weightedSum += course.weightedPoints * course.gpaWeight;
    else weightedReady = false;
  }

  const canAverage = counted.length > 0 && Number.isFinite(totalWeight) && totalWeight > 0;
  const unweightedGPA = canAverage ? finiteOrNaN(unweightedSum / totalWeight) : NaN;
  const weightedGPA = canAverage && weightedReady ? finiteOrNaN(weightedSum / totalWeight) : NaN;

  let settingsIssueCount = mappingInfo.issueCount;
  if (maxGPAError) settingsIssueCount += 1;
  for (const type of BONUS_TYPES) {
    if (!bonuses[type].valid) settingsIssueCount += 1;
  }
  const mappingEmpty = mappingInfo.rows.length === 0;
  if (mappingEmpty) settingsIssueCount += 1;

  return {
    courses: courseResults,
    counted,
    count: counted.length,
    listedCount: courseResults.length,
    excludedCount: courseResults.length - counted.length,
    totalCredits,
    unweightedGPA,
    weightedGPA,
    unweightedCap,
    weightedCap,
    maxGPA,
    maxGPAError,
    bonuses,
    mapping: mappingInfo,
    mappingEmpty,
    scale,
    weighting,
    focus,
    settingsIssueCount,
  };
}

function finiteOrNaN(value) {
  return Number.isFinite(value) ? value : NaN;
}
