import React, { useEffect, useRef } from 'react';
import type { AuthBackdropTone } from './authBackdropConcepts';

export interface FlutedPrismCanvasProps {
  stageMode?: 'auth' | 'flow';
  dir?: 'ltr' | 'rtl';
  tone?: AuthBackdropTone;
  ribPitch?: number;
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

// 4K Anti-Banding Optical Fluted Frosted Glass Fragment Shader
// - Sculpted OKLab gradient wave (architectural diagonal sweep / horizon arch)
// - True semi-cylindrical reeded glass normal & UV refraction
// - Subtle chromatic prism dispersion along rib slopes
// - Multi-tap frosted acid-etch diffusion along the vertical flute axis
// - Specular rim sheen catching directional daylight
// - Triangular PDF (TPDF) dithering eliminating 8-bit 4K color banding
const FRAG_SRC = `
precision highp float;

varying vec2 v_uv;

uniform vec2 u_res;
uniform float u_time;
uniform float u_stage;      // 0.0 = auth split, 1.0 = flow centered
uniform float u_rtl;        // 0.0 = ltr, 1.0 = rtl
uniform float u_cool;       // 0.0 = warm alabaster/terracotta, 1.0 = cool porcelain/glacier
uniform float u_rib_px;     // physical rib pitch in CSS pixels
uniform float u_dpr;
uniform vec2 u_pointer;     // smoothed normalized pointer 0..1

// Fast high-precision hashes for TPDF dithering (zero tiling artifacts)
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// Smooth 2D value noise for organic light breathing
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i + vec2(0.0, 0.0)), hash12(i + vec2(1.0, 0.0)), u.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

// sRGB <-> Linear helpers
vec3 srgbToLinear(vec3 c) {
  return mix(c / 12.92, pow(max((c + 0.055) / 1.055, vec3(0.00001)), vec3(2.4)), step(vec3(0.04045), c));
}

vec3 linearToSrgb(vec3 c) {
  c = max(c, vec3(0.00001));
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}

// Linear RGB <-> OKLab (perceptually uniform, zero muddy mid-zones)
vec3 rgbToOklab(vec3 c) {
  float l = 0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b;
  float m = 0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b;
  float s = 0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b;
  float l_ = pow(max(l, 0.00001), 0.3333333333);
  float m_ = pow(max(m, 0.00001), 0.3333333333);
  float s_ = pow(max(s, 0.00001), 0.3333333333);
  return vec3(
    0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_
  );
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

// Sculpted gradient field evaluated at any UV (called with refracted & diffused UVs)
vec3 sampleSculptedGradient(vec2 uv, float t) {
  float aspect = u_res.x / max(u_res.y, 1.0);
  // Mirror horizontally in RTL so light sweeps naturally toward the reading start
  vec2 p = vec2(mix(uv.x, 1.0 - uv.x, u_rtl), uv.y);

  // Subtle slow organic drift + gentle cursor parallax
  vec2 drift = vec2(
    sin(t * 0.21) * 0.025 + cos(t * 0.13) * 0.015,
    cos(t * 0.18) * 0.022
  );
  vec2 ptrOffset = (vec2(mix(u_pointer.x, 1.0 - u_pointer.x, u_rtl), u_pointer.y) - 0.5) * 0.045;
  p += ptrOffset;

  // Aspect-corrected coordinates for perfectly circular/elliptical sculptural forms
  vec2 pa = vec2((p.x - 0.5) * aspect, p.y - 0.5);

  // Domain warp: ultra-gentle silk curvature (no chaotic turbulence)
  float warpA = sin(p.y * 3.1 + t * 0.22 + p.x * 1.4) * 0.085;
  float warpB = (vnoise(p * 2.4 + vec2(t * 0.06, -t * 0.04)) - 0.5) * 0.09;
  float curve = warpA + warpB;

  // Palette Stops (converted once into OKLab for luminous, non-muddy interpolation)
  // Warm: Alabaster base + Sunlit Ivory + Champagne Sand + Peach Clay + Signature Terracotta + Deep Sienna Blush
  vec3 wBase   = rgbToOklab(srgbToLinear(vec3(0.965, 0.957, 0.945))); // #F6F4F1 Alabaster
  vec3 wIvory  = rgbToOklab(srgbToLinear(vec3(1.000, 0.992, 0.978))); // #FFFDFA Sunlit Porcelain
  vec3 wSand   = rgbToOklab(srgbToLinear(vec3(0.953, 0.855, 0.776))); // #F3DAC6 Champagne Sand
  vec3 wPeach  = rgbToOklab(srgbToLinear(vec3(0.941, 0.722, 0.588))); // #F0B896 Warm Apricot
  vec3 wTerra  = rgbToOklab(srgbToLinear(vec3(0.835, 0.365, 0.212))); // #D55D36 Atrium Terracotta
  vec3 wRose   = rgbToOklab(srgbToLinear(vec3(0.898, 0.675, 0.620))); // #E5AC9E Dusty Rose Clay
  vec3 wMist   = rgbToOklab(srgbToLinear(vec3(0.882, 0.851, 0.820))); // #E1D9D1 Warm Limestone

  // Cool: Porcelain Stone + Pure Light + Glacier Mist + Periwinkle Veil + Cerulean Tint + Soft Terracotta Accent
  vec3 cBase   = rgbToOklab(srgbToLinear(vec3(0.961, 0.969, 0.980))); // #F5F7FA Cool Stone
  vec3 cIvory  = rgbToOklab(srgbToLinear(vec3(0.996, 0.998, 1.000))); // #FEFFFF Pure Daylight
  vec3 cSand   = rgbToOklab(srgbToLinear(vec3(0.827, 0.886, 0.953))); // #D3E2F3 Glacier Mist
  vec3 cPeach  = rgbToOklab(srgbToLinear(vec3(0.678, 0.788, 0.922))); // #ADC9EB Architectural Sky
  vec3 cTerra  = rgbToOklab(srgbToLinear(vec3(0.325, 0.510, 0.761))); // #5382C2 Deep Slate Azure
  vec3 cRose   = rgbToOklab(srgbToLinear(vec3(0.820, 0.796, 0.914))); // #D1CBE9 Soft Iris Mist
  vec3 cMist   = rgbToOklab(srgbToLinear(vec3(0.878, 0.902, 0.929))); // #E0E6ED Cool Limestone

  vec3 base  = mix(wBase,  cBase,  u_cool);
  vec3 ivory = mix(wIvory, cIvory, u_cool);
  vec3 sand  = mix(wSand,  cSand,  u_cool);
  vec3 peach = mix(wPeach, cPeach, u_cool);
  vec3 core  = mix(wTerra, cTerra, u_cool);
  vec3 bloom = mix(wRose,  cRose,  u_cool);
  vec3 mist  = mix(wMist,  cMist,  u_cool);

  // SHAPE 1 (Auth): Sculpted Diagonal Arch / Crescent Wave behind showcase side
  // Sweeps gracefully from upper-left through center-left down to bottom-right edge
  float dArch = (p.x - (0.20 + 0.34 * sin((p.y + 0.1) * 2.15) + curve)) / 0.25;
  float archAuth = exp(-(dArch * dArch));
  vec2 dCornerA = pa - vec2(-0.42 * aspect, -0.26) - drift * 0.6;
  float cornerAuthA = exp(-dot(dCornerA, dCornerA) * 1.45);
  vec2 dCornerB = pa - vec2(0.06 * aspect, 0.44) + drift * 0.4;
  float cornerAuthB = exp(-dot(dCornerB, dCornerB) * 1.85);
  vec2 dUpper = pa - vec2(0.32 * aspect, 0.40);
  float upperHalo = exp(-dot(dUpper, dUpper) * 1.9);

  // SHAPE 2 (Flow): Architectural Horizon Valley / Dual Side Pillars framing center form
  float dLeftP = (p.x - (0.04 + curve * 0.45)) / 0.24;
  float leftPillar  = exp(-(dLeftP * dLeftP)) * smoothstep(-0.08, 0.85, 1.0 - p.y * 0.55);
  float dRightP = (p.x - (0.96 - curve * 0.45)) / 0.24;
  float rightPillar = exp(-(dRightP * dRightP)) * smoothstep(-0.08, 0.90, p.y + 0.25);
  float dHorizon = (p.y - (0.05 + 0.14 * cos((p.x - 0.5) * 3.14159) + curve * 0.3)) / 0.22;
  float horizonArc  = exp(-(dHorizon * dHorizon));

  float archShape = mix(archAuth, clamp(leftPillar + rightPillar * 0.85, 0.0, 1.0), u_stage);
  float lobeA     = mix(cornerAuthA, max(leftPillar, horizonArc * 0.65), u_stage);
  float lobeB     = mix(cornerAuthB, max(rightPillar * 0.85, horizonArc * 0.55), u_stage);

  // Whispered architectural diagonal light beam across the top
  float beam = smoothstep(0.68, 0.0, abs((p.y - 0.82) + (p.x - 0.28) * 0.36 + warpA * 0.3));

  // Build layered OKLab composition
  vec3 lab = mix(base, ivory, clamp(beam * 0.72 + (1.0 - p.y) * 0.08 + p.y * 0.22, 0.0, 1.0));
  lab = mix(lab, mist, smoothstep(0.0, 1.0, upperHalo) * 0.42);
  lab = mix(lab, sand, clamp(archShape * 0.68, 0.0, 0.72));
  lab = mix(lab, bloom, clamp(lobeB * 0.60, 0.0, 0.66));
  lab = mix(lab, peach, clamp(lobeA * 0.76 + archShape * smoothstep(0.15, 0.85, p.y) * 0.36, 0.0, 0.82));

  // Deep sculptural focal ribbon heart (high chroma core inside the prism wave)
  vec2 heartPos = mix(
    vec2(-0.34 * aspect, -0.02 + sin(t * 0.23) * 0.05),
    vec2(-0.46 * aspect, -0.22 + sin(t * 0.20) * 0.04),
    u_stage
  );
  vec2 heartD = (pa - heartPos) * vec2(0.85, 1.35);
  float heartGlow = exp(-dot(heartD, heartD) * 2.2);

  // Second smaller sunlit accent along opposite lower arc
  vec2 heart2Pos = mix(
    vec2(-0.08 * aspect, -0.44 + cos(t * 0.19) * 0.03),
    vec2(0.47 * aspect, 0.34 + cos(t * 0.21) * 0.03),
    u_stage
  );
  vec2 heart2D = (pa - heart2Pos) * vec2(1.0, 1.25);
  float heart2Glow = exp(-dot(heart2D, heart2D) * 2.9);

  lab = mix(lab, core, clamp(heartGlow * 0.78 + heart2Glow * 0.42, 0.0, 0.82));

  // Form protection zone: softly wash porcelain behind auth form (right in LTR) / flow card (center)
  float calmAuth = smoothstep(0.40, 0.78, p.x) * smoothstep(0.02, 0.24, p.y) * smoothstep(0.98, 0.74, p.y);
  float calmFlow = exp(-dot(vec2((p.x - 0.5) / 0.32, (p.y - 0.52) / 0.36), vec2((p.x - 0.5) / 0.32, (p.y - 0.52) / 0.36)));
  float formCalm = mix(calmAuth * 0.76, calmFlow * 0.62, u_stage);
  lab = mix(lab, ivory, formCalm);

  return oklabToRgb(lab);
}

void main() {
  vec2 px = gl_FragCoord.xy / max(u_dpr, 1.0);
  vec2 pMirror = vec2(mix(v_uv.x, 1.0 - v_uv.x, u_rtl), v_uv.y);

  // Determine how strongly fluted ribs appear across the viewport
  // Auth: rich architectural fluted glass pane across left & fading gently over right
  // Flow: balanced flanking fluted skylight wings keeping the center calm
  float maskAuth = mix(1.0, 0.28, smoothstep(0.32, 0.78, pMirror.x));
  maskAuth = max(maskAuth, smoothstep(0.84, 1.0, pMirror.x) * 0.55);
  float maskFlow = mix(0.26, 1.0, smoothstep(0.14, 0.46, abs(v_uv.x - 0.5)));
  float fluteMask = mix(maskAuth, maskFlow, u_stage);

  // Physical flute geometry (cylindrical lens array, crisp even at 4K)
  float ribPitch = max(u_rib_px, 12.0) * 1.18; // slightly wider architectural gallery flutes (~19px)
  float fluteU = fract(px.x / ribPitch);
  // Map 0..1 across each semi-cylinder to -1..1
  float cx = fluteU * 2.0 - 1.0;

  // Analytic normal of a semi-cylindrical ridge (with softened bevel at seams)
  float bevel = smoothstep(0.0, 0.08, fluteU) * smoothstep(1.0, 0.92, fluteU);
  float normalX = sin(cx * 1.5707963) * bevel;
  float ridgeCrest = 1.0 - abs(cx);
  float ax = clamp(abs(cx), 0.0, 1.0);
  float ax2 = ax * ax;
  float seamGroove = ax2 * ax2 * ax2;

  // Subtle macro variation so adjacent panes feel like real cast architectural glass
  float paneIndex = floor(px.x / (ribPitch * 14.0));
  float paneTint = (hash12(vec2(paneIndex, 7.13)) - 0.5) * 0.012;

  // Optical refraction displacement (each flute shifts the gradient laterally like a lens)
  float refractStrength = (0.028 * fluteMask) / max(u_res.x / max(u_res.y, 1.0), 0.9);
  vec2 refractOffset = vec2(normalX * refractStrength, abs(normalX) * 0.004 * fluteMask);

  // Frosted diffusion scatter (3-tap vertical + subtle horizontal spread)
  float frostY = 0.012 * (0.45 + 0.55 * fluteMask);
  float frostX = 0.0038 * fluteMask;

  // Micro chromatic prism dispersion (delicate optical edge separation, never garish)
  float disp = 0.0022 * fluteMask * normalX;

  vec3 colCenter;
  colCenter.r = sampleSculptedGradient(v_uv + refractOffset + vec2(disp, 0.0), u_time).r;
  colCenter.g = sampleSculptedGradient(v_uv + refractOffset, u_time).g;
  colCenter.b = sampleSculptedGradient(v_uv + refractOffset - vec2(disp, 0.0), u_time).b;

  vec3 colUp   = sampleSculptedGradient(v_uv + refractOffset + vec2(frostX, frostY), u_time);
  vec3 colDown = sampleSculptedGradient(v_uv + refractOffset - vec2(frostX, frostY), u_time);

  // Weighted frosted blend
  vec3 linearCol = colCenter * 0.54 + (colUp + colDown) * 0.23;

  // Physical lighting across each cylindrical flute:
  // 1. Directional specular glint on sunward shoulder (mirrors in RTL)
  float lightDir = mix(-0.48, 0.48, u_rtl);
  float sunSlope = clamp(1.0 - abs(cx - lightDir) * 1.45, 0.0, 1.0);
  float sun2 = sunSlope * sunSlope;
  float spec = sun2 * sun2 * 0.145 * fluteMask;

  // 2. Soft backlit translucent edge glow on opposing inner bevel
  float rimSlope = clamp(1.0 - abs(cx + lightDir * 1.15) * 1.85, 0.0, 1.0);
  float rimBack = rimSlope * rimSlope * rimSlope * 0.055 * fluteMask;

  // 3. Delicate concave trough shadow where two flutes meet (sells 3D glass depth)
  float trough = seamGroove * 0.036 * fluteMask;

  // 4. Micro acid-frosted satin sheen
  float grainFine = hash12(gl_FragCoord.xy * 0.75 + vec2(11.3, 4.7)) - 0.5;
  float frostSheen = ridgeCrest * 0.018 * fluteMask + grainFine * 0.008 * (0.35 + 0.65 * fluteMask);

  // Combine in linear light space
  vec3 glassTint = mix(vec3(1.0, 0.992, 0.982), vec3(0.988, 0.995, 1.0), u_cool);
  linearCol = linearCol * (1.0 - trough + paneTint) + glassTint * (spec + rimBack + frostSheen);

  // Subtle top daylight falloff keeping header & logo crisp
  float topClear = smoothstep(0.76, 1.0, v_uv.y) * 0.035;
  linearCol = mix(linearCol, vec3(1.0), topClear);

  // Convert linear -> sRGB
  vec3 srgb = linearToSrgb(clamp(linearCol, 0.0, 1.0));

  // Triangular PDF (TPDF) anti-banding dithering (gold standard for 4K 8-bit displays)
  float r1 = hash12(gl_FragCoord.xy + fract(u_time * 0.07) * 91.7);
  float r2 = hash12(gl_FragCoord.xy + vec2(43.2, 17.9) + fract(u_time * 0.05) * 53.1);
  float tpdf = (r1 + r2 - 1.0) * (1.25 / 255.0);
  srgb = clamp(srgb + vec3(tpdf), 0.0, 1.0);

  gl_FragColor = vec4(srgb, 1.0);
}
`;

const WARM_FALLBACK =
  'linear-gradient(125deg, #F3DAC6 0%, #F0B896 24%, #F6F4F1 58%, #FEFCFA 100%)';
const COOL_FALLBACK =
  'linear-gradient(125deg, #D3E2F3 0%, #ADC9EB 24%, #F5F7FA 58%, #FEFFFF 100%)';

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export const FlutedPrismCanvas: React.FC<FlutedPrismCanvasProps> = ({
  stageMode = 'auth',
  dir = 'ltr',
  tone = 'warm',
  ribPitch = 16,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetStageRef = useRef<number>(stageMode === 'flow' ? 1 : 0);
  const targetRtlRef = useRef<number>(dir === 'rtl' ? 1 : 0);
  const targetCoolRef = useRef<number>(tone === 'cool' ? 1 : 0);
  const ribPitchRef = useRef<number>(ribPitch);
  const pointerTargetRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const wakeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    targetStageRef.current = stageMode === 'flow' ? 1 : 0;
    wakeRef.current?.();
  }, [stageMode]);

