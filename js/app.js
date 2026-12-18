// GradePoint interface: state, rendering, and events.

import {
  BONUS_TYPES,
  LIMITS,
  MAPPING_PRESETS,
  TYPE_LABELS,
  TYPE_ORDER,
  createCourse,
  createDefaultState,
  createMappingRow,
  createPresetMapping,
  detectPreset,
  evaluate,
  findNumericBand,
  formatDecimal,
  formatGPA,
  formatPoints,
  parseNumber,
  scaleSummary,
  weightingSummary,
} from './gpa.js';
import { STORAGE_KEY, normalizeState, readStoredState, writeState } from './store.js';
import { buildCsv, csvFilename } from './csv.js';

const $ = (id) => document.getElementById(id);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const ICON_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const scrollBehavior = () => (reduceMotion.matches ? 'auto' : 'smooth');

function getStorage() {
  try {
    const probe = '__gradepoint_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null;
  }
}

/* ---------- DOM references ---------- */

const storageWarning = $('storage-warning');
const focusBtns = $$('.seg-btn[data-focus]');
const gpaValueEl = $('gpa-value');
const gpaScaleEl = $('gpa-scale');
const gpaMeterFill = $('gpa-meter-fill');
const gpaCaptionEl = $('gpa-caption');
const gpaAnnouncer = $('gpa-announcer');
const statUnweighted = $('stat-unweighted');
const statUnweightedCap = $('stat-unweighted-cap');
const statWeighted = $('stat-weighted');
const statWeightedCap = $('stat-weighted-cap');
const statCourses = $('stat-courses');
const statCredits = $('stat-credits');
const heroNote = $('hero-note');
const heroNoteText = $('hero-note-text');
const heroNoteAction = $('hero-note-action');
const exportBtn = $('export-btn');
const clearBtn = $('clear-btn');
const addBtn = $('add-btn');
const emptyAddBtn = $('empty-add-btn');
const coursesCard = $('courses-card');
const courseHead = $('course-head');
const courseList = $('course-list');
const coursesEmpty = $('courses-empty');
const settingsCard = $('settings-card');
const settingsToggle = $('settings-toggle');
const settingsBody = $('settings-body');
const settingsSummary = $('settings-summary');
const settingsIssues = $('settings-issues');
const navSettings = $('nav-settings');
const navReset = $('nav-reset');
const scaleBtns = $$('.seg-btn[data-scale]');
const weightingBtns = $$('.seg-btn[data-weighting]');
const presetBtns = $$('.chip-btn[data-preset]');
const presetCustom = $('preset-custom');
const maxGpaInput = $('max-gpa');
const maxGpaError = $('max-gpa-error');
const maxGpaHint = $('max-gpa-hint');
const weightingHint = $('weighting-hint');
const bonusInputs = {};
const bonusErrors = {};
$$('input[data-bonus]').forEach((input) => {
  bonusInputs[input.dataset.bonus] = input;
});
$$('[data-bonus-error]').forEach((node) => {
  bonusErrors[node.dataset.bonusError] = node;
});
const bonusNote = $('bonus-note');
const mappingList = $('mapping-list');
const mappingEmpty = $('mapping-empty');
const addGradeBtn = $('add-grade-btn');
const confirmDialog = $('confirm-dialog');
const confirmTitle = $('confirm-title');
const confirmMessage = $('confirm-message');
const confirmCancel = $('confirm-cancel');
const confirmOk = $('confirm-ok');
const toastEl = $('toast');
const toastMsg = $('toast-msg');
const toastAction = $('toast-action');

const courseRows = new Map();
const mappingRows = new Map();
let domSeq = 0;
let lastAnnouncement = '';

/* ---------- State ---------- */

const storage = getStorage();
const loaded = readStoredState(storage);
let state = loaded.state;
let result = evaluate(state);
let storageOk = loaded.available;

/* ---------- Small helpers ---------- */

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function setValueIfChanged(input, value) {
  if (input.value !== value) input.value = value;
}

function setErrorNote(node, message) {
  if (message) {
    if (node.textContent !== message) node.textContent = message;
    node.hidden = false;
  } else {
    node.textContent = '';
    node.hidden = true;
  }
}

function setFieldNote(node, text, kind) {
  node.classList.toggle('is-error', kind === 'error');
  if (text) {
    if (node.textContent !== text) node.textContent = text;
    node.hidden = false;
  } else {
    node.textContent = '';
    node.hidden = true;
  }
}

