import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  createAtelierRenderer,
  disposeThreeResources,
  isWebGLAvailable,
  loadAtelierPhotoTextures,
} from '../glUtils';
import type { SceneIndex, UniverseStageProps } from '../types';

/**
 * 宇宙 04 · KINETIC PRESS（先锋显影画报 · 实验杂志锋芒 · 二轮重构封神版）
 * - S1 暗房显影：能量守恒软饱和 GLSL 暗房定影液流体着色器（彻底根除死白过曝与 10% 红绿撕裂）+ Domain Warping 有机墨韵边界 + 湿润液面反光 + 跨屏瑞士巨排版
 * - S2 胶片飞轨：真实 35mm 圆角打孔齿孔阵列 + 高对比地名 + 底层 WebGL 速度感应暗房流光脉冲
 * - S3 灼烧封面：彻底铲除满屏廉价火斑，改用深沉暗房焦炭底 + 切帧瞬间双频焦黑碳化真胶片灼烧 + 跨页精装杂志封面（右栏高不透黑棉纸实底 + 完整 01-12 双行索引 + 条形码刊标）
 */

const FLUID_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FLUID_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying vec2 vUv;

  uniform sampler2D uPhotoA;
  uniform sampler2D uPhotoB;
  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec4 uRipples[10]; // xy: uv, z: age, w: strength
  uniform float uBurn;       // 0 -> 1 焦黑碳化真胶片灼烧进度
  uniform float uMode;       // 0: 暗房显影, 1: 双轨动力学流光, 2: 灼烧封面暗房底
  uniform float uTrackVel;   // S2 胶片轨道实时速度

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.04 + vec2(17.3, 31.1);
      a *= 0.5;
    }
    return v;
  }

  vec2 coverUv(vec2 uv, float imgAspect, float viewAspect) {
    vec2 outUv = uv;
    if (viewAspect > imgAspect) {
      float scale = imgAspect / viewAspect;
      outUv.y = (uv.y - 0.5) * scale + 0.5;
    } else {
      float scale = viewAspect / imgAspect;
      outUv.x = (uv.x - 0.5) * scale + 0.5;
    }
    return clamp(outUv, 0.002, 0.998);
  }

  void main() {
    float aspect = uResolution.x / max(1.0, uResolution.y);
    vec2 uv = vUv;
    vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

    // 双层 Domain Warping 增强暗房定影液在银盐相纸上的有机墨韵弯曲感
    vec2 q = vec2(
      fbm(p * 2.8 + vec2(uTime * 0.12, -uTime * 0.09)),
      fbm(p * 2.8 + vec2(4.1, 2.3) - vec2(uTime * 0.10, uTime * 0.08))
    );
    float organic = (fbm(p * 3.4 + q * 1.25) - 0.5) * 0.34;

    vec2 waveOffset = vec2(0.0);
    float reveal = 0.0;
    float rimGlow = 0.0;

    // 优雅常驻显影视窗（紧致边缘凸显墨韵弯折与液面高光）
    float breathR = 0.36 + sin(uTime * 0.72) * 0.025;
    float coreDist = length(p - vec2(0.08, 0.03)) - organic;
    float baseWindow = 1.0 - smoothstep(breathR - 0.065, breathR + 0.045, coreDist);
    float baseRim = smoothstep(breathR + 0.06, breathR, coreDist) * smoothstep(breathR - 0.06, breathR, coreDist);
    reveal = max(reveal, baseWindow * 0.96);
    rimGlow += baseRim * 0.52;

    for (int i = 0; i < 10; i++) {
      vec4 rp = uRipples[i];
      if (rp.w <= 0.001) continue;
      vec2 center = vec2((rp.x - 0.5) * aspect, rp.y - 0.5);
      vec2 dVec = p - center;
      float d = length(dVec);
      float radius = 0.045 + rp.z * 0.38;
      float ring = exp(-pow((d - radius - organic * 0.32) * 16.0, 2.0)) * rp.w;
      float inner = (1.0 - smoothstep(radius - 0.12, radius + 0.06, d - organic * 0.55)) * rp.w;

      waveOffset += normalize(dVec + 0.0001) * ring * sin((d - radius) * 34.0) * 0.011;
      reveal = max(reveal, inner);
      rimGlow += ring * 0.65;
    }

    // 严格限幅波纹位移与色散，彻底消灭 10% 宽度红绿鬼影撕裂！
    waveOffset = clamp(waveOffset, vec2(-0.015), vec2(0.015));
    float chromaShift = min(length(waveOffset) * 0.38, 0.0055);

    vec2 sampleUv = coverUv(uv + waveOffset, 1.45, aspect);
    vec3 photoA = vec3(
      texture2D(uPhotoA, clamp(sampleUv + vec2(chromaShift, 0.0), 0.002, 0.998)).r,
      texture2D(uPhotoA, sampleUv).g,
      texture2D(uPhotoA, clamp(sampleUv - vec2(chromaShift, 0.0), 0.002, 0.998)).b
    );

    // 未显影区：高质感暗房黑白银盐潜影（深邃暗部 + 清晰灰阶轮廓）
    float luma = dot(photoA, vec3(0.299, 0.587, 0.114));
    vec3 silverLatent = vec3(0.032, 0.030, 0.028) + vec3(pow(luma, 1.25) * 0.24);

    float safeReveal = clamp(reveal, 0.0, 1.0);
    vec3 developed = mix(silverLatent, photoA * 1.02, safeReveal);

    // 能量守恒软饱和化学辉边（无论多少波纹交叠，绝不烧穿纯白！）
    float safeRim = 1.0 - exp(-rimGlow * 0.58);
    float edgeOnly = safeRim * (1.0 - smoothstep(0.62, 0.98, safeReveal) * 0.65);
    vec3 chemEdge = mix(vec3(0.76, 0.18, 0.09), vec3(0.92, 0.44, 0.18), safeRim);
    developed += chemEdge * edgeOnly * 0.34;

    // 基于液面波纹梯度的湿润定影液高光（暗房安全灯柔和反光）
    vec3 liquidN = normalize(vec3(waveOffset * 26.0, 1.0));
    vec3 lightDir = normalize(vec3(-0.32, 0.52, 0.78));
    float wetSpec = pow(max(dot(reflect(-lightDir, liquidN), vec3(0.0, 0.0, 1.0)), 0.0), 38.0);
    developed += vec3(0.95, 0.42, 0.20) * wetSpec * 0.22;

    // Scene 02：底层联动双轨速度的暗房朱砂扫描辉光（拒绝黑屏摸鱼）
    if (uMode > 0.5 && uMode < 1.5) {
      float scan = exp(-pow((uv.y - 0.5 - sin(uTime * 0.9) * 0.18) * 5.2, 2.0));
      float velBoost = clamp(abs(uTrackVel) * 0.06, 0.0, 0.55);
      vec3 baseDark = vec3(0.038, 0.035, 0.033);
      developed = baseDark + vec3(0.52, 0.15, 0.07) * scan * (0.12 + velBoost * 0.35);
    }

    // Scene 03：沉稳暗房焦炭底 + 仅在切帧瞬间触发的双频焦黑碳化真胶片灼烧 + 极克制单侧光漏
    if (uMode > 1.5) {
      vec3 coverDark = vec3(0.038, 0.035, 0.033) + vec3(luma * 0.06);
      // 左侧 14% 极克制的真实 35mm 片头漏光微红边（绝不糊满全屏！）
      float edgeLeak = exp(-pow((uv.x - 0.04) * 6.5, 2.0)) * (0.16 + 0.05 * sin(uTime * 1.1));
      developed = coverDark + vec3(0.75, 0.22, 0.09) * edgeLeak;

      if (uBurn > 0.005) {
        vec2 bw = vec2(fbm(uv * 6.2 + uTime * 0.4), fbm(uv * 6.2 + vec2(4.2, 1.7) - uTime * 0.3));
        // 连续从片头向片尾推进的有机熔蚀波前，杜绝四角零星碎火泡
        float burnField = (1.0 - uv.x) * 0.58 + fbm(uv * 7.5 + bw * 1.15) * 0.42;
        float charEdge = smoothstep(uBurn - 0.09, uBurn - 0.02, burnField) * (1.0 - smoothstep(uBurn - 0.02, uBurn + 0.04, burnField));
        float hotCore = smoothstep(uBurn - 0.03, uBurn, burnField) * (1.0 - smoothstep(uBurn, uBurn + 0.035, burnField));
        developed *= (1.0 - charEdge * 0.75);
        developed += vec3(0.84, 0.22, 0.08) * charEdge * 0.52 + vec3(0.98, 0.62, 0.26) * hotCore * 0.68;
      }
    }

    // 模式自适应细腻 35mm 银盐微粒（S2/S3 压细告别粗砂纸感）
    float grainAmp = uMode < 0.5 ? 0.024 : 0.015;
    float grain = (hash(uv * uResolution * 0.5 + fract(uTime * 17.0)) - 0.5) * grainAmp;
    developed += grain;

    gl_FragColor = vec4(developed, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const KineticPressUniverse: React.FC<UniverseStageProps> = ({
  photos,
  activeScene,
  onSceneChange,
  reducedMotion,
  onSound,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglOk] = useState(() => isWebGLAvailable());
  const [selectedIdx, setSelectedIdx] = useState<number>(4);
  const [titleSkew, setTitleSkew] = useState(0);
  const [trackOffset, setTrackOffset] = useState(0);
  const [trackSkew, setTrackSkew] = useState(0);

  const activeSceneRef = useRef<SceneIndex>(activeScene);
  const selectedIdxRef = useRef<number>(selectedIdx);
  const reducedRef = useRef<boolean>(reducedMotion);
  const onSoundRef = useRef(onSound);
  const burnTargetRef = useRef<number>(0);
  const burnCurrentRef = useRef<number>(0);
  const prevIdxRef = useRef<number>(selectedIdx);

  const trackState = useRef({
    offset: 0,
    target: 0,
    vel: 0,
    dragging: false,
    lastX: 0,
    dragDist: 0,
  });

  useEffect(() => {
    const prev = activeSceneRef.current;
    activeSceneRef.current = activeScene;
    if (prev !== activeScene) {
      if (activeScene === 2) {
        burnCurrentRef.current = 0.02;
        burnTargetRef.current = 1.15;
        onSoundRef.current('press-burn', 0.85);
      } else {
        burnCurrentRef.current = 0;
        burnTargetRef.current = 0;
        onSoundRef.current('press-liquid', 0.65);
      }
    }
  }, [activeScene]);

  useEffect(() => {
    if (selectedIdx !== selectedIdxRef.current) {
      prevIdxRef.current = selectedIdxRef.current;
      selectedIdxRef.current = selectedIdx;
      burnCurrentRef.current = 0.02;
      burnTargetRef.current = 1.15;
    }
  }, [selectedIdx]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    onSoundRef.current = onSound;
  }, [onSound]);

  const activePhoto = useMemo(
    () => photos[selectedIdx % photos.length] ?? photos[0],
    [photos, selectedIdx]
  );

  // Scene 02 双轨物理阻尼平滑循环
  useEffect(() => {
    if (activeScene !== 1) return;
    let raf = 0;
    const step = () => {
      raf = requestAnimationFrame(step);
      const st = trackState.current;
      if (!st.dragging && !reducedRef.current) {
        st.target += 0.55;
      }
      const prev = st.offset;
      st.offset += (st.target - st.offset) * 0.1;
      st.vel = st.offset - prev;
      setTrackOffset(st.offset % 2400);
      setTrackSkew(Math.max(-13, Math.min(13, st.vel * 0.52)));
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [activeScene]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !webglOk || photos.length === 0) return;

    const renderer = createAtelierRenderer(canvas, {
      alpha: false,
      exposure: 1.0,
    });
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const { textures, cancel: cancelTextures } = loadAtelierPhotoTextures(
      photos,
      renderer
    );

    const ripples = Array.from({ length: 10 }, () => new THREE.Vector4(0.5, 0.5, 2.0, 0.0));
    // 默认注入 2 道初生显影波纹，让首帧即呈现优雅的液面墨韵与暗房水波反光
    ripples[0].set(0.45, 0.54, 0.18, 0.55);
    ripples[1].set(0.60, 0.44, 0.34, 0.45);
    let rippleCursor = 2;
    let lastRipplePos = { x: -1, y: -1 };
    let lastClientX = 0;
    let skewSmooth = 0;

    const uniforms = {
      uPhotoA: { value: textures[selectedIdxRef.current % textures.length] },
      uPhotoB: { value: textures[prevIdxRef.current % textures.length] },
      uTime: { value: 0 },
      uResolution: { value: new THREE.Vector2(1440, 900) },
      uRipples: { value: ripples },
      uBurn: { value: 0 },
      uMode: { value: 0 },
      uTrackVel: { value: 0 },
    };

    const quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        vertexShader: FLUID_VERTEX_SHADER,
        fragmentShader: FLUID_FRAGMENT_SHADER,
        toneMapped: true,
        uniforms,
      })
    );
    scene.add(quad);

    const resize = () => {
      const parent = canvas.parentElement;
      const w = parent?.clientWidth || window.innerWidth;
      const h = parent?.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false);
      uniforms.uResolution.value.set(w, h);
    };
    resize();
    window.addEventListener('resize', resize);

    const spawnRipple = (u: number, v: number, power = 0.85) => {
      ripples[rippleCursor].set(u, v, 0.0, power);
      rippleCursor = (rippleCursor + 1) % ripples.length;
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const u = (e.clientX - rect.left) / Math.max(1, rect.width);
      const v = 1.0 - (e.clientY - rect.top) / Math.max(1, rect.height);

      const dx = e.clientX - lastClientX;
      lastClientX = e.clientX;
      if (activeSceneRef.current === 0 && !reducedRef.current) {
        skewSmooth = Math.max(-14, Math.min(14, dx * 0.36));
      }

      if (Math.hypot(u - lastRipplePos.x, v - lastRipplePos.y) > 0.04) {
        lastRipplePos = { x: u, y: v };
        spawnRipple(u, v, 0.78);
        if (activeSceneRef.current === 0) {
          onSoundRef.current('press-liquid', 0.52);
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const u = (e.clientX - rect.left) / Math.max(1, rect.width);
      const v = 1.0 - (e.clientY - rect.top) / Math.max(1, rect.height);
      spawnRipple(u, v, 1.05);
      onSoundRef.current('press-liquid', 0.82);
    };

    window.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const slow = reducedRef.current ? 0.25 : 1.0;

      uniforms.uTime.value = clock.elapsedTime * slow;
      uniforms.uMode.value = activeSceneRef.current;
      uniforms.uPhotoA.value = textures[selectedIdxRef.current % textures.length];
      uniforms.uPhotoB.value = textures[prevIdxRef.current % textures.length];
      uniforms.uTrackVel.value = trackState.current.vel;

      for (let i = 0; i < ripples.length; i++) {
        if (ripples[i].w > 0.001) {
          ripples[i].z += dt * 0.65 * slow;
          ripples[i].w *= Math.pow(0.36, dt);
          if (ripples[i].w < 0.015) ripples[i].w = 0;
        }
      }

      if (burnTargetRef.current > 0) {
        burnCurrentRef.current += (burnTargetRef.current - burnCurrentRef.current) * 0.17;
        if (burnCurrentRef.current > 1.06) {
          burnCurrentRef.current = 0;
          burnTargetRef.current = 0;
          prevIdxRef.current = selectedIdxRef.current;
        }
      }
      uniforms.uBurn.value = burnCurrentRef.current;

      skewSmooth *= 0.88;
      if (Math.abs(skewSmooth) > 0.05) {
        setTitleSkew(skewSmooth);
      } else {
        setTitleSkew(0);
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      cancelTextures();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      disposeThreeResources(renderer, scene, textures);
    };
  }, [photos, webglOk]);

  const topStrip = useMemo(() => [...photos, ...photos], [photos]);
  const bottomStrip = useMemo(
    () => [
      ...photos.slice(4),
      ...photos.slice(0, 4),
      ...photos.slice(4),
      ...photos.slice(0, 4),
    ],
    [photos]
  );

  return (
    <div
      className="relative h-full w-full overflow-hidden select-none"
      style={{ backgroundColor: '#0E0D0C', color: '#F3EDE2' }}
    >
      {webglOk ? (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full block"
          data-cursor={
            activeScene === 0 ? '显影' : activeScene === 1 ? '疾甩' : '灼烧'
          }
          aria-label="先锋显影画报 GLSL 暗房定影液流体着色器画布"
        />
      ) : (
        <img
          src={activePhoto?.src}
          alt={activePhoto?.title || '暗房显影影像'}
          className="absolute inset-0 h-full w-full object-cover opacity-50"
        />
      )}

      {/* Scene 01：暗房银盐显影 + 跨屏瑞士先锋巨排版 */}
      {activeScene === 0 && (
        <>
          {/* 跨屏超巨幅先锋双年展背景刊号（与暗房银盐液流形成锋芒张力） */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-[20%] flex justify-between px-6 md:px-14 opacity-20"
            style={{
              transform: `skewX(${(titleSkew * 0.65).toFixed(2)}deg)`,
            }}
          >
            <span
              className="text-[110px] md:text-[210px] font-light leading-none tracking-[-0.04em] text-[#F3EDE2]"
              style={{ fontFamily: "'Cormorant Garamond', serif" }}
            >
              NO.26
            </span>
            <span className="hidden lg:inline font-mono text-[12px] tracking-[0.38em] text-[#F3EDE2] self-center border-y border-[#F3EDE2]/35 py-2">
              SILVER GELATIN ARCHIVE · 2026
            </span>
          </div>

          {/* 底部暗房柔黑护字渐变，保障巨幅排版与双按钮绝对清晰 */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[44vh] bg-gradient-to-t from-[#0E0D0C]/95 via-[#0E0D0C]/55 to-transparent"
            aria-hidden="true"
          />

          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between px-6 md:px-14 pt-20 pb-24">
            <div className="flex items-start justify-between">
              <div>
                <span className="inline-block px-2.5 py-0.5 bg-[#D94626] text-[#FAF5EE] font-mono text-[10px] tracking-[0.26em] uppercase">
                  UNIVERSE 04 · KINETIC PRESS
                </span>
                <p className="mt-2.5 text-[14px] leading-[1.8] text-[#F3EDE2]/85 max-w-[300px]">
                  指尖搅动暗房定影液面，在克制的朱砂化学辉边中唤醒沉睡的年度银盐底片。
                </p>
              </div>
              <div className="hidden md:flex flex-col items-end font-mono text-[11px] tracking-[0.22em] text-[#F3EDE2]/70">
                <span>DARKROOM FLUID DEVELOPER</span>
                <span className="text-[#F26A4B] mt-1">ISSUE NO. 26 / 12 FRAMES</span>
              </div>
            </div>

            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div
                style={{
                  transform: `skewX(${titleSkew.toFixed(2)}deg)`,
                  transition: 'transform 80ms linear',
                }}
              >
                <p className="font-mono text-[12px] tracking-[0.38em] uppercase text-[#F26A4B]">
                  DEVELOP · EXPOSE · ARCHIVE
                </p>
                <h1
                  className="mt-1 text-[52px] md:text-[98px] font-light tracking-[0.06em] leading-[0.95] text-[#F6F1E8]"
                  style={{ fontFamily: "'Noto Serif SC', serif" }}
                >
                  先锋显影
                </h1>
                <p
                  className="mt-2 text-[19px] md:text-[26px] italic tracking-[0.04em] text-[#F3EDE2]/85"
                  style={{ fontFamily: "'Cormorant Garamond', serif" }}
                >
                  Liquid darkroom typography in silver &amp; vermilion.
                </p>
              </div>

              <div className="pointer-events-auto flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedIdx((i) => (i + 1) % photos.length);
                    onSound('press-burn', 0.72);
                  }}
                  className="px-4 py-2.5 rounded-full border border-[#F3EDE2]/25 bg-[#121110]/90 text-[12px] tracking-[0.14em] text-[#F3EDE2] hover:border-[#F26A4B] transition-colors"
                >
                  换一帧显影
                </button>
                <button
                  type="button"
                  onClick={() => onSceneChange(1)}
                  data-cursor="飞轨"
                  className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-[#D94626] text-[#FAF5EE] text-[13px] tracking-[0.14em] hover:bg-[#EA5736] transition-colors"
                >
                  <span>进入 35mm 飞轨画报</span>
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Scene 02：真 35mm 齿孔双轨动力学胶片画报 */}
      {activeScene === 1 && (
        <div
          className="absolute inset-0 flex flex-col justify-between pt-20 pb-24 overflow-hidden"
          onPointerDown={(e) => {
            trackState.current.dragging = true;
            trackState.current.lastX = e.clientX;
            trackState.current.dragDist = 0;
          }}
          onPointerMove={(e) => {
            if (!trackState.current.dragging) return;
            const dx = e.clientX - trackState.current.lastX;
            trackState.current.lastX = e.clientX;
            trackState.current.dragDist += Math.abs(dx);
            trackState.current.target -= dx * 1.85;
            if (Math.abs(dx) > 12) onSound('press-burn', 0.45);
          }}
          onPointerUp={() => {
            trackState.current.dragging = false;
          }}
          onWheel={(e) => {
            e.stopPropagation();
            trackState.current.target += e.deltaY * 1.65;
          }}
        >
          <div className="px-6 md:px-14 flex items-end justify-between z-10 border-b border-[#F3EDE2]/10 pb-3">
            <div>
              <p className="font-mono text-[11px] tracking-[0.26em] uppercase text-[#F26A4B]">
                SCENE 02 · KINETIC 35MM FILMSTRIP
              </p>
              <h2
                className="mt-1 text-[28px] md:text-[38px] font-light tracking-[0.08em]"
                style={{ fontFamily: "'Noto Serif SC', serif" }}
              >
                双轨胶片动力学
              </h2>
            </div>
            <span className="hidden lg:inline font-mono text-[11px] tracking-[0.34em] text-[#F3EDE2]/35 uppercase">
              ANNUAL ARCHIVE 2026 · 12 FRAMES IN MOTION
            </span>
            <button
              type="button"
              onClick={() => onSceneChange(2)}
              data-cursor="灼烧"
              className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#D94626] text-[12px] tracking-[0.14em] text-[#FAF5EE] hover:bg-[#EA5736] transition-colors"
            >
              <span>触发胶片灼烧封面</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>

          {/* 两条带真 35mm 圆角打孔齿孔的斜向飞轨 */}
          <div className="flex flex-col gap-5 -rotate-2 scale-105 my-auto">
            {/* 上轨 */}
            <div
              className="flex gap-4 will-change-transform"
              style={{
                transform: `translate3d(${-trackOffset}px, 0, 0) skewX(${trackSkew}deg)`,
              }}
            >
              {topStrip.map((p, idx) => (
                <button
                  key={`top-${p.id}-${idx}`}
                  type="button"
                  onClick={() => {
                    if (trackState.current.dragDist > 8) return;
                    setSelectedIdx(idx % photos.length);
                    onSceneChange(2);
                  }}
                  data-cursor="显影"
                  className="shrink-0 w-[268px] md:w-[326px] bg-[#141311] border-y border-[#D94626]/55 p-2.5 text-left group hover:border-[#F26A4B] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-1.5">
                      {Array.from({ length: 6 }).map((_, sIdx) => (
                        <span
                          key={sIdx}
                          className="h-2 w-3 rounded-[2px] bg-[#282522] border border-[#F3EDE2]/10"
                        />
                      ))}
                    </div>
                    <span className="font-mono text-[9px] tracking-[0.18em] text-[#E5A95C]">
                      ▲ {String((idx % photos.length) + 1).padStart(2, '0')}A · LUMEN 400
                    </span>
                  </div>
                  <div className="aspect-[16/10] w-full overflow-hidden bg-[#0A0908]">
                    <img
                      src={p.src}
                      alt={p.title}
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[12px]">
                    <span className="text-[#F3EDE2]/95 tracking-[0.06em]">{p.title}</span>
                    <span className="font-mono text-[10px] text-[#F3EDE2]/60">{p.date}</span>
                  </div>
                </button>
              ))}
            </div>

            {/* 下轨反向流动 */}
            <div
              className="flex gap-4 will-change-transform"
              style={{
                transform: `translate3d(${trackOffset - 1900}px, 0, 0) skewX(${-trackSkew}deg)`,
              }}
            >
              {bottomStrip.map((p, idx) => (
                <button
                  key={`bot-${p.id}-${idx}`}
                  type="button"
                  onClick={() => {
                    if (trackState.current.dragDist > 8) return;
                    setSelectedIdx((idx + 4) % photos.length);
                    onSceneChange(2);
                  }}
                  data-cursor="显影"
                  className="shrink-0 w-[268px] md:w-[326px] bg-[#141311] border-y border-[#F3EDE2]/20 p-2.5 text-left group hover:border-[#F26A4B] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="font-mono text-[9px] tracking-[0.18em] text-[#F3EDE2]/55">
                      {p.camera} · {p.aperture}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {Array.from({ length: 6 }).map((_, sIdx) => (
                        <span
                          key={sIdx}
                          className="h-2 w-3 rounded-[2px] bg-[#282522] border border-[#F3EDE2]/10"
                        />
                      ))}
                    </div>
                  </div>
                  <div className="aspect-[16/10] w-full overflow-hidden bg-[#0A0908]">
                    <img
                      src={p.src}
                      alt={p.title}
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[12px]">
                    <span className="text-[#F3EDE2]/95 tracking-[0.06em]">{p.title}</span>
                    <span className="font-mono text-[10px] text-[#F26A4B]">{p.location}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="h-2" aria-hidden="true" />
        </div>
      )}

      {/* Scene 03：瑞士先锋双年展跨页杂志封面（纯黑棉纸实底 + 12 帧双行完整索引 + 刊物条形码） */}
      {activeScene === 2 && activePhoto && (
        <div className="absolute inset-0 flex flex-col justify-between px-6 md:px-14 pt-20 pb-24">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <span className="px-2.5 py-0.5 bg-[#D94626] font-mono text-[10px] tracking-[0.24em] text-[#FAF5EE]">
                BIENNALE ISSUE 2026
              </span>
              <span className="font-mono text-[11px] tracking-[0.22em] text-[#F3EDE2]/70">
                SWISS EDITORIAL SPREAD
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSceneChange(0)}
              className="px-4 py-2 rounded-full border border-[#F3EDE2]/25 bg-[#121110]/90 text-[12px] tracking-[0.14em] text-[#F3EDE2] hover:border-[#F26A4B] transition-colors"
            >
              回到暗房显影
            </button>
          </div>

          {/* 精装瑞士跨页大刊（左 60% 满出血大照 + 右 40% 哑光黑棉纸实底 + 右侧留足 36px+ 呼吸走廊） */}
          <div className="my-auto mx-auto w-full max-w-[1040px] grid grid-cols-1 lg:grid-cols-12 border border-[#F3EDE2]/20 shadow-[0_30px_80px_rgba(0,0,0,0.72)] overflow-hidden md:pr-0">
            <div className="lg:col-span-7 relative min-h-[290px] md:min-h-[440px] overflow-hidden border-b lg:border-b-0 lg:border-r border-[#F3EDE2]/15 bg-[#090807]">
              <img
                src={activePhoto.src}
                alt={activePhoto.title}
                className="h-full w-full object-cover"
              />
              <div className="absolute top-4 left-4 bg-[#0D0C0B]/90 border border-[#F3EDE2]/15 px-3 py-1 font-mono text-[11px] tracking-[0.2em] text-[#F3EDE2]">
                NO.{String((selectedIdx % photos.length) + 1).padStart(2, '0')} / {activePhoto.date}
              </div>
              {/* 跨页左下刊物极细角标 */}
              <div className="absolute bottom-4 left-4 bg-[#0D0C0B]/85 px-2.5 py-1 font-mono text-[10px] tracking-[0.22em] text-[#F3EDE2]/80">
                {activePhoto.camera} · {activePhoto.lens} · {activePhoto.aperture}
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#11100F]/95 p-6 md:p-8 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#F3EDE2]/15">
                  <div>
                    <p className="font-mono text-[11px] tracking-[0.24em] uppercase text-[#F26A4B]">
                      {activePhoto.subtitle}
                    </p>
                    <p className="mt-1 font-mono text-[10px] tracking-[0.18em] text-[#F3EDE2]/55">
                      {activePhoto.location}
                    </p>
                  </div>
                  {/* 瑞士年刊极简条形码微饰 */}
                  <div className="flex items-end gap-[2px] h-7 opacity-60" aria-hidden="true">
                    {[2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2].map((w, bi) => (
                      <span
                        key={bi}
                        className="h-full bg-[#F3EDE2]"
                        style={{ width: `${w}px` }}
                      />
                    ))}
                  </div>
                </div>

                <h2
                  className="mt-5 text-[38px] md:text-[48px] font-light tracking-[0.06em] leading-[1.06] text-[#F6F1E8]"
                  style={{ fontFamily: "'Noto Serif SC', serif" }}
                >
                  {activePhoto.title}
                </h2>
                <p className="mt-4 text-[14px] leading-[1.85] text-[#F3EDE2]/80">
                  {activePhoto.poeticNote}
                </p>
              </div>

              {/* 完整 01-12 双行高对比瑞士索引矩阵 */}
              <div className="mt-6 pt-5 border-t border-[#F3EDE2]/15">
                <p className="font-mono text-[10px] tracking-[0.24em] text-[#F3EDE2]/50 mb-2.5">
                  ANNUAL EDITION INDEX · 01 - 12
                </p>
                <div className="grid grid-cols-6 gap-1.5">
                  {photos.slice(0, 12).map((p, idx) => {
                    const active = idx === selectedIdx % photos.length;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedIdx(idx);
                          onSound('press-burn', 0.85);
                        }}
                        aria-label={`灼烧切至封面 ${p.title}`}
                        className={`py-1.5 font-mono text-[11px] border text-center transition-colors ${
                          active
                            ? 'bg-[#D94626] border-[#D94626] text-[#FAF5EE] font-semibold'
                            : 'border-[#F3EDE2]/20 bg-[#191715] text-[#F3EDE2]/75 hover:border-[#F26A4B]'
                        }`}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
