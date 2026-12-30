import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  createAtelierRenderer,
  createCottonPaperBumpTexture,
  createStudioEnvironment,
  createTerrazzoTexture,
  disposeThreeResources,
  isWebGLAvailable,
  loadAtelierPhotoTextures,
} from '../glUtils';
import type { SceneIndex, UniverseStageProps } from '../types';

/**
 * 宇宙 02 · ATELIER IVORY（白昼美术馆 · 高定奢品静谧窒息质感 · 二轮重构封神版）
 * - S1 液态雕塑：彻底弃用非索引 CPU 法线锯齿，改用高细分 SphereGeometry(1.42, 128, 96) + GPU onBeforeCompile 解析光滑法线液态水晶，真实物理折射直岛美术馆代表作与淡雅建筑巨字
 * - S2 弧形展厅：默认严格居中聚焦主画作（零中空、零图文错配），复活程序化水磨石地面与垂直渐隐镜面倒影，半球剔除背面画框消除白雾鬼影
 * - S3 天光装裱：开启 PCFSoftShadowMap 真实软阴影，实体四边斜切内凹 45° 无酸棉纸卡纸框 + 暖橡木细框 + 动态建筑百叶天窗斜光斑，画框左移与右侧独立纯白实底纸质铭牌 0px 重叠
 */

