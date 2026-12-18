import test from 'node:test';
import assert from 'node:assert/strict';

import { buildCsv, csvEscape, csvFilename } from '../js/csv.js';
import { createDefaultState, evaluate } from '../js/gpa.js';

const FIXED_DATE = new Date('2026-12-18T10:30:00.000Z');

test('CSV export contains the summary, courses, bonuses, and grade scale', () => {
  const state = createDefaultState();
  const csv = buildCsv(state, evaluate(state), FIXED_DATE);
  assert.ok(csv.includes('GradePoint GPA Export'));
  assert.ok(csv.includes('Generated,2026-12-18T10:30:00.000Z'));
  assert.ok(csv.includes('Unweighted GPA,3.61'));
  assert.ok(csv.includes('Unweighted scale,4.00'));
  assert.ok(csv.includes('Weighted GPA,3.94'));
  assert.ok(csv.includes('Weighted scale,5.00'));
  assert.ok(csv.includes('Courses counted,5'));
  assert.ok(csv.includes('Courses not counted,0'));
  assert.ok(csv.includes('Total credits,18'));
  assert.ok(csv.includes('GPA scale,5.0 weighted scale'));
  assert.ok(csv.includes('Weighting,Course credits'));
  // Custom weight stays empty outside custom weighting mode.
  assert.ok(csv.includes('English Literature,A,,Regular,0,4.0,4.0,4,,4,Yes,'));
  assert.ok(csv.includes('AP Calculus AB,A-,,AP,1,3.7,4.7,4,,4,Yes,'));
  assert.ok(csv.includes('Grade scale'));
  assert.ok(csv.includes('A+,97,4'));
  assert.ok(!/NaN|undefined/.test(csv));
  assert.ok(csv.endsWith('\r\n'));
});

test('CSV escapes commas, quotes, and newlines', () => {
  assert.equal(csvEscape('plain'), 'plain');
  assert.equal(csvEscape('a,b'), '"a,b"');
  assert.equal(csvEscape('say "hi"'), '"say ""hi"""');
  assert.equal(csvEscape('line1\nline2'), '"line1\nline2"');

  const state = createDefaultState();
  state.courses = [state.courses[0]];
  state.courses[0].name = 'Math, "Advanced"';
  const csv = buildCsv(state, evaluate(state), FIXED_DATE);
  assert.ok(csv.includes('"Math, ""Advanced""",A,,Regular'));
});

test('CSV includes invalid courses with a reason and excludes them from totals', () => {
  const state = createDefaultState();
  state.courses[0].credits = '0';
  state.courses[1].letterId = '';
  const result = evaluate(state);
  const csv = buildCsv(state, result, FIXED_DATE);
  assert.ok(csv.includes('Courses counted,3'));
  assert.ok(csv.includes('Courses not counted,2'));
  assert.ok(csv.includes('English Literature,A,,Regular,0,4.0,,0,,,No,Credits must be greater than 0.'));
  assert.ok(csv.includes('AP Calculus AB,,,AP,1,,,4,,,No,Choose a grade to count this course.'));
  assert.ok(csv.includes('Unweighted GPA,'));
  assert.ok(!/NaN|undefined/.test(csv));
});

test('CSV handles numeric grades, custom weights, zero courses, and invalid settings', () => {
  const state = createDefaultState();
  state.settings.weighting = 'custom';
  state.settings.maxGPA = '';
  state.courses = [
    {
      id: 'n1', name: 'Lab, "Physics"', type: 'honors', gradeMode: 'numeric',
      letterId: '', numeric: '94.5', credits: '2', weight: '1.5',
    },
  ];
  const csv = buildCsv(state, evaluate(state), FIXED_DATE);
  assert.ok(csv.includes('"Lab, ""Physics""",A,94.5,Honors,0.5,4.0,,2,1.5,1.5,Yes,'));
  assert.ok(csv.includes('Unweighted GPA,4.00'));
  assert.ok(csv.includes('Weighted GPA,')); // weighted GPA is unavailable without a valid maximum
  assert.ok(csv.includes('Weighting,Custom weights'));

  const emptyState = createDefaultState();
  emptyState.courses = [];
  const emptyCsv = buildCsv(emptyState, evaluate(emptyState), FIXED_DATE);
  assert.ok(emptyCsv.includes('Courses counted,0'));
  assert.ok(emptyCsv.includes('Total credits,0'));
  assert.ok(!/NaN|undefined/.test(emptyCsv));
});

test('CSV filename uses the local date', () => {
  assert.equal(csvFilename(new Date(2026, 0, 5)), 'gradepoint-gpa-2026-01-05.csv');
  assert.equal(csvFilename(new Date(2026, 11, 18)), 'gradepoint-gpa-2026-12-18.csv');
});
