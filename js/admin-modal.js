import {
  addDays,
  deepClone,
  formatDateFR,
  formatDateShortFR,
  formatH,
  fromKey,
  isRHRPlace,
  normalizeTime,
  resolveTourInGrille,
  summarizeValidity,
  timeToMinutes,
  toKey
} from './utils.js';
import {
  getGrilleById,
  isFeatureEnabled,
  normalizeDayData,
  normalizeLegacySteps,
  saveState,
  state
} from './storage.js';
import {
  getActiveAnchorForKey,
  getCycleEntry,
  getDayData
} from './roulement.js';
import {
  getEditingGrilleId,
  populateGrilleSelects,
  renderGridWeeksUI
} from './grilles.js';
import {
  openCatalogTourModal,
  renderCatalogList,
  renderFacList
} from './catalog.js';
import {
  getDayNotesList,
  hideAdminSavedNotes,
  renderAdminSavedNotes,
  setDayNotesList
} from './notes.js';
import {
  escapeAttr,
  openEditModal
} from './day-editor.js';
import {
  computeAhInfo,
  computeCarryCounterInfo,
  computeCetInfo,
  computeJfcInfo,
  computeRgEstimate,
  computeRgOfficialInfo,
  computeRfInfo,
  computeRpInfo,
  getHolidayByDateKey,
  holidayCodeToRfCode,
  isRfStatusCode
} from './rh-calc.js';

let getCurrentAdminKeyImpl = () => null;
let getAdminModalElImpl = () => document.getElementById('adminModal');
let getAdminModalLockUntilImpl = () => 0;
let getCurrentDayDetailKeyImpl = () => null;
let getCurrentDayDetailTourImpl = () => null;
let getCurrentDayDetailTemplateCtxImpl = () => null;
let isDayModifiedFromCycleImpl = () => false;
let openDayDetailModalImpl = () => {};
let openTemplateDetailModalImpl = () => {};
let savePrevDayStateImpl = () => {};
let openAdminModalImpl = () => {};
let applyStatusToAdminDayImpl = () => {};
let renderAdminRemoveRowImpl = () => {};
let refreshAdminBalancesImpl = () => {};
let isInitialized = false;

export function getCurrentAdminKey() { return getCurrentAdminKeyImpl(); }
export function getAdminModalEl() { return getAdminModalElImpl(); }
export function getAdminModalLockUntil() { return getAdminModalLockUntilImpl(); }
export function getCurrentDayDetailKey() { return getCurrentDayDetailKeyImpl(); }
export function getCurrentDayDetailTour() { return getCurrentDayDetailTourImpl(); }
export function getCurrentDayDetailTemplateCtx() { return getCurrentDayDetailTemplateCtxImpl(); }
export function isDayModifiedFromCycle(dateObj) { return isDayModifiedFromCycleImpl(dateObj); }
export function openDayDetailModal(dateObj, tourObj) { return openDayDetailModalImpl(dateObj, tourObj); }
export function openTemplateDetailModal(kind, itemRef) { return openTemplateDetailModalImpl(kind, itemRef); }
export function savePrevDayState(dateKey) { return savePrevDayStateImpl(dateKey); }
export function openAdminModal(key) { return openAdminModalImpl(key); }
export function applyStatusToAdminDay(dateKey, statusCode, customToast) { return applyStatusToAdminDayImpl(dateKey, statusCode, customToast); }
export function renderAdminRemoveRow(key) { return renderAdminRemoveRowImpl(key); }
export function refreshAdminBalances(key) { return refreshAdminBalancesImpl(key); }

