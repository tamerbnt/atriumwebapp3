import React, { useEffect, useRef } from 'react';

export interface ThermalGradientCanvasProps {
  stageMode: 'auth' | 'flow';
  dir?: 'ltr' | 'rtl';
  themeMode?: 'light' | 'dark';
  tone?: 'warm' | 'cool';
  className?: string;
}

const GARNET_BASE = '#050203';
const GARNET_FALLBACK_CSS =
  'radial-gradient(ellipse 64% 58% at 2% 96%, rgba(244, 81, 30, 0.48) 0%, rgba(168, 26, 18, 0.42) 26%, rgba(77, 8, 18, 0.54) 50%, rgba(18, 3, 6, 0.82) 74%, rgba(5, 2, 3, 0) 94%), radial-gradient(ellipse 58% 52% at 98% 4%, rgba(214, 47, 16, 0.36) 0%, rgba(124, 14, 22, 0.36) 28%, rgba(43, 6, 12, 0.46) 54%, rgba(5, 2, 3, 0) 86%), #050203';

const LIGHT_WARM_BASE = '#F6F4F1';
const LIGHT_WARM_FALLBACK_CSS =
  'radial-gradient(ellipse 64% 58% at 4% 94%, rgba(232, 184, 160, 0.34) 0%, rgba(238, 223, 213, 0.46) 34%, rgba(246, 244, 241, 0) 80%), radial-gradient(ellipse 58% 52% at 96% 6%, rgba(236, 206, 190, 0.30) 0%, rgba(238, 232, 225, 0.40) 36%, rgba(246, 244, 241, 0) 82%), #F6F4F1';

const LIGHT_COOL_BASE = '#F5F7FA';
const LIGHT_COOL_FALLBACK_CSS =
  'radial-gradient(ellipse 64% 58% at 4% 94%, rgba(214, 224, 236, 0.46) 0%, rgba(232, 238, 245, 0.52) 38%, rgba(245, 247, 250, 0) 82%), radial-gradient(ellipse 58% 52% at 96% 6%, rgba(234, 218, 210, 0.28) 0%, rgba(235, 240, 246, 0.40) 36%, rgba(245, 247, 250, 0) 84%), #F5F7FA';

// Finalized Garnet Palette (8 stops, normalized sRGB)
const GARNET_STOPS: ReadonlyArray<readonly [number, number, number]> = [
  [5 / 255, 2 / 255, 3 / 255],       // 0.00 #050203 Velvet Obsidian
  [18 / 255, 3 / 255, 6 / 255],      // 0.16 #120306 Deep Black Cherry
  [43 / 255, 6 / 255, 12 / 255],     // 0.30 #2B060C Smoked Garnet
  [77 / 255, 8 / 255, 18 / 255],     // 0.44 #4D0812 Oxblood Velvet
  [124 / 255, 14 / 255, 22 / 255],   // 0.58 #7C0E16 Deep Ruby
  [168 / 255, 26 / 255, 18 / 255],   // 0.72 #A81A12 Rich Carmine
  [214 / 255, 47 / 255, 16 / 255],   // 0.86 #D62F10 Crimson-Vermilion
  [244 / 255, 81 / 255, 30 / 255],   // 1.00 #F4511E Atrium Flame Orange
];

// Daylight Silk Palette — Warm Alabaster & Soft Porcelain Apricot (8 stops)
const LIGHT_WARM_STOPS: ReadonlyArray<readonly [number, number, number]> = [
  [251 / 255, 250 / 255, 248 / 255], // 0.00 #FBFAF8 Pure Alabaster
  [246 / 255, 244 / 255, 241 / 255], // 0.16 #F6F4F1 Soft Chalk
  [242 / 255, 237 / 255, 232 / 255], // 0.30 #F2EDE8 Warm Plaster
  [237 / 255, 229 / 255, 221 / 255], // 0.44 #EDE5DD Limestone Mist
  [238 / 255, 222 / 255, 211 / 255], // 0.58 #EEDED3 Soft Bisque
  [239 / 255, 211 / 255, 194 / 255], // 0.72 #EFD3C2 Pale Terracotta Silk
  [236 / 255, 197 / 255, 174 / 255], // 0.86 #ECC5AE Warm Apricot Wash
  [226 / 255, 172 / 255, 146 / 255], // 1.00 #E2AC92 Muted Sunlit Clay
];