/** 绘制供液态水晶实时折射的纯净直岛美术馆背景墙（去除底部干扰水印字） */
function createGalleryBackplateTexture(
  photoImg?: HTMLImageElement
): THREE.CanvasTexture {
  const w = 1600;
  const h = 1000;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // 与 scene.background (#F5F2EC) 顶底无缝衔接，彻底消除移动端水平接缝
    ctx.fillStyle = '#F5F2EC';
    ctx.fillRect(0, 0, w, h);

    // 极克制的垂直建筑分割微线（上下羽化隐去）
    const lineGrad = ctx.createLinearGradient(0, 0, 0, h);
    lineGrad.addColorStop(0, 'rgba(22,22,20,0)');
    lineGrad.addColorStop(0.2, 'rgba(22,22,20,0.045)');
    lineGrad.addColorStop(0.8, 'rgba(22,22,20,0.045)');
    lineGrad.addColorStop(1, 'rgba(22,22,20,0)');
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 1;
    for (let x = 266; x < w; x += 266) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    // 居中克制装裱主画作（适配加大后的无缝背板，确保桌面与手机端左上导语均坐落纯洁白墙）
    if (photoImg && photoImg.complete && photoImg.naturalWidth > 0) {
      const pw = 510;
      const ph = 342;
      const px = (w - pw) / 2;
      const py = (h - ph) / 2 - 22;
      ctx.save();
      ctx.shadowColor = 'rgba(22,22,20,0.14)';
      ctx.shadowBlur = 46;
      ctx.shadowOffsetY = 22;
      ctx.fillStyle = '#FAF8F4';
      ctx.fillRect(px - 28, py - 28, pw + 56, ph + 56);
      ctx.restore();

      const srcRatio = photoImg.naturalWidth / photoImg.naturalHeight;
      const dstRatio = pw / ph;
      let sx = 0;
      let sy = 0;
      let sw = photoImg.naturalWidth;
      let sh = photoImg.naturalHeight;
      if (srcRatio > dstRatio) {
        sw = sh * dstRatio;
        sx = (photoImg.naturalWidth - sw) / 2;
      } else {
        sh = sw / dstRatio;
        sy = (photoImg.naturalHeight - sh) / 2;
      }
      ctx.drawImage(photoImg, sx, sy, sw, sh, px, py, pw, ph);
    }

    // 背后高定淡衬线巨字（仅穿过中央液态水晶产生优雅光学折射扭曲）
    ctx.fillStyle = 'rgba(22,22,20,0.10)';
    ctx.font = '300 205px "Noto Serif SC", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('光 年 纪', w / 2, h * 0.45);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 镜面垂直渐隐倒影着色器（使画作自然倒映在水磨石地面表层） */
const REFLECTION_VS = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const REFLECTION_FS = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uMap;

  void main() {
    vec2 flippedUv = vec2(vUv.x, 1.0 - vUv.y);
    vec3 col = texture2D(uMap, flippedUv).rgb;
    // 顶部（贴近画框底部）清晰，向下丝滑羽化消融进半透水磨石地面，零生硬截断边界！
    float fade = pow(smoothstep(0.02, 0.98, vUv.y), 2.2) * 0.44;
    gl_FragColor = vec4(col, fade);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const AtelierIvoryUniverse: React.FC<UniverseStageProps> = ({
  photos,
  activeScene,
  onSceneChange,
  reducedMotion,
  onSound,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglOk] = useState(() => isWebGLAvailable());
  const [selectedIdx, setSelectedIdx] = useState<number>(10); // 白昼美术馆默认 C 位《梧桐秋廊》，光明灿烂！
  const [lightAngle, setLightAngle] = useState({ x: 0.35, y: 0.25 });

  const activeSceneRef = useRef<SceneIndex>(activeScene);
  const selectedIdxRef = useRef<number>(selectedIdx);
  const reducedRef = useRef<boolean>(reducedMotion);
  const onSoundRef = useRef(onSound);
  const syncArcRef = useRef<boolean>(false);

  useEffect(() => {
    const prev = activeSceneRef.current;
    activeSceneRef.current = activeScene;
    if (prev !== activeScene) {
      if (activeScene === 1) syncArcRef.current = true;
      onSoundRef.current('ivory-chime', 0.72);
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

    let disposed = false;

    const renderer = createAtelierRenderer(canvas, {
      alpha: false,
      exposure: 1.04,
      shadows: true,
    });
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#F5F2EC');
    scene.fog = new THREE.Fog('#F5F2EC', 15, 34);

    const envHandle = createStudioEnvironment(renderer, 'atelier-ivory');
    scene.environment = envHandle.texture;

    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 70);
    camera.position.set(0, 0.15, 7.6);

    const { textures, cancel: cancelTextures } = loadAtelierPhotoTextures(
      photos,
      renderer
    );
    const terrazzoTex = createTerrazzoTexture();
    const cottonBumpTex = createCottonPaperBumpTexture();

    // 美术馆柔和天窗光系
    const hemiLight = new THREE.HemisphereLight('#FFFDF8', '#D9D0C3', 1.15);
    const sunKey = new THREE.DirectionalLight('#FFF6E8', 1.9);
    sunKey.position.set(5, 8, 7);
    const coolFill = new THREE.DirectionalLight('#DFECF6', 0.8);
    coolFill.position.set(-7, 4, 4);
    scene.add(hemiLight, sunKey, coolFill);

    // =============== 1. Scene 01：GPU 解析法线丝绸液态水晶雕塑 ===============
    const sculptureGroup = new THREE.Group();

    const backplateMat = new THREE.MeshBasicMaterial({
      map: createGalleryBackplateTexture(),
    });
    const backplate = new THREE.Mesh(
      new THREE.PlaneGeometry(16.5, 13.5),
      backplateMat
    );
    backplate.position.set(0, 0.12, -2.95);
    sculptureGroup.add(backplate);

    const heroImg = new Image();
    heroImg.crossOrigin = 'anonymous';
    heroImg.onload = () => {
      if (disposed) return;
      const oldMap = backplateMat.map;
      backplateMat.map = createGalleryBackplateTexture(heroImg);
      backplateMat.needsUpdate = true;
      oldMap?.dispose();
    };
    heroImg.src = photos[2 % photos.length].src;

    // 高细分索引球体 + GPU 顶点流体位移 & 正交切空间解析平滑法线（彻底消灭一切三角面锯齿！）
    const liquidUniforms = {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uEnergy: { value: 0 },
    };

    const blobGeo = new THREE.SphereGeometry(1.42, 128, 96);
    const blobMat = new THREE.MeshPhysicalMaterial({
      color: '#FCFBF8',
      metalness: 0.0,
      roughness: 0.015,
      transmission: 0.98,
      transparent: false,
      thickness: 2.75,
      ior: 1.52,
      attenuationColor: new THREE.Color('#E8DDD0'),
      attenuationDistance: 4.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.015,
      iridescence: 0.34,
      iridescenceIOR: 1.34,
      envMapIntensity: 1.85,
    });
    (blobMat as unknown as { dispersion?: number }).dispersion = 0.24;

    blobMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = liquidUniforms.uTime;
      shader.uniforms.uPointer = liquidUniforms.uPointer;
      shader.uniforms.uEnergy = liquidUniforms.uEnergy;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform vec2 uPointer;
        uniform float uEnergy;

        vec3 displaceLiquid(vec3 p) {
          float n1 = sin(p.x * 1.95 + uTime * 0.92) * cos(p.y * 2.1 - uTime * 0.76);
          float n2 = sin(p.z * 2.25 + uTime * 1.15 + uPointer.x * 1.6);
          float n3 = cos((p.x - p.z) * 1.7 - uTime * 0.8 + uPointer.y * 1.3);
          float ripple = cos(length(p.xy - uPointer * 1.35) * 4.4 - uTime * 3.8) * uEnergy * 0.075;
          float disp = 1.0 + (n1 * 0.5 + n2 * 0.3 + n3 * 0.2) * (0.115 + uEnergy * 0.085) + ripple;
          return p * disp;
        }
        `
      );

      shader.vertexShader = shader.vertexShader.replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `
        #include <beginnormal_vertex>
        vec3 baseP = position;
        vec3 nDir = normalize(baseP);
        vec3 upVec = abs(nDir.y) < 0.98 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 tang = normalize(cross(upVec, nDir));
        vec3 bitang = normalize(cross(nDir, tang));
        float eps = 0.014;
        vec3 p0 = displaceLiquid(baseP);
        vec3 pT = displaceLiquid(baseP + tang * eps);
        vec3 pB = displaceLiquid(baseP + bitang * eps);
        objectNormal = normalize(cross(pT - p0, pB - p0));
        if (dot(objectNormal, nDir) < 0.0) objectNormal = -objectNormal;
        `
      );

      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `
        vec3 transformed = p0;
        `
      );
    };

    const liquidSculpture = new THREE.Mesh(blobGeo, blobMat);
    liquidSculpture.position.set(0, 0.26, 0.55);
    sculptureGroup.add(liquidSculpture);
    scene.add(sculptureGroup);

    // =============== 2. Scene 02：居中水磨石真倒影弧形美术馆 ===============
    const galleryGroup = new THREE.Group();
    const galleryRadius = 7.4;
    const frameGroups: THREE.Group[] = [];
    const clickableFrames: THREE.Mesh[] = [];

    for (let i = 0; i < photos.length; i++) {
      const slot = new THREE.Group();

      // 极简暖橡木外细框 + 厚白 Passe-partout 展板
      const woodRim = new THREE.Mesh(
        new THREE.BoxGeometry(2.58, 1.9, 0.075),
        new THREE.MeshStandardMaterial({
          color: '#C7B6A0',
          roughness: 0.72,
          metalness: 0.04,
        })
      );
      slot.add(woodRim);

      const matBoard = new THREE.Mesh(
        new THREE.BoxGeometry(2.5, 1.82, 0.082),
        new THREE.MeshStandardMaterial({
          color: '#FAF8F4',
          roughness: 0.9,
          bumpMap: cottonBumpTex,
          bumpScale: 0.004,
        })
      );
      slot.add(matBoard);

      const photoMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(2.14, 1.48),
        new THREE.MeshStandardMaterial({
          map: textures[i],
          roughness: 0.36,
          metalness: 0.02,
        })
      );
      photoMesh.position.z = 0.045;
      photoMesh.userData = { photoIndex: i };
      slot.add(photoMesh);
      clickableFrames.push(photoMesh);

      // 修长镜面倒影（renderOrder=1 柔和穿透半透明抛光水磨石地板，彻底消灭截断灰条！）
      const mirrorMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(2.14, 1.42),
        new THREE.ShaderMaterial({
          vertexShader: REFLECTION_VS,
          fragmentShader: REFLECTION_FS,
          transparent: true,
          depthWrite: false,
          toneMapped: true,
          uniforms: { uMap: { value: textures[i] } },
        })
      );
      mirrorMesh.position.set(0, -1.62, 0.045);
      mirrorMesh.renderOrder = 1;
      slot.add(mirrorMesh);

      galleryGroup.add(slot);
      frameGroups.push(slot);
    }

    // 半透明抛光暖灰水磨石地面表层（renderOrder=2 覆于倒影上柔和漫射，并带柔和建筑墙地交界感）
    const floorDisk = new THREE.Mesh(
      new THREE.CircleGeometry(15, 72),
      new THREE.MeshStandardMaterial({
        map: terrazzoTex,
        color: '#EAE3D8',
        roughness: 0.26,
        metalness: 0.08,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      })
    );
    floorDisk.rotation.x = -Math.PI / 2;
    floorDisk.position.set(0, -0.84, -galleryRadius + 1.2);
    floorDisk.renderOrder = 2;
    galleryGroup.add(floorDisk);

    galleryGroup.visible = false;
    scene.add(galleryGroup);

    // =============== 3. Scene 03：真柔影 45° 内凹卡纸装裱 + 天窗斜光 ===============
    const framedRoot = new THREE.Group();
    const framedGroup = new THREE.Group();

    // 暖橡木/拉丝暖铝外细框（投射真实软阴影）
    const woodOuter = new THREE.Mesh(
      new THREE.BoxGeometry(4.02, 2.94, 0.14),
      new THREE.MeshStandardMaterial({
        color: '#BFA98E',
        roughness: 0.62,
        metalness: 0.08,
      })
    );
    woodOuter.castShadow = true;
    woodOuter.receiveShadow = true;
    framedGroup.add(woodOuter);

    // 四条实体无酸棉纸卡纸框条，围出真实下沉内凹 0.075 单位的博物馆装裱槽！
    const matPaperMaterial = new THREE.MeshStandardMaterial({
      color: '#FAF7F1',
      roughness: 0.88,
      bumpMap: cottonBumpTex,
      bumpScale: 0.008,
    });
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.36, 0.165), matPaperMaterial);
    topBar.position.set(0, 1.24, 0.025);
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.36, 0.165), matPaperMaterial);
    botBar.position.set(0, -1.24, 0.025);
    const leftBar = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2.16, 0.165), matPaperMaterial);
    leftBar.position.set(-1.76, 0, 0.025);
    const rightBar = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2.16, 0.165), matPaperMaterial);
    rightBar.position.set(1.76, 0, 0.025);
    [topBar, botBar, leftBar, rightBar].forEach((b) => {
      b.castShadow = true;
      b.receiveShadow = true;
      framedGroup.add(b);
    });

    // 内槽 1px 香槟铜裁切棱线
    const bevelLine = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(3.12, 2.12, 0.175)),
      new THREE.LineBasicMaterial({
        color: '#9E6240',
        transparent: true,
        opacity: 0.42,
      })
    );
    bevelLine.position.z = 0.025;
    framedGroup.add(bevelLine);

    // 沉于卡纸内凹底层的年度摄影主画（严格置于 woodOuter 正面 z=0.070 之前、四条卡纸框条前端 z=0.1075 之后！）
    const showcasePhotoMat = new THREE.MeshStandardMaterial({
      map: textures[selectedIdxRef.current % textures.length],
      roughness: 0.3,
      metalness: 0.02,
    });
    const showcasePhoto = new THREE.Mesh(
      new THREE.PlaneGeometry(3.12, 2.12),
      showcasePhotoMat
    );
    showcasePhoto.position.z = 0.078;
    showcasePhoto.receiveShadow = true;
    framedGroup.add(showcasePhoto);

    // 接收真实建筑软阴影的石膏墙面（距离收近至 -0.22 让阴影轮廓清透立体）
    const wallBackdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 14),
      new THREE.MeshStandardMaterial({
        color: '#F2EDE4',
        roughness: 0.94,
      })
    );
    wallBackdrop.position.z = -0.22;
    wallBackdrop.receiveShadow = true;

    // 高解析度 2048 软阴影天窗斜射聚光灯
    const windowLight = new THREE.SpotLight('#FFF2DC', 58, 24, Math.PI / 4.2, 0.68, 1.1);
    windowLight.position.set(-4.2, 4.4, 5.0);
    windowLight.castShadow = true;
    windowLight.shadow.mapSize.set(2048, 2048);
    windowLight.shadow.radius = 4.5;
    windowLight.shadow.bias = -0.00035;
    windowLight.target = framedGroup;

    framedRoot.add(framedGroup, wallBackdrop, windowLight);
    framedRoot.visible = false;
    scene.add(framedRoot);

    // =============== 交互物理状态 ===============
    const pointerTarget = { x: 0, y: 0 };
    const pointerSmooth = { x: 0, y: 0 };
    let rippleEnergy = 0;

    // 严格对齐默认选中项索引，杜绝首帧劈叉或图文错位！
    const initialAngle = -(selectedIdxRef.current / photos.length) * Math.PI * 2;
    let arcAngleTarget = initialAngle;
    let arcAngle = initialAngle;
    let dragging = false;
    let dragLastX = 0;
    let dragDist = 0;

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
      const speed = Math.hypot(nx - pointerTarget.x, ny - pointerTarget.y);
      pointerTarget.x = nx;
      pointerTarget.y = ny;

      if (activeSceneRef.current === 0 && speed > 0.015) {
        rippleEnergy = Math.min(1.0, rippleEnergy + speed * 2.1);
        if (speed > 0.06) onSoundRef.current('ivory-ripple', Math.min(1, speed * 5));
      }

      if (activeSceneRef.current === 1 && dragging) {
        const dx = e.clientX - dragLastX;
        dragLastX = e.clientX;
        dragDist += Math.abs(dx);
        arcAngleTarget -= dx * 0.0046;
      }

      if (activeSceneRef.current === 2) {
        setLightAngle({ x: (nx + 1) * 0.5, y: (1 - ny) * 0.5 });
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (activeSceneRef.current === 1) {
        dragging = true;
        dragLastX = e.clientX;
        dragDist = 0;
      } else if (activeSceneRef.current === 0) {
        rippleEnergy = 1.0;
        onSoundRef.current('ivory-ripple', 0.85);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (activeSceneRef.current === 1 && dragging) {
        dragging = false;
        if (dragDist < 8) {
          const rect = canvas.getBoundingClientRect();
          ndc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
          ndc.y = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
          raycaster.setFromCamera(ndc, camera);
          const hits = raycaster.intersectObjects(clickableFrames);
          if (hits.length > 0) {
            const idx = hits[0].object.userData.photoIndex as number;
            setSelectedIdx(idx);
            arcAngleTarget = -(idx / photos.length) * Math.PI * 2;
            onSoundRef.current('ivory-chime', 0.68);
          }
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (activeSceneRef.current !== 1) return;
      e.preventDefault();
      e.stopPropagation();
      arcAngleTarget += e.deltaY * 0.0014;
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
      const slow = reducedRef.current ? 0.18 : 1.0;

      pointerSmooth.x += (pointerTarget.x - pointerSmooth.x) * 0.07;
      pointerSmooth.y += (pointerTarget.y - pointerSmooth.y) * 0.07;
      rippleEnergy *= 0.94;

      const mode = activeSceneRef.current;

      if (mode === 0) {
        sculptureGroup.visible = true;
        galleryGroup.visible = false;
        framedRoot.visible = false;
        hemiLight.intensity = 1.15;
        sunKey.intensity = 1.9;
        coolFill.intensity = 0.8;

        liquidUniforms.uTime.value = t * slow;
        liquidUniforms.uPointer.value.set(pointerSmooth.x, pointerSmooth.y);
        liquidUniforms.uEnergy.value = reducedRef.current ? 0.1 : rippleEnergy;

        liquidSculpture.position.y = isPortrait ? 0.68 : 0.28;
        liquidSculpture.rotation.y = t * 0.14 * slow + pointerSmooth.x * 0.35;
        liquidSculpture.rotation.x = Math.sin(t * 0.25 * slow) * 0.12 - pointerSmooth.y * 0.25;

        const targetZ = isPortrait ? 9.8 : 6.9;
        camera.position.x += (pointerSmooth.x * 0.32 - camera.position.x) * 0.06;
        camera.position.y += ((isPortrait ? 0.3 : 0.12) + pointerSmooth.y * 0.18 - camera.position.y) * 0.06;
        camera.position.z += (targetZ - camera.position.z) * 0.07;
        camera.lookAt(0, isPortrait ? 0.35 : 0.1, 0);
      } else if (mode === 1) {
        sculptureGroup.visible = false;
        galleryGroup.visible = true;
        framedRoot.visible = false;
        hemiLight.intensity = 1.15;
        sunKey.intensity = 1.9;
        coolFill.intensity = 0.8;

        if (syncArcRef.current) {
          syncArcRef.current = false;
          const aligned = -(selectedIdxRef.current / photos.length) * Math.PI * 2;
          arcAngle = aligned;
          arcAngleTarget = aligned;
        }

        const prevAngle = arcAngle;
        arcAngle += (arcAngleTarget - arcAngle) * 0.08;
        const angVel = arcAngle - prevAngle;

        for (let i = 0; i < frameGroups.length; i++) {
          const slot = frameGroups[i];
          const a = (i / frameGroups.length) * Math.PI * 2 + arcAngle;
          const cosA = Math.cos(a);
          // 半球剔除背面 180° 画框，彻底消灭白雾里的灰块补丁鬼影！
          slot.visible = cosA > -0.15;
          if (!slot.visible) continue;

          slot.position.x = Math.sin(a) * galleryRadius;
          slot.position.z = cosA * galleryRadius - galleryRadius + 1.1;
          slot.rotation.y = a + angVel * 3.8;
          const frontness = Math.max(0, cosA);
          slot.position.y = 0.06 + Math.pow(frontness, 5) * 0.16;
          const sc = 0.92 + Math.pow(frontness, 5) * 0.18;
          slot.scale.set(sc, sc, 1);
        }

        // 实时精准同步正中央主画作索引与左下展签文案
        const normAngle = ((-arcAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const frontIdx =
          Math.round((normAngle / (Math.PI * 2)) * photos.length) % photos.length;
        if (frontIdx !== selectedIdxRef.current) {
          selectedIdxRef.current = frontIdx;
          setSelectedIdx(frontIdx);
        }

        camera.position.x += (pointerSmooth.x * 0.35 - camera.position.x) * 0.06;
        camera.position.y += (0.18 + pointerSmooth.y * 0.15 - camera.position.y) * 0.06;
        camera.position.z += ((isPortrait ? 8.6 : 6.45) - camera.position.z) * 0.07;
        camera.lookAt(0, 0.08, 0);
      } else {
        sculptureGroup.visible = false;
        galleryGroup.visible = false;
        framedRoot.visible = true;
        // 收敛环境无影漫射光，凸显真 PCFSoftShadowMap 博物馆软长影与 45° 内凹卡纸槽立影！
        hemiLight.intensity = 0.56;
        sunKey.intensity = 0.36;
        coolFill.intensity = 0.24;
        windowLight.intensity = 58;

        showcasePhotoMat.map = textures[selectedIdxRef.current % textures.length];
        showcasePhotoMat.needsUpdate = true;

        // 明确左移与右侧博物馆纯白纸质铭牌栏 0px 重叠
        framedGroup.position.x = isPortrait ? 0 : -1.48;
        framedGroup.position.y = isPortrait ? 0.72 : 0.06;
        framedGroup.rotation.y += (pointerSmooth.x * 0.12 - framedGroup.rotation.y) * 0.07;
        framedGroup.rotation.x += (-pointerSmooth.y * 0.08 - framedGroup.rotation.x) * 0.07;
        windowLight.position.x = -3.8 + pointerSmooth.x * 3.2;
        windowLight.position.y = 4.2 + pointerSmooth.y * 1.8;

        camera.position.x += (0 - camera.position.x) * 0.07;
        camera.position.y += (0.04 - camera.position.y) * 0.07;
        camera.position.z += ((isPortrait ? 8.8 : 6.35) - camera.position.z) * 0.07;
        camera.lookAt(0, isPortrait ? 0.35 : 0.04, 0);
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      disposed = true;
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
        [terrazzoTex, cottonBumpTex, ...textures],
        envHandle
      );
    };
  }, [photos, webglOk]);

  return (
    <div
      className="relative h-full w-full overflow-hidden select-none"
      style={{ backgroundColor: '#F5F2EC', color: '#161614' }}
    >
      {webglOk ? (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full block"
          data-cursor={
            activeScene === 0 ? '轻拨' : activeScene === 1 ? '漫游' : '天光'
          }
          aria-label="白昼美术馆 3D 液态水晶与曲面画廊画布"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <img
            src={activePhoto?.src}
            alt={activePhoto?.title || '美术馆典藏'}
            className="max-h-[65vh] max-w-[75vw] object-cover shadow-2xl"
          />
        </div>
      )}

      {/* Scene 01 移动端底部石膏柔白护字渐变，避免液态折射暗影压字 */}
      {activeScene === 0 && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[36vh] bg-gradient-to-t from-[#F5F2EC]/95 via-[#F5F2EC]/60 to-transparent md:h-[26vh]"
          aria-hidden="true"
        />
      )}

      {/* Scene 03 建筑百叶天窗动态斜射暖金光斑（Gobo Light，肉眼可见的天光诗意） */}
      {activeScene === 2 && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `linear-gradient(${122 + (lightAngle.x - 0.5) * 22}deg, rgba(255,244,222,0.34) 0%, rgba(255,244,222,0.12) 22%, rgba(22,22,20,0.06) 28%, rgba(255,244,222,0.22) 38%, transparent 56%, rgba(22,22,20,0.05) 100%)`,
          }}
          aria-hidden="true"
        />
      )}

      {/* Scene 01 排印层 */}
      {activeScene === 0 && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between px-6 md:px-14 pt-20 pb-24">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[11px] tracking-[0.26em] uppercase text-[#9E6240]">
                UNIVERSE 02 · ATELIER IVORY
              </p>
              <p className="mt-2 text-[14px] leading-[1.8] text-[#161614]/75 max-w-[290px]">
                一尊悬浮于白昼展厅的实时高折射液态水晶，令时间在透明曲率中缓慢弯曲。
              </p>
            </div>
            <div className="hidden md:block text-right font-mono text-[11px] tracking-[0.2em] text-[#161614]/55 leading-relaxed">
              <div>NAOSHIMA DAYLIGHT PAVILION</div>
              <div>LIQUID CRYSTAL · IOR 1.52</div>
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div>
              <h1
                className="text-[44px] md:text-[76px] font-light tracking-[0.14em] leading-[1.04] text-[#161614]"
                style={{ fontFamily: "'Noto Serif SC', serif" }}
              >
                白昼美术馆
              </h1>
              <p
                className="mt-2 text-[17px] md:text-[22px] italic tracking-[0.05em] text-[#8E5333]"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                Stillness sculpted in liquid daylight and linen paper.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSceneChange(1)}
              data-cursor="漫步"
              className="pointer-events-auto self-start md:self-end inline-flex items-center gap-3 px-5 py-2.5 rounded-full border border-[#161614]/20 bg-[#FAF8F4]/90 text-[#161614] text-[13px] tracking-[0.14em] shadow-sm hover:border-[#9E6240] hover:text-[#9E6240] transition-colors"
            >
              <span>步入曲面镜面展厅</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      )}

      {/* Scene 02 曲面水磨石长廊 */}
      {activeScene === 1 && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between px-6 md:px-14 pt-20 pb-24">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[11px] tracking-[0.26em] uppercase text-[#9E6240]">
                SCENE 02 · CURVED TERRAZZO GALLERY
              </p>
              <h2
                className="mt-1.5 text-[28px] md:text-[38px] font-light tracking-[0.1em] text-[#161614]"
                style={{ fontFamily: "'Noto Serif SC', serif" }}
              >
                弧形水磨石展厅
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onSceneChange(2)}
              data-cursor="装裱"
              className="pointer-events-auto inline-flex items-center gap-2.5 px-4 py-2 rounded-full border border-[#161614]/20 bg-[#FAF8F4]/90 text-[12px] tracking-[0.14em] text-[#161614] shadow-sm hover:border-[#9E6240] transition-colors"
            >
              <span>近赏天光装裱</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>

          {activePhoto && (
            <div className="max-w-md bg-[#FAF8F4]/95 backdrop-blur-md border border-[#161614]/15 rounded-2xl px-5 py-4 shadow-[0_14px_36px_rgba(22,22,20,0.08)]">
              <div className="flex items-center gap-3 font-mono text-[11px] tracking-[0.18em] text-[#9E6240]">
                <span>{activePhoto.date}</span>
                <span>·</span>
                <span>{activePhoto.location}</span>
              </div>
              <div className="mt-1 flex items-baseline gap-3">
                <span
                  className="text-[20px] font-normal tracking-[0.06em] text-[#161614]"
                  style={{ fontFamily: "'Noto Serif SC', serif" }}
                >
                  {activePhoto.title}
                </span>
                <span className="font-mono text-[11px] text-[#161614]/55">
                  {activePhoto.camera}
                </span>
              </div>
              <p className="mt-1.5 text-[14px] leading-[1.8] text-[#161614]/80">
                {activePhoto.poeticNote}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Scene 03 天光立体装裱：左画框右纯白实底纸质铭牌栏，0px 压挡 + 12 帧 4x3 矩阵 */}
      {activeScene === 2 && activePhoto && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between px-6 md:px-14 pt-20 pb-24">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[11px] tracking-[0.26em] uppercase text-[#9E6240]">
                SCENE 03 · MUSEUM PASSE-PARTOUT EDITION
              </p>
              <h2
                className="mt-1.5 text-[28px] md:text-[38px] font-light tracking-[0.1em] text-[#161614]"
                style={{ fontFamily: "'Noto Serif SC', serif" }}
              >
                天光立体装裱
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onSceneChange(0)}
              className="pointer-events-auto px-4 py-2 rounded-full border border-[#161614]/20 bg-[#FAF8F4]/90 text-[12px] tracking-[0.14em] text-[#161614] hover:border-[#9E6240] transition-colors"
            >
              回到液态雕塑
            </button>
          </div>

          <div className="flex justify-end pr-0 md:pr-16">
            <div className="w-full max-w-[360px] bg-[#FAF8F4]/95 border border-[#161614]/15 rounded-2xl px-6 py-5 pointer-events-auto shadow-[0_18px_46px_rgba(22,22,20,0.09)]">
              <p className="font-mono text-[11px] tracking-[0.22em] text-[#9E6240]">
                ARCHIVE NO. {String((selectedIdx % photos.length) + 1).padStart(2, '0')} · {activePhoto.date}
              </p>
              <h3
                className="mt-1.5 text-[25px] font-normal tracking-[0.06em] text-[#161614]"
                style={{ fontFamily: "'Noto Serif SC', serif" }}
              >
                {activePhoto.title}
              </h3>
              <p className="mt-2.5 text-[14px] leading-[1.82] text-[#161614]/80">
                {activePhoto.poeticNote}
              </p>
              <div className="mt-4 pt-3 border-t border-[#161614]/10 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-[#161614]/60">
                <span>{activePhoto.camera}</span>
                <span>{activePhoto.lens}</span>
                <span>{activePhoto.aperture}</span>
                <span>{activePhoto.iso}</span>
              </div>

              {/* 完整 12 帧对称 4x3 缩略矩阵 */}
              <div className="mt-4 grid grid-cols-4 gap-1.5">
                {photos.slice(0, 12).map((p, idx) => {
                  const active = idx === selectedIdx % photos.length;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedIdx(idx);
                        onSound('ivory-chime', 0.55);
                      }}
                      aria-label={`装裱展示 ${p.title}`}
                      className={`aspect-[4/3] rounded overflow-hidden border transition-all ${
                        active
                          ? 'border-[#9E6240] ring-1 ring-[#9E6240] opacity-100'
                          : 'border-[#161614]/15 opacity-60 hover:opacity-100'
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
