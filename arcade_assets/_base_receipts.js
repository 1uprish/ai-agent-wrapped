  // ---------- receipts — pixel-art receipt printing out of the slot (plays once on view, static under reduced motion)
  (function(){
    var cv = document.getElementById('receiptArt'); if(!cv) return;
    var ctx = cv.getContext('2d'); if(!ctx) return;
    var W = 96, H = 32;
    cv.width = W; cv.height = H;

    function makeLayer(){
      var c = document.createElement('canvas');
      c.width = W; c.height = H;
      return { canvas: c, g: c.getContext('2d') };
    }

    function px(g, x, y, c){ if(x < 0 || x >= W || y < 0 || y >= H) return; g.fillStyle = c; g.fillRect(x, y, 1, 1); }
    function rect(g, x, y, w, h, c){ g.fillStyle = c; g.fillRect(x, y, w, h); }
    function disc(g, cx, cy, r, c){
      for(var y = -r; y <= r; y++) for(var x = -r; x <= r; x++) if(x * x + y * y <= r * r + 1) px(g, cx + x, cy + y, c);
    }

    // Paper geometry in canvas pixels.
    var px0 = 36, pw = 24, paperTop = 4, paperBottom = 29; // serrated edge ends at row 28

    // ===== static backdrop layer
    var bgL = makeLayer(), bg = bgL.g;

    // deep-navy backdrop with a soft warm/cool glow behind the paper
    var sky = ['#080c1a','#0a1020','#0d1428','#101a31','#131e38','#15233e','#172744'];
    for(var y = 0; y < H; y++){
      var band = Math.min(sky.length - 1, Math.floor(y / H * sky.length));
      rect(bg, 0, y, W, 1, sky[band]);
    }
    var g1 = bg.createRadialGradient(48, 14, 0, 48, 14, 28);
    g1.addColorStop(0, 'rgba(216,255,62,.17)'); g1.addColorStop(.6, 'rgba(216,255,62,.04)'); g1.addColorStop(1, 'rgba(216,255,62,0)');
    bg.fillStyle = g1; bg.fillRect(16, 0, 64, H);
    var g2 = bg.createRadialGradient(12, 23, 0, 12, 23, 22);
    g2.addColorStop(0, 'rgba(157,140,255,.22)'); g2.addColorStop(1, 'rgba(157,140,255,0)');
    bg.fillStyle = g2; bg.fillRect(0, 0, 40, H);
    var g3 = bg.createRadialGradient(84, 10, 0, 84, 10, 20);
    g3.addColorStop(0, 'rgba(255,95,178,.18)'); g3.addColorStop(1, 'rgba(255,95,178,0)');
    bg.fillStyle = g3; bg.fillRect(60, 0, 36, H);

    // sparse night stars
    var stars = [[7,5],[13,9],[20,4],[26,8],[74,5],[82,8],[89,4],[91,14],[6,19],[18,17],[78,25],[86,22]];
    stars.forEach(function(s, i){ px(bg, s[0], s[1], i % 3 === 0 ? '#5fe3ff' : (i % 3 === 1 ? '#ffd0a0' : '#d8ff3e')); });

    // floor / counter shadow
    rect(bg, 0, 29, W, 3, '#05070f');
    rect(bg, 0, 29, W, 1, '#1b2740');
    for(var fx = 4; fx < W; fx += 11) px(bg, fx, 30, '#232f4c');

    // printer slot at the top (LEDs animate separately)
    rect(bg, 30, 0, 37, 1, '#05060c');
    rect(bg, 28, 1, 41, 3, '#162038');
    rect(bg, 30, 1, 37, 1, '#263454');
    rect(bg, 33, 3, 31, 1, '#05060c');
    px(bg, 65, 2, '#8fb01f');
    px(bg, 31, 2, '#ff5fb2'); px(bg, 32, 2, '#b83b7e');

    // floating pixel tokens around the tape
    // lime token (left)
    disc(bg, 17, 14, 4, '#0f1729');
    disc(bg, 17, 14, 3, '#d8ff3e');
    disc(bg, 17, 14, 2, '#b4da22');
    px(bg, 16, 13, '#f4ffb0'); px(bg, 17, 12, '#f4ffb0'); px(bg, 15, 14, '#f4ffb0');
    px(bg, 17, 14, '#6f8a10'); px(bg, 17, 15, '#6f8a10'); px(bg, 18, 14, '#6f8a10'); px(bg, 17, 13, '#6f8a10');
    px(bg, 13, 10, '#d8ff3e');
    // cyan token (upper right)
    disc(bg, 77, 12, 3, '#0f1729');
    disc(bg, 77, 12, 2, '#5fe3ff');
    px(bg, 77, 12, '#e4fbff'); px(bg, 76, 11, '#e4fbff');
    px(bg, 83, 9, '#5fe3ff');
    // coral token (lower right)
    disc(bg, 80, 23, 3, '#0f1729');
    disc(bg, 80, 23, 2, '#ff8a5c');
    px(bg, 79, 22, '#ffd8c2'); px(bg, 80, 24, '#c85f38');
    // lilac diamond (lower left)
    [[24,24],[23,25],[24,25],[25,25],[24,26]].forEach(function(p){ px(bg, p[0], p[1], p[0] === 24 && p[1] === 25 ? '#e3dcff' : '#9d8cff'); });
    px(bg, 22, 22, '#9d8cff'); px(bg, 26, 23, '#9d8cff');

    // ===== receipt paper layer (transparent outside the tape)
    var paperL = makeLayer(), pg = paperL.g;

    // receipt paper (slightly curved, serrated bottom)
    var py0 = paperTop, py1 = 27;
    rect(pg, px0 + 2, py0 + 1, pw, py1 - py0 - 1, 'rgba(0,0,0,.34)');
    rect(pg, px0, py0, pw, py1 - py0, '#f2f1ea');
    rect(pg, px0, py0, 2, py1 - py0, '#d5d3c6');
    rect(pg, px0 + pw - 2, py0, 1, py1 - py0, '#b9b7ab');
    // serrated tear edge
    for(var tx = 0; tx < pw; tx += 2){
      px(pg, px0 + tx, py1, '#f2f1ea');
      if(tx % 4 === 0) px(pg, px0 + tx + 1, py1, '#f2f1ea');
      px(pg, px0 + tx + 1, py1 + 1, '#c8c6ba');
    }
    // paper header: tiny lime burst mark + heading rule
    px(pg, 45, 6, '#b6d92c'); px(pg, 47, 5, '#b6d92c'); px(pg, 49, 6, '#b6d92c'); px(pg, 47, 7, '#b6d92c'); px(pg, 47, 6, '#e6ff74');
    rect(pg, 42, 9, 12, 1, '#2a2d3c');
    rect(pg, 44, 10, 8, 1, '#8f909a');
    // rows of receipt items
    var rows = [
      [39, 8, 43, 4], [39, 8, 48, 3], [39, 8, 51, 2],
      [39, 9, 44, 3]
    ];
    var ry = 12;
    rows.forEach(function(r){
      rect(pg, r[0], ry, r[1], 1, '#4a4d5c');
      rect(pg, r[2], ry, r[3], 1, r === rows[2] ? '#ff8a5c' : '#787a86');
      ry += 2;
    });
    // dotted divider
    for(var dx = 38; dx < 58; dx += 2) px(pg, dx, 20, '#a7a8b2');
    // total line: bold dark + lime highlight
    rect(pg, 39, 22, 10, 2, '#171a26');
    rect(pg, 51, 22, 6, 2, '#b6d92c');
    rect(pg, 51, 22, 6, 1, '#d8ff3e');
    // barcode
    var bars = [2,1,3,1,2,2,1,3,1,2,3,1];
    var bx = 39;
    for(var bi = 0; bi < bars.length; bi++){
      if(bi % 2 === 0) rect(pg, bx, 24, bars[bi], 2, '#202331');
      bx += bars[bi];
      if(bx >= 57) break;
    }

    // ===== shared vignette overlay
    var ovL = makeLayer(), ov = ovL.g;
    var vg = ov.createLinearGradient(0, 0, 0, H);
    vg.addColorStop(0, 'rgba(5,6,12,.28)'); vg.addColorStop(.18, 'rgba(5,6,12,0)'); vg.addColorStop(.82, 'rgba(5,6,12,0)'); vg.addColorStop(1, 'rgba(5,6,12,.42)');
    ov.fillStyle = vg; ov.fillRect(0, 0, W, H);

    // twinkles animate subtly after the paper lands
    var twinkles = [[23,8,'#f2f1ea'], [71,16,'#ffd0a0'], [85,16,'#ff9ad2'], [9,9,'#f2f1ea']];

    // full static composite for share-card mirrors (independent of whether slide 09 was viewed)
    var full = document.createElement('canvas'); full.width = W; full.height = H;
    var fg = full.getContext('2d');
    fg.drawImage(bgL.canvas, 0, 0);
    twinkles.forEach(function(tw){ px(fg, tw[0], tw[1], tw[2]); });
    px(fg, 64, 2, '#d8ff3e');
    fg.drawImage(paperL.canvas, 0, 0);
    fg.drawImage(ovL.canvas, 0, 0);
    cv._full = full;

    function draw(t, progress){
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(bgL.canvas, 0, 0);
      // soft twinkles + printer LED
      for(var i = 0; i < twinkles.length; i++){
        var tw = twinkles[i];
        var a = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * (1.4 + i * 0.25) + i * 1.7));
        ctx.globalAlpha = a; px(ctx, tw[0], tw[1], tw[2]);
      }
      ctx.globalAlpha = 1;
      px(ctx, 64, 2, Math.sin(t * 3.2) > -0.2 ? '#d8ff3e' : '#8fb01f');
      // paper feeds out from the slot, top to bottom, with content clipped to the printed portion
      var paperH = paperBottom - paperTop;
      var rows = Math.max(0, Math.min(paperH, Math.ceil(progress * paperH)));
      if(rows > 0){
        ctx.drawImage(paperL.canvas, 0, paperTop, W, rows, 0, paperTop, W, rows);
      }
      ctx.drawImage(ovL.canvas, 0, 0);
    }

    var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : {matches:false};
    var reduce = !!mq.matches;
    var slide = document.getElementById('slide-receipts');
    var visible = false, raf = 0, lastDraw = 0, printStart = 0;

    function frame(now){
      raf = 0;
      if(!visible) return;
      if(!printStart) printStart = now;
      var p = Math.min(1, (now - printStart) / 950);
      if(!lastDraw || now - lastDraw >= 50){
        lastDraw = now;
        draw(now / 1000, p);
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
          if(visible) start();
          else { printStart = 0; stop(); }
        });
      }, { threshold: 0.25 });
      io.observe(slide);
    } else { visible = true; start(); }

    if(mq.addEventListener) mq.addEventListener('change', function(e){ reduce = e.matches; stop(); if(reduce) draw(0, 1); else start(); });
    else if(mq.addListener) mq.addListener(function(e){ reduce = e.matches; stop(); if(reduce) draw(0, 1); else start(); });

    draw(0, reduce ? 1 : 0);
  })();