// Daylight Silk Palette — Cool Architectural Stone & Quiet Mist (8 stops)
const LIGHT_COOL_STOPS: ReadonlyArray<readonly [number, number, number]> = [
  [251 / 255, 252 / 255, 254 / 255], // 0.00 #FBFCFE Pure Porcelain
  [245 / 255, 247 / 255, 250 / 255], // 0.16 #F5F7FA Crisp Paper Slate
  [238 / 255, 242 / 255, 247 / 255], // 0.30 #EEF2F7 Soft Horizon
  [229 / 255, 235 / 255, 243 / 255], // 0.44 #E5EBF3 Cool Mist
  [221 / 255, 229 / 255, 239 / 255], // 0.58 #DDE5EF Mineral Blue-Gray
  [225 / 255, 229 / 255, 237 / 255], // 0.72 #E1E5ED Pearl Slate
  [232 / 255, 217 / 255, 210 / 255], // 0.86 #E8D9D2 Subtle Warm Counterweight
  [225 / 255, 195 / 255, 182 / 255], // 1.00 #E1C3B6 Whisper Clay Accent
];

const VERTEX_SHADER = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision mediump float;
varying vec2 v_uv;

uniform vec2 u_res;
uniform float u_time;
uniform float u_flow;      // 0.0 = auth split, 1.0 = centered onboarding flow
uniform float u_rtl;       // 0.0 = ltr, 1.0 = rtl
uniform float u_light;     // 0.0 = dark garnet, 1.0 = daylight silk
uniform vec2 u_pointer;    // normalized [0..1] damped pointer position (y flipped so 0=bottom, 1=top)
uniform float u_ptrActive; // 0.0..1.0 subtle pointer influence strength

uniform vec3 u_c0;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;
uniform vec3 u_c4;
uniform vec3 u_c5;
uniform vec3 u_c6;
uniform vec3 u_c7;
uniform vec4 u_t0; // (0.00, 0.16, 0.30, 0.44)
uniform vec4 u_t1; // (0.58, 0.72, 0.86, 1.00)

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = rot * p * 1.92 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

// Divergence-free curl vector from 2D noise field — silk-like swirling eddies
vec2 curl2D(vec2 p) {
  float e = 0.045;
  float n1 = fbm(p + vec2(0.0, e));
  float n2 = fbm(p - vec2(0.0, e));
  float n3 = fbm(p + vec2(e, 0.0));
  float n4 = fbm(p - vec2(e, 0.0));
  float a = (n1 - n2) / (2.0 * e);
  float b = (n3 - n4) / (2.0 * e);
  return vec2(a, -b);
}

// Perceptual sRGB <-> OKLab transforms (Björn Ottosson)
vec3 srgbToLinear(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(2.2));
}

vec3 linearToSrgb(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
}

vec3 linearSrgbToOklab(vec3 c) {
  float l = 0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b;
  float m = 0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b;
  float s = 0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b;
  float l_ = pow(max(l, 0.0), 1.0 / 3.0);
  float m_ = pow(max(m, 0.0), 1.0 / 3.0);
  float s_ = pow(max(s, 0.0), 1.0 / 3.0);
  return vec3(
    0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_
  );
}

vec3 oklabToLinearSrgb(vec3 lab) {
  float l_ = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
  float m_ = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
  float s_ = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;
  float l = l_ * l_ * l_;
  float m = m_ * m_ * m_;
  float s = s_ * s_ * s_;
  return vec3(
     4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );
}

