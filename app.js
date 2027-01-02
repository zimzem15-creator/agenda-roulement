import {
  MONTHS_FR,
  MONTHS_SHORT,
  DAYS_LETTER,
  DAYS_SHORT_MON,
  DAYS_FULL_MON,
  DAYS_FULL
} from './js/constants.js';
import {
  normalizeTime,
  timeToMinutes,
  formatH,
  parseOneDDMM,
  parseDDMMList,
  isRHRPlace,
  isSamePeriodWpy,
  normalizeDuAuRanges,
  mmddInRange,
  rangeSpanDays,
  summarizeValidity,
  hasAnyValidityRule,
  mmddToDayOfYear,
  matchTourVariant,
  getValiditySignature,
  findValidityConflictsInGrille,
  getEffectiveTourForDateKey,
  resolveTourInGrille,
  deepClone,
  toKey,
  fromKey,
  addDays,
  getISOWeek,
  mondayIndex,
  formatDateFR,
  formatDateShortFR
} from './js/utils.js';
import {
  APP_VERSION,
  normalizeFeatures,
  normalizeLegacySteps,
  normalizeRhState,
  makeDefaultState,
  state,
  getFeatures,
  isFeatureEnabled,
  saveState,
  getGrilleById,
  getUniqueTourCodesForGrille,
  parseGridCell,
  encodeGridCell,
  normalizeDayData,
  setState,
  setStorageErrorHandler
} from './js/storage.js';
import {
  getActiveAnchorForKey,
  getCycleEntry,
  getDayData,
  getEffectiveTrainKm,
  getExactAnchorOnKey,
  getRouteNoViaBsKm,
  getViaBsForRoute,
  formatCompoLine,
  formatKmVal,
  formatTkmVal,
  isDateWithinGrilleValidity,
  isRouteMarkedNoViaBs,
  isViaBsHideNoRouteEnabled,
  makeViaBsRouteKey,
  normalizeStationCode,
  parseCvList,
  parseOptionalKm,
  parseTrainMassTonnes,
  setRouteNoViaBs,
  setRouteNoViaBsKm,
  ensureViaBsList,
  ensureViaBsNoRouteList
} from './js/roulement.js';
import { initShareModule, openShareWeekModal } from './js/share.js';
import {
  initViabsModule,
  openViaBsPickerModal,
  renderViaBsTabList,
  exportViaBsJson,
  importSharedViaBsPayload
} from './js/viabs.js';
import { downloadJsonFile, initBackupModule } from './js/backup.js';
import { initAnchorsModule, renderAnchorsList } from './js/anchors.js';
import {
  addMonthsToDateKey,
  computeAhInfo,
  computeCarryCounterInfo,
  computeCetInfo,
  computeJfcInfo,
  computeNightOverlapMins,
  computeNightPeriodOverlapMins,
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
  getHolidayByDateKey,
  getHolidayNameByCode,
  hasAnyActivityInYear,
  holidayCodeToRfCode,
  initRhCalcModule,
  isRfStatusCode,
  parseHHMMToMinsStrict,
  rfCodeToHolidayCode
} from './js/rh-calc.js';
import {
  computeRhrAbsenceMinsForReturn,
  evaluateRhAlertsForDate,
  findMatchingOutboundRhr,
  getTourIntervalMetrics,
  initRhAlertsModule,
  openRhAlertsViewModal,
  syncRhAlertsSettingsUI
} from './js/rh-alerts.js';
import { appendPointage3132SummaryCard, initEvsModule } from './js/evs.js';
import { appendMileageSummaryCard, initMileageModule } from './js/mileage.js';
import {
  getCurrentNoteViewKey,
  getDayNotesList,
  getNoteViewModalBody,
  hideAdminSavedNotes,
  initNotesModule,
  openNoteViewModal,
  renderAdminSavedNotes,
  setDayNotesList
} from './js/notes.js';
import {
  ensureValidEditingGrilleId,
  getDraftGrid,
  getEditingGrilleId,
  getGrilleWeeksCountEl,
  initGrillesModule,
  loadGrilleIntoEditor,
  mapDraftGrid,
  populateGrilleSelects,
  renderGridWeeksUI,
  resizeDraftGrid,
  setEditingGrilleId
} from './js/grilles.js';
import {
  getCatDraftSteps,
  initCatalogModule,
  openCatalogTourModal,
  renderCatalogList,
  renderFacList,
  sortStepsChronologically
} from './js/catalog.js';
import {
  initRhUiModule,
  refreshRhSummaryIfOpen,
  renderRhInitSection
} from './js/rh-ui.js';
import {
  attachTimeBlur,
  autoDetectOvernight,
  bindUppercasePlaceInput,
  escapeAttr,
  handleAddTrainLinkedTask,
  initDayEditorModule,
  openEditModal,
  refreshPlaceDatalists,
  renderStepsList,
  updateRhrBar
} from './js/day-editor.js';
import {
  applyStatusToAdminDay,
  getAdminModalEl,
  getAdminModalLockUntil,
  getCurrentAdminKey,
  getCurrentDayDetailKey,
  getCurrentDayDetailTemplateCtx,
  getCurrentDayDetailTour,
  initAdminModalModule,
  isDayModifiedFromCycle,
  openAdminModal,
  openDayDetailModal,
  openTemplateDetailModal,
  refreshAdminBalances,
  renderAdminRemoveRow,
  savePrevDayState
} from './js/admin-modal.js';
import {
  getCurrentViewMode,
  getFocusDate,
  getTopYearEl,
  getTourFsMins,
  getTourPsMins,
  initAgendaAround,
  initCalendarModule,
  refreshDateAndNext,
  renderTourBlockDOM,
  rerenderVisibleMonths,
  setViewMode
} from './js/calendar.js';

