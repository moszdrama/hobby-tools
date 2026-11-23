// Smart Loan Calculator (Effective Rate / ลดต้นลดดอก)
(() => {
  'use strict';

  // --- Application State ---
  const state = {
    loanAmountInput: '1000000',
    interestRateInput: '5.5',
    termYearsInput: '30',
    termMonthsInput: '',
    extraPaymentInput: '2000',
    extraStartMonthInput: '1',
    isLumpSum: false,
    activeTab: 'monthly', // 'monthly' | 'yearly'
    customExtras: {}, // { [month]: amount }
    editingMonth: null,
    editExtraVal: '',
  };

  let lastResults = null;

  // --- DOM Elements ---
  const els = {
    inputLoanAmount: document.getElementById('input-loan-amount'),
    inputInterestRate: document.getElementById('input-interest-rate'),
    inputTermYears: document.getElementById('input-term-years'),
    inputTermMonths: document.getElementById('input-term-months'),
    inputExtraPayment: document.getElementById('input-extra-payment'),
    inputExtraStartMonth: document.getElementById('input-extra-start-month'),

    badgeLoanAmount: document.getElementById('badge-loan-amount'),
    badgeTotalTerm: document.getElementById('badge-total-term'),
    badgeExtraPayment: document.getElementById('badge-extra-payment'),
    badgeExtraStartDuration: document.getElementById('badge-extra-start-duration'),
    labelExtraPayment: document.getElementById('label-extra-payment'),

    btnAdd500k: document.getElementById('btn-add-500k'),
    btnModeMonthly: document.getElementById('btn-mode-monthly'),
    btnModeLumpSum: document.getElementById('btn-mode-lumpsum'),
    btnResetCustomExtras: document.getElementById('btn-reset-custom-extras'),
    btnExportCsv: document.getElementById('btn-export-csv'),
    btnTabMonthly: document.getElementById('btn-tab-monthly'),
    btnTabYearly: document.getElementById('btn-tab-yearly'),

    customExtrasAlert: document.getElementById('custom-extras-alert'),
    customExtrasCountText: document.getElementById('custom-extras-count-text'),

    highlightBanner: document.getElementById('highlight-banner'),
    bannerMonthsSaved: document.getElementById('banner-months-saved'),
    bannerInterestSaved: document.getElementById('banner-interest-saved'),
    bannerActualDuration: document.getElementById('banner-actual-duration'),

    metricStandardPmt: document.getElementById('metric-standard-pmt'),
    metricActualMonthlyPmt: document.getElementById('metric-actual-monthly-pmt'),
    metricTotalInterest: document.getElementById('metric-total-interest'),
    metricInterestSavedSub: document.getElementById('metric-interest-saved-sub'),
    metricTotalPaid: document.getElementById('metric-total-paid'),
    metricTotalPaidSub: document.getElementById('metric-total-paid-sub'),
    metricActualTerm: document.getElementById('metric-actual-term'),
    metricActualTermSub: document.getElementById('metric-actual-term-sub'),

    donutPrincipalArc: document.getElementById('donut-principal-arc'),
    donutInterestArc: document.getElementById('donut-interest-arc'),
    donutPrincipalPct: document.getElementById('donut-principal-pct'),
    legendPrincipal: document.getElementById('legend-principal'),
    legendInterest: document.getElementById('legend-interest'),

    barNormalLabel: document.getElementById('bar-normal-label'),
    barNormalTotal: document.getElementById('bar-normal-total'),
    barNormalPrincipal: document.getElementById('bar-normal-principal'),
    barNormalInterest: document.getElementById('bar-normal-interest'),
    barNormalPrincipalSub: document.getElementById('bar-normal-principal-sub'),
    barNormalInterestSub: document.getElementById('bar-normal-interest-sub'),

    barActualLabel: document.getElementById('bar-actual-label'),
    barActualTotal: document.getElementById('bar-actual-total'),
    barActualPrincipal: document.getElementById('bar-actual-principal'),
    barActualInterest: document.getElementById('bar-actual-interest'),
    barActualPrincipalSub: document.getElementById('bar-actual-principal-sub'),
    barActualInterestSub: document.getElementById('bar-actual-interest-sub'),

    comparisonSavedRow: document.getElementById('comparison-saved-row'),
    comparisonSavedBadge: document.getElementById('comparison-saved-badge'),

    trajectoryNormalLine: document.getElementById('trajectory-normal-line'),
    trajectoryActualLine: document.getElementById('trajectory-actual-line'),
    trajectoryMidLabel: document.getElementById('trajectory-mid-label'),

    tableMonthly: document.getElementById('table-monthly'),
    tableYearly: document.getElementById('table-yearly'),
    tbodyMonthly: document.getElementById('tbody-monthly'),
    tbodyYearly: document.getElementById('tbody-yearly'),
    tableFooterSummary: document.getElementById('table-footer-summary'),
  };

  // --- Safe Value Parsing ---
  function getParsedInputs() {
    const rawLoan = parseFloat(String(state.loanAmountInput).replace(/,/g, ''));
    const loanAmount = isNaN(rawLoan) || rawLoan <= 0 ? 1000000 : rawLoan;

    const rawRate = parseFloat(state.interestRateInput);
    const interestRate = isNaN(rawRate) || rawRate < 0 ? 5.5 : rawRate;

    const years = parseFloat(state.termYearsInput);
    const months = parseFloat(state.termMonthsInput);
    const safeYears = isNaN(years) || years < 0 ? 0 : years;
    const safeMonths = isNaN(months) || months < 0 ? 0 : months;
    const total = Math.round(safeYears * 12 + safeMonths);
    const totalTermMonths = total <= 0 ? 360 : total;

    const rawExtra = parseFloat(String(state.extraPaymentInput).replace(/,/g, ''));
    const defaultExtraPayment = isNaN(rawExtra) || rawExtra < 0 ? 0 : rawExtra;

    const rawStart = parseInt(state.extraStartMonthInput, 10);
    const extraStartMonth = isNaN(rawStart) || rawStart < 1 ? 1 : rawStart;

    return {
      loanAmount,
      interestRate,
      totalTermMonths,
      defaultExtraPayment,
      extraStartMonth,
    };
  }

  // --- Formatting Helpers ---
  function formatDurationThai(totalMonths) {
    if (!totalMonths || totalMonths <= 0) return '0 เดือน';
    const years = Math.floor(totalMonths / 12);
    const months = Math.round(totalMonths % 12);
    if (years === 0) return `${months} เดือน`;
    if (months === 0) return `${years} ปี`;
    return `${years} ปี ${months} เดือน`;
  }

  function formatBaht(num) {
    if (isNaN(num)) return '0.00';
    return Number(num).toLocaleString('th-TH', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  function formatShortBaht(num) {
    if (num >= 1000000) return `${(num / 1000000).toFixed(2)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(0)}k`;
    return Number(num).toLocaleString('th-TH');
  }

  // --- Core Calculation: Effective Rate & Amortization ---
  function calculateLoan(inputs) {
    const {
      loanAmount,
      interestRate,
      totalTermMonths,
      defaultExtraPayment,
      extraStartMonth,
    } = inputs;

    const monthlyRate = interestRate / 100 / 12;

    // Standard PMT formula: P * r * (1+r)^n / ((1+r)^n - 1)
    let standardMonthlyPayment = 0;
    if (monthlyRate === 0) {
      standardMonthlyPayment = loanAmount / totalTermMonths;
    } else {
      const factor = Math.pow(1 + monthlyRate, totalTermMonths);
      standardMonthlyPayment = (loanAmount * (monthlyRate * factor)) / (factor - 1);
    }
    const basePmt = Math.ceil(standardMonthlyPayment);

    // --- Scenario 1: Normal Schedule (No Extra Payment) ---
    let normalBalance = loanAmount;
    let normalTotalInterest = 0;
    const normalSchedule = [];
    let m = 1;
    while (normalBalance > 0.001 && m <= 1200) {
      const interest = normalBalance * monthlyRate;
      let pmt = basePmt;
      if (normalBalance + interest < pmt) {
        pmt = normalBalance + interest;
      }
      const principalPaid = pmt - interest;
      const endBalance = Math.max(0, normalBalance - principalPaid);
      normalTotalInterest += interest;

      normalSchedule.push({
        month: m,
        startBalance: normalBalance,
        interest,
        principalPaid,
        totalPayment: pmt,
        endBalance,
      });

      normalBalance = endBalance;
      m++;
    }
    const normalMonthsCount = normalSchedule.length;

    // --- Scenario 2: With Extra Payment (Effective Rate Reduction) ---
    let actualBalance = loanAmount;
    let actualTotalInterest = 0;
    let actualTotalPaid = 0;
    let actualTotalExtra = 0;
    const actualSchedule = [];
    let curMonth = 1;

    while (actualBalance > 0.001 && curMonth <= 1200) {
      const interest = actualBalance * monthlyRate;

      let extraThisMonth = 0;
      if (state.customExtras[curMonth] !== undefined) {
        extraThisMonth = Number(state.customExtras[curMonth]) || 0;
      } else if (state.isLumpSum) {
        extraThisMonth = curMonth === extraStartMonth ? defaultExtraPayment : 0;
      } else {
        extraThisMonth = curMonth >= extraStartMonth ? defaultExtraPayment : 0;
      }

      let plannedPmt = basePmt + extraThisMonth;
      if (actualBalance + interest < plannedPmt) {
        plannedPmt = actualBalance + interest;
      }

      const totalPaidThisMonth = plannedPmt;
      const principalPaid = Math.max(0, totalPaidThisMonth - interest);
      const endBalance = Math.max(0, actualBalance - principalPaid);

      actualTotalInterest += interest;
      actualTotalPaid += totalPaidThisMonth;
      actualTotalExtra += Math.max(0, totalPaidThisMonth - basePmt);

      actualSchedule.push({
        month: curMonth,
        year: Math.ceil(curMonth / 12),
        monthInYear: ((curMonth - 1) % 12) + 1,
        startBalance: actualBalance,
        interest,
        principalPaid,
        extraPaid: Math.max(0, totalPaidThisMonth - basePmt),
        totalPayment: totalPaidThisMonth,
        endBalance,
      });

      actualBalance = endBalance;
      curMonth++;
    }

    const actualMonthsCount = actualSchedule.length;
    const monthsSaved = Math.max(0, normalMonthsCount - actualMonthsCount);
    const interestSaved = Math.max(0, normalTotalInterest - actualTotalInterest);

    // Grouping by Year
    const yearlySummary = [];
    actualSchedule.forEach((item) => {
      const yIndex = item.year - 1;
      if (!yearlySummary[yIndex]) {
        yearlySummary[yIndex] = {
          year: item.year,
          startBalance: item.startBalance,
          principalPaid: 0,
          interestPaid: 0,
          extraPaid: 0,
          totalPaid: 0,
          endBalance: 0,
          monthsCount: 0,
        };
      }
      yearlySummary[yIndex].principalPaid += item.principalPaid;
      yearlySummary[yIndex].interestPaid += item.interestPaid;
      yearlySummary[yIndex].extraPaid += item.extraPaid;
      yearlySummary[yIndex].totalPaid += item.totalPayment;
      yearlySummary[yIndex].endBalance = item.endBalance;
      yearlySummary[yIndex].monthsCount += 1;
    });

    return {
      standardMonthlyPayment: basePmt,
      normalMonthsCount,
      normalTotalInterest,
      normalTotalPayment: loanAmount + normalTotalInterest,
      actualMonthsCount,
      actualTotalInterest,
      actualTotalPaid,
      actualTotalExtra,
      monthsSaved,
      interestSaved,
      actualSchedule,
      normalSchedule,
      yearlySummary,
    };
  }

  // --- SVG Check Circle Icon Markup (inline for fast table rendering) ---
  const CHECK_ICON_SVG =
    '<svg class="w-3.5 h-3.5 inline-block" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>';

  // --- Render UI ---
  function render() {
    const inputs = getParsedInputs();
    const res = calculateLoan(inputs);
    lastResults = res;

    // 1. Update Input Badges & Active Preset Chips
    els.badgeLoanAmount.textContent = `${formatBaht(inputs.loanAmount)} ฿`;
    els.badgeTotalTerm.textContent = `${inputs.totalTermMonths} งวด (${formatDurationThai(inputs.totalTermMonths)})`;
    els.badgeExtraPayment.textContent = `+฿${formatBaht(inputs.defaultExtraPayment)}`;
    els.badgeExtraStartDuration.textContent = `(${formatDurationThai(inputs.extraStartMonth)})`;
    els.inputExtraStartMonth.max = String(inputs.totalTermMonths);

    els.labelExtraPayment.textContent = state.isLumpSum
      ? 'จำนวนเงินที่โปะก้อนเดียว (บาท)'
      : 'จำนวนเงินที่โปะเพิ่มต่อเดือน (บาท)';

    // Mode toggle classes
    if (!state.isLumpSum) {
      els.btnModeMonthly.className = 'py-2 rounded-xl transition-all bg-white text-[#1A73E8] material-shadow-sm';
      els.btnModeLumpSum.className = 'py-2 rounded-xl transition-all text-slate-600 hover:text-slate-900';
    } else {
      els.btnModeMonthly.className = 'py-2 rounded-xl transition-all text-slate-600 hover:text-slate-900';
      els.btnModeLumpSum.className = 'py-2 rounded-xl transition-all bg-white text-[#1A73E8] material-shadow-sm';
    }

    // Rate preset chip active states
    const parsedRate = parseFloat(state.interestRateInput);
    document.querySelectorAll('.rate-preset-btn').forEach((btn) => {
      const rate = parseFloat(btn.dataset.rate);
      if (parsedRate === rate) {
        btn.className = 'rate-preset-btn text-xs px-2.5 py-1 rounded-lg transition-colors font-medium bg-[#1A73E8] text-white';
      } else {
        btn.className = 'rate-preset-btn text-xs px-2.5 py-1 rounded-lg transition-colors font-medium bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-[#1A73E8]';
      }
    });

    // Year preset chip active states
    const parsedYears = parseFloat(state.termYearsInput);
    const parsedMonths = parseFloat(state.termMonthsInput);
    const isZeroMonths = !state.termMonthsInput || parsedMonths === 0;
    document.querySelectorAll('.year-preset-btn').forEach((btn) => {
      const y = parseFloat(btn.dataset.years);
      if (parsedYears === y && isZeroMonths) {
        btn.className = 'year-preset-btn text-xs px-2.5 py-1 rounded-lg transition-colors font-medium bg-[#1A73E8] text-white';
      } else {
        btn.className = 'year-preset-btn text-xs px-2.5 py-1 rounded-lg transition-colors font-medium bg-slate-100 text-slate-600 hover:bg-blue-50';
      }
    });

    // Custom extras alert
    const customCount = Object.keys(state.customExtras).length;
    if (customCount > 0) {
      els.customExtrasAlert.classList.remove('hidden');
      els.customExtrasCountText.textContent = `มีการแก้ไขยอดโปะเฉพาะงวด (${customCount} งวด)`;
    } else {
      els.customExtrasAlert.classList.add('hidden');
    }

    // 2. Highlight Banner
    if (res.monthsSaved > 0) {
      els.highlightBanner.classList.remove('hidden');
      els.bannerMonthsSaved.textContent = formatDurationThai(res.monthsSaved);
      els.bannerInterestSaved.textContent = `฿${formatBaht(res.interestSaved)}`;
      els.bannerActualDuration.textContent = formatDurationThai(res.actualMonthsCount);
    } else {
      els.highlightBanner.classList.add('hidden');
    }

    // 3. Summary Metric Cards
    els.metricStandardPmt.textContent = `฿${formatBaht(res.standardMonthlyPayment)}`;
    els.metricActualMonthlyPmt.textContent = `฿${formatBaht(
      res.standardMonthlyPayment + (!state.isLumpSum ? inputs.defaultExtraPayment : 0)
    )}`;

    els.metricTotalInterest.textContent = `฿${formatBaht(res.actualTotalInterest)}`;
    if (res.interestSaved > 0 && res.normalTotalInterest > 0) {
      const pctSaved = ((res.interestSaved / res.normalTotalInterest) * 100).toFixed(1);
      els.metricInterestSavedSub.innerHTML = `<span class="text-teal-600 font-semibold">ประหยัดได้ ฿${formatBaht(res.interestSaved)} (${pctSaved}%)</span>`;
    } else {
      els.metricInterestSavedSub.innerHTML = '<span>ไม่มีการประหยัด (ผ่อนตามตารางเดิม)</span>';
    }

    els.metricTotalPaid.textContent = `฿${formatBaht(res.actualTotalPaid)}`;
    els.metricTotalPaidSub.textContent = `(เงินต้น ฿${formatBaht(inputs.loanAmount)} + ดอกเบี้ย ฿${formatBaht(res.actualTotalInterest)})`;

    els.metricActualTerm.textContent = formatDurationThai(res.actualMonthsCount);
    els.metricActualTermSub.textContent = `จากเดิม ${formatDurationThai(inputs.totalTermMonths)} (${res.actualMonthsCount} งวด)`;

    // 4. Donut Chart
    const principal = inputs.loanAmount;
    const interest = res.actualTotalInterest;
    const total = principal + interest;
    const principalPct = total > 0 ? (principal / total) * 100 : 50;
    const interestPct = total > 0 ? (interest / total) * 100 : 50;
    const r = 58;
    const c = 2 * Math.PI * r;
    const principalStroke = (principalPct / 100) * c;
    const interestStroke = (interestPct / 100) * c;

    els.donutPrincipalArc.setAttribute('stroke-dasharray', `${principalStroke} ${c}`);
    els.donutInterestArc.setAttribute('stroke-dasharray', `${interestStroke} ${c}`);
    els.donutInterestArc.setAttribute('stroke-dashoffset', `${-principalStroke}`);
    els.donutPrincipalPct.textContent = `${principalPct.toFixed(0)}%`;
    els.legendPrincipal.textContent = `฿${formatBaht(principal)}`;
    els.legendInterest.textContent = `฿${formatBaht(interest)}`;

    // 5. Progress Comparison Bars
    els.barNormalLabel.textContent = `ผ่อนตามสัญญาเดิม (${formatDurationThai(res.normalMonthsCount)})`;
    els.barNormalTotal.textContent = `฿${formatBaht(res.normalTotalPayment)}`;
    const normPrincipalW = res.normalTotalPayment > 0 ? (principal / res.normalTotalPayment) * 100 : 100;
    const normInterestW = res.normalTotalPayment > 0 ? (res.normalTotalInterest / res.normalTotalPayment) * 100 : 0;
    els.barNormalPrincipal.style.width = `${normPrincipalW}%`;
    els.barNormalInterest.style.width = `${normInterestW}%`;
    els.barNormalPrincipalSub.textContent = `เงินต้น ฿${formatShortBaht(principal)}`;
    els.barNormalInterestSub.textContent = `ดอกเบี้ย ฿${formatShortBaht(res.normalTotalInterest)}`;

    els.barActualLabel.textContent = `ผ่อนแบบโปะเพิ่ม (${formatDurationThai(res.actualMonthsCount)})`;
    els.barActualTotal.textContent = `฿${formatBaht(res.actualTotalPaid)}`;
    const actPrincipalW = res.actualTotalPaid > 0 ? (principal / res.actualTotalPaid) * 100 : 100;
    const actInterestW = res.actualTotalPaid > 0 ? (res.actualTotalInterest / res.actualTotalPaid) * 100 : 0;
    els.barActualPrincipal.style.width = `${actPrincipalW}%`;
    els.barActualInterest.style.width = `${actInterestW}%`;
    els.barActualPrincipalSub.textContent = `เงินต้น ฿${formatShortBaht(principal)}`;
    els.barActualInterestSub.textContent = `ดอกเบี้ยลดเหลือ ฿${formatShortBaht(res.actualTotalInterest)}`;

    if (res.monthsSaved > 0) {
      els.comparisonSavedRow.classList.remove('hidden');
      els.comparisonSavedBadge.textContent = `${formatDurationThai(res.monthsSaved)} (${res.monthsSaved} งวด)`;
    } else {
      els.comparisonSavedRow.classList.add('hidden');
    }

    // 6. Trajectory Timeline Chart
    const maxMonths = res.normalMonthsCount || 360;
    const pointsActual = res.actualSchedule;
    const pointsNormal = res.normalSchedule;
    const sampleCount = 30;
    const step = Math.max(1, Math.floor(maxMonths / sampleCount));
    const normalSvgPoints = [];
    const actualSvgPoints = [];

    for (let i = 0; i <= maxMonths; i += step) {
      const norm = pointsNormal[Math.min(i, pointsNormal.length - 1)] || { endBalance: 0 };
      const act = pointsActual[Math.min(i, pointsActual.length - 1)] || { endBalance: 0 };

      const x = (i / maxMonths) * 100;
      const yNorm = 100 - (norm.endBalance / principal) * 100;
      const yAct = 100 - (act.endBalance / principal) * 100;

      normalSvgPoints.push(`${x.toFixed(2)},${yNorm.toFixed(2)}`);
      actualSvgPoints.push(`${x.toFixed(2)},${yAct.toFixed(2)}`);
    }
    normalSvgPoints.push('100,100');
    actualSvgPoints.push('100,100');

    els.trajectoryNormalLine.setAttribute('points', normalSvgPoints.join(' '));
    els.trajectoryActualLine.setAttribute('points', actualSvgPoints.join(' '));
    els.trajectoryMidLabel.textContent = `งวดที่ ${Math.round(res.normalMonthsCount / 2)}`;

    // 7. Table Tabs & Content
    els.btnTabMonthly.textContent = `รายงวด (${res.actualMonthsCount} งวด)`;
    els.btnTabYearly.textContent = `สรุปรายปี (${res.yearlySummary.length} ปี)`;

    if (state.activeTab === 'monthly') {
      els.btnTabMonthly.className = 'px-4 py-2 rounded-xl transition-all bg-white text-[#1A73E8] material-shadow-sm';
      els.btnTabYearly.className = 'px-4 py-2 rounded-xl transition-all text-slate-600 hover:text-slate-900';
      els.tableMonthly.classList.remove('hidden');
      els.tableYearly.classList.add('hidden');
      renderMonthlyTable(res.actualSchedule);
    } else {
      els.btnTabMonthly.className = 'px-4 py-2 rounded-xl transition-all text-slate-600 hover:text-slate-900';
      els.btnTabYearly.className = 'px-4 py-2 rounded-xl transition-all bg-white text-[#1A73E8] material-shadow-sm';
      els.tableMonthly.classList.add('hidden');
      els.tableYearly.classList.remove('hidden');
      renderYearlyTable(res.yearlySummary);
    }

    els.tableFooterSummary.textContent = `ยอดรวมทั้งสิ้น ${res.actualMonthsCount} งวด (${formatDurationThai(res.actualMonthsCount)})`;
  }

  function renderMonthlyTable(schedule) {
    const html = schedule
      .map((row) => {
        const isCustom = state.customExtras[row.month] !== undefined;
        const isYearEnd = row.month % 12 === 0;
        const isPaidOff = row.endBalance === 0;

        const rowClass = [
          'hover:bg-blue-50/40 transition-colors',
          isYearEnd ? 'bg-slate-50/60 font-semibold' : '',
          isPaidOff ? 'bg-teal-50/60 font-bold text-teal-900' : '',
        ].join(' ');

        const extraCell =
          row.extraPaid > 0
            ? `<span class="px-2 py-0.5 rounded-md ${isCustom ? 'bg-purple-100 text-purple-700' : 'bg-teal-50'}">+฿${formatBaht(row.extraPaid)}</span>`
            : '<span class="text-slate-300">-</span>';

        const balanceCell = isPaidOff
          ? `<span class="inline-flex items-center gap-1 text-teal-600 bg-teal-100/80 px-2 py-0.5 rounded-full text-xs">${CHECK_ICON_SVG} หมดหนี้</span>`
          : `฿${formatBaht(row.endBalance)}`;

        let actionCell;
        if (state.editingMonth === row.month) {
          actionCell = `
            <div class="flex items-center justify-center gap-1">
              <input
                type="number"
                data-edit-input="${row.month}"
                value="${state.editExtraVal}"
                placeholder="บาท"
                class="w-20 px-2 py-1 text-xs border border-blue-400 rounded-lg focus:outline-none bg-white text-slate-800"
              />
              <button
                type="button"
                data-save-month="${row.month}"
                class="px-2 py-1 rounded-md bg-[#1A73E8] text-white hover:bg-blue-600 text-xs font-bold"
                title="บันทึก"
              >✓</button>
            </div>
          `;
        } else {
          actionCell = `
            <button
              type="button"
              data-edit-month="${row.month}"
              data-current-extra="${row.extraPaid || ''}"
              class="text-[11px] px-2 py-1 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-[#1A73E8] transition-colors whitespace-nowrap"
            >${isCustom ? 'แก้ไขแล้ว' : 'ระบุยอด'}</button>
          `;
        }

        return `
          <tr class="${rowClass}">
            <td class="py-3 px-4 whitespace-nowrap">
              <div class="flex items-center gap-1.5">
                <span class="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center text-xs font-bold text-slate-700">${row.month}</span>
                <span class="text-[11px] text-slate-400">(ปีที่ ${row.year} ด.${row.monthInYear})</span>
              </div>
            </td>
            <td class="py-3 px-4 text-right font-mono whitespace-nowrap">฿${formatBaht(row.startBalance)}</td>
            <td class="py-3 px-4 text-right font-mono text-amber-600 font-semibold whitespace-nowrap">฿${formatBaht(row.interest)}</td>
            <td class="py-3 px-4 text-right font-mono text-[#1A73E8] font-semibold whitespace-nowrap">฿${formatBaht(row.principalPaid)}</td>
            <td class="py-3 px-4 text-right font-mono text-teal-700 whitespace-nowrap">${extraCell}</td>
            <td class="py-3 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">฿${formatBaht(row.totalPayment)}</td>
            <td class="py-3 px-4 text-right font-mono font-bold whitespace-nowrap">${balanceCell}</td>
            <td class="py-3 px-3 text-center whitespace-nowrap">${actionCell}</td>
          </tr>
        `;
      })
      .join('');

    els.tbodyMonthly.innerHTML = html;

    // Auto-focus inline edit input if active
    if (state.editingMonth !== null) {
      const input = els.tbodyMonthly.querySelector(`input[data-edit-input="${state.editingMonth}"]`);
      if (input) {
        input.focus();
        input.select();
      }
    }
  }

  function renderYearlyTable(yearlySummary) {
    const html = yearlySummary
      .map((yRow) => {
        const isPaidOff = yRow.endBalance === 0;
        const rowClass = `hover:bg-blue-50/40 transition-colors ${
          isPaidOff ? 'bg-teal-50/60 font-bold text-teal-900' : ''
        }`;

        const balanceCell = isPaidOff
          ? `<span class="inline-flex items-center gap-1 text-teal-600 bg-teal-100/80 px-2.5 py-0.5 rounded-full text-xs">${CHECK_ICON_SVG} ปลดหนี้สมบูรณ์</span>`
          : `฿${formatBaht(yRow.endBalance)}`;

        return `
          <tr class="${rowClass}">
            <td class="py-3.5 px-4 whitespace-nowrap">
              <span class="font-bold text-slate-800">ปีที่ ${yRow.year}</span>
              <span class="text-[11px] text-slate-400 ml-1.5">(${yRow.monthsCount} งวด)</span>
            </td>
            <td class="py-3.5 px-4 text-right font-mono whitespace-nowrap">฿${formatBaht(yRow.startBalance)}</td>
            <td class="py-3.5 px-4 text-right font-mono text-amber-600 font-semibold whitespace-nowrap">฿${formatBaht(yRow.interestPaid)}</td>
            <td class="py-3.5 px-4 text-right font-mono text-[#1A73E8] font-semibold whitespace-nowrap">฿${formatBaht(yRow.principalPaid)}</td>
            <td class="py-3.5 px-4 text-right font-mono text-teal-700 whitespace-nowrap">${yRow.extraPaid > 0 ? `+฿${formatBaht(yRow.extraPaid)}` : '-'}</td>
            <td class="py-3.5 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">฿${formatBaht(yRow.totalPaid)}</td>
            <td class="py-3.5 px-4 text-right font-mono font-bold whitespace-nowrap">${balanceCell}</td>
          </tr>
        `;
      })
      .join('');

    els.tbodyYearly.innerHTML = html;
  }

  // --- Handlers ---
  function saveCustomExtra(month) {
    const val = parseFloat(state.editExtraVal);
    if (!isNaN(val) && val >= 0) {
      state.customExtras[month] = val;
    }
    state.editingMonth = null;
    state.editExtraVal = '';
    render();
  }

  function exportCSV() {
    if (!lastResults) return;
    const headers = ['งวดที่,ยอดหนี้ต้นงวด,ดอกเบี้ย,เงินต้น,โปะเพิ่ม,ยอดผ่อนรวม,ยอดหนี้คงเหลือ'];
    const rows = lastResults.actualSchedule.map(
      (r) =>
        `${r.month},${r.startBalance.toFixed(2)},${r.interest.toFixed(2)},${r.principalPaid.toFixed(2)},${r.extraPaid.toFixed(2)},${r.totalPayment.toFixed(2)},${r.endBalance.toFixed(2)}`
    );
    const blob = new Blob(['\uFEFF' + headers.concat(rows).join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'ตารางผ่อนชำระ_EffectiveRate.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // --- Bind Events ---
  function bindEvents() {
    els.inputLoanAmount.addEventListener('input', (e) => {
      state.loanAmountInput = e.target.value;
      render();
    });

    els.inputInterestRate.addEventListener('input', (e) => {
      state.interestRateInput = e.target.value;
      render();
    });

    els.inputTermYears.addEventListener('input', (e) => {
      state.termYearsInput = e.target.value;
      render();
    });

    els.inputTermMonths.addEventListener('input', (e) => {
      state.termMonthsInput = e.target.value;
      render();
    });

    els.inputExtraPayment.addEventListener('input', (e) => {
      state.extraPaymentInput = e.target.value;
      render();
    });

    els.inputExtraStartMonth.addEventListener('input', (e) => {
      state.extraStartMonthInput = e.target.value;
      render();
    });

    // Amount presets
    document.querySelectorAll('.amount-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.loanAmountInput = btn.dataset.amount;
        els.inputLoanAmount.value = state.loanAmountInput;
        render();
      });
    });

    els.btnAdd500k.addEventListener('click', () => {
      const current = parseFloat(String(state.loanAmountInput).replace(/,/g, '')) || 0;
      state.loanAmountInput = String(current + 500000);
      els.inputLoanAmount.value = state.loanAmountInput;
      render();
    });

    // Rate presets
    document.querySelectorAll('.rate-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.interestRateInput = btn.dataset.rate;
        els.inputInterestRate.value = state.interestRateInput;
        render();
      });
    });

    // Year presets
    document.querySelectorAll('.year-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.termYearsInput = btn.dataset.years;
        state.termMonthsInput = '0';
        els.inputTermYears.value = state.termYearsInput;
        els.inputTermMonths.value = state.termMonthsInput;
        render();
      });
    });

    // Prepayment mode switch
    els.btnModeMonthly.addEventListener('click', () => {
      state.isLumpSum = false;
      render();
    });

    els.btnModeLumpSum.addEventListener('click', () => {
      state.isLumpSum = true;
      render();
    });

    // Extra payment presets
    document.querySelectorAll('.extra-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.extraPaymentInput = btn.dataset.extra;
        els.inputExtraPayment.value = state.extraPaymentInput;
        render();
      });
    });

    // Reset custom extras
    els.btnResetCustomExtras.addEventListener('click', () => {
      state.customExtras = {};
      state.editingMonth = null;
      state.editExtraVal = '';
      render();
    });

    // CSV export
    els.btnExportCsv.addEventListener('click', exportCSV);

    // Table tabs
    els.btnTabMonthly.addEventListener('click', () => {
      state.activeTab = 'monthly';
      render();
    });

    els.btnTabYearly.addEventListener('click', () => {
      state.activeTab = 'yearly';
      render();
    });

    // Event delegation for inline custom extra editing in Monthly Table
    els.tbodyMonthly.addEventListener('click', (e) => {
      const editBtn = e.target.closest('button[data-edit-month]');
      if (editBtn) {
        state.editingMonth = parseInt(editBtn.dataset.editMonth, 10);
        state.editExtraVal = editBtn.dataset.currentExtra || '';
        render();
        return;
      }

      const saveBtn = e.target.closest('button[data-save-month]');
      if (saveBtn) {
        const month = parseInt(saveBtn.dataset.saveMonth, 10);
        saveCustomExtra(month);
      }
    });

    els.tbodyMonthly.addEventListener('input', (e) => {
      if (e.target.matches('input[data-edit-input]')) {
        state.editExtraVal = e.target.value;
      }
    });

    els.tbodyMonthly.addEventListener('keydown', (e) => {
      if (e.target.matches('input[data-edit-input]')) {
        if (e.key === 'Enter') {
          const month = parseInt(e.target.dataset.editInput, 10);
          saveCustomExtra(month);
        } else if (e.key === 'Escape') {
          state.editingMonth = null;
          state.editExtraVal = '';
          render();
        }
      }
    });
  }

  // --- Initialize ---
  function init() {
    if (window.lucide) {
      window.lucide.createIcons();
    }
    bindEvents();
    render();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
