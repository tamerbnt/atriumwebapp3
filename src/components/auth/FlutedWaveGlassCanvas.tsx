import React, { useEffect, useRef, useState } from 'react';

export interface FlutedWaveGlassCanvasProps {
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

// 44-Rib Optical Fluted-Glass Fragment Shader
// - Exact off-white base: vec3(0.962, 0.953, 0.950) (~#F5F3F2)
// - 44 fixed vertical cylindrical ribs: bend = l * 1.05 + 2.4 * l^3, l in [-0.5, 0.5]
// - Single flowing asymmetric wave: #FF873D -> #F55C17 (left) to #F55C75 (right)
//   with pale apricot/pink haze behind it and short #C22B0D ember accent
// - Non-collapsing auth <-> flow morph: interpolates curve height & color between
//   auth(x) and flow(1.0 - x) using eased F += (target - F) * 0.08
// - Separate u_rtl uniform mirrors composition horizontally; rib lighting stays fixed
// - Fixed glass ribs, slow color drift behind them, NO pointer interaction
// - 4K quality: highp float, OKLab color blending, linear-space optical shading,
//   anti-aliased rib seams, and Triangular PDF (TPDF) anti-banding dithering
const FRAG_SRC = `
precision highp float;

varying vec2 v_uv;

uniform vec2 u_res;
uniform float u_time;
uniform float u_flow;   // 0.0 = auth, 1.0 = flow (smoothly eased)
uniform float u_rtl;    // 0.0 = LTR, 1.0 = RTL (mirrors composition only, not rib lighting)

const float RIBS = 44.0;

// High-precision procedural hashes (zero grid/tiling artifacts at 4K)
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// sRGB <-> Linear conversion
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

// Smooth Gaussian helper using exact squaring (100% WebGL 1.0 NaN-proof)
float gauss(float d, float w) {
  float q = d / w;
  return exp(-(q * q));
}

// Auth wave curve evaluated at mirrored x in [0, 1]:
// Starts high on the left (behind showcase), sweeps smoothly down through
// the middle gap, and glides gently under the form on the right.
float authWaveY(float x, float t) {
  float drift = sin(t * 0.26 + x * 2.8) * 0.022 + cos(t * 0.17 - x * 1.9) * 0.014;
  float highLeft = 0.74 * (1.0 - smoothstep(0.02, 0.56, x));
  float midDip   = 0.26 * smoothstep(0.02, 0.56, x) * (1.0 - smoothstep(0.56, 0.96, x));
  float lowRight = 0.16 * smoothstep(0.50, 0.98, x);
  float sweep = highLeft + midDip + lowRight;
  // Gentle sculptural S-inflection through the center gap
  float swell = sin(x * 3.14159265 + 0.35) * 0.045 * (1.0 - x * 0.55);
  return sweep + swell + drift;
}

// Flow wave curve evaluated at mirrored x in [0, 1]:
// Sits low across the bottom leaving the centered onboarding card calm & clear,
// lifting softly toward the outer corners.
float flowWaveY(float x, float t) {
  float drift = sin(t * 0.22 - x * 3.1) * 0.018 + cos(t * 0.15 + x * 2.2) * 0.012;
  float edgeRise = 0.23 * pow(max(abs(x - 0.5) * 2.0, 0.00001), 2.1);
  float lowCenter = 0.095 + edgeRise;
  float wave = sin(x * 4.4 + t * 0.18) * 0.024;
  return lowCenter + wave + drift;
}

// Evaluate wave color ramp in OKLab (flame orange -> deep orange -> coral pink)
vec3 waveColorLab(float cx, float t, vec3 cFlame, vec3 cOrange, vec3 cCoral) {
  float shift = sin(t * 0.19) * 0.045;
  float s = clamp(cx + shift, 0.0, 1.0);
  vec3 leftToMid = mix(cFlame, cOrange, smoothstep(0.04, 0.44, s));
  return mix(leftToMid, cCoral, smoothstep(0.36, 0.92, s));
}

// Evaluate full background scene in linear RGB at refracted UV
vec3 sceneLinear(vec2 uv, float t, float F) {
  // Exact off-white base: vec3(0.962, 0.953, 0.950) (~#F5F3F2)
  vec3 baseSrgb = vec3(0.962, 0.953, 0.950);
  vec3 labBase    = rgbToOklab(srgbToLin(baseSrgb));

  // Signature palette stops
  vec3 labFlame   = rgbToOklab(srgbToLin(vec3(1.000, 0.529, 0.239))); // #FF873D
  vec3 labOrange  = rgbToOklab(srgbToLin(vec3(0.961, 0.361, 0.090))); // #F55C17
  vec3 labCoral   = rgbToOklab(srgbToLin(vec3(0.961, 0.361, 0.459))); // #F55C75
  vec3 labEmber   = rgbToOklab(srgbToLin(vec3(0.761, 0.169, 0.051))); // #C22B0D

  // Pale apricot / pink haze behind the main wave
  vec3 labApricot = rgbToOklab(srgbToLin(vec3(0.996, 0.875, 0.816))); // pale apricot haze
  vec3 labBlush   = rgbToOklab(srgbToLin(vec3(0.988, 0.843, 0.875))); // pale pink haze

  // Mirror horizontal coordinate for RTL (composition only — rib lighting stays fixed!)
  float xAuth = mix(uv.x, 1.0 - uv.x, u_rtl);
  // Required change #1: DO NOT use mix(x, 1.-x, F) (collapses at F = 0.5).
  // Evaluate auth curve at x and flow curve at (1.0 - x), then interpolate heights & colors.
  float xFlow = 1.0 - xAuth;

  float yAuth = authWaveY(xAuth, t);
  float yFlow = flowWaveY(xFlow, t);
  float yWave = mix(yAuth, yFlow, F);

  float dy = uv.y - yWave;

  // Soft, asymmetric falloff: crisp upper luminous edge fading gradually downward,
  // with a taller soft atmospheric wash blooming beneath the crest
  float wUp   = mix(0.24, 0.19, F);
  float wDown = mix(0.42, 0.34, F);
  float asymMask = dy >= 0.0 ? gauss(dy, wUp) : gauss(dy, wDown);

  // Broader pale apricot/pink haze envelope wrapping behind the flowing wave
  float hazeEnv = dy >= 0.0 ? gauss(dy, wUp * 1.95) : gauss(dy, wDown * 1.85);
  float authCornerHaze = gauss(xAuth - 0.10, 0.36) * gauss(uv.y - 0.78, 0.36);
  float flowEdgeHaze   = (gauss(xAuth - 0.04, 0.28) + gauss(xAuth - 0.96, 0.28)) * gauss(uv.y - 0.22, 0.30);
  float cornerHaze     = mix(authCornerHaze, flowEdgeHaze * 0.65, F);

  // Cross-fade colors identically between auth(x) and flow(1.0 - x)
  vec3 colAuthLab = waveColorLab(xAuth, t, labFlame, labOrange, labCoral);
  vec3 colFlowLab = waveColorLab(xFlow, t, labFlame, labOrange, labCoral);
  vec3 waveLab    = mix(colAuthLab, colFlowLab, F);

  vec3 hazeAuthLab = mix(labApricot, labBlush, smoothstep(0.15, 0.85, xAuth));
  vec3 hazeFlowLab = mix(labApricot, labBlush, smoothstep(0.15, 0.85, xFlow));
  vec3 hazeLab     = mix(hazeAuthLab, hazeFlowLab, F);

  // Short ember accent (#C22B0D) nestled tightly along the wave's core shoulder
  float emberAuthX = 0.26 + sin(t * 0.15) * 0.025;
  float emberFlowX = 0.20 + cos(t * 0.14) * 0.025;
  float emberAuth  = gauss(xAuth - emberAuthX, 0.13) * gauss(uv.y - (yAuth - 0.03), 0.12);
  float emberFlow  = gauss(xFlow - emberFlowX, 0.14) * gauss(uv.y - (yFlow + 0.02), 0.10);
  float emberMask  = mix(emberAuth, emberFlow * 0.72, F);

  // Layer the luminous composition in OKLab
  vec3 lab = labBase;
  lab = mix(lab, hazeLab, clamp(hazeEnv * 0.56 + cornerHaze * 0.38, 0.0, 0.72));

  // Secondary lower satin body to anchor depth seamlessly
  float bodyFill = smoothstep(yWave + 0.08, yWave - 0.26, uv.y) * mix(0.32, 0.22, F);
  lab = mix(lab, hazeLab, bodyFill);

  // Main vivid flowing wave ribbon
  float ribbonStrength = mix(0.84, 0.68, F);
  lab = mix(lab, waveLab, clamp(asymMask * ribbonStrength, 0.0, 0.88));

  // Concentrated ember core accent (#C22B0D)
  lab = mix(lab, labEmber, clamp(emberMask * 0.62, 0.0, 0.68));

  // Whisper of pure airy lightness at the very top of the auth right form area
  // and centered flow stage so typography remains effortlessly crisp
  float calmAuth = smoothstep(0.46, 0.84, xAuth) * smoothstep(0.18, 0.56, uv.y);
  float calmFlow = gauss(uv.x - 0.5, 0.34) * smoothstep(0.14, 0.42, uv.y);
  float calm = mix(calmAuth * 0.48, calmFlow * 0.56, F);
  lab = mix(lab, labBase, calm);

  return oklabToRgb(lab);
}

void main() {
  vec2 uv = v_uv;

  // Fixed 44 vertical ribs spanning viewport width (glass never moves!)
  float ribPos = uv.x * RIBS;
  float ribId  = floor(ribPos);
  float f      = fract(ribPos);
  float l      = f - 0.5; // local rib coordinate in [-0.5, 0.5]

  // Exact cylindrical lens bending formula specified:
  // bend = l * 1.05 + 2.4 * l^3
  float bend = l * 1.05 + 2.4 * l * l * l;

  // Anti-aliased seam smoothing so 44 ribs stay razor-sharp with zero moire at 4K
  float ribPx = max(u_res.x / RIBS, 1.0);
  float aa = 1.15 / ribPx;
  float seamEdge = smoothstep(0.0, aa, f) * smoothstep(1.0, 1.0 - aa, f);

  // Refraction UV displacement along the horizontal lens axis
  float refrX = bend * (0.0115);

  // Light frost jitter (subtle micro-etched surface roughness, static relative to ribs)
  float frostJitter = (hash12(gl_FragCoord.xy * 0.9 + vec2(17.3, 5.1)) - 0.5) * 0.0022;
  float frostY      = (hash12(gl_FragCoord.xy * 0.65 + vec2(3.7, 29.4)) - 0.5) * 0.0030;

  // Subtle RGB chromatic channel separation driven by lens slope
  float ca = bend * 0.0026;

  // Exactly 3 scene evaluations per pixel (one per R / G / B channel)
  // keeping GPU cost ultra-predictable for integrated GPUs & 4K monitors
  vec2 uvG = vec2(clamp(uv.x + refrX + frostJitter, 0.0, 1.0), clamp(uv.y + frostY, 0.0, 1.0));
  vec2 uvR = vec2(clamp(uvG.x + ca, 0.0, 1.0), uvG.y);
  vec2 uvB = vec2(clamp(uvG.x - ca, 0.0, 1.0), uvG.y);

  vec3 col;
  col.r = sceneLinear(uvR, u_time, u_flow).r;
  col.g = sceneLinear(uvG, u_time, u_flow).g;
  col.b = sceneLinear(uvB, u_time, u_flow).b;

  // Fixed per-rib optical lighting (does NOT mirror in RTL!)
  // - Bright leading edge (left shoulder, l near -0.44)
  // - Soft specular highlight ridge catching vertical skylight
  // - Soft shadow along trailing edge (right side, l near +0.46)
  float dLead   = (l + 0.435) / 0.068;
  float leadingEdge = exp(-(dLead * dLead)) * seamEdge;

  float dSpec   = (l + 0.22) / 0.145;
  float specHil = exp(-(dSpec * dSpec));

  float dTrail  = (l - 0.44) / 0.115;
  float shadow  = exp(-(dTrail * dTrail));

  // Subtle hairline trough right at the seam between adjacent glass cylinders
  float dSeam   = abs(l) - 0.5;
  float groove  = exp(-((dSeam / 0.032) * (dSeam / 0.032)));

  // Slight per-rib glass pane depth variation (imperceptibly rich architectural realism)
  float ribShade = (hash12(vec2(ribId, 13.7)) - 0.5) * 0.009;

  // Scale rib shading gently where the wave is calm so pure off-white remains whisper-soft
  float waveContrast = 0.52 + 0.48 * clamp(1.0 - dot(col, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0) * 1.85;
  waveContrast = clamp(waveContrast, 0.52, 1.0);

  // Compose optical glass finish in linear light space
  vec3 highlightTint = vec3(1.0, 0.995, 0.992);
  col = col * (1.0 + ribShade - shadow * 0.034 * waveContrast - groove * 0.028 * waveContrast);
  col += highlightTint * (leadingEdge * 0.078 + specHil * 0.032) * waveContrast;

  // Fine static glass grain (gives tangible frosted architectural texture)
  float staticGrain = (hash12(floor(gl_FragCoord.xy) + vec2(91.1, 27.6)) - 0.5) * 0.007;

  // Convert linear -> sRGB
  vec3 srgb = linToSrgb(clamp(col, 0.0, 1.0));

  // Triangular PDF (TPDF) anti-banding dithering (silky smooth on 4K 8-bit displays)
  float r1 = hash12(gl_FragCoord.xy + vec2(12.4, 57.8));
  float r2 = hash12(gl_FragCoord.xy + vec2(83.9, 19.2));
  float tpdf = (r1 + r2 - 1.0) * (1.25 / 255.0);

  srgb = clamp(srgb + vec3(staticGrain + tpdf), 0.0, 1.0);
  gl_FragColor = vec4(srgb, 1.0);
}
`;

// No-WebGL fallback: #F5F3F2 with two soft radial gradients (orange upper left, coral lower right)
const FALLBACK_BG = [
  'radial-gradient(ellipse 68% 60% at 10% 14%, rgba(255, 135, 61, 0.34) 0%, rgba(245, 92, 23, 0.12) 38%, transparent 70%)',
  'radial-gradient(ellipse 64% 58% at 92% 88%, rgba(245, 92, 117, 0.30) 0%, rgba(245, 92, 117, 0.08) 42%, transparent 72%)',
  '#F5F3F2',
].join(', ');

const FALLBACK_BG_RTL = [
  'radial-gradient(ellipse 68% 60% at 90% 14%, rgba(255, 135, 61, 0.34) 0%, rgba(245, 92, 23, 0.12) 38%, transparent 70%)',
  'radial-gradient(ellipse 64% 58% at 8% 88%, rgba(245, 92, 117, 0.30) 0%, rgba(245, 92, 117, 0.08) 42%, transparent 72%)',
  '#F5F3F2',
].join(', ');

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

const FRAME_INTERVAL_MS = 1000 / 30; // ~30 fps target
const MAX_DPR = 1.5;                 // Sharp rib edges without blowing GPU fill-rate
const REDUCED_MOTION_TIME = 2.0;     // Static frame timestamp per spec

export const FlutedWaveGlassCanvas: React.FC<FlutedWaveGlassCanvasProps> = ({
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
    let program: WebGLProgram | null = null;
    let vert: WebGLShader | null = null;
    let frag: WebGLShader | null = null;
    let posBuffer: WebGLBuffer | null = null;
    let uRes: WebGLUniformLocation | null = null;
    let uTime: WebGLUniformLocation | null = null;
    let uFlow: WebGLUniformLocation | null = null;
    let uRtl: WebGLUniformLocation | null = null;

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
      frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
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
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW
      );

      const posLoc = gl.getAttribLocation(program, 'a_pos');
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      uRes = gl.getUniformLocation(program, 'u_res');
      uTime = gl.getUniformLocation(program, 'u_time');
      uFlow = gl.getUniformLocation(program, 'u_flow');
      uRtl = gl.getUniformLocation(program, 'u_rtl');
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
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const nextW = Math.max(1, Math.round(cssW * dpr));
      const nextH = Math.max(1, Math.round(cssH * dpr));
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
      gl.drawArrays(gl.TRIANGLES, 0, 6);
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

      const motionOff = isMotionOff();
      if (motionOff) {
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

        // Exact easing specified: F += (target - F) * 0.08 per frame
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
      if (isMotionOff()) {
        drawSingle(REDUCED_MOTION_TIME);
      } else {
        drawSingle(elapsedSec);
      }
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
      data-testid="fluted-wave-canvas"
      data-context-lost={contextLost ? 'true' : undefined}
      aria-hidden="true"
      className={`onboarding-layer-thermal onboarding-layer-fluted-wave ${className}`}
      style={{
        background: dir === 'rtl' ? FALLBACK_BG_RTL : FALLBACK_BG,
      }}
    />
  );
};
