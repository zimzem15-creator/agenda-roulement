import {
  deepClone,
  formatDateFR,
  formatH,
  fromKey,
  getEffectiveTourForDateKey,
  normalizeTime,
  resolveTourInGrille,
  summarizeValidity,
  timeToMinutes
} from './utils.js';
import {
  getGrilleById,
  getUniqueTourCodesForGrille,
  normalizeDayData,
  normalizeLegacySteps,
  saveState,
  state
} from './storage.js';
import { getActiveAnchorForKey, getDayData } from './roulement.js';
import { getCatDraftSteps, sortStepsChronologically } from './catalog.js';

export function escapeAttr(val) {
  return String(val || '').replace(/"/g, '&quot;');
}

export function updateRhrBar(fsPlaceInput, barEl) {
  const place = (fsPlaceInput.value || '').trim().toUpperCase();
  if (!place) {
    barEl.className = 'rhr-status-bar is-home';
    barEl.textContent = 'Lieu FS non renseigné';
  } else if (place !== 'WPY') {
    barEl.className = 'rhr-status-bar is-rhr';
    barEl.innerHTML = `<span>🛏️ RHR détecté (FS à ${place} ≠ WPY)</span><span class="pill-rhr">RHR</span>`;
  } else {
    barEl.className = 'rhr-status-bar is-home';
    barEl.textContent = '🏠 Retour résidence (FS à WPY — pas de RHR)';
  }
}

export function autoDetectOvernight(psInput, fsInput, overnightChk) {
  const psM = timeToMinutes(psInput.value);
  const fsM = timeToMinutes(fsInput.value);
  if (psM !== null && fsM !== null) overnightChk.checked = fsM < psM;
}

export function attachTimeBlur(inputEl, onDone) {
  inputEl.addEventListener('blur', () => {
    if (inputEl.value.trim()) inputEl.value = normalizeTime(inputEl.value);
    if (onDone) onDone();
  });
}

let refreshPlaceDatalistsImpl = () => {};
let bindUppercasePlaceInputImpl = () => {};
let renderStepsListImpl = () => {};
let openEditModalImpl = () => {};
let handleAddTrainLinkedTaskImpl = () => {};
let isInitialized = false;

export function refreshPlaceDatalists() {
  return refreshPlaceDatalistsImpl();
}

export function bindUppercasePlaceInput(inputEl, onValueChange) {
  return bindUppercasePlaceInputImpl(inputEl, onValueChange);
}

export function renderStepsList(container, stepsArr, includeCompo) {
  return renderStepsListImpl(container, stepsArr, includeCompo);
}

export function openEditModal(key, modeOrSecond, targetTourObj) {
  return openEditModalImpl(key, modeOrSecond, targetTourObj);
}

export function handleAddTrainLinkedTask(taskType, container, stepsArr, includeCompo) {
  return handleAddTrainLinkedTaskImpl(taskType, container, stepsArr, includeCompo);
}

export function initDayEditorModule(deps = {}) {
  if (isInitialized) return;
  isInitialized = true;

  const {
    showToast = () => {},
    savePrevDayState = () => {},
    refreshDateAndNext = () => {},
    trainPickerModal = document.getElementById('trainPickerModal'),
    trainPickerModalTitle = document.getElementById('trainPickerModalTitle'),
    trainPickerModalBody = document.getElementById('trainPickerModalBody')
  } = deps;

  function collectAllToursForFrequency() {
    const allTours = [];
    (state.grilles || []).forEach(g => {
      (g.tours || []).forEach(t => { if (t) allTours.push(t); });
    });
    Object.values(state.overrides || {}).forEach(ov => {
      const nd = normalizeDayData(ov);
      if (nd && nd.kind === 'TOURS' && Array.isArray(nd.tours)) {
        nd.tours.forEach(t => { if (t) allTours.push(t); });
      }
    });
    if (Array.isArray(draftDayTours)) {
      draftDayTours.forEach(t => { if (t) allTours.push(t); });
    }
    return allTours;
  }

  function rankPlacesByFrequency(rawPlaces) {
    const counts = new Map();
    rawPlaces.forEach(p => {
      const clean = (p || '').trim().toUpperCase();
      if (!clean) return;
      counts.set(clean, (counts.get(clean) || 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1];
        return a[0].localeCompare(b[0], 'fr');
      })
      .map(entry => entry[0]);
  }

  function getSortedStepPlaces() {
    const places = [];
    collectAllToursForFrequency().forEach(t => {
      (t.steps || []).forEach(st => {
        if (!st) return;
        if (st.orig) places.push(st.orig);
        if (st.dest) places.push(st.dest);
        if (st.place) places.push(st.place);
      });
    });
    const curCatSteps = getCatDraftSteps();
    if (Array.isArray(curCatSteps)) {
      curCatSteps.forEach(st => {
        if (!st) return;
        if (st.orig) places.push(st.orig);
        if (st.dest) places.push(st.dest);
        if (st.place) places.push(st.place);
      });
    }
    return rankPlacesByFrequency(places);
  }

  function getSortedPsFsPlaces() {
    const places = [];
    collectAllToursForFrequency().forEach(t => {
      if (t.psPlace) places.push(t.psPlace);
      if (t.fsPlace) places.push(t.fsPlace);
    });
    const catPsEl = document.getElementById('catPsPlace');
    const catFsEl = document.getElementById('catFsPlace');
    if (catPsEl && catPsEl.value) places.push(catPsEl.value);
    if (catFsEl && catFsEl.value) places.push(catFsEl.value);
    return rankPlacesByFrequency(places);
  }

  function refreshPlaceDatalists() {
    const dlStep = document.getElementById('dlPlacesStep');
    if (dlStep) {
      dlStep.innerHTML = '';
      getSortedStepPlaces().forEach(p => {
        const opt = document.createElement('option');
        opt.value = p;
        dlStep.appendChild(opt);
      });
    }
    const dlPsFs = document.getElementById('dlPlacesPsFs');
    if (dlPsFs) {
      dlPsFs.innerHTML = '';
      getSortedPsFsPlaces().forEach(p => {
        const opt = document.createElement('option');
        opt.value = p;
        dlPsFs.appendChild(opt);
      });
    }
  }

  function bindUppercasePlaceInput(inputEl, onValueChange) {
    if (!inputEl) return;
    const applyUpper = () => {
      const upper = inputEl.value.toUpperCase();
      if (inputEl.value !== upper) {
        const pos = inputEl.selectionStart;
        inputEl.value = upper;
        if (typeof pos === 'number') {
          try { inputEl.setSelectionRange(pos, pos); } catch (_) {}
        }
      }
      if (typeof onValueChange === 'function') onValueChange(inputEl.value);
    };
    inputEl.addEventListener('input', applyUpper);
    inputEl.addEventListener('change', () => {
      applyUpper();
      refreshPlaceDatalists();
    });
    inputEl.addEventListener('blur', () => {
      applyUpper();
      refreshPlaceDatalists();
    });
    inputEl.addEventListener('focus', () => {
      refreshPlaceDatalists();
    });
  }

  function renderStepsList(container, stepsArr, includeCompo) {
    refreshPlaceDatalists();
    container.innerHTML = '';
    stepsArr.forEach((st, idx) => {
      const card = document.createElement('div');
      card.className = 'step-card';

      const hdr = document.createElement('div');
      hdr.className = 'step-card-header';

      const hdrLeft = document.createElement('div');
      hdrLeft.className = 'step-header-left';

      const badge = document.createElement('span');
      if (st.type === 'TRAIN') { badge.className = 'pill pill-yellow'; badge.textContent = 'TRAIN'; }
      else if (st.type === 'TAXI') { badge.className = 'pill pill-taxi'; badge.textContent = 'TAXI'; }
      else if (st.type === 'MNV') { badge.className = 'pill pill-mnv'; badge.textContent = 'MNV'; }
      else if (st.type === 'K') { badge.className = 'pill pill-k'; badge.textContent = 'K (Coupure)'; }
      else if (st.type === 'PC' || st.type === 'VAR') { badge.className = 'pill pill-pcvar'; badge.textContent = st.type; }
      else if (st.type === 'RELEVE_AV') { badge.className = 'pill pill-rel'; badge.title = 'Relève'; badge.innerHTML = '<svg class="task-sym-svg" viewBox="0 0 12 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="1.5" x2="6" y2="12"/><polyline points="2.5,8.5 6,12.2 9.5,8.5"/></svg>'; }
      else if (st.type === 'RELEVE_AP') { badge.className = 'pill pill-rel'; badge.title = 'Relevé'; badge.innerHTML = '<svg class="task-sym-svg" viewBox="0 0 12 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="12.5" x2="6" y2="2"/><polyline points="2.5,5.5 6,1.8 9.5,5.5"/></svg>'; }
      else if (st.type === 'RS' || st.type === 'MS') { badge.className = 'pill pill-rel'; badge.textContent = st.type; }
      else { badge.className = 'pill pill-ev'; badge.textContent = st.type; }
      hdrLeft.appendChild(badge);

      if (st.type === 'TRAIN' || st.type === 'EV' || st.type === 'EVLOC') {
        const numIn = document.createElement('input');
        numIn.type = 'text';
        numIn.className = 'step-train-num-input';
        numIn.placeholder = st.type === 'TRAIN' ? 'N° Train (71214)' : 'N° / Info';
        numIn.value = st.num || '';
        numIn.oninput = e => { st.num = e.target.value; };
        hdrLeft.appendChild(numIn);
      }

      hdr.appendChild(hdrLeft);

      const ctrls = document.createElement('div');
      ctrls.className = 'step-controls';

      const upBtn = document.createElement('button');
      upBtn.type = 'button'; upBtn.className = 'btn btn-secondary btn-sm'; upBtn.textContent = '↑';
      upBtn.disabled = idx === 0;
      upBtn.onclick = () => { [stepsArr[idx - 1], stepsArr[idx]] = [stepsArr[idx], stepsArr[idx - 1]]; renderStepsList(container, stepsArr, includeCompo); };

      const dnBtn = document.createElement('button');
      dnBtn.type = 'button'; dnBtn.className = 'btn btn-secondary btn-sm'; dnBtn.textContent = '↓';
      dnBtn.disabled = idx === stepsArr.length - 1;
      dnBtn.onclick = () => { [stepsArr[idx + 1], stepsArr[idx]] = [stepsArr[idx], stepsArr[idx + 1]]; renderStepsList(container, stepsArr, includeCompo); };

      const delBtn = document.createElement('button');
      delBtn.type = 'button'; delBtn.className = 'btn btn-danger btn-sm'; delBtn.textContent = '✕';
      delBtn.onclick = () => { stepsArr.splice(idx, 1); renderStepsList(container, stepsArr, includeCompo); };

      ctrls.append(upBtn, dnBtn, delBtn);
      hdr.appendChild(ctrls);
      card.appendChild(hdr);

      if (st.type === 'TRAIN') {
        const pv = document.createElement('div');
        pv.className = 'pcvar-checks';
        pv.innerHTML = `
          <label class="checkbox-row"><input type="checkbox" class="chk-pc" ${st.pcBefore ? 'checked' : ''}> <span class="pill pill-pcvar">PC</span> avant</label>
          <label class="checkbox-row"><input type="checkbox" class="chk-var" ${st.varAfter ? 'checked' : ''}> <span class="pill pill-pcvar">VAR</span> après</label>
          ${includeCompo ? `<label class="checkbox-row"><input type="checkbox" class="chk-tsfr" ${st.tsfr ? 'checked' : ''}> <span class="badge-tsfr">TSFR</span></label>` : ''}
        `;
        pv.querySelector('.chk-pc').onchange = e => { st.pcBefore = e.target.checked; };
        pv.querySelector('.chk-var').onchange = e => { st.varAfter = e.target.checked; };
        if (includeCompo) {
          pv.querySelector('.chk-tsfr').onchange = e => { st.tsfr = e.target.checked; };
        }
        card.appendChild(pv);
      }

      if (st.type === 'K') {
        const kPlaceRow = document.createElement('div');
        kPlaceRow.className = 'field-group';
        kPlaceRow.innerHTML = `<label class="field-label">Lieu coupure</label><input type="text" list="dlPlacesStep" autocomplete="off" placeholder="WPY" value="${escapeAttr((st.place || '').toUpperCase())}">`;
        bindUppercasePlaceInput(kPlaceRow.querySelector('input'), val => { st.place = val; });
        card.appendChild(kPlaceRow);

        const kTimesRow = document.createElement('div');
        kTimesRow.className = 'grid-2';
        kTimesRow.innerHTML = `
          <div class="field-group"><label class="field-label">Heure début</label><input type="text" inputmode="numeric" placeholder="1130" value="${escapeAttr(st.depTime)}"></div>
          <div class="field-group"><label class="field-label">Heure fin</label><input type="text" inputmode="numeric" placeholder="1245" value="${escapeAttr(st.arrTime)}"></div>
        `;
        const kIn = kTimesRow.querySelectorAll('input');
        kIn[0].oninput = e => { st.depTime = e.target.value; };
        attachTimeBlur(kIn[0], () => { st.depTime = kIn[0].value; });
        kIn[1].oninput = e => { st.arrTime = e.target.value; };
        attachTimeBlur(kIn[1], () => { st.arrTime = kIn[1].value; });
        card.appendChild(kTimesRow);
      } else       if (st.type === 'MNV') {
        const mnvPlaceRow = document.createElement('div');
        mnvPlaceRow.className = 'field-group';
        mnvPlaceRow.innerHTML = `<label class="field-label">Lieu manœuvre</label><input type="text" list="dlPlacesStep" autocomplete="off" placeholder="WPY" value="${escapeAttr((st.place || '').toUpperCase())}">`;
        bindUppercasePlaceInput(mnvPlaceRow.querySelector('input'), val => { st.place = val; });
        card.appendChild(mnvPlaceRow);

        const mnvTimesRow = document.createElement('div');
        mnvTimesRow.className = 'grid-2';
        mnvTimesRow.innerHTML = `
          <div class="field-group"><label class="field-label">Heure début</label><input type="text" inputmode="numeric" placeholder="1232" value="${escapeAttr(st.depTime)}"></div>
          <div class="field-group"><label class="field-label">Heure fin</label><input type="text" inputmode="numeric" placeholder="1310" value="${escapeAttr(st.arrTime)}"></div>
        `;
        const mIn = mnvTimesRow.querySelectorAll('input');
        mIn[0].oninput = e => { st.depTime = e.target.value; };
        attachTimeBlur(mIn[0], () => { st.depTime = mIn[0].value; });
        mIn[1].oninput = e => { st.arrTime = e.target.value; };
        attachTimeBlur(mIn[1], () => { st.arrTime = mIn[1].value; });
        card.appendChild(mnvTimesRow);

        const trainsInTour = [];
        stepsArr.forEach((sObj, sIdx) => {
          if (sObj && sObj.type === 'TRAIN') trainsInTour.push({ sObj, sIdx });
        });
        if (trainsInTour.length >= 1) {
          const mnvLinkRow = document.createElement('div');
          mnvLinkRow.className = 'field-group';
          const lblLink = document.createElement('label');
          lblLink.className = 'field-label';
          lblLink.textContent = 'Liée à (placement autour des trains)';
          const selLink = document.createElement('select');

          const optAuto = document.createElement('option');
          optAuto.value = 'INDEP';
          optAuto.textContent = 'Indépendante (par horaire)';
          if (st.linkPos === 'INDEP') optAuto.selected = true;
          selLink.appendChild(optAuto);

          trainsInTour.forEach((tr, tOrder) => {
            const trNum = (tr.sObj.num || '').trim() || `Train ${tOrder + 1}`;
            const oBef = document.createElement('option');
            oBef.value = `BEFORE:${tOrder}`;
            oBef.textContent = `Avant ${trNum} (après PC / ↓)`;
            if (st.linkPos === 'BEFORE' && (st.linkNum === trNum || (trainsInTour.length === 1 && !st.linkNum))) oBef.selected = true;
            selLink.appendChild(oBef);

            const oAft = document.createElement('option');
            oAft.value = `AFTER:${tOrder}`;
            oAft.textContent = `Après ${trNum} (avant ↑ / VAR)`;
            if (st.linkPos === 'AFTER' && (st.linkNum === trNum || (trainsInTour.length === 1 && !st.linkNum))) oAft.selected = true;
            selLink.appendChild(oAft);
          });

          selLink.onchange = () => {
            const val = selLink.value;
            if (val === 'INDEP') {
              st.linkPos = 'INDEP';
              st.linkNum = '';
              return;
            }
            const [pos, ordStr] = val.split(':');
            const chosen = trainsInTour[Number(ordStr)];
            if (!chosen) return;
            const trObj = chosen.sObj;
            st.linkPos = pos;
            st.linkNum = (trObj.num || '').trim() || `Train ${Number(ordStr) + 1}`;

            const curIdx = stepsArr.indexOf(st);
            if (curIdx >= 0) stepsArr.splice(curIdx, 1);
            const newTrainIdx = stepsArr.indexOf(trObj);
            if (newTrainIdx >= 0) {
              stepsArr.splice(pos === 'BEFORE' ? newTrainIdx : (newTrainIdx + 1), 0, st);
            } else {
              stepsArr.push(st);
            }
            renderStepsList(container, stepsArr, includeCompo);
          };

          mnvLinkRow.append(lblLink, selLink);
          card.appendChild(mnvLinkRow);
        }
      } else if (st.type === 'TRAIN' || st.type === 'EV' || st.type === 'EVLOC' || st.type === 'TAXI') {
        const row1 = document.createElement('div');
        row1.className = 'grid-2';
        row1.innerHTML = `
          <div class="field-group"><label class="field-label">Lieu dép.</label><input type="text" list="dlPlacesStep" autocomplete="off" placeholder="${st.type === 'TAXI' ? 'VS' : 'WPY'}" value="${escapeAttr((st.orig || '').toUpperCase())}"></div>
          <div class="field-group"><label class="field-label">Heure dép.</label><input type="text" inputmode="numeric" placeholder="1232" value="${escapeAttr(st.depTime)}"></div>
        `;
        const in1 = row1.querySelectorAll('input');
        bindUppercasePlaceInput(in1[0], val => { st.orig = val; });
        in1[1].oninput = e => { st.depTime = e.target.value; };
        attachTimeBlur(in1[1], () => { st.depTime = in1[1].value; });
        card.appendChild(row1);

        const row2 = document.createElement('div');
        row2.className = 'grid-2';
        row2.innerHTML = `
          <div class="field-group"><label class="field-label">Lieu arr.</label><input type="text" list="dlPlacesStep" autocomplete="off" placeholder="VS" value="${escapeAttr((st.dest || '').toUpperCase())}"></div>
          <div class="field-group"><label class="field-label">Heure arr.</label><input type="text" inputmode="numeric" placeholder="2111" value="${escapeAttr(st.arrTime)}"></div>
        `;
        const in2 = row2.querySelectorAll('input');
        bindUppercasePlaceInput(in2[0], val => { st.dest = val; });
        in2[1].oninput = e => { st.arrTime = e.target.value; };
        attachTimeBlur(in2[1], () => { st.arrTime = in2[1].value; });
        card.appendChild(row2);

      }

      if (st.type === 'RELEVE_AV' || st.type === 'RELEVE_AP' || st.type === 'RS' || st.type === 'MS') {
        const isBefore = (st.type === 'RELEVE_AV' || st.type === 'RS');
        const trainsInTour = [];
        stepsArr.forEach((sObj, sIdx) => {
          if (sObj && sObj.type === 'TRAIN') {
            trainsInTour.push({ sObj, sIdx });
          }
        });

        const rowRel = document.createElement('div');
        rowRel.className = 'grid-2';

        const fgTrain = document.createElement('div');
        fgTrain.className = 'field-group';
        const lblTrain = document.createElement('label');
        lblTrain.className = 'field-label';
        lblTrain.textContent = 'Train concerné';
        const selTrain = document.createElement('select');

        const optEmpty = document.createElement('option');
        optEmpty.value = '';
        optEmpty.textContent = trainsInTour.length ? '-- Choisir un train --' : 'Aucun train saisi';
        selTrain.appendChild(optEmpty);

        trainsInTour.forEach((tr, tOrder) => {
          const o = document.createElement('option');
          o.value = String(tOrder);
          const trNum = (tr.sObj.num || '').trim() || `Train ${tOrder + 1}`;
          const trTime = isBefore ? tr.sObj.depTime : tr.sObj.arrTime;
          o.textContent = trTime ? `${trNum} (${formatH(trTime)})` : trNum;
          if (st.num && String(st.num).trim() === trNum) o.selected = true;
          selTrain.appendChild(o);
        });

        selTrain.onchange = () => {
          const val = selTrain.value;
          if (val === '') return;
          const chosen = trainsInTour[Number(val)];
          if (!chosen) return;
          const trObj = chosen.sObj;
          st.num = (trObj.num || '').trim();
          st.time = normalizeTime((isBefore ? trObj.depTime : trObj.arrTime) || '');

          // Repositionner automatiquement la tâche avant (Relève / RS) ou après (Relevé / MS) le train choisi
          const curIdx = stepsArr.indexOf(st);
          if (curIdx >= 0) stepsArr.splice(curIdx, 1);
          const newTrainIdx = stepsArr.indexOf(trObj);
          if (newTrainIdx >= 0) {
            const insertAt = isBefore ? newTrainIdx : (newTrainIdx + 1);
            stepsArr.splice(insertAt, 0, st);
          } else {
            stepsArr.push(st);
          }
          renderStepsList(container, stepsArr, includeCompo);
        };

        fgTrain.append(lblTrain, selTrain);

        const fgTime = document.createElement('div');
        fgTime.className = 'field-group';
        const lblTime = document.createElement('label');
        lblTime.className = 'field-label';
        lblTime.textContent = 'Heure';
        const inTime = document.createElement('input');
        inTime.type = 'text';
        inTime.inputMode = 'numeric';
        inTime.value = st.time || '';
        inTime.oninput = e => { st.time = e.target.value; };
        attachTimeBlur(inTime, () => { st.time = inTime.value; });
        fgTime.append(lblTime, inTime);

        rowRel.append(fgTrain, fgTime);
        card.appendChild(rowRel);
      }

      if (includeCompo && st.type === 'TRAIN') {
        const compo = document.createElement('div');
        compo.className = 'compo-box';
        compo.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span class="compo-box-title">Composition &amp; KVB (Ex: 27032 32v 504m 2100t 070)</span>
            <label style="font-size:12px; font-weight:700; display:flex; align-items:center; gap:4px;">
              <input type="checkbox" ${st.hlp ? 'checked' : ''}> HLP
            </label>
          </div>
          <div class="grid-5">
            <input type="text" placeholder="Loc" value="${escapeAttr(st.loc)}">
            <input type="text" placeholder="Wagons" value="${escapeAttr(st.wagons)}">
            <input type="text" placeholder="Long.(m)" value="${escapeAttr(st.length)}">
            <input type="text" placeholder="Masse(t)" value="${escapeAttr(st.mass)}">
            <input type="text" placeholder="KVB" value="${escapeAttr(st.kvb)}">
          </div>
        `;
        const chk = compo.querySelector('input[type="checkbox"]');
        chk.onchange = e => { st.hlp = e.target.checked; };
        const ci = compo.querySelectorAll('input[type="text"]');
        ci[0].oninput = e => { st.loc = e.target.value; };
        ci[1].oninput = e => { st.wagons = e.target.value; };
        ci[2].oninput = e => { st.length = e.target.value; };
        ci[3].oninput = e => { st.mass = e.target.value; };
        ci[4].oninput = e => { st.kvb = e.target.value; };
        card.appendChild(compo);
      }

      container.appendChild(card);
    });
  }

  // =========================================================================
  // 10. MODALE APPUI COURT (ÉDITION D'UNE JOURNÉE : 1 OU 2 TOURNÉES)
  // =========================================================================
  let currentEditKey = null;
  let currentEditGrille = null;
  let draftDayTours = [];
  let activeDayTourIdx = 0;

  const editModal = document.getElementById('editModal');
  const dayTourSwitcher = document.getElementById('dayTourSwitcher');
  const tourSelect = document.getElementById('tourSelect');
  const stepsContainer = document.getElementById('stepsContainer');
  const edCode = document.getElementById('edCode');
  const edPsTime = document.getElementById('edPsTime');
  const edPsPlace = document.getElementById('edPsPlace');
  const edFsTime = document.getElementById('edFsTime');
  const edFsPlace = document.getElementById('edFsPlace');
  const edOvernight = document.getElementById('edOvernight');
  const edRhrIndicator = document.getElementById('edRhrIndicator');

  function makeEmptyFacTour() {
    return {
      code: '', psTime: '', psPlace: '', fsTime: '', fsPlace: '', overnight: false,
      steps: []
    };
  }

  function refreshEditOvernightAuto() {
    const psM = timeToMinutes(edPsTime.value);
    const fsM = timeToMinutes(edFsTime.value);
    const isNextDay = (psM !== null && fsM !== null) ? (fsM < psM) : false;
    edOvernight.checked = isNextDay;
    const badge = document.getElementById('edOvernightBadge');
    if (badge) {
      if (psM === null || fsM === null) {
        badge.textContent = 'FS lendemain : auto';
        badge.style.background = '#f1f5f9';
        badge.style.color = '#475569';
        badge.style.borderColor = '#cbd5e1';
      } else if (isNextDay) {
        badge.textContent = '🌙 FS le lendemain (détecté)';
        badge.style.background = '#eff6ff';
        badge.style.color = '#1d4ed8';
        badge.style.borderColor = '#93c5fd';
      } else {
        badge.textContent = '☀️ FS même jour (détecté)';
        badge.style.background = '#f0fdf4';
        badge.style.color = '#15803d';
        badge.style.borderColor = '#86efac';
      }
    }
  }

  attachTimeBlur(edPsTime, refreshEditOvernightAuto);
  attachTimeBlur(edFsTime, refreshEditOvernightAuto);
  edPsTime.addEventListener('input', refreshEditOvernightAuto);
  edFsTime.addEventListener('input', refreshEditOvernightAuto);
  bindUppercasePlaceInput(edPsPlace);
  bindUppercasePlaceInput(edFsPlace, () => updateRhrBar(edFsPlace, edRhrIndicator));

  function commitCurrentDayTourFields() {
    if (!draftDayTours[activeDayTourIdx]) return;
    const t = draftDayTours[activeDayTourIdx];
    t.code = (edCode.value || 'FAC').trim().toUpperCase();
    t.psTime = normalizeTime(edPsTime.value);
    t.psPlace = edPsPlace.value.trim().toUpperCase();
    t.fsTime = normalizeTime(edFsTime.value);
    t.fsPlace = edFsPlace.value.trim().toUpperCase();
    const psM = timeToMinutes(t.psTime);
    const fsM = timeToMinutes(t.fsTime);
    t.overnight = (psM !== null && fsM !== null) ? (fsM < psM) : false;
    edOvernight.checked = t.overnight;
    t.steps = sortStepsChronologically((t.steps || []).map(s => {
      if (s.depTime) s.depTime = normalizeTime(s.depTime);
      if (s.arrTime) s.arrTime = normalizeTime(s.arrTime);
      if (s.time) s.time = normalizeTime(s.time);
      return s;
    }), t.psTime, t.overnight);
  }

  function renderDayTourSwitcher() {
    dayTourSwitcher.innerHTML = '';
    draftDayTours.forEach((t, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'switcher-btn' + (idx === activeDayTourIdx ? ' active' : '');
      btn.textContent = `Tournée ${idx + 1}${t.code ? ' (' + t.code + ')' : ''}`;
      btn.onclick = () => {
        commitCurrentDayTourFields();
        activeDayTourIdx = idx;
        loadActiveDayTourIntoForm();
        renderDayTourSwitcher();
      };
      dayTourSwitcher.appendChild(btn);
    });

    if (draftDayTours.length < 2) {
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'btn btn-secondary btn-sm';
      addBtn.textContent = '+ 2e tournée';
      addBtn.onclick = () => {
        commitCurrentDayTourFields();
        draftDayTours.push(makeEmptyFacTour());
        activeDayTourIdx = 1;
        loadActiveDayTourIntoForm();
        renderDayTourSwitcher();
      };
      dayTourSwitcher.appendChild(addBtn);
    } else {
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'btn btn-danger btn-sm';
      rmBtn.textContent = '✕ 2e';
      rmBtn.onclick = () => {
        commitCurrentDayTourFields();
        draftDayTours.splice(1, 1);
        activeDayTourIdx = 0;
        loadActiveDayTourIntoForm();
        renderDayTourSwitcher();
      };
      dayTourSwitcher.appendChild(rmBtn);
    }
  }

  function populateDayTourSelect(selectedVal) {
    tourSelect.innerHTML = '';

    const optCustom = document.createElement('option');
    optCustom.value = '__FAC__';
    optCustom.textContent = '-- Saisie manuelle (champs vides) --';
    tourSelect.appendChild(optCustom);

    const facKeys = Object.keys(state.savedFacs).sort();
    if (facKeys.length > 0) {
      const grpFac = document.createElement('optgroup');
      grpFac.label = 'Mes tournées FAC sauvegardées';
      facKeys.forEach(k => {
        const o = document.createElement('option');
        o.value = 'FAC:' + k;
        o.textContent = `${k} (${state.savedFacs[k].psTime || ''} → ${state.savedFacs[k].fsTime || ''})`;
        grpFac.appendChild(o);
      });
      tourSelect.appendChild(grpFac);
    }

    const editDateObj = currentEditKey ? fromKey(currentEditKey) : new Date();
    const activeGid = currentEditGrille ? currentEditGrille.id : null;
    const orderedGrilles = [...(state.grilles || [])].sort((a, b) => (a.id === activeGid ? -1 : (b.id === activeGid ? 1 : 0)));

    orderedGrilles.forEach(g => {
      if (!g || !Array.isArray(g.tours) || !g.tours.length) return;
      const grp = document.createElement('optgroup');
      grp.label = (g.id === activeGid)
        ? `Grille active : "${g.name}"`
        : `Autre grille : "${g.name}"`;
      const uniqueCodes = getUniqueTourCodesForGrille(g);
      uniqueCodes.forEach(code => {
        const t = resolveTourInGrille(g, code, editDateObj);
        if (!t) return;
        const o = document.createElement('option');
        o.value = (g.id === activeGid) ? ('TOURID:' + t.id) : (`GTOUR:${g.id}:${t.id}`);
        const vTxt = summarizeValidity(t.validity);
        o.textContent = `${t.code}${vTxt ? ' [' + vTxt + ']' : ''} (${t.psPlace || ''} ${t.psTime || ''} → ${t.fsPlace || ''} ${t.fsTime || ''})`;
        grp.appendChild(o);
      });
      if (grp.children.length > 0) tourSelect.appendChild(grp);
    });

    if (selectedVal) tourSelect.value = selectedVal;
  }

  function loadActiveDayTourIntoForm() {
    const t = draftDayTours[activeDayTourIdx];
    const editDateObj = currentEditKey ? fromKey(currentEditKey) : new Date();
    let sel = '__FAC__';
    if (t && t.code) {
      const activeGid = currentEditGrille ? currentEditGrille.id : null;
      const orderedGrilles = [...(state.grilles || [])].sort((a, b) => (a.id === activeGid ? -1 : (b.id === activeGid ? 1 : 0)));
      for (let i = 0; i < orderedGrilles.length; i++) {
        const g = orderedGrilles[i];
        const res = resolveTourInGrille(g, t.code, editDateObj);
        if (res && (!t.id || res.id === t.id || g.id === activeGid)) {
          sel = (g.id === activeGid) ? ('TOURID:' + res.id) : (`GTOUR:${g.id}:${res.id}`);
          break;
        }
      }
      if (sel === '__FAC__' && state.savedFacs && state.savedFacs[t.code]) {
        sel = 'FAC:' + t.code;
      }
    }
    populateDayTourSelect(sel);

    edCode.value = t.code || '';
    edPsTime.value = normalizeTime(t.psTime || '');
    edPsPlace.value = t.psPlace || '';
    edFsTime.value = normalizeTime(t.fsTime || '');
    edFsPlace.value = t.fsPlace || '';
    refreshEditOvernightAuto();
    updateRhrBar(edFsPlace, edRhrIndicator);
    t.steps = normalizeLegacySteps(t.steps);
    renderStepsList(stepsContainer, t.steps, false);
  }

  function openEditModal(key, modeOrSecond, targetTourObj) {
    currentEditKey = key;
    const anc = getActiveAnchorForKey(key);
    currentEditGrille = anc ? getGrilleById(anc.grilleId) : (state.grilles[0] || null);

    const isAddSecond = (modeOrSecond === true || modeOrSecond === 'addSecond');
    const isCreate = (modeOrSecond === 'create');

    document.getElementById('editModalTitle').textContent = (isCreate ? 'Créer tournée • ' : '') + formatDateFR(key);
    document.getElementById('edSaveFac').checked = false;

    const data = getDayData(fromKey(key));
    const existingTours = (data.kind === 'TOURS' && Array.isArray(data.tours)) ? deepClone(data.tours.filter(Boolean)) : [];

    if (isCreate) {
      // Créer une tournée : tous les champs vides par défaut
      draftDayTours = [makeEmptyFacTour()];
      activeDayTourIdx = 0;
    } else if (isAddSecond) {
      if (existingTours.length > 0) {
        draftDayTours = existingTours;
        if (draftDayTours.length < 2) {
          draftDayTours.push(makeEmptyFacTour());
        } else {
          draftDayTours[1] = makeEmptyFacTour();
        }
        activeDayTourIdx = 1;
      } else {
        draftDayTours = [makeEmptyFacTour()];
        activeDayTourIdx = 0;
      }
    } else {
      // Modifier depuis le détail de tournée : conserver le nom et tout le contenu tel que prévu
      if (existingTours.length > 0) {
        draftDayTours = existingTours;
        let idx = 0;
        if (targetTourObj) {
          const found = draftDayTours.findIndex(x => x && x.code === targetTourObj.code && x.psTime === targetTourObj.psTime);
          if (found >= 0) idx = found;
        }
        activeDayTourIdx = idx;
      } else {
        draftDayTours = [makeEmptyFacTour()];
        activeDayTourIdx = 0;
      }
    }
    loadActiveDayTourIntoForm();
    renderDayTourSwitcher();
    editModal.classList.add('open');
  }

  tourSelect.addEventListener('change', () => {
    const v = tourSelect.value;
    if (v.startsWith('TOURID:')) {
      const gTours = (currentEditGrille && currentEditGrille.tours) || [];
      const rawT = gTours.find(x => x.id === v.slice(7));
      const t = rawT ? getEffectiveTourForDateKey(rawT, currentEditKey) : null;
      if (t) draftDayTours[activeDayTourIdx] = deepClone(t);
    } else if (v.startsWith('GTOUR:')) {
      const parts = v.slice(6).split(':');
      const gid = parts.shift();
      const tid = parts.join(':');
      const g = getGrilleById(gid);
      const rawT = g && Array.isArray(g.tours) ? g.tours.find(x => x.id === tid) : null;
      const t = rawT ? getEffectiveTourForDateKey(rawT, currentEditKey) : null;
      if (t) draftDayTours[activeDayTourIdx] = deepClone(t);
    } else if (v.startsWith('FAC:')) {
      draftDayTours[activeDayTourIdx] = deepClone(state.savedFacs[v.slice(4)]);
    } else {
      draftDayTours[activeDayTourIdx] = makeEmptyFacTour();
    }
    loadActiveDayTourIntoForm();
    renderDayTourSwitcher();
  });

  function tryAutofillTourFromCodeInput() {
    const typed = (edCode.value || '').trim().toUpperCase();
    if (!typed) return false;
    const editDateObj = currentEditKey ? fromKey(currentEditKey) : new Date();
    let matchedTour = null;

    const activeGid = currentEditGrille ? currentEditGrille.id : null;
    const orderedGrilles = [...(state.grilles || [])].sort((a, b) => (a.id === activeGid ? -1 : (b.id === activeGid ? 1 : 0)));
    for (let i = 0; i < orderedGrilles.length; i++) {
      const resolved = resolveTourInGrille(orderedGrilles[i], typed, editDateObj);
      if (resolved) {
        matchedTour = getEffectiveTourForDateKey(resolved, currentEditKey);
        break;
      }
    }
    if (!matchedTour && state.savedFacs) {
      const facKey = Object.keys(state.savedFacs).find(k => k.trim().toUpperCase() === typed);
      if (facKey) matchedTour = state.savedFacs[facKey];
    }

    if (matchedTour) {
      draftDayTours[activeDayTourIdx] = deepClone(matchedTour);
      loadActiveDayTourIntoForm();
      renderDayTourSwitcher();
      return true;
    }
    return false;
  }

  edCode.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      tryAutofillTourFromCodeInput();
      if (edPsPlace) edPsPlace.focus();
    }
  });

  edCode.addEventListener('change', () => {
    tryAutofillTourFromCodeInput();
  });

  document.getElementById('addTrainBtn').onclick = () => {
    const t = draftDayTours[activeDayTourIdx];
    t.steps.push({ type: 'TRAIN', pcBefore: false, varAfter: false, depTime: '', orig: '', num: '', arrTime: '', dest: '', loc: '', wagons: '', length: '', mass: '', kvb: '', hlp: false });
    renderStepsList(stepsContainer, t.steps, false);
  };
  document.getElementById('addEvBtn').onclick = () => { const t = draftDayTours[activeDayTourIdx]; t.steps.push({ type: 'EV', depTime: '', orig: '', num: '', arrTime: '', dest: '' }); renderStepsList(stepsContainer, t.steps, false); };
  document.getElementById('addEvlocBtn').onclick = () => { const t = draftDayTours[activeDayTourIdx]; t.steps.push({ type: 'EVLOC', depTime: '', orig: '', num: '', arrTime: '', dest: '' }); renderStepsList(stepsContainer, t.steps, false); };
  document.getElementById('addTaxiBtn').onclick = () => { const t = draftDayTours[activeDayTourIdx]; t.steps.push({ type: 'TAXI', depTime: '', orig: '', arrTime: '', dest: '' }); renderStepsList(stepsContainer, t.steps, false); };

  function handleAddTrainLinkedTask(taskType, container, stepsArr, includeCompo) {
    const isBefore = (taskType === 'RELEVE_AV' || taskType === 'RS');
    const trains = stepsArr.filter(s => s && s.type === 'TRAIN');

    const insertForTrain = (trObj) => {
      const newStep = {
        type: taskType,
        num: (trObj.num || '').trim(),
        time: normalizeTime((isBefore ? trObj.depTime : trObj.arrTime) || '')
      };
      const trIdx = stepsArr.indexOf(trObj);
      if (trIdx >= 0) {
        stepsArr.splice(isBefore ? trIdx : (trIdx + 1), 0, newStep);
      } else {
        stepsArr.push(newStep);
      }
      renderStepsList(container, stepsArr, includeCompo);
    };

    const insertManualExternalTrain = () => {
      stepsArr.push({ type: taskType, num: '', time: '' });
      renderStepsList(container, stepsArr, includeCompo);
    };

    if (trains.length === 0) {
      insertManualExternalTrain();
      return;
    }

    // Plusieurs trains : ouvrir immédiatement la petite fenêtre de choix
    if (trainPickerModalTitle) {
      if (taskType === 'RELEVE_AV') {
        trainPickerModalTitle.innerHTML = 'Choisir le train (<svg class="task-sym-svg" viewBox="0 0 12 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="1.5" x2="6" y2="12"/><polyline points="2.5,8.5 6,12.2 9.5,8.5"/></svg>)';
      } else if (taskType === 'RELEVE_AP') {
        trainPickerModalTitle.innerHTML = 'Choisir le train (<svg class="task-sym-svg" viewBox="0 0 12 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="12.5" x2="6" y2="2"/><polyline points="2.5,5.5 6,1.8 9.5,5.5"/></svg>)';
      } else {
        trainPickerModalTitle.textContent = `Choisir le train (${taskType})`;
      }
    }

    if (trainPickerModalBody) {
      trainPickerModalBody.innerHTML = '';
      trains.forEach((trObj, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'train-pick-btn';
        const trNum = (trObj.num || '').trim() || `Train ${idx + 1}`;
        const depPart = [trObj.orig || '', formatH(trObj.depTime)].filter(Boolean).join(' ');
        const arrPart = [trObj.dest || '', formatH(trObj.arrTime)].filter(Boolean).join(' ');
        const routeStr = (depPart && arrPart) ? `${depPart} → ${arrPart}` : (depPart || arrPart || '');
        const refTime = formatH(isBefore ? trObj.depTime : trObj.arrTime);

        const leftSpan = document.createElement('span');
        leftSpan.textContent = trNum;
        const rightSpan = document.createElement('span');
        rightSpan.className = 'train-pick-sub';
        rightSpan.textContent = routeStr || refTime || '';

        btn.append(leftSpan, rightSpan);
        btn.addEventListener('click', () => {
          if (trainPickerModal) trainPickerModal.classList.remove('open');
          insertForTrain(trObj);
        });
        trainPickerModalBody.appendChild(btn);
      });
      const extBtn = document.createElement('button');
      extBtn.type = 'button';
      extBtn.className = 'train-pick-btn';
      extBtn.style.borderStyle = 'dashed';
      extBtn.innerHTML = '<span>+ Autre train (saisie manuelle)</span><span class="train-pick-sub">Hors journée</span>';
      extBtn.addEventListener('click', () => {
        if (trainPickerModal) trainPickerModal.classList.remove('open');
        insertManualExternalTrain();
      });
      trainPickerModalBody.appendChild(extBtn);
    }
    if (trainPickerModal) trainPickerModal.classList.add('open');
  }

  document.getElementById('addReleveAvBtn').onclick = () => { const t = draftDayTours[activeDayTourIdx]; handleAddTrainLinkedTask('RELEVE_AV', stepsContainer, t.steps, false); };
  document.getElementById('addReleveApBtn').onclick = () => { const t = draftDayTours[activeDayTourIdx]; handleAddTrainLinkedTask('RELEVE_AP', stepsContainer, t.steps, false); };
  document.getElementById('addRsBtn').onclick = () => { const t = draftDayTours[activeDayTourIdx]; handleAddTrainLinkedTask('RS', stepsContainer, t.steps, false); };
  document.getElementById('addMsBtn').onclick = () => { const t = draftDayTours[activeDayTourIdx]; handleAddTrainLinkedTask('MS', stepsContainer, t.steps, false); };
  document.getElementById('addMnvBtn').onclick = () => { const t = draftDayTours[activeDayTourIdx]; t.steps.push({ type: 'MNV', place: '', depTime: '', arrTime: '' }); renderStepsList(stepsContainer, t.steps, false); };
  document.getElementById('addKBtn').onclick = () => { const t = draftDayTours[activeDayTourIdx]; t.steps.push({ type: 'K', place: '', depTime: '', arrTime: '' }); renderStepsList(stepsContainer, t.steps, false); };

  document.getElementById('btnEditSave').addEventListener('click', () => {
    if (!currentEditKey) return;
    commitCurrentDayTourFields();

    savePrevDayState(currentEditKey);
    state.overrides[currentEditKey] = { kind: 'TOURS', tours: deepClone(draftDayTours) };

    if (document.getElementById('edSaveFac').checked) {
      const curT = draftDayTours[activeDayTourIdx];
      const templateObj = deepClone(curT);
      templateObj.steps.forEach(s => {
        if (s.type === 'TRAIN') { s.loc = ''; s.wagons = ''; s.length = ''; s.mass = ''; s.kvb = ''; s.hlp = false; s.tsfr = false; }
      });
      state.savedFacs[curT.code] = templateObj;
    }

    saveState();
    refreshDateAndNext(currentEditKey);
    editModal.classList.remove('open');
    showToast('Journée enregistrée');
  });




  refreshPlaceDatalistsImpl = refreshPlaceDatalists;
  bindUppercasePlaceInputImpl = bindUppercasePlaceInput;
  renderStepsListImpl = renderStepsList;
  openEditModalImpl = openEditModal;
  handleAddTrainLinkedTaskImpl = handleAddTrainLinkedTask;
}
