import { DAYS_SHORT_MON } from './constants.js';
import { deepClone, formatDateShortFR } from './utils.js';
import {
  encodeGridCell,
  getGrilleById,
  getUniqueTourCodesForGrille,
  parseGridCell,
  saveState,
  state
} from './storage.js';

let showToastFn = () => {};
let renderCatalogListFn = () => {};
let renderAnchorsListFn = () => {};
let rerenderVisibleMonthsFn = () => {};

let grilleSelect = null;
let toursGrilleSelect = null;
let grilleWeeksCount = null;
let gridWeeksContainer = null;

let editingGrilleId = (state.grilles[0] && state.grilles[0].id) || null;
let draftGrid = [];
let isInitialized = false;

function ensureElements() {
  if (!grilleSelect) grilleSelect = document.getElementById('grilleSelect');
  if (!toursGrilleSelect) toursGrilleSelect = document.getElementById('toursGrilleSelect');
  if (!grilleWeeksCount) grilleWeeksCount = document.getElementById('grilleWeeksCount');
  if (!gridWeeksContainer) gridWeeksContainer = document.getElementById('gridWeeksContainer');
}

export function getEditingGrilleId() {
  return editingGrilleId;
}

export function setEditingGrilleId(id) {
  editingGrilleId = id || null;
}

export function ensureValidEditingGrilleId() {
  if (!editingGrilleId || !state.grilles.some(g => g.id === editingGrilleId)) {
    editingGrilleId = (state.grilles[0] && state.grilles[0].id) || null;
  }
  return editingGrilleId;
}

export function getDraftGrid() {
  return draftGrid;
}

export function mapDraftGrid(fn) {
  if (typeof fn === 'function') {
    draftGrid = draftGrid.map(fn);
  }
}

export function getGrilleWeeksCountEl() {
  ensureElements();
  return grilleWeeksCount;
}

export function syncGrilleNoEndUI() {
  const noEndEl = document.getElementById('grilleNoEnd');
  const vToEl = document.getElementById('grilleValidTo');
  const hintEl = document.getElementById('grilleValidHint');
  if (!noEndEl || !vToEl) return;
  const isNoEnd = noEndEl.checked;
  vToEl.disabled = isNoEnd;
  vToEl.style.opacity = isNoEnd ? '0.45' : '1';
  if (isNoEnd) vToEl.value = '';
  if (hintEl) {
    hintEl.textContent = isNoEnd
      ? "Sans date de fin cochée : la grille s'applique à partir de sa date de début et se déroule en continu sur tout le calendrier."
      : "La grille ne s'applique que sur cette période (rien n'est rempli avant la date de début ni après la date de fin).";
  }
}

export function populateGrilleSelects() {
  ensureElements();
  const backupSingleSel = document.getElementById('backupSingleGrilleSelect');
  [grilleSelect, toursGrilleSelect, backupSingleSel].filter(Boolean).forEach(sel => {
    sel.innerHTML = '';
    if (!state.grilles.length) {
      const o = document.createElement('option');
      o.value = '';
      o.textContent = '-- Aucune grille --';
      sel.appendChild(o);
      editingGrilleId = null;
      return;
    }
    state.grilles.forEach(g => {
      const o = document.createElement('option');
      o.value = g.id;
      const per = (g.validFrom || g.validTo) ? ` [${g.validFrom ? formatDateShortFR(g.validFrom) : '…'}→${g.validTo ? formatDateShortFR(g.validTo) : '∞'}]` : '';
      o.textContent = `${g.name} (${g.weeksCount} sem. • ${(g.tours || []).length} tournées)${per}`;
      sel.appendChild(o);
    });
    if (state.grilles.some(g => g.id === editingGrilleId)) {
      sel.value = editingGrilleId;
    } else if (state.grilles.length) {
      editingGrilleId = state.grilles[0].id;
      sel.value = editingGrilleId;
    }
  });
}

export function resizeDraftGrid(weeksCount) {
  const targetLen = weeksCount * 7;
  while (draftGrid.length < targetLen) draftGrid.push('EMPTY');
  if (draftGrid.length > targetLen) draftGrid = draftGrid.slice(0, targetLen);
}

