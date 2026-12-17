  // ---------- living pixel starfield: pure-black sky, drifting stars, vibrant constellation knots (30fps, pauses off-screen, static under reduced motion)
  (function(){
    var cv = document.getElementById('bgStars'); if(!cv) return;
    var ctx = cv.getContext('2d'); if(!ctx) return;
    var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : {matches:false};
    var reduce = !!mq.matches;
    var raf = 0, last = 0, t0 = 0, W = 0, H = 0, dpr = 1, stars = [], constellations = [], shooters = [];
    var ACCENTS = ['#d8ff3e', '#5fe3ff', '#9d8cff', '#ff5fb2'];
    var SHAPES = [
      { color: '#5fe3ff', pts: [[0.02, 0.42], [0.2, 0.12], [0.43, 0.22], [0.56, 0.56], [0.78, 0.62], [0.92, 0.3], [1.0, 0.66]] },
      { color: '#d8ff3e', pts: [[0.02, 0.5], [0.2, 0.1], [0.42, 0.42], [0.63, 0.04], [0.82, 0.4], [0.98, 0.18]] },
      { color: '#9d8cff', pts: [[0.5, 0.04], [0.42, 0.3], [0.58, 0.3], [0.33, 0.56], [0.67, 0.56], [0.04, 0.78], [0.94, 0.74]] },
      { color: '#ff5fb2', pts: [[0.5, 0.02], [0.19, 0.4], [0.84, 0.38], [0.5, 0.78], [0.27, 0.98], [0.75, 0.94]] }
    ];
    function rnd(a, b){ return a + Math.random() * (b - a); }
    function wrap(v, max){ v %= max; return v < 0 ? v + max : v; }
    function shuffle(a){ for(var i = a.length - 1; i > 0; i--){ var j = Math.floor(Math.random() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
    function build(){
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      W = cv.width = Math.round(innerWidth * dpr);
      H = cv.height = Math.round(innerHeight * dpr);
      var count = Math.max(70, Math.min(240, Math.floor(innerWidth * innerHeight / 4300)));
      stars = [];
      for(var i = 0; i < count; i++){
        var big = Math.random() < .16, accent = Math.random() < .18;
        var sp = rnd(9, 34) * (big ? .55 : 1);
        var ang = Math.random() * 6.283;
        stars.push({
          x: Math.random() * W, y: Math.random() * H,
          vx: Math.cos(ang) * sp * dpr * .45, vy: Math.sin(ang) * sp * dpr * .45,
          size: (big ? 2 : (Math.random() < .3 ? 2 : 1)) * dpr,
          color: accent ? ACCENTS[Math.floor(Math.random() * ACCENTS.length)] : '#f2f1ea',
          base: rnd(.28, .92), tw: rnd(.7, 2.1), ph: Math.random() * 6.283,
          sway: rnd(5, 16) * dpr, depth: rnd(.5, 1.15)
        });
      }
      constellations = [];
      var slots = shuffle([0, 1, 2]).slice(0, innerWidth < 720 ? 2 : 3);
      slots.forEach(function(si){
        var sh = SHAPES[si];
        var span = (innerWidth < 720 ? rnd(108, 164) : rnd(160, 250)) * dpr;
        constellations.push({
          pts: sh.pts, color: sh.color, span: span,
          x: rnd(.08, .92) * W, y: rnd(.12, .88) * H,
          vx: (Math.random() < .5 ? -1 : 1) * rnd(5, 11) * dpr * .42,
          vy: (Math.random() < .5 ? -1 : 1) * rnd(3, 8) * dpr * .42,
          rot: rnd(0, 6.283), vr: rnd(-.035, .035) * (Math.random() < .5 ? -1 : 1),
          alpha: rnd(.62, .86), pulse: rnd(0, 6.283)
        });
      });
      shooters = [{ period: 7.3, phase: .8, seed: 2 }, { period: 11.1, phase: 4.4, seed: 9 }];
    }
    function draw(t){
      ctx.clearRect(0, 0, W, H);
      var i, k;
      // flying stars: each drifts on its own vector with a gentle sinusoidal sway and twinkle
      for(i = 0; i < stars.length; i++){
        var s = stars[i];
        var sx = wrap(s.x + s.vx * t + Math.sin(t * .21 + s.ph) * s.sway, W);
        var sy = wrap(s.y + s.vy * t + Math.cos(t * .17 + s.ph * 1.4) * s.sway * .62, H);
        var tw = reduce ? .9 : (.6 + .4 * Math.sin(t * s.tw + s.ph));
        ctx.globalAlpha = Math.max(.06, Math.min(1, s.base * tw));
        ctx.fillStyle = s.color;
        var sz = Math.max(1, Math.round(s.size));
        ctx.fillRect(Math.round(sx), Math.round(sy), sz, sz);
        if(s.size >= 2 * dpr && s.base > .55){
          ctx.globalAlpha *= .42;
          var arm = Math.max(1, Math.round(s.size));
          ctx.fillRect(Math.round(sx) - arm, Math.round(sy + sz / 2), arm, Math.max(1, Math.round(dpr)));
          ctx.fillRect(Math.round(sx + sz / 2), Math.round(sy) - arm, Math.max(1, Math.round(dpr)), arm);
        }
      }
      // constellations: colored asterisms drifting + slowly rotating, with glowing pixel vertices
      for(k = 0; k < constellations.length; k++){
        var c = constellations[k];
        var cx = wrap(c.x + c.vx * t, W), cy = wrap(c.y + c.vy * t, H);
        var rot = c.rot + c.vr * t, co = Math.cos(rot), si = Math.sin(rot);
        var pts = [];
        for(i = 0; i < c.pts.length; i++){
          var px = (c.pts[i][0] - .5) * c.span, py = (c.pts[i][1] - .5) * c.span;
          pts.push([cx + px * co - py * si, cy + px * si + py * co]);
        }
        var pulse = reduce ? 1 : (.74 + .26 * Math.sin(t * 1.1 + c.pulse));
        var lw = Math.max(1, Math.round(dpr * 1.25));
        ctx.strokeStyle = c.color; ctx.lineCap = 'round';
        // soft under-stroke + crisp core line
        ctx.globalAlpha = c.alpha * pulse * .22; ctx.lineWidth = lw * 4;
        ctx.beginPath(); for(i = 0; i < pts.length - 1; i++){ ctx.moveTo(pts[i][0], pts[i][1]); ctx.lineTo(pts[i+1][0], pts[i+1][1]); } ctx.stroke();
        ctx.globalAlpha = c.alpha * pulse * .9; ctx.lineWidth = lw;
        ctx.beginPath(); for(i = 0; i < pts.length - 1; i++){ ctx.moveTo(Math.round(pts[i][0]) + .5, Math.round(pts[i][1]) + .5); ctx.lineTo(Math.round(pts[i+1][0]) + .5, Math.round(pts[i+1][1]) + .5); } ctx.stroke();
        for(i = 0; i < pts.length; i++){
          var vx = Math.round(pts[i][0]), vy = Math.round(pts[i][1]);
          var flare = (reduce ? 1 : (.85 + .15 * Math.sin(t * 1.8 + c.pulse + i))) * dpr;
          ctx.globalAlpha = c.alpha * .25 * pulse; ctx.fillStyle = c.color; ctx.fillRect(vx - Math.round(4 * dpr), vy - Math.round(4 * dpr), Math.round(8 * dpr), Math.round(8 * dpr));
          ctx.globalAlpha = .98; ctx.fillStyle = '#ffffff'; ctx.fillRect(vx - Math.round(dpr), vy - Math.round(dpr), Math.max(2, Math.round(2 * dpr)), Math.max(2, Math.round(2 * dpr)));
          ctx.globalAlpha = .95; ctx.fillStyle = c.color;
          var arm = Math.max(2, Math.round(3 * dpr * flare)), th = Math.max(1, Math.round(dpr));
          ctx.fillRect(vx - Math.round(dpr * .5), vy - arm, th, Math.round(2 * dpr)); ctx.fillRect(vx - Math.round(dpr * .5), vy + arm - Math.round(2 * dpr), th, Math.round(2 * dpr));
          ctx.fillRect(vx - arm, vy - Math.round(dpr * .5), Math.round(2 * dpr), th); ctx.fillRect(vx + arm - Math.round(2 * dpr), vy - Math.round(dpr * .5), Math.round(2 * dpr), th);
        }
      }
      // occasional shooting star streaking across the sky
      if(!reduce){
        for(k = 0; k < shooters.length; k++){
          var sh = shooters[k], cyc = (t + sh.phase) % sh.period;
          if(cyc < 1.15){
            var p = cyc / 1.15, x0 = W * (.16 + (sh.seed * .13) % .6), y0 = H * (.12 + (sh.seed * .19) % .35);
            var dx = x0 + W * .22 * p, dy = y0 + H * .16 * p;
            var fade = Math.sin(Math.PI * p);
            ctx.globalAlpha = .75 * fade; ctx.fillStyle = '#f7f6ff';
            for(i = 0; i < 8; i++) ctx.fillRect(Math.round(dx - i * 7 * dpr), Math.round(dy - i * 4.6 * dpr), Math.max(1, Math.round((2 - i * .2) * dpr)), Math.max(1, Math.round(dpr)));
            ctx.globalAlpha = .95 * fade; ctx.fillStyle = '#d8ff3e';
            ctx.fillRect(Math.round(dx), Math.round(dy), Math.max(2, Math.round(2 * dpr)), Math.max(2, Math.round(2 * dpr)));
          }
        }
      }
      ctx.globalAlpha = 1;
    }
    function frame(now){
      raf = 0; if(document.hidden || reduce) return;
      if(!t0) t0 = now;
      if(now - last >= 32){ last = now; draw((now - t0) / 1000); }
      raf = requestAnimationFrame(frame);
    }
    function start(){ if(reduce || document.hidden){ draw(0); return; } if(!raf) raf = requestAnimationFrame(frame); }
    function stop(){ if(raf){ cancelAnimationFrame(raf); raf = 0; } }
    build(); draw(0);
    window.addEventListener('resize', function(){ stop(); build(); draw(0); if(!document.hidden) start(); });
    document.addEventListener('visibilitychange', function(){ if(document.hidden) stop(); else start(); });
    if(mq.addEventListener) mq.addEventListener('change', function(e){ reduce = !!e.matches; stop(); draw(0); if(!reduce) start(); });
    else if(mq.addListener) mq.addListener(function(e){ reduce = !!e.matches; stop(); draw(0); if(!reduce) start(); });
    start();
  })();