function setInvalid(input, invalid) {
  input.setAttribute('aria-invalid', invalid ? 'true' : 'false');
}

/* ---------- Toast and confirm dialog ---------- */

let toastTimer = null;
let toastActionFn = null;

function hideToast() {
  clearTimeout(toastTimer);
  toastTimer = null;
  toastEl.classList.remove('is-visible');
  toastEl.inert = true;
  toastAction.hidden = true;
  toastActionFn = null;
}

function showToast(message, { actionLabel = '', onAction = null, duration = 7000 } = {}) {
  clearTimeout(toastTimer);
  toastMsg.textContent = message;
  toastActionFn = onAction;
  if (actionLabel && onAction) {
    toastAction.textContent = actionLabel;
    toastAction.hidden = false;
  } else {
    toastAction.hidden = true;
  }
  toastEl.inert = false;
  toastEl.classList.add('is-visible');
  toastTimer = setTimeout(hideToast, duration);
}

let pendingConfirm = null;

function openConfirm({ title, message, confirmLabel, onConfirm }) {
  confirmTitle.textContent = title;
  confirmMessage.textContent = message;
  confirmOk.textContent = confirmLabel;
  pendingConfirm = onConfirm;
  confirmDialog.returnValue = '';
  confirmDialog.showModal();
  confirmCancel.focus();
}

confirmDialog.addEventListener('close', () => {
  const callback = pendingConfirm;
  pendingConfirm = null;
  if (confirmDialog.returnValue === 'confirm' && callback) callback();
});

confirmDialog.addEventListener('click', (event) => {
  // A click on the backdrop targets the dialog element itself.
  if (event.target === confirmDialog) confirmDialog.close('cancel');
});

toastAction.addEventListener('click', () => {
  const action = toastActionFn;
  hideToast();
  if (action) action();
});

/* ---------- Hero ---------- */

function renderHero(result) {
  const focus = result.focus;
  focusBtns.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.focus === focus)));

  const weighted = focus === 'weighted';
  const value = weighted ? result.weightedGPA : result.unweightedGPA;
  const cap = weighted ? result.weightedCap : result.unweightedCap;
  const hasValue = Number.isFinite(value);
  const valueText = hasValue ? formatGPA(value) : '—';

  gpaValueEl.textContent = valueText;
  gpaValueEl.classList.toggle('is-empty', !hasValue);

  if (hasValue && Number.isFinite(cap) && cap > 0) {
    gpaScaleEl.textContent = `/ ${formatGPA(cap)}`;
    gpaScaleEl.hidden = false;
    const percent = Math.max(0, Math.min(1, value / cap)) * 100;
    gpaMeterFill.style.width = `${percent.toFixed(2)}%`;
  } else {
    gpaScaleEl.hidden = true;
    gpaMeterFill.style.width = '0%';
  }

  // Long values (for example 90.00 on a 100-point scale) use a smaller size.
  const totalChars = valueText.length + (gpaScaleEl.hidden ? 0 : gpaScaleEl.textContent.length);
  gpaValueEl.dataset.size = totalChars >= 12 ? 'long' : 'normal';

  const basis = result.weighting === 'credits'
    ? 'using course credits'
    : result.weighting === 'equal'
      ? 'with equal weighting'
      : 'using custom weights';
  let caption;
  if (result.count === 0) {
    caption = result.listedCount === 0
      ? 'Add a course to calculate your GPA.'
      : 'No courses are counted yet. Check the notes in the list below.';
  } else if (weighted && !Number.isFinite(result.maxGPA)) {
    caption = 'Weighted GPA is unavailable. Enter a valid Maximum GPA in Settings.';
  } else if (weighted) {
    caption = `Weighted GPA · bonuses applied, capped at ${formatGPA(result.weightedCap)}`;
  } else {
    caption = `Unweighted GPA · ${basis}`;
  }
  gpaCaptionEl.textContent = caption;

  // Announce the focused GPA to screen readers only when it changes.
  let announcement = '';
  if (hasValue) {
    announcement = `${weighted ? 'Weighted' : 'Unweighted'} GPA: ${formatGPA(value)}${Number.isFinite(cap) ? ` out of ${formatGPA(cap)}` : ''}.`;
  } else if (result.count === 0) {
    announcement = result.listedCount === 0 ? 'No courses yet.' : 'No courses are counted yet.';
  }
  if (announcement !== lastAnnouncement) {
    lastAnnouncement = announcement;
    gpaAnnouncer.textContent = announcement;
  }

  statUnweighted.textContent = Number.isFinite(result.unweightedGPA) ? formatGPA(result.unweightedGPA) : '—';
  statUnweightedCap.textContent = Number.isFinite(result.unweightedGPA) && Number.isFinite(result.unweightedCap)
    ? `/ ${formatGPA(result.unweightedCap)}`
    : '';
  statWeighted.textContent = Number.isFinite(result.weightedGPA) ? formatGPA(result.weightedGPA) : '—';
  statWeightedCap.textContent = Number.isFinite(result.weightedGPA) && Number.isFinite(result.weightedCap)
    ? `/ ${formatGPA(result.weightedCap)}`
    : '';
  statCourses.textContent = String(result.count);
  statCredits.textContent = formatDecimal(result.totalCredits);

  const notes = [];
  if (result.excludedCount > 0) {
    const n = result.excludedCount;
    notes.push(`${n} course${n === 1 ? ' is' : 's are'} not counted. Check the ${n === 1 ? 'note' : 'notes'} in the list.`);
  }
  if (result.count > 0 && !Number.isFinite(result.maxGPA)) {
    notes.push('Weighted GPA needs a valid Maximum GPA in Settings.');
  }
  heroNote.hidden = notes.length === 0;
  heroNoteText.textContent = notes.join(' ');
  heroNoteAction.hidden = result.excludedCount === 0;
}

