import React, { useEffect, useRef } from 'react';
import { QrCode, Smartphone, Wifi, X } from 'lucide-react';
import type { LanSyncInfo } from '../services/platformBridge';

interface LanSyncModalProps {
  open: boolean;
  isDesktop: boolean;
  info: LanSyncInfo | null;
  receivedCount: number;
  error?: string;
  onClose: () => void;
  onFinishAndBuild: () => void;
  onFallbackFilePick: () => void;
}

/** 原生 <dialog> 局域网同步弹窗（支持 Esc 退出、焦点锁定，统一建筑锐角与策展中文口吻） */
export const LanSyncModal: React.FC<LanSyncModalProps> = ({
  open,
  isDesktop,
  info,
  receivedCount,
  error,
  onClose,
  onFinishAndBuild,
  onFallbackFilePick,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="lumen-dialog w-[min(440px,92vw)]"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="p-6">
        <div className="flex items-center justify-between border-b border-line pb-4">
          <div className="flex items-center gap-2.5">
            <Wifi
              className="h-4 w-4 stroke-[1.5]"
              style={{ color: 'var(--accent-fg)' }}
            />
            <span className="font-display text-lg font-normal tracking-[0.12em] text-ink">
              局域网扫码同步
            </span>
          </div>
          <button
            type="button"
            aria-label="关闭局域网同步"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line text-muted transition hover:border-ink hover:text-ink"
          >
            <X className="h-4 w-4 stroke-[1.5]" />
          </button>
        </div>

        {isDesktop ? (
          <div className="mt-6 flex flex-col items-center text-center">
            {error ? (
              <div className="w-full rounded-[6px] border border-[#B84A39]/40 bg-[#B84A39]/10 px-4 py-3 text-[13px] leading-[1.7] text-[#D97768]">
                {error}
              </div>
            ) : info ? (
              <>
                <div className="rounded-[6px] border border-line bg-[#FAF7F1] p-3.5 shadow-[0_18px_46px_rgba(16,15,20,0.16)]">
                  <img
                    src={info.qrDataUrl}
                    alt="局域网同步二维码"
                    className="h-48 w-48"
                  />
                </div>
                <div className="mt-4 font-mono text-[12px] tracking-[0.12em] text-muted">
                  {info.ip}:{info.port} · 安全口令{' '}
                  <span className="text-ink">{info.token}</span>
                </div>
                <p className="mt-2 text-[14px] font-light leading-[1.75] text-muted">
                  同一无线网络下手机扫码直传，全程局域网离线处理，绝不经过云端。
                </p>

                <div className="mt-5 flex w-full items-center justify-between rounded-[6px] border border-line bg-[var(--bg)] px-4 py-3">
                  <div className="flex items-center gap-2 text-[13px] tracking-[0.08em] text-muted">
                    <Smartphone
                      className="h-4 w-4 stroke-[1.5]"
                      style={{ color: 'var(--accent-fg)' }}
                    />
                    <span>已接收影像</span>
                  </div>
                  <span className="font-mono text-lg text-ink">
                    {receivedCount} 帧
                  </span>
                </div>

                <div className="mt-6 flex w-full gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[44px] flex-1 rounded-[4px] border border-line text-[13px] tracking-[0.12em] text-muted transition hover:border-ink hover:text-ink"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={receivedCount === 0}
                    onClick={onFinishAndBuild}
                    className="min-h-[44px] flex-1 rounded-[4px] bg-[var(--ink)] text-[13px] tracking-[0.12em] text-[var(--bg)] transition hover:opacity-90 disabled:opacity-38"
                  >
                    显影年度画展
                  </button>
                </div>
              </>
            ) : (
              <div className="py-10 text-[14px] tracking-[0.14em] text-muted">
                正在启动本地局域网服务…
              </div>
            )}
          </div>
        ) : (
          <div className="mt-6 flex flex-col items-center text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full border border-line bg-[var(--bg)]">
              <QrCode
                className="h-7 w-7 stroke-[1.4]"
                style={{ color: 'var(--accent-fg)' }}
              />
            </div>
            <h3 className="mt-4 font-display text-xl font-normal tracking-[0.08em] text-ink">
              桌面端局域网直连
            </h3>
            <p className="mt-2 max-w-xs text-[14px] font-light leading-[1.8] text-muted">
              在 Windows 桌面版开启扫码后，手机同一无线网络即可免数据线直传相册；当前浏览器模式可直接选取本地照片。
            </p>
            <div className="mt-6 flex w-full gap-3">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] flex-1 rounded-[4px] border border-line text-[13px] tracking-[0.12em] text-muted transition hover:border-ink hover:text-ink"
              >
                返回
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onFallbackFilePick();
                }}
                className="min-h-[44px] flex-1 rounded-[4px] bg-[var(--ink)] text-[13px] tracking-[0.12em] text-[var(--bg)] transition hover:opacity-90"
              >
                直接选取本地照片
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
};