function buildPrimaryOptionsHTML(grille, currentVal) {
  const statusList = [
    { v: 'EMPTY', l: '— (Rien / Fin de nuit)' },
    { v: 'STATUS:RP', l: 'RP' },
    { v: 'STATUS:D', l: 'D (Dispo)' },
    { v: 'STATUS:d', l: 'd (dispo)' },
    { v: 'STATUS:i', l: 'i (Inact.)' },
    { v: 'STATUS:SU', l: 'SU (Sans util.)' },
    { v: 'STATUS:RM', l: 'RM' },
    { v: 'STATUS:CA', l: 'CA' }
  ];
  let html = '<optgroup label="Rien / Repos / Dispo">';
  statusList.forEach(s => {
    html += `<option value="${s.v}" ${currentVal === s.v ? 'selected' : ''}>${s.l}</option>`;
  });
  html += `</optgroup><optgroup label="Tournées de ${grille ? grille.name : ''}">`;
  getUniqueTourCodesForGrille(grille).forEach(code => {
    const val = 'TOUR:' + code;
    html += `<option value="${val}" ${currentVal === val ? 'selected' : ''}>${code}</option>`;
  });
  html += '</optgroup>';
  return html;
}

function buildSecondaryTourOptionsHTML(grille, currentVal) {
  let html = '<option value="">— Aucune 2e tournée</option>';
  getUniqueTourCodesForGrille(grille).forEach(code => {
    const val = 'TOUR:' + code;
    html += `<option value="${val}" ${currentVal === val ? 'selected' : ''}>${code}</option>`;
  });
  return html;
}

export function renderGridWeeksUI() {
  ensureElements();
  const grille = getGrilleById(editingGrilleId);
  const wc = Math.max(1, Math.min(52, Number(grilleWeeksCount.value) || 7));
  resizeDraftGrid(wc);
  gridWeeksContainer.innerHTML = '';

  for (let w = 0; w < wc; w++) {
    const card = document.createElement('div');
    card.className = 'week-card';

    const title = document.createElement('div');
    title.className = 'week-card-title';
    title.textContent = `Semaine ${w + 1}`;
    card.appendChild(title);

    const list = document.createElement('div');
    list.className = 'week-days-list';

    for (let d = 0; d < 7; d++) {
      const idx = w * 7 + d;
      const parsed = parseGridCell(draftGrid[idx]);

      const cell = document.createElement('div');
      cell.className = 'week-day-cell';

      const topRow = document.createElement('div');
      topRow.className = 'week-day-top';

      const lbl = document.createElement('span');
      lbl.className = 'week-day-label';
      lbl.textContent = DAYS_SHORT_MON[d];
      topRow.appendChild(lbl);

      const sel1 = document.createElement('select');
      sel1.innerHTML = buildPrimaryOptionsHTML(grille, parsed.primary);
      sel1.onchange = e => {
        const newP = e.target.value;
        const keepSec = newP.startsWith('TOUR:') ? parsed.secondary : '';
        draftGrid[idx] = encodeGridCell(newP, keepSec);
        renderGridWeeksUI();
      };
      topRow.appendChild(sel1);

      if (parsed.primary.startsWith('TOUR:') && !parsed.secondary) {
        const add2Btn = document.createElement('button');
        add2Btn.type = 'button';
        add2Btn.className = 'btn btn-secondary btn-sm';
        add2Btn.textContent = '+ 2e';
        add2Btn.onclick = () => {
          const codes = getUniqueTourCodesForGrille(grille);
          draftGrid[idx] = encodeGridCell(parsed.primary, codes[0] ? ('TOUR:' + codes[0]) : '');
          renderGridWeeksUI();
        };
        topRow.appendChild(add2Btn);
      }

      cell.appendChild(topRow);

      if (parsed.primary.startsWith('TOUR:') && parsed.secondary) {
        const secRow = document.createElement('div');
        secRow.className = 'week-day-second';

        const tag = document.createElement('span');
        tag.className = 'second-tag';
        tag.textContent = '2e :';
        secRow.appendChild(tag);

        const sel2 = document.createElement('select');
        sel2.innerHTML = buildSecondaryTourOptionsHTML(grille, parsed.secondary);
        sel2.onchange = e => {
          draftGrid[idx] = encodeGridCell(parsed.primary, e.target.value);
          if (!e.target.value) renderGridWeeksUI();
        };
        secRow.appendChild(sel2);

        const del2Btn = document.createElement('button');
        del2Btn.type = 'button';
        del2Btn.className = 'btn btn-danger btn-sm';
        del2Btn.textContent = '✕';
        del2Btn.onclick = () => {
          draftGrid[idx] = encodeGridCell(parsed.primary, '');
          renderGridWeeksUI();
        };
        secRow.appendChild(del2Btn);

        cell.appendChild(secRow);
      }

      list.appendChild(cell);
    }
    card.appendChild(list);
    gridWeeksContainer.appendChild(card);
  }
}

