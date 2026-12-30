import * as THREE from 'three';
import type { AtelierPhotoItem } from './types';

export interface StudioEnvHandle {
  texture: THREE.Texture;
  dispose: () => void;
}

/** 检测浏览器是否具备可用 WebGL 上下文 */
export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

/** 创建统一高定配置与显存可控的 Three.js WebGLRenderer */
export function createAtelierRenderer(
  canvas: HTMLCanvasElement,
  options?: { alpha?: boolean; exposure?: number; shadows?: boolean }
): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: options?.alpha ?? false,
    powerPreference: 'high-performance',
    stencil: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = options?.exposure ?? 1.08;
  if (options?.shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  return renderer;
}

/**
 * 离线程序化烘焙高反差摄影棚软箱环境贴图（PMREM）
 * 返回带 dispose() 的句柄，确保切宇宙时同步释放 WebGLRenderTarget FBO 零泄漏。
 */
export function createStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  variant: 'prism-noir' | 'atelier-ivory' | 'leica-mechanica'
): StudioEnvHandle {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  if (variant === 'atelier-ivory') {
    envScene.background = new THREE.Color('#F3EFE7');
    // 极亮建筑天窗柔光带（为液态水晶提供锐利白边高光）
    const topStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 4.1, 3.95) })
    );
    topStrip.position.set(0, 9.5, 1.5);
    topStrip.rotation.x = Math.PI / 2;
    envScene.add(topStrip);

    // 暖金建筑斜窗
    const warmWindow = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 13),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.75, 2.15) })
    );
    warmWindow.position.set(11, 2.5, 4);
    warmWindow.lookAt(0, 0, 0);
    envScene.add(warmWindow);

    // 左侧冷白建筑光窗
    const coolWindow = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 13),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.9, 3.15, 3.45) })
    );
    coolWindow.position.set(-11, 3, 3);
    coolWindow.lookAt(0, 0, 0);
    envScene.add(coolWindow);

    // 两条极克制的深炭建筑影带（赋予透明液态玻璃清晰的雕塑折射轮廓与层次）
    const darkArchL = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 14),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.14, 0.13, 0.12) })
    );
    darkArchL.position.set(-6.5, -1, 7.5);
    darkArchL.lookAt(0, 0, 0);
    envScene.add(darkArchL);

    const darkArchR = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 14),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.16, 0.15, 0.14) })
    );
    darkArchR.position.set(6.8, -2, 7.2);
    darkArchR.lookAt(0, 0, 0);
    envScene.add(darkArchR);
  } else if (variant === 'leica-mechanica') {
    envScene.background = new THREE.Color('#0B0D11');
    // 德系精密暗房双弧柔光灯箱（在阳极黑金属与滚花环上拉出锐利工业高光）
    const topBar = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 2.4),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(4.4, 4.5, 4.7) })
    );
    topBar.position.set(0, 8.5, 5.5);
    topBar.lookAt(0, 0, 0);
    envScene.add(topBar);

    const cyanKey = new THREE.Mesh(
      new THREE.PlaneGeometry(7, 11),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 2.9, 3.1) })
    );
    cyanKey.position.set(-10.5, 3.5, 5);
    cyanKey.lookAt(0, 0, 0);
    envScene.add(cyanKey);

    const amberRim = new THREE.Mesh(
      new THREE.PlaneGeometry(5.5, 11),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 1.9, 1.0) })
    );
    amberRim.position.set(10.5, -1.5, 4.5);
    amberRim.lookAt(0, 0, 0);
    envScene.add(amberRim);
  } else {
    // prism-noir 锐利光学狭缝灯管软箱（避免宽面反光将棱镜涂成平塑料色块）
    envScene.background = new THREE.Color('#04060A');
    const whiteBeam = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 0.85),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(5.2, 5.0, 4.6) })
    );
    whiteBeam.position.set(-8, 7.5, 5.5);
    whiteBeam.lookAt(0, 0, 0);
    envScene.add(whiteBeam);

    const goldBeam = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 0.85),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(4.8, 3.2, 1.3) })
    );
    goldBeam.position.set(9, 4.5, 6);
    goldBeam.lookAt(0, 0, 0);
    envScene.add(goldBeam);

    const iceBeam = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 0.35),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 2.2, 2.6) })
    );
    iceBeam.position.set(8.5, -7.5, 4.5);
    iceBeam.lookAt(0, 0, 0);
    envScene.add(iceBeam);

    const coralRim = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 0.75),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(4.0, 1.35, 1.0) })
    );
    coralRim.position.set(-5.5, -7, -3);
    coralRim.lookAt(0, 0, 0);
    envScene.add(coralRim);
  }

  const rt = pmrem.fromScene(envScene, 0.025);
  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material.dispose();
    }
  });
  pmrem.dispose();
  return {
    texture: rt.texture,
    dispose: () => rt.dispose(),
  };
}