/* ---------- Course rows: build and sync ---------- */

function buildTextInput(field, attrs) {
  const input = el('input', 'input');
  input.type = 'text';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.dataset.field = field;
  Object.entries(attrs).forEach(([key, value]) => {
    if (key === 'ariaLabel') input.setAttribute('aria-label', value);
    else input[key] = value;
  });
  return input;
}

function createCourseRowEl(courseId) {
  const uid = `c${(domSeq += 1)}`;
  const root = el('div', 'course-row');
  root.dataset.id = courseId;
  root.setAttribute('role', 'group');

  const nameCell = el('div', 'cell cell-name');
  const nameInput = buildTextInput('name', { placeholder: 'Course name', maxLength: LIMITS.nameMax, ariaLabel: 'Course name' });
  const nameMsg = el('p', 'field-note is-error');
  nameMsg.id = `${uid}-name-msg`;
  nameMsg.hidden = true;
  nameInput.setAttribute('aria-describedby', nameMsg.id);
  nameCell.append(nameInput, nameMsg);

  const gradeCell = el('div', 'cell cell-grade');
  const gradeLabel = el('span', 'cell-label', 'Grade');
  const gradeControl = el('div', 'grade-control');
  const modeToggle = el('button', 'mode-toggle');
  modeToggle.type = 'button';
  modeToggle.dataset.action = 'toggle-mode';
  const letterSelect = el('select', 'input select grade-letter');
  letterSelect.dataset.field = 'letter';
  letterSelect.setAttribute('aria-label', 'Letter grade');
  const numericInput = buildTextInput('numeric', { placeholder: '0–100', maxLength: 6, inputMode: 'decimal', ariaLabel: 'Numeric grade' });
  numericInput.classList.add('grade-numeric');
  const gradeMsg = el('p', 'field-note');
  gradeMsg.id = `${uid}-grade-msg`;
  letterSelect.setAttribute('aria-describedby', gradeMsg.id);
  numericInput.setAttribute('aria-describedby', gradeMsg.id);
  gradeControl.append(modeToggle, letterSelect, numericInput);
  gradeCell.append(gradeLabel, gradeControl, gradeMsg);

  const typeCell = el('div', 'cell cell-type');
  const typeLabel = el('span', 'cell-label', 'Type');
  const typeSelect = el('select', 'input select');
  typeSelect.dataset.field = 'type';
  typeSelect.setAttribute('aria-label', 'Course type');
  typeCell.append(typeLabel, typeSelect);

  const creditsCell = el('div', 'cell cell-credits');
  const creditsLabel = el('span', 'cell-label', 'Credits');
  const creditsInput = buildTextInput('credits', { placeholder: '3', maxLength: 7, inputMode: 'decimal', ariaLabel: 'Credits' });
  const creditsMsg = el('p', 'field-note is-error');
  creditsMsg.id = `${uid}-credits-msg`;
  creditsMsg.hidden = true;
  creditsInput.setAttribute('aria-describedby', creditsMsg.id);
  creditsCell.append(creditsLabel, creditsInput, creditsMsg);

  const weightCell = el('div', 'cell cell-weight');
  const weightLabel = el('span', 'cell-label', 'Weight');
  const weightInput = buildTextInput('weight', { placeholder: '1', maxLength: 7, inputMode: 'decimal', ariaLabel: 'Course weight' });
  const weightMsg = el('p', 'field-note is-error');
  weightMsg.id = `${uid}-weight-msg`;
  weightMsg.hidden = true;
  weightInput.setAttribute('aria-describedby', weightMsg.id);
  weightCell.append(weightLabel, weightInput, weightMsg);

  const removeBtn = el('button', 'icon-btn remove-btn');
  removeBtn.type = 'button';
  removeBtn.dataset.action = 'remove';
  removeBtn.title = 'Remove course';
  removeBtn.innerHTML = ICON_X;

  root.append(nameCell, gradeCell, typeCell, creditsCell, weightCell, removeBtn);

  return {
    root,
    name: nameInput,
    nameMsg,
    modeToggle,
    letter: letterSelect,
    numeric: numericInput,
    gradeMsg,
    type: typeSelect,
    credits: creditsInput,
    creditsMsg,
    weight: weightInput,
    weightMsg,
    removeBtn,
    letterSig: '',
    typeSig: '',
  };
}

