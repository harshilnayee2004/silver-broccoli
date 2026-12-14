/* blob.js — raymarched chrome "symbiote": signed-distance shapes that morph into one another,
   with liquid noise that swells mid-morph and settles once a shape is reached.
   API: BLOB.init(), BLOB.morphTo(name), BLOB.state (x, y, scale, ring), BLOB.SHAPES */
window.BLOB = (function(){
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MOBILE = matchMedia('(max-width: 899px)').matches || matchMedia('(pointer: coarse)').matches;
  const SHAPES = ['blob','cube','torus','shield','cross','gear','house','code','cap','bubble'];
  const state = { x: 0, y: 0, scale: 1, ring: .7, k: 1, a: 0, b: 0, goo: 0 };
  const api = { state, SHAPES, ready: false, mobile: MOBILE, reduced: RM, current: 'blob' };

  const SHAPE_BODIES = [
    // 0: liquid blob
    `return length(p) - .95;`,
    // 1: crisp cube, 3/4 view
    `p.xz *= rot(.62); p.yz *= rot(.5); return sdRBox(p, vec3(.66), .045);`,
    // 2: ring
    `p.yz *= rot(1.15); vec2 q = vec2(length(p.xz) - .78, p.y); return length(q) - .24;`,
    // 3: DRSVL — medical shield
    `vec2 q = p.xy * 1.2 - vec2(0., .48);
     float s2 = max(sdVesica(q + vec2(0., .2), 1.6, .9), q.y - .55) / 1.2;
     float d = extrude(s2 + .04, p.z, .13) - .04;
     d = max(d, -extrude(abs(s2 + .085) - .012, p.z - .17, .03));
     vec2 c = q - vec2(0., -.42);
     float plus = min(sdBox2(c, vec2(.3, .085)), sdBox2(c, vec2(.085, .3))) / 1.2;
     float pd = extrude(plus + .012, p.z - .16, .04) - .012;
     return min(d, pd);`,
    // 4: Aster Medcare — medical cross
    `float c2 = min(sdBox2(p.xy, vec2(.78, .25)), sdBox2(p.xy, vec2(.25, .78)));
     return extrude(c2 + .05, p.z, .2) - .05;`,
    // 5: MIPL — gear
    `vec2 q = p.xy; float N = 12., an = 6.2831853/N;
     float a = atan(q.y, q.x); float id2 = floor(a/an + .5);
     vec2 rq = rot(-id2*an) * q;
     float tooth = sdBox2(rq - vec2(.86, 0.), vec2(.16, .1)) - .02;
     float body = length(q) - .72;
     float g = min(body, tooth);
     g = max(g, -(length(q) - .26));
     float d = extrude(g + .03, p.z, .17) - .03;
     float hub = extrude(abs(length(q) - .42) - .035, p.z - .17, .03) - .01;
     return min(d, hub);`,
    // 6: HapSTR — house
    `p.xz *= rot(.5);
     float base = sdRBox(p - vec3(0., -.32, 0.), vec3(.58, .46, .48), .025);
     float roof2 = sdTriIso(vec2(p.x, .92 - p.y), vec2(.8, .74)) - .02;
     float roof = extrude(roof2, p.z, .54) - .02;
     float chim = sdRBox(p - vec3(.36, .66, -.18), vec3(.08, .2, .08), .015);
     float d = min(min(base, roof), chim);
     d = max(d, -sdBox(p - vec3(0., -.5, .5), vec3(.13, .26, .08)));
     d = max(d, -sdBox(p - vec3(.6, -.22, 0.), vec3(.08, .13, .14)));
     return d;`,
    // 7: skills — </>
    `vec2 q = p.xy;
     float l = min(sdSeg(q, vec2(-.38, .44), vec2(-.86, 0.)), sdSeg(q, vec2(-.86, 0.), vec2(-.38, -.44)));
     float r = min(sdSeg(q, vec2(.38, .44), vec2(.86, 0.)), sdSeg(q, vec2(.86, 0.), vec2(.38, -.44)));
     float s = sdSeg(q, vec2(.17, .56), vec2(-.17, -.56));
     float d2 = min(min(l, r), s) - .085;
     return extrude(d2 + .03, p.z, .13) - .03;`,
    // 8: experience/education — mortarboard
    `p.yz *= rot(-.42);
     vec3 q = p - vec3(0., .2, 0.); q.xz *= rot(.785);
     float board = sdRBox(q, vec3(.78, .035, .78), .02);
     float cap = sdCyl(p - vec3(0., -.06, 0.), .46, .2) - .02;
     cap = max(cap, -sdCyl(p - vec3(0., -.32, 0.), .4, .1));
     float btn = length(p - vec3(0., .26, 0.)) - .06;
     vec3 ca = vec3(0., .27, 0.), cb = vec3(.64, .02, 0.), pa = p - ca, ba = cb - ca;
     float cord = length(pa - ba*clamp(dot(pa,ba)/dot(ba,ba), 0., 1.)) - .018;
     float tassel = sdRBox(p - vec3(.64, -.18, 0.), vec3(.04, .2, .04), .03);
     return min(min(min(board, cap), btn), min(cord, tassel));`,
    // 9: contact — speech bubble
    `vec2 q = p.xy - vec2(0., .1);
     float body = sdBox2(q, vec2(.62, .36)) - .3;
     float tail = sdTriIso(vec2(q.x + .3 - (q.y + .9)*.25, -(q.y + .9)) * vec2(1., -1.), vec2(.2, .36));
     float s2 = smin(body, tail, .04);
     float d = extrude(s2 + .05, p.z, .17) - .05;
     for (int i = 0; i < 3; i++) { float x = -.38 + float(i)*.38; d = max(d, -(length(p - vec3(x, .1, .27)) - .13)); }
     return d;`
  ];

  function buildFrag(a, b){
    const single = a === b;
    return `
  precision highp float;
  uniform vec2 uRes; uniform float uTime, uK, uGoo, uScale, uRing, uPx, uYaw, uPitch;
  uniform vec2 uPos;
  varying vec2 vUv;
  #define STEPS 64

  mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
  float sdBox(vec3 p, vec3 b){ vec3 q = abs(p) - b; return length(max(q,0.)) + min(max(q.x,max(q.y,q.z)),0.); }
  float sdRBox(vec3 p, vec3 b, float r){ return sdBox(p, b - r) - r; }
  float sdBox2(vec2 p, vec2 b){ vec2 d = abs(p) - b; return length(max(d,0.)) + min(max(d.x,d.y),0.); }
  float extrude(float d2, float z, float h){ vec2 w = vec2(d2, abs(z) - h); return min(max(w.x,w.y),0.) + length(max(w,0.)); }
  float sdSeg(vec2 p, vec2 a, vec2 b){ vec2 pa = p-a, ba = b-a; float h = clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa - ba*h); }
  float sdVesica(vec2 p, float r, float d){ p = abs(p); float b = sqrt(r*r - d*d);
    return ((p.y - b)*d > p.x*b) ? length(p - vec2(0., b)) : length(p - vec2(-d, 0.)) - r; }
  float sdTriIso(vec2 p, vec2 q){ p.x = abs(p.x);
    vec2 a = p - q*clamp(dot(p,q)/dot(q,q), 0., 1.); vec2 b = p - q*vec2(clamp(p.x/q.x, 0., 1.), 1.);
    float s = -sign(q.y); vec2 d = min(vec2(dot(a,a), s*(p.x*q.y - p.y*q.x)), vec2(dot(b,b), s*(p.y - q.y)));
    return -sqrt(d.x)*sign(d.y); }
  float sdCyl(vec3 p, float r, float h){ vec2 d = abs(vec2(length(p.xz), p.y)) - vec2(r, h); return min(max(d.x,d.y),0.) + length(max(d,0.)); }
  float smin(float a, float b, float k){ float h = clamp(.5 + .5*(b-a)/k, 0., 1.); return mix(b, a, h) - k*h*(1.-h); }

  float shapeA(vec3 p){ ${SHAPE_BODIES[a]} }
  ${single ? '' : `float shapeB(vec3 p){ ${SHAPE_BODIES[b]} }`}

  float goo(vec3 p, float t){
    return sin(p.x*3.1 + t*1.3) * sin(p.y*2.7 - t*1.1) * sin(p.z*3.3 + t*.9)
         + .5 * sin(p.x*6.3 - t*1.7 + p.z*2.) * sin(p.y*5.9 + t*1.4);
  }
  mat3 R;
  float map(vec3 pw){
    vec3 p = R * ((pw - vec3(uPos, 0.)) / uScale);
    ${single
      ? `float d = shapeA(p); float k = 1.; float live = ${a === 0 ? '1.' : '0.'};`
      : `float a = shapeA(p), b = shapeB(p); float k = uK; float d = mix(a, b, k);
         float live = ${a === 0 ? '(1.-k)' : '0.'} + ${b === 0 ? 'k' : '0.'};`}
    float mid = sin(3.14159 * k);
    float n = goo(p*1.1, uTime);
    float tendril = pow(max(goo(p*2.3 + 3., uTime*1.4), 0.), 3.);
    d -= (live*.11 + .006) * n + uGoo * (mid*.16*n + mid*.22*tendril);
    return d * uScale * .72;
  }
  vec3 normalAt(vec3 p, float e){
    vec2 h = vec2(1., -1.) * e;
    return normalize(h.xyy*map(p + h.xyy) + h.yyx*map(p + h.yyx) + h.yxy*map(p + h.yxy) + h.xxx*map(p + h.xxx));
  }
  vec3 env(vec3 r){
    float y = r.y;
    vec3 c = mix(vec3(.006), vec3(.05), smoothstep(-.6, .1, y));
    c += vec3(.42) * smoothstep(-.06, .06, y + r.x*.55 - .05) * smoothstep(-.2, .6, r.z);
    c += vec3(.12) * smoothstep(.6, 1., r.z);
    c += vec3(.9) * smoothstep(.5, .85, y);
    c += vec3(.8) * smoothstep(.62, .85, r.x) * smoothstep(.6, .3, abs(y - .05));
    c += vec3(.14, .32, 1.) * 1.1 * smoothstep(.55, .85, -r.x) * smoothstep(.55, .25, abs(y + .02));
    c += vec3(.04, .09, .3) * smoothstep(-.25, -.9, y) * .5;
    return c;
  }
  void main(){
    vec2 ndc = vUv*2. - 1.;
    float asp = uRes.x / uRes.y, tf = tan(radians(17.5));
    vec3 ro = vec3(0., 0., 8.);
    vec3 rd = normalize(vec3(ndc.x*asp*tf, ndc.y*tf, -1.));
    float cy = cos(uYaw), sy = sin(uYaw), cp = cos(uPitch), sp = sin(uPitch);
    R = mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy) * mat3(1., 0., 0., 0., cp, sp, 0., -sp, cp);
    vec3 C = vec3(uPos, 0.);
    float rad = 1.55 * uScale;
    vec3 oc = ro - C; float bq = dot(oc, rd), cq = dot(oc, oc) - rad*rad, disc = bq*bq - cq;
    vec4 outc = vec4(0.);
    float tHit = 1e9;
    if (disc > 0.) {
      float t = max(-bq - sqrt(disc), 0.), tEnd = -bq + sqrt(disc);
      float dmin = 1e9, tmin = t; bool hit = false;
      for (int i = 0; i < STEPS; i++) {
        vec3 p = ro + rd*t; float d = map(p);
        float pr = uPx * t;
        if (d < dmin) { dmin = d; tmin = t; }
        if (d < pr*.5) { hit = true; break; }
        t += d; if (t > tEnd) break;
      }
      float pr = uPx * tmin;
      float cov = hit ? 1. : 1. - smoothstep(0., pr*1.4, dmin);
      if (cov > 0.) {
        float ts = hit ? t : tmin;
        vec3 p = ro + rd*ts; vec3 n = normalAt(p, max(.0015, pr*.6));
        vec3 rf = normalize(reflect(rd, n) + (p - C) / uScale * .32);
        float fres = pow(1. - max(dot(-rd, n), 0.), 4.);
        vec3 col = env(rf) * (.62 + .38*fres) + vec3(.01);
        float ao = clamp(map(p + n*.06*uScale) / (.06*uScale*.72), 0., 1.);
        col *= .55 + .45*ao;
        col = col / (1. + col*.25);
        col = pow(col, vec3(1./1.45));
        outc = vec4(col*cov, cov);
        tHit = ts;
      }
    }
    if (uRing > .001) {
      vec3 nr = normalize(vec3(0., cos(1.3), sin(1.3)));
      float den = dot(rd, nr);
      if (abs(den) > 1e-4) {
        float tr = dot(C - ro, nr) / den;
        if (tr > 0.) {
          float r = length(ro + rd*tr - C) / uScale;
          float w = uPx * tr / uScale * 1.1;
          float line = (1. - smoothstep(w*.3, w*1.4, abs(r - 1.62))) * uRing;
          float front = tr < tHit ? 1. : 0.;
          vec3 rc = vec3(.18, .36, 1.) * line;
          outc = front > .5 ? vec4(rc + outc.rgb*(1. - line), max(outc.a, line)) : vec4(outc.rgb + rc*(1. - outc.a), outc.a + line*(1. - outc.a));
        }
      }
    }
    gl_FragColor = outc;
  }`;
  }

  api.init = function(){
    if (api.started) return; api.started = true;
    const canvas = document.getElementById('gl');
    const gl = canvas && (canvas.getContext('webgl', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' })
      || canvas.getContext('experimental-webgl', { antialias: false, alpha: true, premultipliedAlpha: true }));
    if (!gl) { canvas && canvas.remove(); return; }

    const BASE = Math.min(devicePixelRatio || 1, 1.5);
    let dpr = BASE, uPx = .001;
    const VERT = 'attribute vec2 p; varying vec2 vUv; void main(){ vUv = p*.5 + .5; gl_Position = vec4(p, 0., 1.); }';

    function compile(type, src){
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    }
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const progs = new Map();
    const UNI = ['uRes','uTime','uK','uGoo','uScale','uRing','uPx','uYaw','uPitch','uPos'];
    function getProg(a, b){
      const key = a === b ? String(a) : a + ':' + b;
      let entry = progs.get(key);
      if (!entry) {
        const fs = compile(gl.FRAGMENT_SHADER, buildFrag(a, b));
        const prog = gl.createProgram();
        gl.attachShader(prog, vs); gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        const loc = {};
        for (const u of UNI) loc[u] = gl.getUniformLocation(prog, u);
        const pAttr = gl.getAttribLocation(prog, 'p');
        entry = { prog, loc, pAttr };
        progs.set(key, entry);
      }
      return entry;
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
    gl.clearColor(0, 0, 0, 0);

    const mouse = {x:0, y:0, tx:0, ty:0};
    addEventListener('pointermove', e => { mouse.tx = e.clientX/innerWidth*2-1; mouse.ty = -(e.clientY/innerHeight)*2+1; }, {passive:true});
    function resize(){
      canvas.width = Math.max(1, Math.round(innerWidth * dpr));
      canvas.height = Math.max(1, Math.round(innerHeight * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
      uPx = 2*Math.tan(17.5*Math.PI/180)/innerHeight;
    }
    addEventListener('resize', resize); resize();

    let visible = !document.hidden, inView = true, paused = false, last = performance.now(), slow = 0, yaw = 0, pitch = 0, rafId = 0, timerId = 0; const t0 = performance.now();
    let throttleMs = 0;
    function canRun(){ return !RM && visible && inView && !paused; }
    function kick(){
      if (!canRun() || rafId || timerId) return;
      last = performance.now();
      if (throttleMs > 0) timerId = setTimeout(() => { timerId = 0; if (canRun()) rafId = requestAnimationFrame(frame); }, throttleMs);
      else rafId = requestAnimationFrame(frame);
    }
    document.addEventListener('visibilitychange', () => { visible = !document.hidden; kick(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(es => { inView = es[0].isIntersecting; kick(); }, {threshold: 0.01}).observe(canvas);
    }
    api.setPaused = p => { paused = !!p; if (!paused) kick(); };
    function render(now){
      const t = RM ? 1.5 : (now - t0)/1000, S = state;
      mouse.x += (mouse.tx - mouse.x)*.06; mouse.y += (mouse.ty - mouse.y)*.06;
      const spin = (S.b === 2 || S.b === 5) ? t*.25 : 0;
      const ty = (RM ? 0 : Math.sin(t*.45)*.28) + mouse.x*.35, tp = (RM ? 0 : Math.sin(t*.37)*.1) - mouse.y*.25;
      yaw += (ty - yaw)*.08; pitch += (tp - pitch)*.08;

      const e = getProg(S.k >= .999 ? S.b : S.a, S.b);
      gl.useProgram(e.prog);
      gl.enableVertexAttribArray(e.pAttr);
      gl.vertexAttribPointer(e.pAttr, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(e.loc.uRes, innerWidth, innerHeight);
      gl.uniform1f(e.loc.uTime, t);
      gl.uniform1f(e.loc.uK, S.k);
      gl.uniform1f(e.loc.uGoo, S.goo);
      gl.uniform1f(e.loc.uScale, S.scale);
      gl.uniform1f(e.loc.uRing, S.ring);
      gl.uniform1f(e.loc.uPx, uPx);
      gl.uniform1f(e.loc.uYaw, yaw + spin*0);
      gl.uniform1f(e.loc.uPitch, pitch);
      gl.uniform2f(e.loc.uPos, S.x + mouse.x*.1, S.y + mouse.y*.08);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    function frame(now){
      rafId = 0;
      if (!canRun()) return;
      const dt = now - last; last = now;
      const r0 = performance.now();
      render(now);
      const rMs = performance.now() - r0;
      if (rMs > 28 || dt > 40) slow += (rMs > 45 ? 12 : 2); else slow = Math.max(0, slow - .4);
      if (rMs > 30) throttleMs = Math.min(240, Math.round(rMs * 2));
      if (slow > 20 && dpr > .5){ dpr = Math.max(.5, dpr * .7); resize(); slow = 0; }
      kick();
    }
    api.render = () => render(performance.now());
    if (RM) { addEventListener('scroll', () => requestAnimationFrame(api.render), {passive:true}); addEventListener('resize', () => api.render()); }
    getProg(state.a, state.b);
    requestAnimationFrame(() => {
      const f0 = performance.now();
      render(f0);
      const firstMs = performance.now() - f0;
      if (firstMs > 28) {
        dpr = Math.max(.5, dpr * .5); resize();
        throttleMs = Math.min(240, Math.round(firstMs * 2));
      }
      canvas.classList.add('on'); api.ready = true;
      kick();
    });
  };

  // morph: one easing language (expo.out), noise swells mid-morph then settles
  let tw;
  api.morphTo = function(name){
    const id = SHAPES.indexOf(name); if (id < 0 || name === api.current) return;
    api.current = name;
    const S = state;
    if (S.k >= .5) S.a = S.b;            // carry over whichever shape dominates now
    S.b = id; S.k = 0;
    if (RM || !window.gsap) { S.a = id; S.k = 1; S.goo = 0; api.render && api.render(); return; }
    tw && tw.kill();
    tw = gsap.timeline()
      .to(S, {k: 1, duration: 1.5, ease: 'expo.out'}, 0)
      .fromTo(S, {goo: 1}, {goo: 0, duration: 1.7, ease: 'expo.out'}, 0);
  };
  return api;
})();
