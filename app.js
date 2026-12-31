(function() {
  'use strict';

  // =========================================================================
  // 1. CONSTANTES & PARSEURS RAPIDES (1232 -> 12:32, 1801 -> 18/01)
  // =========================================================================
  const MONTHS_FR = [
    'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
    'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
  ];
  const MONTHS_SHORT = [
    'janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin',
    'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'
  ];
  const DAYS_LETTER = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
  const DAYS_SHORT_MON = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  const DAYS_FULL_MON = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  const DAYS_FULL = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

  function normalizeTime(raw) {
    if (!raw) return '';
    const s = String(raw).trim().toUpperCase();
    if (!s) return '';
    const mSep = s.match(/^(\d{1,2})\s*[:H\.]\s*(\d{1,2})$/);
    if (mSep) {
      const hh = Math.min(23, Math.max(0, parseInt(mSep[1], 10)));
      const mm = Math.min(59, Math.max(0, parseInt(mSep[2], 10)));
      return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    }
    const digits = s.replace(/\D/g, '');
    if (digits.length === 4) {
      const hh = Math.min(23, Math.max(0, parseInt(digits.slice(0, 2), 10)));
      const mm = Math.min(59, Math.max(0, parseInt(digits.slice(2, 4), 10)));
      return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    }
    if (digits.length === 3) {
      const hh = Math.min(23, Math.max(0, parseInt(digits.slice(0, 1), 10)));
      const mm = Math.min(59, Math.max(0, parseInt(digits.slice(1, 3), 10)));
      return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    }
    if (digits.length === 2 || digits.length === 1) {
      const hh = Math.min(23, Math.max(0, parseInt(digits, 10)));
      return `${String(hh).padStart(2, '0')}:00`;
    }
    return s;
  }

  function timeToMinutes(tStr) {
    const n = normalizeTime(tStr);
    const m = n.match(/^(\d{2}):(\d{2})$/);
    if (!m) return null;
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  }

  function formatH(timeStr) {
    const n = normalizeTime(timeStr);
    return n ? n.replace(':', 'H') : '';
  }

  function parseOneDDMM(token) {
    if (!token) return null;
    const clean = String(token).trim();
    if (!clean) return null;
    let d = 0, m = 0;
    const sep = clean.match(/^(\d{1,2})[\/\-\.](\d{1,2})$/);
    if (sep) {
      d = parseInt(sep[1], 10);
      m = parseInt(sep[2], 10);
    } else {
      const dig = clean.replace(/\D/g, '');
      if (dig.length === 4) {
        d = parseInt(dig.slice(0, 2), 10);
        m = parseInt(dig.slice(2, 4), 10);
      } else {
        return null;
      }
    }
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    return {
      d, m,
      mmdd: m * 100 + d,
      display: `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`,
      label: `${d} ${MONTHS_SHORT[m - 1]}`
    };
  }

  function parseDDMMList(raw) {
    if (!raw) return [];
    const tokens = String(raw).trim().split(/[\s,;]+/).filter(Boolean);
    const out = [];
    tokens.forEach(tok => { const p = parseOneDDMM(tok); if (p) out.push(p); });
    return out;
  }

  function isRHRPlace(fsPlace) {
    const p = (fsPlace || '').trim().toUpperCase();
    return p.length > 0 && p !== 'WPY';
  }

  function isSamePeriodWpy(t) {
    if (!t) return false;
    const ps = (t.psPlace || '').trim().toUpperCase();
    const fs = (t.fsPlace || '').trim().toUpperCase();
    return ps === 'WPY' && fs === 'WPY';
  }

  function normalizeDuAuRanges(v) {
    if (!v || !Array.isArray(v.duAuRanges)) return [];
    return v.duAuRanges.map(r => ({
      du: String((r && r.du) || '').trim(),
      au: String((r && r.au) || '').trim()
    }));
  }

  function mmddInRange(mmdd, duObj, auObj) {
    if (!duObj || !auObj) return false;
    if (duObj.mmdd <= auObj.mmdd) {
      return mmdd >= duObj.mmdd && mmdd <= auObj.mmdd;
    }
    return mmdd >= duObj.mmdd || mmdd <= auObj.mmdd;
  }

  function rangeSpanDays(duObj, auObj) {
    if (duObj.mmdd <= auObj.mmdd) {
      return mmddToDayOfYear(auObj.m, auObj.d) - mmddToDayOfYear(duObj.m, duObj.d) + 1;
    }
    return (366 - mmddToDayOfYear(duObj.m, duObj.d)) + mmddToDayOfYear(auObj.m, auObj.d) + 1;
  }

  function summarizeValidity(v) {
    if (!v) return '';
    const parts = [];
    if (v.useAP && v.ap) { const p = parseOneDDMM(v.ap); parts.push('AP ' + (p ? p.display : v.ap)); }
    if (v.useJQ && v.jq) { const p = parseOneDDMM(v.jq); parts.push('JQ ' + (p ? p.display : v.jq)); }
    if (v.useLE && v.le) { const list = parseDDMMList(v.le); parts.push('Le ' + (list.length ? list.map(x => x.display).join(', ') : v.le)); }
    if (v.useSF && v.sf) { const list = parseDDMMList(v.sf); parts.push('SF ' + (list.length ? list.map(x => x.display).join(', ') : v.sf)); }
    if (v.useDuAu) {
      const ranges = normalizeDuAuRanges(v).filter(r => r.du || r.au);
      if (ranges.length) {
        const rTxt = ranges.map(r => {
          const pDu = parseOneDDMM(r.du);
          const pAu = parseOneDDMM(r.au);
          return `DU ${pDu ? pDu.display : (r.du || '?')} AU ${pAu ? pAu.display : (r.au || '?')}`;
        }).join(', ');
        parts.push(rTxt);
      }
    }
    return parts.join(' • ');
  }

  function hasAnyValidityRule(v) {
    if (!v) return false;
    const hasDuAu = !!(v.useDuAu && normalizeDuAuRanges(v).some(r => r.du || r.au));
    return !!(v.useJQ || v.useAP || v.useSF || v.useLE || hasDuAu);
  }

  function mmddToDayOfYear(m, d) {
    const cum = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];
    return (cum[m - 1] || 0) + d;
  }

  function matchTourVariant(tour, dateObj) {
    const v = tour.validity || {};
    if (!hasAnyValidityRule(v)) return 1;

    const mmdd = (dateObj.getMonth() + 1) * 100 + dateObj.getDate();

    // 1. Exclusion prioritaire : SF (Sauf)
    if (v.useSF) {
      const sfList = parseDDMMList(v.sf);
      if (sfList.some(x => x.mmdd === mmdd)) return -1;
    }

    // 2. Règles d'inclusion évaluées en OU (on retient le meilleur score)
    let hasInclusionRule = false;
    let bestScore = -1;

    if (v.useLE) {
      const leList = parseDDMMList(v.le);
      if (leList.length) {
        hasInclusionRule = true;
        if (leList.some(x => x.mmdd === mmdd)) {
          bestScore = Math.max(bestScore, 1000);
        }
      }
    }

    if (v.useDuAu) {
      const ranges = normalizeDuAuRanges(v).filter(r => r.du || r.au);
      if (ranges.length) {
        hasInclusionRule = true;
        for (let i = 0; i < ranges.length; i++) {
          const pDu = parseOneDDMM(ranges[i].du);
          const pAu = parseOneDDMM(ranges[i].au);
          if (pDu && pAu && mmddInRange(mmdd, pDu, pAu)) {
            const sp = rangeSpanDays(pDu, pAu);
            bestScore = Math.max(bestScore, 100 + Math.max(1, 367 - sp));
          }
        }
      }
    }

    const apObj = v.useAP ? parseOneDDMM(v.ap) : null;
    const jqObj = v.useJQ ? parseOneDDMM(v.jq) : null;

    if (v.useAP && v.useJQ && apObj && jqObj) {
      hasInclusionRule = true;
      if (mmddInRange(mmdd, apObj, jqObj)) {
        const sp = rangeSpanDays(apObj, jqObj);
        bestScore = Math.max(bestScore, 100 + Math.max(1, 367 - sp));
      }
    } else if (v.useAP && apObj) {
      hasInclusionRule = true;
      // Gestion du passage décembre -> janvier (ex: AP 1312 valable en janv..juin)
      const okAp = (apObj.m >= 10 && dateObj.getMonth() + 1 <= 6) ? true : (mmdd >= apObj.mmdd);
      if (okAp) bestScore = Math.max(bestScore, 10);
    } else if (v.useJQ && jqObj) {
      hasInclusionRule = true;
      const okJq = (jqObj.m <= 6 && dateObj.getMonth() + 1 >= 10) ? true : (mmdd <= jqObj.mmdd);
      if (okJq) bestScore = Math.max(bestScore, 10);
    }

    if (hasInclusionRule) return bestScore;
    return 5;
  }

  function getValiditySignature(v) {
    if (!v || !hasAnyValidityRule(v)) return 'DEFAULT';
    const parts = [];
    if (v.useAP && v.ap) { const p = parseOneDDMM(v.ap); parts.push('AP:' + (p ? p.mmdd : v.ap.trim())); }
    if (v.useJQ && v.jq) { const p = parseOneDDMM(v.jq); parts.push('JQ:' + (p ? p.mmdd : v.jq.trim())); }
    if (v.useLE && v.le) {
      const list = parseDDMMList(v.le).map(x => x.mmdd).sort((a, b) => a - b);
      parts.push('LE:' + (list.length ? list.join(',') : v.le.trim()));
    }
    if (v.useSF && v.sf) {
      const list = parseDDMMList(v.sf).map(x => x.mmdd).sort((a, b) => a - b);
      parts.push('SF:' + (list.length ? list.join(',') : v.sf.trim()));
    }
    if (v.useDuAu) {
      const rSig = normalizeDuAuRanges(v)
        .filter(r => r.du || r.au)
        .map(r => {
          const pDu = parseOneDDMM(r.du);
          const pAu = parseOneDDMM(r.au);
          return `${pDu ? pDu.mmdd : r.du}-${pAu ? pAu.mmdd : r.au}`;
        })
        .join(';');
      if (rSig) parts.push('DUAU:' + rSig);
    }
    return parts.length ? parts.join('|') : 'DEFAULT';
  }

  function findValidityConflictsInGrille(grille) {
    if (!grille || !Array.isArray(grille.tours)) return [];
    const byKey = {};
    grille.tours.forEach(t => {
      const k = `${t.code}::${getValiditySignature(t.validity)}`;
      if (!byKey[k]) byKey[k] = [];
      byKey[k].push(t);
    });
    return Object.values(byKey).filter(arr => arr.length > 1);
  }

  function getEffectiveTourForDateKey(tour, dateKey) {
    if (!tour || !Array.isArray(tour.history) || !tour.history.length || !dateKey) return tour;
    for (let i = 0; i < tour.history.length; i++) {
      const h = tour.history[i];
      if (h && h.until && dateKey <= h.until && h.snapshot) {
        return Object.assign({ id: tour.id }, h.snapshot);
      }
    }
    return tour;
  }

  function resolveTourInGrille(grille, code, dateObj) {
    if (!grille || !Array.isArray(grille.tours)) return null;
    const dateKey = dateObj ? toKey(dateObj) : '';
    const effectiveCandidates = [];
    grille.tours.forEach(t => {
      const eff = getEffectiveTourForDateKey(t, dateKey);
      if (eff && eff.code === code) effectiveCandidates.push(eff);
    });
    if (!effectiveCandidates.length) return null;
    let best = null, bestScore = -1;
    effectiveCandidates.forEach(t => {
      const score = matchTourVariant(t, dateObj);
      if (score > bestScore) { bestScore = score; best = t; }
    });
    return best ? deepClone(best) : null;
  }

  // =========================================================================
  // 2. INSTALLATION VIERGE (AUCUNE DONNÉE PRÉREMPLIE)
  // =========================================================================

  // =========================================================================
  // 3. STOCKAGE LOCAL
  // =========================================================================
  const APP_VERSION = 'V1.17';
  const STORAGE_KEY = 'agenda_roulement_v11';

  function makeDefaultFeatures() {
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

  function normalizeFeatures(raw) {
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

  function deepClone(obj) { return JSON.parse(JSON.stringify(obj)); }

  function normalizeLegacySteps(steps) {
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

  function makeDefaultRhState() {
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

  function normalizeRhState(rawRh) {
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

  function makeDefaultState() {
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

  function loadState() {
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

  let state = loadState();

  function getFeatures() {
    if (!state.features || typeof state.features !== 'object') {
      state.features = makeDefaultFeatures();
    }
    return state.features;
  }

  function isFeatureEnabled(key) {
    return getFeatures()[key] !== false;
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      showToast('Erreur de sauvegarde locale');
    }
  }

  function getGrilleById(id) {
    return state.grilles.find(g => g.id === id) || state.grilles[0] || null;
  }

  function getUniqueTourCodesForGrille(grille) {
    if (!grille || !Array.isArray(grille.tours)) return [];
    return Array.from(new Set(grille.tours.map(t => t.code))).sort();
  }

  function parseGridCell(cellStr) {
    if (!cellStr || cellStr === 'EMPTY') return { primary: 'EMPTY', secondary: '' };
    const parts = String(cellStr).split('|');
    return { primary: parts[0] || 'EMPTY', secondary: parts[1] || '' };
  }

  function encodeGridCell(primary, secondary) {
    if (!primary || primary === 'EMPTY') return 'EMPTY';
    if (primary.startsWith('TOUR:') && secondary && secondary.startsWith('TOUR:')) {
      return `${primary}|${secondary}`;
    }
    return primary;
  }

  function normalizeDayData(d) {
    if (!d) return { kind: 'EMPTY' };
    if (d.kind === 'TOURS' && Array.isArray(d.tours)) return d;
    if (d.kind === 'TOUR' && d.tour) return { kind: 'TOURS', tours: [d.tour] };
    return d;
  }

  // =========================================================================
  // 4. OUTILS DATES & RÉSOLUTION PAR POINTS D'ANCRAGE
  // =========================================================================
  function toKey(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function fromKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(dateObj, delta) {
    return new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate() + delta);
  }

  function getISOWeek(dateObj) {
    const d = new Date(Date.UTC(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  }

  function mondayIndex(dateObj) { return (dateObj.getDay() + 6) % 7; }

  function formatDateFR(key) {
    const d = fromKey(key);
    return `${DAYS_FULL[d.getDay()]} ${d.getDate()} ${MONTHS_FR[d.getMonth()]} ${d.getFullYear()}`;
  }

  function formatDateShortFR(key) {
    if (!key) return '';
    const d = fromKey(key);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  function isDateWithinGrilleValidity(grille, dateKey) {
    if (!grille) return false;
    if (grille.validFrom && dateKey < grille.validFrom) return false;
    if (grille.validTo && dateKey > grille.validTo) return false;
    return true;
  }

  // Renvoie le point d'ancrage actif pour dateKey, en respectant la période de validité (validFrom / validTo) de chaque grille
  function getActiveAnchorForKey(dateKey) {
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

  function getExactAnchorOnKey(dateKey) {
    return state.anchors.find(a => a.startDate === dateKey) || null;
  }

  function getCycleEntry(dateObj) {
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

  function getDayData(dateObj) {
    const key = toKey(dateObj);
    if (state.overrides[key]) return normalizeDayData(state.overrides[key]);
    return normalizeDayData(getCycleEntry(dateObj));
  }

  function parseCvList(raw) {
    if (!raw) return [];
    return String(raw).trim().split(/[\s,;·]+/).map(s => s.trim().toUpperCase()).filter(Boolean);
  }

  function parseTrainMassTonnes(step) {
    if (!step || step.type !== 'TRAIN') return 0;
    if (step.hlp || step.tm) return 0;
    const raw = String(step.mass || '').trim().replace(/t$/i, '').replace(',', '.').replace(/\s+/g, '');
    if (!raw) return 0;
    const n = Number(raw);
    return (isFinite(n) && n > 0) ? n : 0;
  }

  function formatTkmVal(tkm) {
    const v = Number(tkm) || 0;
    if (v <= 0) return '0 t·km';
    if (v >= 1000000) {
      return `${(v / 1000000).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Mt·km`;
    }
    return `${Math.round(v).toLocaleString('fr-FR')} t·km`;
  }

  function formatCompoLine(step) {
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

  function normalizeStationCode(raw) {
    const clean = String(raw || '').trim().toUpperCase();
    if (!clean) return '';
    return clean.split(/\s+/)[0] || '';
  }

  function makeViaBsRouteKey(a, b) {
    const na = normalizeStationCode(a);
    const nb = normalizeStationCode(b);
    if (!na || !nb) return '';
    return [na, nb].sort((x, y) => x.localeCompare(y, 'fr')).join('__');
  }

  function ensureViaBsList() {
    if (!Array.isArray(state.viaBs)) state.viaBs = [];
    return state.viaBs;
  }

  function ensureViaBsNoRouteList() {
    if (!Array.isArray(state.viaBsNoRoute)) state.viaBsNoRoute = [];
    return state.viaBsNoRoute;
  }

  function isViaBsHideNoRouteEnabled() {
    return state.viaBsHideNoRoute !== false;
  }

  function isRouteMarkedNoViaBs(orig, dest) {
    const rk = makeViaBsRouteKey(orig, dest);
    if (!rk) return false;
    return ensureViaBsNoRouteList().includes(rk);
  }

  function parseOptionalKm(raw) {
    if (raw === null || raw === undefined || raw === '') return null;
    const n = Number(String(raw).replace(',', '.').trim());
    if (!isFinite(n) || n <= 0) return null;
    return Math.round(n * 10) / 10;
  }

  function formatKmVal(km) {
    const n = parseOptionalKm(km);
    if (n === null) return '';
    return Number.isInteger(n) ? `${n.toLocaleString('fr-FR')} km` : `${n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
  }

  function ensureViaBsNoRouteKmMap() {
    if (!state.viaBsNoRouteKm || typeof state.viaBsNoRouteKm !== 'object') state.viaBsNoRouteKm = {};
    return state.viaBsNoRouteKm;
  }

  function getRouteNoViaBsKm(orig, dest) {
    const rk = makeViaBsRouteKey(orig, dest);
    if (!rk) return null;
    return parseOptionalKm(ensureViaBsNoRouteKmMap()[rk]);
  }

  function setRouteNoViaBsKm(orig, dest, kmVal) {
    const rk = makeViaBsRouteKey(orig, dest);
    if (!rk) return;
    const map = ensureViaBsNoRouteKmMap();
    const parsed = parseOptionalKm(kmVal);
    if (parsed !== null) map[rk] = parsed;
    else delete map[rk];
  }

  function setRouteNoViaBs(orig, dest, flag) {
    const rk = makeViaBsRouteKey(orig, dest);
    if (!rk) return;
    const arr = ensureViaBsNoRouteList();
    if (flag) {
      if (!arr.includes(rk)) arr.push(rk);
    } else {
      state.viaBsNoRoute = arr.filter(x => x !== rk);
    }
  }

  function getEffectiveTrainKm(stepObj) {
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

  function getViaBsForRoute(orig, dest) {
    const rk = makeViaBsRouteKey(orig, dest);
    if (!rk) return [];
    return ensureViaBsList()
      .filter(it => it && makeViaBsRouteKey(it.orig, it.dest) === rk)
      .sort((a, b) => (Number(b.usageCount) || 0) - (Number(a.usageCount) || 0) || String(a.label || '').localeCompare(String(b.label || ''), 'fr'));
  }

  // =========================================================================
  // 5. RENDU DU CALENDRIER (FOND PS→FS + CADRES RHR & MÊME PÉRIODE + RDV PERSO)
  // =========================================================================
  const TODAY_KEY = toKey(new Date());

  // Analyse une fenêtre de [-4..+4] jours autour de dateObj pour repérer :
  // 1) les paires reliées par un RHR (aller FS != WPY -> retour) => groupType: 'RHR'
  // 2) les tournées même période (PS = WPY et FS = WPY) => groupType: 'PERIOD'
  function computeTourGroupsAround(dateObj) {
    const dayDataByOff = {};
    const windowShifts = [];

    for (let off = -4; off <= 4; off++) {
      const d = addDays(dateObj, off);
      const data = getDayData(d);
      dayDataByOff[off] = data;
      if (data.kind === 'TOURS' && Array.isArray(data.tours)) {
        data.tours.forEach((t, slotIdx) => {
          if (t) {
            windowShifts.push({
              dayOffset: off,
              slotIdx,
              tour: t,
              groupId: null,
              groupRole: null
            });
          }
        });
      }
    }

    const groupsById = {};
    let nextGroupId = 1;

    // Passe 1 : Paires RHR (de la PS de la 1re tournée jusqu'à la FS de la 2e tournée)
    for (let i = 0; i < windowShifts.length - 1; i++) {
      const cur = windowShifts[i];
      const nxt = windowShifts[i + 1];
      if (cur.groupRole) continue;

      if (isRHRPlace(cur.tour.fsPlace)) {
        const gap = nxt.dayOffset - cur.dayOffset;
        let isLinked = false;
        if (gap === 0 && !cur.tour.overnight) {
          isLinked = true;
        } else if (gap === 1) {
          isLinked = true;
        } else if (gap === 2) {
          const midData = dayDataByOff[cur.dayOffset + 1];
          if (!midData || midData.kind === 'EMPTY') {
            isLinked = true;
          }
        }

        if (isLinked) {
          const gid = nextGroupId++;
          cur.groupId = gid;
          cur.groupRole = 'OUT';
          nxt.groupId = gid;
          nxt.groupRole = 'IN';
          groupsById[gid] = {
            id: gid,
            type: 'RHR',
            startDayOffset: cur.dayOffset,
            endDayOffset: nxt.dayOffset + (nxt.tour.overnight ? 1 : 0)
          };
        }
      }
    }

    // Seules les paires RHR reçoivent un groupId pour tracer le trait noir central entre les deux tournées

    const prevMap = {};
    const curMap = {};
    windowShifts.forEach(ws => {
      if (ws.dayOffset === -1) prevMap[ws.slotIdx] = ws;
      if (ws.dayOffset === 0) curMap[ws.slotIdx] = ws;
    });

    return { dayDataByOff, prevMap, curMap, groupsById };
  }

  function renderTourBlockDOM(t, rhrRole, detailCtx) {
    const blk = document.createElement('div');
    const rhrCls = rhrRole ? (' is-rhr-left' + (rhrRole === 'OUT' ? ' is-rhr-out' : (rhrRole === 'IN' ? ' is-rhr-in' : ''))) : '';
    blk.className = 'tour-block' + (t.overnight ? ' is-overnight-start' : '') + rhrCls;

    const psM = timeToMinutes(t.psTime);
    const fsM = timeToMinutes(t.fsTime);
    if (psM !== null) {
      const endM = t.overnight ? 1440 : (fsM !== null && fsM > psM ? fsM : Math.min(1440, psM + 360));
      const durPx = Math.round(((endM - psM) / 1440) * DAY_24H_PX);
      blk.style.minHeight = Math.max(42, durPx) + 'px';
    }

    // En-tête : PS lieu + heure à gauche en noir gras, code tournée à droite en noir gras
    const headRow = document.createElement('div');
    headRow.className = 'tour-head-line';

    const psSpan = document.createElement('span');
    psSpan.className = 'tour-code-bold';
    psSpan.textContent = `${t.psPlace || ''} ${formatH(t.psTime)}`.replace(/\s+/g, ' ').trim();

    const codeSpan = document.createElement('span');
    codeSpan.className = 'tour-code-bold';
    codeSpan.textContent = t.code || '';

    headRow.append(psSpan, codeSpan);
    blk.appendChild(headRow);

    const steps = sortStepsChronologically(Array.isArray(t.steps) ? t.steps : [], t.psTime, t.overnight);
    // Ordonnancement strict : PC -> (↓ / RS) -> MNV(avant) -> Train -> MNV(après) -> (↑ / MS) -> VAR
    const isPreTrainItem = (s) => {
      if (!s) return false;
      if (s.type === 'RELEVE_AV' || s.type === 'RS') return true;
      if (s.type === 'MNV' && s.linkPos !== 'INDEP' && s.linkPos !== 'AFTER') return true;
      return false;
    };
    const isPostTrainMnv = (s) => !!(s && s.type === 'MNV' && s.linkPos !== 'INDEP' && s.linkPos !== 'BEFORE');

    const renderItems = [];
    let rIdx = 0;
    while (rIdx < steps.length) {
      const curSt = steps[rIdx];
      if (isPreTrainItem(curSt)) {
        const preStart = rIdx;
        let scan = rIdx;
        while (scan < steps.length && isPreTrainItem(steps[scan])) {
          scan++;
        }
        const nextTrain = (scan < steps.length && steps[scan] && steps[scan].type === 'TRAIN') ? steps[scan] : null;
        if (nextTrain) {
          const trainOrigIdx = scan;
          if (nextTrain.pcBefore) {
            renderItems.push({ st: { type: 'PC' }, origIdx: trainOrigIdx });
          }
          // D'abord les relèves / RS, puis les MNV liées avant le train
          for (let k = preStart; k < scan; k++) {
            if (steps[k] && (steps[k].type === 'RELEVE_AV' || steps[k].type === 'RS')) {
              renderItems.push({ st: steps[k], origIdx: k });
            }
          }
          for (let k = preStart; k < scan; k++) {
            if (steps[k] && steps[k].type === 'MNV') {
              renderItems.push({ st: steps[k], origIdx: k });
            }
          }
          renderItems.push({ st: nextTrain, origIdx: trainOrigIdx });
          rIdx = scan + 1;
          // D'abord les MNV après le train, puis les ↑ / MS, puis VAR
          const postStart = rIdx;
          while (rIdx < steps.length && steps[rIdx] && (isPostTrainMnv(steps[rIdx]) || steps[rIdx].type === 'RELEVE_AP' || steps[rIdx].type === 'MS')) {
            rIdx++;
          }
          for (let k = postStart; k < rIdx; k++) {
            if (steps[k] && steps[k].type === 'MNV') renderItems.push({ st: steps[k], origIdx: k });
          }
          for (let k = postStart; k < rIdx; k++) {
            if (steps[k] && (steps[k].type === 'RELEVE_AP' || steps[k].type === 'MS')) renderItems.push({ st: steps[k], origIdx: k });
          }
          if (nextTrain.varAfter) {
            renderItems.push({ st: { type: 'VAR' }, origIdx: trainOrigIdx });
          }
          continue;
        }
      }

      if (curSt && curSt.type === 'TRAIN') {
        const trainOrigIdx = rIdx;
        if (curSt.pcBefore) {
          renderItems.push({ st: { type: 'PC' }, origIdx: trainOrigIdx });
        }
        renderItems.push({ st: curSt, origIdx: trainOrigIdx });
        rIdx++;
        const postStart = rIdx;
        while (rIdx < steps.length && steps[rIdx] && (isPostTrainMnv(steps[rIdx]) || steps[rIdx].type === 'RELEVE_AP' || steps[rIdx].type === 'MS')) {
          rIdx++;
        }
        for (let k = postStart; k < rIdx; k++) {
          if (steps[k] && steps[k].type === 'MNV') renderItems.push({ st: steps[k], origIdx: k });
        }
        for (let k = postStart; k < rIdx; k++) {
          if (steps[k] && (steps[k].type === 'RELEVE_AP' || steps[k].type === 'MS')) renderItems.push({ st: steps[k], origIdx: k });
        }
        if (curSt.varAfter) {
          renderItems.push({ st: { type: 'VAR' }, origIdx: trainOrigIdx });
        }
        continue;
      }

      renderItems.push({ st: curSt, origIdx: rIdx });
      rIdx++;
    }

    renderItems.forEach((renderItem) => {
      const st = renderItem.st;
      const stepIdx = renderItem.origIdx;
      if (!st) return;
      if (st.type === 'PC' || st.type === 'VAR') {
        const r = document.createElement('span');
        r.className = 'pcvar-plain';
        r.textContent = st.type;
        blk.appendChild(r);
      } else if (st.type === 'TRAIN') {

        const line = document.createElement('div');
        line.className = 'task-row-line';

        const badge = document.createElement('span');
        badge.className = 'pill pill-yellow';
        badge.textContent = (st.num || '').trim() || 'TRAIN';
        line.appendChild(badge);

        const depPart = [st.orig || '', formatH(st.depTime)].filter(Boolean).join(' ');
        const arrPart = [st.dest || '', formatH(st.arrTime)].filter(Boolean).join(' ');
        const routeTxt = (depPart && arrPart) ? `${depPart} → ${arrPart}` : (depPart || arrPart);

        if (routeTxt) {
          line.appendChild(document.createTextNode(routeTxt));
        }
        if (st.tsfr) {
          const ts = document.createElement('span');
          ts.className = 'badge-tsfr';
          ts.textContent = 'TSFR';
          line.appendChild(ts);
        }

        const isTemplateView = !!(detailCtx && (detailCtx.mode === 'catalog' || detailCtx.mode === 'fac'));
        const curViaBsCheck = String(st.viaBs || '').trim();
        const effKmCheck = getEffectiveTrainKm(st);
        const hideNoViaOnTrain = isViaBsHideNoRouteEnabled() && !curViaBsCheck && effKmCheck === null && isRouteMarkedNoViaBs(st.orig, st.dest) && getViaBsForRoute(st.orig, st.dest).length === 0;
        if (isFeatureEnabled('viaBs') && !isTemplateView && detailCtx && detailCtx.key && !hideNoViaOnTrain) {
          const viaBtn = document.createElement('button');
          viaBtn.type = 'button';
          const curViaBs = String(st.viaBs || '').trim().toUpperCase();
          const kmTxt = effKmCheck !== null ? formatKmVal(effKmCheck) : '';
          viaBtn.className = 'viabs-trigger' + ((curViaBs || kmTxt) ? ' has-value' : '');
          if (curViaBs && kmTxt) viaBtn.textContent = `(${curViaBs} · ${kmTxt})`;
          else if (curViaBs) viaBtn.textContent = `(${curViaBs})`;
          else if (kmTxt) viaBtn.textContent = `(${kmTxt})`;
          else viaBtn.textContent = '(via bs)';
          viaBtn.title = curViaBs ? `Via bs : ${curViaBs}${kmTxt ? ' • ' + kmTxt : ''} (toucher pour modifier)` : (kmTxt ? `Distance : ${kmTxt} (toucher pour modifier)` : 'Choisir ou créer un via bs / km');
          viaBtn.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); });
          viaBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            openViaBsPickerModal(detailCtx, t, st, stepIdx, viaBtn);
          });
          line.appendChild(viaBtn);
        }

        blk.appendChild(line);
        const hasCompoData = (stepObj) => {
          const raw = formatCompoLine(stepObj) || [stepObj.loc, stepObj.loc2, stepObj.cvList, stepObj.wagons, stepObj.length, stepObj.mass, stepObj.kvb].filter(Boolean).join(' ').trim();
          return Boolean(raw);
        };
        const getCompoDisplayText = (stepObj) => {
          const raw = formatCompoLine(stepObj) || [stepObj.loc, stepObj.loc2, stepObj.cvList, stepObj.wagons, stepObj.length, stepObj.mass, stepObj.kvb].filter(Boolean).join(' ').trim();
          return raw || 'Composition non remplie';
        };
        const syncTrainBulletColor = (stepObj) => {
          if (isTemplateView || !isFeatureEnabled('compoKvb')) {
            line.classList.remove('is-train-no-compo');
            line.classList.add('is-train-has-compo');
            return;
          }
          const filled = hasCompoData(stepObj);
          line.classList.toggle('is-train-has-compo', filled);
          line.classList.toggle('is-train-no-compo', !filled);
        };
        syncTrainBulletColor(st);

        const compoWrap = document.createElement('div');
        compoWrap.className = 'compo-inline-wrap';
        compoWrap.style.display = 'none';

        const compoBar = document.createElement('div');
        compoBar.className = 'compo-inline-bar';

        const cp = document.createElement('span');
        cp.className = 'pill-compo';
        cp.textContent = getCompoDisplayText(st);
        compoBar.appendChild(cp);

        let formEl = null;
        if (!isTemplateView && detailCtx && detailCtx.key) {
          const editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'compo-edit-trigger';
          editBtn.textContent = '✏️ Modifier compo';
          compoBar.appendChild(editBtn);

          formEl = document.createElement('div');
          formEl.className = 'compo-inline-form';
          formEl.innerHTML = `
            <div class="compo-em-grid">
              <input type="text" class="compo-em-col1" data-field="loc" placeholder="EM (ex: 27032)" value="${escapeAttr(st.loc)}">
              <div class="compo-em-chks">
                <label class="compo-inline-hlp"><input type="checkbox" data-field="um" ${st.um ? 'checked' : ''}> UM</label>
                <label class="compo-inline-hlp" data-role="cv-label"><input type="checkbox" data-field="cv" ${st.cv ? 'checked' : ''}> CV</label>
              </div>
              <input type="text" class="compo-em-col1" data-field="loc2" placeholder="2e EM (UM)" value="${escapeAttr(st.loc2)}" style="display:${st.um ? 'block' : 'none'};">
              <input type="text" class="compo-em-full" data-field="cvList" placeholder="EM en CV séparés par espace (ex: 37012 37018)" value="${escapeAttr(st.cvList)}" style="display:${st.cv ? 'block' : 'none'};">
            </div>
            <div class="compo-inline-grid" data-role="load-grid" style="display:${(st.hlp || st.tm) ? 'none' : 'grid'};">
              <input type="text" data-field="wagons" placeholder="Wagons (ex: 32)" value="${escapeAttr(st.wagons)}">
              <input type="text" data-field="length" placeholder="Long.(m)" value="${escapeAttr(st.length)}">
              <input type="text" data-field="mass" placeholder="Masse(t)" value="${escapeAttr(st.mass)}">
              <input type="text" data-field="kvb" placeholder="KVB (ex: 070)" value="${escapeAttr(st.kvb)}">
            </div>
            <div class="compo-inline-actions">
              <div class="compo-modes-wrap">
                <label class="compo-inline-hlp">
                  <input type="checkbox" data-field="hlp" ${st.hlp ? 'checked' : ''}> HLP
                </label>
                <label class="compo-inline-hlp">
                  <input type="checkbox" data-field="tm" ${st.tm ? 'checked' : ''}> TM
                </label>
              </div>
              <div class="compo-inline-btns">
                <button type="button" class="btn btn-secondary btn-sm" data-act="cancel">Annuler</button>
                <button type="button" class="btn btn-primary btn-sm" data-act="save">Enregistrer</button>
              </div>
            </div>
          `;

          const fUm = formEl.querySelector('[data-field="um"]');
          const fCv = formEl.querySelector('[data-field="cv"]');
          const fCvLbl = formEl.querySelector('[data-role="cv-label"]');
          const fLoc2 = formEl.querySelector('[data-field="loc2"]');
          const fCvList = formEl.querySelector('[data-field="cvList"]');
          const fLoadGrid = formEl.querySelector('[data-role="load-grid"]');
          const fHlp = formEl.querySelector('[data-field="hlp"]');
          const fTm = formEl.querySelector('[data-field="tm"]');

          const syncCompoFormVisibility = () => {
            const isHlp = !!fHlp.checked;
            const isTm = !!fTm.checked;
            const isUm = !!fUm.checked;
            if (isHlp && isUm) {
              fCv.checked = false;
              fCv.disabled = true;
              if (fCvLbl) fCvLbl.style.opacity = '0.45';
            } else {
              fCv.disabled = false;
              if (fCvLbl) fCvLbl.style.opacity = '1';
            }
            fLoc2.style.display = isUm ? 'block' : 'none';
            fCvList.style.display = fCv.checked ? 'block' : 'none';
            fCvList.placeholder = isHlp
              ? '1 EM en CV max (HLP)'
              : `EM en CV séparés par espace (max ${isUm ? 7 : 8})`;
            fLoadGrid.style.display = (isHlp || isTm) ? 'none' : 'grid';
          };

          fUm.addEventListener('change', syncCompoFormVisibility);
          fCv.addEventListener('change', syncCompoFormVisibility);
          fHlp.addEventListener('change', () => {
            if (fHlp.checked) fTm.checked = false;
            syncCompoFormVisibility();
          });
          fTm.addEventListener('change', () => {
            if (fTm.checked) fHlp.checked = false;
            syncCompoFormVisibility();
          });

          const openInlineForm = (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            formEl.querySelector('[data-field="loc"]').value = st.loc || '';
            fUm.checked = !!st.um;
            fLoc2.value = st.loc2 || '';
            fCv.checked = !!st.cv;
            fCvList.value = st.cvList || '';
            formEl.querySelector('[data-field="wagons"]').value = st.wagons || '';
            formEl.querySelector('[data-field="length"]').value = st.length || '';
            formEl.querySelector('[data-field="mass"]').value = st.mass || '';
            formEl.querySelector('[data-field="kvb"]').value = st.kvb || '';
            fHlp.checked = !!st.hlp;
            fTm.checked = !!st.tm && !st.hlp;
            syncCompoFormVisibility();
            formEl.style.display = formEl.style.display === 'flex' ? 'none' : 'flex';
          };

          editBtn.addEventListener('click', openInlineForm);
          cp.style.cursor = 'pointer';
          cp.title = 'Toucher pour saisir / modifier la composition';
          cp.addEventListener('click', openInlineForm);

          formEl.querySelector('[data-act="cancel"]').addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            formEl.style.display = 'none';
          });

          formEl.querySelector('[data-act="save"]').addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const newLoc = formEl.querySelector('[data-field="loc"]').value.trim().toUpperCase();
            const newUm = !!fUm.checked;
            const newLoc2 = newUm ? fLoc2.value.trim().toUpperCase() : '';
            const newHlp = !!fHlp.checked;
            const newTm = !newHlp && !!fTm.checked;
            const newCv = !fCv.disabled && !!fCv.checked;
            const cvArr = newCv ? parseCvList(fCvList.value) : [];
            const maxCv = newHlp ? (newUm ? 0 : 1) : (newUm ? 7 : 8);
            if (cvArr.length > maxCv) {
              showToast(`⚠️ Maximum ${maxCv} EM en CV dans cette configuration`);
              return;
            }
            const newCvList = cvArr.join(' ');
            const newWagons = (newHlp || newTm) ? '' : formEl.querySelector('[data-field="wagons"]').value.trim();
            const newLength = (newHlp || newTm) ? '' : formEl.querySelector('[data-field="length"]').value.trim();
            const newMass = (newHlp || newTm) ? '' : formEl.querySelector('[data-field="mass"]').value.trim();
            const newKvb = (newHlp || newTm) ? '' : formEl.querySelector('[data-field="kvb"]').value.trim();

            // Met à jour l'objet courant pour affichage immédiat
            st.loc = newLoc;
            st.um = newUm;
            st.loc2 = newLoc2;
            st.cv = newCv;
            st.cvList = newCvList;
            st.wagons = newWagons;
            st.length = newLength;
            st.mass = newMass;
            st.kvb = newKvb;
            st.hlp = newHlp;
            st.tm = newTm;

            if (detailCtx.key) {
              // Sauvegarde en override pour cette journée sans modifier le modèle de la grille
              const dayClone = JSON.parse(JSON.stringify(getDayData(fromKey(detailCtx.key))));
              if (dayClone && dayClone.kind === 'TOURS' && Array.isArray(dayClone.tours)) {
                let targetT = dayClone.tours[detailCtx.tourIdx];
                if (!targetT || (t.code && targetT.code !== t.code)) {
                  targetT = dayClone.tours.find(x => x && x.code === t.code && x.psTime === t.psTime) || dayClone.tours.find(x => x && x.code === t.code) || dayClone.tours[0];
                }
                if (targetT) {
                  targetT.steps = normalizeLegacySteps(targetT.steps);
                  let targetSt = targetT.steps[stepIdx];
                  if (!targetSt || targetSt.type !== 'TRAIN') {
                    targetSt = targetT.steps.find(s => s && s.type === 'TRAIN' && (s.num || '') === (st.num || ''));
                  }
                  if (targetSt) {
                    targetSt.loc = newLoc;
                    targetSt.um = newUm;
                    targetSt.loc2 = newLoc2;
                    targetSt.cv = newCv;
                    targetSt.cvList = newCvList;
                    targetSt.wagons = newWagons;
                    targetSt.length = newLength;
                    targetSt.mass = newMass;
                    targetSt.kvb = newKvb;
                    targetSt.hlp = newHlp;
                    targetSt.tm = newTm;
                  }
                  state.overrides[detailCtx.key] = dayClone;
                  saveState();
                  refreshDateAndNext(detailCtx.key);
                }
              }
            }

            cp.textContent = getCompoDisplayText(st);
            syncTrainBulletColor(st);
            formEl.style.display = 'none';
            showToast('Composition enregistrée');
          });
        }

        compoWrap.appendChild(compoBar);
        if (formEl) compoWrap.appendChild(formEl);

        if (!isTemplateView && isFeatureEnabled('compoKvb')) {
          badge.dataset.trainToggle = '1';
          badge.style.cursor = 'pointer';
          badge.style.pointerEvents = 'auto';
          badge.title = 'Toucher pour afficher / masquer la composition';
          const toggleTrainCompo = (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
            const isHidden = (compoWrap.style.display === 'none' || !compoWrap.style.display);
            compoWrap.style.display = isHidden ? 'flex' : 'none';
            if (!isHidden && formEl) formEl.style.display = 'none';
          };
          badge.addEventListener('pointerdown', (ev) => {
            ev.stopPropagation();
            if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
          });
          badge.addEventListener('pointerup', (ev) => {
            ev.stopPropagation();
            if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
          });
          badge.addEventListener('click', toggleTrainCompo);
          blk.appendChild(compoWrap);
        }

      } else if (st.type === 'RELEVE_AV' || st.type === 'RELEVE_AP' || st.type === 'MS' || st.type === 'RS') {
        const line = document.createElement('div');
        line.className = 'task-row-line';

        // Résoudre le numéro de train (soit enregistré, soit déduit du train suivant/précédent)
        let trainNum = (st.num || '').trim();
        if (!trainNum) {
          if (st.type === 'RELEVE_AV' || st.type === 'RS') {
            for (let j = stepIdx + 1; j < steps.length; j++) {
              if (steps[j] && steps[j].type === 'TRAIN') { trainNum = (steps[j].num || '').trim(); break; }
            }
          } else {
            for (let j = stepIdx - 1; j >= 0; j--) {
              if (steps[j] && steps[j].type === 'TRAIN') { trainNum = (steps[j].num || '').trim(); break; }
            }
          }
        }

        if (trainNum) {
          const numSpan = document.createElement('span');
          numSpan.textContent = trainNum;
          line.appendChild(numSpan);
        }

        // Symboles SVG calibrés à la même hauteur que les chiffres du numéro de train (1em)
        const symWrap = document.createElement('span');
        symWrap.style.display = 'inline-flex';
        symWrap.style.alignItems = 'center';
        if (st.type === 'RELEVE_AV') {
          // Relève : petite flèche vers le bas
          symWrap.title = 'Relève';
          symWrap.innerHTML = `<svg class="task-sym-svg" viewBox="0 0 12 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="1.5" x2="6" y2="12"/><polyline points="2.5,8.5 6,12.2 9.5,8.5"/></svg>`;
        } else if (st.type === 'RELEVE_AP') {
          // Relevé : petite flèche vers le haut
          symWrap.title = 'Relevé';
          symWrap.innerHTML = `<svg class="task-sym-svg" viewBox="0 0 12 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="12.5" x2="6" y2="2"/><polyline points="2.5,5.5 6,1.8 9.5,5.5"/></svg>`;
        } else if (st.type === 'MS') {
          // MS : mini carré fermé + tige et pointe de flèche vers le haut au milieu du côté haut + petit bout de tige au milieu du côté bas
          symWrap.title = 'MS';
          symWrap.innerHTML = `<svg class="task-sym-svg" viewBox="0 0 14 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="8" height="7"/><line x1="7" y1="13" x2="7" y2="15.2"/><line x1="7" y1="6" x2="7" y2="1.5"/><polyline points="4.2,4.2 7,1.4 9.8,4.2"/></svg>`;
        } else if (st.type === 'RS') {
          // RS : même symbole que MS retourné (haut en bas, bas en haut)
          symWrap.title = 'RS';
          symWrap.innerHTML = `<svg class="task-sym-svg" viewBox="0 0 14 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="8" height="7"/><line x1="7" y1="0.8" x2="7" y2="3"/><line x1="7" y1="10" x2="7" y2="14.5"/><polyline points="4.2,11.8 7,14.6 9.8,11.8"/></svg>`;
        }
        line.appendChild(symWrap);

        const tStr = formatH(st.time || '');
        if (tStr) {
          const timeSpan = document.createElement('span');
          timeSpan.textContent = tStr;
          line.appendChild(timeSpan);
        }

        blk.appendChild(line);
      } else if (st.type === 'EV' || st.type === 'EVLOC') {
        const line = document.createElement('div');
        line.className = 'task-row-line';

        const badge = document.createElement('span');
        badge.className = 'pill pill-ev';
        badge.textContent = st.type;
        line.appendChild(badge);

        const depPart = [st.orig || '', formatH(st.depTime)].filter(Boolean).join(' ');
        const arrPart = [st.dest || '', formatH(st.arrTime)].filter(Boolean).join(' ');
        const route = (depPart && arrPart) ? `${depPart} → ${arrPart}` : (depPart || arrPart);
        const midPart = st.num ? `(${st.num})` : '';
        const infoTxt = [route, midPart].filter(Boolean).join(' ');
        if (infoTxt) line.appendChild(document.createTextNode(infoTxt));

        blk.appendChild(line);
      } else if (st.type === 'TAXI') {
        const line = document.createElement('div');
        line.className = 'task-row-line';

        const badge = document.createElement('span');
        badge.className = 'pill pill-taxi';
        badge.textContent = 'TAXI';
        line.appendChild(badge);

        const depPart = [st.orig || '', formatH(st.depTime)].filter(Boolean).join(' ');
        const arrPart = [st.dest || '', formatH(st.arrTime)].filter(Boolean).join(' ');
        const route = (depPart && arrPart) ? `${depPart} → ${arrPart}` : (depPart || arrPart);
        if (route) line.appendChild(document.createTextNode(route));

        blk.appendChild(line);
      } else if (st.type === 'MNV') {
        const line = document.createElement('div');
        line.className = 'task-row-line';

        const badge = document.createElement('span');
        badge.className = 'pill pill-mnv';
        badge.textContent = 'MNV';
        line.appendChild(badge);

        const placeTxt = (st.place || '').trim();
        const t1 = formatH(st.depTime);
        const t2 = formatH(st.arrTime);
        const timesTxt = (t1 && t2) ? `${t1} → ${t2}` : (t1 || t2);
        const infoTxt = [placeTxt, timesTxt].filter(Boolean).join(' ');
        if (infoTxt) line.appendChild(document.createTextNode(infoTxt));

        blk.appendChild(line);
      } else if (st.type === 'K') {
        const line = document.createElement('div');
        line.className = 'task-row-line';

        const badge = document.createElement('span');
        badge.className = 'pill pill-k';
        badge.textContent = 'K';
        line.appendChild(badge);

        const placeTxt = (st.place || '').trim();
        const t1 = formatH(st.depTime);
        const t2 = formatH(st.arrTime);
        const timesTxt = (t1 && t2) ? `${t1} → ${t2}` : (t1 || t2);
        const infoTxt = [placeTxt, timesTxt].filter(Boolean).join(' ');
        if (infoTxt) line.appendChild(document.createTextNode(infoTxt));

        blk.appendChild(line);
      }
    });

    if (!t.overnight && (t.fsTime || t.fsPlace)) {
      const foot = document.createElement('div');
      foot.className = 'tour-foot-bold';
      foot.textContent = `${t.fsPlace || ''} ${formatH(t.fsTime)}`.replace(/\s+/g, ' ').trim();
      blk.appendChild(foot);
    }

    return blk;
  }

  function renderContBlockDOM(tPrev, rhrRole) {
    const blk = document.createElement('div');
    const rhrCls = rhrRole ? (' is-rhr-left' + (rhrRole === 'OUT' ? ' is-rhr-out' : '')) : '';
    blk.className = 'tour-cont-block' + rhrCls;
    const fsM = timeToMinutes(tPrev && tPrev.fsTime);
    if (fsM !== null && fsM > 0) {
      const hPx = Math.round((fsM / 1440) * DAY_24H_PX);
      blk.style.minHeight = Math.max(24, hPx) + 'px';
    }
    const contFoot = document.createElement('div');
    contFoot.className = 'tour-foot-bold';
    contFoot.textContent = `... ${tPrev.fsPlace || ''} ${formatH(tPrev.fsTime)}`.replace(/\s+/g, ' ').trim();
    blk.appendChild(contFoot);
    return blk;
  }

  const DAY_24H_PX = 136; // Hauteur de référence pour 24h sur chaque case (12px/h : 00h, 06h=72px, 12h=144px, 18h=216px)
  const DOW_BG_CLASS = ['is-sun', 'is-mon', 'is-tue', 'is-wed', 'is-thu', 'is-fri', 'is-sat'];

  function estimateTourHeightPx(t) {
    if (!t) return 60;
    const psM = timeToMinutes(t.psTime);
    const fsM = timeToMinutes(t.fsTime);
    let propH = 54;
    if (psM !== null) {
      const endM = t.overnight ? 1440 : (fsM !== null && fsM > psM ? fsM : Math.min(1440, psM + 360));
      propH = Math.round(((endM - psM) / 1440) * DAY_24H_PX);
    }
    const steps = Array.isArray(t.steps) ? t.steps : [];
    let lines = 1;
    steps.forEach(st => {
      if (st.type === 'TRAIN') {
        if (st.pcBefore) lines += 0.7;
        lines += 1;
        if (st.varAfter) lines += 0.7;
      } else {
        lines += 1;
      }
    });
    if (!t.overnight && (t.fsTime || t.fsPlace)) lines += 1;
    return Math.max(propH, Math.round(10 + lines * 19));
  }

  function psTimeToOffsetPx(psTime) {
    const mins = timeToMinutes(psTime);
    if (mins === null) return 0;
    return Math.round((mins / 1440) * DAY_24H_PX);
  }

  function buildDayRow(dateObj) {
    const key = toKey(dateObj);
    const dow = dateObj.getDay();
    const dayNum = dateObj.getDate();

    const row = document.createElement('div');
    row.className = 'day-row ' + DOW_BG_CLASS[dow];
    row.dataset.date = key;

    if (key === TODAY_KEY) row.classList.add('is-today');

    const grpInfo = computeTourGroupsAround(dateObj);
    const prevData = grpInfo.dayDataByOff[-1];
    const data = grpInfo.dayDataByOff[0];
    const rawNote = state.notes && state.notes[key];
    const noteText = typeof rawNote === 'string' ? rawNote.trim() : (rawNote && rawNote.text ? rawNote.text.trim() : '');

    // Repérer les paires RHR actives autour d'aujourd'hui
    const rhrGroups = Object.values(grpInfo.groupsById).filter(g => g.type === 'RHR');

    // Détermine si la journée utilise l'échelle verticale 24h (journée avec tournée ou fin de nuit)
    const hasToursToday = !!(data.kind === 'TOURS' && Array.isArray(data.tours) && data.tours.length);
    let hasIncomingCont = false;
    if (prevData && prevData.kind === 'TOURS' && Array.isArray(prevData.tours)) {
      prevData.tours.forEach(tPrev => { if (tPrev && tPrev.overnight) hasIncomingCont = true; });
    }
    const useTimeline = hasToursToday || hasIncomingCont;
    if (useTimeline) row.classList.add('has-timeline');

    const label = document.createElement('div');
    label.className = 'day-label';
    label.innerHTML =
      `<div class="day-label-top"><span class="day-num">${dayNum}</span><span>${DAYS_LETTER[dow]}</span></div>` +
      `<span class="tl-tick" style="top:6px;">00h</span>` +
      `<span class="tl-tick" style="top:34px;">06h</span>` +
      `<span class="tl-tick" style="top:68px;">12h</span>` +
      `<span class="tl-tick" style="top:102px;">18h</span>`;
    row.appendChild(label);

    if (dow === 1) {
      const wn = document.createElement('span');
      wn.className = 'week-num';
      wn.textContent = getISOWeek(dateObj);
      row.appendChild(wn);
    }

    const content = document.createElement('div');
    content.className = 'day-content';

    const guides = document.createElement('div');
    guides.className = 'tl-guides';
    guides.innerHTML =
      '<div class="tl-line" style="top:34px;"></div>' +
      '<div class="tl-line" style="top:68px;"></div>' +
      '<div class="tl-line" style="top:102px;"></div>';
    content.appendChild(guides);

    // Badges (AUJOURD'HUI / Ancrage)
    const topChips = document.createElement('div');
    topChips.className = 'pill-row';
    if (key === TODAY_KEY) {
      const tc = document.createElement('span');
      tc.className = 'today-chip';
      tc.textContent = "AUJOURD'HUI";
      topChips.appendChild(tc);
    }
    const exactAnc = getExactAnchorOnKey(key);
    if (exactAnc) {
      const g = getGrilleById(exactAnc.grilleId);
      const ac = document.createElement('span');
      ac.className = 'anchor-chip';
      ac.textContent = `⚓ ${g ? g.name : ''} • S${exactAnc.startWeek} ${DAYS_SHORT_MON[exactAnc.startDay || 0]}`;
      topChips.appendChild(ac);
    }

    // Liste ordonnée des blocs de la journée
    const items = [];

    // 1) Continuité après minuit de la veille
    if (prevData && prevData.kind === 'TOURS' && Array.isArray(prevData.tours)) {
      prevData.tours.forEach((tPrev, idx) => {
        if (tPrev && tPrev.overnight) {
          const ws = grpInfo.prevMap[idx];
          items.push({
            node: renderContBlockDOM(tPrev, ws && ws.groupId ? ws.groupRole : null),
            groupId: ws ? ws.groupId : null,
            groupRole: ws ? ws.groupRole : null,
            tour: tPrev,
            isCont: true
          });
        }
      });
    }

    const firstTourWs = hasToursToday ? grpInfo.curMap[0] : null;
    const firstGroupIncoming = !!(firstTourWs && firstTourWs.groupId && grpInfo.groupsById[firstTourWs.groupId] && grpInfo.groupsById[firstTourWs.groupId].startDayOffset < 0);
    const throughRhr = rhrGroups.find(g => g.startDayOffset < 0 && g.endDayOffset > 0 && !items.some(it => it.tour) && !hasToursToday);
    const hasIncomingTop = hasIncomingCont || firstGroupIncoming || !!throughRhr;

    // Placement automatique de la ligne perso
    const autoNotePos = hasIncomingTop ? 'after' : 'before';
    let usedPx = 0;

    if (noteText && autoNotePos === 'before') {
      const nEl = document.createElement('div');
      nEl.className = 'personal-note';
      nEl.style.marginBottom = '3px';
      nEl.textContent = noteText;
      content.appendChild(nEl);
      usedPx += 31;
    }

    if (topChips.childNodes.length && !hasIncomingTop) {
      items.push({ node: topChips, groupId: null, groupRole: null, tour: null, isChip: true });
    }

    // 2) Contenu du jour même
    if (data.kind === 'STATUS') {
      const sp = document.createElement('span');
      const isJfc = ['JFC1', 'JFC2'].includes(data.code);
      const isPurple = ['RP', 'CA', 'RM', 'RG', 'AH', 'CET'].includes(data.code) || isRfStatusCode(data.code);
      sp.className = 'pill ' + (isJfc ? 'pill-jfc' : (isPurple ? 'pill-purple' : 'pill-dispo'));
      sp.textContent = data.code;
      items.push({ node: sp, groupId: null, groupRole: null, tour: null });
    } else if (hasToursToday) {
      data.tours.forEach((t, idx) => {
        if (t) {
          const ws = grpInfo.curMap[idx];
          items.push({
            node: renderTourBlockDOM(t, ws && ws.groupId ? ws.groupRole : null),
            groupId: ws ? ws.groupId : null,
            groupRole: ws ? ws.groupRole : null,
            tour: t
          });
        }
      });
    }

    if (topChips.childNodes.length && hasIncomingTop) {
      items.push({ node: topChips, groupId: null, groupRole: null, tour: null, isChip: true });
    }

    // Cas particulier : journée vide intermédiaire traversée par un RHR (gap === 2)
    if (throughRhr) {
      const thru = document.createElement('div');
      thru.className = 'rhr-center-link rhr-link-through';
      content.appendChild(thru);
      items.forEach(it => { content.appendChild(it.node); });
    } else {
      // Chaque tournée a son rectangle fin, et un trait noir central relie UNIQUEMENT deux tournées RHR
      // du centre bas du rectangle de la 1re tournée jusqu'au centre haut du rectangle de la 2e tournée.
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const grp = (it.groupId && grpInfo.groupsById[it.groupId] && grpInfo.groupsById[it.groupId].type === 'RHR')
          ? grpInfo.groupsById[it.groupId]
          : null;

        // Arrivée du trait noir depuis le haut de la journée jusqu'au centre haut du rectangle de la 2e tournée RHR
        if (grp && it.groupRole === 'IN' && !it.isCont && grp.startDayOffset < 0) {
          const upLink = document.createElement('div');
          upLink.className = 'rhr-center-link rhr-link-up';
          const targetPx = useTimeline ? psTimeToOffsetPx(it.tour.psTime) : 14;
          const linkH = Math.max(14, targetPx - usedPx);
          upLink.style.height = (linkH + 4) + 'px';
          content.appendChild(upLink);
          usedPx += linkH;

          content.appendChild(it.node);
          usedPx += estimateTourHeightPx(it.tour);
          continue;
        }

        // Positionnement vertical 24h pour toute tournée démarrant aujourd'hui
        if (useTimeline && it.tour && !it.isCont) {
          const targetPx = psTimeToOffsetPx(it.tour.psTime);
          const marginPx = Math.max(i > 0 ? 6 : 0, targetPx - usedPx);
          if (marginPx > 0) it.node.style.marginTop = marginPx + 'px';
          usedPx += marginPx + estimateTourHeightPx(it.tour);
        } else if (it.isCont) {
          usedPx += 32;
        } else if (it.isChip) {
          usedPx += 20;
        }

        content.appendChild(it.node);

        // Si ce bloc termine la 1re tournée d'un RHR, tracer le trait noir central depuis son centre bas
        const isRhrOutEnd = grp && it.groupRole === 'OUT' && (!it.tour.overnight || it.isCont);
        if (isRhrOutEnd) {
          const nextIt = items[i + 1];
          if (nextIt && nextIt.groupId === grp.id && nextIt.groupRole === 'IN' && !nextIt.isCont) {
            // 2e tournée RHR le même jour : trait noir central du centre bas du 1er rectangle au centre haut du 2e rectangle
            const midLink = document.createElement('div');
            midLink.className = 'rhr-center-link rhr-link-mid';
            const targetInPx = useTimeline ? psTimeToOffsetPx(nextIt.tour.psTime) : 16;
            const gapH = Math.max(16, targetInPx - usedPx);
            midLink.style.height = gapH + 'px';
            content.appendChild(midLink);
            usedPx += gapH;

            i++;
            content.appendChild(nextIt.node);
            usedPx += estimateTourHeightPx(nextIt.tour);
          } else if (grp.endDayOffset > 0) {
            // 2e tournée RHR le lendemain ou surlendemain : trait noir central du centre bas du 1er rectangle jusqu'en bas de la case
            const downLink = document.createElement('div');
            downLink.className = 'rhr-center-link rhr-link-down';
            content.appendChild(downLink);
          }
        }
      }
    }

    if (noteText && autoNotePos === 'after') {
      const nEl = document.createElement('div');
      nEl.className = 'personal-note';
      nEl.style.marginTop = '4px';
      nEl.textContent = noteText;
      content.appendChild(nEl);
    }

    row.appendChild(content);
    attachDayInteractions(row, key);
    return row;
  }

  function buildMonthBlock(year, month) {
    const block = document.createElement('section');
    block.className = 'month-block';
    block.dataset.year = year;
    block.dataset.month = month;

    const header = document.createElement('div');
    header.className = 'month-header';
    header.textContent = `${MONTHS_FR[month]} ${year}`;
    block.appendChild(header);

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    for (let d = 1; d <= daysInMonth; d++) {
      block.appendChild(buildDayRow(new Date(year, month, d)));
    }
    return block;
  }

  function refreshDateAndNext(key) {
    const base = fromKey(key);
    for (let off = -2; off <= 2; off++) {
      const dt = addDays(base, off);
      const k = toKey(dt);
      const existing = document.querySelector(`.day-row[data-date="${k}"]`);
      if (existing) existing.replaceWith(buildDayRow(dt));
    }
    if (currentViewMode === 'week') {
      const prevScroll = window.scrollY;
      if (weekStartMon && weekEndMon) {
        const curTodayMonKey = toKey(getMondayOfWeek(new Date()));
        weekViewEl.innerHTML = '';
        let cur = new Date(weekStartMon);
        while (cur <= weekEndMon) {
          weekViewEl.appendChild(buildWeekCard(cur, curTodayMonKey));
          cur = addDays(cur, 7);
        }
        window.scrollTo(0, prevScroll);
      } else {
        focusDate = base;
        renderWeekView();
        scrollToWeekDate(base, false);
      }
    }
    if (currentViewMode === 'month') {
      const prevScroll = window.scrollY;
      if (monthViewStartYM && monthViewEndYM) {
        monthViewEl.innerHTML = '';
        pendingMonthRhrDraw = [];
        const frag = document.createDocumentFragment();
        const built = [];
        let cur = { ...monthViewStartYM };
        while (cur.y < monthViewEndYM.y || (cur.y === monthViewEndYM.y && cur.m <= monthViewEndYM.m)) {
          const item = buildMonthViewCard(cur.y, cur.m);
          frag.appendChild(item.card);
          built.push(item);
          cur = shiftYM(cur, 1);
        }
        monthViewEl.appendChild(frag);
        built.forEach(item => item.finalize());
        window.scrollTo(0, prevScroll);
      } else {
        focusDate = base;
        renderMonthView();
        scrollToMonthViewDate(base, false);
      }
    }
  }

  function rerenderVisibleMonths() {
    const prevScroll = window.scrollY;
    if (currentViewMode === 'week') renderWeekView();
    if (currentViewMode === 'month') renderMonthView();
    window.scrollTo(0, prevScroll);
    updateTopBarInfo();
  }

  // =========================================================================
  // 6. VUES (JOUR / SEMAINE / MOIS) + SWIPE HORIZONTAL + DÉFILEMENT INFINI
  // =========================================================================
  const agendaEl = document.getElementById('agenda');
  const weekViewEl = document.getElementById('weekView');
  const monthViewEl = document.getElementById('monthView');
  const topYearEl = document.getElementById('topYear');
  const topRoulNameEl = document.getElementById('topRoulName');

  const VIEW_LEVELS = ['month'];
  let currentViewMode = 'month';
  let focusDate = new Date();
  let startYM = null;
  let endYM = null;
  let isLoadingScroll = false;
  let lastSwipeTime = 0;

  function getMondayOfWeek(d) {
    const day = d.getDay();
    const diff = (day === 0 ? -6 : 1 - day);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff);
  }

  const fabTodayEl = document.getElementById('fabToday');

  function updateFabTodayState() {
    if (!fabTodayEl) return;
    fabTodayEl.style.display = 'inline-flex';

    let nearToday = false;
    if (currentViewMode === 'month') {
      const todayCell = monthViewEl ? monthViewEl.querySelector('.mo-cell.is-today') : null;
      if (todayCell) {
        const rect = todayCell.getBoundingClientRect();
        nearToday = (rect.bottom > 60 && rect.top < window.innerHeight - 20);
      }
    } else if (currentViewMode === 'day') {
      const todayRow = document.querySelector(`.day-row[data-date="${TODAY_KEY}"]`);
      if (todayRow) {
        const rect = todayRow.getBoundingClientRect();
        nearToday = (rect.bottom > 84 && rect.top < window.innerHeight - 40);
      }
    } else if (currentViewMode === 'week') {
      const todayWkRow = document.querySelector(`.wk-day-row[data-date="${TODAY_KEY}"]`);
      if (todayWkRow) {
        const rect = todayWkRow.getBoundingClientRect();
        nearToday = (rect.bottom > 84 && rect.top < window.innerHeight - 40);
      }
    }
    fabTodayEl.classList.toggle('is-at-today', nearToday);
  }

  function captureVisibleFocusDate() {
    if (currentViewMode === 'day') {
      const rows = document.querySelectorAll('.day-row');
      for (const r of rows) {
        const rect = r.getBoundingClientRect();
        if (rect.bottom > 118) {
          if (r.dataset.date) focusDate = fromKey(r.dataset.date);
          break;
        }
      }
    } else if (currentViewMode === 'week') {
      const rows = document.querySelectorAll('.wk-day-row');
      for (const r of rows) {
        const rect = r.getBoundingClientRect();
        if (rect.bottom > 90) {
          if (r.dataset.date) focusDate = fromKey(r.dataset.date);
          break;
        }
      }
    } else if (currentViewMode === 'month') {
      const cards = document.querySelectorAll('.mo-card');
      for (const c of cards) {
        const rect = c.getBoundingClientRect();
        if (rect.bottom > 95) {
          const y = Number(c.dataset.year);
          const m = Number(c.dataset.month);
          if (!isNaN(y) && !isNaN(m)) {
            const now = new Date();
            if (now.getFullYear() === y && now.getMonth() === m) focusDate = now;
            else focusDate = new Date(y, m, 1);
          }
          break;
        }
      }
    }
  }

  function scrollToWeekDate(targetDt, smooth) {
    const k = toKey(targetDt);
    const monKey = toKey(getMondayOfWeek(targetDt));
    const cardEl = document.querySelector(`.wk-card[data-week-mon="${monKey}"]`);
    const targetEl = cardEl || document.querySelector(`.wk-day-row[data-date="${k}"]`);
    if (targetEl) {
      const y = targetEl.getBoundingClientRect().top + window.scrollY - 84;
      window.scrollTo({ top: Math.max(0, y), behavior: smooth ? 'smooth' : 'auto' });
    }
  }

  function setViewMode(mode, targetDate, animDir) {
    mode = 'month';
    if (targetDate) focusDate = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate());
    else captureVisibleFocusDate();

    currentViewMode = 'month';
    if (monthViewEl) monthViewEl.style.display = 'block';

    renderMonthView();
    scrollToMonthViewDate(focusDate, false);

    topYearEl.textContent = String(focusDate.getFullYear());
    const anc = getActiveAnchorForKey(toKey(focusDate));
    const g = anc ? getGrilleById(anc.grilleId) : null;
    topRoulNameEl.textContent = g ? g.name : 'Sans grille';
    updateFabTodayState();
  }

  document.querySelectorAll('.view-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      setViewMode(btn.dataset.view);
    });
  });

  // Geste Swipe horizontal (fiabilisé Android / iOS / tactile) :
  // - Glisser de droite à gauche (dx < 0) : Jour -> Semaine -> Mois
  // - Glisser de gauche à droite (dx > 0) : Mois -> Semaine -> Jour
  let swipeStartX = 0, swipeStartY = 0, swipeLastX = 0, swipeLastY = 0, swipeActive = false;

  function beginSwipe(x, y, target) {
    if (document.querySelector('.modal-backdrop.open')) { swipeActive = false; return; }
    const tag = (target && target.tagName) || '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON') {
      swipeActive = false;
      return;
    }
    swipeStartX = swipeLastX = x;
    swipeStartY = swipeLastY = y;
    swipeActive = true;
  }

  function moveSwipe(x, y) {
    if (!swipeActive) return;
    swipeLastX = x;
    swipeLastY = y;
  }

  function finishSwipe(endX, endY) {
    if (!swipeActive) return;
    swipeActive = false;
    if (document.querySelector('.modal-backdrop.open')) return;
    if (Date.now() - lastSwipeTime < 280) return;

    const fx = typeof endX === 'number' ? endX : swipeLastX;
    const fy = typeof endY === 'number' ? endY : swipeLastY;
    const dx = fx - swipeStartX;
    const dy = fy - swipeStartY;

    if (Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      const idx = VIEW_LEVELS.indexOf(currentViewMode);
      if (dx < 0 && idx < VIEW_LEVELS.length - 1) {
        lastSwipeTime = Date.now();
        setViewMode(VIEW_LEVELS[idx + 1], null, 'next');
      } else if (dx > 0 && idx > 0) {
        lastSwipeTime = Date.now();
        setViewMode(VIEW_LEVELS[idx - 1], null, 'prev');
      }
    }
  }

  document.addEventListener('touchstart', (e) => {
    if (!e.touches || e.touches.length !== 1) { swipeActive = false; return; }
    beginSwipe(e.touches[0].clientX, e.touches[0].clientY, e.target);
  }, { passive: true, capture: true });

  document.addEventListener('touchmove', (e) => {
    if (!swipeActive || !e.touches || e.touches.length !== 1) return;
    moveSwipe(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true, capture: true });

  document.addEventListener('touchend', (e) => {
    const t = e.changedTouches && e.changedTouches[0];
    finishSwipe(t ? t.clientX : swipeLastX, t ? t.clientY : swipeLastY);
  }, { passive: true, capture: true });

  document.addEventListener('touchcancel', () => {
    finishSwipe(swipeLastX, swipeLastY);
  }, { passive: true, capture: true });

  // Secours Pointer Events (si le navigateur privilégie PointerEvent)
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') return; // déjà géré par touchstart
    if (e.button !== 0) return;
    beginSwipe(e.clientX, e.clientY, e.target);
  }, { passive: true, capture: true });

  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    moveSwipe(e.clientX, e.clientY);
  }, { passive: true, capture: true });

  document.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'touch') return;
    finishSwipe(e.clientX, e.clientY);
  }, { passive: true, capture: true });

  // ----- RENDU VUE SEMAINE (Chaque hauteur de case = 24h, 2e tournée empilée en dessous) -----
  const WK_ROW_H = 40;       // Case standard = 40px = 24 heures
  const WK_ROW_H_MULTI = 58; // Case avec 2 tournées empilées = 58px = 24 heures

  function getTourPsMins(t) {
    const m = timeToMinutes(t && t.psTime);
    return m !== null ? m : 0;
  }

  function getTourFsMins(t, psMins) {
    const m = timeToMinutes(t && t.fsTime);
    return m !== null ? m : Math.min(1439, psMins + 480);
  }

  function computeWeekAmplitudeBars(monDate) {
    const dayDataByOff = {};
    const shifts = [];
    for (let off = -3; off <= 9; off++) {
      const dt = addDays(monDate, off);
      const data = getDayData(dt);
      dayDataByOff[off] = data;
      if (data.kind === 'TOURS' && Array.isArray(data.tours)) {
        data.tours.forEach((t, idx) => {
          if (t) shifts.push({ dayOffset: off, slotIdx: idx, tour: t, paired: false });
        });
      }
    }

    const intervals = [];

    // 1) Paires RHR : de la PS de la 1re tournée jusqu'à la FS de la 2e tournée
    for (let i = 0; i < shifts.length - 1; i++) {
      const cur = shifts[i];
      const nxt = shifts[i + 1];
      if (cur.paired) continue;
      if (isRHRPlace(cur.tour.fsPlace)) {
        const gap = nxt.dayOffset - cur.dayOffset;
        let isLinked = false;
        if (gap === 0 && !cur.tour.overnight) isLinked = true;
        else if (gap === 1) isLinked = true;
        else if (gap === 2) {
          const mid = dayDataByOff[cur.dayOffset + 1];
          if (!mid || mid.kind === 'EMPTY') isLinked = true;
        }
        if (isLinked) {
          cur.paired = true;
          nxt.paired = true;
          const ps1 = getTourPsMins(cur.tour);
          const fs1 = getTourFsMins(cur.tour, ps1);
          const endOff1 = cur.dayOffset + ((cur.tour.overnight || fs1 < ps1) ? 1 : 0);
          const ps2 = getTourPsMins(nxt.tour);
          const fs2 = getTourFsMins(nxt.tour, ps2);
          const endOff2 = nxt.dayOffset + ((nxt.tour.overnight || fs2 < ps2) ? 1 : 0);
          const start1 = cur.dayOffset + ps1 / 1440;
          const end1 = endOff1 + fs1 / 1440;
          const start2 = nxt.dayOffset + ps2 / 1440;
          const end2 = endOff2 + fs2 / 1440;
          intervals.push({ startDays: start1, endDays: end1, kind: 'work' });
          if (start2 > end1) {
            intervals.push({ startDays: end1, endDays: start2, kind: 'rhr' });
          }
          intervals.push({ startDays: start2, endDays: end2, kind: 'work' });
        }
      }
    }

    // 2) Tournées même période (non RHR) : de PS à FS
    shifts.forEach(s => {
      if (!s.paired) {
        const ps = getTourPsMins(s.tour);
        const fs = getTourFsMins(s.tour, ps);
        const endOff = s.dayOffset + ((s.tour.overnight || fs < ps) ? 1 : 0);
        intervals.push({
          startDays: s.dayOffset + ps / 1440,
          endDays: endOff + fs / 1440
        });
      }
    });

    return intervals;
  }

  let weekStartMon = null;
  let weekEndMon = null;

  function buildWeekCard(mon, curTodayMonKey) {
    const sun = addDays(mon, 6);
    const monKey = toKey(mon);
    const isoW = getISOWeek(mon);

    const card = document.createElement('div');
    card.className = 'wk-card';
    card.dataset.weekMon = monKey;
    card.dataset.year = String(mon.getFullYear());

    const daysWrap = document.createElement('div');
    daysWrap.className = 'wk-days-wrap';

    const rhrOutDays = new Set();
    const rhrInDays = new Set();
    const dayInfos = [];
    for (let d = 0; d < 7; d++) {
      const dt = addDays(mon, d);
      const k = toKey(dt);
      const dow = dt.getDay();
      const data = getDayData(dt);
      const prevData = getDayData(addDays(dt, -1));
      const rawNote = state.notes && state.notes[k];
      const noteText = typeof rawNote === 'string' ? rawNote.trim() : (rawNote && rawNote.text ? rawNote.text.trim() : '');
      const validTours = (data.kind === 'TOURS' && Array.isArray(data.tours)) ? data.tours.filter(Boolean) : [];
      const prevOvernight = (prevData.kind === 'TOURS' && Array.isArray(prevData.tours)) ? prevData.tours.filter(t => t && t.overnight) : [];
      dayInfos.push({ d, dt, k, dow, data, prevData, noteText, validTours, prevOvernight });
    }

    for (let d = 0; d < 7; d++) {
      const cur = dayInfos[d];
      const hasRhrOut = cur.validTours.some(t => isRHRPlace(t.fsPlace));
      if (hasRhrOut) {
        let linked = false;
        for (let nd = d + 1; nd <= Math.min(6, d + 2); nd++) {
          const cand = dayInfos[nd];
          if (cand.validTours.length > 0) {
            rhrOutDays.add(d);
            rhrInDays.add(nd);
            linked = true;
            break;
          }
          if (cand.data && cand.data.kind === 'STATUS') break;
        }
        if (!linked && d === 6) rhrOutDays.add(6);
      }
      const hasRhrIn = cur.validTours.some(t => isRHRPlace(t.psPlace));
      if (hasRhrIn) {
        rhrInDays.add(d);
        if (d === 0) {
          const prevTours = (cur.prevData.kind === 'TOURS' && Array.isArray(cur.prevData.tours)) ? cur.prevData.tours.filter(Boolean) : [];
          if (prevTours.some(t => isRHRPlace(t.fsPlace))) rhrOutDays.add(-1);
        }
      }
    }

    for (let d = 0; d < 7; d++) {
      const info = dayInfos[d];
      const { dt, k, dow, data, noteText, validTours } = info;
      const isOutRhr = rhrOutDays.has(d);
      const isInRhr = rhrInDays.has(d);

      const r = document.createElement('div');
      r.className = 'wk-day-row ' + DOW_BG_CLASS[dow] + (k === TODAY_KEY ? ' is-today' : '') + (validTours.length >= 2 ? ' has-multi-tours' : '');
      r.dataset.date = k;

      const dLbl = document.createElement('div');
      dLbl.className = 'wk-day-date';
      dLbl.textContent = `${DAYS_SHORT_MON[d]} ${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`;
      r.appendChild(dLbl);

      const body = document.createElement('div');
      body.className = 'wk-day-body';

      if (noteText) {
        const nt = document.createElement('span');
        nt.className = 'personal-note';
        nt.style.fontSize = '11px';
        nt.style.padding = '1px 5px';
        nt.style.whiteSpace = 'nowrap';
        nt.textContent = noteText;
        body.appendChild(nt);
      }

      if (validTours.length) {
        validTours.forEach((t) => {
          const fCard = document.createElement('div');
          const tourIsRhrOut = isRHRPlace(t.fsPlace);
          const tourIsRhrIn = isRHRPlace(t.psPlace);
          const tourIsSamePeriod = !tourIsRhrOut && !tourIsRhrIn && !t.overnight;

          const edgeCls =
            (tourIsSamePeriod ? ' is-same-period' : '') +
            (tourIsRhrOut && isOutRhr ? ' is-rhr-out' : '') +
            (tourIsRhrIn && isInRhr ? ' is-rhr-in' : '');

          fCard.className = 'wk-frise-card' + edgeCls;
          fCard.style.flexWrap = 'nowrap';
          fCard.style.whiteSpace = 'nowrap';
          fCard.dataset.rhrRole = tourIsRhrOut ? 'OUT' : (tourIsRhrIn ? 'IN' : '');

          const psTxt = `${t.psPlace || ''} ${formatH(t.psTime)}`.replace(/\s+/g, ' ').trim();
          const fsTxt = `${t.fsPlace || ''} ${formatH(t.fsTime)}`.replace(/\s+/g, ' ').trim();
          const arrowTxt = (psTxt && fsTxt) ? ` → ${fsTxt}` : (fsTxt ? ` ${fsTxt}` : '');

          const oneLineTxt = (psTxt && fsTxt) ? `${psTxt} → ${fsTxt}` : (psTxt || fsTxt);
          fCard.innerHTML = `
            <span class="wk-clean-code">${t.code || ''}</span>
            <span class="wk-clean-psfs">${oneLineTxt}</span>
          `;
          body.appendChild(fCard);
        });
      } else if (data.kind === 'STATUS') {
        const sp = document.createElement('span');
        const isJfc = ['JFC1', 'JFC2'].includes(data.code);
        const isPurple = ['RP', 'CA', 'RM', 'RG', 'AH'].includes(data.code) || isRfStatusCode(data.code);
        sp.className = 'pill ' + (isJfc ? 'pill-jfc' : (isPurple ? 'pill-purple' : 'pill-dispo'));
        sp.style.fontSize = '11.5px';
        sp.textContent = data.code;
        body.appendChild(sp);
      }

      r.appendChild(body);
      r.onclick = () => {
        if (Date.now() - lastSwipeTime < 300) return;
        openAdminModal(k);
      };
      daysWrap.appendChild(r);
    }

    requestAnimationFrame(() => {
      const wrapRect = daysWrap.getBoundingClientRect();
      if (!wrapRect.width) return;
      const cards = Array.from(daysWrap.querySelectorAll('.wk-frise-card'));
      for (let i = 0; i < cards.length - 1; i++) {
        const a = cards[i];
        const b = cards[i + 1];
        if (a.dataset.rhrRole === 'OUT' && b.dataset.rhrRole === 'IN') {
          const rA = a.getBoundingClientRect();
          const rB = b.getBoundingClientRect();
          const leftX = rA.left - wrapRect.left;
          const topY = rA.bottom - wrapRect.top - 2;
          const botY = rB.top - wrapRect.top + 2;
          if (botY > topY) {
            const conn = document.createElement('div');
            conn.className = 'wk-rhr-connector';
            conn.style.left = leftX + 'px';
            conn.style.top = topY + 'px';
            conn.style.height = (botY - topY) + 'px';
            daysWrap.appendChild(conn);
          }
        }
      }
    });

    card.appendChild(daysWrap);

    const weekEpochIdx = Math.floor(Date.UTC(mon.getFullYear(), mon.getMonth(), mon.getDate()) / 604800000);
    const parityCls = (Math.abs(weekEpochIdx) % 2 === 0) ? ' is-wk-even' : ' is-wk-odd';
    const sideHdr = document.createElement('div');
    sideHdr.className = 'wk-side-hdr' + parityCls + (monKey === curTodayMonKey ? ' is-cur-wk' : '');
    sideHdr.title = `Semaine ${isoW} (${mon.getDate()} ${MONTHS_SHORT[mon.getMonth()]} – ${sun.getDate()} ${MONTHS_SHORT[sun.getMonth()]} ${sun.getFullYear()})`;

    ['S', 'E', 'M'].forEach(ch => {
      const sp = document.createElement('span');
      sp.className = 'wk-side-char';
      sp.textContent = ch;
      sideHdr.appendChild(sp);
    });

    const sep = document.createElement('span');
    sep.className = 'wk-side-sep';
    sideHdr.appendChild(sep);

    String(isoW).split('').forEach(digit => {
      const sp = document.createElement('span');
      sp.className = 'wk-side-char is-num';
      sp.textContent = digit;
      sideHdr.appendChild(sp);
    });

    card.appendChild(sideHdr);

    return card;
  }

  function prependWeeks(count) {
    if (!weekStartMon) return;
    const prevHeight = document.documentElement.scrollHeight;
    const prevScroll = window.scrollY;
    const curTodayMonKey = toKey(getMondayOfWeek(new Date()));
    const frag = document.createDocumentFragment();
    const newStart = addDays(weekStartMon, -count * 7);
    for (let i = 0; i < count; i++) {
      frag.appendChild(buildWeekCard(addDays(newStart, i * 7), curTodayMonKey));
    }
    weekViewEl.insertBefore(frag, weekViewEl.firstChild);
    weekStartMon = newStart;
    window.scrollTo(0, prevScroll + (document.documentElement.scrollHeight - prevHeight));
  }

  function appendWeeks(count) {
    if (!weekEndMon) return;
    const curTodayMonKey = toKey(getMondayOfWeek(new Date()));
    const frag = document.createDocumentFragment();
    for (let i = 1; i <= count; i++) {
      const m = addDays(weekEndMon, i * 7);
      frag.appendChild(buildWeekCard(m, curTodayMonKey));
    }
    weekEndMon = addDays(weekEndMon, count * 7);
    weekViewEl.appendChild(frag);
  }

  function renderWeekView() {
    weekViewEl.innerHTML = '';
    const baseMon = getMondayOfWeek(focusDate);
    const curTodayMonKey = toKey(getMondayOfWeek(new Date()));

    weekStartMon = addDays(baseMon, -6 * 7);
    weekEndMon = addDays(baseMon, 10 * 7);

    for (let wOff = -6; wOff <= 10; wOff++) {
      const mon = addDays(baseMon, wOff * 7);
      weekViewEl.appendChild(buildWeekCard(mon, curTodayMonKey));
    }
  }

  // ----- RENDU VUE MOIS (Esthétique Vue Jour + Traits bleu marine & bleu pastel RHR centrés verticalement) -----
  function createMonthBar(startMins, endMins, isRhr) {
    const bar = document.createElement('div');
    bar.className = isRhr ? 'mo-rhr-bar' : 'mo-amp-bar';
    const s = Math.max(0, Math.min(1440, startMins));
    const e = Math.max(s + (isRhr ? 8 : 24), Math.min(1440, endMins));
    bar.style.left = ((s / 1440) * 100).toFixed(2) + '%';
    bar.style.width = (((e - s) / 1440) * 100).toFixed(2) + '%';
    if (s <= 1) { bar.style.borderTopLeftRadius = '0'; bar.style.borderBottomLeftRadius = '0'; }
    if (e >= 1439) { bar.style.borderTopRightRadius = '0'; bar.style.borderBottomRightRadius = '0'; }
    return bar;
  }

  function layoutMonthGridLabelsAndLines(grid) {
    const gRect = grid.getBoundingClientRect();
    const rowW = gRect.width;
    if (!rowW) return;

    // 1) Placement initial par case (coordonnées locales converties en coordonnées ligne)
    const cells = Array.from(grid.querySelectorAll('.mo-cell'));
    const rowsMap = new Map();

    cells.forEach(cell => {
      const rIdx = Number(cell.dataset.rowIdx || 0);
      if (!rowsMap.has(rIdx)) rowsMap.set(rIdx, []);
      const stage = cell.querySelector('.mo-stage');
      if (!stage) return;

      const sRect = stage.getBoundingClientRect();
      const stageW = sRect.width;
      if (!stageW) return;
      const stageOffsetX = sRect.left - gRect.left;

      const tEls = Array.from(stage.querySelectorAll('.mo-tour-lbl'));
      const rEls = Array.from(stage.querySelectorAll('.mo-lbl-rhr'));
      if (rEls.length > 1) {
        for (let k = 1; k < rEls.length; k++) rEls[k].remove();
      }
      const rEl = stage.querySelector('.mo-lbl-rhr');

      tEls.forEach(el => {
        const sMins = Number(el.dataset.startMins || 0);
        const eMins = Number(el.dataset.endMins || 720);
        const midPct = ((sMins + eMins) / 2) / 1440;
        const localX = midPct * stageW;
        const w = el.offsetWidth || (el.textContent.length * 5.6);
        const hw = w / 2 + 1;
        rowsMap.get(rIdx).push({
          kind: 'tour',
          el,
          stageOffsetX,
          stageW,
          x: stageOffsetX + localX,
          w,
          hw,
          rhrPairId: el.dataset.rhrPairId || '',
          rhrSide: el.dataset.rhrSide || ''
        });
      });

      if (rEl) {
        const m = Number(rEl.dataset.midMins || 720);
        const localX = (m / 1440) * stageW;
        const w = rEl.offsetWidth || (rEl.textContent.length * 5.4);
        const hw = w / 2 + 1;
        rowsMap.get(rIdx).push({
          kind: 'rhr',
          el: rEl,
          stageOffsetX,
          stageW,
          x: stageOffsetX + localX,
          w,
          hw,
          rhrPairId: rEl.dataset.rhrPairId || ''
        });
      }
    });

    // 2) Résolution des collisions par ligne de calendrier (7 jours)
    const GAP = 2;
    rowsMap.forEach(items => {
      if (!items.length) return;

      // Clamper d'abord chaque élément dans les bords gauche/droite du calendrier
      items.forEach(it => {
        it.x = Math.max(it.hw + 1, Math.min(rowW - it.hw - 1, it.x));
      });

      // Pour chaque lieu de découché RHR, écarter les 2 tournées d'égale distance (gauche / droite),
      // et si une tournée atteint un bord du calendrier, la bloquer au bord et décaler davantage l'autre.
      const rhrItems = items.filter(it => it.kind === 'rhr');
      rhrItems.forEach(rIt => {
        const leftT = items.find(it => it.kind === 'tour' && it.rhrPairId === rIt.rhrPairId && it.rhrSide === 'left');
        const rightT = items.find(it => it.kind === 'tour' && it.rhrPairId === rIt.rhrPairId && it.rhrSide === 'right');

        if (leftT && rightT) {
          const needed = leftT.hw + GAP + rIt.w + GAP + rightT.hw;
          const dist = rightT.x - leftT.x;
          const minL = leftT.hw + 1;
          const maxR = rowW - rightT.hw - 1;

          if (dist < needed) {
            const deficit = needed - dist;
            let newL = leftT.x - deficit / 2;
            let newR = rightT.x + deficit / 2;

            if (newL < minL) {
              // Bloqué au bord gauche : on décale davantage la tournée de droite
              newL = minL;
              newR = Math.min(maxR, newL + needed);
            } else if (newR > maxR) {
              // Bloqué au bord droit : on décale davantage la tournée de gauche
              newR = maxR;
              newL = Math.max(minL, newR - needed);
            }

            leftT.x = newL;
            rightT.x = newR;
          }
          // Centrer exactement le lieu de découché entre les bords intérieurs des deux tournées
          const innerL = leftT.x + leftT.hw;
          const innerR = rightT.x - rightT.hw;
          rIt.x = Math.max(rIt.hw + 1, Math.min(rowW - rIt.hw - 1, (innerL + innerR) / 2));
        } else if (leftT && !rightT) {
          // Cas bord de semaine (ex. Dimanche -> Lundi suivant)
          const minDist = leftT.hw + GAP + rIt.hw;
          if (rIt.x - leftT.x < minDist) {
            const minL = leftT.hw + 1;
            const maxR = rowW - rIt.hw - 1;
            const deficit = minDist - (rIt.x - leftT.x);
            let newL = leftT.x - deficit / 2;
            let newR = rIt.x + deficit / 2;
            if (newR > maxR) { newR = maxR; newL = Math.max(minL, newR - minDist); }
            else if (newL < minL) { newL = minL; newR = Math.min(maxR, newL + minDist); }
            leftT.x = newL;
            rIt.x = newR;
          }
        } else if (rightT && !leftT) {
          const minDist = rIt.hw + GAP + rightT.hw;
          if (rightT.x - rIt.x < minDist) {
            const minL = rIt.hw + 1;
            const maxR = rowW - rightT.hw - 1;
            const deficit = minDist - (rightT.x - rIt.x);
            let newL = rIt.x - deficit / 2;
            let newR = rightT.x + deficit / 2;
            if (newL < minL) { newL = minL; newR = Math.min(maxR, newL + minDist); }
            else if (newR > maxR) { newR = maxR; newL = Math.max(minL, newR - minDist); }
            rIt.x = newL;
            rightT.x = newR;
          }
        }
      });

      // Passe légère anti-chevauchement entre étiquettes voisines sur la même ligne
      items.sort((a, b) => a.x - b.x);
      for (let i = 0; i < items.length - 1; i++) {
        const a = items[i];
        const b = items[i + 1];
        const minDist = a.hw + b.hw + GAP;
        if (b.x - a.x < minDist) {
          const deficit = minDist - (b.x - a.x);
          const minA = a.hw + 1;
          const maxB = rowW - b.hw - 1;
          let newA = a.x - deficit / 2;
          let newB = b.x + deficit / 2;
          if (newA < minA) { newA = minA; newB = Math.min(maxB, newA + minDist); }
          else if (newB > maxB) { newB = maxB; newA = Math.max(minA, newB - minDist); }
          a.x = newA;
          b.x = newB;
        }
      }

      // 3) Appliquer la position finale en coordonnées locales de chaque stage
      items.forEach(it => {
        const localLeft = it.x - it.stageOffsetX;
        it.el.style.left = localLeft.toFixed(1) + 'px';
        it.el.style.top = '0px';
      });
    });
  }

  let pendingMonthRhrDraw = [];
  let monthViewStartYM = null;
  let monthViewEndYM = null;

  function buildMonthViewCard(ty, tm) {
    const card = document.createElement('div');
    card.className = 'mo-card';
    card.dataset.year = String(ty);
    card.dataset.month = String(tm);

    const hdr = document.createElement('div');
    hdr.className = 'mo-card-hdr';
    hdr.textContent = `${MONTHS_FR[tm]} ${ty}`;
    card.appendChild(hdr);

    const dowHdr = document.createElement('div');
    dowHdr.className = 'mo-dow-row';
    const monToSunClasses = ['is-mon', 'is-tue', 'is-wed', 'is-thu', 'is-fri', 'is-sat', 'is-sun'];
    DAYS_SHORT_MON.forEach((dn, idx) => {
      const s = document.createElement('span');
      s.className = 'mo-dow-cell ' + monToSunClasses[idx];
      s.textContent = dn;
      dowHdr.appendChild(s);
    });
    card.appendChild(dowHdr);

    const grid = document.createElement('div');
    grid.className = 'mo-grid';

    const firstDowMon = mondayIndex(new Date(ty, tm, 1));
    const daysInMo = new Date(ty, tm + 1, 0).getDate();
    const totalCells = Math.ceil((firstDowMon + daysInMo) / 7) * 7;

    const gridStartDate = new Date(ty, tm, 1 - firstDowMon);
    const dayDataMap = {};
    const windowShifts = [];
    for (let c = -3; c < totalCells + 3; c++) {
      const dt = addDays(gridStartDate, c);
      const data = getDayData(dt);
      dayDataMap[c] = data;
      if (data.kind === 'TOURS' && Array.isArray(data.tours)) {
        data.tours.forEach((t, slotIdx) => {
          if (t) {
            windowShifts.push({ cellIdx: c, slotIdx, tour: t, paired: false });
          }
        });
      }
    }

    const intervals = [];
    for (let i = 0; i < windowShifts.length - 1; i++) {
      const cur = windowShifts[i];
      const nxt = windowShifts[i + 1];
      if (cur.paired) continue;
      if (isRHRPlace(cur.tour.fsPlace)) {
        const fsNorm = String(cur.tour.fsPlace || '').trim().toUpperCase();
        const nxtPsNorm = String(nxt.tour.psPlace || '').trim().toUpperCase();
        const gap = nxt.cellIdx - cur.cellIdx;
        let isLinked = false;
        if (nxtPsNorm === fsNorm) {
          if (gap === 0 && !cur.tour.overnight) isLinked = true;
          else if (gap === 1) isLinked = true;
          else if (gap === 2) {
            const mid = dayDataMap[cur.cellIdx + 1];
            if (!mid || mid.kind === 'EMPTY') isLinked = true;
          }
        }
        if (isLinked) {
          cur.paired = true;
          nxt.paired = true;
          const rhrPairId = 'rhr_' + cur.cellIdx + '_' + cur.slotIdx + '_' + nxt.cellIdx + '_' + nxt.slotIdx;
          cur.rhrPairId = rhrPairId;
          cur.rhrSide = 'left';
          nxt.rhrPairId = rhrPairId;
          nxt.rhrSide = 'right';
          const ps1 = getTourPsMins(cur.tour);
          const fs1 = getTourFsMins(cur.tour, ps1);
          const endOff1 = cur.cellIdx + ((cur.tour.overnight || fs1 < ps1) ? 1 : 0);
          const ps2 = getTourPsMins(nxt.tour);
          const fs2 = getTourFsMins(nxt.tour, ps2);
          const endOff2 = nxt.cellIdx + ((nxt.tour.overnight || fs2 < ps2) ? 1 : 0);
          const start1 = cur.cellIdx + ps1 / 1440;
          const end1 = endOff1 + fs1 / 1440;
          const start2 = nxt.cellIdx + ps2 / 1440;
          const end2 = endOff2 + fs2 / 1440;
          intervals.push({ startC: start1, endC: end1, kind: 'work' });
          if (start2 > end1) {
            const rhrPlaceName = fsNorm;
            const endToday1 = (cur.tour.overnight || fs1 < ps1) ? 1440 : fs1;
            const endToday2 = (nxt.tour.overnight || fs2 < ps2) ? 1440 : fs2;
            const midTour1C = cur.cellIdx + ((ps1 + endToday1) / 2) / 1440;
            const midTour2C = nxt.cellIdx + ((ps2 + endToday2) / 2) / 1440;
            const midBetweenToursC = (midTour1C + midTour2C) / 2;
            intervals.push({ startC: end1, endC: start2, kind: 'rhr', place: rhrPlaceName, midC: midBetweenToursC, rhrPairId });
          }
          intervals.push({ startC: start2, endC: end2, kind: 'work' });
        }
      }
    }

    windowShifts.forEach((s, sIdx) => {
      if (!s.paired) {
        const ps = getTourPsMins(s.tour);
        const fs = getTourFsMins(s.tour, ps);
        const endOff = s.cellIdx + ((s.tour.overnight || fs < ps) ? 1 : 0);
        const start1 = s.cellIdx + ps / 1440;
        const end1 = endOff + fs / 1440;
        intervals.push({
          startC: start1,
          endC: end1,
          kind: 'work'
        });

        const gridStartUTC = Date.UTC(gridStartDate.getFullYear(), gridStartDate.getMonth(), gridStartDate.getDate());
        const keyToCellIdx = (dk) => {
          const dObj = fromKey(dk);
          return Math.round((Date.UTC(dObj.getFullYear(), dObj.getMonth(), dObj.getDate()) - gridStartUTC) / 86400000);
        };
        const delRefs = Array.isArray(state.rhrDeletedRefs) ? state.rhrDeletedRefs : [];

        // 1) Tournée aller avec RHR sans tournée retour correspondante :
        //    conserver la longueur exacte qu'avait le trait bleu clair avant suppression
        if (isRHRPlace(s.tour.fsPlace)) {
          const fsNorm = String(s.tour.fsPlace || '').trim().toUpperCase();
          let orphanEnd = null;

          // a) Chercher dans les références de tournées supprimées
          delRefs.forEach(ref => {
            if (!ref || ref.kind !== 'return' || ref.place !== fsNorm) return;
            const refC = keyToCellIdx(ref.dateKey) + (Number(ref.mins) || 0) / 1440;
            if (refC > end1 + 0.02 && refC <= end1 + 2.5) {
              if (orphanEnd === null || refC < orphanEnd) orphanEnd = refC;
            }
          });

          // b) Sinon, retrouver l'horaire PS prévu dans le roulement de base (J, J+1, J+2)
          if (orphanEnd === null) {
            for (let off = 0; off <= 2; off++) {
              const cIdx = s.cellIdx + off;
              const cycData = normalizeDayData(getCycleEntry(addDays(gridStartDate, cIdx)));
              if (cycData && cycData.kind === 'TOURS' && Array.isArray(cycData.tours)) {
                cycData.tours.forEach(ct => {
                  if (!ct) return;
                  if (String(ct.psPlace || '').trim().toUpperCase() !== fsNorm) return;
                  const cPs = getTourPsMins(ct);
                  const candEnd = cIdx + cPs / 1440;
                  if (candEnd > end1 + 0.02) {
                    if (orphanEnd === null || candEnd < orphanEnd) orphanEnd = candEnd;
                  }
                });
              }
            }
          }

          // c) Repli si aucune tournée retour n'était prévue à l'origine
          if (orphanEnd === null) orphanEnd = end1 + 0.5;

          const nextS = windowShifts[sIdx + 1];
          if (nextS) {
            const nextPs = getTourPsMins(nextS.tour);
            const nextStart = nextS.cellIdx + nextPs / 1440;
            if (nextStart > end1 && nextStart < orphanEnd) {
              orphanEnd = Math.max(end1 + 0.12, nextStart - 0.02);
            }
          }

          // Bloquer le trait bleu clair RHR orphelin à la bordure de toute case en statut (CA, RP, RF, etc.)
          const startDayOut = Math.floor(end1);
          const endDayOut = Math.floor(orphanEnd - 1e-6);
          for (let dIdx = startDayOut; dIdx <= endDayOut; dIdx++) {
            const dd = dayDataMap[dIdx];
            if (dd && dd.kind === 'STATUS') {
              orphanEnd = Math.min(orphanEnd, dIdx > startDayOut ? dIdx : end1);
              break;
            }
          }

          if (orphanEnd > end1 + 0.002) {
            const rhrPairId = 'rhr_orphan_out_' + s.cellIdx + '_' + s.slotIdx;
            s.rhrPairId = rhrPairId;
            s.rhrSide = 'left';
            intervals.push({
              startC: end1,
              endC: orphanEnd,
              kind: 'rhr',
              place: fsNorm,
              midC: (end1 + orphanEnd) / 2,
              rhrPairId,
              orphan: true,
              endQMarkC: orphanEnd
            });
          }
        }

        // 2) Tournée retour avec RHR sans tournée aller correspondante :
        //    conserver la longueur exacte qu'avait le trait bleu clair avant suppression
        if (isRHRPlace(s.tour.psPlace)) {
          const psNorm = String(s.tour.psPlace || '').trim().toUpperCase();
          let orphanStart = null;

          // a) Chercher dans les références de tournées supprimées
          delRefs.forEach(ref => {
            if (!ref || ref.kind !== 'outbound' || ref.place !== psNorm) return;
            const refC = keyToCellIdx(ref.dateKey) + (Number(ref.mins) || 0) / 1440;
            if (refC < start1 - 0.02 && refC >= start1 - 2.5) {
              if (orphanStart === null || refC > orphanStart) orphanStart = refC;
            }
          });

          // b) Sinon, retrouver l'horaire FS prévu dans le roulement de base (J, J-1, J-2)
          if (orphanStart === null) {
            for (let off = 0; off <= 2; off++) {
              const cIdx = s.cellIdx - off;
              const cycData = normalizeDayData(getCycleEntry(addDays(gridStartDate, cIdx)));
              if (cycData && cycData.kind === 'TOURS' && Array.isArray(cycData.tours)) {
                cycData.tours.forEach(ct => {
                  if (!ct) return;
                  if (String(ct.fsPlace || '').trim().toUpperCase() !== psNorm) return;
                  const cPs = getTourPsMins(ct);
                  const cFs = getTourFsMins(ct, cPs);
                  const cEndOff = cIdx + ((ct.overnight || cFs < cPs) ? 1 : 0);
                  const candStart = cEndOff + cFs / 1440;
                  if (candStart < start1 - 0.02) {
                    if (orphanStart === null || candStart > orphanStart) orphanStart = candStart;
                  }
                });
              }
            }
          }

          // c) Repli si aucune tournée aller n'était prévue à l'origine
          if (orphanStart === null) orphanStart = start1 - 0.5;

          const prevS = windowShifts[sIdx - 1];
          if (prevS) {
            const prevPs = getTourPsMins(prevS.tour);
            const prevFs = getTourFsMins(prevS.tour, prevPs);
            const prevEndOff = prevS.cellIdx + ((prevS.tour.overnight || prevFs < prevPs) ? 1 : 0);
            const prevEnd = prevEndOff + prevFs / 1440;
            if (prevEnd < start1 && prevEnd > orphanStart) {
              orphanStart = Math.min(start1 - 0.12, prevEnd + 0.02);
            }
          }

          // Bloquer le trait bleu clair RHR orphelin à la bordure de toute case en statut (CA, RP, RF, etc.)
          const endDayIn = Math.floor(start1);
          const startDayIn = Math.floor(orphanStart);
          for (let dIdx = endDayIn; dIdx >= startDayIn; dIdx--) {
            const dd = dayDataMap[dIdx];
            if (dd && dd.kind === 'STATUS') {
              orphanStart = Math.max(orphanStart, dIdx < endDayIn ? (dIdx + 1) : start1);
              break;
            }
          }

          if (start1 > orphanStart + 0.002) {
            const rhrPairIdIn = 'rhr_orphan_in_' + s.cellIdx + '_' + s.slotIdx;
            if (!s.rhrPairId) {
              s.rhrPairId = rhrPairIdIn;
              s.rhrSide = 'right';
            }
            intervals.push({
              startC: orphanStart,
              endC: start1,
              kind: 'rhr',
              place: psNorm,
              midC: (orphanStart + start1) / 2,
              rhrPairId: rhrPairIdIn,
              orphan: true,
              startQMarkC: orphanStart
            });
          }
        }
      }
    });

    const shiftsByCell = {};
    windowShifts.forEach(s => {
      if (!shiftsByCell[s.cellIdx]) shiftsByCell[s.cellIdx] = [];
      shiftsByCell[s.cellIdx].push(s);
    });

    const moYearCountersCache = {};
    for (let c = 0; c < totalCells; c++) {
      const dt = addDays(gridStartDate, c);
      const k = toKey(dt);
      const dow = dt.getDay();
      const isOut = dt.getMonth() !== tm;
      const data = dayDataMap[c];
      const todayShifts = shiftsByCell[c] || [];
      const dayNotes = getDayNotesList(k);

      const cellWorkSegs = [];
      const cellRhrSegs = [];
      const cellRhrMidLabels = [];
      const cellRhrQMarks = [];
      intervals.forEach(iv => {
        const s = Math.max(c, iv.startC);
        const e = Math.min(c + 1, iv.endC);
        if (e > s) {
          const seg = { startMins: (s - c) * 1440, endMins: (e - c) * 1440 };
          if (iv.kind === 'rhr') {
            cellRhrSegs.push(seg);
            if (iv.place && iv.midC !== undefined && Math.floor(iv.midC) === c) {
              cellRhrMidLabels.push({ place: iv.place, midMins: (iv.midC - c) * 1440, rhrPairId: iv.rhrPairId || '' });
            }
            if (iv.orphan && iv.endQMarkC !== undefined && Math.floor(iv.endQMarkC - 1e-6) === c) {
              cellRhrQMarks.push({ posMins: (iv.endQMarkC - c) * 1440, side: 'end' });
            }
            if (iv.orphan && iv.startQMarkC !== undefined && Math.floor(iv.startQMarkC) === c) {
              cellRhrQMarks.push({ posMins: (iv.startQMarkC - c) * 1440, side: 'start' });
            }
          } else {
            cellWorkSegs.push(seg);
          }
        }
      });

      const holForBg = getHolidayByDateKey(k);
      const cell = document.createElement('div');
      cell.className = 'mo-cell ' + DOW_BG_CLASS[dow] + (holForBg ? ' is-holiday' : '') + (isOut ? ' is-out' : '') + (k === TODAY_KEY ? ' is-today' : '');
      cell.dataset.rowIdx = String(Math.floor(c / 7));

      const isDayMod = isDayModifiedFromCycle(dt);
      const topRow = document.createElement('div');
      topRow.className = 'mo-day-top-row';

      const num = document.createElement('div');
      num.className = 'mo-day-num' + (dow === 1 ? ' is-monday-share' : '');
      num.textContent = dt.getDate();
      if (dow === 1) {
        num.title = 'Partager cette semaine (du lundi au dimanche)';
        num.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); });
        num.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (Date.now() - lastSwipeTime < 300) return;
          openShareWeekModal(dt);
        });
      }
      topRow.appendChild(num);

      cell.appendChild(topRow);

      if (isFeatureEnabled('notes') && dayNotes.length) {
        const badgeBtn = document.createElement('button');
        badgeBtn.type = 'button';
        badgeBtn.className = 'mo-note-badge';
        badgeBtn.title = dayNotes.length > 1 ? `${dayNotes.length} éléments enregistrés` : dayNotes[0];

        const dot = document.createElement('span');
        dot.className = 'mo-note-dot';
        badgeBtn.appendChild(dot);

        if (dayNotes.length > 1) {
          const cnt = document.createElement('span');
          cnt.className = 'mo-note-count';
          cnt.textContent = String(dayNotes.length);
          badgeBtn.appendChild(cnt);
        }

        badgeBtn.addEventListener('pointerdown', (ev) => {
          ev.stopPropagation();
        });
        badgeBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (Date.now() - lastSwipeTime < 300) return;
          openNoteViewModal(k);
        });
        cell.appendChild(badgeBtn);
      }

      const rhrPlacesDay = [];
      todayShifts.forEach(sh => {
        if (sh.tour && isRHRPlace(sh.tour.fsPlace) && !rhrPlacesDay.includes(sh.tour.fsPlace.trim().toUpperCase())) {
          rhrPlacesDay.push(sh.tour.fsPlace.trim().toUpperCase());
        }
        if (sh.tour && isRHRPlace(sh.tour.psPlace) && !rhrPlacesDay.includes(sh.tour.psPlace.trim().toUpperCase())) {
          rhrPlacesDay.push(sh.tour.psPlace.trim().toUpperCase());
        }
      });
      if (cellRhrSegs.length && !rhrPlacesDay.length) {
        const prevT = (shiftsByCell[c - 1] || []).map(x => x.tour).find(t => t && isRHRPlace(t.fsPlace));
        if (prevT) rhrPlacesDay.push(prevT.fsPlace.trim().toUpperCase());
      }

      if (data.kind === 'STATUS' && !cellWorkSegs.length) {
        const stWrap = document.createElement('div');
        stWrap.className = 'mo-status-wrap';
        const sp = document.createElement('span');
        const isJfc = ['JFC1', 'JFC2'].includes(data.code);
        const isCet = data.code === 'CET';
        const isPurple = ['RP', 'CA', 'RM', 'RG', 'AH'].includes(data.code) || isRfStatusCode(data.code);
        const isTrackedRh = isFeatureEnabled('rhCounters') && (isJfc || isPurple || isCet);
        sp.className = 'mo-status-pill ' + (isJfc ? 'pill-jfc' : (isCet ? 'pill-cet' : (isPurple ? 'pill-purple' : 'pill-dispo'))) + (isTrackedRh ? ' is-clickable' : '');

        let effectiveStatusCode = data.code;
        let displayStatusText = data.code;
        if (data.code === 'RF' && holForBg && holForBg.eligibleRf) {
          effectiveStatusCode = holidayCodeToRfCode(holForBg.code);
          displayStatusText = effectiveStatusCode;
        }
        if (isFeatureEnabled('rhCounters')) {
          const cellYr = dt.getFullYear();
          if (!moYearCountersCache[cellYr]) {
            moYearCountersCache[cellYr] = {
              rp: computeRpInfo(cellYr),
              rm: computeCarryCounterInfo('RM', cellYr),
              ca: computeCarryCounterInfo('CA', cellYr)
            };
          }
          const yc = moYearCountersCache[cellYr];
          if (data.code === 'RP' && yc.rp && yc.rp.numByDate[k] !== undefined) {
            displayStatusText = `RP ${yc.rp.numByDate[k]}`;
          } else if (data.code === 'RM' && yc.rm && yc.rm.detailByDate[k]) {
            displayStatusText = yc.rm.detailByDate[k].pillLabel;
          } else if (data.code === 'CA' && yc.ca && yc.ca.detailByDate[k]) {
            displayStatusText = yc.ca.detailByDate[k].pillLabel;
          }
        }
        sp.textContent = displayStatusText;
        // Clic court sur la pastille : remonte à la case pour ouvrir la fenêtre d'action (compteurs dans 📊)
        stWrap.appendChild(sp);
        cell.appendChild(stWrap);
      } else if (cellWorkSegs.length || cellRhrSegs.length || todayShifts.length) {
        const stage = document.createElement('div');
        stage.className = 'mo-stage';

        cellRhrSegs.forEach(seg => {
          stage.appendChild(createMonthBar(seg.startMins, seg.endMins, true));
        });

        cellWorkSegs.forEach(seg => {
          stage.appendChild(createMonthBar(seg.startMins, seg.endMins, false));
        });

        todayShifts.forEach(sh => {
          const t = sh.tour;
          const psMins = getTourPsMins(t);
          const fsMins = getTourFsMins(t, psMins);
          const endToday = (t.overnight || fsMins < psMins) ? 1440 : fsMins;

          const lbl = document.createElement('span');
          lbl.className = 'mo-tour-lbl' + (isDayMod ? ' is-modified' : '');
          lbl.textContent = t.code;
          lbl.dataset.startMins = String(psMins);
          lbl.dataset.endMins = String(endToday);
          if (sh.rhrPairId) {
            lbl.dataset.rhrPairId = sh.rhrPairId;
            lbl.dataset.rhrSide = sh.rhrSide || '';
          }
          lbl.addEventListener('pointerdown', (ev) => {
            ev.stopPropagation();
          });
          lbl.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (Date.now() - lastSwipeTime < 300) return;
            openDayDetailModal(dt, t);
          });
          stage.appendChild(lbl);
        });

        if (cellRhrMidLabels.length) {
          const item = cellRhrMidLabels[0];
          const rLbl = document.createElement('span');
          rLbl.className = 'mo-lbl-rhr';
          rLbl.textContent = item.place;
          rLbl.dataset.midMins = String(item.midMins);
          if (item.rhrPairId) rLbl.dataset.rhrPairId = item.rhrPairId;
          stage.appendChild(rLbl);
        }

        cellRhrQMarks.forEach(qm => {
          const qEl = document.createElement('span');
          qEl.className = 'mo-rhr-qmark' + (qm.side === 'start' ? ' is-start' : '');
          qEl.textContent = '?';
          const pct = Math.max(4, Math.min(96, (qm.posMins / 1440) * 100));
          qEl.style.left = pct.toFixed(1) + '%';
          stage.appendChild(qEl);
        });

        cell.appendChild(stage);
      }

      const cellRhAlerts = evaluateRhAlertsForDate(dt);
      if (cellRhAlerts.length) {
        const hasWarn = cellRhAlerts.some(a => a.level === 'warn');
        const wEl = document.createElement('button');
        wEl.type = 'button';
        wEl.className = 'mo-rh-warn';
        wEl.textContent = hasWarn ? '⚠️' : 'ℹ️';
        wEl.title = hasWarn ? 'Voir les alertes RH0077' : 'Voir les infos RH0077';
        wEl.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); });
        wEl.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (Date.now() - lastSwipeTime < 300) return;
          openRhAlertsViewModal(k, cellRhAlerts);
        });
        cell.appendChild(wEl);
      }

      {
        let moStartX = 0, moStartY = 0, moMoved = false;

        cell.addEventListener('pointerdown', (e) => {
          if (e.button === 2) return;
          moMoved = false;
          moStartX = e.clientX;
          moStartY = e.clientY;
        });

        cell.addEventListener('pointermove', (e) => {
          if (Math.abs(e.clientX - moStartX) > 10 || Math.abs(e.clientY - moStartY) > 10) {
            moMoved = true;
          }
        });

        cell.addEventListener('click', (e) => {
          if (moMoved || (Date.now() - lastSwipeTime < 300)) return;
          if (e.target && e.target.closest && (e.target.closest('.mo-tour-lbl') || e.target.closest('.mo-note-badge') || e.target.closest('.is-monday-share') || e.target.closest('.mo-rh-warn'))) return;
          openAdminModal(k);
        });

        cell.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          openAdminModal(k);
        });
      }
      grid.appendChild(cell);
    }

    card.appendChild(grid);
    return {
      card,
      grid,
      finalize() {
        pendingMonthRhrDraw.push({ grid });
        layoutMonthGridLabelsAndLines(grid);
      }
    };
  }

  function scrollToMonthViewDate(targetDt, smooth) {
    const y = targetDt.getFullYear();
    const m = targetDt.getMonth();
    const cardEl = monthViewEl.querySelector(`.mo-card[data-year="${y}"][data-month="${m}"]`);
    if (cardEl) {
      const top = cardEl.getBoundingClientRect().top + window.scrollY - 88;
      window.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' });
    }
  }

  function prependMonthViewCards(count) {
    if (!monthViewStartYM) return;
    const prevHeight = document.documentElement.scrollHeight;
    const prevScroll = window.scrollY;
    const frag = document.createDocumentFragment();
    const built = [];
    const newStart = shiftYM(monthViewStartYM, -count);
    let cur = { ...newStart };
    for (let i = 0; i < count; i++) {
      const item = buildMonthViewCard(cur.y, cur.m);
      frag.appendChild(item.card);
      built.push(item);
      cur = shiftYM(cur, 1);
    }
    monthViewEl.insertBefore(frag, monthViewEl.firstChild);
    monthViewStartYM = newStart;
    built.forEach(item => item.finalize());
    window.scrollTo(0, prevScroll + (document.documentElement.scrollHeight - prevHeight));
  }

  function appendMonthViewCards(count) {
    if (!monthViewEndYM) return;
    const frag = document.createDocumentFragment();
    const built = [];
    let cur = shiftYM(monthViewEndYM, 1);
    for (let i = 0; i < count; i++) {
      const item = buildMonthViewCard(cur.y, cur.m);
      frag.appendChild(item.card);
      built.push(item);
      monthViewEndYM = { ...cur };
      cur = shiftYM(cur, 1);
    }
    monthViewEl.appendChild(frag);
    built.forEach(item => item.finalize());
  }

  function renderMonthView() {
    monthViewEl.innerHTML = '';
    pendingMonthRhrDraw = [];
    const base = { y: focusDate.getFullYear(), m: focusDate.getMonth() };
    monthViewStartYM = shiftYM(base, -2);
    monthViewEndYM = shiftYM(base, 4);

    const frag = document.createDocumentFragment();
    const built = [];
    let cur = { ...monthViewStartYM };
    while (cur.y < monthViewEndYM.y || (cur.y === monthViewEndYM.y && cur.m <= monthViewEndYM.m)) {
      const item = buildMonthViewCard(cur.y, cur.m);
      frag.appendChild(item.card);
      built.push(item);
      cur = shiftYM(cur, 1);
    }
    monthViewEl.appendChild(frag);
    built.forEach(item => item.finalize());
  }

  window.addEventListener('resize', () => {
    if (currentViewMode === 'month' && pendingMonthRhrDraw.length) {
      pendingMonthRhrDraw = pendingMonthRhrDraw.filter(item => document.body.contains(item.grid));
      pendingMonthRhrDraw.forEach(item => layoutMonthGridLabelsAndLines(item.grid));
    }
  });

  function shiftYM(ym, deltaMonths) {
    const dt = new Date(ym.y, ym.m + deltaMonths, 1);
    return { y: dt.getFullYear(), m: dt.getMonth() };
  }

  function initAgendaAround(targetDate) {
    if (!agendaEl) {
      setViewMode(currentViewMode, targetDate || new Date());
      return;
    }
    agendaEl.innerHTML = '';
    const base = { y: targetDate.getFullYear(), m: targetDate.getMonth() };
    startYM = shiftYM(base, -2);
    endYM = shiftYM(base, 3);

    let cur = { ...startYM };
    while (cur.y < endYM.y || (cur.y === endYM.y && cur.m <= endYM.m)) {
      agendaEl.appendChild(buildMonthBlock(cur.y, cur.m));
      cur = shiftYM(cur, 1);
    }

    scrollToDate(toKey(targetDate), false);
    updateTopBarInfo();
  }

  function prependMonths(count) {
    const prevHeight = document.documentElement.scrollHeight;
    const prevScroll = window.scrollY;
    const frag = document.createDocumentFragment();
    let newStart = shiftYM(startYM, -count);
    let cur = { ...newStart };
    for (let i = 0; i < count; i++) {
      frag.appendChild(buildMonthBlock(cur.y, cur.m));
      cur = shiftYM(cur, 1);
    }
    agendaEl.insertBefore(frag, agendaEl.firstChild);
    startYM = newStart;
    window.scrollTo(0, prevScroll + (document.documentElement.scrollHeight - prevHeight));
  }

  function appendMonths(count) {
    const frag = document.createDocumentFragment();
    let cur = shiftYM(endYM, 1);
    for (let i = 0; i < count; i++) {
      frag.appendChild(buildMonthBlock(cur.y, cur.m));
      endYM = { ...cur };
      cur = shiftYM(cur, 1);
    }
    agendaEl.appendChild(frag);
  }

  function scrollToDate(key, smooth) {
    const el = document.querySelector(`.day-row[data-date="${key}"]`);
    if (el) {
      const y = el.getBoundingClientRect().top + window.scrollY - 124;
      window.scrollTo({ top: Math.max(0, y), behavior: smooth ? 'smooth' : 'auto' });
    }
  }

  function updateTopBarInfo() {
    if (currentViewMode === 'day') {
      const headers = document.querySelectorAll('.month-header');
      let visibleBlock = null;
      for (const h of headers) {
        const rect = h.getBoundingClientRect();
        if (rect.top <= 125) visibleBlock = h.parentElement;
        else { if (!visibleBlock) visibleBlock = h.parentElement; break; }
      }
      if (visibleBlock) {
        const y = visibleBlock.dataset.year;
        const m = String(Number(visibleBlock.dataset.month) + 1).padStart(2, '0');
        topYearEl.textContent = y;
        const anc = getActiveAnchorForKey(`${y}-${m}-15`);
        const g = anc ? getGrilleById(anc.grilleId) : null;
        topRoulNameEl.textContent = g ? g.name : 'Sans grille';
      }
    } else if (currentViewMode === 'week') {
      const cards = document.querySelectorAll('.wk-card');
      for (const c of cards) {
        const rect = c.getBoundingClientRect();
        if (rect.bottom > 90) {
          const monKey = c.dataset.weekMon;
          if (monKey) {
            const dt = fromKey(monKey);
            topYearEl.textContent = String(dt.getFullYear());
            const anc = getActiveAnchorForKey(monKey);
            const g = anc ? getGrilleById(anc.grilleId) : null;
            topRoulNameEl.textContent = g ? g.name : 'Sans grille';
          }
          break;
        }
      }
    } else if (currentViewMode === 'month') {
      const cards = document.querySelectorAll('.mo-card');
      for (const c of cards) {
        const rect = c.getBoundingClientRect();
        if (rect.bottom > 95) {
          const y = c.dataset.year;
          const m = String(Number(c.dataset.month) + 1).padStart(2, '0');
          if (y) {
            topYearEl.textContent = y;
            const anc = getActiveAnchorForKey(`${y}-${m}-15`);
            const g = anc ? getGrilleById(anc.grilleId) : null;
            topRoulNameEl.textContent = g ? g.name : 'Sans grille';
          }
          break;
        }
      }
    }
    updateFabTodayState();
  }

  window.addEventListener('scroll', () => {
    updateTopBarInfo();
    if (isLoadingScroll) return;
    const scrollTop = window.scrollY;
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    if (currentViewMode === 'day') {
      if (scrollTop < 450) {
        isLoadingScroll = true;
        prependMonths(2);
        setTimeout(() => { isLoadingScroll = false; }, 120);
      } else if (maxScroll - scrollTop < 600) {
        isLoadingScroll = true;
        appendMonths(2);
        setTimeout(() => { isLoadingScroll = false; }, 120);
      }
    } else if (currentViewMode === 'week') {
      if (scrollTop < 350) {
        isLoadingScroll = true;
        prependWeeks(4);
        setTimeout(() => { isLoadingScroll = false; }, 120);
      } else if (maxScroll - scrollTop < 500) {
        isLoadingScroll = true;
        appendWeeks(4);
        setTimeout(() => { isLoadingScroll = false; }, 120);
      }
    } else if (currentViewMode === 'month') {
      if (scrollTop < 450) {
        isLoadingScroll = true;
        prependMonthViewCards(2);
        setTimeout(() => { isLoadingScroll = false; }, 120);
      } else if (maxScroll - scrollTop < 600) {
        isLoadingScroll = true;
        appendMonthViewCards(2);
        setTimeout(() => { isLoadingScroll = false; }, 120);
      }
    }
  }, { passive: true });

  function goToToday() {
    const now = new Date();
    focusDate = now;
    if (currentViewMode === 'day') {
      const el = document.querySelector(`.day-row[data-date="${TODAY_KEY}"]`);
      if (el) scrollToDate(TODAY_KEY, true);
      else initAgendaAround(now);
    } else if (currentViewMode === 'week') {
      const el = document.querySelector(`.wk-card[data-week-mon="${toKey(getMondayOfWeek(now))}"]`);
      if (el) scrollToWeekDate(now, true);
      else setViewMode('week', now);
    } else if (currentViewMode === 'month') {
      const el = monthViewEl.querySelector(`.mo-card[data-year="${now.getFullYear()}"][data-month="${now.getMonth()}"]`);
      if (el) scrollToMonthViewDate(now, true);
      else setViewMode('month', now);
    } else {
      setViewMode(currentViewMode, now);
    }
    setTimeout(updateFabTodayState, 350);
  }

  const btnRh077El = document.getElementById('btnRh077');
  const rh077ModalEl = document.getElementById('rh077Modal');
  if (btnRh077El && rh077ModalEl) {
    btnRh077El.addEventListener('click', () => {
      syncRhAlertsSettingsUI();
      rh077ModalEl.classList.add('open');
    });
  }
  if (fabTodayEl) fabTodayEl.addEventListener('click', goToToday);

  // =========================================================================
  // 7. INTERACTIONS APPUI COURT & APPUI LONG
  // =========================================================================
  function attachDayInteractions(row, key) {
    let pressTimer = null;
    let longPressed = false;
    let startX = 0, startY = 0, moved = false;

    const clearTimer = () => { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } };

    row.addEventListener('pointerdown', (e) => {
      if (row.dataset.previewOnly === '1') return;
      if (e.button === 2) return;
      longPressed = false; moved = false;
      startX = e.clientX; startY = e.clientY;
      pressTimer = setTimeout(() => {
        if (!moved) {
          longPressed = true;
          if (navigator.vibrate) navigator.vibrate(25);
          openAdminModal(key);
        }
      }, 450);
    });

    row.addEventListener('pointermove', (e) => {
      if (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10) {
        moved = true; clearTimer();
      }
    });

    row.addEventListener('pointerup', (e) => {
      clearTimer();
      if (row.dataset.previewOnly === '1') return;
      if (e && e.target && e.target.closest && e.target.closest('[data-train-toggle="1"]')) return;
      if (!moved && !longPressed && (Date.now() - lastSwipeTime > 300)) openEditModal(key);
    });

    row.addEventListener('pointercancel', clearTimer);
    row.addEventListener('contextmenu', (e) => { e.preventDefault(); clearTimer(); openAdminModal(key); });
  }

  // =========================================================================
  // 8. MODALE APPUI LONG (CA, RP, RG, RF, RM, AH, JFC1, JFC2 + RDV PERSO)
  // =========================================================================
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
      const grille = getGrilleById(editingGrilleId);
      const vTxt = summarizeValidity(t.validity);
      subtitle = `${grille ? grille.name : 'Grille'}${vTxt ? ' • ' + vTxt : ''}`;
      currentDayDetailTemplateCtx = { mode: 'catalog', tourObj: t, grilleId: editingGrilleId };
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
        const grille = getGrilleById(ctx.grilleId || editingGrilleId);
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

  function getDayNotesList(key) {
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

  function setDayNotesList(key, list) {
    if (!state.notes) state.notes = {};
    const clean = (list || []).map(s => String(s || '').trim()).filter(Boolean);
    if (clean.length) state.notes[key] = clean;
    else delete state.notes[key];
  }

  const noteViewModal = document.getElementById('noteViewModal');
  const noteViewModalTitle = document.getElementById('noteViewModalTitle');
  const noteViewModalBody = document.getElementById('noteViewModalBody');

  let currentNoteViewKey = null;

  function openNoteViewModal(key) {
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
          refreshDateAndNext(key);
          if (cur.length) openNoteViewModal(key);
          else if (noteViewModal) noteViewModal.classList.remove('open');
          showToast('Élément supprimé');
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
            refreshDateAndNext(key);
            if (cur.length) openNoteViewModal(key);
            else if (noteViewModal) noteViewModal.classList.remove('open');
            showToast('Élément modifié');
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

  const adminSavedNotesSection = document.getElementById('adminSavedNotesSection');
  const adminSavedNotesList = document.getElementById('adminSavedNotesList');

  function renderAdminSavedNotes(key) {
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
        refreshDateAndNext(key);
        renderAdminSavedNotes(key);
        showToast('Élément supprimé');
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
          refreshDateAndNext(key);
          renderAdminSavedNotes(key);
          showToast('Élément modifié');
        });

        btnBar.append(cancelBtn, saveBtn);
        editRow.append(inp, btnBar);
        item.appendChild(editRow);
        inp.focus();
      });

      adminSavedNotesList.appendChild(item);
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
    if (currentViewMode !== 'month') setViewMode('month', focusDate);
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
    } else if (adminSavedNotesSection) {
      adminSavedNotesSection.style.display = 'none';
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
          if (lastDayAction) {
            const hadYestOv = !!(state.overrides && Object.prototype.hasOwnProperty.call(state.overrides, yestKey));
            lastDayAction.extraUndo = {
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

  // =========================================================================
  // 9. COMPOSANTS COMMUNS D'ÉDITION (ÉTAPES, RHR, HEURES COMPACTES)
  // =========================================================================
  function escapeAttr(val) { return String(val || '').replace(/"/g, '&quot;'); }

  function updateRhrBar(fsPlaceInput, barEl) {
    const place = (fsPlaceInput.value || '').trim().toUpperCase();
    if (!place) {
      barEl.className = 'rhr-status-bar is-home';
      barEl.textContent = 'Lieu FS non renseigné';
    } else if (place !== 'WPY') {
      barEl.className = 'rhr-status-bar is-rhr';
      barEl.innerHTML = `<span>🛏️ RHR détecté (FS à ${place} ≠ WPY)</span><span class="pill-rhr">RHR</span>`;
    } else {
      barEl.className = 'rhr-status-bar is-home';
      barEl.textContent = '🏠 Retour résidence (FS à WPY — pas de RHR)';
    }
  }

  function autoDetectOvernight(psInput, fsInput, overnightChk) {
    const psM = timeToMinutes(psInput.value);
    const fsM = timeToMinutes(fsInput.value);
    if (psM !== null && fsM !== null) overnightChk.checked = fsM < psM;
  }

  function attachTimeBlur(inputEl, onDone) {
    inputEl.addEventListener('blur', () => {
      if (inputEl.value.trim()) inputEl.value = normalizeTime(inputEl.value);
      if (onDone) onDone();
    });
  }

  function collectAllToursForFrequency() {
    const allTours = [];
    (state.grilles || []).forEach(g => {
      (g.tours || []).forEach(t => { if (t) allTours.push(t); });
    });
    Object.values(state.overrides || {}).forEach(ov => {
      const nd = normalizeDayData(ov);
      if (nd && nd.kind === 'TOURS' && Array.isArray(nd.tours)) {
        nd.tours.forEach(t => { if (t) allTours.push(t); });
      }
    });
    if (Array.isArray(draftDayTours)) {
      draftDayTours.forEach(t => { if (t) allTours.push(t); });
    }
    return allTours;
  }

  function rankPlacesByFrequency(rawPlaces) {
    const counts = new Map();
    rawPlaces.forEach(p => {
      const clean = (p || '').trim().toUpperCase();
      if (!clean) return;
      counts.set(clean, (counts.get(clean) || 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1];
        return a[0].localeCompare(b[0], 'fr');
      })
      .map(entry => entry[0]);
  }

  function getSortedStepPlaces() {
    const places = [];
    collectAllToursForFrequency().forEach(t => {
      (t.steps || []).forEach(st => {
        if (!st) return;
        if (st.orig) places.push(st.orig);
        if (st.dest) places.push(st.dest);
        if (st.place) places.push(st.place);
      });
    });
    if (Array.isArray(catDraftSteps)) {
      catDraftSteps.forEach(st => {
        if (!st) return;
        if (st.orig) places.push(st.orig);
        if (st.dest) places.push(st.dest);
        if (st.place) places.push(st.place);
      });
    }
    return rankPlacesByFrequency(places);
  }

  function getSortedPsFsPlaces() {
    const places = [];
    collectAllToursForFrequency().forEach(t => {
      if (t.psPlace) places.push(t.psPlace);
      if (t.fsPlace) places.push(t.fsPlace);
    });
    const catPsEl = document.getElementById('catPsPlace');
    const catFsEl = document.getElementById('catFsPlace');
    if (catPsEl && catPsEl.value) places.push(catPsEl.value);
    if (catFsEl && catFsEl.value) places.push(catFsEl.value);
    return rankPlacesByFrequency(places);
  }

  function refreshPlaceDatalists() {
    const dlStep = document.getElementById('dlPlacesStep');
    if (dlStep) {
      dlStep.innerHTML = '';
      getSortedStepPlaces().forEach(p => {
        const opt = document.createElement('option');
        opt.value = p;
        dlStep.appendChild(opt);
      });
    }
    const dlPsFs = document.getElementById('dlPlacesPsFs');
    if (dlPsFs) {
      dlPsFs.innerHTML = '';
      getSortedPsFsPlaces().forEach(p => {
        const opt = document.createElement('option');
        opt.value = p;
        dlPsFs.appendChild(opt);
      });
    }
  }

  function bindUppercasePlaceInput(inputEl, onValueChange) {
    if (!inputEl) return;
    const applyUpper = () => {
      const upper = inputEl.value.toUpperCase();
      if (inputEl.value !== upper) {
        const pos = inputEl.selectionStart;
        inputEl.value = upper;
        if (typeof pos === 'number') {
          try { inputEl.setSelectionRange(pos, pos); } catch (_) {}
        }
      }
      if (typeof onValueChange === 'function') onValueChange(inputEl.value);
    };
    inputEl.addEventListener('input', applyUpper);
    inputEl.addEventListener('change', () => {
      applyUpper();
      refreshPlaceDatalists();
    });
    inputEl.addEventListener('blur', () => {
      applyUpper();
      refreshPlaceDatalists();
    });
    inputEl.addEventListener('focus', () => {
      refreshPlaceDatalists();
    });
  }

  function renderStepsList(container, stepsArr, includeCompo) {
    refreshPlaceDatalists();
    container.innerHTML = '';
    stepsArr.forEach((st, idx) => {
      const card = document.createElement('div');
      card.className = 'step-card';

      const hdr = document.createElement('div');
      hdr.className = 'step-card-header';

      const hdrLeft = document.createElement('div');
      hdrLeft.className = 'step-header-left';

      const badge = document.createElement('span');
      if (st.type === 'TRAIN') { badge.className = 'pill pill-yellow'; badge.textContent = 'TRAIN'; }
      else if (st.type === 'TAXI') { badge.className = 'pill pill-taxi'; badge.textContent = 'TAXI'; }
      else if (st.type === 'MNV') { badge.className = 'pill pill-mnv'; badge.textContent = 'MNV'; }
      else if (st.type === 'K') { badge.className = 'pill pill-k'; badge.textContent = 'K (Coupure)'; }
      else if (st.type === 'PC' || st.type === 'VAR') { badge.className = 'pill pill-pcvar'; badge.textContent = st.type; }
      else if (st.type === 'RELEVE_AV') { badge.className = 'pill pill-rel'; badge.title = 'Relève'; badge.innerHTML = '<svg class="task-sym-svg" viewBox="0 0 12 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="1.5" x2="6" y2="12"/><polyline points="2.5,8.5 6,12.2 9.5,8.5"/></svg>'; }
      else if (st.type === 'RELEVE_AP') { badge.className = 'pill pill-rel'; badge.title = 'Relevé'; badge.innerHTML = '<svg class="task-sym-svg" viewBox="0 0 12 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="12.5" x2="6" y2="2"/><polyline points="2.5,5.5 6,1.8 9.5,5.5"/></svg>'; }
      else if (st.type === 'RS' || st.type === 'MS') { badge.className = 'pill pill-rel'; badge.textContent = st.type; }
      else { badge.className = 'pill pill-ev'; badge.textContent = st.type; }
      hdrLeft.appendChild(badge);

      if (st.type === 'TRAIN' || st.type === 'EV' || st.type === 'EVLOC') {
        const numIn = document.createElement('input');
        numIn.type = 'text';
        numIn.className = 'step-train-num-input';
        numIn.placeholder = st.type === 'TRAIN' ? 'N° Train (71214)' : 'N° / Info';
        numIn.value = st.num || '';
        numIn.oninput = e => { st.num = e.target.value; };
        hdrLeft.appendChild(numIn);
      }

      hdr.appendChild(hdrLeft);

      const ctrls = document.createElement('div');
      ctrls.className = 'step-controls';

      const upBtn = document.createElement('button');
      upBtn.type = 'button'; upBtn.className = 'btn btn-secondary btn-sm'; upBtn.textContent = '↑';
      upBtn.disabled = idx === 0;
      upBtn.onclick = () => { [stepsArr[idx - 1], stepsArr[idx]] = [stepsArr[idx], stepsArr[idx - 1]]; renderStepsList(container, stepsArr, includeCompo); };

      const dnBtn = document.createElement('button');
      dnBtn.type = 'button'; dnBtn.className = 'btn btn-secondary btn-sm'; dnBtn.textContent = '↓';
      dnBtn.disabled = idx === stepsArr.length - 1;
      dnBtn.onclick = () => { [stepsArr[idx + 1], stepsArr[idx]] = [stepsArr[idx], stepsArr[idx + 1]]; renderStepsList(container, stepsArr, includeCompo); };

      const delBtn = document.createElement('button');
      delBtn.type = 'button'; delBtn.className = 'btn btn-danger btn-sm'; delBtn.textContent = '✕';
      delBtn.onclick = () => { stepsArr.splice(idx, 1); renderStepsList(container, stepsArr, includeCompo); };

      ctrls.append(upBtn, dnBtn, delBtn);
      hdr.appendChild(ctrls);
      card.appendChild(hdr);

      if (st.type === 'TRAIN') {
        const pv = document.createElement('div');
        pv.className = 'pcvar-checks';
        pv.innerHTML = `
          <label class="checkbox-row"><input type="checkbox" class="chk-pc" ${st.pcBefore ? 'checked' : ''}> <span class="pill pill-pcvar">PC</span> avant</label>
          <label class="checkbox-row"><input type="checkbox" class="chk-var" ${st.varAfter ? 'checked' : ''}> <span class="pill pill-pcvar">VAR</span> après</label>
          ${includeCompo ? `<label class="checkbox-row"><input type="checkbox" class="chk-tsfr" ${st.tsfr ? 'checked' : ''}> <span class="badge-tsfr">TSFR</span></label>` : ''}
        `;
        pv.querySelector('.chk-pc').onchange = e => { st.pcBefore = e.target.checked; };
        pv.querySelector('.chk-var').onchange = e => { st.varAfter = e.target.checked; };
        if (includeCompo) {
          pv.querySelector('.chk-tsfr').onchange = e => { st.tsfr = e.target.checked; };
        }
        card.appendChild(pv);
      }

      if (st.type === 'K') {
        const kPlaceRow = document.createElement('div');
        kPlaceRow.className = 'field-group';
        kPlaceRow.innerHTML = `<label class="field-label">Lieu coupure</label><input type="text" list="dlPlacesStep" autocomplete="off" placeholder="WPY" value="${escapeAttr((st.place || '').toUpperCase())}">`;
        bindUppercasePlaceInput(kPlaceRow.querySelector('input'), val => { st.place = val; });
        card.appendChild(kPlaceRow);

        const kTimesRow = document.createElement('div');
        kTimesRow.className = 'grid-2';
        kTimesRow.innerHTML = `
          <div class="field-group"><label class="field-label">Heure début</label><input type="text" inputmode="numeric" placeholder="1130" value="${escapeAttr(st.depTime)}"></div>
          <div class="field-group"><label class="field-label">Heure fin</label><input type="text" inputmode="numeric" placeholder="1245" value="${escapeAttr(st.arrTime)}"></div>
        `;
        const kIn = kTimesRow.querySelectorAll('input');
        kIn[0].oninput = e => { st.depTime = e.target.value; };
        attachTimeBlur(kIn[0], () => { st.depTime = kIn[0].value; });
        kIn[1].oninput = e => { st.arrTime = e.target.value; };
        attachTimeBlur(kIn[1], () => { st.arrTime = kIn[1].value; });
        card.appendChild(kTimesRow);
      } else       if (st.type === 'MNV') {
        const mnvPlaceRow = document.createElement('div');
        mnvPlaceRow.className = 'field-group';
        mnvPlaceRow.innerHTML = `<label class="field-label">Lieu manœuvre</label><input type="text" list="dlPlacesStep" autocomplete="off" placeholder="WPY" value="${escapeAttr((st.place || '').toUpperCase())}">`;
        bindUppercasePlaceInput(mnvPlaceRow.querySelector('input'), val => { st.place = val; });
        card.appendChild(mnvPlaceRow);

        const mnvTimesRow = document.createElement('div');
        mnvTimesRow.className = 'grid-2';
        mnvTimesRow.innerHTML = `
          <div class="field-group"><label class="field-label">Heure début</label><input type="text" inputmode="numeric" placeholder="1232" value="${escapeAttr(st.depTime)}"></div>
          <div class="field-group"><label class="field-label">Heure fin</label><input type="text" inputmode="numeric" placeholder="1310" value="${escapeAttr(st.arrTime)}"></div>
        `;
        const mIn = mnvTimesRow.querySelectorAll('input');
        mIn[0].oninput = e => { st.depTime = e.target.value; };
        attachTimeBlur(mIn[0], () => { st.depTime = mIn[0].value; });
        mIn[1].oninput = e => { st.arrTime = e.target.value; };
        attachTimeBlur(mIn[1], () => { st.arrTime = mIn[1].value; });
        card.appendChild(mnvTimesRow);

        const trainsInTour = [];
        stepsArr.forEach((sObj, sIdx) => {
          if (sObj && sObj.type === 'TRAIN') trainsInTour.push({ sObj, sIdx });
        });
        if (trainsInTour.length >= 1) {
          const mnvLinkRow = document.createElement('div');
          mnvLinkRow.className = 'field-group';
          const lblLink = document.createElement('label');
          lblLink.className = 'field-label';
          lblLink.textContent = 'Liée à (placement autour des trains)';
          const selLink = document.createElement('select');

          const optAuto = document.createElement('option');
          optAuto.value = 'INDEP';
          optAuto.textContent = 'Indépendante (par horaire)';
          if (st.linkPos === 'INDEP') optAuto.selected = true;
          selLink.appendChild(optAuto);

          trainsInTour.forEach((tr, tOrder) => {
            const trNum = (tr.sObj.num || '').trim() || `Train ${tOrder + 1}`;
            const oBef = document.createElement('option');
            oBef.value = `BEFORE:${tOrder}`;
            oBef.textContent = `Avant ${trNum} (après PC / ↓)`;
            if (st.linkPos === 'BEFORE' && (st.linkNum === trNum || (trainsInTour.length === 1 && !st.linkNum))) oBef.selected = true;
            selLink.appendChild(oBef);

            const oAft = document.createElement('option');
            oAft.value = `AFTER:${tOrder}`;
            oAft.textContent = `Après ${trNum} (avant ↑ / VAR)`;
            if (st.linkPos === 'AFTER' && (st.linkNum === trNum || (trainsInTour.length === 1 && !st.linkNum))) oAft.selected = true;
            selLink.appendChild(oAft);
          });

          selLink.onchange = () => {
            const val = selLink.value;
            if (val === 'INDEP') {
              st.linkPos = 'INDEP';
              st.linkNum = '';
              return;
            }
            const [pos, ordStr] = val.split(':');
            const chosen = trainsInTour[Number(ordStr)];
            if (!chosen) return;
            const trObj = chosen.sObj;
            st.linkPos = pos;
            st.linkNum = (trObj.num || '').trim() || `Train ${Number(ordStr) + 1}`;

            const curIdx = stepsArr.indexOf(st);
            if (curIdx >= 0) stepsArr.splice(curIdx, 1);
            const newTrainIdx = stepsArr.indexOf(trObj);
            if (newTrainIdx >= 0) {
              stepsArr.splice(pos === 'BEFORE' ? newTrainIdx : (newTrainIdx + 1), 0, st);
            } else {
              stepsArr.push(st);
            }
            renderStepsList(container, stepsArr, includeCompo);
          };

          mnvLinkRow.append(lblLink, selLink);
          card.appendChild(mnvLinkRow);
        }
      } else if (st.type === 'TRAIN' || st.type === 'EV' || st.type === 'EVLOC' || st.type === 'TAXI') {
        const row1 = document.createElement('div');
        row1.className = 'grid-2';
        row1.innerHTML = `
          <div class="field-group"><label class="field-label">Lieu dép.</label><input type="text" list="dlPlacesStep" autocomplete="off" placeholder="${st.type === 'TAXI' ? 'VS' : 'WPY'}" value="${escapeAttr((st.orig || '').toUpperCase())}"></div>
          <div class="field-group"><label class="field-label">Heure dép.</label><input type="text" inputmode="numeric" placeholder="1232" value="${escapeAttr(st.depTime)}"></div>
        `;
        const in1 = row1.querySelectorAll('input');
        bindUppercasePlaceInput(in1[0], val => { st.orig = val; });
        in1[1].oninput = e => { st.depTime = e.target.value; };
        attachTimeBlur(in1[1], () => { st.depTime = in1[1].value; });
        card.appendChild(row1);

        const row2 = document.createElement('div');
        row2.className = 'grid-2';
        row2.innerHTML = `
          <div class="field-group"><label class="field-label">Lieu arr.</label><input type="text" list="dlPlacesStep" autocomplete="off" placeholder="VS" value="${escapeAttr((st.dest || '').toUpperCase())}"></div>
          <div class="field-group"><label class="field-label">Heure arr.</label><input type="text" inputmode="numeric" placeholder="2111" value="${escapeAttr(st.arrTime)}"></div>
        `;
        const in2 = row2.querySelectorAll('input');
        bindUppercasePlaceInput(in2[0], val => { st.dest = val; });
        in2[1].oninput = e => { st.arrTime = e.target.value; };
        attachTimeBlur(in2[1], () => { st.arrTime = in2[1].value; });
        card.appendChild(row2);

      }

      if (st.type === 'RELEVE_AV' || st.type === 'RELEVE_AP' || st.type === 'RS' || st.type === 'MS') {
        const isBefore = (st.type === 'RELEVE_AV' || st.type === 'RS');
        const trainsInTour = [];
        stepsArr.forEach((sObj, sIdx) => {
          if (sObj && sObj.type === 'TRAIN') {
            trainsInTour.push({ sObj, sIdx });
          }
        });

        const rowRel = document.createElement('div');
        rowRel.className = 'grid-2';

        const fgTrain = document.createElement('div');
        fgTrain.className = 'field-group';
        const lblTrain = document.createElement('label');
        lblTrain.className = 'field-label';
        lblTrain.textContent = 'Train concerné';
        const selTrain = document.createElement('select');

        const optEmpty = document.createElement('option');
        optEmpty.value = '';
        optEmpty.textContent = trainsInTour.length ? '-- Choisir un train --' : 'Aucun train saisi';
        selTrain.appendChild(optEmpty);

        trainsInTour.forEach((tr, tOrder) => {
          const o = document.createElement('option');
          o.value = String(tOrder);
          const trNum = (tr.sObj.num || '').trim() || `Train ${tOrder + 1}`;
          const trTime = isBefore ? tr.sObj.depTime : tr.sObj.arrTime;
          o.textContent = trTime ? `${trNum} (${formatH(trTime)})` : trNum;
          if (st.num && String(st.num).trim() === trNum) o.selected = true;
          selTrain.appendChild(o);
        });

        selTrain.onchange = () => {
          const val = selTrain.value;
          if (val === '') return;
          const chosen = trainsInTour[Number(val)];
          if (!chosen) return;
          const trObj = chosen.sObj;
          st.num = (trObj.num || '').trim();
          st.time = normalizeTime((isBefore ? trObj.depTime : trObj.arrTime) || '');

          // Repositionner automatiquement la tâche avant (Relève / RS) ou après (Relevé / MS) le train choisi
          const curIdx = stepsArr.indexOf(st);
          if (curIdx >= 0) stepsArr.splice(curIdx, 1);
          const newTrainIdx = stepsArr.indexOf(trObj);
          if (newTrainIdx >= 0) {
            const insertAt = isBefore ? newTrainIdx : (newTrainIdx + 1);
            stepsArr.splice(insertAt, 0, st);
          } else {
            stepsArr.push(st);
          }
          renderStepsList(container, stepsArr, includeCompo);
        };

        fgTrain.append(lblTrain, selTrain);

        const fgTime = document.createElement('div');
        fgTime.className = 'field-group';
        const lblTime = document.createElement('label');
        lblTime.className = 'field-label';
        lblTime.textContent = 'Heure';
        const inTime = document.createElement('input');
        inTime.type = 'text';
        inTime.inputMode = 'numeric';
        inTime.value = st.time || '';
        inTime.oninput = e => { st.time = e.target.value; };
        attachTimeBlur(inTime, () => { st.time = inTime.value; });
        fgTime.append(lblTime, inTime);

        rowRel.append(fgTrain, fgTime);
        card.appendChild(rowRel);
      }

      if (includeCompo && st.type === 'TRAIN') {
        const compo = document.createElement('div');
        compo.className = 'compo-box';
        compo.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span class="compo-box-title">Composition &amp; KVB (Ex: 27032 32v 504m 2100t 070)</span>
            <label style="font-size:12px; font-weight:700; display:flex; align-items:center; gap:4px;">
              <input type="checkbox" ${st.hlp ? 'checked' : ''}> HLP
            </label>
          </div>
          <div class="grid-5">
            <input type="text" placeholder="Loc" value="${escapeAttr(st.loc)}">
            <input type="text" placeholder="Wagons" value="${escapeAttr(st.wagons)}">
            <input type="text" placeholder="Long.(m)" value="${escapeAttr(st.length)}">
            <input type="text" placeholder="Masse(t)" value="${escapeAttr(st.mass)}">
            <input type="text" placeholder="KVB" value="${escapeAttr(st.kvb)}">
          </div>
        `;
        const chk = compo.querySelector('input[type="checkbox"]');
        chk.onchange = e => { st.hlp = e.target.checked; };
        const ci = compo.querySelectorAll('input[type="text"]');
        ci[0].oninput = e => { st.loc = e.target.value; };
        ci[1].oninput = e => { st.wagons = e.target.value; };
        ci[2].oninput = e => { st.length = e.target.value; };
        ci[3].oninput = e => { st.mass = e.target.value; };
        ci[4].oninput = e => { st.kvb = e.target.value; };
        card.appendChild(compo);
      }

      container.appendChild(card);
    });
  }

  // =========================================================================
  // 10. MODALE APPUI COURT (ÉDITION D'UNE JOURNÉE : 1 OU 2 TOURNÉES)
  // =========================================================================
  let currentEditKey = null;
  let currentEditGrille = null;
  let draftDayTours = [];
  let activeDayTourIdx = 0;

  const editModal = document.getElementById('editModal');
  const dayTourSwitcher = document.getElementById('dayTourSwitcher');
  const tourSelect = document.getElementById('tourSelect');
  const stepsContainer = document.getElementById('stepsContainer');
  const edCode = document.getElementById('edCode');
  const edPsTime = document.getElementById('edPsTime');
  const edPsPlace = document.getElementById('edPsPlace');
  const edFsTime = document.getElementById('edFsTime');
  const edFsPlace = document.getElementById('edFsPlace');
  const edOvernight = document.getElementById('edOvernight');
  const edRhrIndicator = document.getElementById('edRhrIndicator');

  function makeEmptyFacTour() {
    return {
      code: '', psTime: '', psPlace: '', fsTime: '', fsPlace: '', overnight: false,
      steps: []
    };
  }

  function refreshEditOvernightAuto() {
    const psM = timeToMinutes(edPsTime.value);
    const fsM = timeToMinutes(edFsTime.value);
    const isNextDay = (psM !== null && fsM !== null) ? (fsM < psM) : false;
    edOvernight.checked = isNextDay;
    const badge = document.getElementById('edOvernightBadge');
    if (badge) {
      if (psM === null || fsM === null) {
        badge.textContent = 'FS lendemain : auto';
        badge.style.background = '#f1f5f9';
        badge.style.color = '#475569';
        badge.style.borderColor = '#cbd5e1';
      } else if (isNextDay) {
        badge.textContent = '🌙 FS le lendemain (détecté)';
        badge.style.background = '#eff6ff';
        badge.style.color = '#1d4ed8';
        badge.style.borderColor = '#93c5fd';
      } else {
        badge.textContent = '☀️ FS même jour (détecté)';
        badge.style.background = '#f0fdf4';
        badge.style.color = '#15803d';
        badge.style.borderColor = '#86efac';
      }
    }
  }

  attachTimeBlur(edPsTime, refreshEditOvernightAuto);
  attachTimeBlur(edFsTime, refreshEditOvernightAuto);
  edPsTime.addEventListener('input', refreshEditOvernightAuto);
  edFsTime.addEventListener('input', refreshEditOvernightAuto);
  bindUppercasePlaceInput(edPsPlace);
  bindUppercasePlaceInput(edFsPlace, () => updateRhrBar(edFsPlace, edRhrIndicator));

  function commitCurrentDayTourFields() {
    if (!draftDayTours[activeDayTourIdx]) return;
    const t = draftDayTours[activeDayTourIdx];
    t.code = (edCode.value || 'FAC').trim().toUpperCase();
    t.psTime = normalizeTime(edPsTime.value);
    t.psPlace = edPsPlace.value.trim().toUpperCase();
    t.fsTime = normalizeTime(edFsTime.value);
    t.fsPlace = edFsPlace.value.trim().toUpperCase();
    const psM = timeToMinutes(t.psTime);
    const fsM = timeToMinutes(t.fsTime);
    t.overnight = (psM !== null && fsM !== null) ? (fsM < psM) : false;
    edOvernight.checked = t.overnight;
    t.steps = sortStepsChronologically((t.steps || []).map(s => {
      if (s.depTime) s.depTime = normalizeTime(s.depTime);
      if (s.arrTime) s.arrTime = normalizeTime(s.arrTime);
      if (s.time) s.time = normalizeTime(s.time);
      return s;
    }), t.psTime, t.overnight);
  }

  function renderDayTourSwitcher() {
    dayTourSwitcher.innerHTML = '';
    draftDayTours.forEach((t, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'switcher-btn' + (idx === activeDayTourIdx ? ' active' : '');
      btn.textContent = `Tournée ${idx + 1}${t.code ? ' (' + t.code + ')' : ''}`;
      btn.onclick = () => {
        commitCurrentDayTourFields();
        activeDayTourIdx = idx;
        loadActiveDayTourIntoForm();
        renderDayTourSwitcher();
      };
      dayTourSwitcher.appendChild(btn);
    });

    if (draftDayTours.length < 2) {
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'btn btn-secondary btn-sm';
      addBtn.textContent = '+ 2e tournée';
      addBtn.onclick = () => {
        commitCurrentDayTourFields();
        draftDayTours.push(makeEmptyFacTour());
        activeDayTourIdx = 1;
        loadActiveDayTourIntoForm();
        renderDayTourSwitcher();
      };
      dayTourSwitcher.appendChild(addBtn);
    } else {
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'btn btn-danger btn-sm';
      rmBtn.textContent = '✕ 2e';
      rmBtn.onclick = () => {
        commitCurrentDayTourFields();
        draftDayTours.splice(1, 1);
        activeDayTourIdx = 0;
        loadActiveDayTourIntoForm();
        renderDayTourSwitcher();
      };
      dayTourSwitcher.appendChild(rmBtn);
    }
  }

  function populateDayTourSelect(selectedVal) {
    tourSelect.innerHTML = '';

    const optCustom = document.createElement('option');
    optCustom.value = '__FAC__';
    optCustom.textContent = '-- Saisie manuelle (champs vides) --';
    tourSelect.appendChild(optCustom);

    const facKeys = Object.keys(state.savedFacs).sort();
    if (facKeys.length > 0) {
      const grpFac = document.createElement('optgroup');
      grpFac.label = 'Mes tournées FAC sauvegardées';
      facKeys.forEach(k => {
        const o = document.createElement('option');
        o.value = 'FAC:' + k;
        o.textContent = `${k} (${state.savedFacs[k].psTime || ''} → ${state.savedFacs[k].fsTime || ''})`;
        grpFac.appendChild(o);
      });
      tourSelect.appendChild(grpFac);
    }

    const editDateObj = currentEditKey ? fromKey(currentEditKey) : new Date();
    const activeGid = currentEditGrille ? currentEditGrille.id : null;
    const orderedGrilles = [...(state.grilles || [])].sort((a, b) => (a.id === activeGid ? -1 : (b.id === activeGid ? 1 : 0)));

    orderedGrilles.forEach(g => {
      if (!g || !Array.isArray(g.tours) || !g.tours.length) return;
      const grp = document.createElement('optgroup');
      grp.label = (g.id === activeGid)
        ? `Grille active : "${g.name}"`
        : `Autre grille : "${g.name}"`;
      const uniqueCodes = getUniqueTourCodesForGrille(g);
      uniqueCodes.forEach(code => {
        const t = resolveTourInGrille(g, code, editDateObj);
        if (!t) return;
        const o = document.createElement('option');
        o.value = (g.id === activeGid) ? ('TOURID:' + t.id) : (`GTOUR:${g.id}:${t.id}`);
        const vTxt = summarizeValidity(t.validity);
        o.textContent = `${t.code}${vTxt ? ' [' + vTxt + ']' : ''} (${t.psPlace || ''} ${t.psTime || ''} → ${t.fsPlace || ''} ${t.fsTime || ''})`;
        grp.appendChild(o);
      });
      if (grp.children.length > 0) tourSelect.appendChild(grp);
    });

    if (selectedVal) tourSelect.value = selectedVal;
  }

  function loadActiveDayTourIntoForm() {
    const t = draftDayTours[activeDayTourIdx];
    const editDateObj = currentEditKey ? fromKey(currentEditKey) : new Date();
    let sel = '__FAC__';
    if (t && t.code) {
      const activeGid = currentEditGrille ? currentEditGrille.id : null;
      const orderedGrilles = [...(state.grilles || [])].sort((a, b) => (a.id === activeGid ? -1 : (b.id === activeGid ? 1 : 0)));
      for (let i = 0; i < orderedGrilles.length; i++) {
        const g = orderedGrilles[i];
        const res = resolveTourInGrille(g, t.code, editDateObj);
        if (res && (!t.id || res.id === t.id || g.id === activeGid)) {
          sel = (g.id === activeGid) ? ('TOURID:' + res.id) : (`GTOUR:${g.id}:${res.id}`);
          break;
        }
      }
      if (sel === '__FAC__' && state.savedFacs && state.savedFacs[t.code]) {
        sel = 'FAC:' + t.code;
      }
    }
    populateDayTourSelect(sel);

    edCode.value = t.code || '';
    edPsTime.value = normalizeTime(t.psTime || '');
    edPsPlace.value = t.psPlace || '';
    edFsTime.value = normalizeTime(t.fsTime || '');
    edFsPlace.value = t.fsPlace || '';
    refreshEditOvernightAuto();
    updateRhrBar(edFsPlace, edRhrIndicator);
    t.steps = normalizeLegacySteps(t.steps);
    renderStepsList(stepsContainer, t.steps, false);
  }

  function openEditModal(key, modeOrSecond, targetTourObj) {
    currentEditKey = key;
    const anc = getActiveAnchorForKey(key);
    currentEditGrille = anc ? getGrilleById(anc.grilleId) : (state.grilles[0] || null);

    const isAddSecond = (modeOrSecond === true || modeOrSecond === 'addSecond');
    const isCreate = (modeOrSecond === 'create');

    document.getElementById('editModalTitle').textContent = (isCreate ? 'Créer tournée • ' : '') + formatDateFR(key);
    document.getElementById('edSaveFac').checked = false;

    const data = getDayData(fromKey(key));
    const existingTours = (data.kind === 'TOURS' && Array.isArray(data.tours)) ? deepClone(data.tours.filter(Boolean)) : [];

    if (isCreate) {
      // Créer une tournée : tous les champs vides par défaut
      draftDayTours = [makeEmptyFacTour()];
      activeDayTourIdx = 0;
    } else if (isAddSecond) {
      if (existingTours.length > 0) {
        draftDayTours = existingTours;
        if (draftDayTours.length < 2) {
          draftDayTours.push(makeEmptyFacTour());
        } else {
          draftDayTours[1] = makeEmptyFacTour();
        }
        activeDayTourIdx = 1;
      } else {
        draftDayTours = [makeEmptyFacTour()];
        activeDayTourIdx = 0;
      }
    } else {
      // Modifier depuis le détail de tournée : conserver le nom et tout le contenu tel que prévu
      if (existingTours.length > 0) {
        draftDayTours = existingTours;
        let idx = 0;
        if (targetTourObj) {
          const found = draftDayTours.findIndex(x => x && x.code === targetTourObj.code && x.psTime === targetTourObj.psTime);
          if (found >= 0) idx = found;
        }
        activeDayTourIdx = idx;
      } else {
        draftDayTours = [makeEmptyFacTour()];
        activeDayTourIdx = 0;
      }
    }
    loadActiveDayTourIntoForm();
    renderDayTourSwitcher();
    editModal.classList.add('open');
  }

  tourSelect.addEventListener('change', () => {
    const v = tourSelect.value;
    if (v.startsWith('TOURID:')) {
      const gTours = (currentEditGrille && currentEditGrille.tours) || [];
      const rawT = gTours.find(x => x.id === v.slice(7));
      const t = rawT ? getEffectiveTourForDateKey(rawT, currentEditKey) : null;
      if (t) draftDayTours[activeDayTourIdx] = deepClone(t);
    } else if (v.startsWith('GTOUR:')) {
      const parts = v.slice(6).split(':');
      const gid = parts.shift();
      const tid = parts.join(':');
      const g = getGrilleById(gid);
      const rawT = g && Array.isArray(g.tours) ? g.tours.find(x => x.id === tid) : null;
      const t = rawT ? getEffectiveTourForDateKey(rawT, currentEditKey) : null;
      if (t) draftDayTours[activeDayTourIdx] = deepClone(t);
    } else if (v.startsWith('FAC:')) {
      draftDayTours[activeDayTourIdx] = deepClone(state.savedFacs[v.slice(4)]);
    } else {
      draftDayTours[activeDayTourIdx] = makeEmptyFacTour();
    }
    loadActiveDayTourIntoForm();
    renderDayTourSwitcher();
  });

  function tryAutofillTourFromCodeInput() {
    const typed = (edCode.value || '').trim().toUpperCase();
    if (!typed) return false;
    const editDateObj = currentEditKey ? fromKey(currentEditKey) : new Date();
    let matchedTour = null;

    const activeGid = currentEditGrille ? currentEditGrille.id : null;
    const orderedGrilles = [...(state.grilles || [])].sort((a, b) => (a.id === activeGid ? -1 : (b.id === activeGid ? 1 : 0)));
    for (let i = 0; i < orderedGrilles.length; i++) {
      const resolved = resolveTourInGrille(orderedGrilles[i], typed, editDateObj);
      if (resolved) {
        matchedTour = getEffectiveTourForDateKey(resolved, currentEditKey);
        break;
      }
    }
    if (!matchedTour && state.savedFacs) {
      const facKey = Object.keys(state.savedFacs).find(k => k.trim().toUpperCase() === typed);
      if (facKey) matchedTour = state.savedFacs[facKey];
    }

    if (matchedTour) {
      draftDayTours[activeDayTourIdx] = deepClone(matchedTour);
      loadActiveDayTourIntoForm();
      renderDayTourSwitcher();
      return true;
    }
    return false;
  }

  edCode.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      tryAutofillTourFromCodeInput();
      if (edPsPlace) edPsPlace.focus();
    }
  });

  edCode.addEventListener('change', () => {
    tryAutofillTourFromCodeInput();
  });

  document.getElementById('addTrainBtn').onclick = () => {
    const t = draftDayTours[activeDayTourIdx];
    t.steps.push({ type: 'TRAIN', pcBefore: false, varAfter: false, depTime: '', orig: '', num: '', arrTime: '', dest: '', loc: '', wagons: '', length: '', mass: '', kvb: '', hlp: false });
    renderStepsList(stepsContainer, t.steps, false);
  };
  document.getElementById('addEvBtn').onclick = () => { const t = draftDayTours[activeDayTourIdx]; t.steps.push({ type: 'EV', depTime: '', orig: '', num: '', arrTime: '', dest: '' }); renderStepsList(stepsContainer, t.steps, false); };
  document.getElementById('addEvlocBtn').onclick = () => { const t = draftDayTours[activeDayTourIdx]; t.steps.push({ type: 'EVLOC', depTime: '', orig: '', num: '', arrTime: '', dest: '' }); renderStepsList(stepsContainer, t.steps, false); };
  document.getElementById('addTaxiBtn').onclick = () => { const t = draftDayTours[activeDayTourIdx]; t.steps.push({ type: 'TAXI', depTime: '', orig: '', arrTime: '', dest: '' }); renderStepsList(stepsContainer, t.steps, false); };
  const trainPickerModal = document.getElementById('trainPickerModal');
  const trainPickerModalTitle = document.getElementById('trainPickerModalTitle');
  const trainPickerModalBody = document.getElementById('trainPickerModalBody');

  function handleAddTrainLinkedTask(taskType, container, stepsArr, includeCompo) {
    const isBefore = (taskType === 'RELEVE_AV' || taskType === 'RS');
    const trains = stepsArr.filter(s => s && s.type === 'TRAIN');

    const insertForTrain = (trObj) => {
      const newStep = {
        type: taskType,
        num: (trObj.num || '').trim(),
        time: normalizeTime((isBefore ? trObj.depTime : trObj.arrTime) || '')
      };
      const trIdx = stepsArr.indexOf(trObj);
      if (trIdx >= 0) {
        stepsArr.splice(isBefore ? trIdx : (trIdx + 1), 0, newStep);
      } else {
        stepsArr.push(newStep);
      }
      renderStepsList(container, stepsArr, includeCompo);
    };

    const insertManualExternalTrain = () => {
      stepsArr.push({ type: taskType, num: '', time: '' });
      renderStepsList(container, stepsArr, includeCompo);
    };

    if (trains.length === 0) {
      insertManualExternalTrain();
      return;
    }

    // Plusieurs trains : ouvrir immédiatement la petite fenêtre de choix
    if (trainPickerModalTitle) {
      if (taskType === 'RELEVE_AV') {
        trainPickerModalTitle.innerHTML = 'Choisir le train (<svg class="task-sym-svg" viewBox="0 0 12 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="1.5" x2="6" y2="12"/><polyline points="2.5,8.5 6,12.2 9.5,8.5"/></svg>)';
      } else if (taskType === 'RELEVE_AP') {
        trainPickerModalTitle.innerHTML = 'Choisir le train (<svg class="task-sym-svg" viewBox="0 0 12 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="12.5" x2="6" y2="2"/><polyline points="2.5,5.5 6,1.8 9.5,5.5"/></svg>)';
      } else {
        trainPickerModalTitle.textContent = `Choisir le train (${taskType})`;
      }
    }

    if (trainPickerModalBody) {
      trainPickerModalBody.innerHTML = '';
      trains.forEach((trObj, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'train-pick-btn';
        const trNum = (trObj.num || '').trim() || `Train ${idx + 1}`;
        const depPart = [trObj.orig || '', formatH(trObj.depTime)].filter(Boolean).join(' ');
        const arrPart = [trObj.dest || '', formatH(trObj.arrTime)].filter(Boolean).join(' ');
        const routeStr = (depPart && arrPart) ? `${depPart} → ${arrPart}` : (depPart || arrPart || '');
        const refTime = formatH(isBefore ? trObj.depTime : trObj.arrTime);

        const leftSpan = document.createElement('span');
        leftSpan.textContent = trNum;
        const rightSpan = document.createElement('span');
        rightSpan.className = 'train-pick-sub';
        rightSpan.textContent = routeStr || refTime || '';

        btn.append(leftSpan, rightSpan);
        btn.addEventListener('click', () => {
          if (trainPickerModal) trainPickerModal.classList.remove('open');
          insertForTrain(trObj);
        });
        trainPickerModalBody.appendChild(btn);
      });
      const extBtn = document.createElement('button');
      extBtn.type = 'button';
      extBtn.className = 'train-pick-btn';
      extBtn.style.borderStyle = 'dashed';
      extBtn.innerHTML = '<span>+ Autre train (saisie manuelle)</span><span class="train-pick-sub">Hors journée</span>';
      extBtn.addEventListener('click', () => {
        if (trainPickerModal) trainPickerModal.classList.remove('open');
        insertManualExternalTrain();
      });
      trainPickerModalBody.appendChild(extBtn);
    }
    if (trainPickerModal) trainPickerModal.classList.add('open');
  }

  document.getElementById('addReleveAvBtn').onclick = () => { const t = draftDayTours[activeDayTourIdx]; handleAddTrainLinkedTask('RELEVE_AV', stepsContainer, t.steps, false); };
  document.getElementById('addReleveApBtn').onclick = () => { const t = draftDayTours[activeDayTourIdx]; handleAddTrainLinkedTask('RELEVE_AP', stepsContainer, t.steps, false); };
  document.getElementById('addRsBtn').onclick = () => { const t = draftDayTours[activeDayTourIdx]; handleAddTrainLinkedTask('RS', stepsContainer, t.steps, false); };
  document.getElementById('addMsBtn').onclick = () => { const t = draftDayTours[activeDayTourIdx]; handleAddTrainLinkedTask('MS', stepsContainer, t.steps, false); };
  document.getElementById('addMnvBtn').onclick = () => { const t = draftDayTours[activeDayTourIdx]; t.steps.push({ type: 'MNV', place: '', depTime: '', arrTime: '' }); renderStepsList(stepsContainer, t.steps, false); };
  document.getElementById('addKBtn').onclick = () => { const t = draftDayTours[activeDayTourIdx]; t.steps.push({ type: 'K', place: '', depTime: '', arrTime: '' }); renderStepsList(stepsContainer, t.steps, false); };

  document.getElementById('btnEditSave').addEventListener('click', () => {
    if (!currentEditKey) return;
    commitCurrentDayTourFields();

    savePrevDayState(currentEditKey);
    state.overrides[currentEditKey] = { kind: 'TOURS', tours: deepClone(draftDayTours) };

    if (document.getElementById('edSaveFac').checked) {
      const curT = draftDayTours[activeDayTourIdx];
      const templateObj = deepClone(curT);
      templateObj.steps.forEach(s => {
        if (s.type === 'TRAIN') { s.loc = ''; s.wagons = ''; s.length = ''; s.mass = ''; s.kvb = ''; s.hlp = false; s.tsfr = false; }
      });
      state.savedFacs[curT.code] = templateObj;
    }

    saveState();
    refreshDateAndNext(currentEditKey);
    editModal.classList.remove('open');
    showToast('Journée enregistrée');
  });



  // =========================================================================
  // 11. PARAMÈTRES : ONGLET 1 — POINTS D'ANCRAGE (MULTIPLES, SANS EFFET RÉTROACTIF)
  // =========================================================================
  const settingsModal = document.getElementById('settingsModal');
  const anchorsListContainer = document.getElementById('anchorsListContainer');
  const anchorModal = document.getElementById('anchorModal');
  const ancStartDate = document.getElementById('ancStartDate');
  const ancGrilleId = document.getElementById('ancGrilleId');
  const ancStartWeek = document.getElementById('ancStartWeek');
  const ancStartDay = document.getElementById('ancStartDay');
  const ancPreviewBox = document.getElementById('ancPreviewBox');

  let editingAnchorId = null;

  settingsModal.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      settingsModal.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      settingsModal.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab).classList.add('active');
      if (btn.dataset.tab === 'tabAncrages') { renderAnchorsList(); renderRhInitSection(); }
      if (btn.dataset.tab === 'tabGrilles') { populateGrilleSelects(); loadGrilleIntoEditor(editingGrilleId); }
      if (btn.dataset.tab === 'tabTours') { populateGrilleSelects(); renderCatalogList(); }
      if (btn.dataset.tab === 'tabFac') { renderFacList(); }
      if (btn.dataset.tab === 'tabViaBs') { renderViaBsTabList(); }
      if (btn.dataset.tab === 'tabBackup') { populateGrilleSelects(); }
    });
  });

  document.getElementById('btnSettings').addEventListener('click', () => {
    if (!editingGrilleId || !state.grilles.some(g => g.id === editingGrilleId)) {
      editingGrilleId = (state.grilles[0] && state.grilles[0].id) || null;
    }
    populateGrilleSelects();
    renderAnchorsList();
    renderRhInitSection();
    loadGrilleIntoEditor(editingGrilleId);
    renderCatalogList();
    renderFacList();
    renderViaBsTabList();
    syncRhAlertsSettingsUI();
    applyFeatureFlags();
    const qg = document.getElementById('quickGuideDetails');
    if (qg) qg.open = (!state.grilles || state.grilles.length === 0);
    settingsModal.classList.add('open');
  });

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

  // =========================================================================
  // 12. PARAMÈTRES : ONGLET 2 — GRILLES DE ROULEMENT (CHACUNE AVEC SES TOURNÉES)
  // =========================================================================
  const grilleSelect = document.getElementById('grilleSelect');
  const toursGrilleSelect = document.getElementById('toursGrilleSelect');
  const grilleWeeksCount = document.getElementById('grilleWeeksCount');
  const gridWeeksContainer = document.getElementById('gridWeeksContainer');

  let editingGrilleId = (state.grilles[0] && state.grilles[0].id) || null;
  let draftGrid = [];

  function populateGrilleSelects() {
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

  function loadGrilleIntoEditor(id) {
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

  function resizeDraftGrid(weeksCount) {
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

  function renderGridWeeksUI() {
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

  grilleSelect.addEventListener('change', () => {
    loadGrilleIntoEditor(grilleSelect.value);
    renderCatalogList();
  });

  toursGrilleSelect.addEventListener('change', () => {
    editingGrilleId = toursGrilleSelect.value;
    grilleSelect.value = editingGrilleId;
    loadGrilleIntoEditor(editingGrilleId);
    renderCatalogList();
  });

  grilleWeeksCount.addEventListener('change', () => {
    const wc = Math.max(1, Math.min(52, Number(grilleWeeksCount.value) || 1));
    grilleWeeksCount.value = String(wc);
    renderGridWeeksUI();
  });

  document.getElementById('btnNewGrille').addEventListener('click', () => {
    const newId = 'g_' + Date.now();
    const newGrille = {
      id: newId,
      name: `Grille ${state.grilles.length + 1}`,
      weeksCount: 6,
      validFrom: '',
      validTo: '',
      grid: Array(42).fill('EMPTY'),
      tours: [] // Nouveau catalogue propre à cette grille
    };
    state.grilles.push(newGrille);
    saveState();
    editingGrilleId = newId;
    populateGrilleSelects();
    loadGrilleIntoEditor(newId);
    renderCatalogList();
    showToast('Nouvelle grille créée (remplis ses tournées dans l\'onglet Tournées)');
  });

  document.getElementById('btnDupGrille').addEventListener('click', () => {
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
    renderCatalogList();
    showToast(`Grille "${finalName}" créée avec ${clonedTours.length} tournée(s)`);
  });

  document.getElementById('btnDelGrille').addEventListener('click', () => {
    const g = getGrilleById(editingGrilleId);
    if (!g) { showToast('Aucune grille à supprimer'); return; }
    if (confirm(`Supprimer la grille "${g.name}" et ses tournées associées ?`)) {
      state.grilles = state.grilles.filter(x => x.id !== editingGrilleId);
      state.anchors = state.anchors.filter(a => a.grilleId !== editingGrilleId);
      saveState();
      editingGrilleId = (state.grilles[0] && state.grilles[0].id) || null;
      populateGrilleSelects();
      loadGrilleIntoEditor(editingGrilleId);
      renderAnchorsList();
      renderCatalogList();
      rerenderVisibleMonths();
      showToast('Grille supprimée');
    }
  });

  function syncGrilleNoEndUI() {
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

  const grilleNoEndCheckbox = document.getElementById('grilleNoEnd');
  if (grilleNoEndCheckbox) {
    grilleNoEndCheckbox.addEventListener('change', syncGrilleNoEndUI);
  }

  document.getElementById('btnSaveGrille').addEventListener('click', () => {
    const g = getGrilleById(editingGrilleId);
    if (!g) return;
    const noEndChecked = document.getElementById('grilleNoEnd') && document.getElementById('grilleNoEnd').checked;
    const vFrom = document.getElementById('grilleValidFrom').value || '';
    const vTo = noEndChecked ? '' : (document.getElementById('grilleValidTo').value || '');
    if (vFrom && vTo && vTo < vFrom) {
      showToast('La date de fin ("Au") doit être postérieure à la date de début ("Validité du")');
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
    renderAnchorsList();
    rerenderVisibleMonths();
    showToast(`Grille "${g.name}" enregistrée`);
  });

  // =========================================================================
  // 13. PARAMÈTRES : ONGLET 3 — TOURNÉES DE LA GRILLE SÉLECTIONNÉE
  // =========================================================================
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
      const grille = getGrilleById(editingGrilleId);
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
    const grille = getGrilleById(editingGrilleId);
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
    const destGrille = getGrilleById(editingGrilleId);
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
    const destGrille = getGrilleById(editingGrilleId);
    const otherGrilles = state.grilles.filter(g => g.id !== editingGrilleId);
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
    const destGrille = getGrilleById(editingGrilleId);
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
    const destGrille = getGrilleById(editingGrilleId);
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
    const grille = getGrilleById(editingGrilleId);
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
      const grille = getGrilleById(editingGrilleId);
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

  function sortStepsChronologically(stepsArr, psTimeStr, overnight) {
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
          draftGrid = draftGrid.map(renameCell);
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

    const grille = getGrilleById(editingGrilleId);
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
    const grille = getGrilleById(editingGrilleId);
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

  // =========================================================================
  // 14. SAUVEGARDE / IMPORT / EXPORT JSON
  // =========================================================================
  function downloadJsonFile(obj, fileName) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  }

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
      const gid = sel ? sel.value : editingGrilleId;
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
    let lastTargetId = editingGrilleId;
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
    editingGrilleId = lastTargetId || (state.grilles[0] && state.grilles[0].id) || null;
    populateGrilleSelects();
    loadGrilleIntoEditor(editingGrilleId);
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
    editingGrilleId = targetId;
    populateGrilleSelects();
    loadGrilleIntoEditor(targetId);
    renderCatalogList();
    renderAnchorsList();
    rerenderVisibleMonths();
    showToast(`Grille "${cleanName}" importée ! Règle ton ancrage dans Ancrages.`);
    return true;
  }

  document.getElementById('btnShareGrille').addEventListener('click', async () => {
    const g = getGrilleById(editingGrilleId);
    if (!g) return;
    // Enregistrer les éventuelles modifs en cours de la grille avant de partager
    g.name = (document.getElementById('grilleName').value || g.name || 'Grille').trim();
    g.weeksCount = Math.max(1, Math.min(52, Number(grilleWeeksCount.value) || g.weeksCount || 7));
    const shareNoEnd = document.getElementById('grilleNoEnd') && document.getElementById('grilleNoEnd').checked;
    g.validFrom = document.getElementById('grilleValidFrom').value || '';
    g.validTo = shareNoEnd ? '' : (document.getElementById('grilleValidTo').value || '');
    resizeDraftGrid(g.weeksCount);
    g.grid = [...draftGrid];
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
          editingGrilleId = (state.grilles[0] && state.grilles[0].id) || null;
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
      state = makeDefaultState();
      saveState();
      applyFeatureFlags();
      editingGrilleId = null;
      initAgendaAround(new Date());
      settingsModal.classList.remove('open');
      showToast('Application réinitialisée (vide)');
    }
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
    if (adminModal && adminModal.classList.contains('open') && currentAdminKey) {
      renderAdminRemoveRow(currentAdminKey);
      if (isFeatureEnabled('rhCounters') || isFeatureEnabled('rgEst')) refreshAdminBalances(currentAdminKey);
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
      if (Date.now() < adminModalLockUntil) return;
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
      if (wasPending && !fired && !moved && Date.now() >= adminModalLockUntil) {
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


  // =========================================================================
  // 15. PARTAGE (JOURNÉE DÉTAILLÉE EN IMAGE PNG, SEMAINE EN IMAGE PNG, RDV PERSO)
  // =========================================================================
  async function shareOrCopyText(title, text) {
    if (!text) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: title || 'Agenda Roulement', text });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copié dans le presse-papiers');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); showToast('Copié dans le presse-papiers'); } catch (_) {}
      document.body.removeChild(ta);
    }
  }

  function canvasRoundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function canvasDrawPill(ctx, text, x, y, opts) {
    const padX = (opts && opts.padX) || 10;
    const h = (opts && opts.h) || 26;
    const r = (opts && opts.r) || 6;
    ctx.font = (opts && opts.font) || '900 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const tw = ctx.measureText(text).width;
    const w = Math.ceil(tw + padX * 2);
    canvasRoundRect(ctx, x, y, w, h, r);
    ctx.fillStyle = (opts && opts.bg) || '#bfdbfe';
    ctx.fill();
    if (opts && opts.border) {
      ctx.strokeStyle = opts.border;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.fillStyle = (opts && opts.color) || '#0f172a';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(text, x + padX, y + h / 2 + 0.5);
    return w;
  }

  function wrapCanvasText(ctx, text, maxW) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    if (!words.length) return [''];
    const out = [];
    let cur = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = cur + ' ' + words[i];
      if (ctx.measureText(test).width <= maxW) {
        cur = test;
      } else {
        out.push(cur);
        cur = words[i];
      }
    }
    out.push(cur);
    return out;
  }

  async function shareCanvasAsImage(canvas, fileName, title, fallbackText) {
    try {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (blob) {
        const file = new File([blob], fileName || 'agenda-roulement.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({ title: title || 'Agenda Roulement', files: [file] });
            return;
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }
      }
    } catch (e) {}
    // Repli texte si le partage de fichier image n'est pas supporté par le navigateur
    await shareOrCopyText(title, fallbackText);
  }

  function formatHourLower(timeStr) {
    const n = normalizeTime(timeStr);
    return n ? n.replace(':', 'h') : '';
  }

  function getOrderedStepsForTour(t) {
    const steps = sortStepsChronologically(Array.isArray(t && t.steps) ? t.steps : [], t && t.psTime, t && t.overnight);
    const isPreTrainItem = (s) => {
      if (!s) return false;
      if (s.type === 'RELEVE_AV' || s.type === 'RS') return true;
      if (s.type === 'MNV' && s.linkPos !== 'INDEP' && s.linkPos !== 'AFTER') return true;
      return false;
    };
    const isPostTrainMnv = (s) => !!(s && s.type === 'MNV' && s.linkPos !== 'INDEP' && s.linkPos !== 'BEFORE');

    const ordered = [];
    let rIdx = 0;
    while (rIdx < steps.length) {
      const curSt = steps[rIdx];
      if (isPreTrainItem(curSt)) {
        const preStart = rIdx;
        let scan = rIdx;
        while (scan < steps.length && isPreTrainItem(steps[scan])) scan++;
        const nextTrain = (scan < steps.length && steps[scan] && steps[scan].type === 'TRAIN') ? steps[scan] : null;
        if (nextTrain) {
          if (nextTrain.pcBefore) ordered.push({ st: { type: 'PC' }, origIdx: scan });
          for (let k = preStart; k < scan; k++) if (steps[k] && (steps[k].type === 'RELEVE_AV' || steps[k].type === 'RS')) ordered.push({ st: steps[k], origIdx: k });
          for (let k = preStart; k < scan; k++) if (steps[k] && steps[k].type === 'MNV') ordered.push({ st: steps[k], origIdx: k });
          ordered.push({ st: nextTrain, origIdx: scan });
          rIdx = scan + 1;
          const postStart = rIdx;
          while (rIdx < steps.length && steps[rIdx] && (isPostTrainMnv(steps[rIdx]) || steps[rIdx].type === 'RELEVE_AP' || steps[rIdx].type === 'MS')) rIdx++;
          for (let k = postStart; k < rIdx; k++) if (steps[k] && steps[k].type === 'MNV') ordered.push({ st: steps[k], origIdx: k });
          for (let k = postStart; k < rIdx; k++) if (steps[k] && (steps[k].type === 'RELEVE_AP' || steps[k].type === 'MS')) ordered.push({ st: steps[k], origIdx: k });
          if (nextTrain.varAfter) ordered.push({ st: { type: 'VAR' }, origIdx: scan });
          continue;
        }
      }
      if (curSt && curSt.type === 'TRAIN') {
        const trainOrigIdx = rIdx;
        if (curSt.pcBefore) ordered.push({ st: { type: 'PC' }, origIdx: trainOrigIdx });
        ordered.push({ st: curSt, origIdx: trainOrigIdx });
        rIdx++;
        const postStart = rIdx;
        while (rIdx < steps.length && steps[rIdx] && (isPostTrainMnv(steps[rIdx]) || steps[rIdx].type === 'RELEVE_AP' || steps[rIdx].type === 'MS')) rIdx++;
        for (let k = postStart; k < rIdx; k++) if (steps[k] && steps[k].type === 'MNV') ordered.push({ st: steps[k], origIdx: k });
        for (let k = postStart; k < rIdx; k++) if (steps[k] && (steps[k].type === 'RELEVE_AP' || steps[k].type === 'MS')) ordered.push({ st: steps[k], origIdx: k });
        if (curSt.varAfter) ordered.push({ st: { type: 'VAR' }, origIdx: trainOrigIdx });
        continue;
      }
      ordered.push({ st: curSt, origIdx: rIdx });
      rIdx++;
    }
    return { steps, ordered };
  }

  function getTourDisplayLines(t) {
    const { steps, ordered } = getOrderedStepsForTour(t);
    const out = [];
    ordered.forEach(({ st, origIdx }) => {
      if (!st) return;
      if (st.type === 'PC' || st.type === 'VAR') {
        out.push({ text: st.type, dotColor: '#0d9488' });
      } else if (st.type === 'TRAIN') {
        const dep = [st.orig || '', formatH(st.depTime)].filter(Boolean).join(' ');
        const arr = [st.dest || '', formatH(st.arrTime)].filter(Boolean).join(' ');
        const route = (dep && arr) ? `${dep} → ${arr}` : (dep || arr);
        const viaBsTxt = String(st.viaBs || '').trim() ? `(${String(st.viaBs).trim()})` : '';
        const txt = `${(st.num || '').trim() || 'TRAIN'} ${route}${viaBsTxt ? ' ' + viaBsTxt : ''}${st.tsfr ? ' [TSFR]' : ''}`.replace(/\s+/g, ' ').trim();
        const hasCompo = Boolean(formatCompoLine(st) || [st.loc, st.wagons, st.length, st.mass, st.kvb].filter(Boolean).join(' ').trim());
        out.push({ text: txt, dotColor: hasCompo ? '#0d9488' : '#dc2626' });
      } else if (st.type === 'EV' || st.type === 'EVLOC') {
        const dep = [st.orig || '', formatH(st.depTime)].filter(Boolean).join(' ');
        const arr = [st.dest || '', formatH(st.arrTime)].filter(Boolean).join(' ');
        const route = (dep && arr) ? `${dep} → ${arr}` : (dep || arr);
        const mid = st.num ? `(${st.num})` : '';
        out.push({ text: `${st.type} ${route} ${mid}`.replace(/\s+/g, ' ').trim(), dotColor: '#0d9488' });
      } else if (st.type === 'TAXI') {
        const dep = [st.orig || '', formatH(st.depTime)].filter(Boolean).join(' ');
        const arr = [st.dest || '', formatH(st.arrTime)].filter(Boolean).join(' ');
        const route = (dep && arr) ? `${dep} → ${arr}` : (dep || arr);
        out.push({ text: `TAXI ${route}`.replace(/\s+/g, ' ').trim(), dotColor: '#0d9488' });
      } else if (st.type === 'MNV') {
        const t1 = formatH(st.depTime);
        const t2 = formatH(st.arrTime);
        const times = (t1 && t2) ? `${t1} → ${t2}` : (t1 || t2);
        out.push({ text: `MNV ${(st.place || '').trim()} ${times}`.replace(/\s+/g, ' ').trim(), dotColor: '#0d9488' });
      } else if (st.type === 'K') {
        const t1 = formatH(st.depTime);
        const t2 = formatH(st.arrTime);
        const times = (t1 && t2) ? `${t1} → ${t2}` : (t1 || t2);
        out.push({ text: `K ${(st.place || '').trim()} ${times}`.replace(/\s+/g, ' ').trim(), dotColor: '#d97706' });
      } else if (st.type === 'RELEVE_AV' || st.type === 'RELEVE_AP' || st.type === 'RS' || st.type === 'MS') {
        const sym = st.type === 'RELEVE_AV' ? '↓' : (st.type === 'RELEVE_AP' ? '↑' : st.type);
        let trNum = (st.num || '').trim();
        if (!trNum) {
          if (st.type === 'RELEVE_AV' || st.type === 'RS') {
            for (let j = origIdx + 1; j < steps.length; j++) if (steps[j] && steps[j].type === 'TRAIN') { trNum = (steps[j].num || '').trim(); break; }
          } else {
            for (let j = origIdx - 1; j >= 0; j--) if (steps[j] && steps[j].type === 'TRAIN') { trNum = (steps[j].num || '').trim(); break; }
          }
        }
        out.push({ text: `${trNum} ${sym} ${formatH(st.time || '')}`.replace(/\s+/g, ' ').trim(), dotColor: '#0d9488' });
      }
    });
    return out;
  }

  function formatDetailedTourText(dateKey, t) {
    if (!t) return '';
    const lines = [];
    if (dateKey) lines.push(formatDateFR(dateKey).toUpperCase());
    const psTxt = `${t.psPlace || ''} ${formatH(t.psTime)}`.replace(/\s+/g, ' ').trim();
    lines.push(`${t.code || ''} — PS ${psTxt}`.trim());
    getTourDisplayLines(t).forEach(item => lines.push(`• ${item.text}`));
    if (t.fsTime || t.fsPlace) {
      const fsTxt = `${t.fsPlace || ''} ${formatH(t.fsTime)}`.replace(/\s+/g, ' ').trim();
      const rhrTag = isRHRPlace(t.fsPlace) ? ` [RHR ${(t.fsPlace || '').trim().toUpperCase()}]` : '';
      lines.push(`FS ${fsTxt}${rhrTag}`);
    }
    return lines.join('\n');
  }

  function buildTourCardCanvas(entries) {
    const isDark = document.body.classList.contains('dark-mode');
    const W = 440;
    const scale = 2;
    const outerPad = 18;
    const cardPadX = 14;
    const cardPadY = 12;
    const lineH = 24;
    const fontTask = '800 14.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const fontDate = '800 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const fontPill = '900 14.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

    const tmpCanvas = document.createElement('canvas');
    const mCtx = tmpCanvas.getContext('2d');
    mCtx.font = fontTask;
    const maxTextW = W - outerPad * 2 - cardPadX * 2 - 20;

    // Pré-calcul des hauteurs de chaque bloc
    const measured = entries.map(entry => {
      const t = entry.tour;
      const rawLines = getTourDisplayLines(t);
      const wrappedRows = [];
      rawLines.forEach(item => {
        const sub = wrapCanvasText(mCtx, item.text, maxTextW);
        sub.forEach((s, idx) => wrappedRows.push({ text: s, dotColor: idx === 0 ? item.dotColor : null }));
      });
      const hasFs = Boolean(t.fsTime || t.fsPlace);
      const dateH = entry.dateKey ? 28 : 0;
      const cardH = cardPadY * 2 + 30 + (wrappedRows.length ? (8 + wrappedRows.length * lineH) : 4) + (hasFs ? 36 : 0);
      return { entry, wrappedRows, hasFs, dateH, cardH };
    });

    const gapBetween = 16;
    const totalH = outerPad * 2 + measured.reduce((acc, m, i) => acc + m.dateH + m.cardH + (i > 0 ? gapBetween : 0), 0);

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(totalH * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    // Fond global
    ctx.fillStyle = isDark ? '#1e293b' : '#ffffff';
    ctx.fillRect(0, 0, W, totalH);

    let y = outerPad;
    measured.forEach((m, idx) => {
      if (idx > 0) y += gapBetween;
      const t = m.entry.tour;

      // Date centrée au-dessus du rectangle
      if (m.entry.dateKey) {
        ctx.font = fontDate;
        ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(formatDateFR(m.entry.dateKey), W / 2, y + 11);
        y += m.dateH;
      }

      // Rectangle vert sarcelle (même présentation que la fenêtre détail)
      const cx = outerPad;
      const cw = W - outerPad * 2;
      canvasRoundRect(ctx, cx, y, cw, m.cardH, 14);
      ctx.fillStyle = isDark ? '#0f172a' : '#e8eef6';
      ctx.fill();
      ctx.strokeStyle = isDark ? 'rgba(45, 212, 191, 0.65)' : 'rgba(13, 148, 136, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      let innerY = y + cardPadY;

      // Ligne PS (gauche) + Code tournée (droite)
      const psTxt = `${t.psPlace || ''} ${formatH(t.psTime)}`.replace(/\s+/g, ' ').trim();
      if (psTxt) {
        canvasDrawPill(ctx, psTxt, cx + cardPadX, innerY, { bg: '#bfdbfe', border: '#93c5fd', color: '#0f172a', h: 28, padX: 10, font: fontPill });
      }
      if (t.code) {
        ctx.font = fontPill;
        const codeW = Math.ceil(ctx.measureText(t.code).width + 20);
        canvasDrawPill(ctx, t.code, cx + cw - cardPadX - codeW, innerY, { bg: '#bfdbfe', border: '#93c5fd', color: '#0f172a', h: 28, padX: 10, font: fontPill });
      }
      innerY += 36;

      // Tâches avec puces colorées
      ctx.font = fontTask;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      m.wrappedRows.forEach(row => {
        if (row.dotColor) {
          ctx.fillStyle = row.dotColor;
          ctx.beginPath();
          ctx.arc(cx + cardPadX + 5, innerY + lineH / 2, 3.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = isDark ? '#f1f5f9' : '#000000';
        ctx.fillText(row.text, cx + cardPadX + 16, innerY + lineH / 2 + 0.5);
        innerY += lineH;
      });

      // Pastille FS en bas à gauche
      if (m.hasFs) {
        innerY += 6;
        const fsTxt = `${t.fsPlace || ''} ${formatH(t.fsTime)}`.replace(/\s+/g, ' ').trim();
        canvasDrawPill(ctx, fsTxt, cx + cardPadX, innerY, { bg: '#bfdbfe', border: '#93c5fd', color: '#0f172a', h: 28, padX: 10, font: fontPill });
      }

      y += m.cardH;
    });

    return canvas;
  }

  function findLinkedRhrReturnTour(dateKey, tourObj) {
    if (!dateKey || !tourObj || !isRHRPlace(tourObj.fsPlace)) return null;
    const fsNorm = String(tourObj.fsPlace || '').trim().toUpperCase();
    const baseDt = fromKey(dateKey);

    // 1) Même jour (si non overnight et 2e tournée présente)
    if (!tourObj.overnight) {
      const d0 = getDayData(baseDt);
      if (d0 && d0.kind === 'TOURS' && Array.isArray(d0.tours)) {
        const idx = d0.tours.findIndex(x => x && x.code === tourObj.code && x.psTime === tourObj.psTime);
        for (let i = (idx >= 0 ? idx + 1 : 0); i < d0.tours.length; i++) {
          const cand = d0.tours[i];
          if (cand && String(cand.psPlace || '').trim().toUpperCase() === fsNorm) {
            return { dateKey, tour: cand };
          }
        }
      }
    }

    // 2) J+1 ou J+2 (si J+1 vide)
    for (let off = 1; off <= 2; off++) {
      const dt = addDays(baseDt, off);
      const dk = toKey(dt);
      const d = getDayData(dt);
      if (d && d.kind === 'TOURS' && Array.isArray(d.tours)) {
        const found = d.tours.find(x => x && String(x.psPlace || '').trim().toUpperCase() === fsNorm);
        if (found) return { dateKey: dk, tour: found };
        break;
      } else if (d && d.kind === 'STATUS') {
        break;
      }
    }
    return null;
  }

  const btnDayDetailShare = document.getElementById('btnDayDetailShare');
  if (btnDayDetailShare) {
    btnDayDetailShare.addEventListener('click', () => {
      if (currentDayDetailTemplateCtx && currentDayDetailTemplateCtx.tourObj) {
        const tObj = currentDayDetailTemplateCtx.tourObj;
        const canvas = buildTourCardCanvas([{ dateKey: '', tour: tObj }]);
        const txt = formatDetailedTourText('', tObj);
        shareCanvasAsImage(canvas, `tournee-${(tObj.code || 'detail').toLowerCase()}.png`, `Tournée ${tObj.code || ''}`, txt);
        return;
      }
      if (!currentDayDetailKey) return;
      const dateObj = fromKey(currentDayDetailKey);
      let t = currentDayDetailTour;
      if (!t) {
        const d = getDayData(dateObj);
        if (d && d.kind === 'TOURS' && Array.isArray(d.tours) && d.tours.length) t = d.tours[0];
      }
      if (!t) return;

      const linkedRet = findLinkedRhrReturnTour(currentDayDetailKey, t);
      if (linkedRet) {
        if (trainPickerModalTitle) trainPickerModalTitle.textContent = 'Partager la journée (RHR)';
        if (trainPickerModalBody) {
          trainPickerModalBody.innerHTML = '';

          const btnOnly = document.createElement('button');
          btnOnly.type = 'button';
          btnOnly.className = 'train-pick-btn';
          btnOnly.innerHTML = `<span>Partager ${t.code || 'cette tournée'} uniquement</span><span class="train-pick-sub">Aller seul</span>`;
          btnOnly.addEventListener('click', () => {
            if (trainPickerModal) trainPickerModal.classList.remove('open');
            const canvas = buildTourCardCanvas([{ dateKey: currentDayDetailKey, tour: t }]);
            const txt = formatDetailedTourText(currentDayDetailKey, t);
            shareCanvasAsImage(canvas, `tournee-${(t.code || 'aller').toLowerCase()}.png`, `Tournée ${t.code || ''}`, txt);
          });

          const btnBoth = document.createElement('button');
          btnBoth.type = 'button';
          btnBoth.className = 'train-pick-btn';
          btnBoth.innerHTML = `<span>Partager avec le retour (${linkedRet.tour.code || ''})</span><span class="train-pick-sub">Aller + Retour</span>`;
          btnBoth.addEventListener('click', () => {
            if (trainPickerModal) trainPickerModal.classList.remove('open');
            const canvas = buildTourCardCanvas([
              { dateKey: currentDayDetailKey, tour: t },
              { dateKey: linkedRet.dateKey, tour: linkedRet.tour }
            ]);
            const fullTxt = formatDetailedTourText(currentDayDetailKey, t) + '\n\n' + formatDetailedTourText(linkedRet.dateKey, linkedRet.tour);
            shareCanvasAsImage(canvas, `rhr-${(t.code || 'aller').toLowerCase()}-${(linkedRet.tour.code || 'retour').toLowerCase()}.png`, `Tournées ${t.code || ''} / ${linkedRet.tour.code || ''}`, fullTxt);
          });

          trainPickerModalBody.append(btnOnly, btnBoth);
        }
        if (trainPickerModal) trainPickerModal.classList.add('open');
        return;
      }

      const canvas = buildTourCardCanvas([{ dateKey: currentDayDetailKey, tour: t }]);
      const txt = formatDetailedTourText(currentDayDetailKey, t);
      shareCanvasAsImage(canvas, `tournee-${(t.code || 'jour').toLowerCase()}.png`, `Tournée ${t.code || ''}`, txt);
    });
  }

  // ----- Partage Semaine (Lundi -> Dimanche + option semaine suivante, en image PNG) -----
  const shareWeekModal = document.getElementById('shareWeekModal');
  const shareWeekModalTitle = document.getElementById('shareWeekModalTitle');
  const chkShareNextWeek = document.getElementById('chkShareNextWeek');
  const shareWeekPreview = document.getElementById('shareWeekPreview');
  let currentShareWeekMonday = null;

  function buildDaySummaryLineForShare(dt) {
    const dayName = DAYS_FULL[dt.getDay()].toUpperCase();
    const dd = String(dt.getDate()).padStart(2, '0');
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const parts = [];

    // 1) Fin de service d'une tournée de la veille (overnight)
    const prevData = getDayData(addDays(dt, -1));
    if (prevData && prevData.kind === 'TOURS' && Array.isArray(prevData.tours)) {
      prevData.tours.forEach(tPrev => {
        if (tPrev && tPrev.overnight) {
          const fsH = formatHourLower(tPrev.fsTime);
          const rhrTag = isRHRPlace(tPrev.fsPlace) ? ` [rhr ${(tPrev.fsPlace || '').trim().toUpperCase()}]` : '';
          parts.push(`... fs ${fsH}${rhrTag}`.trim());
        }
      });
    }

    // 2) Contenu du jour même
    const data = getDayData(dt);
    if (data && data.kind === 'TOURS' && Array.isArray(data.tours)) {
      data.tours.filter(Boolean).forEach(t => {
        const psH = formatHourLower(t.psTime);
        const fsH = formatHourLower(t.fsTime);
        if (t.overnight) {
          parts.push(`${t.code || ''} ps ${psH} ...`.replace(/\s+/g, ' ').trim());
        } else {
          const rhrTag = isRHRPlace(t.fsPlace) ? ` [rhr ${(t.fsPlace || '').trim().toUpperCase()}]` : '';
          parts.push(`${t.code || ''} ps ${psH} - fs ${fsH}${rhrTag}`.replace(/\s+/g, ' ').trim());
        }
      });
    } else if (data && data.kind === 'STATUS' && data.code) {
      parts.push(data.code);
    }

    return `${dayName} ${dd}/${mm}: ${parts.length ? parts.join(' ') : '-'}`;
  }

  function buildShareWeekText(mondayDate, includeNextWeek) {
    const lines = [];
    for (let i = 0; i < 7; i++) {
      lines.push(buildDaySummaryLineForShare(addDays(mondayDate, i)));
    }
    if (includeNextWeek) {
      lines.push('');
      for (let i = 7; i < 14; i++) {
        lines.push(buildDaySummaryLineForShare(addDays(mondayDate, i)));
      }
    }
    return lines.join('\n');
  }

  function buildWeekCardCanvas(mondayDate, includeNextWeek) {
    const isDark = document.body.classList.contains('dark-mode');
    const W = 460;
    const scale = 2;
    const outerPad = 16;
    const rowH = 38;
    const weekGap = 14;
    const hdrH = 32;
    const totalWeeks = includeNextWeek ? 2 : 1;

    const dowBgLight = ['#ffe4e6', '#eff6ff', '#ecfdf5', '#fefce8', '#f5f3ff', '#fff1f2', '#eef2ff'];
    const dowBgDark = ['#2a1620', '#141d2e', '#112224', '#1e2018', '#1a1829', '#241820', '#171d30'];
    const dowBg = isDark ? dowBgDark : dowBgLight;

    const weeksH = totalWeeks * (7 * rowH) + (totalWeeks > 1 ? weekGap : 0);
    const totalH = outerPad * 2 + hdrH + weeksH;

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(totalH * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    ctx.fillStyle = isDark ? '#1e293b' : '#ffffff';
    ctx.fillRect(0, 0, W, totalH);

    // Titre en haut
    const dd1 = String(mondayDate.getDate()).padStart(2, '0');
    const mm1 = String(mondayDate.getMonth() + 1).padStart(2, '0');
    const endDt = addDays(mondayDate, includeNextWeek ? 13 : 6);
    const dd2 = String(endDt.getDate()).padStart(2, '0');
    const mm2 = String(endDt.getMonth() + 1).padStart(2, '0');
    const titleTxt = includeNextWeek
      ? `Semaines du ${dd1}/${mm1} au ${dd2}/${mm2}`
      : `Semaine du ${dd1}/${mm1} au ${dd2}/${mm2}`;

    ctx.font = '800 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(titleTxt, W / 2, outerPad + 12);

    const cx = outerPad;
    const cw = W - outerPad * 2;
    let y = outerPad + hdrH;

    for (let wk = 0; wk < totalWeeks; wk++) {
      if (wk > 0) y += weekGap;
      const boxY = y;
      const boxH = 7 * rowH;

      // Clip dans le rectangle arrondi de la semaine
      ctx.save();
      canvasRoundRect(ctx, cx, boxY, cw, boxH, 12);
      ctx.clip();

      for (let d = 0; d < 7; d++) {
        const dt = addDays(mondayDate, wk * 7 + d);
        const dow = dt.getDay();
        const ry = boxY + d * rowH;

        // Fond couleur du jour
        ctx.fillStyle = dowBg[dow];
        ctx.fillRect(cx, ry, cw, rowH);

        // Séparateur bas
        if (d < 6) {
          ctx.strokeStyle = isDark ? '#334155' : '#cbd5e1';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(cx, ry + rowH - 0.5);
          ctx.lineTo(cx + cw, ry + rowH - 0.5);
          ctx.stroke();
        }

        // Jour + date à gauche
        const dayShort = DAYS_SHORT_MON[d].toUpperCase();
        const dStr = `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`;
        ctx.font = '800 12.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillStyle = (dow === 0) ? (isDark ? '#fda4af' : '#be123c') : (isDark ? '#e2e8f0' : '#0f172a');
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${dayShort} ${dStr}`, cx + 10, ry + rowH / 2 + 0.5);

        let curX = cx + 92;
        const midY = ry + rowH / 2;

        // 1) Fin de nuit de la veille
        const prevData = getDayData(addDays(dt, -1));
        if (prevData && prevData.kind === 'TOURS' && Array.isArray(prevData.tours)) {
          prevData.tours.forEach(tPrev => {
            if (tPrev && tPrev.overnight) {
              const fsTxt = `... fs ${formatHourLower(tPrev.fsTime)}`;
              ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
              ctx.fillStyle = isDark ? '#cbd5e1' : '#334155';
              ctx.fillText(fsTxt, curX, midY + 0.5);
              curX += ctx.measureText(fsTxt).width + 6;
              if (isRHRPlace(tPrev.fsPlace)) {
                const rhrW = canvasDrawPill(ctx, `RHR ${(tPrev.fsPlace || '').trim().toUpperCase()}`, curX, midY - 10, {
                  bg: '#0f766e', color: '#ffffff', h: 20, padX: 6, r: 5,
                  font: '800 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
                });
                curX += rhrW + 6;
              }
            }
          });
        }

        // 2) Contenu du jour même
        const data = getDayData(dt);
        if (data && data.kind === 'TOURS' && Array.isArray(data.tours)) {
          data.tours.filter(Boolean).forEach(t => {
            if (t.code) {
              const codeW = canvasDrawPill(ctx, t.code, curX, midY - 11, {
                bg: '#bfdbfe', border: '#93c5fd', color: '#0f172a', h: 22, padX: 7, r: 6,
                font: '900 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
              });
              curX += codeW + 6;
            }
            const psH = formatHourLower(t.psTime);
            const fsH = formatHourLower(t.fsTime);
            const horTxt = t.overnight ? `ps ${psH} ...` : `ps ${psH} - fs ${fsH}`;
            ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            ctx.fillStyle = isDark ? '#f1f5f9' : '#0f172a';
            ctx.fillText(horTxt, curX, midY + 0.5);
            curX += ctx.measureText(horTxt).width + 6;

            if (!t.overnight && isRHRPlace(t.fsPlace)) {
              const rhrW = canvasDrawPill(ctx, `RHR ${(t.fsPlace || '').trim().toUpperCase()}`, curX, midY - 10, {
                bg: '#0f766e', color: '#ffffff', h: 20, padX: 6, r: 5,
                font: '800 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
              });
              curX += rhrW + 6;
            }
          });
        } else if (data && data.kind === 'STATUS' && data.code) {
          const isJfc = ['JFC1', 'JFC2'].includes(data.code);
          const isCet = data.code === 'CET';
          const isPurple = ['RP', 'CA', 'RM', 'RG', 'AH'].includes(data.code) || isRfStatusCode(data.code);
          const bg = isJfc ? '#059669' : (isCet ? '#0369a1' : (isPurple ? '#9333ea' : (isDark ? '#334155' : '#e2e8f0')));
          const col = (isJfc || isCet || isPurple || isDark) ? '#ffffff' : '#1e293b';
          canvasDrawPill(ctx, data.code, curX, midY - 11, {
            bg, color: col, h: 22, padX: 8, r: 6,
            font: '800 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
          });
        } else if (curX === cx + 92) {
          ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillStyle = isDark ? '#64748b' : '#94a3b8';
          ctx.fillText('—', curX, midY + 0.5);
        }
      }

      ctx.restore();

      // Bordure verte sarcelle autour de la semaine
      canvasRoundRect(ctx, cx, boxY, cw, boxH, 12);
      ctx.strokeStyle = isDark ? 'rgba(45, 212, 191, 0.65)' : 'rgba(13, 148, 136, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      y += boxH;
    }

    return canvas;
  }

  function refreshShareWeekPreview() {
    if (!currentShareWeekMonday || !shareWeekPreview) return;
    const incNext = !!(chkShareNextWeek && chkShareNextWeek.checked);
    shareWeekPreview.value = buildShareWeekText(currentShareWeekMonday, incNext);
  }

  function openShareWeekModal(mondayDate) {
    currentShareWeekMonday = new Date(mondayDate.getFullYear(), mondayDate.getMonth(), mondayDate.getDate());
    if (chkShareNextWeek) chkShareNextWeek.checked = false;
    if (shareWeekModalTitle) {
      const dd = String(currentShareWeekMonday.getDate()).padStart(2, '0');
      const mm = String(currentShareWeekMonday.getMonth() + 1).padStart(2, '0');
      shareWeekModalTitle.textContent = `Partager la semaine du ${dd}/${mm}`;
    }
    refreshShareWeekPreview();
    if (shareWeekModal) shareWeekModal.classList.add('open');
  }

  if (chkShareNextWeek) {
    chkShareNextWeek.addEventListener('change', refreshShareWeekPreview);
  }

  const btnShareWeekSend = document.getElementById('btnShareWeekSend');
  if (btnShareWeekSend) {
    btnShareWeekSend.addEventListener('click', () => {
      if (!currentShareWeekMonday || !shareWeekPreview || !shareWeekPreview.value) return;
      const incNext = !!(chkShareNextWeek && chkShareNextWeek.checked);
      const canvas = buildWeekCardCanvas(currentShareWeekMonday, incNext);
      const dd = String(currentShareWeekMonday.getDate()).padStart(2, '0');
      const mm = String(currentShareWeekMonday.getMonth() + 1).padStart(2, '0');
      const fileName = incNext ? `semaines-${dd}-${mm}.png` : `semaine-${dd}-${mm}.png`;
      shareCanvasAsImage(canvas, fileName, `Roulement semaine du ${dd}/${mm}`, shareWeekPreview.value);
    });
  }

  const btnShareWeekCopy = document.getElementById('btnShareWeekCopy');
  if (btnShareWeekCopy) {
    btnShareWeekCopy.addEventListener('click', async () => {
      if (!shareWeekPreview || !shareWeekPreview.value) return;
      try {
        await navigator.clipboard.writeText(shareWeekPreview.value);
        showToast('Semaine copiée');
      } catch (e) {
        shareWeekPreview.select();
        try { document.execCommand('copy'); showToast('Semaine copiée'); } catch (_) {}
      }
    });
  }

  // ----- Partage RDV perso / Choses à faire (puce bleue) -----
  const btnNoteShareSelected = document.getElementById('btnNoteShareSelected');
  if (btnNoteShareSelected) {
    btnNoteShareSelected.addEventListener('click', () => {
      if (!currentNoteViewKey || !noteViewModalBody) return;
      const list = getDayNotesList(currentNoteViewKey);
      const checkedIdxs = Array.from(noteViewModalBody.querySelectorAll('.note-item-chk:checked'))
        .map(c => Number(c.dataset.noteIdx))
        .filter(i => !isNaN(i) && list[i]);

      if (!checkedIdxs.length) {
        showToast('Sélectionne au moins un élément à partager');
        return;
      }

      const header = formatDateFR(currentNoteViewKey).toUpperCase();
      const body = checkedIdxs.map(i => `• ${list[i]}`).join('\n');
      shareOrCopyText(`Rendez-vous du ${formatDateShortFR(currentNoteViewKey)}`, `${header}\n${body}`);
    });
  }


  // =========================================================================
  // 16. V64 — COMPTEURS RH0077 (RP, RM, CA, RF, AH, JFC, RG) + ESTIMATION ~RG
  // =========================================================================
  function ensureRhState() {
    if (!state.rh) state.rh = makeDefaultRhState();
    return state.rh;
  }

  function countSundaysInYear(year) {
    let count = 0;
    const d = new Date(year, 0, 1);
    while (d.getFullYear() === year) {
      if (d.getDay() === 0) count++;
      d.setDate(d.getDate() + 1);
    }
    return count;
  }

  function getRpQuota(year) {
    return countSundaysInYear(year) >= 53 ? 117 : 116;
  }

  function getEasterDate(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(year, month - 1, day);
  }

  function getAllFrenchHolidays(year, alsaceMoselle) {
    const easter = getEasterDate(year);
    const raw = [
      { code: 'F1', date: new Date(year, 0, 1), name: "Jour de l'an", isMay1: false },
      { code: 'F2', date: addDays(easter, 1), name: 'Lundi de Pâques', isMay1: false },
      { code: 'F3', date: new Date(year, 4, 1), name: 'Fête du Travail', isMay1: true },
      { code: 'FV', date: new Date(year, 4, 8), name: 'Victoire de 1945', isMay1: false },
      { code: 'F4', date: addDays(easter, 39), name: 'Ascension', isMay1: false },
      { code: 'F5', date: addDays(easter, 50), name: 'Lundi de Pentecôte', isMay1: false },
      { code: 'F6', date: new Date(year, 6, 14), name: 'Fête nationale', isMay1: false },
      { code: 'F7', date: new Date(year, 7, 15), name: 'Assomption', isMay1: false },
      { code: 'F8', date: new Date(year, 10, 1), name: 'Toussaint', isMay1: false },
      { code: 'F9', date: new Date(year, 10, 11), name: 'Armistice de 1918', isMay1: false },
      { code: 'F0', date: new Date(year, 11, 25), name: 'Noël', isMay1: false }
    ];
    if (alsaceMoselle) {
      raw.push({ code: 'FA', date: addDays(easter, -2), name: 'Vendredi saint (Alsace-Moselle)', isMay1: false });
      raw.push({ code: 'FB', date: new Date(year, 11, 26), name: 'Saint-Étienne (Alsace-Moselle)', isMay1: false });
    }
    return raw
      .map(h => ({
        code: h.code,
        key: toKey(h.date),
        name: h.name,
        eligibleRf: h.isMay1 || h.date.getDay() !== 0
      }))
      .sort((a, b) => a.key.localeCompare(b.key));
  }

  function getEligibleFrenchHolidays(year, alsaceMoselle) {
    return getAllFrenchHolidays(year, alsaceMoselle).filter(h => h.eligibleRf);
  }

  const RF_CODE_REGEX = /^RF([0-9VAB])$/;

  function isRfStatusCode(code) {
    return code === 'RF' || RF_CODE_REGEX.test(String(code || ''));
  }

  function holidayCodeToRfCode(hCode) {
    if (!hCode || !String(hCode).startsWith('F')) return 'RF';
    return 'RF' + String(hCode).slice(1);
  }

  function rfCodeToHolidayCode(rfCode) {
    const m = String(rfCode || '').match(RF_CODE_REGEX);
    return m ? ('F' + m[1]) : '';
  }

  function getHolidayNameByCode(hCode, year) {
    if (!hCode) return '';
    const all = getAllFrenchHolidays(year || Number(TODAY_KEY.slice(0, 4)), true);
    const found = all.find(h => h.code === hCode);
    return found ? found.name : '';
  }

  const holidayLookupCache = {};
  function getHolidayByDateKey(dateKey) {
    if (!dateKey || dateKey.length < 4) return null;
    const rh = ensureRhState();
    const year = Number(dateKey.slice(0, 4));
    const cacheKey = `${year}_${rh.alsaceMoselle ? 1 : 0}`;
    if (!holidayLookupCache[cacheKey]) {
      const map = {};
      getAllFrenchHolidays(year, !!rh.alsaceMoselle).forEach(h => {
        map[h.key] = h;
      });
      holidayLookupCache[cacheKey] = map;
    }
    return holidayLookupCache[cacheKey][dateKey] || null;
  }

  function getStatusDatesInYear(year, codeList) {
    const out = [];
    const includeRf = codeList.includes('RF');
    const d = new Date(year, 0, 1);
    while (d.getFullYear() === year) {
      const data = getDayData(d);
      if (data && data.kind === 'STATUS' && (codeList.includes(data.code) || (includeRf && isRfStatusCode(data.code)))) {
        out.push({ key: toKey(d), code: data.code });
      }
      d.setDate(d.getDate() + 1);
    }
    return out;
  }

  function hasAnyActivityInYear(year) {
    const yPrefix = `${year}-`;
    if (state.overrides && Object.keys(state.overrides).some(k => k.startsWith(yPrefix))) return true;
    const d = new Date(year, 0, 1);
    while (d.getFullYear() === year) {
      const data = getDayData(d);
      if (data && data.kind !== 'EMPTY') return true;
      d.setDate(d.getDate() + 7);
    }
    return false;
  }

  function getRefDateKeyForYear(year) {
    const todayY = Number(TODAY_KEY.slice(0, 4));
    if (year < todayY) return `${year}-12-31`;
    if (year > todayY) return `${year}-01-01`;
    return TODAY_KEY;
  }

  function computeRpInfo(year) {
    const rh = ensureRhState();
    const yStr = String(year);
    const quota = getRpQuota(year);
    const items = getStatusDatesInYear(year, ['RP']);
    const dates = items.map(x => x.key);
    const anc = rh.rpAnchors[yStr];

    const numByDate = {};
    let totalUsed = dates.length;

    if (anc && anc.dateKey && Number.isFinite(Number(anc.num))) {
      const ancNum = Number(anc.num);
      let ancIdx = dates.indexOf(anc.dateKey);
      if (ancIdx >= 0) {
        dates.forEach((dk, i) => { numByDate[dk] = ancNum + (i - ancIdx); });
        totalUsed = dates.length ? Math.max(ancNum + (dates.length - 1 - ancIdx), ancNum) : ancNum;
      } else {
        let afterCount = 0;
        let beforeList = [];
        let afterList = [];
        dates.forEach(dk => {
          if (dk < anc.dateKey) beforeList.push(dk);
          else afterList.push(dk);
        });
        beforeList.forEach((dk, i) => { numByDate[dk] = ancNum - (beforeList.length - i); });
        afterList.forEach((dk, i) => { numByDate[dk] = ancNum + 1 + i; afterCount++; });
        totalUsed = ancNum + afterCount;
      }
    } else {
      dates.forEach((dk, i) => { numByDate[dk] = i + 1; });
      totalUsed = dates.length;
    }

    let sundaysRp = 0;
    dates.forEach(dk => { if (fromKey(dk).getDay() === 0) sundaysRp++; });
    let sundaysCa = 0;
    getStatusDatesInYear(year, ['CA']).forEach(it => { if (fromKey(it.key).getDay() === 0) sundaysCa++; });
    const sundaysTotal = sundaysRp + sundaysCa;

    return {
      year,
      quota,
      posedCount: dates.length,
      totalUsed,
      remaining: quota - totalUsed,
      sundaysRp,
      sundaysCa,
      sundaysTotal,
      numByDate,
      anchor: anc || null
    };
  }

  function computeCarryCounterInfo(type, year, depth) {
    const rh = ensureRhState();
    const yStr = String(year);
    const baseOnlyQuota = type === 'RM' ? 10 : 28;
    const extraDays = type === 'CA' ? (Number((rh.caExtra && rh.caExtra[yStr]) || 0) || 0) : 0;
    const baseQuota = baseOnlyQuota + extraDays;
    const initRemMap = type === 'RM' ? rh.rmInitRem : rh.caInitRem;
    const carryMap = type === 'RM' ? rh.rmCarry : rh.caCarry;
    const anchorMap = type === 'RM' ? rh.rmAnchors : rh.caAnchors;
    const startDate = (rh.startDate || '').trim();

    const items = getStatusDatesInYear(year, [type]);
    const dates = items.map(x => x.key);
    const detailByDate = {};

    const hasInitRem = !!(initRemMap && initRemMap[yStr] !== undefined && initRemMap[yStr] !== null && initRemMap[yStr] !== '');

    let carryFromPrev = 0;
    let carryIsManual = false;
    let totalUsed = dates.length;
    let initRemVal = null;

    const makeSeqToDetail = (carryCount) => (seq) => {
      if (seq < carryCount) {
        const signedNum = -(carryCount - seq);
        return {
          num: signedNum,
          signedNum,
          pillLabel: `${type}${signedNum}`,
          quota: baseQuota,
          isCarry: true,
          displayYear: year - 1
        };
      }
      const signedNum = (seq - carryCount) + 1;
      return {
        num: signedNum,
        signedNum,
        pillLabel: `${type}${signedNum}`,
        quota: baseQuota,
        isCarry: false,
        displayYear: null
      };
    };

    if (hasInitRem) {
      initRemVal = Math.max(0, Math.round(Number(initRemMap[yStr]) || 0));
      carryIsManual = true;
      carryFromPrev = Math.max(0, initRemVal - baseQuota);
      const startSeq = Math.max(0, baseQuota - initRemVal);
      const seqToDetail = makeSeqToDetail(carryFromPrev);

      const afterDates = startDate ? dates.filter(dk => dk >= startDate) : dates;
      const beforeDates = startDate ? dates.filter(dk => dk < startDate) : [];

      afterDates.forEach((dk, i) => {
        detailByDate[dk] = seqToDetail(startSeq + i);
      });
      beforeDates.forEach((dk, i) => {
        const prevSeq = startSeq - (beforeDates.length - i);
        if (prevSeq >= 0) detailByDate[dk] = seqToDetail(prevSeq);
      });

      totalUsed = startSeq + afterDates.length;
    } else {
      if (carryMap && carryMap[yStr] !== undefined && carryMap[yStr] !== null && carryMap[yStr] !== '') {
        carryFromPrev = Math.max(0, Number(carryMap[yStr]) || 0);
        carryIsManual = true;
      } else if ((depth || 0) < 2 && hasAnyActivityInYear(year - 1)) {
        const prev = computeCarryCounterInfo(type, year - 1, (depth || 0) + 1);
        carryFromPrev = Math.max(0, prev.remaining);
      }

      const anc = anchorMap[yStr];
      if (anc && anc.dateKey && Number.isFinite(Number(anc.num)) && Number(anc.num) < 0) {
        carryFromPrev = Math.max(carryFromPrev, Math.abs(Math.round(Number(anc.num))));
      }

      const seqToDetail = makeSeqToDetail(carryFromPrev);

      if (anc && anc.dateKey && Number.isFinite(Number(anc.num)) && Number(anc.num) !== 0) {
        const ancNum = Math.round(Number(anc.num));
        let ancSeq;
        if (ancNum < 0) {
          ancSeq = carryFromPrev + ancNum;
        } else if (anc.isCarry) {
          ancSeq = ancNum - (baseQuota - carryFromPrev + 1);
        } else {
          ancSeq = carryFromPrev + ancNum - 1;
        }
        const ancIdx = dates.indexOf(anc.dateKey);
        if (ancIdx >= 0) {
          dates.forEach((dk, i) => {
            detailByDate[dk] = seqToDetail(ancSeq + (i - ancIdx));
          });
          totalUsed = Math.max(ancSeq + 1, ancSeq + 1 + (dates.length - 1 - ancIdx));
        } else {
          const beforeList = dates.filter(dk => dk < anc.dateKey);
          const afterList = dates.filter(dk => dk >= anc.dateKey);
          beforeList.forEach((dk, i) => { detailByDate[dk] = seqToDetail(ancSeq - (beforeList.length - i)); });
          afterList.forEach((dk, i) => { detailByDate[dk] = seqToDetail(ancSeq + 1 + i); });
          totalUsed = ancSeq + 1 + afterList.length;
        }
      } else {
        dates.forEach((dk, i) => {
          detailByDate[dk] = seqToDetail(i);
        });
        totalUsed = dates.length;
      }
    }

    const cetDeducted = type === 'CA' ? getCetTransferredOutForYear(year, 'CA') : 0;
    const totalQuota = baseQuota + carryFromPrev;
    return {
      type,
      year,
      baseOnlyQuota,
      extraDays,
      cetDeducted,
      baseQuota,
      carryFromPrev,
      carryIsManual,
      initRemVal,
      totalQuota,
      posedCount: dates.length,
      totalUsed,
      remaining: totalQuota - totalUsed - cetDeducted,
      detailByDate,
      anchor: anchorMap[yStr] || null
    };
  }

  function addMonthsToDateKey(dateKey, monthsToAdd) {
    if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return '';
    const d = fromKey(dateKey);
    const targetMonth = d.getMonth() + (Number(monthsToAdd) || 0);
    const maxDay = new Date(d.getFullYear(), targetMonth + 1, 0).getDate();
    const clampedDay = Math.min(d.getDate(), maxDay);
    return toKey(new Date(d.getFullYear(), targetMonth, clampedDay));
  }

  function daysBetweenKeys(fromKeyStr, toKeyStr) {
    if (!fromKeyStr || !toKeyStr) return 0;
    const a = fromKey(fromKeyStr);
    const b = fromKey(toKeyStr);
    const uA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    const uB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((uB - uA) / 86400000);
  }

  function computeRfInfo(year, refDateKey) {
    const rh = ensureRhState();
    const yStr = String(year);
    const refK = refDateKey || getRefDateKeyForYear(year);
    const startDate = (rh.startDate || '').trim();
    const holidays = getEligibleFrenchHolidays(year, !!rh.alsaceMoselle);

    const autoAcquiredHolidays = holidays.filter(h => h.key <= refK && (!startDate || h.key >= startDate));

    const initList = (rh.initRfItems && Array.isArray(rh.initRfItems[yStr])) ? rh.initRfItems[yStr] : [];
    const initCodedHolidays = [];
    let initNoCodeCount = 0;
    const seenCodes = new Set(autoAcquiredHolidays.map(h => h.code));

    initList.forEach(item => {
      if (!item) return;
      const hCode = String(item.code || '').trim().toUpperCase();
      if (hCode) {
        if (!seenCodes.has(hCode)) {
          seenCodes.add(hCode);
          let hDateKey = item.holidayDateKey || '';
          let hName = item.name || getHolidayNameByCode(hCode, year) || hCode;
          if (!hDateKey) {
            const matchCur = getEligibleFrenchHolidays(year, true).find(x => x.code === hCode);
            const refCheck = startDate || TODAY_KEY;
            if (matchCur && matchCur.key <= refCheck) {
              hDateKey = matchCur.key;
              hName = matchCur.name;
            } else {
              const matchPrev = getEligibleFrenchHolidays(year - 1, true).find(x => x.code === hCode);
              if (matchPrev) {
                hDateKey = matchPrev.key;
                hName = matchPrev.name;
              } else if (matchCur) {
                hDateKey = matchCur.key;
                hName = matchCur.name;
              }
            }
          }
          initCodedHolidays.push({
            code: hCode,
            key: hDateKey || `${year}-01-01`,
            name: hName,
            eligibleRf: true,
            fromInit: true
          });
        }
      } else {
        initNoCodeCount++;
      }
    });

    const acquiredHolidays = [...initCodedHolidays, ...autoAcquiredHolidays];
    const acquired = acquiredHolidays.length;
    const totalAnnual = holidays.length;
    const manualPoolTotal = Math.max(0, initNoCodeCount);
    const cet = ensureCetState();
    const yearRfCetTransfers = cet.transfers.filter(tr => tr && tr.year === yStr && tr.source === 'RF');
    const cetDeducted = yearRfCetTransfers.reduce((acc, tr) => acc + (Number(tr.days) || 0), 0);

    const items = getStatusDatesInYear(year, ['RF']);
    const dates = items.map(x => x.key);
    const anc = null;

    const numByDate = {};
    dates.forEach((dk, i) => { numByDate[dk] = i + 1; });
    const totalUsed = dates.length;

    const acquiredCodesSet = new Set(acquiredHolidays.map(h => h.code));
    const futureHolidayCodesSet = new Set(holidays.filter(h => h.key > refK).map(h => h.code));

    const specificPosedByHCode = {};
    const genericPosedDates = [];
    let futurePrePosedCount = 0;
    items.forEach(it => {
      let hCode = rfCodeToHolidayCode(it.code);
      if (!hCode && it.code === 'RF') {
        const holSameDay = getHolidayByDateKey(it.key);
        if (holSameDay && holSameDay.eligibleRf) {
          hCode = holSameDay.code;
        }
      }
      if (hCode && !specificPosedByHCode[hCode]) {
        specificPosedByHCode[hCode] = it.key;
        if (!acquiredCodesSet.has(hCode) && futureHolidayCodesSet.has(hCode)) {
          futurePrePosedCount++;
        }
      } else {
        genericPosedDates.push(it.key);
      }
    });

    const specificCetByHCode = {};
    let genericCetCount = 0;
    yearRfCetTransfers.forEach(tr => {
      const hCode = rfCodeToHolidayCode(tr.rfCode);
      if (hCode && !specificCetByHCode[hCode]) {
        specificCetByHCode[hCode] = true;
      } else {
        genericCetCount += (Number(tr.days) || 0);
      }
    });

    let remManualForGeneric = manualPoolTotal;
    const overflowGenericPosed = [];
    genericPosedDates.forEach(dk => {
      if (remManualForGeneric > 0) remManualForGeneric--;
      else overflowGenericPosed.push(dk);
    });
    let overflowGenericCet = 0;
    for (let i = 0; i < genericCetCount; i++) {
      if (remManualForGeneric > 0) remManualForGeneric--;
      else overflowGenericCet++;
    }
    const manualPoolRemaining = remManualForGeneric;

    let fifoPosedIdx = 0;
    let fifoCetRem = overflowGenericCet;
    let soonExpiringCount = 0;

    const holidayDetails = acquiredHolidays.map(h => {
      const rfCode = holidayCodeToRfCode(h.code);
      const deadlineKey = addMonthsToDateKey(h.key, 3);
      const daysLeft = daysBetweenKeys(TODAY_KEY, deadlineKey);
      let status = 'open';
      let consumedDate = '';

      if (specificPosedByHCode[h.code]) {
        status = 'posed';
        consumedDate = specificPosedByHCode[h.code];
      } else if (specificCetByHCode[h.code]) {
        status = 'cet';
      } else if (fifoPosedIdx < overflowGenericPosed.length) {
        status = 'posed';
        consumedDate = overflowGenericPosed[fifoPosedIdx++];
      } else if (fifoCetRem > 0) {
        status = 'cet';
        fifoCetRem--;
      } else {
        if (daysLeft < 0) status = 'expired';
        else if (daysLeft <= 30) {
          status = 'soon';
          soonExpiringCount++;
        }
      }

      return {
        code: h.code,
        rfCode,
        key: h.key,
        name: h.name,
        deadlineKey,
        daysLeft,
        status,
        consumedDate,
        fromInit: !!h.fromInit
      };
    });

    const availableRfOptions = [];
    holidayDetails.forEach(h => {
      if (h.status === 'open' || h.status === 'soon') {
        availableRfOptions.push({
          isManual: false,
          code: h.code,
          rfCode: h.rfCode,
          key: h.key,
          name: h.name,
          deadlineKey: h.deadlineKey,
          daysLeft: h.daysLeft,
          status: h.status
        });
      }
    });
    if (manualPoolRemaining > 0) {
      availableRfOptions.push({
        isManual: true,
        code: '',
        rfCode: 'RF',
        name: 'RF sans code (sans date limite)',
        remaining: manualPoolRemaining
      });
    }

    const effectiveUsed = Math.max(0, totalUsed - futurePrePosedCount);
    const totalConsumed = effectiveUsed + cetDeducted;
    const remaining = (acquired + manualPoolTotal) - totalConsumed;

    return {
      year,
      alsaceMoselle: !!rh.alsaceMoselle,
      acquired,
      totalAnnual,
      adjust: manualPoolTotal,
      manualPoolRemaining,
      cetDeducted,
      posedCount: dates.length,
      totalUsed,
      remaining,
      soonExpiringCount,
      holidayDetails,
      availableRfOptions,
      numByDate,
      anchor: anc || null
    };
  }

  function computeAhInfo(year, refDateKey) {
    const rh = ensureRhState();
    const yStr = String(year);
    const refK = refDateKey || getRefDateKeyForYear(year);
    const posedDates = getStatusDatesInYear(year, ['AH']).map(x => x.key);
    const takenManual = !!(rh.ahTaken && rh.ahTaken[yStr]);
    const hasCal = posedDates.length > 0;
    const taken = takenManual || hasCal;
    const eligibleNow = refK >= `${year}-09-01`;
    const acquired = (!takenManual && eligibleNow) ? 1 : 0;
    const remaining = taken ? 0 : (eligibleNow ? 1 : 0);
    return {
      year,
      acquired,
      takenManual,
      calDate: posedDates[0] || '',
      posedCount: posedDates.length,
      remaining
    };
  }

  function computeJfcInfo(year) {
    const rh = ensureRhState();
    const yStr = String(year);
    const items = getStatusDatesInYear(year, ['JFC1', 'JFC2']);
    const jfc1Item = items.find(x => x.code === 'JFC1');
    const jfc2Item = items.find(x => x.code === 'JFC2');
    const jfc1CalDate = jfc1Item ? jfc1Item.key : '';
    const jfc2CalDate = jfc2Item ? jfc2Item.key : '';
    const jfc1Manual = !!(rh.jfc1Taken && rh.jfc1Taken[yStr]);
    const jfc2Manual = !!(rh.jfc2Taken && rh.jfc2Taken[yStr]);
    const hasJfc1 = jfc1Manual || !!jfc1CalDate;
    const hasJfc2 = jfc2Manual || !!jfc2CalDate;
    const remaining = (hasJfc1 ? 0 : 1) + (hasJfc2 ? 0 : 1);
    return {
      year,
      hasJfc1,
      hasJfc2,
      jfc1Manual,
      jfc2Manual,
      jfc1CalDate,
      jfc2CalDate,
      posedCount: items.length,
      remaining,
      nextCode: !hasJfc1 ? 'JFC1' : 'JFC2'
    };
  }

  function computeRgOfficialInfo(year, depth) {
    const rh = ensureRhState();
    const yStr = String(year);
    const acquired = Number(rh.rgOfficial[yStr] || 0);
    const cetDeducted = getCetTransferredOutForYear(year, 'RG');
    const posedDates = getStatusDatesInYear(year, ['RG']).map(x => x.key);
    const posed = posedDates.length;

    // Report automatique des RG non consommés de N-1 encore valides au 1er janvier (ou sans date)
    let carryFromPrev = 0;
    const carryEntries = [];
    if ((depth || 0) < 1) {
      const prevYStr = String(year - 1);
      if (Number(rh.rgOfficial[prevYStr] || 0) > 0) {
        const prevInfo = computeRgOfficialInfo(year - 1, (depth || 0) + 1);
        const jan1 = `${year}-01-01`;
        prevInfo.acqEntries.forEach(ent => {
          if (ent.status !== 'posed' && ent.status !== 'cet') {
            if (!ent.deadlineKey || ent.deadlineKey >= jan1) {
              carryFromPrev++;
              carryEntries.push({
                index: carryEntries.length + 1,
                acqKey: ent.acqKey,
                deadlineKey: ent.deadlineKey,
                daysLeft: ent.deadlineKey ? daysBetweenKeys(TODAY_KEY, ent.deadlineKey) : null,
                status: 'open',
                consumedDate: '',
                isCarry: true
              });
            }
          }
        });
      }
    }

    const acqDatesRaw = (rh.rgAcquiredDates && Array.isArray(rh.rgAcquiredDates[yStr]))
      ? rh.rgAcquiredDates[yStr].filter(dk => typeof dk === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dk)).sort()
      : [];

    const acqEntries = [...carryEntries];
    for (let i = 0; i < acquired; i++) {
      const acqKey = acqDatesRaw[i] || '';
      const deadlineKey = acqKey ? addMonthsToDateKey(acqKey, 3) : '';
      const daysLeft = deadlineKey ? daysBetweenKeys(TODAY_KEY, deadlineKey) : null;
      acqEntries.push({
        index: acqEntries.length + 1,
        acqKey,
        deadlineKey,
        daysLeft,
        status: 'open',
        consumedDate: '',
        isCarry: false
      });
    }

    let pIdx = 0;
    let cIdx = 0;
    let soonExpiringCount = 0;
    acqEntries.forEach(ent => {
      if (pIdx < posedDates.length) {
        ent.status = 'posed';
        ent.consumedDate = posedDates[pIdx++];
      } else if (cIdx < cetDeducted) {
        ent.status = 'cet';
        cIdx++;
      } else if (ent.daysLeft !== null) {
        if (ent.daysLeft < 0) ent.status = 'expired';
        else if (ent.daysLeft <= 30) {
          ent.status = 'soon';
          soonExpiringCount++;
        }
      }
    });

    const remaining = (acquired + carryFromPrev) - posed - cetDeducted;

    return {
      year,
      acquired,
      carryFromPrev,
      cetDeducted,
      posedCount: posed,
      remaining,
      soonExpiringCount,
      acqEntries
    };
  }

  // ----- ESTIMATION ~RG (RR / RX / RA / POT RG SUR BASE 7h48 = 468 min) -----
  function formatMinsHHMM(totalMins) {
    const m = Math.max(0, Math.round(Number(totalMins) || 0));
    const hh = Math.floor(m / 60);
    const mm = m % 60;
    return `${hh}h${String(mm).padStart(2, '0')}`;
  }

  function parseHHMMToMinsStrict(str) {
    const s = String(str || '').trim().toLowerCase();
    if (!s) return { ok: true, mins: 0 };
    const mSep = s.match(/^(\d+)(?:\s*[h:]\s*|\s+)(\d{1,2})$/);
    if (mSep) {
      const hrs = parseInt(mSep[1], 10);
      const mins = parseInt(mSep[2], 10);
      if (mins > 59) return { ok: false, error: 'Les minutes doivent être ≤ 59' };
      return { ok: true, mins: hrs * 60 + mins };
    }
    const mHrs = s.match(/^(\d+)\s*h?$/);
    if (mHrs) {
      return { ok: true, mins: parseInt(mHrs[1], 10) * 60 };
    }
    return { ok: false, error: 'Format attendu : 24 00, 24h00 ou 24:00' };
  }

  function parseHHMMToMins(str) {
    const res = parseHHMMToMinsStrict(str);
    return res.ok ? res.mins : 0;
  }

  function computeNightOverlapMins(psM, endM) {
    // Milieu de nuit : 00h30-04h30 (30..270) et 24h30-28h30 (1470..1710) si overnight
    const overlap = (a1, a2, b1, b2) => Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));
    return overlap(psM, endM, 30, 270) + overlap(psM, endM, 1470, 1710);
  }

  function computeNightPeriodOverlapMins(psM, endM) {
    // Période de nuit : 21h00-06h00 (0..360, 1260..1800, 2700..3240)
    const overlap = (a1, a2, b1, b2) => Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));
    return overlap(psM, endM, 0, 360) + overlap(psM, endM, 1260, 1800) + overlap(psM, endM, 2700, 3240);
  }

  function computeTourTrainDurationMins(tour) {
    if (!tour || !Array.isArray(tour.steps)) return 0;
    let total = 0;
    tour.steps.forEach(st => {
      if (!st || st.type !== 'TRAIN') return;
      const dM = timeToMinutes(st.depTime);
      const aM = timeToMinutes(st.arrTime);
      if (dM !== null && aM !== null) {
        let dur = aM - dM;
        if (dur < 0) dur += 1440;
        total += dur;
      }
    });
    return total;
  }

  function computeRgEstimate(targetYear, depth) {
    const rh = ensureRhState();
    const cfg = rh.rgEst || makeDefaultRhState().rgEst;
    const year = targetYear || Number(TODAY_KEY.slice(0, 4));
    const rrSeuil = Number(cfg.rrSeuil) || 1404;           // 23h24 (3 x 7h48)
    const raSeuil = Number(cfg.raSeuil) || 936;            // 15h36 (2 x 7h48)
    const nightMidSeuil = Number(cfg.nightMidSeuil) || 9360;  // 156h00 milieu de nuit
    const nightPerSeuil = Number(cfg.nightPerSeuil) || 18000; // 300h00 période de nuit
    const rgUnit = Number(cfg.rgUnit) || 468;              // 7h48
    const casC = !!cfg.casC;
    const legacyNightReached = !!cfg.nightThresholdReached;
    const nightMidManual = (cfg.nightMidReached !== undefined) ? !!cfg.nightMidReached : legacyNightReached;
    const nightPerManual = (cfg.nightPerReached !== undefined) ? !!cfg.nightPerReached : legacyNightReached;

    const refDate = (cfg.refDate && /^\d{4}-\d{2}-\d{2}$/.test(cfg.refDate) && Number(cfg.refDate.slice(0, 4)) === year)
      ? cfg.refDate
      : '';

    const scanEndKey = getRefDateKeyForYear(year);
    const scanStartDate = refDate ? addDays(fromKey(refDate), 1) : new Date(year, 0, 1);
    const scanEndDate = fromKey(scanEndKey);

    let rr = Number(cfg.rrMin) || 0;
    let ra = Number(cfg.raMin) || 0;
    let nightMid = Number(cfg.nightMidMin) || 0;
    let nightPer = Number(cfg.nightPerMin) || 0;
    let pot = Number(cfg.rgMin) || 0;
    let triggeredDays = Number(cfg.rgDays) || 0;
    let carryPotFromPrev = 0;

    // Si aucun repère daté pour cette année, on repart de 0 au 1er janvier + report du reliquat HRG N-1 (Art. 17 § 5)
    if (!refDate) {
      rr = 0; ra = 0; nightMid = 0; nightPer = 0; pot = 0; triggeredDays = 0;
      if ((depth || 0) < 1 && hasAnyActivityInYear(year - 1)) {
        const prevEst = computeRgEstimate(year - 1, (depth || 0) + 1);
        carryPotFromPrev = Math.max(0, Number(prevEst.pot) || 0);
        pot = carryPotFromPrev;
      }
    }

    let scannedDays = 0;
    let scannedTours = 0;
    let casCMinutesAdded = 0;

    if (scanStartDate <= scanEndDate) {
      const cur = new Date(scanStartDate.getFullYear(), scanStartDate.getMonth(), scanStartDate.getDate());
      while (cur <= scanEndDate) {
        const data = getDayData(cur);
        if (data && data.kind === 'TOURS' && Array.isArray(data.tours) && data.tours.length) {
          let dayNightMidMins = 0;
          let dayNightPerMins = 0;
          let hasValidTour = false;

          data.tours.forEach(t => {
            if (!t) return;
            hasValidTour = true;
            scannedTours++;
            // RR (Radio) : +11 min par journée de service (tournée) avec >= 1h de conduite
            const tourTrainMins = computeTourTrainDurationMins(t);
            if (tourTrainMins >= 60) {
              const oldRr = rr;
              rr += 11;
              pot += Math.max(0, rr - rrSeuil) - Math.max(0, oldRr - rrSeuil);
            }
            const psM = timeToMinutes(t.psTime);
            const fsM = timeToMinutes(t.fsTime);
            if (psM !== null && fsM !== null) {
              const endM = (t.overnight || fsM < psM) ? (fsM + 1440) : fsM;
              dayNightMidMins += computeNightOverlapMins(psM, endM);
              dayNightPerMins += computeNightPeriodOverlapMins(psM, endM);
            }
          });

          if (hasValidTour) {
            scannedDays++;
            // Travail de nuit : seuils 156h (milieu de nuit 00h30-04h30) ou 300h (période de nuit 21h00-06h00)
            if (dayNightMidMins > 0 || dayNightPerMins > 0) {
              nightMid += dayNightMidMins;
              nightPer += dayNightPerMins;
              const isNightThresholdMet = nightMidManual || nightPerManual || (nightMid >= nightMidSeuil) || (nightPer >= nightPerSeuil);
              if (isNightThresholdMet && dayNightMidMins > 0) {
                pot += (dayNightMidMins * 9) / 60;
              }
              // Cas C : Agent de plus de 50 ans travaillant en période de nuit (+4 min/h, direct dans HRG)
              if (casC && dayNightPerMins > 0) {
                const cGain = (dayNightPerMins * 4) / 60;
                pot += cGain;
                casCMinutesAdded += cGain;
              }
            }
            // RA (Découché) : Absence RHR > 30h00 compensée à 50 % (déclenchée sur la tournée retour)
            data.tours.forEach((tRet, slotIdx) => {
              if (!tRet || !isRHRPlace(tRet.psPlace)) return;
              const absMins = computeRhrAbsenceMinsForReturn(cur, slotIdx, tRet);
              if (absMins !== null && absMins > 1800) {
                const oldRa = ra;
                ra += (absMins - 1800) * 0.5;
                pot += Math.max(0, ra - raSeuil) - Math.max(0, oldRa - raSeuil);
              }
            });
          }
        }
        cur.setDate(cur.getDate() + 1);
      }
    }

    while (pot >= rgUnit) {
      triggeredDays += 1;
      pot -= rgUnit;
    }

    const nightMidReached = nightMidManual || (nightMid >= nightMidSeuil);
    const nightPerReached = nightPerManual || (nightPer >= nightPerSeuil);
    const nightReached = nightMidReached || nightPerReached;

    return {
      year,
      refDate,
      scanStartKey: toKey(scanStartDate),
      scanEndKey,
      scannedDays,
      scannedTours,
      rr: Math.round(rr),
      ra: Math.round(ra),
      nightMid: Math.round(nightMid),
      nightPer: Math.round(nightPer),
      nightMidReached,
      nightPerReached,
      nightMidManual,
      nightPerManual,
      nightReached,
      casC,
      casCMinutesAdded: Math.round(casCMinutesAdded),
      pot: Math.round(pot),
      carryPotFromPrev: Math.round(carryPotFromPrev),
      triggeredDays,
      rrSeuil,
      raSeuil,
      nightMidSeuil,
      nightPerSeuil,
      rgUnit
    };
  }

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

  // ----- MODALE COMPTEUR / RÉGLAGE (CLIC COURT PASTILLE OU CLIC SOLDE) -----
  const rhCounterModal = document.getElementById('rhCounterModal');
  const rhCounterModalTitle = document.getElementById('rhCounterModalTitle');
  const rhCounterModalBody = document.getElementById('rhCounterModalBody');
  const btnRhCounterSave = document.getElementById('btnRhCounterSave');
  let activeRhModalCtx = null;

  function openSettingsOnTab(tabId) {
    document.querySelectorAll('.modal-backdrop.open').forEach(m => m.classList.remove('open'));
    if (!editingGrilleId || !state.grilles.some(g => g.id === editingGrilleId)) {
      editingGrilleId = (state.grilles[0] && state.grilles[0].id) || null;
    }
    populateGrilleSelects();
    renderAnchorsList();
    renderRhInitSection();
    loadGrilleIntoEditor(editingGrilleId);
    renderCatalogList();
    renderFacList();
    renderViaBsTabList();
    syncRhAlertsSettingsUI();
    settingsModal.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabId));
    settingsModal.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === tabId));
    settingsModal.classList.add('open');
  }

  function openRhStatusInfoModal(statusCode, dateKey) {
    const year = Number(dateKey.slice(0, 4));
    if (statusCode === 'CET') {
      openCetModal(year);
      return;
    }
    const normCode = (statusCode === 'JFC1' || statusCode === 'JFC2')
      ? 'JFC'
      : (isRfStatusCode(statusCode) ? 'RF' : statusCode);
    openRhCounterAdjustModal(normCode, year, dateKey, statusCode);
  }

  function openRhCounterAdjustModal(code, year, dateKey, exactStatusCode) {
    const rh = ensureRhState();
    const yStr = String(year);
    activeRhModalCtx = { code, year, dateKey: dateKey || null };
    rhCounterModalBody.innerHTML = '';

    let heroBig = '';
    let heroSub = '';
    let formHtml = '';
    let showSaveBtn = false;

    const departLinkHtml = '<button type="button" class="rh-init-link-btn" id="btnGoToDepartInit">⚙️ Soldes de départ &amp; recalage dans Paramètres → Débuter</button>';

    if (code === 'RP') {
      const info = computeRpInfo(year);
      const curNum = dateKey && info.numByDate[dateKey] !== undefined ? info.numByDate[dateKey] : null;
      rhCounterModalTitle.textContent = dateKey ? `RP — ${formatDateFR(dateKey)}` : `Compteur RP ${year}`;
      heroBig = curNum !== null ? `RP ${curNum} / ${info.quota}` : `Reste : ${info.remaining} RP`;
      const sunColor = info.sundaysTotal >= 22 ? '#15803d' : '#b45309';
      heroSub = `Plafond ${year} : ${info.quota} RP (${countSundaysInYear(year)} dimanches) • Posés/comptés : ${info.totalUsed} • Reste à poser : ${info.remaining}<br><span style="color:${sunColor}; font-weight:800;">Dimanches (Art. 18 § 3) : ${info.sundaysTotal} / 22 min (${info.sundaysRp} RP + ${info.sundaysCa} CA)</span>`;
      formHtml = departLinkHtml;
    } else if (code === 'RM' || code === 'CA') {
      const info = computeCarryCounterInfo(code, year);
      const det = dateKey ? info.detailByDate[dateKey] : null;
      rhCounterModalTitle.textContent = dateKey ? `${code} — ${formatDateFR(dateKey)}` : `Compteur ${code} ${year}`;
      if (det) {
        if (det.isCarry && det.signedNum < 0) {
          heroBig = `${det.pillLabel} (report ${det.displayYear})`;
        } else {
          heroBig = `${det.pillLabel} / ${det.quota}`;
        }
      } else {
        heroBig = `Reste : ${info.remaining} ${code}`;
      }
      const extraNote = info.extraDays ? ` + Exceptionnels : ${info.extraDays}` : '';
      const cetNote = info.cetDeducted ? ` − Vers CET : ${info.cetDeducted}` : '';
      heroSub = `Droit ${year} : ${info.baseOnlyQuota}${extraNote} + Report ${year - 1} : ${info.carryFromPrev}${cetNote} • Comptés : ${info.totalUsed} • Reste à poser : ${info.remaining}`;
      if (code === 'CA') {
        showSaveBtn = true;
        formHtml = `
          <div class="rh-section-card">
            <div class="field-group">
              <div class="field-label">Jours exceptionnels / médaille (${year})</div>
              <input type="number" id="rhInCaExtra" min="0" max="30" value="${info.extraDays}">
            </div>
          </div>
          ${departLinkHtml}`;
      } else {
        formHtml = departLinkHtml;
      }
    } else if (code === 'RF') {
      const info = computeRfInfo(year);
      const curNum = dateKey && info.numByDate[dateKey] !== undefined ? info.numByDate[dateKey] : null;
      const exactHCode = exactStatusCode ? rfCodeToHolidayCode(exactStatusCode) : '';
      const matchedHol = exactHCode
        ? info.holidayDetails.find(h => h.code === exactHCode)
        : (dateKey ? info.holidayDetails.find(h => h.consumedDate === dateKey) : null);
      const titleTag = exactStatusCode || 'RF';
      rhCounterModalTitle.textContent = dateKey ? `${titleTag} — ${formatDateFR(dateKey)}` : `Compteur RF ${year}`;
      if (dateKey && exactHCode) {
        const hName = matchedHol ? matchedHol.name : getHolidayNameByCode(exactHCode, year);
        heroBig = `${exactStatusCode} (${exactHCode} — ${hName || 'Férié'})`;
      } else if (curNum !== null) {
        heroBig = `RF ${curNum} / ${info.totalAnnual}${matchedHol && matchedHol.rfCode ? ` (${matchedHol.rfCode})` : ''}`;
      } else {
        heroBig = `Reste : ${info.remaining} RF`;
      }
      const cetRfNote = info.cetDeducted ? ` • CET : -${info.cetDeducted}` : '';
      const manNote = info.manualPoolRemaining > 0 ? ` • Dont ${info.manualPoolRemaining} sans code` : '';
      heroSub = `Acquis : ${info.acquired}/${info.totalAnnual} fériés • Ajust. : ${info.adjust >= 0 ? '+' : ''}${info.adjust}${cetRfNote} • Posés : ${info.totalUsed} • Reste : ${info.remaining}${manNote}`;

      const activeHols = info.holidayDetails.filter(h => h.status !== 'expired');
      const expiredHols = info.holidayDetails.filter(h => h.status === 'expired');

      const renderHolRow = (h) => {
        let badge = '';
        if (h.status === 'posed') badge = `<span class="rh-badge-ok">✓ Posé ${formatDateShortFR(h.consumedDate).slice(0, 5)}</span>`;
        else if (h.status === 'cet') badge = `<span class="rh-badge-cet">CET</span>`;
        else if (h.status === 'expired') badge = `<span class="rh-badge-exp">Expiré ${formatDateShortFR(h.deadlineKey).slice(0, 5)}</span>`;
        else if (h.status === 'soon') badge = `<span class="rh-badge-warn">⏳ Avant ${formatDateShortFR(h.deadlineKey).slice(0, 5)} (${h.daysLeft} j)</span>`;
        else badge = `<span class="rh-badge-open">Avant ${formatDateShortFR(h.deadlineKey).slice(0, 5)} (${h.daysLeft} j)</span>`;
        return `<div class="rh-tl-row"><span><span class="rh-hol-code">${h.rfCode}</span><strong>${formatDateShortFR(h.key).slice(0, 5)}</strong> — ${h.name}</span>${badge}</div>`;
      };

      const rfRowsHtml = activeHols.length
        ? activeHols.map(renderHolRow).join('')
        : (info.manualPoolRemaining > 0 ? '' : `<div style="font-size:12px; color:#64748b;">Aucun RF en cours en ${year}.</div>`);

      const manRowHtml = info.manualPoolRemaining > 0
        ? `<div class="rh-tl-row"><span><span class="rh-hol-code">RF</span>Sans code (pas de date limite)</span><span class="rh-badge-open">Reste ${info.manualPoolRemaining}</span></div>`
        : '';

      const expiredDetailsHtml = expiredHols.length
        ? `<details style="margin-top:6px;"><summary style="font-size:11.5px; font-weight:700; color:#64748b; cursor:pointer;">Voir les RF expirés (${expiredHols.length})</summary><div class="rh-timeline-list" style="margin-top:5px;">${expiredHols.map(renderHolRow).join('')}</div></details>`
        : '';

      formHtml = `
        <div class="rh-section-card">
          <div class="field-label">Suivi RF ${year} (${info.alsaceMoselle ? 'Alsace-Moselle' : 'Régime général'})</div>
          <div class="rh-timeline-list">${rfRowsHtml}${manRowHtml}</div>
          ${expiredDetailsHtml}
        </div>
        ${departLinkHtml}`;
    } else if (code === 'RG') {
      showSaveBtn = true;
      const info = computeRgOfficialInfo(year);
      rhCounterModalTitle.textContent = dateKey ? `RG — ${formatDateFR(dateKey)}` : `Compteur RG officiel ${year}`;
      heroBig = `Reste : ${info.remaining} RG`;
      const cetRgNote = info.cetDeducted ? ` • CET : -${info.cetDeducted}` : '';
      const carryRgNote = info.carryFromPrev ? ` + Report ${year - 1} : ${info.carryFromPrev}` : '';
      heroSub = `Acquis ${year} : ${info.acquired}${carryRgNote}${cetRgNote} • Posés : ${info.posedCount} • Reste : ${info.remaining}`;
      const rgRowsHtml = info.acqEntries.length
        ? info.acqEntries.map(ent => {
            let badge = '';
            if (ent.status === 'posed') badge = `<span class="rh-badge-ok">✓ Posé ${formatDateShortFR(ent.consumedDate).slice(0, 5)}</span>`;
            else if (ent.status === 'cet') badge = `<span class="rh-badge-cet">CET</span>`;
            else if (!ent.deadlineKey) badge = `<span class="rh-badge-open">Sans date</span>`;
            else if (ent.status === 'expired') badge = `<span class="rh-badge-exp">Expiré ${formatDateShortFR(ent.deadlineKey).slice(0, 5)}</span>`;
            else if (ent.status === 'soon') badge = `<span class="rh-badge-warn">⏳ Avant ${formatDateShortFR(ent.deadlineKey).slice(0, 5)}</span>`;
            else badge = `<span class="rh-badge-open">Avant ${formatDateShortFR(ent.deadlineKey).slice(0, 5)}</span>`;
            const acqTxt = ent.acqKey ? `Acquis le ${formatDateShortFR(ent.acqKey)}` : `RG #${ent.index}`;
            return `<div class="rh-tl-row"><span><strong>RG #${ent.index}</strong> — ${acqTxt}</span>${badge}</div>`;
          }).join('')
        : `<div style="font-size:12px; color:#64748b;">Aucun RG acquis enregistré pour ${year}.</div>`;
      formHtml = `
        <div class="rh-section-card">
          <div class="field-label">Suivi des RG acquis &amp; validité (3 mois)</div>
          <div class="rh-timeline-list">${rgRowsHtml}</div>
        </div>
        <div class="rh-section-card">
          <div class="field-label">Nombre de RG acquis (compteur officiel ${year})</div>
          <div style="display:flex; gap:8px; align-items:center;">
            <button type="button" class="btn btn-secondary btn-sm" id="rhBtnRgMinus">-1</button>
            <input type="number" id="rhInRgOfficial" min="0" max="50" value="${info.acquired}" style="text-align:center; font-weight:800;">
            <button type="button" class="btn btn-primary btn-sm" id="rhBtnRgPlus">+1</button>
          </div>
          <div class="field-group" style="margin-top:4px;">
            <div class="field-label">Date d'acquisition (pour +1 ou nouveau RG)</div>
            <input type="date" id="rhInRgAcqDate" value="${currentAdminKey || TODAY_KEY}">
          </div>
          <button type="button" class="btn btn-teal btn-sm" id="rhBtnOpenRgEstFromOff">Voir l'estimation ~RG (RR / RX / RA)</button>
        </div>`;
    } else if (code === 'AH') {
      const info = computeAhInfo(year);
      rhCounterModalTitle.textContent = dateKey ? `AH — ${formatDateFR(dateKey)}` : `Compteur AH ${year}`;
      heroBig = `Reste : ${info.remaining} AH`;
      const ahStateTxt = info.calDate
        ? `Posé le ${formatDateShortFR(info.calDate)}`
        : (info.takenManual ? "Déjà pris avant l'appli" : (info.acquired ? 'Disponible (+1 depuis le 1er sept.)' : 'Crédité +1 au 1er septembre'));
      heroSub = `${ahStateTxt} • Non reportable`;
      formHtml = departLinkHtml;
    } else if (code === 'JFC') {
      const info = computeJfcInfo(year);
      rhCounterModalTitle.textContent = dateKey ? `${exactStatusCode || 'JFC'} — ${formatDateFR(dateKey)}` : `Compteur JFC ${year}`;
      heroBig = `Reste : ${info.remaining} JFC`;
      const j1Txt = info.jfc1CalDate ? `posée le ${formatDateShortFR(info.jfc1CalDate).slice(0, 5)}` : (info.jfc1Manual ? 'déjà passée' : 'à poser');
      const j2Txt = info.jfc2CalDate ? `posée le ${formatDateShortFR(info.jfc2CalDate).slice(0, 5)}` : (info.jfc2Manual ? 'déjà passée' : 'à poser');
      heroSub = `JFC1 (${j1Txt}) • JFC2 (${j2Txt}) • Non reportable`;
      formHtml = departLinkHtml;
    }

    rhCounterModalBody.innerHTML = `
      <div class="rh-stat-hero">
        <div class="rh-stat-big">${heroBig}</div>
        <div class="rh-stat-sub">${heroSub}</div>
      </div>
      ${formHtml}
    `;

    if (btnRhCounterSave) {
      btnRhCounterSave.style.display = showSaveBtn ? 'inline-flex' : 'none';
    }

    const goDepartBtn = document.getElementById('btnGoToDepartInit');
    if (goDepartBtn) {
      goDepartBtn.onclick = () => {
        const yrSel = document.getElementById('initRhYear');
        if (yrSel) yrSel.value = String(year);
        openSettingsOnTab('tabAncrages');
        const initDet = document.getElementById('rhInitDetails');
        if (initDet) {
          initDet.open = true;
          setTimeout(() => initDet.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
        }
      };
    }

    const rgMinus = document.getElementById('rhBtnRgMinus');
    const rgPlus = document.getElementById('rhBtnRgPlus');
    const rgIn = document.getElementById('rhInRgOfficial');
    const rgAcqDateIn = document.getElementById('rhInRgAcqDate');
    activeRhModalCtx.draftRgDates = (rh.rgAcquiredDates && Array.isArray(rh.rgAcquiredDates[yStr])) ? [...rh.rgAcquiredDates[yStr]] : [];
    if (rgMinus && rgIn) {
      rgMinus.onclick = () => {
        const nextVal = Math.max(0, (Number(rgIn.value) || 0) - 1);
        rgIn.value = String(nextVal);
        if (activeRhModalCtx.draftRgDates.length > nextVal) {
          activeRhModalCtx.draftRgDates = activeRhModalCtx.draftRgDates.slice(0, nextVal);
        }
      };
    }
    if (rgPlus && rgIn) {
      rgPlus.onclick = () => {
        const nextVal = (Number(rgIn.value) || 0) + 1;
        rgIn.value = String(nextVal);
        const pickedDt = (rgAcqDateIn && rgAcqDateIn.value) ? rgAcqDateIn.value : (currentAdminKey || TODAY_KEY);
        activeRhModalCtx.draftRgDates.push(pickedDt);
      };
    }
    const openEstBtn = document.getElementById('rhBtnOpenRgEstFromOff');
    if (openEstBtn) {
      openEstBtn.onclick = () => {
        rhCounterModal.classList.remove('open');
        openRgEstModal(year);
      };
    }

    rhCounterModal.classList.add('open');
  }

  if (btnRhCounterSave) {
    btnRhCounterSave.addEventListener('click', () => {
      if (!activeRhModalCtx) return;
      const rh = ensureRhState();
      const { code, year } = activeRhModalCtx;
      const yStr = String(year);

      if (code === 'CA') {
        const exEl = document.getElementById('rhInCaExtra');
        if (exEl) {
          if (!rh.caExtra) rh.caExtra = {};
          rh.caExtra[yStr] = Math.max(0, Number(exEl.value) || 0);
        }
      } else if (code === 'RG') {
        const rgIn = document.getElementById('rhInRgOfficial');
        if (rgIn) {
          const newAcq = Math.max(0, Number(rgIn.value) || 0);
          rh.rgOfficial[yStr] = newAcq;
          if (!rh.rgAcquiredDates) rh.rgAcquiredDates = {};
          const datesArr = Array.isArray(activeRhModalCtx.draftRgDates) ? [...activeRhModalCtx.draftRgDates] : [];
          const pickedDt = ((document.getElementById('rhInRgAcqDate') || {}).value) || (currentAdminKey || TODAY_KEY);
          while (datesArr.length < newAcq) datesArr.push(pickedDt);
          if (datesArr.length > newAcq) datesArr.length = newAcq;
          rh.rgAcquiredDates[yStr] = datesArr;
        }
      }

      saveState();
      if (currentAdminKey) refreshAdminBalances(currentAdminKey);
        refreshRhSummaryIfOpen();
      rhCounterModal.classList.remove('open');
      showToast('Compteur enregistré');
    });
  }

  // ----- MODALE ESTIMATION ~RG (RR / RX / RA / POT RG + REPÈRE DATÉ) -----
  const rgEstModal = document.getElementById('rgEstModal');
  const rgEstModalTitle = document.getElementById('rgEstModalTitle');
  const rgEstModalBody = document.getElementById('rgEstModalBody');
  const btnRgEstSave = document.getElementById('btnRgEstSave');
  const btnRgEstReset = document.getElementById('btnRgEstReset');
  let activeRgEstYear = Number(TODAY_KEY.slice(0, 4));

  function openRgEstModal(year) {
    activeRgEstYear = year || Number(TODAY_KEY.slice(0, 4));
    const est = computeRgEstimate(activeRgEstYear);
    const rh = ensureRhState();
    const cfg = rh.rgEst;

    if (rgEstModalTitle) rgEstModalTitle.textContent = `~RG — État RG ${activeRgEstYear}`;

    const pct = (val, max) => Math.min(100, Math.round((val / Math.max(1, max)) * 100));
    const refLabel = est.refDate
      ? `Recalé sur État RG au <strong>${formatDateShortFR(est.refDate)}</strong> • +${est.scannedDays} j travaillés jusqu'au ${formatDateShortFR(est.scanEndKey)}`
      : `Calcul depuis le <strong>01/01/${activeRgEstYear}</strong>${est.carryPotFromPrev > 0 ? ` (+${formatMinsHHMM(est.carryPotFromPrev)} reliquat HRG ${activeRgEstYear - 1})` : ''} • ${est.scannedDays} j travaillés jusqu'au ${formatDateShortFR(est.scanEndKey)}`;

    const midOver = est.nightMidReached;
    const perOver = est.nightPerReached;

    // Dans les champs du recalage manuel, afficher les valeurs repères enregistrées (évite de recompter les jours suivants)
    const hasRef = !!est.refDate;
    const inRrVal = hasRef ? (Number(cfg.rrMin) || 0) : est.rr;
    const inRaVal = hasRef ? (Number(cfg.raMin) || 0) : est.ra;
    const inPotVal = hasRef ? (Number(cfg.rgMin) || 0) : est.pot;
    const inDaysVal = hasRef ? (Number(cfg.rgDays) || 0) : est.triggeredDays;
    const inNightMidVal = hasRef ? (Number(cfg.nightMidMin) || 0) : est.nightMid;
    const inNightPerVal = hasRef ? (Number(cfg.nightPerMin) || 0) : est.nightPer;

    rgEstModalBody.innerHTML = `
      <div class="rh-stat-hero">
        <div class="rh-stat-big">~${est.triggeredDays} RG déclenché${est.triggeredDays > 1 ? 's' : ''}</div>
        <div class="rh-stat-sub">Compteur HRG : <strong>${formatMinsHHMM(est.pot)} / ${formatMinsHHMM(est.rgUnit)}</strong>${est.casC ? ' • Cas C (+50 ans) actif' : ''}</div>
        <div class="rh-stat-sub" style="font-size:11.5px; margin-top:2px;">${refLabel}</div>
      </div>

      <div class="rh-section-card">
        <div class="rg-prog-row">
          <div class="rg-prog-head">
            <span>RR — Radio (+11 min/j)</span>
            <span>${formatMinsHHMM(est.rr)} / ${formatMinsHHMM(est.rrSeuil)}${est.rr >= est.rrSeuil ? ' ✓' : ''}</span>
          </div>
          <div class="rg-prog-track"><div class="rg-prog-fill ${est.rr >= est.rrSeuil ? 'is-over' : ''}" style="width:${pct(est.rr, est.rrSeuil)}%"></div></div>
        </div>

        <div class="rg-prog-row">
          <div class="rg-prog-head">
            <span>RA — Découché (RHR &gt; 30h à 50 %)</span>
            <span>${formatMinsHHMM(est.ra)} / ${formatMinsHHMM(est.raSeuil)}${est.ra >= est.raSeuil ? ' ✓' : ''}</span>
          </div>
          <div class="rg-prog-track"><div class="rg-prog-fill ${est.ra >= est.raSeuil ? 'is-over' : ''}" style="width:${pct(est.ra, est.raSeuil)}%"></div></div>
        </div>

        <div class="rg-prog-row">
          <div class="rg-prog-head">
            <span>Nuit — Milieu de nuit (00h30–04h30)</span>
            <span>${formatMinsHHMM(est.nightMid)} / 156h00${midOver ? ' ✓' : ''}</span>
          </div>
          <div class="rg-prog-track"><div class="rg-prog-fill ${midOver ? 'is-over' : ''}" style="width:${est.nightMidManual ? 100 : pct(est.nightMid, est.nightMidSeuil)}%"></div></div>
        </div>

        <div class="rg-prog-row">
          <div class="rg-prog-head">
            <span>Nuit — Période de nuit (21h00–06h00)</span>
            <span>${formatMinsHHMM(est.nightPer)} / 300h00${perOver ? ' ✓' : ''}</span>
          </div>
          <div class="rg-prog-track"><div class="rg-prog-fill ${perOver ? 'is-over' : ''}" style="width:${est.nightPerManual ? 100 : pct(est.nightPer, est.nightPerSeuil)}%"></div></div>
        </div>

        <div class="rg-prog-row">
          <div class="rg-prog-head">
            <span>HRG — Compteur commun (seuil 7h48)</span>
            <span>${formatMinsHHMM(est.pot)} / ${formatMinsHHMM(est.rgUnit)}</span>
          </div>
          <div class="rg-prog-track"><div class="rg-prog-fill is-pot" style="width:${pct(est.pot, est.rgUnit)}%"></div></div>
        </div>
      </div>

      <div class="rh-section-card">
        <div class="field-label">Recalage manuel (relevé État RG mensuel)</div>
        <div style="font-size:11.5px; color:#64748b;">Formats acceptés : <strong>24 00</strong>, <strong>24h00</strong>, <strong>24:00</strong> (ou <strong>156</strong> pour 156h00).</div>
        <div class="field-group">
          <label class="field-label">Date du relevé État RG</label>
          <input type="date" id="rgInRefDate" value="${cfg.refDate || TODAY_KEY}">
        </div>
        <div class="grid-2">
          <div class="field-group">
            <label class="field-label">RR — Radio (ex: 23 17)</label>
            <input type="text" id="rgInRR" value="${formatMinsHHMM(inRrVal)}">
          </div>
          <div class="field-group">
            <label class="field-label">RA — RHR &gt; 30h (ex: 86 50)</label>
            <input type="text" id="rgInRA" value="${formatMinsHHMM(inRaVal)}">
          </div>
        </div>
        <div class="grid-2">
          <div class="field-group">
            <label class="field-label">HRG en cours (ex: 1 15)</label>
            <input type="text" id="rgInPot" value="${formatMinsHHMM(inPotVal)}">
          </div>
          <div class="field-group">
            <label class="field-label">RG déclenchés (jours)</label>
            <input type="number" id="rgInDays" min="0" max="50" value="${inDaysVal}">
          </div>
        </div>
        <div class="grid-2" id="rgGrpNightRow">
          <div class="field-group" id="rgGrpNightMid">
            <label class="field-label">Milieu de nuit (seuil 156h)</label>
            <input type="text" id="rgInNightMid" value="${formatMinsHHMM(inNightMidVal)}">
          </div>
          <div class="field-group" id="rgGrpNightPer">
            <label class="field-label">Période de nuit (seuil 300h)</label>
            <input type="text" id="rgInNightPer" value="${formatMinsHHMM(inNightPerVal)}">
          </div>
        </div>
        <label class="checkbox-row" style="margin-top:2px;">
          <input type="checkbox" id="rgInNightMidReached" ${est.nightMidManual ? 'checked' : ''}>
          Seuil 156h (milieu de nuit) atteint
        </label>
        <label class="checkbox-row">
          <input type="checkbox" id="rgInNightPerReached" ${est.nightPerManual ? 'checked' : ''}>
          Seuil 300h (période de nuit) atteint
        </label>
        <label class="checkbox-row">
          <input type="checkbox" id="rgInCasC" ${cfg.casC ? 'checked' : ''}>
          Agent de +50 ans — Cas C (+4 min/h en période de nuit)
        </label>
      </div>
    `;

    ['rgInRR', 'rgInRA', 'rgInPot', 'rgInNightMid', 'rgInNightPer'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('blur', () => {
        const res = parseHHMMToMinsStrict(el.value);
        if (res.ok) {
          el.value = formatMinsHHMM(res.mins);
          el.style.borderColor = '';
        } else {
          el.style.borderColor = '#dc2626';
          showToast(`⚠️ ${res.error}`);
        }
      });
      el.addEventListener('input', () => { el.style.borderColor = ''; });
    });

    const chkMidEl = document.getElementById('rgInNightMidReached');
    const chkPerEl = document.getElementById('rgInNightPerReached');
    const grpMidEl = document.getElementById('rgGrpNightMid');
    const grpPerEl = document.getElementById('rgGrpNightPer');
    const grpRowEl = document.getElementById('rgGrpNightRow');
    const syncNightFieldsVis = () => {
      const hideMid = !!(chkMidEl && chkMidEl.checked);
      const hidePer = !!(chkPerEl && chkPerEl.checked);
      if (grpMidEl) grpMidEl.style.display = hideMid ? 'none' : 'flex';
      if (grpPerEl) grpPerEl.style.display = hidePer ? 'none' : 'flex';
      if (grpRowEl) grpRowEl.style.display = (hideMid && hidePer) ? 'none' : 'grid';
    };
    if (chkMidEl) chkMidEl.addEventListener('change', syncNightFieldsVis);
    if (chkPerEl) chkPerEl.addEventListener('change', syncNightFieldsVis);
    syncNightFieldsVis();

    rgEstModal.classList.add('open');
  }

  if (btnRgEstSave) {
    btnRgEstSave.addEventListener('click', () => {
      const midReachedChk = !!(document.getElementById('rgInNightMidReached') && document.getElementById('rgInNightMidReached').checked);
      const perReachedChk = !!(document.getElementById('rgInNightPerReached') && document.getElementById('rgInNightPerReached').checked);
      const durFields = [
        { id: 'rgInRR', key: 'rrMin', label: 'RR — Radio', skip: false },
        { id: 'rgInRA', key: 'raMin', label: 'RA — RHR > 30h', skip: false },
        { id: 'rgInPot', key: 'rgMin', label: 'HRG en cours', skip: false },
        { id: 'rgInNightMid', key: 'nightMidMin', label: 'Milieu de nuit', skip: midReachedChk },
        { id: 'rgInNightPer', key: 'nightPerMin', label: 'Période de nuit', skip: perReachedChk }
      ];
      const parsedVals = {};
      for (let i = 0; i < durFields.length; i++) {
        const f = durFields[i];
        if (f.skip) {
          parsedVals[f.key] = 0;
          continue;
        }
        const el = document.getElementById(f.id);
        const res = parseHHMMToMinsStrict(el ? el.value : '');
        if (!res.ok) {
          if (el) {
            el.style.borderColor = '#dc2626';
            el.focus();
          }
          showToast(`⚠️ ${f.label} : ${res.error}`);
          return;
        }
        if (el) {
          el.value = formatMinsHHMM(res.mins);
          el.style.borderColor = '';
        }
        parsedVals[f.key] = res.mins;
      }

      const rh = ensureRhState();
      const refDate = (document.getElementById('rgInRefDate') || {}).value || TODAY_KEY;
      rh.rgEst.refDate = refDate;
      rh.rgEst.rrMin = parsedVals.rrMin;
      rh.rgEst.raMin = parsedVals.raMin;
      rh.rgEst.rgMin = parsedVals.rgMin;
      rh.rgEst.rgDays = Math.max(0, Number((document.getElementById('rgInDays') || {}).value) || 0);
      rh.rgEst.nightMidMin = parsedVals.nightMidMin;
      rh.rgEst.nightPerMin = parsedVals.nightPerMin;
      rh.rgEst.nightMidReached = !!(document.getElementById('rgInNightMidReached') && document.getElementById('rgInNightMidReached').checked);
      rh.rgEst.nightPerReached = !!(document.getElementById('rgInNightPerReached') && document.getElementById('rgInNightPerReached').checked);
      rh.rgEst.nightThresholdReached = rh.rgEst.nightMidReached || rh.rgEst.nightPerReached;
      rh.rgEst.casC = !!(document.getElementById('rgInCasC') && document.getElementById('rgInCasC').checked);
      saveState();
      if (currentAdminKey) refreshAdminBalances(currentAdminKey);
      refreshRhSummaryIfOpen();
      openRgEstModal(activeRgEstYear);
      showToast(`État RG recalé au ${formatDateShortFR(refDate)}`);
    });
  }

  if (btnRgEstReset) {
    btnRgEstReset.addEventListener('click', () => {
      const rh = ensureRhState();
      rh.rgEst.refDate = '';
      rh.rgEst.rrMin = 0;
      rh.rgEst.rxMin = 0;
      rh.rgEst.raMin = 0;
      rh.rgEst.rgMin = 0;
      rh.rgEst.rgDays = 0;
      rh.rgEst.nightMidMin = 0;
      rh.rgEst.nightPerMin = 0;
      rh.rgEst.nightMidReached = false;
      rh.rgEst.nightPerReached = false;
      rh.rgEst.nightThresholdReached = false;
      saveState();
      if (currentAdminKey) refreshAdminBalances(currentAdminKey);
      refreshRhSummaryIfOpen();
      openRgEstModal(activeRgEstYear);
      showToast('Estimation ~RG réinitialisée au 1er janvier');
    });
  }

  // =========================================================================
  // 16B. V66 — COMPTE ÉPARGNE TEMPS (CET : 2 SOUS-COMPTES, 10 J/AN, +1 ABOND.)
  // =========================================================================
  function ensureCetState() {
    const rh = ensureRhState();
    if (!rh.cet || typeof rh.cet !== 'object') {
      rh.cet = {
        currentBase: 0,
        finalSavedBase: 0,
        finalBonusBase: 0,
        transfers: [],
        yearBonus: {},
        yearSavedManual: {}
      };
    }
    if (!Array.isArray(rh.cet.transfers)) rh.cet.transfers = [];
    if (!rh.cet.yearBonus || typeof rh.cet.yearBonus !== 'object') rh.cet.yearBonus = {};
    if (!rh.cet.yearSavedManual || typeof rh.cet.yearSavedManual !== 'object') rh.cet.yearSavedManual = {};
    return rh.cet;
  }

  function getCetTransferredOutForYear(year, sourceCode) {
    const cet = ensureCetState();
    const yStr = String(year);
    return cet.transfers
      .filter(tr => tr && tr.year === yStr && (!sourceCode || tr.source === sourceCode))
      .reduce((acc, tr) => acc + (Number(tr.days) || 0), 0);
  }

  function computeCetInfo(year) {
    const cet = ensureCetState();
    const yStr = String(year);
    const yearTransfers = cet.transfers.filter(tr => tr && tr.year === yStr);
    const transferDaysInYear = yearTransfers.reduce((acc, tr) => acc + (Number(tr.days) || 0), 0);
    const manualSavedInYear = Math.max(0, Math.min(10, Number(cet.yearSavedManual[yStr]) || 0));
    const savedInYear = manualSavedInYear + transferDaysInYear;
    const caSavedInYear = yearTransfers.filter(tr => tr.source === 'CA').reduce((acc, tr) => acc + (Number(tr.days) || 0), 0);

    let transCurrent = 0;
    let transFinal = 0;
    cet.transfers.forEach(tr => {
      if (!tr) return;
      const d = Number(tr.days) || 0;
      if (tr.target === 'final') transFinal += d;
      else transCurrent += d;
    });

    let bonusCurrent = 0;
    let bonusFinal = 0;
    Object.values(cet.yearBonus).forEach(b => {
      if (!b) return;
      if (b.target === 'final') bonusFinal += 1;
      else bonusCurrent += 1;
    });

    const currentTotal = (Number(cet.currentBase) || 0) + transCurrent + bonusCurrent;
    const posedCetCount = getAllTimeStatusCount('CET');
    const currentBalance = currentTotal - posedCetCount;

    const finalSavedTotal = (Number(cet.finalSavedBase) || 0) + transFinal;
    const finalBonusTotal = (Number(cet.finalBonusBase) || 0) + bonusFinal;

    const curYearBonus = cet.yearBonus[yStr] || null;
    const bonusAlreadyDoneForYear = !!(curYearBonus || manualSavedInYear > 0);

    return {
      year,
      yStr,
      savedInYear,
      manualSavedInYear,
      transferDaysInYear,
      caSavedInYear,
      yearTransfers,
      currentBalance,
      currentTotal,
      posedCetCount,
      finalSavedTotal,
      finalBonusTotal,
      curYearBonus,
      bonusAlreadyDoneForYear
    };
  }

  function getAllTimeStatusCount(code) {
    let cnt = 0;
    if (state.overrides && typeof state.overrides === 'object') {
      Object.values(state.overrides).forEach(ov => {
        const nd = normalizeDayData(ov);
        if (nd && nd.kind === 'STATUS' && nd.code === code) cnt++;
      });
    }
    return cnt;
  }

  const cetModal = document.getElementById('cetModal');
  const cetModalTitle = document.getElementById('cetModalTitle');
  const cetModalBody = document.getElementById('cetModalBody');
  let activeCetYear = Number(TODAY_KEY.slice(0, 4));

  function openCetModal(year) {
    activeCetYear = year || Number(TODAY_KEY.slice(0, 4));
    const info = computeCetInfo(activeCetYear);
    const rfInfo = computeRfInfo(activeCetYear);
    const cet = ensureCetState();

    if (cetModalTitle) cetModalTitle.textContent = `CET (${activeCetYear}) — 2 sous-comptes`;

    const trListHtml = info.yearTransfers.length
      ? info.yearTransfers.map((tr, idx) => {
          const destLbl = tr.target === 'final' ? "Fin d'activité" : 'Courant';
          const srcLbl = tr.rfCode
            ? `${tr.rfCode}${tr.rfName ? ` — ${tr.rfName}` : ''}`
            : tr.source;
          return `<div class="rh-tl-row"><span><strong>+${tr.days} j</strong> (${srcLbl}) → <em>${destLbl}</em></span><button type="button" class="btn btn-danger btn-sm" data-del-cet-tr="${idx}">✕</button></div>`;
        }).join('')
      : `<div style="font-size:12px; color:#64748b;">Aucun transfert enregistré en ${activeCetYear}.</div>`;

    const rfPickerItemsHtml = rfInfo.availableRfOptions.length
      ? rfInfo.availableRfOptions.map((opt, idx) => {
          if (opt.isManual) {
            return `
              <div class="cet-rf-item">
                <span><span class="rh-hol-code">RF</span>Reliquat manuel sans code (reste ${opt.remaining})</span>
                <input type="number" id="cetRfManualDays" min="0" max="${opt.remaining}" value="0" style="width:58px; padding:4px 6px; font-size:12.5px; text-align:center;">
              </div>`;
          }
          let validBadge = '';
          if (opt.status === 'expired') validBadge = `<span class="rh-badge-exp">Expiré</span>`;
          else if (opt.status === 'soon') validBadge = `<span class="rh-badge-warn">⏳ ${opt.daysLeft} j</span>`;
          else validBadge = `<span class="rh-badge-open">${opt.daysLeft} j</span>`;
          return `
            <label class="cet-rf-item">
              <span style="display:flex; align-items:center; gap:6px; min-width:0;">
                <input type="checkbox" class="cet-rf-chk" data-rf-code="${opt.rfCode}" data-rf-name="${escapeAttr(opt.name)}" style="width:16px; height:16px; flex-shrink:0;">
                <span><span class="rh-hol-code">${opt.rfCode}</span><strong>${opt.name}</strong> (${formatDateShortFR(opt.key).slice(0, 5)})</span>
              </span>
              ${validBadge}
            </label>`;
        }).join('')
      : `<div style="font-size:12px; color:#64748b;">Aucun RF disponible à transférer pour ${activeCetYear}.</div>`;

    if (cetModalBody) {
      cetModalBody.innerHTML = [
        '<div class="rh-sub-grid">',
        '  <div class="rh-sub-box">',
        '    <div class="field-label">Courant (plaf. 20 j)</div>',
        `    <div class="rh-sub-val">${info.currentBalance} / 20 j</div>`,
        `    <div style="font-size:11px; color:${info.currentBalance > 20 ? '#dc2626' : '#64748b'}; font-weight:${info.currentBalance > 20 ? '800' : '400'};">${info.currentBalance > 20 ? '⚠️ Plafond 20 j dépassé' : `${info.posedCetCount} CET posé(s)`}</div>`,
        '  </div>',
        '  <div class="rh-sub-box">',
        '    <div class="field-label">Fin d\'activité (plaf. 250 j)</div>',
        `    <div class="rh-sub-val">${info.finalSavedTotal + info.finalBonusTotal} / 250 j</div>`,
        `    <div style="font-size:11px; color:${(info.finalSavedTotal + info.finalBonusTotal) > 250 ? '#dc2626' : '#64748b'}; font-weight:${(info.finalSavedTotal + info.finalBonusTotal) > 250 ? '800' : '400'};">${(info.finalSavedTotal + info.finalBonusTotal) > 250 ? '⚠️ Plafond 250 j dépassé' : `${info.finalSavedTotal} j épargnés + ${info.finalBonusTotal} j abond.`}</div>`,
        '  </div>',
        '</div>',
        '<div class="rh-section-card">',
        `  <div class="field-label">Épargne annuelle ${activeCetYear} : ${info.savedInYear} / 10 j max (hors abond.)</div>`,
        '  <div class="grid-3">',
        '    <div class="field-group"><label class="field-label">Source</label><select id="cetTrSource"><option value="CA">CA (max 8 j/an)</option><option value="RG">RG</option><option value="RF">RF</option><option value="Médaille">Médaille</option></select></div>',
        '    <div class="field-group" id="cetTrDaysGroup"><label class="field-label">Jours</label><input type="number" id="cetTrDays" min="1" max="10" value="1"></div>',
        '    <div class="field-group"><label class="field-label">Sous-compte</label><select id="cetTrTarget"><option value="current">Courant</option><option value="final">Fin d\'activité</option></select></div>',
        '  </div>',
        '  <div id="cetRfPickerBox" style="display:none; flex-direction:column; gap:6px;">',
        '    <div class="field-label">Choisir le(s) RF à transférer vers le CET</div>',
        `    <div class="cet-rf-list">${rfPickerItemsHtml}</div>`,
        '  </div>',
        '  <button type="button" class="btn btn-primary btn-sm" id="btnCetAddTransfer">+ Transférer vers le CET</button>',
        `  <div class="rh-timeline-list">${trListHtml}</div>`,
        '</div>',
        '<button type="button" class="rh-init-link-btn" id="btnCetGoDepart">⚙️ Soldes de départ CET dans Paramètres → Débuter</button>'
      ].join('');

      const srcSel = document.getElementById('cetTrSource');
      const daysGrp = document.getElementById('cetTrDaysGroup');
      const rfPickerBox = document.getElementById('cetRfPickerBox');
      if (srcSel && daysGrp && rfPickerBox) {
        const syncSrcUI = () => {
          const isRf = srcSel.value === 'RF';
          rfPickerBox.style.display = isRf ? 'flex' : 'none';
          daysGrp.style.display = isRf ? 'none' : 'flex';
        };
        srcSel.onchange = syncSrcUI;
        syncSrcUI();
      }

      const goDepBtn = document.getElementById('btnCetGoDepart');
      if (goDepBtn) {
        goDepBtn.onclick = () => {
          const yrSel = document.getElementById('initRhYear');
          if (yrSel) yrSel.value = String(activeCetYear);
          openSettingsOnTab('tabAncrages');
        };
      }

      const addTrBtn = document.getElementById('btnCetAddTransfer');
      if (addTrBtn) {
        addTrBtn.onclick = () => {
          const src = (document.getElementById('cetTrSource') || {}).value || 'CA';
          const target = (document.getElementById('cetTrTarget') || {}).value || 'current';
          const curInfo = computeCetInfo(activeCetYear);

          let days = 0;
          const selectedSpecificRfs = [];
          let manualRfDays = 0;

          if (src === 'RF') {
            cetModalBody.querySelectorAll('.cet-rf-chk:checked').forEach(chk => {
              selectedSpecificRfs.push({
                rfCode: chk.dataset.rfCode || '',
                rfName: chk.dataset.rfName || ''
              });
            });
            const manEl = document.getElementById('cetRfManualDays');
            manualRfDays = manEl ? Math.max(0, Math.round(Number(manEl.value) || 0)) : 0;
            const curRfInf = computeRfInfo(activeCetYear);
            if (manualRfDays > curRfInf.manualPoolRemaining) {
              showToast(`Reliquat manuel RF insuffisant (reste ${curRfInf.manualPoolRemaining} j)`);
              return;
            }
            days = selectedSpecificRfs.length + manualRfDays;
            if (days <= 0) {
              showToast('Sélectionne au moins un RF à transférer');
              return;
            }
          } else {
            days = Math.max(1, Number((document.getElementById('cetTrDays') || {}).value) || 0);
          }

          if (curInfo.savedInYear + days > 10) {
            showToast(`Plafond annuel CET dépassé (${curInfo.savedInYear + days}/10 j max)`);
            return;
          }
          if (src === 'CA' && curInfo.caSavedInYear + days > 8) {
            showToast(`Plafond CA vers CET dépassé (${curInfo.caSavedInYear + days}/8 j max/an)`);
            return;
          }
          if (src === 'CA') {
            const caInf = computeCarryCounterInfo('CA', activeCetYear);
            if (days > caInf.remaining) {
              showToast(`Solde CA insuffisant (reste ${caInf.remaining} j)`);
              return;
            }
          } else if (src === 'RG') {
            const rgInf = computeRgOfficialInfo(activeCetYear);
            if (days > rgInf.remaining) {
              showToast(`Solde RG insuffisant (reste ${rgInf.remaining} j)`);
              return;
            }
          } else if (src === 'RF') {
            const rfInf2 = computeRfInfo(activeCetYear);
            if (days > rfInf2.remaining) {
              showToast(`Solde RF insuffisant (reste ${rfInf2.remaining} j)`);
              return;
            }
          }

          const shouldCreditBonus = !curInfo.bonusAlreadyDoneForYear;
          const addedBonusDays = shouldCreditBonus ? 1 : 0;
          if (target === 'current') {
            const nextCurBal = curInfo.currentBalance + days + addedBonusDays;
            if (nextCurBal > 20) {
              showToast(`Plafond sous-compte Courant atteint (20 j max : ${curInfo.currentBalance} j actuellement)`);
              return;
            }
          } else {
            const nextFinTotal = curInfo.finalSavedTotal + curInfo.finalBonusTotal + days + addedBonusDays;
            if (nextFinTotal > 250) {
              showToast(`Plafond Fin d'activité atteint (250 j max : ${curInfo.finalSavedTotal + curInfo.finalBonusTotal} j actuellement)`);
              return;
            }
          }

          if (src === 'RF') {
            selectedSpecificRfs.forEach(item => {
              cet.transfers.push({
                year: activeCetYear.toString(),
                source: 'RF',
                days: 1,
                target,
                date: TODAY_KEY,
                rfCode: item.rfCode,
                rfName: item.rfName
              });
            });
            if (manualRfDays > 0) {
              cet.transfers.push({
                year: activeCetYear.toString(),
                source: 'RF',
                days: manualRfDays,
                target,
                date: TODAY_KEY
              });
            }
          } else {
            cet.transfers.push({ year: activeCetYear.toString(), source: src, days, target, date: TODAY_KEY });
          }

          if (shouldCreditBonus) {
            cet.yearBonus[activeCetYear.toString()] = { target, days: 1 };
          }
          saveState();
          if (currentAdminKey) refreshAdminBalances(currentAdminKey);
        refreshRhSummaryIfOpen();
          openCetModal(activeCetYear);
          const destName = target === 'final' ? "Fin d'activité" : 'Courant';
          const srcSummary = (src === 'RF' && selectedSpecificRfs.length)
            ? selectedSpecificRfs.map(x => x.rfCode).join(', ') + (manualRfDays ? ` + ${manualRfDays} RF` : '')
            : src;
          showToast(shouldCreditBonus
            ? `+${days} j (${srcSummary}) + 1 j abondement placés en ${destName}`
            : `+${days} j (${srcSummary}) transférés vers le CET`);
        };
      }

      cetModalBody.querySelectorAll('[data-del-cet-tr]').forEach(btn => {
        btn.onclick = () => {
          const localIdx = Number(btn.dataset.delCetTr);
          const targetObj = info.yearTransfers[localIdx];
          if (!targetObj) return;
          const globalIdx = cet.transfers.indexOf(targetObj);
          if (globalIdx >= 0) {
            cet.transfers.splice(globalIdx, 1);
            const remainingForYear = cet.transfers.filter(tr => tr && tr.year === activeCetYear.toString()).reduce((a, b) => a + (Number(b.days) || 0), 0);
            const manualForYear = Number(cet.yearSavedManual[activeCetYear.toString()]) || 0;
            if (remainingForYear === 0 && manualForYear === 0 && cet.yearBonus[activeCetYear.toString()]) {
              delete cet.yearBonus[activeCetYear.toString()];
            }
            saveState();
            if (currentAdminKey) refreshAdminBalances(currentAdminKey);
        refreshRhSummaryIfOpen();
            openCetModal(activeCetYear);
            showToast('Transfert annulé');
          }
        };
      });
    }

    if (cetModal) cetModal.classList.add('open');
  }

  // ----- SECTION INITIALISATION DES COMPTEURS DANS L'ONGLET DÉBUTER -----
  function populateInitRfAddSelect(year, alsaceMoselle) {
    const sel = document.getElementById('initRfAddSelect');
    if (!sel) return;
    sel.innerHTML = '';
    const optGen = document.createElement('option');
    optGen.value = '';
    optGen.textContent = 'RF (sans code — pas de date limite)';
    sel.appendChild(optGen);

    const hols = getEligibleFrenchHolidays(year, !!alsaceMoselle);
    hols.forEach(h => {
      const o = document.createElement('option');
      o.value = h.code;
      o.textContent = `${holidayCodeToRfCode(h.code)} — ${h.name} (${formatDateShortFR(h.key).slice(0, 5)})`;
      sel.appendChild(o);
    });
  }

  function renderInitRfItemsList(year) {
    const box = document.getElementById('initRfItemsList');
    if (!box) return;
    const rh = ensureRhState();
    const yStr = String(year);
    const list = (rh.initRfItems && Array.isArray(rh.initRfItems[yStr])) ? rh.initRfItems[yStr] : [];
    box.innerHTML = '';
    if (!list.length) {
      box.innerHTML = '<div style="font-size:11.5px; color:#64748b;">Aucun RF restant ajouté.</div>';
      return;
    }
    list.forEach((it, idx) => {
      const row = document.createElement('div');
      row.className = 'rh-tl-row';
      let leftHtml = '';
      if (it.code) {
        const dl = it.holidayDateKey ? addMonthsToDateKey(it.holidayDateKey, 3) : '';
        const dlTxt = dl ? ` • avant ${formatDateShortFR(dl).slice(0, 5)}` : '';
        leftHtml = `<span><span class="rh-hol-code">${it.rfCode || holidayCodeToRfCode(it.code)}</span><strong>${it.name || it.code}</strong>${dlTxt}</span>`;
      } else {
        leftHtml = `<span><span class="rh-hol-code">RF</span>Sans code (pas de date limite)</span>`;
      }
      row.innerHTML = leftHtml;
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger btn-sm';
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', () => {
        rh.initRfItems[yStr].splice(idx, 1);
        saveState();
        renderInitRfItemsList(year);
        if (currentAdminKey) refreshAdminBalances(currentAdminKey);
        refreshRhSummaryIfOpen();
        rerenderVisibleMonths();
      });
      row.appendChild(delBtn);
      box.appendChild(row);
    });
  }

  function updateCarryInitLivePreview(type, year) {
    const inp = document.getElementById(type === 'RM' ? 'initRmRem' : 'initCaRem');
    const prevEl = document.getElementById(type === 'RM' ? 'initRmPreview' : 'initCaPreview');
    if (!inp || !prevEl) return;
    const rh = ensureRhState();
    const yStr = String(year);
    const baseOnly = type === 'RM' ? 10 : 28;
    const extra = type === 'CA' ? (Number((rh.caExtra && rh.caExtra[yStr]) || 0) || 0) : 0;
    const baseQuota = baseOnly + extra;
    const raw = (inp.value || '').trim();

    if (raw === '') {
      let autoCarry = 0;
      if (hasAnyActivityInYear(year - 1)) {
        const prev = computeCarryCounterInfo(type, year - 1, 1);
        autoCarry = Math.max(0, prev.remaining);
      }
      if (autoCarry > 0) {
        const seq = [];
        for (let k = autoCarry; k >= 1 && seq.length < 2; k--) seq.push(`${type}-${k}`);
        if (autoCarry > 2) seq.push('…', `${type}-1`);
        prevEl.innerHTML = `Calcul auto : <strong>${autoCarry} j de report</strong> → prochains : <strong>${seq.join(', ')}</strong>, puis <strong>${type}1</strong>`;
      } else {
        prevEl.innerHTML = `Calcul auto : aucun report → prochains : <strong>${type}1, ${type}2, ${type}3</strong>`;
      }
      return;
    }

    const n = Math.max(0, Math.round(Number(raw) || 0));
    if (n === 0) {
      prevEl.innerHTML = `<strong>Compteur à 0</strong> (tous les ${type} de l'année déjà pris)`;
      return;
    }
    if (n > baseQuota) {
      const carry = n - baseQuota;
      const seq = [];
      for (let k = carry; k >= 1 && seq.length < 3; k--) seq.push(`${type}-${k}`);
      if (carry > 3) seq.push('…', `${type}-1`);
      prevEl.innerHTML = `<strong>${carry} jour${carry > 1 ? 's' : ''} de report</strong> → prochains : <strong>${seq.join(', ')}</strong>, puis <strong>${type}1</strong>`;
      return;
    }
    const taken = baseQuota - n;
    const startNum = taken + 1;
    const seq = [];
    for (let i = 0; i < Math.min(3, n); i++) seq.push(`${type}${startNum + i}`);
    if (taken === 0) {
      prevEl.innerHTML = `Aucun report → prochains : <strong>${seq.join(', ')}</strong>`;
    } else {
      prevEl.innerHTML = `<strong>${taken} déjà pris</strong> → prochains : <strong>${seq.join(', ')}</strong>`;
    }
  }

  function renderRhInitSection() {
    const yrSel = document.getElementById('initRhYear');
    if (!yrSel) return;
    const curY = Number(TODAY_KEY.slice(0, 4));
    if (!yrSel.options.length) {
      for (let y = curY - 1; y <= curY + 2; y++) {
        const o = document.createElement('option');
        o.value = String(y);
        o.textContent = String(y);
        if (y === curY) o.selected = true;
        yrSel.appendChild(o);
      }
    }
    const year = Number(yrSel.value) || curY;
    const yStr = String(year);
    const rh = ensureRhState();

    const startDtEl = document.getElementById('initRhStartDate');
    if (startDtEl) startDtEl.value = rh.startDate || '';

    const chkAls = document.getElementById('initChkAlsace');
    if (chkAls) chkAls.checked = !!rh.alsaceMoselle;

    populateInitRfAddSelect(year, !!rh.alsaceMoselle);
    renderInitRfItemsList(year);

    const rpAnc = rh.rpAnchors[yStr] || null;
    const rpDateEl = document.getElementById('initRpDate');
    const rpNumEl = document.getElementById('initRpNum');
    const rpClrEl = document.getElementById('initRpClear');
    if (rpDateEl) rpDateEl.value = (rpAnc && rpAnc.dateKey) || '';
    if (rpNumEl) rpNumEl.value = (rpAnc && rpAnc.num) ? String(rpAnc.num) : '';
    if (rpClrEl) rpClrEl.style.display = rpAnc ? 'inline-flex' : 'none';

    const rmInfo = computeCarryCounterInfo('RM', year);
    const rmRemEl = document.getElementById('initRmRem');
    if (rmRemEl) {
      rmRemEl.value = (rh.rmInitRem && rh.rmInitRem[yStr] !== undefined && rh.rmInitRem[yStr] !== null && rh.rmInitRem[yStr] !== '')
        ? String(rh.rmInitRem[yStr])
        : '';
      rmRemEl.placeholder = `Auto (${rmInfo.baseQuota + rmInfo.carryFromPrev})`;
    }
    updateCarryInitLivePreview('RM', year);

    const caInfo = computeCarryCounterInfo('CA', year);
    const caTitleEl = document.getElementById('initCaTitleLbl');
    if (caTitleEl) {
      caTitleEl.textContent = caInfo.extraDays > 0
        ? `CA — Congés annuels (${caInfo.baseQuota} j/an dont +${caInfo.extraDays} exc.)`
        : 'CA — Congés annuels (28 j/an)';
    }
    const caRemEl = document.getElementById('initCaRem');
    if (caRemEl) {
      caRemEl.value = (rh.caInitRem && rh.caInitRem[yStr] !== undefined && rh.caInitRem[yStr] !== null && rh.caInitRem[yStr] !== '')
        ? String(rh.caInitRem[yStr])
        : '';
      caRemEl.placeholder = `Auto (${caInfo.baseQuota + caInfo.carryFromPrev})`;
    }
    updateCarryInitLivePreview('CA', year);

    const ahInfo = computeAhInfo(year);
    const jfcInfo = computeJfcInfo(year);
    const chkAh = document.getElementById('initAhTaken');
    const chkJ1 = document.getElementById('initJfc1Taken');
    const chkJ2 = document.getElementById('initJfc2Taken');
    const hintAh = document.getElementById('initAhCalHint');
    const hintJ1 = document.getElementById('initJfc1CalHint');
    const hintJ2 = document.getElementById('initJfc2CalHint');
    if (chkAh) chkAh.checked = !!ahInfo.takenManual;
    if (chkJ1) chkJ1.checked = !!jfcInfo.jfc1Manual;
    if (chkJ2) chkJ2.checked = !!jfcInfo.jfc2Manual;
    if (hintAh) hintAh.textContent = ahInfo.calDate ? `(Posé le ${formatDateShortFR(ahInfo.calDate).slice(0, 5)})` : '';
    if (hintJ1) hintJ1.textContent = jfcInfo.jfc1CalDate ? `(Posé le ${formatDateShortFR(jfcInfo.jfc1CalDate).slice(0, 5)})` : '';
    if (hintJ2) hintJ2.textContent = jfcInfo.jfc2CalDate ? `(Posé le ${formatDateShortFR(jfcInfo.jfc2CalDate).slice(0, 5)})` : '';

    const cetInfo = computeCetInfo(year);
    const cetCurEl = document.getElementById('initCetCur');
    const cetFinEl = document.getElementById('initCetFin');
    const cetChkEl = document.getElementById('initCetChkBonus');
    const cetChkLbl = document.getElementById('initCetChkBonusLbl');
    const cetDaysGrp = document.getElementById('initCetSavedDaysGroup');
    const cetDaysLbl = document.getElementById('initCetSavedDaysLbl');
    const cetDaysEl = document.getElementById('initCetSavedDays');
    if (cetCurEl) cetCurEl.value = String(cetInfo.currentBalance);
    if (cetFinEl) cetFinEl.value = String(cetInfo.finalSavedTotal + cetInfo.finalBonusTotal);
    const hasManualBonus = !!(cetInfo.manualSavedInYear > 0 || cetInfo.curYearBonus);
    if (cetChkEl) cetChkEl.checked = hasManualBonus;
    if (cetChkLbl) cetChkLbl.textContent = `Abondement (${year}) déjà reçu avant l'appli`;
    if (cetDaysLbl) cetDaysLbl.textContent = `Jours déjà épargnés avant l'appli en ${year} (1 à 10, hors abond.)`;
    if (cetDaysEl) cetDaysEl.value = String(cetInfo.manualSavedInYear > 0 ? cetInfo.manualSavedInYear : 1);
    if (cetDaysGrp) cetDaysGrp.style.display = hasManualBonus ? 'flex' : 'none';
  }

  (function bindRhInitSection() {
    const yrSel = document.getElementById('initRhYear');
    if (yrSel) yrSel.addEventListener('change', renderRhInitSection);

    const chkAls = document.getElementById('initChkAlsace');
    if (chkAls) {
      chkAls.addEventListener('change', () => {
        const year = Number((document.getElementById('initRhYear') || {}).value) || Number(TODAY_KEY.slice(0, 4));
        populateInitRfAddSelect(year, !!chkAls.checked);
      });
    }

    const btnRfAdd = document.getElementById('btnInitRfAdd');
    if (btnRfAdd) {
      btnRfAdd.addEventListener('click', () => {
        const year = Number((document.getElementById('initRhYear') || {}).value) || Number(TODAY_KEY.slice(0, 4));
        const yStr = String(year);
        const rh = ensureRhState();
        if (!rh.initRfItems || typeof rh.initRfItems !== 'object') rh.initRfItems = {};
        if (!Array.isArray(rh.initRfItems[yStr])) rh.initRfItems[yStr] = [];

        const sel = document.getElementById('initRfAddSelect');
        const hCode = sel ? String(sel.value || '').trim().toUpperCase() : '';
        if (hCode) {
          if (rh.initRfItems[yStr].some(x => x && x.code === hCode)) {
            showToast(`${holidayCodeToRfCode(hCode)} est déjà dans la liste`);
            return;
          }
          const startDt = ((document.getElementById('initRhStartDate') || {}).value || '').trim() || rh.startDate || TODAY_KEY;
          const matchCur = getEligibleFrenchHolidays(year, true).find(x => x.code === hCode);
          const matchPrev = getEligibleFrenchHolidays(year - 1, true).find(x => x.code === hCode);
          let chosen = matchCur;
          if (matchCur && matchCur.key > startDt && matchPrev) {
            chosen = matchPrev;
          }
          rh.initRfItems[yStr].push({
            id: 'rfinit_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            code: hCode,
            rfCode: holidayCodeToRfCode(hCode),
            name: chosen ? chosen.name : hCode,
            holidayDateKey: chosen ? chosen.key : `${year}-01-01`
          });
        } else {
          rh.initRfItems[yStr].push({
            id: 'rfinit_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            code: '',
            rfCode: 'RF',
            name: 'Sans code',
            holidayDateKey: ''
          });
        }
        saveState();
        renderInitRfItemsList(year);
        if (currentAdminKey) refreshAdminBalances(currentAdminKey);
        refreshRhSummaryIfOpen();
        rerenderVisibleMonths();
      });
    }

    const cetChkEl = document.getElementById('initCetChkBonus');
    const cetDaysGrp = document.getElementById('initCetSavedDaysGroup');
    if (cetChkEl && cetDaysGrp) {
      cetChkEl.addEventListener('change', () => {
        cetDaysGrp.style.display = cetChkEl.checked ? 'flex' : 'none';
      });
    }

    const bindClearAnchor = (btnId, propName, lbl) => {
      const b = document.getElementById(btnId);
      if (!b) return;
      b.addEventListener('click', () => {
        const year = Number((document.getElementById('initRhYear') || {}).value) || Number(TODAY_KEY.slice(0, 4));
        const rh = ensureRhState();
        delete rh[propName][String(year)];
        saveState();
        renderRhInitSection();
        if (currentAdminKey) refreshAdminBalances(currentAdminKey);
        refreshRhSummaryIfOpen();
        rerenderVisibleMonths();
        showToast(`Recalage ${lbl} supprimé`);
      });
    };
    bindClearAnchor('initRpClear', 'rpAnchors', 'RP');

    const rmRemInp = document.getElementById('initRmRem');
    if (rmRemInp) {
      rmRemInp.addEventListener('input', () => {
        const y = Number((document.getElementById('initRhYear') || {}).value) || Number(TODAY_KEY.slice(0, 4));
        updateCarryInitLivePreview('RM', y);
      });
    }
    const caRemInp = document.getElementById('initCaRem');
    if (caRemInp) {
      caRemInp.addEventListener('input', () => {
        const y = Number((document.getElementById('initRhYear') || {}).value) || Number(TODAY_KEY.slice(0, 4));
        updateCarryInitLivePreview('CA', y);
      });
    }

    const saveBtn = document.getElementById('btnSaveRhInit');
    if (saveBtn) {
      saveBtn.addEventListener('click', () => {
        const year = Number((document.getElementById('initRhYear') || {}).value) || Number(TODAY_KEY.slice(0, 4));
        const yStr = String(year);
        const rh = ensureRhState();
        const cet = ensureCetState();

        const curVal = Number((document.getElementById('initCetCur') || {}).value) || 0;
        const finTotVal = Number((document.getElementById('initCetFin') || {}).value) || 0;
        if (curVal > 20) {
          showToast('Le sous-compte Courant est plafonné à 20 jours max');
          return;
        }
        if (finTotVal > 250) {
          showToast("Le sous-compte Fin d'activité est plafonné à 250 jours max");
          return;
        }

        const cetChk = !!(document.getElementById('initCetChkBonus') || {}).checked;
        if (cetChk) {
          const savedDaysVal = Number((document.getElementById('initCetSavedDays') || {}).value);
          if (!Number.isFinite(savedDaysVal) || savedDaysVal < 1 || savedDaysVal > 10) {
            showToast('CET : indique un nombre de jours déjà épargnés entre 1 et 10');
            return;
          }
          cet.yearSavedManual[yStr] = Math.round(savedDaysVal);
        } else {
          delete cet.yearSavedManual[yStr];
          delete cet.yearBonus[yStr];
        }

        rh.initialized = true;
        const startDtEl = document.getElementById('initRhStartDate');
        if (startDtEl) rh.startDate = (startDtEl.value || '').trim();

        const chkAlsEl = document.getElementById('initChkAlsace');
        if (chkAlsEl) rh.alsaceMoselle = !!chkAlsEl.checked;

        const rpDt = ((document.getElementById('initRpDate') || {}).value || '').trim();
        const rpNum = Number((document.getElementById('initRpNum') || {}).value);
        if (rpDt && rpNum >= 1) rh.rpAnchors[yStr] = { dateKey: rpDt, num: Math.round(rpNum) };

        if (!rh.rmInitRem || typeof rh.rmInitRem !== 'object') rh.rmInitRem = {};
        if (!rh.caInitRem || typeof rh.caInitRem !== 'object') rh.caInitRem = {};

        const rmRemRaw = ((document.getElementById('initRmRem') || {}).value || '').trim();
        if (rmRemRaw !== '') {
          rh.rmInitRem[yStr] = Math.max(0, Math.round(Number(rmRemRaw) || 0));
        } else {
          delete rh.rmInitRem[yStr];
        }
        delete rh.rmCarry[yStr];
        delete rh.rmAnchors[yStr];

        const caRemRaw = ((document.getElementById('initCaRem') || {}).value || '').trim();
        if (caRemRaw !== '') {
          rh.caInitRem[yStr] = Math.max(0, Math.round(Number(caRemRaw) || 0));
        } else {
          delete rh.caInitRem[yStr];
        }
        delete rh.caCarry[yStr];
        delete rh.caAnchors[yStr];
        delete rh.rfAdjust[yStr];
        delete rh.rfAnchors[yStr];

        if (!rh.ahTaken || typeof rh.ahTaken !== 'object') rh.ahTaken = {};
        if (!rh.jfc1Taken || typeof rh.jfc1Taken !== 'object') rh.jfc1Taken = {};
        if (!rh.jfc2Taken || typeof rh.jfc2Taken !== 'object') rh.jfc2Taken = {};
        rh.ahTaken[yStr] = !!(document.getElementById('initAhTaken') || {}).checked;
        rh.jfc1Taken[yStr] = !!(document.getElementById('initJfc1Taken') || {}).checked;
        rh.jfc2Taken[yStr] = !!(document.getElementById('initJfc2Taken') || {}).checked;
        delete rh.ahAdjust[yStr];
        delete rh.jfcAdjust[yStr];

        let transCur = 0, transFin = 0;
        cet.transfers.forEach(tr => {
          if (!tr) return;
          const d = Number(tr.days) || 0;
          if (tr.target === 'final') transFin += d;
          else transCur += d;
        });
        let bonCur = 0, bonFin = 0;
        Object.values(cet.yearBonus).forEach(b => {
          if (!b) return;
          if (b.target === 'final') bonFin += 1;
          else bonCur += 1;
        });
        const posedCount = getAllTimeStatusCount('CET');
        cet.currentBase = curVal + posedCount - transCur - bonCur;
        cet.finalBonusBase = 0;
        cet.finalSavedBase = finTotVal - transFin - bonFin;

        saveState();
        renderRhInitSection();
        if (currentAdminKey) refreshAdminBalances(currentAdminKey);
        refreshRhSummaryIfOpen();
        rerenderVisibleMonths();
        showToast(`Initialisation ${year} enregistrée`);
      });
    }
  })();

  (function bindCetAdminTile() {
    const poseBtn = document.getElementById('btnAdminCetPose');
    const balBtn = null;
    if (poseBtn) {
      poseBtn.addEventListener('click', () => {
        if (Date.now() < adminModalLockUntil) return;
        if (!currentAdminKey) return;
        applyStatusToAdminDay(currentAdminKey, 'CET');
      });
    }
    if (balBtn) {
      balBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (Date.now() < adminModalLockUntil) return;
        const year = currentAdminKey ? Number(currentAdminKey.slice(0, 4)) : Number(TODAY_KEY.slice(0, 4));
        openCetModal(year);
      });
    }
  })();

  // =========================================================================
  // 17. V65 — MOTEUR D'ALERTES RH0077 + ABSENCE RHR > 30h (RA) + COUPURE K
  // =========================================================================
  function getRhAlertsConfig() {
    const rh = ensureRhState();
    if (!rh.alerts || typeof rh.alerts !== 'object') {
      rh.alerts = makeDefaultRhState().alerts;
    }
    return rh.alerts;
  }

  function getTourIntervalMetrics(tour, dayOffset) {
    if (!tour) return null;
    const psM = timeToMinutes(tour.psTime);
    const fsM = timeToMinutes(tour.fsTime);
    if (psM === null || fsM === null) return null;
    const isOver = !!(tour.overnight || fsM < psM);
    const endRel = isOver ? (fsM + 1440) : fsM;
    const durMins = Math.max(0, endRel - psM);
    const hasNight = computeNightOverlapMins(psM, endRel) > 0;

    const kSteps = [];
    let kDeductMins = 0;
    (Array.isArray(tour.steps) ? tour.steps : []).forEach(st => {
      if (!st || st.type !== 'K') return;
      const ks = timeToMinutes(st.depTime);
      const ke = timeToMinutes(st.arrTime);
      if (ks === null || ke === null) return;
      let ksRel = ks;
      if (ksRel < psM - 60) ksRel += 1440;
      let keRel = ke;
      if (keRel < ksRel) keRel += 1440;
      const kDur = Math.max(0, keRel - ksRel);
      kSteps.push({
        place: (st.place || '').trim().toUpperCase(),
        ks, ke, ksRel, keRel, kDur
      });
      if (kDur >= 60) kDeductMins += kDur;
    });

    const effMins = Math.max(0, durMins - kDeductMins);
    const off = Number(dayOffset) || 0;
    return {
      tour,
      psM,
      fsM,
      isOver,
      endRel,
      startAbs: off * 1440 + psM,
      endAbs: off * 1440 + endRel,
      durMins,
      effMins,
      hasNight,
      kSteps,
      kDeductMins,
      psPlace: String(tour.psPlace || '').trim().toUpperCase(),
      fsPlace: String(tour.fsPlace || '').trim().toUpperCase()
    };
  }

  function findMatchingOutboundRhr(retDateObj, retSlotIdx, retTour) {
    if (!retTour || !isRHRPlace(retTour.psPlace)) return null;
    const targetPlace = String(retTour.psPlace || '').trim().toUpperCase();

    // 1) Même jour, tournée précédente
    if (retSlotIdx > 0) {
      const d0 = getDayData(retDateObj);
      if (d0 && d0.kind === 'TOURS' && Array.isArray(d0.tours)) {
        for (let i = retSlotIdx - 1; i >= 0; i--) {
          const cand = d0.tours[i];
          if (cand && String(cand.fsPlace || '').trim().toUpperCase() === targetPlace) {
            return { dayOffset: 0, dateObj: retDateObj, tour: cand };
          }
        }
      }
    }

    // 2) J-1 ou J-2 (si J-1 est vide)
    for (let off = -1; off >= -2; off--) {
      const dt = addDays(retDateObj, off);
      const d = getDayData(dt);
      if (d && d.kind === 'TOURS' && Array.isArray(d.tours) && d.tours.length) {
        for (let i = d.tours.length - 1; i >= 0; i--) {
          const cand = d.tours[i];
          if (cand && String(cand.fsPlace || '').trim().toUpperCase() === targetPlace) {
            return { dayOffset: off, dateObj: dt, tour: cand };
          }
        }
        break;
      } else if (d && d.kind === 'STATUS') {
        break;
      }
    }
    return null;
  }

  function computeRhrAbsenceMinsForReturn(retDateObj, retSlotIdx, retTour) {
    const out = findMatchingOutboundRhr(retDateObj, retSlotIdx, retTour);
    if (!out) return null;
    const mOut = getTourIntervalMetrics(out.tour, out.dayOffset);
    const mRet = getTourIntervalMetrics(retTour, 0);
    if (!mOut || !mRet) return null;
    return Math.max(0, mRet.endAbs - mOut.startAbs);
  }

  function findPreviousWorkedTourBefore(dateObj, slotIdx) {
    // Cherche la tournée précédente la plus proche (même jour slot < slotIdx, ou J-1 / J-2 si pas de statut de repos entre)
    if (slotIdx > 0) {
      const d0 = getDayData(dateObj);
      if (d0 && d0.kind === 'TOURS' && Array.isArray(d0.tours)) {
        for (let i = slotIdx - 1; i >= 0; i--) {
          if (d0.tours[i]) return { dayOffset: 0, dateObj, slotIdx: i, tour: d0.tours[i] };
        }
      }
    }
    for (let off = -1; off >= -2; off--) {
      const dt = addDays(dateObj, off);
      const d = getDayData(dt);
      if (d && d.kind === 'TOURS' && Array.isArray(d.tours) && d.tours.length) {
        for (let i = d.tours.length - 1; i >= 0; i--) {
          if (d.tours[i]) return { dayOffset: off, dateObj: dt, slotIdx: i, tour: d.tours[i] };
        }
      } else if (d && d.kind === 'STATUS') {
        return null; // Un repos/congé sépare les deux tournées
      }
    }
    return null;
  }

  function didTourFollowShortRhr(dateObj, slotIdx, tourObj) {
    if (!tourObj || !isRHRPlace(tourObj.psPlace)) return false;
    const out = findMatchingOutboundRhr(dateObj, slotIdx, tourObj);
    if (!out) return false;
    const mOut = getTourIntervalMetrics(out.tour, out.dayOffset);
    const mRet = getTourIntervalMetrics(tourObj, 0);
    if (!mOut || !mRet) return false;
    return (mRet.startAbs - mOut.endAbs) < 540; // RHR < 9h00
  }

  const GPT_NON_BREAKING_STATUSES = ['CA', 'RF', 'RG', 'RM', 'AH', 'JFC1', 'JFC2', 'CET', 'D', 'd', 'SU'];

  function isGptWorkingDay(dateObj) {
    const d = getDayData(dateObj);
    if (d && d.kind === 'TOURS' && Array.isArray(d.tours) && d.tours.some(Boolean)) return true;
    // Art. 19 RH00677 : RF, RG, RM, CA, D/d et repos complémentaires n'interrompent pas la GPT
    if (d && d.kind === 'STATUS' && (GPT_NON_BREAKING_STATUSES.includes(d.code) || isRfStatusCode(d.code))) return true;
    // Jour vide intermédiaire uniquement à l'intérieur d'un RHR (ne compte pas un simple lendemain de nuit vide)
    if (!d || d.kind === 'EMPTY') {
      const prev = getDayData(addDays(dateObj, -1));
      const next = getDayData(addDays(dateObj, 1));
      if (prev && prev.kind === 'TOURS' && Array.isArray(prev.tours)) {
        const lastPrev = prev.tours.filter(Boolean).slice(-1)[0];
        if (lastPrev && isRHRPlace(lastPrev.fsPlace) && next && next.kind === 'TOURS' && Array.isArray(next.tours) && next.tours.some(Boolean)) {
          return true;
        }
      }
    }
    return false;
  }

  function computeGptStats(startDate, endDate) {
    let workedDays = 0; // nombre de journées de service (tournées)
    let totalEffMins = 0;
    const cur = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    while (cur <= endDate) {
      const d = getDayData(cur);
      if (d && d.kind === 'TOURS' && Array.isArray(d.tours) && d.tours.some(Boolean)) {
        d.tours.filter(Boolean).forEach(t => {
          const m = getTourIntervalMetrics(t, 0);
          if (m) {
            workedDays++;
            totalEffMins += m.effMins;
          }
        });
      }
      cur.setDate(cur.getDate() + 1);
    }
    return { workedDays, totalEffMins, avgMins: workedDays > 0 ? (totalEffMins / workedDays) : 0 };
  }

  function findPrevNonEmptyGptBefore(beforeDate) {
    let cursor = addDays(beforeDate, -1);
    for (let step = 0; step < 30; step++) {
      if (isGptWorkingDay(cursor)) {
        const gptEnd = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
        let b = 0;
        while (b < 14 && isGptWorkingDay(addDays(gptEnd, -(b + 1)))) b++;
        const gptStart = addDays(gptEnd, -b);
        const stats = computeGptStats(gptStart, gptEnd);
        if (stats.workedDays > 0) {
          return { start: gptStart, end: gptEnd, stats };
        }
        // GPT exclusivement composée d'absences : neutralisée (Art. 7 § 2)
        cursor = addDays(gptStart, -1);
      } else {
        cursor = addDays(cursor, -1);
      }
    }
    return null;
  }

  function isRpDay(dateObj) {
    const d = getDayData(dateObj);
    return !!(d && d.kind === 'STATUS' && d.code === 'RP');
  }

  function evaluateRhAlertsForDate(dateObj) {
    if (!isFeatureEnabled('rh077')) return [];
    const cfg = getRhAlertsConfig();
    if (!cfg || !cfg.enabled || !dateObj) return [];

    const alerts = [];
    const data = getDayData(dateObj);

    // 1) JOURNÉE AVEC TOURNÉE(S)
    if (data && data.kind === 'TOURS' && Array.isArray(data.tours) && data.tours.some(Boolean)) {
      const tours = data.tours.filter(Boolean);

      tours.forEach((t, idx) => {
        const m = getTourIntervalMetrics(t, 0);
        if (!m) return;
        const codeTag = tours.length > 1 ? ` (${t.code || 'T' + (idx + 1)})` : '';

        // a) Amplitude & Travail effectif
        if (cfg.amplitude) {
          if (m.hasNight) {
            if (m.durMins > 660) {
              alerts.push({
                level: 'warn',
                cat: 'amplitude',
                text: `Amplitude nuit${codeTag} : ${formatMinsHHMM(m.durMins)} (max 11h00)`
              });
            }
            if (m.effMins > 480) {
              alerts.push({
                level: 'warn',
                cat: 'amplitude',
                text: `Travail effectif nuit${codeTag} : ${formatMinsHHMM(m.effMins)} (max 8h00)`
              });
            }
          } else {
            if (m.durMins > 660) {
              alerts.push({
                level: 'warn',
                cat: 'amplitude',
                text: `Amplitude jour${codeTag} : ${formatMinsHHMM(m.durMins)} (max 11h00)`
              });
            }
            if (m.effMins > 540) {
              alerts.push({
                level: 'warn',
                cat: 'amplitude',
                text: `Travail effectif${codeTag} : ${formatMinsHHMM(m.effMins)} (max 9h00)`
              });
            }
          }
        }

        // b) Coupure K
        if (cfg.coupure && m.kSteps.length > 0) {
          if (m.kSteps.length > 1) {
            alerts.push({
              level: 'warn',
              cat: 'coupure',
              text: `Coupures K${codeTag} : ${m.kSteps.length} coupures saisies (max 1 par journée)`
            });
          }
          m.kSteps.forEach(ks => {
            if (ks.kDur < 60) {
              alerts.push({
                level: 'warn',
                cat: 'coupure',
                text: `Coupure K${codeTag} trop courte : ${formatMinsHHMM(ks.kDur)} (min 1h00)`
              });
            }
            if (m.hasNight) {
              alerts.push({
                level: 'warn',
                cat: 'coupure',
                text: `Coupure K${codeTag} sur journée touchant la nuit (00h30–04h30) — si prévue pour éviter une dérogation, tu peux demander à ce qu'elle ne soit pas donnée (Art. 10)`
              });
            } else {
              // Interdite entre 22h00 (1320) et 06h00 (360)
              const touches2206 =
                Math.max(0, Math.min(ks.keRel, 360) - Math.max(ks.ksRel, 0)) > 0 ||
                Math.max(0, Math.min(ks.keRel, 1800) - Math.max(ks.ksRel, 1320)) > 0;
              if (touches2206) {
                alerts.push({
                  level: 'warn',
                  cat: 'coupure',
                  text: `Coupure K${codeTag} interdite entre 22h00 et 06h00`
                });
              }
            }
            if (ks.ksRel - m.psM < 90) {
              alerts.push({
                level: 'warn',
                cat: 'coupure',
                text: `Coupure K${codeTag} trop proche de la PS (${formatMinsHHMM(Math.max(0, ks.ksRel - m.psM))}, min 1h30)`
              });
            }
            if (m.endRel - ks.keRel < 90) {
              alerts.push({
                level: 'warn',
                cat: 'coupure',
                text: `Coupure K${codeTag} trop proche de la FS (${formatMinsHHMM(Math.max(0, m.endRel - ks.keRel))}, min 1h30)`
              });
            }
          });
        }

        // c) Repos journalier résidence & RHR par rapport à la tournée précédente
        const prev = findPreviousWorkedTourBefore(dateObj, idx);
        if (prev) {
          const mPrev = getTourIntervalMetrics(prev.tour, prev.dayOffset);
          if (mPrev) {
            const restMins = m.startAbs - mPrev.endAbs;
            if (restMins >= 0) {
              if (isRHRPlace(mPrev.fsPlace) && mPrev.fsPlace === m.psPlace) {
                // C'est un RHR
                if (cfg.rhr) {
                  if (restMins < 540) {
                    alerts.push({
                      level: 'warn',
                      cat: 'rhr',
                      text: `RHR court (${mPrev.fsPlace}) : ${formatMinsHHMM(restMins)} (min 9h00 → repos résidence suivant ≥ 15h00 ou RP +1h00)`
                    });
                  }
                  if (isRHRPlace(m.fsPlace)) {
                    alerts.push({
                      level: 'warn',
                      cat: 'rhr',
                      text: `2 RHR consécutifs (${mPrev.fsPlace} → ${m.fsPlace}) sans repos à la résidence`
                    });
                  }
                }
              } else if (!isRHRPlace(mPrev.fsPlace) && !isRHRPlace(m.psPlace)) {
                // Repos journalier à la résidence (WPY)
                if (cfg.reposRes) {
                  const afterShortRhr = didTourFollowShortRhr(prev.dateObj, prev.slotIdx, prev.tour);
                  if (afterShortRhr) {
                    if (restMins < 900) {
                      alerts.push({
                        level: 'warn',
                        cat: 'reposRes',
                        text: `Repos résidence après RHR court : ${formatMinsHHMM(restMins)} (min 15h00)`
                      });
                    }
                  } else if (restMins < 780) {
                    alerts.push({
                      level: 'warn',
                      cat: 'reposRes',
                      text: `Repos résidence : ${formatMinsHHMM(restMins)} (min 14h00, sous tolérance 13h00)`
                    });
                  } else if (restMins < 840) {
                    alerts.push({
                      level: 'info',
                      cat: 'reposRes',
                      text: `Repos résidence réduit (tolérance) : ${formatMinsHHMM(restMins)} (min 14h00 ; tolérance 13h30/13h00)`
                    });
                  }
                }
              }
            }
          }
        }
      });

      // d) GPT (nombre de jours travaillés consécutifs)
      if (cfg.gpt) {
        let back = 0;
        while (back < 14 && isGptWorkingDay(addDays(dateObj, -(back + 1)))) back++;
        let fwd = 0;
        while (fwd < 14 && isGptWorkingDay(addDays(dateObj, fwd + 1))) fwd++;

        const dayPosInGpt = back + 1;
        const afterGptDate = addDays(dateObj, fwd + 1);
        let nextRpLen = 0;
        if (isRpDay(afterGptDate)) {
          while (nextRpLen < 5 && isRpDay(addDays(afterGptDate, nextRpLen))) nextRpLen++;
        }
        const maxGpt = (nextRpLen === 1) ? 5 : 6;
        if (dayPosInGpt > maxGpt) {
          alerts.push({
            level: 'warn',
            cat: 'gpt',
            text: `GPT : ${dayPosInGpt}e jour consécutif (max ${maxGpt} j${maxGpt === 5 ? ' avant RP simple' : ''})`
          });
        }

        // Art. 7 § 2 RH00677 : moyenne journalière > 8h00 sur 3 GPT consécutives (vérifié sur le dernier jour travaillé de la GPT)
        let hasLaterTourInGpt = false;
        for (let f = 1; f <= fwd; f++) {
          const fd = getDayData(addDays(dateObj, f));
          if (fd && fd.kind === 'TOURS' && Array.isArray(fd.tours) && fd.tours.some(Boolean)) {
            hasLaterTourInGpt = true;
            break;
          }
        }
        if (!hasLaterTourInGpt) {
          const gptStart = addDays(dateObj, -back);
          const gptEnd = addDays(dateObj, fwd);
          const curStats = computeGptStats(gptStart, gptEnd);
          if (curStats.workedDays > 0) {
            const prev1 = findPrevNonEmptyGptBefore(gptStart);
            const prev2 = prev1 ? findPrevNonEmptyGptBefore(prev1.start) : null;
            if (prev1 && prev2 && prev2.stats.avgMins > 480) {
              const totW = prev2.stats.workedDays + prev1.stats.workedDays + curStats.workedDays;
              const totM = prev2.stats.totalEffMins + prev1.stats.totalEffMins + curStats.totalEffMins;
              const avg3 = totW > 0 ? (totM / totW) : 0;
              if (avg3 > 480) {
                alerts.push({
                  level: 'info',
                  cat: 'gpt',
                  text: `Moyenne sur 3 GPT consécutives : ${formatMinsHHMM(avg3)}/j (> 8h00 — ouvre droit à indemnité, Art. 7 § 2)`
                });
              }
            }
          }
        }
      }
    }

    // 2) JOURNÉE RP (BORDURES 19h / 06h & DURÉE TOTALE 38h / 62h / 86h)
    if (cfg.rp && data && data.kind === 'STATUS' && data.code === 'RP') {
      let rpBack = 0;
      while (rpBack < 6 && isRpDay(addDays(dateObj, -(rpBack + 1)))) rpBack++;
      let rpFwd = 0;
      while (rpFwd < 6 && isRpDay(addDays(dateObj, rpFwd + 1))) rpFwd++;

      const rpCount = rpBack + 1 + rpFwd;
      const rpStart = addDays(dateObj, -rpBack);
      const rpEnd = addDays(dateObj, rpFwd);
      const isFirstRp = (rpBack === 0);
      const isLastRp = (rpFwd === 0);

      // Dernière tournée avant le bloc RP (sur rpStart - 1 ou rpStart - 2 si overnight)
      let beforeTourInfo = null;
      for (let off = -1; off >= -2; off--) {
        const dt = addDays(rpStart, off);
        const d = getDayData(dt);
        if (d && d.kind === 'TOURS' && Array.isArray(d.tours) && d.tours.some(Boolean)) {
          const valid = d.tours.filter(Boolean);
          const lastT = valid[valid.length - 1];
          const mLast = getTourIntervalMetrics(lastT, off);
          if (mLast && (off === -1 || mLast.endAbs > -1440)) {
            beforeTourInfo = { dateObj: dt, slotIdx: valid.length - 1, tour: lastT, m: mLast };
          }
          break;
        } else if (d && d.kind === 'STATUS') {
          break;
        }
      }

      // Première tournée après le bloc RP (sur rpEnd + 1)
      let afterTourInfo = null;
      const nextDt = addDays(rpEnd, 1);
      const nextD = getDayData(nextDt);
      if (nextD && nextD.kind === 'TOURS' && Array.isArray(nextD.tours) && nextD.tours.some(Boolean)) {
        const firstT = nextD.tours.filter(Boolean)[0];
        const mFirst = getTourIntervalMetrics(firstT, rpCount);
        if (mFirst) afterTourInfo = { dateObj: nextDt, tour: firstT, m: mFirst };
      }

      // Art. 16 § 5 RH00677 : le RP quadruple n'est pas prévu par l'accord d'entreprise
      if (isFirstRp && rpCount >= 4) {
        alerts.push({
          level: 'warn',
          cat: 'rp',
          text: `RP quadruple (${rpCount} j consécutifs) : non prévu par l'accord d'entreprise (Art. 16 § 5)`
        });
      }

      // Bordure FS avant RP (affichée sur le 1er jour du RP)
      if (isFirstRp && beforeTourInfo) {
        // Fin en minutes par rapport à minuit du jour rpStart - 1 :
        // beforeTourInfo.m.endAbs est relatif à rpStart (0 = 00h00 du 1er RP, -300 = 19h00 la veille)
        if (beforeTourInfo.m.endAbs > -300) {
          const isOverTol = beforeTourInfo.m.endAbs > -240; // > 20h00
          const fsTxt = beforeTourInfo.m.endAbs > 0
            ? `${formatH(beforeTourInfo.tour.fsTime)} (empiète sur le RP)`
            : formatH(beforeTourInfo.tour.fsTime);
          alerts.push({
            level: isOverTol ? 'warn' : 'info',
            cat: 'rp',
            text: `FS avant RP${isOverTol ? '' : ' (tolérance)'} : ${fsTxt} (max 19h00, tolérance 20h00)`
          });
        }
      }

      // Bordure PS après RP (affichée sur le dernier jour du RP)
      if (isLastRp && afterTourInfo) {
        if (afterTourInfo.m.psM < 360) {
          alerts.push({
            level: 'warn',
            cat: 'rp',
            text: `PS après RP : ${formatH(afterTourInfo.tour.psTime)} (min 06h00)`
          });
        }
      }

      // Durée totale du RP (affichée sur le 1er jour du RP)
      if (isFirstRp && beforeTourInfo && afterTourInfo) {
        const totalRpMins = afterTourInfo.m.startAbs - beforeTourInfo.m.endAbs;
        const shortRhrBonus = didTourFollowShortRhr(beforeTourInfo.dateObj, beforeTourInfo.slotIdx, beforeTourInfo.tour) ? 60 : 0;
        const baseMin = rpCount === 1 ? 2280 : (rpCount === 2 ? 3720 : (2280 + (rpCount - 1) * 1440));
        const minReq = baseMin + shortRhrBonus;
        const rpLabel = rpCount === 1 ? 'simple' : (rpCount === 2 ? 'double' : (rpCount === 3 ? 'triple' : `${rpCount} j`));
        if (totalRpMins < minReq) {
          alerts.push({
            level: 'warn',
            cat: 'rp',
            text: `Durée RP ${rpLabel} : ${formatMinsHHMM(totalRpMins)} (min ${formatMinsHHMM(minReq)}${shortRhrBonus ? ' dont +1h RHR court' : ''})`
          });
        }
      }
    }

    return alerts;
  }

  function buildRhAlertsBoxDOM(alerts) {
    const box = document.createElement('div');
    box.className = 'rh-alert-box';
    alerts.forEach(a => {
      const isInfo = a.level === 'info';
      const row = document.createElement('div');
      row.className = 'rh-alert-item' + (isInfo ? ' is-info' : '');
      row.textContent = `${isInfo ? 'ℹ️' : '⚠️'} ${a.text}`;
      box.appendChild(row);
    });
    return box;
  }

  function openRhAlertsViewModal(dateKey, items) {
    const modal = document.getElementById('rhAlertsViewModal');
    const titleEl = document.getElementById('rhAlertsViewTitle');
    const bodyEl = document.getElementById('rhAlertsViewBody');
    if (!modal || !bodyEl) return;
    const hasWarn = Array.isArray(items) && items.some(a => a.level === 'warn');
    if (titleEl) titleEl.textContent = `${hasWarn ? '⚠️ Alertes' : 'ℹ️ Infos'} RH0077 — ${formatDateFR(dateKey)}`;
    bodyEl.innerHTML = '';
    if (items && items.length) {
      bodyEl.appendChild(buildRhAlertsBoxDOM(items));
    }
    modal.classList.add('open');
  }

  function syncRhAlertsSettingsUI() {
    const cfg = getRhAlertsConfig();
    const map = [
      ['chkRhAlertsMaster', 'enabled'],
      ['chkRhAlAmplitude', 'amplitude'],
      ['chkRhAlCoupure', 'coupure'],
      ['chkRhAlReposRes', 'reposRes'],
      ['chkRhAlRhr', 'rhr'],
      ['chkRhAlRp', 'rp'],
      ['chkRhAlGpt', 'gpt']
    ];
    map.forEach(([id, prop]) => {
      const el = document.getElementById(id);
      if (el) el.checked = !!cfg[prop];
    });
    const subList = document.getElementById('rhAlertsSubList');
    if (subList) {
      subList.style.opacity = cfg.enabled ? '1' : '0.45';
      subList.querySelectorAll('input[type="checkbox"]').forEach(chk => {
        chk.disabled = !cfg.enabled;
      });
    }
  }

  (function bindRhAlertsSettings() {
    const map = [
      ['chkRhAlertsMaster', 'enabled'],
      ['chkRhAlAmplitude', 'amplitude'],
      ['chkRhAlCoupure', 'coupure'],
      ['chkRhAlReposRes', 'reposRes'],
      ['chkRhAlRhr', 'rhr'],
      ['chkRhAlRp', 'rp'],
      ['chkRhAlGpt', 'gpt']
    ];
    map.forEach(([id, prop]) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('change', () => {
        const cfg = getRhAlertsConfig();
        cfg[prop] = !!el.checked;
        saveState();
        syncRhAlertsSettingsUI();
        rerenderVisibleMonths();
      });
    });
  })();

  const btnOpenRhMemento = document.getElementById('btnOpenRhMemento');
  const rhMementoModal = document.getElementById('rhMementoModal');
  if (btnOpenRhMemento && rhMementoModal) {
    btnOpenRhMemento.addEventListener('click', () => {
      rhMementoModal.classList.add('open');
    });
  }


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


  // =========================================================================
  // 21. MODULES OPTIONNELS (ESSENTIEL / COMPLET) & VERSION
  // =========================================================================

  // =========================================================================
  // V1.3 — MODALE COMPTEURS & SOLDES (TUILE 📊 DANS LA BARRE DU HAUT)
  // =========================================================================
  const rhSummaryModal = document.getElementById('rhSummaryModal');
  const rhSumYearSelect = document.getElementById('rhSumYearSelect');
  const rhSummaryGrid = document.getElementById('rhSummaryGrid');
  let activeRhSummaryYear = Number(TODAY_KEY.slice(0, 4));

  function populateRhSumYearSelect(selectedYear) {
    if (!rhSumYearSelect) return;
    const curY = Number(TODAY_KEY.slice(0, 4));
    rhSumYearSelect.innerHTML = '';
    for (let y = curY - 1; y <= curY + 2; y++) {
      const o = document.createElement('option');
      o.value = String(y);
      o.textContent = String(y);
      if (y === selectedYear) o.selected = true;
      rhSumYearSelect.appendChild(o);
    }
  }

  function isRhCountersInitialized() {
    const rh = ensureRhState();
    if (rh.initialized) return true;
    if ((rh.startDate || '').trim()) return true;
    if (Array.isArray(state.grilles) && state.grilles.length > 0) return true;
    if (Array.isArray(state.anchors) && state.anchors.length > 0) return true;
    if (state.overrides && Object.keys(state.overrides).length > 0) return true;
    const hasNonEmptyObj = (o) => !!(o && typeof o === 'object' && Object.keys(o).some(k => {
      const v = o[k];
      if (Array.isArray(v)) return v.length > 0;
      return v !== undefined && v !== null && v !== '' && v !== false;
    }));
    if (hasNonEmptyObj(rh.initRfItems) || hasNonEmptyObj(rh.rpAnchors) || hasNonEmptyObj(rh.rmInitRem) || hasNonEmptyObj(rh.caInitRem) || hasNonEmptyObj(rh.rgOfficial) || hasNonEmptyObj(rh.caExtra) || hasNonEmptyObj(rh.ahTaken) || hasNonEmptyObj(rh.jfc1Taken) || hasNonEmptyObj(rh.jfc2Taken)) {
      return true;
    }
    const cet = ensureCetState();
    if ((Number(cet.currentBase) || 0) > 0 || (Number(cet.finalSavedBase) || 0) > 0 || (Number(cet.finalBonusBase) || 0) > 0 || (Array.isArray(cet.transfers) && cet.transfers.length > 0)) {
      return true;
    }
    if (rh.rgEst && (rh.rgEst.refDate || '').trim()) return true;
    return false;
  }

  function openInitCountersFromSummary() {
    if (rhSummaryModal) rhSummaryModal.classList.remove('open');
    if (settingsModal) {
      settingsModal.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      settingsModal.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      const firstTab = settingsModal.querySelector('.tab-btn[data-tab="tabAncrages"]');
      const firstPanel = document.getElementById('tabAncrages');
      if (firstTab) firstTab.classList.add('active');
      if (firstPanel) firstPanel.classList.add('active');
      renderAnchorsList();
      renderRhInitSection();
      settingsModal.classList.add('open');
      const det = document.getElementById('rhInitDetails');
      if (det) {
        det.open = true;
        setTimeout(() => { det.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 120);
      }
    }
  }

  function renderRhSummaryModal(year) {
    if (!rhSummaryGrid) return;
    activeRhSummaryYear = year || Number(TODAY_KEY.slice(0, 4));
    const y = activeRhSummaryYear;
    const f = getFeatures();
    rhSummaryGrid.innerHTML = '';

    if (!isRhCountersInitialized()) {
      const notice = document.createElement('div');
      notice.className = 'info-box';
      notice.style.gridColumn = '1 / -1';
      notice.innerHTML = `<strong>Compteurs vierges :</strong> initialise tes soldes de départ ou importe une sauvegarde pour activer le suivi automatique.`;
      rhSummaryGrid.appendChild(notice);

      const blankBtn = (code, cls) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'rh-sum-card' + (cls ? (' ' + cls) : '');
        b.innerHTML = `<div class="rh-sum-head"><span class="rh-sum-code">${code}</span><span class="rh-sum-val">—</span></div><div class="rh-sum-sub">À initialiser</div>`;
        b.addEventListener('click', openInitCountersFromSummary);
        rhSummaryGrid.appendChild(b);
      };
      if (f.rhCounters) {
        blankBtn('CA'); blankBtn('RP'); blankBtn('RG');
        if (f.rgEst) blankBtn('~RG (Estim.)', 'is-est');
        blankBtn('RF'); blankBtn('RM'); blankBtn('AH'); blankBtn('JFC');
        blankBtn('CET — Alimenter & Soldes', 'is-full is-cet');
      } else if (f.rgEst) {
        blankBtn('~RG (Estimation)', 'is-full is-est');
      }

      appendPointage3132SummaryCard();
      appendMileageSummaryCard(y);

      const initBtn = document.createElement('button');
      initBtn.type = 'button';
      initBtn.className = 'btn btn-primary';
      initBtn.style.gridColumn = '1 / -1';
      initBtn.textContent = '🛠️ Initialiser mes compteurs';
      initBtn.addEventListener('click', openInitCountersFromSummary);
      rhSummaryGrid.appendChild(initBtn);
      return;
    }

    const addCard = ({ code, val, sub, cls, onClick, isNeg }) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rh-sum-card' + (cls ? (' ' + cls) : '');
      btn.innerHTML = `
        <div class="rh-sum-head">
          <span class="rh-sum-code">${code}</span>
          <span class="rh-sum-val${isNeg ? ' is-neg' : ''}">${val}</span>
        </div>
        <div class="rh-sum-sub">${sub}</div>
      `;
      if (onClick) btn.addEventListener('click', onClick);
      rhSummaryGrid.appendChild(btn);
    };

    if (f.rhCounters) {
      const ca = computeCarryCounterInfo('CA', y);
      const rp = computeRpInfo(y);
      const rg = computeRgOfficialInfo(y);
      const rf = computeRfInfo(y);
      const rm = computeCarryCounterInfo('RM', y);
      const ah = computeAhInfo(y);
      const jfc = computeJfcInfo(y);
      const cet = computeCetInfo(y);

      addCard({
        code: 'CA',
        val: `${ca.remaining} j`,
        sub: `Posés : ${ca.posedCount}${ca.carryFromPrev ? ` • Rep. ${ca.carryFromPrev}` : ''}`,
        isNeg: ca.remaining < 0,
        onClick: () => openRhCounterAdjustModal('CA', y, null)
      });

      addCard({
        code: 'RP',
        val: `${rp.remaining} j`,
        sub: `${rp.sundaysTotal}/22 dim. • Posés : ${rp.totalUsed}`,
        isNeg: rp.remaining < 0,
        onClick: () => openRhCounterAdjustModal('RP', y, null)
      });

      addCard({
        code: 'RG',
        val: `${rg.remaining} j` + (rg.soonExpiringCount > 0 ? ` ⏳` : ''),
        sub: `Acquis : ${rg.acquired}${rg.carryFromPrev ? ` + ${rg.carryFromPrev}` : ''} • Posés : ${rg.posedCount}`,
        isNeg: rg.remaining < 0,
        onClick: () => openRhCounterAdjustModal('RG', y, null)
      });

      if (f.rgEst) {
        const est = computeRgEstimate(y);
        addCard({
          code: '~RG (Estim.)',
          val: est.triggeredDays > 0 ? `~${est.triggeredDays} j` : formatMinsHHMM(est.pot),
          sub: `HRG ${formatMinsHHMM(est.pot)} • RR / Nuit / RA →`,
          cls: 'is-est',
          onClick: () => openRgEstModal(y)
        });
      }

      addCard({
        code: 'RF',
        val: `${rf.remaining} j` + (rf.soonExpiringCount > 0 ? ` ⏳` : ''),
        sub: `Acquis : ${rf.acquired} • Posés : ${rf.posedCount}`,
        isNeg: rf.remaining < 0,
        onClick: () => openRhCounterAdjustModal('RF', y, null)
      });

      addCard({
        code: 'RM',
        val: `${rm.remaining} j`,
        sub: `Posés : ${rm.posedCount}${rm.carryFromPrev ? ` • Rep. ${rm.carryFromPrev}` : ''}`,
        isNeg: rm.remaining < 0,
        onClick: () => openRhCounterAdjustModal('RM', y, null)
      });

      addCard({
        code: 'AH',
        val: `${ah.remaining} j`,
        sub: ah.calDate ? `Posé le ${formatDateShortFR(ah.calDate).slice(0, 5)}` : (ah.takenManual ? 'Déjà pris' : '1 j au 1er sept.'),
        onClick: () => openRhCounterAdjustModal('AH', y, null)
      });

      addCard({
        code: 'JFC',
        val: `${jfc.remaining} j`,
        sub: `JFC1 : ${jfc.hasJfc1 ? '✓' : 'à poser'} • JFC2 : ${jfc.hasJfc2 ? '✓' : 'à poser'}`,
        onClick: () => openRhCounterAdjustModal('JFC', y, null)
      });

      const finTot = cet.finalSavedTotal + cet.finalBonusTotal;
      addCard({
        code: 'CET — Alimenter & Soldes',
        val: `${cet.currentBalance} j / ${finTot} j`,
        sub: `Courant : ${cet.currentBalance}/20 j • Fin d'activité : ${finTot}/250 j • Toucher pour alimenter →`,
        cls: 'is-full is-cet',
        isNeg: cet.currentBalance < 0,
        onClick: () => openCetModal(y)
      });
    } else if (f.rgEst) {
      const est = computeRgEstimate(y);
      addCard({
        code: '~RG (Estimation)',
        val: est.triggeredDays > 0 ? `~${est.triggeredDays} j` : formatMinsHHMM(est.pot),
        sub: `HRG ${formatMinsHHMM(est.pot)} • Toucher pour voir RR / Nuit / RA →`,
        cls: 'is-full is-est',
        onClick: () => openRgEstModal(y)
      });
    }

    appendPointage3132SummaryCard();
    appendMileageSummaryCard(y);
  }

  function computeMileageStats(displayYear) {
    const todayDate = fromKey(TODAY_KEY);
    const curMonthPrefix = TODAY_KEY.slice(0, 7);
    const targetYear = displayYear || Number(TODAY_KEY.slice(0, 4));
    const targetYearPrefix = String(targetYear) + '-';

    // Bornes de scan : du plus ancien ancrage/override (ou 1er janv. année) au max(aujourd'hui, fin année, dernier override)
    let minKey = `${targetYear}-01-01`;
    let maxKey = `${targetYear}-12-31`;
    if (TODAY_KEY < minKey) minKey = TODAY_KEY;
    if (TODAY_KEY > maxKey) maxKey = TODAY_KEY;

    (state.anchors || []).forEach(a => {
      if (a && a.startDate && a.startDate < minKey) minKey = a.startDate;
    });
    Object.keys(state.overrides || {}).forEach(k => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k)) {
        if (k < minKey) minKey = k;
        if (k > maxKey) maxKey = k;
      }
    });

    // Garde-fou : max 6 ans de plage
    const startDt = fromKey(minKey);
    const endDt = fromKey(maxKey);
    const diffDays = Math.round((endDt - startDt) / 86400000);
    const clampedStart = diffDays > 2200 ? addDays(endDt, -2200) : startDt;

    let monthKm = 0;
    let yearKm = 0;
    let totalKm = 0;
    let totalTrains = 0;
    let monthTkm = 0;
    let yearTkm = 0;
    let totalTkm = 0;
    let totalTkmTrains = 0;

    let cur = new Date(clampedStart.getFullYear(), clampedStart.getMonth(), clampedStart.getDate());
    while (cur <= endDt) {
      const k = toKey(cur);
      const data = getDayData(cur);
      if (data && data.kind === 'TOURS' && Array.isArray(data.tours)) {
        data.tours.forEach(t => {
          if (!t || !Array.isArray(t.steps)) return;
          t.steps.forEach(st => {
            if (!st || st.type !== 'TRAIN') return;
            const km = getEffectiveTrainKm(st);
            if (km !== null && km > 0) {
              totalKm += km;
              totalTrains++;
              if (k.startsWith(targetYearPrefix)) yearKm += km;
              if (k.startsWith(curMonthPrefix)) monthKm += km;

              const massT = parseTrainMassTonnes(st);
              if (massT > 0) {
                const tkm = massT * km;
                totalTkm += tkm;
                totalTkmTrains++;
                if (k.startsWith(targetYearPrefix)) yearTkm += tkm;
                if (k.startsWith(curMonthPrefix)) monthTkm += tkm;
              }
            }
          });
        });
      }
      cur = addDays(cur, 1);
    }

    const round1 = (v) => Math.round(v * 10) / 10;
    return {
      monthKm: round1(monthKm),
      yearKm: round1(yearKm),
      totalKm: round1(totalKm),
      totalTrains,
      monthTkm: Math.round(monthTkm),
      yearTkm: Math.round(yearTkm),
      totalTkm: Math.round(totalTkm),
      totalTkmTrains,
      targetYear
    };
  }

  function appendMileageSummaryCard(displayYear) {
    if (!rhSummaryGrid || !isFeatureEnabled('kmFret')) return;
    const stats = computeMileageStats(displayYear);
    const fmt = (v) => v > 0 ? formatKmVal(v) : '0 km';
    const card = document.createElement('div');
    card.className = 'rh-sum-card is-full is-km';
    card.innerHTML = `
      <div class="rh-sum-head">
        <span class="rh-sum-code">🛣️ Kilométrage</span>
        <span class="rh-sum-sub">${stats.totalTrains} train${stats.totalTrains > 1 ? 's' : ''} renseigné${stats.totalTrains > 1 ? 's' : ''}</span>
      </div>
      <div class="km-stats-row">
        <div class="km-stat-box">
          <div class="km-stat-lbl">Mois en cours</div>
          <div class="km-stat-val">${fmt(stats.monthKm)}</div>
        </div>
        <div class="km-stat-box">
          <div class="km-stat-lbl">Année ${stats.targetYear}</div>
          <div class="km-stat-val">${fmt(stats.yearKm)}</div>
        </div>
        <div class="km-stat-box">
          <div class="km-stat-lbl">Total cumulé</div>
          <div class="km-stat-val">${fmt(stats.totalKm)}</div>
        </div>
      </div>
    `;
    rhSummaryGrid.appendChild(card);

    const tkmCard = document.createElement('div');
    tkmCard.className = 'rh-sum-card is-full is-km';
    tkmCard.innerHTML = `
      <div class="rh-sum-head">
        <span class="rh-sum-code">🚂 Trafic fret (t·km)</span>
        <span class="rh-sum-sub">${stats.totalTkmTrains} train${stats.totalTkmTrains > 1 ? 's' : ''} chargé${stats.totalTkmTrains > 1 ? 's' : ''}</span>
      </div>
      <div class="km-stats-row">
        <div class="km-stat-box">
          <div class="km-stat-lbl">Mois en cours</div>
          <div class="km-stat-val">${formatTkmVal(stats.monthTkm)}</div>
        </div>
        <div class="km-stat-box">
          <div class="km-stat-lbl">Année ${stats.targetYear}</div>
          <div class="km-stat-val">${formatTkmVal(stats.yearTkm)}</div>
        </div>
        <div class="km-stat-box">
          <div class="km-stat-lbl">Total cumulé</div>
          <div class="km-stat-val">${formatTkmVal(stats.totalTkm)}</div>
        </div>
      </div>
    `;
    rhSummaryGrid.appendChild(tkmCard);
  }


  // =========================================================================
  // POINTAGE 31/32 (EVS MENSUEL + CODES CLIQUABLES)
  // =========================================================================
  const EVS_CODE_DEFS = {
    DJT: {
      title: 'DJT — Durée Journalière de Travail (Prime présence)',
      desc: "Cumul des durées de service (PS → FS), déduction faite des coupures (K) et de la moitié des temps En-Voiture (MI-TEMPS). Correspond au total « Prime présence durée » en bas de l'État 31."
    },
    'EN-VO': {
      title: 'EN-VO — Temps En-Voiture & MI-TEMPS',
      desc: "Temps passé en voyageur (EV, EVLOC, TAXI). La moitié (MI-TEMPS) est déduite de la DJT sur l'État 31."
    },
    JSU: {
      title: 'JSU — Journées Sans Utilisation (SU)',
      desc: "Nombre de journées posées en statut SU (à disposition sans commande de train). Compte dans les jours de présence de l'État 31."
    },
    AW01: {
      title: "AW01 — Allocation de déplacement jusqu'à la 5e heure",
      desc: "Heures de déplacement en service route (RHR) comprises entre la 1re et la 5e heure de chaque découché (5 h max par RHR)."
    },
    AW02: {
      title: 'AW02 — Allocation de déplacement au-delà de la 5e heure',
      desc: "Heures de déplacement en service route (RHR) dépassant la 5e heure, de la PS aller jusqu'à la FS retour à résidence."
    },
    NW00: {
      title: 'NW00 — Allocation de nuit (déplacement service route)',
      desc: "Heures de déplacement (RHR) comprises entre 21h00 et 06h00 sur toute la durée du découché (PS aller → FS retour)."
    },
    NN00: {
      title: 'NN00 — Indemnité de nuit (service route)',
      desc: "Heures de service travaillées comprises dans la plage de nuit 21h00 – 06h00."
    },
    MN00: {
      title: 'MN00 — Indemnité supplémentaire de milieu de nuit',
      desc: "Heures de service travaillées comprises dans la plage de milieu de nuit 00h30 – 04h30."
    },
    DR00: {
      title: 'DR00 — Indemnité Dimanches et Fêtes (service route)',
      desc: "Heures de service travaillées un dimanche ou un jour férié."
    },
    MJ01: {
      title: 'MJ01 — Modification de commande (personnel roulant)',
      desc: "Nombre de journées où tu as coché « MJ01 — Modif. commande » dans le détail d'une tournée (modification à la résidence pour circonstances accidentelles)."
    },
    PU00: {
      title: 'PU00 — Allocation pour panier non utilisé (service route)',
      desc: "Nombre de journées où tu as coché « PU00 — Panier non utilisé » dans le détail d'une tournée."
    }
  };

  function computeNightPeriodSpanMins(startAbsMins, endAbsMins) {
    if (endAbsMins <= startAbsMins) return 0;
    const overlap = (a1, a2, b1, b2) => Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));
    const firstDay = Math.floor(startAbsMins / 1440);
    const lastDay = Math.floor((endAbsMins - 1) / 1440);
    let total = 0;
    for (let d = firstDay; d <= lastDay; d++) {
      const base = d * 1440;
      total += overlap(startAbsMins, endAbsMins, base, base + 360);
      total += overlap(startAbsMins, endAbsMins, base + 1260, base + 1440);
    }
    return total;
  }

  function computeEvsMonthStats(year, month0) {
    const daysInMo = new Date(year, month0 + 1, 0).getDate();
    let workDays = 0;
    let totalTours = 0;
    let totalDjtMins = 0;
    let totalEnVoMins = 0;
    let totalMiTempsMins = 0;
    let jsuCount = 0;
    let rhrCount = 0;
    let aw01Hours = 0;
    let aw02Hours = 0;
    let nw00Mins = 0;
    let nn00Mins = 0;
    let mn00Mins = 0;
    let dr00Mins = 0;
    let mj01Count = 0;
    let pu00Count = 0;

    const flagsMap = (state.evsFlags && typeof state.evsFlags === 'object') ? state.evsFlags : {};

    for (let d = 1; d <= daysInMo; d++) {
      const dt = new Date(year, month0, d);
      const k = toKey(dt);
      const data = getDayData(dt);
      const fl = flagsMap[k];
      if (fl && fl.mj01) mj01Count++;
      if (fl && fl.pu00) pu00Count++;

      if (data && data.kind === 'STATUS' && data.code === 'SU') {
        jsuCount++;
      }

      if (data && data.kind === 'TOURS' && Array.isArray(data.tours)) {
        const validTours = data.tours.filter(Boolean);
        if (validTours.length > 0) workDays++;

        validTours.forEach((t, slotIdx) => {
          totalTours++;
          const m = getTourIntervalMetrics(t, 0);
          if (!m) return;

          let tourEnVo = 0;
          (Array.isArray(t.steps) ? t.steps : []).forEach(st => {
            if (!st || (st.type !== 'EV' && st.type !== 'EVLOC' && st.type !== 'TAXI')) return;
            const dM = timeToMinutes(st.depTime);
            const aM = timeToMinutes(st.arrTime);
            if (dM !== null && aM !== null) {
              let dur = aM - dM;
              if (dur < 0) dur += 1440;
              tourEnVo += dur;
            }
          });
          const tourMiTemps = Math.floor(tourEnVo / 2);
          const tourDjt = Math.max(0, m.effMins - tourMiTemps);

          totalEnVoMins += tourEnVo;
          totalMiTempsMins += tourMiTemps;
          totalDjtMins += tourDjt;

          nn00Mins += computeNightPeriodOverlapMins(m.psM, m.endRel);
          mn00Mins += computeNightOverlapMins(m.psM, m.endRel);

          // Dimanches & Fêtes (DR00)
          const isSunOrHol = (dObj) => dObj.getDay() === 0 || !!getHolidayByDateKey(toKey(dObj));
          const part1End = Math.min(m.endRel, 1440);
          if (part1End > m.psM && isSunOrHol(dt)) {
            dr00Mins += (part1End - m.psM);
          }
          if (m.endRel > 1440) {
            const nextDt = addDays(dt, 1);
            if (isSunOrHol(nextDt)) {
              dr00Mins += (m.endRel - 1440);
            }
          }

          // Déplacement RHR (AW01, AW02, NW00) compté sur la tournée retour
          if (isRHRPlace(t.psPlace)) {
            const out = findMatchingOutboundRhr(dt, slotIdx, t);
            if (out && out.metrics) {
              rhrCount++;
              const dayDiff = Math.round((Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()) - Date.UTC(out.dateObj.getFullYear(), out.dateObj.getMonth(), out.dateObj.getDate())) / 86400000);
              const startAbs = out.metrics.psM;
              const endAbs = dayDiff * 1440 + m.endRel;
              if (endAbs > startAbs) {
                const spanHours = Math.round((endAbs - startAbs) / 60);
                aw01Hours += Math.min(5, spanHours);
                aw02Hours += Math.max(0, spanHours - 5);
                nw00Mins += computeNightPeriodSpanMins(startAbs, endAbs);
              }
            }
          }
        });
      }
    }

    return {
      year,
      month0,
      workDays,
      totalTours,
      totalDjtMins,
      totalEnVoMins,
      totalMiTempsMins,
      jsuCount,
      rhrCount,
      aw01Hours,
      aw02Hours,
      nw00Hours: Math.round(nw00Mins / 60),
      nw00Mins,
      nn00Hours: Math.round(nn00Mins / 60),
      nn00Mins,
      mn00Hours: Math.round(mn00Mins / 60),
      mn00Mins,
      dr00Hours: Math.round(dr00Mins / 60),
      dr00Mins,
      mj01Count,
      pu00Count
    };
  }

  function getDefaultEvsMonthYear() {
    const now = fromKey(TODAY_KEY);
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return { year: prev.getFullYear(), month0: prev.getMonth() };
  }

  function appendPointage3132SummaryCard() {
    if (!rhSummaryGrid || !isFeatureEnabled('pointage3132')) return;
    const def = getDefaultEvsMonthYear();
    const st = computeEvsMonthStats(def.year, def.month0);
    const monthLbl = `${MONTHS_SHORT[def.month0]} ${def.year}`;
    const parts = [formatMinsHHMM(st.totalDjtMins)];
    if (st.rhrCount > 0) parts.push(`${st.rhrCount} RHR`);
    if (st.jsuCount > 0) parts.push(`${st.jsuCount} JSU`);
    if (st.mj01Count > 0) parts.push(`${st.mj01Count} MJ01`);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rh-sum-card is-full is-evs';
    btn.innerHTML = `
      <div class="rh-sum-head">
        <span class="rh-sum-code">📋 Pointage 31/32</span>
        <span class="rh-sum-val">${monthLbl}</span>
      </div>
      <div class="rh-sum-sub">${parts.join(' • ')} — toucher pour contrôler ou voir l'historique</div>
    `;
    btn.addEventListener('click', () => openEvsModal(def.year, def.month0));
    rhSummaryGrid.appendChild(btn);
  }

  const evsModal = document.getElementById('evsModal');
  const evsMonthSelect = document.getElementById('evsMonthSelect');
  const evsYearSelect = document.getElementById('evsYearSelect');
  const evsStatsGrid = document.getElementById('evsStatsGrid');
  const evsDefBox = document.getElementById('evsDefBox');
  let activeEvsYear = getDefaultEvsMonthYear().year;
  let activeEvsMonth0 = getDefaultEvsMonthYear().month0;
  let activeEvsSelectedCode = null;

  function populateEvsSelectors(year, month0) {
    if (evsMonthSelect) {
      evsMonthSelect.innerHTML = '';
      MONTHS_FR.forEach((mName, idx) => {
        const o = document.createElement('option');
        o.value = String(idx);
        o.textContent = mName;
        if (idx === month0) o.selected = true;
        evsMonthSelect.appendChild(o);
      });
    }
    if (evsYearSelect) {
      const curY = Number(TODAY_KEY.slice(0, 4));
      const minY = Math.min(curY - 3, year - 1);
      const maxY = Math.max(curY + 1, year);
      evsYearSelect.innerHTML = '';
      for (let y = minY; y <= maxY; y++) {
        const o = document.createElement('option');
        o.value = String(y);
        o.textContent = String(y);
        if (y === year) o.selected = true;
        evsYearSelect.appendChild(o);
      }
    }
  }

  function renderEvsModalContent() {
    if (!evsStatsGrid) return;
    const st = computeEvsMonthStats(activeEvsYear, activeEvsMonth0);
    const titleEl = document.getElementById('evsModalTitle');
    if (titleEl) titleEl.textContent = `📋 Pointage 31/32 — ${MONTHS_FR[activeEvsMonth0]} ${activeEvsYear}`;

    const rows = [
      {
        code: 'DJT',
        val: formatMinsHHMM(st.totalDjtMins),
        sub: `${st.workDays} j travaillé${st.workDays > 1 ? 's' : ''} (${st.totalTours} tournée${st.totalTours > 1 ? 's' : ''})`,
        full: true
      },
      {
        code: 'EN-VO',
        val: formatMinsHHMM(st.totalEnVoMins),
        sub: `Mi-temps : ${formatMinsHHMM(st.totalMiTempsMins)}`
      },
      {
        code: 'JSU',
        val: `${st.jsuCount} j`,
        sub: 'Journées SU'
      },
      {
        code: 'AW01',
        val: `${st.aw01Hours} h`,
        sub: `${st.rhrCount} RHR (≤ 5e h)`
      },
      {
        code: 'AW02',
        val: `${st.aw02Hours} h`,
        sub: 'RHR (> 5e h)'
      },
      {
        code: 'NW00',
        val: `${st.nw00Hours} h`,
        sub: `Dépl. nuit (${formatMinsHHMM(st.nw00Mins)})`
      },
      {
        code: 'NN00',
        val: `${st.nn00Hours} h`,
        sub: `Nuit 21h–06h (${formatMinsHHMM(st.nn00Mins)})`
      },
      {
        code: 'MN00',
        val: `${st.mn00Hours} h`,
        sub: `Milieu nuit (${formatMinsHHMM(st.mn00Mins)})`
      },
      {
        code: 'DR00',
        val: `${st.dr00Hours} h`,
        sub: `Dim./Fêtes (${formatMinsHHMM(st.dr00Mins)})`
      },
      {
        code: 'MJ01',
        val: String(st.mj01Count),
        sub: 'Modif. commande'
      },
      {
        code: 'PU00',
        val: String(st.pu00Count),
        sub: 'Panier non utilisé'
      }
    ];

    evsStatsGrid.innerHTML = '';
    rows.forEach(r => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'evs-item' + (r.full ? ' is-full' : '') + (activeEvsSelectedCode === r.code ? ' is-selected' : '');
      btn.innerHTML = `
        <div class="evs-item-top">
          <span class="evs-code-pill">${r.code}</span>
          <span class="evs-item-val">${r.val}</span>
        </div>
        <div class="evs-item-sub">${r.sub}</div>
      `;
      btn.addEventListener('click', () => {
        activeEvsSelectedCode = r.code;
        const info = EVS_CODE_DEFS[r.code];
        if (evsDefBox && info) {
          evsDefBox.innerHTML = `<strong>${info.title}</strong><br>${info.desc}`;
        }
        evsStatsGrid.querySelectorAll('.evs-item').forEach(el => el.classList.remove('is-selected'));
        btn.classList.add('is-selected');
      });
      evsStatsGrid.appendChild(btn);
    });
  }

  function openEvsModal(year, month0) {
    const def = getDefaultEvsMonthYear();
    activeEvsYear = (typeof year === 'number') ? year : def.year;
    activeEvsMonth0 = (typeof month0 === 'number') ? month0 : def.month0;
    activeEvsSelectedCode = null;
    if (evsDefBox) {
      evsDefBox.innerHTML = `💡 <strong>Touche n'importe quel code</strong> ci-dessous pour afficher sa signification exacte.`;
    }
    populateEvsSelectors(activeEvsYear, activeEvsMonth0);
    renderEvsModalContent();
    if (evsModal) evsModal.classList.add('open');
  }

  const btnEvsPrev = document.getElementById('btnEvsPrevMonth');
  const btnEvsNext = document.getElementById('btnEvsNextMonth');
  if (btnEvsPrev) {
    btnEvsPrev.addEventListener('click', () => {
      const d = new Date(activeEvsYear, activeEvsMonth0 - 1, 1);
      activeEvsYear = d.getFullYear();
      activeEvsMonth0 = d.getMonth();
      populateEvsSelectors(activeEvsYear, activeEvsMonth0);
      renderEvsModalContent();
    });
  }
  if (btnEvsNext) {
    btnEvsNext.addEventListener('click', () => {
      const d = new Date(activeEvsYear, activeEvsMonth0 + 1, 1);
      activeEvsYear = d.getFullYear();
      activeEvsMonth0 = d.getMonth();
      populateEvsSelectors(activeEvsYear, activeEvsMonth0);
      renderEvsModalContent();
    });
  }
  if (evsMonthSelect) {
    evsMonthSelect.addEventListener('change', () => {
      activeEvsMonth0 = Number(evsMonthSelect.value) || 0;
      renderEvsModalContent();
    });
  }
  if (evsYearSelect) {
    evsYearSelect.addEventListener('change', () => {
      activeEvsYear = Number(evsYearSelect.value) || Number(TODAY_KEY.slice(0, 4));
      renderEvsModalContent();
    });
  }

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

  function refreshRhSummaryIfOpen() {
    if (rhSummaryModal && rhSummaryModal.classList.contains('open')) {
      renderRhSummaryModal(activeRhSummaryYear);
    }
  }

  const btnRhSummaryEl = document.getElementById('btnRhSummary');
  if (btnRhSummaryEl && rhSummaryModal) {
    btnRhSummaryEl.addEventListener('click', () => {
      const visYear = Number((topYearEl && topYearEl.textContent) || TODAY_KEY.slice(0, 4)) || Number(TODAY_KEY.slice(0, 4));
      populateRhSumYearSelect(visYear);
      renderRhSummaryModal(visYear);
      rhSummaryModal.classList.add('open');
    });
  }
  if (rhSumYearSelect) {
    rhSumYearSelect.addEventListener('change', () => {
      renderRhSummaryModal(Number(rhSumYearSelect.value) || Number(TODAY_KEY.slice(0, 4)));
    });
  }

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
    if (adminModal) {
      adminModal.querySelectorAll('.admin-tile-bal[data-bal]').forEach(el => {
        el.style.display = f.rhCounters ? '' : 'none';
      });
    }
    const cetTile = document.getElementById('btnAdminCetTile');
    if (cetTile) cetTile.style.display = f.rhCounters ? '' : 'none';

    // 6. Bloc RDV perso / Notes dans la modale d'appui long
    const memoBox = document.getElementById('adminMemoBox');
    if (memoBox) memoBox.style.display = f.notes ? '' : 'none';
    if (!f.notes && adminSavedNotesSection) adminSavedNotesSection.style.display = 'none';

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
        state.features = makeDefaultFeatures();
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
