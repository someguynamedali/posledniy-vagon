// Графика: процедурные текстуры, один общий шейдер, сборщик геометрии и запекание света в вершины.
import * as THREE from 'three';
import { Q } from './quality.js';

const T = 128;
export const MAT = { white: 0, concrete: 1, floor: 2, brick: 3, metal: 4, rust: 5, wood: 6, tile: 7, gravel: 8, plaster: 9, hazard: 10, cloth: 11, dirt: 12, plate: 13, steel: 14, skin: 15, paint: 16, leather: 17, stock: 18 };
const LAYERS = 19;

// ---------- Генератор случайных чисел и бесшовный шум ----------
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function makeNoise(seed) {
  const r = rng(seed), g = new Float32Array(4096); for (let i = 0; i < 4096; i++) g[i] = r();
  const at = (x, y, p) => g[((((y % p) + p) % p) * 61 + (((x % p) + p) % p) * 7 + p * 131) & 4095];
  return (u, v, p) => { // p — число ячеек на тайл
    const x = u * p, y = v * p, xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = at(xi, yi, p), b = at(xi + 1, yi, p), c = at(xi, yi + 1, p), d = at(xi + 1, yi + 1, p);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}
export function buildTextureArray() {
  const n = makeNoise(7), data = new Uint8Array(T * T * 4 * LAYERS), rnd = rng(3);
  const fbm = (u, v) => n(u, v, 4) * .5 + n(u, v, 9) * .3 + n(u, v, 23) * .2;
  const mix = (a, b, t) => a + (b - a) * t, cl = x => Math.max(0, Math.min(1, x));
  const f = [];
  f[0] = () => [1, 1, 1];
  f[1] = (u, v) => { let c = .62 + fbm(u, v) * .42; c *= 1 - .13 * cl((n(u, v, 6) * .7 + n(u, v, 17) * .3 - .5) * 4); const e = Math.min(u, v); if (e < .012) c *= .6; return [c, c, c * .985]; };
  f[2] = (u, v) => { let c = .55 + fbm(u, v) * .4 + (n(u, v, 60) - .5) * .12; const s = n(u + .31, v, 5) * .75 + n(u, v, 16) * .25; c *= mix(1, .62, cl((s - .5) * 3)); if ((u * 2) % 1 < .014 || (v * 2) % 1 < .014) c *= .62; return [c, c * .99, c * .96]; };
  f[3] = (u, v) => { const row = Math.floor(v * 16), uu = u * 8 + (row & 1) * .5, bx = Math.floor(uu), fx = uu - bx, fy = v * 16 - row; const m = fx < .05 || fy < .11; const k = n(((bx & 7) + .5) / 8, (row + .5) / 16, 16); const c = m ? .46 : .68 + k * .3 + (n(u, v, 40) - .5) * .16; return m ? [c, c, c] : [c, c * .9, c * .86]; };
  f[4] = (u, v) => { let c = .74 + n(u, v, 3) * .16 + (n(u, v, 50) - .5) * .08; const fx = (u * 2) % 1, fy = (v * 1) % 1; if (fx < .022 || fy < .012) c *= .5; else if (fx < .04) c *= 1.15; const rx = Math.min(Math.abs(fx - .07), Math.abs(fx - .95)), ry = Math.abs(((v * 8) % 1) - .5) / 4; if (rx * rx + ry * ry * .25 < .0004) c *= 1.25; const d = n(u, v, 7); c *= 1 - .15 * cl((d * .7 + n(v, u, 19) * .3 - .5) * 4); return [c, c, c]; };
  f[5] = (u, v) => { const a = cl((fbm(u, v) - .36) * 4), g = n(u, v, 34) * .22; return [mix(.62, .56, a) + g, mix(.6, .33, a) + g * .7, mix(.58, .2, a) + g * .5]; };
  f[6] = (u, v) => { const pl = Math.floor(u * 8), fx = u * 8 - pl; const k = n((pl + .5) / 8, .3, 8); let c = .58 + k * .26 + (n(u * 1, v * .12 + k, 48) - .5) * .3; if (fx < .05) c *= .45; return [c, c * .84, c * .66]; };
  f[7] = (u, v) => { const x = (u * 8) % 1, y = (v * 8) % 1; const m = x < .07 || y < .07; const ch = (Math.floor(u * 8) + Math.floor(v * 8)) & 1; const k = n((Math.floor(u * 8) + .5) / 8, (Math.floor(v * 8) + .5) / 8, 8); let c = m ? .42 : (ch ? .92 : .66) + (k - .5) * .16 - (fbm(u, v) > .62 ? .16 : 0); return [c, c * .985, c * .95]; };
  f[8] = (u, v) => { const a = n(u, v, 32), b = n(v, u, 21); let c = .3 + a * .5 + b * .22; return [c, c * .97, c * .92]; };
  f[9] = (u, v) => { let c = .8 + fbm(u, v) * .24; const s = n(u, v * .25, 14); if (s > .7) c *= .87; c *= 1 - .16 * cl((n(u, v, 5) * .65 + n(u, v, 18) * .35 - .52) * 4); return [c, c * .99, c * .95]; };
  f[10] = (u, v) => { const s = ((u + v) * 4) % 1 < .5; const w = .75 + fbm(u, v) * .35; return s ? [.95 * w, .7 * w, .12 * w] : [.13 * w, .13 * w, .13 * w]; };
  f[11] = (u, v) => { const w = ((Math.floor(u * 64) + Math.floor(v * 64)) & 1) ? .1 : 0; const c = .62 + fbm(u, v) * .4 - w; return [c, c, c]; };
  f[12] = (u, v) => { const c = .5 + fbm(u, v) * .5 + (n(u, v, 50) - .5) * .25; return [c, c * .96, c * .88]; };
  f[13] = (u, v) => { let c = .72 + n(u, v, 5) * .18; const x = (u * 12) % 1, y = (v * 12) % 1, o = (Math.floor(u * 12) + Math.floor(v * 12)) & 1; const dx = x - .5, dy = y - .5, a = o ? dx + dy : dx - dy, b = o ? dx - dy : dx + dy; if (Math.abs(a) < .14 && Math.abs(b) < .5) c *= 1.28; return [c, c, c]; };
  // Для моделей вблизи: воронёная сталь, кожа, окрашенный металл с подтёками, выделанная кожа и резина
  f[14] = (u, v) => { const c = .82 + (n(u, v * .5, 64) - .5) * .16 + (n(u, v, 9) - .5) * .05; const s = n(u, v * .15, 30) > .86 ? 1.1 : 1; return [c * s, c * s, c * s * 1.015]; };
  f[15] = (u, v) => { const c = .84 + (n(u, v, 40) - .5) * .1 + (fbm(u, v) - .5) * .16, r = cl((n(u + .4, v, 7) - .5) * 3) * .06; return [c + r * .5, c - r * .5, c - r * .6]; };
  f[16] = (u, v) => { let c = .86 + (fbm(u, v) - .5) * .16; const st = n(u, v * .06, 26); c *= 1 - .16 * cl((st - .56) * 4); return [c, c * .995, c * .98]; };
  f[17] = (u, v) => { const c = .78 + (n(u, v, 46) - .5) * .26 + (fbm(u, v) - .5) * .06; return [c, c * .97, c * .94]; };
  f[18] = (u, v) => { const g = n(u * .5, v + n(u, v, 5) * .05, 40), h = n(u * .5, v, 13); let c = .62 + g * .3 + (h - .5) * .22; if (h > .72) c *= .86; return [c, c * .86, c * .7]; };
  let i = 0;
  for (let l = 0; l < LAYERS; l++) for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const c = f[l]((x + .5) / T, (y + .5) / T), g = l ? (rnd() - .5) * .05 : 0;
    data[i++] = cl(c[0] + g) * 255; data[i++] = cl(c[1] + g) * 255; data[i++] = cl(c[2] + g) * 255; data[i++] = 255;
  }
  const t = new THREE.DataArrayTexture(data, T, T, LAYERS);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// ---------- Атлас табличек и плакатов ----------
const AH = 2560;
export class SignAtlas {
  constructor() {
    this.cv = document.createElement('canvas'); this.cv.width = 1024; this.cv.height = AH; this.g = this.cv.getContext('2d');
    this.g.fillStyle = '#222'; this.g.fillRect(0, 0, 1024, AH); this.x = 0; this.y = 0; this.rowH = 0;
  }
  alloc(w, h) { if (this.x + w > 1024) { this.x = 0; this.y += this.rowH + 4; this.rowH = 0; } const r = { x: this.x, y: this.y, w, h }; this.x += w + 4; this.rowH = Math.max(this.rowH, h); if (r.y + h > AH) console.error('Атлас табличек переполнен'); return r; }
  uv(r) { return [(r.x + 1) / 1024, 1 - (r.y + r.h - 1) / AH, (r.x + r.w - 1) / 1024, 1 - (r.y + 1) / AH]; }
  text(s, { bg = '#1d3b5c', fg = '#e9eee8', w = 0, h = 64, size = 40, border = true } = {}) {
    const g = this.g; g.font = `700 ${size}px "Arial Narrow",Arial,sans-serif`; const lines = s.split('\n');
    w = Math.ceil(w || Math.max(...lines.map(l => g.measureText(l).width)) + 36); h = Math.max(h, lines.length * size * 1.15 + 16);
    const r = this.alloc(w, h); g.save(); g.beginPath(); g.rect(r.x, r.y, w, h); g.clip(); g.fillStyle = bg; g.fillRect(r.x, r.y, w, h);
    if (border) { g.strokeStyle = fg; g.lineWidth = 3; g.strokeRect(r.x + 5, r.y + 5, w - 10, h - 10); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => g.fillText(l, r.x + w / 2, r.y + h / 2 + (i - (lines.length - 1) / 2) * size * 1.12 + 2));
    g.globalAlpha = .22; g.fillStyle = '#2a1c10'; const rr = rng(r.x * 7 + r.y); for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(r.x + rr() * w, r.y + rr() * h, 1 + rr() * 5, 0, 7); g.fill(); }
    g.restore(); return { uv: this.uv(r), ar: w / h };
  }
  draw(w, h, fn) { const r = this.alloc(w, h), g = this.g; g.save(); g.translate(r.x, r.y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); fn(g, w, h); g.restore(); return { uv: this.uv(r), ar: w / h }; }
  // Таблички занимают от 12 до 65 % полотна: в видеопамять уходит только занятая часть, а сам холст сразу освобождается.
  // fit — во сколько раз занятая часть ниже полного полотна: по нему куски табличек пересчитывают координаты
  texture(k = 1) {
    const h = Math.min(AH, Math.max(16, Math.ceil(this.y + this.rowH) + 2)), cv = document.createElement('canvas'); cv.width = Math.round(1024 * k); cv.height = Math.max(1, Math.round(h * k)); this.fit = AH / h;
    const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(this.cv, 0, 0, 1024, h, 0, 0, cv.width, cv.height); this.cv.width = this.cv.height = 1;
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.onUpdate = () => { cv.width = cv.height = 1; t.onUpdate = null; }; return t;
  }
}

