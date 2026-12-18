import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BONUS_TYPES,
  createCourse,
  createDefaultMapping,
  createDefaultState,
  createMappingRow,
  createPresetMapping,
  detectPreset,
  evaluate,
  formatDecimal,
  formatGPA,
  formatPoints,
  parseNumber,
  roundTo,
  validateMapping,
} from '../js/gpa.js';

function stateWith(mutator) {
  const state = createDefaultState();
  mutator(state);
  return state;
}

function course(overrides = {}) {
  return {
    id: 'x1',
    name: 'Test Course',
    type: 'regular',
    gradeMode: 'letter',
    letterId: 'a',
    numeric: '',
    credits: '1',
    weight: '1',
    ...overrides,
  };
}

test('default example state calculates the expected GPAs', () => {
  const result = evaluate(createDefaultState());
  assert.equal(formatGPA(result.unweightedGPA), '3.61');
  assert.equal(formatGPA(result.weightedGPA), '3.94');
  assert.equal(result.count, 5);
  assert.equal(result.listedCount, 5);
  assert.equal(result.excludedCount, 0);
  assert.equal(result.totalCredits, 18);
  assert.equal(formatGPA(result.unweightedCap), '4.00');
  assert.equal(formatGPA(result.weightedCap), '5.00');
  assert.equal(result.settingsIssueCount, 0);
  // Exact values: 65 / 18 and 71 / 18.
  assert.ok(Math.abs(result.unweightedGPA - 65 / 18) < 1e-12);
  assert.ok(Math.abs(result.weightedGPA - 71 / 18) < 1e-12);
});

test('equal weighting ignores credits but still totals them', () => {
  const result = evaluate(stateWith((s) => { s.settings.weighting = 'equal'; }));
  assert.equal(formatGPA(result.unweightedGPA), '3.60');
  assert.equal(formatGPA(result.weightedGPA), '3.90');
  assert.equal(result.totalCredits, 18);
});

test('custom weights use the weight field', () => {
  const result = evaluate(stateWith((s) => {
    s.settings.weighting = 'custom';
    s.courses.forEach((c, i) => { c.weight = i === 0 ? '2' : '1'; });
  }));
  assert.equal(formatGPA(result.unweightedGPA), '3.67');
  assert.equal(formatGPA(result.weightedGPA), '3.92');
  assert.equal(result.totalCredits, 18);
});

test('custom weights ignore an invalid weight field when not in custom mode', () => {
  const result = evaluate(stateWith((s) => {
    s.courses[0].weight = 'abc';
  }));
  assert.equal(result.count, 5);
  assert.equal(formatGPA(result.unweightedGPA), '3.61');
});

test('zero courses gives no GPA and no NaN text', () => {
  const result = evaluate(stateWith((s) => { s.courses = []; }));
  assert.ok(Number.isNaN(result.unweightedGPA));
  assert.ok(Number.isNaN(result.weightedGPA));
  assert.equal(result.count, 0);
  assert.equal(result.totalCredits, 0);
  assert.equal(formatGPA(result.unweightedGPA), '—');
  assert.equal(formatGPA(result.weightedGPA), '—');
});

test('invalid course fields are excluded and explained', () => {
  const cases = [
    [{ name: '   ' }, 'nameError'],
    [{ credits: '0' }, 'creditsError'],
    [{ credits: '-2' }, 'creditsError'],
    [{ credits: 'abc' }, 'creditsError'],
    [{ credits: '' }, 'creditsError'],
    [{ credits: '1000.1' }, 'creditsError'],
    [{ numeric: '101', gradeMode: 'numeric' }, 'gradeError'],
    [{ numeric: '-1', gradeMode: 'numeric' }, 'gradeError'],
    [{ numeric: 'abc', gradeMode: 'numeric' }, 'gradeError'],
    [{ numeric: '1e2', gradeMode: 'numeric' }, 'gradeError'],
    [{ letterId: 'missing' }, 'gradeError'],
  ];
  for (const [overrides, key] of cases) {
    const state = stateWith((s) => { s.courses = [course(overrides)]; });
    const result = evaluate(state);
    assert.equal(result.count, 0, `expected ${JSON.stringify(overrides)} to be excluded`);
    assert.ok(result.courses[0][key], `expected ${key} for ${JSON.stringify(overrides)}`);
    assert.ok(Number.isNaN(result.unweightedGPA));
    assert.equal(result.totalCredits, 0);
  }
});

