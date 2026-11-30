// Mortgage & Credit Insurance Comparator (เปรียบเทียบสินเชื่อบ้าน & ประกันคุ้มครองวงเงินกู้)
(() => {
  'use strict';

  const KRUNGTHAI_PRESET = {
    houseLoan: 2890000,
    houseYears: 36,
    horizonMode: '3y',
    customYears: 5,
    scenarios: [
      {
        id: 's1',
        name: 'ไม่ทำประกัน (เรท 3.16%)',
        rateY1_3: 3.16,
        rateY4Plus: 5.30,
        insPremium: 0,
        insCoverageYears: 0,
        insPayMode: 'cash',
        insLoanAmount: 0,
        insLoanYears: 30,
        otherFees: 0
      },
      {
        id: 's2',
        name: 'ทำประกันสินเชื่อ (เรท 2.10%)',
        rateY1_3: 2.10,
        rateY4Plus: 5.30,
        insPremium: 261674,
        insCoverageYears: 9,
        insPayMode: 'loan',
        insLoanAmount: 260000,
        insLoanYears: 30,
        otherFees: 0
      }
    ]
  };

  let state = loadInitialState();

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadInitialState() {
    try {
      if (window.location.hash && window.location.hash.startsWith('#state=')) {
        const b64 = window.location.hash.slice(7);
        const jsonStr = decodeURIComponent(escape(atob(b64)));
        const parsed = JSON.parse(jsonStr);
        if (parsed && Array.isArray(parsed.scenarios) && parsed.scenarios.length >= 2) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Invalid state hash, falling back to preset', e);
    }
    return clone(KRUNGTHAI_PRESET);
  }

  function encodeStateToHash(st) {
    const jsonStr = JSON.stringify(st);
    const b64 = btoa(unescape(encodeURIComponent(jsonStr)));
    return '#state=' + b64;
  }

  // --- Core Financial Calculation Engine ---
  function calcAnnuityPayment(principal, annualRatePct, months) {
    if (principal <= 0 || months <= 0) return 0;
    const r = annualRatePct / 100 / 12;
    if (r === 0) return principal / months;
    const pow = Math.pow(1 + r, months);
    return (principal * (r * pow)) / (pow - 1);
  }

  function simulateSingleLoan(principal, totalMonths, rateY1_3, rateY4Plus, horizonMonths) {
    if (principal <= 0 || totalMonths <= 0) {
      return { pmtY1_3: 0, pmtY4Plus: 0, totalInterest: 0, totalPaid: 0, endingBalance: 0 };
    }

    const pmtY1_3 = calcAnnuityPayment(principal, rateY1_3, totalMonths);
    let balance = principal;
    let totalInterest = 0;
    let totalPaid = 0;
    let pmtY4Plus = totalMonths > 36 ? 0 : pmtY1_3;

    const phase1End = Math.min(36, totalMonths);
    const r1 = rateY1_3 / 100 / 12;
    const r2 = rateY4Plus / 100 / 12;
    const simMonths = Math.min(horizonMonths, totalMonths);

    for (let m = 1; m <= simMonths; m++) {
      if (m <= phase1End) {
        const interest = balance * r1;
        let principalPay = pmtY1_3 - interest;
        if (principalPay > balance) principalPay = balance;
        balance -= principalPay;
        totalInterest += interest;
        totalPaid += interest + principalPay;
        if (m === 36 && totalMonths > 36) {
          pmtY4Plus = calcAnnuityPayment(balance, rateY4Plus, totalMonths - 36);
        }
      } else {
        if (m === 37 && pmtY4Plus === 0) {
          pmtY4Plus = calcAnnuityPayment(balance, rateY4Plus, totalMonths - 36);
        }
        const interest = balance * r2;
        let principalPay = pmtY4Plus - interest;
        if (principalPay > balance) principalPay = balance;
        balance -= principalPay;
        totalInterest += interest;
        totalPaid += interest + principalPay;
      }
    }

    // If horizon <= 36 but loan > 36, still compute projected Y4+ pmt for display
    if (simMonths < 36 && totalMonths > 36) {
      let projBal = principal;
      for (let m = 1; m <= 36; m++) {
        const interest = projBal * r1;
        projBal = Math.max(0, projBal - (pmtY1_3 - interest));
      }
      pmtY4Plus = calcAnnuityPayment(projBal, rateY4Plus, totalMonths - 36);
    }

    return {
      pmtY1_3,
      pmtY4Plus,
      totalInterest,
      totalPaid,
      endingBalance: Math.max(0, balance)
    };
  }

  function getHorizonMonths() {
    const houseMonths = Math.max(1, Number(state.houseYears) || 1) * 12;
    if (state.horizonMode === '3y') return Math.min(36, houseMonths);
    if (state.horizonMode === 'custom') {
      const cy = Math.max(1, Number(state.customYears) || 1);
      return cy * 12;
    }
    let maxM = houseMonths;
    state.scenarios.forEach((sc) => {
      if (sc.insPayMode === 'loan' && sc.insLoanAmount > 0) {
        maxM = Math.max(maxM, (Number(sc.insLoanYears) || 1) * 12);
      }
    });
    return maxM;
  }

  function evaluateScenario(sc) {
    const houseLoan = Math.max(0, Number(state.houseLoan) || 0);
    const houseMonths = Math.max(1, Number(state.houseYears) || 1) * 12;
    const horizonMonths = getHorizonMonths();

    const houseRes = simulateSingleLoan(
      houseLoan,
      houseMonths,
      Number(sc.rateY1_3) || 0,
      Number(sc.rateY4Plus) || 0,
      horizonMonths
    );

    const insPremium = Math.max(0, Number(sc.insPremium) || 0);
    let insLoanAmt = 0;
    let insCashUpfront = insPremium;
    let insRes = { pmtY1_3: 0, pmtY4Plus: 0, totalInterest: 0, totalPaid: 0, endingBalance: 0 };

    if (sc.insPayMode === 'loan' && insPremium > 0) {
      insLoanAmt = Math.min(insPremium, Math.max(0, Number(sc.insLoanAmount) || 0));
      insCashUpfront = Math.max(0, insPremium - insLoanAmt);
      const insMonths = Math.max(1, Number(sc.insLoanYears) || 1) * 12;
      insRes = simulateSingleLoan(
        insLoanAmt,
        insMonths,
        Number(sc.rateY1_3) || 0,
        Number(sc.rateY4Plus) || 0,
        horizonMonths
      );
    }

    const otherFees = Math.max(0, Number(sc.otherFees) || 0);
    const totalInterest = houseRes.totalInterest + insRes.totalInterest;
    const totalNetCost = totalInterest + insPremium + otherFees;
    const endingBalance = houseRes.endingBalance + insRes.endingBalance;

    return {
      scenario: sc,
      pmtY1_3: houseRes.pmtY1_3 + insRes.pmtY1_3,
      pmtY4Plus: houseRes.pmtY4Plus + insRes.pmtY4Plus,
      housePmtY1_3: houseRes.pmtY1_3,
      insPmtY1_3: insRes.pmtY1_3,
      totalInterest,
      insPremium,
      insLoanAmt,
      insCashUpfront,
      otherFees,
      upfrontCash: insCashUpfront + otherFees,
      totalNetCost,
      endingBalance
    };
  }

  // --- Formatting Helpers ---
  function fmtMoney(n, decimals = 0) {
    return Number(n || 0).toLocaleString('th-TH', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getHorizonLabels() {
    if (state.horizonMode === '3y') {
      return { period: '3 ปีแรก', end: 'สิ้นปีที่ 3' };
    }
    if (state.horizonMode === 'custom') {
      const y = Math.max(1, Number(state.customYears) || 1);
      return { period: `${y} ปีแรก`, end: `สิ้นปีที่ ${y}` };
    }
    const y = Math.max(1, Number(state.houseYears) || 1);
    return { period: `ตลอดสัญญา (${y} ปี)`, end: `ครบ ${y} ปี` };
  }

  // Inline SVG Icons for fast dynamic DOM updates
  const ICONS = {
    trophy:
      '<svg class="w-6 h-6 text-yellow-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>',
    scale:
      '<svg class="w-6 h-6 text-blue-100" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/></svg>',
    star:
      '<svg class="w-3.5 h-3.5 inline-block -mt-0.5" viewBox="0 0 24 24" fill="currentColor"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    copy:
      '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
    trash:
      '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>'
  };

  // --- Render Functions ---
  function renderAll() {
    document.getElementById('houseLoan').value = state.houseLoan;
    document.getElementById('houseYears').value = state.houseYears;
    document.getElementById('customYears').value = state.customYears;

    const customWrap = document.getElementById('customYearsWrap');
    customWrap.classList.toggle('hidden', state.horizonMode !== 'custom');

    document.querySelectorAll('#horizonPills .pill').forEach((btn) => {
      const isActive = btn.dataset.mode === state.horizonMode;
      if (isActive) {
        btn.classList.add('bg-white', 'text-[#1A73E8]', 'material-shadow-sm');
        btn.classList.remove('text-slate-600', 'hover:text-slate-900');
      } else {
        btn.classList.remove('bg-white', 'text-[#1A73E8]', 'material-shadow-sm');
        btn.classList.add('text-slate-600', 'hover:text-slate-900');
      }
    });

    const labels = getHorizonLabels();
    document.getElementById('horizonLabelTable').textContent = labels.period;
    document.getElementById('horizonLabelChart1').textContent = labels.period;
    document.getElementById('horizonLabelChart2').textContent = labels.end;
    document.getElementById('scenarioCount').textContent = state.scenarios.length;
    document.getElementById('addScenarioBtn').disabled = state.scenarios.length >= 4;

    const results = state.scenarios.map(evaluateScenario);
    let minCost = Infinity;
    let winnerIdx = 0;
    results.forEach((r, idx) => {
      if (r.totalNetCost < minCost) {
        minCost = r.totalNetCost;
        winnerIdx = idx;
      }
    });

    renderWinnerBanner(results, winnerIdx, labels);
    renderScenarioCards(results, winnerIdx);
    renderTable(results, winnerIdx, labels);
    renderCharts(results, winnerIdx);
  }

  function renderWinnerBanner(results, winnerIdx, labels) {
    const winner = results[winnerIdx];
    const others = results.filter((_, i) => i !== winnerIdx);
    const nextBest = others.reduce((a, b) => (a.totalNetCost < b.totalNetCost ? a : b), others[0]);
    const savings = nextBest ? nextBest.totalNetCost - winner.totalNetCost : 0;
    const balDiff = nextBest ? nextBest.endingBalance - winner.endingBalance : 0;

    const banner = document.getElementById('winnerBanner');
    if (savings < 1) {
      banner.innerHTML = `
        <div class="absolute top-0 right-0 -mt-8 -mr-8 w-44 h-44 bg-white/10 rounded-full blur-2xl pointer-events-none"></div>
        <div class="relative z-10 flex items-center gap-3.5">
          <div class="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center shrink-0">
            ${ICONS.scale}
          </div>
          <div>
            <p class="text-lg sm:text-xl font-bold text-white">ตัวเลือกที่กรอกมีต้นทุนสุทธิเท่ากัน (${labels.period})</p>
            <p class="text-xs sm:text-sm text-blue-100 mt-0.5">ลองปรับอัตราดอกเบี้ย หรือค่าเบี้ยประกัน เพื่อดูความต่างของต้นทุน</p>
          </div>
        </div>
      `;
      return;
    }

    banner.innerHTML = `
      <div class="absolute top-0 right-0 -mt-8 -mr-8 w-48 h-48 bg-white/10 rounded-full blur-2xl pointer-events-none"></div>
      <div class="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div class="flex items-start sm:items-center gap-3.5">
          <div class="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center shrink-0">
            ${ICONS.trophy}
          </div>
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="px-2 py-0.5 rounded-md bg-white/20 text-[11px] font-semibold uppercase tracking-wider">
                คุ้มที่สุด (${labels.period})
              </span>
            </div>
            <h2 class="text-lg sm:text-2xl font-bold mt-1 text-white">
              ${escapeHtml(winner.scenario.name)}
            </h2>
            <p class="text-xs sm:text-sm text-blue-50 mt-0.5">
              ประหยัดกว่า "${escapeHtml(nextBest.scenario.name)}" อยู่
              <strong class="num text-yellow-300 underline decoration-yellow-300/60 underline-offset-4">${fmtMoney(savings)} บาท</strong>
              ${
                balDiff > 100
                  ? ` และหนี้คงเหลือ${labels.end} น้อยกว่า <strong class="num text-teal-200">${fmtMoney(balDiff)} บาท</strong>`
                  : ''
              }
            </p>
          </div>
        </div>

        <div class="flex flex-wrap gap-2.5 shrink-0 w-full lg:w-auto">
          <div class="flex-1 lg:flex-initial bg-white/15 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/20 text-right">
            <div class="text-[11px] text-blue-100">ต้นทุนสุทธิ (${labels.period})</div>
            <div class="text-base sm:text-lg font-bold text-white num">${fmtMoney(winner.totalNetCost)} บ.</div>
          </div>
          <div class="flex-1 lg:flex-initial bg-white/15 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/20 text-right">
            <div class="text-[11px] text-blue-100">ค่างวดปี 1–3</div>
            <div class="text-base sm:text-lg font-bold text-white num">${fmtMoney(winner.pmtY1_3)} บ./ด.</div>
          </div>
        </div>
      </div>
    `;
  }

  function renderScenarioCards(results, winnerIdx) {
    const grid = document.getElementById('scenariosGrid');
    // Adjust grid columns dynamically for 2, 3, or 4 scenarios so cards fill nicely
    const count = results.length;
    if (count === 2) {
      grid.className = 'grid grid-cols-1 md:grid-cols-2 gap-5';
    } else if (count === 3) {
      grid.className = 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5';
    } else {
      grid.className = 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4';
    }

    const periodLabel = getHorizonLabels().period;

    grid.innerHTML = results
      .map((res, idx) => {
        const sc = res.scenario;
        const isWin = idx === winnerIdx;
        const isLoanMode = sc.insPayMode === 'loan';
        const cardBorder = isWin
          ? 'border-[#0D9488] ring-2 ring-teal-500/15 shadow-md shadow-teal-500/10'
          : 'border-slate-200/80 material-shadow-sm';
        const badgeClass = isWin
          ? 'bg-teal-50 text-teal-700 border-teal-300'
          : 'bg-slate-100 text-slate-600 border-slate-200';

        return `
          <div class="scenario-card print-card bg-slate-50/40 rounded-2xl p-4 sm:p-5 border-[1.5px] ${cardBorder} flex flex-col gap-3.5 transition-all" data-idx="${idx}">
            <!-- Top Row -->
            <div class="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <span class="card-badge inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border ${badgeClass}">
                ${isWin ? `${ICONS.star} คุ้มที่สุด` : `ตัวเลือกที่ ${idx + 1}`}
              </span>
              <div class="card-actions flex items-center gap-1">
                ${
                  state.scenarios.length < 4
                    ? `<button type="button" data-action="dup" data-idx="${idx}" title="คัดลอกตัวเลือกนี้" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-slate-500 hover:text-[#1A73E8] hover:bg-blue-50 transition-colors">${ICONS.copy}<span>ทำซ้ำ</span></button>`
                    : ''
                }
                ${
                  state.scenarios.length > 2
                    ? `<button type="button" data-action="del" data-idx="${idx}" title="ลบตัวเลือกนี้" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition-colors">${ICONS.trash}<span>ลบ</span></button>`
                    : ''
                }
              </div>
            </div>

            <!-- Scenario Name -->
            <div class="space-y-1">
              <label class="text-xs font-semibold text-slate-600">ชื่อตัวเลือก</label>
              <input
                type="text"
                data-field="name"
                data-idx="${idx}"
                value="${escapeHtml(sc.name)}"
                class="w-full px-3 py-2 text-sm font-semibold text-slate-800 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:border-[#1A73E8] focus:ring-2 focus:ring-blue-100 transition-all"
              />
            </div>

            <!-- Interest Rates -->
            <div class="grid grid-cols-2 gap-2.5">
              <div class="space-y-1">
                <label class="text-xs font-semibold text-slate-600">ดอกเบี้ยปี 1–3</label>
                <div class="relative">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="30"
                    data-field="rateY1_3"
                    data-idx="${idx}"
                    value="${sc.rateY1_3}"
                    class="num w-full px-3 py-2 pr-7 text-sm font-semibold text-slate-800 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:border-[#1A73E8] focus:ring-2 focus:ring-blue-100 transition-all"
                  />
                  <span class="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 pointer-events-none">%</span>
                </div>
              </div>
              <div class="space-y-1">
                <label class="text-xs font-semibold text-slate-600">ดอกเบี้ยปี 4+</label>
                <div class="relative">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="30"
                    data-field="rateY4Plus"
                    data-idx="${idx}"
                    value="${sc.rateY4Plus}"
                    class="num w-full px-3 py-2 pr-7 text-sm font-semibold text-slate-800 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:border-[#1A73E8] focus:ring-2 focus:ring-blue-100 transition-all"
                  />
                  <span class="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 pointer-events-none">%</span>
                </div>
              </div>
            </div>

            <!-- Insurance Box -->
            <div class="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-3.5 space-y-2.5">
              <div class="text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>ประกันคุ้มครองวงเงินกู้ (MRTA)</span>
              </div>
              <div class="grid grid-cols-2 gap-2.5">
                <div class="space-y-1">
                  <label class="text-[11px] font-semibold text-slate-600">ค่าเบี้ยประกันรวม</label>
                  <div class="relative">
                    <input
                      type="number"
                      step="1000"
                      min="0"
                      data-field="insPremium"
                      data-idx="${idx}"
                      value="${sc.insPremium}"
                      class="num w-full px-2.5 py-1.5 pr-9 text-xs sm:text-sm font-semibold text-slate-800 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100 transition-all"
                    />
                    <span class="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 pointer-events-none">บาท</span>
                  </div>
                </div>
                <div class="space-y-1">
                  <label class="text-[11px] font-semibold text-slate-600">คุ้มครองกี่ปี</label>
                  <div class="relative">
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="40"
                      data-field="insCoverageYears"
                      data-idx="${idx}"
                      value="${sc.insCoverageYears}"
                      class="num w-full px-2.5 py-1.5 pr-7 text-xs sm:text-sm font-semibold text-slate-800 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100 transition-all"
                    />
                    <span class="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 pointer-events-none">ปี</span>
                  </div>
                </div>
              </div>

              <div class="space-y-1">
                <label class="text-[11px] font-semibold text-slate-600">วิธีจ่ายค่าเบี้ยประกัน</label>
                <select
                  data-field="insPayMode"
                  data-idx="${idx}"
                  class="w-full px-2.5 py-1.5 text-xs sm:text-sm font-medium text-slate-800 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100 transition-all"
                >
                  <option value="cash" ${!isLoanMode ? 'selected' : ''}>จ่ายเงินสดก้อนเดียววันโอน</option>
                  <option value="loan" ${isLoanMode ? 'selected' : ''}>กู้เพิ่มแยกวงเงินกับธนาคาร</option>
                </select>
              </div>

              ${
                isLoanMode
                  ? `
                <div class="grid grid-cols-2 gap-2.5 pt-1">
                  <div class="space-y-1">
                    <label class="text-[11px] font-semibold text-slate-600">ยอดกู้ค่าเบี้ย</label>
                    <div class="relative">
                      <input
                        type="number"
                        step="1000"
                        min="0"
                        data-field="insLoanAmount"
                        data-idx="${idx}"
                        value="${sc.insLoanAmount}"
                        class="num w-full px-2.5 py-1.5 pr-9 text-xs sm:text-sm font-semibold text-slate-800 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100 transition-all"
                      />
                      <span class="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 pointer-events-none">บาท</span>
                    </div>
                  </div>
                  <div class="space-y-1">
                    <label class="text-[11px] font-semibold text-slate-600">ผ่อนก้อนประกัน</label>
                    <div class="relative">
                      <input
                        type="number"
                        step="1"
                        min="1"
                        max="40"
                        data-field="insLoanYears"
                        data-idx="${idx}"
                        value="${sc.insLoanYears}"
                        class="num w-full px-2.5 py-1.5 pr-7 text-xs sm:text-sm font-semibold text-slate-800 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100 transition-all"
                      />
                      <span class="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 pointer-events-none">ปี</span>
                    </div>
                  </div>
                </div>
              `
                  : ''
              }
            </div>

            <!-- Other Fees -->
            <div class="space-y-1">
              <label class="text-xs font-semibold text-slate-600">ค่าใช้จ่ายอื่นๆ เพิ่มเติม (ถ้ามี)</label>
              <div class="relative">
                <input
                  type="number"
                  step="500"
                  min="0"
                  data-field="otherFees"
                  data-idx="${idx}"
                  value="${sc.otherFees}"
                  class="num w-full px-3 py-2 pr-10 text-sm font-semibold text-slate-800 bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:border-[#1A73E8] focus:ring-2 focus:ring-blue-100 transition-all"
                />
                <span class="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 pointer-events-none">บาท</span>
              </div>
            </div>

            <!-- Quick Summary -->
            <div class="card-quick-summary mt-auto pt-3 border-t border-dashed border-slate-200 flex items-baseline justify-between gap-2">
              <span class="text-xs text-slate-500 font-medium">ต้นทุนสุทธิ (${periodLabel})</span>
              <span class="amt num text-lg font-bold ${isWin ? 'text-teal-700' : 'text-slate-900'}">${fmtMoney(res.totalNetCost)} บ.</span>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderTable(results, winnerIdx, labels) {
    const noInsBase = results.reduce(
      (best, r) => (r.insPremium === 0 && (!best || r.totalInterest < best.totalInterest) ? r : best),
      null
    );

    const headerCols = results
      .map((r, idx) => {
        const isWin = idx === winnerIdx;
        return `<th class="py-3.5 px-4 text-right text-xs sm:text-sm font-bold ${
          isWin ? 'bg-teal-50/90 text-teal-800' : 'bg-slate-100/90 text-slate-800'
        }">${isWin ? `${ICONS.star} ` : ''}${escapeHtml(r.scenario.name)}</th>`;
      })
      .join('');

    const rows = [
      {
        label: 'ค่างวดต่อเดือน (ปีที่ 1–3)',
        sub: 'รวมก้อนบ้าน + ก้อนประกัน (ถ้ามี)',
        fn: (r) =>
          `<span class="num font-semibold text-slate-900">${fmtMoney(r.pmtY1_3)} บ./ด.</span>` +
          (r.insPmtY1_3 > 0
            ? `<span class="block text-[11px] text-slate-400 font-normal num">(บ้าน ${fmtMoney(r.housePmtY1_3)} + ประกัน ${fmtMoney(r.insPmtY1_3)})</span>`
            : '')
      },
      {
        label: 'ค่างวดต่อเดือน (ปีที่ 4 เป็นต้นไป)',
        sub: 'ปรับตามดอกเบี้ยปี 4+ ก่อน Refinance',
        fn: (r) => `<span class="num font-medium text-slate-700">${fmtMoney(r.pmtY4Plus)} บ./ด.</span>`
      },
      {
        label: `ดอกเบี้ยสะสม (${labels.period})`,
        sub: 'ดอกเบี้ยที่เสียให้ธนาคารจริง',
        fn: (r) => `<span class="num font-semibold text-[#1A73E8]">${fmtMoney(r.totalInterest)} บาท</span>`
      },
      {
        label: 'ค่าเบี้ยประกันคุ้มครองวงเงิน',
        sub: 'กู้เพิ่ม + ส่วนต่างจ่ายสด',
        fn: (r) =>
          `<span class="num font-semibold text-amber-600">${fmtMoney(r.insPremium)} บาท</span>` +
          (r.insPremium > 0 && r.scenario.insPayMode === 'loan'
            ? `<span class="block text-[11px] text-slate-400 font-normal num">(กู้ ${fmtMoney(r.insLoanAmt)} + สด ${fmtMoney(r.insCashUpfront)})</span>`
            : '')
      },
      {
        label: 'เงินสดจ่ายเพิ่มวันโอน',
        sub: 'เบี้ยส่วนที่ไม่กู้ + ค่าใช้จ่ายอื่นๆ',
        fn: (r) => `<span class="num font-medium text-slate-700">${fmtMoney(r.upfrontCash)} บาท</span>`
      },
      {
        label: `ต้นทุนสุทธิรวม (${labels.period})`,
        sub: 'ดอกเบี้ยสะสม + ค่าเบี้ยประกัน + ค่าใช้จ่ายอื่น',
        highlight: true,
        fn: (r) => `<span class="num">${fmtMoney(r.totalNetCost)} บาท</span>`
      },
      {
        label: `ยอดหนี้คงเหลือ (${labels.end})`,
        sub: 'ยอดเงินต้นที่เหลือเมื่อจะ Refinance / ปิดยอด',
        fn: (r) => `<span class="num font-semibold text-slate-800">${fmtMoney(r.endingBalance)} บาท</span>`
      },
      {
        label: 'จุดคุ้มทุนเบี้ยประกัน (แนะนำ)',
        sub: 'ค่าเบี้ยสูงสุดที่ไม่ควรเกิน (เทียบกับแบบไม่ทำประกัน)',
        fn: (r) => {
          if (r.insPremium === 0) return '<span class="text-xs text-slate-400">— (ตัวเลือกฐาน)</span>';
          if (!noInsBase) return '<span class="text-xs text-slate-400">— (ไม่มีตัวเลือกไม่ทำประกัน)</span>';
          const intSaved = Math.max(0, noInsBase.totalInterest - r.totalInterest);
          const isWorth = r.insPremium <= intSaved;
          return `<span class="num font-semibold text-slate-800">ไม่เกิน ${fmtMoney(intSaved)} บ.</span>
            <span class="block text-[11px] font-semibold ${isWorth ? 'text-teal-600' : 'text-rose-500'}">(${isWorth ? 'คุ้ม' : 'เกินจุดคุ้มทุน'})</span>`;
        }
      }
    ];

    const bodyHtml = rows
      .map((row) => {
        const cols = results
          .map((r, idx) => {
            const isWin = idx === winnerIdx;
            let cellBg = isWin ? 'bg-teal-50/40' : '';
            let cellText = '';
            if (row.highlight) {
              cellBg = isWin ? 'bg-teal-50/90' : 'bg-slate-50';
              cellText = isWin ? 'font-bold text-teal-800 text-sm sm:text-base' : 'font-bold text-slate-900 text-sm sm:text-base';
            }
            return `<td class="py-3.5 px-4 text-right text-xs sm:text-sm ${cellBg} ${cellText}">${row.fn(r)}</td>`;
          })
          .join('');

        const labelBg = row.highlight ? 'bg-slate-50 font-bold text-slate-900' : 'font-semibold text-slate-700';

        return `
          <tr class="border-b border-slate-100 hover:bg-blue-50/30 transition-colors">
            <td class="py-3.5 px-4 text-left text-xs sm:text-sm w-64 ${labelBg}">
              ${row.label}
              ${row.sub ? `<span class="block text-[11px] font-normal text-slate-400 mt-0.5">${row.sub}</span>` : ''}
            </td>
            ${cols}
          </tr>
        `;
      })
      .join('');

    document.getElementById('compareTable').innerHTML = `
      <thead class="border-b border-slate-200">
        <tr>
          <th class="py-3.5 px-4 text-left text-xs sm:text-sm font-bold bg-slate-100/90 text-slate-700">รายการเปรียบเทียบ</th>
          ${headerCols}
        </tr>
      </thead>
      <tbody>${bodyHtml}</tbody>
    `;
  }

  function renderCharts(results, winnerIdx) {
    const maxCost = Math.max(1, ...results.map((r) => r.totalNetCost));
    document.getElementById('costChart').innerHTML = results
      .map((r, idx) => {
        const wInt = (r.totalInterest / maxCost) * 100;
        const wIns = (r.insPremium / maxCost) * 100;
        const wFee = (r.otherFees / maxCost) * 100;
        const isWin = idx === winnerIdx;
        return `
          <div class="space-y-1.5">
            <div class="flex justify-between items-center text-xs sm:text-sm font-semibold gap-2">
              <span class="${isWin ? 'text-teal-700' : 'text-slate-700'} truncate">
                ${isWin ? `${ICONS.star} ` : ''}${escapeHtml(r.scenario.name)}
              </span>
              <span class="num ${isWin ? 'text-teal-700' : 'text-slate-800'} shrink-0">${fmtMoney(r.totalNetCost)} บ.</span>
            </div>
            <div
              class="h-6 bg-slate-100 border border-slate-200/80 rounded-xl overflow-hidden flex"
              title="ดอกเบี้ย ${fmtMoney(r.totalInterest)} + ประกัน ${fmtMoney(r.insPremium)} + อื่นๆ ${fmtMoney(r.otherFees)}"
            >
              <div class="h-full bg-[#1A73E8] transition-all duration-300" style="width:${wInt}%"></div>
              <div class="h-full bg-amber-500 transition-all duration-300" style="width:${wIns}%"></div>
              <div class="h-full bg-violet-500 transition-all duration-300" style="width:${wFee}%"></div>
            </div>
          </div>
        `;
      })
      .join('');

    const maxBal = Math.max(1, ...results.map((r) => r.endingBalance));
    document.getElementById('balanceChart').innerHTML = results
      .map((r, idx) => {
        const wBal = (r.endingBalance / maxBal) * 100;
        const isWin = idx === winnerIdx;
        return `
          <div class="space-y-1.5">
            <div class="flex justify-between items-center text-xs sm:text-sm font-semibold gap-2">
              <span class="${isWin ? 'text-teal-700' : 'text-slate-700'} truncate">
                ${isWin ? `${ICONS.star} ` : ''}${escapeHtml(r.scenario.name)}
              </span>
              <span class="num ${isWin ? 'text-teal-700' : 'text-slate-800'} shrink-0">${fmtMoney(r.endingBalance)} บ.</span>
            </div>
            <div class="h-6 bg-slate-100 border border-slate-200/80 rounded-xl overflow-hidden flex">
              <div class="h-full ${isWin ? 'bg-[#0D9488]' : 'bg-slate-400'} transition-all duration-300" style="width:${wBal}%"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function updateCalculatedViewsOnly() {
    const labels = getHorizonLabels();
    const results = state.scenarios.map(evaluateScenario);
    let minCost = Infinity;
    let winnerIdx = 0;
    results.forEach((r, idx) => {
      if (r.totalNetCost < minCost) {
        minCost = r.totalNetCost;
        winnerIdx = idx;
      }
    });

    renderWinnerBanner(results, winnerIdx, labels);
    renderTable(results, winnerIdx, labels);
    renderCharts(results, winnerIdx);

    // Update each card's quick summary & winner highlight without re-rendering inputs
    document.querySelectorAll('.scenario-card').forEach((card, idx) => {
      const isWin = idx === winnerIdx;
      card.classList.toggle('border-[#0D9488]', isWin);
      card.classList.toggle('ring-2', isWin);
      card.classList.toggle('ring-teal-500/15', isWin);
      card.classList.toggle('shadow-md', isWin);
      card.classList.toggle('shadow-teal-500/10', isWin);
      card.classList.toggle('border-slate-200/80', !isWin);
      card.classList.toggle('material-shadow-sm', !isWin);

      const badge = card.querySelector('.card-badge');
      if (badge) {
        badge.innerHTML = isWin ? `${ICONS.star} คุ้มที่สุด` : `ตัวเลือกที่ ${idx + 1}`;
        badge.className = `card-badge inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border ${
          isWin ? 'bg-teal-50 text-teal-700 border-teal-300' : 'bg-slate-100 text-slate-600 border-slate-200'
        }`;
      }

      const amt = card.querySelector('.card-quick-summary .amt');
      if (amt && results[idx]) {
        amt.textContent = `${fmtMoney(results[idx].totalNetCost)} บ.`;
        amt.className = `amt num text-lg font-bold ${isWin ? 'text-teal-700' : 'text-slate-900'}`;
      }
    });
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  // --- Event Bindings ---
  function bindEvents() {
    document.getElementById('houseLoan').addEventListener('input', (e) => {
      state.houseLoan = Number(e.target.value) || 0;
      renderAll();
    });

    document.getElementById('houseYears').addEventListener('input', (e) => {
      state.houseYears = Math.max(1, Number(e.target.value) || 1);
      renderAll();
    });

    document.getElementById('customYears').addEventListener('input', (e) => {
      state.customYears = Math.max(1, Number(e.target.value) || 1);
      renderAll();
    });

    document.getElementById('horizonPills').addEventListener('click', (e) => {
      const btn = e.target.closest('.pill');
      if (!btn) return;
      state.horizonMode = btn.dataset.mode;
      renderAll();
    });

    const gridEl = document.getElementById('scenariosGrid');

    gridEl.addEventListener('input', (e) => {
      const el = e.target;
      const idx = Number(el.dataset.idx);
      const field = el.dataset.field;
      if (Number.isNaN(idx) || !field || !state.scenarios[idx]) return;

      if (field === 'name') {
        state.scenarios[idx][field] = el.value;
      } else {
        state.scenarios[idx][field] = Number(el.value) || 0;
      }
      updateCalculatedViewsOnly();
    });

    gridEl.addEventListener('change', (e) => {
      const el = e.target;
      if (el.dataset.field === 'insPayMode') {
        const idx = Number(el.dataset.idx);
        state.scenarios[idx].insPayMode = el.value;
        if (el.value === 'loan' && state.scenarios[idx].insLoanAmount === 0) {
          state.scenarios[idx].insLoanAmount = state.scenarios[idx].insPremium;
        }
        renderAll();
      }
    });

    gridEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const idx = Number(btn.dataset.idx);
      const action = btn.dataset.action;

      if (action === 'del' && state.scenarios.length > 2) {
        state.scenarios.splice(idx, 1);
        renderAll();
      } else if (action === 'dup' && state.scenarios.length < 4) {
        const copy = clone(state.scenarios[idx]);
        copy.id = 's_' + Date.now();
        copy.name = copy.name + ' (สำเนา)';
        state.scenarios.splice(idx + 1, 0, copy);
        renderAll();
      }
    });

    document.getElementById('addScenarioBtn').addEventListener('click', () => {
      if (state.scenarios.length >= 4) return;
      const n = state.scenarios.length + 1;
      state.scenarios.push({
        id: 's_' + Date.now(),
        name: `ตัวเลือกที่ ${n} (ทำประกันบางส่วน)`,
        rateY1_3: 2.50,
        rateY4Plus: 5.30,
        insPremium: 50000,
        insCoverageYears: 3,
        insPayMode: 'cash',
        insLoanAmount: 50000,
        insLoanYears: 30,
        otherFees: 0
      });
      renderAll();
    });

    document.getElementById('resetPresetBtn').addEventListener('click', () => {
      state = clone(KRUNGTHAI_PRESET);
      history.replaceState(null, '', window.location.pathname);
      renderAll();
      showToast('โหลดค่าเริ่มต้นเคสกรุงไทย (2.89M) แล้ว');
    });

    document.getElementById('clearAllBtn').addEventListener('click', () => {
      state = {
        houseLoan: 2890000,
        houseYears: 30,
        horizonMode: '3y',
        customYears: 5,
        scenarios: [
          {
            id: 'c1',
            name: 'ตัวเลือกที่ 1',
            rateY1_3: 3.0,
            rateY4Plus: 5.0,
            insPremium: 0,
            insCoverageYears: 0,
            insPayMode: 'cash',
            insLoanAmount: 0,
            insLoanYears: 30,
            otherFees: 0
          },
          {
            id: 'c2',
            name: 'ตัวเลือกที่ 2',
            rateY1_3: 2.5,
            rateY4Plus: 5.0,
            insPremium: 0,
            insCoverageYears: 0,
            insPayMode: 'cash',
            insLoanAmount: 0,
            insLoanYears: 30,
            otherFees: 0
          }
        ]
      };
      history.replaceState(null, '', window.location.pathname);
      renderAll();
      showToast('ล้างค่าเรียบร้อยแล้ว');
    });

    document.getElementById('shareBtn').addEventListener('click', async () => {
      const hash = encodeStateToHash(state);
      history.replaceState(null, '', hash);
      const url = window.location.href;
      try {
        await navigator.clipboard.writeText(url);
        showToast('คัดลอกลิงก์สำหรับแชร์ผลเรียบร้อยแล้ว');
      } catch {
        showToast('อัปเดตลิงก์บน Address Bar แล้ว สามารถคัดลอกได้เลย');
      }
    });

    document.getElementById('printBtn').addEventListener('click', () => {
      window.print();
    });
  }

  // Expose engine for automated verification
  window.__mortgageApp = { evaluateScenario, simulateSingleLoan, getState: () => state };

  function init() {
    if (window.lucide) {
      window.lucide.createIcons();
    }
    bindEvents();
    renderAll();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
