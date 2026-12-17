  // ---------- pixel hourglass for the Hours quiz
  (function(){
    var cv = document.getElementById('hourglass'); if(!cv) return;
    var ctx = cv.getContext('2d'), rows = ['WWWWWWW','W.....W','WAAAAAW','.WAAAW.','..WAW..','...W...','..W.W..','.W.A.W.','W.AAA.W','WA...AW','WWWWWWW'];
    var pal = {W:'#f2f1ea', A:'#d8ff3e'}, off = 2;
    rows.forEach(function(row, y){ for(var x=0;x<row.length;x++){ var ch = row[x]; if(ch === '.') continue; ctx.fillStyle = pal[ch]; ctx.fillRect(off + x, off + y, 1, 1); } });
  })();