test('missing grades are hints, not errors, and are excluded', () => {
  for (const overrides of [{ letterId: '' }, { gradeMode: 'numeric', numeric: '' }]) {
    const result = evaluate(stateWith((s) => { s.courses = [course(overrides)]; }));
    assert.equal(result.count, 0);
    assert.equal(result.courses[0].gradeError, '');
    assert.ok(result.courses[0].gradeHint.length > 0);
  }
});

test('only valid courses count toward GPA, course count, and credits', () => {
  const result = evaluate(stateWith((s) => {
    s.settings.weighting = 'equal';
    s.courses = [
      course({ id: 'a1', letterId: 'a', credits: '3' }),
      course({ id: 'a2', letterId: 'b', credits: '4' }),
      course({ id: 'a3', name: '', letterId: 'a', credits: '3' }),
      course({ id: 'a4', credits: '0', letterId: 'a' }),
      course({ id: 'a5', letterId: '' }),
    ];
  }));
  assert.equal(result.count, 2);
  assert.equal(result.excludedCount, 3);
  assert.equal(formatGPA(result.unweightedGPA), '3.50');
  assert.equal(result.totalCredits, 7);
});

test('numeric grades map to grade bands, including decimals', () => {
  const state = stateWith((s) => {
    s.settings.mapping = [
      { id: 'a', label: 'A', min: '90', points: '4.0' },
      { id: 'b', label: 'B', min: '80', points: '3.0' },
      { id: 'c', label: 'C', min: '0', points: '2.0' },
    ];
    s.courses = [
      course({ id: 'n1', gradeMode: 'numeric', numeric: '90' }),
      course({ id: 'n2', gradeMode: 'numeric', numeric: '100' }),
      course({ id: 'n3', gradeMode: 'numeric', numeric: '89.5' }),
      course({ id: 'n4', gradeMode: 'numeric', numeric: '0' }),
      course({ id: 'n5', gradeMode: 'numeric', numeric: '79.75' }),
    ];
  });
  const result = evaluate(state);
  assert.equal(result.count, 5);
  assert.deepEqual(result.courses.map((c) => c.points), [4, 4, 3, 2, 2]);
  assert.deepEqual(result.courses.map((c) => c.gradeLabel), ['A', 'A', 'B', 'C', 'C']);
  assert.equal(formatGPA(result.unweightedGPA), '3.00');
});

test('a numeric score with no matching band is invalid', () => {
  const result = evaluate(stateWith((s) => {
    s.settings.mapping = [
      { id: 'a', label: 'A', min: '90', points: '4' },
      { id: 'b', label: 'B', min: '80', points: '3' },
    ];
    s.courses = [course({ gradeMode: 'numeric', numeric: '75' })];
  }));
  assert.equal(result.count, 0);
  assert.match(result.courses[0].gradeError, /No grade band/);
});

test('decimal grade points and custom mappings are supported', () => {
  const result = evaluate(stateWith((s) => {
    s.settings.mapping = [
      { id: 'hd', label: 'HD', min: '85', points: '4.25' },
      { id: 'd', label: 'D', min: '75', points: '3.85' },
      { id: 'p', label: 'P', min: '50', points: '2.5' },
      { id: 'n', label: 'N', min: '0', points: '0' },
    ];
    s.courses = [
      course({ id: 'd1', letterId: 'hd' }),
      course({ id: 'd2', letterId: 'd' }),
    ];
  }));
  assert.equal(result.settingsIssueCount, 0);
  assert.equal(formatGPA(result.unweightedGPA), '4.05');
  assert.equal(formatGPA(result.weightedGPA), '4.05');
});

