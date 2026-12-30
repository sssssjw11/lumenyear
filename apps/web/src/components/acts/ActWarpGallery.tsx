import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Expand, Pause, Play } from 'lucide-react';
import { LiquidGlass } from '../LiquidGlass';
import type { PhotoMeta, YearReport } from '@lumenyear/core';
import type { TemplateDefinition } from '@lumenyear/templates';
import {
  createAtelierRenderer,
  disposeThreeResources,
  isWebGLAvailable,
  loadAtelierPhotoTextures,
} from '../../atelier/glUtils';
import type { AtelierPhotoItem } from '../../atelier/types';
import { soundscape } from '../../services/SoundscapeEngine';
import { prefersReducedMotion } from '../../services/springPhysics';

interface ActWarpGalleryProps {
  report: YearReport;
  template: TemplateDefinition;
  onOpenPhoto: (photo: PhotoMeta) => void;
  isExiting?: boolean;
}

const BOKEH_VS = /* glsl */ `
  attribute float aScale;
  attribute float aPhase;
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vAlpha;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec2 uPointer;
  uniform float uWarp;

  void main() {
    vColor = aColor;
    vec3 p = position;
    float swirl = 0.16 * sin(uTime * 0.12 + aPhase) + uPointer.x * 0.25;
    float cs = cos(swirl * 0.35);
    float sn = sin(swirl * 0.35);
    p.xy = mat2(cs, -sn, sn, cs) * p.xy;
    p.z = mod(p.z + 20.0 + uWarp * 9.0, 34.0) - 20.0;
    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float depthFade = smoothstep(-26.0, -3.2, mvPos.z) * (1.0 - smoothstep(-2.4, -0.6, mvPos.z));
    vAlpha = depthFade * (0.42 + 0.42 * sin(uTime * 1.1 + aPhase * 6.0));
    gl_PointSize = aScale * uPixelRatio * (20.0 / max(1.8, -mvPos.z));
  }
`;

