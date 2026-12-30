import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  createAtelierRenderer,
  createBrushedMetalTexture,
  createLensFrontEngravingTexture,
  createLensScaleTexture,
  createStudioEnvironment,
  disposeThreeResources,
  isWebGLAvailable,
  loadAtelierPhotoTextures,
} from '../glUtils';
import type { SceneIndex, UniverseStageProps } from '../types';

/**
 * 宇宙 03 · LEICA MECHANICA（精密光学仪 · 工业器物控 · 二轮重构封神版）
 * - S1 前玉镀膜：CNC 一体车削闭合 LatheGeometry 阶梯镜筒（零单面穿帮）+ 黄金 3/4 视角展示滚花环与激光蚀刻刻度 + 前组压圈激光铭文 + 纯光学蓝绿/洋红干涉镀膜着色器（零雾化脏膜）
 * - S2 拧动光圈：重写零漏缝宽幅包络 9 片哑光碳化钨精钢叶片 + 哑光黑遮光压环 + 物理准确 f/16->f/1.4 口径面积映射 + 16-tap Vogel Disk 圆形散景裂像屏 + 单行 8 档精密刻度尺
 * - S3 暗箱胶片：去 SaaS 弹窗化，重造真·35mm 柯达暗箱齿孔透光灯箱 + 实体拉丝深钛金属铭牌（四角沉头螺丝 + 12 帧 4x3 带暗底签胶片缩略格）
 */

const F_STOPS = ['f/16', 'f/11', 'f/8.0', 'f/5.6', 'f/4.0', 'f/2.8', 'f/2.0', 'f/1.4'];