export function initAdminModalModule(deps = {}) {
  if (isInitialized) return;
  isInitialized = true;

  const {
    TODAY_KEY,
    showToast = () => {},
    refreshDateAndNext = () => {},
    rerenderVisibleMonths = () => {},
    renderTourBlockDOM = () => document.createElement('div'),
    getTourPsMins = () => 0,
    getTourFsMins = () => 0,
    getCurrentViewMode = () => 'month',
    getFocusDate = () => new Date(),
    setViewMode = () => {},
    applyFeatureFlags = () => {},
    recordLastDayAction = () => {},
    getLastDayAction = () => null,
    trainPickerModal = document.getElementById('trainPickerModal'),
    trainPickerModalTitle = document.getElementById('trainPickerModalTitle'),
    trainPickerModalBody = document.getElementById('trainPickerModalBody')
  } = deps;

  let currentAdminKey = null;
  const adminModal = document.getElementById('adminModal');
  const adminNoteText = document.getElementById('adminNoteText');
  

  const dayDetailModal = document.getElementById('dayDetailModal');
  const dayDetailBody = document.getElementById('dayDetailBody');
  const dayDetailTitle = document.getElementById('dayDetailModalTitle');
  let currentDayDetailKey = null;
  let currentDayDetailTour = null;
  let currentDayDetailTemplateCtx = null;

  function canonicalizeDayForCompare(d) {
    const nd = normalizeDayData(d);
    if (!nd || nd.kind === 'EMPTY') return JSON.stringify({ kind: 'EMPTY' });
    if (nd.kind === 'STATUS') return JSON.stringify({ kind: 'STATUS', code: String(nd.code || '') });
    if (nd.kind === 'TOURS') {
      const tours = (Array.isArray(nd.tours) ? nd.tours : []).filter(Boolean).map(t => ({
        code: String(t.code || '').trim().toUpperCase(),
        psTime: normalizeTime(t.psTime || ''),
        psPlace: String(t.psPlace || '').trim().toUpperCase(),
        fsTime: normalizeTime(t.fsTime || ''),
        fsPlace: String(t.fsPlace || '').trim().toUpperCase(),
        overnight: !!t.overnight,
        steps: normalizeLegacySteps(t.steps).map(s => ({
          type: s.type || '',
          num: String(s.num || '').trim(),
          orig: String(s.orig || '').trim().toUpperCase(),
          place: String(s.place || '').trim().toUpperCase(),
          depTime: normalizeTime(s.depTime || ''),
          dest: String(s.dest || '').trim().toUpperCase(),
          arrTime: normalizeTime(s.arrTime || ''),
          time: normalizeTime(s.time || ''),
          linkPos: String(s.linkPos || ''),
          linkNum: String(s.linkNum || ''),
          pcBefore: !!s.pcBefore,
          varAfter: !!s.varAfter
        }))
      }));
      return JSON.stringify({ kind: 'TOURS', tours });
    }
    return JSON.stringify(nd);
  }

  function isDayModifiedFromCycle(dateObj) {
    const key = toKey(dateObj);
    if (!state.overrides || !Object.prototype.hasOwnProperty.call(state.overrides, key)) return false;
    const cur = getDayData(dateObj);
    const orig = getCycleEntry(dateObj);
    return canonicalizeDayForCompare(cur) !== canonicalizeDayForCompare(orig);
  }

  const btnDayDetailRevert = document.getElementById('btnDayDetailRevert');
  if (btnDayDetailRevert) {
    btnDayDetailRevert.addEventListener('click', () => {
      if (!currentDayDetailKey) return;
      const key = currentDayDetailKey;
      if (state.overrides) delete state.overrides[key];
      saveState();
      refreshDateAndNext(key);
      if (dayDetailModal) dayDetailModal.classList.remove('open');
      showToast('Modification annulée (roulement rétabli)');
    });
  }

  function openDayDetailModal(dateObj, tourObj) {
    const key = toKey(dateObj);
    currentDayDetailKey = key;
    currentDayDetailTour = tourObj || null;
    currentDayDetailTemplateCtx = null;
    if (dayDetailTitle) dayDetailTitle.textContent = tourObj && tourObj.code ? `Tournée ${tourObj.code}` : 'Détail de la journée';
    if (dayDetailBody) {
      dayDetailBody.innerHTML = '';

      const psDateEl = document.createElement('div');
      psDateEl.className = 'detail-ps-date';
      psDateEl.textContent = formatDateFR(key);
      dayDetailBody.appendChild(psDateEl);

      let toursToShow = [];
      if (tourObj) {
        toursToShow = [tourObj];
      } else {
        const d = getDayData(dateObj);
        if (d && d.kind === 'TOURS' && Array.isArray(d.tours)) {
          toursToShow = d.tours.filter(Boolean);
        }
      }

      const dayAllTours = (() => {
        const d = getDayData(dateObj);
        return (d && d.kind === 'TOURS' && Array.isArray(d.tours)) ? d.tours.filter(Boolean) : [];
      })();
      toursToShow.forEach((t, idx) => {
        const realIdx = dayAllTours.findIndex(x => x && x.code === t.code && x.psTime === t.psTime);
        const tourIdx = realIdx >= 0 ? realIdx : idx;
        const blk = renderTourBlockDOM(t, null, { key, tourIdx });
        // Si la tournée est de nuit (overnight), afficher aussi la FS en bas du rectangle dans la fenêtre de détail
        if (t.overnight && (t.fsTime || t.fsPlace)) {
          const foot = document.createElement('div');
          foot.className = 'tour-foot-bold';
          foot.textContent = `${t.fsPlace || ''} ${formatH(t.fsTime)}`.replace(/\s+/g, ' ').trim();
          blk.appendChild(foot);
        }
        dayDetailBody.appendChild(blk);
      });

      if (isFeatureEnabled('pointage3132') && toursToShow.length > 0) {
        if (!state.evsFlags || typeof state.evsFlags !== 'object') state.evsFlags = {};
        const curFlags = state.evsFlags[key] || {};
        const flagsBar = document.createElement('div');
        flagsBar.className = 'evs-flags-bar';
        flagsBar.innerHTML = `
          <label><input type="checkbox" data-evs-flag="mj01" ${curFlags.mj01 ? 'checked' : ''}> <strong>MJ01</strong> — Modif. commande</label>
          <label><input type="checkbox" data-evs-flag="pu00" ${curFlags.pu00 ? 'checked' : ''}> <strong>PU00</strong> — Panier non utilisé</label>
        `;
        flagsBar.querySelectorAll('input[data-evs-flag]').forEach(chk => {
          chk.addEventListener('change', () => {
            if (!state.evsFlags || typeof state.evsFlags !== 'object') state.evsFlags = {};
            const obj = Object.assign({}, state.evsFlags[key] || {});
            obj[chk.dataset.evsFlag] = !!chk.checked;
            if (!obj.mj01 && !obj.pu00) delete state.evsFlags[key];
            else state.evsFlags[key] = obj;
            saveState();
            showToast(chk.checked
              ? (chk.dataset.evsFlag === 'mj01' ? 'MJ01 coché pour cette journée' : 'PU00 coché pour cette journée')
              : (chk.dataset.evsFlag === 'mj01' ? 'MJ01 retiré' : 'PU00 retiré'));
          });
        });
        dayDetailBody.appendChild(flagsBar);
      }
    }
    if (btnDayDetailRevert) {
      btnDayDetailRevert.style.display = isDayModifiedFromCycle(dateObj) ? 'inline-flex' : 'none';
    }
    if (dayDetailModal) dayDetailModal.classList.add('open');
  }

  function openTemplateDetailModal(kind, itemRef) {
    currentDayDetailKey = null;
    currentDayDetailTour = null;

    let t = null;
    let subtitle = '';
    if (kind === 'catalog') {
      t = itemRef;
      if (!t) return;
      const grille = getGrilleById(getEditingGrilleId());
      const vTxt = summarizeValidity(t.validity);
      subtitle = `${grille ? grille.name : 'Grille'}${vTxt ? ' • ' + vTxt : ''}`;
      currentDayDetailTemplateCtx = { mode: 'catalog', tourObj: t, grilleId: getEditingGrilleId() };
      if (dayDetailTitle) dayDetailTitle.textContent = `Tournée ${t.code || ''}`;
    } else {
      const facKey = itemRef;
      t = state.savedFacs && state.savedFacs[facKey];
      if (!t) return;
      subtitle = 'Tournée FAC sauvegardée';
      currentDayDetailTemplateCtx = { mode: 'fac', facKey, tourObj: t };
      if (dayDetailTitle) dayDetailTitle.textContent = `Tournée FAC ${facKey}`;
    }

    if (dayDetailBody) {
      dayDetailBody.innerHTML = '';

      const subEl = document.createElement('div');
      subEl.className = 'detail-ps-date';
      subEl.textContent = subtitle;
      dayDetailBody.appendChild(subEl);

      const blk = renderTourBlockDOM(t, null, currentDayDetailTemplateCtx);
      if (t.overnight && (t.fsTime || t.fsPlace)) {
        const foot = document.createElement('div');
        foot.className = 'tour-foot-bold';
        foot.textContent = `${t.fsPlace || ''} ${formatH(t.fsTime)}`.replace(/\s+/g, ' ').trim();
        blk.appendChild(foot);
      }
      dayDetailBody.appendChild(blk);
    }
    if (btnDayDetailRevert) btnDayDetailRevert.style.display = 'none';
    if (dayDetailModal) dayDetailModal.classList.add('open');
  }

  document.getElementById('btnDayDetailEdit').addEventListener('click', () => {
    if (currentDayDetailTemplateCtx) {
      const ctx = currentDayDetailTemplateCtx;
      dayDetailModal.classList.remove('open');
      if (ctx.mode === 'catalog' && ctx.tourObj) {
        openCatalogTourModal(ctx.tourObj.id, null, 'catalog');
      } else if (ctx.mode === 'fac' && ctx.facKey) {
        openCatalogTourModal(ctx.facKey, null, 'fac');
      }
      return;
    }
    if (!currentDayDetailKey) return;
    const key = currentDayDetailKey;
    const tourRef = currentDayDetailTour;
    dayDetailModal.classList.remove('open');
    openEditModal(key, 'edit', tourRef);
  });

  function recordDeletedRhrRef(dateKey, tourObj) {
    if (!tourObj || !dateKey) return;
    if (!Array.isArray(state.rhrDeletedRefs)) state.rhrDeletedRefs = [];
    const upsertRef = (ref) => {
      state.rhrDeletedRefs = state.rhrDeletedRefs.filter(r => !(r && r.kind === ref.kind && r.dateKey === ref.dateKey && r.place === ref.place));
      state.rhrDeletedRefs.push(ref);
      if (state.rhrDeletedRefs.length > 80) state.rhrDeletedRefs = state.rhrDeletedRefs.slice(-80);
    };
    const psM = getTourPsMins(tourObj);
    const fsM = getTourFsMins(tourObj, psM);
    if (isRHRPlace(tourObj.psPlace)) {
      upsertRef({
        kind: 'return',
        dateKey,
        mins: psM,
        place: String(tourObj.psPlace || '').trim().toUpperCase()
      });
    }
    if (isRHRPlace(tourObj.fsPlace)) {
      const endDateObj = (tourObj.overnight || fsM < psM) ? addDays(fromKey(dateKey), 1) : fromKey(dateKey);
      upsertRef({
        kind: 'outbound',
        dateKey: toKey(endDateObj),
        mins: fsM,
        place: String(tourObj.fsPlace || '').trim().toUpperCase()
      });
    }
  }

  document.getElementById('btnDayDetailDelete').addEventListener('click', () => {
    if (currentDayDetailTemplateCtx) {
      const ctx = currentDayDetailTemplateCtx;
      if (ctx.mode === 'catalog' && ctx.tourObj) {
        const grille = getGrilleById(ctx.grilleId || getEditingGrilleId());
        if (!grille) return;
        if (confirm(`Supprimer ${ctx.tourObj.code} de la grille ${grille.name} ?`)) {
          grille.tours = grille.tours.filter(x => x.id !== ctx.tourObj.id);
          saveState();
          populateGrilleSelects();
          renderCatalogList();
          renderGridWeeksUI();
          rerenderVisibleMonths();
          dayDetailModal.classList.remove('open');
          showToast(`Tournée ${ctx.tourObj.code} supprimée`);
        }
      } else if (ctx.mode === 'fac' && ctx.facKey) {
        if (confirm(`Supprimer la tournée FAC "${ctx.facKey}" ?`)) {
          delete state.savedFacs[ctx.facKey];
          saveState();
          renderFacList();
          dayDetailModal.classList.remove('open');
          showToast(`Tournée FAC ${ctx.facKey} supprimée`);
        }
      }
      return;
    }

    if (!currentDayDetailKey) return;
    const key = currentDayDetailKey;
    const fresh = JSON.parse(JSON.stringify(getDayData(fromKey(key))));
    const list = (fresh && fresh.kind === 'TOURS' && Array.isArray(fresh.tours)) ? fresh.tours.filter(Boolean) : [];
    let removedCode = '';
    if (list.length > 0) {
      let delIdx = -1;
      if (currentDayDetailTour) {
        delIdx = list.findIndex(x => x && x.code === currentDayDetailTour.code && x.psTime === currentDayDetailTour.psTime);
        if (delIdx < 0) delIdx = list.findIndex(x => x && x.code === currentDayDetailTour.code);
      }
      if (delIdx < 0) delIdx = 0;
      const removedTour = list[delIdx];
      if (removedTour) recordDeletedRhrRef(key, removedTour);
      removedCode = (removedTour && removedTour.code) ? removedTour.code : '';
      list.splice(delIdx, 1);
    }
    savePrevDayState(key);
    if (list.length > 0) {
      state.overrides[key] = { kind: 'TOURS', tours: list };
    } else {
      state.overrides[key] = { kind: 'EMPTY' };
    }
    saveState();
    refreshDateAndNext(key);
    dayDetailModal.classList.remove('open');
    showToast(removedCode ? `Tournée ${removedCode} supprimée` : 'Tournée supprimée');
  });

  function bindLongPressAction(el, onTrigger, delayMs = 420) {
    if (!el) return;
    let timer = null;
    let startX = 0, startY = 0, moved = false;
    const clear = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      el.classList.remove('is-pressing');
    };
    el.addEventListener('pointerdown', (e) => {
      if (Date.now() < adminModalLockUntil) return;
      if (e.button === 2) return;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      el.classList.add('is-pressing');
      timer = setTimeout(() => {
        el.classList.remove('is-pressing');
        timer = null;
        if (!moved) {
          if (navigator.vibrate) navigator.vibrate(25);
          onTrigger();
        }
      }, delayMs);
    });
    el.addEventListener('pointermove', (e) => {
      if (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10) {
        moved = true;
        clear();
      }
    });
    el.addEventListener('pointerup', clear);
    el.addEventListener('pointercancel', clear);
    el.addEventListener('pointerleave', clear);
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      clear();
      onTrigger();
    });
  }

  let adminModalLockUntil = 0;
  let adminModalLockTimer = null;

  // Protection anti-clic fantôme globale : à chaque ouverture/fermeture de fenêtre,
  // bloque les clics pendant 600 ms (avec suivi fiable par pointerId et sécurité anti-blocage).
  const uiActivePointerIds = new Set();
  let uiClickGuardUntil = 0;
  let uiWaitFingerLift = false;
  let uiWaitSafetyTimer = null;

  function triggerUiClickLatencyGuard(ms) {
    const dur = ms || 600;
    uiClickGuardUntil = Math.max(uiClickGuardUntil, Date.now() + dur);
    if (uiActivePointerIds.size > 0) {
      uiWaitFingerLift = true;
      if (uiWaitSafetyTimer) clearTimeout(uiWaitSafetyTimer);
      uiWaitSafetyTimer = setTimeout(() => {
        uiActivePointerIds.clear();
        uiWaitFingerLift = false;
        uiWaitSafetyTimer = null;
      }, 1200);
    }
  }

  document.addEventListener('pointerdown', (e) => {
    if (e && e.pointerId !== undefined) uiActivePointerIds.add(e.pointerId);
  }, true);

  const onUiPointerEnd = (e) => {
    if (e && e.pointerId !== undefined) uiActivePointerIds.delete(e.pointerId);
    else uiActivePointerIds.clear();
    if (uiActivePointerIds.size === 0 && uiWaitFingerLift) {
      uiWaitFingerLift = false;
      if (uiWaitSafetyTimer) { clearTimeout(uiWaitSafetyTimer); uiWaitSafetyTimer = null; }
      uiClickGuardUntil = Math.max(uiClickGuardUntil, Date.now() + 300);
    }
  };
  document.addEventListener('pointerup', onUiPointerEnd, true);
  document.addEventListener('pointercancel', onUiPointerEnd, true);
  window.addEventListener('blur', () => {
    uiActivePointerIds.clear();
    uiWaitFingerLift = false;
    if (uiWaitSafetyTimer) { clearTimeout(uiWaitSafetyTimer); uiWaitSafetyTimer = null; }
  });

  document.addEventListener('click', (e) => {
    if (uiWaitFingerLift || Date.now() < uiClickGuardUntil) {
      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    }
  }, true);

  // Observer toutes les fenêtres modales pour activer la latence automatiquement à l'ouverture et à la fermeture
  (function observeAllModalsForLatency() {
    if (typeof MutationObserver === 'undefined') return;
    const obs = new MutationObserver((muts) => {
      for (let i = 0; i < muts.length; i++) {
        const m = muts[i];
        if (m.type === 'attributes' && m.attributeName === 'class') {
          const wasOpen = /\bopen\b/.test(m.oldValue || '');
          const isOpen = m.target.classList.contains('open');
          if (wasOpen !== isOpen) {
            triggerUiClickLatencyGuard(isOpen ? 600 : 450);
          }
        }
      }
    });
    document.querySelectorAll('.modal-backdrop').forEach(el => {
      obs.observe(el, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    });
  })();

  function describeCycleEntryShort(entry) {
    const nd = normalizeDayData(entry);
    if (!nd || nd.kind === 'EMPTY') return 'Vide';
    if (nd.kind === 'STATUS') return nd.code || 'Statut';
    if (nd.kind === 'TOURS' && Array.isArray(nd.tours)) {
      const codes = nd.tours.filter(Boolean).map(t => t.code || 'Tournée');
      return codes.length ? codes.join(' + ') : 'Vide';
    }
    return 'Roulement';
  }

  function savePrevDayState(dateKey) {
    if (!dateKey) return;
    if (!state.prevDayStates || typeof state.prevDayStates !== 'object') state.prevDayStates = {};
    const hadOverride = !!(state.overrides && Object.prototype.hasOwnProperty.call(state.overrides, dateKey));
    const overrideVal = hadOverride ? deepClone(state.overrides[dateKey]) : null;
    const snapshot = deepClone(getDayData(fromKey(dateKey)));
    state.prevDayStates[dateKey] = { hadOverride, overrideVal, snapshot };
  }

  function getRestorableInfoForDay(key) {
    if (!key) return null;
    const dt = fromKey(key);
    const curCanon = canonicalizeDayForCompare(getDayData(dt));
    const prev = state.prevDayStates && state.prevDayStates[key];
    if (prev && prev.snapshot) {
      const prevCanon = canonicalizeDayForCompare(prev.snapshot);
      if (prevCanon !== curCanon) {
        return { mode: 'prev', label: describeCycleEntryShort(prev.snapshot), prev };
      }
    }
    const hasOverride = !!(state.overrides && Object.prototype.hasOwnProperty.call(state.overrides, key));
    if (hasOverride && isDayModifiedFromCycle(dt)) {
      return { mode: 'cycle', label: describeCycleEntryShort(getCycleEntry(dt)) };
    }
    return null;
  }

  function updateAdminRestoreCycleBtn(key) {
    const btn = document.getElementById('btnAdminRestoreCycle');
    if (!btn) return;
    const info = getRestorableInfoForDay(key);
    if (info) {
      btn.style.display = 'block';
      btn.textContent = `↩ Rétablir (${info.label})`;
    } else {
      btn.style.display = 'none';
    }
  }

  function closeAllAdminAndReturnMonth() {
    if (trainPickerModal) trainPickerModal.classList.remove('open');
    if (adminModal) adminModal.classList.remove('open');
    triggerUiClickLatencyGuard(450);
    if (getCurrentViewMode() !== 'month') setViewMode('month', getFocusDate());
  }

  function openAdminModal(key) {
    currentAdminKey = key;
    document.getElementById('adminModalTitle').textContent = formatDateFR(key);
    adminNoteText.value = '';
    const quickTourInp = document.getElementById('adminQuickTourCode');
    if (quickTourInp) quickTourInp.value = '';
    const ddiDrawer = document.getElementById('adminDdiDrawer');
    if (ddiDrawer) ddiDrawer.classList.remove('open');
    applyFeatureFlags();
    updateAdminRestoreCycleBtn(key);
    renderAdminRemoveRow(key);
    if (isFeatureEnabled('notes')) {
      renderAdminSavedNotes(key);
    } else {
      hideAdminSavedNotes();
    }

    triggerUiClickLatencyGuard(600);
    adminModalLockUntil = Date.now() + 600;
    adminModal.classList.add('is-locked');
    if (adminModalLockTimer) clearTimeout(adminModalLockTimer);
    adminModalLockTimer = setTimeout(() => {
      adminModal.classList.remove('is-locked');
      adminModalLockTimer = null;
    }, 600);

    adminModal.classList.add('open');
  }

  document.getElementById('btnAdminSaveNote').addEventListener('click', () => {
    if (!currentAdminKey) return;
    const txt = (adminNoteText.value || '').trim();
    if (!txt) {
      showToast('Saisis un texte à enregistrer');
      return;
    }
    const list = getDayNotesList(currentAdminKey);
    list.push(txt);
    setDayNotesList(currentAdminKey, list);
    saveState();
    refreshDateAndNext(currentAdminKey);
    adminNoteText.value = '';
    renderAdminSavedNotes(currentAdminKey);
    showToast('Ajouté aux éléments enregistrés');
  });

  function isRestOrLeaveStatus(code) {
    if (!code) return false;
    return ['CA', 'RP', 'RG', 'RM', 'AH', 'CET', 'JFC1', 'JFC2'].includes(code) || isRfStatusCode(code);
  }

  function isTourOvernightEndingNextDay(t) {
    if (!t) return false;
    if (t.overnight) return true;
    const psM = timeToMinutes(t.psTime);
    const fsM = timeToMinutes(t.fsTime);
    return (psM !== null && fsM !== null && fsM < psM);
  }

  function applyStatusToAdminDay(dateKey, statusCode, customToast) {
    recordLastDayAction(dateKey, `${statusCode} posé`);
    const prevDayData = getDayData(fromKey(dateKey));
    if (prevDayData && prevDayData.kind === 'TOURS' && Array.isArray(prevDayData.tours)) {
      prevDayData.tours.forEach(t => { if (t) recordDeletedRhrRef(dateKey, t); });
    }

    // Si on pose un statut de repos/congé (CA, RP, RG, RF, RM, AH, CET, JFC) le lendemain
    // d'une tournée qui finit après minuit, on supprime cette tournée de la veille (J-1).
    let removedNightCodes = [];
    if (isRestOrLeaveStatus(statusCode)) {
      const yestKey = toKey(addDays(fromKey(dateKey), -1));
      const yestData = getDayData(fromKey(yestKey));
      if (yestData && yestData.kind === 'TOURS' && Array.isArray(yestData.tours)) {
        const validTours = yestData.tours.filter(Boolean);
        const overnightTours = validTours.filter(isTourOvernightEndingNextDay);
        if (overnightTours.length > 0) {
          savePrevDayState(yestKey);
          const curLastAction = getLastDayAction();
          if (curLastAction) {
            const hadYestOv = !!(state.overrides && Object.prototype.hasOwnProperty.call(state.overrides, yestKey));
            curLastAction.extraUndo = {
              dateKey: yestKey,
              hadPrev: hadYestOv,
              prevVal: hadYestOv ? deepClone(state.overrides[yestKey]) : null
            };
          }
          overnightTours.forEach(t => {
            recordDeletedRhrRef(yestKey, t);
            if (t.code) removedNightCodes.push(t.code);
          });
          const remainingTours = validTours.filter(t => !isTourOvernightEndingNextDay(t));
          state.overrides[yestKey] = remainingTours.length
            ? { kind: 'TOURS', tours: deepClone(remainingTours) }
            : { kind: 'EMPTY' };
        }
      }
    }

    state.overrides[dateKey] = { kind: 'STATUS', code: statusCode };
    saveState();
    refreshDateAndNext(dateKey);
    closeAllAdminAndReturnMonth();
    const baseMsg = customToast || (statusCode + ' posé');
    const extraMsg = removedNightCodes.length ? ` • ${removedNightCodes.join('+')} (veille) retirée` : '';
    showToast(`${baseMsg} (${formatDateShortFR(dateKey).slice(0, 5)})${extraMsg}`, { undo: true });
  }

  function openRfPickerModal(dateKey) {
    const year = Number(dateKey.slice(0, 4));
    const rfInfo = computeRfInfo(year);
    if (trainPickerModalTitle) trainPickerModalTitle.textContent = `Choisir le RF à poser (${formatDateShortFR(dateKey).slice(0, 5)})`;
    if (trainPickerModalBody) {
      trainPickerModalBody.innerHTML = '';

      if (rfInfo.availableRfOptions.length) {
        rfInfo.availableRfOptions.forEach(opt => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'train-pick-btn';
          btn.style.flexDirection = 'column';
          btn.style.alignItems = 'flex-start';
          btn.style.gap = '3px';

          if (opt.isManual) {
            btn.innerHTML = `<div><strong>RF</strong> — Reliquat manuel (sans code)</div><div class="train-pick-sub">Reste : ${opt.remaining} RF sans code</div>`;
            btn.addEventListener('click', () => {
              if (trainPickerModal) trainPickerModal.classList.remove('open');
              applyStatusToAdminDay(dateKey, 'RF', 'RF (reliquat manuel) posé');
            });
          } else {
            let validTxt = '';
            if (opt.status === 'expired') {
              validTxt = `⚠️ Expiré le ${formatDateShortFR(opt.deadlineKey).slice(0, 5)}`;
            } else if (opt.status === 'soon') {
              validTxt = `⏳ Valable jusqu'au ${formatDateShortFR(opt.deadlineKey).slice(0, 5)} (reste ${opt.daysLeft} j)`;
            } else {
              validTxt = `Valable jusqu'au ${formatDateShortFR(opt.deadlineKey).slice(0, 5)} (reste ${opt.daysLeft} j)`;
            }
            btn.innerHTML = `<div><span class="rh-hol-code">${opt.rfCode}</span> <strong>${opt.name}</strong> (${formatDateShortFR(opt.key).slice(0, 5)})</div><div class="train-pick-sub">${validTxt}</div>`;
            btn.addEventListener('click', () => {
              if (trainPickerModal) trainPickerModal.classList.remove('open');
              applyStatusToAdminDay(dateKey, opt.rfCode, `${opt.rfCode} posé (${opt.code} — ${opt.name})`);
            });
          }
          trainPickerModalBody.appendChild(btn);
        });
      } else {
        const emptyMsg = document.createElement('div');
        emptyMsg.style.fontSize = '12.5px';
        emptyMsg.style.color = '#64748b';
        emptyMsg.textContent = `Aucun RF acquis disponible pour ${year}.`;
        trainPickerModalBody.appendChild(emptyMsg);
      }

      if (!rfInfo.availableRfOptions.some(o => o.isManual)) {
        const genBtn = document.createElement('button');
        genBtn.type = 'button';
        genBtn.className = 'train-pick-btn';
        genBtn.style.borderStyle = 'dashed';
        genBtn.innerHTML = '<span>Poser un RF générique (sans code)</span><span class="train-pick-sub">Libre</span>';
        genBtn.addEventListener('click', () => {
          if (trainPickerModal) trainPickerModal.classList.remove('open');
          applyStatusToAdminDay(dateKey, 'RF', 'RF posé');
        });
        trainPickerModalBody.appendChild(genBtn);
      }
    }
    if (trainPickerModal) trainPickerModal.classList.add('open');
  }

  adminModal.querySelectorAll('[data-admin]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (Date.now() < adminModalLockUntil) return;
      if (!currentAdminKey) return;
      const code = btn.dataset.admin;
      if (code === 'RF') {
        const hol = getHolidayByDateKey(currentAdminKey);
        if (hol && hol.eligibleRf) {
          const rfCode = holidayCodeToRfCode(hol.code);
          applyStatusToAdminDay(currentAdminKey, rfCode, `${rfCode} posé`);
        } else {
          openRfPickerModal(currentAdminKey);
        }
        return;
      }
      applyStatusToAdminDay(currentAdminKey, code);
    });
  });

  const btnAdminRestoreCycleEl = document.getElementById('btnAdminRestoreCycle');
  if (btnAdminRestoreCycleEl) {
    btnAdminRestoreCycleEl.addEventListener('click', () => {
      if (Date.now() < adminModalLockUntil) return;
      if (!currentAdminKey) return;
      const key = currentAdminKey;
      const info = getRestorableInfoForDay(key);
      if (!info) return;
      if (!state.overrides) state.overrides = {};
      if (info.mode === 'prev' && info.prev) {
        if (info.prev.hadOverride) state.overrides[key] = deepClone(info.prev.overrideVal);
        else delete state.overrides[key];
        if (state.prevDayStates) delete state.prevDayStates[key];
      } else {
        delete state.overrides[key];
        if (state.prevDayStates) delete state.prevDayStates[key];
      }
      saveState();
      refreshDateAndNext(key);
      closeAllAdminAndReturnMonth();
      showToast(`Rétabli : ${info.label} (${formatDateShortFR(key).slice(0, 5)})`);
    });
  }

  document.getElementById('btnAdminCreateTour').addEventListener('click', () => {
    if (Date.now() < adminModalLockUntil) return;
    if (!currentAdminKey) return;
    const key = currentAdminKey;
    adminModal.classList.remove('open');
    openEditModal(key, 'create');
  });

  document.getElementById('btnAdminAddSecond').addEventListener('click', () => {
    if (Date.now() < adminModalLockUntil) return;
    if (!currentAdminKey) return;
    const key = currentAdminKey;
    adminModal.classList.remove('open');
    openEditModal(key, 'addSecond');
  });

  (function bindAdminQuickPlaceTour() {
    const codeInp = document.getElementById('adminQuickTourCode');
    const placeBtn = document.getElementById('btnAdminPlaceTour');
    if (!codeInp || !placeBtn) return;

    const findTourAcrossAllGrilles = (rawCode, dateObj) => {
      const code = (rawCode || '').trim().toUpperCase();
      if (!code) return [];
      const activeAnc = currentAdminKey ? getActiveAnchorForKey(currentAdminKey) : null;
      const activeGid = activeAnc ? activeAnc.grilleId : (state.grilles[0] && state.grilles[0].id);
      const orderedGrilles = [...(state.grilles || [])].sort((a, b) => (a.id === activeGid ? -1 : (b.id === activeGid ? 1 : 0)));

      const results = [];
      orderedGrilles.forEach(g => {
        if (!g || !Array.isArray(g.tours)) return;
        const resolved = resolveTourInGrille(g, code, dateObj);
        if (resolved) {
          results.push({ grilleName: g.name, tour: resolved, exact: true });
        } else {
          const fallback = g.tours.find(t => t && String(t.code || '').trim().toUpperCase() === code);
          if (fallback) results.push({ grilleName: g.name, tour: deepClone(fallback), exact: false });
        }
      });

      if (state.savedFacs) {
        const facKey = Object.keys(state.savedFacs).find(k => k.trim().toUpperCase() === code);
        if (facKey && state.savedFacs[facKey]) {
          results.push({ grilleName: 'FAC', tour: deepClone(state.savedFacs[facKey]), exact: true });
        }
      }
      return results;
    };

    const applyTourToAdminDay = (tourObj, grilleName) => {
      if (!currentAdminKey || !tourObj) return;
      savePrevDayState(currentAdminKey);
      state.overrides[currentAdminKey] = { kind: 'TOURS', tours: [deepClone(tourObj)] };
      saveState();
      refreshDateAndNext(currentAdminKey);
      closeAllAdminAndReturnMonth();
      codeInp.value = '';
      showToast(`Tournée ${tourObj.code} (${grilleName}) posée`);
    };

    const triggerQuickPlace = () => {
      if (Date.now() < adminModalLockUntil) return;
      if (!currentAdminKey) return;
      const code = (codeInp.value || '').trim().toUpperCase();
      if (!code) { showToast('Saisis un numéro de tournée'); return; }
      const dateObj = fromKey(currentAdminKey);
      const matches = findTourAcrossAllGrilles(code, dateObj);
      if (!matches.length) {
        showToast(`Aucune tournée "${code}" trouvée dans les grilles`);
        return;
      }
      if (matches.length === 1) {
        applyTourToAdminDay(matches[0].tour, matches[0].grilleName);
        return;
      }
      if (trainPickerModalTitle) trainPickerModalTitle.textContent = `Choisir la grille pour ${code}`;
      if (trainPickerModalBody) {
        trainPickerModalBody.innerHTML = '';
        matches.forEach(m => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'train-pick-btn';
          btn.style.flexDirection = 'column';
          btn.style.alignItems = 'flex-start';
          btn.style.gap = '3px';
          const vTxt = summarizeValidity(m.tour.validity) || 'Par défaut';
          btn.innerHTML = `<div>${m.tour.code} — <strong>${m.grilleName}</strong></div><div class="train-pick-sub">${m.tour.psPlace || ''} ${formatH(m.tour.psTime)} → ${m.tour.fsPlace || ''} ${formatH(m.tour.fsTime)} • ${vTxt}</div>`;
          btn.addEventListener('click', () => {
            if (trainPickerModal) trainPickerModal.classList.remove('open');
            applyTourToAdminDay(m.tour, m.grilleName);
          });
          trainPickerModalBody.appendChild(btn);
        });
      }
      if (trainPickerModal) trainPickerModal.classList.add('open');
    };

    placeBtn.addEventListener('click', triggerQuickPlace);
    codeInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        triggerQuickPlace();
      }
    });
  })();



  // ----- CASES DE SUPPRESSION BARRÉES EN ROUGE (BAS-DROIT -> HAUT-GAUCHE) -----
  function renderAdminRemoveRow(key) {
    const row = document.getElementById('adminRemoveRow');
    if (!row) return;
    row.innerHTML = '';
    row.className = 'admin-remove-row';

    const data = getDayData(fromKey(key));
    const items = [];
    if (data && data.kind === 'STATUS' && data.code) {
      items.push({ kind: 'STATUS', label: data.code });
    } else if (data && data.kind === 'TOURS' && Array.isArray(data.tours)) {
      data.tours.forEach((t, idx) => {
        if (t) items.push({ kind: 'TOUR', idx, label: t.code || `Tournée ${idx + 1}`, tour: t });
      });
    }

    if (!items.length) return;
    row.classList.add(items.length >= 2 ? 'has-two' : 'has-one');

    items.forEach(it => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'admin-remove-btn';
      btn.title = `Retirer ${it.label}`;
      btn.innerHTML = `<span class="rem-lbl">${escapeAttr(it.label)}</span>` +
        `<svg class="rem-slash-svg" viewBox="0 0 100 56" preserveAspectRatio="none"><line x1="97" y1="53" x2="3" y2="3" stroke="#dc2626" stroke-width="6" stroke-linecap="round"/></svg>`;
      btn.addEventListener('click', () => {
        if (Date.now() < adminModalLockUntil) return;
        recordLastDayAction(key, `${it.label} retiré`);
        if (it.kind === 'STATUS') {
          state.overrides[key] = { kind: 'EMPTY' };
        } else if (it.kind === 'TOUR') {
          const fresh = deepClone(getDayData(fromKey(key)));
          const list = (fresh && fresh.kind === 'TOURS' && Array.isArray(fresh.tours)) ? fresh.tours.filter(Boolean) : [];
          const removed = list[it.idx];
          if (removed) recordDeletedRhrRef(key, removed);
          list.splice(it.idx, 1);
          state.overrides[key] = list.length ? { kind: 'TOURS', tours: list } : { kind: 'EMPTY' };
        }
        saveState();
        refreshDateAndNext(key);
        closeAllAdminAndReturnMonth();
        showToast(`${it.label} retiré (${formatDateShortFR(key).slice(0, 5)})`, { undo: true });
      });
      row.appendChild(btn);
    });
  }

  // ----- SOLDES DANS LES CASES DE LA FENÊTRE D'APPUI LONG -----
  function setBalBtn(code, value) {
    const el = adminModal.querySelector(`[data-bal="${code}"]`);
    if (!el) return;
    el.textContent = `Reste : ${value}`;
    el.classList.toggle('is-neg', Number(String(value).split(' ')[0]) < 0);
  }

  function refreshAdminBalances(key) {
    const year = key ? Number(key.slice(0, 4)) : Number(TODAY_KEY.slice(0, 4));
    const rp = computeRpInfo(year);
    const rm = computeCarryCounterInfo('RM', year);
    const ca = computeCarryCounterInfo('CA', year);
    const rf = computeRfInfo(year);
    const ah = computeAhInfo(year);
    const jfc = computeJfcInfo(year);
    const rg = computeRgOfficialInfo(year);
    const rgEst = computeRgEstimate(year);

    const cetInfo = computeCetInfo(year);
    setBalBtn('RP', rp.remaining);
    setBalBtn('RM', rm.remaining);
    setBalBtn('CA', ca.remaining);
    setBalBtn('RF', rf.remaining + (rf.soonExpiringCount > 0 ? ` ⏳${rf.soonExpiringCount}` : ''));
    setBalBtn('AH', ah.remaining);
    setBalBtn('JFC', jfc.remaining);
    setBalBtn('RG', rg.remaining + (rg.soonExpiringCount > 0 ? ` ⏳${rg.soonExpiringCount}` : ''));

    // Option A : les soldes et ~RG sont consultés dans la tuile 📊 en haut
  }

  // ----- BOUTON JFC AUTOMATIQUE (1 clic : JFC1 puis JFC2) -----
  const btnAdminJfcAuto = document.getElementById('btnAdminJfcAuto');
  if (btnAdminJfcAuto) {
    btnAdminJfcAuto.addEventListener('click', () => {
      if (Date.now() < adminModalLockUntil) return;
      if (!currentAdminKey) return;
      const year = Number(currentAdminKey.slice(0, 4));
      const jfcInfo = computeJfcInfo(year);
      applyStatusToAdminDay(currentAdminKey, jfcInfo.nextCode);
    });
  }

  // ----- TIROIR D / d / i -----
  function toggleAdminDdiDrawer() {
    if (Date.now() < adminModalLockUntil) return;
    const dr = document.getElementById('adminDdiDrawer');
    if (dr) dr.classList.toggle('open');
  }
  const btnAdminDdiToggle = document.getElementById('btnAdminDdiToggle');
  if (btnAdminDdiToggle) btnAdminDdiToggle.addEventListener('click', toggleAdminDdiDrawer);


  getCurrentAdminKeyImpl = () => currentAdminKey;
  getAdminModalElImpl = () => adminModal;
  getAdminModalLockUntilImpl = () => adminModalLockUntil;
  getCurrentDayDetailKeyImpl = () => currentDayDetailKey;
  getCurrentDayDetailTourImpl = () => currentDayDetailTour;
  getCurrentDayDetailTemplateCtxImpl = () => currentDayDetailTemplateCtx;
  isDayModifiedFromCycleImpl = isDayModifiedFromCycle;
  openDayDetailModalImpl = openDayDetailModal;
  openTemplateDetailModalImpl = openTemplateDetailModal;
  savePrevDayStateImpl = savePrevDayState;
  openAdminModalImpl = openAdminModal;
  applyStatusToAdminDayImpl = applyStatusToAdminDay;
  renderAdminRemoveRowImpl = renderAdminRemoveRow;
  refreshAdminBalancesImpl = refreshAdminBalances;
}
