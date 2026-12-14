(() => {
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = matchMedia('(hover:hover) and (pointer:fine)').matches;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const B = window.BLOB, S = B.state, MOB = B.mobile;
  const EASE = 'expo.out';
  $('#yr').textContent = new Date().getFullYear();

  // ---------- where the object sits per section (hero, intro, work, skills, about, contact) ----------
  const T = MOB ? [
    {x:0,    y:.12,  scale:.42, ring:.7},
    {x:.15,  y:0,    scale:.54, ring:0},
    {x:0,    y:0,    scale:.58, ring:0},
    {x:0,    y:0,    scale:.56, ring:0},
    {x:0,    y:0,    scale:.56, ring:0},
    {x:0,    y:.95,  scale:.44, ring:.5},
  ] : [
    {x:2.15, y:.1,   scale:1.0, ring:.7},
    {x:2.6,  y:-.3,  scale:.72, ring:0},
    {x:3.05, y:0,    scale:.7,  ring:0},
    {x:3.0,  y:0,    scale:.68, ring:0},
    {x:3.0,  y:0,    scale:.68, ring:0},
    {x:1.95, y:.35,  scale:1.02,ring:.5},
  ];
  Object.assign(S, T[0]);

  // ---------- header scroll blur ----------
  const bar = $('#bar'), gl = $('#gl');
  const syncBar = () => bar && bar.classList.toggle('scrolled', (window.scrollY || document.documentElement.scrollTop) > 40);
  syncBar();
  addEventListener('scroll', syncBar, {passive: true});

  // ---------- name: split into letters ----------
  const fontsReady = (document.fonts && document.fonts.load) ? Promise.all([document.fonts.load('800 100px "Syne"'), document.fonts.ready]).catch(()=>{}) : Promise.resolve();
  $$('.name .nl').forEach(l => { const em = l.querySelector('em'); const txt = l.firstChild.textContent;
    l.innerHTML = [...txt].map(c => `<span class="c">${c}</span>`).join('') + (em ? '<span class="c"><em>.</em></span>' : ''); });

  const nameEl = $('.name');
  function fitName(){
    const curFs = parseFloat(getComputedStyle(nameEl).fontSize) || 100;
    const w = Math.max(...[...nameEl.querySelectorAll('.nl')].map(l => { const cs = l.querySelectorAll('.c'); return cs[cs.length-1].getBoundingClientRect().right - cs[0].getBoundingClientRect().left; }));
    let fs = curFs * nameEl.clientWidth / w * .98;
    if (!MOB) fs = Math.min(fs, innerHeight * .26);
    if (Math.abs(fs - curFs) > 1) nameEl.style.fontSize = fs.toFixed(1) + 'px';
  }
  fontsReady.then(fitName);
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', fitName);
  addEventListener('resize', fitName);

  // ---------- which shape belongs to where the reader is ----------
  const secs = $$('[data-shape]'), projEls = $$('.proj');
  let hoverShape = null, lastShape = 'blob';
  function activeShape(){
    if (hoverShape) return hoverShape;
    const mid = innerHeight * .5;
    let sec = secs[0];
    for (const el of secs) { const r = el.getBoundingClientRect(); if (r.top <= mid) sec = el; }
    if (MOB && gl) {
      gl.classList.toggle('mob-dim', sec.id !== 'top' && sec.id !== 'contact');
    }
    if (sec.id === 'work') {
      let best = null, bd = 1e9;
      for (const p of projEls) { const r = p.getBoundingClientRect(); const c = (r.top + r.bottom)/2, d = Math.abs(c - mid);
        if (r.top < mid + 40 && r.bottom > mid - 40 && d < bd) { bd = d; best = p; } }
      projEls.forEach(p => p.classList.toggle('focus', p === best));
      return best ? best.dataset.p : 'torus';
    }
    projEls.forEach(p => p.classList.remove('focus'));
    return sec.dataset.shape;
  }
  function updateShape(){ const s = activeShape(); if (s !== lastShape) { lastShape = s; B.morphTo(s); } }
  window.__activeShape = () => lastShape;

  // ---------- terminal (subtle) ----------
  const term = $('#term'), outEl = $('#termOut'), inp = $('#termIn'); let lenis, lastFocus;
  const print = (t, c) => { const d = document.createElement('div'); if (c) d.className = c; d.textContent = t; outEl.appendChild(d); outEl.scrollTop = outEl.scrollHeight; };
  const go = s => { closeTerm(); lenis ? lenis.scrollTo(s, {duration: 1.6}) : $(s).scrollIntoView(); };
  const ext = (u, l) => { print('→ ' + l, 'b'); open(u, '_blank', 'noopener'); };
  const CMD = {
    help: () => print('work  skills  about  contact  email  github  linkedin  morph  clear'),
    whoami: () => print('Harshil Nayee — Full Stack Developer (MERN) · AI & GenAI Integration. Ahmedabad.'),
    work: () => go('#work'), skills: () => go('#skills'), about: () => go('#about'), contact: () => go('#contact'),
    email: () => { print('→ harshilnayee2004@gmail.com', 'b'); location.href = 'mailto:harshilnayee2004@gmail.com'; },
    github: () => ext('https://github.com/harshilnayee2004', 'github.com/harshilnayee2004'),
    linkedin: () => ext('https://linkedin.com/in/harshil-nayee-cse2004', 'linkedin'),
    drsvl: () => ext('https://drsvl.vercel.app', 'drsvl.vercel.app'), mipl: () => ext('https://miplsolns.com', 'miplsolns.com'), hapstr: () => ext('https://hapstr.xyz', 'hapstr.xyz'),
    morph: () => { print(B.SHAPES.join(' → '), 'b'); B.SHAPES.forEach((n, i) => setTimeout(() => { hoverShape = n; B.morphTo(n); if (i === B.SHAPES.length - 1) setTimeout(() => { hoverShape = null; updateShape(); }, 1400); }, i*1400)); },
    clear: () => outEl.innerHTML = '', exit: () => closeTerm(),
  };
  function openTerm(){ if (!term.hidden) return; lastFocus = document.activeElement; term.hidden = false; lenis && lenis.stop(); if (!outEl.childElementCount) print('type help'); inp.focus(); }
  function closeTerm(){ term.hidden = true; lenis && lenis.start(); lastFocus && lastFocus.focus && lastFocus.focus(); }
  $('#cmdOpen').addEventListener('click', openTerm);
  addEventListener('keydown', e => {
    if (e.key === '/' && term.hidden && !/input|textarea/i.test(document.activeElement.tagName)) { e.preventDefault(); openTerm(); }
    else if (e.key === 'Escape' && !term.hidden) closeTerm();
  });
  document.addEventListener('pointerdown', e => { if (!term.hidden && !term.contains(e.target) && e.target.id !== 'cmdOpen') closeTerm(); });
  inp.addEventListener('keydown', e => { if (e.key !== 'Enter') return; const v = inp.value.trim().toLowerCase(); inp.value = ''; if (!v) return;
    print('› ' + v, 'u'); (CMD[v.split(' ')[0]] || (() => print('unknown: ' + v)))(); });

  // ---------- cursor ----------
  if (FINE) {
    document.body.classList.add('cur'); const c = $('.cursor'); let x = -100, y = -100, cx = x, cy = y;
    addEventListener('pointermove', e => { x = e.clientX; y = e.clientY; }, {passive:true});
    (function l(){ const k = RM ? 1 : .22; cx += (x-cx)*k; cy += (y-cy)*k; c.style.transform = `translate3d(${cx}px,${cy}px,0)`; requestAnimationFrame(l); })();
    $$('a,button').forEach(el => { el.addEventListener('pointerenter', () => c.classList.add('big')); el.addEventListener('pointerleave', () => c.classList.remove('big')); });
  }

  // ---------- start the 3D after first paint ----------
  const idle = window.requestIdleCallback || (f => setTimeout(f, 50));
  addEventListener('load', () => fontsReady.then(() => setTimeout(() => idle(() => { try { B.init(); } catch (e) { console.warn(e); } }, {timeout: 800}), 300)));

  if (RM) {
    const place = () => { const i = Math.max(0, secs.findIndex(el => el.getBoundingClientRect().top > innerHeight*.5) - 1); Object.assign(S, T[i < 0 ? secs.length - 1 : i]); updateShape(); B.render && B.render(); };
    addEventListener('scroll', place, {passive:true}); addEventListener('load', () => setTimeout(place, 400));
    if (FINE) projEls.forEach(p => { p.addEventListener('pointerenter', () => { hoverShape = p.dataset.p; updateShape(); }); p.addEventListener('pointerleave', () => { hoverShape = null; updateShape(); }); });
    return;
  }

  // ---------- motion ----------
  function initMotion(){
    if (initMotion.done) return; initMotion.done = true;
    gsap.registerPlugin(ScrollTrigger);
    lenis = new Lenis({lerp: .09});
    lenis.on('scroll', () => { ScrollTrigger.update(); syncBar(); });
    gsap.ticker.add(t => lenis.raf(t*1000)); gsap.ticker.lagSmoothing(0);
    $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => { const h = a.getAttribute('href'); if (h.length > 1) { e.preventDefault(); lenis.scrollTo(h, {duration: 1.6}); } }));

    let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => ScrollTrigger.refresh(), 200); });
    gsap.ticker.add(updateShape);

    // split words into masked spans (one reveal language everywhere)
    const splitWords = el => { const txt = el.innerHTML.trim(); el.innerHTML = txt.split(/\s+/).map(w => `<span class="ln" style="display:inline-block"><span>${w}</span></span>`).join(' '); return el.querySelectorAll('.ln>span'); };
    const reveal = (targets, trigger, extra = {}) => gsap.from(targets, Object.assign({yPercent: 105, duration: 1.1, ease: EASE, stagger: .04, scrollTrigger: {trigger, start: 'top 85%'}}, extra));
    const rise = (targets, trigger, extra = {}) => gsap.from(targets, Object.assign({y: 28, opacity: 0, duration: 1.1, ease: EASE, stagger: .06, scrollTrigger: {trigger, start: 'top 88%'}}, extra));

    // hero text paints immediately; only scrub-fade on scroll
    gsap.to('.name', {yPercent: -18, opacity: 0, ease: 'none', scrollTrigger: {trigger: '.hero', start: 'top top', end: '80% top', scrub: true}});
    gsap.to('.hero-foot', {y: -60, opacity: 0, ease: 'none', scrollTrigger: {trigger: '.hero', start: 'top top', end: '60% top', scrub: true}});

    // section reveals
    reveal(splitWords($('.lead')), '.lead', {stagger: .025});
    rise('.stats li', '.stats');
    $$('.label').forEach(l => rise(l, l));
    setTimeout(() => {
      $$('.proj').forEach(p => rise(p.querySelectorAll('.p-n,.p-name,.p-line,.p-stack,.p-tag'), p, {stagger: .05}));
      $$('.sk>div').forEach(d => rise(d, d));
      $$('.rows li').forEach(d => rise(d, d));
      rise('.certs', '.certs');
      reveal('.big .ln>span', '.big', {stagger: .08, duration: 1.3});
      rise('.mail, .reply-note, .links li, .foot', '.mail', {stagger: .06});

      // counters
      $$('.stats b').forEach(b => { const o = {v: 0}, n = +b.dataset.count, pfx = b.dataset.prefix || ''; gsap.to(o, {v: n, duration: 1.8, ease: EASE, onUpdate: () => b.textContent = pfx + Math.round(o.v).toLocaleString('en-US'), scrollTrigger: {trigger: b, start: 'top 90%', once: true}}); });

      // object position handoffs between sections — scrubbed, same easing
      secs.forEach((sec, i) => { if (!i) return;
        gsap.fromTo(S, {...T[i-1]}, {...T[i], ease: 'power2.inOut', immediateRender: false,
          scrollTrigger: {trigger: sec, start: 'top 95%', end: 'top 30%', scrub: 1.2}}); });

      // hovering (mouse) or tapping (touch) a project morphs the object into it
      projEls.forEach(p => {
        p.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' || FINE) hoverShape = p.dataset.p; });
        p.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' || FINE) hoverShape = null; });
        p.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') hoverShape = p.dataset.p; });
      });
      if (!FINE) addEventListener('scroll', () => { hoverShape = null; }, {passive: true});

      ScrollTrigger.sort(); ScrollTrigger.refresh();
    }, 30);
  }
  idle(() => initMotion(), {timeout: 200});
})();