function syncCourseRow(refs, course, c, index, result) {
  refs.root.dataset.mode = course.gradeMode === 'numeric' ? 'numeric' : 'letter';
  refs.root.setAttribute('aria-label', `Course ${index + 1}: ${c.name || 'Untitled course'}`);

  setValueIfChanged(refs.name, course.name);
  setErrorNote(refs.nameMsg, c.nameError);
  setInvalid(refs.name, Boolean(c.nameError));

  // Letter grade options follow the usable rows of the grade scale.
  const letterRows = result.mapping.rows.filter((row) => row.usableForLetters);
  const letterSig = `${letterRows.length === 0 ? 'none' : 'ok'}#${letterRows.map((row) => `${row.id}:${row.labelTrim}`).join('|')}`;
  if (refs.letterSig !== letterSig) {
    refs.letterSig = letterSig;
    refs.letter.replaceChildren();
    refs.letter.add(new Option(letterRows.length ? 'Select grade' : 'No grades in scale', ''));
    letterRows.forEach((row) => refs.letter.add(new Option(row.labelTrim, row.id)));
    refs.letter.disabled = letterRows.length === 0;
  }
  const hasLetter = Array.from(refs.letter.options).some((option) => option.value === course.letterId);
  const letterValue = course.letterId && hasLetter ? course.letterId : '';
  if (refs.letter.value !== letterValue) refs.letter.value = letterValue;

  // Type options show the effective bonus for each course type.
  const typeEntries = TYPE_ORDER.map((type) => {
    const bonus = type === 'regular' ? 0 : (result.bonuses[type].valid ? result.bonuses[type].value : 0);
    return { type, bonus, label: `${TYPE_LABELS[type]}${bonus > 0 ? ` +${formatDecimal(bonus)}` : ''}` };
  });
  const typeSig = typeEntries.map((entry) => `${entry.type}:${entry.label}`).join('|');
  if (refs.typeSig !== typeSig) {
    refs.typeSig = typeSig;
    refs.type.replaceChildren();
    typeEntries.forEach((entry) => refs.type.add(new Option(entry.label, entry.type)));
  }
  const typeValue = TYPE_ORDER.includes(course.type) ? course.type : 'regular';
  if (refs.type.value !== typeValue) refs.type.value = typeValue;

  setValueIfChanged(refs.numeric, course.numeric);
  setValueIfChanged(refs.credits, course.credits);
  setValueIfChanged(refs.weight, course.weight);

  const isLetter = course.gradeMode !== 'numeric';
  refs.modeToggle.textContent = isLetter ? '123' : 'A';
  const toggleLabel = isLetter ? 'Switch to numeric grade' : 'Switch to letter grade';
  refs.modeToggle.setAttribute('aria-label', toggleLabel);
  refs.modeToggle.title = toggleLabel;

  let gradeText = '';
  let gradeKind = 'ok';
  if (c.gradeError) {
    gradeText = c.gradeError;
    gradeKind = 'error';
  } else if (c.gradeHint) {
    gradeText = c.gradeHint;
    gradeKind = 'hint';
  } else if (Number.isFinite(c.points)) {
    gradeText = c.mode === 'numeric'
      ? `${c.gradeLabel} · ${formatPoints(c.points)} pts`
      : `${formatPoints(c.points)} pts`;
  }
  setFieldNote(refs.gradeMsg, gradeText, gradeKind);
  setInvalid(refs.letter, Boolean(c.gradeError) && c.mode === 'letter');
  setInvalid(refs.numeric, Boolean(c.gradeError) && c.mode === 'numeric');

  setErrorNote(refs.creditsMsg, c.creditsError);
  setInvalid(refs.credits, Boolean(c.creditsError));
  setErrorNote(refs.weightMsg, c.weightError);
  setInvalid(refs.weight, Boolean(c.weightError));

  refs.removeBtn.setAttribute('aria-label', `Remove ${c.name || 'course'}`);
}

