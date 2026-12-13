# Tangub City Global College GWA Calculator

A clean, unit-weighted **General Weighted Average (GWA) calculator** for Tangub City Global College students. Add each subject with its units and final grade (1.00 – 5.00 scale), then press **Calculate GWA** to update your result.

Built as a small, dependency-free static web app — no build step, no server required.

## Features

- **Add / remove subjects** — build your semester subject by subject.
- **Decimal units** — supports units such as `1.5` and `2.5`, not just whole numbers.
- **Manual calculation** — results update only when you press **Calculate GWA** (the button changes to **Update GWA** when your entries have changed).
- **1.00 – 5.00 grading scale** — validates grades and flags invalid entries.
- **Standing indicator** — shows Passed, Failed, or the indicative honors band.
- **Summary panel** — GWA, total units, subject count, and quality points.
- **Automatic saving** — your entries are stored in `localStorage` on your device.
- **Keyboard friendly** — press `Enter` in the grade field to add the next subject.
- **Responsive design** - works on desktop, tablet, and mobile; on phones each subject stays on a single line (subject, units, grade) with a sticky GWA bar so your last result stays visible while you scroll.
- **Sample data** — load a sample set to try it out.

## How the GWA is computed

```text
GWA = Σ(grade × units) ÷ Σ(units)
```

Only subjects with a valid grade and a valid number of units are included. Incomplete or invalid rows are excluded and highlighted.

A GWA of **3.00 or better** is considered passing.

## Usage

Open `index.html` in any modern browser. That's it.

Optional local server:

```bash
npx serve .
```

## Project structure

```text
GWA CALCULATOR/
├── index.html
├── assets/
│   ├── app.js
│   ├── styles.css
│   ├── tcgc-logo.png
│   └── preview.png
└── README.md
```

## Notes

- Special marks such as **INC** or **DRP** are not included in the computation.
- Honor bands shown by the app are indicative; official honors also depend on the College's residency and no-grade-below rules.
- This is a student reference tool. Official academic records are issued by the Office of the Registrar.

## License

For educational use by Tangub City Global College students.
