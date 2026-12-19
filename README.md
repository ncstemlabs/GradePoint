# GradePoint

A minimalist, customizable GPA calculator. Your grades. Your grading system.

GradePoint is a single-page app with no dependencies, no build step, and no backend. It stores all data in `localStorage`. The whole app (markup, styles, and script) lives in `index.html`, so it looks right and works when opened directly, served alone, or hosted on any static site. The look uses Apple's system font (SF Pro on Apple devices).

## Run

```bash
npm start        # serves the app on http://localhost:3000 (PORT to override)
npm test         # runs the logic, storage, CSV, and bundle tests with node --test
node build.js    # refreshes the inline script in index.html after editing js/
```

## Features

- **Unweighted and weighted GPA together.** The hero switch changes which GPA is in focus; both stay visible.
- **GPA scale.** Pick a 4.0 scale, a weighted 5.0 scale, or set a custom maximum. Weighted points are capped at the maximum and never drop below unweighted points.
- **Weighting.** Use course credits, equal weighting, or custom per-course weights.
- **Course types and bonuses.** Regular, Honors, AP, IB, and Custom, with editable bonus points for the advanced types.
- **Custom grade mapping.** Edit every grade label, minimum score, and GPA point value. Presets for a standard +/- scale and a simple A-F scale are included. Rows are validated: labels and minimum scores must be unique, and broken rows never enter a calculation.
- **Letter or numeric grades per course.** Numeric grades use the minimum scores from your grade scale, including decimals.
- **Unlimited courses.** Add, edit, and remove courses; the GPA updates immediately. Course deletion can be undone.
- **Validation.** Every invalid or incomplete field shows a clear message, and the course is left out of the GPA and credit totals until it is fixed.
- **Local persistence.** Settings and courses are saved in the browser on every change and restored on reload. Corrupt stored data falls back to defaults.
- **CSV export.** Exports the summary, bonuses, every course (including uncounted ones with a reason), and the full grade scale.
- **Reset and clear all.** Both ask for confirmation first.

## Project layout

```
index.html            The whole app: markup, styles, and the inlined script
js/gpa.js             Pure calculation and validation logic (source)
js/store.js           Browser storage: load, save, repair (source)
js/csv.js             CSV generation (source)
js/app.js             DOM rendering and events (source)
build.js              Inlines js/ into index.html so the page stays self-contained
server.js             Zero-dependency static server
assets/favicon.svg    Favicon
tests/                node:test suites for logic, storage, CSV, and the bundle
```