/** Keep keyed rows in sync with a list. Existing DOM nodes are reused and reordered. */
function syncKeyedRows(container, refsById, items, createRefs, updateRefs, getRoot) {
  const seen = new Set();
  items.forEach((item, index) => {
    seen.add(item.id);
    let refs = refsById.get(item.id);
    if (!refs) {
      refs = createRefs(item);
      refsById.set(item.id, refs);
    }
    updateRefs(refs, item, index);
    const root = getRoot(refs);
    if (!container.contains(root)) container.appendChild(root);
  });

  for (const [id, refs] of Array.from(refsById)) {
    if (!seen.has(id)) {
      getRoot(refs).remove();
      refsById.delete(id);
    }
  }

  const domIds = Array.from(container.children).map((node) => node.dataset.id);
  if (domIds.length !== items.length || domIds.some((id, index) => id !== items[index].id)) {
    items.forEach((item) => container.appendChild(getRoot(refsById.get(item.id))));
  }
}

function renderCourses(result) {
  coursesCard.dataset.weighting = result.weighting;
  const list = state.courses;
  syncKeyedRows(
    courseList,
    courseRows,
    list,
    (course) => createCourseRowEl(course.id),
    (refs, course, index) => {
      const c = result.courses[index];
      if (c) syncCourseRow(refs, course, c, index, result);
    },
    (refs) => refs.root,
  );

  const empty = list.length === 0;
  coursesEmpty.hidden = !empty;
  courseList.hidden = empty;
  courseHead.hidden = empty;
  exportBtn.disabled = empty;
  clearBtn.disabled = empty;
  exportBtn.title = empty ? 'Add a course to export' : 'Download courses and GPA as a CSV file';
  clearBtn.title = empty ? 'No courses to clear' : 'Remove all courses';
}

/* ---------- Settings: build and sync ---------- */

function createMappingRowEl(rowId) {
  const uid = `m${(domSeq += 1)}`;
  const root = el('div', 'mapping-row');
  root.dataset.id = rowId;

  const defs = [
    ['label', { placeholder: 'A', maxLength: LIMITS.labelMax, ariaLabel: 'Grade label' }],
    ['min', { placeholder: '—', maxLength: 6, inputMode: 'decimal', ariaLabel: 'Minimum score' }],
    ['points', { placeholder: '4.0', maxLength: 7, inputMode: 'decimal', ariaLabel: 'GPA points' }],
  ];

  const inputs = {};
  const errors = {};
  for (const [field, attrs] of defs) {
    const cell = el('div', 'cell');
    const input = buildTextInput(field, attrs);
    const error = el('p', 'field-error');
    error.id = `${uid}-${field}-error`;
    error.dataset.error = field;
    error.hidden = true;
    input.setAttribute('aria-describedby', error.id);
    cell.append(input, error);
    inputs[field] = input;
    errors[field] = error;
    root.append(cell);
  }

  const removeBtn = el('button', 'icon-btn');
  removeBtn.type = 'button';
  removeBtn.dataset.action = 'remove-grade';
  removeBtn.title = 'Remove grade';
  removeBtn.setAttribute('aria-label', 'Remove grade');
  removeBtn.innerHTML = ICON_X;
  root.append(removeBtn);

  return { root, label: inputs.label, min: inputs.min, points: inputs.points, errors, removeBtn };
}

