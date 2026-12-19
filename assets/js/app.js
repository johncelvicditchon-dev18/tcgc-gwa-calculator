(() => {
  'use strict';

  const APP_STARTED_AT = performance.now();
  // Keep in sync with CACHE_VERSION in sw.js on every release.
  const APP_VERSION = 'tcgc-gwa-v26';
  const MAX_UNITS = 30;
  const MAX_PREV_UNITS = 300;
  const GRADE_MIN = 1;
  const GRADE_MAX = 5;
  const MAX_ROWS = 40;

  const rowsEl = document.getElementById('rows');
  const countPill = document.getElementById('countPill');
  const panelStatus = document.getElementById('panelStatus');
  const gwaValue = document.getElementById('gwaValue');
  const gwaRounded = document.getElementById('gwaRounded');
  const gwaDetail = document.getElementById('gwaDetail');
  const scaleMarker = document.getElementById('scaleMarker');
  const computationEmpty = document.getElementById('computationEmpty');
  const tableWrap = document.getElementById('tableWrap');
  const calcTableBody = document.getElementById('calcTableBody');
  const calcTableFoot = document.getElementById('calcTableFoot');
  const summaryNotice = document.getElementById('summaryNotice');
  const toastEl = document.getElementById('toast');
  const mrGwa = document.getElementById('mrGwa');
  const mrUnits = document.getElementById('mrUnits');

  const calcMode = document.getElementById('calcMode');
  const prevPanel = document.getElementById('prevPanel');
  const prevGwaInput = document.getElementById('prevGwa');
  const prevUnitsInput = document.getElementById('prevUnits');
  const prevGwaMsg = document.getElementById('prevGwaMsg');
  const prevUnitsMsg = document.getElementById('prevUnitsMsg');
  const gwaLabel = document.getElementById('gwaLabel');
  const resultLabel = document.getElementById('resultLabel');
  const formulaLabel = document.getElementById('formulaLabel');
  const formulaText = document.getElementById('formulaText');
  const mrLabel = document.getElementById('mrLabel');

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

  let rows = [];
  let idCounter = 0;
  let toastTimer = null;
  let hasCalculated = false;
  let isDirty = false;
  let mode = 'semestral';
  const previous = {
    gwa: '',
    units: '',
    touched: { gwa: false, units: false }
  };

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

  function validatePrevGwa(raw) {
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

  function validatePrevUnits(raw) {
    const text = String(raw ?? '').trim();
    if (!text) return { ok: false, empty: true, message: 'Required' };
    const value = toNumber(text);
    if (Number.isNaN(value)) return { ok: false, empty: false, message: 'Numbers only' };
    if (value <= 0) return { ok: false, empty: false, message: 'Must be above 0' };
    if (value > MAX_PREV_UNITS) return { ok: false, empty: false, message: `Max ${MAX_PREV_UNITS}` };
    return { ok: true, value };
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

  function render(focusTarget) {
    rowsEl.innerHTML = rows.map(rowTemplate).join('');
    rows.forEach((row) => {
      const rowEl = rowsEl.querySelector(`.row[data-id="${row.id}"]`);
      if (rowEl) updateRowUI(rowEl, row);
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

  function updateCountPill() {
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
        !result.ok && (row.touched[field] || raw !== '' || otherRaw !== '');

      input.classList.toggle('is-invalid', showError);
      input.setAttribute('aria-invalid', showError ? 'true' : 'false');
      if (message) message.textContent = showError ? result.message : '';
    });
  }

  /* ---------------------------------------------------------
     Computation
     --------------------------------------------------------- */

  const DEFAULT_EMPTY_TEXT = 'Press Calculate GWA to generate the computation table.';

  function hasRowContent(row) {
    return (
      String(row.subject).trim() !== '' ||
      String(row.grade).trim() !== '' ||
      String(row.units).trim() !== ''
    );
  }

  function renderComputation(stats) {
    const bodyHtml = rows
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

    const resultGwa = stats.isCumulative ? stats.cumulative : stats.gwa;
    const gwaText = formatGwa(resultGwa);
    const totalUnits = stats.isCumulative ? stats.totalUnits : stats.units;
    const totalPoints = stats.isCumulative ? stats.totalPoints : stats.points;

    const previousRow = stats.isCumulative
      ? `
          <tr class="is-previous">
            <td title="Previous academic record">Previous record</td>
            <td class="num">${stats.prevGwaResult.value.toFixed(2)}</td>
            <td class="num">${formatUnits(stats.prevUnitsResult.value)}</td>
            <td class="num">${(stats.prevGwaResult.value * stats.prevUnitsResult.value).toFixed(2)}</td>
          </tr>`
      : '';

    calcTableBody.innerHTML = bodyHtml + previousRow;
    calcTableFoot.innerHTML = `
      <tr>
        <th scope="row">Total</th>
        <td class="num"></td>
        <td class="num">${formatUnits(totalUnits)}</td>
        <td class="num">${totalPoints.toFixed(2)}</td>
      </tr>
      <tr>
        <th scope="row">${stats.isCumulative ? 'Cumulative' : 'GWA'}</th>
        <td class="num" colspan="3">${totalPoints.toFixed(2)} ÷ ${formatUnits(totalUnits)} = ${gwaText}</td>
      </tr>`;

    computationEmpty.hidden = true;
    tableWrap.hidden = false;
    tableWrap.classList.remove('is-stale');
    tableWrap.scrollTop = 0;
  }

  function clearComputation(message) {
    calcTableBody.innerHTML = '';
    calcTableFoot.innerHTML = '';
    tableWrap.hidden = true;
    tableWrap.classList.remove('is-stale');
    computationEmpty.hidden = false;
    computationEmpty.textContent = message || DEFAULT_EMPTY_TEXT;
  }

  function computeStats() {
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

    const gwa = units > 0 ? points / units : null;
    const isCumulative = mode === 'cumulative';

    let prevGwaResult = { ok: false, empty: true };
    let prevUnitsResult = { ok: false, empty: true };
    let prevValid = false;
    let totalUnits = units;
    let totalPoints = points;
    let cumulative = null;

    if (isCumulative) {
      prevGwaResult = validatePrevGwa(previous.gwa);
      prevUnitsResult = validatePrevUnits(previous.units);
      prevValid = prevGwaResult.ok && prevUnitsResult.ok;
      if (prevValid) {
        totalUnits = units + prevUnitsResult.value;
        totalPoints = points + prevGwaResult.value * prevUnitsResult.value;
        cumulative = units > 0 ? totalPoints / totalUnits : null;
      }
    }

    return {
      units,
      points,
      graded,
      pending,
      invalid,
      gwa,
      isCumulative,
      prevGwaResult,
      prevUnitsResult,
      prevValid,
      totalUnits,
      totalPoints,
      cumulative
    };
  }

  function updateSummary() {
    const stats = computeStats();
    const result = stats.isCumulative ? stats.cumulative : stats.gwa;
    const hasGwa = result !== null;
    const rounded = hasGwa ? roundGwa(result) : null;

    updateCountPill();

    if (gwaLabel) gwaLabel.textContent = stats.isCumulative ? 'Cumulative computation' : 'Computation';
    if (resultLabel) resultLabel.textContent = stats.isCumulative ? 'Cumulative GWA' : 'Computed GWA';
    if (mrLabel) {
      mrLabel.textContent = stats.isCumulative ? 'Cumulative GWA' : 'General weighted average';
    }

    // Result display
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
        gwaDetail.textContent = `Previous ${formatUnits(stats.prevUnitsResult.value)} units at ${stats.prevGwaResult.value.toFixed(2)} combined with ${formatUnits(stats.units)} term units.`;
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
        if (!stats.prevValid && stats.units === 0) {
          gwaDetail.textContent = 'Add this term’s grades, plus your previous GWA and completed units.';
        } else if (!stats.prevValid) {
          gwaDetail.textContent = 'Enter your previous GWA and completed units to compute your Cumulative GWA.';
        } else {
          gwaDetail.textContent = 'Add grades for this term to compute your Cumulative GWA.';
        }
      } else {
        gwaDetail.textContent = 'Add a grade to see your weighted average.';
      }
    }

    // Two-decimal label below the computed GWA
    gwaRounded.textContent = `Two decimal places: ${hasGwa ? formatGwaTable(result) : '0.00'}`;

    // Scale marker
    if (hasGwa) {
      const ratio = Math.min(Math.max((rounded - GRADE_MIN) / (GRADE_MAX - GRADE_MIN), 0), 1);
      scaleMarker.style.left = `${(ratio * 100).toFixed(2)}%`;
      scaleMarker.classList.add('is-visible');
    } else {
      scaleMarker.classList.remove('is-visible');
    }

    // Stats
    // Mobile sticky result bar
    mrGwa.textContent = hasGwa ? rounded.toFixed(3) : '0.00';
    if (hasGwa) {
      const displayUnits = stats.isCumulative ? stats.totalUnits : stats.units;
      mrUnits.textContent = `${formatUnits(displayUnits)} units`;
    } else {
      mrUnits.textContent = '0 units';
    }

    // Notices
    if (stats.invalid > 0) {
      const noun = stats.invalid === 1 ? 'entry is' : 'entries are';
      summaryNotice.textContent = `${stats.invalid} ${noun} excluded from the total — check the highlighted grades and units.`;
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

  function updatePrevUI() {
    const gwaResult = validatePrevGwa(previous.gwa);
    const unitsResult = validatePrevUnits(previous.units);
    if (!prevGwaInput || !prevUnitsInput) return { gwaResult, unitsResult };

    const gwaRaw = previous.gwa.trim();
    const unitsRaw = previous.units.trim();
    const showGwaError = !gwaResult.ok && (previous.touched.gwa || gwaRaw !== '' || unitsRaw !== '');
    const showUnitsError = !unitsResult.ok && (previous.touched.units || unitsRaw !== '' || gwaRaw !== '');

    prevGwaInput.classList.toggle('is-invalid', showGwaError);
    prevGwaInput.setAttribute('aria-invalid', showGwaError ? 'true' : 'false');
    if (prevGwaMsg) prevGwaMsg.textContent = showGwaError ? gwaResult.message : '';

    prevUnitsInput.classList.toggle('is-invalid', showUnitsError);
    prevUnitsInput.setAttribute('aria-invalid', showUnitsError ? 'true' : 'false');
    if (prevUnitsMsg) prevUnitsMsg.textContent = showUnitsError ? unitsResult.message : '';

    return { gwaResult, unitsResult };
  }

  function applyModeUI() {
    const isCumulative = mode === 'cumulative';
    if (prevPanel) prevPanel.hidden = !isCumulative;
    if (gwaLabel) gwaLabel.textContent = isCumulative ? 'Cumulative computation' : 'Computation';
    if (resultLabel) resultLabel.textContent = isCumulative ? 'Cumulative GWA' : 'Computed GWA';
    if (mrLabel) mrLabel.textContent = isCumulative ? 'Cumulative GWA' : 'General weighted average';
    if (formulaLabel) formulaLabel.textContent = isCumulative ? 'Cumulative GWA' : 'GWA';
    if (formulaText) {
      formulaText.textContent = isCumulative
        ? '= (previous GWA × previous units + Σ(grade × units)) ÷ total units'
        : '= Σ(grade × units) ÷ Σ units';
    }
    updateCalcBtnLabel();
  }

  function handleModeChange() {
    mode = calcMode && calcMode.value === 'cumulative' ? 'cumulative' : 'semestral';
    hasCalculated = false;
    isDirty = false;
    calcBtn.classList.remove('is-dirty');
    applyModeUI();
    const stats = updateSummary();
    clearComputation(
      mode === 'cumulative'
        ? 'Press Solve Cumulative to generate the computation table.'
        : DEFAULT_EMPTY_TEXT
    );
    if (mode === 'cumulative' && stats.invalid === 0) {
      panelStatus.dataset.tone = 'info';
      panelStatus.textContent = 'Enter your previous GWA and completed units, then solve for your Cumulative GWA.';
    }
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
    if (isDirty) return;
    isDirty = true;
    if (!tableWrap.hidden) tableWrap.classList.add('is-stale');
    calcBtn.classList.add('is-dirty');
    updateCalcBtnLabel();
    panelStatus.dataset.tone = 'info';
    panelStatus.textContent =
      mode === 'cumulative'
        ? 'Inputs changed — press Update result to refresh the cumulative GWA.'
        : 'Inputs changed — press Update GWA to refresh the result.';
  }

  function resetResults() {
    hasCalculated = false;
    isDirty = false;
    calcBtn.classList.remove('is-dirty');
    updateCalcBtnLabel();
    clearComputation(
      mode === 'cumulative'
        ? 'Press Solve Cumulative to generate the computation table.'
        : DEFAULT_EMPTY_TEXT
    );
    updateSummary();
  }

  function calculate() {
    if (mode === 'cumulative') {
      previous.touched.gwa = true;
      previous.touched.units = true;
      updatePrevUI();
    }

    const stats = updateSummary();
    isDirty = false;
    calcBtn.classList.remove('is-dirty');
    updateCalcBtnLabel();

    if (stats.gwa === null) {
      hasCalculated = false;
      clearComputation(
        stats.isCumulative
          ? 'Add units and a grade for at least one subject this term, then press Solve Cumulative.'
          : 'Add units and a grade for at least one subject, then press Calculate GWA.'
      );
      if (stats.invalid === 0) {
        panelStatus.dataset.tone = 'info';
        panelStatus.textContent = stats.isCumulative
          ? 'Add this term’s subjects, then solve for your Cumulative GWA.'
          : 'Add units and a grade for at least one subject, then calculate.';
      }
      toast(
        stats.isCumulative
          ? 'Add units and grades for this term to calculate Cumulative GWA.'
          : 'Add units and grades to calculate your GWA.'
      );
      return;
    }

    if (stats.isCumulative && !stats.prevValid) {
      hasCalculated = false;
      clearComputation('Enter your previous GWA and completed units, then press Solve Cumulative.');
      const hasInvalidPrevious =
        (!stats.prevGwaResult.ok && !stats.prevGwaResult.empty) ||
        (!stats.prevUnitsResult.ok && !stats.prevUnitsResult.empty);
      panelStatus.dataset.tone = hasInvalidPrevious ? 'error' : 'info';
      panelStatus.textContent = hasInvalidPrevious
        ? 'Fix the highlighted previous record fields to compute Cumulative GWA.'
        : 'Enter your previous GWA and completed units to compute Cumulative GWA.';
      toast(panelStatus.textContent);
      if (!stats.prevGwaResult.ok && prevGwaInput) prevGwaInput.focus();
      else if (prevUnitsInput) prevUnitsInput.focus();
      return;
    }

    hasCalculated = true;
    renderComputation(stats);
    const result = stats.isCumulative ? stats.cumulative : stats.gwa;
    const label = modeResultLabel();
    const display = formatGwa(result);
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
    markDirty();
  }

  function hasAnyContent() {
    return rows.some(
      (row) => row.subject.trim() !== '' || row.grade.trim() !== '' || row.units.trim() !== ''
    );
  }

  function hasPreviousContent() {
    return previous.gwa.trim() !== '' || previous.units.trim() !== '';
  }

  async function clearAll() {
    if (hasAnyContent() || (mode === 'cumulative' && hasPreviousContent())) {
      const ok = await customConfirm({
        title: 'Clear all subjects?',
        message:
          mode === 'cumulative'
            ? 'This will remove all subjects, grades, units, your previous record, and the computed result. This cannot be undone.'
            : 'This will remove all subjects, grades, units, and the computed result. This cannot be undone.',
        confirmLabel: 'Clear all',
        tone: 'danger'
      });
      if (!ok) return;
    }
    rows = [makeRow()];
    previous.gwa = '';
    previous.units = '';
    previous.touched.gwa = false;
    previous.touched.units = false;
    if (prevGwaInput) prevGwaInput.value = '';
    if (prevUnitsInput) prevUnitsInput.value = '';
    updatePrevUI();
    render({ id: rows[0].id, field: 'subject' });
    resetResults();
    toast(mode === 'cumulative' ? 'All subjects and previous record cleared.' : 'All subjects cleared.');
  }

  /* ---------------------------------------------------------
     Events
     --------------------------------------------------------- */

  rowsEl.addEventListener('input', (event) => {
    const input = event.target.closest('input[data-field]');
    if (!input) return;

    const rowEl = input.closest('.row');
    const row = rows.find((item) => item.id === rowEl.dataset.id);
    if (!row) return;

    const field = input.dataset.field;
    row[field] = input.value;

    if (field === 'units' || field === 'grade') {
      row.touched[field] = true;
      updateRowUI(rowEl, row);
    }

    updateCountPill();
    markDirty();
  });

  rowsEl.addEventListener('focusout', (event) => {
    const input = event.target.closest('input[data-field]');
    if (!input) return;

    const rowEl = input.closest('.row');
    const row = rows.find((item) => item.id === rowEl.dataset.id);
    if (!row) return;

    const field = input.dataset.field;
    if (field !== 'units' && field !== 'grade') return;

    row.touched[field] = true;

    const result = field === 'units' ? validateUnits(row[field]) : validateGrade(row[field]);
    if (result.ok) {
      // Normalise on blur so entries look consistent.
      const normalised = field === 'units'
        ? String(Math.round(result.value * 100) / 100)
        : result.value.toFixed(2);
      row[field] = normalised;
      input.value = normalised;
    }

    updateRowUI(rowEl, row);
    updateCountPill();
    markDirty();
  });

  rowsEl.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="delete"]');
    if (!button) return;
    const rowEl = button.closest('.row');
    if (!rowEl) return;
    removeRow(rowEl.dataset.id);
  });

  rowsEl.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    const input = event.target.closest('input[data-field]');
    if (!input) return;

    const rowEl = input.closest('.row');
    const row = rows.find((item) => item.id === rowEl.dataset.id);
    if (!row) return;

    // Grade is followed by units in the row, so Enter moves to units.
    if (input.dataset.field === 'grade') {
      event.preventDefault();
      const unitsInput = rowEl.querySelector('[data-field="units"]');
      if (unitsInput) unitsInput.focus();
      return;
    }

    if (input.dataset.field !== 'units') return;

    const unitsResult = validateUnits(row.units);
    const gradeResult = validateGrade(row.grade);
    if (!unitsResult.ok || !gradeResult.ok) return;

    event.preventDefault();
    if (rows.length >= MAX_ROWS) {
      toast(`You can add up to ${MAX_ROWS} subjects at a time.`);
      return;
    }
    addRow();
  });

  addBtn.addEventListener('click', () => addRow());
  clearBtn.addEventListener('click', clearAll);
  calcBtn.addEventListener('click', calculate);

  if (calcMode) calcMode.addEventListener('change', handleModeChange);

  if (prevGwaInput) {
    prevGwaInput.addEventListener('input', () => {
      previous.gwa = prevGwaInput.value;
      updatePrevUI();
      markDirty();
    });
    prevGwaInput.addEventListener('focusout', () => {
      previous.touched.gwa = true;
      const result = validatePrevGwa(previous.gwa);
      if (result.ok) {
        const normalised = result.value.toFixed(2);
        previous.gwa = normalised;
        prevGwaInput.value = normalised;
      }
      updatePrevUI();
      markDirty();
    });
  }

  if (prevUnitsInput) {
    prevUnitsInput.addEventListener('input', () => {
      previous.units = prevUnitsInput.value;
      updatePrevUI();
      markDirty();
    });
    prevUnitsInput.addEventListener('focusout', () => {
      previous.touched.units = true;
      const result = validatePrevUnits(previous.units);
      if (result.ok) {
        const normalised = formatUnits(result.value);
        previous.units = normalised;
        prevUnitsInput.value = normalised;
      }
      updatePrevUI();
      markDirty();
    });
  }

  [prevGwaInput, prevUnitsInput].forEach((input) => {
    if (!input) return;
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      calculate();
    });
  });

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
  if (calcMode) calcMode.value = mode;
  applyModeUI();
  render();
})();
