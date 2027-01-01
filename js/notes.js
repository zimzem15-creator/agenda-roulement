import { formatDateFR } from './utils.js';
import { saveState, state } from './storage.js';

let showToastFn = () => {};
let refreshDateAndNextFn = () => {};

let noteViewModal = null;
let noteViewModalTitle = null;
let noteViewModalBody = null;
let adminSavedNotesSection = null;
let adminSavedNotesList = null;
let currentNoteViewKey = null;

function ensureElements() {
  if (!noteViewModal) noteViewModal = document.getElementById('noteViewModal');
  if (!noteViewModalTitle) noteViewModalTitle = document.getElementById('noteViewModalTitle');
  if (!noteViewModalBody) noteViewModalBody = document.getElementById('noteViewModalBody');
  if (!adminSavedNotesSection) adminSavedNotesSection = document.getElementById('adminSavedNotesSection');
  if (!adminSavedNotesList) adminSavedNotesList = document.getElementById('adminSavedNotesList');
}

export function initNotesModule(deps = {}) {
  if (typeof deps.showToast === 'function') showToastFn = deps.showToast;
  if (typeof deps.refreshDateAndNext === 'function') refreshDateAndNextFn = deps.refreshDateAndNext;
  ensureElements();
}

export function getCurrentNoteViewKey() {
  return currentNoteViewKey;
}

export function getNoteViewModalBody() {
  ensureElements();
  return noteViewModalBody;
}

export function hideAdminSavedNotes() {
  ensureElements();
  if (adminSavedNotesSection) adminSavedNotesSection.style.display = 'none';
}

export function getDayNotesList(key) {
  const raw = state.notes && state.notes[key];
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map(x => (typeof x === 'string' ? x : (x && x.text ? x.text : ''))).map(s => s.trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    return raw.trim() ? [raw.trim()] : [];
  }
  if (raw && typeof raw.text === 'string' && raw.text.trim()) {
    return [raw.text.trim()];
  }
  return [];
}

export function setDayNotesList(key, list) {
  if (!state.notes) state.notes = {};
  const clean = (list || []).map(s => String(s || '').trim()).filter(Boolean);
  if (clean.length) state.notes[key] = clean;
  else delete state.notes[key];
}

export function openNoteViewModal(key) {
  ensureElements();
  currentNoteViewKey = key;
  const list = getDayNotesList(key);
  if (!list.length) {
    if (noteViewModal) noteViewModal.classList.remove('open');
    return;
  }
  if (noteViewModalTitle) noteViewModalTitle.textContent = `📌 ${formatDateFR(key)}`;
  if (noteViewModalBody) {
    noteViewModalBody.innerHTML = '';

    if (list.length > 1) {
      const tb = document.createElement('div');
      tb.className = 'note-share-toolbar';
      const lblAll = document.createElement('label');
      lblAll.className = 'checkbox-row';
      lblAll.style.fontSize = '12.5px';
      lblAll.style.fontWeight = '700';
      const chkAll = document.createElement('input');
      chkAll.type = 'checkbox';
      chkAll.className = 'note-share-chk';
      chkAll.id = 'chkNoteSelectAll';
      chkAll.checked = true;
      chkAll.addEventListener('change', () => {
        noteViewModalBody.querySelectorAll('.note-item-chk').forEach(c => { c.checked = chkAll.checked; });
      });
      lblAll.append(chkAll, document.createTextNode('Tout sélectionner'));
      tb.appendChild(lblAll);
      noteViewModalBody.appendChild(tb);
    }

    list.forEach((txt, idx) => {
      const item = document.createElement('div');
      item.className = 'saved-note-item is-open';

      const topRow = document.createElement('div');
      topRow.className = 'note-share-row';

      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.className = 'note-share-chk note-item-chk';
      chk.dataset.noteIdx = String(idx);
      chk.checked = true;
      chk.addEventListener('change', () => {
        const allBox = document.getElementById('chkNoteSelectAll');
        if (allBox) {
          const boxes = Array.from(noteViewModalBody.querySelectorAll('.note-item-chk'));
          allBox.checked = boxes.length > 0 && boxes.every(b => b.checked);
        }
      });

      const textEl = document.createElement('div');
      textEl.className = 'saved-note-text';
      textEl.style.flex = '1';
      textEl.textContent = txt;
      topRow.append(chk, textEl);

      const actionsEl = document.createElement('div');
      actionsEl.className = 'saved-note-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-primary btn-sm';
      editBtn.textContent = '✏️ Modifier';

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger btn-sm';
      delBtn.textContent = '🗑️ Supprimer';

      actionsEl.append(editBtn, delBtn);
      item.append(topRow, actionsEl);

      delBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const cur = getDayNotesList(key);
        cur.splice(idx, 1);
        setDayNotesList(key, cur);
        saveState();
        refreshDateAndNextFn(key);
        if (cur.length) openNoteViewModal(key);
        else if (noteViewModal) noteViewModal.classList.remove('open');
        showToastFn('Élément supprimé');
      });

      editBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        item.innerHTML = '';
        const editRow = document.createElement('div');
        editRow.className = 'saved-note-edit-row';
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.value = txt;

        const btnBar = document.createElement('div');
        btnBar.style.display = 'flex';
        btnBar.style.gap = '6px';
        btnBar.style.justifyContent = 'flex-end';

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'btn btn-secondary btn-sm';
        cancelBtn.textContent = 'Annuler';
        cancelBtn.addEventListener('click', (e2) => {
          e2.stopPropagation();
          openNoteViewModal(key);
        });

        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'btn btn-primary btn-sm';
        saveBtn.textContent = 'Enregistrer';
        saveBtn.addEventListener('click', (e2) => {
          e2.stopPropagation();
          const newVal = (inp.value || '').trim();
          const cur = getDayNotesList(key);
          if (newVal) cur[idx] = newVal;
          else cur.splice(idx, 1);
          setDayNotesList(key, cur);
          saveState();
          refreshDateAndNextFn(key);
          if (cur.length) openNoteViewModal(key);
          else if (noteViewModal) noteViewModal.classList.remove('open');
          showToastFn('Élément modifié');
        });

        btnBar.append(cancelBtn, saveBtn);
        editRow.append(inp, btnBar);
        item.appendChild(editRow);
        inp.focus();
      });

      noteViewModalBody.appendChild(item);
    });
  }
  if (noteViewModal) noteViewModal.classList.add('open');
}

