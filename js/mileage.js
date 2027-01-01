import { addDays, fromKey, toKey } from './utils.js';
import { isFeatureEnabled, state } from './storage.js';
import {
  formatKmVal,
  formatTkmVal,
  getDayData,
  getEffectiveTrainKm,
  parseTrainMassTonnes
} from './roulement.js';

let todayKey = toKey(new Date());

export function initMileageModule(deps = {}) {
  if (deps.todayKey) todayKey = deps.todayKey;
}

export function computeMileageStats(displayYear) {
  const curMonthPrefix = todayKey.slice(0, 7);
  const targetYear = displayYear || Number(todayKey.slice(0, 4));
  const targetYearPrefix = String(targetYear) + '-';

  // Bornes de scan : du plus ancien ancrage/override (ou 1er janv. année) au max(aujourd'hui, fin année, dernier override)
  let minKey = `${targetYear}-01-01`;
  let maxKey = `${targetYear}-12-31`;
  if (todayKey < minKey) minKey = todayKey;
  if (todayKey > maxKey) maxKey = todayKey;

  (state.anchors || []).forEach(a => {
    if (a && a.startDate && a.startDate < minKey) minKey = a.startDate;
  });
  Object.keys(state.overrides || {}).forEach(k => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(k)) {
      if (k < minKey) minKey = k;
      if (k > maxKey) maxKey = k;
    }
  });

  // Garde-fou : max 6 ans de plage
  const startDt = fromKey(minKey);
  const endDt = fromKey(maxKey);
  const diffDays = Math.round((endDt - startDt) / 86400000);
  const clampedStart = diffDays > 2200 ? addDays(endDt, -2200) : startDt;

  let monthKm = 0;
  let yearKm = 0;
  let totalKm = 0;
  let totalTrains = 0;
  let monthTkm = 0;
  let yearTkm = 0;
  let totalTkm = 0;
  let totalTkmTrains = 0;

  let cur = new Date(clampedStart.getFullYear(), clampedStart.getMonth(), clampedStart.getDate());
  while (cur <= endDt) {
    const k = toKey(cur);
    const data = getDayData(cur);
    if (data && data.kind === 'TOURS' && Array.isArray(data.tours)) {
      data.tours.forEach(t => {
        if (!t || !Array.isArray(t.steps)) return;
        t.steps.forEach(st => {
          if (!st || st.type !== 'TRAIN') return;
          const km = getEffectiveTrainKm(st);
          if (km !== null && km > 0) {
            totalKm += km;
            totalTrains++;
            if (k.startsWith(targetYearPrefix)) yearKm += km;
            if (k.startsWith(curMonthPrefix)) monthKm += km;

            const massT = parseTrainMassTonnes(st);
            if (massT > 0) {
              const tkm = massT * km;
              totalTkm += tkm;
              totalTkmTrains++;
              if (k.startsWith(targetYearPrefix)) yearTkm += tkm;
              if (k.startsWith(curMonthPrefix)) monthTkm += tkm;
            }
          }
        });
      });
    }
    cur = addDays(cur, 1);
  }

  const round1 = (v) => Math.round(v * 10) / 10;
  return {
    monthKm: round1(monthKm),
    yearKm: round1(yearKm),
    totalKm: round1(totalKm),
    totalTrains,
    monthTkm: Math.round(monthTkm),
    yearTkm: Math.round(yearTkm),
    totalTkm: Math.round(totalTkm),
    totalTkmTrains,
    targetYear
  };
}

export function appendMileageSummaryCard(rhSummaryGrid, displayYear) {
  if (!rhSummaryGrid || !isFeatureEnabled('kmFret')) return;
  const stats = computeMileageStats(displayYear);
  const fmt = (v) => v > 0 ? formatKmVal(v) : '0 km';
  const card = document.createElement('div');
  card.className = 'rh-sum-card is-full is-km';
  card.innerHTML = `
    <div class="rh-sum-head">
      <span class="rh-sum-code">🛣️ Kilométrage</span>
      <span class="rh-sum-sub">${stats.totalTrains} train${stats.totalTrains > 1 ? 's' : ''} renseigné${stats.totalTrains > 1 ? 's' : ''}</span>
    </div>
    <div class="km-stats-row">
      <div class="km-stat-box">
        <div class="km-stat-lbl">Mois en cours</div>
        <div class="km-stat-val">${fmt(stats.monthKm)}</div>
      </div>
      <div class="km-stat-box">
        <div class="km-stat-lbl">Année ${stats.targetYear}</div>
        <div class="km-stat-val">${fmt(stats.yearKm)}</div>
      </div>
      <div class="km-stat-box">
        <div class="km-stat-lbl">Total cumulé</div>
        <div class="km-stat-val">${fmt(stats.totalKm)}</div>
      </div>
    </div>
  `;
  rhSummaryGrid.appendChild(card);

  const tkmCard = document.createElement('div');
  tkmCard.className = 'rh-sum-card is-full is-km';
  tkmCard.innerHTML = `
    <div class="rh-sum-head">
      <span class="rh-sum-code">🚂 Trafic fret (t·km)</span>
      <span class="rh-sum-sub">${stats.totalTkmTrains} train${stats.totalTkmTrains > 1 ? 's' : ''} chargé${stats.totalTkmTrains > 1 ? 's' : ''}</span>
    </div>
    <div class="km-stats-row">
      <div class="km-stat-box">
        <div class="km-stat-lbl">Mois en cours</div>
        <div class="km-stat-val">${formatTkmVal(stats.monthTkm)}</div>
      </div>
      <div class="km-stat-box">
        <div class="km-stat-lbl">Année ${stats.targetYear}</div>
        <div class="km-stat-val">${formatTkmVal(stats.yearTkm)}</div>
      </div>
      <div class="km-stat-box">
        <div class="km-stat-lbl">Total cumulé</div>
        <div class="km-stat-val">${formatTkmVal(stats.totalTkm)}</div>
      </div>
    </div>
  `;
  rhSummaryGrid.appendChild(tkmCard);
}