export function loadGrilleIntoEditor(id) {
  ensureElements();
  const g = getGrilleById(id);
  if (!g) {
    editingGrilleId = null;
    document.getElementById('grilleName').value = '';
    grilleWeeksCount.value = '6';
    document.getElementById('grilleValidFrom').value = '';
    document.getElementById('grilleValidTo').value = '';
    const noEndEl = document.getElementById('grilleNoEnd');
    if (noEndEl) { noEndEl.checked = true; syncGrilleNoEndUI(); }
    draftGrid = [];
    gridWeeksContainer.innerHTML = '<div style="font-size:13px; color:#6b7280; text-align:center; padding:14px;">Aucune grille enregistrée. Clique sur <strong>+ Nouvelle (vide)</strong> ou <strong>📥 Importer une grille</strong> pour commencer.</div>';
    return;
  }
  editingGrilleId = g.id;
  grilleSelect.value = g.id;
  toursGrilleSelect.value = g.id;
  document.getElementById('grilleName').value = g.name || '';
  const wc = Math.max(1, Math.min(52, Number(g.weeksCount) || 7));
  grilleWeeksCount.value = String(wc);
  document.getElementById('grilleValidFrom').value = g.validFrom || '';
  document.getElementById('grilleValidTo').value = g.validTo || '';
  const noEndEl = document.getElementById('grilleNoEnd');
  if (noEndEl) {
    noEndEl.checked = !g.validTo;
    syncGrilleNoEndUI();
  }

  draftGrid = Array.isArray(g.grid) ? [...g.grid] : [];
  resizeDraftGrid(wc);
  renderGridWeeksUI();
}