function syncMappingRow(refs, row, info) {
  setValueIfChanged(refs.label, row.label);
  setValueIfChanged(refs.min, row.min);
  setValueIfChanged(refs.points, row.points);

  setErrorNote(refs.errors.label, info.labelError);
  setInvalid(refs.label, Boolean(info.labelError));
  setErrorNote(refs.errors.min, info.minError);
  setInvalid(refs.min, Boolean(info.minError));
  setErrorNote(refs.errors.points, info.pointsError);
  setInvalid(refs.points, Boolean(info.pointsError));

  refs.removeBtn.setAttribute('aria-label', `Remove grade ${row.label.trim() || 'row'}`);
}

function renderMapping(result) {
  const rows = state.settings.mapping;
  const info = result.mapping;
  syncKeyedRows(
    mappingList,
    mappingRows,
    rows,
    (row) => createMappingRowEl(row.id),
    (refs, row, index) => {
      const infoRow = info.rows[index];
      if (infoRow) syncMappingRow(refs, row, infoRow);
    },
    (refs) => refs.root,
  );
  mappingEmpty.hidden = rows.length > 0;
}

function renderSettings(result) {
  const open = Boolean(state.ui.settingsOpen);
  settingsCard.classList.toggle('is-open', open);
  settingsToggle.setAttribute('aria-expanded', String(open));
  settingsBody.inert = !open;
  navSettings.setAttribute('aria-expanded', String(open));

  const gradeCount = state.settings.mapping.length;
  settingsSummary.textContent = `${scaleSummary(result.scale, result.maxGPA)} · ${weightingSummary(result.weighting)} · ${gradeCount} grade${gradeCount === 1 ? '' : 's'}`;
  settingsIssues.hidden = result.settingsIssueCount === 0;
  settingsIssues.textContent = result.settingsIssueCount ? `${result.settingsIssueCount} to fix` : '';

  scaleBtns.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.scale === state.settings.scale)));
  weightingBtns.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.weighting === state.settings.weighting)));

  setValueIfChanged(maxGpaInput, state.settings.maxGPA);
  setInvalid(maxGpaInput, Boolean(result.maxGPAError));
  setErrorNote(maxGpaError, result.maxGPAError);
  maxGpaHint.textContent = state.settings.scale === 'custom'
    ? 'Weighted points above this value are capped.'
    : 'Editing this value switches the scale to Custom.';

  weightingHint.textContent = state.settings.weighting === 'credits'
    ? 'Each course counts by its credits.'
    : state.settings.weighting === 'equal'
      ? 'Every course counts equally, whatever its credits.'
      : 'Each course counts by the Weight you enter in the list.';

  let bonusProblem = false;
  for (const type of BONUS_TYPES) {
    setValueIfChanged(bonusInputs[type], state.settings.bonuses[type]);
    const info = result.bonuses[type];
    setInvalid(bonusInputs[type], !info.valid);
    setErrorNote(bonusErrors[type], info.error);
    if (!info.valid) bonusProblem = true;
  }
  bonusNote.hidden = !bonusProblem;

  const preset = detectPreset(state.settings.mapping);
  presetBtns.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.preset === preset)));
  presetCustom.hidden = preset !== 'custom';

  renderMapping(result);
}

/* ---------- Render ---------- */

function render() {
  renderHero(result);
  renderCourses(result);
  renderSettings(result);
}

function persist() {
  if (!storage) return;
  const ok = writeState(state, storage);
  if (!ok && storageOk) {
    storageOk = false;
    storageWarning.hidden = false;
  }
}

function commit() {
  result = evaluate(state);
  persist();
  render();
}

/* ---------- Actions ---------- */

function addCourse() {
  const course = createCourse(state.courses);
  state.courses.push(course);
  commit();
  const refs = courseRows.get(course.id);
  if (!refs) return;
  refs.root.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
  refs.name.focus({ preventScroll: true });
  refs.name.select();
}

function removeCourse(courseId) {
  const index = state.courses.findIndex((c) => c.id === courseId);
  if (index === -1) return;
  const [removed] = state.courses.splice(index, 1);
  commit();
  const label = (removed.name || '').trim();
  showToast(`Removed ${label ? `“${label}”` : 'course'}.`, {
    actionLabel: 'Undo',
    onAction: () => {
      if (state.courses.some((c) => c.id === removed.id)) return;
      const at = Math.min(index, state.courses.length);
      state.courses.splice(at, 0, removed);
      commit();
    },
  });
  // Keep keyboard focus near the removed row.
  const rows = Array.from(courseList.children);
  const nextRow = rows[Math.min(index, rows.length - 1)];
  const nextRemove = nextRow ? nextRow.querySelector('.remove-btn') : null;
  if (nextRemove) nextRemove.focus();
  else addBtn.focus();
}

