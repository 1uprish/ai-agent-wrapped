  // ---------- per-slide share cards — faithful 1080×1920 canvas mirrors of each slide, exported from the top HUD button
  (function(){
    var btn = document.getElementById('shareSlideBtn'), toast = document.getElementById('cardToast');
    if(!btn) return;
    var W = 1080, H = 1920, L = 88, R = 992, CW = R - L, FG = '#f2f1ea';
    var MONO = 'ui-monospace,Menlo,Consolas,monospace';
    var PIX = '"Geist Pixel","Courier New",monospace';
    var SANS = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
    var KEY = { lime: '#d8ff3e', lilac: '#b3a8ff', coral: '#ff9788' };
    var SITE = (EXTRA.reel && EXTRA.reel.site) || 'ai-agent-wrapped.pages.dev';
    var ctxRef = null;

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
    function norm(s){ return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
    function txt(slide, sel){ var el = slide.querySelector(sel); return el ? norm(el.textContent) : ''; }
    function attr(slide, sel, name, fallback){ var el = slide.querySelector(sel); return el ? (el.getAttribute(name) || fallback || '') : (fallback || ''); }
    function fitSize(text, start, maxW, weight){
      var s = start; ctxRef.font = (weight || '400') + ' ' + s + 'px ' + PIX;
      while(s > 18 && ctxRef.measureText(String(text == null ? '' : text)).width > maxW){ s -= 2; ctxRef.font = (weight || '400') + ' ' + s + 'px ' + PIX; }
      return s;
    }
    function pathRound(ctx, x, y, w, h, r){
      var tl, tr, br, bl, m = Math.min(w, h) / 2;
      if(Array.isArray(r)){ tl = r[0]; tr = r[1]; br = r[2]; bl = r[3]; } else { tl = tr = br = bl = r; }
      tl = Math.min(tl || 0, m); tr = Math.min(tr || 0, m); br = Math.min(br || 0, m); bl = Math.min(bl || 0, m);
      ctx.beginPath(); ctx.moveTo(x + tl, y);
      ctx.lineTo(x + w - tr, y); ctx.arcTo(x + w, y, x + w, y + tr, tr);
      ctx.lineTo(x + w, y + h - br); ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
      ctx.lineTo(x + bl, y + h); ctx.arcTo(x, y + h, x, y + h - bl, bl);
      ctx.lineTo(x, y + tl); ctx.arcTo(x, y, x + tl, y, tl);
      ctx.closePath();
    }
    function panel(ctx, x, y, w, h, r, fill, stroke){
      ctx.fillStyle = fill || 'rgba(8,11,20,.72)'; pathRound(ctx, x, y, w, h, r || 24); ctx.fill();
      if(stroke !== false){ ctx.strokeStyle = stroke || 'rgba(255,255,255,.14)'; ctx.lineWidth = 2; pathRound(ctx, x, y, w, h, r || 24); ctx.stroke(); }
    }
    function frame(ctx, x, y, w, h, r, accent){
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.38)'; ctx.shadowBlur = 42; ctx.shadowOffsetY = 20;
      var g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#0a0f1c'); g.addColorStop(1, '#070a13');
      ctx.fillStyle = g; pathRound(ctx, x, y, w, h, r || 26); ctx.fill();
      ctx.restore();
      if(accent){
        ctx.save(); pathRound(ctx, x, y, w, h, r || 26); ctx.clip();
        var rg = ctx.createRadialGradient(x + w * .12, y, 0, x + w * .12, y, w * 1.25);
        rg.addColorStop(0, rgba(accent, .12)); rg.addColorStop(1, rgba(accent, 0));
        ctx.fillStyle = rg; ctx.fillRect(x, y, w, h); ctx.restore();
      }
      ctx.strokeStyle = '#1b2740'; ctx.lineWidth = 2; pathRound(ctx, x, y, w, h, r || 26); ctx.stroke();
    }
    function divider(ctx, y, x1, x2, color, lw){
      ctx.fillStyle = color || 'rgba(242,241,234,.12)'; ctx.fillRect(x1 == null ? L : x1, y, (x2 == null ? R : x2) - (x1 == null ? L : x1), lw || 2);
    }
    function trackedAt(ctx, text, x, y, sp, align){
      var w = trackedWidth(ctx, text, sp);
      var sx = align === 'center' ? x - w / 2 : (align === 'right' ? x - w : x);
      tracked(ctx, text, sx, y, sp); return w;
    }
    function drawParts(ctx, parts, x, y, align){
      var total = 0, i, p;
      for(i = 0; i < parts.length; i++){ ctx.font = parts[i].font || ('400 32px ' + MONO); total += ctx.measureText(parts[i].text).width; }
      var cx = align === 'center' ? x - total / 2 : (align === 'right' ? x - total : x);
      for(i = 0; i < parts.length; i++){
        p = parts[i]; ctx.font = p.font || ('400 32px ' + MONO); ctx.fillStyle = p.color || FG; ctx.fillText(p.text, cx, y + (p.dy || 0)); cx += ctx.measureText(p.text).width;
      }
      return total;
    }
    function gradText(ctx, text, x, y, size, align){
      ctx.save(); ctx.font = '400 ' + size + 'px ' + PIX; ctx.textBaseline = 'alphabetic';
      var w = ctx.measureText(text).width, x0 = align === 'center' ? x - w / 2 : (align === 'right' ? x - w : x);
      var g = ctx.createLinearGradient(x0, 0, x0 + w, 0); g.addColorStop(0, '#9d8cff'); g.addColorStop(.55, '#ff6fb5'); g.addColorStop(1, '#5fe3ff');
      ctx.fillStyle = g; ctx.textAlign = 'left'; ctx.fillText(text, x0, y); ctx.restore(); return w;
    }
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
    function domSegs(el, baseFont, baseColor, o){
      o = o || {};
      var out = [];
      function walk(node, font, color){
        for(var i = 0; i < node.childNodes.length; i++){
          var n = node.childNodes[i];
          if(n.nodeType === 3){
            var tx = n.textContent.replace(/\s+/g, ' ');
            if(tx) out.push({ text: tx, font: font, color: color });
          } else if(n.nodeType === 1){
            var tag = n.tagName.toLowerCase();
            if(tag === 'br'){ out.push({ text: ' ', font: font, color: color }); continue; }
            var f = font, c = color;
            if(tag === 'b' || tag === 'strong'){ f = o.boldFont || font; c = o.boldColor || FG; }
            else if(tag === 'em' || tag === 'i'){ f = o.emFont || font; c = o.emColor || color; }
            if(n.className && String(n.className).indexOf('lime') >= 0 && o.limeColor) c = o.limeColor;
            walk(n, f, c);
          }
        }
      }
      walk(el || { childNodes: [] }, baseFont, baseColor);
      if(out.length){ out[0].text = out[0].text.replace(/^\s+/, ''); out[out.length - 1].text = out[out.length - 1].text.replace(/\s+$/, ''); }
      return out;
    }
    function drawRich(ctx, segs, x, y, maxW, opts){
      opts = opts || {};
      ctx.save(); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      var lineH = opts.lineH || 44, maxLines = opts.maxLines || 0, toks = [];
      segs.forEach(function(seg){
        var font = seg.font || ('400 32px ' + MONO), color = seg.color || FG;
        var parts = String(seg.text == null ? '' : seg.text).split(/(\s+)/);
        for(var i = 0; i < parts.length; i++){
          var p = parts[i]; if(!p) continue;
          if(/^\s+$/.test(p)) toks.push({ space: true, font: font, color: color });
          else toks.push({ w: p, font: font, color: color, space: false });
        }
      });
      function tw(tk){ ctx.font = tk.font; return ctx.measureText(tk.space ? ' ' : tk.w).width; }
      var lines = [], cur = [], curW = 0, pending = false;
      toks.forEach(function(tk){
        if(tk.space){ if(cur.length) pending = true; return; }
        var w = tw(tk);
        if(cur.length && pending){
          var sp = { space: true, font: tk.font, width: tw({ space: true, font: tk.font }) };
          if(curW + sp.width + w > maxW){ lines.push({ items: cur, width: curW }); cur = []; curW = 0; sp = null; }
          if(sp){ cur.push(sp); curW += sp.width; }
        }
        pending = false;
        if(cur.length && curW + w > maxW){ lines.push({ items: cur, width: curW }); cur = []; curW = 0; }
        tk.width = w; cur.push(tk); curW += w;
      });
      if(cur.length) lines.push({ items: cur, width: curW });
      if(!lines.length) lines = [{ items: [], width: 0 }];
      if(maxLines && lines.length > maxLines){
        lines = lines.slice(0, maxLines);
        var last = lines[maxLines - 1], lastFont = last.items.length ? last.items[last.items.length - 1].font : ('400 32px ' + MONO);
        ctx.font = lastFont; var ellW = ctx.measureText('…').width;
        while(last.items.length && last.width + ellW > maxW){
          var pop = last.items.pop(); last.width -= pop.width || 0;
        }
        if(last.items.length && last.items[last.items.length - 1].space) last.width -= last.items.pop().width || 0;
        last.items.push({ w: '…', font: lastFont, color: last.items.length ? last.items[last.items.length - 1].color : FG, width: ellW });
        last.width += ellW;
      }
      lines.forEach(function(ln, i){
        var cx = opts.align === 'center' ? x - ln.width / 2 : (opts.align === 'right' ? x - ln.width : x);
        var by = y + i * lineH;
        ln.items.forEach(function(it){
          if(it.space){ cx += it.width || 0; return; }
          ctx.font = it.font; ctx.fillStyle = it.color; ctx.fillText(it.w, cx, by); cx += it.width;
        });
      });
      ctx.restore();
      return y + (lines.length - 1) * lineH;
    }
    function pill(ctx, cx, y, parts, opts){
      opts = opts || {};
      var h = opts.h || 64, pad = opts.pad || 30, total = 0, i;
      for(i = 0; i < parts.length; i++){ ctx.font = parts[i].font || ('700 24px ' + MONO); total += parts[i].sp ? trackedWidth(ctx, parts[i].text, parts[i].sp) : ctx.measureText(parts[i].text).width; }
      var w = total + pad * 2 + (opts.extraW || 0);
      var x = cx - w / 2;
      pathRound(ctx, x, y, w, h, h / 2);
      ctx.fillStyle = opts.bg || 'rgba(216,255,62,.07)'; ctx.fill();
      ctx.strokeStyle = opts.stroke || 'rgba(216,255,62,.36)'; ctx.lineWidth = 2; pathRound(ctx, x, y, w, h, h / 2); ctx.stroke();
      var px = cx - total / 2;
      for(i = 0; i < parts.length; i++){
        var p = parts[i]; ctx.font = p.font || ('700 24px ' + MONO); ctx.fillStyle = p.color || FG;
        if(p.sp){ tracked(ctx, p.text, px, y + h / 2 + 10, p.sp); px += trackedWidth(ctx, p.text, p.sp); } else { ctx.fillText(p.text, px, y + h / 2 + 10); px += ctx.measureText(p.text).width; }
      }
      return w;
    }
    function statTile(ctx, x, y, w, h, label, value, color){
      panel(ctx, x, y, w, h, 24);
      ctx.fillStyle = color || KEY.lime; pathRound(ctx, x + 24, y + 28, 7, 22, 4); ctx.fill();
      ctx.fillStyle = 'rgba(242,241,234,.64)'; ctx.font = '700 23px ' + MONO; trackedAt(ctx, String(label).toUpperCase(), x + 42, y + 47, 1.9, 'left');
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
        ctx.fillStyle = t.color; pathRound(ctx, x, y, Math.max(6, w - 5), h || 26, 8); ctx.fill(); x += w;
      });
    }
    function rows(ctx, list, startY, opts){
      opts = opts || {};
      var y = startY, rowH = opts.rowH || 62, colorDefault = opts.color || FG;
      list.forEach(function(t){
        if(t.color){ ctx.fillStyle = t.color; pathRound(ctx, L, y - 26, 16, 16, 4); ctx.fill(); }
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
      var total = 0; ids.forEach(function(id){ total += (bt[id].tokens || 0); }); total = total || 1;
      var rowsOut = [], shown = ids.slice(0, max || 4);
      shown.forEach(function(id){ var t = bt[id]; rowsOut.push({ label: t.label, value: fmtTok(t.tokens), pct: fmtPct((t.tokens || 0) / total * 100), color: t.color || KEY.lime, share: (t.tokens || 0) / total }); });
      if(ids.length > shown.length){
        var rest = ids.slice(shown.length), tok = 0; rest.forEach(function(id){ tok += (bt[id].tokens || 0); });
        rowsOut.push({ label: '+' + rest.length + ' more', value: fmtTok(tok), pct: fmtPct(tok / total * 100), color: '#8a8da0', share: tok / total });
      }
      return rowsOut;
    }
    function drawCanvasArt(ctx, src, x, y, w, h, r, border, shadowColor){
      if(!src) return;
      if(shadowColor){
        ctx.save(); ctx.shadowColor = shadowColor; ctx.shadowBlur = 54; ctx.shadowOffsetY = 24;
        ctx.fillStyle = '#07061a'; pathRound(ctx, x, y, w, h, r || 24); ctx.fill(); ctx.restore();
      }
      ctx.save(); pathRound(ctx, x, y, w, h, r || 24); ctx.clip();
      var o = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
      ctx.drawImage(src, x, y, w, h); ctx.imageSmoothingEnabled = o;
      ctx.restore();
      if(border){ ctx.strokeStyle = border; ctx.lineWidth = 2; pathRound(ctx, x, y, w, h, r || 24); ctx.stroke(); }
    }
    function drawSvgIcon(ctx, svgEl, x, y, size, fallbackColor){
      if(!svgEl) return false;
      var vb = svgEl.getAttribute('viewBox'), vx = 0, vy = 0, vw = 16, vh = 16;
      if(vb){ var a = vb.trim().split(/[\s,]+/).map(Number); if(a.length === 4){ vx = a[0]; vy = a[1]; vw = a[2]; vh = a[3]; } }
      if(!vw || !vh) return false;
      var shapes = svgEl.querySelectorAll('path,rect,circle,ellipse,polygon,polyline,line');
      if(!shapes.length) return false;
      var sc = Math.min(size / vw, size / vh), ox = x + (size - vw * sc) / 2, oy = y + (size - vh * sc) / 2;
      ctx.save(); ctx.translate(ox, oy); ctx.scale(sc, sc); ctx.translate(-vx, -vy);
      for(var i = 0; i < shapes.length; i++){
        var el = shapes[i], cs, fill;
        try{ cs = getComputedStyle(el); }catch(e){ cs = null; }
        fill = cs && cs.fill && cs.fill !== 'none' ? cs.fill : (fallbackColor || FG);
        if(fill === 'currentColor') fill = fallbackColor || FG;
        var tag = el.tagName.toLowerCase(), p = null, num;
        try{
          if(tag === 'path'){ var d = el.getAttribute('d'); if(!d) continue; p = new Path2D(d); }
          else if(tag === 'rect'){
            var rw = parseFloat(el.getAttribute('width') || 0), rh = parseFloat(el.getAttribute('height') || 0);
            var xx = parseFloat(el.getAttribute('x') || 0), yy = parseFloat(el.getAttribute('y') || 0), rx = parseFloat(el.getAttribute('rx') || el.getAttribute('ry') || 0);
            p = new Path2D();
            if(rx > 0){ if(p.roundRect) p.roundRect(xx, yy, rw, rh, rx); else { p.moveTo(xx + rx, yy); p.arcTo(xx + rw, yy, xx + rw, yy + rh, rx); p.arcTo(xx + rw, yy + rh, xx, yy + rh, rx); p.arcTo(xx, yy + rh, xx, yy, rx); p.arcTo(xx, yy, xx + rw, yy, rx); p.closePath(); } }
            else p.rect(xx, yy, rw, rh);
          } else if(tag === 'circle'){
            var cr = parseFloat(el.getAttribute('r') || 0), ccx = parseFloat(el.getAttribute('cx') || 0), ccy = parseFloat(el.getAttribute('cy') || 0);
            p = new Path2D(); p.arc(ccx, ccy, cr, 0, Math.PI * 2);
          } else if(tag === 'ellipse'){
            p = new Path2D(); p.ellipse(parseFloat(el.getAttribute('cx') || 0), parseFloat(el.getAttribute('cy') || 0), parseFloat(el.getAttribute('rx') || 0), parseFloat(el.getAttribute('ry') || 0), 0, 0, Math.PI * 2);
          } else if(tag === 'polygon' || tag === 'polyline'){
            var pts = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number);
            if(pts.length < 4) continue;
            p = new Path2D(); p.moveTo(pts[0], pts[1]);
            for(var k = 2; k < pts.length - 1; k += 2) p.lineTo(pts[k], pts[k + 1]);
            if(tag === 'polygon') p.closePath();
          } else if(tag === 'line'){
            p = new Path2D(); p.moveTo(parseFloat(el.getAttribute('x1') || 0), parseFloat(el.getAttribute('y1') || 0)); p.lineTo(parseFloat(el.getAttribute('x2') || 0), parseFloat(el.getAttribute('y2') || 0));
          }
        }catch(err){ p = null; }
        if(!p) continue;
        ctx.fillStyle = fill; ctx.fill(p);
      }
      ctx.restore();
      return true;
    }

    // ---------- shared card chrome: dark canvas, soft theme field glows, slide eyebrow, branded footer
    function cardBg(ctx, theme){
      ctx.save(); ctx.globalAlpha = 1; ctx.fillStyle = '#05060c'; ctx.fillRect(0, 0, W, H);
      var glows = theme === 'lilac'
        ? [['#5fe3ff', .22, 80, 120, 700], ['#ff9788', .15, 1080, 220, 700], ['#9d8cff', .22, 880, 1580, 820]]
        : theme === 'coral'
          ? [['#ff5fb2', .19, 960, 100, 700], ['#9d8cff', .24, 90, 180, 760], ['#ff9788', .16, 1000, 1500, 800]]
          : [['#9d8cff', .30, 980, 100, 760], ['#5fe3ff', .15, 100, 280, 680], ['#d8ff3e', .11, 180, 1560, 780]];
      glows.forEach(function(g){
        var rg = ctx.createRadialGradient(g[2], g[3], 0, g[2], g[3], g[4]);
        rg.addColorStop(0, rgba(g[0], g[1])); rg.addColorStop(1, rgba(g[0], 0));
        ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
      });
      var v = ctx.createLinearGradient(0, H * .56, 0, H);
      v.addColorStop(0, 'rgba(5,6,12,0)'); v.addColorStop(1, 'rgba(5,6,12,.58)');
      ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    function base(ctx, theme, slide){
      ctxRef = ctx;
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      cardBg(ctx, theme);
      var key = KEY[theme] || KEY.lime;
      var eb = slide ? slide.querySelector('.eyebrow') : null;
      var folio = '', label = '';
      if(eb){
        var f = eb.querySelector('.folio');
        if(f){ folio = norm(f.textContent); }
        var tmp = '';
        Array.prototype.slice.call(eb.children).forEach(function(c){ if(c !== f) tmp += ' ' + (c.textContent || ''); });
        label = norm(tmp) || norm(eb.textContent).replace(folio, '').trim();
      }
      var x = L;
      if(folio){ ctx.fillStyle = key; ctx.font = '400 30px ' + PIX; ctx.fillText(folio, L, 122); x = L + ctx.measureText(folio).width + 18; }
      if(label){
        ctx.fillStyle = 'rgba(242,241,234,.7)'; ctx.font = '700 23px ' + MONO;
        var sp = 2.4, w = trackedWidth(ctx, label.toUpperCase(), sp), avail = R - x;
        if(w > avail){ sp = Math.max(.4, sp - (w - avail) / Math.max(1, label.length)); }
        tracked(ctx, label.toUpperCase(), x, 120, sp);
      }
      return key;
    }
    function footer(ctx, label){
      ctx.save(); ctx.textAlign = 'left'; ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(5,6,12,.58)'; ctx.fillRect(0, 1730, W, 190);
      ctx.fillStyle = 'rgba(242,241,234,.18)'; ctx.fillRect(L, 1752, CW, 2);
      ctx.fillStyle = 'rgba(242,241,234,.62)'; ctx.font = '700 23px ' + MONO; tracked(ctx, 'AI AGENT WRAPPED · ' + META.year, L, 1806, 2.2);
      ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(242,241,234,.5)'; ctx.font = '700 23px ' + MONO; ctx.fillText(String(label || '').toUpperCase(), R, 1806); ctx.textAlign = 'left';
      var cta = 'beat my score · ' + SITE;
      ctx.fillStyle = hexA('#d8ff3e', .9); ctx.font = '700 23px ' + MONO;
      var cw = trackedWidth(ctx, cta, 2.0); tracked(ctx, cta, (W - cw) / 2, 1872, 2.0);
      ctx.restore();
    }

    // ---------- 01 Cover
    function cardCover(ctx, slide){
      var key = base(ctx, 'lime', slide);
      var scene = slide.querySelector('.cover-sunset');
      var sy = 212, sh = CW * 76 / 120;
      drawCanvasArt(ctx, scene, L, sy, CW, sh, 26, 'rgba(157,140,255,.28)', 'rgba(255,95,178,.2)');
      var y = sy + sh + 112;
      var heyEl = slide.querySelector('.cover-hey');
      if(heyEl){
        var hb = heyEl.querySelector('b');
        var pre = hb && hb.previousSibling ? hb.previousSibling.textContent : 'hey ';
        var post = hb && hb.nextSibling ? hb.nextSibling.textContent : '.';
        ctx.font = '400 52px ' + PIX;
        drawParts(ctx, [{ text: pre, color: FG }, { text: hb ? norm(hb.textContent) : '', color: key }, { text: post, color: FG }], 540, y, 'center');
        y += 134;
      }
      var tsize = fitSize('your year in', 132, CW);
      ctx.font = '400 ' + tsize + 'px ' + PIX; ctx.fillStyle = FG; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.fillText('your year in', 540, y);
      var y2 = y + Math.round(tsize * .98);
      ctx.font = '400 ' + tsize + 'px ' + PIX; var aiW = ctx.measureText('AI.').width;
      gradText(ctx, 'AI.', 540 - 10, y2, tsize, 'center');
      ctx.fillStyle = key; ctx.fillRect(540 + aiW / 2 - 8, y2 - tsize * .78, Math.max(10, Math.round(tsize * .12)), Math.round(tsize * .8));
      ctx.textAlign = 'left';
      var subB = txt(slide, '.cover-sub b'), subFull = txt(slide, '.cover-sub');
      var rest = subFull.indexOf(subB) === 0 ? subFull.slice(subB.length) : subFull;
      var ySub = y2 + 82;
      var subEnd = drawRich(ctx, [
        { text: subB, font: '400 32px ' + MONO, color: key },
        { text: rest, font: '400 32px ' + MONO, color: 'rgba(242,241,234,.72)' }
      ], 540, ySub, CW - 30, { align: 'center', lineH: 46, maxLines: 3 });
      var meta = Array.prototype.slice.call(slide.querySelectorAll('.cover-meta span')).map(function(el){
        var b = el.querySelector('b'); return { value: b ? norm(b.textContent) : '', label: norm(el.textContent).replace(b ? norm(b.textContent) : '', '').trim() };
      });
      if(meta.length){
        var ym = Math.min(1520, subEnd + 140), gap = 250;
        var startX = 540 - (meta.length - 1) * gap / 2;
        meta.forEach(function(m, i){
          var mx = startX + i * gap;
          ctx.textAlign = 'center'; ctx.fillStyle = FG; ctx.font = '400 54px ' + PIX; ctx.fillText(m.value, mx, ym);
          ctx.fillStyle = 'rgba(242,241,234,.62)'; ctx.font = '700 21px ' + MONO; trackedAt(ctx, m.label.toUpperCase(), mx, ym + 42, 1.8, 'center');
        });
        ctx.textAlign = 'left';
      }
      footer(ctx, 'YEAR IN REVIEW');
    }

    // ---------- 02 Odometer
    function cardOdometer(ctx, slide){
      var key = base(ctx, 'lime', slide);
      var odo = fmtInt(WRAPPED.totals.tokens);
      var s = fitSize(odo, 126, CW); ctx.fillStyle = key; ctx.font = '400 ' + s + 'px ' + PIX; ctx.textAlign = 'center'; ctx.fillText(odo, 540, 406);
      ctx.textAlign = 'left';
      var subEl = slide.querySelector('#odoSub');
      if(subEl){
        drawRich(ctx, domSegs(subEl, '400 31px ' + MONO, 'rgba(242,241,234,.62)', { boldFont: '700 31px ' + MONO, boldColor: FG }), 540, 482, CW - 30, { align: 'center', lineH: 44, maxLines: 2 });
      }
      var els = Array.prototype.slice.call(slide.querySelectorAll('.od-tool'));
      var items = els.map(function(el){
        var nameEl = el.querySelector('.od-name'), em = nameEl ? nameEl.querySelector('em') : null;
        var label = nameEl ? norm(nameEl.textContent).replace(em ? norm(em.textContent) : '', '').trim() : '';
        var c = (el.style.getPropertyValue('--c') || '').trim();
        if(!c){ var dot = el.querySelector('i'); c = dot ? getComputedStyle(dot).backgroundColor : key; }
        var tokEl = el.querySelector('.od-tok'), val = '';
        if(tokEl){
          var dt = parseFloat(tokEl.getAttribute('data-total')), dd = parseInt(tokEl.getAttribute('data-dec'), 10), dv = parseFloat(tokEl.getAttribute('data-div')), du = tokEl.getAttribute('data-unit') || '';
          if(isFinite(dt) && isFinite(dv) && dv > 0){ val = (dt / dv).toFixed(isFinite(dd) ? dd : 1) + du; }
          else val = norm(tokEl.textContent);
        }
        return { label: label, meta: em ? norm(em.textContent) : '', value: val, pct: txt(el, '.od-pct'), color: c || key };
      });
      var growEls = Array.prototype.slice.call(slide.querySelectorAll('#odoFill b'));
      if(!items.length && growEls.length){
        growEls.forEach(function(b, i){ items.push({ label: WRAPPED.totals.by_tool && Object.keys(WRAPPED.totals.by_tool)[i] || 'Tool ' + (i + 1), meta: '', value: '', pct: '', color: b.style.background || b.style.backgroundColor || key }); });
      }
      if(!items.length) items = toolItems(5);
      var rowsN = items.length, rowH = Math.min(124, Math.floor(840 / Math.max(1, rowsN))), panelH = 212 + rowsN * rowH + 46;
      var py = 572;
      frame(ctx, L, py, CW, panelH, 26, '#5fe3ff');
      ctx.fillStyle = key; ctx.font = '700 25px ' + MONO; trackedAt(ctx, 'WHERE THEY CAME FROM', L + 42, py + 62, 2.6, 'left');
      ctx.fillStyle = 'rgba(242,241,234,.48)'; ctx.font = '700 21px ' + MONO; trackedAt(ctx, 'TOKENS · SHARE', R - 42, py + 62, 2.0, 'right');
      var barY = py + 96, bx = L + 42, bw = CW - 84, gap = 6, avail = bw - (items.length - 1) * gap;
      var grows = growEls.length === items.length ? growEls.map(function(b){ return parseFloat(b.style.flexGrow || b.style.flex || '1') || 1; }) : items.map(function(it){ return parseFloat(it.pct) || 1; });
      var gsum = 0; grows.forEach(function(g){ gsum += g; }); gsum = gsum || 1;
      var cx = bx;
      items.forEach(function(it, i){
        var w = Math.max(8, Math.round(avail * grows[i] / gsum));
        ctx.fillStyle = it.color || key; pathRound(ctx, cx, barY, w, 26, 8); ctx.fill();
        cx += w + gap;
      });
      var ry = py + 188;
      items.forEach(function(it, i){
        if(i > 0) divider(ctx, ry - rowH / 2 - 12, L + 42, R - 42, 'rgba(255,255,255,.08)', 2);
        ctx.fillStyle = it.color || key; pathRound(ctx, L + 42, ry - 22, 16, 16, 5); ctx.fill();
        var nameSize = fitSize(it.label, 42, CW - 42 * 2 - 210);
        ctx.fillStyle = FG; ctx.font = '400 ' + nameSize + 'px ' + PIX; ctx.fillText(it.label, L + 76, ry);
        if(it.meta){
          var nw = ctx.measureText(it.label).width;
          ctx.fillStyle = 'rgba(242,241,234,.55)'; ctx.font = '400 22px ' + MONO;
          ctx.fillText(it.meta, L + 76 + nw + 18, ry - 2);
        }
        if(it.value){ ctx.textAlign = 'right'; ctx.fillStyle = it.color || key; ctx.font = '400 42px ' + PIX; ctx.fillText(it.value, R - 214, ry); }
        if(it.pct){ ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(242,241,234,.58)'; ctx.font = '400 27px ' + MONO; ctx.fillText(it.pct, R - 42, ry); }
        ctx.textAlign = 'left';
        ry += rowH;
      });
      footer(ctx, 'ODOMETER');
    }

    // ---------- 03 Time Machine
    function cardTimemachine(ctx, slide){
      var key = base(ctx, 'lime', slide);
      var introEl = slide.querySelector('.tm-intro');
      var year = txt(slide, '#tmYear'), era = txt(slide, '#tmEra'), big = txt(slide, '#tmBig'), body = txt(slide, '#tmBody'), src = txt(slide, '#tmSrc');
      ctx.font = '400 35px ' + MONO; var bLines = wrapLines(ctx, body, CW - 88); if(bLines.length > 7) bLines = bLines.slice(0, 7);
      ctx.font = '400 23px ' + MONO; var sLines = wrapLines(ctx, src, CW - 88); if(sLines.length > 2) sLines = sLines.slice(0, 2);
      var bodyLines = Math.max(1, bLines.length), srcLines = Math.max(1, sLines.length);
      var py = 226, bodyStart = py + 506, srcStart = bodyStart + (bodyLines - 1) * 50 + 62;
      var panelH = (srcStart + (srcLines - 1) * 34 - py) + 58;
      frame(ctx, L, py, CW, panelH, 26, key);
      if(introEl) drawRich(ctx, domSegs(introEl, '400 34px ' + MONO, 'rgba(242,241,234,.8)', { boldFont: '700 34px ' + MONO, boldColor: FG }), L + 44, py + 72, CW - 88, { align: 'left', lineH: 46, maxLines: 2 });
      var tabs = Array.prototype.slice.call(slide.querySelectorAll('.tm-tab'));
      if(tabs.length){
        var ty = py + 104, th = 64, gap = 9, tw = (CW - 88 - gap * (tabs.length - 1)) / tabs.length;
        tabs.forEach(function(tb, i){
          var on = tb.classList.contains('sel') || tb.getAttribute('aria-pressed') === 'true';
          var x = L + 44 + i * (tw + gap);
          pathRound(ctx, x, ty, tw, th, 12); ctx.fillStyle = on ? key : 'rgba(255,255,255,.035)'; ctx.fill();
          if(!on){ ctx.strokeStyle = '#2c2f43'; ctx.lineWidth = 2; pathRound(ctx, x, ty, tw, th, 12); ctx.stroke(); }
          ctx.fillStyle = on ? '#05060c' : 'rgba(200,200,214,.8)'; ctx.font = '400 30px ' + PIX; ctx.textAlign = 'center'; ctx.fillText(norm(tb.textContent), x + tw / 2, ty + 42); ctx.textAlign = 'left';
        });
      }
      var fy = py + 206;
      divider(ctx, fy, L + 44, R - 44, 'rgba(242,241,234,.12)', 2);
      ctx.fillStyle = 'rgba(242,241,234,.84)'; ctx.font = '400 64px ' + PIX; ctx.fillText(year || '—', L + 44, fy + 86);
      var yw = ctx.measureText(year || '—').width;
      ctx.fillStyle = key; ctx.font = '700 23px ' + MONO; trackedAt(ctx, (era || '').toUpperCase(), L + 44 + yw + 22, fy + 82, 2.4, 'left');
      var bs = fitSize(big, 128, CW - 88); ctx.fillStyle = key; ctx.font = '400 ' + bs + 'px ' + PIX; ctx.fillText(big || '', L + 42, fy + 236);
      bodyText(ctx, body, L + 44, bodyStart, CW - 88, '400 34px ' + MONO, 'rgba(242,241,234,.84)', 50, 7);
      bodyText(ctx, src, L + 44, srcStart, CW - 88, '400 23px ' + MONO, '#8a8da0', 34, 2);
      var vg = slide.querySelector('#tmVignette');
      var vy = py + panelH + 32, vh = CW / 4;
      if(vy + vh <= 1700) drawCanvasArt(ctx, vg, L, vy, CW, vh, 22, 'rgba(255,255,255,.1)');
      footer(ctx, 'TIME MACHINE');
    }

    // ---------- 04 First Prompt
    function cardFirstPrompt(ctx, slide){
      var key = base(ctx, 'lilac', slide);
      var pEl = slide.querySelector('.term .p'), cmd = pEl ? norm(pEl.textContent) : '$ ' + ((EXTRA.first && EXTRA.first.command) || '');
      var typed = (EXTRA.first && EXTRA.first.text) || txt(slide, '#typed') || '';
      var later = txt(slide, '.term-after .l2') || (fmtTok(WRAPPED.totals.tokens) + ' tokens later.');
      var fullLen = (cmd + typed).length, cwChar = 23;
      var cmdLines = Math.max(1, Math.ceil(fullLen * cwChar / (CW - 112)));
      var ph = 190 + cmdLines * 58 + 96 + 52;
      var py = Math.max(330, Math.round(230 + (1420 - ph) / 2));
      /* terminal window */
      pathRound(ctx, L, py, CW, ph, 26); ctx.fillStyle = '#0a0c15'; ctx.fill();
      ctx.strokeStyle = '#2c2f43'; ctx.lineWidth = 2; pathRound(ctx, L, py, CW, ph, 26); ctx.stroke();
      ctx.fillStyle = '#2c2f43';
      [0, 1, 2].forEach(function(i){ ctx.beginPath(); ctx.arc(L + 56 + i * 30, py + 52, 9, 0, Math.PI * 2); ctx.fill(); });
      drawRich(ctx, [
        { text: cmd, font: '400 38px ' + MONO, color: key },
        { text: typed, font: '400 38px ' + MONO, color: FG }
      ], L + 56, py + 140, CW - 112, { align: 'left', lineH: 58, maxLines: 3 });
      var dy = py + 140 + (cmdLines - 1) * 58 + 44;
      divider(ctx, dy, L + 56, R - 56, 'rgba(242,241,234,.12)', 2);
      var ls = fitSize(later, 68, CW - 112); ctx.fillStyle = key; ctx.font = '400 ' + ls + 'px ' + PIX; ctx.fillText(later, L + 54, dy + 78 + ls * .2);
      footer(ctx, 'FIRST SESSION');
    }

    // ---------- 05 Lifeline / Year in Pixels
    function cardLifeline(ctx, slide){
      var key = base(ctx, 'lilac', slide);
      var days = WRAPPED.days || {}, dates = Object.keys(days).sort(), DAYMS = 86400000;
      function parseDay(ds){ var q = ds.split('-'); return Date.UTC(+q[0], +q[1] - 1, +q[2]); }
      function isoAt(t){ var d = new Date(t); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2); }
      var MNAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      var firstD = parseDay(dates[0]), lastD = parseDay(dates[dates.length - 1]), N = Math.round((lastD - firstD) / DAYMS) + 1;
      var firstMon = firstD - ((new Date(firstD).getUTCDay() + 6) % 7) * DAYMS;
      var WEEKS = [];
      for(var ws = firstMon; ws <= lastD; ws += 7 * DAYMS){
        var s = Math.max(ws, firstD), e = Math.min(ws + 6 * DAYMS, lastD), tokens = 0, active = 0, peakTok = 0, peakIso = null;
        for(var t = s; t <= e; t += DAYMS){
          var ds = isoAt(t);
          if(Object.prototype.hasOwnProperty.call(days, ds)){ var tok = Number(days[ds]) || 0; active++; tokens += tok; if(tok > peakTok){ peakTok = tok; peakIso = ds; } }
        }
        var startIso = isoAt(s), endIso = isoAt(e);
        var Y = EXTRA.yip || {};
        var inStreak = !!(Y.streakStart && Y.streakEnd && startIso <= Y.streakEnd && endIso >= Y.streakStart);
        WEEKS.push({ i: WEEKS.length, startIso: startIso, endIso: endIso, tokens: tokens, active: active, peakIso: peakIso, peakTok: peakTok, streak: inStreak });
      }
      var W = WEEKS.length, maxWeek = 0; WEEKS.forEach(function(w){ if(w.tokens > maxWeek) maxWeek = w.tokens; }); maxWeek = maxWeek || 1;
      var bars = Array.prototype.slice.call(slide.querySelectorAll('#yipBars .wbar'));
      var selIdx = -1; bars.forEach(function(b, i){ if(b.classList.contains('sel')) selIdx = i; });
      if(selIdx < 0){ selIdx = 0; WEEKS.forEach(function(w, i){ if(w.tokens >= maxWeek){ selIdx = i; return; } }); }
      var LB = (WRAPPED.leaderboards && WRAPPED.leaderboards.busiest_day) || {};
      var marks = [dates[0]];
      [LB.date, (EXTRA.yip || {}).streakStart, (EXTRA.yip || {}).streakEnd, dates[dates.length - 1]].forEach(function(d){ if(d && marks.indexOf(d) < 0) marks.push(d); });
      var markWeeks = {};
      marks.forEach(function(d){ for(var i = 0; i < W; i++){ if(WEEKS[i].startIso <= d && d <= WEEKS[i].endIso){ markWeeks[i] = true; } } });

      var py = 226, ph = 1248, padX = 42;
      frame(ctx, L, py, CW, ph, 28, key);
      ctx.fillStyle = key; ctx.font = '700 26px ' + MONO; trackedAt(ctx, 'YOUR YEAR IN PIXELS', L + padX, py + 76, 2.4, 'left');
      var countEl = slide.querySelector('.yip-count');
      if(countEl) drawRich(ctx, domSegs(countEl, '400 24px ' + MONO, 'rgba(242,241,234,.62)', { boldFont: '700 24px ' + MONO, boldColor: FG }), R - padX, py + 76, 400, { align: 'right', lineH: 32, maxLines: 1 });
      /* sub row */
      var subEl = slide.querySelector('.yip-sub');
      ctx.fillStyle = 'rgba(242,241,234,.62)'; ctx.font = '400 21px ' + MONO; ctx.fillText(txt(slide, '.yip-sub span:first-child') || 'One bar = 1 week', L + padX, py + 122);
      ctx.fillStyle = 'rgba(242,241,234,.68)'; ctx.font = '700 20px ' + MONO;
      var mw = trackedWidth(ctx, 'MILESTONE', 1.8);
      var mx = R - padX - mw;
      ctx.save(); ctx.translate(mx - 20, py + 116); ctx.rotate(Math.PI / 4); ctx.fillStyle = 'rgba(242,241,234,.75)'; ctx.fillRect(-4, -4, 8, 8); ctx.restore();
      tracked(ctx, 'MILESTONE', mx, py + 122, 1.8);
      /* plot */
      var x0 = L + padX, pw = CW - padX * 2, top = py + 160, plotH = 680, baseY = top + plotH, colW = pw / W;
      ctx.fillStyle = 'rgba(255,255,255,.065)';
      [0.25, 0.5, 0.75].forEach(function(f){ ctx.fillRect(x0, top + plotH * f, pw, 2); });
      ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fillRect(x0, baseY, pw, 2);
      /* streak band */
      var sf = -1, sl = -1; WEEKS.forEach(function(w){ if(w.streak){ if(sf < 0) sf = w.i; sl = w.i; } });
      if(sf >= 0){
        var bandX = x0 + sf * colW + 2, bandW = (sl - sf + 1) * colW - 4;
        var bg = ctx.createLinearGradient(0, top, 0, baseY); bg.addColorStop(0, 'rgba(216,255,62,.12)'); bg.addColorStop(1, 'rgba(216,255,62,.025)');
        pathRound(ctx, bandX, top, bandW, plotH, 12); ctx.fillStyle = bg; ctx.fill();
        ctx.strokeStyle = 'rgba(216,255,62,.32)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bandX + 1, baseY); ctx.lineTo(bandX + 1, top + 12); ctx.arcTo(bandX + 1, top + 1, bandX + 12, top + 1, 11); ctx.lineTo(bandX + bandW - 12, top + 1); ctx.arcTo(bandX + bandW - 1, top + 1, bandX + bandW - 1, top + 12, 11); ctx.lineTo(bandX + bandW - 1, baseY); ctx.stroke();
      }
      function heightPct(tok){ return tok > 0 ? Math.max(2.5, Math.pow(tok / maxWeek, .58) * 86) : 4; }
      function barGrad(colorStops, yTop, yBot){
        var g = ctx.createLinearGradient(0, yTop, 0, yBot); colorStops.forEach(function(c){ g.addColorStop(c[0], c[1]); }); return g;
      }
      var barW = Math.max(5, Math.min(13, colW * .66));
      WEEKS.forEach(function(w, i){
        var h = Math.max(8, heightPct(w.tokens) / 100 * plotH), bx = x0 + i * colW + (colW - barW) / 2, by = baseY - h;
        var isPeak = w.tokens === maxWeek && w.tokens > 0;
        var g = isPeak
          ? barGrad([[0, 'rgba(216,255,62,.42)'], [.54, '#cdf43a'], [1, '#e8ff62']], by, baseY)
          : (w.streak
            ? barGrad([[0, 'rgba(216,255,62,.16)'], [.54, '#9ccf23'], [1, '#d8ff3e']], by, baseY)
            : barGrad([[0, 'rgba(95,227,255,.16)'], [.54, '#3f9df2'], [1, '#5fe3ff']], by, baseY));
        ctx.fillStyle = g; pathRound(ctx, bx, by, barW, h, [4, 4, 0, 0]); ctx.fill();
        if(i === selIdx){
          ctx.save(); ctx.globalAlpha = .28; ctx.fillStyle = '#fff'; pathRound(ctx, bx, by, barW, h, [4, 4, 0, 0]); ctx.fill(); ctx.restore();
        }
        if(markWeeks[i]){
          var on = i === selIdx;
          ctx.save(); ctx.translate(x0 + (i + .5) * colW, by - 12); ctx.rotate(Math.PI / 4);
          ctx.fillStyle = on ? '#d8ff3e' : 'rgba(242,241,234,.7)';
          var ds = on ? 12 : 9; ctx.fillRect(-ds / 2, -ds / 2, ds, ds); ctx.restore();
        }
      });
      /* selected cursor */
      var cxp = x0 + (selIdx + .5) * colW;
      var cg = ctx.createLinearGradient(0, top - 10, 0, baseY); cg.addColorStop(0, 'rgba(242,241,234,.96)'); cg.addColorStop(1, 'rgba(242,241,234,.18)');
      ctx.fillStyle = cg; ctx.fillRect(cxp - 1.5, top - 10, 3, plotH + 10);
      ctx.save(); ctx.translate(cxp, top - 12); ctx.rotate(Math.PI / 4); ctx.fillStyle = '#f2f1ea'; ctx.fillRect(-6, -6, 12, 12); ctx.restore();
      /* months */
      ctx.fillStyle = 'rgba(242,241,234,.58)'; ctx.font = '400 20px ' + MONO;
      var drawnMonths = [];
      for(var m = 0; m < 12; m++){
        var mStart = Date.UTC(+dates[0].slice(0, 4), m, 1), mEnd = Date.UTC(+dates[0].slice(0, 4), m + 1, 0);
        if(mEnd < firstD || mStart > lastD) continue;
        var off = Math.max(0, Math.round((mStart - firstD) / DAYMS));
        var label = MNAMES[m].toUpperCase();
        if(m === 11 || mStart > lastD){ ctx.textAlign = 'right'; ctx.fillText(label, x0 + pw, baseY + 48); }
        else { ctx.textAlign = 'left'; ctx.fillText(label, x0 + off / N * pw, baseY + 48); }
      }
      ctx.textAlign = 'left';
      divider(ctx, baseY + 82, x0, x0 + pw, 'rgba(242,241,234,.14)', 2);
      /* readout */
      var dateTxt = txt(slide, '#yipDate') || (dates[0] + ' – ' + dates[dates.length - 1]);
      var ys = fitSize(dateTxt, 58, pw * .58); ctx.fillStyle = FG; ctx.font = '400 ' + ys + 'px ' + PIX; ctx.fillText(dateTxt, x0, baseY + 164);
      var valEl = slide.querySelector('#yipVal');
      if(valEl){
        var vb = valEl.querySelector('b'), vnum = vb ? norm(vb.textContent) : norm(valEl.textContent), vsuf = norm(valEl.textContent).replace(vnum, '').trim();
        var vf = '400 46px ' + PIX; ctx.font = vf; var vw = ctx.measureText(vnum).width;
        ctx.fillStyle = 'rgba(242,241,234,.6)'; ctx.font = '700 22px ' + MONO; var sfw = ctx.measureText(vsuf.toUpperCase()).width;
        ctx.textAlign = 'right'; ctx.fillText(vsuf.toUpperCase(), x0 + pw, baseY + 162);
        ctx.fillStyle = key; ctx.font = vf; ctx.fillText(vnum, x0 + pw - sfw - 12, baseY + 164); ctx.textAlign = 'left';
      }
      var metaEl = slide.querySelector('#lifeMeta');
      var metaY = baseY + 232;
      if(metaEl){
        drawRich(ctx, domSegs(metaEl, '400 27px ' + MONO, 'rgba(242,241,234,.62)', { boldFont: '700 27px ' + MONO, boldColor: FG }), x0, metaY, pw, { align: 'left', lineH: 38, maxLines: 2 });
      }
      var ev = txt(slide, '#lifeEvent');
      if(ev){
        drawRich(ctx, [{ text: ev, font: '400 33px ' + SANS, color: 'rgba(242,241,234,.68)' }], x0, metaY + 64, pw, { align: 'left', lineH: 46, maxLines: 2 });
      }
      footer(ctx, 'YEAR IN PIXELS');
    }

    // ---------- 06 Hours
    function cardHours(ctx, slide){
      var key = base(ctx, 'lilac', slide);
      var hoursCard = slide.querySelector('#hoursCard');
      var revealed = !!(hoursCard && hoursCard.classList.contains('revealed'));
      if(!revealed){
        var hg = slide.querySelector('#hourglass');
        if(hg && hg.width){
          ctx.save(); var o = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false; ctx.drawImage(hg, 540 - 64, 356, 128, 128); ctx.imageSmoothingEnabled = o; ctx.restore();
        }
        var bigQ = slide.querySelector('.big-q');
        var qlines = bigQ ? bigQ.innerHTML.split(/<br\s*\/?>/i).map(function(s){ return norm(s.replace(/<[^>]*>/g, '')); }).filter(Boolean) : ['More or less than', '12 hours?'];
        ctx.textAlign = 'center'; ctx.fillStyle = FG;
        var qy = 620;
        qlines.forEach(function(ln){
          var qs = fitSize(ln, 92, CW); ctx.font = '400 ' + qs + 'px ' + PIX; ctx.fillText(ln, 540, qy); qy += Math.round(qs * 1.08);
        });
        ctx.textAlign = 'left';
        var pre = txt(slide, '.pre');
        if(pre) drawRich(ctx, [{ text: pre, font: '400 33px ' + SANS, color: 'rgba(242,241,234,.66)' }], 540, qy + 34, CW - 100, { align: 'center', lineH: 46, maxLines: 3 });
        var hbtns = Array.prototype.slice.call(slide.querySelectorAll('.hbtn'));
        if(hbtns.length){
          var by = Math.min(1450, qy + 176), bw = (CW - 26) / 2, bh = 158;
          hbtns.forEach(function(el, i){
            var x = L + i * (bw + 26);
            pathRound(ctx, x, by, bw, bh, 16); ctx.fillStyle = 'rgba(10,12,21,.78)'; ctx.fill();
            ctx.strokeStyle = '#2c2f43'; ctx.lineWidth = 2; pathRound(ctx, x, by, bw, bh, 16); ctx.stroke();
            var lab = norm((el.querySelector('span') || {}).textContent || (i ? 'Over' : 'Under')).toUpperCase();
            var val = norm((el.querySelector('b') || {}).textContent || '');
            ctx.fillStyle = 'rgba(242,241,234,.58)'; ctx.font = '700 24px ' + MONO; trackedAt(ctx, lab, x + 34, by + 54, 2.6, 'left');
            var vs = fitSize(val, 54, bw - 68); ctx.fillStyle = FG; ctx.font = '400 ' + vs + 'px ' + PIX; ctx.fillText(val, x + 32, by + 122);
          });
        }
      } else {
        var hb = slide.querySelector('.hours-big');
        var main = hb ? norm((hb.childNodes[0] || {}).textContent || hb.textContent) : '';
        var unit = hb && hb.querySelector('span') ? norm(hb.querySelector('span').textContent) : 'hours';
        var hs = fitSize(main, 196, CW - 20);
        ctx.textAlign = 'center'; ctx.fillStyle = key; ctx.font = '400 ' + hs + 'px ' + PIX; ctx.fillText(main, 540, 720);
        ctx.fillStyle = 'rgba(242,241,234,.62)'; ctx.font = '700 32px ' + MONO; trackedAt(ctx, unit.toUpperCase(), 540, 788, 7.0, 'center');
        var ansTok = txt(slide, '.ans-tok');
        if(ansTok){ ctx.fillStyle = FG; ctx.font = '400 58px ' + PIX; ctx.fillText(ansTok, 540, 918); }
        var note = txt(slide, '.ans-note');
        if(note){ ctx.textAlign = 'left'; drawRich(ctx, [{ text: note, font: '400 35px ' + SANS, color: 'rgba(242,241,234,.66)' }], 540, 1000, CW - 90, { align: 'center', lineH: 50, maxLines: 4 }); }
      }
      footer(ctx, 'HOURS ON THE CLOCK');
    }

    // ---------- 07 Top model / Neon Skyline (mirrors the live slide including current tower selection)
    function cardRelay(ctx, slide){
      var key = base(ctx, 'lilac', slide);
      var tmNameEl = slide.querySelector('.tm-top > div:first-child');
      var topName = tmNameEl ? norm(tmNameEl.textContent) : '';
      var topPct = txt(slide, '.tm-pct b') || '';
      /* top model block */
      ctx.fillStyle = key; ctx.font = '700 25px ' + MONO; trackedAt(ctx, 'TOP MODEL', L, 230, 3.6, 'left');
      ctx.font = '400 98px ' + PIX; ctx.fillStyle = key; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic'; ctx.fillText(topPct, R, 322);
      var pctW = ctx.measureText(topPct).width; ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(242,241,234,.58)'; ctx.font = '700 21px ' + MONO; trackedAt(ctx, 'OF EVERYTHING', R, 358, 2.2, 'right');
      var ns = fitSize(topName, 102, CW - pctW - 46);
      gradText(ctx, topName, L - 2, 322, ns, 'left');
      var shareEl = slide.querySelector('.tm-share');
      var shareEnd = 402;
      if(shareEl){
        shareEnd = drawRich(ctx, domSegs(shareEl, '400 31px ' + MONO, 'rgba(242,241,234,.66)', { boldFont: '700 31px ' + MONO, boldColor: FG }), L, 402, CW, { align: 'left', lineH: 42, maxLines: 2 });
      }
      var divY = Math.max(440, shareEnd + 34), yOff = divY - 440;
      divider(ctx, divY, L, R, 'rgba(242,241,234,.12)', 2);
      /* sky chart head */
      ctx.fillStyle = 'rgba(242,241,234,.64)'; ctx.font = '700 22px ' + MONO; trackedAt(ctx, 'WHO RAN EACH MONTH', L, 486 + yOff, 2.2, 'left');
      ctx.fillStyle = 'rgba(242,241,234,.48)'; ctx.font = '700 21px ' + MONO; trackedAt(ctx, 'TOWER HEIGHT = TOKENS', R, 486 + yOff, 2.0, 'right');
      var towerEls = Array.prototype.slice.call(slide.querySelectorAll('.twr'));
      var towers = towerEls.map(function(el, i){
        var segEls = Array.prototype.slice.call(el.querySelectorAll('.twr-body i'));
        var segs = segEls.map(function(it){ return { flex: parseFloat(it.style.flex) || 1, color: (it.style.background || it.style.backgroundColor || '#343a52').trim() }; });
        var hRaw = parseFloat(el.style.getPropertyValue('--h')) || 0.05;
        var tok = parseFloat(el.getAttribute('data-tokens')) || 0;
        return { el: el, i: i, month: el.getAttribute('data-month') || '', tokens: tok, segs: segs, h: Math.max(0.032, hRaw), sel: el.classList.contains('sel'), def: el.hasAttribute('data-default') };
      });
      var selIdx = -1; towers.forEach(function(t, i){ if(t.sel) selIdx = i; });
      if(selIdx < 0){
        towers.forEach(function(t, i){ if(t.def) selIdx = i; });
        if(selIdx < 0){ var mx = -1; towers.forEach(function(t, i){ if(t.tokens > mx){ mx = t.tokens; selIdx = i; } }); }
      }
      var n = towers.length;
      if(n){
        /* reign bracket */
        var reignEl = slide.querySelector('.reign'), reignTag = txt(slide, '.reign-tag');
        var chartX = L, chartW = CW, gap = n > 10 ? 12 : 16, colW = (chartW - gap * (n - 1)) / n;
        var baseY = 1124 + yOff, maxH = 468;
        if(reignTag && reignEl){
          var gc = reignEl.style.gridColumn || reignEl.style.getPropertyValue('grid-column') || '';
          var m = /(\d+)\s*\/\s*(?:span\s*)?(\d+)/.exec(gc);
          var rs = m ? parseInt(m[1], 10) : 1, rsp = m ? parseInt(m[2], 10) : n;
          if(m && /span/.test(gc) === false){ rsp = parseInt(m[2], 10) - rs + 1; }
          var rx1 = chartX + (rs - 1) * (colW + gap), rx2 = rx1 + rsp * colW + (rsp - 1) * gap, rcx = (rx1 + rx2) / 2;
          ctx.fillStyle = key; ctx.font = '700 20px ' + MONO; trackedAt(ctx, reignTag.toUpperCase(), rcx, 572 + yOff, 1.5, 'center');
          ctx.strokeStyle = 'rgba(216,255,62,.82)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(rx1, 590 + yOff); ctx.lineTo(rx1, 580 + yOff); ctx.lineTo(rx2, 580 + yOff); ctx.lineTo(rx2, 590 + yOff); ctx.stroke();
        }
        towers.forEach(function(t, i){
          var x = chartX + i * (colW + gap), h = Math.min(maxH, t.h * maxH), y = baseY - h;
          var isSel = i === selIdx;
          if(isSel) y -= 8;
          var sum = 0; t.segs.forEach(function(sg){ sum += Math.max(0, sg.flex); }); sum = sum || 1;
          ctx.save();
          if(!isSel && selIdx >= 0) ctx.globalAlpha = .74;
          pathRound(ctx, x, y, colW, h + (isSel ? 8 : 0), 7); ctx.fillStyle = '#343a52'; ctx.fill();
          pathRound(ctx, x, y, colW, h + (isSel ? 8 : 0), 7); ctx.clip();
          var sy = y;
          t.segs.forEach(function(sg){
            var sh = h * (Math.max(0, sg.flex) / sum);
            ctx.fillStyle = sg.color; ctx.fillRect(x, sy, colW, sh + 1); sy += sh;
          });
          ctx.restore();
          if(isSel){
            ctx.save(); ctx.strokeStyle = 'rgba(242,241,234,.34)'; ctx.lineWidth = 2.5; pathRound(ctx, x, y, colW, h + 8, 7); ctx.stroke(); ctx.restore();
            ctx.save(); ctx.shadowColor = 'rgba(216,255,62,.4)'; ctx.shadowBlur = 24; ctx.strokeStyle = 'rgba(216,255,62,.32)'; ctx.lineWidth = 2; pathRound(ctx, x, y, colW, h + 8, 7); ctx.stroke(); ctx.restore();
          }
        });
        /* months */
        var mlabs = Array.prototype.slice.call(slide.querySelectorAll('.mlab'));
        mlabs.slice(0, n).forEach(function(el, i){
          var x = chartX + i * (colW + gap), cx = x + colW / 2, on = i === selIdx;
          ctx.textAlign = 'center'; ctx.fillStyle = on ? FG : 'rgba(242,241,234,.5)'; ctx.font = '700 20px ' + MONO;
          ctx.fillText(norm(el.textContent).toUpperCase(), cx, 1172 + yOff);
          if(on){ ctx.fillStyle = key; pathRound(ctx, cx - colW * .32, 1154 + yOff, colW * .64, 4, 2); ctx.fill(); }
        });
        ctx.textAlign = 'left';
        /* legend */
        var legend = Array.prototype.slice.call(slide.querySelectorAll('.sky-legend span')).map(function(el){
          var ci = el.querySelector('i');
          return { name: norm(el.textContent), color: ci ? (ci.style.background || ci.style.backgroundColor || '#343a52') : '#343a52' };
        });
        var legendBottom = 1228 + yOff;
        if(legend.length){
          ctx.font = '400 21px ' + MONO;
          var lx = L, ly = 1228 + yOff;
          legend.forEach(function(lg){
            var w = 18 + 8 + ctx.measureText(lg.name).width;
            if(lx + w > R && lx > L){ lx = L; ly += 34; }
            ctx.fillStyle = lg.color; pathRound(ctx, lx, ly - 15, 15, 15, 4); ctx.fill();
            ctx.fillStyle = 'rgba(242,241,234,.64)'; ctx.fillText(lg.name, lx + 23, ly);
            lx += w + 24;
          });
          legendBottom = ly;
        }
        /* readout (current selection) */
        var rdY = Math.max(1290, legendBottom + 34);
        divider(ctx, rdY, L, R, 'rgba(242,241,234,.14)', 2);
        var when = txt(slide, '#skyWhen'), idxTxt = txt(slide, '#skyIdx');
        ctx.fillStyle = 'rgba(242,241,234,.5)'; ctx.font = '700 21px ' + MONO;
        if(when) trackedAt(ctx, when.toUpperCase(), L, rdY + 48, 2.0, 'left');
        if(idxTxt) trackedAt(ctx, idxTxt.toUpperCase(), R, rdY + 48, 2.0, 'right');
        var curModel = txt(slide, '#skyModel') || (towers[selIdx] ? towerEls[selIdx].getAttribute('data-model') : '');
        var curPct = txt(slide, '#skyPct');
        var dotEl = slide.querySelector('#skyDot'), modelEl = slide.querySelector('#skyModel'), pctEl = slide.querySelector('#skyPct');
        var curColor = (modelEl && modelEl.style.color) || (dotEl && dotEl.style.background) || key;
        if(!curColor) curColor = key;
        var ms = fitSize(curModel, 54, CW * .74);
        ctx.fillStyle = curColor; pathRound(ctx, L, rdY + 80, 16, 16, 4); ctx.fill();
        ctx.fillStyle = curColor; ctx.font = '400 ' + ms + 'px ' + PIX; ctx.fillText(curModel, L + 30, rdY + 96);
        if(curPct){ ctx.textAlign = 'right'; ctx.fillStyle = curColor; ctx.font = '400 54px ' + PIX; ctx.fillText(curPct, R, rdY + 96); ctx.textAlign = 'left'; }
        var subEl = slide.querySelector('#skySub');
        if(subEl){
          drawRich(ctx, domSegs(subEl, '400 30px ' + SANS, 'rgba(242,241,234,.62)', { boldFont: '700 30px ' + SANS, boldColor: FG }), L, rdY + 152, CW, { align: 'left', lineH: 42, maxLines: 2 });
        }
      } else {
        footer(ctx, 'TOP MODEL'); return;
      }
      footer(ctx, 'TOP MODEL');
    }

    // ---------- 08 Top Projects
    function cardTopProjects(ctx, slide){
      var key = base(ctx, 'lilac', slide);
      var headEl = slide.querySelector('.proj-head');
      var endY = 380;
      if(headEl){
        endY = drawRich(ctx, domSegs(headEl, '400 78px ' + PIX, FG, { emFont: '400 78px ' + PIX, emColor: key }), L, 348, CW, { align: 'left', lineH: 86, maxLines: 3 });
      }
      var rowEls = Array.prototype.slice.call(slide.querySelectorAll('.proj-row'));
      var rows = rowEls.map(function(el){
        var nameEl = el.querySelector('.proj-name'), valEl = el.querySelector('.proj-val');
        var val = '', pct = '';
        if(valEl){ var em = valEl.querySelector('em'); pct = em ? norm(em.textContent) : ''; val = norm(valEl.textContent).replace(pct, '').trim(); }
        var sRaw = el.style.getPropertyValue('--s'); var score = parseFloat(sRaw) || 0.02;
        return { rank: txt(el, '.proj-rank'), name: nameEl ? norm(nameEl.textContent) : '', val: val, pct: pct, score: Math.max(0.02, Math.min(1, score)), top: el.classList.contains('is-top') };
      });
      var startY = Math.max(548, endY + 104), availH = 1668 - startY, n = Math.max(1, rows.length), rowH = Math.min(206, availH / n);
      rows.forEach(function(r, i){
        var top = startY + i * rowH;
        if(i > 0) divider(ctx, top - 8, L, R, 'rgba(242,241,234,.1)', 2);
        ctx.fillStyle = 'rgba(242,241,234,.48)'; ctx.font = '400 25px ' + MONO; ctx.fillText(r.rank, L, top + 62);
        var nameMaxW = CW - 80 - 230, ns = fitSize(r.name, 46, nameMaxW);
        ctx.fillStyle = r.top ? key : FG; ctx.font = '400 ' + ns + 'px ' + PIX; ctx.fillText(r.name, L + 78, top + 64);
        ctx.textAlign = 'right';
        if(r.pct){ ctx.fillStyle = r.top ? key : 'rgba(242,241,234,.58)'; ctx.font = '400 27px ' + MONO; ctx.fillText(r.pct, R, top + 64); }
        if(r.val){ var pw = r.pct ? ctx.measureText(r.pct).width : 0; ctx.fillStyle = FG; ctx.font = '400 44px ' + PIX; ctx.fillText(r.val, R - pw - 18, top + 64); }
        ctx.textAlign = 'left';
        var ty = top + Math.min(rowH - 34, 108), th = 10, tw = CW - 78;
        pathRound(ctx, L + 78, ty, tw, th, 5); ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fill();
        pathRound(ctx, L + 78, ty, Math.max(8, tw * r.score), th, 5); ctx.fillStyle = r.top ? key : '#9a9aa8'; ctx.fill();
      });
      footer(ctx, 'TOP PROJECTS');
    }

    // ---------- 09 Receipts
    function cardReceipts(ctx, slide){
      var key = base(ctx, 'coral', slide);
      var artEl = slide.querySelector('#receiptArt');
      var art = (artEl && artEl._full) || artEl;
      var asy = 208, ash = CW * 32 / 96;
      ctx.save(); pathRound(ctx, L, asy, CW, ash, 26); ctx.clip();
      if(art && art.width){
        ctx.fillStyle = '#070a14'; ctx.fillRect(L, asy, CW, ash);
        var o = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
        ctx.drawImage(art, L, asy, CW, ash);
        ctx.imageSmoothingEnabled = o;
      } else {
        var ag = ctx.createLinearGradient(0, asy, 0, asy + ash);
        ag.addColorStop(0, '#0a1020'); ag.addColorStop(1, '#15233e');
        ctx.fillStyle = ag; ctx.fillRect(L, asy, CW, ash);
      }
      ctx.restore();
      ctx.strokeStyle = '#1b2740'; ctx.lineWidth = 2; pathRound(ctx, L, asy, CW, ash, 26); ctx.stroke();
      var tiles = Array.prototype.slice.call(slide.querySelectorAll('.rc')).slice(0, 6).map(function(el){
        var bEl = el.querySelector('b'), metaEl = el.querySelector('.rc-meta');
        var labelEl = metaEl ? metaEl.querySelector('span') : el.querySelector('span');
        var noteEl = metaEl ? metaEl.querySelector('em') : null;
        return {
          value: norm(bEl ? bEl.textContent : ''),
          label: norm(labelEl ? labelEl.textContent : ''),
          note: norm(noteEl ? noteEl.textContent : ''),
          color: (el.style.getPropertyValue('--rc') || '').trim(),
          line: (el.style.getPropertyValue('--rc-line') || '').trim(),
          glow: (el.style.getPropertyValue('--rc-glow') || '').trim()
        };
      });
      var n = Math.max(1, tiles.length), rowsN = Math.ceil(n / 2), gap = 24;
      var startY = asy + ash + 38, availH = 1668 - startY;
      var tileH = Math.min(300, Math.max(110, Math.floor((availH - (rowsN - 1) * gap) / rowsN)));
      var colW = (CW - gap) / 2;
      tiles.forEach(function(t, i){
        var c = i % 2, r = Math.floor(i / 2), x = L + c * (colW + gap), y = startY + r * (tileH + gap);
        pathRound(ctx, x, y, colW, tileH, 22); ctx.fillStyle = 'rgba(10,12,21,.66)'; ctx.fill();
        if(t.glow){
          var tg = ctx.createRadialGradient(x + colW * .08, y, 0, x + colW * .08, y, colW * 1.15);
          tg.addColorStop(0, t.glow); tg.addColorStop(1, 'rgba(10,12,21,0)');
          ctx.save(); pathRound(ctx, x, y, colW, tileH, 22); ctx.clip();
          ctx.fillStyle = tg; ctx.fillRect(x, y, colW, tileH); ctx.restore();
        }
        ctx.strokeStyle = t.line || '#232637'; ctx.lineWidth = 2; pathRound(ctx, x, y, colW, tileH, 22); ctx.stroke();
        var vs = fitSize(t.value, 102, colW - 72);
        ctx.fillStyle = t.color || FG; ctx.font = '400 ' + vs + 'px ' + PIX; ctx.fillText(t.value, x + 36, y + 48 + vs * .82);
        ctx.font = '400 29px ' + MONO; ctx.fillStyle = 'rgba(242,241,234,.62)';
        var lines = wrapLines(ctx, t.label, colW - 72); if(lines.length > 2) lines = lines.slice(0, 2);
        for(var li = 0; li < lines.length; li++) ctx.fillText(lines[li], x + 36, y + tileH - 48 - (lines.length - 1 - li) * 40);
        if(t.note){
          var ns = 21; ctx.font = '400 ' + ns + 'px ' + MONO;
          while(ns > 13 && ctx.measureText(t.note).width > colW - 72){ ns -= 1; ctx.font = '400 ' + ns + 'px ' + MONO; }
          ctx.fillStyle = 'rgba(242,241,234,.4)'; ctx.fillText(t.note, x + 36, y + tileH - 18);
        }
      });
      footer(ctx, 'RECEIPTS');
    }

    // ---------- 10 Group chat
    function cardChat(ctx, slide){
      var key = base(ctx, 'coral', slide);
      var win = slide.querySelector('.gc-win');
      if(!win){ footer(ctx, 'GROUP CHAT'); return; }
      var members = Array.prototype.slice.call(win.querySelectorAll('.gc-member'));
      var entries = Array.prototype.slice.call(win.querySelectorAll('.gc-log > *'));
      var logW = CW, maxBubW = CW * .78, logPadX = 30, avaSize = 44, gap = 16;
      /* pre-compute entry layouts */
      var plan = [], totalH = 0;
      function pushPlan(o){ plan.push(o); totalH += o.h + o.gap; }
      entries.forEach(function(el){
        if(el.classList.contains('gc-row')){
          var pEl = el.querySelector('.gc-bub p'), whoEl = el.querySelector('.gc-who'), whoEm = whoEl ? whoEl.querySelector('em') : null;
          var text = pEl ? norm(pEl.textContent) : '';
          var font = '400 32px ' + SANS;
          ctx.font = font; var lines = wrapLines(ctx, text, maxBubW - 60); if(lines.length > 3){ lines = lines.slice(0, 3); lines[2] = lines[2].replace(/\s+\S*$/, '') + '…'; }
          var tw = 0; lines.forEach(function(ln){ var w = ctx.measureText(ln).width; if(w > tw) tw = w; });
          var label = whoEl ? norm(whoEl.childNodes[0] ? whoEl.childNodes[0].textContent : whoEl.textContent).replace(whoEm ? norm(whoEm.textContent) : '', '').trim() : '';
          var when = whoEm ? norm(whoEm.textContent) : '';
          var bubW = Math.min(maxBubW, Math.max(180, tw + 60)), bubH = 18 + 28 + lines.length * 44 + 18;
          var color = (el.style.getPropertyValue('--c') || '').trim() || key;
          var svg = el.querySelector('.gc-ava svg');
          pushPlan({ kind: 'row', el: el, side: el.classList.contains('right') ? 'right' : 'left', lines: lines, label: label, when: when, bubW: bubW, bubH: bubH, color: color, svg: svg, h: bubH, gap: 20 });
        } else if(el.classList.contains('gc-sys')){
          pushPlan({ kind: 'sys', text: norm(el.textContent), h: 46, gap: 20 });
        } else if(el.classList.contains('gc-typing')){
          var tcol = (el.style.getPropertyValue('--c') || '').trim() || key, bEl = el.querySelector('b');
          pushPlan({ kind: 'typing', label: bEl ? norm(bEl.textContent) : '', text: norm(el.textContent).replace(bEl ? norm(bEl.textContent) : '', '').trim(), color: tcol, h: 44, gap: 20 });
        } else if(el.classList.contains('gc-note')){
          var noteText = norm(el.textContent);
          ctx.font = '400 26px ' + MONO;
          var noteLines = wrapLines(ctx, noteText, CW - 112);
          if(noteLines.length > 4){ noteLines = noteLines.slice(0, 4); noteLines[3] = noteLines[3].replace(/\s+\S*$/, '') + '…'; }
          pushPlan({ kind: 'note', lines: noteLines, h: noteLines.length * 44 + 24, gap: 10 });
        }
      });
      var barH = 78, memH = 192, logPadTop = 22, logPadBot = 20, noteExtra = 16;
      var totalLogH = totalH + logPadTop + logPadBot + noteExtra;
      var winH = barH + memH + totalLogH;
      var maxWinH = 1556;
      if(winH > maxWinH){ /* shrink vertical gaps proportionally */ var over = winH - maxWinH; totalH -= over; winH = maxWinH; }
      var wy = 210 + Math.max(0, (maxWinH - winH) / 2 * .35);
      frame(ctx, L, wy, CW, winH, 30, key);
      /* clip content to window */
      ctx.save(); pathRound(ctx, L, wy, CW, winH, 30); ctx.clip();
      /* top bar */
      ctx.fillStyle = 'rgba(255,255,255,.02)'; ctx.fillRect(L, wy, CW, barH);
      [['#ff5fb2', 0], ['#d8ff3e', 1], ['#5fe3ff', 2]].forEach(function(d){ ctx.fillStyle = d[0]; ctx.beginPath(); ctx.arc(L + 46 + d[1] * 26, wy + barH / 2, 8, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = 'rgba(242,241,234,.64)'; ctx.font = '700 22px ' + MONO; trackedAt(ctx, 'AGENTS · GROUP CHAT', 540, wy + 47, 2.4, 'center');
      ctx.fillStyle = 'rgba(242,241,234,.48)'; ctx.font = '700 20px ' + MONO; trackedAt(ctx, (txt(slide, '.gc-count') || '').toUpperCase(), R - 40, wy + 46, 1.8, 'right');
      divider(ctx, wy + barH, L, R, 'rgba(255,255,255,.08)', 2);
      /* members strip */
      var memY = wy + barH, memN = Math.max(1, members.length), memW = CW / memN;
      ctx.fillStyle = 'rgba(255,255,255,.018)'; ctx.fillRect(L, memY, CW, memH);
      members.forEach(function(m, i){
        var mx = L + i * memW, mcx = mx + memW / 2;
        if(i > 0) divider(ctx, memY, mx, mx, 'rgba(255,255,255,.08)', memH);
        var col = (m.style.getPropertyValue('--c') || '').trim() || getComputedStyle(m).color || key;
        var svg = m.querySelector('.gc-ava svg');
        if(!drawSvgIcon(ctx, svg, mcx - 27, memY + 24, 54, col)){ ctx.fillStyle = col; ctx.beginPath(); ctx.arc(mcx, memY + 50, 20, 0, Math.PI * 2); ctx.fill(); }
        ctx.textAlign = 'center'; ctx.fillStyle = FG; ctx.font = '400 28px ' + PIX;
        var nm = txt(m, '.gc-mname'); var nms = fitSize(nm, 28, memW - 20); ctx.font = '400 ' + nms + 'px ' + PIX; ctx.fillText(nm, mcx, memY + 118);
        var mt = m.querySelector('.gc-mtok');
        if(mt){
          var mainT = norm(mt.childNodes[0] ? mt.childNodes[0].textContent : mt.textContent);
          var sufT = mt.querySelector('span') ? norm(mt.querySelector('span').textContent) : '';
          ctx.font = '400 33px ' + PIX; var mw = ctx.measureText(mainT).width; ctx.font = '400 16px ' + MONO; var sw = sufT ? ctx.measureText(sufT).width + 8 : 0;
          var sx = mcx - (mw + sw) / 2;
          ctx.textAlign = 'left'; ctx.fillStyle = col; ctx.font = '400 33px ' + PIX; ctx.fillText(mainT, sx, memY + 156);
          if(sufT){ ctx.fillStyle = 'rgba(242,241,234,.55)'; ctx.font = '400 16px ' + MONO; ctx.fillText(sufT, sx + mw + 8, memY + 154); }
        }
        ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(242,241,234,.55)'; ctx.font = '700 17px ' + MONO;
        var stat = txt(m, '.gc-mstat').toUpperCase(); var sts = 1.2, stw = trackedWidth(ctx, stat, sts); if(stw > memW - 16){ sts = .4; }
        trackedAt(ctx, stat, mcx, memY + 180, sts, 'center');
      });
      ctx.textAlign = 'left';
      divider(ctx, memY + memH, L, R, 'rgba(255,255,255,.08)', 2);
      /* log entries */
      var cy = memY + memH + logPadTop;
      if(totalLogH > 0 && totalH < totalLogH - logPadTop - logPadBot){ /* nothing */ }
      plan.forEach(function(p){
        if(p.kind === 'row'){
          var bubbleX = p.side === 'left' ? L + logPadX + avaSize + gap : R - logPadX - avaSize - gap - p.bubW;
          var bubbleY = cy, r = p.side === 'left' ? [10, 24, 24, 10] : [24, 10, 10, 24];
          pathRound(ctx, bubbleX, bubbleY, p.bubW, p.bubH, r); ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fill();
          ctx.save(); pathRound(ctx, bubbleX, bubbleY, p.bubW, p.bubH, r); ctx.clip();
          ctx.fillStyle = p.color; ctx.fillRect(p.side === 'left' ? bubbleX : bubbleX + p.bubW - 5, bubbleY, 5, p.bubH); ctx.restore();
          var ax = p.side === 'left' ? L + logPadX : R - logPadX - avaSize, ay = bubbleY + p.bubH - avaSize - 2;
          if(!drawSvgIcon(ctx, p.svg, ax, ay, avaSize, p.color)){ ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(ax + avaSize / 2, ay + avaSize / 2, avaSize * .38, 0, Math.PI * 2); ctx.fill(); }
          /* who */
          var wx = bubbleX + 28, wy2 = bubbleY + 36;
          ctx.fillStyle = p.color; ctx.font = '700 19px ' + MONO; var lw = trackedWidth(ctx, p.label.toUpperCase(), 1.5); tracked(ctx, p.label.toUpperCase(), wx, wy2, 1.5);
          if(p.when){ ctx.fillStyle = 'rgba(242,241,234,.42)'; ctx.font = '600 19px ' + MONO; ctx.fillText(p.when.toUpperCase(), wx + lw + 12, wy2); }
          /* text */
          ctx.fillStyle = FG; ctx.font = '400 32px ' + SANS;
          for(var li = 0; li < p.lines.length; li++) ctx.fillText(p.lines[li], bubbleX + 30, bubbleY + 82 + li * 44);
          cy += p.h + p.gap;
        } else if(p.kind === 'sys'){
          ctx.font = '700 19px ' + MONO; var sp = 1.6, sw2 = trackedWidth(ctx, p.text.toUpperCase(), sp), pw = sw2 + 68, px = 540 - pw / 2, py = cy + 6, ph = 44;
          pathRound(ctx, px, py, pw, ph, ph / 2); ctx.fillStyle = 'rgba(255,255,255,.045)'; ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 2; pathRound(ctx, px, py, pw, ph, ph / 2); ctx.stroke();
          ctx.fillStyle = '#ff8a5c'; ctx.beginPath(); ctx.arc(px + 28, py + ph / 2, 4.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(242,241,234,.62)'; tracked(ctx, p.text.toUpperCase(), px + 44, py + 30, sp);
          cy += p.h + p.gap;
        } else if(p.kind === 'typing'){
          var tx0 = L + logPadX + 28, ty0 = cy + 6;
          ctx.fillStyle = p.color; ctx.font = '700 21px ' + MONO; var tlw = ctx.measureText(p.label.toUpperCase()).width; ctx.fillText(p.label.toUpperCase(), tx0, ty0 + 24);
          ctx.fillStyle = 'rgba(242,241,234,.58)'; ctx.fillText(' ' + p.text.toUpperCase(), tx0 + tlw, ty0 + 24);
          var dotsX = tx0 + tlw + ctx.measureText(' ' + p.text.toUpperCase()).width + 14;
          [0, 1, 2].forEach(function(di){ ctx.save(); ctx.globalAlpha = .55; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(dotsX + di * 14, ty0 + 18, 4, 0, Math.PI * 2); ctx.fill(); ctx.restore(); });
          cy += p.h + p.gap;
        } else if(p.kind === 'note'){
          var nx = L + logPadX + 8;
          ctx.fillStyle = 'rgba(242,241,234,.58)';
          ctx.font = '400 26px ' + MONO;
          for(var nli = 0; nli < p.lines.length; nli++) ctx.fillText(p.lines[nli], nx, cy + 36 + nli * 44);
          cy += p.h + p.gap + noteExtra;
        }
      });
      ctx.restore();
      footer(ctx, 'GROUP CHAT');
    }

    // ---------- 11 Iceberg
    function cardIceberg(ctx, slide){
      var key = base(ctx, 'coral', slide);
      var scene = slide.querySelector('.ice-scene');
      var sx = L, sy = 232, sw = CW, sh = CW * 118 / 96;
      ctx.save(); pathRound(ctx, sx, sy, sw, sh, 28); ctx.clip();
      ctx.fillStyle = '#050a14'; ctx.fillRect(sx, sy, sw, sh);
      var topCv = slide.querySelector('#iceTop'), massCv = slide.querySelector('#iceMass');
      var o = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
      if(topCv && topCv.width){ ctx.drawImage(topCv, sx, sy, sw, sh * 38 / 118); }
      if(massCv && massCv.width){ ctx.drawImage(massCv, sx, sy + sh * 38 / 118, sw, sh * 80 / 118); }
      ctx.imageSmoothingEnabled = o; ctx.restore();
      ctx.strokeStyle = '#1b2a44'; ctx.lineWidth = 2; pathRound(ctx, sx, sy, sw, sh, 28); ctx.stroke();
      /* fresh callout top-right */
      ctx.textAlign = 'right';
      ctx.fillStyle = key; ctx.font = '700 23px ' + MONO; trackedAt(ctx, 'FRESH', R - 44, sy + 76, 3.0, 'right');
      var fresh = txt(slide, '.ice-callout b') || '0%';
      var fs = fitSize(fresh, 68, sw * .3); ctx.fillStyle = key; ctx.font = '400 ' + fs + 'px ' + PIX; ctx.fillText(fresh, R - 44, sy + 150);
      ctx.fillStyle = 'rgba(242,241,234,.76)'; ctx.font = '400 24px ' + SANS; ctx.fillText('input, output & reasoning', R - 44, sy + 190);
      /* cache label over the submerged mass */
      var lblCx = 540, lblCy = sy + sh * .57;
      ctx.save(); ctx.translate(lblCx, lblCy); ctx.scale(1, .55);
      var rg = ctx.createRadialGradient(0, 0, 0, 0, 0, 370);
      rg.addColorStop(0, 'rgba(3,7,15,.78)'); rg.addColorStop(.55, 'rgba(3,7,15,.38)'); rg.addColorStop(1, 'rgba(3,7,15,0)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, 370, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      ctx.textAlign = 'center';
      var cache = txt(slide, '.ice-pct') || '0%';
      var cs = fitSize(cache, 168, sw * .78);
      ctx.fillStyle = key; ctx.font = '400 ' + cs + 'px ' + PIX; ctx.fillText(cache, 540, lblCy + 8);
      ctx.fillStyle = FG; ctx.font = '400 58px ' + PIX; ctx.fillText('cache reads', 540, lblCy + 86);
      ctx.fillStyle = 'rgba(242,241,234,.78)'; ctx.font = '400 29px ' + SANS; ctx.fillText('your own context, read back to the model', 540, lblCy + 138);
      ctx.textAlign = 'left';
      var scope = slide.querySelector('.ice-scope');
      if(scope){
        drawRich(ctx, domSegs(scope, '400 27px ' + MONO, 'rgba(242,241,234,.62)', { boldFont: '700 27px ' + MONO, boldColor: FG }), 540, sy + sh + 58, CW - 6, { align: 'center', lineH: 42, maxLines: 6 });
      }
      footer(ctx, 'THE ICEBERG');
    }

    // ---------- 12 Price Tag
    function cardPrice(ctx, slide){
      var key = base(ctx, 'coral', slide);
      var usd = txt(slide, '.pt-usd') || '$0', localEl = slide.querySelector('.pt-inr');
      var math = txt(slide, '.pt-math');
      var hasLocal = !!(localEl && norm(localEl.textContent));
      var py = 258, ph = hasLocal ? 548 : 430;
      frame(ctx, L, py, CW, ph, 28, key);
      var priceK = (txt(slide, '.pt-k') || 'Flat rate reference').toUpperCase();
      ctx.fillStyle = key; ctx.font = '700 24px ' + MONO; trackedAt(ctx, priceK, L + 42, py + 68, 2.2, 'left');
      if(math){ ctx.fillStyle = 'rgba(242,241,234,.5)'; ctx.font = '400 21px ' + MONO; ctx.textAlign = 'right'; ctx.fillText(math, R - 42, py + 68); ctx.textAlign = 'left'; }
      var us = fitSize(usd, 134, CW - 84); ctx.fillStyle = FG; ctx.font = '400 ' + us + 'px ' + PIX;
      var uy = py + 68 + 44 + us * .82; ctx.fillText(usd, L + 40, uy);
      var lastY = uy;
      if(hasLocal){
        var localTxt = norm(localEl.textContent);
        var ls = fitSize(localTxt, 98, CW - 120); ctx.fillStyle = key; ctx.font = '400 ' + ls + 'px ' + PIX;
        lastY = uy + 50 + ls * .82; ctx.fillText(localTxt, L + 40, lastY);
        var rate = txt(slide, '.pt-rate');
        if(rate){ ctx.fillStyle = 'rgba(242,241,234,.48)'; ctx.font = '400 23px ' + MONO; lastY += 46; ctx.fillText(rate, L + 42, lastY); }
      }
      var buyY = py + ph + 26, buyH = 392;
      frame(ctx, L, buyY, CW, buyH, 28, '#9d8cff');
      ctx.fillStyle = key; ctx.font = '700 24px ' + MONO; trackedAt(ctx, "WHAT THAT COULD'VE BOUGHT", L + 42, buyY + 68, 2.1, 'left');
      var idx = txt(slide, '#ptIdx'); if(idx){ ctx.fillStyle = 'rgba(242,241,234,.5)'; ctx.font = '400 21px ' + MONO; ctx.textAlign = 'right'; ctx.fillText(idx, R - 42, buyY + 68); ctx.textAlign = 'left'; }
      var icoEl = slide.querySelector('#ptIco'), iconSvg = icoEl ? icoEl.querySelector('svg') : null;
      var ix = L + 42, iy = buyY + 112, ib = 148;
      pathRound(ctx, ix, iy, ib, ib, 26); ctx.fillStyle = 'rgba(255,255,255,.035)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 2; pathRound(ctx, ix, iy, ib, ib, 26); ctx.stroke();
      var icol = (icoEl && getComputedStyle(icoEl).color) || key;
      if(!drawSvgIcon(ctx, iconSvg, ix + 24, iy + 24, ib - 48, icol)){ ctx.fillStyle = icol; ctx.beginPath(); ctx.arc(ix + ib / 2, iy + ib / 2, 26, 0, Math.PI * 2); ctx.fill(); }
      var what = txt(slide, '#ptWhat'), how = txt(slide, '#ptHow');
      var ws = fitSize(what, 62, CW - 42 - 42 - ib - 40); ctx.fillStyle = FG; ctx.font = '400 ' + ws + 'px ' + PIX; ctx.fillText(what, ix + ib + 34, iy + 68);
      if(how){ ctx.fillStyle = 'rgba(242,241,234,.62)'; ctx.font = '400 28px ' + MONO; ctx.fillText(how, ix + ib + 36, iy + 122); }
      var dots = Array.prototype.slice.call(slide.querySelectorAll('.pt-dots i'));
      var dx = ix, dy = iy + ib + 30;
      dots.forEach(function(d, i){
        var on = d.classList.contains('on');
        pathRound(ctx, dx + i * 46, dy, 34, 8, 4); ctx.fillStyle = on ? key : 'rgba(255,255,255,.14)'; ctx.fill();
      });
      var footEl = slide.querySelector('.pt-foot');
      if(footEl){
        drawRich(ctx, domSegs(footEl, '400 25px ' + MONO, 'rgba(242,241,234,.58)', { boldFont: '700 25px ' + MONO, boldColor: FG, limeColor: key }), L + 2, buyY + buyH + 60, CW - 4, { align: 'left', lineH: 38, maxLines: 5 });
      }
      footer(ctx, 'PRICE TAG');
    }

    // ---------- 13 Subagent calendar
    function cardCorp(ctx, slide){
      var key = base(ctx, 'lime', slide);
      var py = 228, ph = 560;
      frame(ctx, L, py, CW, ph, 28, key);
      var pad = 40;
      ctx.fillStyle = 'rgba(242,241,234,.62)'; ctx.font = '700 22px ' + MONO;
      var title = 'SUBAGENTS PER DAY'; trackedAt(ctx, title, L + pad, py + 68, 2.2, 'left');
      ctx.fillStyle = 'rgba(242,241,234,.48)'; ctx.font = '400 20px ' + MONO; ctx.textAlign = 'right'; ctx.fillText((txt(slide, '.cal-range') || '').toUpperCase(), R - pad, py + 68); ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(242,241,234,.56)'; ctx.font = '400 23px ' + MONO; ctx.fillText('Each square = 1 day. Brighter = more subagents started.', L + pad, py + 110);
      /* grid */
      var gridEl = slide.querySelector('#calGrid');
      var cols = parseInt(gridEl && gridEl.getAttribute('data-cols'), 10) || 31;
      var dayW = 52, gapX = 6, gapY = 6, gridX = L + pad + dayW + 8, gridW = CW - pad * 2 - dayW - 8;
      var cell = Math.max(10, Math.min(30, Math.floor((gridW - (cols - 1) * gapX) / cols)));
      var gridTop = py + 174, gridH = 7 * cell + 6 * gapY;
      /* months */
      ctx.fillStyle = 'rgba(242,241,234,.56)'; ctx.font = '700 18px ' + MONO;
      Array.prototype.slice.call(slide.querySelectorAll('.cal-months span')).forEach(function(el){
        var gc = el.style.gridColumn || el.style.getPropertyValue('grid-column') || '';
        var mm = /(\d+)/.exec(gc); var colStart = mm ? parseInt(mm[1], 10) : 1;
        var txtm = norm(el.textContent).toUpperCase();
        var x = gridX + (colStart - 1) * (cell + gapX);
        if(x + ctx.measureText(txtm).width <= R - pad + 2) ctx.fillText(txtm, x, gridTop - 18);
      });
      /* day labels */
      ctx.fillStyle = 'rgba(242,241,234,.42)'; ctx.font = '400 17px ' + MONO; ctx.textAlign = 'right';
      [['Mon', 1], ['Wed', 3], ['Fri', 5]].forEach(function(d){ ctx.fillText(d[0], L + pad + dayW - 6, gridTop + d[1] * (cell + gapY) + cell - 3); });
      ctx.textAlign = 'left';
      /* cells */
      var lvCols = ['#161b2b', 'rgba(216,255,62,.26)', 'rgba(216,255,62,.46)', 'rgba(216,255,62,.66)', 'rgba(216,255,62,.86)', '#d8ff3e'];
      Array.prototype.slice.call(slide.querySelectorAll('.hc')).forEach(function(c){
        var cc = parseInt(c.getAttribute('data-col'), 10) || 0, rr = parseInt(c.getAttribute('data-row'), 10) || 0;
        var cm = /\blv(\d+)\b/.exec(c.className); var lv = cm ? parseInt(cm[1], 10) || 0 : 0;
        var x = gridX + cc * (cell + gapX), y = gridTop + rr * (cell + gapY);
        pathRound(ctx, x, y, cell, cell, Math.max(3, cell * .18)); ctx.fillStyle = lvCols[Math.max(0, Math.min(5, lv))]; ctx.fill();
        if(c.classList.contains('sel')){ ctx.strokeStyle = '#f2f1ea'; ctx.lineWidth = 2.5; pathRound(ctx, x - 1, y - 1, cell + 2, cell + 2, Math.max(4, cell * .2)); ctx.stroke(); }
      });
      /* foot: legend + active */
      var footY = gridTop + gridH + 58;
      var fl = L + pad;
      ctx.fillStyle = 'rgba(242,241,234,.5)'; ctx.font = '700 16px ' + MONO; ctx.fillText('LESS', fl, footY); fl += ctx.measureText('LESS').width + 12;
      [ '#161b2b', 'rgba(216,255,62,.26)', 'rgba(216,255,62,.46)', 'rgba(216,255,62,.66)', 'rgba(216,255,62,.86)', '#d8ff3e' ].forEach(function(c){ pathRound(ctx, fl, footY - 15, 15, 15, 3); ctx.fillStyle = c; ctx.fill(); fl += 21; });
      ctx.fillStyle = 'rgba(242,241,234,.5)'; ctx.fillText('MORE', fl + 4, footY);
      var actEl = slide.querySelector('.cal-active');
      if(actEl) drawRich(ctx, domSegs(actEl, '700 17px ' + MONO, 'rgba(242,241,234,.5)', { boldFont: '700 17px ' + MONO, boldColor: 'rgba(242,241,234,.72)' }), R - pad, footY, 380, { align: 'right', lineH: 24, maxLines: 1 });
      /* read row */
      divider(ctx, footY + 34, L + pad, R - pad, 'rgba(242,241,234,.12)', 2);
      var dateTxt = txt(slide, '#calDate'); var ds = fitSize(dateTxt, 44, (CW - pad * 2) * .56); ctx.fillStyle = FG; ctx.font = '400 ' + ds + 'px ' + PIX; ctx.fillText(dateTxt, L + pad, footY + 86);
      var valEl = slide.querySelector('#calVal');
      if(valEl) drawRich(ctx, domSegs(valEl, '400 21px ' + MONO, 'rgba(242,241,234,.58)', { boldFont: '700 21px ' + MONO, boldColor: FG }), R - pad, footY + 84, (CW - pad * 2) * .44, { align: 'right', lineH: 26, maxLines: 1 });
      /* corp block below */
      var numEl = slide.querySelector('#corpNum') || slide.querySelector('.corp-num');
      var num = numEl ? norm(numEl.textContent) : '0B';
      var nsize = fitSize(num, 130, CW * .78);
      ctx.textAlign = 'center'; ctx.fillStyle = key; ctx.font = '400 ' + nsize + 'px ' + PIX; ctx.fillText(num, 540, py + ph + 160);
      ctx.textAlign = 'left';
      var capEl = slide.querySelector('#corpCap') || slide.querySelector('.corp-cap');
      var capEnd = py + ph + 238;
      if(capEl) capEnd = drawRich(ctx, domSegs(capEl, '400 35px ' + SANS, 'rgba(242,241,234,.66)', { boldFont: '700 35px ' + SANS, boldColor: FG }), 540, capEnd, CW - 20, { align: 'center', lineH: 48, maxLines: 2 });
      /* split bar */
      var splitY = capEnd + 54;
      var subPct = 0.5;
      var corpEl = slide.querySelector('#corp');
      if(corpEl && corpEl.getAttribute('data-pct')){ subPct = Math.max(0, Math.min(1, (parseFloat(corpEl.getAttribute('data-pct')) || 50) / 100)); }
      if(corpEl && corpEl.classList.contains('hidden')) subPct = 0;
      pathRound(ctx, L, splitY, CW, 20, 10); ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fill();
      var subW = CW * subPct;
      if(subW > 10){ pathRound(ctx, L, splitY, subW, 20, 10); var sg = ctx.createLinearGradient(L, 0, L + subW, 0); sg.addColorStop(0, '#d8ff3e'); sg.addColorStop(1, '#eaff85'); ctx.fillStyle = sg; ctx.fill(); }
      if(subW < CW - 10){ pathRound(ctx, L + subW, splitY, CW - subW, 20, 10); var dg = ctx.createLinearGradient(L + subW, 0, R, 0); dg.addColorStop(0, '#3fc9ea'); dg.addColorStop(1, '#5fe3ff'); ctx.fillStyle = dg; ctx.fill(); }
      /* legend */
      var ly = splitY + 56;
      var legendEls = slide.querySelectorAll('.corp-legend span');
      if(legendEls.length){
        var subTxt = txt(slide, '.corp-legend .cl-sub'), dirTxt = txt(slide, '.corp-legend .cl-dir');
        var lsz = 22; ctx.font = '400 ' + lsz + 'px ' + MONO;
        while(lsz > 14 && (ctx.measureText(subTxt).width + ctx.measureText(dirTxt).width + 90 > CW)){ lsz -= 1; ctx.font = '400 ' + lsz + 'px ' + MONO; }
        ctx.fillStyle = '#d8ff3e'; pathRound(ctx, L, ly - 17, 16, 16, 4); ctx.fill();
        ctx.fillStyle = 'rgba(242,241,234,.64)'; ctx.fillText(subTxt, L + 26, ly);
        ctx.textAlign = 'right'; ctx.fillStyle = '#5fe3ff'; pathRound(ctx, R - 16 - ctx.measureText(dirTxt).width - 26, ly - 17, 16, 16, 4); ctx.fill();
        ctx.fillStyle = 'rgba(242,241,234,.64)'; ctx.fillText(dirTxt, R, ly); ctx.textAlign = 'left';
      }
      /* toggle */
      var toggleTxt = txt(slide, '.corp-toggle');
      if(toggleTxt){
        ctx.font = '700 24px ' + MONO; var tgW = trackedWidth(ctx, toggleTxt, 1.2) + 64, tgY = ly + 46, tgH = 62;
        pathRound(ctx, 540 - tgW / 2, tgY, tgW, tgH, 12); ctx.strokeStyle = '#2c2f43'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = FG; tracked(ctx, toggleTxt, 540 - tgW / 2 + 32, tgY + 38, 1.2);
        ly = tgY + tgH;
      }
      /* foot */
      var footEl = slide.querySelector('.corp-foot');
      if(footEl){
        drawRich(ctx, domSegs(footEl, '400 21px ' + MONO, 'rgba(242,241,234,.56)', { boldFont: '700 21px ' + MONO, boldColor: FG }), 540, Math.min(1600, ly + 52), CW - 4, { align: 'center', lineH: 33, maxLines: 3 });
      }
      footer(ctx, 'SUBAGENT CALENDAR');
    }

    // ---------- 14 Persona
    function cardPersona(ctx, slide){
      var key = base(ctx, 'lime', slide);
      var icoEl = slide.querySelector('#prIco'), icoSvg = icoEl ? icoEl.querySelector('svg') : null;
      var icol = (icoEl && (icoEl.style.getPropertyValue('--c') || getComputedStyle(icoEl).color)) || key;
      var ix = L, iy = 218, ib = 106;
      pathRound(ctx, ix, iy, ib, ib, 26); ctx.fillStyle = 'rgba(255,255,255,.035)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 2; pathRound(ctx, ix, iy, ib, ib, 26); ctx.stroke();
      if(!drawSvgIcon(ctx, icoSvg, ix + 21, iy + 21, ib - 42, icol)){ ctx.fillStyle = icol; ctx.beginPath(); ctx.arc(ix + ib / 2, iy + ib / 2, 24, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = 'rgba(242,241,234,.48)'; ctx.font = '400 22px ' + MONO; ctx.textAlign = 'right'; ctx.fillText(txt(slide, '.pr-count'), R, iy + 42);
      var verdict = txt(slide, '#prVerdict').replace(/\.$/, '');
      var vs = fitSize(verdict, 116, CW - 10);
      gradText(ctx, verdict, L - 2, 420, vs, 'left');
      var subEl = slide.querySelector('#prSub'), subEnd = 478;
      if(subEl){
        subEnd = drawRich(ctx, domSegs(subEl, '400 36px ' + SANS, 'rgba(242,241,234,.66)', { boldFont: '700 36px ' + SANS, boldColor: FG }), L, 492, CW, { align: 'left', lineH: 50, maxLines: 5 });
      }
      /* score row */
      var scoreLabel = txt(slide, '#prLabel'), scorePct = txt(slide, '#prPct');
      var scoreY = Math.min(790, subEnd + 104);
      ctx.fillStyle = 'rgba(242,241,234,.6)'; ctx.font = '700 23px ' + MONO; trackedAt(ctx, scoreLabel.toUpperCase(), L + 2, scoreY, 2.2, 'left');
      ctx.textAlign = 'right'; ctx.fillStyle = key; ctx.font = '400 52px ' + PIX; ctx.fillText(scorePct, R, scoreY + 2); ctx.textAlign = 'left';
      var barY = scoreY + 26, barH = 13;
      pathRound(ctx, L, barY, CW, barH, 7); ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fill();
      var barEl = slide.querySelector('#prBar'), scale = 0.6;
      if(barEl){ var tr = barEl.style.transform || barEl.style.webkitTransform || ''; var mm = /scaleX\(([\d.]+)\)/.exec(tr); if(mm) scale = parseFloat(mm[1]) || 0.6; }
      scale = Math.max(0.02, Math.min(1, scale));
      pathRound(ctx, L, barY, Math.max(10, CW * scale), barH, 7); ctx.fillStyle = key; ctx.fill();
      /* badges */
      var headY = barY + 74;
      ctx.fillStyle = key; ctx.font = '700 22px ' + MONO; trackedAt(ctx, (txt(slide, '.pr-head span:first-child') || 'ALL YOUR SIDES').toUpperCase(), L + 2, headY, 1.8, 'left');
      ctx.fillStyle = 'rgba(242,241,234,.46)'; trackedAt(ctx, (txt(slide, '.pr-head span:last-child') || '').toUpperCase(), R, headY, 1.8, 'right');
      var badges = Array.prototype.slice.call(slide.querySelectorAll('.pr-badge')).map(function(b){
        var dot = b.querySelector('.pr-dot'), min = b.querySelector('.pr-mini i');
        var col = (b.style.getPropertyValue('--c') || '').trim() || (dot ? getComputedStyle(dot).backgroundColor : key);
        var sc = 0.6; if(min){ var sr = min.style.getPropertyValue('--s'); sc = parseFloat(sr) || 0.6; }
        return { name: txt(b, '.pr-badge-name'), pct: txt(b, '.pr-badge-pct'), color: col, sel: b.classList.contains('sel'), scale: Math.max(0.02, Math.min(1, sc)) };
      });
      var gap = 14, bh = 98, colW = (CW - gap) / 2, gStart = headY + 34, gEnd = gStart;
      badges.forEach(function(b, i){
        var isLastOdd = (i === badges.length - 1 && badges.length % 2 === 1);
        var col = isLastOdd ? 0 : (i % 2), row = Math.floor(i / 2);
        var bw = isLastOdd ? CW : colW, x = L + (isLastOdd ? 0 : col * (colW + gap)), y = gStart + row * (bh + gap);
        pathRound(ctx, x, y, bw, bh, 16); ctx.fillStyle = b.sel ? key : 'rgba(255,255,255,.035)'; ctx.fill();
        if(!b.sel){ ctx.strokeStyle = '#2c2f43'; ctx.lineWidth = 2; pathRound(ctx, x, y, bw, bh, 16); ctx.stroke(); }
        ctx.fillStyle = b.sel ? '#05060c' : b.color; ctx.beginPath(); ctx.arc(x + 30, y + 34, 5, 0, Math.PI * 2); ctx.fill();
        var ns = fitSize(b.name, 32, bw - 150); ctx.fillStyle = b.sel ? '#05060c' : FG; ctx.font = '400 ' + ns + 'px ' + PIX; ctx.fillText(b.name, x + 48, y + 43);
        ctx.textAlign = 'right'; ctx.fillStyle = b.sel ? 'rgba(5,6,12,.68)' : 'rgba(242,241,234,.58)'; ctx.font = '400 22px ' + MONO; ctx.fillText(b.pct, x + bw - 26, y + 42); ctx.textAlign = 'left';
        var mw = bw - 52, my = y + bh - 26, mh = 6;
        pathRound(ctx, x + 26, my, mw, mh, 3); ctx.fillStyle = b.sel ? 'rgba(5,6,12,.22)' : 'rgba(255,255,255,.1)'; ctx.fill();
        pathRound(ctx, x + 26, my, Math.max(5, mw * b.scale), mh, 3); ctx.fillStyle = b.sel ? '#05060c' : b.color; ctx.fill();
        gEnd = y + bh;
      });
      footer(ctx, 'PERSONA');
    }

    // ---------- 15 Ending
    function cardEnding(ctx, slide){
      var key = base(ctx, 'lime', slide);
      var scene = slide.querySelector('.ending-scene canvas, canvas.cover-sunset');
      var sy = 220, sh = 360;
      drawCanvasArt(ctx, scene, L, sy, CW, sh, 26, 'rgba(157,140,255,.28)', 'rgba(255,95,176,.2)');
      var name = txt(slide, '.ending-title .grad');
      var y = sy + sh + 116;
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      if(name){
        var s1 = fitSize('that’s a wrap,', 98, CW);
        ctx.fillStyle = FG; ctx.font = '400 ' + s1 + 'px ' + PIX; ctx.fillText('that’s a wrap,', 540, y);
        var s2 = fitSize(name + '.', 112, CW - 20);
        ctx.font = '400 ' + s2 + 'px ' + PIX; var tmpW = ctx.measureText(name + '.').width;
        var nx = 540 - tmpW / 2;
        gradText(ctx, name, nx, y + Math.round(s1 * 1.06), s2, 'left');
        ctx.fillStyle = key; ctx.font = '400 ' + s2 + 'px ' + PIX; var dotW = ctx.measureText('.').width; ctx.fillText('.', nx + tmpW - dotW, y + Math.round(s1 * 1.06));
        y += Math.round(s1 * 1.06) + 108;
      } else {
        var s3 = fitSize('that’s a wrap.', 106, CW);
        ctx.fillStyle = FG; ctx.font = '400 ' + s3 + 'px ' + PIX; ctx.fillText('that’s a wrap', 540, y);
        ctx.fillStyle = key; ctx.fillText('.', 540 + ctx.measureText('that’s a wrap').width / 2 + 6, y);
        y += 120;
      }
      ctx.textAlign = 'left';
      var subEl = slide.querySelector('.ending-sub');
      var subEnd = y;
      if(subEl){
        subEnd = drawRich(ctx, domSegs(subEl, '400 33px ' + MONO, 'rgba(242,241,234,.62)', { boldFont: '700 33px ' + MONO, boldColor: FG }), 540, y + 14, CW - 10, { align: 'center', lineH: 46, maxLines: 2 });
      }

      /* illustrated leaderboard card — mirrors the live ending slide's hero art + rank / CTA + post form / status */
      var boardEl = slide.querySelector('#endingBoard');
      var artEl = slide.querySelector('#endingPodium');
      var rowEl = slide.querySelector('.ending-board #boardRow');
      var statusTxt = txt(slide, '.ending-board #boardStatus');
      var showForm = !!(rowEl && !rowEl.hidden);
      var postedNow = !!(boardEl && boardEl.classList.contains('is-posted'));
      var rankTxt = txt(slide, '.ending-board #boardRank') || 'How do you rank?';
      var subTxt = txt(slide, '.ending-board #boardSub') || 'on the leaderboard';
      var viewTxt = txt(slide, '.ending-board #boardView') || 'Check it out for yourself';
      var kickerTxt = (txt(slide, '.ending-board .eb-k') || 'The token leaderboard').toUpperCase();
      var pad = 34;
      var heroH = 200, formH = 84, statusH = 34;
      var boxH = 32 + heroH + (showForm ? 18 + 1 + 18 + formH : 0) + (statusTxt ? 16 + statusH : 0) + 30;
      var boxY = Math.min(subEnd + 58, 1690 - boxH);
      var bgr = ctx.createLinearGradient(0, boxY, 0, boxY + boxH);
      bgr.addColorStop(0, '#10172b'); bgr.addColorStop(1, '#080b16');
      pathRound(ctx, L, boxY, CW, boxH, 30); ctx.fillStyle = bgr; ctx.fill();
      ctx.save(); pathRound(ctx, L, boxY, CW, boxH, 30); ctx.clip();
      var glow = ctx.createRadialGradient(L, boxY, 0, L, boxY, CW * .75);
      glow.addColorStop(0, 'rgba(157,140,255,.18)'); glow.addColorStop(.55, 'rgba(157,140,255,0)');
      ctx.fillStyle = glow; ctx.fillRect(L, boxY, CW, boxH);
      ctx.restore();
      ctx.strokeStyle = 'rgba(157,140,255,.28)'; ctx.lineWidth = 2; pathRound(ctx, L, boxY, CW, boxH, 30); ctx.stroke();
      var accent = ctx.createLinearGradient(L + 70, 0, R - 70, 0);
      accent.addColorStop(0, 'rgba(216,255,62,0)'); accent.addColorStop(.5, 'rgba(216,255,62,.55)'); accent.addColorStop(1, 'rgba(216,255,62,0)');
      ctx.fillStyle = accent; ctx.fillRect(L + 70, boxY + 1, CW - 140, 2);

      /* hero art panel */
      var heroTop = boxY + 32, artW = 224, artH = 183, artX = L + pad;
      pathRound(ctx, artX, heroTop, artW, artH, 24); ctx.fillStyle = '#0b0b22'; ctx.fill();
      ctx.save(); pathRound(ctx, artX, heroTop, artW, artH, 24); ctx.clip();
      var ag = ctx.createRadialGradient(artX + artW / 2, heroTop + artH, 0, artX + artW / 2, heroTop + artH, artW * .95);
      ag.addColorStop(0, 'rgba(157,140,255,.34)'); ag.addColorStop(.64, 'rgba(157,140,255,0)');
      ctx.fillStyle = ag; ctx.fillRect(artX, heroTop, artW, artH);
      var lg = ctx.createLinearGradient(0, heroTop, 0, heroTop + artH);
      lg.addColorStop(0, 'rgba(19,17,47,.88)'); lg.addColorStop(1, 'rgba(8,9,26,.94)');
      ctx.fillStyle = lg; ctx.fillRect(artX, heroTop, artW, artH); ctx.restore();
      if(artEl) drawCanvasArt(ctx, artEl, artX, heroTop, artW, artH, 24);
      ctx.strokeStyle = 'rgba(157,140,255,.28)'; ctx.lineWidth = 2; pathRound(ctx, artX, heroTop, artW, artH, 24); ctx.stroke();

      /* copy: kicker / rank / sub / CTA link */
      var copyX = artX + artW + 30, copyW = R - pad - copyX;
      ctx.textAlign = 'left'; ctx.fillStyle = key; ctx.font = '700 22px ' + MONO;
      trackedAt(ctx, kickerTxt, copyX, heroTop + 24, 2.0, 'left');
      var rSize = fitSize(rankTxt, 64, copyW);
      ctx.fillStyle = FG; ctx.font = '400 ' + rSize + 'px ' + PIX; ctx.fillText(rankTxt, copyX, heroTop + 100);
      var sSize = 33; ctx.font = '400 ' + sSize + 'px ' + SANS;
      while(sSize > 22 && ctx.measureText(subTxt).width > copyW){ sSize -= 1; ctx.font = '400 ' + sSize + 'px ' + SANS; }
      ctx.fillStyle = 'rgba(242,241,234,.64)'; ctx.fillText(subTxt, copyX, heroTop + 139);
      ctx.fillStyle = key; ctx.font = '700 27px ' + MONO;
      var viewW = ctx.measureText(viewTxt).width;
      ctx.fillText(viewTxt, copyX, heroTop + 184);
      ctx.fillStyle = 'rgba(216,255,62,.42)'; ctx.fillRect(copyX, heroTop + 193, viewW, 2);
      ctx.fillStyle = key; ctx.font = '400 32px ' + PIX; ctx.fillText('↗', copyX + viewW + 10, heroTop + 184);

      var cursor = boxY + 32 + heroH;
      if(showForm){
        cursor += 18;
        ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(L + pad, cursor, CW - pad * 2, 1);
        cursor += 1 + 18;
        var fy = cursor, fh = formH, fx = L + pad, fw = CW - pad * 2;
        var postTxt = txt(slide, '.ending-board #boardBtnLabel') || 'Post to board';
        var pIcon = 28, pGap = 10, pPad = 24;
        var pSize = 32; ctx.font = '400 ' + pSize + 'px ' + PIX;
        while(pSize > 20 && ctx.measureText(postTxt).width + pIcon + pGap + pPad * 2 > 320){ pSize -= 1; ctx.font = '400 ' + pSize + 'px ' + PIX; }
        var bw = ctx.measureText(postTxt).width + pIcon + pGap + pPad * 2;
        var bx = fx + fw - bw;
        pathRound(ctx, fx, fy, fw - bw - 18, fh, 18); ctx.fillStyle = 'rgba(5,6,12,.55)'; ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 2; pathRound(ctx, fx, fy, fw - bw - 18, fh, 18); ctx.stroke();
        var inputEl = slide.querySelector('.ending-board #boardName');
        var rawHandle = inputEl ? (inputEl.value || '').trim() : '';
        var handle = rawHandle ? (rawHandle.charAt(0) === '@' ? rawHandle : '@' + rawHandle) : '';
        ctx.font = '400 28px ' + MONO; ctx.textAlign = 'left';
        ctx.fillStyle = handle ? FG : 'rgba(242,241,234,.42)';
        ctx.fillText(handle || (inputEl ? (inputEl.getAttribute('placeholder') || '@username (optional)') : '@username (optional)'), fx + 22, fy + fh / 2 + 10);
        var pgrad = ctx.createLinearGradient(0, fy, 0, fy + fh); pgrad.addColorStop(0, '#e9ff86'); pgrad.addColorStop(.58, '#d8ff3e'); pgrad.addColorStop(1, '#cbf32f');
        pathRound(ctx, bx, fy, bw, fh, 18); ctx.fillStyle = pgrad; ctx.fill();
        var br = [[1,2,1,1],[4,1,1,2],[6,1,1,2],[9,2,1,1],[1,3,2,1],[8,3,2,1],[1,4,9,1],[2,5,7,1],[2,6,7,1],[2,7,2,1],[5,7,1,1],[7,7,2,1]];
        var bs = pIcon / 11, bix = bx + pPad, biy = fy + (fh - pIcon) / 2;
        ctx.fillStyle = '#05060c'; br.forEach(function(r){ ctx.fillRect(bix + r[0] * bs, biy + r[1] * bs, r[2] * bs, r[3] * bs); });
        ctx.fillStyle = '#05060c'; ctx.font = '400 ' + pSize + 'px ' + PIX; ctx.fillText(postTxt, bix + pIcon + pGap, fy + fh / 2 + 10);
        ctx.textAlign = 'left';
        cursor += fh;
      }
      if(statusTxt){
        cursor += 16;
        var stSize = 25; ctx.font = '500 ' + stSize + 'px ' + MONO;
        while(stSize > 18 && ctx.measureText(statusTxt).width > CW - pad * 2){ stSize -= 1; ctx.font = '500 ' + stSize + 'px ' + MONO; }
        ctx.fillStyle = postedNow ? key : 'rgba(242,241,234,.64)'; ctx.textAlign = 'left';
        ctx.fillText(statusTxt, L + pad, cursor + 21);
        cursor += statusH;
      }
      ctx.textAlign = 'left';
      footer(ctx, "THAT'S A WRAP");
    }

    function cardShare(ctx, slide){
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