// ---------- Общие параметры и шейдер ----------
export const G = {
  uTex: { value: null }, uSign: { value: null },
  uFp: { value: new THREE.Vector3() }, uFd: { value: new THREE.Vector3(0, 0, -1) }, uFi: { value: 0 },
  uP1: { value: new THREE.Vector4(0, 0, 0, 1) }, uC1: { value: new THREE.Vector3() }, // вспышка выстрела
  uP2: { value: new THREE.Vector4(0, 0, 0, 1) }, uC2: { value: new THREE.Vector3() }, // подвижный свет
  uFogC: { value: new THREE.Vector3(.02, .03, .04) }, uFogD: { value: .035 }, uGain: { value: 1 }, uMist: { value: 0 }, uTime: { value: 0 },
  uFar: { value: new THREE.Vector2(1e6, 2e6) }, // начало и конец густого тумана у предела дальности
  uLow: { value: 0 }, // наименьшая освещённость подвижных моделей: враги и вещи не пропадают в темноте
};
// Вершины лежат в памяти плотно и ровно по 4 байта: normal — i8, tint — u8 (в четвёртом байте слой текстуры),
// tuv — i16 (шаг 1/512), свет aC0…aC3 — u8 под корнем, aux — свечение и две кости. Группы света, которых у куска нет, не хранятся
const VS = /* glsl */`
precision highp float;
in vec4 tint; in vec2 tuv;
#ifdef BAKED
in vec3 aC0, aC1, aC2, aC3; uniform vec4 uG;
#ifdef ROW
in float row;
#endif
#else
in vec4 aux; uniform vec3 uProbe, uKey; uniform float uFlash, uLow;
#ifdef SKIN
uniform mat4 uB[16];
#endif
#ifdef USE_INSTANCING_COLOR
#define PROBE instanceColor
#else
#define PROBE uProbe
#endif
#endif
#ifdef SIMPLE
uniform vec3 uFp; uniform vec2 uFar; uniform float uFogD, uGain, uFi;
out mediump vec4 vT; out mediump vec3 vL; out mediump vec4 vD;
#else
out vec3 vT; out vec3 vW; out vec3 vN; out vec3 vL; out float vE;
#if defined(USE_INSTANCING_COLOR) && !defined(BAKED)
out vec3 vPr;
#endif
#endif
#ifdef SIGN
out highp vec2 vUv;
#else
out highp vec3 vUv;
#endif
void main(){
  #ifdef SKIN
  float bw = aux.w; mat4 mm = uB[int(aux.y*255.+.5)]*bw + uB[int(aux.z*255.+.5)]*(1.-bw);
  #elif defined(USE_INSTANCING)
  mat4 mm = modelMatrix*instanceMatrix;
  #else
  mat4 mm = modelMatrix;
  #endif
  vec4 w = mm * vec4(position,1.);
  #ifdef ROW
  w.x += row;
  #endif
  vec3 t = tint.rgb*1.25; t *= t;
  #ifdef SIGN
  vUv = tuv;
  #else
  vUv = vec3(tuv*.001953125, tint.w*255.);
  #endif
  #ifdef BAKED
  vec3 n = normal, L = (aC0*aC0*uG.x + aC1*aC1*uG.y + aC2*aC2*uG.z + aC3*aC3*uG.w)*4.; float em = 0.;
  #else
  vec3 n = normalize(mat3(mm)*normal), pr = max(PROBE, vec3(uLow)), L = pr*(.56+.26*n.y+.62*max(dot(n,uKey),0.)) + uFlash; float em = aux.x*4.;
  #endif
  #ifdef SIMPLE
  vec3 cv = w.xyz - cameraPosition; float d = length(cv), vd = d*uFogD, fg = max(1.-exp(-vd*vd), smoothstep(uFar.x,uFar.y,d));
  #ifndef BAKED
  float rim = 1.-max(dot(n,cv)/-max(d,.001),0.); L += pr*(rim*rim*rim*.8);
  #endif
  vT = vec4(t, fg*(1.-min(em*.2,.7))); vL = L*uGain + em;
  vec3 e = w.xyz - uFp; float r = length(e); vD = vec4(e, uFi*uGain*(.3+.7*max(dot(e,n)/-max(r,.001),0.))/(1.+.035*r*r));
  #else
  vT = t; vW = w.xyz; vN = n; vL = L; vE = em;
  #if defined(USE_INSTANCING_COLOR) && !defined(BAKED)
  vPr = pr;
  #endif
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
// Лёгкий шейдер слабых телефонов: на пиксель — одна выборка текстуры и конус фонаря, всё остальное посчитано в вершинах
const FS1 = /* glsl */`
precision mediump float; precision mediump sampler2DArray;
#ifdef SIGN
uniform sampler2D uSign; in highp vec2 vUv;
#else
uniform sampler2DArray uTex; in highp vec3 vUv;
#endif
in vec4 vT; in vec3 vL; in vec4 vD; uniform vec3 uFd, uFogC; uniform float uAlpha, uLift; out vec4 o;
void main(){
  #ifdef SIGN
  vec3 a = texture(uSign, vUv).rgb;
  #else
  vec3 a = texture(uTex, vUv).rgb;
  #endif
  float t = clamp((dot(vD.xyz,uFd)*inversesqrt(dot(vD.xyz,vD.xyz)+.0001)-.8)*5.128,0.,1.);
  vec3 c = mix(a*a*vT.rgb*(vL + vec3(1.,.93,.78)*(vD.w*t*(.35+.95*t))), uFogC, vT.a);
  o = vec4(sqrt(c/(1.+c*.35) + uLift), uAlpha);
}`;
const FS2 = /* glsl */`
precision highp float; precision highp sampler2DArray;
#ifdef SIGN
uniform sampler2D uSign; in highp vec2 vUv;
#else
uniform sampler2DArray uTex; in highp vec3 vUv;
#endif
in vec3 vT; in vec3 vW; in vec3 vN; in vec3 vL; in float vE;
uniform vec3 uFp, uFd, uC1, uC2, uFogC; uniform vec4 uP1, uP2; uniform vec2 uFar; uniform float uFi, uFogD, uGain, uAlpha, uMist, uLift;
#ifndef BAKED
uniform vec3 uKey;
#ifdef USE_COLOR
in vec3 vPr;
#define PR vPr
#else
uniform vec3 uProbe;
#define PR uProbe
#endif
#endif
out vec4 o;
void main(){
  #ifdef SIGN
  vec3 a = texture(uSign, vUv).rgb;
  #else
  vec3 a = texture(uTex, vUv).rgb;
  #endif
  a = a*a*vT; vec3 n = normalize(vN); vec3 L = vL;
  if(uFi > .01){
    vec3 d = vW - uFp; float r = length(d); vec3 dn = d/max(r,.001); float c = dot(dn,uFd);
    float k = smoothstep(.80,.97,c)*.8 + smoothstep(.95,.995,c)*.5;
    L += vec3(1.,.93,.78) * (uFi * k * (.3+.7*max(dot(-dn,n),0.)) / (1.+.035*r*r));
  }
  #ifdef POINTS
  vec3 e; float q, t;
  if(uC1.x > 0.){ e = uP1.xyz - vW; q = length(e); t = max(0.,1.-q/uP1.w); L += uC1*(t*t*(.4+.6*max(dot(e/max(q,.001),n),0.))); }
  if(uC2.x > 0.){ e = uP2.xyz - vW; q = length(e); t = max(0.,1.-q/uP2.w); L += uC2*(t*t*(.35+.65*max(dot(e/max(q,.001),n),0.))); }
  #endif
  vec3 col = a*(L*uGain + vE);
  vec3 cv = cameraPosition - vW; float dc = length(cv);
  #ifndef BAKED
  { vec3 vd0 = cv/max(dc,.001); float nv = max(dot(n,vd0),0.); float rim = 1.-nv; col += (a*.7+.02)*PR*uGain*(rim*rim*rim*.9);
    #ifndef SIGN
    if(vUv.z > 13.5 && vUv.z < 14.5){ float sp = pow(max(dot(n,normalize(vd0+uKey)),0.),26.); float ry = reflect(-vd0,n).y; col += PR*uGain*(sp*.6 + rim*rim*.05 + smoothstep(.0,.95,ry)*.11*a.g*4.); if(uFi > .01){ vec3 d = vW - uFp; col += (sqrt(a)*.5+.05)*uFi*pow(nv,20.)*.35/(1.+dot(d,d)*.2); } }
    #endif
  }
  #endif
  float vd = dc * uFogD;
  #ifdef POINTS
  vd *= 1. + uMist*exp(-max(vW.y+.9,0.)*.8);
  #endif
  float fg = max(1.-exp(-vd*vd), smoothstep(uFar.x,uFar.y,dc));
  col = mix(col, uFogC, fg*(1.-min(vE*.2,.7)));
  o = vec4(sqrt(col/(1.+col*.35) + uLift), uAlpha);
}`;
export const KEY = { value: new THREE.Vector3(.35, .8, .48).normalize() }; // направление ключевого света по умолчанию
const uLift = { value: 0 }; export const setGain = v => { G.uGain.value = v; uLift.value = Math.max(v - 1, 0) * .011; };
const allMats = new Set(), NONE = { value: 0 }, NOFAR = { value: new THREE.Vector2(1e6, 2e6) };
// Какой шейдер достанется материалу в этом профиле. Оружие в «Низком» остаётся с бликами стали: оно занимает мало места на экране
const dress = m => { const f = m.userData, d = {}, simple = Q.simple && !(f.gun && Q.gun); if (f.baked) d.BAKED = 1; if (f.row) d.ROW = 1; if (f.skin) d.SKIN = 1; if (f.sign) d.SIGN = 1; if (simple) d.SIMPLE = 1; else if (Q.pts) d.POINTS = 1; m.defines = d; m.fragmentShader = simple ? FS1 : FS2; };
export function makeMaterial({ baked = false, sign = false, alpha = 1, group = null, dynamic = null, row = false, gun = false } = {}) {
  const uniforms = { ...G, uLift, uAlpha: { value: alpha } };
  if (baked) uniforms.uG = group; else { uniforms.uProbe = dynamic?.probe || { value: new THREE.Vector3(.3, .3, .3) }; uniforms.uFlash = dynamic?.flash || { value: 0 }; uniforms.uKey = dynamic?.key || KEY; if (dynamic?.seen) uniforms.uFar = NOFAR; else uniforms.uLow = NONE; /* seen — враги, вещи и цели: предел дальности и темнота их не прячут */ if (dynamic?.bones) uniforms.uB = dynamic.bones; }
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS2, uniforms, transparent: alpha < 1, depthWrite: alpha >= 1 }); m.userData = { baked, sign, row, gun, skin: !!dynamic?.bones };
  dress(m); allMats.add(m); return m;
}
export function dropMaterial(m) { allMats.delete(m); m.dispose(); }
// Смена профиля: пересобираются только те материалы, у которых меняется сам шейдер. true — что-то изменилось
export function dressAll() { let n = 0; for (const m of allMats) { const a = Object.keys(m.defines).join() + (m.fragmentShader === FS1); dress(m); if (a !== Object.keys(m.defines).join() + (m.fragmentShader === FS1)) { m.needsUpdate = true; n++; } } return n > 0; }
// «Якоря»: по одному вечному мешу на каждый вариант шейдера. Пока они живы, программы не выбрасываются вместе со станцией и не собираются заново
export function makeAnchors() {
  // Ключ программы у three.js зависит и от набора атрибутов, поэтому нормали здесь есть у тех же видов, что и в игре
  const g = new THREE.Group(), z = n => new THREE.BufferAttribute(new Float32Array(9), n), bare = new THREE.BufferGeometry(), q = new THREE.BufferGeometry(); bare.setAttribute('position', z(3)); q.setAttribute('position', z(3)); q.setAttribute('normal', z(3)); const add = (o, f) => { const m = new THREE.Mesh(q, makeMaterial(o)); f?.(m); m.frustumCulled = false; g.add(m); return m; }, u = { value: new THREE.Vector4() };
  add({ baked: true, group: u }); add({ baked: true, sign: true, group: u }); add({ baked: true, group: u, row: true }); add({}); add({ gun: true }); add({ dynamic: { bones: { value: Array.from({ length: 16 }, () => new THREE.Matrix4()) } } }); add({ alpha: .5 }, m => { m.material.side = THREE.DoubleSide; });
  const i = new THREE.InstancedMesh(q, makeMaterial(), 1); i.setColorAt(0, new THREE.Color(0, 0, 0)); i.frustumCulled = false; g.add(i); const p = new THREE.Points(bare, glowMat(u)); p.frustumCulled = false; g.add(p); return g;
}

// ---------- Сборщик геометрии ----------
// Черновик: вершины лежат в типизированных массивах, которые растут вдвое. Обычный массив чисел занимал бы вдвое-втрое больше
export class Chunk {
  constructor(name, cap = 256) { this.name = name; this.n = 0; this.ni = 0; this.cap = cap; this.pos = new Float32Array(cap * 3); this.nor = new Float32Array(cap * 3); this.uv = new Float32Array(cap * 2); this.tint = new Float32Array(cap * 3); this.em = new Float32Array(cap * 2); this.lay = new Uint8Array(cap); this.idx = new Uint32Array(cap * 3); this.bf = null; }
  more() { this.cap *= 2; for (const [k, m] of [['pos', 3], ['nor', 3], ['uv', 2], ['tint', 3], ['em', 2], ['lay', 1]]) { const a = this[k], b = new a.constructor(this.cap * m); b.set(a); this[k] = b; } }
  tri(a, b, d) { const i = this.ni; if (i + 3 > this.idx.length) { const q = new Uint32Array(this.idx.length * 2); q.set(this.idx); this.idx = q; } this.idx[i] = a; this.idx[i + 1] = b; this.idx[i + 2] = d; this.ni = i + 3; }
  clear() { this.n = this.ni = 0; }
}
const _m4 = new THREE.Matrix4(), _q4 = new THREE.Quaternion(), _e4 = new THREE.Euler(), _p4 = new THREE.Vector3(), _s4 = new THREE.Vector3();
export const poseM = (x, y, z, ry, rx, rz, s = 1, out = new THREE.Matrix4()) => out.compose(_p4.set(x, y, z), _q4.setFromEuler(_e4.set(rx, ry, rz, 'YXZ')), _s4.set(s, s, s));
// Подвинуть уже построенные вершины i0… и треугольники k0… на матрицу; flip — матрица отражает, порядок обхода меняется
export function bend(c, i0, k0, M, flip) {
  const e = M.elements, P = c.pos, N = c.nor; for (let i = i0 * 3, n = c.n * 3; i < n; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2], a = N[i], b = N[i + 1], d = N[i + 2]; P[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; const u = e[0] * a + e[4] * b + e[8] * d, v = e[1] * a + e[5] * b + e[9] * d, w = e[2] * a + e[6] * b + e[10] * d, l = Math.sqrt(u * u + v * v + w * w) || 1; N[i] = u / l; N[i + 1] = v / l; N[i + 2] = w / l; }
  if (flip) for (let k = k0; k < c.ni; k += 3) { const t = c.idx[k + 1]; c.idx[k + 1] = c.idx[k + 2]; c.idx[k + 2] = t; }
}
export class Builder {
  // seg — шаг сетки по умолчанию, segMin — нижняя граница шага (профиль может сделать сетку крупнее), air — деталь не стоит на полу: нужен низ
  constructor(seg = .85) { this.q = 1; this.bone = null; this.chunks = new Map(); this.seg = seg; this.segMin = 0; this.cur = null; this.m = null; this.gy = 0; this.air = false; this.use('main'); }
  use(name) { let c = this.chunks.get(name); if (!c) this.chunks.set(name, c = new Chunk(name)); this.cur = c; return this; }
  at(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) { this.m = poseM(x, y, z, ry, rx, rz); return this; }
  end() { this.m = null; return this; }
  vert(p, n, u, v, mat, tint, em, eg) {
    const c = this.cur, i = c.n, j = i * 3, k = i * 2, m = this.m; if (i === c.cap) c.more(); if (typeof tint === 'function') tint = tint(p[0], p[1], p[2], n[0], n[1], n[2]); const P = c.pos, N = c.nor;
    if (m) { const e = m.elements, x = p[0], y = p[1], z = p[2], a = n[0], b = n[1], d = n[2]; P[j] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; N[j] = e[0] * a + e[4] * b + e[8] * d; N[j + 1] = e[1] * a + e[5] * b + e[9] * d; N[j + 2] = e[2] * a + e[6] * b + e[10] * d; }
    else { P[j] = p[0]; P[j + 1] = p[1]; P[j + 2] = p[2]; N[j] = n[0]; N[j + 1] = n[1]; N[j + 2] = n[2]; }
    c.uv[k] = u; c.uv[k + 1] = v; c.tint[j] = tint[0]; c.tint[j + 1] = tint[1]; c.tint[j + 2] = tint[2]; c.em[k] = em; c.em[k + 1] = eg; c.lay[i] = mat; if (this.bone !== null) (c.bf ||= [])[i] = this.bone;
    c.n = i + 1; return i;
  }
  quad(o, u, v, mat, tint, { em = 0, eg = 0, uv = null, seg = this.seg, scale = .5 } = {}) {
    const lu = Math.hypot(...u), lv = Math.hypot(...v); if (lu < 1e-4 || lv < 1e-4) return;
    if (seg < this.segMin) seg = this.segMin;
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n); n[0] /= l; n[1] /= l; n[2] /= l;
    const nu = Math.max(1, Math.min(60, Math.ceil(lu / seg - .3))), nv = Math.max(1, Math.min(60, Math.ceil(lv / seg - .3)));
    const du = [u[0] / lu, u[1] / lu, u[2] / lu], dv = [v[0] / lv, v[1] / lv, v[2] / lv]; const c = this.cur; let base = -1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = i / nu, b = j / nv, p = [o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b];
      const U = uv ? uv[0] + (uv[2] - uv[0]) * a : (p[0] * du[0] + p[1] * du[1] + p[2] * du[2]) * scale, V = uv ? uv[1] + (uv[3] - uv[1]) * b : (p[0] * dv[0] + p[1] * dv[1] + p[2] * dv[2]) * scale;
      const k = this.vert(p, n, U, V, mat, tint, em, eg); if (base < 0) base = k;
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + 1, d = a + nu + 1, e = d + 1; c.tri(a, b, e); c.tri(a, e, d); }
  }
  box(mat, tint, x0, y0, z0, x1, y1, z1, o = {}) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, s = o.skip || '';
    if (!s.includes('E')) this.quad([x1, y0, z1], [0, 0, -dz], [0, dy, 0], mat, tint, o);
    if (!s.includes('W')) this.quad([x0, y0, z0], [0, 0, dz], [0, dy, 0], mat, tint, o);
    if (!s.includes('T')) this.quad([x0, y1, z1], [dx, 0, 0], [0, 0, -dz], mat, tint, o);
    const fy = y0 + this.gy; if (!s.includes('B') && !(fy <= .001 && fy > -.05 && !this.m && !this.air)) this.quad([x0, y0, z0], [dx, 0, 0], [0, 0, dz], mat, tint, o);
    if (!s.includes('S')) this.quad([x0, y0, z1], [dx, 0, 0], [0, dy, 0], mat, tint, o);
    if (!s.includes('N')) this.quad([x1, y0, z0], [-dx, 0, 0], [0, dy, 0], mat, tint, o);
  }
  // Коробка по центру и размерам
  small(a, b, c, o) { if (!this.min || o?.em) return false; const m = Math.max(a, b, c), q = a + b + c - m - Math.min(a, b, c); return m < this.min || (q < .04 && m < .7) || q < (this.slim || 0); }
  cbox(mat, tint, cx, cy, cz, sx, sy, sz, o) { if (this.small(sx, sy, sz, o)) return; this.box(mat, tint, cx - sx / 2, cy - sy / 2, cz - sz / 2, cx + sx / 2, cy + sy / 2, cz + sz / 2, o); }
  cyl(mat, tint, cx, cy, cz, r, h, { axis = 'y', seg = 10, r2 = r, caps = true, em = 0, eg = 0, hs = 1 } = {}) {
    if (this.small(h, r * 2, r * 2, { em })) return;
    if (this.q < 1 && !em) seg = Math.max(4, Math.round(seg * this.q)); const c = this.cur, P = (a, rr, t) => { const s = Math.sin(a) * rr, k = Math.cos(a) * rr; return axis === 'y' ? [cx + s, cy + t, cz + k] : axis === 'x' ? [cx + t, cy + s, cz + k] : [cx + k, cy + s, cz + t]; };
    const N = (a, ny) => { const s = Math.sin(a), k = Math.cos(a), l = Math.hypot(1, ny); return axis === 'y' ? [s / l, ny / l, k / l] : axis === 'x' ? [ny / l, s / l, k / l] : [k / l, s / l, ny / l]; };
    const ny = (r - r2) / h, wu = Math.max(1, Math.round(r * Math.PI)) / seg, flip = axis === 'x'; // у цилиндра вдоль x окружность идёт в обратную сторону
    for (let j = 0; j < hs; j++) { const t0 = j / hs, t1 = (j + 1) / hs, ra = r + (r2 - r) * t0, rb = r + (r2 - r) * t1;
      for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2, b = (i + 1) / seg * Math.PI * 2;
        const v0 = this.vert(P(a, ra, t0 * h), N(a, ny), i * wu, t0 * h * .5, mat, tint, em, eg), v1 = this.vert(P(b, ra, t0 * h), N(b, ny), (i + 1) * wu, t0 * h * .5, mat, tint, em, eg), v2 = this.vert(P(b, rb, t1 * h), N(b, ny), (i + 1) * wu, t1 * h * .5, mat, tint, em, eg), v3 = this.vert(P(a, rb, t1 * h), N(a, ny), i * wu, t1 * h * .5, mat, tint, em, eg);
        if (flip) { c.tri(v0, v2, v1); c.tri(v0, v3, v2); } else { c.tri(v0, v1, v2); c.tri(v0, v2, v3); } } }
    if (caps) for (const e of [0, 1]) { const rr = e ? r2 : r; if (rr < .001 || caps[e] === 0) continue; const nn = axis === 'y' ? [0, e * 2 - 1, 0] : axis === 'x' ? [e * 2 - 1, 0, 0] : [0, 0, e * 2 - 1];
      const m = this.vert(P(0, 0, e * h), nn, .5, .5, mat, tint, em, eg); let first = -1, prev = -1;
      for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, k = this.vert(P(a, rr, e * h), nn, .5 + Math.sin(a) * rr * .5, .5 + Math.cos(a) * rr * .5, mat, tint, em, eg); if (first < 0) first = k; else if (!e !== !flip) c.tri(m, prev, k); else c.tri(m, k, prev); prev = k; } }
  }
  ball(mat, tint, cx, cy, cz, rx, ry = rx, rz = rx, { seg = 8, rows = 5, em = 0, eg = 0 } = {}) {
    if (this.small(rx * 2, ry * 2, rz * 2, { em })) return;
    if (this.q < 1) { seg = Math.max(4, Math.round(seg * this.q)); rows = Math.max(3, Math.round(rows * this.q)); } const c = this.cur, id = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) { const t = j / rows * Math.PI, a = i / seg * Math.PI * 2, x = Math.sin(t) * Math.sin(a), y = -Math.cos(t), z = Math.sin(t) * Math.cos(a), l = Math.hypot(x / rx, y / ry, z / rz) || 1; id.push(this.vert([cx + x * rx, cy + y * ry, cz + z * rz], [x / rx / l, y / ry / l, z / rz / l], i / seg, j / rows, mat, tint, em, eg)); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = id[j * (seg + 1) + i], b = id[j * (seg + 1) + i + 1], d = id[(j + 1) * (seg + 1) + i], e = id[(j + 1) * (seg + 1) + i + 1]; if (j) c.tri(a, b, e); if (j < rows - 1) c.tri(a, e, d); }
  }
  // Вложенная группа: fn строит детали в своих координатах, затем они поворачиваются, отражаются и ставятся на место
  group(x, y, z, ry, rx, rz, fn, { mirror = false, s = 1 } = {}) {
    const c = this.cur, i0 = c.n, k0 = c.ni, m0 = this.m, gy = this.gy; this.m = null; this.gy = m0 || rx || rz || s !== 1 ? NaN : gy + y; fn(this); this.gy = gy; const M4 = poseM(x, y, z, ry, rx, rz, s); if (m0) M4.premultiply(m0); if (mirror) M4.multiply(_m4.makeScale(-1, 1, 1));
    bend(c, i0, k0, M4, mirror); this.m = m0; return this;
  }
  fine(fn) { if (this.q >= 1) fn(this); return this; } // мелочь, которой нет в упрощённой модели
  // Оболочка по кольцам точек со сглаженными нормалями — основа тел, пальцев, лиц и корпусов
  skin(mat, tint, R, { caps = [1, 1], em = 0, eg = 0, uvs = 1, open = false, inv = false } = {}) {
    if (this.thin && R.length > 2) R = thinOut(R, this.thin, this.bone); const c = this.cur, m = R[0].length, n = R.length, N = R.map(r => r.map(() => [0, 0, 0])), cen = R.map(r => { const q = [0, 0, 0]; for (const p of r) for (let k = 0; k < 3; k++) q[k] += p[k] / m; return q; }), w = open ? m - 1 : m; let sgn = 0;
    const F = (a, b, d) => { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], X = d[0] - a[0], Y = d[1] - a[1], Z = d[2] - a[2]; return [y * Z - z * Y, z * X - x * Z, x * Y - y * X]; }, add = (o, v) => { o[0] += v[0]; o[1] += v[1]; o[2] += v[2]; };
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < w; i++) { const k = (i + 1) % m, a = R[j][i], b = R[j][k], d = R[j + 1][i], e = R[j + 1][k], f1 = F(a, b, e), f2 = F(a, e, d); add(N[j][i], f1); add(N[j][k], f1); add(N[j + 1][k], f1); add(N[j][i], f2); add(N[j + 1][k], f2); add(N[j + 1][i], f2); const g = cen[j]; sgn += f1[0] * (a[0] - g[0]) + f1[1] * (a[1] - g[1]) + f1[2] * (a[2] - g[2]); }
    const sg = (sgn < -1e-9) !== inv ? -1 : 1, id = []; /* у плоского листа «наружу» не определить: верим порядку точек */ let v = 0; for (let j = 0; j < n; j++) { if (j) v += Math.hypot(cen[j][0] - cen[j - 1][0], cen[j][1] - cen[j - 1][1], cen[j][2] - cen[j - 1][2]); let u = 0; const row = []; for (let i = 0; i <= w; i++) { const k = i % m, p = R[j][k], q = N[j][k], l = Math.hypot(...q) * sg || 1; if (i) { const o = R[j][(i - 1) % m]; u += Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]); } row.push(this.vert(p, [q[0] / l, q[1] / l, q[2] / l], u * uvs, v * uvs, mat, tint, em, eg)); } id.push(row); }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < w; i++) { const a = id[j][i], b = id[j][i + 1], d = id[j + 1][i], e = id[j + 1][i + 1]; if (sg > 0) { c.tri(a, b, e); c.tri(a, e, d); } else { c.tri(a, e, b); c.tri(a, d, e); } }
    if (!open) for (const e of [0, 1]) if (caps[e]) { const j = e ? n - 1 : 0, r = R[j], o = cen[j], q = cen[e ? n - 2 : 1]; let d = [o[0] - q[0], o[1] - q[1], o[2] - q[2]]; const l = Math.hypot(...d) || 1; d = d.map(x => x / l); const a = this.vert(o, d, 0, 0, mat, tint, em, eg), id2 = r.map(p => this.vert(p, d, (p[0] - o[0] + p[1] - o[1]) * uvs, (p[2] - o[2] + p[1] - o[1]) * uvs, mat, tint, em, eg)); for (let i = 0; i < m; i++) { const k = (i + 1) % m, f = F(o, r[i], r[k]); f[0] * d[0] + f[1] * d[1] + f[2] * d[2] > 0 ? c.tri(a, id2[i], id2[k]) : c.tri(a, id2[k], id2[i]); } }
  }
  // Сечения вдоль оси y: [y, rx, rz, cx, cz, n] (n — «квадратность» 2…8). disp двигает точки — лепка лица и складок
  loft(mat, tint, S, { seg = 12, axis = 'y', disp = null, ...o } = {}) {
    if (this.q < 1) { seg = Math.max(5, Math.round(seg * this.q)); } const R = S.map(([y, rx, rz = rx, cx = 0, cz = 0, n = 2]) => { const r = []; for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2, s = Math.sin(a), k = Math.cos(a), g = n === 2 ? 1 : (Math.abs(s) ** n + Math.abs(k) ** n) ** (-1 / n); let p = [cx + s * rx * g, y, cz + k * rz * g]; if (disp) p = disp(p, a, y) || p; r.push(axis === 'y' ? p : axis === 'z' ? [p[0], p[2], p[1]] : [p[1], p[0], p[2]]); } return r; }); this.skin(mat, tint, R, o);
  }
  // Трубка по ломаной: пальцы, шланги, поручни, ручки
  tube(mat, tint, P, r, { seg = 7, round = true, flat = 1, ...o } = {}) {
    if (this.min) { const R = Array.isArray(r) ? Math.max(...r) : r, L = P.reduce((a, p, i) => i ? a + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1], p[2] - P[i - 1][2]) : 0, 0); if (R < .0125 || L + R < this.min || R * 2 < (this.slim || 0)) return; round = false; }
    if (this.q < 1) seg = Math.max(4, Math.round(seg * this.q)); const V = P.map(p => new THREE.Vector3(...p)), n = V.length, R = [], rr = i => Array.isArray(r) ? r[Math.min(i, r.length - 1)] : r; let up = null;
    const ring = (c, t, q) => { if (!up) { up = Math.abs(t.y) > .9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0); } up = up.clone().addScaledVector(t, -up.dot(t)).normalize(); const sd = new THREE.Vector3().crossVectors(up, t), a = []; for (let i = 0; i < seg; i++) { const g = i / seg * Math.PI * 2, x = Math.sin(g) * q, y = Math.cos(g) * q * flat; a.push([c.x + sd.x * x + up.x * y, c.y + sd.y * x + up.y * y, c.z + sd.z * x + up.z * y]); } R.push(a); };
    for (let i = 0; i < n; i++) { const t = new THREE.Vector3().subVectors(V[Math.min(n - 1, i + 1)], V[Math.max(0, i - 1)]).normalize(); if (round && i === 0) { ring(V[0].clone().addScaledVector(t, -rr(0) * .75), t, rr(0) * .5); } ring(V[i], t, rr(i)); if (round && i === n - 1) { ring(V[i].clone().addScaledVector(t, rr(i) * .6), t, rr(i) * .72); ring(V[i].clone().addScaledVector(t, rr(i) * .92), t, rr(i) * .3); } } this.skin(mat, tint, R, o);
  }
  // Профиль, выдавленный вдоль оси, со снятыми фасками: рамки, ложи, корпуса. poly — точки [a,b] в плоскости, перпендикулярной оси
  ext(mat, tint, poly, t0, t1, { axis = 'x', bev = 0, edge = 1.3, uvs = 1, em = 0, eg = 0, smooth = false } = {}) {
    const pt = (a, b, t) => axis === 'x' ? [t, b, a] : axis === 'z' ? [a, b, t] : [a, t, b], c = this.cur; let ar = 0; const n = poly.length; for (let i = 0; i < n; i++) { const p = poly[i], q = poly[(i + 1) % n]; ar += p[0] * q[1] - q[0] * p[1]; } if (ar < 0) poly = [...poly].reverse();
    const nr = poly.map((p, i) => { const q = poly[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; }), ins = bev ? poly.map((p, i) => { const a = nr[(i + n - 1) % n], b = nr[i], d = 1 + a[0] * b[0] + a[1] * b[1], k = Math.min(1.6, 1 / Math.max(.3, d)); return [p[0] - (a[0] + b[0]) * bev * k, p[1] - (a[1] + b[1]) * bev * k]; }) : poly;
    const flip = axis === 'z' ? 1 : -1, tri = (a, b, d) => flip > 0 ? c.tri(a, b, d) : c.tri(a, d, b), et = bev && edge !== 1 ? (typeof tint === 'function' ? (...a) => tint(...a).map(v => Math.min(1.2, v * edge)) : tint.map(v => Math.min(1.2, v * edge))) : tint, A = (x, y, t) => axis === 'x' ? [t, y, x] : axis === 'z' ? [x, y, t] : [x, t, y];
    const strip = (P, Q, tp, tq, k, tn) => { let u = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, N = nr[i], L = Math.hypot(P[j][0] - P[i][0], P[j][1] - P[i][1]), z = Math.hypot(1, k), na = smooth ? [nr[(i + n - 1) % n][0] + N[0], nr[(i + n - 1) % n][1] + N[1]] : N, nb = smooth ? [nr[j][0] + N[0], nr[j][1] + N[1]] : N, U = q => { const l = Math.hypot(q[0], q[1]) || 1; return A(q[0] / l / z, q[1] / l / z, k / z); };
      const a = this.vert(pt(...P[i], tp), U(na), u * uvs, tp * uvs, mat, tn, em, eg), b = this.vert(pt(...P[j], tp), U(nb), (u + L) * uvs, tp * uvs, mat, tn, em, eg), d = this.vert(pt(...Q[j], tq), U(nb), (u + L) * uvs, tq * uvs, mat, tn, em, eg), e = this.vert(pt(...Q[i], tq), U(na), u * uvs, tq * uvs, mat, tn, em, eg); tri(a, b, d); tri(a, d, e); u += L; } };
    if (bev && this.q >= 1) { strip(ins, poly, t0, t0 + bev, -1, et); strip(poly, poly, t0 + bev, t1 - bev, 0, tint); strip(poly, ins, t1 - bev, t1, 1, et); } else strip(poly, poly, t0, t1, 0, tint);
    const cap = bev && this.q >= 1 ? ins : poly, T = THREE.ShapeUtils.triangulateShape(cap.map(p => new THREE.Vector2(p[0], p[1])), []); for (const [t, s] of [[t0, -1], [t1, 1]]) { const id = cap.map(p => this.vert(pt(...p, t), A(0, 0, s), p[0] * uvs, p[1] * uvs, mat, tint, em, eg)); for (const f of T) s > 0 ? tri(id[f[0]], id[f[1]], id[f[2]]) : tri(id[f[0]], id[f[2]], id[f[1]]); }
  }
  // Коробка со снятыми фасками; кромки светлее — там стирается краска
  bbox(mat, tint, cx, cy, cz, sx, sy, sz, b = .012, o = {}) { if (this.q < 1) return this.cbox(mat, tint, cx, cy, cz, sx, sy, sz, o); const y = sy / 2, z = sz / 2; this.ext(mat, tint, [[cz - z + b, cy - y], [cz + z - b, cy - y], [cz + z, cy - y + b], [cz + z, cy + y - b], [cz + z - b, cy + y], [cz - z + b, cy + y], [cz - z, cy + y - b], [cz - z, cy - y + b]], cx - sx / 2, cx + sx / 2, { bev: b, ...o }); }
  // Геометрия для подвижных объектов (без запекания), в той же плотной упаковке
  geometry(name = 'main') {
    const c = this.chunks.get(name), g = new THREE.BufferGeometry(), n = c.n, no = new Int8Array(n * 4), uv = new Int16Array(n * 2), ti = new Uint8Array(n * 4), ax = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { const j = i * 4; for (let k = 0; k < 3; k++) { no[j + k] = Math.round(c.nor[i * 3 + k] * 127); ti[j + k] = Math.max(0, Math.min(255, c.tint[i * 3 + k] * 204 + .5)); } ti[j + 3] = c.lay[i]; uv[i * 2] = Math.max(-32767, Math.min(32767, Math.round(c.uv[i * 2] * 512))); uv[i * 2 + 1] = Math.max(-32767, Math.min(32767, Math.round(c.uv[i * 2 + 1] * 512))); ax[j] = Math.min(255, c.em[i * 2] * 63.75 + .5);
      if (c.bf) { const f = c.bf[i], r = typeof f === 'function' ? f(c.pos[i * 3], c.pos[i * 3 + 1], c.pos[i * 3 + 2]) : [f || 0, 0, 1]; ax[j + 1] = r[0]; ax[j + 2] = r[1]; ax[j + 3] = Math.round(r[2] * 255); } }
    g.setAttribute('position', new THREE.BufferAttribute(c.pos.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(no, 4, true)); g.setAttribute('tuv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('tint', new THREE.BufferAttribute(ti, 4, true)); g.setAttribute('aux', new THREE.BufferAttribute(ax, 4, true));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? c.idx.slice(0, c.ni) : new Uint16Array(c.idx.subarray(0, c.ni)), 1)); g.computeBoundingSphere(); return g;
  }
}
// q — доля граней, min — порог мелочи, thin — допуск, с которым выбрасываются лишние кольца оболочек (дальние фигуры)
export function dynGeo(fn, q = 1, min = 0, thin = 0) { const b = new Builder(9); b.q = q; b.min = min; b.thin = thin; fn(b); return b.geometry(); }
// Кольцо лишнее, если соседние, соединённые напрямую, проходят не дальше tol от него. У суставов кольца остаются: иначе локоть и колено не сгибаются
function thinOut(R, tol, bone) {
  const n = R.length, m = R[0].length, cen = R.map(r => { const q = [0, 0, 0]; for (const p of r) { q[0] += p[0] / m; q[1] += p[1] / m; q[2] += p[2] / m; } return q; }), W = typeof bone === 'function' ? cen.map(p => { const [a, b, w] = bone(p[0], p[1], p[2]), o = {}; o[a] = (o[a] || 0) + w; o[b] = (o[b] || 0) + 1 - w; return o; }) : null;
  const fit = (a, b) => { const A = cen[a], B = cen[b], d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1; for (let j = a + 1; j < b; j++) { const c = cen[j], t = Math.max(0, Math.min(1, ((c[0] - A[0]) * d[0] + (c[1] - A[1]) * d[1] + (c[2] - A[2]) * d[2]) / l)); for (let i = 0; i < m; i++) { const p = R[j][i], u = R[a][i], v = R[b][i]; if (Math.hypot(u[0] + (v[0] - u[0]) * t - p[0], u[1] + (v[1] - u[1]) * t - p[1], u[2] + (v[2] - u[2]) * t - p[2]) > tol) return false; } if (W) { let e = 0; for (const k of new Set([...Object.keys(W[a]), ...Object.keys(W[b]), ...Object.keys(W[j])])) e += Math.abs((W[a][k] || 0) * (1 - t) + (W[b][k] || 0) * t - (W[j][k] || 0)); if (e * .1 > tol) return false; } } return true; };
  const out = [R[0]]; for (let a = 0; a < n - 1;) { let b = a + 1; while (b + 1 < n && fit(a, b + 1)) b++; out.push(R[b]); a = b; } return out;
}

// ---------- Пересечение отрезка с коробкой ----------
export function segBox(ox, oy, oz, dx, dy, dz, b) { // возвращает t∈[0,1] входа или -1
  let t0 = 0, t1 = 1;
  if (Math.abs(dx) < 1e-9) { if (ox < b.x0 || ox > b.x1) return -1; } else { let a = (b.x0 - ox) / dx, c = (b.x1 - ox) / dx; if (a > c) { const q = a; a = c; c = q; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return -1; }
  if (Math.abs(dz) < 1e-9) { if (oz < b.z0 || oz > b.z1) return -1; } else { let a = (b.z0 - oz) / dz, c = (b.z1 - oz) / dz; if (a > c) { const q = a; a = c; c = q; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return -1; }
  if (Math.abs(dy) < 1e-9) { if (oy < b.y0 || oy > b.y1) return -1; } else { let a = (b.y0 - oy) / dy, c = (b.y1 - oy) / dy; if (a > c) { const q = a; a = c; c = q; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return -1; }
  return t0;
}
export const nearBox = (l, b) => { const x = Math.max(b.x0 - l.x, 0, l.x - b.x1), y = Math.max(b.y0 - l.y, 0, l.y - b.y1), z = Math.max(b.z0 - l.z, 0, l.z - b.z1); return x * x + y * y + z * z < l.r * l.r; };
export function prepLights(lights, occ) { for (const l of lights) l.occ = occ.filter(b => nearBox(l, b) && !(l.x > b.x0 && l.x < b.x1 && l.y > b.y0 && l.y < b.y1 && l.z > b.z0 && l.z < b.z1)); }
export function lightAt(l, x, y, z, n) { // яркость источника в точке с учётом стен
  const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= l.r * l.r) return 0;
  const d = Math.sqrt(d2) || .01; let k = 1; if (n) { k = (dx * n[0] + dy * n[1] + dz * n[2]) / d; if (k <= -.15) return 0; k = .15 + .85 * Math.max(k, 0); }
  if (l.down) k *= .25 + .75 * Math.max(0, Math.min(1, (dy / d + .15) * 1.3));
  const f = 1 - d2 / (l.r * l.r); k *= f * f * l.i / (1 + d2 * .1); if (k < .002) return 0;
  for (const b of l.occ) if (segBox(x, y, z, dx, dy, dz, b) >= 0) return 0;
  return k;
}
// ---------- Светящиеся ореолы (один вызов отрисовки) ----------
const GVS = `precision highp float; in vec3 col; in vec2 info; uniform vec4 uG; uniform float uH, uGl; out vec3 vC;
void main(){ vec4 m = modelViewMatrix*vec4(position,1.); float g = info.y<.5?uG.x:info.y<1.5?uG.y:info.y<2.5?uG.z:uG.w; float d=-m.z; vC = col*g*exp(-d*.035)*smoothstep(.6,2.2,d); gl_Position = projectionMatrix*m; gl_PointSize = min(info.x*uH/max(d,.1), uH*uGl); if(vC.r+vC.g+vC.b<.004) gl_Position=vec4(2.,2.,2.,1.); }`;
const GFS = `precision mediump float; in vec3 vC; out vec4 o; void main(){ float r = length(gl_PointCoord-.5)*2.; float k = max(0.,1.-r); o = vec4(vC*(k*k*.75+pow(k,6.)*.9),1.); }`;
export const uH = { value: 600 }, uGl = { value: .5 }; // uGl — наибольший размер ореола: крупные прозрачные пятна дороже всего обходятся слабым видеочипам
const glowMat = group => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: GVS, fragmentShader: GFS, uniforms: { uG: group, uH, uGl }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
export function makeGlows(list, group) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(l => [l.x, l.y, l.z]), 3)); g.setAttribute('col', new THREE.Float32BufferAttribute(list.flatMap(l => l.c), 3)); g.setAttribute('info', new THREE.Float32BufferAttribute(list.flatMap(l => [l.s, l.g]), 2));
  const p = new THREE.Points(g, glowMat(group)); p.frustumCulled = false; p.renderOrder = 5; return p;
}
// Небо-купол: цвет тумана у горизонта, луна и темнее вверху. Рисуется последним и только там, где ничего не стоит перед ним;
// когда неба не видно (туман, метро), вместо него работает цвет очистки кадра. Купол один на всю игру
let SKY = null; export function makeSky() {
  if (SKY) return SKY; const m = SKY = new THREE.Mesh(new THREE.SphereGeometry(80, 16, 10), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false, uniforms: { uFogC: G.uFogC, uSkyK: { value: 0 }, uLift },
    vertexShader: `out vec3 d; void main(){ d = position; gl_Position = (projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.)).xyww; }`,
    fragmentShader: `precision highp float; in vec3 d; uniform vec3 uFogC; uniform float uSkyK, uLift; out vec4 o; void main(){ vec3 n = normalize(d); vec3 c = mix(uFogC, uFogC*vec3(.35,.4,.5), smoothstep(.08,.7,n.y)*uSkyK); float m = dot(n, normalize(vec3(.75,.42,.55))); c += uSkyK*(vec3(.5,.55,.5)*smoothstep(.9965,.9975,m) + vec3(.06,.075,.085)*pow(max(m,0.),18.)); o = vec4(sqrt(c/(1.+c*.35)+uLift),1.); }` }));
  m.frustumCulled = false; m.renderOrder = 9; return m;
}
// Цвет очистки кадра = цвет тумана после тех же преобразований, что и в шейдере
export const fogRGB = (out, k = v => Math.sqrt(v / (1 + v * .35) + uLift.value), c = G.uFogC.value) => out.setRGB(k(c.x), k(c.y), k(c.z));

// Снег и пыль: точки обёрнуты вокруг камеры, движение считает видеокарта (один вызов отрисовки)
export function makeMotes(N = 220) {
  const a = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) a[i] = Math.random(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, uniforms: { uH, uTime: G.uTime, uFogC: G.uFogC, uFall: { value: .1 }, uSize: { value: .01 }, uK: { value: 0 }, uLit: { value: .2 }, uDrift: { value: 0 }, uRain: { value: 0 } },
    vertexShader: `uniform float uH,uTime,uFall,uSize,uDrift; out float k; void main(){ vec3 b=vec3(14.,6.,14.); vec3 q=position*b; q.y-=uTime*uFall*(.7+.6*position.x); q.x+=uDrift+sin(uTime*.5+position.z*40.)*.35; q.z+=cos(uTime*.4+position.x*40.)*.35; vec3 c=cameraPosition; vec3 w=mod(q-c+b*.5,b)-b*.5+c; vec4 m=viewMatrix*vec4(w,1.); float d=-m.z; k=smoothstep(.5,1.4,d)*smoothstep(7.,4.,d)*step(-.9,w.y); gl_Position=projectionMatrix*m; gl_PointSize=max(1.5,uSize*(.6+position.y)*uH/max(d,.3)); if(k<.02) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader: `precision mediump float; uniform vec3 uFogC; uniform float uK,uLit,uRain; in float k; out vec4 o; void main(){ vec2 q=gl_PointCoord-.5; float r=length(q)*2.; float a=max(0.,1.-r); if(uRain>.5) a=smoothstep(.05,.01,abs(q.x+q.y*.12))*smoothstep(.5,.1,abs(q.y))*.8; o=vec4(sqrt(uFogC*2.+uLit),a*k*uK); }` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 5; return p;
}