(function() {
  'use strict';
  setStorageErrorHandler(showToast);

  // =========================================================================
  // 1. CONSTANTES & PARSEURS RAPIDES (1232 -> 12:32, 1801 -> 18/01)
  // =========================================================================

  // =========================================================================
  // 2. INSTALLATION VIERGE (AUCUNE DONNÉE PRÉREMPLIE)
  // =========================================================================

  // =========================================================================
  // 5. RENDU DU CALENDRIER (FOND PS→FS + CADRES RHR & MÊME PÉRIODE + RDV PERSO)
  // =========================================================================
  const TODAY_KEY = toKey(new Date());
  initRhAlertsModule({
    getDayData,
    formatDateFR,
    formatH,
    formatMinsHHMM,
    computeNightOverlapMins,
    ensureRhState,
    isFeatureEnabled,
    saveState,
    rerenderVisibleMonths,
    isRfStatusCode
  });
  initRhCalcModule({
    getDayData,
    todayKey: TODAY_KEY,
    computeRhrAbsenceMinsForReturn
  });
  initEvsModule({ todayKey: TODAY_KEY });
  initMileageModule({ todayKey: TODAY_KEY });
  initNotesModule({ showToast, refreshDateAndNext });

  initCalendarModule({
    TODAY_KEY,
    showToast
  });

  // =========================================================================
  // 8. MODALE DÉTAIL & MODALE APPUI LONG (MODULE js/admin-modal.js)
  // =========================================================================
  const trainPickerModal = document.getElementById('trainPickerModal');
  const trainPickerModalTitle = document.getElementById('trainPickerModalTitle');
  const trainPickerModalBody = document.getElementById('trainPickerModalBody');

  initAdminModalModule({
    TODAY_KEY,
    showToast,
    refreshDateAndNext,
    rerenderVisibleMonths,
    renderTourBlockDOM,
    getTourPsMins,
    getTourFsMins,
    getCurrentViewMode,
    getFocusDate,
    setViewMode,
    applyFeatureFlags,
    recordLastDayAction,
    getLastDayAction: () => lastDayAction,
    trainPickerModal,
    trainPickerModalTitle,
    trainPickerModalBody
  });

  // =========================================================================
  // 9 & 10. ÉDITEUR D'ÉTAPES & MODALE JOURNÉE (MODULE js/day-editor.js)
  // =========================================================================
  initDayEditorModule({
    showToast,
    savePrevDayState,
    refreshDateAndNext,
    trainPickerModal,
    trainPickerModalTitle,
    trainPickerModalBody
  });

  // =========================================================================
  // 11. PARAMÈTRES : ONGLET 1 — POINTS D'ANCRAGE (MULTIPLES, SANS EFFET RÉTROACTIF)
  // =========================================================================
  const settingsModal = document.getElementById('settingsModal');

  initViabsModule({
    showToast,
    bindUppercasePlaceInput,
    refreshPlaceDatalists,
    refreshDateAndNext,
    refreshRhSummaryIfOpen,
    escapeAttr,
    downloadJsonFile,
    TODAY_KEY
  });

  initAnchorsModule({
    showToast,
    rerenderVisibleMonths,
    TODAY_KEY
  });

  settingsModal.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      settingsModal.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      settingsModal.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab).classList.add('active');
      if (btn.dataset.tab === 'tabAncrages') { renderAnchorsList(); renderRhInitSection(); }
      if (btn.dataset.tab === 'tabGrilles') { populateGrilleSelects(); loadGrilleIntoEditor(getEditingGrilleId()); }
      if (btn.dataset.tab === 'tabTours') { populateGrilleSelects(); renderCatalogList(); }
      if (btn.dataset.tab === 'tabFac') { renderFacList(); }
      if (btn.dataset.tab === 'tabViaBs') { renderViaBsTabList(); }
      if (btn.dataset.tab === 'tabBackup') { populateGrilleSelects(); }
    });
  });

  document.getElementById('btnSettings').addEventListener('click', () => {
    ensureValidEditingGrilleId();
    populateGrilleSelects();
    renderAnchorsList();
    renderRhInitSection();
    loadGrilleIntoEditor(getEditingGrilleId());
    renderCatalogList();
    renderFacList();
    renderViaBsTabList();
    syncRhAlertsSettingsUI();
    applyFeatureFlags();
    const qg = document.getElementById('quickGuideDetails');
    if (qg) qg.open = (!state.grilles || state.grilles.length === 0);
    settingsModal.classList.add('open');
  });

  // =========================================================================
  // 12. PARAMÈTRES : ONGLET 2 — GRILLES DE ROULEMENT (MODULE js/grilles.js)
  // =========================================================================
  initGrillesModule({
    showToast,
    renderCatalogList,
    renderAnchorsList,
    rerenderVisibleMonths
  });

  // =========================================================================
  // 13. PARAMÈTRES : ONGLET 3 — TOURNÉES & FAC (MODULE js/catalog.js)
  // =========================================================================
  initCatalogModule({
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
    getTrainPickerModal: () => trainPickerModal,
    getTrainPickerModalTitle: () => trainPickerModalTitle,
    getTrainPickerModalBody: () => trainPickerModalBody
  });

  // =========================================================================
  // 14. SAUVEGARDE / IMPORT / EXPORT JSON
  // =========================================================================
  initBackupModule({
    showToast,
    TODAY_KEY,
    getEditingGrilleId,
    setEditingGrilleId,
    populateGrilleSelects,
    loadGrilleIntoEditor,
    renderCatalogList,
    renderAnchorsList,
    rerenderVisibleMonths,
    grilleWeeksCount: getGrilleWeeksCountEl(),
    resizeDraftGrid,
    getDraftGrid,
    applyFeatureFlags,
    initAgendaAround,
    settingsModal
  });

  // Fermeture des modales
  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.close).classList.remove('open');
    });
  });

  document.querySelectorAll('.modal-backdrop').forEach(bd => {
    bd.addEventListener('click', (e) => {
      if (e.target === bd) bd.classList.remove('open');
    });
  });

  let toastTimer = null;
  let lastDayAction = null;

  function recordLastDayAction(dateKey, label) {
    if (!dateKey) return;
    savePrevDayState(dateKey);
    const hadPrev = !!(state.overrides && Object.prototype.hasOwnProperty.call(state.overrides, dateKey));
    const prevVal = hadPrev ? deepClone(state.overrides[dateKey]) : null;
    lastDayAction = { dateKey, hadPrev, prevVal, label: label || 'Modification' };
  }

  function updateAdminUndoBar() {
    // Barre globale supprimée en V1.7 au profit de la tuile « ↩ Rétablir (...) » par journée
  }

  function undoLastDayAction() {
    if (!lastDayAction || !lastDayAction.dateKey) return;
    const act = lastDayAction;
    lastDayAction = null;
    if (!state.overrides) state.overrides = {};
    if (act.hadPrev) state.overrides[act.dateKey] = deepClone(act.prevVal);
    else delete state.overrides[act.dateKey];
    if (act.extraUndo && act.extraUndo.dateKey) {
      if (act.extraUndo.hadPrev) state.overrides[act.extraUndo.dateKey] = deepClone(act.extraUndo.prevVal);
      else delete state.overrides[act.extraUndo.dateKey];
    }
    saveState();
    refreshDateAndNext(act.dateKey);
    updateAdminUndoBar();
    const curAdminEl = getAdminModalEl();
    const curAdminK = getCurrentAdminKey();
    if (curAdminEl && curAdminEl.classList.contains('open') && curAdminK) {
      renderAdminRemoveRow(curAdminK);
      if (isFeatureEnabled('rhCounters') || isFeatureEnabled('rgEst')) refreshAdminBalances(curAdminK);
    }
    if (typeof refreshRhSummaryIfOpen === 'function') refreshRhSummaryIfOpen();
    showToast(`Annulé (${formatDateShortFR(act.dateKey).slice(0, 5)})`);
  }

  function showToast(msg, opts) {
    const t = document.getElementById('toast');
    if (!t) return;
    clearTimeout(toastTimer);
    t.classList.remove('has-action');
    t.innerHTML = '';
    if (opts && opts.undo && lastDayAction) {
      t.classList.add('has-action');
      const sp = document.createElement('span');
      sp.textContent = msg;
      const uBtn = document.createElement('button');
      uBtn.type = 'button';
      uBtn.className = 'toast-undo-btn';
      uBtn.textContent = 'Annuler';
      uBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        t.classList.remove('show', 'has-action');
        undoLastDayAction();
      });
      t.append(sp, uBtn);
      t.classList.add('show');
      toastTimer = setTimeout(() => t.classList.remove('show', 'has-action'), 5000);
    } else {
      t.textContent = msg;
      t.classList.add('show');
      toastTimer = setTimeout(() => t.classList.remove('show'), (opts && opts.duration) || 2000);
    }
  }

  let lastLpHintAt = 0;
  function bindProtectedLongPress(el, onTrigger, shortTapHint, delayMs = 400) {
    if (!el) return;
    let timer = null;
    let fired = false;
    let moved = false;
    let startX = 0, startY = 0;
    const clear = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      el.classList.remove('is-pressing');
    };
    el.addEventListener('pointerdown', (e) => {
      if (Date.now() < getAdminModalLockUntil()) return;
      if (e.button === 2) return;
      e.stopPropagation();
      fired = false;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      el.classList.add('is-pressing');
      timer = setTimeout(() => {
        el.classList.remove('is-pressing');
        timer = null;
        if (!moved) {
          fired = true;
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
    el.addEventListener('pointerup', (e) => {
      const wasPending = !!timer;
      clear();
      if (wasPending && !fired && !moved && Date.now() >= getAdminModalLockUntil()) {
        const now = Date.now();
        if (now - lastLpHintAt > 900) {
          lastLpHintAt = now;
          showToast(shortTapHint || 'Appui long pour poser', { duration: 1300 });
        }
      }
    });
    el.addEventListener('pointercancel', clear);
    el.addEventListener('pointerleave', clear);
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); });
  }

  // Enregistrement PWA (Service Worker hors-ligne + bouton Installer)
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  let deferredInstallPrompt = null;
  const btnInstallApp = document.getElementById('btnInstallApp');
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (btnInstallApp) btnInstallApp.style.display = 'inline-flex';
  });

  if (btnInstallApp) {
    btnInstallApp.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      btnInstallApp.style.display = 'none';
    });
  }

  // Gestion du Mode Sombre / Clair (mémorisé en local, suit le système par défaut au 1er lancement)
  const THEME_STORAGE_KEY = 'agenda_roulement_theme';
  const btnThemeToggle = document.getElementById('btnThemeToggle');
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');

  function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.body.classList.toggle('dark-mode', isDark);
    if (btnThemeToggle) {
      btnThemeToggle.textContent = isDark ? '☀️' : '🌙';
      btnThemeToggle.title = isDark ? 'Passer en mode clair' : 'Passer en mode sombre';
    }
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', isDark ? '#0f172a' : '#2563eb');
    }
  }

  (function initTheme() {
    let saved = null;
    try { saved = localStorage.getItem(THEME_STORAGE_KEY); } catch (e) {}
    if (saved === 'dark' || saved === 'light') {
      applyTheme(saved);
    } else {
      const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      applyTheme(prefersDark ? 'dark' : 'light');
    }
  })();

  if (btnThemeToggle) {
    btnThemeToggle.addEventListener('click', () => {
      const next = document.body.classList.contains('dark-mode') ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem(THEME_STORAGE_KEY, next); } catch (e) {}
    });
  }


  initShareModule({
    showToast,
    sortStepsChronologically,
    isRfStatusCode,
    getDayNotesList,
    getCurrentDayDetailTemplateCtx,
    getCurrentDayDetailKey,
    getCurrentDayDetailTour,
    getCurrentNoteViewKey,
    getTrainPickerModal: () => trainPickerModal,
    getTrainPickerModalTitle: () => trainPickerModalTitle,
    getTrainPickerModalBody: () => trainPickerModalBody,
    getNoteViewModalBody
  });

  // ----- MODALES COMPTEURS RH, ~RG, CET, INIT & TUILE 📊 (MODULE js/rh-ui.js) -----
  initRhUiModule({
    TODAY_KEY,
    showToast,
    rerenderVisibleMonths,
    escapeAttr,
    settingsModal,
    topYearEl: getTopYearEl(),
    getCurrentAdminKey,
    getAdminModalLockUntil,
    refreshAdminBalances,
    applyStatusToAdminDay
  });

  // Boutons « Bug / Idée » (mailto pré-rempli vers agenda-roulement@outlook.fr)
  function openFeedbackEmail() {
    const email = 'agenda-roulement@outlook.fr';
    const subject = encodeURIComponent(`[Agenda Roulement ${APP_VERSION}] Bug ou suggestion`);
    const ua = (navigator && navigator.userAgent) ? navigator.userAgent : 'Inconnu';
    const body = encodeURIComponent(
      `Type (Bug / Idée / Amélioration) :

Description :

---
Version : ${APP_VERSION}
Navigateur : ${ua}`
    );
    window.location.href = `mailto:${email}?subject=${subject}&body=${body}`;
  }

  const btnSendFeedbackMain = document.getElementById('btnSendFeedbackMain');
  const btnSendFeedbackFooter = document.getElementById('btnSendFeedbackFooter');
  if (btnSendFeedbackMain) btnSendFeedbackMain.addEventListener('click', openFeedbackEmail);
  if (btnSendFeedbackFooter) btnSendFeedbackFooter.addEventListener('click', openFeedbackEmail);


  function applyFeatureFlags() {
    const f = getFeatures();

    // 1. Tuiles 📊 & RH077 en haut
    const btnRhSumTop = document.getElementById('btnRhSummary');
    if (btnRhSumTop) btnRhSumTop.style.display = (f.rhCounters || f.rgEst || f.kmFret || f.pointage3132) ? '' : 'none';
    const btnRh077Top = document.getElementById('btnRh077');
    if (btnRh077Top) btnRh077Top.style.display = f.rh077 ? '' : 'none';

    // 2. Onglet Via bs dans Paramètres
    const tabViaBsBtn = settingsModal ? settingsModal.querySelector('.tab-btn[data-tab="tabViaBs"]') : null;
    if (tabViaBsBtn) {
      tabViaBsBtn.style.display = f.viaBs ? '' : 'none';
      if (!f.viaBs && tabViaBsBtn.classList.contains('active')) {
        const firstTab = settingsModal.querySelector('.tab-btn[data-tab="tabAncrages"]');
        if (firstTab) firstTab.click();
      }
    }

    // 3. Section Initialisation des compteurs dans Débuter
    const rhInitWrap = document.getElementById('rhInitSectionWrapper');
    if (rhInitWrap) rhInitWrap.style.display = f.rhCounters ? 'flex' : 'none';

    // 4. Soldes RH & CET dans la modale d'appui long
    const adminModalEl = getAdminModalEl();
    if (adminModalEl) {
      adminModalEl.querySelectorAll('.admin-tile-bal[data-bal]').forEach(el => {
        el.style.display = f.rhCounters ? '' : 'none';
      });
    }
    const cetTile = document.getElementById('btnAdminCetTile');
    if (cetTile) cetTile.style.display = f.rhCounters ? '' : 'none';

    // 6. Bloc RDV perso / Notes dans la modale d'appui long
    const memoBox = document.getElementById('adminMemoBox');
    if (memoBox) memoBox.style.display = f.notes ? '' : 'none';
    if (!f.notes) hideAdminSavedNotes();

    // 7. Synchroniser les cases à cocher des modules optionnels
    const modMap = [
      ['chkModRhCounters', 'rhCounters'],
      ['chkModRgEst', 'rgEst'],
      ['chkModRh077', 'rh077'],
      ['chkModViaBs', 'viaBs'],
      ['chkModCompoKvb', 'compoKvb'],
      ['chkModNotes', 'notes'],
      ['chkModKmFret', 'kmFret'],
      ['chkModPointage3132', 'pointage3132']
    ];
    modMap.forEach(([id, prop]) => {
      const chk = document.getElementById(id);
      if (chk) chk.checked = !!f[prop];
    });
  }

  (function bindModuleOptionControls() {
    const modMap = [
      ['chkModRhCounters', 'rhCounters'],
      ['chkModRgEst', 'rgEst'],
      ['chkModRh077', 'rh077'],
      ['chkModViaBs', 'viaBs'],
      ['chkModCompoKvb', 'compoKvb'],
      ['chkModNotes', 'notes'],
      ['chkModKmFret', 'kmFret'],
      ['chkModPointage3132', 'pointage3132']
    ];
    modMap.forEach(([id, prop]) => {
      const chk = document.getElementById(id);
      if (!chk) return;
      chk.addEventListener('change', () => {
        const f = getFeatures();
        f[prop] = !!chk.checked;
        saveState();
        applyFeatureFlags();
        rerenderVisibleMonths();
      });
    });

    const btnEss = document.getElementById('btnPresetEssential');
    if (btnEss) {
      btnEss.addEventListener('click', () => {
        const f = getFeatures();
        f.rhCounters = false;
        f.rgEst = false;
        f.rh077 = false;
        f.viaBs = false;
        f.compoKvb = false;
        f.notes = false;
        f.kmFret = false;
        f.pointage3132 = false;
        saveState();
        applyFeatureFlags();
        rerenderVisibleMonths();
        showToast('Mode Essentiel activé');
      });
    }

    const btnFull = document.getElementById('btnPresetFull');
    if (btnFull) {
      btnFull.addEventListener('click', () => {
        state.features = makeDefaultState().features;
        saveState();
        applyFeatureFlags();
        rerenderVisibleMonths();
        showToast('Mode Complet activé');
      });
    }
  })();

  applyFeatureFlags();

  // Lancement sur la Vue Mois par défaut
  setViewMode('month', new Date());
})();
