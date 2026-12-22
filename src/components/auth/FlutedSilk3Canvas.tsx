import React, { useEffect, useRef, useState } from 'react';

export interface FlutedSilk3CanvasProps {
  stageMode?: 'auth' | 'flow';
  dir?: 'ltr' | 'rtl';
  className?: string;
}

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Pass 1: Smooth Silk Gradient Field rendered into a tiny aspect-matched FBO (~384px wide)
// with hardware LINEAR filtering. Eliminates ~190x redundant shader evaluations vs running
// the full domain-warped OKLCH silk math at 4K/DPR-1.5 inside the 3-channel RGB loop.
// - Skips the inactive stage completely when u_flow is settled at 0.0 or 1.0 (2x extra win).
// - All constant sRGB/OKLab/OKLCH base colors are precomputed once on CPU as uniforms.
// - Outputs sqrt(linearRgb) so an 8-bit RGBA FBO preserves high-precision dark/light tones
//   with zero WebGL extensions required.
const SILK_FIELD_FRAG_SRC = `
precision mediump float;

varying vec2 v_uv;

uniform float u_time;
uniform float u_flow;   // 0.0 = auth, 1.0 = flow (smoothly eased)
uniform float u_rtl;    // 0.0 = LTR, 1.0 = RTL

// Precomputed OKLab constants (zero per-pixel pow() conversions)
uniform vec3 u_labBase;
uniform vec3 u_labCool;
uniform vec3 u_labIvory;
uniform vec3 u_labPeach;
uniform vec3 u_labBlush;
uniform vec3 u_labEmber;

const float TAU = 6.28318530718;
const float DEG = 0.01745329252;

float gauss(float d, float w) {
  float q = d / w;
  return exp(-(q * q));
}

vec3 oklabToRgb(vec3 lab) {
  float l_ = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
  float m_ = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
  float s_ = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;
  float l = l_ * l_ * l_;
  float m = m_ * m_ * m_;
  float s = s_ * s_ * s_;
  return vec3(
    +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );
}

vec3 oklchToOklab(vec3 lch) {
  return vec3(lch.x, lch.y * cos(lch.z), lch.y * sin(lch.z));
}

vec3 mixOklch(vec3 a, vec3 b, float t) {
  float dh = mod(b.z - a.z + 3.14159265359, TAU) - 3.14159265359;
  return vec3(mix(a.x, b.x, t), mix(a.y, b.y, t), a.z + dh * t);
}

// Smooth 2-step analytical domain warp (Inigo Quilez inspired, zero noise texture)
vec2 silkWarp(vec2 p, float t) {
  float s = t * 0.22;
  vec2 q = vec2(
    sin(p.x * 2.15 + p.y * 1.45 + s * 1.15) + 0.45 * cos(p.y * 3.1 - s * 0.78),
    cos(p.x * 1.75 - p.y * 2.05 - s * 0.92) + 0.42 * sin(p.x * 2.85 + s * 0.65)
  ) * 0.42;
  vec2 r = vec2(
    sin((p.x + q.x * 1.25) * 2.4 - (p.y + q.y * 0.95) * 1.65 + s * 0.7),
    cos((p.x + q.x * 0.90) * 1.9 + (p.y + q.y * 1.20) * 2.30 - s * 0.55)
  );
  return vec2(q.x * 0.52 + r.x * 0.24, q.y * 0.46 + r.y * 0.22);
}

float lineAuth(float u, float wY, float t) {
  float a = 0.12 + 0.76 * smoothstep(0.27, 0.69, u) - 0.08 * smoothstep(0.80, 1.0, u);
  return a + 0.026 * sin(u * 4.9 + t * 0.24) + wY * 0.055;
}

float lineFlow(float u, float wY, float t) {
  float b = 0.89 + 0.038 * sin(u * 6.2 + 0.35) - 0.030 * smoothstep(0.0, 0.20, 1.0 - abs(u - 0.5) * 2.0);
  return b + 0.020 * sin(u * 4.4 - t * 0.20) + wY * 0.042;
}

// Curved warm sunset OKLCH ramp (preserves luminous chroma across apricot -> coral -> rose)
vec3 silkWaveOklab(float cu, float foldBias) {
  vec3 lchApricot = vec3(0.855, 0.118, 58.0 * DEG);
  vec3 lchFlame   = vec3(0.755, 0.172, 43.0 * DEG);
  vec3 lchOrange  = vec3(0.668, 0.196, 35.0 * DEG);
  vec3 lchCoral   = vec3(0.672, 0.186, 17.0 * DEG);
  vec3 lchRose    = vec3(0.648, 0.174,  2.0 * DEG);

  float s = clamp(cu + foldBias * 0.08, 0.0, 1.0);
  vec3 c = mixOklch(lchApricot, lchFlame, smoothstep(0.02, 0.28, s));
  c = mixOklch(c, lchOrange, smoothstep(0.20, 0.48, s));
  c = mixOklch(c, lchCoral, smoothstep(0.46, 0.78, s));
  c = mixOklch(c, lchRose, smoothstep(0.74, 1.00, s));
  c.y *= 1.055;
  return oklchToOklab(c);
}

vec3 scenePlaneAt(float u, float yTop, float t, float isFlowSide) {
  vec2 warp = silkWarp(vec2(u * 1.15, yTop * 0.95), t);
  float uW = u + warp.x * 0.055;
  float yW = yTop + warp.y * 0.028;

  float drift = 0.045 + 0.018 * sin(t * 0.16);
  float echoShift = -0.062 + 0.020 * cos(t * 0.14);

  float yLine = mix(lineAuth(uW, warp.y, t), lineFlow(uW, warp.y, t), isFlowSide);
  float yHaze = mix(
    lineAuth(u + drift, warp.y * 0.7, t * 0.85),
    lineFlow(u + drift, warp.y * 0.7, t * 0.85),
    isFlowSide
  );
  float yEcho = mix(
    lineAuth(u + echoShift, -warp.y * 0.6, t * 0.72 + 1.4),
    lineFlow(u + echoShift, -warp.y * 0.6, t * 0.72 + 1.4),
    isFlowSide
  );

  float envMain = smoothstep(-0.04, 0.19, u) * (1.0 - smoothstep(0.89, 1.06, u));

  // Cool alabaster simultaneous contrast in calm negative space
  float coolArea = smoothstep(0.48, 0.92, u) * (1.0 - smoothstep(0.06, 0.64, yTop));
  vec3 lab = mix(u_labBase, u_labCool, coolArea * mix(0.65, 0.45, isFlowSide));

  // Plane 1: Analytical deep frosted haze
  float hMask = gauss(yW - (yHaze - 0.07), 0.265) * envMain;
  vec3 hazeLab = mix(u_labPeach, u_labBlush, smoothstep(0.32, 0.86, u));
  lab = mix(lab, hazeLab, clamp(hMask * 0.62, 0.0, 0.68));

  float lowerWash = smoothstep(yLine - 0.04, yLine + 0.36, yW) * envMain * mix(0.16, 0.10, isFlowSide);
  lab = mix(lab, hazeLab, lowerWash);

  // Plane 2: Backlit ivory/apricot studio lamp bloom behind the silk crest
  float bloomDy = yW - (yLine - 0.065);
  float bloomMask = (bloomDy < 0.0 ? gauss(bloomDy, 0.205) : gauss(bloomDy, 0.155)) * envMain;
  vec3 bloomCol = mix(u_labIvory, u_labPeach, smoothstep(0.08, 0.64, uW));
  lab = mix(lab, bloomCol, clamp(bloomMask * mix(0.66, 0.50, isFlowSide), 0.0, 0.72));

  // Plane 3: Soft secondary double-reflection echo wave
  float echoDy = yW - (yEcho + 0.048);
  float echoMask = gauss(echoDy, 0.145) * envMain * mix(0.36, 0.26, isFlowSide);
  lab = mix(lab, silkWaveOklab(u + 0.06, -warp.x), echoMask);

  // Plane 4: Primary sculpted silk wave with variable fold thickness
  float dy = yW - yLine;
  float foldThick = 0.025 * warp.x;
  float wUp = 0.165 + foldThick + 0.072 * gauss(uW - 0.21, 0.16) - 0.032 * gauss(uW - 0.49, 0.13);
  float wDn = 0.128 + foldThick * 0.6 + 0.056 * gauss(uW - 0.20, 0.17);
  float waveMask = gauss(dy, dy < 0.0 ? max(wUp, 0.08) : max(wDn, 0.07)) * envMain;

  float shift = sin(t * 0.17) * 0.032;
  lab = mix(lab, silkWaveOklab(uW + shift, warp.y), clamp(waveMask * mix(0.89, 0.76, isFlowSide), 0.0, 0.94));

  // Plane 5: Restrained #C22B0D ember silk fold inside the warm shoulder
  float emberX = 0.44 + 0.035 * sin(t * 0.19) + warp.x * 0.03;
  float emberMask = gauss(dy - 0.012, 0.058) * gauss(uW - emberX, 0.155) * envMain;
  lab = mix(lab, u_labEmber, clamp(emberMask * mix(0.56, 0.36, isFlowSide), 0.0, 0.62));

  // Airy breathing room keeps typography effortlessly serene & crisp
  float calmAuth = smoothstep(0.52, 0.86, u) * (1.0 - smoothstep(0.16, 0.56, yTop));
  float calmFlow = gauss(u - 0.5, 0.36) * (1.0 - smoothstep(0.28, 0.62, yTop));
  lab = mix(lab, u_labBase, mix(calmAuth * 0.46, calmFlow * 0.62, isFlowSide));

  return max(oklabToRgb(lab), vec3(0.0));
}

void main() {
  float yTop = 1.0 - v_uv.y;
  float uAuth = mix(v_uv.x, 1.0 - v_uv.x, u_rtl);
  float uFlow = 1.0 - uAuth;

  // Stage-skipping: evaluate only the active stage when settled (2x faster!)
  vec3 lin;
  if (u_flow <= 0.001) {
    lin = scenePlaneAt(uAuth, yTop, u_time, 0.0);
  } else if (u_flow >= 0.999) {
    lin = scenePlaneAt(uFlow, yTop, u_time, 1.0);
  } else {
    vec3 cAuth = scenePlaneAt(uAuth, yTop, u_time, 0.0);
    vec3 cFlow = scenePlaneAt(uFlow, yTop, u_time, 1.0);
    lin = mix(cAuth, cFlow, u_flow);
  }

  // Fast gamma-2.0 encode for near-16-bit precision in standard RGBA8 FBO
  gl_FragColor = vec4(sqrt(clamp(lin, 0.0, 1.0)), 1.0);
}
`;

