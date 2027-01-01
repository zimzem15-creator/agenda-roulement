import { deepClone } from './utils.js';

// =========================================================================
// 3. STOCKAGE LOCAL
// =========================================================================
export const APP_VERSION = 'V1.17';
export const STORAGE_KEY = 'agenda_roulement_v11';

export function makeDefaultFeatures() {
  return {
    rhCounters: true,
    rgEst: true,
    rh077: true,
    viaBs: true,
    compoKvb: true,
    notes: true,
    kmFret: true,
    pointage3132: true
  };
}

export function normalizeFeatures(raw) {
  const def = makeDefaultFeatures();
  if (!raw || typeof raw !== 'object') return def;
  return {
    rhCounters: raw.rhCounters !== false,
    rgEst: raw.rgEst !== false,
    rh077: raw.rh077 !== false,
    viaBs: raw.viaBs !== false,
    compoKvb: raw.compoKvb !== false,
    notes: raw.notes !== false,
    kmFret: raw.kmFret !== false,
    pointage3132: raw.pointage3132 !== false
  };
}

export function normalizeLegacySteps(steps) {
  if (!Array.isArray(steps)) return [];
  const out = [];
  let pendingPC = false;
  steps.forEach(s => {
    if (s.type === 'PC') pendingPC = true;
    else if (s.type === 'VAR') {
      if (out.length && out[out.length - 1].type === 'TRAIN') out[out.length - 1].varAfter = true;
      else out.push({ type: 'VAR' });
    } else if (s.type === 'TRAIN') {
      const copy = deepClone(s);
      if (pendingPC) { copy.pcBefore = true; pendingPC = false; }
      out.push(copy);
    } else {
      if (pendingPC) { out.push({ type: 'PC' }); pendingPC = false; }
      out.push(deepClone(s));
    }
  });
  if (pendingPC) out.push({ type: 'PC' });
  return out;
}

export function makeDefaultRhState() {
  return {
    initialized: false,
    alsaceMoselle: false,
    startDate: '',
    initRfItems: {},
    rpAnchors: {},
    rmAnchors: {},
    caAnchors: {},
    rfAnchors: {},
    rmInitRem: {},
    caInitRem: {},
    rmCarry: {},
    caCarry: {},
    rfAdjust: {},
    rgOfficial: {},
    rgAcquiredDates: {},
    ahTaken: {},
    jfc1Taken: {},
    jfc2Taken: {},
    ahAdjust: {},
    jfcAdjust: {},
    caExtra: {},
    cet: {
      currentBase: 0,
      finalSavedBase: 0,
      finalBonusBase: 0,
      transfers: [],
      yearBonus: {},
      yearSavedManual: {}
    },
    rgEst: {
      refDate: '',
      rrMin: 0,
      rxMin: 0,
      raMin: 0,
      rgMin: 0,
      rgDays: 0,
      nightMidMin: 0,
      nightPerMin: 0,
      nightMidReached: false,
      nightPerReached: false,
      nightThresholdReached: false,
      casC: false,
      rrSeuil: 1404,
      rxSeuil: 936,
      raSeuil: 936,
      nightMidSeuil: 9360,
      nightPerSeuil: 18000,
      rgUnit: 468
    },
    alerts: {
      enabled: false,
      amplitude: true,
      coupure: true,
      reposRes: true,
      rhr: true,
      rp: true,
      gpt: true
    }
  };
}

export function normalizeRhState(rawRh) {
  const def = makeDefaultRhState();
  if (!rawRh || typeof rawRh !== 'object') return def;
  return {
    initialized: !!rawRh.initialized,
    alsaceMoselle: !!rawRh.alsaceMoselle,
    startDate: typeof rawRh.startDate === 'string' ? rawRh.startDate : '',
    initRfItems: rawRh.initRfItems && typeof rawRh.initRfItems === 'object' ? rawRh.initRfItems : {},
    rpAnchors: rawRh.rpAnchors && typeof rawRh.rpAnchors === 'object' ? rawRh.rpAnchors : {},
    rmAnchors: rawRh.rmAnchors && typeof rawRh.rmAnchors === 'object' ? rawRh.rmAnchors : {},
    caAnchors: rawRh.caAnchors && typeof rawRh.caAnchors === 'object' ? rawRh.caAnchors : {},
    rfAnchors: {},
    rmInitRem: rawRh.rmInitRem && typeof rawRh.rmInitRem === 'object' ? rawRh.rmInitRem : {},
    caInitRem: rawRh.caInitRem && typeof rawRh.caInitRem === 'object' ? rawRh.caInitRem : {},
    rmCarry: rawRh.rmCarry && typeof rawRh.rmCarry === 'object' ? rawRh.rmCarry : {},
    caCarry: rawRh.caCarry && typeof rawRh.caCarry === 'object' ? rawRh.caCarry : {},
    rfAdjust: {},
    rgOfficial: rawRh.rgOfficial && typeof rawRh.rgOfficial === 'object' ? rawRh.rgOfficial : {},
    rgAcquiredDates: rawRh.rgAcquiredDates && typeof rawRh.rgAcquiredDates === 'object' ? rawRh.rgAcquiredDates : {},
    ahTaken: rawRh.ahTaken && typeof rawRh.ahTaken === 'object' ? rawRh.ahTaken : {},
    jfc1Taken: rawRh.jfc1Taken && typeof rawRh.jfc1Taken === 'object' ? rawRh.jfc1Taken : {},
    jfc2Taken: rawRh.jfc2Taken && typeof rawRh.jfc2Taken === 'object' ? rawRh.jfc2Taken : {},
    ahAdjust: {},
    jfcAdjust: {},
    caExtra: rawRh.caExtra && typeof rawRh.caExtra === 'object' ? rawRh.caExtra : {},
    cet: Object.assign({
      currentBase: 0,
      finalSavedBase: 0,
      finalBonusBase: 0,
      transfers: [],
      yearBonus: {},
      yearSavedManual: {}
    }, (rawRh.cet && typeof rawRh.cet === 'object') ? rawRh.cet : {}, {
      transfers: Array.isArray(rawRh.cet && rawRh.cet.transfers) ? rawRh.cet.transfers : [],
      yearBonus: (rawRh.cet && rawRh.cet.yearBonus && typeof rawRh.cet.yearBonus === 'object') ? rawRh.cet.yearBonus : {},
      yearSavedManual: (rawRh.cet && rawRh.cet.yearSavedManual && typeof rawRh.cet.yearSavedManual === 'object') ? rawRh.cet.yearSavedManual : {}
    }),
    rgEst: Object.assign({}, def.rgEst, (rawRh.rgEst && typeof rawRh.rgEst === 'object') ? rawRh.rgEst : {}),
    alerts: Object.assign({}, def.alerts, (rawRh.alerts && typeof rawRh.alerts === 'object') ? rawRh.alerts : {})
  };
}

