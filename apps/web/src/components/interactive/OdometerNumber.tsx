import React, { useEffect, useState } from 'react';

interface OdometerNumberProps {
  value: number;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * 机械垂直滚轮数字（精准贴合古典衬线与无衬线字符宽，彻底消除数字间尴尬宽沟）
 */
export const OdometerNumber: React.FC<OdometerNumberProps> = ({
  value,
  className = '',
  style,
}) => {
  const [armed, setArmed] = useState(false);
  const str = String(Math.max(0, Math.round(value)));

  useEffect(() => {
    const id = requestAnimationFrame(() => setArmed(true));
    return () => cancelAnimationFrame(id);
  }, [value]);

  return (
    <span
      className={`inline-flex items-baseline leading-none ${className}`}
      style={{
        ...style,
        fontFeatureSettings: '"lnum" 1',
      }}
      aria-label={str}
    >
      {str.split('').map((ch, idx) => {
        const digit = Number(ch);
        if (Number.isNaN(digit)) {
          return <span key={idx}>{ch}</span>;
        }
        const targetY = armed ? -(digit * 10) : 0;
        const delay = idx * 65;
        // 针对古典衬线数字比例调校格宽：1 更纤窄，0/8 略舒展，告别固定 0.62em 宽沟
        const charWidth =
          ch === '1' ? '0.38em' : ch === '0' || ch === '8' ? '0.54em' : '0.49em';

        return (
          <span
            key={`${idx}-${str.length}`}
            className="relative inline-block h-[1.04em] overflow-hidden text-center"
            style={{ width: charWidth }}
          >
            <span
              className="flex flex-col transition-transform duration-[1080ms]"
              style={{
                transform: `translateY(${targetY}%)`,
                transitionTimingFunction: 'cubic-bezier(0.18, 0.9, 0.24, 1)',
                transitionDelay: `${delay}ms`,
              }}
            >
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <span key={n} className="block h-[1.04em] leading-[1.04em]">
                  {n}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
};