  useEffect(() => {
    targetRtlRef.current = dir === 'rtl' ? 1 : 0;
    wakeRef.current?.();
  }, [dir]);

  useEffect(() => {
    targetCoolRef.current = tone === 'cool' ? 1 : 0;
    wakeRef.current?.();
  }, [tone]);

  useEffect(() => {
    ribPitchRef.current = ribPitch;
    wakeRef.current?.();
  }, [ribPitch]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
      preserveDrawingBuffer: false,
    });
    if (!gl) return;

    const vert = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vert || !frag) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return;
    }

    gl.useProgram(program);

    const posBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(program, 'u_res');
    const uTime = gl.getUniformLocation(program, 'u_time');
    const uStage = gl.getUniformLocation(program, 'u_stage');
    const uRtl = gl.getUniformLocation(program, 'u_rtl');
    const uCool = gl.getUniformLocation(program, 'u_cool');
    const uRibPx = gl.getUniformLocation(program, 'u_rib_px');
    const uDpr = gl.getUniformLocation(program, 'u_dpr');
    const uPointer = gl.getUniformLocation(program, 'u_pointer');

    let curStage = targetStageRef.current;
    let curRtl = targetRtlRef.current;
    let curCool = targetCoolRef.current;
    let curPtrX = 0.5;
    let curPtrY = 0.5;
    let rafId = 0;
    let startTime = performance.now();
    let dpr = 1;
    let isDisposed = false;

    const isMotionDisabled = () => {
      if (document.documentElement.getAttribute('data-atr-motion') === 'off') return true;
      return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(rect.width, 1);
      const cssH = Math.max(rect.height, 1);
      // Cap DPR at 2.0 for crisp 4K sharpness without wasting GPU fill rate at 3x/4x
      dpr = Math.min(window.devicePixelRatio || 1, 2.0);
      const nextW = Math.round(cssW * dpr);
      const nextH = Math.round(cssH * dpr);
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const renderFrame = (now: number) => {
      if (isDisposed) return;

      const staticMotion = isMotionDisabled();
      const elapsed = staticMotion ? 0 : (now - startTime) * 0.001;

      // Smooth damped transitions between auth<->flow, LTR<->RTL, warm<->cool, pointer
      const ease = staticMotion ? 1 : 0.085;
      curStage += (targetStageRef.current - curStage) * ease;
      curRtl += (targetRtlRef.current - curRtl) * ease;
      curCool += (targetCoolRef.current - curCool) * ease;
      curPtrX += (pointerTargetRef.current.x - curPtrX) * (staticMotion ? 1 : 0.06);
      curPtrY += (pointerTargetRef.current.y - curPtrY) * (staticMotion ? 1 : 0.06);

      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, elapsed);
      gl.uniform1f(uStage, curStage);
      gl.uniform1f(uRtl, curRtl);
      gl.uniform1f(uCool, curCool);
      gl.uniform1f(uRibPx, ribPitchRef.current);
      gl.uniform1f(uDpr, dpr);
      gl.uniform2f(uPointer, curPtrX, curPtrY);

      gl.drawArrays(gl.TRIANGLES, 0, 6);

      const settling =
        Math.abs(targetStageRef.current - curStage) > 0.002 ||
        Math.abs(targetRtlRef.current - curRtl) > 0.002 ||
        Math.abs(targetCoolRef.current - curCool) > 0.002 ||
        Math.abs(pointerTargetRef.current.x - curPtrX) > 0.002 ||
        Math.abs(pointerTargetRef.current.y - curPtrY) > 0.002;

      if (!document.hidden && (!staticMotion || settling)) {
        rafId = window.requestAnimationFrame(renderFrame);
      } else {
        rafId = 0;
      }
    };

    const kickLoop = () => {
      if (isDisposed || document.hidden || rafId) return;
      rafId = window.requestAnimationFrame(renderFrame);
    };

    wakeRef.current = () => {
      if (isDisposed) return;
      if (isMotionDisabled()) {
        renderFrame(performance.now());
      } else {
        kickLoop();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isMotionDisabled()) return;
      const w = Math.max(window.innerWidth, 1);
      const h = Math.max(window.innerHeight, 1);
      pointerTargetRef.current = {
        x: Math.min(Math.max(e.clientX / w, 0), 1),
        y: Math.min(Math.max(1 - e.clientY / h, 0), 1),
      };
      kickLoop();
    };

    const onVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        startTime = performance.now();
        kickLoop();
      }
    };

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
      resize();
      renderFrame(performance.now());
    }) : null;
    if (ro) ro.observe(canvas);

    resize();
    renderFrame(performance.now());
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('resize', resize, { passive: true });

    return () => {
      isDisposed = true;
      wakeRef.current = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', resize);
      gl.deleteBuffer(posBuffer);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      gl.deleteProgram(program);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-testid="fluted-prism-canvas"
      aria-hidden="true"
      className={`onboarding-layer-thermal onboarding-layer-prism ${className}`}
      style={{
        backgroundImage: tone === 'cool' ? COOL_FALLBACK : WARM_FALLBACK,
      }}
    />
  );
};
