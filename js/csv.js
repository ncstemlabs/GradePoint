// CSV export for GradePoint. Pure string building; the browser download lives in app.js.

import {
  BONUS_TYPES,
  TYPE_LABELS,
  formatDecimal,
  formatGPA,
  formatPoints,
  scaleSummary,
  weightingSummary,
} from './gpa.js';

export function csvEscape(value) {
  const text = value == null ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function gpaText(value) {
  return Number.isFinite(value) ? formatGPA(value) : '';
}

function rawOrFormatted(value, formatted) {
  const raw = typeof value === 'string' ? value.trim() : '';
  return formatted !== '' ? formatted : raw;
}

/**
 * Build a CSV with four parts: summary, bonuses, courses, and grade scale.
 * Courses that are not counted are kept in the file with a note that says why.
 */
export function buildCsv(state, result, generatedAt = new Date()) {
  const rows = [];
  const add = (...fields) => rows.push(fields.map(csvEscape).join(','));

  add('GradePoint GPA Export');
  add('Generated', generatedAt.toISOString());
  add('');
  add('Summary');
  add('Unweighted GPA', gpaText(result.unweightedGPA));
  add('Unweighted scale', Number.isFinite(result.unweightedCap) ? formatGPA(result.unweightedCap) : '');
  add('Weighted GPA', gpaText(result.weightedGPA));
  add('Weighted scale', Number.isFinite(result.weightedGPA) && Number.isFinite(result.weightedCap) ? formatGPA(result.weightedCap) : '');
  add('Courses counted', result.count);
  add('Courses not counted', result.excludedCount);
  add('Total credits', formatDecimal(result.totalCredits));
  add('GPA scale', scaleSummary(result.scale, result.maxGPA));
  add('Maximum GPA', Number.isFinite(result.maxGPA) ? formatDecimal(result.maxGPA) : '');
  add('Weighting', weightingSummary(result.weighting));
  add('');
  add('Course bonuses');
  add('Course type', 'Bonus points');
  add('Regular', '0');
  for (const type of BONUS_TYPES) {
    const bonus = result.bonuses[type];
    add(TYPE_LABELS[type], bonus.valid ? formatDecimal(bonus.value) : 'Invalid (using 0)');
  }
  add('');
  add('Courses');
  add(
    'Course',
    'Grade',
    'Numeric score',
    'Course type',
    'Bonus points',
    'Grade points',
    'Weighted points',
    'Credits',
    'Custom weight',
    'GPA weight',
    'Counted',
    'Note',
  );
  for (const c of result.courses) {
    const raw = c.course || {};
    const creditsText = rawOrFormatted(raw.credits, Number.isFinite(c.credits) ? formatDecimal(c.credits) : '');
    // The custom weight only matters in custom weighting mode.
    const weightText = result.weighting === 'custom'
      ? rawOrFormatted(raw.weight, c.valid && Number.isFinite(c.gpaWeight) ? formatDecimal(c.gpaWeight) : '')
      : '';
    add(
      c.name || 'Untitled course',
      c.gradeLabel || '',
      c.mode === 'numeric' ? c.gradeKey : '',
      TYPE_LABELS[c.type] || c.type,
      formatDecimal(c.bonus),
      Number.isFinite(c.points) ? formatPoints(c.points) : '',
      c.valid && Number.isFinite(c.weightedPoints) ? formatPoints(c.weightedPoints) : '',
      creditsText,
      weightText,
      c.valid && Number.isFinite(c.gpaWeight) ? formatDecimal(c.gpaWeight) : '',
      c.valid ? 'Yes' : 'No',
      c.valid ? '' : c.messages.join('; '),
    );
  }
  add('');
  add('Grade scale');
  add('Grade', 'Minimum score', 'GPA points');
  for (const row of result.mapping.rows) {
    const label = row.labelTrim || row.label || '';
    const minText = row.minTrim === '' ? '' : Number.isFinite(row.minValue) ? formatDecimal(row.minValue) : row.minTrim;
    const pointsText = row.pointsOk ? formatDecimal(row.pointsValue) : row.pointsTrim;
    add(label, minText, pointsText);
  }

  return `${rows.join('\r\n')}\r\n`;
}

export function csvFilename(generatedAt = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `gradepoint-gpa-${generatedAt.getFullYear()}-${pad(generatedAt.getMonth() + 1)}-${pad(generatedAt.getDate())}.csv`;
}