export function makeDefaultState() {
  return {
    grilles: [],
    anchors: [],
    overrides: {},
    prevDayStates: {},
    savedFacs: {},
    notes: {},
    rhrDeletedRefs: [],
    viaBs: [],
    viaBsNoRoute: [],
    viaBsNoRouteKm: {},
    viaBsHideNoRoute: true,
    evsFlags: {},
    features: makeDefaultFeatures(),
    rh: makeDefaultRhState()
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.grilles)) {
        return {
          grilles: parsed.grilles,
          anchors: Array.isArray(parsed.anchors) ? parsed.anchors : [],
          overrides: parsed.overrides || {},
          prevDayStates: (parsed.prevDayStates && typeof parsed.prevDayStates === 'object') ? parsed.prevDayStates : {},
          savedFacs: parsed.savedFacs || {},
          notes: parsed.notes || {},
          rhrDeletedRefs: Array.isArray(parsed.rhrDeletedRefs) ? parsed.rhrDeletedRefs : [],
          viaBs: Array.isArray(parsed.viaBs) ? parsed.viaBs : [],
          viaBsNoRoute: Array.isArray(parsed.viaBsNoRoute) ? parsed.viaBsNoRoute : [],
          viaBsNoRouteKm: (parsed.viaBsNoRouteKm && typeof parsed.viaBsNoRouteKm === 'object') ? parsed.viaBsNoRouteKm : {},
          viaBsHideNoRoute: parsed.viaBsHideNoRoute !== false,
          evsFlags: (parsed.evsFlags && typeof parsed.evsFlags === 'object') ? parsed.evsFlags : {},
          features: normalizeFeatures(parsed.features),
          rh: normalizeRhState(parsed.rh)
        };
      }
    }
  } catch (e) {}
  return makeDefaultState();
}

export let state = loadState();

export function getFeatures() {
  if (!state.features || typeof state.features !== 'object') {
    state.features = makeDefaultFeatures();
  }
  return state.features;
}

export function isFeatureEnabled(key) {
  return getFeatures()[key] !== false;
}

let storageErrorHandler = null;

export function setStorageErrorHandler(handler) {
  storageErrorHandler = handler;
}

export function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    if (storageErrorHandler) storageErrorHandler('Erreur de sauvegarde locale');
  }
}

export function getGrilleById(id) {
  return state.grilles.find(g => g.id === id) || state.grilles[0] || null;
}

export function getUniqueTourCodesForGrille(grille) {
  if (!grille || !Array.isArray(grille.tours)) return [];
  return Array.from(new Set(grille.tours.map(t => t.code))).sort();
}

export function parseGridCell(cellStr) {
  if (!cellStr || cellStr === 'EMPTY') return { primary: 'EMPTY', secondary: '' };
  const parts = String(cellStr).split('|');
  return { primary: parts[0] || 'EMPTY', secondary: parts[1] || '' };
}

export function encodeGridCell(primary, secondary) {
  if (!primary || primary === 'EMPTY') return 'EMPTY';
  if (primary.startsWith('TOUR:') && secondary && secondary.startsWith('TOUR:')) {
    return `${primary}|${secondary}`;
  }
  return primary;
}

export function normalizeDayData(d) {
  if (!d) return { kind: 'EMPTY' };
  if (d.kind === 'TOURS' && Array.isArray(d.tours)) return d;
  if (d.kind === 'TOUR' && d.tour) return { kind: 'TOURS', tours: [d.tour] };
  return d;
}

export function setState(nextState) {
  state = nextState;
}
