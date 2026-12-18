  // ---------- generic card behaviours (driven by WRAPPED + EXTRA) ----------
  var TOT = WRAPPED.totals, LB = WRAPPED.leaderboards, META = WRAPPED.meta;
  var TOOLS = Object.keys(TOT.by_tool).sort(function(a,b){ return TOT.by_tool[b].tokens - TOT.by_tool[a].tokens; });
  var TOOL_LABELS = TOOLS.map(function(t){ return TOT.by_tool[t].label; });
  function byId(id){ return document.getElementById(id); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function fmtT(n){
    n = Number(n) || 0;
    if(n >= 1e12) return (n / 1e12).toFixed(2) + 'T';
    if(n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
    if(n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
    if(n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
    return String(Math.round(n));
  }
  function fmtInt(n){ return Math.round(Number(n) || 0).toLocaleString('en-US'); }
  function fmtPct(v){ var r = Math.round((Number(v) || 0) * 10) / 10; return (Math.abs(r - Math.round(r)) < 0.05 ? String(Math.round(r)) : r.toFixed(1)) + '%'; }
  function listNames(arr){ if(!arr.length) return ''; if(arr.length === 1) return arr[0]; if(arr.length === 2) return arr[0] + ' and ' + arr[1]; return arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1]; }

  // ---------- 01 odometer — counts up from zero, with a live per-tool split
  (function(){
    var card = byId('odoCard'); if(!card) return;
    var num = byId('odoNum'), hint = byId('odoHint'), fill = byId('odoFill'), shine = byId('odoShine');
    var toolEls = Array.prototype.slice.call(card.querySelectorAll('.od-tok'));
    var TARGET = TOT.tokens, DUR = reduce ? 0 : 2600;
    var raf = 0, t0 = 0, counting = false, tickStep = 0;
    function fmtN(n){ return Math.floor(n).toLocaleString('en-US'); }
    function fmtTool(el, v){
      var dec = parseInt(el.dataset.dec, 10), div = parseFloat(el.dataset.div), unit = el.dataset.unit;
      el.textContent = (v / div).toFixed(dec) + unit;
    }
    function setToolVals(progress){ toolEls.forEach(function(el){ fmtTool(el, parseFloat(el.dataset.total) * progress); }); }
    function fitNum(){
      if(!num) return;
      var len = String(num.textContent || '').length;
      num.style.fontSize = len > 18 ? 'clamp(1rem,4.6cqw,1.35rem)' : (len > 15 ? 'clamp(1.25rem,5.8cqw,1.65rem)' : (len > 13 ? 'clamp(1.6rem,7.8cqw,2.2rem)' : ''));
    }
    function ariaStart(){
      card.setAttribute('aria-label', 'Token counter counting up from zero to ' + fmtN(TARGET) + ' tokens. Activate to skip to the total.');
    }
    function ariaDone(again){
      card.setAttribute('aria-label', 'Token counter. ' + fmtN(TARGET) + ' tokens across ' + listNames(TOOL_LABELS) + '. Activate to ' + (again ? 'count up from zero again.' : 'count up from zero.'));
    }
    function setFinal(){
      if(raf){ cancelAnimationFrame(raf); raf = 0; }
      counting = false; t0 = 0;
      num.textContent = fmtN(TARGET); fitNum();
      num.classList.add('settled');
      toolEls.forEach(function(el){ fmtTool(el, parseFloat(el.dataset.total)); });
      if(fill) fill.style.transform = 'scaleX(1)';
      card.classList.add('done');
      if(hint) hint.textContent = 'Tap to watch it count again';
      ariaDone(true);
      try{ document.dispatchEvent(new CustomEvent('wrapped:done')); }catch(e){}
      if(!reduce){
        if(num.animate) num.animate([{transform:'scale(1)'},{transform:'scale(1.035)'},{transform:'scale(1)'}], {duration:380, easing:'cubic-bezier(0.23, 1, 0.32, 1)'});
        if(shine && shine.animate) shine.animate([{transform:'translateX(-110%)',opacity:0},{opacity:.85,offset:.25},{transform:'translateX(280%)',opacity:0}], {duration:780, easing:'cubic-bezier(0.23, 1, 0.32, 1)', delay:90});
      }
    }
    function ease(p){ return p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }
    function frame(ts){
      raf = 0;
      if(!counting) return;
      if(!t0) t0 = ts;
      var p = Math.min(1, (ts - t0) / DUR);
      var e = ease(p);
      num.textContent = fmtN(TARGET * e); fitNum();
      setToolVals(e);
      if(fill) fill.style.transform = 'scaleX(' + e.toFixed(4) + ')';
      var step = Math.floor(e * 8);
      if(step > tickStep){ tickStep = step; try{ document.dispatchEvent(new CustomEvent('wrapped:tick', {detail:{step:step}})); }catch(err){} }
      if(p < 1){ raf = requestAnimationFrame(frame); } else { setFinal(); }
    }
    function start(){
      if(raf){ cancelAnimationFrame(raf); raf = 0; }
      counting = true; t0 = 0; tickStep = 0;
      card.classList.remove('done');
      num.classList.remove('settled');
      ariaStart();
      num.textContent = fmtN(0); fitNum();
      setToolVals(0);
      if(fill) fill.style.transform = 'scaleX(0)';
      if(hint) hint.textContent = reduce ? 'Tap to watch it count again' : 'Counting up from zero…';
      if(reduce){ setFinal(); return; }
      raf = requestAnimationFrame(frame);
    }
    bindCard(card, function(){ if(counting) setFinal(); else start(); });
    var slide = byId('slide-odometer'); if(slide) slide.__enter = start;
  })();

  // ---------- 02 first prompt — metadata only, never the prompt text
  (function(){
    var typed = byId('typed'); if(!typed) return;
    var cur = byId('cursor'), after = byId('termAfter');
    var TEXT = EXTRA.first.text, done = false;
    var slide = byId('slide-firstprompt');
    if(slide) slide.__enter = function(){
      if(done) return; done = true;
      if(reduce){ typed.textContent = TEXT; if(cur) cur.style.display = 'none'; if(after) after.classList.add('show'); return; }
      var i = 0, t = setInterval(function(){
        typed.textContent = TEXT.slice(0, ++i);
        if(i >= TEXT.length){ clearInterval(t); if(cur) cur.style.display = 'none'; if(after) after.classList.add('show'); }
      }, 24);
    };
  })();

  // ---------- 02 time machine — your total tokens in another year
  (function(){
    var wrap = byId('tmTabs'); if(!wrap) return;
    var tabs = Array.prototype.slice.call(wrap.querySelectorAll('.tm-tab'));
    var fact = byId('tmFact'), elYear = byId('tmYear'), elEra = byId('tmEra'), elBig = byId('tmBig'), elBody = byId('tmBody'), elSrc = byId('tmSrc');
    var FACTS = EXTRA.tm.facts, cur = null;
    function select(tab, viaKey){
      if(!tab || tab === cur) return;
      cur = tab;
      tabs.forEach(function(t){
        var on = t === tab;
        t.classList.toggle('sel', on);
        t.setAttribute('aria-pressed', on ? 'true' : 'false');
        t.setAttribute('tabindex', on ? '0' : '-1');
      });
      var f = FACTS[tab.dataset.year]; if(!f) return;
      if(elYear) elYear.textContent = tab.dataset.year;
      if(elEra) elEra.textContent = f.era;
      if(elBig) elBig.textContent = f.big;
      if(elBody) elBody.innerHTML = f.body;
      if(elSrc) elSrc.textContent = f.src;
      if(!reduce && !viaKey && fact && fact.animate){
        fact.animate([{opacity:.25, transform:'translateY(6px)'}, {opacity:1, transform:'none'}], {duration:200, easing:'cubic-bezier(0.23, 1, 0.32, 1)'});
      }
    }
    tabs.forEach(function(t){
      t.addEventListener('click', function(e){ e.stopPropagation(); select(t, false); });
      t.addEventListener('keydown', function(e){
        var i = tabs.indexOf(t), n = null;
        if(e.key === 'ArrowRight') n = tabs[Math.min(tabs.length - 1, i + 1)];
        else if(e.key === 'ArrowLeft') n = tabs[Math.max(0, i - 1)];
        else if(e.key === 'Home') n = tabs[0];
        else if(e.key === 'End') n = tabs[tabs.length - 1];
        else return;
        e.preventDefault(); e.stopPropagation();
        if(n){ select(n, true); n.focus(); }
      });
    });
    select(wrap.querySelector('.tm-tab[data-default]') || tabs[0], true);
  })();

  // ---------- 03 Year in Pixels — one bar per week, capability-aware readout
  (function(){
    var chart = byId('yipChart'); if(!chart) return;
    var plot = byId('yipPlot'), barsWrap = byId('yipBars'), monthsEl = byId('yipMonths'), cursor = byId('yipCursor');
    var elDate = byId('yipDate'), elVal = byId('yipVal'), elMeta = byId('lifeMeta'), elEvent = byId('lifeEvent');
    var DAYS = {}, Y = EXTRA.yip, YEAR = META.year, DAYMS = 86400000;
    Object.keys(WRAPPED.days || {}).forEach(function(k){ DAYS[k] = Number(WRAPPED.days[k]) || 0; });
    var MNAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    var FIRST = Date.UTC(YEAR, 1, 1); // placeholder, overwritten below
    function isoAt(t){ var d = new Date(t); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2); }
    function parseDay(ds){ var q = ds.split('-'); return Date.UTC(+q[0], +q[1] - 1, +q[2]); }
    var allDates = Object.keys(DAYS).sort();
    var FIRST_D = parseDay(allDates[0]), LAST_D = parseDay(allDates[allDates.length - 1]);
    var N = Math.round((LAST_D - FIRST_D) / DAYMS) + 1;
    function has(obj, k){ return Object.prototype.hasOwnProperty.call(obj, k); }
    function shortDay(ds){ var q = ds.split('-'); return MNAMES[+q[1] - 1] + ' ' + (+q[2]); }
    function rangeLabel(w){
      var a = w.startIso.split('-'), b = w.endIso.split('-');
      if(+a[0] !== +b[0]) return MNAMES[+a[1] - 1] + ' ' + (+a[2]) + ', ' + a[0] + ' – ' + MNAMES[+b[1] - 1] + ' ' + (+b[2]) + ', ' + b[0];
      if(a[1] === b[1]) return MNAMES[+a[1] - 1] + ' ' + (+a[2]) + ' – ' + (+b[2]) + ', ' + a[0];
      return MNAMES[+a[1] - 1] + ' ' + (+a[2]) + ' – ' + MNAMES[+b[1] - 1] + ' ' + (+b[2]) + ', ' + a[0];
    }
    // Mon–Sun week buckets, clipped to the recorded range
    var firstMon = FIRST_D - ((new Date(FIRST_D).getUTCDay() + 6) % 7) * DAYMS;
    var WEEKS = [];
    for(var ws = firstMon; ws <= LAST_D; ws += 7 * DAYMS){
      var s = Math.max(ws, FIRST_D), e = Math.min(ws + 6 * DAYMS, LAST_D);
      var tokens = 0, active = 0, peakTok = 0, peakIso = null;
      for(var t = s; t <= e; t += DAYMS){
        var ds = isoAt(t);
        if(has(DAYS, ds)){ var tok = DAYS[ds]; active++; tokens += tok; if(tok > peakTok){ peakTok = tok; peakIso = ds; } }
      }
      var startIso = isoAt(s), endIso = isoAt(e);
      var inStreak = !!(Y.streakStart && Y.streakEnd && startIso <= Y.streakEnd && endIso >= Y.streakStart);
      WEEKS.push({ i:WEEKS.length, startIso:startIso, endIso:endIso, tokens:tokens, active:active, peakIso:peakIso, peakTok:peakTok, streak:inStreak });
    }
    var W = WEEKS.length;
    var MAXWEEK = WEEKS.reduce(function(m, w){ return Math.max(m, w.tokens); }, 0) || 1;
    function heightPct(tok){ return tok > 0 ? Math.max(2.5, Math.pow(tok / MAXWEEK, .58) * 86) : 4; }
    var FIRST_ISO = allDates[0], LAST_ISO = allDates[allDates.length - 1];
    var BUSIEST = (LB.busiest_day && LB.busiest_day.date) || null;
    var STREAK_S = Y.streakStart, STREAK_E = Y.streakEnd;
    var marks = [];
    function addMark(ds){ if(ds && allDates.indexOf(ds) >= 0 && marks.indexOf(ds) < 0) marks.push(ds); }
    addMark(FIRST_ISO); addMark(BUSIEST); addMark(STREAK_S); addMark(STREAK_E); addMark(LAST_ISO);
    function weekOfDate(ds){ for(var i=0;i<W;i++){ if(WEEKS[i].startIso <= ds && ds <= WEEKS[i].endIso) return i; } return -1; }
    var colsHtml = [];
    for(var i=0;i<W;i++){
      var w = WEEKS[i], h = heightPct(w.tokens);
      var barCls = 'wbar' + (w.streak ? ' streak' : '') + (w.tokens === MAXWEEK && w.tokens > 0 ? ' peak' : '');
      var wmarks = marks.filter(function(d){ return d >= w.startIso && d <= w.endIso; }).map(function(d){ return '<i class="wmile" data-date="' + d + '"></i>'; }).join('');
      colsHtml.push('<span class="wcol" style="--h:' + h.toFixed(1) + '%"><i class="' + barCls + '" style="height:var(--h);--i:' + i + '"></i>' + wmarks + '</span>');
    }
    if(barsWrap) barsWrap.innerHTML = colsHtml.join('');
    var barEls = barsWrap ? Array.prototype.slice.call(barsWrap.querySelectorAll('.wbar')) : [];
    var mileEls = barsWrap ? Array.prototype.slice.call(barsWrap.querySelectorAll('.wmile')) : [];
    // month labels in the plot's actual calendar span
    var monthHtml = [];
    for(var m = 0; m < 12; m++){
      var mStart = Date.UTC(YEAR, m, 1), mEnd = Date.UTC(YEAR, m + 1, 0);
      if(mEnd < FIRST_D || mStart > LAST_D) continue;
      if(m === 11) monthHtml.push('<span style="right:0">' + MNAMES[m].toUpperCase() + '</span>');
      else {
        var off = Math.max(0, Math.round((mStart - FIRST_D) / DAYMS));
        monthHtml.push('<span style="left:' + (off / N * 100).toFixed(2) + '%">' + MNAMES[m].toUpperCase() + '</span>');
      }
    }
    if(monthsEl) monthsEl.innerHTML = monthHtml.join('');
    // streak band snapped to its week columns; the "N days" hint only shows while hovering the green weeks
    var band = byId('yipBand'), streakTip = byId('yipStreakTip');
    var hasStreak = !!(STREAK_S && STREAK_E && Y.streakDays >= 2);
    function placeStreakTip(){
      if(!streakTip || !band || !plot) return;
      var pw = plot.clientWidth || 0; if(!pw) return;
      var left = band.offsetLeft + band.offsetWidth / 2 - streakTip.offsetWidth / 2;
      var maxL = Math.max(2, pw - streakTip.offsetWidth - 2);
      streakTip.style.left = Math.round(Math.max(2, Math.min(maxL, left))) + 'px';
    }
    if(hasStreak){
      var sFirst = -1, sLast = -1;
      WEEKS.forEach(function(w){ if(w.streak){ if(sFirst < 0) sFirst = w.i; sLast = w.i; } });
      if(sFirst >= 0){
        var bl = (sFirst / W * 100).toFixed(3) + '%', bw = ((sLast - sFirst + 1) / W * 100).toFixed(3) + '%';
        if(band){ band.style.left = bl; band.style.width = bw; }
        if(streakTip){ streakTip.textContent = Y.streakDays + ' days'; }
        requestAnimationFrame(placeStreakTip);
        window.addEventListener('resize', placeStreakTip);
        if(document.fonts && document.fonts.ready){ document.fonts.ready.then(placeStreakTip); }
      } else { hasStreak = false; }
    }
    if(!hasStreak){
      if(band) band.style.display = 'none';
      if(streakTip) streakTip.style.display = 'none';
    }
    var peakIdx = 0; for(var p=0;p<W;p++){ if(WEEKS[p].tokens === MAXWEEK){ peakIdx = p; break; } }
    var curIdx = peakIdx;
    function monthOf(ds){ return ds ? ds.slice(0, 7) : null; }
    function monthInfo(mk){
      for(var k=0;k<WRAPPED.months.length;k++){ if(WRAPPED.months[k].month === mk) return WRAPPED.months[k]; }
      return null;
    }
    function noteForWeek(w){
      var big = false;
      if(BUSIEST && BUSIEST >= w.startIso && BUSIEST <= w.endIso) big = true;
      if(w.tokens === MAXWEEK && big) return 'Your biggest week — it held your busiest day (' + shortDay(BUSIEST) + ').';
      if(w.tokens === MAXWEEK) return 'Your biggest week of the year.';
      if(w.startIso <= FIRST_ISO && FIRST_ISO <= w.endIso) return 'Week one — where it all started.';
      if(w.startIso <= LAST_ISO && LAST_ISO <= w.endIso) return 'The last week on record.';
      if(w.streak && STREAK_S && STREAK_E) return 'Inside your ' + Y.streakDays + '-day streak (' + shortDay(STREAK_S) + ' → ' + shortDay(STREAK_E) + ').';
      var mi = monthInfo(monthOf(w.peakIso || w.startIso));
      if(mi && mi.models && mi.models.length){
        var md = mi.models[0];
        return 'Top model this month: ' + md.name + ' (' + fmtPct(md.share_pct) + ' of ' + MNAMES[+mi.month.slice(5,7) - 1] + ').';
      }
      if(mi && mi.projects && mi.projects.length) return 'Biggest project this month: ' + mi.projects[0].name + '.';
      return '';
    }
    function selectWeek(i){
      var prevIdx = curIdx;
      i = Math.max(0, Math.min(W - 1, i)); curIdx = i;
      var w = WEEKS[i];
      if(i !== prevIdx){ try{ document.dispatchEvent(new CustomEvent('wrapped:note', {detail:{source:'yip', index:i, total:W}})); }catch(err){} }
      if(cursor) cursor.style.left = ((i + .5) / W * 100).toFixed(3) + '%';
      for(var b=0;b<barEls.length;b++) barEls[b].classList.toggle('sel', b === i);
      if(elDate) elDate.textContent = rangeLabel(w);
      if(elVal) elVal.innerHTML = '<b>' + fmtT(w.tokens) + '</b> tokens';
      if(elMeta) elMeta.innerHTML = '<b>' + w.active + (w.active === 1 ? ' active day' : ' active days') + '</b> · peak ' + (w.peakIso ? shortDay(w.peakIso) + ' (' + fmtT(w.peakTok) + ')' : '—');
      if(elEvent) elEvent.textContent = noteForWeek(w);
      for(var d=0;d<mileEls.length;d++){
        var dd = mileEls[d].getAttribute('data-date');
        mileEls[d].classList.toggle('on', dd >= w.startIso && dd <= w.endIso);
      }
      chart.setAttribute('aria-label', 'Weekly tokens for ' + YEAR + ', one bar per week from ' + shortDay(FIRST_ISO) + ' to ' + shortDay(LAST_ISO) + '. Selected ' + rangeLabel(w) + ': ' + fmtT(w.tokens) + ' tokens across ' + w.active + ' active days. Use left and right arrow keys to move by week, up and down by four weeks.');
    }
    var dragging = false;
    function pickAt(x){
      var r = plot.getBoundingClientRect(); if(!r.width) return;
      selectWeek(Math.floor((x - r.left) / r.width * W));
    }
    function onStreakWeek(x){
      if(!hasStreak) return false;
      var r = plot.getBoundingClientRect(); if(!r.width || !W) return false;
      var i = Math.floor((x - r.left) / r.width * W);
      if(i < 0) i = 0; else if(i >= W) i = W - 1;
      return !!(WEEKS[i] && WEEKS[i].streak);
    }
    function showStreakTip(on){
      if(!streakTip || !hasStreak) return;
      streakTip.classList.toggle('show', !!on);
    }
    plot.addEventListener('pointerdown', function(e){
      if(e.pointerType === 'mouse' && e.button !== 0) return;
      e.stopPropagation(); dragging = true; pickAt(e.clientX);
      showStreakTip(onStreakWeek(e.clientX));
      try{ plot.setPointerCapture(e.pointerId); }catch(err){}
    });
    plot.addEventListener('pointermove', function(e){
      if(dragging) pickAt(e.clientX);
      showStreakTip(onStreakWeek(e.clientX));
    });
    plot.addEventListener('pointerleave', function(){ if(!dragging) showStreakTip(false); });
    function end(e){
      dragging = false; try{ plot.releasePointerCapture(e.pointerId); }catch(err){}
      if(e.pointerType !== 'mouse'){ showStreakTip(false); return; }
      var r = plot.getBoundingClientRect();
      if(e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) showStreakTip(false);
    }
    plot.addEventListener('pointerup', end); plot.addEventListener('pointercancel', end);
    chart.addEventListener('click', function(e){ e.stopPropagation(); });
    chart.addEventListener('keydown', function(e){
      var step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' ? -4 : e.key === 'ArrowDown' ? 4 : e.key === 'Home' ? -W : e.key === 'End' ? W : 0;
      if(!step) return;
      e.preventDefault(); e.stopPropagation();
      selectWeek(curIdx + step);
    });
    selectWeek(peakIdx);
  })();

  // ---------- 04 hours quiz — threshold comes from this person's own span
  (function(){
    var card = byId('hoursCard'); if(!card) return;
    var hint = byId('hoursHint');
    Array.prototype.forEach.call(card.querySelectorAll('.hbtn'), function(b){
      b.addEventListener('click', function(e){
        e.stopPropagation();
        var picked = b.getAttribute('data-ans');
        card.classList.add('revealed');
        if(hint) hint.textContent = picked === 'over' ? 'YOU GUESSED IT' : 'CLOSE — THE REAL NUMBER IS ON SCREEN';
        var ask = card.querySelector('.hours-ask'), rev = card.querySelector('.reveal-box');
        if(ask){
          ask.setAttribute('aria-hidden', 'true');
          Array.prototype.forEach.call(ask.querySelectorAll('button'), function(x){ x.disabled = true; x.setAttribute('tabindex', '-1'); });
        }
        if(rev){
          rev.setAttribute('aria-hidden', 'false');
          try{ rev.focus({preventScroll:true}); }catch(err){ try{ rev.focus(); }catch(_){} }
        }
      });
    });
    card.addEventListener('click', function(e){ e.stopPropagation(); });
  })();

  // ---------- 05 top model — Neon Skyline (tap / drag towers)
  (function(){
    var sky = byId('sky'); if(!sky) return;
    var towers = Array.prototype.slice.call(sky.querySelectorAll('.twr')); if(!towers.length) return;
    var labWrap = byId('skyMonths'), labels = labWrap ? Array.prototype.slice.call(labWrap.children) : [];
    var elWhen = byId('skyWhen'), elIdx = byId('skyIdx'), elModel = byId('skyModel'), elPct = byId('skyPct'), elSub = byId('skySub'), elDot = byId('skyDot');
    var cur = null;
    function select(btn){
      if(!btn || btn === cur) return;
      cur = btn;
      towers.forEach(function(b, i){
        var on = b === btn;
        b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
        if(labels[i]) labels[i].classList.toggle('sel', on);
      });
      sky.classList.add('has-sel');
      var d = btn.dataset;
      try{ document.dispatchEvent(new CustomEvent('wrapped:note', {detail:{source:'sky', index:towers.indexOf(btn), total:towers.length}})); }catch(err){}
      if(elWhen) elWhen.textContent = d.month + ' ' + EXTRA.year + ' · ' + d.tokens + 'B tokens';
      if(elIdx) elIdx.textContent = ('0' + (towers.indexOf(btn) + 1)).slice(-2) + ' / ' + ('0' + towers.length).slice(-2);
      if(elModel){ elModel.textContent = d.model; elModel.style.color = d.color; }
      if(elPct){ elPct.textContent = d.pct + '%'; elPct.style.color = d.color; }
      if(elDot) elDot.style.background = d.color;
      if(elSub){
        var hasRunner = d.runner && d.runner !== 'unknown' && parseFloat(d.runnerpct) > 0;
        elSub.innerHTML = hasRunner
          ? '<b>' + d.leadtok + 'B tokens</b> · runner-up ' + esc(d.runner) + ', ' + d.runnerpct + '%'
          : '<b>' + d.leadtok + 'B tokens</b> · a clean sweep, no runner-up';
      }
    }
    function pickAt(x, y){
      var el = document.elementFromPoint(x, y);
      var t = el && el.closest ? el.closest('.twr') : null;
      if(t) select(t);
    }
    towers.forEach(function(b){
      b.addEventListener('click', function(e){ e.stopPropagation(); select(b); });
      b.addEventListener('focus', function(){ select(b); });
      b.addEventListener('keydown', function(e){
        if(e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault(); e.stopPropagation();
        var i = towers.indexOf(b), n = towers[Math.max(0, Math.min(towers.length - 1, i + (e.key === 'ArrowRight' ? 1 : -1)))];
        n.focus(); select(n);
      });
    });
    var dragging = false;
    sky.addEventListener('pointerdown', function(e){
      if(e.pointerType === 'mouse' && e.button !== 0) return;
      e.stopPropagation(); dragging = true; pickAt(e.clientX, e.clientY);
      try{ sky.setPointerCapture(e.pointerId); }catch(err){}
    });
    sky.addEventListener('pointermove', function(e){ if(dragging) pickAt(e.clientX, e.clientY); });
    function end(e){ dragging = false; try{ sky.releasePointerCapture(e.pointerId); }catch(err){} }
    sky.addEventListener('pointerup', end);
    sky.addEventListener('pointercancel', end);
    sky.addEventListener('click', function(e){ e.stopPropagation(); });
    select(sky.querySelector('.twr[data-default]') || towers[0]);
  })();

  // ---------- 06 top projects reveal
  (function(){
    var list = byId('projList'), slide = byId('slide-topprojects');
    if(list && slide) slide.__enter = function(){ list.classList.add('fill'); };
  })();

  // ---------- 10 price tag — list-price valuation + rotating "what it could've bought" ticker
  (function(){
    var buy = byId('ptBuy'); if(!buy) return;
    var slideP = byId('slide-price');
    var icoEl = byId('ptIco'), whatEl = byId('ptWhat'), howEl = byId('ptHow'), idxEl = byId('ptIdx'), dotsEl = byId('ptDots'), itemEl = byId('ptItem');
    var ITEMS = EXTRA.price.items, ICONS = EXTRA.icons, cur = 0, timer = 0;
    function pad2(n){ return (n < 10 ? '0' : '') + n; }
    function show(i, anim){
      cur = ((i % ITEMS.length) + ITEMS.length) % ITEMS.length;
      var it = ITEMS[cur];
      if(icoEl){ icoEl.innerHTML = ICONS[it.icon] || ''; icoEl.style.setProperty('--c', it.color); }
      if(whatEl) whatEl.textContent = it.label;
      if(howEl) howEl.textContent = it.how;
      if(idxEl) idxEl.textContent = pad2(cur + 1) + ' / ' + pad2(ITEMS.length);
      if(dotsEl){ var ds = dotsEl.children; for(var d=0;d<ds.length;d++) ds[d].classList.toggle('on', d === cur); }
      if(anim && !reduce && itemEl && itemEl.animate){
        itemEl.animate([{opacity:.35, transform:'translateY(5px)'}, {opacity:1, transform:'none'}], {duration:200, easing:'cubic-bezier(0.23, 1, 0.32, 1)'});
        if(icoEl && icoEl.animate) icoEl.animate([{transform:'scale(.86)'},{transform:'scale(1)'}], {duration:220, easing:'cubic-bezier(0.23, 1, 0.32, 1)'});
      }
      buy.setAttribute('aria-label', 'What that money could have bought: ' + it.label + ', ' + it.how + '. Tap for the next idea.');
    }
    show(0, false);
    if(ITEMS.length > 1 && !reduce){
      timer = setInterval(function(){
        if(document.hidden) return;
        if(typeof idx !== 'undefined' && slides[idx] !== slideP) return;
        show(cur + 1, true);
      }, 2800);
    }
    buy.addEventListener('click', function(e){ e.stopPropagation(); if(ITEMS.length > 1) show(cur + 1, true); });
    buy.addEventListener('keydown', function(e){
      if(e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault(); e.stopPropagation();
      show(cur + (e.key === 'ArrowRight' ? 1 : -1), true);
    });
  })();

  // ---------- 11 subagent calendar — generic for whichever tool reports subagents
  (function(){
    var corp = byId('corp'), grid = byId('calGrid');
    if(!corp || !grid) return;
    var cells = Array.prototype.slice.call(grid.querySelectorAll('.hc'));
    var COLS = parseInt(grid.dataset.cols, 10) || 31, ROWS = 7;
    var elDate = byId('calDate'), elVal = byId('calVal'), elNum = byId('corpNum'), elCap = byId('corpCap'), btn = byId('corpToggle');
    var cellAt = [];
    cells.forEach(function(c){
      var r = +c.dataset.row, k = +c.dataset.col;
      cellAt[r] = cellAt[r] || []; cellAt[r][k] = c;
    });
    var curCell = null;
    function select(cell){
      if(!cell || cell === curCell) return;
      if(curCell){ curCell.classList.remove('sel'); curCell.setAttribute('tabindex', '-1'); }
      curCell = cell; curCell.classList.add('sel'); curCell.setAttribute('tabindex', '0');
      var d = cell.dataset, n = parseInt(d.count, 10) || 0;
      try{ document.dispatchEvent(new CustomEvent('wrapped:note', {detail:{source:'corp', index:parseInt(d.col, 10) || 0, total:COLS}})); }catch(err){}
      if(elDate) elDate.textContent = d.label;
      if(elVal){
        elVal.innerHTML = n > 0
          ? '<b>' + n + '</b> subagent' + (n === 1 ? '' : 's') + ' started · <b>' + d.tokens + 'B</b> tokens'
          : 'no subagents started';
      }
    }
    function pickAt(x, y){
      var r = grid.getBoundingClientRect();
      if(!r.width || !r.height) return;
      var col = Math.max(0, Math.min(COLS - 1, Math.floor((x - r.left) / (r.width / COLS))));
      var row = Math.max(0, Math.min(ROWS - 1, Math.floor((y - r.top) / (r.height / ROWS))));
      var c = cellAt[row] && cellAt[row][col];
      if(c) select(c);
    }
    cells.forEach(function(c){
      c.addEventListener('focus', function(){ select(c); });
      c.addEventListener('click', function(e){ e.stopPropagation(); select(c); });
      c.addEventListener('keydown', function(e){
        var r = +c.dataset.row, k = +c.dataset.col, nr = r, nk = k;
        if(e.key === 'ArrowLeft') nk = k - 1;
        else if(e.key === 'ArrowRight') nk = k + 1;
        else if(e.key === 'ArrowUp') nr = r - 1;
        else if(e.key === 'ArrowDown') nr = r + 1;
        else return;
        e.preventDefault(); e.stopPropagation();
        nr = Math.max(0, Math.min(ROWS - 1, nr)); nk = Math.max(0, Math.min(COLS - 1, nk));
        var n = cellAt[nr] && cellAt[nr][nk];
        if(n){ select(n); n.focus(); }
      });
    });
    var dragging = false;
    grid.addEventListener('pointerdown', function(e){
      if(e.pointerType === 'mouse' && e.button !== 0) return;
      e.stopPropagation(); dragging = true; pickAt(e.clientX, e.clientY);
      try{ grid.setPointerCapture(e.pointerId); }catch(err){}
    });
    grid.addEventListener('pointermove', function(e){ if(dragging) pickAt(e.clientX, e.clientY); });
    function end(e){ dragging = false; try{ grid.releasePointerCapture(e.pointerId); }catch(err){} }
    grid.addEventListener('pointerup', end);
    grid.addEventListener('pointercancel', end);
    grid.addEventListener('click', function(e){ e.stopPropagation(); });
    select(grid.querySelector('.hc[data-default]') || cells[0]);

    var hidden = false, anim = null;
    var cur = parseFloat(corp.dataset.total) || 0;
    var total = cur, subTok = parseFloat(corp.dataset.sub) || 0, directTok = parseFloat(corp.dataset.direct) || 0;
    var threads = corp.dataset.threads || '', directThreads = corp.dataset.directThreads || '', pct = corp.dataset.pct || '';
    var label = corp.dataset.label || 'This tool';
    function easeOutCubic(p){ return 1 - Math.pow(1 - p, 3); }
    function setNum(v, labelHtml){
      if(elCap) elCap.innerHTML = labelHtml;
      var start = cur, end = v, t0 = null, DUR = reduce ? 0 : 520; cur = end;
      if(anim) cancelAnimationFrame(anim);
      if(DUR === 0){ if(elNum) elNum.textContent = end.toFixed(2) + 'B'; return; }
      function step(ts){
        if(!t0) t0 = ts;
        var p = Math.min(1, (ts - t0) / DUR);
        if(elNum) elNum.textContent = (start + (end - start) * easeOutCubic(p)).toFixed(2) + 'B';
        if(p < 1) anim = requestAnimationFrame(step); else if(elNum) elNum.textContent = end.toFixed(2) + 'B';
      }
      anim = requestAnimationFrame(step);
    }
    if(btn) btn.addEventListener('click', function(e){
      e.stopPropagation();
      hidden = !hidden;
      corp.classList.toggle('hidden', hidden);
      btn.setAttribute('aria-pressed', hidden ? 'true' : 'false');
      if(hidden){
        setNum(directTok, '<b>' + esc(label) + ' tokens</b> from your <b>' + directThreads + ' direct threads</b> — subagents hidden.');
        btn.textContent = 'Bring back the ' + threads + ' subagents';
      } else {
        setNum(total, '<b>' + esc(label) + ' tokens</b> this year, including <b>' + subTok.toFixed(2) + 'B (' + pct + '%)</b> from ' + threads + ' subagents.');
        btn.textContent = 'Hide the ' + threads + ' subagents';
      }
    });
  })();

  // ---------- 14 hook dots
  (function(){
    var ny = byId('nyDays'); if(!ny) return;
    for(var i=0;i<30;i++){ var d = document.createElement('i'); d.style.transitionDelay = (i * 12) + 'ms'; ny.appendChild(d); }
  })();

  // ---------- persona — only the traits this person's data can actually support
  (function(){
    var grid = byId('prGrid'); if(!grid) return;
    var slideEl = byId('slide-persona');
    var ico = byId('prIco'), verdict = byId('prVerdict'), sub = byId('prSub'), label = byId('prLabel'), pct = byId('prPct'), bar = byId('prBar'), count = byId('prCount'), body = byId('prSwap');
    var SP = EXTRA.sprites;
    var TRAITS = {}, ORDER = [];
    (WRAPPED.persona.traits || []).forEach(function(t){ TRAITS[t.id] = t; ORDER.push(t.id); });
    if(!ORDER.length) return;
    var badges = Array.prototype.slice.call(grid.querySelectorAll('.pr-badge'));
    var cur = 0, curScore = 0;
    function pad2(n){ return (n < 10 ? '0' : '') + n; }
    function apply(i){
      cur = i;
      var k = ORDER[i], t = TRAITS[k];
      badges.forEach(function(b){ var on = b.getAttribute('data-trait') === k; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      if(ico){ ico.innerHTML = SP[t.sprite] || SP.crown || ''; ico.style.setProperty('--c', t.color); }
      if(verdict) verdict.textContent = t.name;
      if(sub) sub.innerHTML = t.copy;
      if(label) label.textContent = t.short.toUpperCase();
      if(pct) pct.textContent = t.pct;
      if(count) count.textContent = pad2(i + 1) + ' / ' + pad2(ORDER.length);
      if(slideEl){
        var m = /^(\d+) of (\d+):/.exec(slideEl.getAttribute('aria-label') || '');
        if(m) slideEl.setAttribute('aria-label', m[1] + ' of ' + m[2] + ': ' + t.name.replace(/\.$/, ''));
      }
      return Math.max(0.02, Math.min(1, t.score / 100));
    }
    function animateBar(from, to, delay, dur){
      if(reduce || !bar.animate){ bar.style.transform = 'scaleX(' + to + ')'; return; }
      bar.style.transform = 'scaleX(' + from + ')';
      try{
        var an = bar.animate([{transform:'scaleX(' + from + ')'},{transform:'scaleX(' + to + ')'}], {duration:dur, delay:delay, easing:'cubic-bezier(0.23, 1, 0.32, 1)', fill:'both'});
        an.onfinish = function(){ bar.style.transform = 'scaleX(' + to + ')'; an.cancel(); };
      }catch(e){ bar.style.transform = 'scaleX(' + to + ')'; }
    }
    function show(i, mode){
      var prev = curScore, t0 = cur;
      var target = apply(i);
      if(mode === 'init'){ curScore = target; bar.style.transform = 'scaleX(0)'; return; }
      animateBar(mode === 'enter' ? 0 : prev, target, mode === 'enter' ? 220 : 0, mode === 'enter' ? 520 : 420);
      curScore = target;
      if(mode === 'swap' && !reduce && t0 !== i){
        if(body && body.animate) body.animate([{opacity:.25, transform:'translateY(6px)'},{opacity:1, transform:'none'}], {duration:220, easing:'cubic-bezier(0.23, 1, 0.32, 1)'});
        if(ico && ico.animate) ico.animate([{transform:'scale(.82)', opacity:.4},{transform:'scale(1.07)', opacity:1, offset:.7},{transform:'scale(1)', opacity:1}], {duration:300, easing:'cubic-bezier(0.23, 1, 0.32, 1)'});
      }
    }
    badges.forEach(function(b){
      b.addEventListener('click', function(e){
        e.stopPropagation();
        var i = ORDER.indexOf(b.getAttribute('data-trait'));
        if(i >= 0 && i !== cur) show(i, 'swap');
      });
    });
    show(0, 'init');
    if(slideEl) slideEl.__enter = function(){ show(cur, 'enter'); };
  })();


  // ---------- shared player name — inline edit propagates across the deck, share media and board payload
  function wrappedCleanName(raw){
    return String(raw == null ? '' : raw).replace(/[\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 32);
  }
  function wrappedXHandle(raw){
    return String(raw == null ? '' : raw).replace(/[\x00-\x1f\x7f]/g, '').trim().replace(/^@+/, '');
  }
  function wrappedXHandleValid(raw){
    return /^[A-Za-z0-9_]{1,15}$/.test(wrappedXHandle(raw));
  }
  function wrappedFirstName(raw){
    var clean = wrappedCleanName(raw);
    if(!clean) return '';
    var first = clean.split(' ')[0].replace(/^[.,;:!?"'()\[\]{}]+|[.,;:!?"'()\[\]{}]+$/g, '');
    if(!first) return '';
    first = first.slice(0, 16);
    return first.charAt(0).toUpperCase() + first.slice(1);
  }
  function applyWrappedName(raw){
    var full = wrappedCleanName(raw), disp = wrappedFirstName(full);
    if(!WRAPPED.player) WRAPPED.player = {};
    if(full) WRAPPED.player.name = full; else delete WRAPPED.player.name;
    var hey = document.querySelector('#slide-cover .cover-hey');
    if(hey){
      hey.textContent = '';
      if(disp){
        hey.appendChild(document.createTextNode('hey, '));
        var hb = document.createElement('b'); hb.textContent = disp; hey.appendChild(hb);
        hey.appendChild(document.createTextNode('.'));
      } else {
        hey.appendChild(document.createTextNode('hey '));
        var ht = document.createElement('b'); ht.textContent = 'there'; hey.appendChild(ht);
        hey.appendChild(document.createTextNode('.'));
      }
    }
    var title = document.querySelector('#slide-ending .ending-title');
    if(title){
      title.textContent = '';
      if(disp){
        title.appendChild(document.createTextNode('that\u2019s a wrap,'));
        title.appendChild(document.createElement('br'));
        var nm = document.createElement('span'); nm.className = 'grad'; nm.textContent = disp; title.appendChild(nm);
      } else {
        title.appendChild(document.createTextNode('that\u2019s a wrap'));
      }
      var dot = document.createElement('span'); dot.className = 'end-dot'; dot.textContent = '.'; title.appendChild(dot);
    }
    var ep = document.querySelector('#slide-ending .hint-pill');
    if(ep) ep.textContent = 'See you on the leaderboard' + (disp ? ', ' + disp : '');
    var ice = document.getElementById('iceConfession');
    if(ice) ice.textContent = 'A small confession' + (disp ? ', ' + disp : '');
    var ne = document.getElementById('nameEdit');
    if(ne){
      ne.textContent = disp ? 'Edit name' : 'Add name';
      ne.setAttribute('aria-label', disp ? 'Edit your name on this wrap' : 'Add your name to this wrap');
    }
    if(EXTRA && EXTRA.reel){
      var sc = EXTRA.reel.scenes || [];
      for(var i = 0; i < sc.length; i++){
        if(sc[i] && sc[i].kind === 'intro' && sc[i].data){ sc[i].data.name = disp; break; }
      }
      if(EXTRA.reel.summary) EXTRA.reel.summary.name = disp;
    }
    if(EXTRA && EXTRA.board && EXTRA.board.payload) EXTRA.board.payload.name = full;
    var ni = document.getElementById('nameInput');
    if(ni && document.activeElement !== ni) ni.value = full;
    return { full: full, display: disp };
  }