test('4.0 scale caps weighted points at 4.0', () => {
  const result = evaluate(stateWith((s) => {
    s.settings.scale = '4.0';
    s.settings.maxGPA = '4';
    s.courses = [course({ gradeMode: 'letter', letterId: 'a-', type: 'ap' })];
  }));
  assert.equal(formatGPA(result.unweightedGPA), '3.70');
  assert.equal(formatGPA(result.weightedGPA), '4.00');
  assert.equal(formatGPA(result.weightedCap), '4.00');
});

test('weighted points are never lower than unweighted points', () => {
  const result = evaluate(stateWith((s) => {
    s.settings.scale = 'custom';
    s.settings.maxGPA = '4';
    s.settings.mapping = [
      { id: 'a+', label: 'A+', min: '97', points: '4.3' },
      { id: 'f', label: 'F', min: '0', points: '0' },
    ];
    s.courses = [course({ letterId: 'a+', type: 'ap' })];
  }));
  assert.equal(formatGPA(result.unweightedGPA), '4.30');
  assert.equal(formatGPA(result.weightedGPA), '4.30');
  assert.equal(result.courses[0].weightedPoints, 4.3);
  assert.equal(formatGPA(result.weightedCap), '4.30');
});

test('custom scale maximum and bonuses shape the weighted GPA', () => {
  const result = evaluate(stateWith((s) => {
    s.settings.scale = 'custom';
    s.settings.maxGPA = '4.5';
    s.settings.bonuses.ap = '1.5';
    s.courses = [course({ letterId: 'b', type: 'ap' })];
  }));
  assert.equal(formatGPA(result.unweightedGPA), '3.00');
  assert.equal(formatGPA(result.weightedGPA), '4.50'); // 3.0 + 1.5, capped at 4.5
  assert.equal(formatGPA(result.weightedCap), '4.50');
});

test('invalid bonuses count as 0 and raise a settings issue', () => {
  for (const bad of ['', 'abc', '-1', '1001']) {
    const state = stateWith((s) => {
      s.settings.weighting = 'equal';
      s.settings.bonuses.ap = bad;
      s.courses = [course({ letterId: 'a', type: 'ap' })];
    });
    const result = evaluate(state);
    assert.equal(result.bonuses.ap.valid, false);
    assert.equal(result.bonuses.ap.value, 0);
    assert.ok(result.settingsIssueCount >= 1);
    assert.equal(formatGPA(result.weightedGPA), '4.00');
    for (const type of BONUS_TYPES) {
      if (type !== 'ap') assert.equal(result.bonuses[type].valid, true);
    }
  }
});

test('invalid maximum GPA disables weighted GPA but keeps unweighted GPA', () => {
  for (const bad of ['', 'abc', '0', '-5', '1001']) {
    const result = evaluate(stateWith((s) => {
      s.settings.weighting = 'equal';
      s.settings.scale = 'custom';
      s.settings.maxGPA = bad;
      s.courses = [course({ letterId: 'a' }), course({ id: 'x2', letterId: 'b' })];
    }));
    assert.ok(result.maxGPAError.length > 0, `expected error for ${JSON.stringify(bad)}`);
    assert.ok(Number.isNaN(result.weightedGPA));
    assert.equal(formatGPA(result.unweightedGPA), '3.50');
    assert.ok(result.settingsIssueCount >= 1);
  }
});

