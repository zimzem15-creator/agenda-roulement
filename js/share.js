import { DAYS_FULL, DAYS_SHORT_MON } from './constants.js';
import { normalizeTime, formatH, isRHRPlace, fromKey, addDays, toKey, formatDateFR, formatDateShortFR } from './utils.js';
import { formatCompoLine, getDayData } from './roulement.js';

  // =========================================================================
  // 15. PARTAGE (JOURNÉE DÉTAILLÉE EN IMAGE PNG, SEMAINE EN IMAGE PNG, RDV PERSO)
  // =========================================================================
  export async function shareOrCopyText(title, text) {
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
      shareDeps.showToast('Copié dans le presse-papiers');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); shareDeps.showToast('Copié dans le presse-papiers'); } catch (_) {}
      document.body.removeChild(ta);
    }
  }

  export function canvasRoundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  export function canvasDrawPill(ctx, text, x, y, opts) {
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

  export function wrapCanvasText(ctx, text, maxW) {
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

  export async function shareCanvasAsImage(canvas, fileName, title, fallbackText) {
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

  export function formatHourLower(timeStr) {
    const n = normalizeTime(timeStr);
    return n ? n.replace(':', 'h') : '';
  }

  export function getOrderedStepsForTour(t) {
    const steps = shareDeps.sortStepsChronologically(Array.isArray(t && t.steps) ? t.steps : [], t && t.psTime, t && t.overnight);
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

  export function getTourDisplayLines(t) {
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

  export function formatDetailedTourText(dateKey, t) {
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

  export function buildTourCardCanvas(entries) {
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

  export function findLinkedRhrReturnTour(dateKey, tourObj) {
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

  // ----- Partage Semaine (Lundi -> Dimanche + option semaine suivante, en image PNG) -----
  export let shareWeekModal = null;
  export let shareWeekModalTitle = null;
  export let chkShareNextWeek = null;
  export let shareWeekPreview = null;
  export let currentShareWeekMonday = null;

  export function buildDaySummaryLineForShare(dt) {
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

  export function buildShareWeekText(mondayDate, includeNextWeek) {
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

  export function buildWeekCardCanvas(mondayDate, includeNextWeek) {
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
          const isPurple = ['RP', 'CA', 'RM', 'RG', 'AH'].includes(data.code) || shareDeps.isRfStatusCode(data.code);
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

  export function refreshShareWeekPreview() {
    if (!currentShareWeekMonday || !shareWeekPreview) return;
    const incNext = !!(chkShareNextWeek && chkShareNextWeek.checked);
    shareWeekPreview.value = buildShareWeekText(currentShareWeekMonday, incNext);
  }

  export function openShareWeekModal(mondayDate) {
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


let shareDeps = null;

export function initShareModule(deps) {
  shareDeps = deps;
  shareWeekModal = document.getElementById('shareWeekModal');
  shareWeekModalTitle = document.getElementById('shareWeekModalTitle');
  chkShareNextWeek = document.getElementById('chkShareNextWeek');
  shareWeekPreview = document.getElementById('shareWeekPreview');
  const btnDayDetailShare = document.getElementById('btnDayDetailShare');
  if (btnDayDetailShare) {
    btnDayDetailShare.addEventListener('click', () => {
      if (shareDeps.getCurrentDayDetailTemplateCtx() && shareDeps.getCurrentDayDetailTemplateCtx().tourObj) {
        const tObj = shareDeps.getCurrentDayDetailTemplateCtx().tourObj;
        const canvas = buildTourCardCanvas([{ dateKey: '', tour: tObj }]);
        const txt = formatDetailedTourText('', tObj);
        shareCanvasAsImage(canvas, `tournee-${(tObj.code || 'detail').toLowerCase()}.png`, `Tournée ${tObj.code || ''}`, txt);
        return;
      }
      if (!shareDeps.getCurrentDayDetailKey()) return;
      const dateObj = fromKey(shareDeps.getCurrentDayDetailKey());
      let t = shareDeps.getCurrentDayDetailTour();
      if (!t) {
        const d = getDayData(dateObj);
        if (d && d.kind === 'TOURS' && Array.isArray(d.tours) && d.tours.length) t = d.tours[0];
      }
      if (!t) return;

      const linkedRet = findLinkedRhrReturnTour(shareDeps.getCurrentDayDetailKey(), t);
      if (linkedRet) {
        if (shareDeps.getTrainPickerModalTitle()) shareDeps.getTrainPickerModalTitle().textContent = 'Partager la journée (RHR)';
        if (shareDeps.getTrainPickerModalBody()) {
          shareDeps.getTrainPickerModalBody().innerHTML = '';

          const btnOnly = document.createElement('button');
          btnOnly.type = 'button';
          btnOnly.className = 'train-pick-btn';
          btnOnly.innerHTML = `<span>Partager ${t.code || 'cette tournée'} uniquement</span><span class="train-pick-sub">Aller seul</span>`;
          btnOnly.addEventListener('click', () => {
            if (shareDeps.getTrainPickerModal()) shareDeps.getTrainPickerModal().classList.remove('open');
            const canvas = buildTourCardCanvas([{ dateKey: shareDeps.getCurrentDayDetailKey(), tour: t }]);
            const txt = formatDetailedTourText(shareDeps.getCurrentDayDetailKey(), t);
            shareCanvasAsImage(canvas, `tournee-${(t.code || 'aller').toLowerCase()}.png`, `Tournée ${t.code || ''}`, txt);
          });

          const btnBoth = document.createElement('button');
          btnBoth.type = 'button';
          btnBoth.className = 'train-pick-btn';
          btnBoth.innerHTML = `<span>Partager avec le retour (${linkedRet.tour.code || ''})</span><span class="train-pick-sub">Aller + Retour</span>`;
          btnBoth.addEventListener('click', () => {
            if (shareDeps.getTrainPickerModal()) shareDeps.getTrainPickerModal().classList.remove('open');
            const canvas = buildTourCardCanvas([
              { dateKey: shareDeps.getCurrentDayDetailKey(), tour: t },
              { dateKey: linkedRet.dateKey, tour: linkedRet.tour }
            ]);
            const fullTxt = formatDetailedTourText(shareDeps.getCurrentDayDetailKey(), t) + '\n\n' + formatDetailedTourText(linkedRet.dateKey, linkedRet.tour);
            shareCanvasAsImage(canvas, `rhr-${(t.code || 'aller').toLowerCase()}-${(linkedRet.tour.code || 'retour').toLowerCase()}.png`, `Tournées ${t.code || ''} / ${linkedRet.tour.code || ''}`, fullTxt);
          });

          shareDeps.getTrainPickerModalBody().append(btnOnly, btnBoth);
        }
        if (shareDeps.getTrainPickerModal()) shareDeps.getTrainPickerModal().classList.add('open');
        return;
      }

      const canvas = buildTourCardCanvas([{ dateKey: shareDeps.getCurrentDayDetailKey(), tour: t }]);
      const txt = formatDetailedTourText(shareDeps.getCurrentDayDetailKey(), t);
      shareCanvasAsImage(canvas, `tournee-${(t.code || 'jour').toLowerCase()}.png`, `Tournée ${t.code || ''}`, txt);
    });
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
        shareDeps.showToast('Semaine copiée');
      } catch (e) {
        shareWeekPreview.select();
        try { document.execCommand('copy'); shareDeps.showToast('Semaine copiée'); } catch (_) {}
      }
    });
  }

  // ----- Partage RDV perso / Choses à faire (puce bleue) -----
  const btnNoteShareSelected = document.getElementById('btnNoteShareSelected');
  if (btnNoteShareSelected) {
    btnNoteShareSelected.addEventListener('click', () => {
      if (!shareDeps.getCurrentNoteViewKey() || !shareDeps.getNoteViewModalBody()) return;
      const list = shareDeps.getDayNotesList(shareDeps.getCurrentNoteViewKey());
      const checkedIdxs = Array.from(shareDeps.getNoteViewModalBody().querySelectorAll('.note-item-chk:checked'))
        .map(c => Number(c.dataset.noteIdx))
        .filter(i => !isNaN(i) && list[i]);

      if (!checkedIdxs.length) {
        shareDeps.showToast('Sélectionne au moins un élément à partager');
        return;
      }

      const header = formatDateFR(shareDeps.getCurrentNoteViewKey()).toUpperCase();
      const body = checkedIdxs.map(i => `• ${list[i]}`).join('\n');
      shareOrCopyText(`Rendez-vous du ${formatDateShortFR(shareDeps.getCurrentNoteViewKey())}`, `${header}\n${body}`);
    });
  }
}
