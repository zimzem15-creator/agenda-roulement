import { formatDateFR, formatDateShortFR } from './utils.js';
import { getFeatures, saveState, state } from './storage.js';
import { renderAnchorsList } from './anchors.js';
import {
  ensureValidEditingGrilleId,
  getEditingGrilleId,
  loadGrilleIntoEditor,
  populateGrilleSelects
} from './grilles.js';
import { renderCatalogList, renderFacList } from './catalog.js';
import { renderViaBsTabList } from './viabs.js';
import { syncRhAlertsSettingsUI } from './rh-alerts.js';
import { appendPointage3132SummaryCard } from './evs.js';
import { appendMileageSummaryCard } from './mileage.js';
import {
  addMonthsToDateKey,
  computeAhInfo,
  computeCarryCounterInfo,
  computeCetInfo,
  computeJfcInfo,
  computeRgEstimate,
  computeRgOfficialInfo,
  computeRfInfo,
  computeRpInfo,
  countSundaysInYear,
  ensureCetState,
  ensureRhState,
  formatMinsHHMM,
  getAllTimeStatusCount,
  getEligibleFrenchHolidays,
  getHolidayNameByCode,
  hasAnyActivityInYear,
  holidayCodeToRfCode,
  isRfStatusCode,
  parseHHMMToMinsStrict,
  rfCodeToHolidayCode
} from './rh-calc.js';

let renderRhInitSectionImpl = () => {};
let refreshRhSummaryIfOpenImpl = () => {};
let openRhStatusInfoModalImpl = () => {};
let isInitialized = false;

export function renderRhInitSection() {
  return renderRhInitSectionImpl();
}

export function refreshRhSummaryIfOpen() {
  return refreshRhSummaryIfOpenImpl();
}

export function openRhStatusInfoModal(statusCode, dateKey) {
  return openRhStatusInfoModalImpl(statusCode, dateKey);
}