vec3 sampleRampOklab(float t) {
  float x = clamp(t, 0.0, 1.0);
  vec3 lab = linearSrgbToOklab(srgbToLinear(u_c0));
  lab = mix(lab, linearSrgbToOklab(srgbToLinear(u_c1)), smoothstep(u_t0.x, u_t0.y, x));
  lab = mix(lab, linearSrgbToOklab(srgbToLinear(u_c2)), smoothstep(u_t0.y, u_t0.z, x));
  lab = mix(lab, linearSrgbToOklab(srgbToLinear(u_c3)), smoothstep(u_t0.z, u_t0.w, x));
  lab = mix(lab, linearSrgbToOklab(srgbToLinear(u_c4)), smoothstep(u_t0.w, u_t1.x, x));
  lab = mix(lab, linearSrgbToOklab(srgbToLinear(u_c5)), smoothstep(u_t1.x, u_t1.y, x));
  lab = mix(lab, linearSrgbToOklab(srgbToLinear(u_c6)), smoothstep(u_t1.y, u_t1.z, x));
  lab = mix(lab, linearSrgbToOklab(srgbToLinear(u_c7)), smoothstep(u_t1.z, u_t1.w, x));
  return clamp(linearToSrgb(oklabToLinearSrgb(lab)), 0.0, 1.0);
}