function toggleGradeMode(course) {
  const info = result.mapping;
  if (course.gradeMode === 'numeric') {
    const parsed = parseNumber(course.numeric);
    let letterId = '';
    if (parsed.valid && parsed.value >= 0 && parsed.value <= LIMITS.numericMax) {
      const band = findNumericBand(info.bands, parsed.value);
      if (band) letterId = band.id;
    }
    course.gradeMode = 'letter';
    course.letterId = letterId;
  } else {
    const row = info.rows.find((r) => r.id === course.letterId);
    const band = row ? info.bands.find((b) => b.row && b.row.id === row.id) : null;
    course.gradeMode = 'numeric';
    if (band) course.numeric = formatDecimal(band.row.minValue);
    else if (course.letterId) course.numeric = '';
    // With no letter chosen, any numeric value already typed is kept.
  }
  commit();
}

function chooseScale(next) {
  if (state.settings.scale === next) {
    if (next === 'custom') {
      maxGpaInput.focus();
      maxGpaInput.select();
    }
    return;
  }
  state.settings.scale = next;
  if (next === '4.0') state.settings.maxGPA = '4';
  else if (next === '5.0') state.settings.maxGPA = '5';
  commit();
  if (next === 'custom') {
    maxGpaInput.focus();
    maxGpaInput.select();
  }
}

function applyPreset(key) {
  const preset = MAPPING_PRESETS[key];
  if (!preset) return;
  if (detectPreset(state.settings.mapping) === key) return;
  const previous = state.settings.mapping.map((row) => ({ ...row }));
  state.settings.mapping = createPresetMapping(key);
  commit();
  showToast(`${preset.name} grade scale applied.`, {
    actionLabel: 'Undo',
    onAction: () => {
      state.settings.mapping = previous;
      commit();
    },
  });
}

function addGrade() {
  if (state.settings.mapping.length >= LIMITS.mappingRowsMax) {
    showToast(`You can add up to ${LIMITS.mappingRowsMax} grades.`);
    return;
  }
  const row = createMappingRow(state.settings.mapping);
  state.settings.mapping.push(row);
  commit();
  const refs = mappingRows.get(row.id);
  if (refs) {
    refs.root.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
    refs.label.focus({ preventScroll: true });
  }
}

function removeGrade(rowId) {
  const index = state.settings.mapping.findIndex((row) => row.id === rowId);
  if (index === -1) return;
  state.settings.mapping.splice(index, 1);
  commit();
  const rows = Array.from(mappingList.children);
  const nextRow = rows[Math.min(index, rows.length - 1)];
  const nextInput = nextRow ? nextRow.querySelector('input[data-field="label"]') : null;
  if (nextInput) nextInput.focus();
  else addGradeBtn.focus();
}

function reviewCourses() {
  const firstInvalid = result.courses.find((c) => !c.valid);
  if (!firstInvalid) return;
  const refs = courseRows.get(firstInvalid.id);
  if (!refs) return;
  refs.root.scrollIntoView({ block: 'center', behavior: scrollBehavior() });
  let target = null;
  if (firstInvalid.nameError) target = refs.name;
  else if (firstInvalid.gradeError || firstInvalid.gradeHint) target = firstInvalid.mode === 'numeric' ? refs.numeric : refs.letter;
  else if (firstInvalid.creditsError) target = refs.credits;
  else if (firstInvalid.weightError) target = refs.weight;
  if (target) target.focus({ preventScroll: true });
}

function openSettingsFromNav() {
  if (!state.ui.settingsOpen) {
    // Expand without animating so the page height is final before we scroll.
    settingsCard.classList.add('is-instant');
    state.ui.settingsOpen = true;
    commit();
    void settingsCard.offsetHeight;
    settingsCard.classList.remove('is-instant');
  }
  settingsCard.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
  settingsToggle.focus({ preventScroll: true });
}

function exportCsv() {
  if (state.courses.length === 0) return;
  const now = new Date();
  const csv = buildCsv(state, result, now);
  const filename = csvFilename(now);
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  showToast(`Exported ${filename}`);
}