export function initRhUiModule(deps = {}) {
  if (isInitialized) return;
  isInitialized = true;

  const {
    TODAY_KEY,
    showToast,
    rerenderVisibleMonths,
    escapeAttr,
    settingsModal,
    topYearEl,
    getCurrentAdminKey = () => null,
    getAdminModalLockUntil = () => 0,
    refreshAdminBalances = () => {},
    applyStatusToAdminDay = () => {}
  } = deps;

  // ----- MODALE COMPTEUR / RÉGLAGE (CLIC COURT PASTILLE OU CLIC SOLDE) -----
  const rhCounterModal = document.getElementById('rhCounterModal');
  const rhCounterModalTitle = document.getElementById('rhCounterModalTitle');
  const rhCounterModalBody = document.getElementById('rhCounterModalBody');
  const btnRhCounterSave = document.getElementById('btnRhCounterSave');
  let activeRhModalCtx = null;

  function openSettingsOnTab(tabId) {
    document.querySelectorAll('.modal-backdrop.open').forEach(m => m.classList.remove('open'));
    ensureValidEditingGrilleId();
    populateGrilleSelects();
    renderAnchorsList();
    renderRhInitSection();
    loadGrilleIntoEditor(getEditingGrilleId());
    renderCatalogList();
    renderFacList();
    renderViaBsTabList();
    syncRhAlertsSettingsUI();
    settingsModal.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabId));
    settingsModal.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === tabId));
    settingsModal.classList.add('open');
  }

  function openRhStatusInfoModal(statusCode, dateKey) {
    const year = Number(dateKey.slice(0, 4));
    if (statusCode === 'CET') {
      openCetModal(year);
      return;
    }
    const normCode = (statusCode === 'JFC1' || statusCode === 'JFC2')
      ? 'JFC'
      : (isRfStatusCode(statusCode) ? 'RF' : statusCode);
    openRhCounterAdjustModal(normCode, year, dateKey, statusCode);
  }

  function openRhCounterAdjustModal(code, year, dateKey, exactStatusCode) {
    const rh = ensureRhState();
    const yStr = String(year);
    activeRhModalCtx = { code, year, dateKey: dateKey || null };
    rhCounterModalBody.innerHTML = '';

    let heroBig = '';
    let heroSub = '';
    let formHtml = '';
    let showSaveBtn = false;

    const departLinkHtml = '<button type="button" class="rh-init-link-btn" id="btnGoToDepartInit">⚙️ Soldes de départ &amp; recalage dans Paramètres → Débuter</button>';

    if (code === 'RP') {
      const info = computeRpInfo(year);
      const curNum = dateKey && info.numByDate[dateKey] !== undefined ? info.numByDate[dateKey] : null;
      rhCounterModalTitle.textContent = dateKey ? `RP — ${formatDateFR(dateKey)}` : `Compteur RP ${year}`;
      heroBig = curNum !== null ? `RP ${curNum} / ${info.quota}` : `Reste : ${info.remaining} RP`;
      const sunColor = info.sundaysTotal >= 22 ? '#15803d' : '#b45309';
      heroSub = `Plafond ${year} : ${info.quota} RP (${countSundaysInYear(year)} dimanches) • Posés/comptés : ${info.totalUsed} • Reste à poser : ${info.remaining}<br><span style="color:${sunColor}; font-weight:800;">Dimanches (Art. 18 § 3) : ${info.sundaysTotal} / 22 min (${info.sundaysRp} RP + ${info.sundaysCa} CA)</span>`;
      formHtml = departLinkHtml;
    } else if (code === 'RM' || code === 'CA') {
      const info = computeCarryCounterInfo(code, year);
      const det = dateKey ? info.detailByDate[dateKey] : null;
      rhCounterModalTitle.textContent = dateKey ? `${code} — ${formatDateFR(dateKey)}` : `Compteur ${code} ${year}`;
      if (det) {
        if (det.isCarry && det.signedNum < 0) {
          heroBig = `${det.pillLabel} (report ${det.displayYear})`;
        } else {
          heroBig = `${det.pillLabel} / ${det.quota}`;
        }
      } else {
        heroBig = `Reste : ${info.remaining} ${code}`;
      }
      const extraNote = info.extraDays ? ` + Exceptionnels : ${info.extraDays}` : '';
      const cetNote = info.cetDeducted ? ` − Vers CET : ${info.cetDeducted}` : '';
      heroSub = `Droit ${year} : ${info.baseOnlyQuota}${extraNote} + Report ${year - 1} : ${info.carryFromPrev}${cetNote} • Comptés : ${info.totalUsed} • Reste à poser : ${info.remaining}`;
      if (code === 'CA') {
        showSaveBtn = true;
        formHtml = `
          <div class="rh-section-card">
            <div class="field-group">
              <div class="field-label">Jours exceptionnels / médaille (${year})</div>
              <input type="number" id="rhInCaExtra" min="0" max="30" value="${info.extraDays}">
            </div>
          </div>
          ${departLinkHtml}`;
      } else {
        formHtml = departLinkHtml;
      }
    } else if (code === 'RF') {
      const info = computeRfInfo(year);
      const curNum = dateKey && info.numByDate[dateKey] !== undefined ? info.numByDate[dateKey] : null;
      const exactHCode = exactStatusCode ? rfCodeToHolidayCode(exactStatusCode) : '';
      const matchedHol = exactHCode
        ? info.holidayDetails.find(h => h.code === exactHCode)
        : (dateKey ? info.holidayDetails.find(h => h.consumedDate === dateKey) : null);
      const titleTag = exactStatusCode || 'RF';
      rhCounterModalTitle.textContent = dateKey ? `${titleTag} — ${formatDateFR(dateKey)}` : `Compteur RF ${year}`;
      if (dateKey && exactHCode) {
        const hName = matchedHol ? matchedHol.name : getHolidayNameByCode(exactHCode, year);
        heroBig = `${exactStatusCode} (${exactHCode} — ${hName || 'Férié'})`;
      } else if (curNum !== null) {
        heroBig = `RF ${curNum} / ${info.totalAnnual}${matchedHol && matchedHol.rfCode ? ` (${matchedHol.rfCode})` : ''}`;
      } else {
        heroBig = `Reste : ${info.remaining} RF`;
      }
      const cetRfNote = info.cetDeducted ? ` • CET : -${info.cetDeducted}` : '';
      const manNote = info.manualPoolRemaining > 0 ? ` • Dont ${info.manualPoolRemaining} sans code` : '';
      heroSub = `Acquis : ${info.acquired}/${info.totalAnnual} fériés • Ajust. : ${info.adjust >= 0 ? '+' : ''}${info.adjust}${cetRfNote} • Posés : ${info.totalUsed} • Reste : ${info.remaining}${manNote}`;

      const activeHols = info.holidayDetails.filter(h => h.status !== 'expired');
      const expiredHols = info.holidayDetails.filter(h => h.status === 'expired');

      const renderHolRow = (h) => {
        let badge = '';
        if (h.status === 'posed') badge = `<span class="rh-badge-ok">✓ Posé ${formatDateShortFR(h.consumedDate).slice(0, 5)}</span>`;
        else if (h.status === 'cet') badge = `<span class="rh-badge-cet">CET</span>`;
        else if (h.status === 'expired') badge = `<span class="rh-badge-exp">Expiré ${formatDateShortFR(h.deadlineKey).slice(0, 5)}</span>`;
        else if (h.status === 'soon') badge = `<span class="rh-badge-warn">⏳ Avant ${formatDateShortFR(h.deadlineKey).slice(0, 5)} (${h.daysLeft} j)</span>`;
        else badge = `<span class="rh-badge-open">Avant ${formatDateShortFR(h.deadlineKey).slice(0, 5)} (${h.daysLeft} j)</span>`;
        return `<div class="rh-tl-row"><span><span class="rh-hol-code">${h.rfCode}</span><strong>${formatDateShortFR(h.key).slice(0, 5)}</strong> — ${h.name}</span>${badge}</div>`;
      };

      const rfRowsHtml = activeHols.length
        ? activeHols.map(renderHolRow).join('')
        : (info.manualPoolRemaining > 0 ? '' : `<div style="font-size:12px; color:#64748b;">Aucun RF en cours en ${year}.</div>`);

      const manRowHtml = info.manualPoolRemaining > 0
        ? `<div class="rh-tl-row"><span><span class="rh-hol-code">RF</span>Sans code (pas de date limite)</span><span class="rh-badge-open">Reste ${info.manualPoolRemaining}</span></div>`
        : '';

      const expiredDetailsHtml = expiredHols.length
        ? `<details style="margin-top:6px;"><summary style="font-size:11.5px; font-weight:700; color:#64748b; cursor:pointer;">Voir les RF expirés (${expiredHols.length})</summary><div class="rh-timeline-list" style="margin-top:5px;">${expiredHols.map(renderHolRow).join('')}</div></details>`
        : '';

      formHtml = `
        <div class="rh-section-card">
          <div class="field-label">Suivi RF ${year} (${info.alsaceMoselle ? 'Alsace-Moselle' : 'Régime général'})</div>
          <div class="rh-timeline-list">${rfRowsHtml}${manRowHtml}</div>
          ${expiredDetailsHtml}
        </div>
        ${departLinkHtml}`;
    } else if (code === 'RG') {
      showSaveBtn = true;
      const info = computeRgOfficialInfo(year);
      rhCounterModalTitle.textContent = dateKey ? `RG — ${formatDateFR(dateKey)}` : `Compteur RG officiel ${year}`;
      heroBig = `Reste : ${info.remaining} RG`;
      const cetRgNote = info.cetDeducted ? ` • CET : -${info.cetDeducted}` : '';
      const carryRgNote = info.carryFromPrev ? ` + Report ${year - 1} : ${info.carryFromPrev}` : '';
      heroSub = `Acquis ${year} : ${info.acquired}${carryRgNote}${cetRgNote} • Posés : ${info.posedCount} • Reste : ${info.remaining}`;
      const rgRowsHtml = info.acqEntries.length
        ? info.acqEntries.map(ent => {
            let badge = '';
            if (ent.status === 'posed') badge = `<span class="rh-badge-ok">✓ Posé ${formatDateShortFR(ent.consumedDate).slice(0, 5)}</span>`;
            else if (ent.status === 'cet') badge = `<span class="rh-badge-cet">CET</span>`;
            else if (!ent.deadlineKey) badge = `<span class="rh-badge-open">Sans date</span>`;
            else if (ent.status === 'expired') badge = `<span class="rh-badge-exp">Expiré ${formatDateShortFR(ent.deadlineKey).slice(0, 5)}</span>`;
            else if (ent.status === 'soon') badge = `<span class="rh-badge-warn">⏳ Avant ${formatDateShortFR(ent.deadlineKey).slice(0, 5)}</span>`;
            else badge = `<span class="rh-badge-open">Avant ${formatDateShortFR(ent.deadlineKey).slice(0, 5)}</span>`;
            const acqTxt = ent.acqKey ? `Acquis le ${formatDateShortFR(ent.acqKey)}` : `RG #${ent.index}`;
            return `<div class="rh-tl-row"><span><strong>RG #${ent.index}</strong> — ${acqTxt}</span>${badge}</div>`;
          }).join('')
        : `<div style="font-size:12px; color:#64748b;">Aucun RG acquis enregistré pour ${year}.</div>`;
      formHtml = `
        <div class="rh-section-card">
          <div class="field-label">Suivi des RG acquis &amp; validité (3 mois)</div>
          <div class="rh-timeline-list">${rgRowsHtml}</div>
        </div>
        <div class="rh-section-card">
          <div class="field-label">Nombre de RG acquis (compteur officiel ${year})</div>
          <div style="display:flex; gap:8px; align-items:center;">
            <button type="button" class="btn btn-secondary btn-sm" id="rhBtnRgMinus">-1</button>
            <input type="number" id="rhInRgOfficial" min="0" max="50" value="${info.acquired}" style="text-align:center; font-weight:800;">
            <button type="button" class="btn btn-primary btn-sm" id="rhBtnRgPlus">+1</button>
          </div>
          <div class="field-group" style="margin-top:4px;">
            <div class="field-label">Date d'acquisition (pour +1 ou nouveau RG)</div>
            <input type="date" id="rhInRgAcqDate" value="${getCurrentAdminKey() || TODAY_KEY}">
          </div>
          <button type="button" class="btn btn-teal btn-sm" id="rhBtnOpenRgEstFromOff">Voir l'estimation ~RG (RR / RX / RA)</button>
        </div>`;
    } else if (code === 'AH') {
      const info = computeAhInfo(year);
      rhCounterModalTitle.textContent = dateKey ? `AH — ${formatDateFR(dateKey)}` : `Compteur AH ${year}`;
      heroBig = `Reste : ${info.remaining} AH`;
      const ahStateTxt = info.calDate
        ? `Posé le ${formatDateShortFR(info.calDate)}`
        : (info.takenManual ? "Déjà pris avant l'appli" : (info.acquired ? 'Disponible (+1 depuis le 1er sept.)' : 'Crédité +1 au 1er septembre'));
      heroSub = `${ahStateTxt} • Non reportable`;
      formHtml = departLinkHtml;
    } else if (code === 'JFC') {
      const info = computeJfcInfo(year);
      rhCounterModalTitle.textContent = dateKey ? `${exactStatusCode || 'JFC'} — ${formatDateFR(dateKey)}` : `Compteur JFC ${year}`;
      heroBig = `Reste : ${info.remaining} JFC`;
      const j1Txt = info.jfc1CalDate ? `posée le ${formatDateShortFR(info.jfc1CalDate).slice(0, 5)}` : (info.jfc1Manual ? 'déjà passée' : 'à poser');
      const j2Txt = info.jfc2CalDate ? `posée le ${formatDateShortFR(info.jfc2CalDate).slice(0, 5)}` : (info.jfc2Manual ? 'déjà passée' : 'à poser');
      heroSub = `JFC1 (${j1Txt}) • JFC2 (${j2Txt}) • Non reportable`;
      formHtml = departLinkHtml;
    }

    rhCounterModalBody.innerHTML = `
      <div class="rh-stat-hero">
        <div class="rh-stat-big">${heroBig}</div>
        <div class="rh-stat-sub">${heroSub}</div>
      </div>
      ${formHtml}
    `;

    if (btnRhCounterSave) {
      btnRhCounterSave.style.display = showSaveBtn ? 'inline-flex' : 'none';
    }

    const goDepartBtn = document.getElementById('btnGoToDepartInit');
    if (goDepartBtn) {
      goDepartBtn.onclick = () => {
        const yrSel = document.getElementById('initRhYear');
        if (yrSel) yrSel.value = String(year);
        openSettingsOnTab('tabAncrages');
        const initDet = document.getElementById('rhInitDetails');
        if (initDet) {
          initDet.open = true;
          setTimeout(() => initDet.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
        }
      };
    }

    const rgMinus = document.getElementById('rhBtnRgMinus');
    const rgPlus = document.getElementById('rhBtnRgPlus');
    const rgIn = document.getElementById('rhInRgOfficial');
    const rgAcqDateIn = document.getElementById('rhInRgAcqDate');
    activeRhModalCtx.draftRgDates = (rh.rgAcquiredDates && Array.isArray(rh.rgAcquiredDates[yStr])) ? [...rh.rgAcquiredDates[yStr]] : [];
    if (rgMinus && rgIn) {
      rgMinus.onclick = () => {
        const nextVal = Math.max(0, (Number(rgIn.value) || 0) - 1);
        rgIn.value = String(nextVal);
        if (activeRhModalCtx.draftRgDates.length > nextVal) {
          activeRhModalCtx.draftRgDates = activeRhModalCtx.draftRgDates.slice(0, nextVal);
        }
      };
    }
    if (rgPlus && rgIn) {
      rgPlus.onclick = () => {
        const nextVal = (Number(rgIn.value) || 0) + 1;
        rgIn.value = String(nextVal);
        const pickedDt = (rgAcqDateIn && rgAcqDateIn.value) ? rgAcqDateIn.value : (getCurrentAdminKey() || TODAY_KEY);
        activeRhModalCtx.draftRgDates.push(pickedDt);
      };
    }
    const openEstBtn = document.getElementById('rhBtnOpenRgEstFromOff');
    if (openEstBtn) {
      openEstBtn.onclick = () => {
        rhCounterModal.classList.remove('open');
        openRgEstModal(year);
      };
    }

    rhCounterModal.classList.add('open');
  }

  if (btnRhCounterSave) {
    btnRhCounterSave.addEventListener('click', () => {
      if (!activeRhModalCtx) return;
      const rh = ensureRhState();
      const { code, year } = activeRhModalCtx;
      const yStr = String(year);

      if (code === 'CA') {
        const exEl = document.getElementById('rhInCaExtra');
        if (exEl) {
          if (!rh.caExtra) rh.caExtra = {};
          rh.caExtra[yStr] = Math.max(0, Number(exEl.value) || 0);
        }
      } else if (code === 'RG') {
        const rgIn = document.getElementById('rhInRgOfficial');
        if (rgIn) {
          const newAcq = Math.max(0, Number(rgIn.value) || 0);
          rh.rgOfficial[yStr] = newAcq;
          if (!rh.rgAcquiredDates) rh.rgAcquiredDates = {};
          const datesArr = Array.isArray(activeRhModalCtx.draftRgDates) ? [...activeRhModalCtx.draftRgDates] : [];
          const pickedDt = ((document.getElementById('rhInRgAcqDate') || {}).value) || (getCurrentAdminKey() || TODAY_KEY);
          while (datesArr.length < newAcq) datesArr.push(pickedDt);
          if (datesArr.length > newAcq) datesArr.length = newAcq;
          rh.rgAcquiredDates[yStr] = datesArr;
        }
      }

      saveState();
      if (getCurrentAdminKey()) refreshAdminBalances(getCurrentAdminKey());
        refreshRhSummaryIfOpen();
      rhCounterModal.classList.remove('open');
      showToast('Compteur enregistré');
    });
  }

  // ----- MODALE ESTIMATION ~RG (RR / RX / RA / POT RG + REPÈRE DATÉ) -----
  const rgEstModal = document.getElementById('rgEstModal');
  const rgEstModalTitle = document.getElementById('rgEstModalTitle');
  const rgEstModalBody = document.getElementById('rgEstModalBody');
  const btnRgEstSave = document.getElementById('btnRgEstSave');
  const btnRgEstReset = document.getElementById('btnRgEstReset');
  let activeRgEstYear = Number(TODAY_KEY.slice(0, 4));

  function openRgEstModal(year) {
    activeRgEstYear = year || Number(TODAY_KEY.slice(0, 4));
    const est = computeRgEstimate(activeRgEstYear);
    const rh = ensureRhState();
    const cfg = rh.rgEst;

    if (rgEstModalTitle) rgEstModalTitle.textContent = `~RG — État RG ${activeRgEstYear}`;

    const pct = (val, max) => Math.min(100, Math.round((val / Math.max(1, max)) * 100));
    const refLabel = est.refDate
      ? `Recalé sur État RG au <strong>${formatDateShortFR(est.refDate)}</strong> • +${est.scannedDays} j travaillés jusqu'au ${formatDateShortFR(est.scanEndKey)}`
      : `Calcul depuis le <strong>01/01/${activeRgEstYear}</strong>${est.carryPotFromPrev > 0 ? ` (+${formatMinsHHMM(est.carryPotFromPrev)} reliquat HRG ${activeRgEstYear - 1})` : ''} • ${est.scannedDays} j travaillés jusqu'au ${formatDateShortFR(est.scanEndKey)}`;

    const midOver = est.nightMidReached;
    const perOver = est.nightPerReached;

    // Dans les champs du recalage manuel, afficher les valeurs repères enregistrées (évite de recompter les jours suivants)
    const hasRef = !!est.refDate;
    const inRrVal = hasRef ? (Number(cfg.rrMin) || 0) : est.rr;
    const inRaVal = hasRef ? (Number(cfg.raMin) || 0) : est.ra;
    const inPotVal = hasRef ? (Number(cfg.rgMin) || 0) : est.pot;
    const inDaysVal = hasRef ? (Number(cfg.rgDays) || 0) : est.triggeredDays;
    const inNightMidVal = hasRef ? (Number(cfg.nightMidMin) || 0) : est.nightMid;
    const inNightPerVal = hasRef ? (Number(cfg.nightPerMin) || 0) : est.nightPer;

    rgEstModalBody.innerHTML = `
      <div class="rh-stat-hero">
        <div class="rh-stat-big">~${est.triggeredDays} RG déclenché${est.triggeredDays > 1 ? 's' : ''}</div>
        <div class="rh-stat-sub">Compteur HRG : <strong>${formatMinsHHMM(est.pot)} / ${formatMinsHHMM(est.rgUnit)}</strong>${est.casC ? ' • Cas C (+50 ans) actif' : ''}</div>
        <div class="rh-stat-sub" style="font-size:11.5px; margin-top:2px;">${refLabel}</div>
      </div>

      <div class="rh-section-card">
        <div class="rg-prog-row">
          <div class="rg-prog-head">
            <span>RR — Radio (+11 min/j)</span>
            <span>${formatMinsHHMM(est.rr)} / ${formatMinsHHMM(est.rrSeuil)}${est.rr >= est.rrSeuil ? ' ✓' : ''}</span>
          </div>
          <div class="rg-prog-track"><div class="rg-prog-fill ${est.rr >= est.rrSeuil ? 'is-over' : ''}" style="width:${pct(est.rr, est.rrSeuil)}%"></div></div>
        </div>

        <div class="rg-prog-row">
          <div class="rg-prog-head">
            <span>RA — Découché (RHR &gt; 30h à 50 %)</span>
            <span>${formatMinsHHMM(est.ra)} / ${formatMinsHHMM(est.raSeuil)}${est.ra >= est.raSeuil ? ' ✓' : ''}</span>
          </div>
          <div class="rg-prog-track"><div class="rg-prog-fill ${est.ra >= est.raSeuil ? 'is-over' : ''}" style="width:${pct(est.ra, est.raSeuil)}%"></div></div>
        </div>

        <div class="rg-prog-row">
          <div class="rg-prog-head">
            <span>Nuit — Milieu de nuit (00h30–04h30)</span>
            <span>${formatMinsHHMM(est.nightMid)} / 156h00${midOver ? ' ✓' : ''}</span>
          </div>
          <div class="rg-prog-track"><div class="rg-prog-fill ${midOver ? 'is-over' : ''}" style="width:${est.nightMidManual ? 100 : pct(est.nightMid, est.nightMidSeuil)}%"></div></div>
        </div>

        <div class="rg-prog-row">
          <div class="rg-prog-head">
            <span>Nuit — Période de nuit (21h00–06h00)</span>
            <span>${formatMinsHHMM(est.nightPer)} / 300h00${perOver ? ' ✓' : ''}</span>
          </div>
          <div class="rg-prog-track"><div class="rg-prog-fill ${perOver ? 'is-over' : ''}" style="width:${est.nightPerManual ? 100 : pct(est.nightPer, est.nightPerSeuil)}%"></div></div>
        </div>

        <div class="rg-prog-row">
          <div class="rg-prog-head">
            <span>HRG — Compteur commun (seuil 7h48)</span>
            <span>${formatMinsHHMM(est.pot)} / ${formatMinsHHMM(est.rgUnit)}</span>
          </div>
          <div class="rg-prog-track"><div class="rg-prog-fill is-pot" style="width:${pct(est.pot, est.rgUnit)}%"></div></div>
        </div>
      </div>

      <div class="rh-section-card">
        <div class="field-label">Recalage manuel (relevé État RG mensuel)</div>
        <div style="font-size:11.5px; color:#64748b;">Formats acceptés : <strong>24 00</strong>, <strong>24h00</strong>, <strong>24:00</strong> (ou <strong>156</strong> pour 156h00).</div>
        <div class="field-group">
          <label class="field-label">Date du relevé État RG</label>
          <input type="date" id="rgInRefDate" value="${cfg.refDate || TODAY_KEY}">
        </div>
        <div class="grid-2">
          <div class="field-group">
            <label class="field-label">RR — Radio (ex: 23 17)</label>
            <input type="text" id="rgInRR" value="${formatMinsHHMM(inRrVal)}">
          </div>
          <div class="field-group">
            <label class="field-label">RA — RHR &gt; 30h (ex: 86 50)</label>
            <input type="text" id="rgInRA" value="${formatMinsHHMM(inRaVal)}">
          </div>
        </div>
        <div class="grid-2">
          <div class="field-group">
            <label class="field-label">HRG en cours (ex: 1 15)</label>
            <input type="text" id="rgInPot" value="${formatMinsHHMM(inPotVal)}">
          </div>
          <div class="field-group">
            <label class="field-label">RG déclenchés (jours)</label>
            <input type="number" id="rgInDays" min="0" max="50" value="${inDaysVal}">
          </div>
        </div>
        <div class="grid-2" id="rgGrpNightRow">
          <div class="field-group" id="rgGrpNightMid">
            <label class="field-label">Milieu de nuit (seuil 156h)</label>
            <input type="text" id="rgInNightMid" value="${formatMinsHHMM(inNightMidVal)}">
          </div>
          <div class="field-group" id="rgGrpNightPer">
            <label class="field-label">Période de nuit (seuil 300h)</label>
            <input type="text" id="rgInNightPer" value="${formatMinsHHMM(inNightPerVal)}">
          </div>
        </div>
        <label class="checkbox-row" style="margin-top:2px;">
          <input type="checkbox" id="rgInNightMidReached" ${est.nightMidManual ? 'checked' : ''}>
          Seuil 156h (milieu de nuit) atteint
        </label>
        <label class="checkbox-row">
          <input type="checkbox" id="rgInNightPerReached" ${est.nightPerManual ? 'checked' : ''}>
          Seuil 300h (période de nuit) atteint
        </label>
        <label class="checkbox-row">
          <input type="checkbox" id="rgInCasC" ${cfg.casC ? 'checked' : ''}>
          Agent de +50 ans — Cas C (+4 min/h en période de nuit)
        </label>
      </div>
    `;

    ['rgInRR', 'rgInRA', 'rgInPot', 'rgInNightMid', 'rgInNightPer'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('blur', () => {
        const res = parseHHMMToMinsStrict(el.value);
        if (res.ok) {
          el.value = formatMinsHHMM(res.mins);
          el.style.borderColor = '';
        } else {
          el.style.borderColor = '#dc2626';
          showToast(`⚠️ ${res.error}`);
        }
      });
      el.addEventListener('input', () => { el.style.borderColor = ''; });
    });

    const chkMidEl = document.getElementById('rgInNightMidReached');
    const chkPerEl = document.getElementById('rgInNightPerReached');
    const grpMidEl = document.getElementById('rgGrpNightMid');
    const grpPerEl = document.getElementById('rgGrpNightPer');
    const grpRowEl = document.getElementById('rgGrpNightRow');
    const syncNightFieldsVis = () => {
      const hideMid = !!(chkMidEl && chkMidEl.checked);
      const hidePer = !!(chkPerEl && chkPerEl.checked);
      if (grpMidEl) grpMidEl.style.display = hideMid ? 'none' : 'flex';
      if (grpPerEl) grpPerEl.style.display = hidePer ? 'none' : 'flex';
      if (grpRowEl) grpRowEl.style.display = (hideMid && hidePer) ? 'none' : 'grid';
    };
    if (chkMidEl) chkMidEl.addEventListener('change', syncNightFieldsVis);
    if (chkPerEl) chkPerEl.addEventListener('change', syncNightFieldsVis);
    syncNightFieldsVis();

    rgEstModal.classList.add('open');
  }

  if (btnRgEstSave) {
    btnRgEstSave.addEventListener('click', () => {
      const midReachedChk = !!(document.getElementById('rgInNightMidReached') && document.getElementById('rgInNightMidReached').checked);
      const perReachedChk = !!(document.getElementById('rgInNightPerReached') && document.getElementById('rgInNightPerReached').checked);
      const durFields = [
        { id: 'rgInRR', key: 'rrMin', label: 'RR — Radio', skip: false },
        { id: 'rgInRA', key: 'raMin', label: 'RA — RHR > 30h', skip: false },
        { id: 'rgInPot', key: 'rgMin', label: 'HRG en cours', skip: false },
        { id: 'rgInNightMid', key: 'nightMidMin', label: 'Milieu de nuit', skip: midReachedChk },
        { id: 'rgInNightPer', key: 'nightPerMin', label: 'Période de nuit', skip: perReachedChk }
      ];
      const parsedVals = {};
      for (let i = 0; i < durFields.length; i++) {
        const f = durFields[i];
        if (f.skip) {
          parsedVals[f.key] = 0;
          continue;
        }
        const el = document.getElementById(f.id);
        const res = parseHHMMToMinsStrict(el ? el.value : '');
        if (!res.ok) {
          if (el) {
            el.style.borderColor = '#dc2626';
            el.focus();
          }
          showToast(`⚠️ ${f.label} : ${res.error}`);
          return;
        }
        if (el) {
          el.value = formatMinsHHMM(res.mins);
          el.style.borderColor = '';
        }
        parsedVals[f.key] = res.mins;
      }

      const rh = ensureRhState();
      const refDate = (document.getElementById('rgInRefDate') || {}).value || TODAY_KEY;
      rh.rgEst.refDate = refDate;
      rh.rgEst.rrMin = parsedVals.rrMin;
      rh.rgEst.raMin = parsedVals.raMin;
      rh.rgEst.rgMin = parsedVals.rgMin;
      rh.rgEst.rgDays = Math.max(0, Number((document.getElementById('rgInDays') || {}).value) || 0);
      rh.rgEst.nightMidMin = parsedVals.nightMidMin;
      rh.rgEst.nightPerMin = parsedVals.nightPerMin;
      rh.rgEst.nightMidReached = !!(document.getElementById('rgInNightMidReached') && document.getElementById('rgInNightMidReached').checked);
      rh.rgEst.nightPerReached = !!(document.getElementById('rgInNightPerReached') && document.getElementById('rgInNightPerReached').checked);
      rh.rgEst.nightThresholdReached = rh.rgEst.nightMidReached || rh.rgEst.nightPerReached;
      rh.rgEst.casC = !!(document.getElementById('rgInCasC') && document.getElementById('rgInCasC').checked);
      saveState();
      if (getCurrentAdminKey()) refreshAdminBalances(getCurrentAdminKey());
      refreshRhSummaryIfOpen();
      openRgEstModal(activeRgEstYear);
      showToast(`État RG recalé au ${formatDateShortFR(refDate)}`);
    });
  }

  if (btnRgEstReset) {
    btnRgEstReset.addEventListener('click', () => {
      const rh = ensureRhState();
      rh.rgEst.refDate = '';
      rh.rgEst.rrMin = 0;
      rh.rgEst.rxMin = 0;
      rh.rgEst.raMin = 0;
      rh.rgEst.rgMin = 0;
      rh.rgEst.rgDays = 0;
      rh.rgEst.nightMidMin = 0;
      rh.rgEst.nightPerMin = 0;
      rh.rgEst.nightMidReached = false;
      rh.rgEst.nightPerReached = false;
      rh.rgEst.nightThresholdReached = false;
      saveState();
      if (getCurrentAdminKey()) refreshAdminBalances(getCurrentAdminKey());
      refreshRhSummaryIfOpen();
      openRgEstModal(activeRgEstYear);
      showToast('Estimation ~RG réinitialisée au 1er janvier');
    });
  }

  // =========================================================================
  // 16B. V66 — COMPTE ÉPARGNE TEMPS (CET : 2 SOUS-COMPTES, 10 J/AN, +1 ABOND.)
  // =========================================================================

  const cetModal = document.getElementById('cetModal');
  const cetModalTitle = document.getElementById('cetModalTitle');
  const cetModalBody = document.getElementById('cetModalBody');
  let activeCetYear = Number(TODAY_KEY.slice(0, 4));

  function openCetModal(year) {
    activeCetYear = year || Number(TODAY_KEY.slice(0, 4));
    const info = computeCetInfo(activeCetYear);
    const rfInfo = computeRfInfo(activeCetYear);
    const cet = ensureCetState();

    if (cetModalTitle) cetModalTitle.textContent = `CET (${activeCetYear}) — 2 sous-comptes`;

    const trListHtml = info.yearTransfers.length
      ? info.yearTransfers.map((tr, idx) => {
          const destLbl = tr.target === 'final' ? "Fin d'activité" : 'Courant';
          const srcLbl = tr.rfCode
            ? `${tr.rfCode}${tr.rfName ? ` — ${tr.rfName}` : ''}`
            : tr.source;
          return `<div class="rh-tl-row"><span><strong>+${tr.days} j</strong> (${srcLbl}) → <em>${destLbl}</em></span><button type="button" class="btn btn-danger btn-sm" data-del-cet-tr="${idx}">✕</button></div>`;
        }).join('')
      : `<div style="font-size:12px; color:#64748b;">Aucun transfert enregistré en ${activeCetYear}.</div>`;

    const rfPickerItemsHtml = rfInfo.availableRfOptions.length
      ? rfInfo.availableRfOptions.map((opt, idx) => {
          if (opt.isManual) {
            return `
              <div class="cet-rf-item">
                <span><span class="rh-hol-code">RF</span>Reliquat manuel sans code (reste ${opt.remaining})</span>
                <input type="number" id="cetRfManualDays" min="0" max="${opt.remaining}" value="0" style="width:58px; padding:4px 6px; font-size:12.5px; text-align:center;">
              </div>`;
          }
          let validBadge = '';
          if (opt.status === 'expired') validBadge = `<span class="rh-badge-exp">Expiré</span>`;
          else if (opt.status === 'soon') validBadge = `<span class="rh-badge-warn">⏳ ${opt.daysLeft} j</span>`;
          else validBadge = `<span class="rh-badge-open">${opt.daysLeft} j</span>`;
          return `
            <label class="cet-rf-item">
              <span style="display:flex; align-items:center; gap:6px; min-width:0;">
                <input type="checkbox" class="cet-rf-chk" data-rf-code="${opt.rfCode}" data-rf-name="${escapeAttr(opt.name)}" style="width:16px; height:16px; flex-shrink:0;">
                <span><span class="rh-hol-code">${opt.rfCode}</span><strong>${opt.name}</strong> (${formatDateShortFR(opt.key).slice(0, 5)})</span>
              </span>
              ${validBadge}
            </label>`;
        }).join('')
      : `<div style="font-size:12px; color:#64748b;">Aucun RF disponible à transférer pour ${activeCetYear}.</div>`;

    if (cetModalBody) {
      cetModalBody.innerHTML = [
        '<div class="rh-sub-grid">',
        '  <div class="rh-sub-box">',
        '    <div class="field-label">Courant (plaf. 20 j)</div>',
        `    <div class="rh-sub-val">${info.currentBalance} / 20 j</div>`,
        `    <div style="font-size:11px; color:${info.currentBalance > 20 ? '#dc2626' : '#64748b'}; font-weight:${info.currentBalance > 20 ? '800' : '400'};">${info.currentBalance > 20 ? '⚠️ Plafond 20 j dépassé' : `${info.posedCetCount} CET posé(s)`}</div>`,
        '  </div>',
        '  <div class="rh-sub-box">',
        '    <div class="field-label">Fin d\'activité (plaf. 250 j)</div>',
        `    <div class="rh-sub-val">${info.finalSavedTotal + info.finalBonusTotal} / 250 j</div>`,
        `    <div style="font-size:11px; color:${(info.finalSavedTotal + info.finalBonusTotal) > 250 ? '#dc2626' : '#64748b'}; font-weight:${(info.finalSavedTotal + info.finalBonusTotal) > 250 ? '800' : '400'};">${(info.finalSavedTotal + info.finalBonusTotal) > 250 ? '⚠️ Plafond 250 j dépassé' : `${info.finalSavedTotal} j épargnés + ${info.finalBonusTotal} j abond.`}</div>`,
        '  </div>',
        '</div>',
        '<div class="rh-section-card">',
        `  <div class="field-label">Épargne annuelle ${activeCetYear} : ${info.savedInYear} / 10 j max (hors abond.)</div>`,
        '  <div class="grid-3">',
        '    <div class="field-group"><label class="field-label">Source</label><select id="cetTrSource"><option value="CA">CA (max 8 j/an)</option><option value="RG">RG</option><option value="RF">RF</option><option value="Médaille">Médaille</option></select></div>',
        '    <div class="field-group" id="cetTrDaysGroup"><label class="field-label">Jours</label><input type="number" id="cetTrDays" min="1" max="10" value="1"></div>',
        '    <div class="field-group"><label class="field-label">Sous-compte</label><select id="cetTrTarget"><option value="current">Courant</option><option value="final">Fin d\'activité</option></select></div>',
        '  </div>',
        '  <div id="cetRfPickerBox" style="display:none; flex-direction:column; gap:6px;">',
        '    <div class="field-label">Choisir le(s) RF à transférer vers le CET</div>',
        `    <div class="cet-rf-list">${rfPickerItemsHtml}</div>`,
        '  </div>',
        '  <button type="button" class="btn btn-primary btn-sm" id="btnCetAddTransfer">+ Transférer vers le CET</button>',
        `  <div class="rh-timeline-list">${trListHtml}</div>`,
        '</div>',
        '<button type="button" class="rh-init-link-btn" id="btnCetGoDepart">⚙️ Soldes de départ CET dans Paramètres → Débuter</button>'
      ].join('');

      const srcSel = document.getElementById('cetTrSource');
      const daysGrp = document.getElementById('cetTrDaysGroup');
      const rfPickerBox = document.getElementById('cetRfPickerBox');
      if (srcSel && daysGrp && rfPickerBox) {
        const syncSrcUI = () => {
          const isRf = srcSel.value === 'RF';
          rfPickerBox.style.display = isRf ? 'flex' : 'none';
          daysGrp.style.display = isRf ? 'none' : 'flex';
        };
        srcSel.onchange = syncSrcUI;
        syncSrcUI();
      }

      const goDepBtn = document.getElementById('btnCetGoDepart');
      if (goDepBtn) {
        goDepBtn.onclick = () => {
          const yrSel = document.getElementById('initRhYear');
          if (yrSel) yrSel.value = String(activeCetYear);
          openSettingsOnTab('tabAncrages');
        };
      }

      const addTrBtn = document.getElementById('btnCetAddTransfer');
      if (addTrBtn) {
        addTrBtn.onclick = () => {
          const src = (document.getElementById('cetTrSource') || {}).value || 'CA';
          const target = (document.getElementById('cetTrTarget') || {}).value || 'current';
          const curInfo = computeCetInfo(activeCetYear);

          let days = 0;
          const selectedSpecificRfs = [];
          let manualRfDays = 0;

          if (src === 'RF') {
            cetModalBody.querySelectorAll('.cet-rf-chk:checked').forEach(chk => {
              selectedSpecificRfs.push({
                rfCode: chk.dataset.rfCode || '',
                rfName: chk.dataset.rfName || ''
              });
            });
            const manEl = document.getElementById('cetRfManualDays');
            manualRfDays = manEl ? Math.max(0, Math.round(Number(manEl.value) || 0)) : 0;
            const curRfInf = computeRfInfo(activeCetYear);
            if (manualRfDays > curRfInf.manualPoolRemaining) {
              showToast(`Reliquat manuel RF insuffisant (reste ${curRfInf.manualPoolRemaining} j)`);
              return;
            }
            days = selectedSpecificRfs.length + manualRfDays;
            if (days <= 0) {
              showToast('Sélectionne au moins un RF à transférer');
              return;
            }
          } else {
            days = Math.max(1, Number((document.getElementById('cetTrDays') || {}).value) || 0);
          }

          if (curInfo.savedInYear + days > 10) {
            showToast(`Plafond annuel CET dépassé (${curInfo.savedInYear + days}/10 j max)`);
            return;
          }
          if (src === 'CA' && curInfo.caSavedInYear + days > 8) {
            showToast(`Plafond CA vers CET dépassé (${curInfo.caSavedInYear + days}/8 j max/an)`);
            return;
          }
          if (src === 'CA') {
            const caInf = computeCarryCounterInfo('CA', activeCetYear);
            if (days > caInf.remaining) {
              showToast(`Solde CA insuffisant (reste ${caInf.remaining} j)`);
              return;
            }
          } else if (src === 'RG') {
            const rgInf = computeRgOfficialInfo(activeCetYear);
            if (days > rgInf.remaining) {
              showToast(`Solde RG insuffisant (reste ${rgInf.remaining} j)`);
              return;
            }
          } else if (src === 'RF') {
            const rfInf2 = computeRfInfo(activeCetYear);
            if (days > rfInf2.remaining) {
              showToast(`Solde RF insuffisant (reste ${rfInf2.remaining} j)`);
              return;
            }
          }

          const shouldCreditBonus = !curInfo.bonusAlreadyDoneForYear;
          const addedBonusDays = shouldCreditBonus ? 1 : 0;
          if (target === 'current') {
            const nextCurBal = curInfo.currentBalance + days + addedBonusDays;
            if (nextCurBal > 20) {
              showToast(`Plafond sous-compte Courant atteint (20 j max : ${curInfo.currentBalance} j actuellement)`);
              return;
            }
          } else {
            const nextFinTotal = curInfo.finalSavedTotal + curInfo.finalBonusTotal + days + addedBonusDays;
            if (nextFinTotal > 250) {
              showToast(`Plafond Fin d'activité atteint (250 j max : ${curInfo.finalSavedTotal + curInfo.finalBonusTotal} j actuellement)`);
              return;
            }
          }

          if (src === 'RF') {
            selectedSpecificRfs.forEach(item => {
              cet.transfers.push({
                year: activeCetYear.toString(),
                source: 'RF',
                days: 1,
                target,
                date: TODAY_KEY,
                rfCode: item.rfCode,
                rfName: item.rfName
              });
            });
            if (manualRfDays > 0) {
              cet.transfers.push({
                year: activeCetYear.toString(),
                source: 'RF',
                days: manualRfDays,
                target,
                date: TODAY_KEY
              });
            }
          } else {
            cet.transfers.push({ year: activeCetYear.toString(), source: src, days, target, date: TODAY_KEY });
          }

          if (shouldCreditBonus) {
            cet.yearBonus[activeCetYear.toString()] = { target, days: 1 };
          }
          saveState();
          if (getCurrentAdminKey()) refreshAdminBalances(getCurrentAdminKey());
        refreshRhSummaryIfOpen();
          openCetModal(activeCetYear);
          const destName = target === 'final' ? "Fin d'activité" : 'Courant';
          const srcSummary = (src === 'RF' && selectedSpecificRfs.length)
            ? selectedSpecificRfs.map(x => x.rfCode).join(', ') + (manualRfDays ? ` + ${manualRfDays} RF` : '')
            : src;
          showToast(shouldCreditBonus
            ? `+${days} j (${srcSummary}) + 1 j abondement placés en ${destName}`
            : `+${days} j (${srcSummary}) transférés vers le CET`);
        };
      }

      cetModalBody.querySelectorAll('[data-del-cet-tr]').forEach(btn => {
        btn.onclick = () => {
          const localIdx = Number(btn.dataset.delCetTr);
          const targetObj = info.yearTransfers[localIdx];
          if (!targetObj) return;
          const globalIdx = cet.transfers.indexOf(targetObj);
          if (globalIdx >= 0) {
            cet.transfers.splice(globalIdx, 1);
            const remainingForYear = cet.transfers.filter(tr => tr && tr.year === activeCetYear.toString()).reduce((a, b) => a + (Number(b.days) || 0), 0);
            const manualForYear = Number(cet.yearSavedManual[activeCetYear.toString()]) || 0;
            if (remainingForYear === 0 && manualForYear === 0 && cet.yearBonus[activeCetYear.toString()]) {
              delete cet.yearBonus[activeCetYear.toString()];
            }
            saveState();
            if (getCurrentAdminKey()) refreshAdminBalances(getCurrentAdminKey());
        refreshRhSummaryIfOpen();
            openCetModal(activeCetYear);
            showToast('Transfert annulé');
          }
        };
      });
    }

    if (cetModal) cetModal.classList.add('open');
  }

  // ----- SECTION INITIALISATION DES COMPTEURS DANS L'ONGLET DÉBUTER -----
  function populateInitRfAddSelect(year, alsaceMoselle) {
    const sel = document.getElementById('initRfAddSelect');
    if (!sel) return;
    sel.innerHTML = '';
    const optGen = document.createElement('option');
    optGen.value = '';
    optGen.textContent = 'RF (sans code — pas de date limite)';
    sel.appendChild(optGen);

    const hols = getEligibleFrenchHolidays(year, !!alsaceMoselle);
    hols.forEach(h => {
      const o = document.createElement('option');
      o.value = h.code;
      o.textContent = `${holidayCodeToRfCode(h.code)} — ${h.name} (${formatDateShortFR(h.key).slice(0, 5)})`;
      sel.appendChild(o);
    });
  }

  function renderInitRfItemsList(year) {
    const box = document.getElementById('initRfItemsList');
    if (!box) return;
    const rh = ensureRhState();
    const yStr = String(year);
    const list = (rh.initRfItems && Array.isArray(rh.initRfItems[yStr])) ? rh.initRfItems[yStr] : [];
    box.innerHTML = '';
    if (!list.length) {
      box.innerHTML = '<div style="font-size:11.5px; color:#64748b;">Aucun RF restant ajouté.</div>';
      return;
    }
    list.forEach((it, idx) => {
      const row = document.createElement('div');
      row.className = 'rh-tl-row';
      let leftHtml = '';
      if (it.code) {
        const dl = it.holidayDateKey ? addMonthsToDateKey(it.holidayDateKey, 3) : '';
        const dlTxt = dl ? ` • avant ${formatDateShortFR(dl).slice(0, 5)}` : '';
        leftHtml = `<span><span class="rh-hol-code">${it.rfCode || holidayCodeToRfCode(it.code)}</span><strong>${it.name || it.code}</strong>${dlTxt}</span>`;
      } else {
        leftHtml = `<span><span class="rh-hol-code">RF</span>Sans code (pas de date limite)</span>`;
      }
      row.innerHTML = leftHtml;
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger btn-sm';
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', () => {
        rh.initRfItems[yStr].splice(idx, 1);
        saveState();
        renderInitRfItemsList(year);
        if (getCurrentAdminKey()) refreshAdminBalances(getCurrentAdminKey());
        refreshRhSummaryIfOpen();
        rerenderVisibleMonths();
      });
      row.appendChild(delBtn);
      box.appendChild(row);
    });
  }

  function updateCarryInitLivePreview(type, year) {
    const inp = document.getElementById(type === 'RM' ? 'initRmRem' : 'initCaRem');
    const prevEl = document.getElementById(type === 'RM' ? 'initRmPreview' : 'initCaPreview');
    if (!inp || !prevEl) return;
    const rh = ensureRhState();
    const yStr = String(year);
    const baseOnly = type === 'RM' ? 10 : 28;
    const extra = type === 'CA' ? (Number((rh.caExtra && rh.caExtra[yStr]) || 0) || 0) : 0;
    const baseQuota = baseOnly + extra;
    const raw = (inp.value || '').trim();

    if (raw === '') {
      let autoCarry = 0;
      if (hasAnyActivityInYear(year - 1)) {
        const prev = computeCarryCounterInfo(type, year - 1, 1);
        autoCarry = Math.max(0, prev.remaining);
      }
      if (autoCarry > 0) {
        const seq = [];
        for (let k = autoCarry; k >= 1 && seq.length < 2; k--) seq.push(`${type}-${k}`);
        if (autoCarry > 2) seq.push('…', `${type}-1`);
        prevEl.innerHTML = `Calcul auto : <strong>${autoCarry} j de report</strong> → prochains : <strong>${seq.join(', ')}</strong>, puis <strong>${type}1</strong>`;
      } else {
        prevEl.innerHTML = `Calcul auto : aucun report → prochains : <strong>${type}1, ${type}2, ${type}3</strong>`;
      }
      return;
    }

    const n = Math.max(0, Math.round(Number(raw) || 0));
    if (n === 0) {
      prevEl.innerHTML = `<strong>Compteur à 0</strong> (tous les ${type} de l'année déjà pris)`;
      return;
    }
    if (n > baseQuota) {
      const carry = n - baseQuota;
      const seq = [];
      for (let k = carry; k >= 1 && seq.length < 3; k--) seq.push(`${type}-${k}`);
      if (carry > 3) seq.push('…', `${type}-1`);
      prevEl.innerHTML = `<strong>${carry} jour${carry > 1 ? 's' : ''} de report</strong> → prochains : <strong>${seq.join(', ')}</strong>, puis <strong>${type}1</strong>`;
      return;
    }
    const taken = baseQuota - n;
    const startNum = taken + 1;
    const seq = [];
    for (let i = 0; i < Math.min(3, n); i++) seq.push(`${type}${startNum + i}`);
    if (taken === 0) {
      prevEl.innerHTML = `Aucun report → prochains : <strong>${seq.join(', ')}</strong>`;
    } else {
      prevEl.innerHTML = `<strong>${taken} déjà pris</strong> → prochains : <strong>${seq.join(', ')}</strong>`;
    }
  }

  function renderRhInitSection() {
    const yrSel = document.getElementById('initRhYear');
    if (!yrSel) return;
    const curY = Number(TODAY_KEY.slice(0, 4));
    if (!yrSel.options.length) {
      for (let y = curY - 1; y <= curY + 2; y++) {
        const o = document.createElement('option');
        o.value = String(y);
        o.textContent = String(y);
        if (y === curY) o.selected = true;
        yrSel.appendChild(o);
      }
    }
    const year = Number(yrSel.value) || curY;
    const yStr = String(year);
    const rh = ensureRhState();

    const startDtEl = document.getElementById('initRhStartDate');
    if (startDtEl) startDtEl.value = rh.startDate || '';

    const chkAls = document.getElementById('initChkAlsace');
    if (chkAls) chkAls.checked = !!rh.alsaceMoselle;

    populateInitRfAddSelect(year, !!rh.alsaceMoselle);
    renderInitRfItemsList(year);

    const rpAnc = rh.rpAnchors[yStr] || null;
    const rpDateEl = document.getElementById('initRpDate');
    const rpNumEl = document.getElementById('initRpNum');
    const rpClrEl = document.getElementById('initRpClear');
    if (rpDateEl) rpDateEl.value = (rpAnc && rpAnc.dateKey) || '';
    if (rpNumEl) rpNumEl.value = (rpAnc && rpAnc.num) ? String(rpAnc.num) : '';
    if (rpClrEl) rpClrEl.style.display = rpAnc ? 'inline-flex' : 'none';

    const rmInfo = computeCarryCounterInfo('RM', year);
    const rmRemEl = document.getElementById('initRmRem');
    if (rmRemEl) {
      rmRemEl.value = (rh.rmInitRem && rh.rmInitRem[yStr] !== undefined && rh.rmInitRem[yStr] !== null && rh.rmInitRem[yStr] !== '')
        ? String(rh.rmInitRem[yStr])
        : '';
      rmRemEl.placeholder = `Auto (${rmInfo.baseQuota + rmInfo.carryFromPrev})`;
    }
    updateCarryInitLivePreview('RM', year);

    const caInfo = computeCarryCounterInfo('CA', year);
    const caTitleEl = document.getElementById('initCaTitleLbl');
    if (caTitleEl) {
      caTitleEl.textContent = caInfo.extraDays > 0
        ? `CA — Congés annuels (${caInfo.baseQuota} j/an dont +${caInfo.extraDays} exc.)`
        : 'CA — Congés annuels (28 j/an)';
    }
    const caRemEl = document.getElementById('initCaRem');
    if (caRemEl) {
      caRemEl.value = (rh.caInitRem && rh.caInitRem[yStr] !== undefined && rh.caInitRem[yStr] !== null && rh.caInitRem[yStr] !== '')
        ? String(rh.caInitRem[yStr])
        : '';
      caRemEl.placeholder = `Auto (${caInfo.baseQuota + caInfo.carryFromPrev})`;
    }
    updateCarryInitLivePreview('CA', year);

    const ahInfo = computeAhInfo(year);
    const jfcInfo = computeJfcInfo(year);
    const chkAh = document.getElementById('initAhTaken');
    const chkJ1 = document.getElementById('initJfc1Taken');
    const chkJ2 = document.getElementById('initJfc2Taken');
    const hintAh = document.getElementById('initAhCalHint');
    const hintJ1 = document.getElementById('initJfc1CalHint');
    const hintJ2 = document.getElementById('initJfc2CalHint');
    if (chkAh) chkAh.checked = !!ahInfo.takenManual;
    if (chkJ1) chkJ1.checked = !!jfcInfo.jfc1Manual;
    if (chkJ2) chkJ2.checked = !!jfcInfo.jfc2Manual;
    if (hintAh) hintAh.textContent = ahInfo.calDate ? `(Posé le ${formatDateShortFR(ahInfo.calDate).slice(0, 5)})` : '';
    if (hintJ1) hintJ1.textContent = jfcInfo.jfc1CalDate ? `(Posé le ${formatDateShortFR(jfcInfo.jfc1CalDate).slice(0, 5)})` : '';
    if (hintJ2) hintJ2.textContent = jfcInfo.jfc2CalDate ? `(Posé le ${formatDateShortFR(jfcInfo.jfc2CalDate).slice(0, 5)})` : '';

    const cetInfo = computeCetInfo(year);
    const cetCurEl = document.getElementById('initCetCur');
    const cetFinEl = document.getElementById('initCetFin');
    const cetChkEl = document.getElementById('initCetChkBonus');
    const cetChkLbl = document.getElementById('initCetChkBonusLbl');
    const cetDaysGrp = document.getElementById('initCetSavedDaysGroup');
    const cetDaysLbl = document.getElementById('initCetSavedDaysLbl');
    const cetDaysEl = document.getElementById('initCetSavedDays');
    if (cetCurEl) cetCurEl.value = String(cetInfo.currentBalance);
    if (cetFinEl) cetFinEl.value = String(cetInfo.finalSavedTotal + cetInfo.finalBonusTotal);
    const hasManualBonus = !!(cetInfo.manualSavedInYear > 0 || cetInfo.curYearBonus);
    if (cetChkEl) cetChkEl.checked = hasManualBonus;
    if (cetChkLbl) cetChkLbl.textContent = `Abondement (${year}) déjà reçu avant l'appli`;
    if (cetDaysLbl) cetDaysLbl.textContent = `Jours déjà épargnés avant l'appli en ${year} (1 à 10, hors abond.)`;
    if (cetDaysEl) cetDaysEl.value = String(cetInfo.manualSavedInYear > 0 ? cetInfo.manualSavedInYear : 1);
    if (cetDaysGrp) cetDaysGrp.style.display = hasManualBonus ? 'flex' : 'none';
  }

  (function bindRhInitSection() {
    const yrSel = document.getElementById('initRhYear');
    if (yrSel) yrSel.addEventListener('change', renderRhInitSection);

    const chkAls = document.getElementById('initChkAlsace');
    if (chkAls) {
      chkAls.addEventListener('change', () => {
        const year = Number((document.getElementById('initRhYear') || {}).value) || Number(TODAY_KEY.slice(0, 4));
        populateInitRfAddSelect(year, !!chkAls.checked);
      });
    }

    const btnRfAdd = document.getElementById('btnInitRfAdd');
    if (btnRfAdd) {
      btnRfAdd.addEventListener('click', () => {
        const year = Number((document.getElementById('initRhYear') || {}).value) || Number(TODAY_KEY.slice(0, 4));
        const yStr = String(year);
        const rh = ensureRhState();
        if (!rh.initRfItems || typeof rh.initRfItems !== 'object') rh.initRfItems = {};
        if (!Array.isArray(rh.initRfItems[yStr])) rh.initRfItems[yStr] = [];

        const sel = document.getElementById('initRfAddSelect');
        const hCode = sel ? String(sel.value || '').trim().toUpperCase() : '';
        if (hCode) {
          if (rh.initRfItems[yStr].some(x => x && x.code === hCode)) {
            showToast(`${holidayCodeToRfCode(hCode)} est déjà dans la liste`);
            return;
          }
          const startDt = ((document.getElementById('initRhStartDate') || {}).value || '').trim() || rh.startDate || TODAY_KEY;
          const matchCur = getEligibleFrenchHolidays(year, true).find(x => x.code === hCode);
          const matchPrev = getEligibleFrenchHolidays(year - 1, true).find(x => x.code === hCode);
          let chosen = matchCur;
          if (matchCur && matchCur.key > startDt && matchPrev) {
            chosen = matchPrev;
          }
          rh.initRfItems[yStr].push({
            id: 'rfinit_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            code: hCode,
            rfCode: holidayCodeToRfCode(hCode),
            name: chosen ? chosen.name : hCode,
            holidayDateKey: chosen ? chosen.key : `${year}-01-01`
          });
        } else {
          rh.initRfItems[yStr].push({
            id: 'rfinit_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            code: '',
            rfCode: 'RF',
            name: 'Sans code',
            holidayDateKey: ''
          });
        }
        saveState();
        renderInitRfItemsList(year);
        if (getCurrentAdminKey()) refreshAdminBalances(getCurrentAdminKey());
        refreshRhSummaryIfOpen();
        rerenderVisibleMonths();
      });
    }

    const cetChkEl = document.getElementById('initCetChkBonus');
    const cetDaysGrp = document.getElementById('initCetSavedDaysGroup');
    if (cetChkEl && cetDaysGrp) {
      cetChkEl.addEventListener('change', () => {
        cetDaysGrp.style.display = cetChkEl.checked ? 'flex' : 'none';
      });
    }

    const bindClearAnchor = (btnId, propName, lbl) => {
      const b = document.getElementById(btnId);
      if (!b) return;
      b.addEventListener('click', () => {
        const year = Number((document.getElementById('initRhYear') || {}).value) || Number(TODAY_KEY.slice(0, 4));
        const rh = ensureRhState();
        delete rh[propName][String(year)];
        saveState();
        renderRhInitSection();
        if (getCurrentAdminKey()) refreshAdminBalances(getCurrentAdminKey());
        refreshRhSummaryIfOpen();
        rerenderVisibleMonths();
        showToast(`Recalage ${lbl} supprimé`);
      });
    };
    bindClearAnchor('initRpClear', 'rpAnchors', 'RP');

    const rmRemInp = document.getElementById('initRmRem');
    if (rmRemInp) {
      rmRemInp.addEventListener('input', () => {
        const y = Number((document.getElementById('initRhYear') || {}).value) || Number(TODAY_KEY.slice(0, 4));
        updateCarryInitLivePreview('RM', y);
      });
    }
    const caRemInp = document.getElementById('initCaRem');
    if (caRemInp) {
      caRemInp.addEventListener('input', () => {
        const y = Number((document.getElementById('initRhYear') || {}).value) || Number(TODAY_KEY.slice(0, 4));
        updateCarryInitLivePreview('CA', y);
      });
    }

    const saveBtn = document.getElementById('btnSaveRhInit');
    if (saveBtn) {
      saveBtn.addEventListener('click', () => {
        const year = Number((document.getElementById('initRhYear') || {}).value) || Number(TODAY_KEY.slice(0, 4));
        const yStr = String(year);
        const rh = ensureRhState();
        const cet = ensureCetState();

        const curVal = Number((document.getElementById('initCetCur') || {}).value) || 0;
        const finTotVal = Number((document.getElementById('initCetFin') || {}).value) || 0;
        if (curVal > 20) {
          showToast('Le sous-compte Courant est plafonné à 20 jours max');
          return;
        }
        if (finTotVal > 250) {
          showToast("Le sous-compte Fin d'activité est plafonné à 250 jours max");
          return;
        }

        const cetChk = !!(document.getElementById('initCetChkBonus') || {}).checked;
        if (cetChk) {
          const savedDaysVal = Number((document.getElementById('initCetSavedDays') || {}).value);
          if (!Number.isFinite(savedDaysVal) || savedDaysVal < 1 || savedDaysVal > 10) {
            showToast('CET : indique un nombre de jours déjà épargnés entre 1 et 10');
            return;
          }
          cet.yearSavedManual[yStr] = Math.round(savedDaysVal);
        } else {
          delete cet.yearSavedManual[yStr];
          delete cet.yearBonus[yStr];
        }

        rh.initialized = true;
        const startDtEl = document.getElementById('initRhStartDate');
        if (startDtEl) rh.startDate = (startDtEl.value || '').trim();

        const chkAlsEl = document.getElementById('initChkAlsace');
        if (chkAlsEl) rh.alsaceMoselle = !!chkAlsEl.checked;

        const rpDt = ((document.getElementById('initRpDate') || {}).value || '').trim();
        const rpNum = Number((document.getElementById('initRpNum') || {}).value);
        if (rpDt && rpNum >= 1) rh.rpAnchors[yStr] = { dateKey: rpDt, num: Math.round(rpNum) };

        if (!rh.rmInitRem || typeof rh.rmInitRem !== 'object') rh.rmInitRem = {};
        if (!rh.caInitRem || typeof rh.caInitRem !== 'object') rh.caInitRem = {};

        const rmRemRaw = ((document.getElementById('initRmRem') || {}).value || '').trim();
        if (rmRemRaw !== '') {
          rh.rmInitRem[yStr] = Math.max(0, Math.round(Number(rmRemRaw) || 0));
        } else {
          delete rh.rmInitRem[yStr];
        }
        delete rh.rmCarry[yStr];
        delete rh.rmAnchors[yStr];

        const caRemRaw = ((document.getElementById('initCaRem') || {}).value || '').trim();
        if (caRemRaw !== '') {
          rh.caInitRem[yStr] = Math.max(0, Math.round(Number(caRemRaw) || 0));
        } else {
          delete rh.caInitRem[yStr];
        }
        delete rh.caCarry[yStr];
        delete rh.caAnchors[yStr];
        delete rh.rfAdjust[yStr];
        delete rh.rfAnchors[yStr];

        if (!rh.ahTaken || typeof rh.ahTaken !== 'object') rh.ahTaken = {};
        if (!rh.jfc1Taken || typeof rh.jfc1Taken !== 'object') rh.jfc1Taken = {};
        if (!rh.jfc2Taken || typeof rh.jfc2Taken !== 'object') rh.jfc2Taken = {};
        rh.ahTaken[yStr] = !!(document.getElementById('initAhTaken') || {}).checked;
        rh.jfc1Taken[yStr] = !!(document.getElementById('initJfc1Taken') || {}).checked;
        rh.jfc2Taken[yStr] = !!(document.getElementById('initJfc2Taken') || {}).checked;
        delete rh.ahAdjust[yStr];
        delete rh.jfcAdjust[yStr];

        let transCur = 0, transFin = 0;
        cet.transfers.forEach(tr => {
          if (!tr) return;
          const d = Number(tr.days) || 0;
          if (tr.target === 'final') transFin += d;
          else transCur += d;
        });
        let bonCur = 0, bonFin = 0;
        Object.values(cet.yearBonus).forEach(b => {
          if (!b) return;
          if (b.target === 'final') bonFin += 1;
          else bonCur += 1;
        });
        const posedCount = getAllTimeStatusCount('CET');
        cet.currentBase = curVal + posedCount - transCur - bonCur;
        cet.finalBonusBase = 0;
        cet.finalSavedBase = finTotVal - transFin - bonFin;

        saveState();
        renderRhInitSection();
        if (getCurrentAdminKey()) refreshAdminBalances(getCurrentAdminKey());
        refreshRhSummaryIfOpen();
        rerenderVisibleMonths();
        showToast(`Initialisation ${year} enregistrée`);
      });
    }
  })();

  (function bindCetAdminTile() {
    const poseBtn = document.getElementById('btnAdminCetPose');
    const balBtn = null;
    if (poseBtn) {
      poseBtn.addEventListener('click', () => {
        if (Date.now() < getAdminModalLockUntil()) return;
        if (!getCurrentAdminKey()) return;
        applyStatusToAdminDay(getCurrentAdminKey(), 'CET');
      });
    }
    if (balBtn) {
      balBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (Date.now() < getAdminModalLockUntil()) return;
        const year = getCurrentAdminKey() ? Number(getCurrentAdminKey().slice(0, 4)) : Number(TODAY_KEY.slice(0, 4));
        openCetModal(year);
      });
    }
  })();

  const btnOpenRhMemento = document.getElementById('btnOpenRhMemento');
  const rhMementoModal = document.getElementById('rhMementoModal');
  if (btnOpenRhMemento && rhMementoModal) {
    btnOpenRhMemento.addEventListener('click', () => {
      rhMementoModal.classList.add('open');
    });
  }


  // =========================================================================
  // 21. MODULES OPTIONNELS (ESSENTIEL / COMPLET) & VERSION
  // =========================================================================

  // =========================================================================
  // V1.3 — MODALE COMPTEURS & SOLDES (TUILE 📊 DANS LA BARRE DU HAUT)
  // =========================================================================
  const rhSummaryModal = document.getElementById('rhSummaryModal');
  const rhSumYearSelect = document.getElementById('rhSumYearSelect');
  const rhSummaryGrid = document.getElementById('rhSummaryGrid');
  let activeRhSummaryYear = Number(TODAY_KEY.slice(0, 4));

  function populateRhSumYearSelect(selectedYear) {
    if (!rhSumYearSelect) return;
    const curY = Number(TODAY_KEY.slice(0, 4));
    rhSumYearSelect.innerHTML = '';
    for (let y = curY - 1; y <= curY + 2; y++) {
      const o = document.createElement('option');
      o.value = String(y);
      o.textContent = String(y);
      if (y === selectedYear) o.selected = true;
      rhSumYearSelect.appendChild(o);
    }
  }

  function isRhCountersInitialized() {
    const rh = ensureRhState();
    if (rh.initialized) return true;
    if ((rh.startDate || '').trim()) return true;
    if (Array.isArray(state.grilles) && state.grilles.length > 0) return true;
    if (Array.isArray(state.anchors) && state.anchors.length > 0) return true;
    if (state.overrides && Object.keys(state.overrides).length > 0) return true;
    const hasNonEmptyObj = (o) => !!(o && typeof o === 'object' && Object.keys(o).some(k => {
      const v = o[k];
      if (Array.isArray(v)) return v.length > 0;
      return v !== undefined && v !== null && v !== '' && v !== false;
    }));
    if (hasNonEmptyObj(rh.initRfItems) || hasNonEmptyObj(rh.rpAnchors) || hasNonEmptyObj(rh.rmInitRem) || hasNonEmptyObj(rh.caInitRem) || hasNonEmptyObj(rh.rgOfficial) || hasNonEmptyObj(rh.caExtra) || hasNonEmptyObj(rh.ahTaken) || hasNonEmptyObj(rh.jfc1Taken) || hasNonEmptyObj(rh.jfc2Taken)) {
      return true;
    }
    const cet = ensureCetState();
    if ((Number(cet.currentBase) || 0) > 0 || (Number(cet.finalSavedBase) || 0) > 0 || (Number(cet.finalBonusBase) || 0) > 0 || (Array.isArray(cet.transfers) && cet.transfers.length > 0)) {
      return true;
    }
    if (rh.rgEst && (rh.rgEst.refDate || '').trim()) return true;
    return false;
  }

  function openInitCountersFromSummary() {
    if (rhSummaryModal) rhSummaryModal.classList.remove('open');
    if (settingsModal) {
      settingsModal.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      settingsModal.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      const firstTab = settingsModal.querySelector('.tab-btn[data-tab="tabAncrages"]');
      const firstPanel = document.getElementById('tabAncrages');
      if (firstTab) firstTab.classList.add('active');
      if (firstPanel) firstPanel.classList.add('active');
      renderAnchorsList();
      renderRhInitSection();
      settingsModal.classList.add('open');
      const det = document.getElementById('rhInitDetails');
      if (det) {
        det.open = true;
        setTimeout(() => { det.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 120);
      }
    }
  }

  function renderRhSummaryModal(year) {
    if (!rhSummaryGrid) return;
    activeRhSummaryYear = year || Number(TODAY_KEY.slice(0, 4));
    const y = activeRhSummaryYear;
    const f = getFeatures();
    rhSummaryGrid.innerHTML = '';

    if (!isRhCountersInitialized()) {
      const notice = document.createElement('div');
      notice.className = 'info-box';
      notice.style.gridColumn = '1 / -1';
      notice.innerHTML = `<strong>Compteurs vierges :</strong> initialise tes soldes de départ ou importe une sauvegarde pour activer le suivi automatique.`;
      rhSummaryGrid.appendChild(notice);

      const blankBtn = (code, cls) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'rh-sum-card' + (cls ? (' ' + cls) : '');
        b.innerHTML = `<div class="rh-sum-head"><span class="rh-sum-code">${code}</span><span class="rh-sum-val">—</span></div><div class="rh-sum-sub">À initialiser</div>`;
        b.addEventListener('click', openInitCountersFromSummary);
        rhSummaryGrid.appendChild(b);
      };
      if (f.rhCounters) {
        blankBtn('CA'); blankBtn('RP'); blankBtn('RG');
        if (f.rgEst) blankBtn('~RG (Estim.)', 'is-est');
        blankBtn('RF'); blankBtn('RM'); blankBtn('AH'); blankBtn('JFC');
        blankBtn('CET — Alimenter & Soldes', 'is-full is-cet');
      } else if (f.rgEst) {
        blankBtn('~RG (Estimation)', 'is-full is-est');
      }

      appendPointage3132SummaryCard(rhSummaryGrid);
      appendMileageSummaryCard(rhSummaryGrid, y);

      const initBtn = document.createElement('button');
      initBtn.type = 'button';
      initBtn.className = 'btn btn-primary';
      initBtn.style.gridColumn = '1 / -1';
      initBtn.textContent = '🛠️ Initialiser mes compteurs';
      initBtn.addEventListener('click', openInitCountersFromSummary);
      rhSummaryGrid.appendChild(initBtn);
      return;
    }

    const addCard = ({ code, val, sub, cls, onClick, isNeg }) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rh-sum-card' + (cls ? (' ' + cls) : '');
      btn.innerHTML = `
        <div class="rh-sum-head">
          <span class="rh-sum-code">${code}</span>
          <span class="rh-sum-val${isNeg ? ' is-neg' : ''}">${val}</span>
        </div>
        <div class="rh-sum-sub">${sub}</div>
      `;
      if (onClick) btn.addEventListener('click', onClick);
      rhSummaryGrid.appendChild(btn);
    };

    if (f.rhCounters) {
      const ca = computeCarryCounterInfo('CA', y);
      const rp = computeRpInfo(y);
      const rg = computeRgOfficialInfo(y);
      const rf = computeRfInfo(y);
      const rm = computeCarryCounterInfo('RM', y);
      const ah = computeAhInfo(y);
      const jfc = computeJfcInfo(y);
      const cet = computeCetInfo(y);

      addCard({
        code: 'CA',
        val: `${ca.remaining} j`,
        sub: `Posés : ${ca.posedCount}${ca.carryFromPrev ? ` • Rep. ${ca.carryFromPrev}` : ''}`,
        isNeg: ca.remaining < 0,
        onClick: () => openRhCounterAdjustModal('CA', y, null)
      });

      addCard({
        code: 'RP',
        val: `${rp.remaining} j`,
        sub: `${rp.sundaysTotal}/22 dim. • Posés : ${rp.totalUsed}`,
        isNeg: rp.remaining < 0,
        onClick: () => openRhCounterAdjustModal('RP', y, null)
      });

      addCard({
        code: 'RG',
        val: `${rg.remaining} j` + (rg.soonExpiringCount > 0 ? ` ⏳` : ''),
        sub: `Acquis : ${rg.acquired}${rg.carryFromPrev ? ` + ${rg.carryFromPrev}` : ''} • Posés : ${rg.posedCount}`,
        isNeg: rg.remaining < 0,
        onClick: () => openRhCounterAdjustModal('RG', y, null)
      });

      if (f.rgEst) {
        const est = computeRgEstimate(y);
        addCard({
          code: '~RG (Estim.)',
          val: est.triggeredDays > 0 ? `~${est.triggeredDays} j` : formatMinsHHMM(est.pot),
          sub: `HRG ${formatMinsHHMM(est.pot)} • RR / Nuit / RA →`,
          cls: 'is-est',
          onClick: () => openRgEstModal(y)
        });
      }

      addCard({
        code: 'RF',
        val: `${rf.remaining} j` + (rf.soonExpiringCount > 0 ? ` ⏳` : ''),
        sub: `Acquis : ${rf.acquired} • Posés : ${rf.posedCount}`,
        isNeg: rf.remaining < 0,
        onClick: () => openRhCounterAdjustModal('RF', y, null)
      });

      addCard({
        code: 'RM',
        val: `${rm.remaining} j`,
        sub: `Posés : ${rm.posedCount}${rm.carryFromPrev ? ` • Rep. ${rm.carryFromPrev}` : ''}`,
        isNeg: rm.remaining < 0,
        onClick: () => openRhCounterAdjustModal('RM', y, null)
      });

      addCard({
        code: 'AH',
        val: `${ah.remaining} j`,
        sub: ah.calDate ? `Posé le ${formatDateShortFR(ah.calDate).slice(0, 5)}` : (ah.takenManual ? 'Déjà pris' : '1 j au 1er sept.'),
        onClick: () => openRhCounterAdjustModal('AH', y, null)
      });

      addCard({
        code: 'JFC',
        val: `${jfc.remaining} j`,
        sub: `JFC1 : ${jfc.hasJfc1 ? '✓' : 'à poser'} • JFC2 : ${jfc.hasJfc2 ? '✓' : 'à poser'}`,
        onClick: () => openRhCounterAdjustModal('JFC', y, null)
      });

      const finTot = cet.finalSavedTotal + cet.finalBonusTotal;
      addCard({
        code: 'CET — Alimenter & Soldes',
        val: `${cet.currentBalance} j / ${finTot} j`,
        sub: `Courant : ${cet.currentBalance}/20 j • Fin d'activité : ${finTot}/250 j • Toucher pour alimenter →`,
        cls: 'is-full is-cet',
        isNeg: cet.currentBalance < 0,
        onClick: () => openCetModal(y)
      });
    } else if (f.rgEst) {
      const est = computeRgEstimate(y);
      addCard({
        code: '~RG (Estimation)',
        val: est.triggeredDays > 0 ? `~${est.triggeredDays} j` : formatMinsHHMM(est.pot),
        sub: `HRG ${formatMinsHHMM(est.pot)} • Toucher pour voir RR / Nuit / RA →`,
        cls: 'is-full is-est',
        onClick: () => openRgEstModal(y)
      });
    }

    appendPointage3132SummaryCard(rhSummaryGrid);
    appendMileageSummaryCard(rhSummaryGrid, y);
  }


  function refreshRhSummaryIfOpen() {
    if (rhSummaryModal && rhSummaryModal.classList.contains('open')) {
      renderRhSummaryModal(activeRhSummaryYear);
    }
  }

  const btnRhSummaryEl = document.getElementById('btnRhSummary');
  if (btnRhSummaryEl && rhSummaryModal) {
    btnRhSummaryEl.addEventListener('click', () => {
      const visYear = Number((topYearEl && topYearEl.textContent) || TODAY_KEY.slice(0, 4)) || Number(TODAY_KEY.slice(0, 4));
      populateRhSumYearSelect(visYear);
      renderRhSummaryModal(visYear);
      rhSummaryModal.classList.add('open');
    });
  }
  if (rhSumYearSelect) {
    rhSumYearSelect.addEventListener('change', () => {
      renderRhSummaryModal(Number(rhSumYearSelect.value) || Number(TODAY_KEY.slice(0, 4)));
    });
  }

  renderRhInitSectionImpl = renderRhInitSection;
  refreshRhSummaryIfOpenImpl = refreshRhSummaryIfOpen;
  openRhStatusInfoModalImpl = openRhStatusInfoModal;
}