test('duplicate labels and minimums are flagged and excluded from their lookups', () => {
  const state = stateWith((s) => {
    s.settings.mapping = [
      { id: 'a1', label: 'A', min: '90', points: '4' },
      { id: 'a2', label: 'A', min: '90', points: '3.8' },
      { id: 'b', label: 'B', min: '80', points: '3' },
      { id: 'c', label: 'C', min: '0', points: '2' },
    ];
    s.courses = [
      course({ id: 'c1', letterId: 'a1' }),
      course({ id: 'c2', letterId: 'b' }),
      course({ id: 'c3', gradeMode: 'numeric', numeric: '92' }),
      course({ id: 'c4', gradeMode: 'numeric', numeric: '85' }),
    ];
  });
  const result = evaluate(state);
  const info = validateMapping(state.settings.mapping);
  assert.equal(info.rows[0].labelError, 'Already used.');
  assert.equal(info.rows[1].labelError, 'Already used.');
  assert.equal(info.rows[0].minError, 'Already used.');
  assert.equal(info.rows[1].minError, 'Already used.');
  assert.equal(info.rows[2].labelError, '');
  assert.equal(info.rows[2].minError, '');
  assert.equal(result.courses[0].valid, false); // letter row has duplicate label
  assert.equal(result.courses[1].valid, true); // B is fine
  assert.equal(result.courses[2].valid, false); // 92 is claimed by the duplicated A band and does not fall to B
  assert.match(result.courses[2].gradeError, /No grade band/);
  assert.equal(result.courses[3].valid, true); // 85 maps to B
  assert.equal(result.count, 2);
  assert.equal(formatGPA(result.unweightedGPA), '3.00');
});

test('invalid mapping rows do not break the calculation', () => {
  const state = stateWith((s) => {
    s.settings.mapping = [
      { id: 'a', label: 'A', min: '90', points: '4' },
      { id: 'bad', label: 'E', min: 'abc', points: 'xyz' },
      { id: 'c', label: '', min: '0', points: '2' },
    ];
    s.courses = [
      course({ id: 'c1', letterId: 'bad' }),
      course({ id: 'c2', letterId: 'a' }),
      course({ id: 'c3', gradeMode: 'numeric', numeric: '95' }),
    ];
  });
  const result = evaluate(state);
  assert.equal(result.courses[0].valid, false);
  assert.match(result.courses[0].gradeError, /Settings/);
  assert.equal(result.courses[1].valid, true);
  assert.equal(result.courses[2].valid, true);
  assert.equal(formatGPA(result.unweightedGPA), '4.00');
  assert.ok(result.settingsIssueCount >= 3);
});

test('empty mapping is handled without crashing', () => {
  const result = evaluate(stateWith((s) => {
    s.settings.mapping = [];
    s.courses = [course()];
  }));
  assert.equal(result.mappingEmpty, true);
  assert.equal(result.count, 0);
  assert.ok(Number.isNaN(result.unweightedGPA));
  assert.ok(Number.isNaN(result.weightedGPA));
  assert.ok(result.settingsIssueCount >= 1);
});

test('a broken grade row never awards points and still claims its numeric range', () => {
  const result = evaluate(stateWith((s) => {
    s.settings.mapping.push({ id: 'broken-label', label: '', min: '95', points: '4.5' });
    s.courses = [
      course({ id: 'b1', gradeMode: 'numeric', numeric: '96' }),
      course({ id: 'b2', gradeMode: 'numeric', numeric: '94' }),
    ];
  }));
  assert.equal(result.courses[0].valid, false);
  assert.match(result.courses[0].gradeError, /No grade band/);
  assert.equal(result.courses[1].valid, true);
  assert.equal(result.courses[1].points, 4.0);
  assert.equal(result.count, 1);
  assert.equal(formatGPA(result.unweightedGPA), '4.00');
  assert.equal(formatGPA(result.unweightedCap), '4.00');
  assert.equal(formatGPA(result.weightedCap), '5.00');
  assert.ok(result.settingsIssueCount >= 1);
});

