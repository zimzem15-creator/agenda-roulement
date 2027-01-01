import { addDays, fromKey, isRHRPlace, timeToMinutes, toKey } from './utils.js';
import { makeDefaultRhState, normalizeDayData, state } from './storage.js';

let getDayData = null;
let todayKey = '';
let computeRhrAbsenceMinsForReturn = null;

export function initRhCalcModule(dependencies) {
  getDayData = dependencies.getDayData;
  todayKey = dependencies.todayKey;
  computeRhrAbsenceMinsForReturn = dependencies.computeRhrAbsenceMinsForReturn;
}

export function ensureRhState() {
  if (!state.rh) state.rh = makeDefaultRhState();
  return state.rh;
}

export function countSundaysInYear(year) {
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

export function getEligibleFrenchHolidays(year, alsaceMoselle) {
  return getAllFrenchHolidays(year, alsaceMoselle).filter(h => h.eligibleRf);
}

const RF_CODE_REGEX = /^RF([0-9VAB])$/;

export function isRfStatusCode(code) {
  return code === 'RF' || RF_CODE_REGEX.test(String(code || ''));
}

export function holidayCodeToRfCode(hCode) {
  if (!hCode || !String(hCode).startsWith('F')) return 'RF';
  return 'RF' + String(hCode).slice(1);
}

export function rfCodeToHolidayCode(rfCode) {
  const m = String(rfCode || '').match(RF_CODE_REGEX);
  return m ? ('F' + m[1]) : '';
}

export function getHolidayNameByCode(hCode, year) {
  if (!hCode) return '';
  const all = getAllFrenchHolidays(year || Number(todayKey.slice(0, 4)), true);
  const found = all.find(h => h.code === hCode);
  return found ? found.name : '';
}

const holidayLookupCache = {};
export function getHolidayByDateKey(dateKey) {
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

export function hasAnyActivityInYear(year) {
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
  const todayY = Number(todayKey.slice(0, 4));
  if (year < todayY) return `${year}-12-31`;
  if (year > todayY) return `${year}-01-01`;
  return todayKey;
}

export function computeRpInfo(year) {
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

export function computeCarryCounterInfo(type, year, depth) {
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

export function addMonthsToDateKey(dateKey, monthsToAdd) {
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

export function computeRfInfo(year, refDateKey) {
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
          const refCheck = startDate || todayKey;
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
    const daysLeft = daysBetweenKeys(todayKey, deadlineKey);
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

export function computeAhInfo(year, refDateKey) {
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

export function computeJfcInfo(year) {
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

export function computeRgOfficialInfo(year, depth) {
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
              daysLeft: ent.deadlineKey ? daysBetweenKeys(todayKey, ent.deadlineKey) : null,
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
    const daysLeft = deadlineKey ? daysBetweenKeys(todayKey, deadlineKey) : null;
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

export function formatMinsHHMM(totalMins) {
  const m = Math.max(0, Math.round(Number(totalMins) || 0));
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${hh}h${String(mm).padStart(2, '0')}`;
}

export function parseHHMMToMinsStrict(str) {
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

export function computeNightOverlapMins(psM, endM) {
  // Milieu de nuit : 00h30-04h30 (30..270) et 24h30-28h30 (1470..1710) si overnight
  const overlap = (a1, a2, b1, b2) => Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));
  return overlap(psM, endM, 30, 270) + overlap(psM, endM, 1470, 1710);
}

export function computeNightPeriodOverlapMins(psM, endM) {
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

export function computeRgEstimate(targetYear, depth) {
  const rh = ensureRhState();
  const cfg = rh.rgEst || makeDefaultRhState().rgEst;
  const year = targetYear || Number(todayKey.slice(0, 4));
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

export function ensureCetState() {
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

export function getCetTransferredOutForYear(year, sourceCode) {
  const cet = ensureCetState();
  const yStr = String(year);
  return cet.transfers
    .filter(tr => tr && tr.year === yStr && (!sourceCode || tr.source === sourceCode))
    .reduce((acc, tr) => acc + (Number(tr.days) || 0), 0);
}

export function computeCetInfo(year) {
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

export function getAllTimeStatusCount(code) {
  let cnt = 0;
  if (state.overrides && typeof state.overrides === 'object') {
    Object.values(state.overrides).forEach(ov => {
      const nd = normalizeDayData(ov);
      if (nd && nd.kind === 'STATUS' && nd.code === code) cnt++;
    });
  }
  return cnt;
}
