  // ---------- per-slide share cards — dedicated 1080×1920 canvas renderer, one card per page
  (function(){
    var btn = document.getElementById('shareSlideBtn'), toast = document.getElementById('cardToast');
    if(!btn) return;
    var W = 1080, H = 1920, L = 88, R = 992, CW = R - L, FG = '#f2f1ea', MONO = 'ui-monospace,Menlo,Consolas,monospace';
    var PIX = '"Geist Pixel","Courier New",monospace';
    var KEY = { lime: '#d8ff3e', lilac: '#b3a8ff', coral: '#ff9788' };
    var SITE = (EXTRA.reel && EXTRA.reel.site) || 'ai-agent-wrapped.pages.dev';
    function rgba(hex, a){
      var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')); if(!m) return hex || 'rgba(255,255,255,1)';
      var n = parseInt(m[1], 16);
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
    }
    function fmtInt(n){ return Math.round(Number(n) || 0).toLocaleString('en-US'); }
    function fmtTok(n){
      n = Number(n) || 0;
      if(n >= 1e12) return (n / 1e12).toFixed(2) + 'T';
      if(n >= 1e9) return (n / 1e9).toFixed(1) + 'B';
      if(n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
      if(n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
      return String(Math.round(n));
    }
    function fmtPct(n){ var r = Math.round((Number(n) || 0) * 10) / 10; return (Math.abs(r - Math.round(r)) < 0.05 ? String(Math.round(r)) : r.toFixed(1)) + '%'; }
    function txt(slide, sel){ var el = slide.querySelector(sel); return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
    var ctxRef = null;
    function fitSize(text, start, maxW, weight){
      var s = start; ctxRef.font = (weight || '400') + ' ' + s + 'px ' + PIX;
      while(s > 22 && ctxRef.measureText(String(text == null ? '' : text)).width > maxW){ s -= 2; ctxRef.font = (weight || '400') + ' ' + s + 'px ' + PIX; }
      return s;
    }
    function panel(ctx, x, y, w, h, r, fill, stroke){
      ctx.fillStyle = fill || 'rgba(8,11,20,.72)'; rounded(ctx, x, y, w, h, r || 24); ctx.fill();
      if(stroke !== false){ ctx.strokeStyle = stroke || 'rgba(255,255,255,.14)'; ctx.lineWidth = 2; rounded(ctx, x, y, w, h, r || 24); ctx.stroke(); }
    }
    function makeTracked(ctx, text, x, y, sp){ return tracked(ctx, String(text == null ? '' : text), x, y, sp); }
    function wrapLines(ctx, text, maxW){
      var words = String(text || '').replace(/\s+/g, ' ').trim().split(' '), lines = [], line = '';
      for(var i = 0; i < words.length; i++){
        var w = words[i]; if(!w) continue;
        var test = line ? line + ' ' + w : w;
        if(ctx.measureText(test).width <= maxW){ line = test; continue; }
        if(line) lines.push(line);
        line = '';
        if(ctx.measureText(w).width <= maxW){ line = w; continue; }
        var part = '';
        for(var j = 0; j < w.length; j++){ var t2 = part + w[j]; if(ctx.measureText(t2).width > maxW && part){ lines.push(part); part = w[j]; } else part = t2; }
        line = part;
      }
      if(line) lines.push(line);
      return lines;
    }
    function bodyText(ctx, text, x, y, maxW, font, color, lineH, maxLines){
      ctx.font = font; ctx.fillStyle = color || 'rgba(242,241,234,.78)'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      var lines = wrapLines(ctx, text, maxW), lim = maxLines || 4;
      if(lines.length > lim){ lines = lines.slice(0, lim); lines[lim - 1] = lines[lim - 1].replace(/\s+\S*$/, '') + '…'; }
      for(var i = 0; i < lines.length; i++) ctx.fillText(lines[i], x, y + i * lineH);
      return y + Math.max(0, lines.length - 1) * lineH;
    }
    function pixLines(ctx, text, x, y, maxW, start, color, lineH, maxLines){
      ctx.font = '400 ' + start + 'px ' + PIX; ctx.fillStyle = color || FG; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      var lines = wrapLines(ctx, text, maxW), lim = maxLines || 2, size = start;
      if(lines.length > lim){ lines = lines.slice(0, lim); lines[lim - 1] = lines[lim - 1].replace(/\s+\S*$/, '') + '…'; }
      for(var i = 0; i < lines.length; i++){
        var s = fitSize(lines[i], size, maxW); ctx.font = '400 ' + s + 'px ' + PIX; ctx.fillText(lines[i], x, y + i * (lineH || size * 1.05));
      }
      return y + (lines.length - 1) * (lineH || size * 1.05);
    }
    function base(ctx, theme, label, kicker){
      ctxRef = ctx;
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      drawSummaryBg(ctx, theme);
      var key = KEY[theme] || KEY.lime;
      ctx.fillStyle = key; ctx.fillRect(L, 88, 58, 6);
      ctx.fillStyle = 'rgba(242,241,234,.62)'; ctx.font = '700 25px ' + MONO; tracked(ctx, 'AI AGENT WRAPPED · ' + META.year, L, 142, 2.2);
      ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(242,241,234,.5)'; ctx.font = '700 25px ' + MONO; ctx.fillText(String(label || '').toUpperCase(), R, 142); ctx.textAlign = 'left';
      if(kicker){ ctx.fillStyle = key; ctx.font = '700 30px ' + MONO; tracked(ctx, String(kicker).toUpperCase(), L, 300, 3.6); }
      return key;
    }
    function footer(ctx, label){
      ctx.textAlign = 'left'; ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(5,6,12,.58)'; ctx.fillRect(0, 1730, W, 190);
      ctx.fillStyle = 'rgba(242,241,234,.18)'; ctx.fillRect(L, 1752, CW, 2);
      ctx.fillStyle = 'rgba(242,241,234,.62)'; ctx.font = '700 23px ' + MONO; tracked(ctx, 'AI AGENT WRAPPED · ' + META.year, L, 1806, 2.2);
      ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(242,241,234,.5)'; ctx.font = '700 23px ' + MONO; ctx.fillText(String(label || '').toUpperCase(), R, 1806); ctx.textAlign = 'left';
      var cta = 'beat my score · ' + SITE;
      ctx.fillStyle = hexA('#d8ff3e', .9); ctx.font = '700 23px ' + MONO;
      var cw = trackedWidth(ctx, cta, 2.0); tracked(ctx, cta, (W - cw) / 2, 1872, 2.0);
    }
    function statTile(ctx, x, y, w, h, label, value, color){
      panel(ctx, x, y, w, h, 24);
      ctx.fillStyle = color || KEY.lime; rounded(ctx, x + 24, y + 28, 7, 22, 4); ctx.fill();
      ctx.fillStyle = 'rgba(242,241,234,.64)'; ctx.font = '700 23px ' + MONO; tracked(ctx, String(label).toUpperCase(), x + 42, y + 47, 1.9);
      var s = fitSize(value, Math.min(62, h - 40), w - 48); ctx.fillStyle = color || FG; ctx.font = '400 ' + s + 'px ' + PIX; ctx.fillText(String(value), x + 24, y + h - 30);
    }
    function statGrid(ctx, tiles, startY, cols, tileH){
      cols = cols || 2; tileH = tileH || 156;
      var gap = 18, colW = (CW - (cols - 1) * gap) / cols;
      tiles.forEach(function(t, i){ var c = i % cols, r = Math.floor(i / cols); statTile(ctx, L + c * (colW + gap), startY + r * (tileH + 16), colW, tileH, t.label, t.value, t.color); });
      return startY + Math.ceil(tiles.length / cols) * (tileH + 16);
    }
    function splitBar(ctx, y, items, h){
      var sum = 0; items.forEach(function(t){ sum += Math.max(0, t.share || 0); });
      var x = L;
      items.forEach(function(t, i){
        var share = Math.max(0, t.share || 0) / (sum || 1);
        var w = i === items.length - 1 ? Math.max(10, R - x) : Math.max(10, Math.round(CW * share));
        ctx.fillStyle = t.color; rounded(ctx, x, y, Math.max(6, w - 5), h || 26, 8); ctx.fill(); x += w;
      });
    }
    function rows(ctx, list, startY, opts){
      opts = opts || {};
      var y = startY, rowH = opts.rowH || 62, colorDefault = opts.color || FG;
      list.forEach(function(t){
        if(t.color){ ctx.fillStyle = t.color; rounded(ctx, L, y - 26, 16, 16, 4); ctx.fill(); }
        var tx = t.color ? L + 28 : L;
        var ns = fitSize(t.label, opts.size || 40, CW * .56); ctx.fillStyle = colorDefault; ctx.font = '400 ' + ns + 'px ' + PIX; ctx.fillText(String(t.label), tx, y);
        ctx.textAlign = 'right';
        if(t.pct){ ctx.fillStyle = hexA(FG, .92); ctx.font = '400 ' + (opts.size || 40) + 'px ' + PIX; ctx.fillText(String(t.value), R - 140, y); ctx.fillStyle = t.color || KEY.lime; ctx.fillText(String(t.pct), R, y); }
        else { ctx.fillStyle = t.valueColor || colorDefault; ctx.font = '400 ' + (opts.size || 40) + 'px ' + PIX; ctx.fillText(String(t.value), R, y); }
        ctx.textAlign = 'left';
        if(t.sub){ ctx.fillStyle = 'rgba(242,241,234,.56)'; ctx.font = '400 26px ' + MONO; ctx.fillText(String(t.sub), tx, y + 32); y += 32; }
        y += rowH;
      });
      return y;
    }
    function toolItems(max){
      var bt = WRAPPED.totals.by_tool || {}, ids = Object.keys(bt).sort(function(a, b){ return (bt[b].tokens || 0) - (bt[a].tokens || 0); });
      var total = ids.reduce(function(s, id){ return s + (bt[id].tokens || 0); }, 0) || 1;
      var rowsOut = [], shown = ids.slice(0, max || 4);
      shown.forEach(function(id){ var t = bt[id]; rowsOut.push({ label: t.label, value: fmtTok(t.tokens), pct: fmtPct((t.tokens || 0) / total * 100), color: t.color || KEY.lime, share: (t.tokens || 0) / total }); });
      if(ids.length > shown.length){
        var rest = ids.slice(shown.length), tok = rest.reduce(function(s, id){ return s + (bt[id].tokens || 0); }, 0);
        rowsOut.push({ label: '+' + rest.length + ' more', value: fmtTok(tok), pct: fmtPct(tok / total * 100), color: '#8a8da0', share: tok / total });
      }
      return rowsOut;
    }
    function cardCover(ctx, slide){
      var t = WRAPPED.totals, ids = Object.keys(t.by_tool || {}).sort(function(a, b){ return (t.by_tool[b].tokens || 0) - (t.by_tool[a].tokens || 0); });
      var key = base(ctx, 'lime', 'YEAR IN REVIEW', 'YOUR YEAR IN AI');
      var name = txt(slide, '.cover-hey b');
      var y = 430;
      if(name){ ctx.fillStyle = key; ctx.font = '400 56px ' + PIX; ctx.fillText('hey, ' + name + '.', L, y); y += 140; }
      var s = fitSize('your year in', 140, CW); ctx.fillStyle = FG; ctx.font = '400 ' + s + 'px ' + PIX; ctx.fillText('your year in', L - 6, y + 130);
      var g = ctx.createLinearGradient(L, 0, L + 700, 0); g.addColorStop(0, '#9d8cff'); g.addColorStop(.55, '#ff6fb2'); g.addColorStop(1, '#5fe3ff');
      ctx.fillStyle = g; ctx.fillText('AI.', L - 6, y + 250);
      var labels = ids.map(function(id){ return t.by_tool[id].label; });
      bodyText(ctx, fmtTok(t.tokens) + ' tokens across ' + labels.join(', ') + '.', L, y + 335, CW, '400 30px ' + MONO, 'rgba(242,241,234,.72)', 40, 2);
      statGrid(ctx, [
        { label: 'ACTIVE MONTHS', value: String(t.active_months), color: key },
        { label: 'ACTIVE DAYS', value: fmtInt(t.active_days), color: '#5fe3ff' },
        { label: 'SESSIONS', value: fmtInt(t.sessions), color: '#ff9f8f' }
      ], y + 410, 3, 150);
      footer(ctx, 'YEAR IN REVIEW');
    }
    function cardOdometer(ctx, slide){
      var t = WRAPPED.totals, key = base(ctx, 'lime', 'ODOMETER', txt(slide, '.eyebrow span:last-child') || 'THIS YEAR YOU SPENT');
      var odo = txt(slide, '#odoNum') || fmtInt(t.tokens);
      var s = fitSize(odo, 176, CW + 8); ctx.fillStyle = key; ctx.font = '400 ' + s + 'px ' + PIX; ctx.fillText(odo, L - 8, 555);
      ctx.fillStyle = FG; ctx.font = '400 54px ' + PIX; ctx.fillText('tokens', L - 2, 640);
      bodyText(ctx, txt(slide, '#odoSub') || ('tokens with ' + Object.keys(t.by_tool).map(function(k){ return t.by_tool[k].label; }).join(', ') + '.'), L, 710, CW, '400 28px ' + MONO, 'rgba(242,241,234,.68)', 38, 2);
      var items = toolItems(4);
      splitBar(ctx, 810, items, 28);
      rows(ctx, items, 930, { rowH: 66, size: 40 });
      footer(ctx, 'ODOMETER');
    }
    function cardTimemachine(ctx, slide){
      var key = base(ctx, 'lime', 'TIME MACHINE', 'A VERY FUN FACT');
      var year = txt(slide, '#tmYear'), era = txt(slide, '#tmEra'), big = txt(slide, '#tmBig'), body = txt(slide, '#tmBody'), src = txt(slide, '#tmSrc');
      ctx.font = '400 36px ' + MONO;
      var bodyLines = Math.max(1, Math.min(8, wrapLines(ctx, body, CW - 72).length));
      ctx.font = '400 26px ' + MONO;
      var srcLines = Math.max(1, Math.min(2, wrapLines(ctx, src, CW - 72).length));
      var bodyY = 760, endY = bodyY + (bodyLines - 1) * 52, srcY = endY + 76;
      var panelH = (srcY - 350) + (srcLines - 1) * 34 + 62;
      panel(ctx, L, 350, CW, Math.min(1300, panelH), 30);
      ctx.fillStyle = key; ctx.font = '400 82px ' + PIX; ctx.fillText(year || '—', L + 34, 458);
      ctx.fillStyle = 'rgba(242,241,234,.62)'; ctx.font = '700 26px ' + MONO; tracked(ctx, (era || '').toUpperCase(), L + 36, 506, 2.4);
      var bs = fitSize(big, 138, CW - 68); ctx.fillStyle = key; ctx.font = '400 ' + bs + 'px ' + PIX; ctx.fillText(big || '', L + 30, 668);
      bodyText(ctx, body, L + 36, bodyY, CW - 72, '400 36px ' + MONO, 'rgba(242,241,234,.86)', 52, 8);
      bodyText(ctx, src, L + 36, srcY, CW - 72, '400 26px ' + MONO, 'rgba(242,241,234,.54)', 34, srcLines);
      footer(ctx, 'TIME MACHINE');
    }
    function cardFirstPrompt(ctx, slide){
      var key = base(ctx, 'lilac', 'FIRST SESSION', 'WHERE IT STARTED');
      var f = EXTRA.first || {}, date = f.dateLabel || txt(slide, '.eyebrow span:last-child');
      panel(ctx, L, 360, CW, 1120, 30);
      ctx.fillStyle = 'rgba(242,241,234,.4)'; rounded(ctx, L + 32, 398, 12, 12, 6); ctx.fill(); rounded(ctx, L + 54, 398, 12, 12, 6); ctx.fill(); rounded(ctx, L + 76, 398, 12, 12, 6); ctx.fill();
      ctx.fillStyle = key; ctx.font = '400 70px ' + PIX; ctx.fillText(date || 'First session', L + 32, 560);
      ctx.fillStyle = 'rgba(242,241,234,.62)'; ctx.font = '700 26px ' + MONO; tracked(ctx, 'YOUR FIRST SESSION · ' + META.year, L + 36, 622, 2.4);
      ctx.fillStyle = key; ctx.font = '400 54px ' + PIX; ctx.fillText('$ ' + (f.command || ''), L + 32, 748);
      bodyText(ctx, txt(slide, '.term-after .l2') || (fmtTok(WRAPPED.totals.tokens) + ' tokens later.'), L + 32, 840, CW - 64, '400 46px ' + PIX, FG, 58, 3);
      bodyText(ctx, 'Every card in this deck started from one local session.', L + 36, 1000, CW - 72, '400 28px ' + MONO, 'rgba(242,241,234,.58)', 40, 3);
      footer(ctx, 'FIRST SESSION');
    }
    function cardLifeline(ctx, slide){
      var key = base(ctx, 'lilac', 'YEAR IN PIXELS', 'YOUR YEAR IN PIXELS');
      var days = WRAPPED.days || {}, dates = Object.keys(days).sort();
      var active = dates.length, first = dates[0] || (EXTRA.yip && EXTRA.yip.first), last = dates[dates.length - 1] || (EXTRA.yip && EXTRA.yip.last);
      var s = fitSize(String(active), 180, CW * .55); ctx.fillStyle = key; ctx.font = '400 ' + s + 'px ' + PIX; ctx.fillText(String(active), L - 8, 555);
      ctx.fillStyle = FG; ctx.font = '400 60px ' + PIX; ctx.fillText('days active', L - 2, 642);
      bodyText(ctx, fmtTok(WRAPPED.totals.tokens) + ' tokens · ' + (first || '') + ' → ' + (last || '') + (EXTRA.yip && EXTRA.yip.streakDays >= 2 ? ' · ' + EXTRA.yip.streakDays + ' day streak' : ''), L, 715, CW, '400 28px ' + MONO, 'rgba(242,241,234,.68)', 38, 2);
      // weekly bars from daily map
      var buckets = [], max = 0;
      if(dates.length){
        var d0 = new Date(dates[0] + 'T00:00:00Z').getTime(), dayMs = 86400000;
        var wk0 = d0 - ((new Date(d0).getUTCDay() + 6) % 7) * dayMs;
        dates.forEach(function(ds){ var t = new Date(ds + 'T00:00:00Z').getTime(); var wi = Math.floor((t - wk0) / (7 * dayMs)); buckets[wi] = (buckets[wi] || 0) + Number(days[ds] || 0); });
        buckets.forEach(function(v){ if(v > max) max = v; });
      }
      panel(ctx, L, 810, CW, 690, 30);
      ctx.fillStyle = 'rgba(242,241,234,.62)'; ctx.font = '700 24px ' + MONO; tracked(ctx, 'ONE BAR = 1 WEEK', L + 32, 862, 2.2);
      ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(242,241,234,.5)'; ctx.fillText(String(buckets.length) + ' WEEKS', R - 32, 862); ctx.textAlign = 'left';
      var n = buckets.length || 1, bw = (CW - 64) / n, baseY = 1420, chartH = 440;
      for(var i = 0; i < n; i++){
        var v = buckets[i] || 0, h = v > 0 ? Math.max(6, Math.round(v / (max || 1) * chartH)) : 3;
        ctx.fillStyle = v > 0 ? rgba('#5fe3ff', .85) : 'rgba(255,255,255,.1)';
        rounded(ctx, L + 32 + i * bw, baseY - h, Math.max(3, bw - 3), h, 3); ctx.fill();
      }
      ctx.fillStyle = 'rgba(242,241,234,.15)'; ctx.fillRect(L + 32, baseY + 1, CW - 64, 2);
      ctx.fillStyle = 'rgba(242,241,234,.58)'; ctx.font = '700 24px ' + MONO; tracked(ctx, (first || '').toUpperCase(), L + 32, 1474, 2.0);
      ctx.textAlign = 'right'; ctx.fillText((last || '').toUpperCase(), R - 32, 1474); ctx.textAlign = 'left';
      footer(ctx, 'YEAR IN PIXELS');
    }
    function cardHours(ctx, slide){
      var key = base(ctx, 'lilac', 'HOURS ON THE CLOCK', txt(slide, '.eyebrow span:last-child') || 'HOW LONG WERE YOUR AGENTS ON?');
      var span = WRAPPED.session_span || {};
      var hrs = (span.hours_union != null) ? String(Math.round(span.hours_union * 10) / 10) : (txt(slide, '.hours-big') || '').replace(/hours$/i, '').trim();
      var s = fitSize(hrs, 190, CW * .7); ctx.fillStyle = key; ctx.font = '400 ' + s + 'px ' + PIX; ctx.fillText(hrs, L - 8, 555);
      ctx.fillStyle = FG; ctx.font = '400 60px ' + PIX; ctx.fillText('hours on the clock', L - 2, 642);
      var daysLbl = span.days_union != null ? (String(Math.round(span.days_union * 10) / 10) + ' days open') : txt(slide, '.ans-tok');
      bodyText(ctx, daysLbl + ' · with a session open, at least one of your agents was working.', L, 720, CW, '400 28px ' + MONO, 'rgba(242,241,234,.68)', 38, 2);
      panel(ctx, L, 860, CW, 360, 30);
      ctx.fillStyle = 'rgba(242,241,234,.62)'; ctx.font = '700 25px ' + MONO; tracked(ctx, 'WALL-CLOCK TIME WITH A SESSION OPEN', L + 34, 922, 2.2);
      bodyText(ctx, span.definition || txt(slide, '.ans-note') || 'Not focused work time — just time an agent was on.', L + 34, 976, CW - 68, '400 30px ' + MONO, 'rgba(242,241,234,.76)', 42, 4);
      footer(ctx, 'HOURS ON THE CLOCK');
    }
    function cardRelay(ctx, slide){
      var key = base(ctx, 'lilac', 'TOP MODEL', 'WHO YOU LEANED ON');
      var models = (WRAPPED.leaderboards && WRAPPED.leaderboards.top_models) || [];
      var top = models[0] || { name: txt(slide, '.tm-top .pix') || 'unknown', share_pct: 0 };
      var ns = fitSize(top.name, 112, CW * .8); ctx.fillStyle = key; ctx.font = '400 ' + ns + 'px ' + PIX; ctx.fillText(top.name, L - 4, 540);
      ctx.fillStyle = FG; ctx.font = '400 70px ' + PIX; ctx.fillText(fmtPct(top.share_pct), L - 2, 636);
      ctx.fillStyle = 'rgba(242,241,234,.6)'; ctx.font = '700 28px ' + MONO; tracked(ctx, 'OF EVERYTHING YOU RAN', L + 4, 692, 2.4);
      var colors = [key, '#5fe3ff', '#ffd24f', '#ff9f8f', '#ff6fb5', '#c8f6a0'];
      var sum = models.reduce(function(s, m){ return s + (m.tokens || 0); }, 0) || 1;
      var items = models.slice(0, 5).map(function(m, i){ return { label: m.name, value: fmtTok(m.tokens), pct: fmtPct(m.share_pct), color: colors[i % colors.length], share: (m.tokens || 0) / sum }; });
      if(items.length){ splitBar(ctx, 800, items, 28); rows(ctx, items, 920, { rowH: 82, size: 42 }); }
      footer(ctx, 'TOP MODEL');
    }
    function cardTopProjects(ctx, slide){
      var key = base(ctx, 'lilac', 'TOP PROJECTS', 'WHERE YOUR TOKENS WENT');
      var projects = (WRAPPED.leaderboards && WRAPPED.leaderboards.top_projects) || [];
      var top = projects[0];
      if(top){
        var ns = fitSize(top.name, 124, CW); ctx.fillStyle = key; ctx.font = '400 ' + ns + 'px ' + PIX; ctx.fillText(top.name, L - 4, 540);
        ctx.fillStyle = FG; ctx.font = '400 58px ' + PIX; ctx.fillText(fmtPct(top.share_pct) + ' of your year', L - 2, 632);
      }
      var colors = [key, '#5fe3ff', '#ffd24f', '#ff9f8f', '#ff6fb5'];
      var items = projects.slice(0, 5).map(function(p, i){ return { label: p.name, value: fmtTok(p.tokens), pct: fmtPct(p.share_pct), color: colors[i % colors.length], share: (p.share_pct || 0) / 100 }; });
      if(items.length){ splitBar(ctx, 760, items, 26); rows(ctx, items, 880, { rowH: 80, size: 40 }); }
      footer(ctx, 'TOP PROJECTS');
    }
    function cardReceipts(ctx, slide){
      var key = base(ctx, 'coral', 'RECEIPTS', "A FEW NUMBERS WE DIDN'T WANT TO LEAVE OUT");
      var tiles = [];
      Array.prototype.slice.call(slide.querySelectorAll('.rc')).slice(0, 6).forEach(function(el){
        var v = (el.querySelector('b') || {}).textContent || '', l = (el.querySelector('span') || {}).textContent || '';
        tiles.push({ label: l.trim(), value: v.trim(), color: tiles.length === 0 ? key : (tiles.length % 2 ? '#5fe3ff' : '#ffd24f') });
      });
      statGrid(ctx, tiles, 390, 2, 176);
      footer(ctx, 'RECEIPTS');
    }
    function cardChat(ctx, slide){
      var key = base(ctx, 'coral', 'GROUP CHAT', 'IF YOUR AGENTS HAD A GROUP CHAT');
      var members = Object.keys(WRAPPED.totals.by_tool || {});
      var s = fitSize(String(members.length), 180, CW * .4); ctx.fillStyle = key; ctx.font = '400 ' + s + 'px ' + PIX; ctx.fillText(String(members.length), L - 8, 555);
      ctx.fillStyle = FG; ctx.font = '400 60px ' + PIX; ctx.fillText(members.length === 1 ? 'agent in one chat' : 'agents in one chat', L - 2, 642);
      var items = toolItems(4);
      rows(ctx, items, 800, { rowH: 74, size: 42 });
      var note = txt(slide, '.gc-note');
      if(note){ panel(ctx, L, 1260, CW, 260, 26, 'rgba(8,11,20,.66)'); bodyText(ctx, note, L + 30, 1324, CW - 60, '400 32px ' + MONO, 'rgba(242,241,234,.82)', 44, 4); }
      footer(ctx, 'GROUP CHAT');
    }
    function cardIceberg(ctx, slide){
      var key = base(ctx, 'coral', 'THE ICEBERG', 'A SMALL CONFESSION');
      var bd = (WRAPPED.totals && WRAPPED.totals.breakdown_known_tools) || {};
      var cache = txt(slide, '.ice-pct') || fmtPct(bd.cache_read_share_pct || 0);
      var fresh = txt(slide, '.ice-callout b') || fmtPct(bd.fresh_share_pct || 0);
      var s = fitSize(cache, 176, CW * .7); ctx.fillStyle = key; ctx.font = '400 ' + s + 'px ' + PIX; ctx.fillText(cache, L - 8, 555);
      ctx.fillStyle = FG; ctx.font = '400 60px ' + PIX; ctx.fillText('cache reads', L - 2, 642);
      bodyText(ctx, 'your own context, read back to the model.', L, 710, CW, '400 28px ' + MONO, 'rgba(242,241,234,.68)', 38, 2);
      statGrid(ctx, [
        { label: 'FRESH', value: fresh, color: '#5fe3ff' },
        { label: 'INPUT · OUTPUT · REASONING', value: fmtTok((bd.input || 0) + (bd.output || 0) + (bd.reasoning || 0)), color: '#ffd24f' }
      ], 860, 2, 160);
      var scope = txt(slide, '.ice-scope');
      if(scope) bodyText(ctx, scope, L, 1130, CW, '400 28px ' + MONO, 'rgba(242,241,234,.58)', 40, 5);
      footer(ctx, 'THE ICEBERG');
    }
    function cardPrice(ctx, slide){
      var key = base(ctx, 'coral', 'PRICE TAG', 'WHAT YOUR TOKENS WERE WORTH');
      var usd = txt(slide, '.pt-usd') || '$0', local = txt(slide, '.pt-inr');
      var s = fitSize(usd, 190, CW + 8); ctx.fillStyle = key; ctx.font = '400 ' + s + 'px ' + PIX; ctx.fillText(usd, L - 8, 555);
      var y = 650;
      if(local){ var ls = fitSize(local, 86, CW); ctx.fillStyle = FG; ctx.font = '400 ' + ls + 'px ' + PIX; ctx.fillText(local, L - 4, y); y += 62; }
      ctx.fillStyle = 'rgba(242,241,234,.8)'; ctx.font = '400 42px ' + PIX; ctx.fillText('worth of AI at API list prices', L - 2, y + 26);
      y += 110;
      panel(ctx, L, y, CW, 260, 28);
      ctx.fillStyle = key; rounded(ctx, L + 30, y + 34, 7, 24, 4); ctx.fill();
      ctx.fillStyle = 'rgba(242,241,234,.64)'; ctx.font = '700 24px ' + MONO; tracked(ctx, "WHAT THAT COULD'VE BOUGHT", L + 50, y + 56, 2.2);
      var what = txt(slide, '#ptWhat') || '', how = txt(slide, '#ptHow') || '';
      var ws = fitSize(what, 64, CW - 60); ctx.fillStyle = FG; ctx.font = '400 ' + ws + 'px ' + PIX; ctx.fillText(what, L + 30, y + 142);
      ctx.fillStyle = 'rgba(242,241,234,.62)'; ctx.font = '400 30px ' + MONO; ctx.fillText(how, L + 32, y + 208);
      var foot = txt(slide, '.pt-foot');
      if(foot) bodyText(ctx, foot, L, y + 340, CW, '400 26px ' + MONO, 'rgba(242,241,234,.56)', 36, 5);
      footer(ctx, 'PRICE TAG');
    }
    function cardCorp(ctx, slide){
      var key = base(ctx, 'lime', 'SUBAGENT CALENDAR', "YOU DIDN'T DO IT ALONE");
      var num = txt(slide, '#corpNum') || '0', cap = txt(slide, '#corpCap');
      var s = fitSize(num, 168, CW * .75); ctx.fillStyle = key; ctx.font = '400 ' + s + 'px ' + PIX; ctx.fillText(num, L - 8, 555);
      bodyText(ctx, cap || 'tokens came from subagents.', L, 640, CW, '400 36px ' + PIX, FG, 48, 2);
      var cells = Array.prototype.slice.call(slide.querySelectorAll('.hc'));
      if(cells.length){
        panel(ctx, L, 790, CW, 710, 30);
        ctx.fillStyle = 'rgba(242,241,234,.62)'; ctx.font = '700 24px ' + MONO; tracked(ctx, 'SUBAGENTS PER DAY', L + 32, 850, 2.2);
        var maxC = 0, maxR = 0; cells.forEach(function(c){ maxC = Math.max(maxC, parseInt(c.getAttribute('data-col'), 10) || 0); maxR = Math.max(maxR, parseInt(c.getAttribute('data-row'), 10) || 0); });
        var cols = maxC + 1, rws = maxR + 1, padX = 32, padTop = 890, availW = CW - padX * 2, availH = 420;
        var cell = Math.max(6, Math.min(24, Math.floor(Math.min(availW / cols, availH / rws)) - 3));
        var ox = L + padX, oy = padTop + (availH - (rws * (cell + 3))) / 2;
        var lvCols = [ 'rgba(255,255,255,.07)', 'rgba(216,255,62,.24)', 'rgba(216,255,62,.42)', 'rgba(216,255,62,.62)', 'rgba(216,255,62,.82)', '#d8ff3e' ];
        cells.forEach(function(c){
          var cc = parseInt(c.getAttribute('data-col'), 10) || 0, rr = parseInt(c.getAttribute('data-row'), 10) || 0, lv = 0;
          var cm = /\blv(\d+)\b/.exec(c.className); if(cm) lv = parseInt(cm[1], 10) || 0;
          ctx.fillStyle = lvCols[Math.max(0, Math.min(5, lv))]; rounded(ctx, ox + cc * (cell + 3), oy + rr * (cell + 3), cell, cell, Math.max(2, cell * .2)); ctx.fill();
        });
      }
      var sub = txt(slide, '.cl-sub'), dir = txt(slide, '.cl-dir');
      if(sub || dir){ bodyText(ctx, [sub, dir].filter(Boolean).join('   ·   '), L + 32, 1444, CW - 64, '400 27px ' + MONO, 'rgba(242,241,234,.68)', 38, 2); }
      footer(ctx, 'SUBAGENT CALENDAR');
    }
    function cardPersona(ctx, slide){
      var key = base(ctx, 'lime', 'PERSONA', 'YOUR PERSONA · FROM YOUR HABITS');
      var verdict = txt(slide, '#prVerdict') || 'Your persona.', sub = txt(slide, '#prSub'), label = txt(slide, '#prLabel'), pct = txt(slide, '#prPct');
      var vs = fitSize(verdict, 120, CW); ctx.fillStyle = key; ctx.font = '400 ' + vs + 'px ' + PIX; ctx.fillText(verdict, L - 4, 550);
      var endY = bodyText(ctx, sub, L, 650, CW, '400 35px ' + MONO, 'rgba(242,241,234,.84)', 48, 5);
      if(label || pct){ ctx.fillStyle = 'rgba(242,241,234,.6)'; ctx.font = '700 27px ' + MONO; tracked(ctx, label.toUpperCase(), L + 2, endY + 90, 2.4); ctx.textAlign = 'right'; ctx.fillStyle = key; ctx.font = '400 54px ' + PIX; ctx.fillText(pct, R, endY + 96); ctx.textAlign = 'left'; }
      var badges = Array.prototype.slice.call(slide.querySelectorAll('.pr-badge')).slice(0, 6).map(function(b, i){
        return { label: txt(b, '.pr-badge-name'), value: txt(b, '.pr-badge-pct'), color: i === 0 ? key : ['#5fe3ff', '#ffd24f', '#ff9f8f', '#ff6fb5', '#c8f6a0'][i % 5] };
      });
      if(badges.length) statGrid(ctx, badges, Math.min(1260, endY + 180), 2, 130);
      footer(ctx, 'PERSONA');
    }
    function cardEnding(ctx, slide){
      var key = base(ctx, 'lime', "THAT'S A WRAP", "THAT'S A WRAP");
      var name = (slide.querySelector('.ending-title .grad') || {}).textContent || '';
      var line = 'that’s a wrap' + (name ? ',' : '.');
      var s = fitSize(line, 112, CW); ctx.fillStyle = FG; ctx.font = '400 ' + s + 'px ' + PIX; ctx.fillText(line, L - 4, 500);
      if(name){ var ns = fitSize(name + '.', 140, CW); ctx.fillStyle = key; ctx.font = '400 ' + ns + 'px ' + PIX; ctx.fillText(name + '.', L - 6, 650); }
      var sub = txt(slide, '.ending-sub');
      if(sub) bodyText(ctx, sub, L, 760, CW, '400 34px ' + MONO, 'rgba(242,241,234,.8)', 46, 2);
      footer(ctx, "THAT'S A WRAP");
    }
    function cardShare(ctx, slide){
      // export the active Picture story page (defaults to page 1)
      drawSummaryReel(ctx);
      return true;
    }
    var BUILDERS = {
      'slide-cover': cardCover, 'slide-odometer': cardOdometer, 'slide-timemachine': cardTimemachine,
      'slide-firstprompt': cardFirstPrompt, 'slide-lifeline': cardLifeline, 'slide-hours': cardHours,
      'slide-relay': cardRelay, 'slide-topprojects': cardTopProjects, 'slide-receipts': cardReceipts,
      'slide-chat': cardChat, 'slide-iceberg': cardIceberg, 'slide-price': cardPrice,
      'slide-corp': cardCorp, 'slide-persona': cardPersona, 'slide-ending': cardEnding, 'slide-share': cardShare
    };
    function activeSlide(){
      if(typeof slides !== 'undefined' && typeof idx !== 'undefined' && slides[idx]) return slides[idx];
      var list = Array.prototype.slice.call(document.querySelectorAll('.slide'));
      var cur = list.filter(function(s){ return s.getAttribute('aria-hidden') === 'false'; })[0];
      return cur || list[0];
    }
    function showToast(msg){
      if(!toast) return;
      toast.textContent = msg;
      toast.classList.add('show');
      clearTimeout(showToast._t);
      showToast._t = setTimeout(function(){ toast.classList.remove('show'); }, 1900);
    }
    function resetBtn(){
      btn.disabled = false; btn.classList.remove('busy', 'done'); btn.removeAttribute('aria-busy');
    }
    function download(blob, name){
      var url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function(){ URL.revokeObjectURL(url); }, 5000);
    }
    function exportCurrent(){
      var slide = activeSlide(); if(!slide) return;
      var id = slide.id, builder = BUILDERS[id];
      showToast('Making card…');
      btn.disabled = true; btn.classList.add('busy'); btn.setAttribute('aria-busy', 'true');
      var run = function(){
        var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        var ctx = cv.getContext('2d'); if(!ctx){ resetBtn(); showToast('Could not make the card'); return; }
        try{ if(builder) builder(ctx, slide); else drawSummaryReel(ctx); }catch(err){ resetBtn(); showToast('Could not make the card'); return; }
        var fname = 'ai-agent-wrapped-' + META.year + '-' + id.replace(/^slide-/, '') + '.png';
        cv.toBlob(function(blob){
          if(!blob){ resetBtn(); showToast('Could not make the card'); return; }
          var file = null; try{ file = new File([blob], fname, {type:'image/png'}); }catch(e){}
          var canShare = false; try{ canShare = !!(file && navigator.share && navigator.canShare && navigator.canShare({files:[file]})); }catch(e){}
          var done = function(msg){ resetBtn(); btn.classList.add('done'); showToast(msg || 'Card saved'); setTimeout(function(){ btn.classList.remove('done'); }, 1600); };
          if(canShare){
            navigator.share({files:[file], title:'AI Agent Wrapped ' + META.year, text: REEL_CAPTION || ('My AI Agent Wrapped ' + META.year)}).then(function(){ done('Shared'); }, function(err){
              if(err && err.name === 'AbortError'){ resetBtn(); showToast(''); return; }
              try{ download(blob, fname); done('Card saved'); }catch(e){ resetBtn(); showToast('Could not save the card'); }
            });
          } else {
            try{ download(blob, fname); done('Card saved'); }catch(e){ resetBtn(); showToast('Could not save the card'); }
          }
        }, 'image/png');
      };
      if(document.fonts && document.fonts.load){
        document.fonts.load('400 48px "Geist Pixel"').then(run, run);
      } else run();
    }
    btn.addEventListener('click', function(e){
      e.preventDefault(); e.stopPropagation();
      if(btn.disabled) return;
      exportCurrent();
    });
    btn.addEventListener('keydown', function(e){ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); e.stopPropagation(); if(!btn.disabled) exportCurrent(); } });
  })();
