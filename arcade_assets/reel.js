  // ---------- share: dynamic vertical recap video (live preview + in-browser recorder)
  var REEL = { W:1080, H:1920, L:88, R:992, SCENE:2.0, FG:'#f2f1ea', BG:'#05060c', LIME:'#d8ff3e', VIOLET:'#9d8cff', CYAN:'#5fe3ff', EMBER:'#ff8a5c', PINK:'#ff5fb2', SUN:'#ffd24f',
    PIX:'"Geist Pixel","Courier New",monospace', MONO:'ui-monospace,Menlo,Consolas,monospace' };
  var REEL_D = EXTRA.reel, REEL_SCENES = REEL_D.scenes, REEL_SUMMARY = REEL_D.summary;
  var REEL_SITE = REEL_D.site || 'ai-agent-wrapped.pages.dev';
  var REEL_X_TEXT = REEL_D.x_text || '';
  var REEL_IG_TEXT = REEL_D.ig_text || '';
  var REEL_URL = 'https://' + REEL_SITE + '/leaderboard';
  var REEL_CAPTION = REEL_IG_TEXT || (REEL_X_TEXT ? (REEL_X_TEXT + ' ' + REEL_URL) : ('My AI Agent Wrapped ' + META.year + ' — beat my score: ' + REEL_URL));
  var REEL_TOTAL = REEL_SCENES.reduce(function(s, sc){ return s + sc.dur; }, 0);
  var REEL_TOTAL_LABEL = String(Math.round(REEL_TOTAL * 10) / 10);
  var REEL_DUR_LABEL = '0:' + (REEL_TOTAL < 10 ? '0' : '') + Math.round(REEL_TOTAL);
  function sceneAt(t){ var k = 0; for(var i=0;i<REEL_SCENES.length;i++){ if(t >= REEL_SCENES[i].start) k = i; } return k; }
  function hexA(hex, a){ var m = /^#?([0-9a-f]{6})$/i.exec(String(hex)); if(!m) return String(hex); var n = parseInt(m[1], 16); return 'rgba(' + ((n>>16)&255) + ',' + ((n>>8)&255) + ',' + (n&255) + ',' + a + ')'; }
  function rounded(ctx, x, y, w, h, r){ r = Math.min(r, w/2, h/2); ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath(); }
  function clamp01(v){ return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function easeOutCubic(p){ p = clamp01(p); return 1 - Math.pow(1 - p, 3); }
  function easeOutQuart(p){ p = clamp01(p); return 1 - Math.pow(1 - p, 4); }
  function easeInOutCubic(p){ p = clamp01(p); return p < .5 ? 4*p*p*p : 1 - Math.pow(-2*p + 2, 3)/2; }
  function segEase(u, a, b, fn){ return (fn || easeOutCubic)(clamp01((u - a) / (b - a))); }
  function tracked(ctx, text, x, y, sp){ for(var i=0;i<text.length;i++){ var ch=text.charAt(i); ctx.fillText(ch, x, y); x += ctx.measureText(ch).width + sp; } return x; }
  function trackedWidth(ctx, text, sp){ var w=0; for(var i=0;i<text.length;i++) w += ctx.measureText(text.charAt(i)).width + (i < text.length - 1 ? sp : 0); return w; }
  function fitPix(ctx, text, start, maxW, weight){
    var s = start; ctx.font = (weight || '400') + ' ' + s + 'px ' + REEL.PIX;
    while(s > 24 && ctx.measureText(text).width > maxW){ s -= 2; ctx.font = (weight || '400') + ' ' + s + 'px ' + REEL.PIX; }
    return s;
  }
  function wrapMono(ctx, text, maxW){
    var words = String(text || '').split(/\s+/), lines = [], line = '';
    for(var i=0;i<words.length;i++){
      var test = line ? line + ' ' + words[i] : words[i];
      if(ctx.measureText(test).width > maxW && line){ lines.push(line); line = words[i]; } else line = test;
    }
    if(line) lines.push(line);
    return lines;
  }
  function pixelStar(ctx, cx, cy, rows, b, colors, bob){
    var w = rows[0].length * b, h = rows.length * b, x0 = cx - w/2, y0 = cy - h/2 + (bob || 0);
    for(var ry=0; ry<rows.length; ry++){
      var row = rows[ry];
      for(var rx=0; rx<row.length; rx++){
        var ch = row.charAt(rx); if(ch === '.') continue;
        ctx.fillStyle = (colors && colors[ch]) || REEL.LIME;
        ctx.fillRect(x0 + rx*b, y0 + ry*b, b + .5, b + .5);
      }
    }
  }
  var REEL_SPRITES = {
    crown: ["...........","..X.....X..","..X..X..X..","..X..X..X..","..X.XXX.X..","..XXXXXXX..","..XaaaaaX..","..XoXXXoX..","..XXXXXXX..","...XXXXX..."],
    flame: [".....X.....","....XX.....","....XXX....","...XXXXX...","..XXXaXXX..","..XXaaaXX..",".XXXaaaXXX.",".XXaaaaaXX.",".XXXaaoXXX.","..XXXXXXX..","...XXXXX..."],
    star:  [".....X.....",".....X.....","....XXX....","....XXX....","XXXXXXXXXXX",".XXXXXXXXX.","..XXXXXXX..","...XXXXX...","..XXX.XXX..",".XX.....XX."],
    spark: [".....X.....",".....X.....","....XXX....","...XXXXX...","XXXXXXXXXXX","...XXXXX...","....XXX....",".....X.....",".....X.....",".X.......X."],
    rocket:[".....X.....","....XXX....","....XoX....","....XXXX...","...XXXXX...","...XXaXX...","..XXXXXXX..","..XXaaaXX..",".XX..X..XX.",".X...X...X."],
    sun:   ["....XXX....",".X..XXX..X.","..XXXXXXX..","..XXaXaXX..","XXXXXXXXXXX","..XXaXaXX..","..XXXXXXX..",".X..XXX..X.","....XXX....","..........."],
    moon:  ["....XXXX...","..XXXXXX...",".XXXXX.....",".XXXX......","XXX........","XXX........","XXX........",".XXXX......",".XXXXX.....","..XXXXXX..."],
    house: [".....X.....","....XXX....","...XXXXX...","..XXXXXXX..",".XXXXXXXXX.","XXXXXXXXXXX",".XXaXXXaXX.",".XXaXXXaXX.",".XXaXXXaXX.",".XXXXXXXXX."]
  };

  function drawReelBackdrop(ctx, t){
    var W = REEL.W, H = REEL.H, x, y, i;
    ctx.globalAlpha = 1; ctx.fillStyle = REEL.BG; ctx.fillRect(0, 0, W, H);
    var g = ctx.createRadialGradient(W*.92, H*.06, 0, W*.92, H*.06, H*.58);
    g.addColorStop(0, hexA(REEL.VIOLET, .24)); g.addColorStop(1, hexA(REEL.VIOLET, 0));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var g2 = ctx.createRadialGradient(W*.05, H*.92, 0, W*.05, H*.92, H*.5);
    g2.addColorStop(0, hexA(REEL.CYAN, .14)); g2.addColorStop(1, hexA(REEL.CYAN, 0));
    ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.016)';
    for(y=0; y<H; y+=8) ctx.fillRect(0, y, W, 2);
    for(i=0;i<96;i++){
      var sx = (i*173 + 67) % W, sy = (i*397 + 151) % H;
      var tw = .5 + .5*Math.sin(t*1.6 + i*1.7), big = i % 7 === 0;
      ctx.globalAlpha = .16 + tw*.55;
      ctx.fillStyle = i % 11 === 0 ? REEL.LIME : (i % 5 === 0 ? REEL.VIOLET : REEL.FG);
      var sz = big ? 4 : 2; ctx.fillRect(sx, sy, sz, sz + (big ? 2 : 0));
    }
    ctx.globalAlpha = 1;
  }
  function drawReelChrome(ctx, t){
    var L = REEL.L, R = REEL.R, MONO = REEL.MONO, n = REEL_SCENES.length, i;
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
    ctx.fillStyle = REEL.LIME; ctx.fillRect(L, 88, 58, 6);
    ctx.fillStyle = hexA(REEL.FG, .58); ctx.font = '700 26px ' + MONO;
    tracked(ctx, 'AI AGENT WRAPPED · ' + META.year, L, 142, 2.2);
    var sec = Math.floor(Math.min(REEL_TOTAL, Math.max(0, t)));
    ctx.textAlign = 'right'; ctx.fillStyle = hexA(REEL.FG, .5); ctx.font = '700 26px ' + MONO;
    ctx.fillText('0:' + (sec < 10 ? '0' : '') + sec + ' / ' + REEL_DUR_LABEL, R, 142);
    var k = sceneAt(t), sc = REEL_SCENES[k], u = t - sc.start;
    var gap = 12, bw = (R - L - gap*(n - 1)) / n, y = 1838;
    for(i=0;i<n;i++){
      var x = L + i*(bw + gap);
      ctx.fillStyle = hexA(REEL.FG, .14); rounded(ctx, x, y, bw, 8, 4); ctx.fill();
      var p = i < k ? 1 : (i === k ? clamp01(u / sc.dur) : 0);
      if(p > 0){ ctx.fillStyle = i === k ? REEL.LIME : hexA(REEL.FG, .62); rounded(ctx, x, y, Math.max(8, bw*p), 8, 4); ctx.fill(); }
    }
    // share CTA + site URL so every clip points people back to the leaderboard
    ctx.textAlign = 'left'; ctx.fillStyle = hexA(REEL.LIME, .8); ctx.font = '700 21px ' + MONO;
    tracked(ctx, 'beat my score · ' + REEL_SITE, L, 1890, 2.0);
    ctx.textAlign = 'right'; ctx.fillStyle = hexA(REEL.FG, .46); ctx.fillText('AI AGENT WRAPPED', R, 1890);
    ctx.textAlign = 'left';
  }

  var REEL_DRAW = {
    intro: function(ctx, u, A, d){
      var L=REEL.L, R=REEL.R, FG=REEL.FG, PIX=REEL.PIX, MONO=REEL.MONO;
      ctx.globalAlpha = A; ctx.textAlign = 'left';
      if(d.name){ var hs = fitPix(ctx, 'hey, ' + d.name + '.', 46, R - L, '400'); ctx.fillStyle = REEL.LIME; ctx.font = '400 ' + hs + 'px ' + PIX; ctx.fillText('hey, ' + d.name + '.', L - 4, 288); }
      ctx.font = '400 146px ' + PIX; ctx.fillStyle = FG; ctx.fillText('your year', L - 6, 470);
      var tg = ctx.createLinearGradient(L, 0, L + 560, 0); tg.addColorStop(0, REEL.VIOLET); tg.addColorStop(.55, '#ff6fb2'); tg.addColorStop(1, REEL.CYAN);
      ctx.fillStyle = tg; ctx.fillText('in AI.', L - 6, 634);
      ctx.fillStyle = hexA(FG, .16); ctx.fillRect(L, 726, R - L, 2);
      ctx.fillStyle = hexA(FG, .62); ctx.font = '700 30px ' + MONO; tracked(ctx, 'TOTAL TOKENS', L, 806, 3.2);
      var cp = easeInOutCubic(segEase(u, .16, 1.08, function(x){ return x; }));
      var txt = (d.target * cp).toFixed(d.dec) + d.unit;
      var size = fitPix(ctx, d.big, 202, R - L + 8, '400');
      ctx.fillStyle = REEL.LIME; ctx.font = '400 ' + size + 'px ' + PIX; ctx.fillText(txt, L - 8, 1022);
      ctx.globalAlpha = A * segEase(u, .95, 1.25);
      ctx.fillStyle = hexA(FG, .62); var subS = 36; ctx.font = '400 ' + subS + 'px ' + MONO;
      while(subS > 20 && ctx.measureText(d.sub).width > R - L){ subS -= 2; ctx.font = '400 ' + subS + 'px ' + MONO; }
      ctx.fillText(d.sub, L, 1094);
      for(var i=0;i<d.stats.length;i++){
        ctx.globalAlpha = A * segEase(u, 1.0 + i*.09, 1.34 + i*.09);
        var x = L + i*306;
        ctx.fillStyle = d.stats[i][2]; ctx.font = '400 68px ' + PIX; ctx.fillText(d.stats[i][0], x, 1272);
        ctx.fillStyle = hexA(FG, .52); ctx.font = '700 25px ' + MONO; tracked(ctx, d.stats[i][1], x, 1318, 2.4);
      }
      ctx.globalAlpha = A;
    },
    tools: function(ctx, u, A, d){
      var L=REEL.L, R=REEL.R, CW=R-L, FG=REEL.FG, PIX=REEL.PIX, MONO=REEL.MONO, i;
      ctx.globalAlpha = A; ctx.textAlign = 'left';
      ctx.fillStyle = REEL.LIME; ctx.font = '700 30px ' + MONO; tracked(ctx, 'WHERE IT WENT', L, 352, 3.6);
      ctx.fillStyle = FG; ctx.font = '400 106px ' + PIX; ctx.fillText(d.title1, L - 4, 484); ctx.fillText(d.title2, L - 4, 602);
      ctx.fillStyle = hexA(FG, .16); ctx.fillRect(L, 664, CW, 2);
      var rows = d.rows, y0 = rows.length === 1 ? 840 : 772, step = rows.length === 1 ? 280 : 262;
      for(i=0;i<rows.length;i++){
        var r = rows[i], y = y0 + i*step;
        var rp = easeOutQuart(segEase(u, .18 + i*.16, .9 + i*.16));
        ctx.globalAlpha = A;
        var valTxt = r.val + ' · ' + r.pct;
        ctx.font = '400 44px ' + PIX; var valW = ctx.measureText(valTxt).width;
        ctx.fillStyle = FG; var nSize = fitPix(ctx, r.name, 58, Math.max(120, CW - valW - 28), '400');
        ctx.font = '400 ' + nSize + 'px ' + PIX; ctx.textAlign = 'left'; ctx.fillText(r.name, L, y);
        ctx.textAlign = 'right'; ctx.fillStyle = r.color; ctx.font = '400 44px ' + PIX; ctx.fillText(valTxt, R, y);
        ctx.textAlign = 'left'; ctx.fillStyle = hexA(FG, .55); ctx.font = '400 30px ' + MONO; ctx.fillText(r.meta, L, y + 48);
        var by = y + 72;
        ctx.fillStyle = hexA(FG, .1); rounded(ctx, L, by, CW, 20, 10); ctx.fill();
        var w = CW * r.share * rp;
        if(w > 2){ ctx.fillStyle = r.color; rounded(ctx, L, by, Math.max(16, w), 20, 10); ctx.fill(); }
      }
      ctx.globalAlpha = A * segEase(u, 1.12, 1.42);
      ctx.fillStyle = hexA(FG, .55); ctx.font = '400 32px ' + MONO; ctx.fillText(d.foot, L, 1586);
      ctx.globalAlpha = A;
    },
    peak: function(ctx, u, A, d){
      var L=REEL.L, R=REEL.R, CW=R-L, FG=REEL.FG, PIX=REEL.PIX, MONO=REEL.MONO, i;
      ctx.globalAlpha = A; ctx.textAlign = 'left';
      ctx.fillStyle = REEL.LIME; ctx.font = '700 30px ' + MONO; tracked(ctx, 'PEAK MONTH', L, 352, 3.6);
      ctx.fillStyle = FG; ctx.font = '400 112px ' + PIX; ctx.fillText(d.title1, L - 4, 486);
      var s2 = fitPix(ctx, d.title2, 112, CW + 6, '400'); ctx.font = '400 ' + s2 + 'px ' + PIX; ctx.fillText(d.title2, L - 4, 618);
      var bs = fitPix(ctx, d.big, 166, CW, '400'); ctx.fillStyle = REEL.LIME; ctx.font = '400 ' + bs + 'px ' + PIX; ctx.fillText(d.big, L - 6, 852);
      ctx.fillStyle = hexA(FG, .62); ctx.font = '400 36px ' + MONO; ctx.fillText(d.cap, L, 916);
      ctx.fillStyle = hexA(FG, .55); ctx.font = '700 26px ' + MONO; tracked(ctx, 'MONTHLY TOKENS', L, 1048, 2.8);
      var baseY = 1518, maxH = 330, gap = 10, bw = (CW - gap*11)/12;
      for(i=0;i<12;i++){
        var m = d.months[i], x = L + i*(bw + gap);
        var bp = easeOutCubic(segEase(u, .26 + i*.045, .78 + i*.045));
        var h = Math.max(5, m.frac * maxH * bp);
        if(m.peak) ctx.fillStyle = REEL.LIME; else if(!m.on) ctx.fillStyle = hexA(FG, .08); else ctx.fillStyle = hexA(REEL.VIOLET, .58);
        rounded(ctx, x, baseY - h, bw, h, Math.min(7, h/2)); ctx.fill();
        ctx.fillStyle = m.peak ? REEL.LIME : hexA(FG, .42);
        ctx.font = (m.peak ? '700 ' : '400 ') + '30px ' + PIX; ctx.textAlign = 'center'; ctx.fillText(m.l, x + bw/2, baseY + 46);
      }
      ctx.textAlign = 'left';
      ctx.globalAlpha = A * segEase(u, 1.05, 1.35);
      ctx.fillStyle = hexA(FG, .55); ctx.font = '400 32px ' + MONO; ctx.fillText(d.note, L, 1642);
      ctx.globalAlpha = A;
    },
    model: function(ctx, u, A, d){
      var L=REEL.L, R=REEL.R, CW=R-L, FG=REEL.FG, PIX=REEL.PIX, MONO=REEL.MONO, i;
      ctx.globalAlpha = A; ctx.textAlign = 'left';
      ctx.fillStyle = REEL.LIME; ctx.font = '700 30px ' + MONO; tracked(ctx, 'TOP MODEL', L, 352, 3.6);
      var ns = fitPix(ctx, d.model, 168, CW + 4, '400'); ctx.fillStyle = REEL.CYAN; ctx.font = '400 ' + ns + 'px ' + PIX; ctx.fillText(d.model, L - 6, 522);
      ctx.fillStyle = FG; ctx.font = '400 86px ' + PIX; ctx.fillText(d.sub, L - 4, 632);
      ctx.fillStyle = hexA(FG, .16); ctx.fillRect(L, 686, CW, 2);
      ctx.fillStyle = REEL.LIME; ctx.font = '400 152px ' + PIX; ctx.fillText(d.big, L - 6, 870);
      ctx.fillStyle = hexA(FG, .62); ctx.font = '400 36px ' + MONO; ctx.fillText(d.cap, L, 934);
      for(i=0;i<d.bars.length;i++){
        var r = d.bars[i], y = 1064 + i*138;
        var rp = easeOutQuart(segEase(u, .22 + i*.14, .9 + i*.14));
        ctx.globalAlpha = A;
        ctx.fillStyle = FG; ctx.font = '400 44px ' + PIX; ctx.fillText(r.name, L, y);
        ctx.textAlign = 'right'; ctx.fillStyle = r.color; ctx.fillText(r.pct, R, y); ctx.textAlign = 'left';
        var by = y + 20;
        ctx.fillStyle = hexA(FG, .1); rounded(ctx, L, by, CW, 18, 9); ctx.fill();
        var w = CW * r.share * rp;
        if(w > 2){ ctx.fillStyle = r.color; rounded(ctx, L, by, Math.max(14, w), 18, 9); ctx.fill(); }
      }
      ctx.globalAlpha = A * segEase(u, 1.08, 1.38);
      ctx.fillStyle = hexA(FG, .55); ctx.font = '400 32px ' + MONO; ctx.fillText(d.note, L, 1540);
      ctx.globalAlpha = A;
    },
    persona: function(ctx, u, A, d){
      var FG=REEL.FG, PIX=REEL.PIX, MONO=REEL.MONO, cx=540;
      ctx.globalAlpha = A; ctx.textAlign = 'center';
      ctx.fillStyle = REEL.LIME; ctx.font = '700 30px ' + MONO;
      var kw = trackedWidth(ctx, d.kicker, 3.6); tracked(ctx, d.kicker, cx - kw/2, 352, 3.6);
      var rows = REEL_SPRITES[d.sprite] || REEL_SPRITES.crown, b = 28, bob = Math.sin(u*3.2)*6;
      var colors = {X:d.color, a:hexA(d.color, .38), o:'#f2f1ea'};
      pixelStar(ctx, cx, 560, rows, b, colors, bob);
      var tw = .5 + .5*Math.sin(u*5), plus = ['..X..','..X..','XXXXX','..X..','..X..'];
      ctx.globalAlpha = A * (.35 + .65*tw); pixelStar(ctx, cx - 185, 486, plus, 7, {X:REEL.CYAN}, 0);
      ctx.globalAlpha = A * (.35 + .65*(1-tw)); pixelStar(ctx, cx + 190, 650, plus, 6, {X:REEL.PINK}, 0);
      ctx.globalAlpha = A;
      var ns = fitPix(ctx, d.name, 86, REEL.R - REEL.L + 4, '400'); ctx.fillStyle = FG; ctx.font = '400 ' + ns + 'px ' + PIX; ctx.fillText(d.name, cx, 880);
      var ps = fitPix(ctx, d.pct, 176, REEL.R - REEL.L, '400'); ctx.fillStyle = REEL.LIME; ctx.font = '400 ' + ps + 'px ' + PIX; ctx.fillText(d.pct, cx, 1070);
      ctx.fillStyle = hexA(FG, .66); ctx.font = '400 32px ' + MONO; ctx.fillText(d.caption, cx, 1128);
      ctx.fillStyle = hexA(FG, .82); ctx.font = '400 35px ' + MONO;
      var lines = d.plain ? wrapMono(ctx, d.plain, 900).slice(0, 3) : [];
      for(var i=0;i<lines.length;i++) ctx.fillText(lines[i], cx, 1218 + i*50);
      var dc = [REEL.LIME, REEL.EMBER, REEL.CYAN, REEL.VIOLET, REEL.PINK, REEL.SUN, REEL.VIOLET, REEL.CYAN];
      var n = d.dotCount, totalW = 22 + Math.max(0, n - 1)*30, pos = cx - totalW/2, dy = 1424;
      for(var j=0;j<n;j++){
        if(j === d.dotActive){ ctx.fillStyle = REEL.LIME; ctx.fillRect(pos, dy - 4, 22, 22); pos += 22 + 16; }
        else { ctx.globalAlpha = A * .65; ctx.fillStyle = dc[j % dc.length]; ctx.fillRect(pos, dy + 2, 14, 14); pos += 30; ctx.globalAlpha = A; }
      }
      var sw = trackedWidth(ctx, d.dotCaption, 3); ctx.fillStyle = hexA(FG, .52); ctx.font = '700 26px ' + MONO; tracked(ctx, d.dotCaption, cx - sw/2, 1490, 3);
      ctx.textAlign = 'left';
    },
    outro: function(ctx, u, A, d){
      var FG=REEL.FG, PIX=REEL.PIX, MONO=REEL.MONO, cx=540;
      ctx.globalAlpha = A; ctx.textAlign = 'center';
      ctx.fillStyle = REEL.LIME; ctx.font = '700 30px ' + MONO;
      var kw = trackedWidth(ctx, d.kicker, 3.6); tracked(ctx, d.kicker, cx - kw/2, 360, 3.6);
      ctx.fillStyle = FG; ctx.font = '400 132px ' + PIX; ctx.fillText(d.title1, cx, 566);
      ctx.fillStyle = REEL.LIME; ctx.font = '400 132px ' + PIX; ctx.fillText(d.title2, cx, 724);
      ctx.fillStyle = hexA(FG, .64); var os = 38, oMax = REEL.R - REEL.L;
      ctx.font = '400 ' + os + 'px ' + MONO;
      while(os > 20 && (ctx.measureText(d.sub1).width > oMax || ctx.measureText(d.sub2).width > oMax)){ os -= 2; ctx.font = '400 ' + os + 'px ' + MONO; }
      ctx.fillText(d.sub1, cx, 840); ctx.fillText(d.sub2, cx, 896);
      var star = ['.....X.....','.....X.....','....XXX....','...XXXXX...','XXXXXXXXXXX','...XXXXX...','....XXX....','.....X.....','.....X.....'];
      var bob = Math.sin(u*2.8)*8, tw = .5 + .5*Math.sin(u*4.5), plus = ['..X..','..X..','XXXXX','..X..','..X..'];
      ctx.globalAlpha = A * (.5 + .5*tw); pixelStar(ctx, cx - 190, 1066, plus, 8, {X:REEL.CYAN}, 0);
      ctx.globalAlpha = A * (.5 + .5*(1-tw)); pixelStar(ctx, cx + 196, 1248, plus, 7, {X:REEL.PINK}, 0);
      ctx.globalAlpha = A; pixelStar(ctx, cx, 1132, star, 23, {X:REEL.LIME}, bob);
      var pp = easeOutCubic(segEase(u, .42, .82));
      ctx.font = '400 34px ' + PIX;
      var twd = ctx.measureText(d.pill).width, pw = twd + 88, ph = 96, px = cx - pw/2, py = 1492 + (1-pp)*14;
      ctx.globalAlpha = A * pp; ctx.fillStyle = REEL.LIME; rounded(ctx, px, py, pw, ph, 14); ctx.fill();
      ctx.fillStyle = '#05060c'; ctx.fillText(d.pill, cx, py + 61);
      ctx.textAlign = 'left'; ctx.globalAlpha = A;
    }
  };

  function drawReel(ctx, t){
    var n = REEL_SCENES.length;
    t = Math.max(0, Math.min(REEL_TOTAL - 0.001, t));
    drawReelBackdrop(ctx, t);
    drawReelChrome(ctx, t);
    var k = sceneAt(t), sc = REEL_SCENES[k], u = t - sc.start;
    var inP = segEase(u, 0, .34, easeOutCubic), outRaw = clamp01((sc.dur - u) / .2);
    var A = inP * easeOutCubic(outRaw);
    var dy = (1 - inP) * 44 - (1 - easeOutCubic(outRaw)) * 22;
    ctx.save(); ctx.globalAlpha = A; ctx.translate(0, dy);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    (REEL_DRAW[sc.kind] || REEL_DRAW.intro)(ctx, u, A, sc.data);
    ctx.restore();
  }


  // static summary picture (1080×1920) — the "Picture" option: a brag-first card
  function drawSummaryReel(ctx){
    var S = REEL_SUMMARY, L=REEL.L, R=REEL.R, CW=R-L, FG=REEL.FG, PIX=REEL.PIX, MONO=REEL.MONO;
    drawReelBackdrop(ctx, 1.3);
    ctx.globalAlpha = 1; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    // masthead
    ctx.fillStyle = REEL.LIME; ctx.fillRect(L, 88, 58, 6);
    ctx.fillStyle = hexA(FG, .6); ctx.font = '700 26px ' + MONO; tracked(ctx, 'AI AGENT WRAPPED · ' + META.year, L, 142, 2.2);
    ctx.textAlign = 'right'; ctx.fillStyle = hexA(FG, .46); ctx.font = '700 26px ' + MONO; ctx.fillText(S.name ? (String(S.name).toUpperCase() + "'S YEAR") : 'YEAR IN REVIEW', R, 142); ctx.textAlign = 'left';
    // flex hero: the list-price value of the year
    ctx.fillStyle = REEL.LIME; ctx.font = '700 31px ' + MONO; tracked(ctx, 'THIS YEAR I RAN', L, 306, 4.2);
    var ms = fitPix(ctx, S.money, 208, CW + 6, '400');
    ctx.fillStyle = REEL.LIME; ctx.font = '400 ' + ms + 'px ' + PIX; ctx.fillText(S.money, L - 8, 548);
    if(S.local){
      var ls = fitPix(ctx, '≈ ' + S.local, 92, CW, '400');
      ctx.fillStyle = FG; ctx.font = '400 ' + ls + 'px ' + PIX; ctx.fillText('≈ ' + S.local, L - 4, 654);
      var ts = fitPix(ctx, 'worth of AI at API list prices.', 50, CW, '400');
      ctx.fillStyle = hexA(FG, .86); ctx.font = '400 ' + ts + 'px ' + PIX; ctx.fillText('worth of AI at API list prices.', L - 2, 730);
    } else {
      ctx.fillStyle = FG; ctx.font = '400 92px ' + PIX; ctx.fillText('worth of AI.', L - 4, 654);
      ctx.fillStyle = hexA(FG, .62); ctx.font = '400 32px ' + MONO; ctx.fillText('at API list prices.', L, 714);
    }
    var ss = 30, sub = S.sub || '';
    ctx.font = '400 ' + ss + 'px ' + MONO;
    while(ss > 20 && ctx.measureText(sub).width > CW){ ss -= 2; ctx.font = '400 ' + ss + 'px ' + MONO; }
    ctx.fillStyle = hexA(FG, .64); ctx.fillText(sub, L, 792);
    ctx.fillStyle = hexA(FG, .14); ctx.fillRect(L, 836, CW, 2);
    // where it went
    ctx.fillStyle = hexA(FG, .58); ctx.font = '700 25px ' + MONO; tracked(ctx, 'WHERE IT WENT', L, 896, 2.8);
    var tools = S.tools || [], sumShare = 0;
    tools.forEach(function(t){ sumShare += Math.max(0, t.share || 0); });
    var barY = 924, barH = 24, x = L;
    tools.forEach(function(t, i){
      var share = Math.max(0, t.share || 0) / (sumShare || 1);
      var w = i === tools.length - 1 ? Math.max(10, R - x) : Math.max(10, Math.round(CW * share));
      ctx.fillStyle = t.color; rounded(ctx, x, barY, Math.max(5, w - 4), barH, 8); ctx.fill();
      x += w;
    });
    var rowY = 1010;
    tools.forEach(function(t){
      ctx.fillStyle = t.color; rounded(ctx, L, rowY - 24, 15, 15, 4); ctx.fill();
      ctx.fillStyle = FG; var ns = fitPix(ctx, t.name, 38, CW * 0.5, '400'); ctx.font = '400 ' + ns + 'px ' + PIX; ctx.fillText(t.name, L + 26, rowY);
      ctx.textAlign = 'right'; ctx.fillStyle = hexA(FG, .92); ctx.font = '400 34px ' + PIX; ctx.fillText(t.val, R - 140, rowY);
      ctx.fillStyle = t.color; ctx.fillText(t.pct, R, rowY); ctx.textAlign = 'left';
      rowY += 54;
    });
    var ruleY = Math.max(rowY + 12, 1186);
    ctx.fillStyle = hexA(FG, .14); ctx.fillRect(L, ruleY, CW, 2);
    // highlight tiles as cards
    var tiles = (S.tiles || []).slice(0, 6), gapX = 16, gapY = 12, colW = (CW - gapX) / 2, tileH = 140, rowH = tileH + gapY, startY = ruleY + 30;
    tiles.forEach(function(t, i){
      var col = i % 2, row = Math.floor(i / 2), tx = L + col * (colW + gapX), ty = startY + row * rowH;
      ctx.fillStyle = 'rgba(255,255,255,.045)'; rounded(ctx, tx, ty, colW, tileH, 20); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.11)'; ctx.lineWidth = 2; rounded(ctx, tx, ty, colW, tileH, 20); ctx.stroke();
      ctx.fillStyle = t.color || REEL.LIME; rounded(ctx, tx + 22, ty + 25, 6, 21, 3); ctx.fill();
      ctx.fillStyle = hexA(FG, .6); ctx.font = '700 25px ' + MONO; tracked(ctx, t.label, tx + 40, ty + 45, 2.2);
      var val = String(t.value), vs = 54; ctx.font = '400 ' + vs + 'px ' + PIX;
      while(vs > 24 && ctx.measureText(val).width > colW - 44){ vs -= 2; ctx.font = '400 ' + vs + 'px ' + PIX; }
      ctx.fillStyle = t.color || FG; ctx.fillText(val, tx + 22, ty + tileH - 30);
    });
    // footer
    ctx.fillStyle = hexA(FG, .14); ctx.fillRect(L, 1770, CW, 2);
    ctx.fillStyle = hexA(FG, .58); ctx.font = '700 24px ' + MONO; tracked(ctx, 'AI AGENT WRAPPED · ' + META.year, L, 1832, 2.2);
    ctx.textAlign = 'right'; ctx.fillStyle = hexA(FG, .42); ctx.font = '400 24px ' + MONO; ctx.fillText('list-price estimate, not a bill', R, 1832); ctx.textAlign = 'left';
    // share CTA + site URL
    var ctaTxt = 'beat my score · ' + REEL_SITE;
    ctx.fillStyle = hexA(REEL.LIME, .86); ctx.font = '700 23px ' + MONO;
    var ctaW = trackedWidth(ctx, ctaTxt, 2.0);
    tracked(ctx, ctaTxt, (REEL.W - ctaW) / 2, 1888, 2.0);
  }

  var shareSlide = byId('slide-share');
  var previewCanvas = byId('sharePreview');
  var chaptersEl = byId('reelChapters'), tabsEl = byId('shareTabs');
  var shareBtn = byId('shareBtn'), shareBtnLabel = byId('shareBtnLabel'), shareStatus = byId('shareStatus'), shareProg = byId('shareProgress'), shareProgFill = byId('shareProgressFill');
  var CLIP_STATUS_DEFAULT = '1080×1920 · no prompts or titles';
  var PICTURE_STATUS_DEFAULT = 'PNG 1080×1920 · no prompts or titles';
  var shareMode = 'clip';
  var previewReady = false, reelT = reduce ? 1.3 : 0.9, reelChapter = -1, reelPending = null, reelForceDraw = false, reelRecording = false, reelLast = null;
  var shareBusy = false, statusTimer = null;
  function notifyRecording(on){ try{ document.dispatchEvent(new CustomEvent('wrapped:recording', {detail:!!on})); }catch(e){} }
  function notifyShared(){ try{ document.dispatchEvent(new CustomEvent('wrapped:shared')); }catch(e){} }

  function setTabsDisabled(dis){
    if(!tabsEl) return;
    var bs = tabsEl.querySelectorAll('.share-tab');
    for(var i=0;i<bs.length;i++) bs[i].disabled = !!dis;
  }
  function sizePreview(){
    if(!previewCanvas) return;
    var r = previewCanvas.getBoundingClientRect();
    if(!r.width || !r.height) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 1.8);
    var w = Math.max(180, Math.round(r.width * dpr)), h = Math.max(180, Math.round(r.height * dpr));
    if(previewCanvas.width !== w || previewCanvas.height !== h){ previewCanvas.width = w; previewCanvas.height = h; }
  }
  function previewCard(){
    if(!previewCanvas) return null;
    var bgR = previewCanvas.getBoundingClientRect();
    if(!bgR.width || !bgR.height) return null;
    var isPic = shareMode === 'picture';
    var eb = shareSlide ? shareSlide.querySelector('.share-head .eyebrow') : null;
    var head = shareSlide ? shareSlide.querySelector('.share-head') : null;
    var sheet = byId('shareSheet');
    var anchor = isPic ? eb : head;
    var anR = anchor ? anchor.getBoundingClientRect() : null, shR = sheet ? sheet.getBoundingClientRect() : null;
    var topCss = anR ? (anR.bottom - bgR.top + 8) : 70;
    var bottomCss = shR ? (shR.top - bgR.top - 10) : (bgR.height - 104);
    var availH = Math.max(120, bottomCss - topCss), availW = Math.max(120, bgR.width - 24);
    var cardH = Math.min(availH, availW * 16 / 9), cardW = cardH * 9 / 16;
    var cx0 = (bgR.width - cardW) / 2, cy0 = topCss + (availH - cardH) / 2;
    var sx = previewCanvas.width / bgR.width, sy = previewCanvas.height / bgR.height;
    var sc = Math.min(sx, sy);
    return { x: cx0 * sx, y: cy0 * sy, w: cardW * sx, h: cardH * sy, scale: sc };
  }
  function drawPreviewAt(t){
    if(!previewCanvas) return;
    var ctx = previewCanvas.getContext('2d'); if(!ctx) return;
    var cw = previewCanvas.width, ch = previewCanvas.height;
    if(!cw || !ch) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = REEL.BG; ctx.fillRect(0, 0, cw, ch);
    // Both modes share a dimmed starfield backdrop and draw the exact 9:16 card in a frame,
    // so what you see is what gets exported (no headline/tray overlap).
    var sc = Math.max(cw / REEL.W, ch / REEL.H);
    ctx.save();
    ctx.setTransform(sc, 0, 0, sc, (cw - REEL.W * sc) / 2, (ch - REEL.H * sc) / 2);
    drawReelBackdrop(ctx, 1.3);
    ctx.restore();
    ctx.fillStyle = 'rgba(5,6,12,.62)'; ctx.fillRect(0, 0, cw, ch);
    var rect = previewCard(); if(!rect) return;
    var X = rect.x, Y = rect.y, W = rect.w, H = rect.h, R = Math.min(24 * rect.scale, W * .075);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 42 * rect.scale; ctx.shadowOffsetY = 20 * rect.scale;
    ctx.fillStyle = '#070a13'; rounded(ctx, X, Y, W, H, R); ctx.fill();
    ctx.restore();
    ctx.save();
    rounded(ctx, X, Y, W, H, R); ctx.clip();
    var s2 = W / REEL.W;
    ctx.setTransform(s2, 0, 0, s2, X, Y);
    if(shareMode === 'picture') drawSummaryReel(ctx); else drawReel(ctx, t);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,.17)'; ctx.lineWidth = Math.max(1, 1.5 * rect.scale);
    rounded(ctx, X + .5, Y + .5, W - 1, H - 1, R); ctx.stroke();
  }
  function setReelChapter(k){
    if(k === reelChapter) return;
    reelChapter = k;
    if(!chaptersEl) return;
    var bs = chaptersEl.querySelectorAll('.reel-ch');
    for(var i=0;i<bs.length;i++){
      var on = i === k; bs[i].classList.toggle('cur', on);
      if(on) bs[i].setAttribute('aria-current', 'true'); else bs[i].removeAttribute('aria-current');
    }
  }
  function defaultStatus(){ return shareMode === 'picture' ? PICTURE_STATUS_DEFAULT : CLIP_STATUS_DEFAULT; }
  function applyShareMode(mode){
    if(mode !== 'picture') mode = 'clip';
    var changed = previewReady && mode !== shareMode;
    shareMode = mode;
    if(shareSlide) shareSlide.classList.toggle('share-picture', mode === 'picture');
    if(tabsEl){
      var bs = tabsEl.querySelectorAll('.share-tab');
      for(var i=0;i<bs.length;i++){
        var on = bs[i].getAttribute('data-mode') === mode;
        bs[i].classList.toggle('sel', on);
        bs[i].setAttribute('aria-selected', on ? 'true' : 'false');
        bs[i].setAttribute('tabindex', on ? '0' : '-1');
      }
    }
    clearTimeout(statusTimer);
    sizePreview();
    if(mode === 'picture'){
      if(previewCanvas) previewCanvas.setAttribute('aria-label', 'Summary picture of your ' + META.year + ' wrapped: ' + REEL_SUMMARY.money + ' worth of AI at API list prices, ' + REEL_SUMMARY.tools.length + ' tool rows and ' + REEL_SUMMARY.tiles.length + ' highlights.');
      if(shareBtn) shareBtn.setAttribute('aria-label', 'Share picture — PNG summary card');
      setShareStatus(PICTURE_STATUS_DEFAULT);
      reelPending = null;
      drawPreviewAt(0);
    } else {
      if(previewCanvas) previewCanvas.setAttribute('aria-label', 'Live preview of your ' + REEL_TOTAL_LABEL + '-second recap clip.');
      if(shareBtn) shareBtn.setAttribute('aria-label', 'Share clip — ' + REEL_TOTAL_LABEL + '-second recap video');
      setShareStatus(CLIP_STATUS_DEFAULT);
      reelForceDraw = true;
    }
    if(shareBtnLabel && !shareBusy) shareBtnLabel.textContent = mode === 'picture' ? 'Share picture' : 'Share clip';
    if(changed){
      try{ document.dispatchEvent(new CustomEvent('wrapped:mode', {detail:{mode:mode}})); }catch(err){}
      if(!reduce && shareSlide){
        var foot = shareSlide.querySelector('.reel-foot');
        if(foot && foot.animate) foot.animate([{opacity:.25, transform:'translateY(5px)'},{opacity:1, transform:'none'}], {duration:220, easing:'cubic-bezier(0.23, 1, 0.32, 1)'});
      }
    }
  }
  function ensurePreview(){
    if(previewReady) return; previewReady = true;
    sizePreview(); drawPreviewAt(reelT); setReelChapter(sceneAt(reelT));
    if(document.fonts && document.fonts.load){ document.fonts.load('400 48px "Geist Pixel"').then(function(){ drawPreviewAt(reelT); }, function(){}); }
  }
  function reelLoop(now){
    var active = (slides[idx] === shareSlide) && !document.hidden;
    if(active && !reelRecording && shareMode === 'clip'){
      if(reelLast == null) reelLast = now;
      var dt = Math.min(.12, (now - reelLast) / 1000); reelLast = now;
      if(reelPending != null){ reelT = reelPending; reelPending = null; }
      else if(!reduce){ reelT += dt; if(reelT >= REEL_TOTAL) reelT = reelT % REEL_TOTAL; }
      if(!reduce || reelForceDraw){ drawPreviewAt(reelT); reelForceDraw = false; setReelChapter(sceneAt(reelT)); }
    } else { reelLast = null; }
    requestAnimationFrame(reelLoop);
  }
  requestAnimationFrame(reelLoop);
  if(chaptersEl) chaptersEl.addEventListener('click', function(e){
    e.stopPropagation();
    if(reelRecording || shareBusy || shareMode !== 'clip') return;
    var b = e.target && e.target.closest ? e.target.closest('.reel-ch') : null; if(!b) return;
    var k = parseInt(b.getAttribute('data-scene'), 10) || 0;
    var maxOff = Math.max(0, REEL_SCENES[k].dur - .45);
    var target = REEL_SCENES[k].start + (reduce ? Math.min(1.25, maxOff) : 0.03);
    if(reduce){ reelT = target; reelPending = null; drawPreviewAt(reelT); setReelChapter(k); }
    else { reelPending = target; }
  });
  if(tabsEl){
    tabsEl.addEventListener('click', function(e){
      e.stopPropagation();
      if(shareBusy || reelRecording) return;
      var b = e.target && e.target.closest ? e.target.closest('.share-tab') : null; if(!b) return;
      applyShareMode(b.getAttribute('data-mode'));
    });
    tabsEl.addEventListener('keydown', function(e){
      if(e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
      e.preventDefault(); e.stopPropagation();
      if(shareBusy || reelRecording) return;
      var nextMode = e.key === 'Home' ? 'clip' : e.key === 'End' ? 'picture' : (shareMode === 'clip' ? 'picture' : 'clip');
      applyShareMode(nextMode);
      var sel = tabsEl.querySelector('.share-tab.sel'); if(sel) sel.focus();
    });
  }

  function pickRecorderMime(){
    if(typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream === 'undefined') return null;
    var types = ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1.4d002a', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    for(var i=0;i<types.length;i++){ try{ if(MediaRecorder.isTypeSupported(types[i])) return types[i]; }catch(e){} }
    return '';
  }
  function downloadBlob(blob, name){
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 5000);
  }
  function setShareStatus(txt){ if(shareStatus) shareStatus.textContent = txt; }
  function resetShareBtn(){
    shareBusy = false;
    notifyRecording(false);
    setTabsDisabled(false);
    if(!shareBtn) return;
    shareBtn.disabled = false; shareBtn.classList.remove('busy'); shareBtn.removeAttribute('aria-busy');
    if(shareBtnLabel) shareBtnLabel.textContent = shareMode === 'picture' ? 'Share picture' : 'Share clip';
    if(shareProg) shareProg.hidden = true;
    if(shareProgFill) shareProgFill.style.transform = 'scaleX(0)';
  }
  function deliverVideo(blob, mime){
    var isMp4 = /mp4/i.test(mime || ''), ext = isMp4 ? 'mp4' : 'webm';
    var cleanType = (mime || 'video/webm').split(';')[0] || 'video/webm';
    var name = 'ai-agent-wrapped-' + META.year + '.' + ext, file = null;
    try{ file = new File([blob], name, {type: cleanType}); }catch(e){}
    var canNative = false;
    try{ canNative = !!(file && navigator.share && navigator.canShare && navigator.canShare({files:[file]})); }catch(e){}
    if(canNative){
      resetShareBtn(); setShareStatus('Opening share sheet…');
      navigator.share({files:[file], title:'AI Agent Wrapped ' + META.year, text:REEL_CAPTION}).then(function(){
        setShareStatus('Shared.'); notifyShared();
        clearTimeout(statusTimer); statusTimer = setTimeout(function(){ setShareStatus(defaultStatus()); }, 3200);
      }, function(err){
        if(err && err.name === 'AbortError'){ setShareStatus(defaultStatus()); return; }
        try{ downloadBlob(blob, name); setShareStatus('Clip saved to your downloads.'); notifyShared(); }catch(e){ setShareStatus('Sharing is blocked here.'); }
      });
    } else {
      try{ downloadBlob(blob, name); setShareStatus('Clip saved to your downloads.'); notifyShared(); }
      catch(e){ setShareStatus('Download was blocked here.'); }
      resetShareBtn();
    }
  }
  function shareStill(){
    var c = document.createElement('canvas'); c.width = REEL.W; c.height = REEL.H;
    var ctx = c.getContext('2d'); if(!ctx){ resetShareBtn(); setShareStatus('Sharing is not supported here.'); return; }
    drawReel(ctx, 1.3);
    function finish(blob){
      if(!blob){ resetShareBtn(); setShareStatus('Could not make the clip.'); return; }
      var name = 'ai-agent-wrapped-' + META.year + '-frame.png';
      var file = null; try{ file = new File([blob], name, {type:'image/png'}); }catch(e){}
      var canNative = false; try{ canNative = !!(file && navigator.share && navigator.canShare && navigator.canShare({files:[file]})); }catch(e){}
      if(canNative){
        resetShareBtn(); setShareStatus('Opening share sheet…');
        navigator.share({files:[file], title:'AI Agent Wrapped ' + META.year, text:REEL_CAPTION}).then(function(){ setShareStatus('Shared.'); notifyShared(); }, function(err){ if(!err || err.name !== 'AbortError'){ downloadBlob(blob, name); setShareStatus('Frame saved to your downloads.'); notifyShared(); } else setShareStatus(defaultStatus()); });
      } else { try{ downloadBlob(blob, name); setShareStatus('Clip recording not supported here — saved a frame.'); }catch(e){} resetShareBtn(); }
    }
    if(c.toBlob) c.toBlob(finish, 'image/png'); else { resetShareBtn(); setShareStatus('Sharing is not supported here.'); }
  }
  function sharePicture(){
    if(shareBusy) return;
    clearTimeout(statusTimer);
    var c = document.createElement('canvas'); c.width = REEL.W; c.height = REEL.H;
    var ctx = c.getContext('2d');
    if(!ctx){ setShareStatus('Sharing is not supported here.'); return; }
    shareBusy = true; setTabsDisabled(true);
    if(shareBtn){ shareBtn.disabled = true; shareBtn.classList.add('busy'); shareBtn.setAttribute('aria-busy', 'true'); }
    if(shareBtnLabel) shareBtnLabel.textContent = 'Preparing…';
    setShareStatus('Rendering your summary picture…');
    try{ drawSummaryReel(ctx); }catch(e){ resetShareBtn(); setShareStatus('Could not make the picture.'); return; }
    function finish(blob){
      if(!blob){ resetShareBtn(); setShareStatus('Could not make the picture.'); return; }
      var name = 'ai-agent-wrapped-' + META.year + '.png';
      var file = null; try{ file = new File([blob], name, {type:'image/png'}); }catch(e){}
      var canNative = false; try{ canNative = !!(file && navigator.share && navigator.canShare && navigator.canShare({files:[file]})); }catch(e){}
      if(canNative){
        resetShareBtn(); setShareStatus('Opening share sheet…');
        navigator.share({files:[file], title:'AI Agent Wrapped ' + META.year, text:REEL_CAPTION}).then(function(){
          setShareStatus('Shared.'); notifyShared();
          clearTimeout(statusTimer); statusTimer = setTimeout(function(){ setShareStatus(defaultStatus()); }, 3200);
        }, function(err){
          if(err && err.name === 'AbortError'){ setShareStatus(defaultStatus()); return; }
          try{ downloadBlob(blob, name); setShareStatus('Picture saved to your downloads.'); notifyShared(); }catch(e){ setShareStatus('Sharing is blocked here.'); }
        });
      } else {
        try{ downloadBlob(blob, name); setShareStatus('Picture saved to your downloads.'); notifyShared(); }catch(e){ setShareStatus('Download was blocked here.'); }
        resetShareBtn();
      }
    }
    if(c.toBlob) c.toBlob(finish, 'image/png'); else finish(null);
  }
  function legacyCopyText(txt){
    try{
      var ta = document.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, txt.length);
      var ok = false; try{ ok = document.execCommand('copy'); }catch(e){} ta.remove(); return ok;
    }catch(e){ return false; }
  }
  function copyCaption(txt){
    try{
      if(navigator.clipboard && navigator.clipboard.writeText){ navigator.clipboard.writeText(txt).catch(function(){ legacyCopyText(txt); }); return; }
    }catch(e){}
    legacyCopyText(txt);
  }
  function makeSummaryBlob(done){
    var c = document.createElement('canvas'); c.width = REEL.W; c.height = REEL.H;
    var ctx = c.getContext('2d'); if(!ctx){ done(null); return; }
    try{ drawSummaryReel(ctx); }catch(e){ done(null); return; }
    if(c.toBlob) c.toBlob(function(blob){ done(blob || null); }, 'image/png'); else done(null);
  }
  function saveSocialPicture(prefix, done){
    makeSummaryBlob(function(blob){
      if(!blob){ done && done(false); return; }
      try{ downloadBlob(blob, 'ai-agent-wrapped-' + META.year + '-' + prefix + '.png'); done && done(true); }
      catch(e){ done && done(false); }
    });
  }
  function shareInstagram(){
    if(shareBusy) return;
    clearTimeout(statusTimer);
    var cap = REEL_IG_TEXT || REEL_X_TEXT || ('My AI Agent Wrapped ' + META.year);
    var nativeOk = false;
    try{ var probe = new File([new Blob(['x'], {type:'image/png'})], 'probe.png', {type:'image/png'}); nativeOk = !!(navigator.canShare && navigator.canShare({files:[probe]})); }catch(e){}
    if(!nativeOk){ try{ window.open('https://www.instagram.com/', '_blank', 'noopener'); }catch(e){} }
    shareBusy = true; setTabsDisabled(true);
    if(shareBtn){ shareBtn.disabled = true; shareBtn.classList.add('busy'); shareBtn.setAttribute('aria-busy', 'true'); }
    setShareStatus('Making your Instagram card…');
    copyCaption(cap);
    var c = document.createElement('canvas'); c.width = REEL.W; c.height = REEL.H;
    var ctx = c.getContext('2d');
    if(!ctx){ resetShareBtn(); setShareStatus('Sharing is not supported here.'); return; }
    try{ drawSummaryReel(ctx); }catch(e){ resetShareBtn(); setShareStatus('Could not make the picture.'); return; }
    function finish(blob){
      if(!blob){ resetShareBtn(); setShareStatus('Could not make the picture.'); return; }
      var name = 'ai-agent-wrapped-' + META.year + '-instagram.png';
      var file = null; try{ file = new File([blob], name, {type:'image/png'}); }catch(e){}
      var canNative = false; try{ canNative = !!(file && navigator.share && navigator.canShare && navigator.canShare({files:[file]})); }catch(e){}
      if(canNative){
        resetShareBtn(); setShareStatus('Opening share sheet · pick Instagram…');
        navigator.share({files:[file], title:'AI Agent Wrapped ' + META.year, text:cap}).then(function(){
          setShareStatus('Shared · caption + link copied.'); notifyShared();
          clearTimeout(statusTimer); statusTimer = setTimeout(function(){ setShareStatus(defaultStatus()); }, 3400);
        }, function(err){
          if(err && err.name === 'AbortError'){ setShareStatus(defaultStatus()); return; }
          try{ downloadBlob(blob, name); setShareStatus('Picture saved · caption + link copied.'); notifyShared(); }catch(e){ setShareStatus('Sharing is blocked here.'); }
        });
      } else {
        try{ downloadBlob(blob, name); setShareStatus('Picture saved · caption + link copied.'); notifyShared(); }catch(e){ setShareStatus('Download was blocked here.'); }
        resetShareBtn();
      }
    }
    if(c.toBlob) c.toBlob(finish, 'image/png'); else finish(null);
  }
  function startShare(){
    if(shareBusy) return;
    clearTimeout(statusTimer);
    var mime = pickRecorderMime();
    if(mime === null){ shareStill(); return; }
    shareBusy = true; reelRecording = true; setTabsDisabled(true); notifyRecording(true);
    if(shareBtn){ shareBtn.disabled = true; shareBtn.classList.add('busy'); shareBtn.setAttribute('aria-busy', 'true'); }
    if(shareBtnLabel) shareBtnLabel.textContent = 'Recording 0:00';
    if(shareProg) shareProg.hidden = false;
    if(shareProgFill) shareProgFill.style.transform = 'scaleX(0)';
    setShareStatus('Recording your ' + REEL_TOTAL_LABEL + '-second clip…');
    var c = document.createElement('canvas'); c.width = REEL.W; c.height = REEL.H;
    var ctx = c.getContext('2d');
    var stream, rec, chunks = [], t0 = 0, stopped = false, timer = 0;
    function abort(){
      if(stopped) return; stopped = true; reelRecording = false;
      if(timer){ clearInterval(timer); timer = 0; }
      try{ if(stream) stream.getTracks().forEach(function(tr){ tr.stop(); }); }catch(e){}
      resetShareBtn(); setShareStatus('Could not record here. Try again.');
    }
    try{
      drawReel(ctx, 0);
      stream = c.captureStream(30);
      try{ rec = new MediaRecorder(stream, {mimeType: mime, videoBitsPerSecond: 6000000}); }
      catch(e1){ rec = new MediaRecorder(stream); }
    }catch(e2){ abort(); return; }
    rec.ondataavailable = function(e){ if(e.data && e.data.size) chunks.push(e.data); };
    rec.onerror = function(){ abort(); };
    rec.onstop = function(){
      if(stopped) return; stopped = true; reelRecording = false;
      if(timer){ clearInterval(timer); timer = 0; }
      try{ stream.getTracks().forEach(function(tr){ tr.stop(); }); }catch(e){}
      var type = rec.mimeType || mime || 'video/webm';
      var blob = new Blob(chunks, {type: type});
      if(!blob.size){ resetShareBtn(); setShareStatus('Could not record here. Try again.'); return; }
      deliverVideo(blob, type);
    };
    t0 = performance.now();
    try{ rec.start(120); }catch(e3){ abort(); return; }
    function tick(){
      if(stopped) return;
      var el = (performance.now() - t0) / 1000;
      var t = Math.min(REEL_TOTAL - 0.001, el);
      drawReel(ctx, t);
      drawPreviewAt(t); setReelChapter(sceneAt(t));
      reelT = t;
      var p = clamp01(el / REEL_TOTAL);
      if(shareProgFill) shareProgFill.style.transform = 'scaleX(' + p.toFixed(3) + ')';
      var sec = Math.min(REEL_TOTAL, Math.floor(el));
      if(shareBtnLabel) shareBtnLabel.textContent = 'Recording 0:' + (sec < 10 ? '0' : '') + sec;
      if(el >= REEL_TOTAL + 0.14){
        if(timer){ clearInterval(timer); timer = 0; }
        drawReel(ctx, REEL_TOTAL - 0.001);
        setTimeout(function(){ try{ if(rec.state !== 'inactive') rec.stop(); }catch(e){ abort(); } }, 90);
      }
    }
    timer = setInterval(tick, 33); tick();
  }
  if(shareBtn) shareBtn.addEventListener('click', function(e){
    e.stopPropagation();
    if(shareBusy) return;
    if(document.fonts && document.fonts.ready && document.fonts.load){
      shareBusy = true; shareBtn.disabled = true; shareBtn.classList.add('busy'); shareBtn.setAttribute('aria-busy', 'true');
      if(shareBtnLabel) shareBtnLabel.textContent = 'Starting…';
      document.fonts.load('400 48px "Geist Pixel"').then(function(){ shareBusy = false; if(shareMode === 'picture') sharePicture(); else startShare(); }, function(){ shareBusy = false; if(shareMode === 'picture') sharePicture(); else startShare(); });
    } else if(shareMode === 'picture') sharePicture(); else startShare();
  });

  window.addEventListener('resize', function(){
    if(slides[idx] !== shareSlide) return;
    sizePreview(); drawPreviewAt(reelT);
  });
  applyShareMode('clip');

  // ---------- X + Instagram share shortcuts
  var shareX = byId('shareX'), shareIG = byId('shareIG');
  if(shareX){
    var xShareText = REEL_X_TEXT + ' ' + REEL_URL;
    shareX.href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(REEL_X_TEXT) + '&url=' + encodeURIComponent(REEL_URL);
    shareX.addEventListener('click', function(e){
      var nativeOk = false;
      try{ var probe = new File([new Blob(['x'], {type:'image/png'})], 'probe.png', {type:'image/png'}); nativeOk = !!(navigator.canShare && navigator.canShare({files:[probe]})); }catch(err){}
      if(!nativeOk){
        copyCaption(xShareText);
        setShareStatus('Opening X · link ready · saving your Picture…');
        saveSocialPicture('x', function(ok){ setShareStatus(ok ? 'X opened · link ready · Picture saved.' : 'X opened · add your stats and hit Post.'); });
        return;
      }
      e.preventDefault(); e.stopPropagation();
      if(shareBusy) return;
      shareBusy = true; copyCaption(xShareText); setShareStatus('Making your X card…');
      makeSummaryBlob(function(blob){
        shareBusy = false;
        if(!blob){ setShareStatus('Could not make the picture.'); return; }
        var fname = 'ai-agent-wrapped-' + META.year + '-x.png';
        var file = null; try{ file = new File([blob], fname, {type:'image/png'}); }catch(err){}
        var can = false; try{ can = !!(file && navigator.share && navigator.canShare && navigator.canShare({files:[file]})); }catch(err){}
        if(!can){
          try{ downloadBlob(blob, fname); }catch(err){}
          try{ window.open(shareX.href, '_blank', 'noopener'); }catch(err){}
          setShareStatus('Picture saved · caption + link copied for X.');
          return;
        }
        setShareStatus('Opening share sheet — pick X to post Picture + link…');
        navigator.share({files:[file], title:'AI Agent Wrapped ' + META.year, text:xShareText}).then(function(){
          setShareStatus('Shared · caption + link copied as backup.'); notifyShared();
        }, function(err){
          if(err && err.name === 'AbortError'){ setShareStatus(defaultStatus()); return; }
          try{ downloadBlob(blob, fname); }catch(e2){}
          try{ window.open(shareX.href, '_blank', 'noopener'); }catch(e2){}
          setShareStatus('Picture saved · caption + link copied for X.');
        });
      });
    });
  }
  if(shareIG) shareIG.addEventListener('click', function(e){ e.preventDefault(); e.stopPropagation(); shareInstagram(); });

  // ---------- deep link + initial enter
  var m0 = (location.hash || '').match(/^#s(\d+)$/);
  idx = m0 ? Math.max(0, Math.min(slides.length - 1, parseInt(m0[1], 10) - 1)) : 0;
  go(idx, {instant:true, force:true});

  // ---------- optional live leaderboard post (only when a hosted board API is configured)
  (function(){
    var B = EXTRA.board; if(!B || !B.api || !B.payload) return;
    var btn = document.getElementById('boardBtn'), input = document.getElementById('boardName');
    var row = document.getElementById('boardRow'), link = document.getElementById('boardLink'), rankEl = document.getElementById('boardRank');
    var btnLabel = document.getElementById('boardBtnLabel');
    var statusEl = document.getElementById('shareStatus');
    function say(t){ if(statusEl) statusEl.textContent = t; }
    if(input && B.payload.name && !input.value) input.value = B.payload.name;
    if(!btn) return;
    function post(){
      var name = String((input && input.value) || B.payload.name || '').replace(/[\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 32);
      if(!name){ say('Pick a handle to post to the board'); if(input) input.focus(); return; }
      if(btn.disabled) return;
      btn.disabled = true; if(btnLabel) btnLabel.textContent = 'Posting…'; say('Posting your score to the leaderboard…');
      var body = {name:name, tokens:B.payload.tokens, sessions:B.payload.sessions, active_days:B.payload.active_days, top_tool:B.payload.top_tool, top_model:B.payload.top_model, persona:B.payload.persona};
      fetch(String(B.api).replace(/\/$/, '') + '/api/score', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)})
        .then(function(r){ return r.json().then(function(j){ return {ok:r.ok, j:j}; }); })
        .then(function(res){
          if(!res.ok || !res.j || !res.j.ok){ throw new Error((res.j && res.j.error) || 'failed'); }
          if(rankEl) rankEl.textContent = 'You\u2019re #' + res.j.rank;
          if(row) row.hidden = true;
          if(link) link.hidden = false;
          say('Posted · #' + res.j.rank + ' of ' + res.j.total + ' on the board');
        })
        .catch(function(err){
          btn.disabled = false; if(btnLabel) btnLabel.textContent = 'Post to board';
          say('Could not reach the leaderboard · ' + String((err && err.message) || 'offline').slice(0, 28));
        });
    }
    btn.addEventListener('click', post);
    if(input) input.addEventListener('keydown', function(e){ if(e.key === 'Enter'){ e.preventDefault(); e.stopPropagation(); post(); } });
    if(link) link.addEventListener('click', function(){ try{ document.dispatchEvent(new CustomEvent('wrapped:shared')); }catch(err){} });
  })();
})();