// Dual volumetric border-hugging heat planes: x = velvet back wash, y = curling silk front ribbons
vec2 evalHeatPlanes(vec2 p, vec2 uv, float aspect, float t) {
  // Subtle damped pointer pull along nearest border (calm ferrofluid feel)
  vec2 ptrUv = u_pointer;
  if (u_rtl > 0.5) {
    ptrUv.x = 1.0 - ptrUv.x;
  }
  vec2 ptrP = vec2((ptrUv.x - 0.5) * aspect, ptrUv.y - 0.5);
  vec2 toPtr = ptrP - p;
  float ptrPull = exp(-dot(toPtr, toPtr) * 3.1) * 0.045 * u_ptrActive;
  vec2 pp = p - toPtr * ptrPull;

  // Back plane: broader, slower domain-warped atmosphere
  vec2 backWarp = vec2(
    fbm(pp * 1.02 + vec2(t * 0.34, -t * 0.24)),
    fbm(pp * 1.02 + vec2(4.6 - t * 0.22, 1.9 + t * 0.30))
  );
  vec2 bp = pp + (backWarp - 0.5) * 0.56;

  // Front plane: two-stage divergence-free curl flow for curling silk ribbons
  vec2 curlA = curl2D(pp * 0.92 + vec2(t * 0.22, -t * 0.16));
  vec2 curlB = curl2D(pp * 1.42 + curlA * 0.18 + vec2(2.3 - t * 0.18, 6.1 + t * 0.24));
  vec2 fp = pp + clamp(curlA * 0.14 + curlB * 0.08, vec2(-0.55), vec2(0.55));

  // Border-anchored coordinates (keeps center workspace deeply obsidian & crisp)
  vec2 mainCenterAuth = vec2(-0.56 * aspect, -0.34);
  vec2 rimSideAuth    = vec2(-0.58 * aspect,  0.22);
  vec2 lobeOppAuth    = vec2( 0.56 * aspect,  0.46);
  vec2 bottomKissAuth = vec2( 0.14 * aspect, -0.62);
  vec2 calmCenterAuth = vec2( 0.18 * aspect, -0.02);

  vec2 mainCenterFlow = vec2( 0.54 * aspect, -0.40);
  vec2 rimSideFlow    = vec2( 0.58 * aspect,  0.34);
  vec2 lobeOppFlow    = vec2(-0.54 * aspect,  0.40);
  vec2 bottomKissFlow = vec2(-0.32 * aspect, -0.60);
  vec2 calmCenterFlow = vec2( 0.00 * aspect,  0.04);

  vec2 mainC = mix(mainCenterAuth, mainCenterFlow, u_flow);
  vec2 sideC = mix(rimSideAuth,    rimSideFlow,    u_flow);
  vec2 oppC  = mix(lobeOppAuth,    lobeOppFlow,    u_flow);
  vec2 botC  = mix(bottomKissAuth, bottomKissFlow, u_flow);
  vec2 calmC = mix(calmCenterAuth, calmCenterFlow, u_flow);

  // Slow perimeter drift
  mainC += vec2(sin(t * 0.85) * 0.055, cos(t * 0.68) * 0.045);
  oppC  += vec2(cos(t * 0.58) * 0.060, sin(t * 0.76) * 0.040);
  sideC += vec2(sin(t * 0.52) * 0.030, cos(t * 0.64) * 0.055);

  // Back plane velvet wash (softer & wider, deeper shadows)
  float bMain = length((bp - mainC) * vec2(0.70, 0.88));
  float bSide = length((bp - sideC) * vec2(0.88, 0.74));
  float bOpp  = length((bp - oppC)  * vec2(0.78, 0.94));
  float bBot  = length((bp - botC)  * vec2(0.58, 1.15));
  float bCalm = length((p  - calmC) * vec2(0.80, 0.96));

  float edgeMask = smoothstep(0.16, 0.92, length((uv - 0.5) * vec2(1.42, 1.38)));

  float backHeat = 0.0;
  backHeat += exp(-bMain * bMain * 1.72) * 0.62;
  backHeat += exp(-bSide * bSide * 2.15) * 0.36;
  backHeat += exp(-bOpp  * bOpp  * 1.98) * 0.48;
  backHeat += exp(-bBot  * bBot  * 2.45) * 0.28;
  backHeat += (fbm(pp * 0.85 + backWarp * 0.7 + vec2(-t * 0.14, t * 0.10)) - 0.32) * mix(0.08, 0.22, edgeMask);
  backHeat -= exp(-bCalm * bCalm * 2.40) * 0.34;

  // Front plane curling silk ribbons (tighter to borders, higher chroma definition)
  float fMain = length((fp - mainC) * vec2(0.84, 1.02));
  float fSide = length((fp - sideC) * vec2(1.04, 0.84));
  float fOpp  = length((fp - oppC)  * vec2(0.92, 1.10));
  float fBot  = length((fp - botC)  * vec2(0.68, 1.34));
  float fCalm = length((p  - calmC) * vec2(0.86, 1.04));

  float frontHeat = 0.0;
  frontHeat += exp(-fMain * fMain * 2.18) * 0.92;
  frontHeat += exp(-fSide * fSide * 2.85) * 0.52;
  frontHeat += exp(-fOpp  * fOpp  * 2.48) * 0.68;
  frontHeat += exp(-fBot  * fBot  * 3.05) * 0.38;
  frontHeat += (fbm(fp * 1.18 + vec2(t * 0.18, -t * 0.14)) - 0.38) * mix(0.06, 0.24, edgeMask);
  frontHeat -= exp(-fCalm * fCalm * 2.85) * 0.38;

  return vec2(clamp(backHeat, 0.0, 0.72), clamp(frontHeat, 0.0, 1.0));
}

