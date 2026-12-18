  // ---------- share: dynamic vertical recap video (live preview + in-browser recorder)
  var REEL = { W:1080, H:1920, L:88, R:992, SCENE:2.0, FG:'#f2f1ea', BG:'#05060c', LIME:'#d8ff3e', VIOLET:'#9d8cff', CYAN:'#5fe3ff', EMBER:'#ff8a5c', PINK:'#ff5fb2', SUN:'#ffd24f',
    PIX:'"Geist Pixel","Courier New",monospace', MONO:'ui-monospace,Menlo,Consolas,monospace' };
  var REEL_D = EXTRA.reel, REEL_SCENES = REEL_D.scenes, REEL_SUMMARY = REEL_D.summary;
  var REEL_SITE = REEL_D.site || 'ai-agent-wrapped.pages.dev';
  var REEL_URL = 'https://' + REEL_SITE + '/leaderboard';
  var REEL_CAPTION = 'My AI Agent Wrapped ' + META.year + ' — beat my score: ' + REEL_URL;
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


  // static summary pictures (1080×1920) — the "Picture" option: two brag-first story pages
  var REEL_SUMMARY_PAGES = (REEL_SUMMARY && REEL_SUMMARY.pages) || [];
  function summaryPageObj(i){
    if(REEL_SUMMARY_PAGES[i]) return REEL_SUMMARY_PAGES[i];
    if(i === 0) return {
      id: 'year-summary', page: 1, theme: 'lime', key: REEL.LIME, eyebrow: 'YEAR SUMMARY', pager_label: 'Year summary', kicker: 'YOUR YEAR, WRAPPED',
      tokens: REEL_SUMMARY.tokens || '', tokens_unit: 'tokens', sub: REEL_SUMMARY.sub || '',
      meta: REEL_SUMMARY.meta || String(REEL_SUMMARY.sub || '').split(' · ').slice(0, 3), label: 'WHERE YOUR TOKENS WENT',
      tools: REEL_SUMMARY.tools || [], tiles: (REEL_SUMMARY.tiles || []).slice(0, 6)
    };
    return {
      id: 'your-year-in-days', page: 2, theme: 'lilac', key: REEL.VIOLET, eyebrow: 'YOUR YEAR IN DAYS', pager_label: 'Your year in days', kicker: 'YOU SHOWED UP',
      hero_value: String(META.year), hero_unit: 'tokens', sub: REEL_SUMMARY.sub || '', label: 'YOUR YEAR IN DAYS',
      tiles: (REEL_SUMMARY.tiles || []).slice(1)
    };
  }
  function drawSummaryBg(ctx, theme){
    var W = REEL.W, H = REEL.H, lilac = theme === 'lilac', x, y;
    ctx.save(); ctx.globalAlpha = 1;
    ctx.fillStyle = REEL.BG; ctx.fillRect(0, 0, W, H);
    var cx0 = lilac ? W * .16 : W * .84;
    var g = ctx.createRadialGradient(cx0, 0, 0, cx0, 0, H * .5);
    g.addColorStop(0, lilac ? 'rgba(95,227,255,.26)' : 'rgba(157,140,255,.34)');
    g.addColorStop(1, 'rgba(157,140,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var cx1 = lilac ? W * .88 : W * .12;
    var g2 = ctx.createRadialGradient(cx1, H * .14, 0, cx1, H * .14, H * .42);
    g2.addColorStop(0, lilac ? 'rgba(255,138,92,.2)' : 'rgba(216,255,62,.17)');
    g2.addColorStop(1, 'rgba(216,255,62,0)');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);
    // pixel landscape in the bottom band (keeps the middle clear for text)
    var cell = 20, cols = Math.ceil(W / cell), rows = Math.ceil(H / cell);
    var sceneTop = 63, horizon = 80;
    var sky = lilac ? ['#070a20','#0c1134','#14194e','#1f276e','#2f3a92','#4650b2','#645fd0','#8a72e2','#b48be9','#d9a7e4']
                    : ['#0b0720','#140e38','#21124e','#351863','#522078','#792782','#a83386','#d44684','#f46072','#ff8863','#ffb068'];
    var water = lilac ? ['#1c1d55','#151648','#101139','#0a0b29','#07081c','#05060c']
                      : ['#3b1668','#2b1050','#1e0c3b','#130829','#0a0519','#05060c'];
    var sunCols = lilac ? ['#f4ffad','#b5e4fb','#a1bcf8','#7e69f0','#a85597']
                        : ['#f4ffad','#e2ff62','#d8ff3e','#ffd24f','#ff9f62','#ff5fb2'];
    var sunCx = lilac ? 16 : 39, sunR = 6, sunFy = horizon - 4;
    var seed = lilac ? 2.9 : 1.4;
    function put(cx, cy, c){
      if(cx < 0 || cx >= cols || cy < sceneTop || cy >= rows) return;
      ctx.fillStyle = c; ctx.fillRect(cx * cell, cy * cell, cell + 1, cell + 1);
    }
    for(y = sceneTop; y < rows; y++){
      if(y < horizon){
        var tSky = (y - sceneTop) / (horizon - sceneTop), ci = Math.min(sky.length - 1, Math.floor(Math.pow(tSky, 1.28) * sky.length));
        for(x = 0; x < cols; x++) put(x, y, sky[ci]);
      } else {
        var wi = Math.min(water.length - 1, Math.floor((y - horizon) / (rows - horizon) * water.length));
        for(x = 0; x < cols; x++) put(x, y, water[wi]);
      }
    }
    for(var si = 0; si < 26; si++){
      var sx = (si * 17 + 3) % cols, sy = sceneTop + ((si * 11 + 5) % (horizon - sceneTop - 6));
      if(si % 3 === 0) put(sx, sy, lilac ? '#b5e4fb' : '#ffd0a0');
    }
    // the little pixel sun with two gap rows
    for(y = Math.max(sceneTop, sunFy - sunR); y < horizon; y++){
      for(x = sunCx - sunR; x <= sunCx + sunR; x++){
        var dx = x - sunCx, dy = y - sunFy;
        if(dx * dx + dy * dy > sunR * sunR) continue;
        if((y === horizon - 3 || y === horizon - 5) && Math.abs(dx) < sunR - 1) continue;
        var sc = sunCols[Math.min(sunCols.length - 1, Math.floor((y - (sunFy - sunR)) / (sunR * 2) * sunCols.length))];
        put(x, y, sc);
      }
    }
    // mountain ridges over the sun's lower edge
    for(x = 0; x < cols; x++){
      var bh = 2 + Math.round(2.4 * Math.abs(Math.sin(x * .31 + seed)) + 1.2 * Math.abs(Math.sin(x * .77 + seed * 2.1)));
      for(y = horizon - bh; y < horizon; y++) put(x, y, lilac ? '#10123a' : '#1a0c38');
      var fh = 1 + Math.round(1.6 * Math.abs(Math.sin(x * .53 + seed * 1.7)));
      for(y = horizon - fh; y < horizon; y++) put(x, y, lilac ? '#0b0d28' : '#100826');
    }
    // sun reflection shimmering down the water
    for(y = horizon; y < rows - 1; y++){
      var rr = y - horizon, w = Math.max(1, Math.round((sunR + 1) * (1 - rr / (rows - horizon)) * (.7 + .3 * Math.sin(rr * 1.3 + seed))));
      for(x = sunCx - w; x <= sunCx + w; x++){
        if((x + rr * 2 + Math.floor(seed)) % 4 === 0) continue;
        var rc = sunCols[Math.min(sunCols.length - 1, Math.floor(rr / (rows - horizon) * sunCols.length + 1))];
        put(x, y, rc);
      }
    }
    for(x = 0; x < cols; x += 5) put(x, horizon, lilac ? '#a1bcf8' : '#ffd0a0');
    // soft fade from ground into the top edge of the art
    var fade = ctx.createLinearGradient(0, sceneTop * cell - 20, 0, sceneTop * cell + 200);
    fade.addColorStop(0, 'rgba(5,6,12,1)'); fade.addColorStop(.32, 'rgba(5,6,12,.92)'); fade.addColorStop(1, 'rgba(5,6,12,0)');
    ctx.fillStyle = fade; ctx.fillRect(0, sceneTop * cell - 20, W, 230);
    ctx.restore();
  }
  function drawSummaryMasthead(ctx, key){
    var L = REEL.L, R = REEL.R, FG = REEL.FG, MONO = REEL.MONO;
    ctx.fillStyle = key; ctx.fillRect(L, 88, 58, 6);
    ctx.fillStyle = hexA(FG, .62); ctx.font = '700 25px ' + MONO; tracked(ctx, 'AI AGENT WRAPPED · ' + META.year, L, 142, 2.2);
    ctx.textAlign = 'right'; ctx.fillStyle = hexA(FG, .5); ctx.font = '700 25px ' + MONO;
    ctx.fillText(REEL_SUMMARY.name ? (String(REEL_SUMMARY.name).toUpperCase() + "'S YEAR") : 'YEAR IN REVIEW', R, 142);
    ctx.textAlign = 'left';
  }
  function drawSummaryFooter(ctx, pageNo){
    var L = REEL.L, R = REEL.R, CW = R - L, FG = REEL.FG, MONO = REEL.MONO;
    ctx.fillStyle = 'rgba(5,6,12,.54)'; ctx.fillRect(0, 1730, REEL.W, 190);
    ctx.fillStyle = hexA(FG, .18); ctx.fillRect(L, 1752, CW, 2);
    ctx.fillStyle = hexA(FG, .62); ctx.font = '700 23px ' + MONO; tracked(ctx, 'AI AGENT WRAPPED · ' + META.year, L, 1806, 2.2);
    ctx.textAlign = 'right'; ctx.fillStyle = hexA(FG, .5); ctx.font = '700 23px ' + MONO; ctx.fillText('PAGE ' + pageNo + ' / 2', R, 1806); ctx.textAlign = 'left';
    var ctaTxt = 'beat my score · ' + REEL_SITE;
    ctx.fillStyle = hexA(REEL.LIME, .9); ctx.font = '700 23px ' + MONO;
    var ctaW = trackedWidth(ctx, ctaTxt, 2.0);
    tracked(ctx, ctaTxt, (REEL.W - ctaW) / 2, 1872, 2.0);
  }
  function drawSummaryPage1(ctx, P){
    var L = REEL.L, R = REEL.R, CW = R - L, FG = REEL.FG, PIX = REEL.PIX, MONO = REEL.MONO;
    var key = P.key || REEL.LIME;
    var END_Y = 1238;
    drawSummaryBg(ctx, 'lime');
    ctx.globalAlpha = 1; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    drawSummaryMasthead(ctx, key);
    ctx.fillStyle = key; ctx.font = '700 30px ' + MONO; tracked(ctx, P.kicker || 'YOUR YEAR, WRAPPED', L, 286, 4.0);
    var meta = Array.isArray(P.meta) ? P.meta.filter(Boolean).slice(0, 3) : String(P.sub || '').split(' · ').filter(Boolean).slice(0, 3);
    var metaW = meta.length ? 296 : 0;
    var tokens = P.tokens || REEL_SUMMARY.tokens || '';
    var hs = fitPix(ctx, tokens, 196, CW - metaW, '400');
    ctx.fillStyle = key; ctx.font = '400 ' + hs + 'px ' + PIX; ctx.fillText(tokens, L - 8, 468);
    ctx.fillStyle = FG; ctx.font = '400 52px ' + PIX; ctx.fillText(P.tokens_unit || 'tokens', L - 2, 538);
    if(meta.length){
      ctx.fillStyle = key; ctx.fillRect(R - 4, 320, 4, 156);
      meta.forEach(function(m, i){
        var mtxt = String(m).toUpperCase();
        ctx.font = '700 23px ' + MONO; ctx.fillStyle = hexA(FG, .78);
        var mw = trackedWidth(ctx, mtxt, 1.5);
        tracked(ctx, mtxt, R - 22 - mw, 350 + i * 56, 1.5);
      });
    }
    ctx.fillStyle = hexA(FG, .16); ctx.fillRect(L, 588, CW, 2);
    ctx.fillStyle = hexA(FG, .6); ctx.font = '700 25px ' + MONO; tracked(ctx, P.label || 'WHERE YOUR TOKENS WENT', L, 642, 2.6);
    var tools = (P.tools || []).slice(0, 4), sumShare = 0;
    tools.forEach(function(t){ sumShare += Math.max(0, t.share || 0); });
    var barY = 668, barH = 24, x = L;
    tools.forEach(function(t, i){
      var share = Math.max(0, t.share || 0) / (sumShare || 1);
      var w = i === tools.length - 1 ? Math.max(10, R - x) : Math.max(10, Math.round(CW * share));
      ctx.fillStyle = t.color; rounded(ctx, x, barY, Math.max(6, w - 5), barH, 8); ctx.fill(); x += w;
    });
    var rowY = 752;
    tools.forEach(function(t){
      ctx.fillStyle = t.color; rounded(ctx, L, rowY - 26, 16, 16, 4); ctx.fill();
      ctx.fillStyle = FG; var ns = fitPix(ctx, t.name, 40, CW * .52, '400'); ctx.font = '400 ' + ns + 'px ' + PIX; ctx.fillText(t.name, L + 28, rowY);
      ctx.textAlign = 'right'; ctx.fillStyle = hexA(FG, .92); ctx.font = '400 36px ' + PIX; ctx.fillText(t.val, R - 136, rowY);
      ctx.fillStyle = t.color; ctx.fillText(t.pct, R, rowY); ctx.textAlign = 'left';
      rowY += 51;
    });
    var tiles = (P.tiles || []).slice(0, 4), gapX = 18, gapY = 16, colW = (CW - gapX) / 2;
    var startY = tools.length ? Math.min(934, rowY - 22) : 934;
    var tileH = Math.max(110, Math.floor((END_Y - startY - gapY) / 2));
    tiles.forEach(function(t, i){
      var col = i % 2, row = Math.floor(i / 2), tx = L + col * (colW + gapX), ty = startY + row * (tileH + gapY);
      ctx.fillStyle = 'rgba(8,11,20,.76)'; rounded(ctx, tx, ty, colW, tileH, 24); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 2; rounded(ctx, tx, ty, colW, tileH, 24); ctx.stroke();
      ctx.fillStyle = t.color || key; rounded(ctx, tx + 24, ty + 22, 7, 20, 4); ctx.fill();
      ctx.fillStyle = hexA(FG, .64); ctx.font = '700 23px ' + MONO; tracked(ctx, t.label, tx + 42, ty + 41, 2.0);
      var val = String(t.value || ''), vs = t.sub ? 42 : 44; ctx.font = '400 ' + vs + 'px ' + PIX;
      while(vs > 22 && ctx.measureText(val).width > colW - 48){ vs -= 2; ctx.font = '400 ' + vs + 'px ' + PIX; }
      ctx.fillStyle = t.color || FG; ctx.fillText(val, tx + 24, ty + tileH - (t.sub ? 44 : 24));
      if(t.sub){ ctx.fillStyle = hexA(FG, .58); ctx.font = '400 21px ' + MONO; ctx.fillText(String(t.sub), tx + 26, ty + tileH - 17); }
    });
    drawSummaryFooter(ctx, 1);
  }
  function drawSummaryPage2(ctx, P){
    var L = REEL.L, R = REEL.R, CW = R - L, FG = REEL.FG, PIX = REEL.PIX, MONO = REEL.MONO;
    var key = P.key || REEL.VIOLET;
    var END_Y = 1238;
    drawSummaryBg(ctx, 'lilac');
    ctx.globalAlpha = 1; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    drawSummaryMasthead(ctx, key);
    ctx.fillStyle = key; ctx.font = '700 30px ' + MONO; tracked(ctx, P.kicker || 'YOU SHOWED UP', L, 286, 4.0);
    var hv = String(P.hero_value || '0'), hs = fitPix(ctx, hv, 196, CW + 6, '400');
    ctx.fillStyle = key; ctx.font = '400 ' + hs + 'px ' + PIX; ctx.fillText(hv, L - 8, 468);
    var unit = P.hero_unit || 'days active', us = fitPix(ctx, unit, 50, CW, '400');
    ctx.fillStyle = FG; ctx.font = '400 ' + us + 'px ' + PIX; ctx.fillText(unit, L - 2, 542);
    var sub = P.sub || '', ss = 30; ctx.font = '400 ' + ss + 'px ' + MONO;
    while(ss > 20 && ctx.measureText(sub).width > CW){ ss -= 2; ctx.font = '400 ' + ss + 'px ' + MONO; }
    ctx.fillStyle = hexA(FG, .62); ctx.fillText(sub, L, 604);
    ctx.fillStyle = hexA(FG, .16); ctx.fillRect(L, 646, CW, 2);
    var tiles = (P.tiles || []).slice(0, 6), gapX = 18, gapY = 16, colW = (CW - gapX) / 2, tileH = 172;
    var rowsN = Math.max(1, Math.ceil(tiles.length / 2));
    var startY = END_Y - (rowsN * tileH + (rowsN - 1) * gapY);
    tiles.forEach(function(t, i){
      var col = i % 2, row = Math.floor(i / 2), tx = L + col * (colW + gapX), ty = startY + row * (tileH + gapY);
      ctx.fillStyle = 'rgba(8,11,20,.74)'; rounded(ctx, tx, ty, colW, tileH, 24); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 2; rounded(ctx, tx, ty, colW, tileH, 24); ctx.stroke();
      ctx.fillStyle = t.color || key; rounded(ctx, tx + 24, ty + 26, 7, 20, 4); ctx.fill();
      ctx.fillStyle = hexA(FG, .64); ctx.font = '700 23px ' + MONO; tracked(ctx, t.label, tx + 42, ty + 44, 2.0);
      var val = String(t.value || ''), vs = 48; ctx.font = '400 ' + vs + 'px ' + PIX;
      while(vs > 24 && ctx.measureText(val).width > colW - 48){ vs -= 2; ctx.font = '400 ' + vs + 'px ' + PIX; }
      ctx.fillStyle = t.color || FG; ctx.fillText(val, tx + 24, ty + tileH - 28);
    });
    drawSummaryFooter(ctx, 2);
  }
  function drawSummaryReel(ctx){
    var page = summaryPageObj(sharePage || 0);
    if(page.theme === 'lilac') drawSummaryPage2(ctx, page); else drawSummaryPage1(ctx, page);
  }

  var shareSlide = byId('slide-share');
  var previewCanvas = byId('sharePreview');
  var chaptersEl = byId('reelChapters'), tabsEl = byId('shareTabs'), arrowsEl = byId('shareArrows'), prevPgBtn = byId('sharePgPrev'), nextPgBtn = byId('sharePgNext');
  var shareBtn = byId('shareBtn'), shareBtnLabel = byId('shareBtnLabel'), shareStatus = byId('shareStatus'), shareProg = byId('shareProgress'), shareProgFill = byId('shareProgressFill'), shareDlBtn = byId('shareDownload');
  var CLIP_STATUS_DEFAULT = '1080×1920 · no prompts or titles';
  var PICTURE_STATUS_DEFAULT = 'PNG 1080×1920 · no prompts or titles';
  var shareMode = 'clip';
  var sharePage = 0;
  var previewReady = false, reelT = reduce ? 1.3 : 0.9, reelChapter = -1, reelPending = null, reelForceDraw = false, reelRecording = false, reelLast = null;
  var shareBusy = false, statusTimer = null;
  function notifyRecording(on){ try{ document.dispatchEvent(new CustomEvent('wrapped:recording', {detail:!!on})); }catch(e){} }
  function notifyShared(){ try{ document.dispatchEvent(new CustomEvent('wrapped:shared')); }catch(e){} }

  function setTabsDisabled(dis){
    if(tabsEl){
      var bs = tabsEl.querySelectorAll('.share-tab');
      for(var i=0;i<bs.length;i++) bs[i].disabled = !!dis;
    }
    if(arrowsEl){
      var as = arrowsEl.querySelectorAll('.sp-arrow');
      for(var j=0;j<as.length;j++) as[j].disabled = !!dis;
    }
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
    var head = shareSlide ? shareSlide.querySelector('.share-head') : null;
    var sheet = byId('shareSheet');
    var anR = head ? head.getBoundingClientRect() : null, shR = sheet ? sheet.getBoundingClientRect() : null;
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
    if(arrowsEl && shareMode === 'picture'){
      var bgR2 = previewCanvas.getBoundingClientRect(), sr = shareSlide ? shareSlide.getBoundingClientRect() : bgR2;
      var cyCss = bgR2.top + ((rect.y + rect.h / 2) / previewCanvas.height) * bgR2.height - sr.top;
      var arr = arrowsEl.querySelectorAll('.sp-arrow');
      for(var ai = 0; ai < arr.length; ai++) arr[ai].style.top = Math.round(cyCss) + 'px';
    }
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
  function defaultStatus(){ return shareMode === 'picture' ? ('Page ' + (sharePage + 1) + ' of 2 · PNG 1080×1920 · no prompts') : CLIP_STATUS_DEFAULT; }
  function summaryPageLabel(){ var p = summaryPageObj(sharePage); return p ? (p.pager_label || p.eyebrow || 'Year summary') : 'Year summary'; }
  function syncPagerUi(){
    var other = summaryPageObj((sharePage + 1) % 2);
    var lbl = String((other && (other.pager_label || other.eyebrow)) || 'next page').toLowerCase();
    if(prevPgBtn) prevPgBtn.setAttribute('aria-label', 'Previous picture page: ' + lbl);
    if(nextPgBtn) nextPgBtn.setAttribute('aria-label', 'Next picture page: ' + lbl);
  }
  function updatePictureAria(){
    if(!previewCanvas) return;
    previewCanvas.setAttribute('aria-label', 'Summary picture, page ' + (sharePage + 1) + ' of 2 (' + summaryPageLabel() + ') of your ' + META.year + ' wrapped.');
  }
  function setSharePage(i){
    i = ((i % 2) + 2) % 2;
    var changed = i !== sharePage;
    sharePage = i; syncPagerUi(); clearTimeout(statusTimer);
    if(shareMode === 'picture'){
      updatePictureAria();
      if(shareBtn) shareBtn.setAttribute('aria-label', (prefersNativeShare() ? 'Share' : 'Download') + ' picture — ' + summaryPageLabel() + ' PNG summary card');
      if(shareDlBtn) shareDlBtn.setAttribute('aria-label', 'Download ' + summaryPageLabel() + ' as PNG');
      setShareStatus(defaultStatus());
      drawPreviewAt(0);
      if(changed && !reduce && previewCanvas && previewCanvas.animate){
        try{ previewCanvas.animate([{opacity:.55, filter:'blur(2px)'},{opacity:1, filter:'blur(0px)'}], {duration:170, easing:'cubic-bezier(0.23, 1, 0.32, 1)'}); }catch(e){}
      }
    }
  }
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
    if(arrowsEl) arrowsEl.hidden = mode !== 'picture';
    if(mode === 'picture'){
      if(changed) sharePage = 0;
      syncPagerUi();
      updatePictureAria();
      if(shareBtn) shareBtn.setAttribute('aria-label', (prefersNativeShare() ? 'Share' : 'Download') + ' picture — ' + summaryPageLabel() + ' PNG summary card');
      if(shareDlBtn) shareDlBtn.setAttribute('aria-label', 'Download ' + summaryPageLabel() + ' as PNG');
      setShareStatus(defaultStatus());
      reelPending = null;
      drawPreviewAt(0);
    } else {
      if(previewCanvas) previewCanvas.setAttribute('aria-label', 'Live preview of your ' + REEL_TOTAL_LABEL + '-second recap clip.');
      if(shareBtn) shareBtn.setAttribute('aria-label', (prefersNativeShare() ? 'Share' : 'Download') + ' clip — ' + REEL_TOTAL_LABEL + '-second recap video');
      setShareStatus(CLIP_STATUS_DEFAULT);
      reelForceDraw = true;
    }
    if(shareBtnLabel && !shareBusy) shareBtnLabel.textContent = shareBtnText(mode);
    if(changed){
      try{ document.dispatchEvent(new CustomEvent('wrapped:mode', {detail:{mode:mode}})); }catch(err){}
      if(!reduce && previewCanvas && previewCanvas.animate){
        try{ previewCanvas.animate([{opacity:.6, filter:'blur(2px)'},{opacity:1, filter:'blur(0px)'}], {duration:180, easing:'cubic-bezier(0.23, 1, 0.32, 1)'}); }catch(e){}
      }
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

  function stepSharePage(dir){
    if(shareBusy || reelRecording) return;
    setSharePage((sharePage + (dir < 0 ? -1 : 1) + 2) % 2);
  }
  if(arrowsEl){
    arrowsEl.addEventListener('click', function(e){
      e.stopPropagation();
      var b = e.target && e.target.closest ? e.target.closest('.sp-arrow') : null;
      if(!b) return;
      stepSharePage(b.getAttribute('data-dir') === 'prev' ? -1 : 1);
    });
    arrowsEl.addEventListener('keydown', function(e){
      if(e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
      e.preventDefault(); e.stopPropagation();
      if(shareBusy || reelRecording) return;
      if(e.key === 'Home') setSharePage(0);
      else if(e.key === 'End') setSharePage(1);
      else stepSharePage(e.key === 'ArrowLeft' ? -1 : 1);
      var b = e.target && e.target.closest ? e.target.closest('.sp-arrow') : null; if(b) b.focus();
    });
  }

  function pickRecorderMime(){
    if(typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream === 'undefined') return null;
    var types = ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1.4d002a', 'video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    for(var i=0;i<types.length;i++){ try{ if(MediaRecorder.isTypeSupported(types[i])) return types[i]; }catch(e){} }
    return '';
  }
  function downloadBlob(blob, name){
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 5000);
  }
  function setShareStatus(txt){ if(shareStatus) shareStatus.textContent = txt; }
  function summaryFile(stage){ var p = summaryPageObj(sharePage); return 'ai-agent-wrapped-' + META.year + '-' + ((p && p.id) || 'picture') + (stage ? '-' + stage : '') + '.png'; }
  function resetShareBtn(){
    shareBusy = false;
    notifyRecording(false);
    setTabsDisabled(false);
    if(shareDlBtn){ shareDlBtn.disabled = false; shareDlBtn.classList.remove('busy'); }
    if(!shareBtn) return;
    shareBtn.disabled = false; shareBtn.classList.remove('busy'); shareBtn.removeAttribute('aria-busy');
    if(shareBtnLabel) shareBtnLabel.textContent = shareBtnText(shareMode);
    if(shareProg) shareProg.hidden = true;
    if(shareProgFill) shareProgFill.style.transform = 'scaleX(0)';
  }
  function prefersNativeShare(){
    try{
      var ua = navigator.userAgent || '';
      if(/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
      if(window.matchMedia && window.matchMedia('(pointer: coarse)').matches && window.matchMedia('(hover: none)').matches) return true;
    }catch(e){}
    return false;
  }
  function shareBtnText(mode){ return (prefersNativeShare() ? 'Share ' : 'Download ') + (mode === 'picture' ? 'picture' : 'clip'); }
  function deliverVideo(blob, mime){
    var isMp4 = /mp4/i.test(mime || ''), ext = isMp4 ? 'mp4' : 'webm';
    var cleanType = (mime || 'video/webm').split(';')[0] || 'video/webm';
    var name = 'ai-agent-wrapped-' + META.year + '.' + ext, file = null;
    try{ file = new File([blob], name, {type: cleanType}); }catch(e){}
    var canNative = false;
    try{ canNative = !!(prefersNativeShare() && file && navigator.share && navigator.canShare && navigator.canShare({files:[file]})); }catch(e){}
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
      var canNative = false; try{ canNative = !!(prefersNativeShare() && file && navigator.share && navigator.canShare && navigator.canShare({files:[file]})); }catch(e){}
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
    if(shareDlBtn) shareDlBtn.disabled = true;
    if(shareBtnLabel) shareBtnLabel.textContent = 'Preparing…';
    setShareStatus('Rendering your summary picture…');
    try{ drawSummaryReel(ctx); }catch(e){ resetShareBtn(); setShareStatus('Could not make the picture.'); return; }
    function finish(blob){
      if(!blob){ resetShareBtn(); setShareStatus('Could not make the picture.'); return; }
      var name = summaryFile('');
      var file = null; try{ file = new File([blob], name, {type:'image/png'}); }catch(e){}
      var canNative = false; try{ canNative = !!(prefersNativeShare() && file && navigator.share && navigator.canShare && navigator.canShare({files:[file]})); }catch(e){}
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
  function makeSummaryBlob(done){
    var c = document.createElement('canvas'); c.width = REEL.W; c.height = REEL.H;
    var ctx = c.getContext('2d'); if(!ctx){ done(null); return; }
    try{ drawSummaryReel(ctx); }catch(e){ done(null); return; }
    if(c.toBlob) c.toBlob(function(blob){ done(blob || null); }, 'image/png'); else done(null);
  }
  function downloadPicture(){
    if(shareBusy) return;
    clearTimeout(statusTimer);
    shareBusy = true; setTabsDisabled(true);
    if(shareBtn) shareBtn.disabled = true;
    if(shareDlBtn){ shareDlBtn.disabled = true; shareDlBtn.classList.add('busy'); }
    setShareStatus('Saving your Picture…');
    makeSummaryBlob(function(blob){
      resetShareBtn();
      if(!blob){ setShareStatus('Could not make the picture.'); return; }
      try{
        downloadBlob(blob, summaryFile(''));
        setShareStatus('Picture saved to your downloads.');
        clearTimeout(statusTimer); statusTimer = setTimeout(function(){ setShareStatus(defaultStatus()); }, 3200);
      }catch(e){ setShareStatus('Download was blocked here.'); }
    });
  }
  var clipMusicCtx = null, clipMusicBuf = null, clipMusicPromise = null, clipMusicFail = false;
  function clipMusicSource(){
    try{ if(window.__wrappedMusicSrc) return window.__wrappedMusicSrc; }catch(e){}
    var audio = document.getElementById('bgMusic');
    if(audio && audio.src && /^data:/.test(audio.src)) return audio.src;
    var dataEl = document.getElementById('musicData');
    if(dataEl){ var b = (dataEl.textContent || '').replace(/\s+/g, ''); if(b) return 'data:audio/mp4;base64,' + b; }
    return '';
  }
  function base64ToArrayBuffer(b64){
    var bin = atob(b64), len = bin.length, bytes = new Uint8Array(len);
    for(var i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }
  function primeClipMusic(){
    if(clipMusicCtx || clipMusicFail) { if(clipMusicCtx && clipMusicCtx.state === 'suspended'){ try{ clipMusicCtx.resume(); }catch(e){} } return; }
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if(!Ctx){ clipMusicFail = true; return; }
    try{ clipMusicCtx = new Ctx({ sampleRate: 44100 }); }
    catch(e){ try{ clipMusicCtx = new Ctx(); }catch(e2){ clipMusicCtx = null; clipMusicFail = true; return; } }
    try{ if(clipMusicCtx.state === 'suspended' && clipMusicCtx.resume) clipMusicCtx.resume().catch(function(){}); }catch(e){}
    var src = clipMusicSource(); if(!src){ clipMusicFail = true; return; }
    var comma = src.indexOf(','); if(comma < 0){ clipMusicFail = true; return; }
    var buf;
    try{ buf = base64ToArrayBuffer(src.slice(comma + 1)); }catch(e){ clipMusicFail = true; return; }
    var settled = false;
    clipMusicPromise = new Promise(function(resolve){
      function done(decoded){ if(settled) return; settled = true; clipMusicBuf = decoded || null; if(!decoded) clipMusicFail = true; resolve(decoded || null); }
      var guard = setTimeout(function(){ done(null); }, 3200);
      try{
        var p = clipMusicCtx.decodeAudioData(buf, function(decoded){ clearTimeout(guard); done(decoded); }, function(){ clearTimeout(guard); done(null); });
        if(p && p.then) p.then(function(decoded){ clearTimeout(guard); done(decoded); }, function(){ clearTimeout(guard); done(null); });
      }catch(e){ clearTimeout(guard); done(null); }
    });
  }
  function loadClipMusicBuffer(done){
    primeClipMusic();
    if(clipMusicBuf){ done(clipMusicBuf); return; }
    if(!clipMusicCtx || clipMusicFail){ done(null); return; }
    if(clipMusicPromise) clipMusicPromise.then(function(b){ done(b || null); }, function(){ done(null); });
    else done(null);
  }
  function probeWebCodecsClip(done){
    if(!window.VideoEncoder || !window.VideoFrame || typeof Mp4Muxer === 'undefined' || !Mp4Muxer.Muxer || !Mp4Muxer.ArrayBufferTarget || typeof VideoEncoder.isConfigSupported !== 'function'){ done(null); return; }
    var codecs = ['avc1.640028', 'avc1.4d0028', 'avc1.420028'];
    var idx = 0;
    function next(){
      if(idx >= codecs.length){ done(null); return; }
      var codec = codecs[idx++];
      var cfg = { codec: codec, width: REEL.W, height: REEL.H, bitrate: 5000000, framerate: 30 };
      var p;
      try{ p = Promise.resolve(VideoEncoder.isConfigSupported(cfg)); }catch(e){ next(); return; }
      p.then(function(res){ if(res && res.supported) done({ codec: codec, bitrate: 5000000 }); else next(); }, function(){ next(); });
    }
    next();
  }
  function startShare(){
    if(shareBusy) return;
    clearTimeout(statusTimer);
    var c = document.createElement('canvas'); c.width = REEL.W; c.height = REEL.H;
    var ctx = c.getContext('2d');
    if(!ctx){ setShareStatus('Sharing is not supported here.'); return; }
    shareBusy = true; reelRecording = true; setTabsDisabled(true); notifyRecording(true);
    if(shareBtn){ shareBtn.disabled = true; shareBtn.classList.add('busy'); shareBtn.setAttribute('aria-busy', 'true'); }
    if(shareBtnLabel) shareBtnLabel.textContent = 'Starting…';
    if(shareProg) shareProg.hidden = false;
    if(shareProgFill) shareProgFill.style.transform = 'scaleX(0)';
    setShareStatus('Preparing your clip…');
    var stopped = false;
    function abort(){
      if(stopped) return; stopped = true; reelRecording = false;
      resetShareBtn(); setShareStatus('Could not record here. Try again.');
    }
    function runWebCodecs(vcfg){
      (async function(){
        try{
          var audioBuf = await new Promise(function(res){ loadClipMusicBuffer(function(b){ res(b || null); }); });
          var audioCfg = null;
          if(audioBuf && window.AudioEncoder && window.AudioData){
            var rawSr = Math.round(audioBuf.sampleRate) || 44100, tries = [rawSr, 48000, 44100], seen = {};
            for(var ti = 0; ti < tries.length; ti++){
              var csr = tries[ti]; if(!csr || seen[csr]) continue; seen[csr] = 1;
              var ares = null;
              try{ ares = await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: csr, numberOfChannels: 2, bitrate: 128000 }); }catch(e){ ares = null; }
              if(ares && ares.supported){ audioCfg = { sampleRate: csr }; break; }
            }
          }
          var opts = { target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: 'avc', width: REEL.W, height: REEL.H, frameRate: 30 }, fastStart: 'in-memory' };
          if(audioCfg) opts.audio = { codec: 'aac', numberOfChannels: 2, sampleRate: audioCfg.sampleRate };
          var muxer = new Mp4Muxer.Muxer(opts);
          var encError = null;
          var venc = new VideoEncoder({
            output: function(chunk, meta){ muxer.addVideoChunk(chunk, meta); },
            error: function(e){ encError = e || new Error('video encoder failed'); }
          });
          venc.configure({ codec: vcfg.codec, width: REEL.W, height: REEL.H, bitrate: vcfg.bitrate || 5000000, framerate: 30 });
          var aenc = null;
          if(audioCfg && audioBuf){
            try{
              aenc = new AudioEncoder({
                output: function(chunk, meta){ muxer.addAudioChunk(chunk, meta); },
                error: function(e){ encError = e || new Error('audio encoder failed'); }
              });
              aenc.configure({ codec: 'mp4a.40.2', sampleRate: audioCfg.sampleRate, numberOfChannels: 2, bitrate: 128000 });
            }catch(e){ aenc = null; }
          }
          var withAudio = !!aenc;
          if(withAudio && audioBuf){
            var sr2 = audioCfg.sampleRate;
            var srcCh = audioBuf.numberOfChannels || 1;
            var left = audioBuf.getChannelData(0);
            var right = srcCh > 1 ? audioBuf.getChannelData(1) : left;
            var srcLen = audioBuf.length, ratio = audioBuf.sampleRate / sr2, totalSamples = Math.ceil(REEL_TOTAL * sr2), chunkSamples = Math.max(1024, Math.floor(sr2 / 4));
            for(var pos = 0; pos < totalSamples; pos += chunkSamples){
              var n = Math.min(chunkSamples, totalSamples - pos);
              var data = new Float32Array(n * 2);
              for(var j = 0; j < n; j++){
                var rawPos = (pos + j) * ratio;
                var i0 = Math.floor(rawPos) % srcLen, i1 = (i0 + 1) % srcLen, frac = rawPos - Math.floor(rawPos);
                var lv = left[i0] + (left[i1] - left[i0]) * frac;
                var rv = right[i0] + (right[i1] - right[i0]) * frac;
                var sec = (pos + j) / sr2;
                var g = 0.85;
                if(sec < 0.25) g = Math.max(0.0001, 0.85 * (sec / 0.25));
                else if(sec > REEL_TOTAL - 0.75) g = Math.max(0.0001, 0.85 * Math.max(0, (REEL_TOTAL - sec) / 0.75));
                data[j] = lv * g;
                data[n + j] = rv * g;
              }
              var ad = new AudioData({ format: 'f32-planar', sampleRate: sr2, numberOfFrames: n, numberOfChannels: 2, data: data, timestamp: Math.round(pos / sr2 * 1000000) });
              aenc.encode(ad); ad.close();
              if(encError) throw encError;
              if((pos / chunkSamples) % 8 === 0) await new Promise(function(r){ setTimeout(r, 0); });
            }
            await aenc.flush();
            try{ aenc.close(); }catch(e){}
          }
          var fps = 30, frameCount = Math.max(1, Math.round(REEL_TOTAL * fps));
          setShareStatus(withAudio ? 'Recording your clip with music…' : 'Recording your 12-second clip…');
          for(var i = 0; i < frameCount; i++){
            if(stopped) return;
            drawReel(ctx, Math.min(REEL_TOTAL - 0.001, i / fps));
            var vf = new VideoFrame(c, { timestamp: Math.round(i * 1000000 / fps), duration: Math.round(1000000 / fps) });
            venc.encode(vf, { keyFrame: i === 0 || i % 60 === 0 });
            vf.close();
            if(encError) throw encError;
            if(venc.encodeQueueSize > 8){
              await new Promise(function(r){ var done = false; function go(){ if(done) return; done = true; try{ venc.removeEventListener('dequeue', go); }catch(e){} r(); } try{ venc.addEventListener('dequeue', go); }catch(e){} setTimeout(go, 40); });
            }
            if(i % 2 === 0 || i === frameCount - 1){
              if(shareProgFill) shareProgFill.style.transform = 'scaleX(' + Math.min(1, (i + 1) / frameCount).toFixed(3) + ')';
              if(shareBtnLabel) shareBtnLabel.textContent = 'Rendering ' + Math.round((i + 1) / frameCount * 100) + '%';
              await new Promise(function(r){ setTimeout(r, 0); });
            }
          }
          await venc.flush();
          try{ venc.close(); }catch(e){}
          if(encError) throw encError;
          muxer.finalize();
          var buffer = muxer.target.buffer;
          if(!buffer || !buffer.byteLength) throw new Error('empty clip');
          var type = 'video/mp4;codecs=' + vcfg.codec + (withAudio ? ',mp4a.40.2' : '');
          stopped = true; reelRecording = false;
          deliverVideo(new Blob([buffer], { type: type }), type);
        }catch(err){
          if(stopped) return;
          abort();
        }
      })();
    }
    function runFallback(){
      var chosen = pickRecorderMime();
      if(!chosen){ stopped = true; reelRecording = false; resetShareBtn(); shareStill(); return; }
      var stream = null, rec = null, chunks = [], t0 = 0, timer = 0;
      try{
        drawReel(ctx, 0);
        stream = c.captureStream(30);
        rec = new MediaRecorder(stream, { mimeType: chosen, videoBitsPerSecond: 6000000 });
      }catch(e){
        try{ if(stream) stream.getTracks().forEach(function(tr){ tr.stop(); }); }catch(e2){}
        abort(); return;
      }
      rec.ondataavailable = function(e){ if(e.data && e.data.size) chunks.push(e.data); };
      rec.onerror = function(){ abort(); };
      rec.onstop = function(){
        if(stopped) return; stopped = true; reelRecording = false;
        if(timer){ clearInterval(timer); timer = 0; }
        try{ if(stream) stream.getTracks().forEach(function(tr){ tr.stop(); }); }catch(e){}
        var type = rec.mimeType || chosen || 'video/mp4';
        var blob = new Blob(chunks, { type: type });
        if(!blob.size){ resetShareBtn(); setShareStatus('Could not record here. Try again.'); return; }
        deliverVideo(blob, type);
      };
      t0 = performance.now();
      if(shareBtnLabel) shareBtnLabel.textContent = 'Recording 0:00';
      setShareStatus('Recording your 12-second clip…');
      try{ rec.start(120); }catch(e){ abort(); return; }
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
    probeWebCodecsClip(function(vcfg){
      if(stopped) return;
      if(vcfg) runWebCodecs(vcfg); else runFallback();
    });
  }
  if(shareDlBtn) shareDlBtn.addEventListener('click', function(e){
    e.stopPropagation();
    downloadPicture();
  });
  if(shareBtn) shareBtn.addEventListener('click', function(e){
    e.stopPropagation();
    if(shareBusy) return;
    if(shareMode === 'clip') primeClipMusic();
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

  // ---------- deep link + initial enter
  var m0 = (location.hash || '').match(/^#s(\d+)$/);
  idx = m0 ? Math.max(0, Math.min(slides.length - 1, parseInt(m0[1], 10) - 1)) : 0;
  go(idx, {instant:true, force:true});

  // ---------- live leaderboard rank + X-username post + inline name edit (only when a hosted board API is configured)
  (function(){
    var B = EXTRA.board; if(!B || !B.api || !B.payload) return;
    var boardEl = document.getElementById('endingBoard');
    var btn = document.getElementById('boardBtn'), input = document.getElementById('boardName');
    var row = document.getElementById('boardRow'), link = document.getElementById('boardLink'), rankEl = document.getElementById('boardRank');
    var btnLabel = document.getElementById('boardBtnLabel');
    var statusEl = document.getElementById('boardStatus') || document.getElementById('shareStatus');
    var subEl = document.getElementById('boardSub');
    var nameEdit = document.getElementById('nameEdit'), nameRow = document.getElementById('endingNameRow');
    var nameInput = document.getElementById('nameInput'), endingMeta = document.getElementById('endingMeta');
    var initialName = wrappedCleanName(B.payload.name || '');
    var storeBase = 'ai-agent-wrapped-' + META.year + '-' + TOT.tokens;
    var nameKey = storeBase + '-name-' + initialName;
    var handleKey = storeBase + '-x-' + initialName;
    var boardKey = storeBase + '-board-' + initialName;
    var postedActive = false, liveEntries = null, editingName = false;
    function say(t){ if(statusEl) statusEl.textContent = t; }
    function readStore(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
    function writeStore(k, v){ try{ localStorage.setItem(k, v); }catch(e){} }
    function currentHandle(){ return wrappedXHandle(input ? input.value : ''); }
    function validHandle(){ var h = currentHandle(); return h && wrappedXHandleValid(h) ? h : ''; }
    function currentFallbackName(){ return wrappedCleanName(B.payload.name || ''); }
    function postedName(handle){ return handle ? '@' + handle : currentFallbackName(); }
    function setInvalid(on){ if(!input) return; if(on) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid'); }
    applyWrappedName(readStore(nameKey) != null ? readStore(nameKey) : initialName);
    if(input && B.payload.x_handle) input.value = wrappedXHandle(B.payload.x_handle);
    if(input){ var savedHandle = readStore(handleKey); if(savedHandle != null) input.value = savedHandle; }
    if(!btn) return;

    function computeProjection(entries){
      var ours = Number(B.payload.tokens) || 0;
      var h = validHandle(), f = currentFallbackName();
      var key = (h || f.replace(/^@+/, '')).toLowerCase();
      var name = h ? '@' + h : f;
      var list = [];
      for(var i = 0; i < entries.length; i++){
        var en = String(entries[i].name == null ? '' : entries[i].name);
        var eh = wrappedXHandle(entries[i].x_handle);
        var ek = (eh && wrappedXHandleValid(eh) ? eh : en.replace(/^@+/, '')).toLowerCase();
        list.push({ name: en, x_handle: eh || '', tokens: Number(entries[i].tokens) || 0, mine: false, k: ek });
      }
      var mine = null;
      if(key){
        for(var j = 0; j < list.length; j++){ if(list[j].k === key){ mine = list[j]; break; } }
      }
      if(mine && mine.tokens >= ours){
        // the board keeps an existing higher score for the same username
      } else {
        if(mine) list = list.filter(function(e){ return e !== mine; });
        mine = { name: name, x_handle: h || '', tokens: ours, mine: true, k: key };
        list.push(mine);
      }
      list.sort(function(a, b){ return (b.tokens - a.tokens) || String(a.name).localeCompare(String(b.name)); });
      var rank = list.indexOf(mine) + 1;
      return rank > 0 ? { rank: rank, total: list.length } : null;
    }
    function setRank(rank, total, posted, named){
      var tot = Number(total) || 1;
      if(rankEl){
        rankEl.textContent = posted ? 'You’re #' + rank : (named ? 'You’re #' + rank : 'You’d be #' + rank);
        rankEl.setAttribute('aria-label', (posted || named ? 'You are number ' : 'You would be number ') + rank + ' on the leaderboard of ' + tot + (tot === 1 ? ' player' : ' players'));
      }
      if(subEl) subEl.textContent = 'on the leaderboard';
      if(boardEl) boardEl.classList.add('has-rank');
    }
    function updateProjection(){
      if(postedActive || !liveEntries) return;
      var pr = computeProjection(liveEntries);
      if(pr) setRank(pr.rank, pr.total, false, !!(validHandle() || currentFallbackName()));
    }
    function startNameEdit(){
      if(postedActive || !nameInput) return;
      editingName = true;
      if(endingMeta) endingMeta.classList.add('is-editing');
      nameInput.hidden = false;
      nameInput.value = wrappedCleanName((WRAPPED.player && WRAPPED.player.name) || B.payload.name || '');
      nameInput.focus();
      try{ nameInput.select(); }catch(e){}
    }
    function finishNameEdit(save){
      if(!editingName) return;
      editingName = false;
      if(save && nameInput){
        var res = applyWrappedName(nameInput.value);
        writeStore(nameKey, res.full);
        nameInput.value = res.full;
        if(!postedActive){
          updateProjection();
          if(!validHandle() && !currentFallbackName()) say('Add an X username to post to the board.');
          else if(validHandle() || currentFallbackName()) say('');
        }
      }
      if(nameInput) nameInput.hidden = true;
      if(endingMeta) endingMeta.classList.remove('is-editing');
    }
    function showPosted(rank, total, save, who, handle){
      if(editingName) finishNameEdit(false);
      postedActive = true;
      setRank(rank, total, true, true);
      if(row) row.hidden = true;
      if(boardEl) boardEl.classList.add('is-posted');
      if(nameEdit) nameEdit.hidden = true;
      if(nameRow) nameRow.hidden = true;
      say('Posted · #' + rank + ' of ' + (Number(total) || 1) + ' on the board');
      if(save) writeStore(boardKey, JSON.stringify({ rank: rank, total: total, name: who || postedName(validHandle()), x_handle: handle || '' }));
    }
    var savedPosted = null;
    try{ savedPosted = JSON.parse(readStore(boardKey) || 'null'); }catch(e){ savedPosted = null; }
    if(savedPosted && savedPosted.rank) showPosted(savedPosted.rank, savedPosted.total || 1, false, savedPosted.name, savedPosted.x_handle || '');

    if(input){
      input.addEventListener('input', function(){
        var rawH = wrappedXHandle(input.value);
        writeStore(handleKey, rawH);
        if(postedActive) return;
        if(rawH && !wrappedXHandleValid(rawH)){
          setInvalid(true); say('X usernames use letters, numbers and _ (1–15).'); return;
        }
        setInvalid(false);
        updateProjection();
        if(!rawH && !currentFallbackName()) say('Add an X username to post to the board.');
        else say('');
      });
      input.addEventListener('blur', function(){
        if(postedActive) return;
        var rawH = wrappedXHandle(input.value);
        if(!rawH){ input.value = ''; writeStore(handleKey, ''); setInvalid(false); updateProjection(); if(!currentFallbackName()) say('Add an X username to post to the board.'); else say(''); return; }
        if(wrappedXHandleValid(rawH)){ input.value = rawH; writeStore(handleKey, rawH); setInvalid(false); updateProjection(); say(''); return; }
        setInvalid(true); say('X usernames use letters, numbers and _ (1–15).');
      });
      input.addEventListener('keydown', function(e){
        if(e.key === 'Enter'){ e.preventDefault(); e.stopPropagation(); post(); return; }
        if(e.key === 'Escape'){ input.blur(); return; }
        if(e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'Home' || e.key === 'End' || e.key === ' '){ e.stopPropagation(); }
      });
    }
    if(nameEdit) nameEdit.addEventListener('click', function(e){ e.stopPropagation(); if(postedActive) return; startNameEdit(); });
    if(nameInput){
      nameInput.addEventListener('keydown', function(e){
        if(e.key === 'Enter'){ e.preventDefault(); e.stopPropagation(); finishNameEdit(true); return; }
        if(e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); finishNameEdit(false); return; }
        if(e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'Home' || e.key === 'End' || e.key === ' '){ e.stopPropagation(); }
      });
      nameInput.addEventListener('blur', function(){ if(editingName) finishNameEdit(true); });
    }
    function post(){
      if(postedActive) return;
      var rawH = wrappedXHandle(input ? input.value : '');
      var handle = '';
      if(rawH){
        if(!wrappedXHandleValid(rawH)){ setInvalid(true); say('X usernames use letters, numbers and _ (1–15).'); if(input) input.focus(); return; }
        handle = rawH;
      } else if(input) input.value = '';
      var name = handle ? '@' + handle : currentFallbackName();
      if(!handle && (!name || name.length < 2)){ setInvalid(true); say('Add an X username to post to the board.'); if(input) input.focus(); return; }
      if(btn.disabled) return;
      setInvalid(false);
      btn.disabled = true; if(btnLabel) btnLabel.textContent = 'Posting…';
      if(input) input.disabled = true;
      say('Posting your score to the leaderboard…');
      var body = { name: name, x_handle: handle, tokens: B.payload.tokens, sessions: B.payload.sessions, active_days: B.payload.active_days, top_tool: B.payload.top_tool, top_model: B.payload.top_model, persona: B.payload.persona };
      fetch(String(B.api).replace(/\/$/, '') + '/api/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function(r){ return r.json().then(function(j){ return { ok: r.ok, j: j }; }); })
        .then(function(res){
          if(!res.ok || !res.j || !res.j.ok) throw new Error((res.j && res.j.error) || 'failed');
          showPosted(res.j.rank, res.j.total || 1, true, name, handle);
        })
        .catch(function(err){
          if(postedActive) return;
          btn.disabled = false; if(btnLabel) btnLabel.textContent = 'Post to board';
          if(input) input.disabled = false;
          say('Could not reach the leaderboard · ' + String((err && err.message) || 'offline').slice(0, 28));
        });
    }
    btn.addEventListener('click', post);
    if(link) link.addEventListener('click', function(){ try{ document.dispatchEvent(new CustomEvent('wrapped:shared')); }catch(err){} });

    // fetch the public board for your live rank (works from local file:// decks too; falls back to the static line if offline)
    if(window.fetch){
      try{
        fetch(String(B.api).replace(/\/$/, '') + '/api/board', { cache: 'no-store' })
          .then(function(r){ return r.ok ? r.json() : null; })
          .then(function(data){
            if(postedActive || !data || !data.live || !Array.isArray(data.entries)) return;
            liveEntries = data.entries;
            updateProjection();
          })
          .catch(function(){});
      }catch(err){}
    }
  })();
})();
