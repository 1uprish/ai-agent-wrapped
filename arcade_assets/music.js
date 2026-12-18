/* interaction music — a generated 30s loop bed + a musical note for every interactive clicker.
   Off by default; tapping Music turns it on (remembered in localStorage) and audio unlocks on that gesture. */
(function(){
  var btn = document.getElementById('musicBtn'), audio = document.getElementById('bgMusic');
  if(!btn || !audio) return;
  var dataEl = document.getElementById('musicData'), audioLoaded = false;
  function ensureAudio(){
    if(audioLoaded) return true;
    if(!dataEl) return false;
    var b64 = (dataEl.textContent || '').replace(/\s+/g, '');
    if(!b64) return false;
    audio.src = 'data:audio/mp4;base64,' + b64;
    try{ window.__wrappedMusicSrc = audio.src; }catch(e){}
    try{ audio.load(); }catch(e){}
    audioLoaded = true;
    try{ dataEl.parentNode.removeChild(dataEl); dataEl = null; }catch(e){}
    return true;
  }
  var ac = null, enabled = false, started = false, ducked = false, fadeTimer = 0, lastIdx = null, lastNoteAt = 0;
  var MUSIC_VOL = 0.28, STORE_KEY = 'ai-agent-wrapped-music-muted';
  try{ if(localStorage.getItem(STORE_KEY) === '0') enabled = true; }catch(e){}
  function rememberMuted(){ try{ localStorage.setItem(STORE_KEY, enabled ? '0' : '1'); }catch(e){} }
  var NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51]; // C major pentatonic, two octaves
  var note = 0;
  var clock = (window.performance && performance.now) ? function(){ return performance.now(); } : function(){ return Date.now(); };

  function ensureCtx(){
    if(ac) return ac;
    var AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return null;
    try{ ac = new AC(); }catch(e){ ac = null; }
    return ac;
  }
  function resumeCtx(){
    if(ac && ac.state === 'suspended'){ try{ ac.resume(); }catch(e){} }
  }
  function tone(freq, at, dur, type, vol){
    if(!ac) return;
    try{
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, at);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g); g.connect(ac.destination);
      o.start(at); o.stop(at + dur + 0.04);
    }catch(e){}
  }
  function ready(kind){
    if(!enabled || !started || ducked || document.hidden) return false;
    if(!ensureCtx()) return false;
    resumeCtx();
    return true;
  }
  function at(){ return ac.currentTime + 0.014; }
  function pluck(deg, vol, type){
    tone(NOTES[((deg % 8) + 8) % 8], at(), 0.18, type || 'triangle', vol || 0.036);
  }
  function chime(deg, up){
    var f = NOTES[((deg % 8) + 8) % 8];
    tone(f, at(), 0.24, 'sine', 0.05);
    tone(f * (up || 1.5), at() + 0.07, 0.28, 'triangle', 0.024);
  }
  function arp(degs, step, dur, vol, type, octave){
    var t = at(), mul = octave || 1;
    degs.forEach(function(d, i){ tone(NOTES[((d % 8) + 8) % 8] * mul, t + i * (step || 0.065), dur || 0.28, type || 'sine', vol || 0.036); });
  }
  function cue(kind, data){
    if(kind === 'tap'){
      if(!ready()) return;
      pluck(note, 0.036); note = (note + 1) % 8;
    } else if(kind === 'next'){
      if(!ready()) return;
      chime(note % 5, 1.5); note = (note + 1) % 5;
    } else if(kind === 'prev'){
      if(!ready()) return;
      note = (note + 4) % 5; chime(note, 1.25);
    } else if(kind === 'done'){
      if(!ready()) return;
      arp([0, 2, 4, 7], 0.075, 0.26, 0.038, 'sine', 2);
    } else if(kind === 'shared'){
      if(!ready()) return;
      arp([0, 2, 4, 5, 7], 0.058, 0.3, 0.036, 'sine', 2);
    } else if(kind === 'coin'){
      if(!ready()) return;
      var t = at();
      tone(NOTES[5] * 2, t, 0.07, 'triangle', 0.036);
      tone(NOTES[7] * 2, t + 0.055, 0.16, 'triangle', 0.036);
    } else if(kind === 'mode'){
      if(!ready()) return;
      if(data === 'picture') arp([4, 6, 7], 0.06, 0.2, 0.036, 'triangle', 1);
      else arp([2, 3, 5], 0.06, 0.2, 0.036, 'triangle', 1);
    } else if(kind === 'trait'){
      if(!ready()) return;
      var i = Math.max(0, Math.min(7, data | 0));
      pluck(i, 0.05, 'triangle');
      tone(NOTES[i] * 1.5, at() + 0.03, 0.2, 'sine', 0.026);
    } else if(kind === 'year'){
      if(!ready()) return;
      var y = Math.max(0, data | 0);
      var tt = at();
      tone(NOTES[(y + 1) % 8], tt, 0.26, 'sine', 0.04);
      tone(NOTES[(y + 3) % 8] * 1.5, tt + 0.04, 0.24, 'triangle', 0.024);
    } else if(kind === 'answer'){
      if(!ready()) return;
      if(data === 'over') arp([2, 4, 6], 0.06, 0.24, 0.042, 'sine', 1);
      else arp([4, 2, 0], 0.07, 0.24, 0.038, 'sine', 1);
    } else if(kind === 'toggle'){
      if(!ready()) return;
      if(data === 'hidden') arp([4, 2, 0], 0.055, 0.2, 0.034, 'triangle', 1);
      else arp([0, 2, 4], 0.055, 0.2, 0.034, 'triangle', 1);
    } else if(kind === 'note'){
      if(!ready()) return;
      var now = clock(); if(now - lastNoteAt < 55) return; lastNoteAt = now;
      var total = Math.max(1, data.total || 8), frac = Math.max(0, Math.min(1, (data.index || 0) / Math.max(1, total - 1)));
      var deg = Math.round(frac * 7);
      pluck(deg, 0.044, 'triangle');
      tone(NOTES[deg] * 1.5, at() + 0.015, 0.14, 'sine', 0.02);
    } else if(kind === 'tick'){
      if(!ready()) return;
      var s = Math.max(0, Math.min(7, (data && data.step) || 0));
      tone(NOTES[s] * 2, at(), 0.06, 'sine', 0.02);
    }
  }

  function fadeTo(target, dur, done){
    if(fadeTimer){ clearInterval(fadeTimer); fadeTimer = 0; }
    var from = audio.volume, t0 = clock();
    target = Math.max(0, Math.min(1, target));
    if(dur <= 0 || !isFinite(from)){ audio.volume = target; if(done) done(); return; }
    fadeTimer = setInterval(function(){
      var p = Math.min(1, (clock() - t0) / dur);
      var e = 1 - Math.pow(1 - p, 3);
      try{ audio.volume = Math.max(0, Math.min(1, from + (target - from) * e)); }catch(err){}
      if(p >= 1){ clearInterval(fadeTimer); fadeTimer = 0; if(done) done(); }
    }, 20);
  }
  function startMusic(){
    if(!enabled || !started || ducked || document.hidden) return;
    if(!ensureAudio()) return;
    if(!audio.paused){ fadeTo(MUSIC_VOL, 260); return; }
    try{ audio.volume = 0; }catch(e){}
    var p = audio.play();
    if(p && p.catch){
      p.catch(function(){
        if(enabled){ enabled = false; apply(); try{ audio.pause(); }catch(e){} }
      });
    }
    fadeTo(MUSIC_VOL, 460);
  }
  function stopMusic(){
    fadeTo(0, 190, function(){ try{ audio.pause(); }catch(e){} });
  }
  function apply(){
    btn.classList.toggle('on', enabled);
    btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    btn.setAttribute('aria-label', enabled ? 'Turn interaction music off' : 'Turn interaction music on');
  }
  function unlock(e){
    if(started) return;
    if(e && e.target && e.target.closest && e.target.closest('#musicBtn')) return;
    started = true;
    ensureCtx(); resumeCtx();
    if(enabled) startMusic();
  }
  // First gesture anywhere unlocks audio (capture listeners run before the app's handlers)
  document.addEventListener('pointerdown', unlock, true);
  document.addEventListener('touchstart', unlock, {capture:true, passive:true});
  document.addEventListener('keydown', unlock, true);
  document.addEventListener('click', unlock, true);

  btn.addEventListener('click', function(e){
    e.stopPropagation();
    enabled = !enabled;
    apply();
    rememberMuted();
    if(enabled){
      started = true;
      ensureCtx(); resumeCtx();
      startMusic();
      arp([0, 2, 4, 7], 0.065, 0.24, 0.036, 'sine', 2);
    } else {
      stopMusic();
    }
  });
  document.addEventListener('visibilitychange', function(){
    if(document.hidden){ stopMusic(); }
    else if(enabled && started && !ducked){ startMusic(); }
  });
  // while a clip is recording, live sound ducks out (the exported clip gets its own music bed mixed in)
  document.addEventListener('wrapped:recording', function(e){
    ducked = !!(e && e.detail);
    if(ducked){ stopMusic(); }
    else if(enabled && started){ startMusic(); }
  });
  document.addEventListener('wrapped:shared', function(){ cue('shared'); });
  document.addEventListener('wrapped:done', function(){ cue('done'); });
  document.addEventListener('wrapped:tick', function(e){ cue('tick', e.detail); });
  document.addEventListener('wrapped:note', function(e){ cue('note', e.detail || {}); });
  document.addEventListener('wrapped:mode', function(e){ cue('mode', e && e.detail && e.detail.mode); });

  // Every clicker gets its own note. Specific families first; generic button clickers fall through to a pentatonic pluck.
  document.addEventListener('click', function(e){
    var t = e.target;
    if(!enabled || !started || !t || !t.closest) return;
    var b = t.closest('button, [role="button"], a');
    if(!b || b === btn || b.closest('.hud-bottom') || b.closest('.music-btn')) return;
    if(b.closest('.hc') || b.closest('.twr') || b.closest('.share-tab')) return; // these emit wrapped:note / wrapped:mode events
    if(b.id === 'ptBuy'){ cue('coin'); return; }
    if(b.classList.contains('pr-badge')){
      var badges = b.parentNode ? Array.prototype.slice.call(b.parentNode.querySelectorAll('.pr-badge')) : [b];
      cue('trait', badges.indexOf(b)); return;
    }
    if(b.classList.contains('tm-tab')){
      var tabs = b.parentNode ? Array.prototype.slice.call(b.parentNode.querySelectorAll('.tm-tab')) : [b];
      cue('year', tabs.indexOf(b)); return;
    }
    if(b.classList.contains('hbtn')){ cue('answer', b.getAttribute('data-ans')); return; }
    if(b.classList.contains('corp-toggle')){ cue('toggle', b.getAttribute('aria-pressed') === 'true' ? 'hidden' : 'shown'); return; }
    cue('tap');
  }, true);

  // Slide-change cue via the HUD counter (covers buttons, keyboard, swipe and deep links)
  var countEl = document.getElementById('hudCount');
  if(countEl){
    function readIdx(){ var m = /^(\d+)/.exec(countEl.textContent || ''); return m ? parseInt(m[1], 10) : 1; }
    lastIdx = readIdx();
    if(typeof MutationObserver !== 'undefined'){
      var obs = new MutationObserver(function(){
        var now = readIdx();
        if(now !== lastIdx){ cue(now > lastIdx ? 'next' : 'prev'); lastIdx = now; }
      });
      obs.observe(countEl, {childList:true, characterData:true, subtree:true});
    }
  }
  apply();
})();