function requestClearAll() {
  if (state.courses.length === 0) return;
  const n = state.courses.length;
  openConfirm({
    title: 'Clear all courses?',
    message: `This removes all ${n} course${n === 1 ? '' : 's'} from your list. Your grading settings stay the same. This can't be undone.`,
    confirmLabel: 'Clear all',
    onConfirm: () => {
      state.courses = [];
      commit();
      addBtn.focus();
      showToast('All courses cleared.');
    },
  });
}

function requestReset() {
  openConfirm({
    title: 'Reset GradePoint?',
    message: "This restores the default settings and replaces your courses with the example courses. This can't be undone.",
    confirmLabel: 'Reset',
    onConfirm: () => {
      hideToast();
      state = createDefaultState();
      commit();
      window.scrollTo({ top: 0, behavior: 'auto' });
      showToast('GradePoint reset to defaults.');
    },
  });
}

/* ---------- Events ---------- */

function handleCourseEdit(event) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const field = target.dataset.field;
  if (!field) return;
  const rowEl = target.closest('.course-row');
  if (!rowEl) return;
  const course = state.courses.find((item) => item.id === rowEl.dataset.id);
  if (!course) return;
  const key = field === 'letter' ? 'letterId' : field;
  if (course[key] === target.value) return;
  course[key] = target.value;
  commit();
}

function handleMappingEdit(event) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const field = target.dataset.field;
  if (!field) return;
  const rowEl = target.closest('.mapping-row');
  if (!rowEl) return;
  const row = state.settings.mapping.find((item) => item.id === rowEl.dataset.id);
  if (!row || row[field] === target.value) return;
  row[field] = target.value;
  commit();
}

courseList.addEventListener('input', handleCourseEdit);
courseList.addEventListener('change', handleCourseEdit);

courseList.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  const btn = event.target.closest('[data-action]');
  if (!btn) return;
  const rowEl = btn.closest('.course-row');
  if (!rowEl) return;
  const course = state.courses.find((item) => item.id === rowEl.dataset.id);
  if (!course) return;
  if (btn.dataset.action === 'toggle-mode') toggleGradeMode(course);
  else if (btn.dataset.action === 'remove') removeCourse(course.id);
});

mappingList.addEventListener('input', handleMappingEdit);
mappingList.addEventListener('change', handleMappingEdit);

mappingList.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  const btn = event.target.closest('[data-action="remove-grade"]');
  if (!btn) return;
  const rowEl = btn.closest('.mapping-row');
  if (rowEl) removeGrade(rowEl.dataset.id);
});

focusBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const next = btn.dataset.focus;
    if (state.settings.focus === next) return;
    state.settings.focus = next;
    commit();
  });
});

scaleBtns.forEach((btn) => {
  btn.addEventListener('click', () => chooseScale(btn.dataset.scale));
});

weightingBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const next = btn.dataset.weighting;
    if (state.settings.weighting === next) return;
    state.settings.weighting = next;
    commit();
  });
});

presetBtns.forEach((btn) => {
  btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
});

maxGpaInput.addEventListener('input', () => {
  const value = maxGpaInput.value;
  if (state.settings.maxGPA === value && state.settings.scale === 'custom') return;
  state.settings.maxGPA = value;
  if (state.settings.scale !== 'custom') state.settings.scale = 'custom';
  commit();
});

for (const type of BONUS_TYPES) {
  const input = bonusInputs[type];
  input.addEventListener('input', () => {
    if (state.settings.bonuses[type] === input.value) return;
    state.settings.bonuses[type] = input.value;
    commit();
  });
}

addGradeBtn.addEventListener('click', addGrade);
addBtn.addEventListener('click', addCourse);
emptyAddBtn.addEventListener('click', addCourse);
heroNoteAction.addEventListener('click', reviewCourses);
exportBtn.addEventListener('click', exportCsv);
clearBtn.addEventListener('click', requestClearAll);
navReset.addEventListener('click', requestReset);
navSettings.addEventListener('click', openSettingsFromNav);

settingsToggle.addEventListener('click', () => {
  state.ui.settingsOpen = !state.ui.settingsOpen;
  commit();
});

// Keep other open tabs in sync when this tab saves.
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  if (event.newValue == null) {
    state = createDefaultState();
  } else {
    try {
      state = normalizeState(JSON.parse(event.newValue));
    } catch {
      return;
    }
  }
  result = evaluate(state);
  render();
});

/* ---------- Start ---------- */

if (!storageOk) storageWarning.hidden = false;
render();