void main() {
  vec2 uv = v_uv;
  if (u_rtl > 0.5) {
    uv.x = 1.0 - uv.x;
  }

  float aspect = max(u_res.x / max(u_res.y, 1.0), 0.5);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  float t = u_time * mix(0.095, 0.068, u_light);

  // Dual volumetric planes
  vec2 planes = evalHeatPlanes(p, uv, aspect, t);
  float tBack = pow(max(planes.x, 0.0), 1.12);
  float tFront = pow(max(planes.y, 0.0), 1.06);

  // Finite-difference slope for subtle satin contour sheen along curling crests
  float eps = 0.032;
  float hx = evalHeatPlanes(p + vec2(eps, 0.0), uv + vec2(eps / aspect, 0.0), aspect, t).y;
  float hy = evalHeatPlanes(p + vec2(0.0, eps), uv + vec2(0.0, eps), aspect, t).y;
  vec2 slope = vec2(hx - planes.y, hy - planes.y) / eps;
  float slopeMag = clamp(length(slope), 0.0, 2.5);
  vec2 lightDir = normalize(mix(vec2(-0.68, -0.73), vec2(0.68, -0.73), u_flow));
  float sheenDir = max(dot(slope / (length(slope) + 0.001), lightDir), 0.0);
  float sheenBand = smoothstep(0.18, 0.58, tFront) * (1.0 - smoothstep(0.76, 0.98, tFront));
  float satinSheen = sheenDir * smoothstep(0.12, 1.25, slopeMag) * sheenBand * mix(0.14, 0.09, u_light);

  // Composite velvet back wash + curling foreground ribbons
  float tCombined = clamp(max(tBack * 0.92, tFront) + satinSheen * 0.45, 0.0, 1.0);
  vec3 colBack = sampleRampOklab(tBack * 0.85);
  vec3 colFront = sampleRampOklab(tCombined);
  float frontAlpha = smoothstep(0.02, 0.62, tFront);
  vec3 col = mix(colBack, colFront, mix(0.32, 1.0, frontAlpha));

  // Subtle satin glint capped strictly at the top ramp stop
  col = mix(col, u_c7, satinSheen * mix(0.42, 0.24, u_light));

  // Protect calm content core (keeps forms/text ultra-crisp in both dark OLED and daylight silk)
  vec2 coreCenter = mix(vec2(0.18 * aspect, -0.02), vec2(0.0, 0.04), u_flow);
  float coreCalm = smoothstep(0.0, mix(0.72, 0.86, u_light), length((p - coreCenter) * vec2(0.78, 0.96)));
  col = mix(u_c0, col, mix(mix(0.74, 0.22, u_light), mix(1.0, 0.88, u_light), coreCalm));

  // Adaptive fine cinema micro-dither (eliminates 8-bit banding on subtle gradients)
  float n1 = hash21(gl_FragCoord.xy + fract(u_time) * 13.7);
  float n2 = hash21(gl_FragCoord.xy * 1.37 + 91.7);
  float shadowBoost = mix(mix(2.15, 1.25, smoothstep(0.0, 0.34, tCombined)), 1.35, u_light);
  float dither = (n1 + n2 - 1.0) * (shadowBoost / 255.0);
  col = clamp(col + dither, 0.0, 1.0);

  gl_FragColor = vec4(col, 1.0);
}
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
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

