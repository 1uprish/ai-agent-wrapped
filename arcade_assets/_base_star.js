  // ---------- quiet pixel starfield: pure-black sky, crisp white dots slowly drifting (30fps, pauses off-screen, static under reduced motion)
  (function(){
    var cv = document.getElementById('bgStars'); if(!cv) return;
    var ctx = cv.getContext('2d'); if(!ctx) return;
    var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : {matches:false};
    var reduce = !!mq.matches, raf = 0, last = 0, t0 = 0, W = 0, H = 0, dpr = 1, stars = [];
    function rnd(a, b){ return a + Math.random() * (b - a); }
    function wrap(v, max){ v %= max; return v < 0 ? v + max : v; }
    function build(){
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      W = cv.width = Math.round(innerWidth * dpr);
      H = cv.height = Math.round(innerHeight * dpr);
      ctx.imageSmoothingEnabled = false;
      var count = Math.max(64, Math.min(230, Math.floor(innerWidth * innerHeight / 4600)));
      stars = [];
      for(var i = 0; i < count; i++){
        var big = Math.random() < .1;
        var sp = rnd(7, 26) * (big ? .55 : 1);
        var ang = Math.random() * 6.283;
        stars.push({
          x: Math.random() * W, y: Math.random() * H,
          vx: Math.cos(ang) * sp * dpr * .45, vy: Math.sin(ang) * sp * dpr * .45,
          size: Math.max(1, Math.round((big ? 2 : 1) * dpr)),
          alpha: rnd(.28, .82), tw: rnd(.5, 1.4), ph: Math.random() * 6.283
        });
      }
    }
    function draw(t){
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#ffffff';
      for(var i = 0; i < stars.length; i++){
        var s = stars[i];
        var x = Math.round(wrap(s.x + s.vx * t, W)), y = Math.round(wrap(s.y + s.vy * t, H));
        var tw = reduce ? 1 : (.78 + .22 * Math.sin(t * s.tw + s.ph));
        ctx.globalAlpha = s.alpha * tw;
        ctx.fillRect(x, y, s.size, s.size);
      }
      ctx.globalAlpha = 1;
    }
    function frame(now){
      raf = 0; if(document.hidden || reduce) return;
      if(!t0) t0 = now;
      if(now - last >= 33){ last = now; draw((now - t0) / 1000); }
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
