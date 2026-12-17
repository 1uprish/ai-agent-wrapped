  // ---------- 09 iceberg scene (two pixel canvases, drawn once: sky+tip above, submerged mass below)
  (function(){
    var topCv = document.getElementById('iceTop'), massCv = document.getElementById('iceMass');
    if(!topCv || !massCv) return;
    var W = 96, H1 = 38, H2 = 80, WL = 36, PEAKX = 48;
    function hash(x, y){ var v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); }
    function px(ctx, x, y, c){ ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); }

    // ===== above water: night sky + bright fresh tip
    var tctx = topCv.getContext('2d');
    var SKY = ['#03060d','#050a14','#07101d','#0a1728','#0d2035','#102a42'];
    for(var y = 0; y < H1; y++){
      tctx.fillStyle = SKY[Math.min(SKY.length - 1, Math.floor((y / WL) * SKY.length))];
      tctx.fillRect(0, y, W, 1);
    }
    for(var i = 0; i < 74; i++){
      var sx = Math.floor(hash(i, 1) * W), sy = Math.floor(hash(i, 2) * (WL - 8));
      if(hash(i, 3) < .32) continue;
      tctx.fillStyle = i % 13 === 0 ? '#5fe3ff' : (i % 19 === 0 ? '#d8ff3e' : '#f2f1ea');
      tctx.globalAlpha = .22 + hash(i, 4) * .55;
      if(hash(i, 5) > .9) tctx.fillRect(sx, sy, 2, 1); else tctx.fillRect(sx, sy, 1, 1);
    }
    tctx.globalAlpha = 1;
    var tipSpans = [];
    for(var ty = 5; ty <= WL; ty++){
      var t = (ty - 5) / (WL - 5);
      var hw = Math.pow(t, .94) * 12.6 + Math.sin(ty * 1.8) * .55;
      if(ty === 11 || ty === 12) hw -= 1.5;            // notch
      if(ty >= 26 && ty <= 29) hw += 1.6;              // shoulder
      var left = Math.round(PEAKX - 0.6 - hw), right = Math.round(PEAKX + 0.4 + hw);
      if(ty > 22) right += 1;
      tipSpans[ty] = [left, right];
      for(var tx = left; tx <= right; tx++){
        var rel = (tx - PEAKX) / Math.max(1, hw), c;
        if(ty <= 7) c = '#d8ff3e';                     // lime peak cap = fresh
        else if(rel < -0.12) c = '#f6f3e6';
        else if(rel < 0.38) c = '#d9eef7';
        else c = '#a7d5ea';
        if(ty > 7){
          if(rel < -0.12 && ((tx + ty * 2) % 11 === 0)) c = '#ffffff';
          if(rel > 0.38 && ((tx - ty * 2) % 7 === 0)) c = '#86bfdc';
          if(tx === left) c = rel < 0 ? '#e4f0f4' : '#c4e2ee';
          if(tx === right) c = '#6aa9cb';
        }
        px(tctx, tx, ty, c);
      }
    }
    // waterline: dashed cyan
    for(var wx = 0; wx < W; wx++){
      var on = ((wx + Math.floor(wx / 7)) % 7) < 4;
      if(on) px(tctx, wx, WL, wx % 3 === 0 ? '#9cefff' : '#5fe3ff');
      else if(hash(wx, 9) > .62) px(tctx, wx, WL - 1, 'rgba(95,227,255,.42)');
      if(hash(wx, 4) > .5) px(tctx, wx, 37, 'rgba(95,227,255,.24)');
    }
    var wlSpan = tipSpans[WL] || [35, 61];
    px(tctx, wlSpan[0] - 1, WL, '#d8ff3e');
    px(tctx, wlSpan[1] + 1, WL, '#5fe3ff');

    // ===== below water: deep sea + huge cached mass
    var mctx = massCv.getContext('2d');
    [[0,8,'#0c1e34'],[8,17,'#091729'],[18,29,'#071120'],[30,45,'#050e1a'],[46,62,'#040a13'],[63,79,'#03070e']].forEach(function(b){
      mctx.fillStyle = b[2]; mctx.fillRect(0, b[0], W, b[1] - b[0] + 1);
    });
    for(var p = 0; p < 26; p++){
      var ppx = Math.floor(hash(p, 21) * W), ppr = Math.floor(hash(p, 22) * (H2 - 4)) + 2;
      mctx.fillStyle = p % 5 === 0 ? 'rgba(95,227,255,.5)' : 'rgba(242,241,234,.2)';
      mctx.fillRect(ppx, ppr, 1, 1);
    }
    var ICE = ['#c9edf8','#a5dcef','#7ec6e2','#5baccf','#428dba','#3377a4','#28608c','#1f4d76','#173b5d'];
    var maxR = 73;
    function halfW(r){
      if(r <= 10) return 17 + Math.pow(r / 10, .7) * 14;
      if(r <= 22) return 31 + Math.sin(((r - 10) / 12) * Math.PI) * 4;
      var k = 1 - (r - 22) / (maxR - 22 + 4);
      return Math.max(0.8, 31 * Math.pow(Math.max(0, k), .72) + 1);
    }
    for(var r = 0; r < H2 && r <= maxR; r++){
      var bw = halfW(r);
      var jagL = Math.sin(r * .55 + 1.2) * 1.5 + (hash(r, 31) > .76 ? 2 : 0) - (hash(r, 33) > .8 ? 2 : 0);
      var jagR = Math.sin(r * .47 + 2.4) * 1.4 + (hash(r, 35) > .74 ? 2 : 0) - (hash(r, 37) > .82 ? 2 : 0);
      var lx = Math.max(1, Math.round(48 - bw * 1.03 + jagL));
      var rx = Math.min(W - 2, Math.round(48 + bw * .95 + jagR));
      if(rx < lx) continue;
      var depth = Math.pow(r / 72, .62);
      for(var x = lx; x <= rx; x++){
        var d0 = Math.min(8, Math.floor(depth * 8.3));
        var f = Math.sin((x - 48) * .31 + r * .21) + .7 * Math.sin((x - 48) * .13 - r * .33 + 1.3);
        var d = d0 + (f > .8 ? 1 : (f < -.8 ? -1 : 0));
        if(x < 48 - bw * .25) d -= 1;          // lit left face
        else if(x > 48 + bw * .35) d += 1;     // shaded right face
        d = Math.max(0, Math.min(8, d));
        var c = ICE[d];
        if(r === 0) c = x < 52 ? '#d9f2fb' : '#8ed0e9';
        if(x === lx) c = ICE[Math.max(0, d0 - 2)];
        if(x === rx) c = ICE[Math.min(8, d0 + 2)];
        if(r < 46 && hash(x * 3 + 1, r * 5 + 2) > .972) c = ICE[Math.max(0, d - 2)];
        if(r > 4 && hash(x * 7 + 3, r * 11 + 5) < .03) c = '#0f2c49';
        px(mctx, x, r, c);
      }
    }
    [[10,20],[85,26],[14,46],[83,50],[24,64],[72,67],[7,9],[90,12]].forEach(function(b){
      mctx.fillStyle = 'rgba(140,233,255,.5)'; mctx.fillRect(b[0], b[1], 1, 1);
    });
  })();

