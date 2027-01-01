import { MONTHS_FR, MONTHS_SHORT } from './constants.js';
import {
  addDays,
  fromKey,
  isRHRPlace,
  timeToMinutes,
  toKey
} from './utils.js';
import { isFeatureEnabled, state } from './storage.js';
import { getDayData } from './roulement.js';
import {
  computeNightOverlapMins,
  computeNightPeriodOverlapMins,
  formatMinsHHMM,
  getHolidayByDateKey
} from './rh-calc.js';
import {
  findMatchingOutboundRhr,
  getTourIntervalMetrics
} from './rh-alerts.js';

const EVS_CODE_DEFS = {
  DJT: {
    title: 'DJT — Durée Journalière de Travail (Prime présence)',
    desc: "Cumul des durées de service (PS → FS), déduction faite des coupures (K) et de la moitié des temps En-Voiture (MI-TEMPS). Correspond au total « Prime présence durée » en bas de l'État 31."
  },
  'EN-VO': {
    title: 'EN-VO — Temps En-Voiture & MI-TEMPS',
    desc: "Temps passé en voyageur (EV, EVLOC, TAXI). La moitié (MI-TEMPS) est déduite de la DJT sur l'État 31."
  },
  JSU: {
    title: 'JSU — Journées Sans Utilisation (SU)',
    desc: "Nombre de journées posées en statut SU (à disposition sans commande de train). Compte dans les jours de présence de l'État 31."
  },
  AW01: {
    title: "AW01 — Allocation de déplacement jusqu'à la 5e heure",
    desc: "Heures de déplacement en service route (RHR) comprises entre la 1re et la 5e heure de chaque découché (5 h max par RHR)."
  },
  AW02: {
    title: 'AW02 — Allocation de déplacement au-delà de la 5e heure',
    desc: "Heures de déplacement en service route (RHR) dépassant la 5e heure, de la PS aller jusqu'à la FS retour à résidence."
  },
  NW00: {
    title: 'NW00 — Allocation de nuit (déplacement service route)',
    desc: "Heures de déplacement (RHR) comprises entre 21h00 et 06h00 sur toute la durée du découché (PS aller → FS retour)."
  },
  NN00: {
    title: 'NN00 — Indemnité de nuit (service route)',
    desc: "Heures de service travaillées comprises dans la plage de nuit 21h00 – 06h00."
  },
  MN00: {
    title: 'MN00 — Indemnité supplémentaire de milieu de nuit',
    desc: "Heures de service travaillées comprises dans la plage de milieu de nuit 00h30 – 04h30."
  },
  DR00: {
    title: 'DR00 — Indemnité Dimanches et Fêtes (service route)',
    desc: "Heures de service travaillées un dimanche ou un jour férié."
  },
  MJ01: {
    title: 'MJ01 — Modification de commande (personnel roulant)',
    desc: "Nombre de journées où tu as coché « MJ01 — Modif. commande » dans le détail d'une tournée (modification à la résidence pour circonstances accidentelles)."
  },
  PU00: {
    title: 'PU00 — Allocation pour panier non utilisé (service route)',
    desc: "Nombre de journées où tu as coché « PU00 — Panier non utilisé » dans le détail d'une tournée."
  }
};

let todayKey = toKey(new Date());
let evsModal = null;
let evsMonthSelect = null;
let evsYearSelect = null;
let evsStatsGrid = null;
let evsDefBox = null;
let activeEvsYear = 0;
let activeEvsMonth0 = 0;
let activeEvsSelectedCode = null;
let isInitialized = false;

function computeNightPeriodSpanMins(startAbsMins, endAbsMins) {
  if (endAbsMins <= startAbsMins) return 0;
  const overlap = (a1, a2, b1, b2) => Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));
  const firstDay = Math.floor(startAbsMins / 1440);
  const lastDay = Math.floor((endAbsMins - 1) / 1440);
  let total = 0;
  for (let d = firstDay; d <= lastDay; d++) {
    const base = d * 1440;
    total += overlap(startAbsMins, endAbsMins, base, base + 360);
    total += overlap(startAbsMins, endAbsMins, base + 1260, base + 1440);
  }
  return total;
}

