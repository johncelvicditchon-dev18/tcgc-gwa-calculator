(() => {
  'use strict';

  const APP_STARTED_AT = performance.now();
  // Keep in sync with CACHE_VERSION in sw.js on every release.
  const APP_VERSION = 'tcgc-gwa-v46';
  const MAX_UNITS = 30;
  const MAX_SEMESTER_UNITS = 100;
  const MAX_SEMESTERS = 20;
  const GRADE_MIN = 1;
  const GRADE_MAX = 5;
  const MAX_ROWS = 40;

  const rowsEl = document.getElementById('rows');
  const countPill = document.getElementById('countPill');
  const panelStatus = document.getElementById('panelStatus');
  const computationEmpty = document.getElementById('computationEmpty');
  const computationCard = document.getElementById('computation');
  const gwaValue = document.getElementById('gwaValue');
  const gwaRounded = document.getElementById('gwaRounded');
  const gwaDetail = document.getElementById('gwaDetail');
  const scaleMarker = document.getElementById('scaleMarker');
  const tableWrap = document.getElementById('tableWrap');
  const calcTableBody = document.getElementById('calcTableBody');
  const calcTableFoot = document.getElementById('calcTableFoot');
  const summaryNotice = document.getElementById('summaryNotice');
  const toastEl = document.getElementById('toast');
  const mrGwa = document.getElementById('mrGwa');
  const mrUnits = document.getElementById('mrUnits');

  const calcCard = document.getElementById('calculator');
  const calcMode = document.getElementById('calcMode');
  const calcTitle = document.getElementById('calcTitle');
  const cardSub = document.getElementById('cardSub');
  const addBtnLabel = document.getElementById('addBtnLabel');
  const hintText = document.getElementById('hintText');
  const colName = document.getElementById('colName');
  const colGrade = document.getElementById('colGrade');
  const colUnits = document.getElementById('colUnits');
  const gwaLabel = document.getElementById('gwaLabel');
  const resultLabel = document.getElementById('resultLabel');
  const formulaLabel = document.getElementById('formulaLabel');
  const formulaText = document.getElementById('formulaText');
  const mrLabel = document.getElementById('mrLabel');
  const calcTableCaption = document.getElementById('calcTableCaption');
  const tableColName = document.getElementById('tableColName');
  const tableColGwa = document.getElementById('tableColGwa');
  const tableColUnits = document.getElementById('tableColUnits');
  const tableColTotal = document.getElementById('tableColTotal');

  const addBtn = document.getElementById('addBtn');
  const clearBtn = document.getElementById('clearBtn');
  const calcBtn = document.getElementById('calcBtn');
  const calcBtnLabel = document.getElementById('calcBtnLabel');
  const installBtn = document.getElementById('installBtn');
  const installDialog = document.getElementById('installDialog');
  const installCloseBtn = document.getElementById('installCloseBtn');
  const confirmDialog = document.getElementById('confirmDialog');
  const confirmTitle = document.getElementById('confirmTitle');
  const confirmMessage = document.getElementById('confirmMessage');
  const confirmIcon = document.getElementById('confirmIcon');
  const confirmOkBtn = document.getElementById('confirmOkBtn');
  const confirmCancelBtn = document.getElementById('confirmCancelBtn');
  const updateBanner = document.getElementById('updateBanner');
  const updateReloadBtn = document.getElementById('updateReloadBtn');
  const updateDismissBtn = document.getElementById('updateDismissBtn');
  const siteHeader = document.querySelector('.site-header');
  const navToggle = document.getElementById('navToggle');
  const headerNav = document.getElementById('headerNav');
  const headerCalcBtn = document.getElementById('headerCalcBtn');
  const headerCalcMenu = document.getElementById('headerCalcMenu');
  const headerDropdown = headerCalcBtn ? headerCalcBtn.closest('.header-dropdown') : null;

  let rows = [];
  let semesters = [];
  let idCounter = 0;
  let toastTimer = null;
  let hasCalculated = false;
  let isDirty = false;
  let requiredErrorsShown = false;
  let mode = 'semestral';

  /* ---------------------------------------------------------
     Model helpers
     --------------------------------------------------------- */

  const newId = () => `r${++idCounter}`;

  function makeRow(data = {}) {
    return {
      id: newId(),
      subject: data.subject != null ? String(data.subject) : '',
      units: data.units != null ? String(data.units) : '',
      grade: data.grade != null ? String(data.grade) : '',
      touched: { units: false, grade: false }
    };
  }

  function makeSemester(data = {}) {
    return {
      id: newId(),
      semester: data.semester != null ? String(data.semester) : '',
      gwa: data.gwa != null ? String(data.gwa) : '',
      units: data.units != null ? String(data.units) : '',
      touched: { gwa: false, units: false }
    };
  }

  /* ---------------------------------------------------------
     Parsing & validation
     --------------------------------------------------------- */

  function toNumber(raw) {
    if (raw == null) return NaN;
    const cleaned = String(raw).trim().replace(/\s+/g, '').replace(',', '.');
    if (!cleaned) return NaN;
    if (!/^\d*\.?\d*$/.test(cleaned)) return NaN;
    const value = Number(cleaned);
    return Number.isFinite(value) ? value : NaN;
  }

  function validateUnits(raw) {
    const text = String(raw ?? '').trim();
    if (!text) return { ok: false, empty: true, message: 'Required' };
    const value = toNumber(text);
    if (Number.isNaN(value)) return { ok: false, empty: false, message: 'Numbers only' };
    if (value <= 0) return { ok: false, empty: false, message: 'Must be above 0' };
    if (value > MAX_UNITS) return { ok: false, empty: false, message: `Max ${MAX_UNITS}` };
    return { ok: true, value };
  }

  function validateGrade(raw) {
    const text = String(raw ?? '').trim();
    if (!text) return { ok: false, empty: true, message: 'Required' };
    const value = toNumber(text);
    if (Number.isNaN(value) || value < GRADE_MIN || value > GRADE_MAX) {
      return { ok: false, empty: false, message: 'Use 1.00 – 5.00' };
    }
    // Grades move in 0.10 steps only (1.00, 1.10, 1.20 … 5.00).
    const tenths = value * 10;
    if (Math.abs(tenths - Math.round(tenths)) > 1e-9) {
      return { ok: false, empty: false, message: 'Use 0.10 steps' };
    }
    return { ok: true, value: Math.round(value * 10) / 10 };
  }

  function validateSemesterGwa(raw) {
    const text = String(raw ?? '').trim();
    if (!text) return { ok: false, empty: true, message: 'Required' };
    const value = toNumber(text);
    if (Number.isNaN(value) || value < GRADE_MIN || value > GRADE_MAX) {
      return { ok: false, empty: false, message: 'Use 1.00 – 5.00' };
    }
    const thousandths = value * 1000;
    if (Math.abs(thousandths - Math.round(thousandths)) > 1e-9) {
      return { ok: false, empty: false, message: 'Up to 3 decimals' };
    }
    return { ok: true, value: Math.round(value * 1000) / 1000 };
  }

  function validateSemesterUnits(raw) {
    const text = String(raw ?? '').trim();
    if (!text) return { ok: false, empty: true, message: 'Required' };
    const value = toNumber(text);
    if (Number.isNaN(value)) return { ok: false, empty: false, message: 'Numbers only' };
    const rounded = Math.round(value * 100) / 100;
    if (rounded <= 0) return { ok: false, empty: false, message: 'Must be above 0' };
    if (rounded > MAX_SEMESTER_UNITS) {
      return { ok: false, empty: false, message: `Max ${MAX_SEMESTER_UNITS}` };
    }
    return { ok: true, value: rounded };
  }

  function formatUnits(value) {
    return String(Math.round(value * 100) / 100);
  }

  function roundGwa(value) {
    return Math.round(value * 1000) / 1000;
  }

  // Computed GWA display (three decimals).
  function formatGwa(value) {
    return roundGwa(value).toFixed(3);
  }

  // Semester GWAs keep two decimals, or three when a third is entered.
  function formatGwaEntry(value) {
    const fixed = roundGwa(value).toFixed(3);
    return fixed.endsWith('0') ? fixed.slice(0, -1) : fixed;
  }

  // Computation table keeps two decimals.
  function formatGwaTable(value) {
    return (Math.round(value * 100) / 100).toFixed(2);
  }

  /* ---------------------------------------------------------
     Rendering
     --------------------------------------------------------- */

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function rowTemplate(row, index) {
    const label = index + 1;
    return `
      <div class="row" data-id="${row.id}">
        <div class="field field-subject">
          <input
            class="input"
            id="subj-${row.id}"
            data-field="subject"
            type="text"
            value="${escapeHtml(row.subject)}"
            placeholder="Subject ${label}"
            aria-label="Subject ${label}"
            autocomplete="off"
            autocapitalize="words"
            enterkeyhint="next"
            spellcheck="false"
            maxlength="80"
          />
        </div>
        <div class="field field-grade">
          <input
            class="input"
            id="grade-${row.id}"
            data-field="grade"
            type="text"
            inputmode="decimal"
            value="${escapeHtml(row.grade)}"
            placeholder="1.10"
            aria-label="Final grade for subject ${label}"
            aria-describedby="grade-msg-${row.id}"
            autocomplete="off"
            enterkeyhint="next"
            spellcheck="false"
            maxlength="5"
          />
          <span class="field-msg" id="grade-msg-${row.id}" data-msg="grade"></span>
        </div>
        <div class="field field-units">
          <input
            class="input"
            id="units-${row.id}"
            data-field="units"
            type="text"
            inputmode="decimal"
            value="${escapeHtml(row.units)}"
            placeholder="3"
            aria-label="Units for subject ${label}"
            aria-describedby="units-msg-${row.id}"
            autocomplete="off"
            enterkeyhint="done"
            spellcheck="false"
            maxlength="5"
          />
          <span class="field-msg" id="units-msg-${row.id}" data-msg="units"></span>
        </div>
        <button class="del" type="button" data-action="delete" aria-label="Remove subject ${label}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 6h18" />
            <path d="M8 6V3.5h8V6" />
            <path d="M5.5 6l1 14.5h11l1-14.5" />
            <path d="M10 10.5v6M14 10.5v6" />
          </svg>
        </button>
      </div>`;
  }

  function semesterPlaceholder(index) {
    return `Semester ${index + 1}`;
  }

  function semesterTemplate(semester, index) {
    const label = index + 1;
    return `
      <div class="row row-semester" data-id="${semester.id}">
        <div class="field field-subject field-semester">
          <input
            class="input"
            id="semester-${semester.id}"
            data-field="semester"
            type="text"
            value="${escapeHtml(semester.semester)}"
            placeholder="${semesterPlaceholder(index)}"
            aria-label="Semester ${label}"
            autocomplete="off"
            autocapitalize="words"
            enterkeyhint="next"
            spellcheck="false"
            maxlength="60"
          />
        </div>
        <div class="field field-grade field-semester-gwa">
          <input
            class="input"
            id="semester-gwa-${semester.id}"
            data-field="gwa"
            type="text"
            inputmode="decimal"
            value="${escapeHtml(semester.gwa)}"
            placeholder="1.75"
            aria-label="Semester GWA for semester ${label}"
            aria-describedby="semester-gwa-msg-${semester.id}"
            autocomplete="off"
            enterkeyhint="next"
            spellcheck="false"
            maxlength="5"
          />
          <span class="field-msg" id="semester-gwa-msg-${semester.id}" data-msg="gwa"></span>
        </div>
        <div class="field field-units">
          <input
            class="input"
            id="semester-units-${semester.id}"
            data-field="units"
            type="text"
            inputmode="decimal"
            value="${escapeHtml(semester.units)}"
            placeholder="21"
            aria-label="Total units for semester ${label}"
            aria-describedby="semester-units-msg-${semester.id}"
            autocomplete="off"
            enterkeyhint="done"
            spellcheck="false"
            maxlength="6"
          />
          <span class="field-msg" id="semester-units-msg-${semester.id}" data-msg="units"></span>
        </div>
        <button class="del" type="button" data-action="delete" aria-label="Remove semester ${label}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 6h18" />
            <path d="M8 6V3.5h8V6" />
            <path d="M5.5 6l1 14.5h11l1-14.5" />
            <path d="M10 10.5v6M14 10.5v6" />
          </svg>
        </button>
      </div>`;
  }

  function activeList() {
    return mode === 'cumulative' ? semesters : rows;
  }

  function render(focusTarget) {
    const isCumulative = mode === 'cumulative';
    rowsEl.innerHTML = isCumulative
      ? semesters.map(semesterTemplate).join('')
      : rows.map(rowTemplate).join('');

    (isCumulative ? semesters : rows).forEach((item) => {
      const rowEl = rowsEl.querySelector(`.row[data-id="${item.id}"]`);
      if (!rowEl) return;
      if (isCumulative) updateSemesterRowUI(rowEl, item);
      else updateRowUI(rowEl, item);
    });
    updateCountPill();

    if (focusTarget) {
      const target = rowsEl.querySelector(
        `.row[data-id="${focusTarget.id}"] [data-field="${focusTarget.field}"]`
      );
      if (target) {
        target.focus();
        if (typeof target.select === 'function') target.select();
      }
    }
  }

  function gradedCount() {
    return rows.reduce((count, row) => {
      const unitsOk = validateUnits(row.units).ok;
      const gradeOk = validateGrade(row.grade).ok;
      return unitsOk && gradeOk ? count + 1 : count;
    }, 0);
  }

  function completeSemesterCount() {
    return semesters.reduce((count, semester) => {
      const gwaOk = validateSemesterGwa(semester.gwa).ok;
      const unitsOk = validateSemesterUnits(semester.units).ok;
      return gwaOk && unitsOk ? count + 1 : count;
    }, 0);
  }

  function updateCountPill() {
    if (mode === 'cumulative') {
      const total = semesters.length;
      const complete = completeSemesterCount();
      if (complete === total) {
        countPill.textContent = `${total} semester${total === 1 ? '' : 's'}`;
      } else {
        countPill.textContent = `${complete} of ${total} ready`;
      }
      return;
    }

    const graded = gradedCount();
    if (graded === rows.length) {
      countPill.textContent = `${rows.length} subject${rows.length === 1 ? '' : 's'}`;
    } else {
      countPill.textContent = `${graded} of ${rows.length} graded`;
    }
  }

  function updateRowUI(rowEl, row) {
    ['units', 'grade'].forEach((field) => {
      const input = rowEl.querySelector(`[data-field="${field}"]`);
      const message = rowEl.querySelector(`[data-msg="${field}"]`);
      if (!input) return;

      const result = field === 'units' ? validateUnits(row.units) : validateGrade(row.grade);
      const raw = String(row[field]).trim();
      const otherRaw = field === 'units' ? String(row.grade).trim() : '';
      const showError =
        !result.ok && (result.empty ? requiredErrorsShown : row.touched[field] || raw !== '' || otherRaw !== '');

      input.classList.toggle('is-invalid', showError);
      input.setAttribute('aria-invalid', showError ? 'true' : 'false');
      if (message) message.textContent = showError ? result.message : '';
    });
  }

  function updateSemesterRowUI(rowEl, semester) {
    ['gwa', 'units'].forEach((field) => {
      const input = rowEl.querySelector(`[data-field="${field}"]`);
      const message = rowEl.querySelector(`[data-msg="${field}"]`);
      if (!input) return;

      const result =
        field === 'gwa'
          ? validateSemesterGwa(semester.gwa)
          : validateSemesterUnits(semester.units);
      const raw = String(semester[field]).trim();
      const otherRaw = String(field === 'gwa' ? semester.units : semester.gwa).trim();
      const showError =
        !result.ok && (result.empty ? requiredErrorsShown : semester.touched[field] || raw !== '' || otherRaw !== '');

      input.classList.toggle('is-invalid', showError);
      input.setAttribute('aria-invalid', showError ? 'true' : 'false');
      if (message) message.textContent = showError ? result.message : '';
    });
  }

  function updateActiveRowUIs() {
    const isCumulative = mode === 'cumulative';
    activeList().forEach((item) => {
      const rowEl = rowsEl.querySelector(`.row[data-id="${item.id}"]`);
      if (!rowEl) return;
      if (isCumulative) updateSemesterRowUI(rowEl, item);
      else updateRowUI(rowEl, item);
    });
  }

  /* ---------------------------------------------------------
     Computation
     --------------------------------------------------------- */

  const DEFAULT_EMPTY_TEXT = 'Press Calculate GWA to generate the computation table.';
  const CUMULATIVE_EMPTY_TEXT = 'Press Solve Cumulative to generate the computation table.';

  function computationEmptyText() {
    return mode === 'cumulative' ? CUMULATIVE_EMPTY_TEXT : DEFAULT_EMPTY_TEXT;
  }

  function hasRowContent(row) {
    return (
      String(row.subject).trim() !== '' ||
      String(row.grade).trim() !== '' ||
      String(row.units).trim() !== ''
    );
  }

  function hasSemesterNumericContent(semester) {
    return String(semester.gwa).trim() !== '' || String(semester.units).trim() !== '';
  }

  function renderComputation(stats) {
    const bodyHtml = stats.isCumulative
      ? semesters
          .map((semester, index) => {
            if (!hasSemesterNumericContent(semester)) return '';
            const gwaResult = validateSemesterGwa(semester.gwa);
            const unitsResult = validateSemesterUnits(semester.units);
            const included = gwaResult.ok && unitsResult.ok;
            const name = String(semester.semester).trim() || `Semester ${index + 1}`;
            const gwaText = gwaResult.ok
              ? formatGwaEntry(gwaResult.value)
              : String(semester.gwa).trim() || '—';
            const unitsText = unitsResult.ok
              ? formatUnits(unitsResult.value)
              : String(semester.units).trim() || '—';
            const pointsText = included
              ? (unitsResult.value * gwaResult.value).toFixed(2)
              : '—';

            return `
              <tr${included ? '' : ' class="is-excluded"'}>
                <td title="${escapeHtml(name)}">${escapeHtml(name)}</td>
                <td class="num">${escapeHtml(gwaText)}</td>
                <td class="num">${escapeHtml(unitsText)}</td>
                <td class="num">${pointsText}</td>
              </tr>`;
          })
          .join('')
      : rows
          .map((row, index) => {
            if (!hasRowContent(row)) return '';
            const unitsResult = validateUnits(row.units);
            const gradeResult = validateGrade(row.grade);
            const included = unitsResult.ok && gradeResult.ok;
            const subject = String(row.subject).trim() || `Subject ${index + 1}`;
            const gradeText = gradeResult.ok
              ? gradeResult.value.toFixed(2)
              : String(row.grade).trim() || '—';
            const unitsText = unitsResult.ok
              ? formatUnits(unitsResult.value)
              : String(row.units).trim() || '—';
            const pointsText = included
              ? (unitsResult.value * gradeResult.value).toFixed(2)
              : '—';

            return `
              <tr${included ? '' : ' class="is-excluded"'}>
                <td title="${escapeHtml(subject)}">${escapeHtml(subject)}</td>
                <td class="num">${escapeHtml(gradeText)}</td>
                <td class="num">${escapeHtml(unitsText)}</td>
                <td class="num">${pointsText}</td>
              </tr>`;
          })
          .join('');

    const gwaText = formatGwa(stats.gwa);
    const totalUnits = stats.units;
    const totalPoints = stats.points;

    calcTableBody.innerHTML = bodyHtml;
    calcTableFoot.innerHTML = `
      <tr>
        <th scope="row">Total</th>
        <td class="num">—</td>
        <td class="num">${formatUnits(totalUnits)}</td>
        <td class="num">${totalPoints.toFixed(2)}</td>
      </tr>
      <tr>
        <th scope="row">${stats.isCumulative ? 'Cumulative' : 'GWA'}</th>
        <td class="num" colspan="3">${totalPoints.toFixed(2)} ÷ ${formatUnits(totalUnits)} = ${gwaText}</td>
      </tr>`;

    if (computationCard) computationCard.hidden = false;
    computationEmpty.hidden = true;
    tableWrap.hidden = false;
    tableWrap.classList.remove('is-stale');
    tableWrap.scrollTop = 0;
  }

  function clearComputation(message) {
    calcTableBody.innerHTML = '';
    calcTableFoot.innerHTML = '';
    if (computationCard) computationCard.hidden = true;
    tableWrap.hidden = true;
    tableWrap.classList.remove('is-stale');
    computationEmpty.hidden = false;
    computationEmpty.textContent = message || computationEmptyText();
  }

  function computeSubjectStats() {
    let units = 0;
    let points = 0;
    let graded = 0;
    let pending = 0;
    let invalid = 0;

    rows.forEach((row) => {
      const unitsResult = validateUnits(row.units);
      const gradeResult = validateGrade(row.grade);

      if (unitsResult.ok && gradeResult.ok) {
        units += unitsResult.value;
        points += unitsResult.value * gradeResult.value;
        graded += 1;
        return;
      }

      // Rows without a grade yet are simply awaiting input.
      if (gradeResult.empty && (unitsResult.ok || unitsResult.empty)) {
        pending += 1;
        return;
      }

      invalid += 1;
    });

    return {
      units,
      points,
      graded,
      pending,
      invalid,
      gwa: units > 0 ? points / units : null,
      isCumulative: false
    };
  }

  function computeSemesterStats() {
    let units = 0;
    let points = 0;
    let complete = 0;
    let pending = 0;
    let invalid = 0;

    semesters.forEach((semester) => {
      const gwaRaw = String(semester.gwa).trim();
      const unitsRaw = String(semester.units).trim();
      const gwaResult = validateSemesterGwa(semester.gwa);
      const unitsResult = validateSemesterUnits(semester.units);

      if (gwaResult.ok && unitsResult.ok) {
        units += unitsResult.value;
        points += unitsResult.value * gwaResult.value;
        complete += 1;
        return;
      }

      // Semester names alone do not count as a started record.
      if (gwaRaw === '' && unitsRaw === '') {
        pending += 1;
        return;
      }

      invalid += 1;
    });

    return {
      units,
      points,
      graded: complete,
      pending,
      invalid,
      gwa: units > 0 ? points / units : null,
      isCumulative: true
    };
  }

  function computeStats() {
    return mode === 'cumulative' ? computeSemesterStats() : computeSubjectStats();
  }

  function updateSummary() {
    const stats = computeStats();
    const result = stats.gwa;
    const hasGwa = result !== null;
    const rounded = hasGwa ? roundGwa(result) : null;

    updateCountPill();

    if (gwaLabel) gwaLabel.textContent = stats.isCumulative ? 'Cumulative computation' : 'Computation';
    if (resultLabel) resultLabel.textContent = stats.isCumulative ? 'YOUR CUMULATIVE GWA' : 'YOUR GWA';
    if (mrLabel) {
      mrLabel.textContent = stats.isCumulative ? 'Cumulative GWA' : 'General weighted average';
    }

    // Computation summary result
    if (hasGwa) {
      const display = rounded.toFixed(3);
      if (gwaValue.textContent !== display) {
        gwaValue.textContent = display;
        gwaValue.classList.remove('is-pop');
        // Restart the pop animation.
        void gwaValue.offsetWidth;
        gwaValue.classList.add('is-pop');
      }
      gwaValue.classList.remove('is-placeholder');
      if (stats.isCumulative) {
        gwaDetail.textContent = `Weighted across ${stats.graded} semester${stats.graded === 1 ? '' : 's'} and ${formatUnits(stats.units)} total units.`;
      } else {
        gwaDetail.textContent =
          stats.graded === rows.length
            ? `Weighted across ${stats.graded} subject${stats.graded === 1 ? '' : 's'} and ${formatUnits(stats.units)} total units.`
            : `Weighted across ${stats.graded} of ${rows.length} subjects and ${formatUnits(stats.units)} total units.`;
      }
    } else {
      gwaValue.textContent = '0.00';
      gwaValue.classList.add('is-placeholder');
      gwaValue.classList.remove('is-pop');
      if (stats.isCumulative) {
        gwaDetail.textContent = 'Add each semester’s GWA and total units to see your Cumulative GWA.';
      } else {
        gwaDetail.textContent = 'Add a grade to see your weighted average.';
      }
    }

    gwaRounded.textContent = `Two decimal places: ${hasGwa ? formatGwaTable(result) : '0.00'}`;

    if (hasGwa) {
      const ratio = Math.min(Math.max((rounded - GRADE_MIN) / (GRADE_MAX - GRADE_MIN), 0), 1);
      scaleMarker.style.left = `${(ratio * 100).toFixed(2)}%`;
      scaleMarker.classList.add('is-visible');
    } else {
      scaleMarker.classList.remove('is-visible');
    }

    // Mobile sticky result bar
    mrGwa.textContent = hasGwa ? rounded.toFixed(3) : '0.00';
    if (hasGwa) {
      mrUnits.textContent = `${formatUnits(stats.units)} units`;
    } else {
      mrUnits.textContent = '0 units';
    }

    // Notices
    if (stats.invalid > 0) {
      const noun = stats.invalid === 1 ? 'entry is' : 'entries are';
      const checkText = stats.isCumulative ? 'semester GWA and total units' : 'grades and units';
      summaryNotice.textContent = `${stats.invalid} ${noun} excluded from the total — check the highlighted ${checkText}.`;
      summaryNotice.hidden = false;
      panelStatus.dataset.tone = 'error';
      panelStatus.textContent = `${stats.invalid} ${noun} excluded. Fix the highlighted fields to include ${stats.invalid === 1 ? 'it' : 'them'}.`;
    } else {
      summaryNotice.hidden = true;
      summaryNotice.textContent = '';
      delete panelStatus.dataset.tone;
      panelStatus.textContent = '';
    }

    return stats;
  }

  function modeResultLabel() {
    return mode === 'cumulative' ? 'Cumulative GWA' : 'GWA';
  }

  function calcIdleLabel() {
    return mode === 'cumulative' ? 'Solve Cumulative' : 'Calculate GWA';
  }

  function calcDirtyLabel() {
    return mode === 'cumulative' ? 'Update result' : 'Update GWA';
  }

  function updateCalcBtnLabel() {
    if (calcBtnLabel) calcBtnLabel.textContent = isDirty ? calcDirtyLabel() : calcIdleLabel();
  }

  function applyModeUI() {
    const isCumulative = mode === 'cumulative';
    if (calcCard) calcCard.classList.toggle('is-cumulative', isCumulative);
    if (calcTitle) calcTitle.textContent = isCumulative ? 'Semester records' : 'Subject grades';
    if (cardSub) {
      cardSub.textContent = isCumulative
        ? 'Enter Semester, Semester GWA, and TOTAL units for each semester. Semester GWA uses 1.00 – 5.00 (up to 3 decimals).'
        : 'Units may include decimals such as 1.5 or 2.5. Grades use 0.10 steps (1.00 – 5.00).';
    }
    if (colName) colName.textContent = isCumulative ? 'Semester (Optional)' : 'Subject (Optional)';
    if (colGrade) colGrade.textContent = isCumulative ? 'Semester GWA' : 'Grade';
    if (colUnits) colUnits.textContent = isCumulative ? 'Total units' : 'Units';
    if (addBtnLabel) addBtnLabel.textContent = isCumulative ? 'Add semester' : 'Add subject';
    if (hintText) {
      hintText.innerHTML = isCumulative
        ? 'Tip: fill in each semester’s GWA and total units, or press <kbd>Enter</kbd> in total units to add the next semester, then press Solve Cumulative.'
        : 'Tip: press <kbd>Enter</kbd> in the units field to add the next subject, then press Calculate.';
    }
    if (tableWrap) {
      tableWrap.setAttribute(
        'aria-label',
        isCumulative ? 'Computation per semester' : 'Computation per subject'
      );
    }
    if (calcTableCaption) {
      calcTableCaption.textContent = isCumulative
        ? 'Semester GWA, total units, and weighted points per semester and totals'
        : 'Quality points per subject and totals';
    }
    if (tableColName) tableColName.textContent = isCumulative ? 'Semester' : 'Subject';
    if (tableColGwa) tableColGwa.textContent = isCumulative ? 'GWA' : 'Grade';
    if (tableColUnits) tableColUnits.textContent = 'Units';
    if (tableColTotal) tableColTotal.textContent = isCumulative ? 'GWA × Units' : 'Grade × Units';
    if (gwaLabel) gwaLabel.textContent = isCumulative ? 'Cumulative computation' : 'Computation';
    if (resultLabel) resultLabel.textContent = isCumulative ? 'YOUR CUMULATIVE GWA' : 'YOUR GWA';
    if (mrLabel) mrLabel.textContent = isCumulative ? 'Cumulative GWA' : 'General weighted average';
    if (formulaLabel) formulaLabel.textContent = isCumulative ? 'Cumulative GWA' : 'GWA';
    if (formulaText) {
      formulaText.textContent = isCumulative
        ? '= Σ(semester GWA × total units) ÷ Σ total units'
        : '= Σ(grade × units) ÷ Σ units';
    }
    updateCalcBtnLabel();
  }

  function setMode(nextMode) {
    mode = nextMode === 'cumulative' ? 'cumulative' : 'semestral';
    hasCalculated = false;
    isDirty = false;
    requiredErrorsShown = false;
    calcBtn.classList.remove('is-dirty');
    applyModeUI();
    render();
    const stats = updateSummary();
    clearComputation(computationEmptyText());
    if (stats.invalid === 0) {
      panelStatus.dataset.tone = 'info';
      if (mode === 'cumulative') {
        panelStatus.textContent =
          stats.gwa !== null
            ? 'Press Solve Cumulative to compute your Cumulative GWA.'
            : 'Enter each semester’s GWA and total units, then press Solve Cumulative.';
      } else {
        panelStatus.textContent = 'Press Calculate GWA to compute your weighted average.';
      }
    }
  }

  function handleModeChange() {
    setMode(calcMode ? calcMode.value : mode);
  }

  function markDirty() {
    if (!hasCalculated) {
      panelStatus.dataset.tone = 'info';
      panelStatus.textContent =
        mode === 'cumulative'
          ? 'Press Solve Cumulative to compute your cumulative GWA.'
          : 'Press Calculate GWA to compute your weighted average.';
      return;
    }
    if (!isDirty) {
      isDirty = true;
      if (!tableWrap.hidden) tableWrap.classList.add('is-stale');
      calcBtn.classList.add('is-dirty');
      updateCalcBtnLabel();
    }
    panelStatus.dataset.tone = 'info';
    panelStatus.textContent =
      mode === 'cumulative'
        ? 'Inputs changed — press Update result to refresh the cumulative GWA.'
        : 'Inputs changed — press Update GWA to refresh the result.';
  }

  function resetResults() {
    hasCalculated = false;
    isDirty = false;
    requiredErrorsShown = false;
    calcBtn.classList.remove('is-dirty');
    updateCalcBtnLabel();
    clearComputation(computationEmptyText());
    updateSummary();
  }

  function firstSemesterToFix() {
    for (const semester of semesters) {
      if (!hasSemesterNumericContent(semester)) continue;
      if (!validateSemesterGwa(semester.gwa).ok) return { semester, field: 'gwa' };
      if (!validateSemesterUnits(semester.units).ok) return { semester, field: 'units' };
    }
    const fallback = semesters.find((semester) => String(semester.semester).trim() !== '') || semesters[0];
    return fallback ? { semester: fallback, field: 'gwa' } : null;
  }

  function revealComputation() {
    if (!computationCard) return;
    computationCard.hidden = false;
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    computationCard.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block: 'start'
    });
  }

  function focusSemesterTarget(target) {
    if (!target || !target.semester) return;
    const rowEl = rowsEl.querySelector(`.row[data-id="${target.semester.id}"]`);
    const input = rowEl && rowEl.querySelector(`[data-field="${target.field}"]`);
    if (input) input.focus();
  }

  function calculate() {
    const isCumulative = mode === 'cumulative';
    requiredErrorsShown = true;
    if (isCumulative) {
      const hasNumeric = semesters.some(hasSemesterNumericContent);
      semesters.forEach((semester) => {
        if (hasSemesterNumericContent(semester)) {
          semester.touched.gwa = true;
          semester.touched.units = true;
        }
      });
      if (!hasNumeric) {
        const target = firstSemesterToFix();
        if (target && target.semester) {
          target.semester.touched.gwa = true;
          target.semester.touched.units = true;
        }
      }
    } else {
      rows.forEach((row) => {
        if (hasRowContent(row)) {
          row.touched.grade = true;
          row.touched.units = true;
        }
      });
    }
    updateActiveRowUIs();

    const stats = updateSummary();
    isDirty = false;
    calcBtn.classList.remove('is-dirty');
    updateCalcBtnLabel();

    if (stats.gwa === null) {
      hasCalculated = false;
      clearComputation(
        isCumulative
          ? 'Add a semester GWA and total units for at least one semester, then press Solve Cumulative.'
          : 'Add units and a grade for at least one subject, then press Calculate GWA.'
      );
      if (isCumulative) {
        const target = firstSemesterToFix();
        if (stats.invalid > 0) {
          panelStatus.dataset.tone = 'error';
          panelStatus.textContent = 'Fix the highlighted semester fields to compute your Cumulative GWA.';
          toast('Fix the highlighted semester fields to calculate Cumulative GWA.');
        } else {
          panelStatus.dataset.tone = 'info';
          panelStatus.textContent = 'Enter each semester’s GWA and total units, then press Solve Cumulative.';
          toast('Add a semester GWA and total units to calculate Cumulative GWA.');
        }
        focusSemesterTarget(target);
        return;
      }
      if (stats.invalid === 0) {
        panelStatus.dataset.tone = 'info';
        panelStatus.textContent = 'Add units and a grade for at least one subject, then calculate.';
      }
      toast('Add units and grades to calculate your GWA.');
      return;
    }

    hasCalculated = true;
    renderComputation(stats);
    revealComputation();
    const label = modeResultLabel();
    const display = formatGwa(stats.gwa);
    if (stats.invalid === 0) {
      panelStatus.dataset.tone = 'info';
      panelStatus.textContent = `${label} calculated: ${display}.`;
      toast(`${label} calculated: ${display}.`);
    } else {
      toast(`${label} calculated: ${display} (${stats.invalid} excluded).`);
    }
  }

  /* ---------------------------------------------------------
     Toast
     --------------------------------------------------------- */

  function toast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, 2400);
  }

  /* ---------------------------------------------------------
     Row operations
     --------------------------------------------------------- */

  function addRow(options = {}) {
    if (rows.length >= MAX_ROWS) {
      toast(`You can add up to ${MAX_ROWS} subjects at a time.`);
      return;
    }
    const row = makeRow();
    rows.push(row);
    render({ id: row.id, field: 'subject' });
    if (!options.silent) toast('New subject added.');
  }

  function removeRow(id) {
    const index = rows.findIndex((row) => row.id === id);
    if (index === -1) return;

    if (rows.length === 1) {
      rows[0] = makeRow();
      render({ id: rows[0].id, field: 'subject' });
      resetResults();
      toast('Subject cleared.');
      return;
    }

    rows.splice(index, 1);
    render();
    updateSummary();
    markDirty();
  }

  function addSemester(options = {}) {
    if (semesters.length >= MAX_SEMESTERS) {
      toast(`You can add up to ${MAX_SEMESTERS} semesters.`);
      return;
    }
    const semester = makeSemester();
    semesters.push(semester);
    render({ id: semester.id, field: 'semester' });
    if (!options.silent) toast('New semester added.');
  }

  function removeSemester(id) {
    const index = semesters.findIndex((semester) => semester.id === id);
    if (index === -1) return;

    if (semesters.length === 1) {
      semesters[0] = makeSemester();
      render({ id: semesters[0].id, field: 'semester' });
      resetResults();
      toast('Semester cleared.');
      return;
    }

    semesters.splice(index, 1);
    render();
    updateSummary();
    markDirty();
  }

  function hasAnyContent() {
    return rows.some(
      (row) => row.subject.trim() !== '' || row.grade.trim() !== '' || row.units.trim() !== ''
    );
  }

  function hasSemesterContent() {
    return semesters.some(
      (semester) =>
        semester.semester.trim() !== '' ||
        semester.gwa.trim() !== '' ||
        semester.units.trim() !== ''
    );
  }

  async function clearAll() {
    const isCumulative = mode === 'cumulative';
    const hasContent = isCumulative ? hasSemesterContent() : hasAnyContent();
    if (hasContent) {
      const ok = await customConfirm({
        title: isCumulative ? 'Clear all semesters?' : 'Clear all subjects?',
        message: isCumulative
          ? 'This will remove all semester records, their GWAs, total units, and the computed result. This cannot be undone.'
          : 'This will remove all subjects, grades, units, and the computed result. This cannot be undone.',
        confirmLabel: 'Clear all',
        tone: 'danger'
      });
      if (!ok) return;
    }

    if (isCumulative) {
      semesters = [makeSemester()];
      render({ id: semesters[0].id, field: 'semester' });
    } else {
      rows = [makeRow()];
      render({ id: rows[0].id, field: 'subject' });
    }
    resetResults();
    toast(isCumulative ? 'All semester records cleared.' : 'All subjects cleared.');
  }

  /* ---------------------------------------------------------
     Events
     --------------------------------------------------------- */

  function rowContext(event) {
    const input = event.target.closest('input[data-field]');
    if (!input) return null;
    const rowEl = input.closest('.row');
    if (!rowEl) return null;
    const field = input.dataset.field;

    if (mode === 'cumulative') {
      const semester = semesters.find((item) => item.id === rowEl.dataset.id);
      if (!semester || !['semester', 'gwa', 'units'].includes(field)) return null;
      return { input, rowEl, item: semester, field, isCumulative: true };
    }

    const row = rows.find((item) => item.id === rowEl.dataset.id);
    if (!row || !['subject', 'grade', 'units'].includes(field)) return null;
    return { input, rowEl, item: row, field, isCumulative: false };
  }

  rowsEl.addEventListener('input', (event) => {
    const context = rowContext(event);
    if (!context) return;
    const { item, rowEl, field, isCumulative } = context;
    item[field] = context.input.value;

    if (isCumulative) {
      if (field === 'gwa' || field === 'units') {
        item.touched[field] = true;
        updateSemesterRowUI(rowEl, item);
      }
    } else if (field === 'units' || field === 'grade') {
      item.touched[field] = true;
      updateRowUI(rowEl, item);
    }

    updateCountPill();
    markDirty();
  });

  rowsEl.addEventListener('focusout', (event) => {
    const context = rowContext(event);
    if (!context) return;
    const { item, rowEl, field, isCumulative } = context;

    if (isCumulative) {
      if (field !== 'gwa' && field !== 'units') return;
      item.touched[field] = true;
      const result =
        field === 'gwa' ? validateSemesterGwa(item[field]) : validateSemesterUnits(item[field]);
      if (result.ok) {
        const normalised = field === 'gwa' ? formatGwaEntry(result.value) : formatUnits(result.value);
        item[field] = normalised;
        context.input.value = normalised;
      }
      updateSemesterRowUI(rowEl, item);
      updateCountPill();
      markDirty();
      return;
    }

    if (field !== 'units' && field !== 'grade') return;

    item.touched[field] = true;

    const result = field === 'units' ? validateUnits(item[field]) : validateGrade(item[field]);
    if (result.ok) {
      // Normalise on blur so entries look consistent.
      const normalised = field === 'units'
        ? String(Math.round(result.value * 100) / 100)
        : result.value.toFixed(2);
      item[field] = normalised;
      context.input.value = normalised;
    }

    updateRowUI(rowEl, item);
    updateCountPill();
    markDirty();
  });

  rowsEl.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="delete"]');
    if (!button) return;
    const rowEl = button.closest('.row');
    if (!rowEl) return;
    if (mode === 'cumulative') removeSemester(rowEl.dataset.id);
    else removeRow(rowEl.dataset.id);
  });

  rowsEl.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    const context = rowContext(event);
    if (!context) return;
    const { rowEl, item, field, isCumulative } = context;

    if (isCumulative) {
      if (field === 'semester') {
        event.preventDefault();
        const gwaInput = rowEl.querySelector('[data-field="gwa"]');
        if (gwaInput) gwaInput.focus();
        return;
      }
      if (field === 'gwa') {
        event.preventDefault();
        const unitsInput = rowEl.querySelector('[data-field="units"]');
        if (unitsInput) unitsInput.focus();
        return;
      }
      if (field === 'units') {
        const gwaResult = validateSemesterGwa(item.gwa);
        const unitsResult = validateSemesterUnits(item.units);
        if (!gwaResult.ok || !unitsResult.ok) return;
        event.preventDefault();
        if (semesters.length >= MAX_SEMESTERS) {
          toast(`You can add up to ${MAX_SEMESTERS} semesters.`);
          return;
        }
        addSemester();
      }
      return;
    }

    // Grade is followed by units in the row, so Enter moves to units.
    if (field === 'grade') {
      event.preventDefault();
      const unitsInput = rowEl.querySelector('[data-field="units"]');
      if (unitsInput) unitsInput.focus();
      return;
    }

    if (field !== 'units') return;

    const unitsResult = validateUnits(item.units);
    const gradeResult = validateGrade(item.grade);
    if (!unitsResult.ok || !gradeResult.ok) return;

    event.preventDefault();
    if (rows.length >= MAX_ROWS) {
      toast(`You can add up to ${MAX_ROWS} subjects at a time.`);
      return;
    }
    addRow();
  });

  addBtn.addEventListener('click', () => {
    if (mode === 'cumulative') addSemester();
    else addRow();
  });
  clearBtn.addEventListener('click', clearAll);
  calcBtn.addEventListener('click', calculate);

  if (calcMode) calcMode.addEventListener('change', handleModeChange);

  /* ---------------------------------------------------------
     Header calculator dropdown + header mobile nav
     --------------------------------------------------------- */

  const MOBILE_NAV_QUERY = '(max-width: 840px)';
  let headerDropdownApi = null;

  function prefersReducedMotion() {
    return (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function scrollToCalculator() {
    if (!calcCard) return;
    calcCard.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start'
    });
    calcCard.focus({ preventScroll: true });
  }

  function selectModeFromLink(link) {
    if (!link) return;
    const targetMode = link.dataset.calcMode === 'cumulative' ? 'cumulative' : 'semestral';
    if (calcMode) {
      if (calcMode.value !== targetMode) {
        calcMode.value = targetMode;
        calcMode.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } else if (mode !== targetMode) {
      setMode(targetMode);
    }
    scrollToCalculator();
  }

  function setupCalcDropdown(button, menu, container, onBeforeSelect) {
    if (!button || !menu || !container) return null;

    function open() {
      menu.hidden = false;
      button.setAttribute('aria-expanded', 'true');
    }

    function close() {
      menu.hidden = true;
      button.setAttribute('aria-expanded', 'false');
    }

    button.addEventListener('click', (event) => {
      event.stopPropagation();
      if (menu.hidden) open();
      else close();
    });

    button.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      open();
      const links = [...menu.querySelectorAll('a')];
      const target = event.key === 'ArrowUp' ? links[links.length - 1] : links[0];
      if (target) target.focus();
    });

    menu.addEventListener('keydown', (event) => {
      const links = [...menu.querySelectorAll('a')];
      if (!links.length) return;
      const current = links.indexOf(document.activeElement);
      let nextIndex = -1;
      if (event.key === 'ArrowDown') nextIndex = (current + 1) % links.length;
      else if (event.key === 'ArrowUp') nextIndex = (current - 1 + links.length) % links.length;
      else if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = links.length - 1;
      if (nextIndex === -1) return;
      event.preventDefault();
      links[nextIndex].focus();
    });

    menu.addEventListener('click', (event) => {
      const link = event.target.closest('a[data-calc-mode]');
      if (!link) return;
      event.preventDefault();
      close();
      if (typeof onBeforeSelect === 'function') onBeforeSelect();
      selectModeFromLink(link);
    });

    container.addEventListener('focusout', (event) => {
      if (menu.hidden) return;
      if (event.relatedTarget && container.contains(event.relatedTarget)) return;
      if (!event.relatedTarget) return;
      close();
    });

    document.addEventListener('click', (event) => {
      if (container.contains(event.target)) return;
      close();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || menu.hidden) return;
      event.preventDefault();
      close();
      button.focus();
    });

    return { open, close };
  }

  function isMobileNavOpen() {
    return !!(siteHeader && siteHeader.classList.contains('is-nav-open'));
  }

  function closeMobileNav(returnFocus = false) {
    if (!siteHeader || !navToggle) return;
    if (isMobileNavOpen()) {
      siteHeader.classList.remove('is-nav-open');
      navToggle.setAttribute('aria-expanded', 'false');
      navToggle.setAttribute('aria-label', 'Open navigation menu');
      if (headerDropdownApi) headerDropdownApi.close();
    }
    if (returnFocus) navToggle.focus();
  }

  function openMobileNav() {
    if (!siteHeader || !navToggle || !headerNav) return;
    siteHeader.classList.add('is-nav-open');
    navToggle.setAttribute('aria-expanded', 'true');
    navToggle.setAttribute('aria-label', 'Close navigation menu');
    const firstLink = headerNav.querySelector('a');
    if (firstLink) firstLink.focus();
  }

  headerDropdownApi = setupCalcDropdown(headerCalcBtn, headerCalcMenu, headerDropdown, () => {
    closeMobileNav();
  });

  if (navToggle && siteHeader && headerNav) {
    navToggle.addEventListener('click', (event) => {
      event.stopPropagation();
      if (isMobileNavOpen()) closeMobileNav();
      else openMobileNav();
    });

    headerNav.addEventListener('click', (event) => {
      const link = event.target.closest('a');
      if (!link || link.matches('a[data-calc-mode]')) return;
      if (isMobileNavOpen()) closeMobileNav(true);
    });

    document.addEventListener('click', (event) => {
      const link = event.target.closest('a[href="#top"]');
      if (!link) return;
      event.preventDefault();
      window.scrollTo({
        top: 0,
        left: 0,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth'
      });
      if (window.location.hash !== '#top') {
        try {
          window.history.pushState(null, '', '#top');
        } catch (error) {
          /* Ignore history restrictions in embedded contexts. */
        }
      }
    });

    document.addEventListener('click', (event) => {
      if (!isMobileNavOpen()) return;
      if (headerNav.contains(event.target)) return;
      if (navToggle.contains(event.target)) return;
      closeMobileNav();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !isMobileNavOpen() || event.defaultPrevented) return;
      closeMobileNav(true);
    });

    const mobileNavMedia =
      typeof window.matchMedia === 'function' ? window.matchMedia(MOBILE_NAV_QUERY) : null;
    if (mobileNavMedia) {
      const handleNavViewportChange = (event) => {
        if (event.matches) {
          if (headerDropdownApi) headerDropdownApi.close();
          return;
        }
        if (isMobileNavOpen()) closeMobileNav();
        if (headerDropdownApi) headerDropdownApi.close();
      };
      if (typeof mobileNavMedia.addEventListener === 'function') {
        mobileNavMedia.addEventListener('change', handleNavViewportChange);
      } else if (typeof mobileNavMedia.addListener === 'function') {
        mobileNavMedia.addListener(handleNavViewportChange);
      }
    }
  }

  /* ---------------------------------------------------------
     Custom confirmation dialog (replaces browser confirm popups)
     --------------------------------------------------------- */

  let confirmResolver = null;

  function customConfirm(options) {
    if (!confirmDialog) return Promise.resolve(false);
    return new Promise((resolve) => {
      confirmResolver = resolve;
      const tone = options && options.tone === 'danger' ? 'danger' : 'primary';
      confirmTitle.textContent = (options && options.title) || 'Are you sure?';
      confirmMessage.textContent = (options && options.message) || '';
      confirmOkBtn.textContent = (options && options.confirmLabel) || 'Confirm';
      confirmIcon.dataset.tone = tone === 'danger' ? 'danger' : 'warn';
      confirmOkBtn.classList.toggle('btn-danger-solid', tone === 'danger');
      confirmOkBtn.classList.toggle('btn-primary', tone !== 'danger');

      if (typeof confirmDialog.showModal === 'function') {
        if (!confirmDialog.open) confirmDialog.showModal();
      } else {
        confirmDialog.setAttribute('open', '');
      }
      confirmCancelBtn.focus();
    });
  }

  function settleConfirm(result) {
    const resolver = confirmResolver;
    confirmResolver = null;
    if (confirmDialog) {
      if (typeof confirmDialog.close === 'function' && confirmDialog.open) {
        confirmDialog.close();
      }
      confirmDialog.removeAttribute('open');
    }
    if (resolver) resolver(result);
  }

  if (confirmOkBtn) confirmOkBtn.addEventListener('click', () => settleConfirm(true));
  if (confirmCancelBtn) confirmCancelBtn.addEventListener('click', () => settleConfirm(false));
  if (confirmDialog) {
    confirmDialog.addEventListener('cancel', (event) => {
      // Esc key: close through our own resolver so nothing gets stuck.
      event.preventDefault();
      settleConfirm(false);
    });
    confirmDialog.addEventListener('click', (event) => {
      if (event.target !== confirmDialog) return;
      const rect = confirmDialog.getBoundingClientRect();
      const inside =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;
      if (!inside) settleConfirm(false);
    });
  }

  /* ---------------------------------------------------------
     PWA: install prompt & service worker
     --------------------------------------------------------- */

  let deferredPrompt = null;

  function isStandaloneMode() {
    return (
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true
    );
  }

  function updateInstallButton() {
    if (!installBtn) return;
    installBtn.hidden = isStandaloneMode();
  }

  function openInstallDialog() {
    if (!installDialog) return;
    if (typeof installDialog.showModal === 'function') {
      if (!installDialog.open) installDialog.showModal();
    } else {
      installDialog.setAttribute('open', '');
    }
  }

  function closeInstallDialog() {
    if (!installDialog) return;
    if (typeof installDialog.close === 'function') installDialog.close();
    else installDialog.removeAttribute('open');
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    // Keep the browser's prompt so the header button can trigger it on demand.
    event.preventDefault();
    deferredPrompt = event;
    updateInstallButton();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    if (installBtn) installBtn.hidden = true;
    toast('GWA Calculator installed. Open it from your home screen.');
  });

  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (!deferredPrompt) {
        openInstallDialog();
        return;
      }
      const promptEvent = deferredPrompt;
      deferredPrompt = null;
      try {
        promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice && choice.outcome === 'accepted') {
          installBtn.hidden = true;
          toast('Installing GWA Calculator…');
          return;
        }
        toast('Installation cancelled. You can install it anytime from the browser menu.');
      } catch (error) {
        openInstallDialog();
      }
    });
  }

  if (installCloseBtn) installCloseBtn.addEventListener('click', closeInstallDialog);
  if (installDialog) {
    installDialog.addEventListener('click', (event) => {
      // Clicking the backdrop closes the dialog.
      if (event.target === installDialog) closeInstallDialog();
    });
  }

  updateInstallButton();
  if (typeof window.matchMedia === 'function') {
    const displayModeQuery = window.matchMedia('(display-mode: standalone)');
    if (typeof displayModeQuery.addEventListener === 'function') {
      displayModeQuery.addEventListener('change', updateInstallButton);
    }
  }

  /* ---------------------------------------------------------
     PWA: automatic updates, update notice, offline service worker
     --------------------------------------------------------- */

  let isReloading = false;

  function showUpdateBanner() {
    if (!updateBanner) return;
    updateBanner.hidden = false;
  }

  function hideUpdateBanner() {
    if (updateBanner) updateBanner.hidden = true;
  }

  if (updateReloadBtn) {
    updateReloadBtn.addEventListener('click', () => {
      isReloading = true;
      hideUpdateBanner();
      window.location.reload();
    });
  }
  if (updateDismissBtn) updateDismissBtn.addEventListener('click', hideUpdateBanner);

  function askWorkerVersion(worker) {
    return new Promise((resolve) => {
      if (!worker || typeof MessageChannel === 'undefined') {
        resolve(null);
        return;
      }
      try {
        const channel = new MessageChannel();
        const timer = window.setTimeout(() => resolve(null), 1500);
        channel.port1.onmessage = (event) => {
          window.clearTimeout(timer);
          const data = event && event.data;
          resolve(data && data.version ? data.version : null);
          channel.port1.close();
        };
        worker.postMessage({ type: 'GET_VERSION' }, [channel.port2]);
      } catch (error) {
        resolve(null);
      }
    });
  }

  function registerServiceWorker() {
    if (
      !('serviceWorker' in navigator) ||
      (location.protocol !== 'https:' && location.protocol !== 'http:')
    ) {
      return;
    }

    const swContainer = navigator.serviceWorker;
    let updateShown = false;
    let lastCheck = 0;
    const CHECK_INTERVAL = 15 * 60 * 1000;

    swContainer.addEventListener('controllerchange', async () => {
      if (isReloading || updateShown) return;
      // If this page already runs the new version, no reload notice is needed.
      const version = await askWorkerVersion(swContainer.controller);
      if (version && version === APP_VERSION) return;
      updateShown = true;
      showUpdateBanner();
    });

    const activateWaiting = (registration) => {
      if (registration.waiting) {
        registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    };

    const checkForUpdate = (registration, force) => {
      const now = Date.now();
      if (!force && now - lastCheck < CHECK_INTERVAL) return;
      lastCheck = now;
      registration.update().catch(() => {
        // Offline or temporarily unreachable: keep using the cached app shell.
      });
    };

    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('sw.js', { updateViaCache: 'none' })
        .then((registration) => {
          activateWaiting(registration);

          registration.addEventListener('updatefound', () => {
            const newWorker = registration.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && swContainer.controller) {
                // A new version is ready: activate it right away.
                newWorker.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          });

          // Check for a new deployment when the app returns to the foreground,
          // when connectivity returns, and periodically while it stays open.
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') checkForUpdate(registration, false);
          });
          window.addEventListener('online', () => checkForUpdate(registration, true));
          window.setInterval(() => checkForUpdate(registration, false), CHECK_INTERVAL);

          // Also look for a fresh deployment shortly after startup.
          window.setTimeout(() => checkForUpdate(registration, true), 3000);
        })
        .catch(() => {
          // Offline support is an enhancement; ignore registration failures.
        });
    });
  }

  registerServiceWorker();

  /* ---------------------------------------------------------
     Loading screen
     --------------------------------------------------------- */

  function setupLoadingScreen() {
    const loader = document.getElementById('appLoader');
    const MIN_SHOW_MS = 3000;
    const MAX_WAIT_MS = 2400;
    let hidden = false;

    const hide = () => {
      if (hidden) return;
      hidden = true;
      document.body.classList.remove('is-loading');
      if (!loader) return;
      loader.classList.add('is-hidden');
      loader.setAttribute('aria-hidden', 'true');
      window.setTimeout(() => {
        if (loader.parentNode) loader.parentNode.removeChild(loader);
      }, 450);
    };

    const finish = () => {
      const elapsed = performance.now() - APP_STARTED_AT;
      window.setTimeout(hide, Math.max(0, MIN_SHOW_MS - elapsed));
    };

    if (!loader) {
      document.body.classList.remove('is-loading');
      return;
    }

    if (document.readyState === 'complete') {
      finish();
    } else {
      window.addEventListener('load', finish, { once: true });
      // Safety net if an external resource (such as a web font) stalls.
      window.setTimeout(finish, MAX_WAIT_MS);
    }
  }

  setupLoadingScreen();

  /* ---------------------------------------------------------
     Boot
     --------------------------------------------------------- */

  // Every visit starts with a clean, empty calculator.
  // Remove anything saved by older versions that persisted inputs.
  try {
    localStorage.removeItem('tcgc-gwa-calculator-v1');
  } catch (error) {
    // Storage may be unavailable; there is nothing to clear.
  }

  rows = [makeRow()];
  semesters = [makeSemester()];
  if (calcMode) calcMode.value = mode;
  applyModeUI();
  render();
})();
