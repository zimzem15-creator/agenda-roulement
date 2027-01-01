import { state, getGrilleById, parseGridCell, normalizeDayData } from './storage.js';
import { toKey, fromKey, resolveTourInGrille } from './utils.js';

  // =========================================================================
  // 4. OUTILS DATES & RÉSOLUTION PAR POINTS D'ANCRAGE
  // =========================================================================
  export function isDateWithinGrilleValidity(grille, dateKey) {
    if (!grille) return false;
    if (grille.validFrom && dateKey < grille.validFrom) return false;
    if (grille.validTo && dateKey > grille.validTo) return false;
    return true;
  }

  // Renvoie le point d'ancrage actif pour dateKey, en respectant la période de validité (validFrom / validTo) de chaque grille
  export function getActiveAnchorForKey(dateKey) {
    const sorted = [...state.anchors]
      .filter(a => a && a.startDate)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
    let chosen = null;
    for (const a of sorted) {
      if (a.startDate <= dateKey) {
        const g = getGrilleById(a.grilleId);
        if (g && isDateWithinGrilleValidity(g, dateKey)) {
          chosen = a;
        }
      } else {
        break;
      }
    }
    return chosen;
  }

  export function getExactAnchorOnKey(dateKey) {
    return state.anchors.find(a => a.startDate === dateKey) || null;
  }

  export function getCycleEntry(dateObj) {
    const key = toKey(dateObj);
    const anchor = getActiveAnchorForKey(key);
    // Règle stricte : avant le 1er point d'ancrage ou hors période de validité de la grille, rien n'est rempli
    if (!anchor) return { kind: 'EMPTY' };

    const grille = getGrilleById(anchor.grilleId);
    if (!grille || !grille.grid || !grille.grid.length) return { kind: 'EMPTY' };
    if (!isDateWithinGrilleValidity(grille, key)) return { kind: 'EMPTY' };

    const totalDays = (grille.weeksCount || 1) * 7;
    const anchorDateObj = fromKey(anchor.startDate);
    const anchorUTC = Date.UTC(anchorDateObj.getFullYear(), anchorDateObj.getMonth(), anchorDateObj.getDate());
    const targetUTC = Date.UTC(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
    const diffDays = Math.round((targetUTC - anchorUTC) / 86400000);
    if (diffDays < 0) return { kind: 'EMPTY' };

    const startWeekZero = Math.max(0, Math.min((grille.weeksCount || 1) - 1, (anchor.startWeek || 1) - 1));
    const startDayZero = Math.max(0, Math.min(6, Number(anchor.startDay) || 0));
    const startIdx = startWeekZero * 7 + startDayZero;

    const idx = (startIdx + diffDays) % totalDays;
    const parsed = parseGridCell(grille.grid[idx] || 'EMPTY');

    if (parsed.primary.startsWith('STATUS:')) {
      return { kind: 'STATUS', code: parsed.primary.slice(7) };
    }
    if (parsed.primary.startsWith('TOUR:')) {
      const tours = [];
      const t1 = resolveTourInGrille(grille, parsed.primary.slice(5), dateObj);
      if (t1) tours.push(t1);
      if (parsed.secondary && parsed.secondary.startsWith('TOUR:')) {
        const t2 = resolveTourInGrille(grille, parsed.secondary.slice(5), dateObj);
        if (t2) tours.push(t2);
      }
      if (tours.length) return { kind: 'TOURS', tours };
    }
    return { kind: 'EMPTY' };
  }

  export function getDayData(dateObj) {
    const key = toKey(dateObj);
    if (state.overrides[key]) return normalizeDayData(state.overrides[key]);
    return normalizeDayData(getCycleEntry(dateObj));
  }

  export function parseCvList(raw) {
    if (!raw) return [];
    return String(raw).trim().split(/[\s,;·]+/).map(s => s.trim().toUpperCase()).filter(Boolean);
  }

  export function parseTrainMassTonnes(step) {
    if (!step || step.type !== 'TRAIN') return 0;
    if (step.hlp || step.tm) return 0;
    const raw = String(step.mass || '').trim().replace(/t$/i, '').replace(',', '.').replace(/\s+/g, '');
    if (!raw) return 0;
    const n = Number(raw);
    return (isFinite(n) && n > 0) ? n : 0;
  }

  export function formatTkmVal(tkm) {
    const v = Number(tkm) || 0;
    if (v <= 0) return '0 t·km';
    if (v >= 1000000) {
      return `${(v / 1000000).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Mt·km`;
    }
    return `${Math.round(v).toLocaleString('fr-FR')} t·km`;
  }

  export function formatCompoLine(step) {
    if (!step) return '';
    const em1 = String(step.loc || '').trim().toUpperCase();
    const em2 = step.um ? String(step.loc2 || '').trim().toUpperCase() : '';
    const cvArr = step.cv ? parseCvList(step.cvList) : [];

    const emParts = [];
    if (em1 && em2) emParts.push(`UM ${em1}/${em2}`);
    else if (em1) emParts.push(`EM ${em1}`);
    else if (em2) emParts.push(`EM ${em2}`);

    if (cvArr.length) emParts.push(`CV : ${cvArr.join(' · ')}`);

    if (step.hlp) {
      return emParts.length ? `HLP — ${emParts.join(' • ')}` : 'HLP';
    }
    if (step.tm) {
      return emParts.length ? `TM — ${emParts.join(' • ')}` : 'TM';
    }

    const loadParts = [];
    if (step.wagons && String(step.wagons).trim()) {
      const w = String(step.wagons).trim();
      loadParts.push(/v$/i.test(w) ? w : w + 'v');
    }
    if (step.length && String(step.length).trim()) {
      const l = String(step.length).trim();
      loadParts.push(/m$/i.test(l) ? l : l + 'm');
    }
    if (step.mass && String(step.mass).trim()) {
      const m = String(step.mass).trim();
      loadParts.push(/t$/i.test(m) ? m : m + 't');
    }
    if (step.kvb && String(step.kvb).trim()) loadParts.push(String(step.kvb).trim());

    const all = [];
    if (emParts.length) all.push(emParts.join(' • '));
    if (loadParts.length) all.push(loadParts.join(' '));
    return all.join('  |  ');
  }

  export function normalizeStationCode(raw) {
    const clean = String(raw || '').trim().toUpperCase();
    if (!clean) return '';
    return clean.split(/\s+/)[0] || '';
  }

  export function makeViaBsRouteKey(a, b) {
    const na = normalizeStationCode(a);
    const nb = normalizeStationCode(b);
    if (!na || !nb) return '';
    return [na, nb].sort((x, y) => x.localeCompare(y, 'fr')).join('__');
  }

  export function ensureViaBsList() {
    if (!Array.isArray(state.viaBs)) state.viaBs = [];
    return state.viaBs;
  }

  export function ensureViaBsNoRouteList() {
    if (!Array.isArray(state.viaBsNoRoute)) state.viaBsNoRoute = [];
    return state.viaBsNoRoute;
  }

  export function isViaBsHideNoRouteEnabled() {
    return state.viaBsHideNoRoute !== false;
  }

  export function isRouteMarkedNoViaBs(orig, dest) {
    const rk = makeViaBsRouteKey(orig, dest);
    if (!rk) return false;
    return ensureViaBsNoRouteList().includes(rk);
  }

  export function parseOptionalKm(raw) {
    if (raw === null || raw === undefined || raw === '') return null;
    const n = Number(String(raw).replace(',', '.').trim());
    if (!isFinite(n) || n <= 0) return null;
    return Math.round(n * 10) / 10;
  }

  export function formatKmVal(km) {
    const n = parseOptionalKm(km);
    if (n === null) return '';
    return Number.isInteger(n) ? `${n.toLocaleString('fr-FR')} km` : `${n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
  }

  export function ensureViaBsNoRouteKmMap() {
    if (!state.viaBsNoRouteKm || typeof state.viaBsNoRouteKm !== 'object') state.viaBsNoRouteKm = {};
    return state.viaBsNoRouteKm;
  }

  export function getRouteNoViaBsKm(orig, dest) {
    const rk = makeViaBsRouteKey(orig, dest);
    if (!rk) return null;
    return parseOptionalKm(ensureViaBsNoRouteKmMap()[rk]);
  }

  export function setRouteNoViaBsKm(orig, dest, kmVal) {
    const rk = makeViaBsRouteKey(orig, dest);
    if (!rk) return;
    const map = ensureViaBsNoRouteKmMap();
    const parsed = parseOptionalKm(kmVal);
    if (parsed !== null) map[rk] = parsed;
    else delete map[rk];
  }

  export function setRouteNoViaBs(orig, dest, flag) {
    const rk = makeViaBsRouteKey(orig, dest);
    if (!rk) return;
    const arr = ensureViaBsNoRouteList();
    if (flag) {
      if (!arr.includes(rk)) arr.push(rk);
    } else {
      state.viaBsNoRoute = arr.filter(x => x !== rk);
    }
  }

  export function getEffectiveTrainKm(stepObj) {
    if (!stepObj || stepObj.type !== 'TRAIN') return null;
    const direct = parseOptionalKm(stepObj.km);
    if (direct !== null) return direct;
    const orig = normalizeStationCode(stepObj.orig);
    const dest = normalizeStationCode(stepObj.dest);
    if (!orig || !dest) return null;
    const vLbl = String(stepObj.viaBs || '').trim();
    if (vLbl) {
      const matches = getViaBsForRoute(orig, dest);
      const found = matches.find(m => String(m.label || '').trim().toUpperCase() === vLbl.toUpperCase());
      if (found) {
        const mKm = parseOptionalKm(found.km);
        if (mKm !== null) return mKm;
      }
    }
    if (isRouteMarkedNoViaBs(orig, dest)) {
      return getRouteNoViaBsKm(orig, dest);
    }
    return null;
  }

  export function getViaBsForRoute(orig, dest) {
    const rk = makeViaBsRouteKey(orig, dest);
    if (!rk) return [];
    return ensureViaBsList()
      .filter(it => it && makeViaBsRouteKey(it.orig, it.dest) === rk)
      .sort((a, b) => (Number(b.usageCount) || 0) - (Number(a.usageCount) || 0) || String(a.label || '').localeCompare(String(b.label || ''), 'fr'));
  }