export function initGrillesModule(deps = {}) {
  if (typeof deps.showToast === 'function') showToastFn = deps.showToast;
  if (typeof deps.renderCatalogList === 'function') renderCatalogListFn = deps.renderCatalogList;
  if (typeof deps.renderAnchorsList === 'function') renderAnchorsListFn = deps.renderAnchorsList;
  if (typeof deps.rerenderVisibleMonths === 'function') rerenderVisibleMonthsFn = deps.rerenderVisibleMonths;

  ensureElements();
  if (isInitialized) return;
  isInitialized = true;

  if (grilleSelect) {
    grilleSelect.addEventListener('change', () => {
      loadGrilleIntoEditor(grilleSelect.value);
      renderCatalogListFn();
    });
  }

  if (toursGrilleSelect) {
    toursGrilleSelect.addEventListener('change', () => {
      editingGrilleId = toursGrilleSelect.value;
      if (grilleSelect) grilleSelect.value = editingGrilleId;
      loadGrilleIntoEditor(editingGrilleId);
      renderCatalogListFn();
    });
  }

  if (grilleWeeksCount) {
    grilleWeeksCount.addEventListener('change', () => {
      const wc = Math.max(1, Math.min(52, Number(grilleWeeksCount.value) || 1));
      grilleWeeksCount.value = String(wc);
      renderGridWeeksUI();
    });
  }

  const btnNewGrille = document.getElementById('btnNewGrille');
  if (btnNewGrille) {
    btnNewGrille.addEventListener('click', () => {
      const newId = 'g_' + Date.now();
      const newGrille = {
        id: newId,
        name: `Grille ${state.grilles.length + 1}`,
        weeksCount: 6,
        validFrom: '',
        validTo: '',
        grid: Array(42).fill('EMPTY'),
        tours: []
      };
      state.grilles.push(newGrille);
      saveState();
      editingGrilleId = newId;
      populateGrilleSelects();
      loadGrilleIntoEditor(newId);
      renderCatalogListFn();
      showToastFn('Nouvelle grille créée (remplis ses tournées dans l\'onglet Tournées)');
    });
  }

  const btnDupGrille = document.getElementById('btnDupGrille');
  if (btnDupGrille) {
    btnDupGrille.addEventListener('click', () => {
      const src = getGrilleById(editingGrilleId);
      if (!src) return;
      const baseName = (document.getElementById('grilleName').value || src.name || 'Grille').trim();
      const proposed = `${baseName} (copie)`;
      const chosenName = prompt('Nom de la nouvelle grille dupliquée :', proposed);
      if (chosenName === null) return;
      const finalName = chosenName.trim() || proposed;

      const wc = Math.max(1, Math.min(52, Number(grilleWeeksCount.value) || src.weeksCount || 7));
      resizeDraftGrid(wc);

      const stamp = Date.now();
      const newId = 'g_' + stamp;
      const clonedTours = (src.tours || []).map((t, idx) => {
        const copy = deepClone(t);
        copy.id = `t_${copy.code || 'T'}_${stamp}_${idx}`;
        return copy;
      });

      const dupGrille = {
        id: newId,
        name: finalName,
        weeksCount: wc,
        validFrom: '',
        validTo: '',
        grid: [...draftGrid],
        tours: clonedTours
      };

      state.grilles.push(dupGrille);
      saveState();
      editingGrilleId = newId;
      populateGrilleSelects();
      loadGrilleIntoEditor(newId);
      renderCatalogListFn();
      showToastFn(`Grille "${finalName}" créée avec ${clonedTours.length} tournée(s)`);
    });
  }

  const btnDelGrille = document.getElementById('btnDelGrille');
  if (btnDelGrille) {
    btnDelGrille.addEventListener('click', () => {
      const g = getGrilleById(editingGrilleId);
      if (!g) { showToastFn('Aucune grille à supprimer'); return; }
      if (confirm(`Supprimer la grille "${g.name}" et ses tournées associées ?`)) {
        state.grilles = state.grilles.filter(x => x.id !== editingGrilleId);
        state.anchors = state.anchors.filter(a => a.grilleId !== editingGrilleId);
        saveState();
        editingGrilleId = (state.grilles[0] && state.grilles[0].id) || null;
        populateGrilleSelects();
        loadGrilleIntoEditor(editingGrilleId);
        renderAnchorsListFn();
        renderCatalogListFn();
        rerenderVisibleMonthsFn();
        showToastFn('Grille supprimée');
      }
    });
  }

  const grilleNoEndCheckbox = document.getElementById('grilleNoEnd');
  if (grilleNoEndCheckbox) {
    grilleNoEndCheckbox.addEventListener('change', syncGrilleNoEndUI);
  }

  const btnSaveGrille = document.getElementById('btnSaveGrille');
  if (btnSaveGrille) {
    btnSaveGrille.addEventListener('click', () => {
      const g = getGrilleById(editingGrilleId);
      if (!g) return;
      const noEndChecked = document.getElementById('grilleNoEnd') && document.getElementById('grilleNoEnd').checked;
      const vFrom = document.getElementById('grilleValidFrom').value || '';
      const vTo = noEndChecked ? '' : (document.getElementById('grilleValidTo').value || '');
      if (vFrom && vTo && vTo < vFrom) {
        showToastFn('La date de fin ("Au") doit être postérieure à la date de début ("Validité du")');
        return;
      }
      g.name = (document.getElementById('grilleName').value || 'Ma grille').trim();
      g.weeksCount = Math.max(1, Math.min(52, Number(grilleWeeksCount.value) || 7));
      g.validFrom = vFrom;
      g.validTo = vTo;
      resizeDraftGrid(g.weeksCount);
      g.grid = [...draftGrid];

      saveState();
      populateGrilleSelects();
      renderAnchorsListFn();
      rerenderVisibleMonthsFn();
      showToastFn(`Grille "${g.name}" enregistrée`);
    });
  }
}
