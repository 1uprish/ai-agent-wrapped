  var stage = document.getElementById('stage'), track = document.getElementById('track');
  var slides = Array.prototype.slice.call(document.querySelectorAll('.slide'));
  var prevBtn = document.getElementById('prevBtn'), nextBtn = document.getElementById('nextBtn'), nextLabel = document.getElementById('nextLabel'), hudCount = document.getElementById('hudCount'), hint = document.getElementById('hint'), live = document.getElementById('live');
  var reduceMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : {matches:false};
  var reduce = !!reduceMq.matches;
  if(reduceMq.addEventListener) reduceMq.addEventListener('change', function(e){ reduce = e.matches; });
  else if(reduceMq.addListener) reduceMq.addListener(function(e){ reduce = e.matches; });
  var idx = 0, themeTimer = null, suppressClick = false;
  var autoBtn = document.getElementById('autoBtn'), auto = false, autoTimer = 0, AUTO_MS = 1250;

  // progress segments
  var segsWrap = document.getElementById('segs'), segEls = [];
  slides.forEach(function(){ var s = document.createElement('span'); s.className = 'seg'; segsWrap.appendChild(s); segEls.push(s); });

  function sync(){
    var s = slides[idx];
    track.style.transform = 'translateX(' + (-idx * 100) + '%)';
    segEls.forEach(function(el, n){ el.classList.toggle('done', n <= idx); el.classList.toggle('active', n === idx); });
    slides.forEach(function(el, n){
      if(n === idx){ el.removeAttribute('inert'); el.setAttribute('aria-hidden','false'); }
      else { el.setAttribute('inert',''); el.setAttribute('aria-hidden','true'); }
    });
    prevBtn.disabled = idx === 0;
    var last = idx === slides.length - 1;
    nextBtn.dataset.mode = last ? 'replay' : (idx === 0 ? 'start' : 'next');
    if(nextLabel) nextLabel.textContent = last ? 'Replay' : (idx === 0 ? 'Start' : 'Next');
    nextBtn.setAttribute('aria-label', last ? 'Replay from the start' : (idx === 0 ? 'Start' : 'Next slide'));
    hint.textContent = last ? 'Replay · share' : (idx === 0 ? 'Tap · swipe · ← →' : 'Tap sides · swipe · ← →');
    function pad2(n){ return (n < 10 ? '0' : '') + n; }
    if(hudCount) hudCount.innerHTML = pad2(idx + 1) + '<span> / ' + pad2(slides.length) + '</span>';
    if(hudCount) hudCount.style.visibility = idx === 0 ? 'hidden' : '';
    if(live) live.textContent = 'Slide ' + (idx + 1) + ' of ' + slides.length + ': ' + (s.getAttribute('aria-label') || '');
    if(history.replaceState){ try{ history.replaceState(null, '', '#s' + (idx + 1)); }catch(e){} }
    if(idx === slides.length - 1) ensurePreview();
  }
  function enter(slide){
    if(!slide || slide.__entered) return;
    slide.__entered = true;
    slide.classList.add('in');
    if(typeof slide.__enter === 'function') slide.__enter();
  }
  function go(n, opts){
    opts = opts || {};
    n = Math.max(0, Math.min(slides.length - 1, n));
    var changed = n !== idx;
    if(!changed && !opts.force) return;
    if(auto && !opts.auto) setAuto(false);
    idx = n;
    if(themeTimer){ clearTimeout(themeTimer); themeTimer = null; }
    track.classList.remove('dragging'); stage.classList.remove('is-dragging');
    var instant = !!opts.instant || reduce;
    if(instant){
      track.classList.add('instant'); track.style.removeProperty('transition-duration');
      sync();
      requestAnimationFrame(function(){ requestAnimationFrame(function(){ track.classList.remove('instant'); }); });
    } else {
      track.classList.remove('instant');
      track.style.transitionDuration = opts.snapBack ? '220ms' : '';
      sync();
    }
    enter(slides[idx]);
  }
  function setAuto(on){
    auto = !!on && slides.length > 1;
    if(autoTimer){ clearTimeout(autoTimer); autoTimer = 0; }
    if(autoBtn){
      autoBtn.classList.toggle('on', auto);
      autoBtn.setAttribute('aria-pressed', auto ? 'true' : 'false');
      autoBtn.textContent = auto ? 'Pause' : 'Play';
      autoBtn.setAttribute('aria-label', auto ? 'Pause story — stop auto-advance' : 'Play story — auto-advance through the slides');
    }
    if(auto) scheduleAuto();
  }
  function scheduleAuto(){
    if(autoTimer){ clearTimeout(autoTimer); autoTimer = 0; }
    if(!auto) return;
    autoTimer = setTimeout(function(){
      autoTimer = 0;
      if(!auto) return;
      if(idx >= slides.length - 1){ setAuto(false); return; }
      go(idx + 1, {auto:true});
      if(auto){ if(idx >= slides.length - 1) setAuto(false); else scheduleAuto(); }
    }, AUTO_MS);
  }
  function toggleAuto(){
    if(auto){ setAuto(false); return; }
    if(idx >= slides.length - 1) go(0, {instant:true, auto:true});
    setAuto(true);
  }
  if(autoBtn) autoBtn.addEventListener('click', function(e){ e.stopPropagation(); toggleAuto(); });
  document.addEventListener('visibilitychange', function(){ if(document.hidden && auto) setAuto(false); });
  prevBtn.addEventListener('click', function(){ if(idx > 0) go(idx - 1); });
  nextBtn.addEventListener('click', function(){ if(idx === slides.length - 1) go(0, {instant:true}); else go(idx + 1); });
  document.addEventListener('keydown', function(e){
    if(e.altKey || e.ctrlKey || e.metaKey) return;
    var t = e.target, interactive = t && t.closest && t.closest('button,a,input,textarea,select,[role="button"]');
    if((e.key === 'p' || e.key === 'P') && !(t && t.closest && t.closest('input,textarea,select,[contenteditable]'))){ e.preventDefault(); toggleAuto(); return; }
    if(e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !interactive)){
      e.preventDefault();
      if(idx < slides.length - 1) go(idx + 1, {instant:true}); else if(e.key === ' ') go(0, {instant:true});
    } else if(e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp'){ e.preventDefault(); go(idx - 1, {instant:true}); }
    else if(e.key === 'Home'){ e.preventDefault(); go(0, {instant:true}); }
    else if(e.key === 'End'){ e.preventDefault(); go(slides.length - 1, {instant:true}); }
  });
  function readTranslateX(){
    var t = getComputedStyle(track).transform; if(!t || t === 'none') return 0;
    try{ return new DOMMatrixReadOnly(t).m41; }catch(e){}
    var m = t.match(/matrix\(([^)]+)\)/); if(m){ var p = m[1].split(','); return parseFloat(p[4]) || 0; } return 0;
  }
  var drag = null, pointerId = null;
  stage.addEventListener('pointerdown', function(e){
    if(drag || pointerId !== null) return;
    if(e.pointerType === 'mouse' && e.button !== 0) return;
    if(e.target.closest && e.target.closest('button,a,input,select,textarea,[role="button"],.yip-grid')) return;
    if(auto) setAuto(false);
    var width = stage.clientWidth || 1, startX = readTranslateX();
    pointerId = e.pointerId;
    drag = { startX:e.clientX, startY:e.clientY, lastX:e.clientX, lastT:performance.now(), axis:null, dx:0, vx:0, startTrackX:startX, width:width, anchor:Math.max(0, Math.min(slides.length - 1, Math.round(-startX / width))) };
  });
  window.addEventListener('pointermove', function(e){
    if(!drag || e.pointerId !== pointerId) return;
    var dx = e.clientX - drag.startX, dy = e.clientY - drag.startY, now = performance.now();
    if(drag.axis === null){
      if(Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
      if(Math.abs(dx) > Math.abs(dy) * 1.1){
        drag.axis = 'x'; drag.lastX = e.clientX; drag.lastT = now;
        stage.classList.add('is-dragging'); track.classList.add('dragging');
        try{ stage.setPointerCapture(pointerId); }catch(err){}
      } else { drag.axis = 'y'; return; }
    }
    if(drag.axis !== 'x') return;
    if(e.cancelable) e.preventDefault();
    var dt = now - drag.lastT;
    if(dt > 0){ var inst = (e.clientX - drag.lastX) / dt; drag.vx = drag.vx ? drag.vx * .6 + inst * .4 : inst; drag.lastX = e.clientX; drag.lastT = now; }
    drag.dx = dx;
    var last = slides.length - 1, maxX = -last * drag.width, pos = drag.startTrackX + dx;
    if(pos > 0) pos *= .28; else if(pos < maxX) pos = maxX + (pos - maxX) * .28;
    track.style.transform = 'translate3d(' + pos.toFixed(2) + 'px,0,0)';
  }, {passive:false});
  function finishDrag(e, cancelled){
    if(!drag || e.pointerId !== pointerId) return;
    var d = drag; drag = null; pointerId = null;
    stage.classList.remove('is-dragging'); track.classList.remove('dragging');
    try{ stage.releasePointerCapture(e.pointerId); }catch(err){}
    if(d.axis !== 'x') return;
    suppressClick = true; setTimeout(function(){ suppressClick = false; }, 80);
    if(cancelled){ go(idx, {force:true, instant:true}); return; }
    var far = Math.abs(d.dx) > d.width * .22;
    var flick = Math.abs(d.vx) > .35 && Math.abs(d.dx) > 12 && ((d.vx < 0) === (d.dx < 0));
    var target = d.anchor;
    if(far || flick){ target = Math.max(0, Math.min(slides.length - 1, d.anchor + (d.dx < 0 ? 1 : -1))); }
    if(target !== idx || target !== d.anchor) go(target, {snapBack:false});
    else go(idx, {force:true, instant:false, snapBack:true});
  }
  window.addEventListener('pointerup', function(e){ finishDrag(e, false); });
  window.addEventListener('pointercancel', function(e){ finishDrag(e, true); });
  stage.addEventListener('click', function(e){
    if(suppressClick){ suppressClick = false; e.preventDefault(); e.stopPropagation(); return; }
    if(e.target.closest && e.target.closest('button,a,summary,input,select,textarea,[role="button"],.yip-grid')) return;
    var sel = window.getSelection && String(window.getSelection()); if(sel && sel.length) return;
    var r = stage.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
    if(x < .26){ if(idx > 0) go(idx - 1); } else { if(idx < slides.length - 1) go(idx + 1); }
  });
  function bindCard(el, fn){
    if(!el) return;
    el.addEventListener('pointerdown', function(e){ e.stopPropagation(); });
    el.addEventListener('click', function(e){ e.stopPropagation(); fn(e); });
    el.addEventListener('keydown', function(e){ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); e.stopPropagation(); fn(e); } });
  }