/** 创建微米级拉丝阳极氧化金属粗糙度/凹凸贴图 */
export function createBrushedMetalTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y++) {
      const shade = 108 + Math.floor(Math.sin(y * 1.9) * 14 + Math.random() * 28);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, size, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 6);
  return tex;
}

/** 创建白昼美术馆浅暖灰水磨石地面贴图（带细腻天然骨料颗粒） */
export function createTerrazzoTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#EAE4DA';
    ctx.fillRect(0, 0, size, size);
    const chips = ['#DCD4C6', '#CFC5B6', '#C2B49F', '#F4F0E8', '#A89F92'];
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = chips[i % chips.length];
      ctx.globalAlpha = 0.25 + Math.random() * 0.45;
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 0.8 + Math.random() * 2.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + r, y + r * 0.4);
      ctx.lineTo(x + r * 0.3, y + r * 1.2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 极淡建筑地面伸缩缝
    ctx.strokeStyle = 'rgba(22,22,20,0.06)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 7);
  return tex;
}

/** 创建博物馆无酸棉纸微纤维凹凸贴图（Passe-partout 卡纸质感） */
export function createCottonPaperBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 115 + Math.floor(Math.random() * 28);
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  return tex;
}

/** 创建精密镜头侧壁激光蚀刻焦距与光圈刻度环贴图 */
export function createLensScaleTexture(): THREE.CanvasTexture {
  const w = 2048;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#121418';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(242,238,230,0.18)';
    ctx.fillRect(0, 12, w, 2);
    ctx.fillRect(0, h - 14, w, 2);

    for (let i = 0; i < 128; i++) {
      const x = (i / 128) * w;
      const major = i % 8 === 0;
      const mid = i % 4 === 0;
      ctx.fillStyle = major
        ? 'rgba(244,240,232,0.95)'
        : mid
          ? 'rgba(244,240,232,0.56)'
          : 'rgba(244,240,232,0.24)';
      const len = major ? 54 : mid ? 34 : 20;
      ctx.fillRect(x, 34, major ? 3 : 2, len);
    }

    const stops = ['1.4', '2', '2.8', '4', '5.6', '8', '11', '16'];
    ctx.font = '600 46px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    stops.forEach((label, idx) => {
      const x = ((idx + 0.5) / stops.length) * w;
      ctx.fillStyle = label === '1.4' ? '#F05836' : '#F2EDE4';
      ctx.fillText(`f/${label}`, x, 174);
    });

    ctx.font = '500 28px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(240,235,226,0.68)';
    ctx.fillText('APO-SUMMILUX-M  1:1.4/50  ASPH.', w * 0.25, 224);
    ctx.fillText('LUMENYEAR OPTIK · WETZLAR', w * 0.75, 224);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** 创建徕卡级前玉压圈激光蚀刻铭文环贴图（正面直视即可读出精刻型号与焦段） */
