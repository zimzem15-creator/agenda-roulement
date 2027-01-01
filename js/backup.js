import { deepClone } from './utils.js';
import {
  normalizeFeatures,
  normalizeRhState,
  makeDefaultState,
  state,
  saveState,
  setState,
  getGrilleById
} from './storage.js';
import { exportViaBsJson, importSharedViaBsPayload } from './viabs.js';

export function downloadJsonFile(obj, fileName) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function initBackupModule(deps) {
  const {
    showToast,
    TODAY_KEY,
    getEditingGrilleId,
    setEditingGrilleId,
    populateGrilleSelects,
    loadGrilleIntoEditor,
    renderCatalogList,
    renderAnchorsList,
    rerenderVisibleMonths,
    grilleWeeksCount,
    resizeDraftGrid,
    getDraftGrid,
    applyFeatureFlags,
    initAgendaAround,
    settingsModal
  } = deps;

  function exportSingleGrilleJson(grilleObj) {
    if (!grilleObj) {
      showToast('Aucune grille à exporter');
      return;
    }
    const payload = {
      type: 'agenda_grille_share',
      version: 1,
      exportedAt: TODAY_KEY,
      grille: {
        name: grilleObj.name,
        weeksCount: grilleObj.weeksCount,
        validFrom: grilleObj.validFrom || '',
        validTo: grilleObj.validTo || '',
        grid: deepClone(grilleObj.grid || []),
        tours: deepClone(grilleObj.tours || [])
      }
    };
    const slug = String(grilleObj.name || 'roulement').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'roulement';
    const fileName = `sauvegarde-grille-${slug}-tournees-${TODAY_KEY}.json`;
    downloadJsonFile(payload, fileName);
    showToast(`Exporté : ${fileName}`);
  }

  document.getElementById('btnExportJson').addEventListener('click', () => {
    const fileName = `sauvegarde-complete-agenda-${TODAY_KEY}.json`;
    downloadJsonFile(state, fileName);
    showToast(`Sauvegarde complète téléchargée`);
  });

  const btnExportAllGrillesEl = document.getElementById('btnExportAllGrilles');
  if (btnExportAllGrillesEl) {
    btnExportAllGrillesEl.addEventListener('click', () => {
      if (!state.grilles || !state.grilles.length) {
        showToast('Aucune grille à exporter');
        return;
      }
      const payload = {
        type: 'agenda_grilles_bundle',
        version: 1,
        exportedAt: TODAY_KEY,
        grilles: state.grilles.map(g => ({
          name: g.name,
          weeksCount: g.weeksCount,
          validFrom: g.validFrom || '',
          validTo: g.validTo || '',
          grid: deepClone(g.grid || []),
          tours: deepClone(g.tours || [])
        }))
      };
      const fileName = `sauvegarde-toutes-grilles-tournees-${TODAY_KEY}.json`;
      downloadJsonFile(payload, fileName);
      showToast(`${payload.grilles.length} grille(s) exportée(s)`);
    });
  }

  const btnExportSingleGrilleEl = document.getElementById('btnExportSingleGrille');
  if (btnExportSingleGrilleEl) {
    btnExportSingleGrilleEl.addEventListener('click', () => {
      const sel = document.getElementById('backupSingleGrilleSelect');
      const gid = sel ? sel.value : getEditingGrilleId();
      const g = gid ? state.grilles.find(x => x.id === gid) : null;
      exportSingleGrilleJson(g);
    });
  }

  const btnExportViaBsBackupEl = document.getElementById('btnExportViaBsBackup');
  if (btnExportViaBsBackupEl) {
    btnExportViaBsBackupEl.addEventListener('click', () => {
      exportViaBsJson();
    });
  }

  function importSharedGrillesBundlePayload(parsed) {
    if (!parsed || parsed.type !== 'agenda_grilles_bundle' || !Array.isArray(parsed.grilles) || !parsed.grilles.length) {
      return false;
    }
    let added = 0, updated = 0;
    let lastTargetId = getEditingGrilleId();
    parsed.grilles.forEach((incoming, idx) => {
      if (!incoming || !Array.isArray(incoming.grid)) return;
      const cleanName = (incoming.name || `Grille ${idx + 1}`).trim();
      const existing = state.grilles.find(g => g.name.toLowerCase() === cleanName.toLowerCase());
      if (existing) {
        existing.weeksCount = Math.max(1, Math.min(52, Number(incoming.weeksCount) || 7));
        existing.validFrom = incoming.validFrom || '';
        existing.validTo = incoming.validTo || '';
        existing.grid = deepClone(incoming.grid || []);
        existing.tours = deepClone(incoming.tours || []);
        lastTargetId = existing.id;
        updated++;
      } else {
        const newId = 'g_' + Date.now() + '_' + idx;
        state.grilles.push({
          id: newId,
          name: cleanName,
          weeksCount: Math.max(1, Math.min(52, Number(incoming.weeksCount) || 7)),
          validFrom: incoming.validFrom || '',
          validTo: incoming.validTo || '',
          grid: deepClone(incoming.grid || []),
          tours: deepClone(incoming.tours || [])
        });
        lastTargetId = newId;
        added++;
      }
    });
    saveState();
    setEditingGrilleId(lastTargetId || (state.grilles[0] && state.grilles[0].id) || null);
    populateGrilleSelects();
    loadGrilleIntoEditor(getEditingGrilleId());
    renderCatalogList();
    renderAnchorsList();
    rerenderVisibleMonths();
    const parts = [];
    if (added) parts.push(`${added} ajoutée(s)`);
    if (updated) parts.push(`${updated} mise(s) à jour`);
    showToast(`Grilles importées : ${parts.join(', ') || 'OK'}`);
    return true;
  }

  function importSharedGrillePayload(parsed) {
    if (!parsed || parsed.type !== 'agenda_grille_share' || !parsed.grille || !Array.isArray(parsed.grille.grid)) {
      return false;
    }
    const incoming = parsed.grille;
    const cleanName = (incoming.name || 'Grille partagée').trim();
    const existing = state.grilles.find(g => g.name.toLowerCase() === cleanName.toLowerCase());
    let targetId = null;

    if (existing && confirm(`Une grille "${existing.name}" existe déjà.\nOK = la mettre à jour avec les nouvelles tournées\nAnnuler = créer une copie séparée`)) {
      existing.weeksCount = Math.max(1, Math.min(52, Number(incoming.weeksCount) || 7));
      existing.validFrom = incoming.validFrom || '';
      existing.validTo = incoming.validTo || '';
      existing.grid = deepClone(incoming.grid || []);
      existing.tours = deepClone(incoming.tours || []);
      targetId = existing.id;
    } else {
      const newId = 'g_' + Date.now();
      const finalName = existing ? `${cleanName} (import)` : cleanName;
      state.grilles.push({
        id: newId,
        name: finalName,
        weeksCount: Math.max(1, Math.min(52, Number(incoming.weeksCount) || 7)),
        validFrom: incoming.validFrom || '',
        validTo: incoming.validTo || '',
        grid: deepClone(incoming.grid || []),
        tours: deepClone(incoming.tours || [])
      });
      targetId = newId;
    }

    saveState();
    setEditingGrilleId(targetId);
    populateGrilleSelects();
    loadGrilleIntoEditor(targetId);
    renderCatalogList();
    renderAnchorsList();
    rerenderVisibleMonths();
    showToast(`Grille "${cleanName}" importée ! Règle ton ancrage dans Ancrages.`);
    return true;
  }

  document.getElementById('btnShareGrille').addEventListener('click', async () => {
    const g = getGrilleById(getEditingGrilleId());
    if (!g) return;
    // Enregistrer les éventuelles modifs en cours de la grille avant de partager
    g.name = (document.getElementById('grilleName').value || g.name || 'Grille').trim();
    g.weeksCount = Math.max(1, Math.min(52, Number(grilleWeeksCount.value) || g.weeksCount || 7));
    const shareNoEnd = document.getElementById('grilleNoEnd') && document.getElementById('grilleNoEnd').checked;
    g.validFrom = document.getElementById('grilleValidFrom').value || '';
    g.validTo = shareNoEnd ? '' : (document.getElementById('grilleValidTo').value || '');
    resizeDraftGrid(g.weeksCount);
    g.grid = [...getDraftGrid()];
    saveState();

    const payload = {
      type: 'agenda_grille_share',
      version: 1,
      exportedAt: TODAY_KEY,
      grille: {
        name: g.name,
        weeksCount: g.weeksCount,
        validFrom: g.validFrom,
        validTo: g.validTo,
        grid: deepClone(g.grid || []),
        tours: deepClone(g.tours || [])
      }
    };

    const slug = g.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'roulement';
    const fileName = `sauvegarde-grille-${slug}-tournees-${TODAY_KEY}.json`;
    const jsonStr = JSON.stringify(payload, null, 2);
    const file = new File([jsonStr], fileName, { type: 'application/json' });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: `Grille ${g.name}`,
          text: `Grille de roulement ${g.name} (${g.weeksCount} sem., ${(g.tours || []).length} tournées) à importer dans Agenda Roulement.`,
          files: [file]
        });
        showToast('Grille partagée');
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    // Fallback téléchargement direct (.json)
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Fichier ${fileName} prêt à envoyer`);
  });

  document.getElementById('importGrilleFile').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!importSharedGrillePayload(parsed) && !importSharedGrillesBundlePayload(parsed)) {
          showToast("Ce fichier n'est pas une sauvegarde de grille");
        }
      } catch (err) {
        showToast('Fichier JSON invalide');
      }
    };
    reader.readAsText(file);
  });

  document.getElementById('importJsonFile').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (parsed && parsed.type === 'agenda_grille_share') {
          importSharedGrillePayload(parsed);
          return;
        }
        if (parsed && parsed.type === 'agenda_grilles_bundle') {
          importSharedGrillesBundlePayload(parsed);
          return;
        }
        if (parsed && parsed.type === 'agenda_viabs_share') {
          importSharedViaBsPayload(parsed);
          return;
        }
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed.grilles)) {
          state.grilles = parsed.grilles;
          state.anchors = Array.isArray(parsed.anchors) ? parsed.anchors : [];
          state.overrides = parsed.overrides || {};
          state.prevDayStates = (parsed.prevDayStates && typeof parsed.prevDayStates === 'object') ? parsed.prevDayStates : {};
          state.savedFacs = parsed.savedFacs || {};
          state.notes = parsed.notes || {};
          state.rhrDeletedRefs = Array.isArray(parsed.rhrDeletedRefs) ? parsed.rhrDeletedRefs : [];
          state.viaBs = Array.isArray(parsed.viaBs) ? parsed.viaBs : [];
          state.viaBsNoRoute = Array.isArray(parsed.viaBsNoRoute) ? parsed.viaBsNoRoute : [];
          state.viaBsNoRouteKm = (parsed.viaBsNoRouteKm && typeof parsed.viaBsNoRouteKm === 'object') ? parsed.viaBsNoRouteKm : {};
          state.viaBsHideNoRoute = parsed.viaBsHideNoRoute !== false;
          state.evsFlags = (parsed.evsFlags && typeof parsed.evsFlags === 'object') ? parsed.evsFlags : {};
          state.features = normalizeFeatures(parsed.features);
          state.rh = normalizeRhState(parsed.rh);
          saveState();
          applyFeatureFlags();
          setEditingGrilleId((state.grilles[0] && state.grilles[0].id) || null);
          initAgendaAround(new Date());
          settingsModal.classList.remove('open');
          showToast('Sauvegarde importée');
        } else {
          showToast('Format de sauvegarde non reconnu');
        }
      } catch (err) {
        showToast('Fichier JSON invalide');
      }
    };
    reader.readAsText(file);
  });

  document.getElementById('btnClearAll').addEventListener('click', () => {
    if (confirm("Tout réinitialiser et vider complètement l'application (grilles, tournées, ancrages, compteurs, agenda) ?")) {
      setState(makeDefaultState());
      saveState();
      applyFeatureFlags();
      setEditingGrilleId(null);
      initAgendaAround(new Date());
      settingsModal.classList.remove('open');
      showToast('Application réinitialisée (vide)');
    }
  });
}