function getDefaultEvsMonthYear() {
  const now = fromKey(todayKey);
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return { year: prev.getFullYear(), month0: prev.getMonth() };
}

export function computeEvsMonthStats(year, month0) {
  const daysInMo = new Date(year, month0 + 1, 0).getDate();
  let workDays = 0;
  let totalTours = 0;
  let totalDjtMins = 0;
  let totalEnVoMins = 0;
  let totalMiTempsMins = 0;
  let jsuCount = 0;
  let rhrCount = 0;
  let aw01Hours = 0;
  let aw02Hours = 0;
  let nw00Mins = 0;
  let nn00Mins = 0;
  let mn00Mins = 0;
  let dr00Mins = 0;
  let mj01Count = 0;
  let pu00Count = 0;

  const flagsMap = (state.evsFlags && typeof state.evsFlags === 'object') ? state.evsFlags : {};

  for (let d = 1; d <= daysInMo; d++) {
    const dt = new Date(year, month0, d);
    const k = toKey(dt);
    const data = getDayData(dt);
    const fl = flagsMap[k];
    if (fl && fl.mj01) mj01Count++;
    if (fl && fl.pu00) pu00Count++;

    if (data && data.kind === 'STATUS' && data.code === 'SU') {
      jsuCount++;
    }

    if (data && data.kind === 'TOURS' && Array.isArray(data.tours)) {
      const validTours = data.tours.filter(Boolean);
      if (validTours.length > 0) workDays++;

      validTours.forEach((t, slotIdx) => {
        totalTours++;
        const m = getTourIntervalMetrics(t, 0);
        if (!m) return;

        let tourEnVo = 0;
        (Array.isArray(t.steps) ? t.steps : []).forEach(st => {
          if (!st || (st.type !== 'EV' && st.type !== 'EVLOC' && st.type !== 'TAXI')) return;
          const dM = timeToMinutes(st.depTime);
          const aM = timeToMinutes(st.arrTime);
          if (dM !== null && aM !== null) {
            let dur = aM - dM;
            if (dur < 0) dur += 1440;
            tourEnVo += dur;
          }
        });
        const tourMiTemps = Math.floor(tourEnVo / 2);
        const tourDjt = Math.max(0, m.effMins - tourMiTemps);

        totalEnVoMins += tourEnVo;
        totalMiTempsMins += tourMiTemps;
        totalDjtMins += tourDjt;

        nn00Mins += computeNightPeriodOverlapMins(m.psM, m.endRel);
        mn00Mins += computeNightOverlapMins(m.psM, m.endRel);

        const isSunOrHol = (dObj) => dObj.getDay() === 0 || !!getHolidayByDateKey(toKey(dObj));
        const part1End = Math.min(m.endRel, 1440);
        if (part1End > m.psM && isSunOrHol(dt)) {
          dr00Mins += (part1End - m.psM);
        }
        if (m.endRel > 1440) {
          const nextDt = addDays(dt, 1);
          if (isSunOrHol(nextDt)) {
            dr00Mins += (m.endRel - 1440);
          }
        }

        if (isRHRPlace(t.psPlace)) {
          const out = findMatchingOutboundRhr(dt, slotIdx, t);
          if (out && out.metrics) {
            rhrCount++;
            const dayDiff = Math.round((Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()) - Date.UTC(out.dateObj.getFullYear(), out.dateObj.getMonth(), out.dateObj.getDate())) / 86400000);
            const startAbs = out.metrics.psM;
            const endAbs = dayDiff * 1440 + m.endRel;
            if (endAbs > startAbs) {
              const spanHours = Math.round((endAbs - startAbs) / 60);
              aw01Hours += Math.min(5, spanHours);
              aw02Hours += Math.max(0, spanHours - 5);
              nw00Mins += computeNightPeriodSpanMins(startAbs, endAbs);
            }
          }
        }
      });
    }
  }

  return {
    year,
    month0,
    workDays,
    totalTours,
    totalDjtMins,
    totalEnVoMins,
    totalMiTempsMins,
    jsuCount,
    rhrCount,
    aw01Hours,
    aw02Hours,
    nw00Hours: Math.round(nw00Mins / 60),
    nw00Mins,
    nn00Hours: Math.round(nn00Mins / 60),
    nn00Mins,
    mn00Hours: Math.round(mn00Mins / 60),
    mn00Mins,
    dr00Hours: Math.round(dr00Mins / 60),
    dr00Mins,
    mj01Count,
    pu00Count
  };
}

