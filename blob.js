/* blob.js — raymarched Venom-style symbiote.
   Signed-distance shapes morph into one another. The hero blob is a wet,
   obsidian liquid with cobalt rim light. On fine-pointer desktops, hovering
   the mesh itself (3D ray hit) pulls tendrils toward the contact point.
   API: BLOB.init(), BLOB.morphTo(name), BLOB.dispose(), BLOB.state, BLOB.SHAPES */
window.BLOB = (function(){
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MOBILE = matchMedia('(max-width: 899px)').matches || matchMedia('(pointer: coarse)').matches;
  const FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const SHAPES = ['blob','cube','torus','shield','cross','gear','house','code','cap','bubble'];
  const state = { x: 0, y: 0, scale: 1, ring: .7, k: 1, a: 0, b: 0, goo: 0 };
  const api = { state, SHAPES, ready: false, mobile: MOBILE, reduced: RM, fine: FINE, current: 'blob' };

  const FRAG = `
  precision highp float;
  uniform vec2 uRes; uniform float uTime, uK, uGoo, uScale, uRing, uPx, uYaw, uPitch;
  uniform float uHover, uPress, uLive;
  uniform int uA, uB; uniform vec2 uPos; uniform vec3 uHit, uPull;
  varying vec2 vUv;
  #define STEPS ${MOBILE ? 64 : 88}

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
  float sdSpike(vec3 p, vec3 o, vec3 dir, float len, float r0, float r1){
    vec3 pa = p - o; float h = clamp(dot(pa, dir), 0., len); float r = mix(r0, r1, h / max(len, 1e-4));
    return length(pa - dir * h) - r;
  }

  float shape(int id, vec3 p){
    if (id == 0) { // liquid blob
      return length(p) - .95;
    } else if (id == 1) { // crisp cube, 3/4 view
      p.xz *= rot(.62); p.yz *= rot(.5);
      return sdRBox(p, vec3(.66), .045);
    } else if (id == 2) { // ring
      p.yz *= rot(1.15);
      vec2 q = vec2(length(p.xz) - .78, p.y); return length(q) - .24;
    } else if (id == 3) { // DRSVL — medical shield
      vec2 q = p.xy * 1.2 - vec2(0., .48);
      float s2 = max(sdVesica(q + vec2(0., .2), 1.6, .9), q.y - .55) / 1.2;
      float d = extrude(s2 + .04, p.z, .13) - .04;
      d = max(d, -extrude(abs(s2 + .085) - .012, p.z - .17, .03));
      vec2 c = q - vec2(0., -.42);
      float plus = min(sdBox2(c, vec2(.3, .085)), sdBox2(c, vec2(.085, .3))) / 1.2;
      float pd = extrude(plus + .012, p.z - .16, .04) - .012;
      return min(d, pd);
    } else if (id == 4) { // Aster Medcare — medical cross
      float c2 = min(sdBox2(p.xy, vec2(.78, .25)), sdBox2(p.xy, vec2(.25, .78)));
      return extrude(c2 + .05, p.z, .2) - .05;
    } else if (id == 5) { // MIPL — gear
      vec2 q = p.xy; float N = 12., an = 6.2831853/N;
      float a = atan(q.y, q.x); float id2 = floor(a/an + .5);
      vec2 rq = rot(-id2*an) * q;
      float tooth = sdBox2(rq - vec2(.86, 0.), vec2(.16, .1)) - .02;
      float body = length(q) - .72;
      float g = min(body, tooth);
      g = max(g, -(length(q) - .26));
      float d = extrude(g + .03, p.z, .17) - .03;
      float hub = extrude(abs(length(q) - .42) - .035, p.z - .17, .03) - .01;
      return min(d, hub);
    } else if (id == 6) { // HapSTR — house
      p.xz *= rot(.5);
      float base = sdRBox(p - vec3(0., -.32, 0.), vec3(.58, .46, .48), .025);
      float roof2 = sdTriIso(vec2(p.x, .92 - p.y), vec2(.8, .74)) - .02;
      float roof = extrude(roof2, p.z, .54) - .02;
      float chim = sdRBox(p - vec3(.36, .66, -.18), vec3(.08, .2, .08), .015);
      float d = min(min(base, roof), chim);
      d = max(d, -sdBox(p - vec3(0., -.5, .5), vec3(.13, .26, .08)));
      d = max(d, -sdBox(p - vec3(.6, -.22, 0.), vec3(.08, .13, .14)));
      return d;
    } else if (id == 7) { // skills — </>
      vec2 q = p.xy;
      float l = min(sdSeg(q, vec2(-.38, .44), vec2(-.86, 0.)), sdSeg(q, vec2(-.86, 0.), vec2(-.38, -.44)));
      float r = min(sdSeg(q, vec2(.38, .44), vec2(.86, 0.)), sdSeg(q, vec2(.86, 0.), vec2(.38, -.44)));
      float s = sdSeg(q, vec2(.17, .56), vec2(-.17, -.56));
      float d2 = min(min(l, r), s) - .085;
      return extrude(d2 + .03, p.z, .13) - .03;
    } else if (id == 8) { // experience/education — mortarboard
      p.yz *= rot(-.42);
      vec3 q = p - vec3(0., .2, 0.); q.xz *= rot(.785);
      float board = sdRBox(q, vec3(.78, .035, .78), .02);
      float cap = sdCyl(p - vec3(0., -.06, 0.), .46, .2) - .02;
      cap = max(cap, -sdCyl(p - vec3(0., -.32, 0.), .4, .1));
      float btn = length(p - vec3(0., .26, 0.)) - .06;
      vec3 ca = vec3(0., .27, 0.), cb = vec3(.64, .02, 0.), pa = p - ca, ba = cb - ca;
      float cord = length(pa - ba*clamp(dot(pa,ba)/dot(ba,ba), 0., 1.)) - .018;
      float tassel = sdRBox(p - vec3(.64, -.18, 0.), vec3(.04, .2, .04), .03);
      return min(min(min(board, cap), btn), min(cord, tassel));
    } else { // contact — speech bubble
      vec2 q = p.xy - vec2(0., .1);
      float body = sdBox2(q, vec2(.62, .36)) - .3;
      float tail = sdTriIso(vec2(q.x + .3 - (q.y + .9)*.25, -(q.y + .9)) * vec2(1., -1.), vec2(.2, .36));
      float s2 = smin(body, tail, .04);
      float d = extrude(s2 + .05, p.z, .17) - .05;
      for (int i = 0; i < 3; i++) { float x = -.38 + float(i)*.38; d = max(d, -(length(p - vec3(x, .1, .27)) - .13)); }
      return d;
    }
  }

  float goo(vec3 p, float t){
    return sin(p.x*2.35 + t*.52) * sin(p.y*2.05 - t*.44) * sin(p.z*2.55 + t*.38)
         + .42 * sin(p.x*4.6 - t*.68 + p.z*1.4) * sin(p.y*4.2 + t*.58);
  }
  mat3 R;
  float hoverField(vec3 p, float d){
    if (uHover < .001) return d;
    vec3 rel = p - uHit;
    float dist = length(rel);
    float ripple = sin(dist * 13.5 - uTime * 5.4) * exp(-dist * 2.15);
    float swell = exp(-dist * dist * 3.4);
    d -= uHover * (ripple * .038 + swell * .03);
    d += uHover * exp(-dist * dist * 22.0) * (.045 + uPress * .03);
    vec3 pull = normalize(uPull + vec3(1e-4));
    vec3 up = abs(pull.y) < .92 ? vec3(0., 1., 0.) : vec3(1., 0., 0.);
    vec3 side = normalize(cross(pull, up));
    vec3 bit = cross(pull, side);
    float reach = uHover * (1. + uPress * .55);
    float core = sdSpike(p, uHit, pull, .46 * reach, .10, .016);
    d = smin(d, core, .11);
    for (int i = 0; i < 6; i++) {
      float a = float(i) * 1.04719755 + uTime * .35;
      vec3 fan = side * cos(a) + bit * sin(a);
      vec3 origin = uHit + fan * .11;
      vec3 dir = normalize(pull * .82 + fan * .48);
      float len = (.22 + .08 * sin(uTime * 1.7 + float(i) * 1.3)) * reach;
      float spike = sdSpike(p, origin, dir, len, .048, .007);
      d = smin(d, spike, .075);
    }
    return d;
  }
  float map(vec3 pw){
    vec3 p = R * ((pw - vec3(uPos, 0.)) / uScale);
    float a = shape(uA, p), b = shape(uB, p);
    float k = uK;
    float d = mix(a, b, k);
    float mid = sin(3.14159 * k);
    float live = (uA == 0 ? (1.-k) : 0.) + (uB == 0 ? k : 0.);
    float n = goo(p*1.05, uTime);
    float tendril = pow(max(goo(p*2.15 + 3., uTime*1.15), 0.), 3.);
    d -= (live * .085 * uLive + .004) * n + uGoo * (mid*.16*n + mid*.22*tendril);
    d = hoverField(p, d);
    return d * uScale * .72;
  }
  vec3 normalAt(vec3 p, float e){
    vec2 h = vec2(1., -1.) * e;
    return normalize(h.xyy*map(p + h.xyy) + h.yyx*map(p + h.yyx) + h.yxy*map(p + h.yxy) + h.xxx*map(p + h.xxx));
  }
  vec3 env(vec3 r){
    float y = r.y;
    vec3 c = mix(vec3(.003), vec3(.016), smoothstep(-.7, .15, y));
    c += vec3(.55) * pow(smoothstep(.28, .92, y), 1.6);
    c += vec3(.42) * smoothstep(.62, .9, r.x) * smoothstep(.5, .12, abs(y - .04));
    c += vec3(.10, .22, .85) * 1.15 * smoothstep(.48, .88, -r.x) * smoothstep(.58, .18, abs(y + .02));
    c += vec3(.05, .10, .32) * smoothstep(-.15, -.92, y);
    c += vec3(.18) * smoothstep(.72, .98, r.z) * smoothstep(.2, .7, y);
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
    float rad = (1.62 + uHover * .85) * uScale;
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
        vec3 v = -rd;
        float ndv = max(dot(v, n), 0.);
        float fres = pow(1. - ndv, 3.2);
        vec3 rf = normalize(reflect(rd, n));
        vec3 L1 = normalize(vec3(.42, .86, .55));
        vec3 L2 = normalize(vec3(-.7, .25, .45));
        vec3 H1 = normalize(L1 + v);
        vec3 H2 = normalize(L2 + v);
        float spec = pow(max(dot(n, H1), 0.), 96.);
        float coat = pow(max(dot(n, H1), 0.), 220.);
        float spec2 = pow(max(dot(n, H2), 0.), 48.);
        vec3 col = vec3(.004, .0045, .006);
        col += env(rf) * (.02 + .28 * fres);
        col += vec3(.95, .97, 1.) * spec * (.85 + uHover * .7);
        col += vec3(1.) * coat * (1.05 + uHover * .55);
        col += vec3(.22, .4, 1.) * spec2 * (.12 + uHover * .35);
        vec3 iri = .5 + .5 * cos(6.2831853 * (fres * 1.55 + ndv * .35 + vec3(0., .31, .64)));
        col += iri * pow(fres, 1.15) * vec3(.035, .05, .09);
        float rim = pow(fres, 1.55);
        col += vec3(.14, .32, 1.) * rim * (.78 + uHover * .7);
        col += vec3(.4, .62, 1.) * rim * uPress * .4;
        float ao = clamp(map(p + n*.06*uScale) / (.06*uScale*.72), 0., 1.);
        col *= .38 + .62*ao;
        col = col / (1. + col * .28);
        col = pow(col, vec3(1./1.25));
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

  function rot2(a){ const c = Math.cos(a), s = Math.sin(a); return [c, s]; }
  function mulR(m, x, y){ return [m[0]*x + m[1]*y, -m[1]*x + m[0]*y]; }
  function sdBox(px, py, pz, bx, by, bz){
    const qx = Math.abs(px)-bx, qy = Math.abs(py)-by, qz = Math.abs(pz)-bz;
    const mx = Math.max(qx,0), my = Math.max(qy,0), mz = Math.max(qz,0);
    return Math.hypot(mx, my, mz) + Math.min(Math.max(qx, Math.max(qy, qz)), 0);
  }
  function sdRBox(px, py, pz, bx, by, bz, r){ return sdBox(px, py, pz, bx-r, by-r, bz-r) - r; }
  function sdBox2(px, py, bx, by){
    const dx = Math.abs(px)-bx, dy = Math.abs(py)-by;
    return Math.hypot(Math.max(dx,0), Math.max(dy,0)) + Math.min(Math.max(dx, dy), 0);
  }
  function extrude(d2, z, h){
    const wx = d2, wy = Math.abs(z)-h;
    return Math.min(Math.max(wx, wy), 0) + Math.hypot(Math.max(wx,0), Math.max(wy,0));
  }
  function sdSeg(px, py, ax, ay, bx, by){
    const pax = px-ax, pay = py-ay, bax = bx-ax, bay = by-ay;
    const h = Math.max(0, Math.min(1, (pax*bax + pay*bay) / (bax*bax + bay*bay)));
    return Math.hypot(pax - bax*h, pay - bay*h);
  }
  function sdVesica(px, py, r, d){
    px = Math.abs(px); py = Math.abs(py);
    const b = Math.sqrt(r*r - d*d);
    return ((py - b)*d > px*b) ? Math.hypot(px, py - b) : Math.hypot(px + d, py) - r;
  }
  function sdTriIso(px, py, qx, qy){
    px = Math.abs(px);
    const qq = qx*qx + qy*qy;
    const t = Math.max(0, Math.min(1, (px*qx + py*qy) / qq));
    const ax = px - qx*t, ay = py - qy*t;
    const bx = px - qx*Math.max(0, Math.min(1, px/qx)), by = py - qy;
    const s = -Math.sign(qy);
    const dax = ax*ax + ay*ay, day = s*(px*qy - py*qx);
    const dbx = bx*bx + by*by, dby = s*(py - qy);
    const dx = Math.min(dax, dbx), dy = Math.min(day, dby);
    return -Math.sqrt(dx) * Math.sign(dy);
  }
  function sdCyl(px, py, pz, r, h){
    const dx = Math.abs(Math.hypot(px, pz)) - r, dy = Math.abs(py) - h;
    return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx,0), Math.max(dy,0));
  }
  function smin(a, b, k){ const h = Math.max(0, Math.min(1, .5 + .5*(b-a)/k)); return b*(1-h) + a*h - k*h*(1-h); }
  function sdSpike(px, py, pz, ox, oy, oz, dx, dy, dz, len, r0, r1){
    const pax = px-ox, pay = py-oy, paz = pz-oz;
    const h = Math.max(0, Math.min(len, pax*dx + pay*dy + paz*dz));
    const r = r0 + (r1-r0) * (h / Math.max(len, 1e-4));
    return Math.hypot(pax - dx*h, pay - dy*h, paz - dz*h) - r;
  }
  function shape(id, x, y, z){
    if (id === 0) return Math.hypot(x, y, z) - .95;
    if (id === 1) {
      let m = rot2(.62); let xz = mulR(m, x, z); x = xz[0]; z = xz[1];
      m = rot2(.5); let yz = mulR(m, y, z); y = yz[0]; z = yz[1];
      return sdRBox(x, y, z, .66, .66, .66, .045);
    }
    if (id === 2) {
      const m = rot2(1.15); const yz = mulR(m, y, z); y = yz[0]; z = yz[1];
      return Math.hypot(Math.hypot(x, z) - .78, y) - .24;
    }
    if (id === 3) {
      const qx = x * 1.2, qy = y * 1.2 - .48;
      const s2 = Math.max(sdVesica(qx, qy + .2, 1.6, .9), qy - .55) / 1.2;
      let d = extrude(s2 + .04, z, .13) - .04;
      d = Math.max(d, -extrude(Math.abs(s2 + .085) - .012, z - .17, .03));
      const cx = qx, cy = qy + .42;
      const plus = Math.min(sdBox2(cx, cy, .3, .085), sdBox2(cx, cy, .085, .3)) / 1.2;
      return Math.min(d, extrude(plus + .012, z - .16, .04) - .012);
    }
    if (id === 4) {
      const c2 = Math.min(sdBox2(x, y, .78, .25), sdBox2(x, y, .25, .78));
      return extrude(c2 + .05, z, .2) - .05;
    }
    if (id === 5) {
      const N = 12, an = 6.2831853/N;
      const a = Math.atan2(y, x); const id2 = Math.floor(a/an + .5);
      const rq = mulR(rot2(-id2*an), x, y);
      const tooth = sdBox2(rq[0] - .86, rq[1], .16, .1) - .02;
      let g = Math.min(Math.hypot(x, y) - .72, tooth);
      g = Math.max(g, -(Math.hypot(x, y) - .26));
      const d = extrude(g + .03, z, .17) - .03;
      const hub = extrude(Math.abs(Math.hypot(x, y) - .42) - .035, z - .17, .03) - .01;
      return Math.min(d, hub);
    }
    if (id === 6) {
      const m = rot2(.5); const xz = mulR(m, x, z); x = xz[0]; z = xz[1];
      const base = sdRBox(x, y + .32, z, .58, .46, .48, .025);
      const roof2 = sdTriIso(x, .92 - y, .8, .74) - .02;
      const roof = extrude(roof2, z, .54) - .02;
      const chim = sdRBox(x - .36, y - .66, z + .18, .08, .2, .08, .015);
      let d = Math.min(Math.min(base, roof), chim);
      d = Math.max(d, -sdBox(x, y + .5, z - .5, .13, .26, .08));
      d = Math.max(d, -sdBox(x - .6, y + .22, z, .08, .13, .14));
      return d;
    }
    if (id === 7) {
      const l = Math.min(sdSeg(x, y, -.38, .44, -.86, 0), sdSeg(x, y, -.86, 0, -.38, -.44));
      const r = Math.min(sdSeg(x, y, .38, .44, .86, 0), sdSeg(x, y, .86, 0, .38, -.44));
      const s = sdSeg(x, y, .17, .56, -.17, -.56);
      return extrude(Math.min(Math.min(l, r), s) - .085 + .03, z, .13) - .03;
    }
    if (id === 8) {
      let m = rot2(-.42); let yz = mulR(m, y, z); y = yz[0]; z = yz[1];
      let qx = x, qy = y - .2, qz = z;
      m = rot2(.785); const xz = mulR(m, qx, qz); qx = xz[0]; qz = xz[1];
      const board = sdRBox(qx, qy, qz, .78, .035, .78, .02);
      let cap = sdCyl(x, y + .06, z, .46, .2) - .02;
      cap = Math.max(cap, -sdCyl(x, y + .32, z, .4, .1));
      const btn = Math.hypot(x, y - .26, z) - .06;
      const cax = 0, cay = .27, caz = 0, bax = .64, bay = -.25, baz = 0;
      const pax = x - cax, pay = y - cay, paz = z - caz;
      const h = Math.max(0, Math.min(1, (pax*bax + pay*bay + paz*baz) / (bax*bax + bay*bay + baz*baz)));
      const cord = Math.hypot(pax - bax*h, pay - bay*h, paz - baz*h) - .018;
      const tassel = sdRBox(x - .64, y + .18, z, .04, .2, .04, .03);
      return Math.min(Math.min(Math.min(board, cap), btn), Math.min(cord, tassel));
    }
    const qx = x, qy = y - .1;
    const body = sdBox2(qx, qy, .62, .36) - .3;
    const tail = sdTriIso(qx + .3 - (qy + .9)*.25, -(qy + .9), .2, .36);
    const s2 = smin(body, tail, .04);
    let d = extrude(s2 + .05, z, .17) - .05;
    for (let i = 0; i < 3; i++) { const hx = -.38 + i*.38; d = Math.max(d, -(Math.hypot(x - hx, y - .1, z - .27) - .13)); }
    return d;
  }
  function goo(x, y, z, t){
    return Math.sin(x*2.35 + t*.52) * Math.sin(y*2.05 - t*.44) * Math.sin(z*2.55 + t*.38)
         + .42 * Math.sin(x*4.6 - t*.68 + z*1.4) * Math.sin(y*4.2 + t*.58);
  }

  const view = {
    yaw: 0, pitch: 0, time: 0, hover: 0, press: 0,
    hit: [0, 0, .95], pull: [0, 0, 1],
    R: [1,0,0, 0,1,0, 0,0,1]
  };

  function setR(yaw, pitch){
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    // R = Ry * Rx, column-major to match GLSL mat3 multiply used in the shader
    const Ry = [cy, 0, -sy,  0, 1, 0,  sy, 0, cy];
    const Rx = [1, 0, 0,  0, cp, sp,  0, -sp, cp];
    const R = view.R;
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) {
      R[c*3+r] = Ry[r]*Rx[c*3] + Ry[3+r]*Rx[c*3+1] + Ry[6+r]*Rx[c*3+2];
    }
  }
  function applyR(x, y, z){
    const R = view.R;
    return [
      R[0]*x + R[3]*y + R[6]*z,
      R[1]*x + R[4]*y + R[7]*z,
      R[2]*x + R[5]*y + R[8]*z
    ];
  }
  function hoverField(x, y, z, d){
    const hv = view.hover;
    if (hv < .001) return d;
    const hx = view.hit[0], hy = view.hit[1], hz = view.hit[2];
    const rx = x-hx, ry = y-hy, rz = z-hz;
    const dist = Math.hypot(rx, ry, rz);
    const ripple = Math.sin(dist * 13.5 - view.time * 5.4) * Math.exp(-dist * 2.15);
    const swell = Math.exp(-dist * dist * 3.4);
    d -= hv * (ripple * .038 + swell * .03);
    d += hv * Math.exp(-dist * dist * 22.0) * (.045 + view.press * .03);
    let px = view.pull[0], py = view.pull[1], pz = view.pull[2];
    const pl = Math.hypot(px, py, pz) || 1; px /= pl; py /= pl; pz /= pl;
    let ux = 0, uy = 1, uz = 0;
    if (Math.abs(py) >= .92) { ux = 1; uy = 0; }
    let sx = py*uz - pz*uy, sy = pz*ux - px*uz, sz = px*uy - py*ux;
    const sl = Math.hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
    const bx = py*sz - pz*sy, by = pz*sx - px*sz, bz = px*sy - py*sx;
    const reach = hv * (1 + view.press * .55);
    d = smin(d, sdSpike(x, y, z, hx, hy, hz, px, py, pz, .46 * reach, .10, .016), .11);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.04719755 + view.time * .35;
      const fx = sx * Math.cos(a) + bx * Math.sin(a);
      const fy = sy * Math.cos(a) + by * Math.sin(a);
      const fz = sz * Math.cos(a) + bz * Math.sin(a);
      const ox = hx + fx * .11, oy = hy + fy * .11, oz = hz + fz * .11;
      let dx = px * .82 + fx * .48, dy = py * .82 + fy * .48, dz = pz * .82 + fz * .48;
      const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
      const len = (.22 + .08 * Math.sin(view.time * 1.7 + i * 1.3)) * reach;
      d = smin(d, sdSpike(x, y, z, ox, oy, oz, dx, dy, dz, len, .048, .007), .075);
    }
    return d;
  }
  function mapWorld(pw, S, live){
    const local = applyR((pw[0] - S.x) / S.scale, (pw[1] - S.y) / S.scale, pw[2] / S.scale);
    const x = local[0], y = local[1], z = local[2];
    const a = shape(S.a|0, x, y, z), b = shape(S.b|0, x, y, z);
    const k = S.k;
    let d = a + (b - a) * k;
    const mid = Math.sin(Math.PI * k);
    const liveAmt = (S.a === 0 ? (1-k) : 0) + (S.b === 0 ? k : 0);
    const n = goo(x*1.05, y*1.05, z*1.05, view.time);
    const tendril = Math.pow(Math.max(goo(x*2.15 + 3, y*2.15 + 3, z*2.15 + 3, view.time*1.15), 0), 3);
    d -= (liveAmt * .085 * live + .004) * n + S.goo * (mid*.16*n + mid*.22*tendril);
    d = hoverField(x, y, z, d);
    return d * S.scale * .72;
  }

  function blockedTarget(el){
    if (!el || el === document.documentElement || el === document.body) return false;
    return !!el.closest('a, button, input, textarea, .bar, .term, .name .c, .cursor');
  }

  api.init = function(){
    if (api.started) return; api.started = true;
    const canvas = document.getElementById('gl');
    let renderer;
    try { renderer = new THREE.WebGLRenderer({canvas, antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance'}); }
    catch (e) { canvas.remove(); return; }
    const BASE = MOBILE ? Math.min(devicePixelRatio || 1, 1.5) * .8 : Math.min(devicePixelRatio || 1, 1.25);
    let dpr = BASE; renderer.setPixelRatio(dpr); renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const U = {
      uRes:{value:new THREE.Vector2(1,1)}, uTime:{value:0}, uK:{value:1}, uGoo:{value:0}, uScale:{value:1}, uRing:{value:.7},
      uPx:{value:.001}, uYaw:{value:0}, uPitch:{value:0}, uA:{value:0}, uB:{value:0}, uPos:{value:new THREE.Vector2()},
      uHover:{value:0}, uPress:{value:0}, uLive:{value: RM ? 0 : 1},
      uHit:{value:new THREE.Vector3(0, 0, .95)}, uPull:{value:new THREE.Vector3(0, 0, 1)}
    };
    const geo = new THREE.PlaneGeometry(2, 2);
    const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: FRAG, depthTest: false, depthWrite: false });
    scene.add(new THREE.Mesh(geo, mat));

    const pointer = { x: 0, y: 0, inside: false, down: false, ndcX: 0, ndcY: 0 };
    const hover = { on: false, amount: 0, press: 0, hx: 0, hy: 0, hz: .95, px: 0, py: 0, pz: 1 };
    const listeners = [];
    const on = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); listeners.push([target, type, fn, opts]); };

    function resize(){ renderer.setSize(innerWidth, innerHeight, false); U.uRes.value.set(innerWidth, innerHeight); U.uPx.value = 2*Math.tan(17.5*Math.PI/180)/innerHeight; }
    on(window, 'resize', resize); resize();

    function setCursor(hit){
      document.body.classList.toggle('sym-hit', hit);
      const c = document.querySelector('.cursor');
      if (c) c.classList.toggle('grab', hit);
    }

    function rayFromPointer(){
      const asp = innerWidth / innerHeight, tf = Math.tan(17.5 * Math.PI / 180);
      const ndcX = pointer.ndcX, ndcY = pointer.ndcY;
      const rdx = ndcX * asp * tf, rdy = ndcY * tf, rdz = -1;
      const len = Math.hypot(rdx, rdy, rdz);
      return { ro: [0, 0, 8], rd: [rdx/len, rdy/len, rdz/len] };
    }

    function hitTest(S, live){
      if (!pointer.inside) return null;
      const el = document.elementFromPoint(pointer.x, pointer.y);
      if (blockedTarget(el)) return null;
      setR(view.yaw, view.pitch);
      const { ro, rd } = rayFromPointer();
      const C = [S.x, S.y, 0];
      const rad = (1.62 + hover.amount * .85) * S.scale;
      const oc = [ro[0]-C[0], ro[1]-C[1], ro[2]-C[2]];
      const bq = oc[0]*rd[0] + oc[1]*rd[1] + oc[2]*rd[2];
      const cq = oc[0]*oc[0] + oc[1]*oc[1] + oc[2]*oc[2] - rad*rad;
      const disc = bq*bq - cq;
      if (disc <= 0) return null;
      let t = Math.max(-bq - Math.sqrt(disc), 0);
      const tEnd = -bq + Math.sqrt(disc);
      const steps = MOBILE ? 48 : 64;
      for (let i = 0; i < steps; i++) {
        const p = [ro[0]+rd[0]*t, ro[1]+rd[1]*t, ro[2]+rd[2]*t];
        const d = mapWorld(p, S, live);
        if (d < .012 * S.scale) {
          const local = applyR((p[0]-S.x)/S.scale, (p[1]-S.y)/S.scale, p[2]/S.scale);
          const cam = applyR((ro[0]-S.x)/S.scale, (ro[1]-S.y)/S.scale, (ro[2])/S.scale);
          let px = cam[0]-local[0], py = cam[1]-local[1], pz = cam[2]-local[2];
          const pl = Math.hypot(px, py, pz) || 1;
          return { hit: local, pull: [px/pl, py/pl, pz/pl] };
        }
        t += Math.max(d, .01);
        if (t > tEnd) break;
      }
      return null;
    }

    if (FINE && !RM) {
      on(window, 'pointermove', e => {
        if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
        pointer.x = e.clientX; pointer.y = e.clientY; pointer.inside = true;
        pointer.ndcX = e.clientX / innerWidth * 2 - 1;
        pointer.ndcY = 1 - e.clientY / innerHeight * 2;
      }, {passive:true});
      on(window, 'pointerdown', e => {
        if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
        pointer.down = true;
      }, {passive:true});
      on(window, 'pointerup', () => { pointer.down = false; }, {passive:true});
      on(window, 'pointerleave', () => { pointer.inside = false; pointer.down = false; }, {passive:true});
      on(window, 'blur', () => { pointer.inside = false; pointer.down = false; });
    }

    let visible = !document.hidden, last = performance.now(), slow = 0, yaw = 0, pitch = 0, raf = 0;
    const t0 = performance.now();
    const live = RM ? 0 : 1;
    on(document, 'visibilitychange', () => {
      visible = !document.hidden;
      if (visible && !RM) { last = performance.now(); raf = requestAnimationFrame(frame); }
    });

    function render(now){
      const t = RM ? 1.5 : (now - t0)/1000, S = state;
      view.time = t;
      const ty = RM ? 0 : Math.sin(t*.32)*.18;
      const tp = RM ? 0 : Math.sin(t*.27)*.07;
      yaw += (ty - yaw)*.06; pitch += (tp - pitch)*.06;
      view.yaw = yaw; view.pitch = pitch;

      let touching = false;
      if (FINE && !RM && pointer.inside) {
        const hit = hitTest(S, live);
        if (hit) {
          touching = true;
          hover.hx += (hit.hit[0] - hover.hx) * .28;
          hover.hy += (hit.hit[1] - hover.hy) * .28;
          hover.hz += (hit.hit[2] - hover.hz) * .28;
          hover.px += (hit.pull[0] - hover.px) * .22;
          hover.py += (hit.pull[1] - hover.py) * .22;
          hover.pz += (hit.pull[2] - hover.pz) * .22;
        }
      }
      const target = touching ? 1 : 0;
      hover.amount += (target - hover.amount) * (touching ? .22 : .1);
      if (!touching && hover.amount < .002) hover.amount = 0;
      const pressTarget = touching && pointer.down ? 1 : 0;
      hover.press += (pressTarget - hover.press) * .18;
      view.hover = hover.amount; view.press = hover.press;
      view.hit[0] = hover.hx; view.hit[1] = hover.hy; view.hit[2] = hover.hz;
      view.pull[0] = hover.px; view.pull[1] = hover.py; view.pull[2] = hover.pz;
      if (FINE) setCursor(touching || hover.amount > .08);

      U.uTime.value = t; U.uK.value = S.k; U.uGoo.value = S.goo; U.uA.value = S.a; U.uB.value = S.b;
      U.uScale.value = S.scale; U.uRing.value = S.ring; U.uPos.value.set(S.x, S.y);
      U.uYaw.value = yaw; U.uPitch.value = pitch;
      U.uHover.value = hover.amount; U.uPress.value = hover.press; U.uLive.value = live;
      U.uHit.value.set(hover.hx, hover.hy, hover.hz);
      U.uPull.value.set(hover.px, hover.py, hover.pz);
      renderer.render(scene, cam);
    }
    function frame(now){
      if (!visible) return;
      const dt = now - last; last = now;
      if (dt > 26) slow++; else slow = Math.max(0, slow - .4);
      if (slow > 40 && dpr > .6){ dpr = Math.max(.6, dpr - .15); renderer.setPixelRatio(dpr); resize(); slow = 0; }
      render(now); raf = requestAnimationFrame(frame);
    }
    api.render = () => render(performance.now());
    api.dispose = function(){
      if (raf) cancelAnimationFrame(raf);
      listeners.forEach(([target, type, fn, opts]) => target.removeEventListener(type, fn, opts));
      listeners.length = 0;
      setCursor(false);
      geo.dispose(); mat.dispose(); renderer.dispose();
      api.ready = false; api.started = false;
    };
    if (RM) { on(window, 'scroll', () => requestAnimationFrame(api.render), {passive:true}); on(window, 'resize', () => api.render()); }
    on(window, 'pagehide', () => api.dispose());
    render(performance.now()); canvas.classList.add('on'); api.ready = true;
    if (!RM) raf = requestAnimationFrame(frame);
  };

  let tw;
  api.morphTo = function(name){
    const id = SHAPES.indexOf(name); if (id < 0 || name === api.current) return;
    api.current = name;
    const S = state;
    if (S.k >= .5) S.a = S.b;
    S.b = id; S.k = 0;
    if (RM || !window.gsap) { S.a = id; S.k = 1; S.goo = 0; api.render && api.render(); return; }
    tw && tw.kill();
    tw = gsap.timeline()
      .to(S, {k: 1, duration: 1.5, ease: 'expo.out'}, 0)
      .fromTo(S, {goo: 1}, {goo: 0, duration: 1.7, ease: 'expo.out'}, 0);
  };
  return api;
})();
