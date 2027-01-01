import { fromKey } from './utils.js';
import { normalizeLegacySteps, state, saveState } from './storage.js';
import {
  getDayData,
  getEffectiveTrainKm,
  getRouteNoViaBsKm,
  getViaBsForRoute,
  formatKmVal,
  isRouteMarkedNoViaBs,
  isViaBsHideNoRouteEnabled,
  makeViaBsRouteKey,
  normalizeStationCode,
  parseOptionalKm,
  setRouteNoViaBs,
  setRouteNoViaBsKm,
  ensureViaBsList,
  ensureViaBsNoRouteList
} from './roulement.js';

let viabsApi;

export function openViaBsPickerModal(...args) {
  return viabsApi.openViaBsPickerModal(...args);
}

export function renderViaBsTabList(...args) {
  return viabsApi.renderViaBsTabList(...args);
}

export function exportViaBsJson(...args) {
  return viabsApi.exportViaBsJson(...args);
}

export function importSharedViaBsPayload(...args) {
  return viabsApi.importSharedViaBsPayload(...args);
}

export function initViabsModule(deps) {
  const {
    showToast,
    bindUppercasePlaceInput,
    refreshPlaceDatalists,
    refreshDateAndNext,
    refreshRhSummaryIfOpen,
    escapeAttr,
    downloadJsonFile,
    TODAY_KEY
  } = deps;

  // =========================================================================
  // 20. GESTION DES VIA BS (ITINÉRAIRES BIDIRECTIONNELS, TRI PAR USAGE, PARTAGE)
  // =========================================================================
  const viaBsPickerModal = document.getElementById('viaBsPickerModal');
  const viaBsPickerTitle = document.getElementById('viaBsPickerTitle');
  const viaBsPickerBody = document.getElementById('viaBsPickerBody');
  const viaBsEditModal = document.getElementById('viaBsEditModal');
  const viaBsEditTitle = document.getElementById('viaBsEditTitle');
  const viaBsInOrig = document.getElementById('viaBsInOrig');
  const viaBsInDest = document.getElementById('viaBsInDest');
  const viaBsInStep = document.getElementById('viaBsInStep');
  const viaBsStepsList = document.getElementById('viaBsStepsList');
  const viaBsInLabel = document.getElementById('viaBsInLabel');
  const viaBsListContainer = document.getElementById('viaBsListContainer');
  const viaBsSearchInput = document.getElementById('viaBsSearchInput');

  let activeViaBsPickerCtx = null;
  let activeViaBsEditCtx = null;
  let draftViaBsSteps = [];

  bindUppercasePlaceInput(viaBsInOrig);
  bindUppercasePlaceInput(viaBsInDest);
  bindUppercasePlaceInput(viaBsInStep);
  bindUppercasePlaceInput(viaBsInLabel);

  function updateViaBsTriggerBtnDisplay(btn, viaBsLabel, kmVal) {
    if (!btn) return;
    const lbl = String(viaBsLabel || '').trim();
    const kmTxt = kmVal !== null && kmVal !== undefined ? formatKmVal(kmVal) : '';
    btn.style.display = '';
    if (lbl && kmTxt) {
      btn.textContent = `(${lbl} · ${kmTxt})`;
      btn.classList.add('has-value');
    } else if (lbl) {
      btn.textContent = `(${lbl})`;
      btn.classList.add('has-value');
    } else if (kmTxt) {
      btn.textContent = `(${kmTxt})`;
      btn.classList.add('has-value');
    } else {
      btn.textContent = '(via bs)';
      btn.classList.remove('has-value');
    }
  }

  function saveViaBsOnDayTrain(detailCtx, tourObj, stepObj, stepIdx, viaBsLabel, kmVal) {
    stepObj.viaBs = viaBsLabel || '';
    const hasKmArg = arguments.length >= 6;
    const parsedKm = hasKmArg ? parseOptionalKm(kmVal) : undefined;
    if (hasKmArg) {
      if (parsedKm !== null) stepObj.km = parsedKm;
      else delete stepObj.km;
    }
    if (!detailCtx || !detailCtx.key) return;
    const dayClone = JSON.parse(JSON.stringify(getDayData(fromKey(detailCtx.key))));
    if (dayClone && dayClone.kind === 'TOURS' && Array.isArray(dayClone.tours)) {
      let targetT = dayClone.tours[detailCtx.tourIdx];
      if (!targetT || (tourObj.code && targetT.code !== tourObj.code)) {
        targetT = dayClone.tours.find(x => x && x.code === tourObj.code && x.psTime === tourObj.psTime)
          || dayClone.tours.find(x => x && x.code === tourObj.code)
          || dayClone.tours[0];
      }
      if (targetT) {
        targetT.steps = normalizeLegacySteps(targetT.steps);
        let targetSt = targetT.steps[stepIdx];
        if (!targetSt || targetSt.type !== 'TRAIN') {
          targetSt = targetT.steps.find(s => s && s.type === 'TRAIN' && (s.num || '') === (stepObj.num || ''));
        }
        if (targetSt) {
          targetSt.viaBs = viaBsLabel || '';
          if (hasKmArg) {
            if (parsedKm !== null) targetSt.km = parsedKm;
            else delete targetSt.km;
          }
        }
        state.overrides[detailCtx.key] = dayClone;
        saveState();
        refreshDateAndNext(detailCtx.key);
        if (typeof refreshRhSummaryIfOpen === 'function') refreshRhSummaryIfOpen();
      }
    }
  }

  function renderDraftViaBsSteps() {
    if (!viaBsStepsList) return;
    viaBsStepsList.innerHTML = '';
    if (!draftViaBsSteps.length) {
      viaBsStepsList.innerHTML = '<div style="font-size:12px; color:#64748b;">Aucun via ajouté pour le moment.</div>';
      return;
    }
    draftViaBsSteps.forEach((v, idx) => {
      const row = document.createElement('div');
      row.className = 'viabs-step-chip';

      const lbl = document.createElement('span');
      lbl.textContent = `${idx + 1}. ${v}`;

      const ctrls = document.createElement('div');
      ctrls.style.display = 'flex';
      ctrls.style.gap = '4px';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'btn btn-secondary btn-sm';
      upBtn.textContent = '↑';
      upBtn.disabled = idx === 0;
      upBtn.onclick = () => {
        [draftViaBsSteps[idx - 1], draftViaBsSteps[idx]] = [draftViaBsSteps[idx], draftViaBsSteps[idx - 1]];
        renderDraftViaBsSteps();
      };

      const dnBtn = document.createElement('button');
      dnBtn.type = 'button';
      dnBtn.className = 'btn btn-secondary btn-sm';
      dnBtn.textContent = '↓';
      dnBtn.disabled = idx === draftViaBsSteps.length - 1;
      dnBtn.onclick = () => {
        [draftViaBsSteps[idx + 1], draftViaBsSteps[idx]] = [draftViaBsSteps[idx], draftViaBsSteps[idx + 1]];
        renderDraftViaBsSteps();
      };

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger btn-sm';
      delBtn.textContent = '✕';
      delBtn.onclick = () => {
        draftViaBsSteps.splice(idx, 1);
        renderDraftViaBsSteps();
      };

      ctrls.append(upBtn, dnBtn, delBtn);
      row.append(lbl, ctrls);
      viaBsStepsList.appendChild(row);
    });
  }

  function addDraftViaStepFromInput() {
    if (!viaBsInStep) return;
    const val = (viaBsInStep.value || '').trim().toUpperCase();
    if (!val) return;
    draftViaBsSteps.push(val);
    viaBsInStep.value = '';
    renderDraftViaBsSteps();
    viaBsInStep.focus();
  }

  const btnViaBsAddStep = document.getElementById('btnViaBsAddStep');
  if (btnViaBsAddStep) btnViaBsAddStep.addEventListener('click', addDraftViaStepFromInput);
  if (viaBsInStep) {
    viaBsInStep.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addDraftViaStepFromInput();
      }
    });
  }

  function openViaBsEditModal(opts) {
    activeViaBsEditCtx = opts || {};
    const existing = opts && opts.editId ? ensureViaBsList().find(x => x && x.id === opts.editId) : null;

    if (viaBsEditTitle) {
      if (existing) viaBsEditTitle.textContent = `Modifier Via bs (${existing.label})`;
      else if (opts && opts.fromTrain) viaBsEditTitle.textContent = `Nouveau Via bs (${opts.orig} ↔ ${opts.dest})`;
      else viaBsEditTitle.textContent = 'Nouveau Via bs';
    }

    if (viaBsInOrig) {
      viaBsInOrig.value = existing ? existing.orig : (opts && opts.orig ? opts.orig : '');
      viaBsInOrig.readOnly = !!(opts && opts.fromTrain);
    }
    if (viaBsInDest) {
      viaBsInDest.value = existing ? existing.dest : (opts && opts.dest ? opts.dest : '');
      viaBsInDest.readOnly = !!(opts && opts.fromTrain);
    }
    if (viaBsInStep) viaBsInStep.value = '';
    if (viaBsInLabel) viaBsInLabel.value = existing ? (existing.label || '') : '';
    const viaBsInKm = document.getElementById('viaBsInKm');
    if (viaBsInKm) {
      const exKm = existing ? parseOptionalKm(existing.km) : null;
      viaBsInKm.value = exKm !== null ? String(exKm) : '';
    }

    draftViaBsSteps = existing && Array.isArray(existing.vias) ? [...existing.vias] : [];
    renderDraftViaBsSteps();
    refreshPlaceDatalists();

    const saveBtn = document.getElementById('btnViaBsEditSave');
    if (saveBtn) {
      saveBtn.textContent = (opts && opts.fromTrain) ? 'Enregistrer et appliquer' : 'Enregistrer';
    }
    if (viaBsEditModal) viaBsEditModal.classList.add('open');
  }

  function openViaBsPickerModal(detailCtx, tourObj, stepObj, stepIdx, triggerBtn) {
    const orig = normalizeStationCode(stepObj.orig);
    const dest = normalizeStationCode(stepObj.dest);
    if (!orig || !dest) {
      showToast("Renseigne d'abord l'origine et la destination du train");
      return;
    }

    activeViaBsPickerCtx = { detailCtx, tourObj, stepObj, stepIdx, triggerBtn, orig, dest };
    if (viaBsPickerTitle) viaBsPickerTitle.textContent = `Via bs — Axe ${orig} ↔ ${dest}`;
    if (!viaBsPickerBody) return;
    viaBsPickerBody.innerHTML = '';

    const matches = getViaBsForRoute(orig, dest);
    if (matches.length) {
      const listWrap = document.createElement('div');
      listWrap.style.display = 'flex';
      listWrap.style.flexDirection = 'column';
      listWrap.style.gap = '7px';

      matches.forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'train-pick-btn';
        btn.style.flexDirection = 'column';
        btn.style.alignItems = 'flex-start';
        btn.style.gap = '3px';
        const chainTxt = Array.isArray(item.vias) && item.vias.length ? item.vias.join(' → ') : 'Direct';
        const itemKm = parseOptionalKm(item.km);
        const kmBadge = itemKm !== null ? ` • ${formatKmVal(itemKm)}` : '';
        const isCur = String(stepObj.viaBs || '').trim() === String((item.label || '').toUpperCase()).trim();
        btn.innerHTML = `<div style="display:flex; width:100%; justify-content:space-between; align-items:center; gap:8px;"><span><strong>${escapeAttr(item.label)}</strong>${isCur ? ' ✓' : ''}${kmBadge ? `<span class="viabs-usage-badge" style="margin-left:5px;">${escapeAttr(formatKmVal(itemKm))}</span>` : ''}</span><span class="viabs-usage-badge">${Number(item.usageCount) || 0}×</span></div><div class="train-pick-sub">Via : ${escapeAttr(chainTxt)}</div>`;
        btn.addEventListener('click', () => {
          item.usageCount = (Number(item.usageCount) || 0) + 1;
          saveViaBsOnDayTrain(detailCtx, tourObj, stepObj, stepIdx, item.label, itemKm);
          updateViaBsTriggerBtnDisplay(triggerBtn, item.label, itemKm);
          renderViaBsTabList();
          if (viaBsPickerModal) viaBsPickerModal.classList.remove('open');
          showToast(`Via bs (${item.label}) appliqué${kmBadge}`);
        });
        listWrap.appendChild(btn);
      });
      viaBsPickerBody.appendChild(listWrap);
    } else {
      const emptyEl = document.createElement('div');
      emptyEl.style.fontSize = '12.5px';
      emptyEl.style.color = '#64748b';
      emptyEl.textContent = `Aucun Via bs enregistré pour l'axe ${orig} ↔ ${dest}.`;
      viaBsPickerBody.appendChild(emptyEl);
    }

    const createBtn = document.createElement('button');
    createBtn.type = 'button';
    createBtn.className = 'btn btn-primary';
    createBtn.style.width = '100%';
    createBtn.textContent = `+ Créer un nouveau Via bs (${orig} ↔ ${dest})`;
    createBtn.addEventListener('click', () => {
      if (viaBsPickerModal) viaBsPickerModal.classList.remove('open');
      openViaBsEditModal({ fromTrain: true, orig, dest, pickerCtx: activeViaBsPickerCtx });
    });
    viaBsPickerBody.appendChild(createBtn);

    const isMarkedNoVia = isRouteMarkedNoViaBs(orig, dest);
    const hideNoViaOpt = isViaBsHideNoRouteEnabled() && matches.length > 0 && !isMarkedNoVia;
    if (!hideNoViaOpt) {
      const noViaCard = document.createElement('div');
      noViaCard.className = 'rh-section-card';
      noViaCard.style.gap = '6px';

      const noViaKmSaved = getRouteNoViaBsKm(orig, dest);
      const curTrainKm = parseOptionalKm(stepObj.km);
      const kmRow = document.createElement('div');
      kmRow.style.display = 'flex';
      kmRow.style.alignItems = 'center';
      kmRow.style.gap = '6px';
      const kmInp = document.createElement('input');
      kmInp.type = 'number';
      kmInp.min = '0';
      kmInp.max = '9999';
      kmInp.step = '0.1';
      kmInp.inputMode = 'decimal';
      kmInp.placeholder = 'Distance (km) — facultatif';
      kmInp.style.flex = '1';
      kmInp.style.minWidth = '0';
      const prefillKm = curTrainKm !== null ? curTrainKm : noViaKmSaved;
      if (prefillKm !== null) kmInp.value = String(prefillKm);
      kmRow.appendChild(kmInp);

      const noViaBtn = document.createElement('button');
      noViaBtn.type = 'button';
      noViaBtn.className = 'btn btn-secondary btn-sm';
      noViaBtn.style.width = '100%';
      noViaBtn.textContent = isMarkedNoVia
        ? `💾 Enregistrer « Pas de via bs » / Distance (${orig} ↔ ${dest})`
        : `🚫 Pas de via bs pour ce parcours (${orig} ↔ ${dest})`;
      noViaBtn.addEventListener('click', () => {
        const chosenKm = parseOptionalKm(kmInp.value);
        setRouteNoViaBs(orig, dest, true);
        if (chosenKm !== null) setRouteNoViaBsKm(orig, dest, chosenKm);
        saveViaBsOnDayTrain(detailCtx, tourObj, stepObj, stepIdx, '', chosenKm);
        if (triggerBtn) {
          if (isViaBsHideNoRouteEnabled() && matches.length === 0 && chosenKm === null) {
            triggerBtn.style.display = 'none';
          } else {
            updateViaBsTriggerBtnDisplay(triggerBtn, '', chosenKm);
          }
        }
        renderViaBsTabList();
        if (viaBsPickerModal) viaBsPickerModal.classList.remove('open');
        showToast(`Pas de via bs enregistré${chosenKm !== null ? ' (' + formatKmVal(chosenKm) + ')' : ''}`);
      });

      noViaCard.append(kmRow, noViaBtn);

      if (isMarkedNoVia) {
        const unmarkBtn = document.createElement('button');
        unmarkBtn.type = 'button';
        unmarkBtn.className = 'btn btn-danger btn-sm';
        unmarkBtn.style.width = '100%';
        unmarkBtn.textContent = `↩ Retirer « Pas de via bs » (${orig} ↔ ${dest})`;
        unmarkBtn.addEventListener('click', () => {
          setRouteNoViaBs(orig, dest, false);
          saveState();
          renderViaBsTabList();
          if (viaBsPickerModal) viaBsPickerModal.classList.remove('open');
          showToast(`« Pas de via bs » retiré pour ${orig} ↔ ${dest}`);
        });
        noViaCard.appendChild(unmarkBtn);
      }

      viaBsPickerBody.appendChild(noViaCard);
    }

    // Permettre de modifier la distance (km) directement pour ce train (sans changer le Via bs)
    if (String(stepObj.viaBs || '').trim()) {
      const kmEditCard = document.createElement('div');
      kmEditCard.className = 'rh-section-card';
      kmEditCard.style.gap = '6px';
      const lblKm = document.createElement('div');
      lblKm.className = 'field-label';
      lblKm.textContent = 'Distance de ce train (km) — facultatif';
      const rowKm = document.createElement('div');
      rowKm.style.display = 'flex';
      rowKm.style.gap = '6px';
      const inpKm = document.createElement('input');
      inpKm.type = 'number';
      inpKm.min = '0';
      inpKm.max = '9999';
      inpKm.step = '0.1';
      inpKm.inputMode = 'decimal';
      inpKm.placeholder = 'Ex: 185';
      inpKm.style.flex = '1';
      inpKm.style.minWidth = '0';
      const effCurKm = getEffectiveTrainKm(stepObj);
      if (effCurKm !== null) inpKm.value = String(effCurKm);
      const saveKmBtn = document.createElement('button');
      saveKmBtn.type = 'button';
      saveKmBtn.className = 'btn btn-primary btn-sm';
      saveKmBtn.textContent = 'OK';
      saveKmBtn.addEventListener('click', () => {
        const newKm = parseOptionalKm(inpKm.value);
        const curLbl = String(stepObj.viaBs || '').trim();
        // Mémoriser aussi sur le Via bs correspondant s'il n'en avait pas encore
        const matchedItem = matches.find(m => String(m.label || '').trim().toUpperCase() === curLbl.toUpperCase());
        if (matchedItem && newKm !== null && parseOptionalKm(matchedItem.km) === null) {
          matchedItem.km = newKm;
        }
        saveViaBsOnDayTrain(detailCtx, tourObj, stepObj, stepIdx, curLbl, newKm);
        updateViaBsTriggerBtnDisplay(triggerBtn, curLbl, newKm);
        renderViaBsTabList();
        if (viaBsPickerModal) viaBsPickerModal.classList.remove('open');
        showToast(newKm !== null ? `Distance enregistrée (${formatKmVal(newKm)})` : 'Distance retirée');
      });
      rowKm.append(inpKm, saveKmBtn);
      kmEditCard.append(lblKm, rowKm);
      viaBsPickerBody.appendChild(kmEditCard);
    }

    if (String(stepObj.viaBs || '').trim()) {
      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'btn btn-danger btn-sm';
      clearBtn.style.width = '100%';
      clearBtn.textContent = '✕ Retirer le Via bs de ce train';
      clearBtn.addEventListener('click', () => {
        saveViaBsOnDayTrain(detailCtx, tourObj, stepObj, stepIdx, '', null);
        updateViaBsTriggerBtnDisplay(triggerBtn, '', null);
        if (viaBsPickerModal) viaBsPickerModal.classList.remove('open');
        showToast('Via bs retiré');
      });
      viaBsPickerBody.appendChild(clearBtn);
    }

    if (viaBsPickerModal) viaBsPickerModal.classList.add('open');
  }

  const btnViaBsEditSave = document.getElementById('btnViaBsEditSave');
  if (btnViaBsEditSave) {
    btnViaBsEditSave.addEventListener('click', () => {
      if (viaBsInStep && viaBsInStep.value.trim()) {
        draftViaBsSteps.push(viaBsInStep.value.trim().toUpperCase());
        viaBsInStep.value = '';
      }

      const orig = normalizeStationCode(viaBsInOrig ? viaBsInOrig.value : '');
      const dest = normalizeStationCode(viaBsInDest ? viaBsInDest.value : '');
      const label = (viaBsInLabel ? viaBsInLabel.value : '').trim().toUpperCase();
      const viaBsInKmEl = document.getElementById('viaBsInKm');
      const kmVal = parseOptionalKm(viaBsInKmEl ? viaBsInKmEl.value : '');

      if (!orig || !dest) {
        showToast("Renseigne l'origine et la destination");
        return;
      }
      if (!label) {
        showToast('Renseigne le libellé du Via bs final');
        return;
      }

      const list = ensureViaBsList();
      const routeKey = makeViaBsRouteKey(orig, dest);
      setRouteNoViaBs(orig, dest, false);
      const editId = activeViaBsEditCtx && activeViaBsEditCtx.editId;
      let savedItem = null;

      if (editId) {
        const existing = list.find(x => x && x.id === editId);
        if (existing) {
          existing.orig = orig;
          existing.dest = dest;
          existing.routeKey = routeKey;
          existing.vias = [...draftViaBsSteps];
          existing.label = label;
          if (kmVal !== null) existing.km = kmVal;
          else delete existing.km;
          savedItem = existing;
        }
      }

      if (!savedItem) {
        savedItem = {
          id: 'vbs_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
          orig,
          dest,
          routeKey,
          vias: [...draftViaBsSteps],
          label,
          km: kmVal,
          usageCount: (activeViaBsEditCtx && activeViaBsEditCtx.fromTrain) ? 1 : 0
        };
        list.push(savedItem);
      }

      if (activeViaBsEditCtx && activeViaBsEditCtx.fromTrain && activeViaBsEditCtx.pickerCtx) {
        const p = activeViaBsEditCtx.pickerCtx;
        saveViaBsOnDayTrain(p.detailCtx, p.tourObj, p.stepObj, p.stepIdx, savedItem.label, parseOptionalKm(savedItem.km));
        updateViaBsTriggerBtnDisplay(p.triggerBtn, savedItem.label, parseOptionalKm(savedItem.km));
      } else {
        saveState();
      }

      renderViaBsTabList();
      if (viaBsEditModal) viaBsEditModal.classList.remove('open');
      showToast((activeViaBsEditCtx && activeViaBsEditCtx.fromTrain) ? `Via bs (${savedItem.label}) enregistré et appliqué` : `Via bs (${savedItem.label}) enregistré`);
    });
  }

  function renderViaBsTabList() {
    if (!viaBsListContainer) return;
    const chkHideNoRoute = document.getElementById('chkViaBsHideNoRoute');
    if (chkHideNoRoute) chkHideNoRoute.checked = isViaBsHideNoRouteEnabled();

    const q = (viaBsSearchInput ? viaBsSearchInput.value : '').trim().toUpperCase();
    const list = ensureViaBsList();
    const noRoutes = ensureViaBsNoRouteList().filter(rk => {
      if (!rk || !rk.includes('__')) return false;
      if (!q) return true;
      return rk.replace('__', ' ').toUpperCase().includes(q);
    });
    viaBsListContainer.innerHTML = '';

    const filtered = list.filter(item => {
      if (!item) return false;
      if (!q) return true;
      const hay = `${item.orig || ''} ${item.dest || ''} ${(item.label || '').toUpperCase()} ${(item.vias || []).join(' ')}`.toUpperCase();
      return hay.includes(q);
    });

    if (!filtered.length && !noRoutes.length) {
      viaBsListContainer.innerHTML = '<div style="font-size:13px; color:#6b7280; text-align:center; padding:14px;">Aucun Via bs enregistré. Clique sur <strong>+ Nouveau</strong> ou sur <strong>(via bs)</strong> depuis un train.</div>';
      return;
    }

    const groupsMap = new Map();
    filtered.forEach(item => {
      const rk = makeViaBsRouteKey(item.orig, item.dest);
      if (!groupsMap.has(rk)) {
        const [a, b] = rk.split('__');
        groupsMap.set(rk, {
          routeKey: rk,
          title: `${a} ↔ ${b}`,
          totalUsage: 0,
          items: []
        });
      }
      const g = groupsMap.get(rk);
      g.totalUsage += (Number(item.usageCount) || 0);
      g.items.push(item);
    });

    const sortedGroups = Array.from(groupsMap.values()).sort((a, b) => {
      if (b.totalUsage !== a.totalUsage) return b.totalUsage - a.totalUsage;
      return a.title.localeCompare(b.title, 'fr');
    });

    sortedGroups.forEach(g => {
      g.items.sort((a, b) => (Number(b.usageCount) || 0) - (Number(a.usageCount) || 0) || String(a.label || '').localeCompare(String(b.label || ''), 'fr'));

      const card = document.createElement('div');
      card.className = 'viabs-group-card';

      const hdr = document.createElement('div');
      hdr.className = 'viabs-group-hdr';
      hdr.innerHTML = `<span>🚆 ${escapeAttr(g.title)}</span><span class="viabs-usage-badge">${g.totalUsage} utilisation${g.totalUsage > 1 ? 's' : ''}</span>`;
      card.appendChild(hdr);

      g.items.forEach(item => {
        const row = document.createElement('div');
        row.className = 'viabs-item-row';

        const info = document.createElement('div');
        info.className = 'viabs-item-info';
        const chainTxt = Array.isArray(item.vias) && item.vias.length ? item.vias.join(' → ') : 'Direct';
        const itemKmTxt = formatKmVal(item.km);
        info.innerHTML = `
          <div class="viabs-item-label">${escapeAttr(item.label)} <span class="viabs-usage-badge">${Number(item.usageCount) || 0}×</span>${itemKmTxt ? ` <span class="viabs-usage-badge">${escapeAttr(itemKmTxt)}</span>` : ''}</div>
          <div class="viabs-item-chain">Via : ${escapeAttr(chainTxt)}</div>
        `;

        const acts = document.createElement('div');
        acts.style.display = 'flex';
        acts.style.gap = '4px';
        acts.style.flexShrink = '0';

        const edBtn = document.createElement('button');
        edBtn.type = 'button';
        edBtn.className = 'btn btn-secondary btn-sm';
        edBtn.textContent = '✏️';
        edBtn.title = 'Modifier';
        edBtn.onclick = () => openViaBsEditModal({ editId: item.id });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-danger btn-sm';
        delBtn.textContent = '🗑️';
        delBtn.title = 'Supprimer';
        delBtn.onclick = () => {
          if (confirm(`Supprimer le Via bs "${item.label}" (${g.title}) ?`)) {
            state.viaBs = ensureViaBsList().filter(x => x && x.id !== item.id);
            saveState();
            renderViaBsTabList();
            showToast(`Via bs "${item.label}" supprimé`);
          }
        };

        acts.append(edBtn, delBtn);
        row.append(info, acts);
        card.appendChild(row);
      });

      viaBsListContainer.appendChild(card);
    });

    if (noRoutes.length) {
      const nrCard = document.createElement('div');
      nrCard.className = 'viabs-group-card';
      const nrHdr = document.createElement('div');
      nrHdr.className = 'viabs-group-hdr';
      nrHdr.innerHTML = `<span>🚫 Parcours marqués « Pas de via bs »</span><span class="viabs-usage-badge">${noRoutes.length}</span>`;
      nrCard.appendChild(nrHdr);

      noRoutes.slice().sort().forEach(rk => {
        const [a, b] = rk.split('__');
        const wrap = document.createElement('div');
        wrap.style.display = 'flex';
        wrap.style.flexDirection = 'column';
        wrap.style.gap = '6px';

        const row = document.createElement('div');
        row.className = 'viabs-item-row';
        const info = document.createElement('div');
        info.className = 'viabs-item-info';
        const curNrKm = getRouteNoViaBsKm(a, b);
        const nrKmTxt = formatKmVal(curNrKm);
        info.innerHTML = `<div class="viabs-item-label" style="color:inherit;">${escapeAttr(a)} ↔ ${escapeAttr(b)}${nrKmTxt ? ` <span class="viabs-usage-badge">${escapeAttr(nrKmTxt)}</span>` : ''}</div><div class="viabs-item-chain">Non exporté lors du partage Via bs</div>`;

        const acts = document.createElement('div');
        acts.style.display = 'flex';
        acts.style.gap = '4px';
        acts.style.flexShrink = '0';

        const kmBtn = document.createElement('button');
        kmBtn.type = 'button';
        kmBtn.className = 'btn btn-secondary btn-sm';
        kmBtn.textContent = '✏️ km';
        kmBtn.title = 'Ajouter ou modifier la distance (km)';

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-danger btn-sm';
        delBtn.textContent = '✕';
        delBtn.title = 'Retirer « Pas de via bs »';
        delBtn.addEventListener('click', () => {
          setRouteNoViaBs(a, b, false);
          saveState();
          renderViaBsTabList();
          if (typeof refreshRhSummaryIfOpen === 'function') refreshRhSummaryIfOpen();
          showToast(`« Pas de via bs » retiré pour ${a} ↔ ${b}`);
        });

        const kmEditBar = document.createElement('div');
        kmEditBar.style.display = 'none';
        kmEditBar.style.gap = '6px';
        kmEditBar.style.alignItems = 'center';
        kmEditBar.style.padding = '0 2px';

        const kmInp = document.createElement('input');
        kmInp.type = 'number';
        kmInp.min = '0';
        kmInp.max = '9999';
        kmInp.step = '0.1';
        kmInp.inputMode = 'decimal';
        kmInp.placeholder = 'Distance (km) — vide pour effacer';
        kmInp.style.flex = '1';
        kmInp.style.minWidth = '0';
        if (curNrKm !== null) kmInp.value = String(curNrKm);

        const saveKmBtn = document.createElement('button');
        saveKmBtn.type = 'button';
        saveKmBtn.className = 'btn btn-primary btn-sm';
        saveKmBtn.textContent = 'OK';

        const cancelKmBtn = document.createElement('button');
        cancelKmBtn.type = 'button';
        cancelKmBtn.className = 'btn btn-secondary btn-sm';
        cancelKmBtn.textContent = '✕';

        const commitNrKm = () => {
          const parsed = parseOptionalKm(kmInp.value);
          setRouteNoViaBsKm(a, b, parsed);
          saveState();
          renderViaBsTabList();
          if (typeof refreshRhSummaryIfOpen === 'function') refreshRhSummaryIfOpen();
          showToast(parsed !== null ? `Distance enregistrée : ${a} ↔ ${b} (${formatKmVal(parsed)})` : `Distance effacée pour ${a} ↔ ${b}`);
        };

        saveKmBtn.addEventListener('click', commitNrKm);
        kmInp.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') { ev.preventDefault(); commitNrKm(); }
        });
        cancelKmBtn.addEventListener('click', () => {
          kmEditBar.style.display = 'none';
        });
        kmBtn.addEventListener('click', () => {
          const opening = kmEditBar.style.display === 'none';
          kmEditBar.style.display = opening ? 'flex' : 'none';
          if (opening) {
            kmInp.value = curNrKm !== null ? String(curNrKm) : '';
            kmInp.focus();
          }
        });

        kmEditBar.append(kmInp, saveKmBtn, cancelKmBtn);
        acts.append(kmBtn, delBtn);
        row.append(info, acts);
        wrap.append(row, kmEditBar);
        nrCard.appendChild(wrap);
      });
      viaBsListContainer.appendChild(nrCard);
    }
  }

  const chkViaBsHideNoRouteEl = document.getElementById('chkViaBsHideNoRoute');
  if (chkViaBsHideNoRouteEl) {
    chkViaBsHideNoRouteEl.addEventListener('change', () => {
      state.viaBsHideNoRoute = !!chkViaBsHideNoRouteEl.checked;
      saveState();
      renderViaBsTabList();
      showToast(state.viaBsHideNoRoute ? 'Options « Pas de via bs » masquées' : 'Toutes les options Via bs affichées');
    });
  }

  if (viaBsSearchInput) viaBsSearchInput.addEventListener('input', renderViaBsTabList);
  const btnNewViaBs = document.getElementById('btnNewViaBs');
  if (btnNewViaBs) btnNewViaBs.addEventListener('click', () => openViaBsEditModal({}));

  function exportViaBsJson() {
    const list = ensureViaBsList();
    if (!list.length) {
      showToast('Aucun Via bs à exporter');
      return;
    }
    const payload = {
      type: 'agenda_viabs_share',
      version: 1,
      exportedAt: TODAY_KEY,
      viaBs: list.map(it => ({
        orig: normalizeStationCode(it.orig),
        dest: normalizeStationCode(it.dest),
        vias: Array.isArray(it.vias) ? it.vias.map(v => String(v || '').trim().toUpperCase()).filter(Boolean) : [],
        label: String((it.label || '').toUpperCase()).trim(),
        km: parseOptionalKm(it.km)
      }))
    };
    const fileName = `sauvegarde-via-bs-itineraires-${TODAY_KEY}.json`;
    downloadJsonFile(payload, fileName);
    showToast(`${payload.viaBs.length} Via bs exporté(s)`);
  }

  const btnExportViaBs = document.getElementById('btnExportViaBs');
  if (btnExportViaBs) {
    btnExportViaBs.addEventListener('click', exportViaBsJson);
  }

  function importSharedViaBsPayload(parsed) {
    if (!parsed || !Array.isArray(parsed.viaBs)) {
      showToast('Fichier Via bs invalide');
      return;
    }
    const list = ensureViaBsList();
    const makeSig = (orig, dest, vias, label) => {
      const rk = makeViaBsRouteKey(orig, dest);
      const vStr = (Array.isArray(vias) ? vias : []).map(x => String(x || '').trim().toUpperCase()).filter(Boolean).join('|');
      return `${rk}::${vStr}::${String(label || '').trim().toUpperCase()}`;
    };
    const existingSigs = new Set(list.map(it => makeSig(it.orig, it.dest, it.vias, it.label)));
    let added = 0;
    parsed.viaBs.forEach((raw, idx) => {
      if (!raw) return;
      const orig = normalizeStationCode(raw.orig);
      const dest = normalizeStationCode(raw.dest);
      const label = String(raw.label || '').trim();
      const vias = Array.isArray(raw.vias) ? raw.vias.map(x => String(x || '').trim().toUpperCase()).filter(Boolean) : [];
      if (!orig || !dest || !label) return;
      const sig = makeSig(orig, dest, vias, label);
      if (existingSigs.has(sig)) return;
      existingSigs.add(sig);
      setRouteNoViaBs(orig, dest, false);
      list.push({
        id: 'vbs_' + Date.now() + '_' + idx + '_' + Math.floor(Math.random() * 1000),
        orig,
        dest,
        routeKey: makeViaBsRouteKey(orig, dest),
        vias,
        label,
        km: parseOptionalKm(raw.km),
        usageCount: 0
      });
      added++;
    });
    saveState();
    renderViaBsTabList();
    showToast(added ? `${added} Via bs importé(s)` : 'Tous ces Via bs étaient déjà présents');
  }

  const importViaBsFile = document.getElementById('importViaBsFile');
  if (importViaBsFile) {
    importViaBsFile.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          importSharedViaBsPayload(parsed);
        } catch (err) {
          showToast('Fichier JSON invalide');
        }
      };
      reader.readAsText(file);
      importViaBsFile.value = '';
    });
  }

  viabsApi = {
    openViaBsPickerModal,
    renderViaBsTabList,
    exportViaBsJson,
    importSharedViaBsPayload
  };
}
