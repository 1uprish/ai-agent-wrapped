  // ---------- ending — pixel-art #1 podium crest (88×72, crisp, deterministic)
  (function(){
    var cv = document.getElementById('endingPodium'); if(!cv) return;
    var c = cv.getContext('2d'); if(!c) return;
    var W = 88, H = 72; cv.width = W; cv.height = H;
    c.clearRect(0, 0, W, H);
    function r(x, y, w, h, col){ c.fillStyle = col; c.fillRect(x, y, w, h); }
    function block(x, top, w, bottom, pal){
      var h = bottom - top;
      r(x, top, w, h, pal.body);
      r(x, top, w, 3, pal.cap);
      r(x, top, 2, h, pal.left);
      r(x + w - 3, top, 3, h, pal.right);
      r(x, bottom - 2, w, 2, pal.base);
      r(x + 2, top + 1, Math.max(2, w - 7), 1, pal.shine);
    }
    var VIO = {body:'#9d8cff',cap:'#d4cdff',left:'#b9afff',right:'#7b6be0',base:'#5d4ec2',shine:'#efeaff'};
    var LIME = {body:'#d8ff3e',cap:'#f5ffb0',left:'#e9ff86',right:'#b3de1e',base:'#8fb610',shine:'#ffffff'};
    var CYAN = {body:'#5fe3ff',cap:'#c4f7ff',left:'#8deeff',right:'#3cbfdf',base:'#238daf',shine:'#effdff'};
    block(4, 47, 25, 65, VIO);
    block(60, 53, 24, 65, CYAN);
    block(29, 35, 31, 65, LIME);
    r(9, 52, 2, 2, 'rgba(255,255,255,.42)');
    r(66, 58, 2, 2, 'rgba(255,255,255,.45)');
    // pixel numeral 1 on the center step (5x7 cells at 2x)
    var ONE = ['..XX.', '.XXX.', 'XXXX.', '..XX.', '..XX.', '..XX.', 'XXXXX'];
    for(var ry = 0; ry < ONE.length; ry++){
      for(var rx = 0; rx < ONE[ry].length; rx++){
        if(ONE[ry].charAt(rx) === 'X') r(39 + rx * 2, 41 + ry * 2, 2, 2, '#0a0c1b');
      }
    }
    // floating crown (11x8 cells at 2x)
    var CROWN = [
      'X....X....X',
      'X....X....X',
      'XX..XXX..XX',
      'XXXXXXXXXXX',
      'XXXXXXXXXXX',
      'XXaXXXXXbXX',
      'XXXXXXXXXXX',
      '.XXXXXXXXX.'
    ];
    var crownPal = {X:'#ffd24f', a:'#ff5fb2', b:'#5fe3ff'};
    var cX = 33, cY = 14;
    for(var cr = 0; cr < CROWN.length; cr++){
      var row = CROWN[cr];
      for(var cc = 0; cc < row.length; cc++){
        var ch = row.charAt(cc); if(ch === '.') continue;
        r(cX + cc * 2, cY + cr * 2, 2, 2, crownPal[ch] || '#ffd24f');
        if(cr <= 1 && ch === 'X' && (cc % 5 === 0 || cc % 5 === 1)) r(cX + cc * 2, cY + cr * 2, 2, 1, '#fff3a6');
      }
    }
    r(cX + 4, cY + 14, 14, 2, '#e8ad33');
    r(cX + 2, cY + 15, 2, 1, '#ffe89a');
    function star(x, y, col, big){
      r(x, y, 1, 1, col);
      r(x - 1, y, 1, 1, col); r(x + 1, y, 1, 1, col);
      r(x, y - 1, 1, 1, col); r(x, y + 1, 1, 1, col);
      if(big){ r(x - 2, y, 1, 1, col); r(x + 2, y, 1, 1, col); r(x, y - 2, 1, 1, col); r(x, y + 2, 1, 1, col); }
    }
    star(12, 14, '#f2f1ea', true);
    star(78, 12, '#ff5fb2', false);
    star(80, 34, '#5fe3ff', true);
    star(7, 35, '#d8ff3e', false);
    r(20, 9, 1, 1, 'rgba(157,140,255,.9)');
    r(67, 27, 1, 1, 'rgba(255,210,79,.95)');
    r(22, 57, 1, 1, 'rgba(242,241,234,.55)');
    r(71, 44, 1, 1, 'rgba(242,241,234,.5)');
    r(2, 67, 84, 1, 'rgba(157,140,255,.28)');
    r(8, 67, 5, 1, '#ff5fb2');
    r(36, 67, 4, 1, '#d8ff3e');
    r(58, 67, 4, 1, '#ffd24f');
    r(76, 67, 5, 1, '#5fe3ff');
  })();
