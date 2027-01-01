import { MONTHS_FR, MONTHS_SHORT, DAYS_FULL } from './constants.js';

export function normalizeTime(raw) {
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

export function timeToMinutes(tStr) {
  const n = normalizeTime(tStr);
  const m = n.match(/^(\d{2}):(\d{2})$/);
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

export function formatH(timeStr) {
  const n = normalizeTime(timeStr);
  return n ? n.replace(':', 'H') : '';
}

export function parseOneDDMM(token) {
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

export function parseDDMMList(raw) {
  if (!raw) return [];
  const tokens = String(raw).trim().split(/[\s,;]+/).filter(Boolean);
  const out = [];
  tokens.forEach(tok => { const p = parseOneDDMM(tok); if (p) out.push(p); });
  return out;
}

export function isRHRPlace(fsPlace) {
  const p = (fsPlace || '').trim().toUpperCase();
  return p.length > 0 && p !== 'WPY';
}

export function isSamePeriodWpy(t) {
  if (!t) return false;
  const ps = (t.psPlace || '').trim().toUpperCase();
  const fs = (t.fsPlace || '').trim().toUpperCase();
  return ps === 'WPY' && fs === 'WPY';
}

export function normalizeDuAuRanges(v) {
  if (!v || !Array.isArray(v.duAuRanges)) return [];
  return v.duAuRanges.map(r => ({
    du: String((r && r.du) || '').trim(),
    au: String((r && r.au) || '').trim()
  }));
}

export function mmddInRange(mmdd, duObj, auObj) {
  if (!duObj || !auObj) return false;
  if (duObj.mmdd <= auObj.mmdd) {
    return mmdd >= duObj.mmdd && mmdd <= auObj.mmdd;
  }
  return mmdd >= duObj.mmdd || mmdd <= auObj.mmdd;
}

export function rangeSpanDays(duObj, auObj) {
  if (duObj.mmdd <= auObj.mmdd) {
    return mmddToDayOfYear(auObj.m, auObj.d) - mmddToDayOfYear(duObj.m, duObj.d) + 1;
  }
  return (366 - mmddToDayOfYear(duObj.m, duObj.d)) + mmddToDayOfYear(auObj.m, auObj.d) + 1;
}

export function summarizeValidity(v) {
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

export function hasAnyValidityRule(v) {
  if (!v) return false;
  const hasDuAu = !!(v.useDuAu && normalizeDuAuRanges(v).some(r => r.du || r.au));
  return !!(v.useJQ || v.useAP || v.useSF || v.useLE || hasDuAu);
}

export function mmddToDayOfYear(m, d) {
  const cum = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];
  return (cum[m - 1] || 0) + d;
}

export function matchTourVariant(tour, dateObj) {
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

export function getValiditySignature(v) {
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

export function findValidityConflictsInGrille(grille) {
  if (!grille || !Array.isArray(grille.tours)) return [];
  const byKey = {};
  grille.tours.forEach(t => {
    const k = `${t.code}::${getValiditySignature(t.validity)}`;
    if (!byKey[k]) byKey[k] = [];
    byKey[k].push(t);
  });
  return Object.values(byKey).filter(arr => arr.length > 1);
}

export function getEffectiveTourForDateKey(tour, dateKey) {
  if (!tour || !Array.isArray(tour.history) || !tour.history.length || !dateKey) return tour;
  for (let i = 0; i < tour.history.length; i++) {
    const h = tour.history[i];
    if (h && h.until && dateKey <= h.until && h.snapshot) {
      return Object.assign({ id: tour.id }, h.snapshot);
    }
  }
  return tour;
}

export function resolveTourInGrille(grille, code, dateObj) {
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

export function deepClone(obj) { return JSON.parse(JSON.stringify(obj)); }

export function toKey(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function fromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(dateObj, delta) {
  return new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate() + delta);
}

export function getISOWeek(dateObj) {
  const d = new Date(Date.UTC(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

export function mondayIndex(dateObj) { return (dateObj.getDay() + 6) % 7; }

export function formatDateFR(key) {
  const d = fromKey(key);
  return `${DAYS_FULL[d.getDay()]} ${d.getDate()} ${MONTHS_FR[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDateShortFR(key) {
  if (!key) return '';
  const d = fromKey(key);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}
