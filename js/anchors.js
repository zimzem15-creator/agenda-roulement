import { DAYS_FULL_MON } from './constants.js';
import {
  addDays,
  formatDateFR,
  formatDateShortFR,
  fromKey,
  mondayIndex,
  toKey
} from './utils.js';
import { getGrilleById, parseGridCell, saveState, state } from './storage.js';
import { isDateWithinGrilleValidity } from './roulement.js';

let anchorsApi;

export function renderAnchorsList(...args) {
  return anchorsApi.renderAnchorsList(...args);
}

export function initAnchorsModule({ showToast, rerenderVisibleMonths, TODAY_KEY }) {
  const anchorsListContainer = document.getElementById('anchorsListContainer');
  const anchorModal = document.getElementById('anchorModal');
  const ancStartDate = document.getElementById('ancStartDate');
  const ancGrilleId = document.getElementById('ancGrilleId');
  const ancStartWeek = document.getElementById('ancStartWeek');
  const ancStartDay = document.getElementById('ancStartDay');
  const ancPreviewBox = document.getElementById('ancPreviewBox');

  let editingAnchorId = null;

  function renderAnchorsList() {
    anchorsListContainer.innerHTML = '';
    const sorted = [...state.anchors].sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));

    if (!sorted.length) {
      anchorsListContainer.innerHTML = '<div style="font-size:13px; color:#6b7280; text-align:center; padding:12px;">Aucun point d\'ancrage. Ajoute-en un pour faire démarrer une grille.</div>';
      return;
    }

    sorted.forEach((anc, i) => {
      const g = getGrilleById(anc.grilleId);
      const nextAnc = sorted[i + 1];
      const item = document.createElement('div');
      item.className = 'list-item';

      const info = document.createElement('div');
      info.className = 'list-item-info';
      const endInfo = nextAnc ? `jusqu'au ${formatDateShortFR(toKey(addDays(fromKey(nextAnc.startDate), -1)))}` : 'en continu';
      info.innerHTML = `
        <div class="list-item-title">⚓ Dès le ${formatDateShortFR(anc.startDate)} → ${g ? g.name : '?'}</div>
        <div class="list-item-sub">Départ : <strong>${DAYS_FULL_MON[anc.startDay || 0]} de la Semaine ${anc.startWeek}</strong> (${endInfo})</div>
      `;

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-primary btn-sm';
      editBtn.textContent = 'Éditer';
      editBtn.onclick = () => openAnchorModal(anc.id);

      item.append(info, editBtn);
      anchorsListContainer.appendChild(item);
    });
  }

  function populateAncWeekSelect(grilleId, selectedWeek) {
    const g = getGrilleById(grilleId);
    const wc = (g && g.weeksCount) || 1;
    ancStartWeek.innerHTML = '';
    for (let w = 1; w <= wc; w++) {
      const o = document.createElement('option');
      o.value = String(w);
      o.textContent = `Semaine ${w}`;
      ancStartWeek.appendChild(o);
    }
    ancStartWeek.value = String(Math.max(1, Math.min(wc, Number(selectedWeek) || 1)));
    updateAnchorPreview();
  }

  function updateAnchorPreview() {
    const dtStr = ancStartDate.value;
    const g = getGrilleById(ancGrilleId.value);
    const wk = Number(ancStartWeek.value) || 1;
    const dy = Number(ancStartDay.value) || 0;
    if (!dtStr || !g) { ancPreviewBox.textContent = ''; return; }
    const cellIdx = (wk - 1) * 7 + dy;
    const cellVal = g.grid && g.grid[cellIdx] ? g.grid[cellIdx] : 'EMPTY';
    const parsed = parseGridCell(cellVal);
    let contentTxt = 'Rien / Fin de nuit';
    if (parsed.primary.startsWith('STATUS:')) contentTxt = parsed.primary.slice(7);
    else if (parsed.primary.startsWith('TOUR:')) {
      contentTxt = parsed.primary.slice(5) + (parsed.secondary ? ' + ' + parsed.secondary.slice(5) : '');
    }
    let valNote = '';
    if (g.validFrom || g.validTo) {
      const fromTxt = g.validFrom ? formatDateFR(g.validFrom) : '…';
      const toTxt = g.validTo ? formatDateFR(g.validTo) : '…';
      valNote = ` <br>📅 Validité de la grille : du <strong>${fromTxt}</strong> au <strong>${toTxt}</strong>.`;
      if (!isDateWithinGrilleValidity(g, dtStr)) {
        valNote += ` <span style="color:#dc2626; font-weight:700;">⚠️ Attention : la date d'ancrage est en dehors de cette validité.</span>`;
      }
    }
    ancPreviewBox.innerHTML = `Le <strong>${formatDateFR(dtStr)}</strong> démarrera sur <strong>${DAYS_FULL_MON[dy]} de la Semaine ${wk}</strong> de la grille <strong>${g.name}</strong> (${contentTxt}), puis défilera jour après jour dans sa période de validité.${valNote}`;
  }

  function openAnchorModal(ancId) {
    if (!state.grilles.length) {
      showToast("Crée ou importe d'abord une grille dans l'onglet Grilles");
      return;
    }
    editingAnchorId = ancId;
    ancGrilleId.innerHTML = '';
    state.grilles.forEach(g => {
      const o = document.createElement('option');
      o.value = g.id;
      o.textContent = `${g.name} (${g.weeksCount} sem.)`;
      ancGrilleId.appendChild(o);
    });

    const delBtn = document.getElementById('btnAncDelete');
    if (ancId) {
      const anc = state.anchors.find(a => a.id === ancId);
      document.getElementById('anchorModalTitle').textContent = 'Modifier le point d\'ancrage';
      ancStartDate.value = anc.startDate || TODAY_KEY;
      ancGrilleId.value = anc.grilleId;
      populateAncWeekSelect(anc.grilleId, anc.startWeek || 1);
      ancStartDay.value = String(anc.startDay || 0);
      delBtn.style.display = 'inline-block';
    } else {
      document.getElementById('anchorModalTitle').textContent = 'Nouveau point d\'ancrage';
      ancStartDate.value = TODAY_KEY;
      ancGrilleId.value = state.grilles[0].id;
      populateAncWeekSelect(state.grilles[0].id, 1);
      ancStartDay.value = String(mondayIndex(new Date()));
      delBtn.style.display = 'none';
    }
    updateAnchorPreview();
    anchorModal.classList.add('open');
  }

  document.getElementById('btnAddAnchor').addEventListener('click', () => openAnchorModal(null));
  ancGrilleId.addEventListener('change', () => populateAncWeekSelect(ancGrilleId.value, ancStartWeek.value));
  ancStartDate.addEventListener('change', updateAnchorPreview);
  ancStartWeek.addEventListener('change', updateAnchorPreview);
  ancStartDay.addEventListener('change', updateAnchorPreview);

  document.getElementById('btnAncSave').addEventListener('click', () => {
    const dt = ancStartDate.value;
    if (!dt) { showToast('Choisis une date de début'); return; }
    const obj = {
      id: editingAnchorId || ('anc_' + Date.now()),
      startDate: dt,
      grilleId: ancGrilleId.value,
      startWeek: Number(ancStartWeek.value) || 1,
      startDay: Number(ancStartDay.value) || 0
    };
    if (editingAnchorId) {
      const idx = state.anchors.findIndex(a => a.id === editingAnchorId);
      if (idx >= 0) state.anchors[idx] = obj;
      else state.anchors.push(obj);
    } else {
      state.anchors.push(obj);
    }
    saveState();
    renderAnchorsList();
    rerenderVisibleMonths();
    anchorModal.classList.remove('open');
    showToast('Point d\'ancrage enregistré');
  });

  document.getElementById('btnAncDelete').addEventListener('click', () => {
    if (!editingAnchorId) return;
    if (confirm('Supprimer ce point d\'ancrage ?')) {
      state.anchors = state.anchors.filter(a => a.id !== editingAnchorId);
      saveState();
      renderAnchorsList();
      rerenderVisibleMonths();
      anchorModal.classList.remove('open');
      showToast('Point d\'ancrage supprimé');
    }
  });

  anchorsApi = { renderAnchorsList };
}
