  // ---------- chapter field art + pixel vignette (low-res canvas, CSS blur, paused/static under reduced motion)
  (function(){
    var PAL = {
      lime: ['#d8ff3e', '#9d8cff', '#5fe3ff', '#ff8a5c', '#ffd24f', '#ff5fb2'],
      lilac: ['#a99bff', '#5fe3ff', '#ffd24f', '#ff6fb5', '#6bd6b4', '#8c7df0'],
      coral: ['#ff9788', '#ffd24f', '#9d8cff', '#5fe3ff', '#ff5fb2', '#ffb36a']
    };
    function rgba(hex, a){
      var m = /^#?([0-9a-f]{6})$/i.exec(String(hex));
      if(!m){ return hex; }
      var n = parseInt(m[1], 16);
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
    }
    function glow(c, x, y, r, col, a){
      var g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(col, a));
      g.addColorStop(.5, rgba(col, a * .42));
      g.addColorStop(1, rgba(col, 0));
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    function ring(c, x, y, rx, ry, w, col, a){
      c.strokeStyle = rgba(col, a); c.lineWidth = w;
      c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.stroke();
    }
    function paintField(canvas, kind, theme){
      var W = 140, H = 260, c = canvas.getContext('2d');
      if(!c) return;
      canvas.width = W; canvas.height = H;
      var pal = PAL[theme] || PAL.lime;
      c.clearRect(0, 0, W, H);
      if(kind === 'arcs'){
        for(var i = 0; i < 6; i++){
          ring(c, W * .5, -18, 40 + i * 22, 28 + i * 15, 8, pal[i % pal.length], .32);
          ring(c, W * .5, H + 14, 44 + i * 24, 26 + i * 16, 8, pal[(i + 2) % pal.length], .3);
        }
        glow(c, W * .12, H * .82, 72, pal[0], .34);
      } else if(kind === 'rings'){
        for(i = 0; i < 7; i++){
          ring(c, W + 12, 16, 36 + i * 20, 36 + i * 20, 9, pal[i % pal.length], .34);
          ring(c, -8, H - 12, 34 + i * 19, 34 + i * 19, 9, pal[(i + 3) % pal.length], .3);
        }
        glow(c, W * .85, H * .12, 80, pal[1], .3);
      } else if(kind === 'blobs'){
        glow(c, W * .14, H * .08, 74, pal[0], .42);
        glow(c, W * .88, H * .19, 62, pal[1], .34);
        glow(c, W * .2, H * .84, 78, pal[3], .36);
        glow(c, W * .86, H * .94, 72, pal[2], .38);
        glow(c, W * .52, H * .56, 80, pal[4], .08);
      } else if(kind === 'fan'){
        for(i = 0; i < 9; i++){
          var ang = -1.15 + i * .28;
          c.save(); c.translate(W * .5, -16); c.rotate(ang);
          c.fillStyle = rgba(pal[i % pal.length], .3);
          c.beginPath(); c.ellipse(0, 62, 11, 78, 0, 0, Math.PI * 2); c.fill();
          c.restore();
        }
        for(i = 0; i < 5; i++){
          c.save(); c.translate(W * .15, H + 18); c.rotate(-1.2 + i * .32);
          c.fillStyle = rgba(pal[(i + 2) % pal.length], .26);
          c.beginPath(); c.ellipse(0, -46, 11, 64, 0, 0, Math.PI * 2); c.fill();
          c.restore();
        }
        glow(c, W * .85, H * .82, 78, pal[2], .28);
      } else { // portal
        for(i = 0; i < 6; i++){
          var inset = i * 9;
          c.strokeStyle = rgba(pal[i % pal.length], .3); c.lineWidth = 9;
          c.beginPath();
          if(c.roundRect){ c.roundRect(18 + inset, 6 + inset * .6, W - 36 - inset * 2, 118 - inset * .8, 36); }
          else { c.rect(18 + inset, 6 + inset * .6, W - 36 - inset * 2, 118 - inset * .8); }
          c.stroke();
          c.strokeStyle = rgba(pal[(i + 2) % pal.length], .26);
          c.beginPath();
          if(c.roundRect){ c.roundRect(18 + inset, H - 122 - inset * .6, W - 36 - inset * 2, 118 - inset * .8, 36); }
          else { c.rect(18 + inset, H - 122 - inset * .6, W - 36 - inset * 2, 118 - inset * .8); }
          c.stroke();
        }
        glow(c, W * .86, H * .1, 66, pal[0], .34);
        glow(c, W * .14, H * .9, 66, pal[2], .32);
      }
    }
    Array.prototype.slice.call(document.querySelectorAll('.slide-field')).forEach(function(cv){
      var slide = cv.closest ? cv.closest('.slide') : null;
      if(!slide) return;
      var theme = slide.getAttribute('data-theme') || 'lime';
      paintField(cv, cv.getAttribute('data-kind') || 'arcs', theme);
    });

    // wide pixel-art horizon vignette (used in Time Machine's freed gap)
    function paintVignette(cv){
      var W = 96, H = 18, c = cv.getContext('2d');
      if(!c) return;
      cv.width = W; cv.height = H;
      var sky = ['#0b0722', '#150f3c', '#251450', '#3a1963', '#571f76', '#7b2883', '#a93586', '#d5497f', '#f56a6e', '#ff9364'];
      var water = ['#2a1150', '#1d0c3a', '#130827', '#0b0518', '#05060c'];
      function put(x, y, col){ if(x < 0 || x >= W || y < 0 || y >= H) return; c.fillStyle = col; c.fillRect(x, y, 1, 1); }
      var hor = 11, sunX = 67, sunR = 4, x, y;
      for(y = 0; y < hor; y++){
        var ci = Math.min(sky.length - 1, Math.floor(Math.pow(y / (hor - 1), 1.3) * sky.length));
        for(x = 0; x < W; x++) put(x, y, sky[ci]);
      }
      for(x = 3; x < W - 3; x += 11){ put(x, 1 + (x % 3), '#ffd0a0'); put(x + 5, 0, '#b5e4fb'); }
      for(y = hor; y < H; y++){
        var wi = Math.min(water.length - 1, Math.floor((y - hor) / (H - hor) * water.length));
        for(x = 0; x < W; x++) put(x, y, water[wi]);
      }
      for(y = Math.max(0, hor - sunR); y < hor; y++){
        for(x = sunX - sunR; x <= sunX + sunR; x++){
          var dx = x - sunX, dy = y - (hor - 1);
          if(dx * dx + dy * dy > sunR * sunR || y === hor - 2 || y === hor - 4) continue;
          put(x, y, ['#f4ffad', '#e2ff62', '#ffd24f', '#ff9f62'][Math.min(3, Math.floor((y - (hor - sunR)) / (sunR * 2) * 4))]);
        }
      }
      for(x = 0; x < W; x++){
        var bh = 2 + Math.round(2.2 * Math.abs(Math.sin(x * .21 + 1.3)));
        for(y = hor - bh; y < hor; y++) put(x, y, y === hor - bh ? '#4b2070' : '#1c0e3e');
        var fh = 1 + Math.round(1.2 * Math.abs(Math.sin(x * .47 + 3.1)));
        for(y = hor - fh; y < hor; y++) put(x, y, '#120a28');
      }
      for(y = hor; y < H - 1; y++){
        var rr = y - hor, w = Math.max(1, Math.round((sunR + 2) * (1 - rr / (H - hor))));
        for(x = sunX - w; x <= sunX + w; x++){ if((x + rr) % 3 === 0) continue; put(x, y, ['#ffd24f', '#d8ff3e', '#ff9f62', '#ff746f', '#ff5fb2'][Math.min(4, Math.floor(rr / (H - hor) * 5))]); }
      }
      put(10, hor, '#ffd0a0'); put(24, hor, '#ffd0a0'); put(88, hor, '#ffd0a0');
    }
    Array.prototype.slice.call(document.querySelectorAll('.tm-vignette')).forEach(paintVignette);
  })();