export const ThermalGradientCanvas: React.FC<ThermalGradientCanvasProps> = ({
  stageMode,
  dir,
  themeMode = 'light',
  tone = 'warm',
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    stageMode,
    dir,
    themeMode,
    tone,
    paletteDirty: true,
    currentFlow: stageMode === 'flow' ? 1 : 0,
    targetFlow: stageMode === 'flow' ? 1 : 0,
    ptrTargetX: 0.5,
    ptrTargetY: 0.5,
    ptrX: 0.5,
    ptrY: 0.5,
    ptrTargetActive: 0,
    ptrActive: 0,
  });

  useEffect(() => {
    const s = stateRef.current;
    s.stageMode = stageMode;
    s.dir = dir;
    if (s.themeMode !== themeMode || s.tone !== tone) {
      s.themeMode = themeMode;
      s.tone = tone;
      s.paletteDirty = true;
    }
    s.targetFlow = stageMode === 'flow' ? 1 : 0;
  }, [stageMode, dir, themeMode, tone]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
      preserveDrawingBuffer: false,
    });
    if (!gl) return;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    if (!vs) return;

    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!fs) {
      gl.deleteShader(vs);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }

    const buffer = gl.createBuffer();
    if (!buffer) {
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPos = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(program, 'u_res');
    const uTime = gl.getUniformLocation(program, 'u_time');
    const uFlow = gl.getUniformLocation(program, 'u_flow');
    const uRtl = gl.getUniformLocation(program, 'u_rtl');
    const uLight = gl.getUniformLocation(program, 'u_light');
    const uPointer = gl.getUniformLocation(program, 'u_pointer');
    const uPtrActive = gl.getUniformLocation(program, 'u_ptrActive');

    const uColors = [
      gl.getUniformLocation(program, 'u_c0'),
      gl.getUniformLocation(program, 'u_c1'),
      gl.getUniformLocation(program, 'u_c2'),
      gl.getUniformLocation(program, 'u_c3'),
      gl.getUniformLocation(program, 'u_c4'),
      gl.getUniformLocation(program, 'u_c5'),
      gl.getUniformLocation(program, 'u_c6'),
      gl.getUniformLocation(program, 'u_c7'),
    ];

    const applyPaletteUniforms = () => {
      const s = stateRef.current;
      const isLight = s.themeMode === 'light';
      const stops = isLight
        ? s.tone === 'cool'
          ? LIGHT_COOL_STOPS
          : LIGHT_WARM_STOPS
        : GARNET_STOPS;
      stops.forEach((rgb, i) => {
        gl.uniform3f(uColors[i], rgb[0], rgb[1], rgb[2]);
      });
      gl.uniform1f(uLight, isLight ? 1.0 : 0.0);
      s.paletteDirty = false;
    };

    applyPaletteUniforms();

    gl.uniform4f(gl.getUniformLocation(program, 'u_t0'), 0.0, 0.16, 0.3, 0.44);
    gl.uniform4f(gl.getUniformLocation(program, 'u_t1'), 0.58, 0.72, 0.86, 1.0);

    const mq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    const isStaticMode = (): boolean => {
      const attrOff =
        typeof document !== 'undefined' &&
        document.documentElement.getAttribute('data-atr-motion') === 'off';
      return attrOff || Boolean(mq && mq.matches);
    };

    const isCurtainActive = (): boolean =>
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-atr-curtain') === 'active';

    const isRtlActive = (): boolean => {
      const s = stateRef.current;
      const docRtl =
        typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
      return s.dir === 'rtl' || (!s.dir && docRtl);
    };

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(220, Math.min(460, Math.round(rect.width * 0.3)));
      const h = Math.max(140, Math.min(300, Math.round(rect.height * 0.3)));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    let disposed = false;
    let rafId = 0;
    let pollInterval = 0;
    let startTime = performance.now() - 2400;
    let lastDraw = 0;
    let hasStartedLoop = false;
    let lastStaticFlow = stateRef.current.targetFlow;
    let lastStaticRtl = isRtlActive();

    const drawFrame = (elapsedSec: number) => {
      if (disposed) return;
      const s = stateRef.current;
      if (s.paletteDirty) {
        applyPaletteUniforms();
      }
      const staticMode = isStaticMode();
      const rtl = isRtlActive();

      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, elapsedSec);
      gl.uniform1f(uFlow, s.currentFlow);
      gl.uniform1f(uRtl, rtl ? 1.0 : 0.0);
      gl.uniform2f(uPointer, s.ptrX, s.ptrY);
      gl.uniform1f(uPtrActive, staticMode ? 0.0 : s.ptrActive);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      lastStaticFlow = s.currentFlow;
      lastStaticRtl = rtl;
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const stopPoll = () => {
      if (pollInterval) {
        window.clearInterval(pollInterval);
        pollInterval = 0;
      }
    };

    const tick = (now: number) => {
      if (disposed || document.hidden || isStaticMode() || isCurtainActive()) {
        rafId = 0;
        return;
      }

      const s = stateRef.current;
      let dirty = false;

      const flowDiff = s.targetFlow - s.currentFlow;
      if (Math.abs(flowDiff) < 0.002) {
        if (s.currentFlow !== s.targetFlow) {
          s.currentFlow = s.targetFlow;
          dirty = true;
        }
      } else {
        s.currentFlow += flowDiff * 0.08;
        dirty = true;
      }

      s.ptrX += (s.ptrTargetX - s.ptrX) * 0.045;
      s.ptrY += (s.ptrTargetY - s.ptrY) * 0.045;
      const activeDiff = s.ptrTargetActive - s.ptrActive;
      if (Math.abs(activeDiff) < 0.001) {
        s.ptrActive = s.ptrTargetActive;
      } else {
        s.ptrActive += activeDiff * 0.05;
      }

      if (now - lastDraw >= 32 || dirty) {
        lastDraw = now;
        drawFrame((now - startTime) * 0.001);
      }

      rafId = requestAnimationFrame(tick);
    };

    const startOrSync = () => {
      if (disposed) return;
      const s = stateRef.current;
      const staticMode = isStaticMode();

      if (staticMode) {
        stopLoop();
        s.currentFlow = s.targetFlow;
        s.ptrTargetActive = 0;
        s.ptrActive = 0;
        drawFrame(2.4);

        if (!pollInterval) {
          pollInterval = window.setInterval(() => {
            if (disposed) return;
            const rtlNow = isRtlActive();
            if (s.targetFlow !== lastStaticFlow || rtlNow !== lastStaticRtl) {
              s.currentFlow = s.targetFlow;
              s.ptrActive = 0;
              drawFrame(2.4);
            }
          }, 120);
        }
        return;
      }

      stopPoll();
      if (document.hidden || isCurtainActive()) {
        stopLoop();
        return;
      }

      if (!rafId) {
        if (!hasStartedLoop) {
          hasStartedLoop = true;
          startTime = performance.now() - 2400;
        }
        lastDraw = 0;
        rafId = requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isStaticMode() || isCurtainActive() || e.pointerType === 'touch') return;
      const s = stateRef.current;
      const vw = Math.max(window.innerWidth, 1);
      const vh = Math.max(window.innerHeight, 1);
      s.ptrTargetX = Math.max(0, Math.min(1, e.clientX / vw));
      s.ptrTargetY = Math.max(0, Math.min(1, 1 - e.clientY / vh));
      s.ptrTargetActive = 1;
    };

    const onPointerLeave = () => {
      stateRef.current.ptrTargetActive = 0;
    };

    const onResize = () => {
      if (disposed) return;
      resizeCanvas();
      if (isStaticMode() || isCurtainActive()) {
        drawFrame(2.4);
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startOrSync();
      }
    };

    const onMotionChange = () => {
      startOrSync();
    };

    resizeCanvas();

    // Paint the mature frame at t = 2.4s immediately (behind opaque curtain when transitioning)
    // so there is zero blank delay or late pop once the columns lift.
    stateRef.current.currentFlow = stateRef.current.targetFlow;
    drawFrame(2.4);

    startOrSync();

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);

    if (mq) {
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onMotionChange);
      } else if (typeof mq.addListener === 'function') {
        mq.addListener(onMotionChange);
      }
    }

    const observer = new MutationObserver(() => {
      startOrSync();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-atr-motion', 'dir', 'data-atr-curtain'],
    });

    return () => {
      disposed = true;
      stopLoop();
      stopPoll();
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      if (mq) {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', onMotionChange);
        } else if (typeof mq.removeListener === 'function') {
          mq.removeListener(onMotionChange);
        }
      }
      observer.disconnect();
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  const fallbackBase =
    themeMode === 'dark'
      ? GARNET_BASE
      : tone === 'cool'
      ? LIGHT_COOL_BASE
      : LIGHT_WARM_BASE;
  const fallbackBg =
    themeMode === 'dark'
      ? GARNET_FALLBACK_CSS
      : tone === 'cool'
      ? LIGHT_COOL_FALLBACK_CSS
      : LIGHT_WARM_FALLBACK_CSS;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`onboarding-layer-thermal ${className}`}
      style={{ backgroundColor: fallbackBase, backgroundImage: fallbackBg }}
    />
  );
};