// Pass 2: Ultra-lightweight Full-Res 44-Rib Cylindrical Glass Compositor
// Performs only 3 hardware-filtered texture fetches per pixel (R/G/B prism dispersion),
// keeping rib edges razor-sharp at DPR 1.5 while costing a tiny fraction of the old shader.
const GLASS_PASS_FRAG_SRC = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

varying vec2 v_uv;

uniform sampler2D u_silkTex;
uniform vec2 u_res;
uniform float u_time;
uniform float u_rtl;    // mirrors softbox luminance only; rib bevel lighting stays FIXED!

const float RIBS = 44.0;
const float TAU  = 6.28318530718;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 linToSrgb(vec3 c) {
  c = max(c, vec3(0.00001));
  return mix(
    c * 12.92,
    1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055,
    step(vec3(0.0031308), c)
  );
}

// Fast gamma-2.0 decode matching Pass 1 encode (1 multiply, zero pow())
vec3 sampleSilkLinear(vec2 uv) {
  vec3 s = texture2D(u_silkTex, clamp(uv, 0.0, 1.0)).rgb;
  return s * s;
}

vec3 pearlescentSheen(float cosTheta, float filmPhase) {
  float phase = filmPhase * 0.55 + (1.0 - cosTheta) * 1.18;
  float iridB = 0.5 + 0.5 * cos(TAU * (phase + 0.28));
  return mix(vec3(1.0, 0.975, 0.945), mix(vec3(1.0, 0.92, 0.94), vec3(0.95, 0.96, 1.0), iridB), 0.45);
}

