import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  createAtelierRenderer,
  createStudioEnvironment,
  disposeThreeResources,
  isWebGLAvailable,
  loadAtelierPhotoTextures,
} from '../glUtils';
import type { SceneIndex, UniverseStageProps } from '../types';

/**
 * 宇宙 01 · PRISM NOIR（棱镜暗房 · 数字艺术奇观 · 二轮重构封神版）
 * - S1 棱镜初醒：左上体积白光束直击中央斜倾高透光学长三棱晶柱（真 physical transmission + dispersion + 细金晶芯），向右折射出宽幅物理连续色散光谱光幕与 1,400 颗景深 Bokeh 星云
 * - S2 时空长廊：相机 FOV 56° 锥形螺旋星门隧道 + 10 道光学导环 + 远近渐隐防糊脸 + 完整 sRGB/ACES 色调映射
 * - S3 晶体封神：45° 倒角 ExtrudeGeometry 厚光学水晶碑，锁定正面 3/4 黄金摆动角居中偏左（绝不转成侧面纸片），配黑曜石底影、向上体积聚光与完整 12 帧 6x2 缩略矩阵
 */

/** 体积入射白光束着色器 */
const INCIDENT_BEAM_VS = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const INCIDENT_BEAM_FS = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;

  void main() {
    float yDist = abs(vUv.y - 0.5) * 2.0;
    float core = exp(-yDist * yDist * 72.0);
    float halo = exp(-yDist * yDist * 6.5) * 0.36;
    float xFade = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
    float shimmer = 0.94 + 0.06 * sin(vUv.x * 16.0 - uTime * 2.4);
    vec3 col = mix(vec3(0.95, 0.86, 0.68), vec3(1.0, 0.98, 0.94), core);
    float alpha = (core * 0.88 + halo) * xFade * shimmer;
    gl_FragColor = vec4(col * alpha * 1.18, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** 高纯度分离四色物理光谱扇面着色器（严防 ACES 高亮洗白，呈现震撼光学牛顿分光奇观） */
const DISPERSION_FAN_FS = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec2 uPointer;

  void main() {
    float spread = mix(0.08, 0.52, pow(vUv.x, 0.78));
    float dy = (vUv.y - 0.5) / max(0.02, spread) + uPointer.y * 0.1;
    if (abs(dy) > 1.18) discard;

    // 4 道色彩极饱满的高定物理折射光谱带（深朱砂红 -> 炽琥珀金 -> 翡翠极青 -> 深海钴蓝）
    float s1 = exp(-pow((dy + 0.62) * 3.8, 2.0));
    float s2 = exp(-pow((dy + 0.20) * 3.8, 2.0));
    float s3 = exp(-pow((dy - 0.22) * 3.8, 2.0));
    float s4 = exp(-pow((dy - 0.64) * 3.8, 2.0));

    float rays = 0.88 + 0.12 * sin((dy * 14.0 + vUv.x * 5.0) - uTime * 0.9);
    vec3 col = vec3(1.00, 0.22, 0.14) * s1 * 1.15
             + vec3(1.00, 0.72, 0.14) * s2 * 1.05
             + vec3(0.08, 0.92, 0.68) * s3 * 1.05
             + vec3(0.12, 0.52, 1.00) * s4 * 1.18;

    float lenFade = smoothstep(0.0, 0.05, vUv.x) * pow(1.0 - vUv.x, 0.45);
    float alpha = clamp((s1 + s2 + s3 + s4) * lenFade * rays * 0.92, 0.0, 0.96);
    gl_FragColor = vec4(col * lenFade * rays * 1.25, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const BOKEH_VERTEX_SHADER = /* glsl */ `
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
    float angle = uTime * 0.11 + aPhase;
    float swirl = 0.18 * sin(angle) + uPointer.x * 0.28;
    float cs = cos(swirl * 0.35);
    float sn = sin(swirl * 0.35);
    p.xy = mat2(cs, -sn, sn, cs) * p.xy;
    p.z += sin(uTime * 0.55 + aPhase * 2.0) * 0.42;
    p.z = mod(p.z + 20.0 + uWarp * 9.0, 34.0) - 20.0;

    vec2 ptrWorld = uPointer * vec2(5.2, 3.2);
    vec2 toPtr = ptrWorld - p.xy;
    float dist = length(toPtr) + 0.85;
    p.xy += normalize(toPtr) * (0.36 / (dist * dist));

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float depthFade = smoothstep(-26.0, -3.2, mvPos.z) * (1.0 - smoothstep(-2.4, -0.6, mvPos.z));
    vAlpha = depthFade * (0.48 + 0.44 * sin(uTime * 1.2 + aPhase * 6.0));
    gl_PointSize = aScale * uPixelRatio * (22.0 / max(1.8, -mvPos.z));
  }
`;

const BOKEH_FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    float core = smoothstep(0.5, 0.08, d);
    float ring = smoothstep(0.49, 0.37, d) * smoothstep(0.24, 0.38, d) * 0.55;
    float alpha = (core * 0.82 + ring) * vAlpha;
    gl_FragColor = vec4(vColor, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const CARD_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying float vVel;
  uniform float uVelocity;
  uniform float uFocus;

  void main() {
    vUv = uv;
    vVel = uVelocity;
    vec3 pos = position;
    float curve = sin(uv.x * 3.1415926) * clamp(uVelocity * 0.16, -0.35, 0.35) * (1.0 - uFocus);
    pos.z += curve;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const CARD_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  varying float vVel;
  uniform sampler2D uMap;
  uniform float uFocus;
  uniform float uDim;
  uniform float uAlpha;

  void main() {
    // 仅在高速滑动瞬间呈现轻微光学色散，静止时 100% 锐利纯净
    float chroma = clamp(abs(vVel) * 0.0045, 0.0, 0.008) * (1.0 - uFocus);
    vec2 uvR = clamp(vUv + vec2(chroma, 0.0), 0.002, 0.998);
    vec2 uvB = clamp(vUv - vec2(chroma, 0.0), 0.002, 0.998);
    vec3 col = vec3(
      texture2D(uMap, uvR).r,
      texture2D(uMap, vUv).g,
      texture2D(uMap, uvB).b
    );

    // 提亮暗部胶片层次，消除发脏发死
    col = col * mix(1.12, 1.24, uFocus) + vec3(0.015);

    vec2 edge = min(vUv, 1.0 - vUv);
    float border = 1.0 - smoothstep(0.005, 0.011, min(edge.x, edge.y));
    vec3 borderCol = mix(vec3(0.88, 0.72, 0.48), vec3(0.98, 0.88, 0.72), uFocus);
    col = mix(col, borderCol, border * (0.48 + uFocus * 0.42));

    float brightness = mix(1.0, 0.46, uDim);
    gl_FragColor = vec4(col * brightness, uAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** 构造带真实 45° 斜面倒角的厚重光学水晶碑几何体 */
function buildBeveledCrystalSlabGeometry(
  w: number,
  h: number,
  depth: number
): THREE.ExtrudeGeometry {
  const hw = w / 2;
  const hh = h / 2;
  const r = 0.08;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.085,
    bevelSize: 0.075,
    bevelSegments: 4,
    curveSegments: 12,
  });
  geo.center();
  return geo;
}

export const PrismNoirUniverse: React.FC<UniverseStageProps> = ({
  photos,
  activeScene,
  onSceneChange,
  reducedMotion,
  onSound,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglOk] = useState(() => isWebGLAvailable());
  const [selectedIdx, setSelectedIdx] = useState<number>(1);
  const [flashBurst, setFlashBurst] = useState(false);

  const activeSceneRef = useRef<SceneIndex>(activeScene);
  const selectedIdxRef = useRef<number>(selectedIdx);
  const reducedRef = useRef<boolean>(reducedMotion);
  const onSoundRef = useRef(onSound);
  const resetRelicRef = useRef<boolean>(false);

  useEffect(() => {
    const prev = activeSceneRef.current;
    activeSceneRef.current = activeScene;
    if (prev !== activeScene) {
      if (activeScene === 2) {
        resetRelicRef.current = true;
        setFlashBurst(true);
        onSoundRef.current('prism-shimmer', 0.9);
        const t = window.setTimeout(() => setFlashBurst(false), 520);
        return () => window.clearTimeout(t);
      }
      onSoundRef.current('prism-whoosh', 0.65);
    }
  }, [activeScene]);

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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !webglOk || photos.length === 0) return;

    const renderer = createAtelierRenderer(canvas, {
      alpha: false,
      exposure: 1.18,
    });
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#07090E');
    scene.fog = new THREE.FogExp2('#07090E', 0.032);

    const envHandle = createStudioEnvironment(renderer, 'prism-noir');
    scene.environment = envHandle.texture;

    const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 80);
    camera.position.set(0, 0, 7.8);

    const { textures, cancel: cancelTextures } = loadAtelierPhotoTextures(
      photos,
      renderer
    );

    const amb = new THREE.AmbientLight('#D6D8E4', 0.45);
    const keyLight = new THREE.DirectionalLight('#FFE4B8', 2.8);
    keyLight.position.set(-5, 6, 6);
    const cyanRim = new THREE.DirectionalLight('#64D6C8', 2.1);
    cyanRim.position.set(6, -2, 4);
    const warmPoint = new THREE.PointLight('#E8A458', 12, 18);
    warmPoint.position.set(2.5, 2.2, 4.2);
    scene.add(amb, keyLight, cyanRim, warmPoint);

    // =============== 1. Bokeh 浮游星云粒子（12% 前景大光斑景深层次） ===============
    const particleCount = 1400;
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
      const r = 1.6 + Math.pow(Math.random(), 0.72) * 11.2;
      const theta = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.sin(theta) * r * 0.7;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 32;
      scales[i] =
        Math.random() < 0.12
          ? 7.2 + Math.random() * 6.5
          : 1.8 + Math.random() * 3.8;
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
      vertexShader: BOKEH_VERTEX_SHADER,
      fragmentShader: BOKEH_FRAGMENT_SHADER,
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
    const bokehPoints = new THREE.Points(bokehGeo, bokehMat);
    scene.add(bokehPoints);

    // =============== 2. Scene 01：体积白光束 + 宽幅物理色散光谱幕 + 高透三棱晶柱 ===============
    const heroGroup = new THREE.Group();
    heroGroup.position.y = 0.18;

    // 左上斜射入棱镜中心的体积白光束
    const incidentUniforms = { uTime: { value: 0 } };
    const incidentBeam = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 1.35),
      new THREE.ShaderMaterial({
        vertexShader: INCIDENT_BEAM_VS,
        fragmentShader: INCIDENT_BEAM_FS,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: true,
        uniforms: incidentUniforms,
      })
    );
    incidentBeam.position.set(-3.35, 1.25, -0.35);
    incidentBeam.rotation.z = -0.36;
    heroGroup.add(incidentBeam);

    // 棱镜右侧折射出的宽扇形物理色散连续光谱幕
    const fanUniforms = {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
    };
    const dispersionFan = new THREE.Mesh(
      new THREE.PlaneGeometry(8.8, 5.2),
      new THREE.ShaderMaterial({
        vertexShader: INCIDENT_BEAM_VS,
        fragmentShader: DISPERSION_FAN_FS,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: true,
        uniforms: fanUniforms,
      })
    );
    dispersionFan.position.set(4.15, -0.45, -0.4);
    dispersionFan.rotation.z = -0.14;
    heroGroup.add(dispersionFan);

    // 中央主体：深邃黑曜石透光光学菱晶（消除平薄荷绿塑料面，靠锐利折射与高光塑形！）
    const prismPivot = new THREE.Group();
    prismPivot.rotation.z = -0.18;

    const prismGeo = new THREE.OctahedronGeometry(1.72, 0);
    const prismPhysMat = new THREE.MeshPhysicalMaterial({
      color: '#F6F4EF',
      metalness: 0.0,
      roughness: 0.01,
      transmission: 0.98,
      transparent: false,
      thickness: 2.0,
      ior: 1.66,
      attenuationColor: new THREE.Color('#0E121B'),
      attenuationDistance: 4.5,
      clearcoat: 1.0,
      clearcoatRoughness: 0.012,
      iridescence: 0.18,
      iridescenceIOR: 1.38,
      envMapIntensity: 1.2,
    });
    (prismPhysMat as unknown as { dispersion?: number }).dispersion = 0.95;

    const outerPrism = new THREE.Mesh(prismGeo, prismPhysMat);
    outerPrism.scale.set(0.92, 1.36, 0.92);
    prismPivot.add(outerPrism);

    // 精刻细香槟金光学晶棱线
    const prismEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.OctahedronGeometry(1.74, 0)),
      new THREE.LineBasicMaterial({
        color: '#E8B872',
        transparent: true,
        opacity: 0.72,
      })
    );
    prismEdges.scale.copy(outerPrism.scale);
    prismPivot.add(prismEdges);

    // 内部微悬不透明香槟金精密晶芯八面体（绝无黑洞，成为透射折射锚点）
    const goldenCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.46, 0),
      new THREE.MeshStandardMaterial({
        color: '#E8B872',
        metalness: 0.96,
        roughness: 0.14,
        emissive: new THREE.Color('#4A2C0E'),
        emissiveIntensity: 0.75,
      })
    );
    prismPivot.add(goldenCore);
    heroGroup.add(prismPivot);

    // 棱镜后方 6 枚环形景深悬浮亮丽底片（作为物理透射的真实背景图像源）
    const ringPhotosGroup = new THREE.Group();
    const ringCount = 6;
    for (let i = 0; i < ringCount; i++) {
      const a = (i / ringCount) * Math.PI * 2 + 0.4;
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(2.45, 1.65),
        new THREE.MeshBasicMaterial({
          map: textures[(i * 2) % textures.length],
          transparent: true,
          opacity: 0.56,
        })
      );
      m.position.set(
        Math.cos(a) * 4.5,
        Math.sin(a) * 2.1,
        -4.2 - Math.abs(Math.cos(a)) * 1.4
      );
      m.rotation.y = -Math.cos(a) * 0.28;
      ringPhotosGroup.add(m);
    }
    heroGroup.add(ringPhotosGroup);
    scene.add(heroGroup);

    // =============== 3. Scene 02：锥形 3D 螺旋星门隧道 + 10 道光学导环 ===============
    const tunnelGroup = new THREE.Group();
    const cardMeshes: THREE.Mesh[] = [];
    const cardUniformsList: {
      uMap: { value: THREE.Texture };
      uVelocity: { value: number };
      uFocus: { value: number };
      uDim: { value: number };
      uAlpha: { value: number };
    }[] = [];

    const totalCards = photos.length;
    for (let i = 0; i < totalCards; i++) {
      const u = {
        uMap: { value: textures[i] },
        uVelocity: { value: 0 },
        uFocus: { value: 0 },
        uDim: { value: 0 },
        uAlpha: { value: 1 },
      };
      cardUniformsList.push(u);
      const cardMat = new THREE.ShaderMaterial({
        vertexShader: CARD_VERTEX_SHADER,
        fragmentShader: CARD_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        transparent: true,
        toneMapped: true,
        uniforms: u,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.65, 1.82, 16, 4), cardMat);
      mesh.userData = { photoIndex: i };
      tunnelGroup.add(mesh);
      cardMeshes.push(mesh);
    }

    // 10 道沿 Z 轴排列的极细香槟金光学导环，强力拉出向中央消失点的纵深张力
    const guideRings: THREE.Mesh[] = [];
    const guideRingMat = new THREE.MeshBasicMaterial({
      color: '#E5A95C',
      transparent: true,
      opacity: 0.16,
    });
    for (let r = 0; r < 10; r++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(4.15, 0.012, 8, 96),
        guideRingMat
      );
      ring.position.z = -r * 2.8;
      tunnelGroup.add(ring);
      guideRings.push(ring);
    }

    // 消失点中央柔和发光星门棱镜核
    const vanishCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.62, 0),
      new THREE.MeshBasicMaterial({
        color: '#F2C67E',
        wireframe: true,
        transparent: true,
        opacity: 0.55,
      })
    );
    vanishCore.position.set(0, 0, -24);
    tunnelGroup.add(vanishCore);

    tunnelGroup.visible = false;
    scene.add(tunnelGroup);

    // =============== 4. Scene 03：圣殿倒角厚水晶碑 + 黑曜石底影 + 聚光环 ===============
    const relicRoot = new THREE.Group();
    const relicGroup = new THREE.Group();

    // 不透明锐利双面摄影底片（供外层透明水晶真物理折射！）
    const relicPhotoMat = new THREE.MeshBasicMaterial({
      map: textures[selectedIdxRef.current % textures.length],
    });
    const relicFront = new THREE.Mesh(
      new THREE.PlaneGeometry(3.45, 2.38),
      relicPhotoMat
    );
    relicFront.position.z = 0.018;
    const relicBack = new THREE.Mesh(
      new THREE.PlaneGeometry(3.45, 2.38),
      relicPhotoMat
    );
    relicBack.rotation.y = Math.PI;
    relicBack.position.z = -0.018;
    relicGroup.add(relicFront, relicBack);

    // 45° 宽厚倒角高铅施华洛世奇水晶外壳（低正面灰雾反射，保留丝绒黑位与钻切高光棱边！）
    const crystalSlab = new THREE.Mesh(
      buildBeveledCrystalSlabGeometry(3.86, 2.78, 0.68),
      new THREE.MeshPhysicalMaterial({
        color: '#FAF8F5',
        metalness: 0.0,
        roughness: 0.014,
        transmission: 0.98,
        transparent: false,
        thickness: 0.92,
        ior: 1.56,
        clearcoat: 0.9,
        clearcoatRoughness: 0.02,
        iridescence: 0.16,
        envMapIntensity: 1.25,
        specularIntensity: 0.72,
      })
    );
    relicGroup.add(crystalSlab);

    // 水晶切面香槟金微刻高光棱线（增强厚重光学晶体立体厚度辨识度）
    const slabEdgeOutline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(3.96, 2.88, 0.78)),
      new THREE.LineBasicMaterial({
        color: '#E5A95C',
        transparent: true,
        opacity: 0.28,
      })
    );
    relicGroup.add(slabEdgeOutline);

    // 圣殿上方柔和向下垂直聚光锥（凸显神圣封神仪式感）
    const spotConeMat = new THREE.ShaderMaterial({
      vertexShader: INCIDENT_BEAM_VS,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec2 vUv;
        void main() {
          float dx = abs(vUv.x - 0.5) * 2.0;
          float coneW = mix(0.22, 0.95, 1.0 - vUv.y);
          float beam = exp(-pow(dx / max(0.05, coneW), 2.0) * 3.2);
          float vFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          vec3 col = vec3(0.95, 0.80, 0.54);
          float alpha = beam * vFade * 0.16;
          gl_FragColor = vec4(col * alpha * 1.4, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: true,
    });
    const spotCone = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 6.2), spotConeMat);
    spotCone.position.set(0, 1.4, -0.55);
    relicRoot.add(spotCone);

    // 精密拉丝金双轨金属光环基座
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#E5A95C',
      metalness: 0.95,
      roughness: 0.18,
    });
    const baseRingOuter = new THREE.Mesh(
      new THREE.TorusGeometry(2.18, 0.022, 16, 96),
      ringMat
    );
    baseRingOuter.rotation.x = Math.PI / 2;
    baseRingOuter.position.y = -1.78;
    const baseRingInner = new THREE.Mesh(
      new THREE.TorusGeometry(1.76, 0.012, 12, 84),
      ringMat
    );
    baseRingInner.rotation.x = Math.PI / 2;
    baseRingInner.position.y = -1.82;

    // 黑曜石地面柔光焦散投影面
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 256;
    glowCanvas.height = 256;
    const gCtx = glowCanvas.getContext('2d');
    if (gCtx) {
      const grad = gCtx.createRadialGradient(128, 128, 8, 128, 128, 124);
      grad.addColorStop(0, 'rgba(232,184,114,0.42)');
      grad.addColorStop(0.5, 'rgba(102,199,180,0.16)');
      grad.addColorStop(1, 'rgba(7,9,14,0)');
      gCtx.fillStyle = grad;
      gCtx.fillRect(0, 0, 256, 256);
    }
    const causticTex = new THREE.CanvasTexture(glowCanvas);
    const causticFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 5.6),
      new THREE.MeshBasicMaterial({
        map: causticTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    causticFloor.rotation.x = -Math.PI / 2;
    causticFloor.position.y = -1.85;

    relicRoot.add(relicGroup, baseRingOuter, baseRingInner, causticFloor);
    relicRoot.visible = false;
    scene.add(relicRoot);

    // =============== 交互物理状态 ===============
    const pointerTarget = { x: 0, y: 0 };
    const pointerSmooth = { x: 0, y: 0 };
    let tunnelScrollTarget = 0;
    let tunnelScroll = 0;
    let tunnelVel = 0;
    let focusedTunnelIdx = -1;

    // Scene 03 黄金 3/4 正面角度与拖拽角动量
    let relicDragging = false;
    let relicLastX = 0;
    let relicLastY = 0;
    let relicDragRotY = -0.22;
    let relicDragRotX = 0.06;
    let relicVelY = 0;
    let relicVelX = 0;
    let userHasDraggedRelic = false;

    let tunnelDragging = false;
    let tunnelDragStartY = 0;
    let tunnelDragMoved = 0;

    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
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

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
      pointerTarget.x = nx;
      pointerTarget.y = ny;

      if (activeSceneRef.current === 1 && tunnelDragging) {
        const dy = e.clientY - tunnelDragStartY;
        tunnelDragStartY = e.clientY;
        tunnelDragMoved += Math.abs(dy);
        tunnelScrollTarget -= dy * 0.012;
        focusedTunnelIdx = -1;
      }

      if (activeSceneRef.current === 2 && relicDragging) {
        const dx = e.clientX - relicLastX;
        const dy = e.clientY - relicLastY;
        relicLastX = e.clientX;
        relicLastY = e.clientY;
        userHasDraggedRelic = true;
        relicVelY = dx * 0.0085;
        relicVelX = dy * 0.0055;
        relicDragRotY += relicVelY;
        relicDragRotX = Math.max(-0.48, Math.min(0.48, relicDragRotX + relicVelX));
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (activeSceneRef.current === 1) {
        tunnelDragging = true;
        tunnelDragStartY = e.clientY;
        tunnelDragMoved = 0;
      } else if (activeSceneRef.current === 2) {
        relicDragging = true;
        relicLastX = e.clientX;
        relicLastY = e.clientY;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (activeSceneRef.current === 1 && tunnelDragging) {
        tunnelDragging = false;
        if (tunnelDragMoved < 8) {
          const rect = canvas.getBoundingClientRect();
          ndc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
          ndc.y = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
          raycaster.setFromCamera(ndc, camera);
          const hits = raycaster.intersectObjects(cardMeshes);
          if (hits.length > 0) {
            const idx = hits[0].object.userData.photoIndex as number;
            focusedTunnelIdx = focusedTunnelIdx === idx ? -1 : idx;
            setSelectedIdx(idx);
            onSoundRef.current('prism-shimmer', 0.72);
          } else {
            focusedTunnelIdx = -1;
          }
        }
      }
      relicDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (activeSceneRef.current !== 1) return;
      e.preventDefault();
      e.stopPropagation();
      tunnelScrollTarget += e.deltaY * 0.003;
      focusedTunnelIdx = -1;
      if (Math.abs(e.deltaY) > 25) {
        onSoundRef.current('prism-whoosh', Math.min(1, Math.abs(e.deltaY) / 140));
      }
    };

    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      const slow = reducedRef.current ? 0.2 : 1.0;

      pointerSmooth.x += (pointerTarget.x - pointerSmooth.x) * 0.075;
      pointerSmooth.y += (pointerTarget.y - pointerSmooth.y) * 0.075;

      const mode = activeSceneRef.current;

      bokehMat.uniforms.uTime.value = t * slow;
      bokehMat.uniforms.uPointer.value.set(pointerSmooth.x, pointerSmooth.y);

      if (mode === 0) {
        heroGroup.visible = true;
        tunnelGroup.visible = false;
        relicRoot.visible = false;

        const targetFov = isPortrait ? 56 : 46;
        if (Math.abs(camera.fov - targetFov) > 0.2) {
          camera.fov += (targetFov - camera.fov) * 0.1;
          camera.updateProjectionMatrix();
        }

        const targetZ = isPortrait ? 11.2 : 7.6;
        heroGroup.position.y = isPortrait ? 0.96 : 0.16;
        camera.position.x += (pointerSmooth.x * 0.55 - camera.position.x) * 0.06;
        camera.position.y += (pointerSmooth.y * 0.35 - camera.position.y) * 0.06;
        camera.position.z += (targetZ - camera.position.z) * 0.07;
        camera.lookAt(0, isPortrait ? 0.45 : 0.08, 0);

        prismPivot.rotation.y = t * 0.32 * slow + pointerSmooth.x * 0.72;
        prismPivot.rotation.x = Math.sin(t * 0.35 * slow) * 0.16 - pointerSmooth.y * 0.38;
        goldenCore.rotation.y = -t * 0.65 * slow;
        goldenCore.rotation.x = t * 0.42 * slow;
        ringPhotosGroup.rotation.z = t * 0.03 * slow;

        incidentUniforms.uTime.value = t * slow;
        fanUniforms.uTime.value = t * slow;
        fanUniforms.uPointer.value.set(pointerSmooth.x, pointerSmooth.y);
        bokehMat.uniforms.uWarp.value *= 0.92;
      } else if (mode === 1) {
        heroGroup.visible = false;
        tunnelGroup.visible = true;
        relicRoot.visible = false;

        const targetFov = 58;
        if (Math.abs(camera.fov - targetFov) > 0.2) {
          camera.fov += (targetFov - camera.fov) * 0.1;
          camera.updateProjectionMatrix();
        }

        const prevScroll = tunnelScroll;
        tunnelScroll += (tunnelScrollTarget - tunnelScroll) * 0.085;
        const rawVel = (tunnelScroll - prevScroll) / Math.max(dt, 0.016);
        tunnelVel = Math.abs(rawVel) < 0.06 ? 0 : rawVel;
        bokehMat.uniforms.uWarp.value = tunnelScroll * 0.35;

        camera.position.x += (pointerSmooth.x * 0.45 - camera.position.x) * 0.06;
        camera.position.y += (pointerSmooth.y * 0.32 - camera.position.y) * 0.06;
        camera.position.z += (6.4 - camera.position.z) * 0.07;
        camera.lookAt(0, 0, -10);

        vanishCore.rotation.y = t * 0.45 * slow;
        vanishCore.rotation.x = t * 0.28 * slow;

        const spacing = 2.4;
        const cycleLen = totalCards * spacing;

        for (let r = 0; r < guideRings.length; r++) {
          const rz = -(((r * 2.8 - tunnelScroll * 2.2) % 28 + 28) % 28) + 1.2;
          guideRings[r].position.z = rz;
        }

        for (let i = 0; i < totalCards; i++) {
          const mesh = cardMeshes[i];
          const u = cardUniformsList[i];
          const isFocus = focusedTunnelIdx === i;
          const hasFocus = focusedTunnelIdx !== -1;

          // 严格锁在相机前方 [-26.5, +1.35]，修正 smoothstep 参数顺序（min < max）彻底防顶卡切头！
          const rawZ = ((i * spacing - tunnelScroll * 2.2) % cycleLen + cycleLen) % cycleLen;
          const zPos = -rawZ + 1.35;
          const depthNorm = Math.max(0, Math.min(1, -zPos / 26.0));
          const theta = i * 1.05 + tunnelScroll * 0.42;
          const radius = 2.6 + (1.0 - depthNorm) * 0.85;

          const targetX = isFocus ? 0 : Math.cos(theta) * radius;
          const targetY = isFocus ? 0.1 : Math.sin(theta) * radius * 0.5 - 0.14;
          const targetZ = isFocus ? 2.55 : zPos;

          mesh.position.x += (targetX - mesh.position.x) * 0.11;
          mesh.position.y += (targetY - mesh.position.y) * 0.11;
          mesh.position.z += (targetZ - mesh.position.z) * 0.11;

          const targetRotY = isFocus ? pointerSmooth.x * 0.12 : -Math.cos(theta) * 0.34;
          const targetRotX = isFocus ? -pointerSmooth.y * 0.08 : Math.sin(theta) * 0.12;
          mesh.rotation.y += (targetRotY - mesh.rotation.y) * 0.1;
          mesh.rotation.x += (targetRotX - mesh.rotation.x) * 0.1;

          const targetScale = isFocus ? 1.2 : 1.0;
          mesh.scale.x += (targetScale - mesh.scale.x) * 0.1;
          mesh.scale.y += (targetScale - mesh.scale.y) * 0.1;

          const nearFade = THREE.MathUtils.smoothstep(zPos, -0.4, 1.45);
          const farFade = THREE.MathUtils.smoothstep(zPos, -26.5, -18.5);
          u.uAlpha.value = isFocus ? 0.99 : Math.max(0, (1.0 - nearFade) * farFade);
          u.uVelocity.value = tunnelVel;
          u.uFocus.value += ((isFocus ? 1 : 0) - u.uFocus.value) * 0.12;
          u.uDim.value += ((hasFocus && !isFocus ? 1 : 0) - u.uDim.value) * 0.12;
        }
      } else {
        heroGroup.visible = false;
        tunnelGroup.visible = false;
        relicRoot.visible = true;

        const targetFov = 44;
        if (Math.abs(camera.fov - targetFov) > 0.2) {
          camera.fov += (targetFov - camera.fov) * 0.1;
          camera.updateProjectionMatrix();
        }

        if (resetRelicRef.current) {
          resetRelicRef.current = false;
          userHasDraggedRelic = false;
          relicDragRotY = -0.22;
          relicDragRotX = 0.06;
          relicVelY = 0;
          relicVelX = 0;
        }

        relicPhotoMat.map = textures[selectedIdxRef.current % textures.length];
        relicPhotoMat.needsUpdate = true;

        // 默认锁定优雅正面 3/4 呼吸微摆（绝不转成侧面墓碑！），用户拖拽后允许 360° 检视
        if (!relicDragging) {
          if (userHasDraggedRelic) {
            relicDragRotY += relicVelY;
            relicDragRotX += relicVelX;
            relicVelY *= 0.92;
            relicVelX *= 0.92;
            // 惯性停止后缓缓回正到可读 3/4 正面附近
            if (Math.abs(relicVelY) < 0.001) {
              relicDragRotY += (-0.22 - relicDragRotY) * 0.015;
              relicDragRotX += (0.06 - relicDragRotX) * 0.025;
            }
          } else {
            relicDragRotY = -0.2 + Math.sin(t * 0.45 * slow) * 0.22;
            relicDragRotX = 0.05 + Math.cos(t * 0.32 * slow) * 0.05;
          }
        }

        relicRoot.position.x = isPortrait ? 0 : -1.45;
        relicRoot.position.y = isPortrait ? 0.85 : 0.05;
        relicGroup.rotation.y = relicDragRotY + pointerSmooth.x * 0.08;
        relicGroup.rotation.x = relicDragRotX - pointerSmooth.y * 0.06;
        relicGroup.position.y = Math.sin(t * 1.05 * slow) * 0.07;
        baseRingOuter.rotation.z = t * 0.22 * slow;
        baseRingInner.rotation.z = -t * 0.32 * slow;

        camera.position.x += (0 - camera.position.x) * 0.07;
        camera.position.y += (0.08 - camera.position.y) * 0.07;
        camera.position.z += ((isPortrait ? 9.4 : 7.0) - camera.position.z) * 0.07;
        camera.lookAt(0, isPortrait ? 0.4 : 0, 0);
      }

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
      disposeThreeResources(renderer, scene, [causticTex, ...textures], envHandle);
    };
  }, [photos, webglOk]);

  return (
    <div
      className="relative h-full w-full overflow-hidden select-none"
      style={{ backgroundColor: '#07090E', color: '#F3EEE6' }}
    >
      {webglOk ? (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full block"
          data-cursor={
            activeScene === 0 ? '色散' : activeScene === 1 ? '穿梭' : '旋转'
          }
          aria-label="棱镜暗房 3D 实时渲染画布"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <img
            src={activePhoto?.src}
            alt={activePhoto?.title || '年度摄影'}
            className="max-h-[65vh] max-w-[75vw] object-cover opacity-85"
          />
        </div>
      )}

      {/* Scene 03 切换白光色散裂变过场 */}
      <div
        className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
          flashBurst ? 'opacity-75' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(circle at 42% 50%, rgba(250,240,220,0.9) 0%, rgba(229,169,92,0.34) 40%, rgba(102,199,180,0.16) 70%, transparent 100%)',
        }}
        aria-hidden="true"
      />

      {/* 底部柔和暗房护字渐变（确保移动端及亮色散面下大标题始终高对比锐利） */}
      {activeScene === 0 && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[44vh] bg-gradient-to-t from-[#07090E]/90 via-[#07090E]/45 to-transparent"
          aria-hidden="true"
        />
      )}

      {/* Scene 01 排印层 */}
      {activeScene === 0 && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between px-6 md:px-14 pt-20 pb-24">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[11px] tracking-[0.26em] uppercase text-[#E5A95C]/90">
                UNIVERSE 01 · PRISM NOIR
              </p>
              <p className="mt-2 text-[14px] leading-[1.8] text-[#F3EEE6]/75 max-w-[290px]">
                一束切开暗房的物理白光，折射出十二个月的光学坐标与光谱记忆。
              </p>
            </div>
            <div className="hidden md:block text-right font-mono text-[11px] tracking-[0.2em] text-[#F3EEE6]/55 leading-relaxed">
              <div>COLLECTION 2026 · 12 FRAMES</div>
              <div>OPTICAL DISPERSION · IOR 1.62</div>
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div>
              <h1
                className="text-[44px] md:text-[78px] font-light tracking-[0.14em] leading-[1.04] text-[#F5EFE6]"
                style={{ fontFamily: "'Noto Serif SC', serif" }}
              >
                棱镜暗房
              </h1>
              <p
                className="mt-2 text-[17px] md:text-[22px] italic tracking-[0.06em] text-[#E5A95C]/90"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                Refracting a year of light through obsidian glass.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSceneChange(1)}
              data-cursor="潜入"
              className="pointer-events-auto self-start md:self-end inline-flex items-center gap-3 px-5 py-2.5 rounded-full border border-[#E5A95C]/50 bg-[#10141E]/85 text-[#F5EFE6] text-[13px] tracking-[0.14em] hover:border-[#E5A95C] hover:bg-[#E5A95C]/20 transition-colors"
            >
              <span>进入 3D 时空隧道</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      )}

      {/* Scene 02 排印层（去除重复提示，单卡高实底） */}
      {activeScene === 1 && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between px-6 md:px-14 pt-20 pb-24">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[11px] tracking-[0.26em] uppercase text-[#E5A95C]/90">
                SCENE 02 · 3D SPIRAL WARP TUNNEL
              </p>
              <h2
                className="mt-1.5 text-[28px] md:text-[38px] font-light tracking-[0.1em] text-[#F5EFE6]"
                style={{ fontFamily: "'Noto Serif SC', serif" }}
              >
                十二月时空长廊
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onSceneChange(2)}
              data-cursor="封神"
              className="pointer-events-auto inline-flex items-center gap-2.5 px-4 py-2 rounded-full border border-[#F3EEE6]/20 bg-[#10141E]/85 text-[12px] tracking-[0.14em] text-[#F3EEE6]/90 hover:border-[#E5A95C] transition-colors"
            >
              <span>冲入棱镜核心</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>

          {activePhoto && (
            <div className="max-w-md bg-[#0B0E16]/90 backdrop-blur-md border border-[#F3EEE6]/15 rounded-2xl px-5 py-4 shadow-2xl">
              <div className="flex items-center gap-3 font-mono text-[11px] tracking-[0.18em] text-[#E5A95C]">
                <span>{activePhoto.date}</span>
                <span>·</span>
                <span>{activePhoto.location}</span>
              </div>
              <div className="mt-1 flex items-baseline gap-3">
                <span
                  className="text-[20px] font-light tracking-[0.08em] text-[#F5EFE6]"
                  style={{ fontFamily: "'Noto Serif SC', serif" }}
                >
                  {activePhoto.title}
                </span>
                <span className="font-mono text-[11px] text-[#F3EEE6]/55">
                  {activePhoto.camera} · {activePhoto.aperture}
                </span>
              </div>
              <p className="mt-1.5 text-[14px] leading-[1.8] text-[#F3EEE6]/80">
                {activePhoto.poeticNote}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Scene 03 排印层：左水晶碑 + 右实底展签，完整 12 帧 6x2 对称矩阵 */}
      {activeScene === 2 && activePhoto && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between px-6 md:px-14 pt-20 pb-24">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[11px] tracking-[0.26em] uppercase text-[#E5A95C]/90">
                SCENE 03 · CRYSTAL MONOLITH KEEPSAKE
              </p>
              <h2
                className="mt-1.5 text-[28px] md:text-[38px] font-light tracking-[0.1em]"
                style={{ fontFamily: "'Noto Serif SC', serif" }}
              >
                晶体封神 · 年度之帧
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onSceneChange(0)}
              className="pointer-events-auto px-4 py-2 rounded-full border border-[#F3EEE6]/20 bg-[#10141E]/85 text-[12px] tracking-[0.14em] text-[#F3EEE6]/90 hover:border-[#E5A95C] transition-colors"
            >
              回到棱镜开幕
            </button>
          </div>

          <div className="flex justify-end pr-0 md:pr-8">
            <div className="w-full max-w-[380px] bg-[#0B0E16]/90 backdrop-blur-xl border border-[#E5A95C]/25 rounded-2xl px-6 py-5 pointer-events-auto shadow-2xl">
              <p className="font-mono text-[11px] tracking-[0.22em] text-[#E5A95C]">
                {activePhoto.subtitle} · {activePhoto.date}
              </p>
              <h3
                className="mt-1.5 text-[26px] font-light tracking-[0.08em] text-[#F5EFE6]"
                style={{ fontFamily: "'Noto Serif SC', serif" }}
              >
                {activePhoto.title}
              </h3>
              <p className="mt-2.5 text-[14px] leading-[1.82] text-[#F3EEE6]/80">
                {activePhoto.poeticNote}
              </p>
              <div className="mt-4 pt-3 border-t border-[#F3EEE6]/15 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-[#F3EEE6]/60">
                <span>{activePhoto.camera}</span>
                <span>{activePhoto.lens}</span>
                <span>{activePhoto.aperture}</span>
                <span>{activePhoto.shutter}</span>
              </div>

              {/* 完整 12 帧对称 6x2 选片矩阵，杜绝孤儿行 */}
              <div className="mt-4 grid grid-cols-6 gap-1.5">
                {photos.slice(0, 12).map((p, idx) => {
                  const active = idx === selectedIdx % photos.length;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedIdx(idx);
                        onSound('prism-shimmer', 0.6);
                      }}
                      aria-label={`将 ${p.title} 装入水晶展台`}
                      className={`aspect-[4/3] rounded overflow-hidden border transition-all ${
                        active
                          ? 'border-[#E5A95C] ring-1 ring-[#E5A95C] opacity-100'
                          : 'border-[#F3EEE6]/20 opacity-55 hover:opacity-95'
                      }`}
                    >
                      <img
                        src={p.src}
                        alt={p.title}
                        className="h-full w-full object-cover"
                      />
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