function populateEvsSelectors(year, month0) {
  if (evsMonthSelect) {
    evsMonthSelect.innerHTML = '';
    MONTHS_FR.forEach((mName, idx) => {
      const o = document.createElement('option');
      o.value = String(idx);
      o.textContent = mName;
      if (idx === month0) o.selected = true;
      evsMonthSelect.appendChild(o);
    });
  }
  if (evsYearSelect) {
    const curY = Number(todayKey.slice(0, 4));
    const minY = Math.min(curY - 3, year - 1);
    const maxY = Math.max(curY + 1, year);
    evsYearSelect.innerHTML = '';
    for (let y = minY; y <= maxY; y++) {
      const o = document.createElement('option');
      o.value = String(y);
      o.textContent = String(y);
      if (y === year) o.selected = true;
      evsYearSelect.appendChild(o);
    }
  }
}

function renderEvsModalContent() {
  if (!evsStatsGrid) return;
  const st = computeEvsMonthStats(activeEvsYear, activeEvsMonth0);
  const titleEl = document.getElementById('evsModalTitle');
  if (titleEl) titleEl.textContent = `📋 Pointage 31/32 — ${MONTHS_FR[activeEvsMonth0]} ${activeEvsYear}`;

  const rows = [
    {
      code: 'DJT',
      val: formatMinsHHMM(st.totalDjtMins),
      sub: `${st.workDays} j travaillé${st.workDays > 1 ? 's' : ''} (${st.totalTours} tournée${st.totalTours > 1 ? 's' : ''})`,
      full: true
    },
    {
      code: 'EN-VO',
      val: formatMinsHHMM(st.totalEnVoMins),
      sub: `Mi-temps : ${formatMinsHHMM(st.totalMiTempsMins)}`
    },
    {
      code: 'JSU',
      val: `${st.jsuCount} j`,
      sub: 'Journées SU'
    },
    {
      code: 'AW01',
      val: `${st.aw01Hours} h`,
      sub: `${st.rhrCount} RHR (≤ 5e h)`
    },
    {
      code: 'AW02',
      val: `${st.aw02Hours} h`,
      sub: 'RHR (> 5e h)'
    },
    {
      code: 'NW00',
      val: `${st.nw00Hours} h`,
      sub: `Dépl. nuit (${formatMinsHHMM(st.nw00Mins)})`
    },
    {
      code: 'NN00',
      val: `${st.nn00Hours} h`,
      sub: `Nuit 21h–06h (${formatMinsHHMM(st.nn00Mins)})`
    },
    {
      code: 'MN00',
      val: `${st.mn00Hours} h`,
      sub: `Milieu nuit (${formatMinsHHMM(st.mn00Mins)})`
    },
    {
      code: 'DR00',
      val: `${st.dr00Hours} h`,
      sub: `Dim./Fêtes (${formatMinsHHMM(st.dr00Mins)})`
    },
    {
      code: 'MJ01',
      val: String(st.mj01Count),
      sub: 'Modif. commande'
    },
    {
      code: 'PU00',
      val: String(st.pu00Count),
      sub: 'Panier non utilisé'
    }
  ];

  evsStatsGrid.innerHTML = '';
  rows.forEach(r => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'evs-item' + (r.full ? ' is-full' : '') + (activeEvsSelectedCode === r.code ? ' is-selected' : '');
    btn.innerHTML = `
      <div class="evs-item-top">
        <span class="evs-code-pill">${r.code}</span>
        <span class="evs-item-val">${r.val}</span>
      </div>
      <div class="evs-item-sub">${r.sub}</div>
    `;
    btn.addEventListener('click', () => {
      activeEvsSelectedCode = r.code;
      const info = EVS_CODE_DEFS[r.code];
      if (evsDefBox && info) {
        evsDefBox.innerHTML = `<strong>${info.title}</strong><br>${info.desc}`;
      }
      evsStatsGrid.querySelectorAll('.evs-item').forEach(el => el.classList.remove('is-selected'));
      btn.classList.add('is-selected');
    });
    evsStatsGrid.appendChild(btn);
  });
}