export function createLensFrontEngravingTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const cx = size / 2;
    const cy = size / 2;

    // 哑光深黑前组压圈底环（带极细腻同心车削消光纹）
    ctx.beginPath();
    ctx.arc(cx, cy, 488, 0, Math.PI * 2);
    ctx.arc(cx, cy, 344, 0, Math.PI * 2, true);
    ctx.fillStyle = '#111317';
    ctx.fill();

    for (let r = 352; r <= 478; r += 5) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle =
        r % 15 === 0 ? 'rgba(255,250,242,0.06)' : 'rgba(255,250,242,0.025)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 沿圆弧精密激光蚀刻型号与工艺编号
    const drawArcText = (
      text: string,
      radius: number,
      startAngle: number,
      stepAngle: number,
      color: string,
      font: string
    ) => {
      ctx.save();
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < text.length; i++) {
        const a = startAngle + i * stepAngle;
        ctx.save();
        ctx.translate(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
        ctx.rotate(a + Math.PI / 2);
        ctx.fillText(text[i], 0, 0);
        ctx.restore();
      }
      ctx.restore();
    };

    // 顶部红点坐镇正中 -PI/2，左右对称蚀刻型号与焦段，绝不与红点碰撞
    drawArcText(
      'APO-SUMMILUX-M',
      416,
      -Math.PI * 0.92,
      0.068,
      '#EDE7DC',
      '600 28px "JetBrains Mono", monospace'
    );
    drawArcText(
      '1:1.4/50 ASPH.',
      416,
      -Math.PI * 0.36,
      0.068,
      '#EDE7DC',
      '600 28px "JetBrains Mono", monospace'
    );
    drawArcText(
      'LUMENYEAR OPTIK · E49 · NO. 2026',
      416,
      Math.PI * 0.14,
      0.06,
      'rgba(237,231,220,0.75)',
      '500 24px "JetBrains Mono", monospace'
    );

    // 顶部精致朱砂红宝石定位标识与底侧微刻菱形
    ctx.beginPath();
    ctx.arc(cx, cy - 416, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#E64B28';
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 创建渐变兜底纹理，确保照片加载瞬间无黑块闪烁 */
function createFallbackPhotoTexture(hex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 40;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 64, 40);
    g.addColorStop(0, '#1B1D22');
    g.addColorStop(1, hex || '#9E6240');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 40);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 批量异步加载照片纹理，返回立即可用的纹理数组并在加载完成时原位替换图像数据 */
export function loadAtelierPhotoTextures(
  photos: AtelierPhotoItem[],
  renderer: THREE.WebGLRenderer,
  onAnyLoaded?: () => void
): { textures: THREE.Texture[]; cancel: () => void } {
  let cancelled = false;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const textures: THREE.Texture[] = photos.map((p) =>
    createFallbackPhotoTexture(p.accentHex)
  );

  photos.forEach((photo, idx) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const tex = textures[idx];
      tex.image = img;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = maxAniso;
      tex.generateMipmaps = true;
      tex.needsUpdate = true;
      onAnyLoaded?.();
    };
    img.src = photo.src;
  });

  return {
    textures,
    cancel: () => {
      cancelled = true;
    },
  };
}

/** 彻底递归清理场景、几何体、材质、纹理与 PMREM RenderTarget，严防显存泄漏 */
export function disposeThreeResources(
  renderer: THREE.WebGLRenderer | null,
  scene: THREE.Scene | null,
  extraTextures: (THREE.Texture | null | undefined)[] = [],
  envHandle?: StudioEnvHandle | null
): void {
  const disposedTex = new Set<THREE.Texture>();
  const disposeTex = (t: unknown) => {
    if (t instanceof THREE.Texture && !disposedTex.has(t)) {
      disposedTex.add(t);
      t.dispose();
    }
  };

  if (scene) {
    scene.traverse((obj) => {
      if (
        obj instanceof THREE.Mesh ||
        obj instanceof THREE.Points ||
        obj instanceof THREE.Line ||
        obj instanceof THREE.LineSegments
      ) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material)
          ? obj.material
          : [obj.material];
        for (const mat of mats) {
          if (!mat) continue;
          for (const key of Object.keys(mat)) {
            disposeTex((mat as unknown as Record<string, unknown>)[key]);
          }
          if (mat instanceof THREE.ShaderMaterial && mat.uniforms) {
            for (const u of Object.values(mat.uniforms)) {
              disposeTex(u?.value);
            }
          }
          mat.dispose();
        }
      }
    });
    if (scene.environment) disposeTex(scene.environment);
    if (scene.background instanceof THREE.Texture) disposeTex(scene.background);
  }

  for (const t of extraTextures) disposeTex(t);
  envHandle?.dispose();
  renderer?.dispose();
}
