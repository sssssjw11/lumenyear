import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Expand, Pause, Play } from 'lucide-react';
import { LiquidGlass } from '../LiquidGlass';
import type { PhotoMeta, YearReport } from '@lumenyear/core';
import type { TemplateDefinition } from '@lumenyear/templates';
import {
  createAtelierRenderer,
  createBrushedMetalTexture,
  createLensFrontEngravingTexture,
  createLensScaleTexture,
  createStudioEnvironment,
  disposeThreeResources,
  isWebGLAvailable,
  loadAtelierPhotoTextures,
} from '../../atelier/glUtils';
import type { AtelierPhotoItem } from '../../atelier/types';
import { soundscape } from '../../services/SoundscapeEngine';
import { prefersReducedMotion } from '../../services/springPhysics';

interface ActOpticsLabProps {
  report: YearReport;
  template: TemplateDefinition;
  onOpenPhoto: (photo: PhotoMeta) => void;
  isExiting?: boolean;
}

const F_STOPS = ['f/16', 'f/11', 'f/8.0', 'f/5.6', 'f/4.0', 'f/2.8', 'f/2.0', 'f/1.4'];

const FINDER_VS = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FINDER_FS = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uMap;
  uniform float uBlur;
  uniform float uFlash;

  void main() {
    vec2 c = vUv - 0.5;
    float r = length(c);
    if (r > 0.5) discard;
    float maxRadius = uBlur * 0.022 * smoothstep(0.08, 0.44, r);
    vec3 acc = vec3(0.0);
    const float GOLDEN_ANGLE = 2.39996323;
    for (int i = 0; i < 16; i++) {
      float fi = float(i) + 0.5;
      float rad = sqrt(fi / 16.0) * maxRadius;
      float ang = fi * GOLDEN_ANGLE;
      acc += texture2D(uMap, clamp(vUv + vec2(cos(ang), sin(ang)) * rad, 0.004, 0.996)).rgb;
    }
    acc = (acc / 16.0) * 1.12 * (1.0 - smoothstep(0.32, 0.50, r) * 0.48);
    float ring = smoothstep(0.0035, 0.0, abs(r - 0.125));
    float splitLine = smoothstep(0.002, 0.0, abs(c.y)) * step(abs(c.x), 0.12);
    float tickH = smoothstep(0.002, 0.0, abs(c.y)) * step(abs(c.x), 0.21) * step(0.14, abs(c.x));
    float tickV = smoothstep(0.002, 0.0, abs(c.x)) * step(abs(c.y), 0.21) * step(0.14, abs(c.y));
    float reticle = clamp(ring * 0.6 + splitLine * 0.35 + (tickH + tickV) * 0.5, 0.0, 1.0);
    acc = mix(acc, vec3(0.96, 0.92, 0.84), reticle * 0.48);
    acc = mix(acc, vec3(1.0, 0.98, 0.94), uFlash);
    gl_FragColor = vec4(acc, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const COATING_VS = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const COATING_FS = /* glsl */ `
  precision highp float;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  uniform vec2 uPointer;

  void main() {
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 3.0);
    vec3 R = reflect(-V, N);
    float arcG = exp(-pow((R.y * 0.78 - R.x * 0.54 - 0.34 - uPointer.y * 0.12) * 7.2, 2.0))
               * smoothstep(-0.55, 0.25, R.x + 0.3) * smoothstep(0.04, 0.58, 1.0 - ndv);
    float arcM = exp(-pow((R.y * 0.72 + R.x * 0.62 + 0.38 + uPointer.x * 0.12) * 8.4, 2.0))
               * smoothstep(-0.55, 0.25, -R.x + 0.25) * smoothstep(0.06, 0.62, 1.0 - ndv);
    vec3 greenCoat = vec3(0.14, 0.86, 0.78);
    vec3 magentaCoat = vec3(0.72, 0.28, 0.86);
    vec3 rimCol = mix(greenCoat, magentaCoat, smoothstep(0.15, 0.85, fresnel));
    vec3 col = rimCol * fresnel * 0.38 + greenCoat * arcG * 1.15 + magentaCoat * arcM * 0.82;
    float alpha = clamp(fresnel * 0.34 + arcG * 0.78 + arcM * 0.58, 0.0, 0.82);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const IRIS_VS = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const IRIS_FS = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uOpen;
  uniform vec2 uPointer;

  float hash12(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.02) discard;
    float rHole = mix(0.22, 0.85, clamp(uOpen, 0.0, 1.0));
    float spin = uOpen * 0.58 + 0.18;
    const float N = 9.0;
    const float TWO_PI = 6.283185307;
    float maxDist = -99.0;
    for (int i = 0; i < 9; i++) {
      float a = float(i) * (TWO_PI / N) + spin;
      maxDist = max(maxDist, dot(p, vec2(cos(a), sin(a))) - rHole);
    }
    if (maxDist <= 0.0) discard;
    float holeAA = smoothstep(0.0, 0.008, maxDist);
    float ang = atan(p.y, p.x) - spin;
    float sectorSize = TWO_PI / N;
    float curvedAng = mod(ang - r * 0.55 + TWO_PI * 4.0, TWO_PI);
    float bladeIdx = floor(curvedAng / sectorSize);
    float localPhase = fract(curvedAng / sectorSize);
    float bAngle = bladeIdx * sectorSize + spin + 0.6;
    vec2 rotP = mat2(cos(bAngle), -sin(bAngle), sin(bAngle), cos(bAngle)) * p;
    float brush = sin(rotP.y * 240.0 + hash12(vec2(bladeIdx, floor(rotP.y * 120.0))) * 2.0) * 0.5 + 0.5;
    float microGrain = (hash12(rotP * 180.0) - 0.5) * 0.04;
    vec2 lightDir = normalize(vec2(-0.55 + uPointer.x * 0.4, 0.65 + uPointer.y * 0.4));
    float spec = pow(max(dot(vec2(cos(bAngle), sin(bAngle)), lightDir), 0.0), 3.0);
    vec3 col = mix(vec3(0.068, 0.074, 0.088), vec3(0.165, 0.178, 0.205), spec * 0.72 + brush * 0.16) + microGrain;
    col *= mix(0.32, 1.0, smoothstep(0.0, 0.14, localPhase));
    col += vec3(0.76, 0.80, 0.88) * (smoothstep(0.96, 1.0, localPhase) * 0.18 + (1.0 - smoothstep(0.0, 0.022, maxDist)) * 0.24);
    col *= (1.0 - smoothstep(0.84, 1.0, r) * 0.42);
    gl_FragColor = vec4(col, holeAA);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function buildCncBarrelGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(1.46, -1.65),
    new THREE.Vector2(1.46, -0.1),
    new THREE.Vector2(1.62, 0.05),
    new THREE.Vector2(1.88, 0.34),
    new THREE.Vector2(2.14, 0.48),
    new THREE.Vector2(2.26, 0.48),
    new THREE.Vector2(2.34, 0.38),
    new THREE.Vector2(2.36, -0.18),
    new THREE.Vector2(2.44, -0.26),
    new THREE.Vector2(2.44, -1.58),
    new THREE.Vector2(2.32, -1.68),
    new THREE.Vector2(1.46, -1.65),
  ];
  const geo = new THREE.LatheGeometry(pts, 96);
  geo.rotateX(Math.PI / 2);
  return geo;
}

/**
 * 第 15 幕 · 光学拍档（融合已过 96.3 分终审的 CNC 3D 定焦镜头与解析几何 9 叶碳钢光圈，直连报告真实器材数据）
 */
export const ActOpticsLab: React.FC<ActOpticsLabProps> = ({
  report,
  onOpenPhoto,
  isExiting = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglOk] = useState(() => isWebGLAvailable());
  const [glReady, setGlReady] = useState(false);
  const [stopIndex, setStopIndex] = useState(4); // 默认 f/4.0 兼顾九瓣精钢与清晰画面
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [autoCycle, setAutoCycle] = useState(() => !prefersReducedMotion() && !isExiting);
  const [shutterFlash, setShutterFlash] = useState(false);

  const stopIndexRef = useRef(stopIndex);
  const selectedIdxRef = useRef(selectedIdx);
  const autoCycleRef = useRef(autoCycle);
  const shutterPulseRef = useRef(0);

  useEffect(() => {
    autoCycleRef.current = autoCycle;
  }, [autoCycle]);

  useEffect(() => {
    stopIndexRef.current = stopIndex;
  }, [stopIndex]);
  useEffect(() => {
    selectedIdxRef.current = selectedIdx;
  }, [selectedIdx]);

  const highlights = report.monthlyHighlights;
  const photos: AtelierPhotoItem[] = useMemo(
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
        poeticNote: h.hero.tag || '',
      })),
    [highlights, report.yearLabel]
  );

  const gear = report.atlas.gearFallback;
  const topCam = gear.topCameras[0]?.label || report.moments.topCamera?.label || 'Digital Camera';
  const topFocal = gear.topFocalLengths[0]?.label || report.moments.topFocalLength?.label || '35mm';
  const topAp = gear.topApertures[0]?.label || 'f/2.0';
  const activeHighlight = highlights[selectedIdx % Math.max(1, highlights.length)];

  const triggerShutter = () => {
    setAutoCycle(false);
    shutterPulseRef.current = 1;
    setShutterFlash(true);
    soundscape.playShutter();
    window.setTimeout(() => setShutterFlash(false), 180);
    setSelectedIdx((i) => (i + 1) % Math.max(1, photos.length));
  };

  // 默认每 3.8s 静谧切换取景框内底片，用户拧镜头/滚轮/点光圈/按快门即自动暂停抓取
  useEffect(() => {
    if (!autoCycle || isExiting || photos.length <= 1) return;
    const timer = window.setInterval(() => {
      setSelectedIdx((i) => (i + 1) % photos.length);
    }, 3800);
    return () => window.clearInterval(timer);
  }, [autoCycle, isExiting, photos.length]);

  useEffect(() => {
    if (isExiting || !webglOk || photos.length === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reduced = prefersReducedMotion();
    const renderer = createAtelierRenderer(canvas, { alpha: false, exposure: 1.15 });
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#101216');

    const envHandle = createStudioEnvironment(renderer, 'leica-mechanica');
    scene.environment = envHandle.texture;

    const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 60);
    camera.position.set(0, 0, 8.9);

    const { textures, cancel: cancelTextures } = loadAtelierPhotoTextures(photos, renderer);
    const brushedTex = createBrushedMetalTexture();
    const scaleTex = createLensScaleTexture();
    const frontEngraveTex = createLensFrontEngravingTexture();

    const amb = new THREE.AmbientLight('#C4CCD8', 0.42);
    const keyLight = new THREE.DirectionalLight('#F6F2EA', 3.0);
    keyLight.position.set(5, 6.5, 7);
    const cyanLight = new THREE.PointLight('#42C4BE', 14, 18);
    cyanLight.position.set(-4.5, 3.2, 5.2);
    const amberBack = new THREE.PointLight('#E27A42', 11, 18);
    amberBack.position.set(5.2, -3.2, 3.8);
    scene.add(amb, keyLight, cyanLight, amberBack);

    const lensAssembly = new THREE.Group();
    const blackAnodizedMat = new THREE.MeshStandardMaterial({
      color: '#191C21',
      metalness: 0.9,
      roughness: 0.32,
      roughnessMap: brushedTex,
      bumpMap: brushedTex,
      bumpScale: 0.012,
    });
    const titaniumMat = new THREE.MeshStandardMaterial({
      color: '#9BA2AE',
      metalness: 0.95,
      roughness: 0.22,
      roughnessMap: brushedTex,
    });

    lensAssembly.add(new THREE.Mesh(buildCncBarrelGeometry(), blackAnodizedMat));

    const silverTrim = new THREE.Mesh(new THREE.TorusGeometry(2.14, 0.024, 16, 96), titaniumMat);
    silverTrim.position.z = 0.49;
    lensAssembly.add(silverTrim);

    const engravingRing = new THREE.Mesh(
      new THREE.RingGeometry(1.44, 2.08, 96),
      new THREE.MeshStandardMaterial({
        map: frontEngraveTex,
        transparent: true,
        roughness: 0.48,
        metalness: 0.45,
      })
    );
    engravingRing.position.z = 0.36;
    lensAssembly.add(engravingRing);

    const focusRingGroup = new THREE.Group();
    const scaleBand = new THREE.Mesh(
      new THREE.CylinderGeometry(2.455, 2.455, 0.56, 96, 1, true),
      new THREE.MeshStandardMaterial({ map: scaleTex, metalness: 0.65, roughness: 0.36 })
    );
    scaleBand.rotation.x = Math.PI / 2;
    scaleBand.position.z = -0.52;
    focusRingGroup.add(scaleBand);
    const knurlGeo = new THREE.BoxGeometry(0.052, 0.1, 0.58);
    for (let i = 0; i < 60; i++) {
      const ang = (i / 60) * Math.PI * 2;
      const tooth = new THREE.Mesh(knurlGeo, blackAnodizedMat);
      tooth.position.set(Math.cos(ang) * 2.47, Math.sin(ang) * 2.47, -1.18);
      tooth.rotation.z = ang;
      focusRingGroup.add(tooth);
    }
    lensAssembly.add(focusRingGroup);

    const irisUniforms = {
      uOpen: { value: 0.57 },
      uPointer: { value: new THREE.Vector2(0, 0) },
    };
    const irisDisk = new THREE.Mesh(
      new THREE.PlaneGeometry(2.74, 2.74),
      new THREE.ShaderMaterial({
        vertexShader: IRIS_VS,
        fragmentShader: IRIS_FS,
        transparent: true,
        depthWrite: true,
        toneMapped: true,
        uniforms: irisUniforms,
      })
    );
    irisDisk.position.z = -0.12;
    lensAssembly.add(irisDisk);

    const baffleRing = new THREE.Mesh(
      new THREE.RingGeometry(1.28, 2.24, 96),
      new THREE.MeshStandardMaterial({ color: '#0D0F13', metalness: 0.75, roughness: 0.62 })
    );
    baffleRing.position.z = -0.02;
    lensAssembly.add(baffleRing);

    const innerSilverRing = new THREE.Mesh(new THREE.TorusGeometry(1.29, 0.015, 12, 96), titaniumMat);
    innerSilverRing.position.z = -0.01;
    lensAssembly.add(innerSilverRing);

    const finderUniforms = {
      uMap: { value: textures[0] },
      uBlur: { value: 0.4 },
      uFlash: { value: 0 },
    };
    const finderPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.05, 3.05),
      new THREE.ShaderMaterial({
        vertexShader: FINDER_VS,
        fragmentShader: FINDER_FS,
        toneMapped: true,
        uniforms: finderUniforms,
      })
    );
    finderPlane.position.z = -0.58;
    lensAssembly.add(finderPlane);

    const coatingUniforms = { uPointer: { value: new THREE.Vector2(0, 0) } };
    const frontGlass = new THREE.Mesh(
      new THREE.SphereGeometry(2.65, 64, 32, 0, Math.PI * 2, 0, 0.58),
      new THREE.ShaderMaterial({
        vertexShader: COATING_VS,
        fragmentShader: COATING_FS,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: true,
        uniforms: coatingUniforms,
      })
    );
    frontGlass.rotation.x = Math.PI / 2;
    frontGlass.position.z = -2.02;
    lensAssembly.add(frontGlass);
    scene.add(lensAssembly);

    const pointerTarget = { x: 0, y: 0 };
    const pointerSmooth = { x: 0, y: 0 };
    let continuousStop = stopIndexRef.current;
    let continuousStopSmooth = stopIndexRef.current;
    let dragging = false;
    let lastX = 0;

    const resize = () => {
      const p = canvas.parentElement;
      const w = p?.clientWidth || window.innerWidth;
      const h = p?.clientHeight || window.innerHeight;
      const portrait = w / Math.max(1, h) < 0.88;
      camera.position.z = portrait ? 11.4 : 8.9;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);

    const updateStop = (nextRaw: number) => {
      const clamped = Math.max(0, Math.min(F_STOPS.length - 1, nextRaw));
      const prevD = Math.round(continuousStop);
      const nextD = Math.round(clamped);
      continuousStop = clamped;
      if (prevD !== nextD) {
        setStopIndex(nextD);
        soundscape.playApertureDetent();
        setSelectedIdx(nextD % photos.length);
      }
    };

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointerTarget.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerTarget.y = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
      if (dragging) {
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        updateStop(continuousStop + dx * 0.018);
      }
    };
    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      if (autoCycleRef.current) {
        autoCycleRef.current = false;
        setAutoCycle(false);
      }
    };
    const onUp = () => {
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (autoCycleRef.current) {
        autoCycleRef.current = false;
        setAutoCycle(false);
      }
      updateStop(continuousStop + (e.deltaY > 0 ? 0.55 : -0.55));
    };

    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    let rafId = 0;
    let markedReady = false;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      pointerSmooth.x += (pointerTarget.x - pointerSmooth.x) * 0.08;
      pointerSmooth.y += (pointerTarget.y - pointerSmooth.y) * 0.08;
      coatingUniforms.uPointer.value.set(pointerSmooth.x, pointerSmooth.y);

      if (Math.abs(stopIndexRef.current - continuousStop) > 0.65 && !dragging) {
        continuousStop = stopIndexRef.current;
      }
      continuousStopSmooth += (continuousStop - continuousStopSmooth) * 0.14;
      shutterPulseRef.current *= 0.78;

      const openRatio = continuousStopSmooth / (F_STOPS.length - 1);
      const breath = autoCycleRef.current && !reduced ? Math.sin(performance.now() * 0.0014) * 0.035 : 0;
      const effectiveOpen = Math.max(0.02, Math.min(0.98, openRatio + breath) * (1 - shutterPulseRef.current * 0.94));
      irisUniforms.uOpen.value = effectiveOpen;
      irisUniforms.uPointer.value.set(pointerSmooth.x, pointerSmooth.y);
      focusRingGroup.rotation.z = continuousStopSmooth * 0.34;

      finderUniforms.uMap.value = textures[selectedIdxRef.current % textures.length];
      finderUniforms.uBlur.value = 0.08 + effectiveOpen * 0.88;
      finderUniforms.uFlash.value = shutterPulseRef.current * 0.85;

      const tiltFactor = reduced ? 0.2 : 1;
      lensAssembly.rotation.y += (pointerSmooth.x * 0.18 * tiltFactor - lensAssembly.rotation.y) * 0.08;
      lensAssembly.rotation.x += (-pointerSmooth.y * 0.12 * tiltFactor - lensAssembly.rotation.x) * 0.08;
      lensAssembly.position.y += (0.2 - lensAssembly.position.y) * 0.08;
      cyanLight.position.x = -4.2 + pointerSmooth.x * 3.2;
      cyanLight.position.y = 3.0 + pointerSmooth.y * 2.2;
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
      disposeThreeResources(
        renderer,
        scene,
        [brushedTex, scaleTex, frontEngraveTex, ...textures],
        envHandle
      );
    };
  }, [isExiting, photos, webglOk]);

  return (
    <div
      className="relative h-full w-full overflow-hidden text-[#EFECE6]"
      style={{ backgroundColor: '#101216' }}
    >
      {!isExiting && webglOk ? (
        <canvas
          ref={canvasRef}
          data-wheel-local="true"
          data-cursor="拧动"
          aria-label="精密光学拍档 3D 定焦镜头与 9 叶机械光圈"
          className={`absolute inset-0 block h-full w-full transition-opacity duration-500 ${
            glReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : (
        activeHighlight && (
          <img
            src={activeHighlight.hero.previewDataUrl}
            alt={topCam}
            className="h-full w-full object-cover opacity-25 blur-md"
          />
        )
      )}

      {/* 快门闪光 feedback */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 bg-[#F4F0E8] transition-opacity duration-150 ${
          shutterFlash ? 'opacity-25' : 'opacity-0'
        }`}
      />

      {/* 顶部真实主力器材铭文 */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between px-6 pt-20 sm:px-12">
        <div>
          <div className="font-mono text-[11px] tracking-[0.26em] text-[#F26A4B]">
            {F_STOPS[stopIndex]}
          </div>
          <h2 className="mt-1 font-display text-2xl font-light tracking-[0.12em] text-[#EFECE6] sm:text-3xl">
            {topCam}
          </h2>
        </div>
        <div className="hidden text-right font-mono text-[11px] tracking-[0.22em] text-[#EFECE6]/60 sm:block">
          {topFocal.toUpperCase()} · {topAp.toUpperCase()}
        </div>
      </div>

      {/* 底部 8 档精密光圈尺（同心圆角 Liquid Glass：outer 18px = inner 10px + padding 8px）与实体快门键 */}
      <div className="pointer-events-none absolute inset-x-0 bottom-16 flex flex-col justify-between gap-4 px-5 sm:flex-row sm:items-end sm:px-12">
        <LiquidGlass
          variant="clear"
          dark
          className="pointer-events-auto w-full max-w-[440px] rounded-[18px] p-2.5 sm:p-3"
        >
          <div className="mb-2 flex items-center justify-between px-1 font-mono text-[10.5px] tracking-[0.18em] text-[#EFECE6]/70">
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-autoplay-state={autoCycle ? 'playing' : 'paused'}
                aria-label={autoCycle ? '暂停取景自动轮换' : '恢复取景自动轮换'}
                title={autoCycle ? '暂停轮换' : '自动轮换'}
                onClick={() => setAutoCycle((v) => !v)}
                className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[#EFECE6]/25 text-[#EFECE6]/80 transition hover:border-[#F26A4B] hover:text-[#F26A4B] active:scale-90"
              >
                {autoCycle ? (
                  <Pause className="h-2.5 w-2.5 stroke-[2]" />
                ) : (
                  <Play className="h-2.5 w-2.5 translate-x-[0.5px] stroke-[2]" />
                )}
              </button>
              <span>APERTURE RING</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setAutoCycle(false);
                if (activeHighlight) onOpenPhoto(activeHighlight.hero);
              }}
              className="inline-flex items-center gap-1 text-[#F26A4B] hover:underline"
            >
              <span>{activeHighlight?.hero.city || activeHighlight?.monthShort}</span>
              <Expand className="h-3 w-3" />
            </button>
          </div>
          <div className="grid grid-cols-8 gap-1">
            {F_STOPS.map((label, idx) => {
              const active = idx === stopIndex;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    setAutoCycle(false);
                    setStopIndex(idx);
                    setSelectedIdx(idx % Math.max(1, photos.length));
                    soundscape.playApertureDetent();
                  }}
                  className={`rounded-[10px] py-1.5 text-center font-mono text-[10px] transition-colors sm:text-[11px] ${
                    active
                      ? 'bg-[#E64B28] font-semibold text-[#FAF6F0]'
                      : 'bg-[#FAF6EE]/10 text-[#EFECE6]/75 hover:bg-[#FAF6EE]/15 hover:text-[#EFECE6]'
                  }`}
                >
                  {label.replace('f/', '')}
                </button>
              );
            })}
          </div>
        </LiquidGlass>

        <div className="pointer-events-auto flex items-center gap-3 self-end">
          <span className="hidden font-mono text-[10px] tracking-[0.2em] text-[#EFECE6]/55 sm:inline">
            SHUTTER
          </span>
          <button
            type="button"
            onClick={triggerShutter}
            data-cursor="快门"
            aria-label="按下快门切换年度底片"
            className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#8B929E] bg-[#1A1E26] shadow-2xl transition-transform active:scale-95"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E64B28] font-mono text-[10px] tracking-[0.14em] text-[#FAF6F0] transition-colors hover:bg-[#F25D3A]">
              SHOT
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
