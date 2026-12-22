import React, { useEffect, useRef, useState } from 'react';

export type FlutedWaveVariant = 'optical' | 'silk' | 'pro';

export interface FlutedWaveVariantsCanvasProps {
  variant: FlutedWaveVariant;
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

// Builds a specialized 44-rib frosted fluted-glass fragment shader for each variant:
// - 'optical' : Crisp lenticular slicing, two-plane parallax, prism dispersion, warm caustics,
//               warm-tinted absorption shadows, hairline Fresnel rib sheet.
// - 'silk'    : Softer pillowy lenticular blend, backlit ivory/apricot bloom, secondary echo wave,
//               airy #F5F3F2 negative space with cool-alabaster contrast, creamy IGN satin frost.
// - 'pro'     : Full flagship upgrade combining every optical + editorial + 4K craft improvement.
//
// Strict WebGL 1.0 safety: exact squaring for Gaussians, zero pow(negative), 3 scene taps/px.
function buildFragmentShader(variant: FlutedWaveVariant): string {
  const isOptical = variant === 'optical';
  const isSilk = variant === 'silk';
  const isPro = variant === 'pro';

  // Variant tuning constants baked at compile time (zero runtime branching cost)
  const sliceMix = isSilk ? '0.48' : '1.0';
  const dispFactor = isOptical ? '0.165' : isSilk ? '0.075' : '0.145';
  const hazeParallax = isSilk ? '0.62' : isOptical ? '0.42' : '0.45';
  const echoParallax = isSilk ? '0.78' : isOptical ? '0.70' : '0.72';
  const frostX = isOptical ? '0.14' : isSilk ? '0.24' : '0.17';
  const frostY = isOptical ? '0.009' : isSilk ? '0.022' : '0.015';
  const meniscusBow = isSilk ? '0.012' : '0.020';
  const ribShiftY = isSilk ? '0.006' : '0.012';

  const useBacklitBloom = isSilk || isPro ? '1.0' : '0.0';
  const useEchoWave = isSilk || isPro ? '1.0' : '0.0';
  const useCoolContrast = isSilk || isPro ? '1.0' : '0.0';
  const useCaustic = isOptical || isPro ? '1.0' : '0.0';

  const leadAmp = isOptical ? '0.165' : isSilk ? '0.095' : '0.150';
  const leadWidth = isOptical ? '0.036' : isSilk ? '0.064' : '0.042';
  const specAmp = isOptical ? '0.078' : isSilk ? '0.062' : '0.074';
  const specWidth = isOptical ? '0.092' : isSilk ? '0.135' : '0.105';
  const shadowAmp = isOptical ? '0.108' : isSilk ? '0.068' : '0.096';
  const grooveAmp = isOptical ? '0.062' : isSilk ? '0.028' : '0.052';
  const whiteRibFloor = isOptical ? '0.28' : isSilk ? '0.18' : '0.26';
  const bodyFillScale = isSilk ? '0.14' : isOptical ? '0.22' : '0.18';
  const ribbonStrength = isSilk ? '0.88' : isOptical ? '0.94' : '0.93';

  return `
precision highp float;

varying vec2 v_uv;

uniform vec2 u_res;
uniform float u_time;
uniform float u_flow;   // 0.0 = auth, 1.0 = flow (smoothly eased)
uniform float u_rtl;    // 0.0 = LTR, 1.0 = RTL (mirrors composition only, never rib lighting)
uniform float u_dpr;    // capped DPR for resolution-independent micro-grain

const float RIBS = 44.0;

// High-precision procedural hash (zero tiling artifacts at 4K)
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// Interleaved Gradient Noise (Jimenez) — silky satin frost without white-noise clumping
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

// Smooth Gaussian using exact squaring (100% WebGL 1.0 NaN-proof)
float gauss(float d, float w) {
  float q = d / w;
  return exp(-(q * q));
}

// sRGB <-> Linear
vec3 srgbToLin(vec3 c) {
  return mix(
    c / 12.92,
    pow(max((c + 0.055) / 1.055, vec3(0.00001)), vec3(2.4)),
    step(vec3(0.04045), c)
  );
}

vec3 linToSrgb(vec3 c) {
  c = max(c, vec3(0.00001));
  return mix(
    c * 12.92,
    1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055,
    step(vec3(0.0031308), c)
  );
}

// Linear RGB <-> OKLab (perceptually uniform, zero muddy gray midpoints)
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

// Wave curve coordinates in top-down space yTop in [0, 1] (0 = top, 1 = bottom)
// Matches the signature high-left sweep -> center dip -> low-under-form curve for auth,
// and calm low horizon for flow.
float lineAuth(float u, float t) {
  float a = 0.13 + 0.76 * smoothstep(0.28, 0.68, u) - 0.08 * smoothstep(0.80, 1.0, u);
  float breathe = 0.018 * sin(u * 7.0 + t * 0.30) + 0.008 * cos(u * 3.8 - t * 0.19);
  return a + breathe;
}

float lineFlow(float u, float t) {
  float b = 0.89 + 0.042 * sin(u * 8.0 + 0.4) - 0.032 * smoothstep(0.0, 0.18, 1.0 - abs(u - 0.5) * 2.0);
  float breathe = 0.016 * sin(u * 6.5 + t * 0.28) + 0.007 * cos(u * 3.5 - t * 0.18);
  return b + breathe;
}

// Evaluates the layered editorial gradient in OKLab at a given plane coordinate u (main),
// uHaze (deeper plane, weaker refraction), and uEcho (mid-plane internal reflection).
vec3 scenePlaneAt(
  float u,
  float uHaze,
  float uEcho,
  float yTop,
  float yLine,
  float yHaze,
  float yEcho,
  float t,
  float isFlowSide
) {
  // Base off-white #F5F3F2 with subtle cool alabaster-lavender contrast in calm negative space
  vec3 labBase   = rgbToOklab(srgbToLin(vec3(0.962, 0.953, 0.950)));
  vec3 labCool   = rgbToOklab(srgbToLin(vec3(0.961, 0.953, 0.966)));
  vec3 labIvory  = rgbToOklab(srgbToLin(vec3(1.000, 0.945, 0.898))); // backlit sunset ivory
  vec3 labPeach  = rgbToOklab(srgbToLin(vec3(1.000, 0.835, 0.725))); // warm peach bloom
  vec3 labBlush  = rgbToOklab(srgbToLin(vec3(0.992, 0.785, 0.825))); // pale blush-rose haze

  vec3 labFlame  = rgbToOklab(srgbToLin(vec3(1.000, 0.529, 0.239))); // #FF873D
  vec3 labOrange = rgbToOklab(srgbToLin(vec3(0.961, 0.361, 0.090))); // #F55C17
  vec3 labCoral  = rgbToOklab(srgbToLin(vec3(0.961, 0.361, 0.459))); // #F55C75
  vec3 labRose   = rgbToOklab(srgbToLin(vec3(0.918, 0.404, 0.584))); // editorial rose tail
  vec3 labEmber  = rgbToOklab(srgbToLin(vec3(0.761, 0.169, 0.051))); // #C22B0D

  float envMain = smoothstep(-0.02, 0.18, u) * (1.0 - smoothstep(0.90, 1.05, u));
  float envHaze = smoothstep(-0.05, 0.22, uHaze) * (1.0 - smoothstep(0.88, 1.06, uHaze));

  // Optional cool alabaster negative-space lift for simultaneous warm/cool contrast
  vec3 lab = mix(labBase, labCool, ${useCoolContrast} * smoothstep(0.50, 0.92, u) * (1.0 - smoothstep(0.05, 0.62, yTop)) * 0.62);

  // Layer 1: Deep parallax apricot/blush haze behind the pane (less bent = farther Z)
  float hMask = gauss(yTop - (yHaze - 0.075), 0.215) * envHaze;
  float hRight = smoothstep(0.38, 0.86, uHaze);
  vec3 hazeLab = mix(labPeach, labBlush, hRight);
  lab = mix(lab, hazeLab, clamp(hMask * 0.62, 0.0, 0.72));

  // Subtle lower wash anchoring depth without tinting the upper calm zone
  float lowerWash = smoothstep(yLine - 0.04, yLine + 0.34, yTop) * envMain * ${bodyFillScale};
  lab = mix(lab, hazeLab, lowerWash * (1.0 - isFlowSide * 0.35));

  // Layer 2: Backlit warm ivory/peach halo right behind the wave crest (studio lamp look)
  if (${useBacklitBloom} > 0.5) {
    float bloomDy = yTop - (yLine - 0.05);
    float bloomMask = (bloomDy < 0.0 ? gauss(bloomDy, 0.175) : gauss(bloomDy, 0.13)) * envMain;
    float bloomStrength = mix(0.58, 0.44, isFlowSide);
    vec3 bloomCol = mix(labIvory, labPeach, smoothstep(0.08, 0.68, u));
    lab = mix(lab, bloomCol, clamp(bloomMask * bloomStrength, 0.0, 0.66));
  }

  // Layer 3: Secondary out-of-phase light echo (front/back cast-glass double reflection)
  if (${useEchoWave} > 0.5) {
    float echoDy = yTop - (yEcho + 0.045);
    float echoMask = gauss(echoDy, 0.11) * envMain * 0.34;
    vec3 echoCol = mix(labFlame, labCoral, smoothstep(0.28, 0.84, uEcho));
    lab = mix(lab, echoCol, echoMask * (1.0 - isFlowSide * 0.25));
  }

  // Layer 4: Primary sculpted asymmetric flame-orange -> coral -> rose wave
  float dy = yTop - yLine;
  float wUp = 0.155 + 0.068 * gauss(u - 0.20, 0.15) - 0.036 * gauss(u - 0.48, 0.12);
  float wDn = 0.105 + 0.052 * gauss(u - 0.20, 0.16);
  float waveMask = gauss(dy, dy < 0.0 ? wUp : wDn) * envMain;

  float shift = sin(t * 0.18) * 0.035;
  float cu = clamp(u + shift, 0.0, 1.0);
  vec3 waveCol = mix(labFlame, labOrange, gauss(cu - 0.33, 0.21));
  waveCol = mix(waveCol, labCoral, smoothstep(0.52, 0.80, cu));
  waveCol = mix(waveCol, labRose, smoothstep(0.76, 0.99, cu) * 0.55);

  float mainAlpha = clamp(waveMask * ${ribbonStrength} * mix(1.0, 0.82, isFlowSide), 0.0, 0.96);
  lab = mix(lab, waveCol, mainAlpha);

  // Layer 5: Concentrated #C22B0D ember accent nestled inside the dense fold
  float emberX = 0.45 + 0.038 * sin(t * 0.20);
  float emberMask = gauss(dy - 0.012, 0.054) * gauss(u - emberX, 0.145) * envMain;
  lab = mix(lab, labEmber, clamp(emberMask * mix(0.68, 0.46, isFlowSide), 0.0, 0.72));

  // Keep calm negative space genuinely airy for typography clarity
  float calmAuth = smoothstep(0.50, 0.84, u) * (1.0 - smoothstep(0.16, 0.56, yTop));
  float calmFlow = gauss(u - 0.5, 0.34) * (1.0 - smoothstep(0.28, 0.62, yTop));
  float calm = mix(calmAuth * 0.42, calmFlow * 0.58, isFlowSide);
  lab = mix(lab, labBase, calm);

  return oklabToRgb(lab);
}

// Non-collapsing auth <-> flow morph:
// Evaluates auth(uAuth) and flow(uFlow) curves & colors independently and cross-fades by u_flow.
vec3 sceneMorph(float xMain, float xHaze, float xEcho, float yTop, float t, float F) {
  float uAuth = mix(xMain, 1.0 - xMain, u_rtl);
  float uFlow = 1.0 - uAuth;

  float uHazeAuth = mix(xHaze, 1.0 - xHaze, u_rtl);
  float uHazeFlow = 1.0 - uHazeAuth;

  float uEchoAuth = mix(xEcho, 1.0 - xEcho, u_rtl);
  float uEchoFlow = 1.0 - uEchoAuth;

  float drift = 0.042 + 0.020 * sin(t * 0.17);
  float echoShift = -0.055 + 0.018 * cos(t * 0.13);

  float yLineAuth = lineAuth(uAuth, t);
  float yLineFlow = lineFlow(uFlow, t);
  float yHazeAuth = lineAuth(uHazeAuth + drift, t * 0.86);
  float yHazeFlow = lineFlow(uHazeFlow + drift, t * 0.86);
  float yEchoAuth = lineAuth(uEchoAuth + echoShift, t * 0.72 + 1.1);
  float yEchoFlow = lineFlow(uEchoFlow + echoShift, t * 0.72 + 1.1);

  float yLine = mix(yLineAuth, yLineFlow, F);
  float yHaze = mix(yHazeAuth, yHazeFlow, F);
  float yEcho = mix(yEchoAuth, yEchoFlow, F);

  vec3 cAuth = scenePlaneAt(uAuth, uHazeAuth, uEchoAuth, yTop, yLine, yHaze, yEcho, t, 0.0);
  vec3 cFlow = scenePlaneAt(uFlow, uHazeFlow, uEchoFlow, yTop, yLine, yHaze, yEcho, t, 1.0);
  return mix(cAuth, cFlow, F);
}

void main() {
  vec2 p = gl_FragCoord.xy;
  vec2 uv = v_uv;

  // Fixed 44 vertical cylindrical glass ribs (glass stays still; color drifts behind)
  float w = u_res.x / RIBS;
  float ribId = floor(p.x / w);
  float f = fract(p.x / w);
  float l = f - 0.5; // local rib coordinate in [-0.5, 0.5]

  // Exact cylindrical lens bending formula: bend = l * 1.05 + 2.4 * l^3
  float bend = l * 1.05 + 2.4 * l * l * l;

  // Anti-aliased seam edge so 44 ribs remain razor-clean with zero moire at 4K
  float aa = 1.15 / max(w, 1.0);
  float seamEdge = smoothstep(0.0, aa, f) * smoothstep(1.0, 1.0 - aa, f);

  // Per-rib cast-glass vertical offset + subtle meniscus curvature bow
  float yBase = 1.0 - (p.y / u_res.y) + (hash12(vec2(ribId, 3.0)) - 0.5) * ${ribShiftY} + l * l * ${meniscusBow};

  // Resolution-independent Satin Frost using Interleaved Gradient Noise (no static clumping)
  vec2 pxNorm = p / max(u_dpr, 1.0);
  float nIgnA = ign(pxNorm) - 0.5;
  float nIgnB = ign(pxNorm * vec2(0.73, 1.19) + vec2(19.4, 41.2)) - 0.5;

  // 3-channel RGB refraction (strictly 3 scene evaluations per pixel!)
  vec3 col = vec3(0.0);
  for (int n = 0; n < 3; n++) {
    float o = float(n) - 1.0; // -1 = R, 0 = G, +1 = B
    float dispScale = 1.0 + o * ${dispFactor};
    float frostJitX = (nIgnA * 0.72 + (ign(pxNorm + vec2(o * 7.1, 3.3)) - 0.5) * 0.28) * ${frostX};
    float frostJitY = (nIgnB * 0.76 + (ign(pxNorm * 1.37 + vec2(o * 5.3, 11.7)) - 0.5) * 0.24) * ${frostY};

    // True lenticular rib-centered coordinate vs continuous wobble blend
    float xSlicedMain = (ribId + 0.5 + bend * dispScale + frostJitX) * w / u_res.x;
    float xContMain   = uv.x + (bend * dispScale + frostJitX) * (w / u_res.x) * 0.85;
    float xMain = mix(xContMain, xSlicedMain, ${sliceMix});

    // Two-plane depth parallax: haze & echo refract less than the near wave crest
    float xHaze = mix(
      uv.x + (bend * ${hazeParallax} * dispScale + frostJitX * 0.65) * (w / u_res.x) * 0.85,
      (ribId + 0.5 + bend * ${hazeParallax} * dispScale + frostJitX * 0.65) * w / u_res.x,
      ${sliceMix}
    );
    float xEcho = mix(
      uv.x + (bend * ${echoParallax} * dispScale + frostJitX * 0.80) * (w / u_res.x) * 0.85,
      (ribId + 0.5 + bend * ${echoParallax} * dispScale + frostJitX * 0.80) * w / u_res.x,
      ${sliceMix}
    );

    vec3 c = sceneMorph(xMain, xHaze, xEcho, clamp(yBase + frostJitY, 0.0, 1.0), u_time, u_flow);
    if (n == 0) col.r = c.r;
    else if (n == 1) col.g = c.g;
    else col.b = c.b;
  }

  // Color presence drives optical strength — while keeping a continuous whisper-faint glass sheet over white
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float chroma = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
  float colorMask = clamp(smoothstep(0.015, 0.28, (1.0 - luma) + chroma * 0.55), 0.0, 1.0);
  float glassVis = mix(${whiteRibFloor}, 1.0, colorMask);

  // Fixed per-rib optical lighting (NEVER mirrors in RTL!)
  // 1) Crisp Fresnel leading edge on left side of cylinder
  float dLead = (l + 0.445) / ${leadWidth};
  float leadFresnel = exp(-(dLead * dLead)) * seamEdge;
  float edgeRim = (1.0 - smoothstep(-0.5, -0.435, l)) * seamEdge;

  // 2) Liquid-smooth specular ridge
  float dSpec = (l + 0.31) / ${specWidth};
  float specRidge = exp(-(dSpec * dSpec));

  // 3) Warm internal caustic band (concentrates refracted orange/coral light inside each flute)
  float dCaustic = (l + 0.14) / 0.115;
  float causticBand = exp(-(dCaustic * dCaustic)) * colorMask * ${useCaustic};
  vec3 causticColor = max(col, vec3(0.001)) * vec3(1.16, 1.04, 0.94);

  // 4) Warm-tinted glass absorption shadow along trailing edge (no muddy gray!)
  float trailShadow = smoothstep(0.14, 0.5, l);
  float dSeam = abs(l) - 0.5;
  float groove = exp(-((dSeam / 0.028) * (dSeam / 0.028)));
  float ribPaneTone = (hash12(vec2(ribId, 17.3)) - 0.5) * 0.008;

  // Compose optical finish cleanly in linear space (grain-free specular highlights!)
  col *= 1.0 + ribPaneTone;
  col *= 1.0 - vec3(0.026, 0.074, 0.096) * trailShadow * ${shadowAmp} * glassVis;
  col *= 1.0 - vec3(0.032, 0.056, 0.068) * groove * ${grooveAmp} * mix(0.45, 1.0, colorMask);

  // Add luminous caustic focus inside colored flutes
  col += causticColor * causticBand * 0.062;

  // Add crisp liquid-smooth Fresnel rim + specular highlight
  vec3 specTint = vec3(1.0, 0.994, 0.988);
  col = mix(col, specTint, clamp((specRidge * ${specAmp} + edgeRim * ${leadAmp} * 0.85 + leadFresnel * ${leadAmp} * 0.55) * glassVis, 0.0, 0.42));

  // Convert linear -> sRGB
  vec3 srgb = linToSrgb(clamp(col, 0.0, 1.0));

  // Resolution-independent subtle architectural grain + Triangular PDF (TPDF) anti-banding dithering
  float fineGrain = (ign(pxNorm * 1.15 + vec2(7.3, 13.9)) - 0.5) * 0.0065;
  float r1 = hash12(p + vec2(12.4, 57.8));
  float r2 = hash12(p + vec2(83.9, 19.2));
  float tpdf = (r1 + r2 - 1.0) * (1.25 / 255.0);

  srgb = clamp(srgb + vec3(fineGrain + tpdf), 0.0, 1.0);
  gl_FragColor = vec4(srgb, 1.0);
}
`;
}

const FALLBACK_BG_LTR = [
  'radial-gradient(ellipse 68% 60% at 12% 14%, rgba(255, 135, 61, 0.34) 0%, rgba(245, 92, 23, 0.13) 38%, transparent 72%)',
  'radial-gradient(ellipse 66% 58% at 90% 86%, rgba(245, 92, 117, 0.30) 0%, rgba(245, 92, 117, 0.09) 42%, transparent 74%)',
  '#F5F3F2',
].join(', ');

const FALLBACK_BG_RTL = [
  'radial-gradient(ellipse 68% 60% at 88% 14%, rgba(255, 135, 61, 0.34) 0%, rgba(245, 92, 23, 0.13) 38%, transparent 72%)',
  'radial-gradient(ellipse 66% 58% at 10% 86%, rgba(245, 92, 117, 0.30) 0%, rgba(245, 92, 117, 0.09) 42%, transparent 74%)',
  '#F5F3F2',
].join(', ');

const MAX_DPR = 1.5;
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

export const FlutedWaveVariantsCanvas: React.FC<FlutedWaveVariantsCanvasProps> = ({
  variant,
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

    const fragSrc = buildFragmentShader(variant);

    let gl: WebGLRenderingContext | null = null;
    let program: WebGLProgram | null = null;
    let vert: WebGLShader | null = null;
    let frag: WebGLShader | null = null;
    let posBuffer: WebGLBuffer | null = null;
    let uRes: WebGLUniformLocation | null = null;
    let uTime: WebGLUniformLocation | null = null;
    let uFlow: WebGLUniformLocation | null = null;
    let uRtl: WebGLUniformLocation | null = null;
    let uDpr: WebGLUniformLocation | null = null;

    let disposed = false;
    let lost = false;
    let rafId = 0;
    let lastDrawMs = 0;
    let elapsedSec = 0;
    let lastTickMs = performance.now();
    let curFlow = targetFlowRef.current;
    let activeDpr = 1;

    const isMotionOff = () => {
      if (document.documentElement.getAttribute('data-atr-motion') === 'off') return true;
      return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    };

    const isPaused = () =>
      document.hidden ||
      document.documentElement.getAttribute('data-atr-curtain') === 'active';

    const initGL = (): boolean => {
      gl = canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'default',
        preserveDrawingBuffer: false,
      });
      if (!gl) return false;

      vert = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      frag = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
      if (!vert || !frag) return false;

      program = gl.createProgram();
      if (!program) return false;
      gl.attachShader(program, vert);
      gl.attachShader(program, frag);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program);
        program = null;
        return false;
      }

      gl.useProgram(program);

      posBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW
      );

      const posLoc = gl.getAttribLocation(program, 'a_pos');
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      uRes = gl.getUniformLocation(program, 'u_res');
      uTime = gl.getUniformLocation(program, 'u_time');
      uFlow = gl.getUniformLocation(program, 'u_flow');
      uRtl = gl.getUniformLocation(program, 'u_rtl');
      uDpr = gl.getUniformLocation(program, 'u_dpr');
      return true;
    };

    const disposeGL = () => {
      if (!gl) return;
      if (posBuffer) gl.deleteBuffer(posBuffer);
      if (vert) gl.deleteShader(vert);
      if (frag) gl.deleteShader(frag);
      if (program) gl.deleteProgram(program);
      posBuffer = null;
      vert = null;
      frag = null;
      program = null;
    };

    const resize = () => {
      if (!gl) return;
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(rect.width, 1);
      const cssH = Math.max(rect.height, 1);
      activeDpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const nextW = Math.max(1, Math.round(cssW * activeDpr));
      const nextH = Math.max(1, Math.round(cssH * activeDpr));
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const drawSingle = (timeVal: number) => {
      if (!gl || !program || lost || disposed) return;
      gl.useProgram(program);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, timeVal);
      gl.uniform1f(uFlow, curFlow);
      gl.uniform1f(uRtl, targetRtlRef.current);
      gl.uniform1f(uDpr, activeDpr);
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
  }, [variant]);

  return (
    <canvas
      ref={canvasRef}
      data-testid={`fluted-${variant}-canvas`}
      data-context-lost={contextLost ? 'true' : undefined}
      aria-hidden="true"
      className={`onboarding-layer-thermal onboarding-layer-fluted-${variant} ${className}`}
      style={{
        background: dir === 'rtl' ? FALLBACK_BG_RTL : FALLBACK_BG_LTR,
      }}
    />
  );
};
