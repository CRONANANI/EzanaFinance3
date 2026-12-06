/**
 * Sample content for Grades (/org-team-hub/grades).
 *
 * Served ONLY to master admin and demo accounts who are council members, by
 * GET /api/org/grades/sample, so the page can be reviewed and presented from
 * a council with few grades. Real councils never receive it, and the page
 * labels it "Sample content" while it shows. Nothing here is read from or
 * written to the database: while it shows, entering or changing a grade is
 * applied on the page by `applySampleAction` (the same checks the route
 * applies) and is gone on reload.
 *
 * The council is the same sample council every rebuilt Team Hub page shows
 * (the nine people of the Trading Desk bundle, same ids and roles; the
 * analysts are the current analyst class, the portfolio managers last
 * year's). Graders are executives only: an invented faculty advisor, Hana
 * Girma, and the viewer when the viewer is an executive (otherwise the
 * council's vice president, Rahel Mensah). Names are invented.
 *
 * Grades are sensitive. A viewer who is not an executive receives ONLY their
 * own sample grades, in the member shape (`memberGradeView`): no roster, no
 * cohort list and nobody else's entry, exactly what the live route sends.
 *
 * Pure: no React, no fetch, no server imports. Every row carries is_demo.
 */
import { memberGradeView } from './org-grades-model.js';
import { DEMO_MEMBERS, DEMO_PEOPLE } from './org-demo/people.js';

const DAY = 86400000;
const id = (prefix, n) => `sample-${prefix}-${String(n).padStart(3, '0')}`;
const userOf = (n) => id('user', n);

/* Everyone in the demonstration council who receives grades: the student
   members (analysts and portfolio managers), not the executive bench
   (src/lib/org-demo/people.js). Same numbers, so the ids match every page. */
const PEOPLE = Object.fromEntries(
  DEMO_MEMBERS.filter((p) => p.role !== 'executive').map((p) => [
    p.key,
    { n: p.n, name: p.name, role: p.role },
  ]),
);

/* Grades for the analysts added in December 2026, so the gradebook has the
   size of a real council: [key, [pitch, research note, coverage,
   participation] scores (null = not graded yet), feedback given]. Two new
   joiners (Leah Okonkwo and Mateo Ruiz) have nothing on file yet. */
const BENCH_GRADES = [
  ['mehta', [86, 84, null, 88], true],
  ['tanabe', [null, 90, 87, 91], true],
  ['adeyemi', [82, null, 85, 84], false],
  ['romero', [93, 91, 90, 92], true],
  ['fischer', [89, 94, null, 86], true],
  ['qureshi', [null, 81, null, 87], false],
  ['petrov', [78, null, 80, null], false],
  ['nwosu', [88, 86, 89, 90], true],
  ['gordon', [84, 87, 83, null], true],
];
const KINDS = ['pitch', 'research_note', 'coverage', 'participation'];
const letterOf = (x) =>
  x >= 93 ? 'A' : x >= 90 ? 'A-' : x >= 87 ? 'B+' : x >= 83 ? 'B' : x >= 80 ? 'B-' : 'C+';
const NOTE = {
  pitch: 'Thesis is clear; tighten the valuation range.',
  research_note: 'Well sourced and easy to follow.',
  coverage: 'Coverage is current; add one more comparable.',
  participation: 'Prepared and engaged in committee.',
};
function benchRows() {
  const rows = [];
  BENCH_GRADES.forEach(([who, scores, feedback], i) => {
    scores.forEach((score, k) => {
      if (score == null) return;
      const kind = KINDS[k];
      rows.push([
        who,
        kind,
        score,
        100,
        letterOf(score),
        (i + k) % 2 ? 'exec' : 'adv',
        20 + i * 3 + k,
        null,
        feedback ? NOTE[kind] : '',
        kind === 'pitch' ? PITCH_RUBRIC : null,
      ]);
    });
  });
  return rows;
}

