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
      var W = 96, H = 24, c = cv.getContext('2d');
      if(!c) return;
      cv.width = W; cv.height = H;
      var sky = ['#0b0722', '#130d36', '#1f1048', '#30145b', '#451a6c', '#60207d', '#822a86', '#aa3786', '#d24b7f', '#f4676e', '#ff8e63'];
      var water = ['#3a1663', '#2a1050', '#1d0c3c', '#13082a', '#0b051a', '#05060c'];
      function put(x, y, col){ if(x < 0 || x >= W || y < 0 || y >= H) return; c.fillStyle = col; c.fillRect(x, y, 1, 1); }
      var hor = 15, sunX = 66, sunR = 5, x, y;
      for(y = 0; y < hor; y++){
        var ci = Math.min(sky.length - 1, Math.floor(Math.pow(y / (hor - 1), 1.25) * sky.length));
        for(x = 0; x < W; x++) put(x, y, sky[ci]);
      }
      // stars + tiny birds
      for(x = 3; x < W - 3; x += 9){ put(x, 1 + (x % 4), '#ffd0a0'); if(x % 2 === 0) put(x + 4, 2 + (x % 3), '#b5e4fb'); }
      for(x = 0; x < 12; x += 7){ put(8 + x, 5, '#f2d7c0'); put(7 + x, 4, '#f2d7c0'); put(9 + x, 4, '#f2d7c0'); }
      // water
      for(y = hor; y < H; y++){
        var wi = Math.min(water.length - 1, Math.floor((y - hor) / (H - hor) * water.length));
        for(x = 0; x < W; x++) put(x, y, water[wi]);
      }
      // pixel sun with two gap rows
      for(y = Math.max(0, hor - sunR - 2); y < hor; y++){
        for(x = sunX - sunR - 2; x <= sunX + sunR + 2; x++){
          var dx = x - sunX, dy = y - (hor - 2);
          if(dx * dx + dy * dy <= (sunR + 2) * (sunR + 2) && dx * dx + dy * dy > sunR * sunR){
            if((x + y) % 2 === 0) put(x, y, 'rgba(255,170,110,.16)');
          }
        }
      }
      for(y = Math.max(0, hor - sunR); y < hor; y++){
        for(x = sunX - sunR; x <= sunX + sunR; x++){
          var dx2 = x - sunX, dy2 = y - (hor - 1);
          if(dx2 * dx2 + dy2 * dy2 > sunR * sunR || y === hor - 2 || y === hor - 4) continue;
          put(x, y, ['#f4ffad', '#e2ff62', '#ffd24f', '#ff9f62', '#ff746f'][Math.min(4, Math.floor((y - (hor - sunR)) / (sunR * 2) * 5))]);
        }
      }
      // rolling mountain ridges
      for(x = 0; x < W; x++){
        var bh = 3 + Math.round(2.6 * Math.abs(Math.sin(x * .21 + 1.3)) + 1.2 * Math.abs(Math.sin(x * .61 + .4)));
        for(y = hor - bh; y < hor; y++) put(x, y, y === hor - bh ? '#4b2070' : '#1c0e3e');
        var fh = 1 + Math.round(1.8 * Math.abs(Math.sin(x * .47 + 3.1)));
        for(y = hor - fh; y < hor; y++) put(x, y, y === hor - fh ? '#2e1650' : '#120a28');
      }
      // horizon glints + shimmering reflection
      for(x = 0; x < W; x += 6) put(x, hor, '#ffd0a0');
      for(y = hor; y < H - 1; y++){
        var rr = y - hor, w = Math.max(1, Math.round((sunR + 2) * (1 - rr / (H - hor)) * (.8 + .2 * Math.sin(rr * 1.4))));
        for(x = sunX - w; x <= sunX + w; x++){
          if((x + rr * 2) % 4 === 0) continue;
          put(x, y, ['#ffd24f', '#e2ff62', '#ffb068', '#ff7a72', '#ff5fb2', '#9d8cff'][Math.min(5, Math.floor(rr / (H - hor) * 6))]);
        }
      }
      for(x = 6; x < 42; x += 11) put(x, hor + 3 + (x % 4), x % 2 ? '#5fe3ff' : '#ff9ad2');
    }
    Array.prototype.slice.call(document.querySelectorAll('.tm-vignette')).forEach(paintVignette);
  })();