export function renderAdminSavedNotes(key) {
  ensureElements();
  if (!adminSavedNotesSection || !adminSavedNotesList) return;
  const list = getDayNotesList(key);
  adminSavedNotesList.innerHTML = '';
  if (!list.length) {
    adminSavedNotesSection.style.display = 'none';
    return;
  }
  adminSavedNotesSection.style.display = 'flex';
  list.forEach((txt, idx) => {
    const item = document.createElement('div');
    item.className = 'saved-note-item';

    const textEl = document.createElement('div');
    textEl.className = 'saved-note-text';
    textEl.textContent = txt;

    const actionsEl = document.createElement('div');
    actionsEl.className = 'saved-note-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn btn-primary btn-sm';
    editBtn.textContent = '✏️ Modifier';

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-danger btn-sm';
    delBtn.textContent = '🗑️ Supprimer';

    actionsEl.append(editBtn, delBtn);
    item.append(textEl, actionsEl);

    item.addEventListener('click', (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest('button, input')) return;
      item.classList.toggle('is-open');
    });

    delBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const cur = getDayNotesList(key);
      cur.splice(idx, 1);
      setDayNotesList(key, cur);
      saveState();
      refreshDateAndNextFn(key);
      renderAdminSavedNotes(key);
      showToastFn('Élément supprimé');
    });

    editBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      item.innerHTML = '';
      const editRow = document.createElement('div');
      editRow.className = 'saved-note-edit-row';
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.value = txt;
      const btnBar = document.createElement('div');
      btnBar.style.display = 'flex';
      btnBar.style.gap = '6px';
      btnBar.style.justifyContent = 'flex-end';

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn btn-secondary btn-sm';
      cancelBtn.textContent = 'Annuler';
      cancelBtn.addEventListener('click', (e2) => {
        e2.stopPropagation();
        renderAdminSavedNotes(key);
      });

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'btn btn-primary btn-sm';
      saveBtn.textContent = 'Enregistrer';
      saveBtn.addEventListener('click', (e2) => {
        e2.stopPropagation();
        const newVal = (inp.value || '').trim();
        const cur = getDayNotesList(key);
        if (newVal) cur[idx] = newVal;
        else cur.splice(idx, 1);
        setDayNotesList(key, cur);
        saveState();
        refreshDateAndNextFn(key);
        renderAdminSavedNotes(key);
        showToastFn('Élément modifié');
      });

      btnBar.append(cancelBtn, saveBtn);
      editRow.append(inp, btnBar);
      item.appendChild(editRow);
      inp.focus();
    });

    adminSavedNotesList.appendChild(item);
  });
}