/* Both graders are members of the demonstration council
   (src/lib/org-demo/people.js), with the same ids the roster gives them. */
const ADVISOR = { user_id: userOf(DEMO_PEOPLE.girma.n), name: DEMO_PEOPLE.girma.name };
const PRESIDENT = { user_id: userOf(DEMO_PEOPLE.mensah.n), name: DEMO_PEOPLE.mensah.name };

const PITCH_RUBRIC = [
  { name: 'Thesis clarity', points: 18, max: 20 },
  { name: 'Evidence', points: 18, max: 20 },
  { name: 'Valuation', points: 19, max: 20 },
  { name: 'Risk framing', points: 18, max: 20 },
  { name: 'Delivery', points: 18, max: 20 },
];

/*
 * One entry per grade: [who, kind, score, max, letter, grader, days ago
 * entered, days ago last changed (null when never changed), feedback,
 * rubric]. `adv` is the faculty advisor, `exec` the second executive.
 */
const GRADES = [
  [
    'tesfaye',
    'pitch',
    91,
    100,
    'A-',
    'adv',
    2,
    null,
    'Clear thesis and setup. Strong support and thoughtful risks.',
    PITCH_RUBRIC,
  ],
  [
    'tesfaye',
    'overall',
    89,
    100,
    'A-',
    'adv',
    2,
    null,
    'Consistent work across pitches, notes and coverage this term.',
    null,
  ],
  [
    'tesfaye',
    'research_note',
    88,
    100,
    'B+',
    'exec',
    9,
    null,
    'Well sourced. The margin bridge could be shown step by step.',
    null,
  ],
  [
    'tesfaye',
    'coverage',
    88,
    100,
    'B+',
    'exec',
    13,
    null,
    'Solid coverage. Comparables were well chosen.',
    null,
  ],
  [
    'tesfaye',
    'participation',
    90,
    100,
    'A-',
    'adv',
    16,
    null,
    'Active and thoughtful in committee discussion.',
    null,
  ],
  [
    'tesfaye',
    'coverage',
    87,
    100,
    'B+',
    'adv',
    19,
    null,
    'Balanced analysis of both sides of the debate.',
    null,
  ],
  [
    'bekele',
    'research_note',
    88,
    100,
    'B+',
    'exec',
    3,
    null,
    'Solid analysis and sources.',
    [
      { name: 'Analysis', points: 34, max: 40 },
      { name: 'Clarity', points: 26, max: 30 },
      { name: 'Sourcing', points: 28, max: 30 },
    ],
  ],
  [
    'bekele',
    'pitch',
    84,
    100,
    'B',
    'adv',
    20,
    6,
    'Good thesis. The bear case needs numbers behind it.',
    null,
  ],
  [
    'haile',
    'coverage',
    84,
    100,
    'B',
    'adv',
    4,
    null,
    'Thoughtful coverage of the sector, with a clear catalyst list.',
    null,
  ],
  [
    'okoye',
    'participation',
    95,
    100,
    'A',
    'exec',
    5,
    null,
    'Consistently engaged and prepared for every vote.',
    null,
  ],
  [
    'lindqvist',
    'pitch',
    88,
    100,
    'B+',
    'adv',
    6,
    null,
    'Well structured valuation. Sizing was argued clearly.',
    [
      { name: 'Thesis clarity', points: 17, max: 20 },
      { name: 'Evidence', points: 18, max: 20 },
      { name: 'Valuation', points: 19, max: 20 },
      { name: 'Risk framing', points: 17, max: 20 },
      { name: 'Delivery', points: 17, max: 20 },
    ],
  ],
  ['lindqvist', 'research_note', 45, 50, 'A-', 'exec', 12, null, 'Concise and well argued.', null],
  [
    'rossi',
    'research_note',
    92,
    100,
    'A-',
    'exec',
    8,
    null,
    'Strong research and a clear point of view.',
    null,
  ],
  [
    'rossi',
    'coverage',
    86,
    100,
    'B',
    'adv',
    15,
    4,
    'Good initiation. Update the model after earnings.',
    null,
  ],
  ['weber', 'participation', 85, 100, 'B', 'adv', 10, null, '', null],
  ['weber', 'coverage', null, 100, null, 'adv', 11, null, '', null],
];