export function openEvsModal(year, month0) {
  const def = getDefaultEvsMonthYear();
  activeEvsYear = (typeof year === 'number') ? year : def.year;
  activeEvsMonth0 = (typeof month0 === 'number') ? month0 : def.month0;
  activeEvsSelectedCode = null;
  if (evsDefBox) {
    evsDefBox.innerHTML = `💡 <strong>Touche n'importe quel code</strong> ci-dessous pour afficher sa signification exacte.`;
  }
  populateEvsSelectors(activeEvsYear, activeEvsMonth0);
  renderEvsModalContent();
  if (evsModal) evsModal.classList.add('open');
}

export function appendPointage3132SummaryCard(rhSummaryGrid) {
  if (!rhSummaryGrid || !isFeatureEnabled('pointage3132')) return;
  const def = getDefaultEvsMonthYear();
  const st = computeEvsMonthStats(def.year, def.month0);
  const monthLbl = `${MONTHS_SHORT[def.month0]} ${def.year}`;
  const parts = [formatMinsHHMM(st.totalDjtMins)];
  if (st.rhrCount > 0) parts.push(`${st.rhrCount} RHR`);
  if (st.jsuCount > 0) parts.push(`${st.jsuCount} JSU`);
  if (st.mj01Count > 0) parts.push(`${st.mj01Count} MJ01`);

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'rh-sum-card is-full is-evs';
  btn.innerHTML = `
    <div class="rh-sum-head">
      <span class="rh-sum-code">📋 Pointage 31/32</span>
      <span class="rh-sum-val">${monthLbl}</span>
    </div>
    <div class="rh-sum-sub">${parts.join(' • ')} — toucher pour contrôler ou voir l'historique</div>
  `;
  btn.addEventListener('click', () => openEvsModal(def.year, def.month0));
  rhSummaryGrid.appendChild(btn);
}

export function initEvsModule(deps = {}) {
  if (deps.todayKey) todayKey = deps.todayKey;
  if (isInitialized) return;
  isInitialized = true;

  evsModal = document.getElementById('evsModal');
  evsMonthSelect = document.getElementById('evsMonthSelect');
  evsYearSelect = document.getElementById('evsYearSelect');
  evsStatsGrid = document.getElementById('evsStatsGrid');
  evsDefBox = document.getElementById('evsDefBox');

  const def = getDefaultEvsMonthYear();
  activeEvsYear = def.year;
  activeEvsMonth0 = def.month0;

  const btnEvsPrev = document.getElementById('btnEvsPrevMonth');
  const btnEvsNext = document.getElementById('btnEvsNextMonth');
  if (btnEvsPrev) {
    btnEvsPrev.addEventListener('click', () => {
      const d = new Date(activeEvsYear, activeEvsMonth0 - 1, 1);
      activeEvsYear = d.getFullYear();
      activeEvsMonth0 = d.getMonth();
      populateEvsSelectors(activeEvsYear, activeEvsMonth0);
      renderEvsModalContent();
    });
  }
  if (btnEvsNext) {
    btnEvsNext.addEventListener('click', () => {
      const d = new Date(activeEvsYear, activeEvsMonth0 + 1, 1);
      activeEvsYear = d.getFullYear();
      activeEvsMonth0 = d.getMonth();
      populateEvsSelectors(activeEvsYear, activeEvsMonth0);
      renderEvsModalContent();
    });
  }
  if (evsMonthSelect) {
    evsMonthSelect.addEventListener('change', () => {
      activeEvsMonth0 = Number(evsMonthSelect.value) || 0;
      renderEvsModalContent();
    });
  }
  if (evsYearSelect) {
    evsYearSelect.addEventListener('change', () => {
      activeEvsYear = Number(evsYearSelect.value) || Number(todayKey.slice(0, 4));
      renderEvsModalContent();
    });
  }
}