test('a broken row with a minimum but invalid points blocks that numeric range', () => {
  const result = evaluate(stateWith((s) => {
    s.settings.mapping.push({ id: 'broken-points', label: 'X', min: '98', points: '' });
    s.courses = [
      course({ id: 'p1', gradeMode: 'numeric', numeric: '99' }),
      course({ id: 'p2', gradeMode: 'numeric', numeric: '96' }),
    ];
  }));
  assert.equal(result.courses[0].valid, false);
  assert.match(result.courses[0].gradeError, /No grade band/);
  assert.equal(result.courses[1].valid, true);
  assert.equal(result.courses[1].points, 4.0);
});

test('points-only rows with a missing label do not change the caps', () => {
  const base = evaluate(createDefaultState());
  const result = evaluate(stateWith((s) => {
    s.settings.mapping.push({ id: 'blank-label', label: '', min: '', points: '8' });
  }));
  assert.equal(formatGPA(result.unweightedGPA), formatGPA(base.unweightedGPA));
  assert.equal(formatGPA(result.weightedGPA), formatGPA(base.weightedGPA));
  assert.equal(formatGPA(result.unweightedCap), '4.00');
  assert.equal(formatGPA(result.weightedCap), '5.00');
  assert.equal(result.settingsIssueCount, 1);
  assert.equal(result.count, 5);
});

test('a duplicate minimum disables those rows for letter grades too', () => {
  const result = evaluate(stateWith((s) => {
    s.settings.mapping = [
      { id: 'a', label: 'A', min: '90', points: '4' },
      { id: 'b', label: 'B', min: '90', points: '3' },
      { id: 'c', label: 'C', min: '0', points: '2' },
    ];
    s.courses = [
      course({ id: 'd1', letterId: 'a' }),
      course({ id: 'd2', letterId: 'b' }),
      course({ id: 'd3', letterId: 'c' }),
      course({ id: 'd4', gradeMode: 'numeric', numeric: '95' }),
    ];
  }));
  assert.equal(result.courses[0].valid, false);
  assert.match(result.courses[0].gradeError, /Settings/);
  assert.equal(result.courses[1].valid, false);
  assert.equal(result.courses[2].valid, true);
  assert.equal(result.courses[2].points, 2);
  assert.equal(result.courses[3].valid, false); // 95 is claimed by the duplicated 90 band
  assert.equal(result.count, 1);
  assert.equal(formatGPA(result.unweightedCap), '2.00');
});

test('preset detection matches standard, simple, and custom scales', () => {
  const state = createDefaultState();
  assert.equal(detectPreset(state.settings.mapping), 'standard');
  assert.equal(detectPreset(createPresetMapping('simple')), 'simple');
  const edited = state.settings.mapping.map((r) => ({ ...r }));
  edited[1].points = '4.3';
  assert.equal(detectPreset(edited), 'custom');
  assert.equal(detectPreset([...state.settings.mapping, { id: 'z', label: 'Z', min: '', points: '1' }]), 'custom');
});

test('decimal credits and tie rounding are exact', () => {
  const decimal = evaluate(stateWith((s) => {
    s.courses = [
      course({ id: 'd1', letterId: 'a', credits: '0.5' }),
      course({ id: 'd2', letterId: 'b', credits: '1.5' }),
    ];
  }));
  assert.equal(formatGPA(decimal.unweightedGPA), '3.25');
  assert.equal(decimal.totalCredits, 2);
  assert.equal(formatDecimal(decimal.totalCredits), '2');

  const tie = evaluate(stateWith((s) => {
    s.settings.weighting = 'equal';
    s.settings.mapping = [
      { id: 'high', label: 'H', min: '', points: '3.7' },
      { id: 'low', label: 'L', min: '', points: '3.47' },
    ];
    s.courses = [
      course({ id: 't1', letterId: 'high', type: 'regular' }),
      course({ id: 't2', letterId: 'low', type: 'regular' }),
    ];
  }));
  assert.equal(formatGPA(tie.unweightedGPA), '3.59'); // 3.585 rounds half up
});

