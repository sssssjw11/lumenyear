import { useEffect, type RefObject } from 'react';
import { prefersReducedMotion } from './springPhysics';

/**
 * 精密磁吸微交互（仅桌面精细指针启用，自动尊重 prefers-reduced-motion）
 * 在元素包围盒外扩 12px 范围内按相对中心偏移施加轻柔阻尼位移，离开时弹性复位
 */
export function useMagnetic<T extends HTMLElement>(
  ref: RefObject<T | null>,
  strength = 0.18
): void {
  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    if (!window.matchMedia?.('(pointer: fine)').matches) return;

    const pad = 12;

    const onMove = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      const inside =
        e.clientX >= rect.left - pad &&
        e.clientX <= rect.right + pad &&
        e.clientY >= rect.top - pad &&
        e.clientY <= rect.bottom + pad;
      if (inside) {
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = (e.clientX - cx) * strength;
        const dy = (e.clientY - cy) * strength;
        el.style.transition = 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;
      } else if (el.style.transform) {
        el.style.transition = 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = '';
      }
    };

    const onLeave = () => {
      if (el.style.transform) {
        el.style.transition = 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = '';
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      el.style.transform = '';
      el.style.transition = '';
    };
  }, [ref, strength]);
}