/* The viewer's own grades when the viewer is an analyst or portfolio manager. */
const OWN = [
  [
    'pitch',
    91,
    100,
    'A-',
    'adv',
    2,
    null,
    'Clear thesis and setup. Strong support and thoughtful risks.',
    PITCH_RUBRIC,
  ],
  [
    'overall',
    89,
    100,
    'A-',
    'adv',
    2,
    null,
    'Consistent work across pitches, notes and coverage this term.',
    null,
  ],
  [
    'research_note',
    88,
    100,
    'B+',
    'exec',
    9,
    null,
    'Well sourced. The margin bridge could be shown step by step.',
    null,
  ],
  ['coverage', 88, 100, 'B+', 'exec', 13, 5, 'Solid coverage. Comparables were well chosen.', null],
  [
    'participation',
    90,
    100,
    'A-',
    'adv',
    16,
    null,
    'Active and thoughtful in committee discussion.',
    null,
  ],
];

/**
 * @param {{ userId: string, role: string, displayName?: string, now?: number }} viewer
 */
export function buildGradesSample({ userId, role, displayName, now = Date.now() }) {
  const canGrade = role === 'executive';
  const ago = (days, hour = 15) => {
    const d = new Date(now - days * DAY);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString();
  };
  const exec = canGrade ? { user_id: userId, name: displayName || 'You' } : PRESIDENT;
  const graderOf = (k) => (k === 'adv' ? ADVISOR : exec);
  const year = new Date(now).getFullYear();
  const cohorts = [
    { id: id('cohort', 1), name: `${year} analyst class` },
    { id: id('cohort', 2), name: `${year - 1} analyst class` },
  ];
  const cohortFor = (role_) => (role_ === 'analyst' ? cohorts[0].id : cohorts[1].id);
  const viewer = { userId, canGrade, name: displayName || 'You' };

  if (!canGrade) {
    const grades = OWN.map(([kind, score, max, letter, by, days, changed, feedback, rubric], i) =>
      memberGradeView({
        id: id('grade-own', i + 1),
        work_type: kind,
        score,
        max_score: max,
        letter,
        feedback: feedback || null,
        rubric,
        grader_name: graderOf(by).name,
        created_at: ago(days),
        updated_at: ago(changed ?? days),
        is_demo: true,
      }),
    );
    return {
      viewer,
      visibility: 'visible',
      gradingHidden: false,
      grades,
      roster: [],
      cohorts: [],
      sample: true,
    };
  }

  const roster = Object.values(PEOPLE).map((p) => ({
    user_id: userOf(p.n),
    display_name: p.name,
    role: p.role,
    cohort_id: cohortFor(p.role),
    is_demo: true,
  }));
  const grades = [...GRADES, ...benchRows()].map(
    ([who, kind, score, max, letter, by, days, changed, feedback, rubric], i) => {
      const p = PEOPLE[who];
      const g = graderOf(by);
      return {
        id: id('grade', i + 1),
        student_id: userOf(p.n),
        student_name: p.name,
        cohort_id: cohortFor(p.role),
        work_type: kind,
        score,
        max_score: max,
        letter,
        feedback: feedback || null,
        rubric,
        graded_by: g.user_id,
        grader_name: g.name,
        created_at: ago(days),
        updated_at: ago(changed ?? days),
        is_demo: true,
      };
    },
  );
  return {
    viewer,
    visibility: 'visible',
    gradingHidden: false,
    grades,
    roster,
    cohorts,
    sample: true,
  };
}
