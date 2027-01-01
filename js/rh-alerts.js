import { addDays, isRHRPlace, timeToMinutes } from './utils.js';
import { makeDefaultRhState } from './storage.js';

let rhAlertsApi = null;

export function computeRhrAbsenceMinsForReturn(...args) {
  return rhAlertsApi.computeRhrAbsenceMinsForReturn(...args);
}

export function evaluateRhAlertsForDate(...args) {
  return rhAlertsApi.evaluateRhAlertsForDate(...args);
}

export function openRhAlertsViewModal(...args) {
  return rhAlertsApi.openRhAlertsViewModal(...args);
}

export function syncRhAlertsSettingsUI(...args) {
  return rhAlertsApi.syncRhAlertsSettingsUI(...args);
}

export function getTourIntervalMetrics(...args) {
  return rhAlertsApi.getTourIntervalMetrics(...args);
}

export function findMatchingOutboundRhr(...args) {
  return rhAlertsApi.findMatchingOutboundRhr(...args);
}

export function initRhAlertsModule({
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
}) {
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

  const btnRh077El = document.getElementById('btnRh077');
  const rh077ModalEl = document.getElementById('rh077Modal');
  if (btnRh077El && rh077ModalEl) {
    btnRh077El.addEventListener('click', () => {
      syncRhAlertsSettingsUI();
      rh077ModalEl.classList.add('open');
    });
  }

  rhAlertsApi = {
    computeRhrAbsenceMinsForReturn,
    evaluateRhAlertsForDate,
    openRhAlertsViewModal,
    syncRhAlertsSettingsUI,
    getTourIntervalMetrics,
    findMatchingOutboundRhr
  };
}
