  // ---------- cover — living pixel sunset (120×76 grid; ~16fps ambient loop, paused off-screen, static under reduced motion)
  (function(){
    ['sunset', 'endingSunset'].forEach(function(canvasId){
    var cv = document.getElementById(canvasId); if(!cv) return;
    var slide = document.getElementById(canvasId === 'sunset' ? 'slide-cover' : 'slide-ending');
    var ctx = cv.getContext('2d');
    var W = 120, H = 76, HOR = 54;              // water starts at row HOR
    cv.width = W; cv.height = H;
    var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : {matches:false};
    var reduce = !!mq.matches;
    function hash(n){ var v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }
    function row(x0, x1, y, c){ if(x1 < x0) return; ctx.fillStyle = c; ctx.fillRect(Math.round(x0), y, Math.round(x1 - x0) + 1, 1); }
    function px(x, y, c){ ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }

    // ===== precomputed scenery
    var SKY = ['#07061a','#0c0a26','#141038','#1f124c','#2e155e','#431a70','#5e2080','#812783','#ac337f','#d8466f','#f76361','#ff8d63','#ffbd70'];
    var skyRow = [];
    for(var y = 0; y < HOR; y++){
      var k = Math.min(SKY.length - 1, Math.floor(Math.pow(y / (HOR - 1), 1.32) * SKY.length));
      skyRow[y] = SKY[k];
    }
    var WATER = ['#3a1566','#2d1156','#240e48','#1c0b3a','#16092e','#100724','#0b051b','#070414'];
    var waterRow = [];
    for(var wy = HOR; wy < H; wy++){
      var wk = Math.min(WATER.length - 1, Math.floor((wy - HOR) / (H - HOR) * WATER.length));
      waterRow[wy] = WATER[wk];
    }
    var STARS = [];
    for(var i = 0; i < 58; i++){
      STARS.push({
        x: Math.floor(hash(i + 1) * W),
        y: Math.floor(Math.pow(hash(i + 101), 1.35) * (HOR - 26)),
        sz: hash(i + 201) > .9 ? 2 : 1,
        c: i % 12 === 0 ? '#5fe3ff' : (i % 14 === 0 ? '#d8ff3e' : (i % 17 === 0 ? '#ff9ad2' : '#f2f1ea')),
        ph: hash(i + 301) * 6.283,
        sp: .6 + hash(i + 401) * 1.7,
        base: .32 + hash(i + 501) * .5
      });
    }
    var CLOUDS = [
      { y: 31, x0: 6, w: 15, c: '#2c1558', sp: 1.5 },
      { y: 37, x0: 74, w: 22, c: '#3a1a68', sp: 2.2 },
      { y: 26, x0: 98, w: 10, c: '#22104a', sp: 1.0 }
    ];
    var BACK = [], FRONT = [];
    function ridge(x, seed, amps){
      var v = 0;
      for(var k = 0; k < amps.length; k++) v += Math.abs(Math.sin(x * amps[k][0] + seed + k * 1.7)) * amps[k][1];
      return Math.round(v);
    }
    for(var rx = 0; rx < W; rx++){
      var dipB = 1 - .58 * Math.exp(-Math.pow((rx - 60) / 10, 2));
      var dipF = 1 - .68 * Math.exp(-Math.pow((rx - 60) / 12, 2));
      BACK.push(Math.max(1, Math.round(ridge(rx, 1.4, [[.16, 6.5], [.39, 4.2], [.075, 2.4]]) * dipB)));
      FRONT.push(Math.max(1, Math.round(ridge(rx, 4.3, [[.115, 5.2], [.28, 3.2], [.55, 1.8]]) * dipF)));
    }
    var SPARKS = [];
    for(var sIdx = 0; sIdx < 10; sIdx++){
      SPARKS.push({
        x: 10 + Math.floor(hash(sIdx + 601) * (W - 20)),
        off: hash(sIdx + 701),
        sp: .045 + hash(sIdx + 801) * .05,
        c: sIdx % 3 === 0 ? '#5fe3ff' : (sIdx % 3 === 1 ? '#ff9ad2' : '#d8ff3e'),
        amp: 1.5 + hash(sIdx + 901) * 4,
        ph: hash(sIdx + 1001) * 6.283
      });
    }
    var SUN = ['#f4ffad','#e2ff62','#d8ff3e','#eef25a','#ffd24f','#ffa25a','#ff7a66','#ff5fb2'];
    var SUN_GAPS = [[-6, -5], [-11, -9], [-16, -15]];

    function draw(t, rise){
      var x, y, k, i;
      // sky bands
      for(y = 0; y < HOR; y++) row(0, W - 1, y, skyRow[y]);
      // twinkling stars
      for(i = 0; i < STARS.length; i++){
        var st = STARS[i];
        var a = reduce ? st.base : st.base * (0.55 + 0.45 * Math.sin(t * st.sp + st.ph));
        ctx.globalAlpha = Math.max(.1, Math.min(1, a));
        ctx.fillStyle = st.c; ctx.fillRect(st.x, st.y, st.sz, 1);
        if(st.sz === 2) ctx.fillRect(st.x, st.y + 1, 1, 1);
      }
      ctx.globalAlpha = 1;
      // drifting pixel clouds
      for(i = 0; i < CLOUDS.length; i++){
        var cl = CLOUDS[i];
        var cx0 = ((cl.x0 - t * cl.sp) % (W + cl.w) + (W + cl.w)) % (W + cl.w) - cl.w;
        var ax = Math.round(cx0);
        row(ax + 2, ax + cl.w - 3, cl.y, cl.c);
        row(ax, ax + cl.w - 1, cl.y + 1, cl.c);
        row(ax + 3, ax + cl.w - 4, cl.y + 2, cl.c);
      }
      // the sun (rises from behind the horizon on first view) with a stepped pixel halo
      var cx = 60, cy = HOR - 1, R = 22;
      var sunY = cy + (1 - rise) * (R + 14);
      var HALO = [[R + 12, 'rgba(255,154,106,.08)'], [R + 6, 'rgba(255,170,110,.14)']];
      for(k = 0; k < HALO.length; k++){
        var HR = HALO[k][0];
        for(y = Math.max(0, Math.ceil(sunY - HR)); y < HOR; y++){
          var hdy = y - sunY; if(Math.abs(hdy) > HR) continue;
          var hhw = Math.sqrt(HR * HR - hdy * hdy);
          row(cx - hhw, cx + hhw, y, HALO[k][1]);
        }
      }
      for(y = Math.max(0, Math.ceil(sunY - R)); y < HOR; y++){
        var dy = y - sunY;
        if(Math.abs(dy) > R) continue;
        var gap = false;
        for(k = 0; k < SUN_GAPS.length; k++){ if(dy >= SUN_GAPS[k][0] && dy <= SUN_GAPS[k][1] + (1 - rise) * 6) gap = true; }
        if(gap) continue;
        var hw = Math.sqrt(R * R - dy * dy);
        var band = Math.max(0, Math.min(SUN.length - 1, Math.floor((dy + R) / (2 * R) * 12)));
        row(cx - hw, cx + hw, y, SUN[band]);
      }
      // water base
      for(y = HOR; y < H; y++) row(0, W - 1, y, waterRow[y]);
      // horizon glint dashes
      for(x = 0; x < W; x++){
        if((x + Math.floor(t * 2.2)) % 9 < 5) row(x, x, HOR, (x + Math.floor(t * 2.2)) % 9 < 2 ? '#ffd0a0' : '#ff7f86');
      }
      // shimmering sun reflection
      for(y = HOR + 1; y < H; y++){
        var r = y - (HOR + 1);
        if((r + Math.floor(t * 2.4)) % 4 === 0) continue;
        var w = Math.max(2, Math.round(17 * (1 - r / 27) * (0.72 + 0.28 * Math.sin(t * 2.1 + r * .9))));
        var sh = Math.round(Math.sin(t * 1.8 + r * .75) * (1.2 + r * .1));
        var col = r < 3 ? '#f4ffad' : r < 6 ? '#d8ff3e' : r < 10 ? '#ffd24f' : r < 14 ? '#ff9f62' : r < 18 ? '#ff746f' : '#ff5fb2';
        var xl = cx - w + sh, xr = cx + w + sh;
        row(xl, xr, y, col);
        var g1 = cx + Math.round(Math.sin(t * 1.7 + r * 1.15) * w * .55);
        var g2 = cx + Math.round(Math.sin(t * 1.15 + r * .6 + 2.1) * w * .5);
        row(g1, g1 + 1, y, waterRow[y]);
        row(g2, g2 + 2, y, waterRow[y]);
      }
      // side glints on the water
      for(i = 0; i < 6; i++){
        var gy = HOR + 3 + ((i * 4 + Math.floor(t * 1.1 + i)) % (H - HOR - 4));
        var gx = Math.floor(hash(i + 71) * (W - 14)) + 4;
        if(Math.abs(gx - cx) > 20) row(gx, gx + 2 + (i % 2), gy, i % 2 ? '#5fe3ff' : '#ff8ad0');
      }
      // ridges (drawn over the sun's lower edge)
      for(x = 0; x < W; x++){
        var bh = BACK[x];
        for(y = HOR - bh; y < HOR; y++) px(x, y, y === HOR - bh ? '#52237e' : '#1d0e40');
        var fh = FRONT[x];
        for(y = HOR - fh; y < HOR; y++) px(x, y, y === HOR - fh ? '#3a1a5c' : '#110a24');
      }
      // rising sparks
      for(i = 0; i < SPARKS.length; i++){
        var sp = SPARKS[i];
        var life = reduce ? ((sp.off + .3) % 1) : ((t * sp.sp + sp.off) % 1);
        var sy = Math.round(HOR + 2 - life * (HOR - 6));
        var sx = sp.x + Math.round(Math.sin(t * 1.2 + sp.ph) * sp.amp);
        ctx.globalAlpha = Math.round(Math.sin(Math.PI * life) * 8) / 10;
        ctx.fillStyle = sp.c; ctx.fillRect(sx, sy, 1, 1);
      }
      ctx.globalAlpha = 1;
    }

    var visible = false, raf = 0, lastDraw = 0, introStart = 0;
    function frame(now){
      raf = 0;
      if(!visible) return;
      if(!introStart) introStart = now;
      var el = now - introStart;
      var p = Math.min(1, el / 1100);
      var rise = 1 - Math.pow(1 - p, 3);
      if(!lastDraw || now - lastDraw >= 62){
        lastDraw = now;
        draw(el / 1000, rise);
      }
      raf = requestAnimationFrame(frame);
    }
    function start(){
      if(reduce){ draw(0, 1); return; }
      if(visible && !raf){ lastDraw = 0; raf = requestAnimationFrame(frame); }
    }
    function stop(){ if(raf){ cancelAnimationFrame(raf); raf = 0; } }
    if('IntersectionObserver' in window && slide){
      var io = new IntersectionObserver(function(entries){
        entries.forEach(function(e){
          visible = e.isIntersecting;
          if(visible) start(); else stop();
        });
      }, { threshold: 0.25 });
      io.observe(slide);
    } else { visible = true; start(); }
    if(mq.addEventListener) mq.addEventListener('change', function(e){ reduce = e.matches; stop(); if(reduce) draw(0, 1); else start(); });
    else if(mq.addListener) mq.addListener(function(e){ reduce = e.matches; stop(); if(reduce) draw(0, 1); else start(); });
    draw(0, reduce ? 1 : 0);
    });
  })();
