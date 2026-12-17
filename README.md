# Tangub City Global College GWA Calculator

A clean, unit-weighted **General Weighted Average (GWA) calculator** for Tangub City Global College students. Add each subject with its units and final grade (1.00 – 5.00 in 0.10 steps), then press **Calculate GWA** to update your result.

Built as a small, dependency-free static web app — no build step, no server required.

## Features

- **Add / remove subjects** — build your semester subject by subject.
- **Decimal units** — supports units such as `1.5` and `2.5`, not just whole numbers.
- **Manual calculation** — results update only when you press **Calculate GWA** (the button changes to **Update GWA** when your entries have changed).
- **1.00 – 5.00 grading scale** — grades move in 0.10 steps only (1.00, 1.10, 1.20 … 5.00); anything else is flagged.
- **Standing indicator** — shows **Passed** (GWA of 3.00 or better) or **Failed** (above 3.00).
- **Computation panel** — pressing **Calculate GWA** builds a table of every subject (grade, units, quality points) with total units and quality points, and shows the computed GWA below it.
- **Automatic saving** — your entries are stored in `localStorage` on your device.
- **Keyboard friendly** — press `Enter` in the units field to add the next subject.
- **Responsive design** - works on desktop, tablet, and mobile; on phones each subject stays on a single line (subject, grade, units) with a sticky GWA bar so your last result stays visible while you scroll.
- **Sample data** — load a sample set to try it out.

## How the GWA is computed

```text
GWA = Σ(grade × units) ÷ Σ(units)
```

Grades must be entered in **0.10 increments** — for example `1.10`, `1.20`, `1.30`, up to `5.00`. Values such as `1.25` are rejected.

Only subjects with a valid grade and a valid number of units are included. Incomplete or invalid rows are excluded and highlighted (and marked as excluded in the computation table).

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
- This is a student reference tool. Official academic records are issued by the Office of the Registrar.

## License

For educational use by Tangub City Global College students.
