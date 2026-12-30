import React, { useCallback } from 'react';
import { prefersReducedMotion } from '../services/springPhysics';

interface LiquidGlassProps extends React.HTMLAttributes<HTMLElement> {
  /** regular：常规导航/工具条；clear：全屏媒体/暗房上的通透水滴控层 */
  variant?: 'regular' | 'clear';
  /** 强制暗色曜石水晶语义（如全屏摄影幕 / 3D WebGL 幕） */
  dark?: boolean;
  /** 渲染标签类型，保持语义化 HTML */
  as?: 'div' | 'nav' | 'header' | 'aside';
}

/**
 * Apple Liquid Glass 轻量光学超材料容器（严守双层分离铁律，仅用于顶层控层）
 * - 零 React 重渲染、零常驻 rAF：仅在 pointermove 时写入自身 CSS 变量 --lg-x / --lg-y
 * - 驱动 ::before 140px 单光源水银高光点随指针轻柔流动
 * - 自动尊重 prefers-reduced-motion 与 prefers-reduced-transparency
 */
export const LiquidGlass = React.forwardRef<HTMLElement, LiquidGlassProps>(
  (
    {
      variant = 'regular',
      dark = false,
      as = 'div',
      className = '',
      onPointerMove,
      children,
      ...rest
    },
    ref
  ) => {
    const handlePointerMove = useCallback(
      (e: React.PointerEvent<HTMLElement>) => {
        if (!prefersReducedMotion()) {
          const rect = e.currentTarget.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const px = ((e.clientX - rect.left) / rect.width) * 100;
            const py = ((e.clientY - rect.top) / rect.height) * 100;
            e.currentTarget.style.setProperty('--lg-x', `${px.toFixed(1)}%`);
            e.currentTarget.style.setProperty('--lg-y', `${py.toFixed(1)}%`);
          }
        }
        onPointerMove?.(e);
      },
      [onPointerMove]
    );

    const glassClass =
      variant === 'clear'
        ? dark
          ? 'liquid-glass-clear liquid-glass-dark'
          : 'liquid-glass-clear'
        : dark
          ? 'liquid-glass liquid-glass-dark'
          : 'liquid-glass';

    const Tag = as as React.ElementType;

    return (
      <Tag
        ref={ref}
        onPointerMove={handlePointerMove}
        className={`${glassClass} ${className}`}
        {...rest}
      >
        {children}
      </Tag>
    );
  }
);

LiquidGlass.displayName = 'LiquidGlass';
