import {
  addDays,
  deepClone,
  findValidityConflictsInGrille,
  formatH,
  fromKey,
  getValiditySignature,
  hasAnyValidityRule,
  isRHRPlace,
  normalizeDuAuRanges,
  normalizeTime,
  parseDDMMList,
  parseOneDDMM,
  summarizeValidity,
  timeToMinutes,
  toKey
} from './utils.js';
import {
  encodeGridCell,
  getGrilleById,
  normalizeLegacySteps,
  parseGridCell,
  saveState,
  state
} from './storage.js';
import {
  getEditingGrilleId,
  mapDraftGrid,
  populateGrilleSelects,
  renderGridWeeksUI
} from './grilles.js';

function getStepSortAnchorMins(step, psMins, overnight) {
  if (!step) return 999999;
  let rawT = '';
  if (step.type === 'TRAIN' || step.type === 'EV' || step.type === 'EVLOC' || step.type === 'TAXI' || step.type === 'MNV' || step.type === 'K') {
    rawT = step.depTime || step.arrTime || '';
  } else {
    rawT = step.time || '';
  }
  const mins = timeToMinutes(rawT);
  if (mins === null) return 999999;
  // Décalage +24h uniquement pour les tâches passées après minuit (heure < PS - 1h)
  if (psMins !== null && mins < psMins - 60) {
    return mins + 1440;
  }
  return mins;
}

function getStepTypeSortPriority(step) {
  if (!step) return 1;
  if (step.type === 'RELEVE_AV' || step.type === 'RS') return 0;
  if (step.type === 'MNV' && step.linkPos === 'BEFORE') return 0.5;
  if (step.type === 'MNV' && step.linkPos === 'AFTER') return 1.5;
  if (step.type === 'RELEVE_AP' || step.type === 'MS') return 2;
  return 1;
}

export function sortStepsChronologically(stepsArr, psTimeStr, overnight) {
  if (!Array.isArray(stepsArr) || stepsArr.length <= 1) return Array.isArray(stepsArr) ? stepsArr : [];
  const psMins = timeToMinutes(psTimeStr);
  const indexed = stepsArr.map((st, idx) => ({
    st,
    idx,
    anchor: getStepSortAnchorMins(st, psMins, !!overnight),
    prio: getStepTypeSortPriority(st)
  }));
  const withTime = indexed.filter(x => x.anchor < 999999);
  if (withTime.length <= 1) return stepsArr;

  indexed.sort((a, b) => {
    if (a.anchor !== b.anchor) return a.anchor - b.anchor;
    if (a.prio !== b.prio) return a.prio - b.prio;
    return a.idx - b.idx;
  });
  return indexed.map(x => x.st);
}

let renderCatalogListImpl = () => {};
let renderFacListImpl = () => {};
let openCatalogTourModalImpl = () => {};
let getCatDraftStepsImpl = () => [];
let isInitialized = false;

export function renderCatalogList() {
  return renderCatalogListImpl();
}

export function renderFacList() {
  return renderFacListImpl();
}

export function openCatalogTourModal(tourId, cloneFromTour, mode) {
  return openCatalogTourModalImpl(tourId, cloneFromTour, mode);
}

export function getCatDraftSteps() {
  return getCatDraftStepsImpl();
}

