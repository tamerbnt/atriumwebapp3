import React, { useEffect, useRef, useState } from 'react';

export interface FlutedRefGlassCanvasProps {
  stageMode?: 'auth' | 'flow';
  dir?: 'ltr' | 'rtl';
  className?: string;
}

const VERT_SRC = `
attribute vec2 a;
void main() {
  gl_Position = vec4(a, 0., 1.);
}
`;

// Exact port of glass(cv, flow) fragment shader from Fluted.dc.html
// with required fixes:
// 1. Deleted unused D and Hu arrays.
// 2. Removed collapsing mix(x, 1.-x, F); instead interpolates auth(uAuth) and flow(uFlow)
//    curves & colors directly so F = 0 and F = 1 match the reference pixel-for-pixel and
//    F = 0.5 cross-fades cleanly without horizontal collapse.
// 3. Added separate u_rtl uniform to mirror composition horizontally while keeping
//    fixed cylindrical rib lighting direction unchanged.
// 4. Replaced pow(signed, 2.0) with exact squaring for guaranteed WebGL 1.0 NaN safety.
const FRAG_SRC = `
precision highp float;

uniform vec2 R;
uniform float T;
uniform float F;
uniform float u_rtl;

float G(float x, float c, float w) {
  float d = (x - c) / w;
  return exp(-d * d);
}

float H(vec2 c) {
  return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453);
}

float lineAuth(float u) {
  float a = .11 + .79 * smoothstep(.31, .67, u) - .09 * smoothstep(.8, 1., u);
  return a + .018 * sin(u * 7. + T * .33);
}

float lineFlow(float u) {
  float b = .91 + .045 * sin(u * 8.);
  return b + .018 * sin(u * 7. + T * .33);
}

vec3 sceneAt(float u, float y, float yLine, float yHaze) {
  float env = smoothstep(.0, .2, u) * (1. - smoothstep(.9, 1.04, u));
  vec3 c = vec3(.962, .953, .950);
  float h = G(y, yHaze - .08, .2) * env;
  c = mix(c, mix(vec3(1., .77, .57), vec3(.98, .70, .72), smoothstep(.5, .85, u)), h * .62);
  float dy = y - yLine;
  float up = .15 + .07 * G(u, .2, .14) - .04 * G(u, .48, .12);
  float dn = .1 + .05 * G(u, .2, .15);
  float b = G(dy, 0., dy < 0. ? up : dn) * env;
  vec3 k = mix(vec3(1., .53, .24), vec3(.96, .36, .09), G(u, .33, .2));
  k = mix(k, vec3(.96, .36, .46), smoothstep(.55, .82, u));
  c = mix(c, k, clamp(b * .95, 0., 1.));
  float e = G(dy, .012, .055) * G(u, .47 + .04 * sin(T * .21), .14);
  return mix(c, vec3(.76, .17, .05), e * .7);
}

vec3 sceneMorph(float x, float y) {
  // Mirror horizontally for RTL (composition only; rib lighting stays fixed)
  float uAuth = mix(x, 1. - x, u_rtl);
  float uFlow = 1. - uAuth;

  float drift = .04 + .02 * sin(T * .17);
  float yLineAuth = lineAuth(uAuth);
  float yLineFlow = lineFlow(uFlow);
  float yHazeAuth = lineAuth(uAuth + drift);
  float yHazeFlow = lineFlow(uFlow + drift);

  // Interpolate curve heights smoothly between auth(uAuth) and flow(uFlow)
  float yLine = mix(yLineAuth, yLineFlow, F);
  float yHaze = mix(yHazeAuth, yHazeFlow, F);

  // Cross-fade colors identically between auth(uAuth) and flow(uFlow)
  vec3 cAuth = sceneAt(uAuth, y, yLine, yHaze);
  vec3 cFlow = sceneAt(uFlow, y, yLine, yHaze);
  return mix(cAuth, cFlow, F);
}

void main() {
  vec2 p = gl_FragCoord.xy;
  float w = R.x / 44.;
  float i = floor(p.x / w);
  float l = fract(p.x / w) - .5;
  float bend = l * 1.05 + 2.4 * l * l * l;
  float y = 1. - p.y / R.y + (H(vec2(i, 3.)) - .5) * .012 + l * l * .02;

  vec3 col = vec3(0.);
  for (int n = 0; n < 3; n++) {
    float o = float(n) - 1.;
    float x = (i + .5 + bend * (1. + o * .14) + (H(p + o) - .5) * .3) * w / R.x;
    vec3 c = sceneMorph(x, y + (H(p * 1.7 + o) - .5) * .012);
    if (n == 0) col.r = c.r;
    else if (n == 1) col.g = c.g;
    else col.b = c.b;
  }

  // Fixed per-rib lighting (never mirrors in RTL)
  float m = smoothstep(.01, .3, 1. - col.g);
  float hs = (l + .33) * 9.;
  col = mix(col, vec3(1.), (exp(-(hs * hs)) * .24 + (1. - smoothstep(-.5, -.44, l)) * .34) * m);
  col *= 1. - vec3(.03, .07, .09) * smoothstep(.18, .5, l) * m;
  col += (H(p) + H(p * 1.31) - 1.) / 58.;
  gl_FragColor = vec4(col, 1.);
}
`;

