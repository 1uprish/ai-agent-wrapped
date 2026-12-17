  // ---------- static pixel starfield (drawn once, DPR capped, redraw on debounced resize)
  (function(){
    var cv = document.getElementById('bgStars'), ctx = cv.getContext('2d'), raf = 0;
    function draw(){
      var dpr = Math.min(window.devicePixelRatio || 1, 2), w = cv.width = Math.round(innerWidth * dpr), h = cv.height = Math.round(innerHeight * dpr);
      ctx.clearRect(0,0,w,h);
      var n = Math.floor(innerWidth * innerHeight / 5200);
      for(var i=0;i<n;i++){
        var s = (Math.random() < .82 ? 1 : 2) * dpr;
        ctx.globalAlpha = .25 + Math.random() * .65;
        ctx.fillStyle = Math.random() < .12 ? '#d8ff3e' : (Math.random() < .15 ? '#9d8cff' : '#f2f1ea');
        ctx.fillRect(Math.round(Math.random() * w), Math.round(Math.random() * h), Math.max(1, Math.round(s)), Math.max(1, Math.round(s)));
      }
      ctx.globalAlpha = 1;
    }
    draw();
    window.addEventListener('resize', function(){ if(raf) cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); });
  })();