export function initCatalogModule(deps = {}) {
  if (isInitialized) return;
  isInitialized = true;

  const {
    attachTimeBlur,
    autoDetectOvernight,
    bindUppercasePlaceInput,
    updateRhrBar,
    showToast,
    openTemplateDetailModal,
    refreshPlaceDatalists,
    renderStepsList,
    handleAddTrainLinkedTask,
    rerenderVisibleMonths,
    getTrainPickerModal,
    getTrainPickerModalTitle,
    getTrainPickerModalBody
  } = deps;

  const trainPickerModal = typeof getTrainPickerModal === 'function' ? getTrainPickerModal() : document.getElementById('trainPickerModal');
  const trainPickerModalTitle = typeof getTrainPickerModalTitle === 'function' ? getTrainPickerModalTitle() : document.getElementById('trainPickerModalTitle');
  const trainPickerModalBody = typeof getTrainPickerModalBody === 'function' ? getTrainPickerModalBody() : document.getElementById('trainPickerModalBody');

  const catalogListEl = document.getElementById('catalogToursList');
  const tourSearchInput = document.getElementById('tourSearchInput');
  const catalogTourModal = document.getElementById('catalogTourModal');
  const catStepsContainer = document.getElementById('catStepsContainer');

  const catPsTime = document.getElementById('catPsTime');
  const catFsTime = document.getElementById('catFsTime');
  const catFsPlace = document.getElementById('catFsPlace');
  const catOvernight = document.getElementById('catOvernight');
  const catRhrIndicator = document.getElementById('catRhrIndicator');

  const chkJQ = document.getElementById('chkJQ');
  const chkAP = document.getElementById('chkAP');
  const chkSF = document.getElementById('chkSF');
  const chkLE = document.getElementById('chkLE');
  const chkDUAU = document.getElementById('chkDUAU');
  const valJQ = document.getElementById('valJQ');
  const valAP = document.getElementById('valAP');
  const valSF = document.getElementById('valSF');
  const valLE = document.getElementById('valLE');
  const duauRangesListEl = document.getElementById('duauRangesList');
  const btnAddDuAuRange = document.getElementById('btnAddDuAuRange');
  let draftDuAuRanges = [];

  attachTimeBlur(catPsTime, () => autoDetectOvernight(catPsTime, catFsTime, catOvernight));
  attachTimeBlur(catFsTime, () => autoDetectOvernight(catPsTime, catFsTime, catOvernight));
  const catPsPlaceEl = document.getElementById('catPsPlace');
  bindUppercasePlaceInput(catPsPlaceEl);
  bindUppercasePlaceInput(catFsPlace, () => updateRhrBar(catFsPlace, catRhrIndicator));

  function renderDuAuRangesList() {
    if (!duauRangesListEl) return;
    if (!Array.isArray(draftDuAuRanges) || !draftDuAuRanges.length) {
      draftDuAuRanges = [{ du: '', au: '' }];
    }
    duauRangesListEl.innerHTML = '';
    draftDuAuRanges.forEach((rng, idx) => {
      const box = document.createElement('div');
      box.className = 'duau-range-card';

      const row = document.createElement('div');
      row.className = 'duau-range-row';

      const lblDu = document.createElement('span');
      lblDu.className = 'duau-lbl';
      lblDu.textContent = 'DU';

      const inDu = document.createElement('input');
      inDu.type = 'text';
      inDu.inputMode = 'numeric';
      inDu.placeholder = '1503';
      inDu.value = rng.du || '';
      inDu.style.flex = '1';
      inDu.style.minWidth = '0';

      const lblAu = document.createElement('span');
      lblAu.className = 'duau-lbl';
      lblAu.textContent = 'AU';

      const inAu = document.createElement('input');
      inAu.type = 'text';
      inAu.inputMode = 'numeric';
      inAu.placeholder = '2004';
      inAu.value = rng.au || '';
      inAu.style.flex = '1';
      inAu.style.minWidth = '0';

      const prevEl = document.createElement('div');
      prevEl.className = 'validity-preview';

      const refreshPrev = () => {
        const dStr = (rng.du || '').trim();
        const aStr = (rng.au || '').trim();
        if (!dStr && !aStr) { prevEl.textContent = ''; return; }
        const pDu = parseOneDDMM(dStr);
        const pAu = parseOneDDMM(aStr);
        const duTxt = dStr ? (pDu ? `${pDu.display} (${pDu.label})` : 'JJMM invalide') : '...';
        const auTxt = aStr ? (pAu ? `${pAu.display} (${pAu.label})` : 'JJMM invalide') : '...';
        prevEl.textContent = `→ Du ${duTxt} au ${auTxt}`;
      };

      inDu.addEventListener('input', () => { rng.du = inDu.value; refreshPrev(); });
      inAu.addEventListener('input', () => { rng.au = inAu.value; refreshPrev(); });
      refreshPrev();

      row.append(lblDu, inDu, lblAu, inAu);

      if (draftDuAuRanges.length > 1) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-danger btn-sm';
        delBtn.textContent = '✕';
        delBtn.addEventListener('click', () => {
          draftDuAuRanges.splice(idx, 1);
          renderDuAuRangesList();
        });
        row.appendChild(delBtn);
      }

      box.append(row, prevEl);
      duauRangesListEl.appendChild(box);
    });
  }

  if (btnAddDuAuRange) {
    btnAddDuAuRange.addEventListener('click', () => {
      draftDuAuRanges.push({ du: '', au: '' });
      renderDuAuRangesList();
    });
  }

  function updateValidityRowsUI() {
    document.getElementById('rowJQ').style.display = chkJQ.checked ? 'flex' : 'none';
    document.getElementById('rowAP').style.display = chkAP.checked ? 'flex' : 'none';
    document.getElementById('rowSF').style.display = chkSF.checked ? 'flex' : 'none';
    document.getElementById('rowLE').style.display = chkLE.checked ? 'flex' : 'none';
    document.getElementById('rowDUAU').style.display = chkDUAU && chkDUAU.checked ? 'flex' : 'none';
    if (chkDUAU && chkDUAU.checked) renderDuAuRangesList();

    const pJQ = parseOneDDMM(valJQ.value);
    document.getElementById('prevJQ').textContent = valJQ.value.trim()
      ? (pJQ ? `→ Jusqu'au ${pJQ.display} (${pJQ.label})` : 'Format attendu : 4 chiffres JJMM (ex: 1205)') : '';

    const pAP = parseOneDDMM(valAP.value);
    document.getElementById('prevAP').textContent = valAP.value.trim()
      ? (pAP ? `→ À partir du ${pAP.display} (${pAP.label})` : 'Format attendu : 4 chiffres JJMM (ex: 1801)') : '';

    const pSF = parseDDMMList(valSF.value);
    document.getElementById('prevSF').textContent = valSF.value.trim()
      ? (pSF.length ? `→ Sauf : ${pSF.map(x => `${x.display} (${x.label})`).join(', ')}` : 'Format attendu : JJMM séparés par espace (ex: 1801 1205)') : '';

    const pLE = parseDDMMList(valLE.value);
    document.getElementById('prevLE').textContent = valLE.value.trim()
      ? (pLE.length ? `→ Le / Les : ${pLE.map(x => `${x.display} (${x.label})`).join(', ')}` : 'Format attendu : JJMM séparés par espace (ex: 1801 2501)') : '';
  }

  [chkJQ, chkAP, chkSF, chkLE, chkDUAU].filter(Boolean).forEach(c => c.addEventListener('change', updateValidityRowsUI));
  [valJQ, valAP, valSF, valLE].forEach(inp => inp.addEventListener('input', updateValidityRowsUI));

  let editingCatId = null;
  let catDraftSteps = [];

  function attachLongPress(el, onLongPress) {
    let timer = null;
    let startX = 0, startY = 0;
    const cancel = () => { if (timer) { clearTimeout(timer); timer = null; } };
    const start = (x, y) => {
      cancel();
      startX = x; startY = y;
      timer = setTimeout(() => {
        timer = null;
        if (navigator.vibrate) { try { navigator.vibrate(25); } catch (e) {} }
        onLongPress();
      }, 480);
    };
    const move = (x, y) => {
      if (timer && (Math.abs(x - startX) > 10 || Math.abs(y - startY) > 10)) cancel();
    };
    el.addEventListener('touchstart', e => {
      if (e.touches.length === 1) start(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    el.addEventListener('touchmove', e => {
      if (e.touches.length === 1) move(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    el.addEventListener('touchend', cancel);
    el.addEventListener('touchcancel', cancel);
    el.addEventListener('mousedown', e => {
      if (e.button === 0) start(e.clientX, e.clientY);
    });
    el.addEventListener('mousemove', e => move(e.clientX, e.clientY));
    el.addEventListener('mouseup', cancel);
    el.addEventListener('mouseleave', cancel);
    el.addEventListener('contextmenu', e => { e.preventDefault(); });
  }

  const tourActionModal = document.getElementById('tourActionModal');
  const tourActionTitle = document.getElementById('tourActionTitle');
  const tourActionSummary = document.getElementById('tourActionSummary');
  const btnTourActionEdit = document.getElementById('btnTourActionEdit');
  const btnTourActionDelete = document.getElementById('btnTourActionDelete');
  let activeTourActionCtx = null;

  function openTourActionModal(kind, itemRef) {
    activeTourActionCtx = { kind, itemRef };
    if (kind === 'catalog') {
      const t = itemRef;
      const vTxt = summarizeValidity(t.validity);
      tourActionTitle.textContent = `Tournée ${t.code}`;
      tourActionSummary.innerHTML = `<strong>${t.code}</strong>${vTxt ? ' — ' + vTxt : ''}<br>${t.psPlace || ''} ${formatH(t.psTime)} → ${t.fsPlace || ''} ${formatH(t.fsTime)}`;
    } else {
      const facKey = itemRef;
      const t = state.savedFacs[facKey];
      if (!t) return;
      tourActionTitle.textContent = `Tournée FAC ${facKey}`;
      tourActionSummary.innerHTML = `<strong>${facKey}</strong><br>${t.psPlace || ''} ${formatH(t.psTime)} → ${t.fsPlace || ''} ${formatH(t.fsTime)}`;
    }
    tourActionModal.classList.add('open');
  }

  btnTourActionEdit.addEventListener('click', () => {
    if (!activeTourActionCtx) return;
    const { kind, itemRef } = activeTourActionCtx;
    tourActionModal.classList.remove('open');
    if (kind === 'catalog') {
      openCatalogTourModal(itemRef.id, null, 'catalog');
    } else {
      openCatalogTourModal(itemRef, null, 'fac');
    }
  });

  btnTourActionDelete.addEventListener('click', () => {
    if (!activeTourActionCtx) return;
    const { kind, itemRef } = activeTourActionCtx;
    tourActionModal.classList.remove('open');
    if (kind === 'catalog') {
      const grille = getGrilleById(getEditingGrilleId());
      if (!grille) return;
      if (confirm(`Supprimer ${itemRef.code} de la grille ${grille.name} ?`)) {
        grille.tours = grille.tours.filter(x => x.id !== itemRef.id);
        saveState();
        populateGrilleSelects();
        renderCatalogList();
        renderGridWeeksUI();
        rerenderVisibleMonths();
        showToast(`Tournée ${itemRef.code} supprimée`);
      }
    } else {
      if (confirm(`Supprimer la tournée FAC "${itemRef}" ?`)) {
        delete state.savedFacs[itemRef];
        saveState();
        renderFacList();
        showToast(`Tournée FAC ${itemRef} supprimée`);
      }
    }
  });

  const conflictModal = document.getElementById('conflictModal');
  const conflictModalTitle = document.getElementById('conflictModalTitle');
  const conflictModalBody = document.getElementById('conflictModalBody');

  function openValidityConflictModal(grille, group, pendingSaveCtx) {
    const code = group[0].code;
    const vTxt = summarizeValidity(group[0].validity) || 'Par défaut (sans variante)';
    conflictModalTitle.textContent = `⚠️ Conflit de validité — ${code}`;
    conflictModalBody.innerHTML = '';

    const intro = document.createElement('div');
    intro.className = 'info-box';
    intro.style.background = '#fef2f2';
    intro.style.borderColor = '#fca5a5';
    intro.style.color = '#991b1b';
    const isIdenticalPair = group.length >= 2 && tourSnapshotEquals(group[0], group[1]);
    intro.innerHTML = `${isIdenticalPair ? `<strong>Deux tournées ${code} sont identiques</strong> sur la même période (<em>${vTxt}</em>). ` : `<strong>2 tournées ${code} ont la même période de validité</strong> (<em>${vTxt}</em>). `}Choisis celle que tu veux conserver :`;
    conflictModalBody.appendChild(intro);

    group.forEach((t, idx) => {
      const card = document.createElement('div');
      card.className = 'conflict-card';
      const trainsTxt = (t.steps || [])
        .filter(s => s.type === 'TRAIN' || s.type === 'EV' || s.type === 'EVLOC' || s.type === 'TAXI')
        .map(s => s.num || s.type)
        .join(', ');
      const label = pendingSaveCtx ? (idx === 0 ? 'Tournée existante' : 'Nouvelle / modifiée') : `Version #${idx + 1}`;
      card.innerHTML = `
        <div style="font-weight:800; font-size:13px; color:#111827;">${label} — ${t.code}</div>
        <div style="font-size:12.5px; color:#334155;">${t.psPlace || ''} ${formatH(t.psTime)} → ${t.fsPlace || ''} ${formatH(t.fsTime)}${trainsTxt ? ' • ' + trainsTxt : ''}</div>
      `;
      const keepBtn = document.createElement('button');
      keepBtn.type = 'button';
      keepBtn.className = 'btn btn-primary btn-sm';
      keepBtn.textContent = `Choisir cette version (${label})`;
      keepBtn.onclick = () => {
        if (pendingSaveCtx) {
          if (idx === 0) {
            conflictModal.classList.remove('open');
            showToast(`Version existante conservée pour ${code}`);
          } else {
            const existing = group[0];
            const newObj = pendingSaveCtx.tourObj;
            commitCatalogTourUpdate(grille, existing.id, newObj, true);
            conflictModal.classList.remove('open');
            catalogTourModal.classList.remove('open');
          }
        } else {
          const removeIds = new Set(group.filter(x => x.id !== t.id).map(x => x.id));
          grille.tours = grille.tours.filter(x => !removeIds.has(x.id));
          saveState();
          populateGrilleSelects();
          renderCatalogList();
          renderGridWeeksUI();
          rerenderVisibleMonths();
          conflictModal.classList.remove('open');
          showToast(`Conflit résolu pour ${code}`);
        }
      };
      card.appendChild(keepBtn);
      conflictModalBody.appendChild(card);
    });

    if (pendingSaveCtx) {
      const editValBtn = document.createElement('button');
      editValBtn.type = 'button';
      editValBtn.className = 'btn btn-secondary btn-sm';
      editValBtn.textContent = 'Modifier la période de validité';
      editValBtn.onclick = () => { conflictModal.classList.remove('open'); };
      conflictModalBody.appendChild(editValBtn);
    }

    conflictModal.classList.add('open');
  }

  function renderCatalogList() {
    const grille = getGrilleById(getEditingGrilleId());
    const q = (tourSearchInput.value || '').trim().toUpperCase();
    catalogListEl.innerHTML = '';
    const conflictBannerEl = document.getElementById('catalogConflictBanner');
    if (conflictBannerEl) conflictBannerEl.innerHTML = '';

    const toursArr = (grille && Array.isArray(grille.tours)) ? grille.tours : [];
    const conflicts = findValidityConflictsInGrille(grille);
    const conflictIdSet = new Set();
    conflicts.forEach(grp => grp.forEach(t => conflictIdSet.add(t.id)));

    if (conflicts.length && conflictBannerEl) {
      const banner = document.createElement('div');
      banner.className = 'conflict-banner';
      const codesTxt = conflicts.map(g => g[0].code).join(', ');
      banner.innerHTML = `<div>⚠️ <strong>Conflit de période de validité détecté</strong> sur : <strong>${codesTxt}</strong>. Deux tournées ont la même période de validité.</div>`;
      const resolveRow = document.createElement('div');
      resolveRow.style.display = 'flex';
      resolveRow.style.flexWrap = 'wrap';
      resolveRow.style.gap = '6px';
      conflicts.forEach(grp => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-danger btn-sm';
        b.textContent = `Choisir pour ${grp[0].code}`;
        b.onclick = () => openValidityConflictModal(grille, grp, null);
        resolveRow.appendChild(b);
      });
      banner.appendChild(resolveRow);
      conflictBannerEl.appendChild(banner);
    }

    const list = [...toursArr]
      .sort((a, b) => a.code.localeCompare(b.code) || (hasAnyValidityRule(a.validity) ? 1 : 0) - (hasAnyValidityRule(b.validity) ? 1 : 0))
      .filter(t => !q || t.code.includes(q));

    if (!list.length) {
      catalogListEl.innerHTML = `<div style="font-size:13px; color:#6b7280; text-align:center; padding:12px;">Aucune tournée dans "${grille ? grille.name : ''}". Clique sur <strong>+ Nouvelle</strong> pour en créer.</div>`;
      return;
    }

    list.forEach(t => {
      const item = document.createElement('div');
      item.className = 'list-item is-longpress' + (conflictIdSet.has(t.id) ? ' is-conflict' : '');
      item.title = 'Appui long pour modifier ou supprimer';

      const info = document.createElement('div');
      info.className = 'list-item-info';

      const vTxt = summarizeValidity(t.validity);
      const rhrHtml = isRHRPlace(t.fsPlace) ? '<span class="pill-rhr">RHR</span>' : '';
      const ruleHtml = vTxt ? `<span class="pill-rule">${vTxt}</span>` : '';
      const conflictHtml = conflictIdSet.has(t.id) ? '<span class="pill-conflict">⚠️ Conflit</span>' : '';

      const trainsTxt = (t.steps || [])
        .filter(s => s.type === 'TRAIN' || s.type === 'EV' || s.type === 'EVLOC' || s.type === 'TAXI')
        .map(s => s.num || s.type)
        .join(', ');

      info.innerHTML = `
        <div class="list-item-title"><span class="tour-name-clickable" role="button" tabindex="0">${t.code}</span> ${rhrHtml} ${ruleHtml} ${conflictHtml}</div>
        <div class="list-item-sub">${t.psPlace || ''} ${formatH(t.psTime)} → ${t.fsPlace || ''} ${formatH(t.fsTime)}${trainsTxt ? ' • ' + trainsTxt : ''}</div>
      `;

      const nameEl = info.querySelector('.tour-name-clickable');
      if (nameEl) {
        nameEl.addEventListener('click', (ev) => {
          ev.stopPropagation();
          openTemplateDetailModal('catalog', t);
        });
      }

      item.appendChild(info);
      attachLongPress(item, () => openTourActionModal('catalog', t));
      catalogListEl.appendChild(item);
    });
  }

  const facSearchInput = document.getElementById('facSearchInput');
  const facToursListEl = document.getElementById('facToursList');

  function renderFacList() {
    if (!facToursListEl) return;
    const q = (facSearchInput ? facSearchInput.value : '').trim().toUpperCase();
    facToursListEl.innerHTML = '';
    const keys = Object.keys(state.savedFacs || {}).sort().filter(k => !q || k.toUpperCase().includes(q));

    if (!keys.length) {
      facToursListEl.innerHTML = `<div style="font-size:13px; color:#6b7280; text-align:center; padding:12px;">Aucune tournée FAC sauvegardée. Clique sur <strong>+ Nouvelle FAC</strong> ou coche « Enregistrer dans mes FAC » depuis une journée.</div>`;
      return;
    }

    keys.forEach(facKey => {
      const t = state.savedFacs[facKey];
      if (!t) return;
      const item = document.createElement('div');
      item.className = 'list-item is-longpress';
      item.title = 'Appui long pour modifier ou supprimer';

      const info = document.createElement('div');
      info.className = 'list-item-info';

      const rhrHtml = isRHRPlace(t.fsPlace) ? '<span class="pill-rhr">RHR</span>' : '';
      const trainsTxt = (t.steps || [])
        .filter(s => s.type === 'TRAIN' || s.type === 'EV' || s.type === 'EVLOC' || s.type === 'TAXI')
        .map(s => s.num || s.type)
        .join(', ');

      info.innerHTML = `
        <div class="list-item-title"><span class="tour-name-clickable" role="button" tabindex="0">${facKey}</span> ${rhrHtml}</div>
        <div class="list-item-sub">${t.psPlace || ''} ${formatH(t.psTime)} → ${t.fsPlace || ''} ${formatH(t.fsTime)}${trainsTxt ? ' • ' + trainsTxt : ''}</div>
      `;

      const nameEl = info.querySelector('.tour-name-clickable');
      if (nameEl) {
        nameEl.addEventListener('click', (ev) => {
          ev.stopPropagation();
          openTemplateDetailModal('fac', facKey);
        });
      }

      item.appendChild(info);
      attachLongPress(item, () => openTourActionModal('fac', facKey));
      facToursListEl.appendChild(item);
    });
  }

  if (facSearchInput) facSearchInput.addEventListener('input', renderFacList);
  const btnNewFacTour = document.getElementById('btnNewFacTour');
  if (btnNewFacTour) btnNewFacTour.addEventListener('click', () => openCatalogTourModal(null, null, 'fac'));

  tourSearchInput.addEventListener('input', renderCatalogList);
  document.getElementById('btnNewCatalogTour').addEventListener('click', () => {
    if (!state.grilles.length) { showToast("Crée d'abord une grille dans l'onglet Grilles"); return; }
    openCatalogTourModal(null, null);
  });

  // Reprise sélective de tournées depuis une autre grille
  const copyToursModal = document.getElementById('copyToursModal');
  const copySourceGrilleSelect = document.getElementById('copySourceGrilleSelect');
  const copyTourSearchInput = document.getElementById('copyTourSearchInput');
  const copyToursChecklist = document.getElementById('copyToursChecklist');
  const btnConfirmCopyTours = document.getElementById('btnConfirmCopyTours');
  let copySelectedIds = new Set();

  function updateCopyConfirmCount() {
    btnConfirmCopyTours.textContent = `Importer la sélection (${copySelectedIds.size})`;
  }

  function renderCopyToursChecklist() {
    const destGrille = getGrilleById(getEditingGrilleId());
    const srcGrille = getGrilleById(copySourceGrilleSelect.value);
    const q = (copyTourSearchInput.value || '').trim().toUpperCase();
    copyToursChecklist.innerHTML = '';

    if (!srcGrille || !Array.isArray(srcGrille.tours) || !srcGrille.tours.length) {
      copyToursChecklist.innerHTML = '<div style="font-size:13px; color:#6b7280; text-align:center; padding:12px;">Cette grille ne contient aucune tournée.</div>';
      updateCopyConfirmCount();
      return;
    }

    const existingCodes = new Set(((destGrille && destGrille.tours) || []).map(t => t.code));
    const list = [...srcGrille.tours]
      .sort((a, b) => a.code.localeCompare(b.code) || (hasAnyValidityRule(a.validity) ? 1 : 0) - (hasAnyValidityRule(b.validity) ? 1 : 0))
      .filter(t => !q || t.code.includes(q));

    if (!list.length) {
      copyToursChecklist.innerHTML = '<div style="font-size:13px; color:#6b7280; text-align:center; padding:12px;">Aucune tournée ne correspond à cette recherche.</div>';
      updateCopyConfirmCount();
      return;
    }

    list.forEach(t => {
      const row = document.createElement('label');
      row.className = 'list-item';
      row.style.cursor = 'pointer';

      const left = document.createElement('div');
      left.style.display = 'flex';
      left.style.alignItems = 'center';
      left.style.gap = '10px';
      left.style.minWidth = '0';

      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.style.width = '18px';
      chk.style.height = '18px';
      chk.style.flexShrink = '0';
      chk.checked = copySelectedIds.has(t.id);
      chk.onchange = () => {
        if (chk.checked) copySelectedIds.add(t.id);
        else copySelectedIds.delete(t.id);
        updateCopyConfirmCount();
      };

      const info = document.createElement('div');
      info.className = 'list-item-info';

      const vTxt = summarizeValidity(t.validity);
      const rhrHtml = isRHRPlace(t.fsPlace) ? '<span class="pill-rhr">RHR</span>' : '';
      const ruleHtml = vTxt ? `<span class="pill-rule">${vTxt}</span>` : '';
      const alreadyHtml = existingCodes.has(t.code)
        ? '<span style="font-size:10.5px; font-weight:700; color:#b45309; background:#fef3c7; padding:1px 5px; border-radius:4px;">déjà présente</span>'
        : '';

      info.innerHTML = `
        <div class="list-item-title">${t.code} ${rhrHtml} ${ruleHtml} ${alreadyHtml}</div>
        <div class="list-item-sub">${formatH(t.psTime)} ${t.psPlace || ''} → ${formatH(t.fsTime)} ${t.fsPlace || ''}</div>
      `;

      left.append(chk, info);
      row.appendChild(left);
      copyToursChecklist.appendChild(row);
    });

    updateCopyConfirmCount();
  }

  document.getElementById('btnCopyFromGrille').addEventListener('click', () => {
    const destGrille = getGrilleById(getEditingGrilleId());
    const otherGrilles = state.grilles.filter(g => g.id !== getEditingGrilleId());
    if (!otherGrilles.length) {
      showToast("Crée ou duplique d'abord une autre grille pour reprendre ses tournées");
      return;
    }

    document.getElementById('copyToursModalTitle').textContent = `Ajouter dans "${destGrille ? destGrille.name : ''}"`;
    copySourceGrilleSelect.innerHTML = '';
    otherGrilles.forEach(g => {
      const o = document.createElement('option');
      o.value = g.id;
      o.textContent = `${g.name} (${(g.tours || []).length} tournées)`;
      copySourceGrilleSelect.appendChild(o);
    });

    copyTourSearchInput.value = '';
    copySelectedIds = new Set();
    renderCopyToursChecklist();
    copyToursModal.classList.add('open');
  });

  copySourceGrilleSelect.addEventListener('change', () => {
    copySelectedIds = new Set();
    renderCopyToursChecklist();
  });

  copyTourSearchInput.addEventListener('input', renderCopyToursChecklist);

  document.getElementById('btnCopySelectAll').addEventListener('click', () => {
    const srcGrille = getGrilleById(copySourceGrilleSelect.value);
    const q = (copyTourSearchInput.value || '').trim().toUpperCase();
    ((srcGrille && srcGrille.tours) || []).forEach(t => {
      if (!q || t.code.includes(q)) copySelectedIds.add(t.id);
    });
    renderCopyToursChecklist();
  });

  document.getElementById('btnCopySelectMissing').addEventListener('click', () => {
    const destGrille = getGrilleById(getEditingGrilleId());
    const srcGrille = getGrilleById(copySourceGrilleSelect.value);
    const existingCodes = new Set(((destGrille && destGrille.tours) || []).map(t => t.code));
    copySelectedIds = new Set();
    ((srcGrille && srcGrille.tours) || []).forEach(t => {
      if (!existingCodes.has(t.code)) copySelectedIds.add(t.id);
    });
    renderCopyToursChecklist();
  });

  document.getElementById('btnCopySelectNone').addEventListener('click', () => {
    copySelectedIds = new Set();
    renderCopyToursChecklist();
  });

  btnConfirmCopyTours.addEventListener('click', () => {
    const destGrille = getGrilleById(getEditingGrilleId());
    const srcGrille = getGrilleById(copySourceGrilleSelect.value);
    if (!destGrille || !srcGrille) return;
    if (!copySelectedIds.size) {
      showToast('Coche au moins une tournée à reprendre');
      return;
    }

    if (!Array.isArray(destGrille.tours)) destGrille.tours = [];
    const stamp = Date.now();
    let added = 0;

    (srcGrille.tours || []).forEach((t, idx) => {
      if (copySelectedIds.has(t.id)) {
        const copy = deepClone(t);
        copy.id = `t_${copy.code || 'T'}_${stamp}_${idx}`;
        destGrille.tours.push(copy);
        added++;
      }
    });

    saveState();
    populateGrilleSelects();
    renderCatalogList();
    renderGridWeeksUI();
    rerenderVisibleMonths();
    copyToursModal.classList.remove('open');
    showToast(`${added} tournée(s) reprise(s) dans ${destGrille.name}`);
  });

  let editingCatMode = 'catalog';

  function openCatalogTourModal(tourId, cloneFromTour, mode) {
    editingCatMode = mode || 'catalog';
    const isFac = editingCatMode === 'fac';
    const grille = getGrilleById(getEditingGrilleId());
    if (!isFac && !grille) return;
    editingCatId = tourId;
    const delBtn = document.getElementById('btnCatDelete');
    const validityBoxEl = catalogTourModal.querySelector('.validity-box');
    if (validityBoxEl) validityBoxEl.style.display = isFac ? 'none' : '';
    let src = null;

    if (isFac) {
      if (tourId && state.savedFacs[tourId]) {
        src = deepClone(state.savedFacs[tourId]);
        src.code = src.code || tourId;
        document.getElementById('catModalTitle').textContent = `FAC — Modifier ${tourId}`;
        delBtn.style.display = 'inline-block';
      } else {
        document.getElementById('catModalTitle').textContent = 'Nouvelle tournée FAC';
        delBtn.style.display = 'none';
      }
    } else if (tourId) {
      src = (grille.tours || []).find(x => x.id === tourId);
      document.getElementById('catModalTitle').textContent = src ? `${grille.name} — Modifier ${src.code}` : 'Modifier tournée';
      delBtn.style.display = 'inline-block';
    } else if (cloneFromTour) {
      src = deepClone(cloneFromTour);
      src.validity = { useJQ: false, jq: '', useAP: false, ap: '', useSF: false, sf: '', useLE: false, le: '' };
      document.getElementById('catModalTitle').textContent = `${grille.name} — Variante de ${cloneFromTour.code}`;
      delBtn.style.display = 'none';
    } else {
      document.getElementById('catModalTitle').textContent = `${grille.name} — Nouvelle tournée`;
      delBtn.style.display = 'none';
    }

    if (src) {
      document.getElementById('catCode').value = src.code || '';
      catPsTime.value = normalizeTime(src.psTime || '');
      document.getElementById('catPsPlace').value = src.psPlace || 'WPY';
      catFsTime.value = normalizeTime(src.fsTime || '');
      catFsPlace.value = src.fsPlace || 'VS';
      catOvernight.checked = !!src.overnight;

      const v = src.validity || {};
      chkJQ.checked = !!v.useJQ; valJQ.value = v.jq || '';
      chkAP.checked = !!v.useAP; valAP.value = v.ap || '';
      chkSF.checked = !!v.useSF; valSF.value = v.sf || '';
      chkLE.checked = !!v.useLE; valLE.value = v.le || '';
      if (chkDUAU) chkDUAU.checked = !!v.useDuAu;
      draftDuAuRanges = normalizeDuAuRanges(v);
      if (!draftDuAuRanges.length) draftDuAuRanges = [{ du: '', au: '' }];

      catDraftSteps = normalizeLegacySteps(src.steps);
    } else {
      document.getElementById('catCode').value = '';
      catPsTime.value = '';
      document.getElementById('catPsPlace').value = 'WPY';
      catFsTime.value = '';
      catFsPlace.value = 'VS';
      catOvernight.checked = false;

      chkJQ.checked = false; valJQ.value = '';
      chkAP.checked = false; valAP.value = '';
      chkSF.checked = false; valSF.value = '';
      chkLE.checked = false; valLE.value = '';
      if (chkDUAU) chkDUAU.checked = false;
      draftDuAuRanges = [{ du: '', au: '' }];

      catDraftSteps = [{ type: 'TRAIN', pcBefore: true, varAfter: true, depTime: '', orig: 'WPY', num: '', arrTime: '', dest: 'VS' }];
    }

    const hintEl = document.getElementById('catExistingHint');
    if (hintEl) { hintEl.style.display = 'none'; hintEl.textContent = ''; }
    refreshPlaceDatalists();
    updateValidityRowsUI();
    updateRhrBar(catFsPlace, catRhrIndicator);
    renderStepsList(catStepsContainer, catDraftSteps, false);
    catalogTourModal.classList.add('open');
  }

  (function bindNewTourExistingCodeLoad() {
    const codeInp = document.getElementById('catCode');
    const hintEl = document.getElementById('catExistingHint');
    if (!codeInp) return;

    const findMatchingToursInGrille = (rawCode) => {
      if (editingCatMode === 'fac' || editingCatId) return [];
      const code = (rawCode || '').trim().toUpperCase();
      if (!code) return [];
      const grille = getGrilleById(getEditingGrilleId());
      if (!grille || !Array.isArray(grille.tours)) return [];
      return grille.tours.filter(t => t && String(t.code || '').trim().toUpperCase() === code);
    };

    const loadExistingAsVariantDraft = (existing) => {
      if (!existing) return;
      const clone = deepClone(existing);
      delete clone.history;
      catPsTime.value = normalizeTime(clone.psTime || '');
      document.getElementById('catPsPlace').value = clone.psPlace || 'WPY';
      catFsTime.value = normalizeTime(clone.fsTime || '');
      catFsPlace.value = clone.fsPlace || 'VS';
      catOvernight.checked = !!clone.overnight;

      const v = clone.validity || {};
      chkJQ.checked = !!v.useJQ; valJQ.value = v.jq || '';
      chkAP.checked = !!v.useAP; valAP.value = v.ap || '';
      chkSF.checked = !!v.useSF; valSF.value = v.sf || '';
      chkLE.checked = !!v.useLE; valLE.value = v.le || '';
      if (chkDUAU) chkDUAU.checked = !!v.useDuAu;
      draftDuAuRanges = normalizeDuAuRanges(v);
      if (!draftDuAuRanges.length) draftDuAuRanges = [{ du: '', au: '' }];

      catDraftSteps = normalizeLegacySteps(clone.steps);
      updateValidityRowsUI();
      updateRhrBar(catFsPlace, catRhrIndicator);
      renderStepsList(catStepsContainer, catDraftSteps, false);
      const vTxt = summarizeValidity(clone.validity);
      if (hintEl) {
        hintEl.textContent = `✓ ${clone.code}${vTxt ? ' (' + vTxt + ')' : ''} chargée — modifie pour créer ta variante.`;
        hintEl.style.display = 'block';
      }
      showToast(`Tournée ${clone.code} chargée`);
    };

    const promptOrLoadMatchingTours = (matches) => {
      if (!matches.length) return;
      if (matches.length === 1) {
        loadExistingAsVariantDraft(matches[0]);
        return;
      }
      // 2+ variantes existent déjà : demander laquelle charger
      if (trainPickerModalTitle) {
        trainPickerModalTitle.textContent = `Quelle variante de ${matches[0].code} charger ?`;
      }
      if (trainPickerModalBody) {
        trainPickerModalBody.innerHTML = '';
        matches.forEach((mTour, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'train-pick-btn';
          btn.style.flexDirection = 'column';
          btn.style.alignItems = 'flex-start';
          btn.style.gap = '3px';

          const vTxt = summarizeValidity(mTour.validity) || 'Par défaut (sans variante)';
          const trainsTxt = (mTour.steps || [])
            .filter(s => s && (s.type === 'TRAIN' || s.type === 'EV' || s.type === 'EVLOC' || s.type === 'TAXI'))
            .map(s => s.num || s.type)
            .join(', ');

          const topLine = document.createElement('div');
          topLine.textContent = `${mTour.code} — ${vTxt}`;

          const subLine = document.createElement('div');
          subLine.className = 'train-pick-sub';
          subLine.textContent = `${mTour.psPlace || ''} ${formatH(mTour.psTime)} → ${mTour.fsPlace || ''} ${formatH(mTour.fsTime)}${trainsTxt ? ' • ' + trainsTxt : ''}`;

          btn.append(topLine, subLine);
          btn.addEventListener('click', () => {
            if (trainPickerModal) trainPickerModal.classList.remove('open');
            loadExistingAsVariantDraft(mTour);
          });
          trainPickerModalBody.appendChild(btn);
        });
      }
      if (trainPickerModal) trainPickerModal.classList.add('open');
    };

    codeInp.addEventListener('input', () => {
      const matches = findMatchingToursInGrille(codeInp.value);
      if (hintEl) {
        if (matches.length === 1) {
          hintEl.textContent = `📥 Charger ${matches[0].code} existante (ou appuie sur Suivant)`;
          hintEl.style.display = 'block';
        } else if (matches.length > 1) {
          hintEl.textContent = `📥 ${matches.length} variantes de ${matches[0].code} existent — toucher ou Suivant pour choisir`;
          hintEl.style.display = 'block';
        } else {
          hintEl.style.display = 'none';
          hintEl.textContent = '';
        }
      }
    });

    if (hintEl) {
      hintEl.addEventListener('click', () => {
        const matches = findMatchingToursInGrille(codeInp.value);
        if (matches.length) promptOrLoadMatchingTours(matches);
      });
    }

    codeInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const matches = findMatchingToursInGrille(codeInp.value);
        if (matches.length) {
          e.preventDefault();
          promptOrLoadMatchingTours(matches);
        }
      }
    });
  })();

  document.getElementById('catAddTrainBtn').onclick = () => { catDraftSteps.push({ type: 'TRAIN', pcBefore: false, varAfter: false, depTime: '', orig: '', num: '', arrTime: '', dest: '' }); renderStepsList(catStepsContainer, catDraftSteps, false); };
  document.getElementById('catAddEvBtn').onclick = () => { catDraftSteps.push({ type: 'EV', depTime: '', orig: '', num: '', arrTime: '', dest: '' }); renderStepsList(catStepsContainer, catDraftSteps, false); };
  document.getElementById('catAddEvlocBtn').onclick = () => { catDraftSteps.push({ type: 'EVLOC', depTime: '', orig: '', num: '', arrTime: '', dest: '' }); renderStepsList(catStepsContainer, catDraftSteps, false); };
  document.getElementById('catAddTaxiBtn').onclick = () => { catDraftSteps.push({ type: 'TAXI', depTime: '', orig: '', arrTime: '', dest: '' }); renderStepsList(catStepsContainer, catDraftSteps, false); };
  document.getElementById('catAddReleveAvBtn').onclick = () => { handleAddTrainLinkedTask('RELEVE_AV', catStepsContainer, catDraftSteps, false); };
  document.getElementById('catAddReleveApBtn').onclick = () => { handleAddTrainLinkedTask('RELEVE_AP', catStepsContainer, catDraftSteps, false); };
  document.getElementById('catAddRsBtn').onclick = () => { handleAddTrainLinkedTask('RS', catStepsContainer, catDraftSteps, false); };
  document.getElementById('catAddMsBtn').onclick = () => { handleAddTrainLinkedTask('MS', catStepsContainer, catDraftSteps, false); };
  document.getElementById('catAddMnvBtn').onclick = () => { catDraftSteps.push({ type: 'MNV', place: '', depTime: '', arrTime: '' }); renderStepsList(catStepsContainer, catDraftSteps, false); };
  document.getElementById('catAddKBtn').onclick = () => { catDraftSteps.push({ type: 'K', place: '', depTime: '', arrTime: '' }); renderStepsList(catStepsContainer, catDraftSteps, false); };

  function tourSnapshotEquals(a, b) {
    const strip = x => ({
      code: x.code, psTime: x.psTime, psPlace: x.psPlace,
      fsTime: x.fsTime, fsPlace: x.fsPlace, overnight: !!x.overnight,
      validity: x.validity || {}, steps: x.steps || []
    });
    return JSON.stringify(strip(a)) === JSON.stringify(strip(b));
  }

  function commitCatalogTourUpdate(grille, targetId, tourObj, replaceConflict) {
    const liveTodayKey = toKey(new Date());
    const yesterdayKey = toKey(addDays(fromKey(liveTodayKey), -1));

    if (targetId) {
      const idx = grille.tours.findIndex(x => x.id === targetId);
      if (idx >= 0) {
        const oldTour = grille.tours[idx];
        const oldCode = oldTour.code;
        const history = Array.isArray(oldTour.history) ? deepClone(oldTour.history) : [];
        if (!tourSnapshotEquals(oldTour, tourObj)) {
          if (!history.some(h => h.until === yesterdayKey)) {
            const snap = deepClone(oldTour);
            delete snap.history;
            history.push({ until: yesterdayKey, snapshot: snap });
            history.sort((a, b) => a.until.localeCompare(b.until));
          }
        }
        tourObj.id = targetId;
        if (history.length) tourObj.history = history;
        grille.tours[idx] = tourObj;
        if (replaceConflict && editingCatId && editingCatId !== targetId) {
          grille.tours = grille.tours.filter(x => x.id !== editingCatId);
        }
        if (oldCode !== tourObj.code && !grille.tours.some(x => x.code === oldCode)) {
          const renameCell = c => {
            const p = parseGridCell(c);
            const p1 = p.primary === 'TOUR:' + oldCode ? 'TOUR:' + tourObj.code : p.primary;
            const p2 = p.secondary === 'TOUR:' + oldCode ? 'TOUR:' + tourObj.code : p.secondary;
            return encodeGridCell(p1, p2);
          };
          grille.grid = (grille.grid || []).map(renameCell);
          mapDraftGrid(renameCell);
        }
      } else {
        grille.tours.push(tourObj);
      }
    } else {
      grille.tours.push(tourObj);
    }

    saveState();
    populateGrilleSelects();
    renderCatalogList();
    renderGridWeeksUI();
    rerenderVisibleMonths();
    showToast(`Tournée ${tourObj.code} enregistrée (à partir d'aujourd'hui)`);
  }

  document.getElementById('btnCatSave').addEventListener('click', () => {
    const newCode = (document.getElementById('catCode').value || '').trim().toUpperCase();
    if (!newCode) { showToast('Indique un code de tournée'); return; }

    const normalizedSteps = deepClone(catDraftSteps).map(s => {
      if (s.depTime) s.depTime = normalizeTime(s.depTime);
      if (s.arrTime) s.arrTime = normalizeTime(s.arrTime);
      if (s.time) s.time = normalizeTime(s.time);
      return s;
    });
    const cleanedSteps = sortStepsChronologically(normalizedSteps, catPsTime.value, catOvernight.checked);

    if (editingCatMode === 'fac') {
      const facObj = {
        id: 'fac_' + newCode,
        code: newCode,
        psTime: normalizeTime(catPsTime.value),
        psPlace: document.getElementById('catPsPlace').value.trim().toUpperCase(),
        fsTime: normalizeTime(catFsTime.value),
        fsPlace: catFsPlace.value.trim().toUpperCase(),
        overnight: catOvernight.checked,
        steps: cleanedSteps
      };
      if (editingCatId && editingCatId !== newCode) {
        delete state.savedFacs[editingCatId];
      }
      state.savedFacs[newCode] = facObj;
      saveState();
      renderFacList();
      catalogTourModal.classList.remove('open');
      showToast(`Tournée FAC ${newCode} enregistrée`);
      return;
    }

    const grille = getGrilleById(getEditingGrilleId());
    if (!grille) return;
    if (!Array.isArray(grille.tours)) grille.tours = [];

    const tourObj = {
      id: editingCatId || ('t_' + newCode + '_' + Date.now()),
      code: newCode,
      psTime: normalizeTime(catPsTime.value),
      psPlace: document.getElementById('catPsPlace').value.trim().toUpperCase(),
      fsTime: normalizeTime(catFsTime.value),
      fsPlace: catFsPlace.value.trim().toUpperCase(),
      overnight: catOvernight.checked,
      validity: {
        useJQ: chkJQ.checked, jq: valJQ.value.trim(),
        useAP: chkAP.checked, ap: valAP.value.trim(),
        useSF: chkSF.checked, sf: valSF.value.trim(),
        useLE: chkLE.checked, le: valLE.value.trim(),
        useDuAu: !!(chkDUAU && chkDUAU.checked),
        duAuRanges: (chkDUAU && chkDUAU.checked)
          ? draftDuAuRanges.map(r => ({ du: (r.du || '').trim(), au: (r.au || '').trim() })).filter(r => r.du || r.au)
          : []
      },
      steps: cleanedSteps
    };

    const newSig = getValiditySignature(tourObj.validity);
    const conflicting = grille.tours.find(x => x.id !== editingCatId && x.code === newCode && getValiditySignature(x.validity) === newSig);
    if (conflicting) {
      openValidityConflictModal(grille, [conflicting, tourObj], { tourObj });
      return;
    }

    commitCatalogTourUpdate(grille, editingCatId, tourObj, false);
    catalogTourModal.classList.remove('open');
  });

  document.getElementById('btnCatDelete').addEventListener('click', () => {
    if (!editingCatId) return;
    if (editingCatMode === 'fac') {
      if (confirm(`Supprimer la tournée FAC "${editingCatId}" ?`)) {
        delete state.savedFacs[editingCatId];
        saveState();
        renderFacList();
        catalogTourModal.classList.remove('open');
        showToast(`Tournée FAC ${editingCatId} supprimée`);
      }
      return;
    }
    const grille = getGrilleById(getEditingGrilleId());
    if (!grille) return;
    const t = grille.tours.find(x => x.id === editingCatId);
    if (!t) return;
    if (confirm(`Supprimer ${t.code} de la grille ${grille.name} ?`)) {
      grille.tours = grille.tours.filter(x => x.id !== editingCatId);
      saveState();
      populateGrilleSelects();
      renderCatalogList();
      renderGridWeeksUI();
      rerenderVisibleMonths();
      catalogTourModal.classList.remove('open');
      showToast(`Tournée ${t.code} supprimée`);
    }
  });


  renderCatalogListImpl = renderCatalogList;
  renderFacListImpl = renderFacList;
  openCatalogTourModalImpl = openCatalogTourModal;
  getCatDraftStepsImpl = () => catDraftSteps;
}