test('formatting helpers handle rounding and non-finite values', () => {
  assert.equal(formatGPA(3.585), '3.59');
  assert.equal(formatGPA(4), '4.00');
  assert.equal(formatGPA(NaN), '—');
  assert.equal(formatGPA(Infinity), '—');
  assert.equal(formatDecimal(0.1 + 0.2), '0.3');
  assert.equal(formatDecimal(17.5), '17.5');
  assert.equal(formatDecimal(NaN), '—');
  assert.equal(formatPoints(4), '4.0');
  assert.equal(formatPoints(3.75), '3.75');
  assert.equal(roundTo(1.005, 2), 1.01);
});

test('parseNumber accepts only plain decimals', () => {
  assert.deepEqual(parseNumber(' 93.5 '), { empty: false, valid: true, value: 93.5 });
  assert.equal(parseNumber('.5').value, 0.5);
  assert.equal(parseNumber('5.').value, 5);
  assert.equal(parseNumber('').empty, true);
  for (const bad of ['abc', '12abc', '1e3', 'NaN', 'Infinity', '--1', '1,5', '5 5']) {
    assert.equal(parseNumber(bad).valid, false, `expected ${bad} to be invalid`);
  }
});

test('weighted GPA is never below unweighted GPA across configurations', () => {
  const configs = [
    { scale: '4.0', maxGPA: '4', weighting: 'credits' },
    { scale: '5.0', maxGPA: '5', weighting: 'credits' },
    { scale: '5.0', maxGPA: '5', weighting: 'equal' },
    { scale: 'custom', maxGPA: '4.2', weighting: 'custom' },
    { scale: 'custom', maxGPA: '6', weighting: 'credits' },
  ];
  const grades = ['a+', 'a', 'a-', 'b+', 'b', 'b-', 'c', 'd', 'f'];
  for (const config of configs) {
    for (let i = 0; i < grades.length - 1; i += 1) {
      const result = evaluate(stateWith((s) => {
        Object.assign(s.settings, config);
        s.courses = [
          course({ id: 'p1', letterId: grades[i], type: 'ap', credits: '3', weight: '2' }),
          course({ id: 'p2', letterId: grades[i + 1], type: 'honors', credits: '4', weight: '0.5' }),
          course({ id: 'p3', letterId: 'b', type: 'custom', credits: '2.5', weight: '1' }),
        ];
      }));
      assert.ok(Number.isFinite(result.unweightedGPA));
      assert.ok(Number.isFinite(result.weightedGPA));
      assert.ok(result.weightedGPA >= result.unweightedGPA - 1e-12);
    }
  }
});

test('createCourse follows existing courses and creates unique ids', () => {
  const defaults = createDefaultState();
  const next = createCourse(defaults.courses);
  assert.equal(next.credits, '4');
  assert.equal(next.gradeMode, 'letter');
  assert.equal(next.name, 'New course');
  assert.equal(next.type, 'regular');
  assert.equal(next.weight, '1');
  assert.ok(!defaults.courses.some((c) => c.id === next.id));

  const numeric = createCourse([course({ id: 'n', gradeMode: 'numeric', credits: '3.5' })]);
  assert.equal(numeric.gradeMode, 'numeric');
  assert.equal(numeric.credits, '3.5');

  const empty = createCourse([]);
  assert.equal(empty.credits, '1');
  assert.equal(empty.gradeMode, 'letter');
});

test('createMappingRow and createDefaultMapping return fresh copies', () => {
  const a = createDefaultMapping();
  const b = createDefaultMapping();
  a[0].points = '9';
  assert.equal(b[0].points, '4.0');
  const row = createMappingRow(a);
  assert.equal(row.label, '');
  assert.ok(!a.some((r) => r.id === row.id));
});

test('malformed state objects never throw', () => {
  for (const bad of [null, undefined, {}, { settings: null, courses: null }, { settings: {}, courses: [null, 5] }]) {
    const result = evaluate(bad);
    assert.equal(result.count, 0);
    assert.ok(Number.isNaN(result.unweightedGPA));
    assert.ok(Number.isNaN(result.weightedGPA));
  }
});