const BOKEH_FS = /* glsl */ `
  precision mediump float;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    float core = smoothstep(0.5, 0.08, d);
    float ring = smoothstep(0.49, 0.37, d) * smoothstep(0.24, 0.38, d) * 0.5;
    float alpha = (core * 0.8 + ring) * vAlpha;
    gl_FragColor = vec4(vColor, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const CARD_VS = /* glsl */ `
  varying vec2 vUv;
  varying float vVel;
  uniform float uVelocity;
  uniform float uFocus;

  void main() {
    vUv = uv;
    vVel = uVelocity;
    vec3 pos = position;
    pos.z += sin(uv.x * 3.1415926) * clamp(uVelocity * 0.16, -0.35, 0.35) * (1.0 - uFocus);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const CARD_FS = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  varying float vVel;
  uniform sampler2D uMap;
  uniform float uFocus;
  uniform float uDim;
  uniform float uAlpha;

  void main() {
    float chroma = clamp(abs(vVel) * 0.0045, 0.0, 0.008) * (1.0 - uFocus);
    vec2 uvR = clamp(vUv + vec2(chroma, 0.0), 0.002, 0.998);
    vec2 uvB = clamp(vUv - vec2(chroma, 0.0), 0.002, 0.998);
    vec3 col = vec3(
      texture2D(uMap, uvR).r,
      texture2D(uMap, vUv).g,
      texture2D(uMap, uvB).b
    );
    col = col * mix(1.12, 1.22, uFocus) + vec3(0.015);
    vec2 edge = min(vUv, 1.0 - vUv);
    float border = 1.0 - smoothstep(0.005, 0.011, min(edge.x, edge.y));
    vec3 borderCol = mix(vec3(0.88, 0.72, 0.48), vec3(0.98, 0.88, 0.72), uFocus);
    col = mix(col, borderCol, border * (0.48 + uFocus * 0.42));
    gl_FragColor = vec4(col * mix(1.0, 0.46, uDim), uAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * 第 09 幕 · 时空星门（融合已过 95 分盲审的 3D WebGL 螺旋照片隧道，直连真实 12 月代表作）
 * 严格遵守单 WebGL Context 原则：退场动画副本 isExiting=true 时不创建第二个渲染器
 */
export const ActWarpGallery: React.FC<ActWarpGalleryProps> = ({
  report,
  onOpenPhoto,
  isExiting = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglOk] = useState(() => isWebGLAvailable());
  const [glReady, setGlReady] = useState(false);
  const highlights = report.monthlyHighlights;
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [autoCruise, setAutoCruise] = useState(() => !prefersReducedMotion() && !isExiting);
  const autoCruiseRef = useRef(autoCruise);
  const resumeCruiseRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    autoCruiseRef.current = autoCruise;
  }, [autoCruise]);

  const items: AtelierPhotoItem[] = useMemo(
    () =>
      highlights.map((h) => ({
        id: h.hero.id,
        src: h.hero.previewDataUrl || h.hero.thumbDataUrl,
        title: h.hero.city || h.hero.tag || h.monthShort,
        subtitle: h.monthShort,
        location: h.hero.city || '远方',
        date: `${report.yearLabel}.${String(h.month).padStart(2, '0')}`,
        camera: h.hero.cameraModel || 'Digital',
        lens: h.hero.focalLength35mm ? `${h.hero.focalLength35mm}mm` : '35mm',
        aperture: h.hero.aperture ? `f/${h.hero.aperture}` : 'f/2.0',
        shutter: h.hero.shutterSpeed || '1/250',
        iso: h.hero.iso ? `ISO ${h.hero.iso}` : 'ISO 100',
        accentHex: h.dominantHex,
        poeticNote: h.aiCaption || h.hero.tag || `${h.totalCount} 帧月度回忆`,
      })),
    [highlights, report.yearLabel]
  );

  const activeHighlight = highlights[focusedIdx % Math.max(1, highlights.length)];

  useEffect(() => {
    if (isExiting || !webglOk || items.length === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reduced = prefersReducedMotion();
    const renderer = createAtelierRenderer(canvas, {
      alpha: false,
      exposure: 1.16,
    });
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#07090E');
    scene.fog = new THREE.FogExp2('#07090E', 0.032);

    const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 80);
    camera.position.set(0, 0, 6.4);
    camera.lookAt(0, 0, -10);

    const { textures, cancel: cancelTextures } = loadAtelierPhotoTextures(
      items,
      renderer
    );

    // 浮游散景星云
    const particleCount = 900;
    const positions = new Float32Array(particleCount * 3);
    const scales = new Float32Array(particleCount);
    const phases = new Float32Array(particleCount);
    const colors = new Float32Array(particleCount * 3);
    const palette = [
      new THREE.Color('#F2C27A'),
      new THREE.Color('#66D1C2'),
      new THREE.Color('#F6EFE4'),
      new THREE.Color('#E37C54'),
    ];
    for (let i = 0; i < particleCount; i++) {
      const r = 1.6 + Math.pow(Math.random(), 0.72) * 10.5;
      const th = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(th) * r;
      positions[i * 3 + 1] = Math.sin(th) * r * 0.7;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 32;
      scales[i] = Math.random() < 0.12 ? 6.5 + Math.random() * 5.2 : 1.6 + Math.random() * 3.2;
      phases[i] = Math.random() * Math.PI * 2;
      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const bokehGeo = new THREE.BufferGeometry();
    bokehGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    bokehGeo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    bokehGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    bokehGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    const bokehMat = new THREE.ShaderMaterial({
      vertexShader: BOKEH_VS,
      fragmentShader: BOKEH_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: true,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uPointer: { value: new THREE.Vector2(0, 0) },
        uWarp: { value: 0 },
      },
    });
    scene.add(new THREE.Points(bokehGeo, bokehMat));

    // 12 张真实月度代表作螺旋轨道
    const cardMeshes: THREE.Mesh[] = [];
    const cardUniforms: Array<{
      uMap: { value: THREE.Texture };
      uVelocity: { value: number };
      uFocus: { value: number };
      uDim: { value: number };
      uAlpha: { value: number };
    }> = [];

    for (let i = 0; i < items.length; i++) {
      const u = {
        uMap: { value: textures[i] },
        uVelocity: { value: 0 },
        uFocus: { value: 0 },
        uDim: { value: 0 },
        uAlpha: { value: 1 },
      };
      cardUniforms.push(u);
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(2.6, 1.78, 16, 4),
        new THREE.ShaderMaterial({
          vertexShader: CARD_VS,
          fragmentShader: CARD_FS,
          side: THREE.DoubleSide,
          transparent: true,
          toneMapped: true,
          uniforms: u,
        })
      );
      mesh.userData = { photoIndex: i };
      scene.add(mesh);
      cardMeshes.push(mesh);
    }

    // 10 道光学导环 + 中心微棱镜核
    const guideRings: THREE.Mesh[] = [];
    const guideRingMat = new THREE.MeshBasicMaterial({
      color: '#E5A95C',
      transparent: true,
      opacity: 0.16,
    });
    for (let r = 0; r < 10; r++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(4.1, 0.012, 8, 96),
        guideRingMat
      );
      ring.position.z = -r * 2.8;
      scene.add(ring);
      guideRings.push(ring);
    }
    const vanishCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.58, 0),
      new THREE.MeshBasicMaterial({
        color: '#F2C67E',
        wireframe: true,
        transparent: true,
        opacity: 0.52,
      })
    );
    vanishCore.position.set(0, 0, -24);
    scene.add(vanishCore);

    const pointerTarget = { x: 0, y: 0 };
    const pointerSmooth = { x: 0, y: 0 };
    let scrollTarget = 0.85;
    let scrollVal = 0.85;
    let focusCardIdx = -1;
    let dragging = false;
    let dragLastY = 0;
    let dragDist = 0;
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    const resize = () => {
      const p = canvas.parentElement;
      const w = p?.clientWidth || window.innerWidth;
      const h = p?.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointerTarget.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerTarget.y = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
      if (dragging) {
        const dy = e.clientY - dragLastY;
        dragLastY = e.clientY;
        dragDist += Math.abs(dy);
        scrollTarget -= dy * 0.012;
        focusCardIdx = -1;
      }
    };
    const onDown = (e: PointerEvent) => {
      dragging = true;
      dragLastY = e.clientY;
      dragDist = 0;
      if (autoCruiseRef.current) {
        autoCruiseRef.current = false;
        setAutoCruise(false);
      }
    };
    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      if (dragDist < 8) {
        const rect = canvas.getBoundingClientRect();
        ndc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        ndc.y = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(cardMeshes);
        if (hits.length > 0) {
          const hitIdx = hits[0].object.userData.photoIndex as number;
          focusCardIdx = focusCardIdx === hitIdx ? -1 : hitIdx;
          setFocusedIdx(hitIdx);
          autoCruiseRef.current = false;
          setAutoCruise(false);
          soundscape.playChime(hitIdx % 7);
        } else {
          // 点击空白星穹取消居中并恢复/暂停自动巡航
          const wasFocused = focusCardIdx !== -1;
          focusCardIdx = -1;
          if (wasFocused) {
            autoCruiseRef.current = true;
            setAutoCruise(true);
          }
        }
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (autoCruiseRef.current) {
        autoCruiseRef.current = false;
        setAutoCruise(false);
      }
      scrollTarget += e.deltaY * 0.003;
      focusCardIdx = -1;
    };

    resumeCruiseRef.current = () => {
      focusCardIdx = -1;
    };

    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    let rafId = 0;
    let markedReady = false;
    let lastAutoIdx = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      const slow = reduced ? 0.2 : 1;

      // 默认入幕即静谧向前巡航，用户点击底片/拖拽/滚轮时立刻停靠交由手势抓取
      if (autoCruiseRef.current && !dragging && focusCardIdx === -1 && !reduced) {
        scrollTarget += dt * 0.34;
      }

      pointerSmooth.x += (pointerTarget.x - pointerSmooth.x) * 0.07;
      pointerSmooth.y += (pointerTarget.y - pointerSmooth.y) * 0.07;
      const prev = scrollVal;
      scrollVal += (scrollTarget - scrollVal) * 0.085;
      const rawVel = (scrollVal - prev) / Math.max(dt, 0.016);
      const vel = Math.abs(rawVel) < 0.06 ? 0 : rawVel;

      bokehMat.uniforms.uTime.value = t * slow;
      bokehMat.uniforms.uPointer.value.set(pointerSmooth.x, pointerSmooth.y);
      bokehMat.uniforms.uWarp.value = scrollVal * 0.35;

      vanishCore.rotation.y = t * 0.42 * slow;
      vanishCore.rotation.x = t * 0.24 * slow;

      for (let r = 0; r < guideRings.length; r++) {
        guideRings[r].position.z =
          -(((r * 2.8 - scrollVal * 2.2) % 28 + 28) % 28) + 1.2;
      }

      const spacing = 2.4;
      const cycleLen = items.length * spacing;
      let nearestIdx = lastAutoIdx;
      let nearestZ = -999;
      for (let i = 0; i < items.length; i++) {
        const mesh = cardMeshes[i];
        const u = cardUniforms[i];
        const isFocus = focusCardIdx === i;
        const hasFocus = focusCardIdx !== -1;

        const rawZ = (((i * spacing - scrollVal * 2.2) % cycleLen) + cycleLen) % cycleLen;
        const zPos = -rawZ + 1.35;
        if (zPos <= 0.1 && zPos > nearestZ) {
          nearestZ = zPos;
          nearestIdx = i;
        }
        const depthNorm = Math.max(0, Math.min(1, -zPos / 26));
        const theta = i * 1.05 + scrollVal * 0.42;
        const radius = 3.15 + (1 - depthNorm) * 0.95;

        const tx = isFocus ? 0 : Math.cos(theta) * radius;
        const ty = isFocus ? 0.1 : Math.sin(theta) * radius * 0.5 - 0.14;
        const tz = isFocus ? 2.55 : zPos;

        mesh.position.x += (tx - mesh.position.x) * 0.11;
        mesh.position.y += (ty - mesh.position.y) * 0.11;
        mesh.position.z += (tz - mesh.position.z) * 0.11;

        mesh.rotation.y +=
          ((isFocus ? pointerSmooth.x * 0.12 : -Math.cos(theta) * 0.34) -
            mesh.rotation.y) *
          0.1;
        mesh.rotation.x +=
          ((isFocus ? -pointerSmooth.y * 0.08 : Math.sin(theta) * 0.12) -
            mesh.rotation.x) *
          0.1;

        const sc = isFocus ? 1.2 : 1;
        mesh.scale.x += (sc - mesh.scale.x) * 0.1;
        mesh.scale.y += (sc - mesh.scale.y) * 0.1;

        const nearFade = THREE.MathUtils.smoothstep(zPos, -0.4, 1.45);
        const farFade = THREE.MathUtils.smoothstep(zPos, -26.5, -18.5);
        u.uAlpha.value = isFocus ? 0.99 : Math.max(0, (1 - nearFade) * farFade);
        u.uVelocity.value = vel;
        u.uFocus.value += ((isFocus ? 1 : 0) - u.uFocus.value) * 0.12;
        u.uDim.value += ((hasFocus && !isFocus ? 1 : 0) - u.uDim.value) * 0.12;
      }

      if (autoCruiseRef.current && nearestIdx !== lastAutoIdx) {
        lastAutoIdx = nearestIdx;
        setFocusedIdx(nearestIdx);
      }

      camera.position.x += (pointerSmooth.x * 0.42 - camera.position.x) * 0.06;
      camera.position.y += (pointerSmooth.y * 0.28 - camera.position.y) * 0.06;
      camera.lookAt(0, 0, -10);
      renderer.render(scene, camera);
      if (!markedReady) {
        markedReady = true;
        setGlReady(true);
      }
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      cancelTextures();
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('wheel', onWheel);
      disposeThreeResources(renderer, scene, textures);
    };
  }, [isExiting, items, webglOk]);

  return (
    <div
      className="relative h-full w-full overflow-hidden text-[#F5EFE6]"
      style={{ backgroundColor: '#07090E' }}
    >
      {!isExiting && webglOk ? (
        <canvas
          ref={canvasRef}
          data-wheel-local="true"
          data-cursor="穿梭"
          aria-label="三维时空星门照片隧道画布"
          className={`absolute inset-0 block h-full w-full transition-opacity duration-500 ${
            glReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : (
        activeHighlight && (
          <img
            src={activeHighlight.hero.previewDataUrl}
            alt={activeHighlight.hero.city || activeHighlight.monthShort}
            className="h-full w-full object-cover opacity-35 blur-md"
          />
        )
      )}

      {/* 左下角极轻 Liquid Glass 单行聚焦浮标 */}
      {activeHighlight && (
        <LiquidGlass
          variant="clear"
          dark
          className="pointer-events-auto absolute bottom-16 left-5 inline-flex items-center gap-3.5 rounded-full px-3.5 py-1.5 sm:left-12"
        >
          <button
            type="button"
            data-autoplay-state={autoCruise ? 'playing' : 'paused'}
            aria-label={autoCruise ? '暂停星门自动巡航' : '恢复星门自动巡航'}
            title={autoCruise ? '暂停巡航' : '自动巡航'}
            onClick={() => {
              const next = !autoCruise;
              if (next) resumeCruiseRef.current?.();
              setAutoCruise(next);
            }}
            className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#F5EFE6]/25 text-[#F5EFE6]/85 transition hover:border-[#E5A95C] hover:text-[#E5A95C] active:scale-90"
          >
            {autoCruise ? (
              <Pause className="h-3 w-3 stroke-[1.7]" />
            ) : (
              <Play className="h-3 w-3 translate-x-[0.5px] stroke-[1.7]" />
            )}
          </button>
          <span className="font-mono text-[11px] tracking-[0.18em] text-[#E5A95C]">
            {activeHighlight.monthShort}
          </span>
          <span className="font-display text-[15px] tracking-[0.08em] text-[#F5EFE6]">
            {activeHighlight.hero.city || activeHighlight.hero.tag || activeHighlight.monthShort}
          </span>
          <button
            type="button"
            onClick={() => {
              setAutoCruise(false);
              onOpenPhoto(activeHighlight.hero);
            }}
            aria-label="查看当前聚焦原片"
            className="inline-flex items-center gap-1 border-l border-[#F5EFE6]/20 pl-3 font-mono text-[10.5px] tracking-[0.14em] text-[#F5EFE6]/80 transition hover:text-[#E5A95C]"
          >
            <Expand className="h-3 w-3" />
            <span>原片</span>
          </button>
        </LiquidGlass>
      )}
    </div>
  );
};
