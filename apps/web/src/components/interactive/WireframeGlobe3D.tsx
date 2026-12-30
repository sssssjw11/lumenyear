import React, { useEffect, useRef } from 'react';
import type { CityStop } from '@lumenyear/core';
import { WORLD_LAND_DOTS } from './worldDotAtlas';
import {
  latLngToVec3,
  prefersReducedMotion,
  slerpVec3,
} from '../../services/springPhysics';
import { soundscape } from '../../services/SoundscapeEngine';

interface WireframeGlobe3DProps {
  cities: CityStop[];
  selectedCityName: string;
  onSelectCity: (city: CityStop) => void;
}

/**
 * 天文台级 3D 菲涅耳星轨地球仪（球面角动量惯性甩转 + 真实三维向量 Great-Circle Slerp 大圆航线 + 离线世界陆地微点阵）
 */
export const WireframeGlobe3D: React.FC<WireframeGlobe3DProps> = ({
  cities,
  selectedCityName,
  onSelectCity,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetRotRef = useRef<{ lng: number; lat: number } | null>(null);
  const rotRef = useRef({
    lng: cities[0] ? (-cities[0].lng * Math.PI) / 180 : -2.05,
    lat: cities[0] ? ((cities[0].lat * Math.PI) / 180) * 0.78 : 0.45,
    velLng: 0,
    velLat: 0,
  });

  useEffect(() => {
    const c = cities.find((x) => x.name === selectedCityName);
    if (!c) return;
    rotRef.current.velLng = 0;
    rotRef.current.velLat = 0;
    targetRotRef.current = {
      lng: (-c.lng * Math.PI) / 180,
      lat: Math.max(-1.05, Math.min(1.05, ((c.lat * Math.PI) / 180) * 0.78)),
    };
  }, [selectedCityName, cities]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = prefersReducedMotion();

    const size = 460;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = size / 2;
    const cy = size / 2;
    const R = 186;

    // 预计算城市三维单位球面向量，供真实大圆 Slerp 航线高效绘制
    const cityVecs = cities.map((c) => latLngToVec3(c.lat, c.lng));

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let movedPx = 0;
    let animT = 0;
    let hoverCityName = '';
    let hitNodes: Array<{ x: number; y: number; city: CityStop }> = [];

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      movedPx = 0;
      targetRotRef.current = null;
      rotRef.current.velLng = 0;
      rotRef.current.velLat = 0;
      canvas.setPointerCapture?.(e.pointerId);
    };

    const onMove = (e: PointerEvent) => {
      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        movedPx += Math.hypot(dx, dy);
        const dLng = dx * 0.0075;
        const dLat = dy * 0.0065;
        rotRef.current.lng += dLng;
        rotRef.current.lat = Math.max(
          -1.15,
          Math.min(1.15, rotRef.current.lat + dLat)
        );
        // 注入真实球面角动量（rad/s）
        rotRef.current.velLng = Math.max(-4.5, Math.min(4.5, dLng * 52));
        rotRef.current.velLat = Math.max(-3.0, Math.min(3.0, dLat * 48));
        lastX = e.clientX;
        lastY = e.clientY;
        return;
      }

      // 悬停命中城市节点磁吸高亮
      const rect = canvas.getBoundingClientRect();
      if (
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom
      ) {
        const px = ((e.clientX - rect.left) / rect.width) * size;
        const py = ((e.clientY - rect.top) / rect.height) * size;
        let found = '';
        for (const n of hitNodes) {
          if (Math.hypot(px - n.x, py - n.y) < 18) {
            found = n.city.name;
            break;
          }
        }
        hoverCityName = found;
      } else {
        hoverCityName = '';
      }
    };

    const onUp = (e: PointerEvent) => {
      dragging = false;
      if (movedPx < 8) {
        const rect = canvas.getBoundingClientRect();
        const px = ((e.clientX - rect.left) / rect.width) * size;
        const py = ((e.clientY - rect.top) / rect.height) * size;
        for (const n of hitNodes) {
          if (Math.hypot(px - n.x, py - n.y) < 22) {
            soundscape.playChime(3);
            onSelectCity(n.city);
            break;
          }
        }
      }
    };

    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    canvas.addEventListener('pointerup', onUp);

    const projVec3 = (v: [number, number, number], elev = 1) => {
      const cosLng = Math.cos(rotRef.current.lng);
      const sinLng = Math.sin(rotRef.current.lng);
      const rx = v[0] * cosLng + v[2] * sinLng;
      const rz0 = -v[0] * sinLng + v[2] * cosLng;
      const ry0 = v[1];
      const cosLat = Math.cos(rotRef.current.lat);
      const sinLat = Math.sin(rotRef.current.lat);
      const ry = ry0 * cosLat - rz0 * sinLat;
      const rz = ry0 * sinLat + rz0 * cosLat;
      return { sx: cx + rx * R * elev, sy: cy - ry * R * elev, z: rz };
    };

    const proj = (latDeg: number, lngDeg: number, elev = 1) =>
      projVec3(latLngToVec3(latDeg, lngDeg), elev);

    let raf = 0;
    let lastTs = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      if (!reducedMotion) animT += dt * 0.45;

      if (!dragging) {
        if (targetRotRef.current) {
          const ease = 1 - Math.exp(-5.4 * dt);
          rotRef.current.lng +=
            (targetRotRef.current.lng - rotRef.current.lng) * ease;
          rotRef.current.lat +=
            (targetRotRef.current.lat - rotRef.current.lat) * ease;
          if (
            Math.abs(targetRotRef.current.lng - rotRef.current.lng) < 0.002 &&
            Math.abs(targetRotRef.current.lat - rotRef.current.lat) < 0.002
          ) {
            targetRotRef.current = null;
          }
        } else if (!reducedMotion) {
          // 球面双轴角动量惯性滑行 + 缓缓回归天文台微速自转
          const damp = Math.exp(-3.1 * dt);
          rotRef.current.velLng *= damp;
          rotRef.current.velLat *= damp;
          rotRef.current.lng += rotRef.current.velLng * dt + 0.09 * dt;
          rotRef.current.lat = Math.max(
            -1.12,
            Math.min(1.12, rotRef.current.lat + rotRef.current.velLat * dt)
          );
        }
      }

      ctx.clearRect(0, 0, size, size);

      // 菲涅耳外层大气辉光
      const halo = ctx.createRadialGradient(
        cx,
        cy,
        R * 0.88,
        cx,
        cy,
        R * 1.22
      );
      halo.addColorStop(0, 'rgba(130, 178, 240, 0.24)');
      halo.addColorStop(0.55, 'rgba(72, 118, 210, 0.09)');
      halo.addColorStop(1, 'rgba(7, 13, 31, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.22, 0, Math.PI * 2);
      ctx.fill();

      // 外围天文台赤道细环与精密 24 分度短线
      ctx.beginPath();
      ctx.arc(cx, cy, R + 16, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(184, 212, 248, 0.12)';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      for (let k = 0; k < 24; k++) {
        const a = (k * 15 * Math.PI) / 180;
        const r1 = R + 16;
        const r2 = R + (k % 6 === 0 ? 22 : 19);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
        ctx.strokeStyle =
          k % 6 === 0
            ? 'rgba(235, 208, 150, 0.36)'
            : 'rgba(184, 212, 248, 0.16)';
        ctx.lineWidth = k % 6 === 0 ? 1 : 0.7;
        ctx.stroke();
      }

      // 深邃球体主体与菲涅耳边缘反光
      const sphere = ctx.createRadialGradient(
        cx - 64,
        cy - 70,
        18,
        cx,
        cy,
        R
      );
      sphere.addColorStop(0, 'rgba(54, 96, 178, 0.62)');
      sphere.addColorStop(0.58, 'rgba(18, 36, 84, 0.84)');
      sphere.addColorStop(0.92, 'rgba(10, 20, 52, 0.95)');
      sphere.addColorStop(1, 'rgba(148, 196, 255, 0.36)');
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fillStyle = sphere;
      ctx.fill();
      ctx.strokeStyle = 'rgba(196, 222, 255, 0.36)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // 极细腻实线经纬网
      ctx.lineWidth = 0.6;
      for (let lat = -60; lat <= 60; lat += 30) {
        ctx.beginPath();
        let started = false;
        for (let lng = -180; lng <= 180; lng += 4) {
          const p = proj(lat, lng);
          if (p.z > 0) {
            if (!started) {
              ctx.moveTo(p.sx, p.sy);
              started = true;
            } else ctx.lineTo(p.sx, p.sy);
          } else started = false;
        }
        ctx.strokeStyle =
          lat === 0
            ? 'rgba(208, 228, 255, 0.22)'
            : 'rgba(186, 214, 250, 0.11)';
        ctx.stroke();
      }

      for (let lng = -180; lng < 180; lng += 30) {
        ctx.beginPath();
        let started = false;
        for (let lat = -84; lat <= 84; lat += 4) {
          const p = proj(lat, lng);
          if (p.z > 0) {
            if (!started) {
              ctx.moveTo(p.sx, p.sy);
              started = true;
            } else ctx.lineTo(p.sx, p.sy);
          } else started = false;
        }
        ctx.strokeStyle = 'rgba(186, 214, 250, 0.11)';
        ctx.stroke();
      }

      // 离线真实世界陆地星光微点阵
      for (let i = 0; i < WORLD_LAND_DOTS.length; i++) {
        const [lat, lng] = WORLD_LAND_DOTS[i];
        const p = proj(lat, lng, 1.003);
        if (p.z > 0.04) {
          const alpha = 0.16 + Math.pow(p.z, 0.7) * 0.44;
          const rad = 1.15 + p.z * 0.75;
          ctx.fillStyle = `rgba(202, 228, 255, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 城市间真实三维球面大圆航迹（Great-Circle Slerp）
      if (cities.length >= 2) {
        for (let i = 1; i < cities.length; i++) {
          const va = cityVecs[i - 1];
          const vb = cityVecs[i];
          const isLinked =
            cities[i - 1].name === selectedCityName ||
            cities[i].name === selectedCityName;
          ctx.beginPath();
          let started = false;
          const samples = 32;
          for (let s = 0; s <= samples; s++) {
            const t = s / samples;
            const v = slerpVec3(va, vb, t);
            const lift = 1 + Math.sin(t * Math.PI) * 0.13;
            const p = projVec3(v, lift);
            if (p.z > -0.02) {
              if (!started) {
                ctx.moveTo(p.sx, p.sy);
                started = true;
              } else ctx.lineTo(p.sx, p.sy);
            } else started = false;
          }
          ctx.strokeStyle = isLinked
            ? 'rgba(235, 208, 150, 0.9)'
            : 'rgba(164, 212, 255, 0.44)';
          ctx.lineWidth = isLinked ? 1.55 : 0.95;
          ctx.stroke();
        }

        // 沿真实大圆弧顶飞行的流光星点
        if (!reducedMotion) {
          const legIdx = Math.floor(animT * 0.65) % (cities.length - 1);
          const legT = (animT * 0.65) % 1;
          const vStar = slerpVec3(cityVecs[legIdx], cityVecs[legIdx + 1], legT);
          const star = projVec3(vStar, 1 + Math.sin(legT * Math.PI) * 0.14);
          if (star.z > 0) {
            ctx.save();
            ctx.shadowColor = '#F2D69B';
            ctx.shadowBlur = 12;
            ctx.fillStyle = '#FFF9E8';
            ctx.beginPath();
            ctx.arc(star.sx, star.sy, 2.9, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }

      // 城市发光节点与悬停磁吸光圈
      hitNodes = [];
      const visible = cities
        .map((c, idx) => ({ city: c, ...projVec3(cityVecs[idx], 1.01) }))
        .filter((n) => n.z > 0.08);

      for (const n of visible) {
        const active = n.city.name === selectedCityName;
        const hovered = n.city.name === hoverCityName;
        hitNodes.push({ x: n.sx, y: n.sy, city: n.city });
        if (active || hovered) {
          const pulseR = (active ? 10 : 8) + Math.sin(animT * 5) * 2.2;
          ctx.beginPath();
          ctx.arc(n.sx, n.sy, pulseR, 0, Math.PI * 2);
          ctx.strokeStyle = active
            ? 'rgba(235, 208, 150, 0.65)'
            : 'rgba(184, 224, 255, 0.55)';
          ctx.lineWidth = 1.05;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(n.sx, n.sy, active ? 4.4 : hovered ? 3.6 : 2.7, 0, Math.PI * 2);
        ctx.fillStyle = active ? '#F5DFA8' : 'rgba(184, 224, 255, 0.9)';
        ctx.fill();
      }

      // 克制稀疏地标标注
      const prioritized = [...visible].sort((a, b) => {
        if (a.city.name === selectedCityName) return -1;
        if (b.city.name === selectedCityName) return 1;
        if (a.city.name === hoverCityName) return -1;
        if (b.city.name === hoverCityName) return 1;
        return b.z - a.z;
      });
      const placed: Array<{ x: number; y: number }> = [];
      for (const n of prioritized) {
        const active = n.city.name === selectedCityName;
        const hovered = n.city.name === hoverCityName;
        const lx = n.sx;
        const ly = n.sy - (active ? 16 : 12);
        if (
          !active &&
          !hovered &&
          (placed.length >= 4 ||
            placed.some((p) => Math.hypot(p.x - lx, p.y - ly) < 70))
        ) {
          continue;
        }
        placed.push({ x: lx, y: ly });

        ctx.font =
          active || hovered
            ? '500 12px "Noto Serif SC", "Songti SC", serif'
            : '400 10.5px "Plus Jakarta Sans", "Noto Sans SC", sans-serif';
        const metrics = ctx.measureText(n.city.name);
        const padX = active ? 9 : 6;
        const boxW = metrics.width + padX * 2;
        const boxH = active ? 22 : 18;

        ctx.fillStyle = active
          ? 'rgba(12, 22, 52, 0.9)'
          : 'rgba(10, 18, 44, 0.62)';
        ctx.beginPath();
        ctx.roundRect(lx - boxW / 2, ly - boxH + 4, boxW, boxH, 999);
        ctx.fill();
        if (active || hovered) {
          ctx.strokeStyle = active
            ? 'rgba(235, 208, 150, 0.58)'
            : 'rgba(184, 224, 255, 0.45)';
          ctx.lineWidth = 0.85;
          ctx.stroke();
        }
        ctx.textAlign = 'center';
        ctx.fillStyle = active ? '#F7E7C0' : 'rgba(226, 238, 255, 0.88)';
        ctx.fillText(n.city.name, lx, ly - (active ? 3 : 2));
      }

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
    };
  }, [cities, selectedCityName, onSelectCity]);

  return (
    <div
      data-cursor="甩转"
      data-cursor-mode="grab"
      className="relative flex items-center justify-center select-none"
    >
      <canvas
        ref={canvasRef}
        className="h-[310px] w-[310px] cursor-grab active:cursor-grabbing sm:h-[430px] sm:w-[430px]"
      />
    </div>
  );
};