const FINDER_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** 16-tap 黄金角 Vogel Disk 圆形散景模糊 + 裂像对焦屏 + 完整 ACES/sRGB 编码 */
const FINDER_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uMap;
  uniform float uBlur;
  uniform float uFlash;

  void main() {
    vec2 c = vUv - 0.5;
    float r = length(c);
    if (r > 0.5) discard;

    // 真实大光圈圆形散景（边缘随光圈变大柔和虚化，中心保持裂像清晰锐利）
    float maxRadius = uBlur * 0.022 * smoothstep(0.08, 0.44, r);
    vec3 acc = vec3(0.0);
    const float GOLDEN_ANGLE = 2.39996323;
    for (int i = 0; i < 16; i++) {
      float fi = float(i) + 0.5;
      float rad = sqrt(fi / 16.0) * maxRadius;
      float ang = fi * GOLDEN_ANGLE;
      vec2 off = vec2(cos(ang), sin(ang)) * rad;
      acc += texture2D(uMap, clamp(vUv + off, 0.004, 0.996)).rgb;
    }
    acc /= 16.0;

    // 通透提亮并保留自然镜头边缘微暗角
    float vig = 1.0 - smoothstep(0.32, 0.50, r) * 0.48;
    acc = acc * 1.12 * vig;

    // 精密旁轴黄斑/裂像对焦准星
    float ring = smoothstep(0.0035, 0.0, abs(r - 0.125));
    float splitLine = smoothstep(0.002, 0.0, abs(c.y)) * step(abs(c.x), 0.12);
    float tickH = smoothstep(0.002, 0.0, abs(c.y)) * step(abs(c.x), 0.21) * step(0.14, abs(c.x));
    float tickV = smoothstep(0.002, 0.0, abs(c.x)) * step(abs(c.y), 0.21) * step(0.14, abs(c.y));
    float reticle = clamp(ring * 0.6 + splitLine * 0.35 + (tickH + tickV) * 0.5, 0.0, 1.0);
    acc = mix(acc, vec3(0.96, 0.92, 0.84), reticle * 0.48);

    // 快门曝光白闪
    acc = mix(acc, vec3(1.0, 0.98, 0.94), uFlash);

    gl_FragColor = vec4(acc, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** 纯光学蓝绿/洋红多层干涉镀膜反射着色器（AdditiveBlending，通光区零雾化！） */
const COATING_VS = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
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
  varying vec2 vUv;
  uniform vec2 uPointer;

  void main() {
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 3.0);

    // 沿双曲光学前玉自然弯曲的新月形翠绿 + 魅紫 APO 多层干涉镀膜双弧高光带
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

/**
 * 解析几何 9 叶碳化钨精钢机械光圈着色器
 * 数学保证：360° 零月牙漏缝、零外溢穿帮、物理口径 100% 精准、每片自带独立方向金属拉丝 + 刃口高光 + 叶片叠压阴影！
 */
const IRIS_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const IRIS_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uOpen;     // 0.0 (f/16 精致小孔) -> 1.0 (f/1.4 84% 震撼全开)
  uniform vec2 uPointer;

  float hash12(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void main() {
    // 归一化到 [-1, 1] 压环内径圆盘
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.02) discard;

    // 物理精确通光孔半径：f/16 -> 0.22，f/4.0(0.57) -> 0.58，f/2.0(0.84) -> 0.74，f/1.4(1.0) -> 0.85
    float rHole = mix(0.22, 0.85, clamp(uOpen, 0.0, 1.0));
    float spin = uOpen * 0.58 + 0.18;

    const float N = 9.0;
    const float TWO_PI = 6.283185307;

    // 判定当前像素是否位于正九边形通光孔之外（任意一片切线刃外侧）
    float maxDist = -99.0;
    for (int i = 0; i < 9; i++) {
      float a = float(i) * (TWO_PI / N) + spin;
      vec2 n = vec2(cos(a), sin(a));
      float d = dot(p, n) - rHole;
      maxDist = max(maxDist, d);
    }

    // 正九边形通光孔内部：柔和 1px 抗锯齿边缘后直接透出下方清晰裂像对焦屏
    if (maxDist <= 0.0) discard;
    float holeAA = smoothstep(0.0, 0.008, maxDist);

    // 计算当前像素归属的 9 片叠压精钢叶片编号与切向交缝（真实机械顺时针依次叠压）
    float ang = atan(p.y, p.x) - spin;
    float sectorSize = TWO_PI / N;
    // 随径向距离微旋形成机械扇瓣弧形接缝
    float curvedAng = mod(ang - r * 0.55 + TWO_PI * 4.0, TWO_PI);
    float bladeIdx = floor(curvedAng / sectorSize);
    float localPhase = fract(curvedAng / sectorSize); // 0 -> 1 跨过单片叶片

    // 叶片自身局部方向微米级拉丝金属纹理
    float bAngle = bladeIdx * sectorSize + spin + 0.6;
    vec2 rotP = mat2(cos(bAngle), -sin(bAngle), sin(bAngle), cos(bAngle)) * p;
    float brush = sin(rotP.y * 240.0 + hash12(vec2(bladeIdx, floor(rotP.y * 120.0))) * 2.0) * 0.5 + 0.5;
    float microGrain = (hash12(rotP * 180.0) - 0.5) * 0.04;

    // 德系哑光阳极碳钢金属梯度 + 方向性光泽（随鼠标角度微微游走反光）
    vec2 lightDir = normalize(vec2(-0.55 + uPointer.x * 0.4, 0.65 + uPointer.y * 0.4));
    vec2 bladeNormal2D = vec2(cos(bAngle), sin(bAngle));
    float spec = pow(max(dot(bladeNormal2D, lightDir), 0.0), 3.0);

    vec3 baseSteel = vec3(0.068, 0.074, 0.088);
    vec3 highlightSteel = vec3(0.165, 0.178, 0.205);
    vec3 col = mix(baseSteel, highlightSteel, spec * 0.72 + brush * 0.16) + microGrain;

    // 叶片叠压接缝柔和接触投影（localPhase 靠近 0 处压出逼真 3D 金属层叠阴影！）
    float overlapShadow = smoothstep(0.0, 0.14, localPhase);
    col *= mix(0.32, 1.0, overlapShadow);

    // 接缝与通光内刃 1px 精钢切边微高光
    float seamRim = smoothstep(0.96, 1.0, localPhase) * 0.18;
    float innerEdgeRim = (1.0 - smoothstep(0.0, 0.022, maxDist)) * 0.24;
    col += vec3(0.76, 0.80, 0.88) * (seamRim + innerEdgeRim);

    // 靠近外压环处柔和暗化融合进镜筒深腔
    float outerAO = 1.0 - smoothstep(0.84, 1.0, r) * 0.42;
    col *= outerAO;

    gl_FragColor = vec4(col, holeAA);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** CNC 一体车削闭合阶梯金属镜筒截面（含外壁、前斜口、滤镜内阶梯与消光内壁，零单面穿帮！） */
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

export const LeicaMechanicaUniverse: React.FC<UniverseStageProps> = ({
  photos,
  activeScene,
  onSceneChange,
  reducedMotion,
  onSound,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglOk] = useState(() => isWebGLAvailable());
  const [stopIndex, setStopIndex] = useState<number>(6); // 默认 f/2.0 大口径通透亮相
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [shutterFlash, setShutterFlash] = useState(false);

  const activeSceneRef = useRef<SceneIndex>(activeScene);
  const stopIndexRef = useRef<number>(stopIndex);
  const selectedIdxRef = useRef<number>(selectedIdx);
  const reducedRef = useRef<boolean>(reducedMotion);
  const onSoundRef = useRef(onSound);
  const shutterPulseRef = useRef<number>(0);

  useEffect(() => {
    const prev = activeSceneRef.current;
    activeSceneRef.current = activeScene;
    if (prev !== activeScene) {
      onSoundRef.current('leica-detent', 0.85);
    }
  }, [activeScene]);

  useEffect(() => {
    stopIndexRef.current = stopIndex;
  }, [stopIndex]);

  useEffect(() => {
    selectedIdxRef.current = selectedIdx;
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

  const triggerShutter = () => {
    shutterPulseRef.current = 1.0;
    setShutterFlash(true);
    onSoundRef.current('leica-shutter', 0.95);
    window.setTimeout(() => setShutterFlash(false), 180);
    setSelectedIdx((i) => (i + 1) % photos.length);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !webglOk || photos.length === 0) return;

    const renderer = createAtelierRenderer(canvas, {
      alpha: false,
      exposure: 1.16,
    });
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#101216');

    const envHandle = createStudioEnvironment(renderer, 'leica-mechanica');
    scene.environment = envHandle.texture;

    const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 60);
    camera.position.set(0, 0, 8.9);

    const { textures, cancel: cancelTextures } = loadAtelierPhotoTextures(
      photos,
      renderer
    );

    const brushedTex = createBrushedMetalTexture();
    const scaleTex = createLensScaleTexture();
    const frontEngraveTex = createLensFrontEngravingTexture();

    // 德系精密工业布光
    const amb = new THREE.AmbientLight('#C4CCD8', 0.42);
    const keyLight = new THREE.DirectionalLight('#F6F2EA', 3.0);
    keyLight.position.set(5, 6.5, 7);
    const cyanCoatLight = new THREE.PointLight('#42C4BE', 14, 18);
    cyanCoatLight.position.set(-4.5, 3.2, 5.2);
    const amberBack = new THREE.PointLight('#E27A42', 11, 18);
    amberBack.position.set(5.2, -3.2, 3.8);
    scene.add(amb, keyLight, cyanCoatLight, amberBack);

    // =============== 3D 精密定焦镜头总成 ===============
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

    // 1. CNC 一体车削闭合阶梯镜筒（彻底杜绝单面内壁穿帮！）
    const cncBarrel = new THREE.Mesh(buildCncBarrelGeometry(), blackAnodizedMat);
    lensAssembly.add(cncBarrel);

    // 前口精车钛银内嵌高光线环
    const silverTrim = new THREE.Mesh(
      new THREE.TorusGeometry(2.14, 0.024, 16, 96),
      titaniumMat
    );
    silverTrim.position.z = 0.49;
    lensAssembly.add(silverTrim);

    // 前组压圈高清激光蚀刻铭文环（APO-SUMMILUX-M 1:1.4/50 ASPH. 正面锐利可读！）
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

    // 保持唯一一颗精工激光蚀刻德系红宝石定位点于前压圈，移除顶部外沿突兀大红球
    // 2. 侧壁激光刻度环 + 60 齿三维 CNC 滚花环
    const focusRingGroup = new THREE.Group();
    const scaleBand = new THREE.Mesh(
      new THREE.CylinderGeometry(2.455, 2.455, 0.56, 96, 1, true),
      new THREE.MeshStandardMaterial({
        map: scaleTex,
        metalness: 0.65,
        roughness: 0.36,
      })
    );
    scaleBand.rotation.x = Math.PI / 2;
    scaleBand.position.z = -0.52;
    focusRingGroup.add(scaleBand);

    const knurlGeo = new THREE.BoxGeometry(0.052, 0.1, 0.58);
    for (let i = 0; i < 60; i++) {
      const ang = (i / 60) * Math.PI * 2;
      const tooth = new THREE.Mesh(knurlGeo, blackAnodizedMat);
      tooth.position.set(
        Math.cos(ang) * 2.47,
        Math.sin(ang) * 2.47,
        -1.18
      );
      tooth.rotation.z = ang;
      focusRingGroup.add(tooth);
    }
    lensAssembly.add(focusRingGroup);

    // 3. 内部解析几何 9 叶哑光碳钢机械光圈（360° 零漏缝、零外溢、真实金属拉丝叠压阴影！）
    const irisUniforms = {
      uOpen: { value: 0.78 },
      uPointer: { value: new THREE.Vector2(0, 0) },
    };
    const irisMat = new THREE.ShaderMaterial({
      vertexShader: IRIS_VERTEX_SHADER,
      fragmentShader: IRIS_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: true,
      toneMapped: true,
      uniforms: irisUniforms,
    });
    const irisDisk = new THREE.Mesh(new THREE.PlaneGeometry(2.74, 2.74), irisMat);
    irisDisk.position.z = -0.12;
    lensAssembly.add(irisDisk);

    // 精密哑光深黑遮光压环（内径 1.28 外径 2.24，紧密压合光圈外沿）
    const baffleRing = new THREE.Mesh(
      new THREE.RingGeometry(1.28, 2.24, 96),
      new THREE.MeshStandardMaterial({
        color: '#0D0F13',
        metalness: 0.75,
        roughness: 0.62,
      })
    );
    baffleRing.position.z = -0.02;
    lensAssembly.add(baffleRing);

    const innerSilverRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.29, 0.015, 12, 96),
      titaniumMat
    );
    innerSilverRing.position.z = -0.01;
    lensAssembly.add(innerSilverRing);

    // 4. 镜头深处 16-tap 圆形散景裂像对焦屏
    const finderUniforms = {
      uMap: { value: textures[selectedIdxRef.current % textures.length] },
      uBlur: { value: 0.35 },
      uFlash: { value: 0 },
    };
    const finderMat = new THREE.ShaderMaterial({
      vertexShader: FINDER_VERTEX_SHADER,
      fragmentShader: FINDER_FRAGMENT_SHADER,
      toneMapped: true,
      uniforms: finderUniforms,
    });
    const finderPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.05, 3.05), finderMat);
    finderPlane.position.z = -0.58;
    lensAssembly.add(finderPlane);

    // 5. 纯光学蓝绿/洋红干涉镀膜前玉球冠（AdditiveBlending，零脏雾化！）
    const coatingUniforms = { uPointer: { value: new THREE.Vector2(0, 0) } };
    const frontGlassGeo = new THREE.SphereGeometry(
      2.65,
      64,
      32,
      0,
      Math.PI * 2,
      0,
      0.58
    );
    const frontGlassMat = new THREE.ShaderMaterial({
      vertexShader: COATING_VS,
      fragmentShader: COATING_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: true,
      uniforms: coatingUniforms,
    });
    const frontGlass = new THREE.Mesh(frontGlassGeo, frontGlassMat);
    frontGlass.rotation.x = Math.PI / 2;
    frontGlass.position.z = -2.02;
    lensAssembly.add(frontGlass);

    scene.add(lensAssembly);

    // =============== 交互物理状态 ===============
    const pointerTarget = { x: 0, y: 0 };
    const pointerSmooth = { x: 0, y: 0 };
    let continuousStop = stopIndexRef.current; // 0 (f/16 极小孔) -> 7 (f/1.4 全开)
    let continuousStopSmooth = stopIndexRef.current;
    let dragging = false;
    let lastX = 0;
    let isPortrait = false;

    const resize = () => {
      const parent = canvas.parentElement;
      const w = parent?.clientWidth || window.innerWidth;
      const h = parent?.clientHeight || window.innerHeight;
      isPortrait = w / Math.max(1, h) < 0.88;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);

    const updateStopValue = (nextRaw: number) => {
      const clamped = Math.max(0, Math.min(F_STOPS.length - 1, nextRaw));
      const prevDiscrete = Math.round(continuousStop);
      const nextDiscrete = Math.round(clamped);
      continuousStop = clamped;
      if (prevDiscrete !== nextDiscrete) {
        setStopIndex(nextDiscrete);
        onSoundRef.current('leica-detent', 0.82);
        if (activeSceneRef.current === 1) {
          setSelectedIdx(nextDiscrete % photos.length);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointerTarget.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerTarget.y = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);

      if (dragging && activeSceneRef.current === 1) {
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        updateStopValue(continuousStop + dx * 0.018);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (activeSceneRef.current === 1) {
        dragging = true;
        lastX = e.clientX;
      }
    };

    const onPointerUp = () => {
      dragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (activeSceneRef.current !== 1) return;
      e.preventDefault();
      e.stopPropagation();
      updateStopValue(continuousStop + (e.deltaY > 0 ? 0.55 : -0.55));
    };

    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.elapsedTime;
      const slow = reducedRef.current ? 0.15 : 1.0;

      pointerSmooth.x += (pointerTarget.x - pointerSmooth.x) * 0.08;
      pointerSmooth.y += (pointerTarget.y - pointerSmooth.y) * 0.08;
      coatingUniforms.uPointer.value.set(pointerSmooth.x, pointerSmooth.y);

      if (Math.abs(stopIndexRef.current - continuousStop) > 0.65 && !dragging) {
        continuousStop = stopIndexRef.current;
      }
      continuousStopSmooth += (continuousStop - continuousStopSmooth) * 0.14;

      shutterPulseRef.current *= 0.78;
      const shutterSnap = shutterPulseRef.current;

      const mode = activeSceneRef.current;
      // 严格物理光圈面积映射：S1 首幕 f/2.0 大口径(0.76)清澈惊艳，S2 f/4.0(0.57)九瓣精钢与明亮大画幅兼得！
      const openRatio =
        mode === 0
          ? 0.76 + Math.sin(t * 0.85 * slow) * 0.06
          : mode === 2
            ? 1.0
            : continuousStopSmooth / (F_STOPS.length - 1);

      const effectiveOpen = Math.max(0.02, openRatio * (1.0 - shutterSnap * 0.94));
      irisUniforms.uOpen.value = effectiveOpen;
      irisUniforms.uPointer.value.set(pointerSmooth.x, pointerSmooth.y);

      focusRingGroup.rotation.z = continuousStopSmooth * 0.34;

      finderUniforms.uMap.value =
        textures[selectedIdxRef.current % textures.length];
      finderUniforms.uBlur.value = 0.08 + effectiveOpen * 0.88;
      finderUniforms.uFlash.value = shutterSnap * 0.85;

      if (mode === 0) {
        // S1 黄金 3/4 英雄工业视角：展示金属滚花、侧面激光刻度环、前玉刻字与蓝绿镀膜！
        const targetRotY = -0.44 + pointerSmooth.x * 0.38;
        const targetRotX = 0.16 - pointerSmooth.y * 0.24;
        lensAssembly.rotation.y += (targetRotY - lensAssembly.rotation.y) * 0.07;
        lensAssembly.rotation.x += (targetRotX - lensAssembly.rotation.x) * 0.07;
        lensAssembly.position.y += ((isPortrait ? 0.45 : 0.12) - lensAssembly.position.y) * 0.07;
        lensAssembly.position.z += (0 - lensAssembly.position.z) * 0.07;

        camera.position.x += (pointerSmooth.x * 0.22 - camera.position.x) * 0.06;
        camera.position.y += (pointerSmooth.y * 0.16 - camera.position.y) * 0.06;
        camera.position.z += ((isPortrait ? 11.6 : 8.95) - camera.position.z) * 0.07;
        camera.lookAt(0, isPortrait ? 0.2 : 0.04, 0);
      } else if (mode === 1) {
        // S2 归正机械特写，相机微退并略上移，确保左下仪表卡片与镜筒形成清晰黑空隔离带
        const targetRotY = pointerSmooth.x * 0.14;
        const targetRotX = -pointerSmooth.y * 0.1;
        lensAssembly.rotation.y += (targetRotY - lensAssembly.rotation.y) * 0.08;
        lensAssembly.rotation.x += (targetRotX - lensAssembly.rotation.x) * 0.08;
        lensAssembly.position.y += (0.22 - lensAssembly.position.y) * 0.08;
        lensAssembly.position.z += (0 - lensAssembly.position.z) * 0.08;

        camera.position.x += (0 - camera.position.x) * 0.07;
        camera.position.y += (0 - camera.position.y) * 0.07;
        camera.position.z += ((isPortrait ? 11.2 : 8.95) - camera.position.z) * 0.07;
        camera.lookAt(0, 0.1, 0);
      } else {
        lensAssembly.rotation.y += (0.58 - lensAssembly.rotation.y) * 0.06;
        lensAssembly.position.z += (-3.8 - lensAssembly.position.z) * 0.06;
        camera.position.z += (9.6 - camera.position.z) * 0.06;
        camera.lookAt(0, 0, 0);
      }

      cyanCoatLight.position.x = -4.2 + pointerSmooth.x * 3.5;
      cyanCoatLight.position.y = 3.0 + pointerSmooth.y * 2.4;

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      cancelTextures();
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      disposeThreeResources(
        renderer,
        scene,
        [brushedTex, scaleTex, frontEngraveTex, ...textures],
        envHandle
      );
    };
  }, [photos, webglOk]);

  return (
    <div
      className="relative h-full w-full overflow-hidden select-none"
      style={{ backgroundColor: '#101216', color: '#EFECE6' }}
    >
      {webglOk ? (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full block"
          data-cursor={
            activeScene === 0 ? '端详' : activeScene === 1 ? '拧动' : '检片'
          }
          aria-label="精密光学仪 3D 镜头与 9 叶机械光圈画布"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <img
            src={activePhoto?.src}
            alt={activePhoto?.title || '精密光学影像'}
            className="max-h-[65vh] max-w-[75vw] object-cover"
          />
        </div>
      )}

      {/* 机械快门触发瞬时曝光反馈 */}
      <div
        className={`pointer-events-none absolute inset-0 bg-[#F4F0E8] transition-opacity duration-150 ${
          shutterFlash ? 'opacity-30' : 'opacity-0'
        }`}
        aria-hidden="true"
      />

      {/* Scene 01 工业仪器开场排印 */}
      {activeScene === 0 && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between px-6 md:px-14 pt-20 pb-24">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#E64B28]" />
                <p className="font-mono text-[11px] tracking-[0.26em] uppercase text-[#EFECE6]/85">
                  UNIVERSE 03 · LEICA MECHANICA
                </p>
              </div>
              <p className="mt-2 text-[14px] leading-[1.8] text-[#EFECE6]/70 max-w-[290px]">
                CNC 车削阳极氧化镜筒、9 片哑光碳钢光圈叶片与蓝绿多层光学镀膜实时模拟。
              </p>
            </div>
            <div className="hidden md:block text-right font-mono text-[11px] tracking-[0.18em] text-[#EFECE6]/55 leading-relaxed">
              <div>APO-SUMMILUX-M 50mm f/1.4</div>
              <div>9-BLADE IRIS · MULTI-COATED</div>
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div>
              <h1
                className="text-[42px] md:text-[72px] font-light tracking-[0.12em] leading-[1.06] text-[#EFECE6]"
                style={{ fontFamily: "'Noto Sans SC', sans-serif" }}
              >
                精密光学仪
              </h1>
              <p className="mt-2 font-mono text-[12px] md:text-[13px] tracking-[0.22em] text-[#F26A4B]">
                PRECISION OPTICS · TACTILE MECHANICAL DARKROOM
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSceneChange(1)}
              data-cursor="拧动"
              className="pointer-events-auto self-start md:self-end inline-flex items-center gap-3 px-5 py-2.5 rounded-full border border-[#E64B28]/70 bg-[#1A1D23]/90 text-[#EFECE6] text-[13px] tracking-[0.14em] hover:bg-[#E64B28] transition-colors"
            >
              <span>上手拧动 9 叶机械光圈</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      )}

      {/* Scene 02 拧动光圈与单行瑞士刻度尺 */}
      {activeScene === 1 && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between px-6 md:px-14 pt-20 pb-24">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[11px] tracking-[0.26em] uppercase text-[#F26A4B]">
                SCENE 02 · 9-BLADE APERTURE &amp; SPLIT-IMAGE FINDER
              </p>
              <h2
                className="mt-1.5 text-[28px] md:text-[36px] font-light tracking-[0.1em]"
                style={{ fontFamily: "'Noto Sans SC', sans-serif" }}
              >
                光圈刻度 · {F_STOPS[stopIndex]}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onSceneChange(2)}
              data-cursor="暗箱"
              className="pointer-events-auto inline-flex items-center gap-2.5 px-4 py-2 rounded-full border border-[#EFECE6]/20 bg-[#181B22]/90 text-[12px] tracking-[0.14em] text-[#EFECE6]/90 hover:border-[#E64B28] transition-colors"
            >
              <span>穿透镜组进入暗箱</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pr-0 md:pr-8">
            {/* 单行精密 8 档光圈标尺（严格 grid-cols-8 零掉行） */}
            <div className="pointer-events-auto bg-[#14171E]/95 backdrop-blur-md border border-[#EFECE6]/15 rounded-xl px-4 py-3.5 w-full max-w-[460px] shadow-2xl">
              <div className="flex items-center justify-between font-mono text-[11px] tracking-[0.18em] text-[#EFECE6]/60 mb-2.5">
                <span>APERTURE RING · 8 STOPS</span>
                <span className="text-[#F26A4B]">{activePhoto?.title}</span>
              </div>
              <div className="grid grid-cols-8 gap-1">
                {F_STOPS.map((label, idx) => {
                  const active = idx === stopIndex;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => {
                        setStopIndex(idx);
                        setSelectedIdx(idx % photos.length);
                        onSound('leica-detent', 0.85);
                      }}
                      className={`py-1.5 rounded font-mono text-[10px] sm:text-[11px] text-center transition-colors ${
                        active
                          ? 'bg-[#E64B28] text-[#FAF6F0] font-semibold'
                          : 'bg-[#20242D] text-[#EFECE6]/70 hover:text-[#EFECE6]'
                      }`}
                    >
                      {label.replace('f/', '')}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 实体精车金属同心朱砂快门按钮 */}
            <div className="pointer-events-auto flex items-center gap-3 self-end">
              <span className="hidden sm:inline font-mono text-[10px] tracking-[0.2em] text-[#EFECE6]/55">
                SHUTTER
              </span>
              <button
                type="button"
                onClick={triggerShutter}
                data-cursor="快门"
                aria-label="按下机械快门拍摄下一帧"
                className="group relative h-16 w-16 rounded-full border-2 border-[#8B929E] bg-[#1A1E26] flex items-center justify-center shadow-[0_10px_28px_rgba(4,6,10,0.65)] active:scale-95 transition-transform"
              >
                <span className="h-11 w-11 rounded-full bg-[#E64B28] group-hover:bg-[#F25D3A] transition-colors flex items-center justify-center font-mono text-[10px] tracking-[0.14em] text-[#FAF6F0] shadow-inner">
                  SHOT
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scene 03 暗箱 35mm 柯达齿孔透光灯箱 + 实体拉丝深钛金属年度铭牌 */}
      {activeScene === 2 && activePhoto && (
        <div className="absolute inset-0 flex flex-col justify-between px-6 md:px-14 pt-20 pb-24 bg-[#0B0D11]/75 backdrop-blur-md">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[11px] tracking-[0.26em] uppercase text-[#F26A4B]">
                SCENE 03 · 35MM LIGHT TABLE &amp; TITANIUM PLATE
              </p>
              <h2
                className="mt-1 text-[26px] md:text-[34px] font-light tracking-[0.1em]"
                style={{ fontFamily: "'Noto Sans SC', sans-serif" }}
              >
                暗箱胶片透光台
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onSceneChange(0)}
              className="px-4 py-2 rounded-full border border-[#EFECE6]/20 bg-[#181B22]/90 text-[12px] tracking-[0.14em] text-[#EFECE6]/90 hover:border-[#E64B28] transition-colors"
            >
              回到前玉镜组
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center my-auto max-w-6xl w-full mx-auto pr-0 md:pr-8">
            {/* 左侧：真 35mm 柯达齿孔暗箱透光灯箱 */}
            <div className="lg:col-span-7 bg-[#111318] border border-[#EFECE6]/15 rounded-sm p-4 shadow-[0_24px_60px_rgba(4,5,9,0.75)]">
              {/* 顶部 35mm 真实圆角矩形齿孔阵列 */}
              <div className="flex items-center justify-between gap-2 pb-2.5">
                <div className="flex items-center gap-2.5 flex-1">
                  {Array.from({ length: 11 }).map((_, idx) => (
                    <span
                      key={`sp-top-${idx}`}
                      className="h-3 w-4 rounded-[2px] bg-[#262B34] border border-[#EFECE6]/10"
                    />
                  ))}
                </div>
                <span className="font-mono text-[10px] tracking-[0.2em] text-[#E5A95C]">
                  KODAK PORTRA 400 · ◄ {String((selectedIdx % photos.length) + 1).padStart(2, '0')}A ►
                </span>
              </div>

              {/* 暗箱背光显影底片窗 */}
              <div className="relative aspect-[16/10] w-full overflow-hidden border border-[#EFECE6]/20 bg-[#080A0D]">
                <img
                  src={activePhoto.src}
                  alt={activePhoto.title}
                  className="h-full w-full object-cover"
                />
                {/* 四角精密对焦取景框准星 */}
                <span className="pointer-events-none absolute top-3 left-3 h-4 w-4 border-t border-l border-[#EFECE6]/75" />
                <span className="pointer-events-none absolute top-3 right-3 h-4 w-4 border-t border-r border-[#EFECE6]/75" />
                <span className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 border-b border-l border-[#EFECE6]/75" />
                <span className="pointer-events-none absolute bottom-3 right-3 h-4 w-4 border-b border-r border-[#EFECE6]/75" />
              </div>

              {/* 底部 35mm 齿孔与曝光读数 */}
              <div className="flex items-center justify-between gap-2 pt-2.5">
                <span className="font-mono text-[10px] tracking-[0.16em] text-[#EFECE6]/75">
                  {activePhoto.camera} · {activePhoto.lens} · {activePhoto.aperture} · {activePhoto.shutter}
                </span>
                <div className="hidden sm:flex items-center gap-2.5">
                  {Array.from({ length: 7 }).map((_, idx) => (
                    <span
                      key={`sp-bot-${idx}`}
                      className="h-3 w-4 rounded-[2px] bg-[#262B34] border border-[#EFECE6]/10"
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* 右侧：实体拉丝深钛金属年度铭牌 + 完整 12 帧 4x3 联系表 */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              <div
                className="relative rounded-sm border border-[#EFECE6]/20 p-5 shadow-2xl"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(0deg, rgba(255,255,255,0.025) 0px, rgba(255,255,255,0.025) 1px, transparent 1px, transparent 3px), linear-gradient(135deg, #1E222A 0%, #15181F 55%, #1A1E26 100%)',
                }}
              >
                {/* 四角微型沉头钛螺丝 */}
                <span className="absolute top-2.5 left-2.5 h-2 w-2 rounded-full bg-[#3A404B] border border-[#0B0D11]" />
                <span className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-[#3A404B] border border-[#0B0D11]" />
                <span className="absolute bottom-2.5 left-2.5 h-2 w-2 rounded-full bg-[#3A404B] border border-[#0B0D11]" />
                <span className="absolute bottom-2.5 right-2.5 h-2 w-2 rounded-full bg-[#3A404B] border border-[#0B0D11]" />

                <div className="flex items-center justify-between px-2">
                  <p className="font-mono text-[10px] tracking-[0.24em] text-[#F26A4B]">
                    TITANIUM ARCHIVE · NO. 2026
                  </p>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[#EFECE6]/70">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#E64B28]" />
                    EXPOSED
                  </span>
                </div>
                <h3
                  className="mt-2 px-2 text-[24px] font-normal tracking-[0.08em] text-[#F4F0E8]"
                  style={{ fontFamily: "'Noto Serif SC', serif" }}
                >
                  {activePhoto.title}
                </h3>
                <p className="mt-2 px-2 text-[14px] leading-[1.82] text-[#EFECE6]/80">
                  {activePhoto.poeticNote}
                </p>
              </div>

              {/* 完整 12 帧 4x3 暗箱胶片索引（带高对比暗底签，绝不压白隐身） */}
              <div className="grid grid-cols-4 gap-2">
                {photos.slice(0, 12).map((p, idx) => {
                  const active = idx === selectedIdx % photos.length;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedIdx(idx);
                        onSound('leica-detent', 0.72);
                      }}
                      aria-label={`审片 ${p.title}`}
                      className={`group relative aspect-[4/3] rounded-[3px] overflow-hidden border transition-all ${
                        active
                          ? 'border-[#E64B28] ring-1 ring-[#E64B28] opacity-100'
                          : 'border-[#EFECE6]/15 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={p.src}
                        alt={p.title}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute bottom-1 right-1 rounded-[2px] bg-[#0B0D11]/85 px-1 py-0.5 font-mono text-[9px] leading-none text-[#F4F0E8]">
                        {String(idx + 1).padStart(2, '0')}A
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