// No-WebGL fallback: #F5F3F2 with two soft radial gradients (orange upper left, coral lower right)
const FALLBACK_BG_LTR = [
  'radial-gradient(ellipse 68% 60% at 14% 16%, rgba(255, 135, 61, 0.36) 0%, rgba(245, 92, 23, 0.14) 38%, transparent 72%)',
  'radial-gradient(ellipse 66% 58% at 90% 86%, rgba(245, 92, 117, 0.32) 0%, rgba(245, 92, 117, 0.10) 42%, transparent 74%)',
  '#F5F3F2',
].join(', ');

const FALLBACK_BG_RTL = [
  'radial-gradient(ellipse 68% 60% at 86% 16%, rgba(255, 135, 61, 0.36) 0%, rgba(245, 92, 23, 0.14) 38%, transparent 72%)',
  'radial-gradient(ellipse 66% 58% at 10% 86%, rgba(245, 92, 117, 0.32) 0%, rgba(245, 92, 117, 0.10) 42%, transparent 74%)',
  '#F5F3F2',
].join(', ');

const MAX_DPR = 1.5;
const FRAME_INTERVAL_MS = 32; // ~30 fps
const REDUCED_MOTION_T = 2.0;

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

export const FlutedRefGlassCanvas: React.FC<FlutedRefGlassCanvasProps> = ({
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
    const cv = canvasRef.current;
    if (!cv || typeof window === 'undefined') return;

    let gl: WebGLRenderingContext | null = null;
    let program: WebGLProgram | null = null;
    let vert: WebGLShader | null = null;
    let frag: WebGLShader | null = null;
    let buf: WebGLBuffer | null = null;
    let uR: WebGLUniformLocation | null = null;
    let uT: WebGLUniformLocation | null = null;
    let uF: WebGLUniformLocation | null = null;
    let uRtl: WebGLUniformLocation | null = null;

    let disposed = false;
    let lost = false;
    let rafId = 0;
    let lastMs = 0;
    let curF = targetFlowRef.current;

    const isMotionOff = () =>
      document.documentElement.getAttribute('data-atr-motion') === 'off' ||
      (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

    const isPaused = () =>
      document.hidden ||
      document.documentElement.getAttribute('data-atr-curtain') === 'active';

    const initGL = (): boolean => {
      gl = cv.getContext('webgl', {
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
      buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      uR = gl.getUniformLocation(program, 'R');
      uT = gl.getUniformLocation(program, 'T');
      uF = gl.getUniformLocation(program, 'F');
      uRtl = gl.getUniformLocation(program, 'u_rtl');
      return true;
    };

    const disposeGL = () => {
      if (!gl) return;
      if (buf) gl.deleteBuffer(buf);
      if (vert) gl.deleteShader(vert);
      if (frag) gl.deleteShader(frag);
      if (program) gl.deleteProgram(program);
      buf = null;
      vert = null;
      frag = null;
      program = null;
    };

    const resize = () => {
      if (!gl) return;
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const w = Math.max(1, (cv.clientWidth * dpr) | 0);
      const h = Math.max(1, (cv.clientHeight * dpr) | 0);
      if (cv.width !== w || cv.height !== h) {
        cv.width = w;
        cv.height = h;
      }
      gl.viewport(0, 0, w, h);
    };

    const draw = (t: number) => {
      if (!gl || !program || lost || disposed) return;
      gl.useProgram(program);
      gl.uniform2f(uR, cv.width, cv.height);
      gl.uniform1f(uT, t);
      gl.uniform1f(uF, curF);
      gl.uniform1f(uRtl, targetRtlRef.current);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const loop = (now: number) => {
      rafId = 0;
      if (disposed || lost || !gl || isPaused()) return;

      if (isMotionOff()) {
        curF = targetFlowRef.current;
        draw(REDUCED_MOTION_T);
        return;
      }

      if (now - lastMs >= FRAME_INTERVAL_MS || lastMs === 0) {
        lastMs = now;
        curF += (targetFlowRef.current - curF) * 0.08;
        if (Math.abs(targetFlowRef.current - curF) < 0.0005) {
          curF = targetFlowRef.current;
        }
        draw(REDUCED_MOTION_T + now / 1000);
      }

      rafId = window.requestAnimationFrame(loop);
    };

    const startOrRedraw = () => {
      if (disposed || lost || !gl) return;
      if (isPaused()) {
        stopLoop();
        return;
      }
      if (isMotionOff()) {
        stopLoop();
        curF = targetFlowRef.current;
        draw(REDUCED_MOTION_T);
        return;
      }
      if (!rafId) {
        rafId = window.requestAnimationFrame(loop);
      }
    };

    wakeRef.current = startOrRedraw;

    if (!initGL()) {
      setContextLost(true);
      return;
    }

    resize();
    if (isMotionOff()) {
      curF = targetFlowRef.current;
      draw(REDUCED_MOTION_T);
    } else {
      lastMs = 0;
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
        lastMs = 0;
        startOrRedraw();
      }
    };

    const onResize = () => {
      resize();
      if (isMotionOff()) {
        draw(REDUCED_MOTION_T);
      } else {
        draw(REDUCED_MOTION_T + performance.now() / 1000);
      }
    };

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(cv);

    const mo =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(startOrRedraw)
        : null;
    mo?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-atr-motion', 'data-atr-curtain'],
    });

    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    mq?.addEventListener?.('change', startOrRedraw);

    cv.addEventListener('webglcontextlost', onContextLost);
    cv.addEventListener('webglcontextrestored', onContextRestored);
    document.addEventListener('visibilitychange', startOrRedraw);
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      disposed = true;
      wakeRef.current = null;
      stopLoop();
      ro?.disconnect();
      mo?.disconnect();
      mq?.removeEventListener?.('change', startOrRedraw);
      cv.removeEventListener('webglcontextlost', onContextLost);
      cv.removeEventListener('webglcontextrestored', onContextRestored);
      document.removeEventListener('visibilitychange', startOrRedraw);
      window.removeEventListener('resize', onResize);
      disposeGL();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-testid="fluted-ref-canvas"
      data-context-lost={contextLost ? 'true' : undefined}
      aria-hidden="true"
      className={`onboarding-layer-thermal onboarding-layer-fluted-ref ${className}`}
      style={{
        background: dir === 'rtl' ? FALLBACK_BG_RTL : FALLBACK_BG_LTR,
      }}
    />
  );
};