void main() {
  vec2 p = gl_FragCoord.xy;
  vec2 uv = v_uv;

  // Fixed 44 vertical cylindrical glass flutes
  float w = u_res.x / RIBS;
  float ribId = floor(p.x / w);
  float f = fract(p.x / w);
  float l = f - 0.5;

  // Exact cylindrical lens bending: bend = l * 1.05 + 2.4 * l^3
  float bend = l * 1.05 + 2.4 * l * l * l;

  // Physical cylindrical rib thickness profile
  float cylHeight = sqrt(max(1.0 - 4.0 * l * l, 0.0));
  float thinShoulder = 1.0 - cylHeight;
  float cosTheta = clamp(cylHeight, 0.05, 1.0);

  // Anti-aliased seam smoothing
  float aa = 1.25 / max(w, 1.0);
  float seamEdge = smoothstep(0.0, aa, f) * smoothstep(1.0, 1.0 - aa, f);

  // Soft vertical meniscus curvature (NO random frost noise -> pure analytical silk!)
  float yTex = uv.y - l * l * 0.011 - (hash12(vec2(ribId, 3.0)) - 0.5) * 0.0045;

  // Soft lenticular silk blend with subtle RGB prism dispersion (3 fast texture taps)
  float sliceAmt = 0.52;
  float dispFactor = 0.088;
  float invResX = w / u_res.x;

  vec3 col;
  float dR = bend * (1.0 - dispFactor);
  float dG = bend;
  float dB = bend * (1.0 + dispFactor);

  float xR = mix(uv.x + dR * invResX * 0.85, (ribId + 0.5 + dR) * invResX, sliceAmt);
  float xG = mix(uv.x + dG * invResX * 0.85, (ribId + 0.5 + dG) * invResX, sliceAmt);
  float xB = mix(uv.x + dB * invResX * 0.85, (ribId + 0.5 + dB) * invResX, sliceAmt);

  col.r = sampleSilkLinear(vec2(xR, yTex)).r;
  col.g = sampleSilkLinear(vec2(xG, yTex)).g;
  col.b = sampleSilkLinear(vec2(xB, yTex)).b;

  // Gentle adaptive saturation lift (Apple Liquid Glass vibrancy)
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float chroma = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
  col = max(mix(vec3(luma), col, 1.06), vec3(0.0));
  float colorMask = clamp(smoothstep(0.012, 0.28, (1.0 - luma) + chroma * 0.60), 0.0, 1.0);

  // Soft directional studio softbox falloff (mirrors in RTL; rib bevels stay FIXED!)
  float compX = mix(uv.x, 1.0 - uv.x, u_rtl);
  float studioLight = 0.68 + 0.36 * (1.0 - smoothstep(0.0, 0.88, compX)) * (0.65 + 0.35 * uv.y);
  float glassVis = mix(0.20, 1.0, colorMask) * studioLight;

  // Backlit Subsurface Scattering (SSS) & cylindrical thickness depth
  float sssGlow = thinShoulder * thinShoulder * colorMask * 0.14;
  col += max(col, vec3(0.001)) * vec3(1.14, 1.04, 0.96) * sssGlow * studioLight;
  col *= 1.0 - vec3(0.008, 0.022, 0.030) * cylHeight * colorMask * 0.55;

  // Fixed per-rib optical bevel lighting (NEVER mirrors in RTL!)
  float dLead = (l + 0.435) / 0.056;
  float leadFresnel = exp(-(dLead * dLead)) * seamEdge;
  float edgeRim = (1.0 - smoothstep(-0.5, -0.43, l)) * seamEdge;

  float dSpec = (l + 0.29) / 0.135;
  float specRidge = exp(-(dSpec * dSpec));

  float trailShadow = smoothstep(0.16, 0.5, l);
  float dSeam = abs(l) - 0.5;
  float groove = exp(-((dSeam / 0.030) * (dSeam / 0.030)));

  // Warm-tinted glass absorption shadow
  col *= 1.0 - vec3(0.022, 0.062, 0.082) * trailShadow * 0.072 * glassVis;
  col *= 1.0 - vec3(0.026, 0.048, 0.060) * groove * 0.032 * mix(0.45, 1.0, colorMask);

  // Whisper-subtle champagne -> blush -> pearl grazing sheen
  float filmPhase = u_time * 0.04 + compX * 0.35 + uv.y * 0.18 + ribId * 0.03;
  vec3 pearlTint = pearlescentSheen(cosTheta, filmPhase);
  float pearlMask = (edgeRim * 0.095 + leadFresnel * 0.085 + specRidge * 0.064) * glassVis;
  col = mix(col, pearlTint, clamp(pearlMask, 0.0, 0.28));

  // Crisp ivory leading rim
  col = mix(col, vec3(1.0, 0.996, 0.992), clamp(edgeRim * 0.055 * glassVis, 0.0, 0.16));

  // Convert linear -> sRGB + invisible 1-LSB TPDF anti-banding dithering
  vec3 srgb = linToSrgb(clamp(col, 0.0, 1.0));
  float r1 = hash12(p + vec2(12.4, 57.8));
  float r2 = hash12(p + vec2(83.9, 19.2));
  float tpdf = (r1 + r2 - 1.0) * (1.0 / 255.0);

  gl_FragColor = vec4(clamp(srgb + vec3(tpdf), 0.0, 1.0), 1.0);
}
`;

// Exact CPU precomputation helpers matching the original OKLab/OKLCH shader math
function srgbToLinVal(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function rgbToOklabTuple(r: number, g: number, b: number): [number, number, number] {
  const rl = srgbToLinVal(r);
  const gl = srgbToLinVal(g);
  const bl = srgbToLinVal(b);
  const l = Math.cbrt(Math.max(0.4122214708 * rl + 0.5363325363 * gl + 0.0514459929 * bl, 1e-5));
  const m = Math.cbrt(Math.max(0.2119034982 * rl + 0.6806995451 * gl + 0.1073969566 * bl, 1e-5));
  const s = Math.cbrt(Math.max(0.0883024619 * rl + 0.2817188376 * gl + 0.6299787005 * bl, 1e-5));
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}

function oklchDegToOklabTuple(L: number, C: number, hDeg: number): [number, number, number] {
  const rad = (hDeg * Math.PI) / 180;
  return [L, C * Math.cos(rad), C * Math.sin(rad)];
}

const PRECOMPUTED_LAB = {
  base: rgbToOklabTuple(0.962, 0.953, 0.950),
  cool: rgbToOklabTuple(0.959, 0.954, 0.968),
  ivory: oklchDegToOklabTuple(0.968, 0.036, 78.0),
  peach: oklchDegToOklabTuple(0.892, 0.088, 55.0),
  blush: oklchDegToOklabTuple(0.868, 0.098, 8.0),
  ember: oklchDegToOklabTuple(0.515, 0.175, 29.0),
};

const FALLBACK_BG_LTR = [
  'radial-gradient(ellipse 70% 62% at 12% 14%, rgba(255, 165, 102, 0.34) 0%, rgba(245, 92, 23, 0.12) 40%, transparent 72%)',
  'radial-gradient(ellipse 68% 60% at 90% 86%, rgba(245, 92, 117, 0.28) 0%, rgba(245, 140, 175, 0.09) 44%, transparent 74%)',
  '#F5F3F2',
].join(', ');

const FALLBACK_BG_RTL = [
  'radial-gradient(ellipse 70% 62% at 88% 14%, rgba(255, 165, 102, 0.34) 0%, rgba(245, 92, 23, 0.12) 40%, transparent 72%)',
  'radial-gradient(ellipse 68% 60% at 10% 86%, rgba(245, 92, 117, 0.28) 0%, rgba(245, 140, 175, 0.09) 44%, transparent 74%)',
  '#F5F3F2',
].join(', ');

const MAX_DPR = 1.5;
const FIELD_MAX_W = 384; // tiny smooth FBO width (hardware bilinear upscale is indistinguishable!)
const FIELD_MAX_H = 240;
const FRAME_INTERVAL_MS = 1000 / 30;
const REDUCED_MOTION_TIME = 2.0;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function linkProgram(gl: WebGLRenderingContext, vs: WebGLShader, fs: WebGLShader): WebGLProgram | null {
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

export const FlutedSilk3Canvas: React.FC<FlutedSilk3CanvasProps> = ({
  stageMode = 'auth',
  dir = 'ltr',
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const targetFlowRef = useRef<number>(stageMode === 'flow' ? 1 : 0);
  const targetRtlRef = useRef<number>(dir === 'rtl' ? 1 : 0);
  const wakeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    targetFlowRef.current = stageMode === 'flow' ? 1 : 0;
    wakeRef.current?.();
  }, [stageMode]);

  useEffect(() => {
    targetRtlRef.current = dir === 'rtl' ? 1 : 0;
    wakeRef.current?.();
  }, [dir]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;

    let gl: WebGLRenderingContext | null = null;
    let vsShared: WebGLShader | null = null;
    let fsField: WebGLShader | null = null;
    let fsGlass: WebGLShader | null = null;
    let progField: WebGLProgram | null = null;
    let progGlass: WebGLProgram | null = null;
    let posBuffer: WebGLBuffer | null = null;
    let fbo: WebGLFramebuffer | null = null;
    let fieldTex: WebGLTexture | null = null;
    let fieldW = 320;
    let fieldH = 180;

    // Pass 1 uniform locations
    let fPosLoc = -1;
    let fUTime: WebGLUniformLocation | null = null;
    let fUFlow: WebGLUniformLocation | null = null;
    let fURtl: WebGLUniformLocation | null = null;

    // Pass 2 uniform locations
    let gPosLoc = -1;
    let gUSilkTex: WebGLUniformLocation | null = null;
    let gURes: WebGLUniformLocation | null = null;
    let gUTime: WebGLUniformLocation | null = null;
    let gURtl: WebGLUniformLocation | null = null;

    let disposed = false;
    let lost = false;
    let rafId = 0;
    let lastDrawMs = 0;
    let elapsedSec = 0;
    let lastTickMs = performance.now();
    let curFlow = targetFlowRef.current;

    const isMotionOff = () => {
      if (document.documentElement.getAttribute('data-atr-motion') === 'off') return true;
      return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    };

    const isPaused = () =>
      document.hidden ||
      document.documentElement.getAttribute('data-atr-curtain') === 'active';

    const allocateFieldTarget = (cssW: number, cssH: number) => {
      if (!gl || !fieldTex || !fbo) return;
      const aspect = Math.max(cssW / Math.max(cssH, 1), 0.25);
      let nextFW = Math.min(FIELD_MAX_W, Math.max(192, Math.round(cssW * 0.28)));
      let nextFH = Math.round(nextFW / aspect);
      if (nextFH > FIELD_MAX_H) {
        nextFH = FIELD_MAX_H;
        nextFW = Math.max(128, Math.round(nextFH * aspect));
      }
      if (nextFW === fieldW && nextFH === fieldH) return;
      fieldW = nextFW;
      fieldH = nextFH;

      gl.bindTexture(gl.TEXTURE_2D, fieldTex);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        fieldW,
        fieldH,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null
      );
    };

    const initGL = (): boolean => {
      gl = canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'low-power',
        preserveDrawingBuffer: false,
      });
      if (!gl) return false;

      vsShared = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      fsField = compileShader(gl, gl.FRAGMENT_SHADER, SILK_FIELD_FRAG_SRC);
      fsGlass = compileShader(gl, gl.FRAGMENT_SHADER, GLASS_PASS_FRAG_SRC);
      if (!vsShared || !fsField || !fsGlass) return false;

      progField = linkProgram(gl, vsShared, fsField);
      progGlass = linkProgram(gl, vsShared, fsGlass);
      if (!progField || !progGlass) return false;

      posBuffer = gl.createBuffer();
      if (!posBuffer) return false;
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW
      );

      // Setup Pass 1 static uniforms once
      gl.useProgram(progField);
      fPosLoc = gl.getAttribLocation(progField, 'a_pos');
      fUTime = gl.getUniformLocation(progField, 'u_time');
      fUFlow = gl.getUniformLocation(progField, 'u_flow');
      fURtl = gl.getUniformLocation(progField, 'u_rtl');
      gl.uniform3fv(gl.getUniformLocation(progField, 'u_labBase'), PRECOMPUTED_LAB.base);
      gl.uniform3fv(gl.getUniformLocation(progField, 'u_labCool'), PRECOMPUTED_LAB.cool);
      gl.uniform3fv(gl.getUniformLocation(progField, 'u_labIvory'), PRECOMPUTED_LAB.ivory);
      gl.uniform3fv(gl.getUniformLocation(progField, 'u_labPeach'), PRECOMPUTED_LAB.peach);
      gl.uniform3fv(gl.getUniformLocation(progField, 'u_labBlush'), PRECOMPUTED_LAB.blush);
      gl.uniform3fv(gl.getUniformLocation(progField, 'u_labEmber'), PRECOMPUTED_LAB.ember);

      // Setup Pass 2 static uniforms once
      gl.useProgram(progGlass);
      gPosLoc = gl.getAttribLocation(progGlass, 'a_pos');
      gUSilkTex = gl.getUniformLocation(progGlass, 'u_silkTex');
      gURes = gl.getUniformLocation(progGlass, 'u_res');
      gUTime = gl.getUniformLocation(progGlass, 'u_time');
      gURtl = gl.getUniformLocation(progGlass, 'u_rtl');
      gl.uniform1i(gUSilkTex, 0);

      // Create low-res RGBA8 bilinear FBO texture
      fieldTex = gl.createTexture();
      fbo = gl.createFramebuffer();
      if (!fieldTex || !fbo) return false;

      gl.bindTexture(gl.TEXTURE_2D, fieldTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        fieldW,
        fieldH,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null
      );

      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fieldTex, 0);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (status !== gl.FRAMEBUFFER_COMPLETE) return false;

      return true;
    };

    const disposeGL = () => {
      if (!gl) return;
      if (fbo) gl.deleteFramebuffer(fbo);
      if (fieldTex) gl.deleteTexture(fieldTex);
      if (posBuffer) gl.deleteBuffer(posBuffer);
      if (vsShared) gl.deleteShader(vsShared);
      if (fsField) gl.deleteShader(fsField);
      if (fsGlass) gl.deleteShader(fsGlass);
      if (progField) gl.deleteProgram(progField);
      if (progGlass) gl.deleteProgram(progGlass);
      fbo = null;
      fieldTex = null;
      posBuffer = null;
      vsShared = null;
      fsField = null;
      fsGlass = null;
      progField = null;
      progGlass = null;
    };

    const resize = () => {
      if (!gl) return;
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(rect.width, 1);
      const cssH = Math.max(rect.height, 1);
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const nextW = Math.max(1, Math.round(cssW * dpr));
      const nextH = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      allocateFieldTarget(cssW, cssH);
    };

    const drawSingle = (timeVal: number) => {
      if (!gl || !progField || !progGlass || !fbo || !fieldTex || !posBuffer || lost || disposed) {
        return;
      }

      gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);

      // Pass 1: Render silky OKLCH gradient field into tiny FBO (~384x216)
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, fieldW, fieldH);
      gl.useProgram(progField);
      gl.enableVertexAttribArray(fPosLoc);
      gl.vertexAttribPointer(fPosLoc, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1f(fUTime, timeVal);
      gl.uniform1f(fUFlow, curFlow);
      gl.uniform1f(fURtl, targetRtlRef.current);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Pass 2: Composite crisp full-resolution 44-rib cylindrical glass
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(progGlass);
      gl.enableVertexAttribArray(gPosLoc);
      gl.vertexAttribPointer(gPosLoc, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, fieldTex);
      gl.uniform2f(gURes, canvas.width, canvas.height);
      gl.uniform1f(gUTime, timeVal);
      gl.uniform1f(gURtl, targetRtlRef.current);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || lost || !gl || isPaused()) return;

      if (isMotionOff()) {
        curFlow = targetFlowRef.current;
        drawSingle(REDUCED_MOTION_TIME);
        return;
      }

      const dtMs = now - lastDrawMs;
      if (dtMs >= FRAME_INTERVAL_MS || lastDrawMs === 0) {
        const stepSec = Math.min(Math.max((now - lastTickMs) * 0.001, 0), 0.1);
        elapsedSec += stepSec;
        lastTickMs = now;
        lastDrawMs = now;

        curFlow += (targetFlowRef.current - curFlow) * 0.08;
        if (Math.abs(targetFlowRef.current - curFlow) < 0.0005) {
          curFlow = targetFlowRef.current;
        }
        drawSingle(elapsedSec);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const startOrRedraw = () => {
      if (disposed || lost || !gl) return;
      if (isPaused()) {
        stopLoop();
        return;
      }
      if (isMotionOff()) {
        stopLoop();
        curFlow = targetFlowRef.current;
        drawSingle(REDUCED_MOTION_TIME);
        return;
      }
      if (!rafId) {
        lastTickMs = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    wakeRef.current = () => {
      startOrRedraw();
    };

    if (!initGL()) {
      setContextLost(true);
      return;
    }

    resize();
    if (isMotionOff()) {
      curFlow = targetFlowRef.current;
      drawSingle(REDUCED_MOTION_TIME);
    } else {
      lastDrawMs = 0;
      startOrRedraw();
    }

    const onContextLost = (e: Event) => {
      e.preventDefault();
      lost = true;
      stopLoop();
      setContextLost(true);
    };

    const onContextRestored = () => {
      lost = false;
      setContextLost(false);
      if (initGL()) {
        resize();
        lastDrawMs = 0;
        startOrRedraw();
      }
    };

    const onVisibility = () => startOrRedraw();

    const onResize = () => {
      resize();
      drawSingle(isMotionOff() ? REDUCED_MOTION_TIME : elapsedSec);
    };

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => onResize())
        : null;
    ro?.observe(canvas);

    const mo =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => startOrRedraw())
        : null;
    mo?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-atr-motion', 'data-atr-curtain'],
    });

    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const onMq = () => startOrRedraw();
    mq?.addEventListener?.('change', onMq);

    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      disposed = true;
      wakeRef.current = null;
      stopLoop();
      ro?.disconnect();
      mo?.disconnect();
      mq?.removeEventListener?.('change', onMq);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', onResize);
      disposeGL();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-testid="fluted-silk3-canvas"
      data-context-lost={contextLost ? 'true' : undefined}
      aria-hidden="true"
      className={`onboarding-layer-thermal onboarding-layer-fluted-silk3 ${className}`}
      style={{
        background: dir === 'rtl' ? FALLBACK_BG_RTL : FALLBACK_BG_LTR,
      }}
    />
  );
};
