import http from 'node:http';
import os from 'node:os';
import crypto from 'node:crypto';
import QRCode from 'qrcode';

export interface SyncedPhotoPayload {
  id: string;
  filename: string;
  previewDataUrl: string;
  thumbDataUrl?: string;
  /** 手机端附带原图前 128KB 字节流（base64），由桌面端无损解析真实 EXIF / GPS / 机身参数 */
  exifHeaderBase64?: string;
  exif?: {
    capturedAt?: string;
    width?: number;
    height?: number;
    cameraMake?: string;
    cameraModel?: string;
    focalLength35mm?: number;
    aperture?: number;
    shutterSpeed?: string;
    iso?: number;
    gps?: { lat: number; lng: number };
    hasCameraExif?: boolean;
  };
}

export interface LanSyncSessionInfo {
  url: string;
  qrDataUrl: string;
  ip: string;
  port: number;
  token: string;
  receivedCount: number;
}

/** 扫描本机可用局域网 IPv4（跳过 loopback 与常见虚拟网卡） */
function getLanIpAddress(): string {
  const nets = os.networkInterfaces();
  const candidates: Array<{ name: string; addr: string; score: number }> = [];

  for (const [name, list] of Object.entries(nets)) {
    if (!list) continue;
    for (const info of list) {
      if (info.family !== 'IPv4' || info.internal) continue;
      const lower = name.toLowerCase();
      if (
        lower.includes('virtual') ||
        lower.includes('vmware') ||
        lower.includes('vbox') ||
        lower.includes('hyper-v') ||
        lower.includes('docker') ||
        lower.includes('wsl') ||
        lower.includes('loopback')
      ) {
        continue;
      }
      let score = 1;
      if (lower.includes('wi-fi') || lower.includes('wlan') || lower.includes('无线')) {
        score = 5;
      } else if (lower.includes('ethernet') || lower.includes('以太网')) {
        score = 4;
      }
      if (info.address.startsWith('192.168.')) score += 3;
      else if (info.address.startsWith('10.')) score += 2;
      candidates.push({ name, addr: info.address, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.addr ?? '127.0.0.1';
}

/** 内嵌零外链高颜值手机扫码上传页（手机浏览器本地压缩并批量直传电脑） */
function buildMobileSyncHtml(token: string): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0,viewport-fit=cover" />
<title>LumenYear · 局域网直传</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    min-height: 100vh; background: #09090B; color: #F2EDE4;
    font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    padding: 28px 20px; text-align: center;
  }
  .eyebrow { font-family: monospace; font-size: 11px; letter-spacing: .28em; color: #9E978B; }
  h1 { font-size: 36px; font-weight: 300; margin: 14px 0 10px; letter-spacing: .04em; }
  .sub { font-size: 13px; color: #9E978B; line-height: 1.6; max-width: 300px; }
  .card {
    margin-top: 30px; width: 100%; max-width: 360px;
    border: 1px solid rgba(242,237,228,.14); border-radius: 20px;
    padding: 24px 20px; background: rgba(24,23,27,.72);
  }
  .btn {
    width: 100%; padding: 15px; border-radius: 999px; border: none;
    background: #F2EDE4; color: #09090B; font-size: 15px; font-weight: 600;
    cursor: pointer; margin-top: 10px;
  }
  .btn-ghost {
    background: transparent; color: #C8A878; border: 1px solid rgba(200,168,120,.4);
  }
  .btn:disabled { opacity: .4; }
  .status { margin-top: 18px; font-family: monospace; font-size: 12px; color: #C8A878; }
  .bar { margin-top: 12px; height: 3px; width: 100%; background: rgba(255,255,255,.1); border-radius: 99px; overflow: hidden; }
  .fill { height: 100%; width: 0%; background: #C8A878; transition: width .2s ease; }
  input[type=file] { display: none; }
</style>
</head>
<body>
  <div class="eyebrow">LUMENYEAR · LAN SYNC</div>
  <h1>光年纪</h1>
  <p class="sub">同一 Wi-Fi 下直传电脑，不经过任何云端服务器。</p>
  <div class="card">
    <input id="picker" type="file" multiple accept="image/*" />
    <button class="btn" id="pick-btn">选择手机相册照片</button>
    <button class="btn btn-ghost" id="done-btn" disabled>完成并在电脑生成</button>
    <div class="status" id="status">READY · TOKEN ${token}</div>
    <div class="bar"><div class="fill" id="fill"></div></div>
  </div>
<script>
const TOKEN = ${JSON.stringify(token)};
const picker = document.getElementById('picker');
const pickBtn = document.getElementById('pick-btn');
const doneBtn = document.getElementById('done-btn');
const statusEl = document.getElementById('status');
const fillEl = document.getElementById('fill');
let sent = 0;

pickBtn.onclick = () => picker.click();

async function compress(file, maxEdge, quality) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height, 1));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  const out = c.toDataURL('image/jpeg', quality);
  const origW = bmp.width, origH = bmp.height;
  bmp.close?.();
  return { url: out, w: origW, h: origH };
}

async function readHeaderBase64(file) {
  try {
    const slice = file.slice(0, 131072);
    const buf = await slice.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let bin = '';
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + step)));
    }
    return btoa(bin);
  } catch {
    return '';
  }
}

picker.onchange = async () => {
  const files = Array.from(picker.files || []);
  if (!files.length) return;
  pickBtn.disabled = true;
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    try {
      const [preview, thumb, exifHeaderBase64] = await Promise.all([
        compress(f, 960, 0.82),
        compress(f, 240, 0.72),
        readHeaderBase64(f)
      ]);
      const payload = {
        id: 'lan-' + Date.now() + '-' + i,
        filename: f.name,
        previewDataUrl: preview.url,
        thumbDataUrl: thumb.url,
        exifHeaderBase64,
        exif: {
          capturedAt: new Date(f.lastModified || Date.now()).toISOString(),
          width: preview.w,
          height: preview.h,
          hasCameraExif: false
        }
      };
      const res = await fetch('/api/upload?token=' + encodeURIComponent(TOKEN), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) sent++;
    } catch {}
    const pct = Math.round(((i + 1) / files.length) * 100);
    fillEl.style.width = pct + '%';
    statusEl.textContent = 'SYNCED ' + sent + ' / ' + files.length;
  }
  pickBtn.disabled = false;
  doneBtn.disabled = sent === 0;
  statusEl.textContent = 'DONE · ' + sent + ' FRAMES SENT';
  picker.value = '';
};

doneBtn.onclick = async () => {
  doneBtn.disabled = true;
  await fetch('/api/finish?token=' + encodeURIComponent(TOKEN), { method: 'POST' });
  statusEl.textContent = '已通知电脑端开始生成年终总结 ✓';
};
</script>
</body>
</html>`;
}

export class LanSyncServer {
  private server: http.Server | null = null;
  private token = '';
  private ip = '127.0.0.1';
  private port = 0;
  private receivedCount = 0;

  public async start(handlers: {
    onPhoto: (photo: SyncedPhotoPayload) => void;
    onFinish: () => void;
  }): Promise<LanSyncSessionInfo> {
    await this.stop();
    this.token = crypto.randomBytes(3).toString('hex').toUpperCase();
    this.ip = getLanIpAddress();
    this.receivedCount = 0;

    this.server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url ?? '/', 'http://localhost');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      if (reqUrl.pathname === '/api/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, receivedCount: this.receivedCount }));
        return;
      }

      if (reqUrl.pathname === '/sync' && req.method === 'GET') {
        const html = buildMobileSyncHtml(this.token);
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
        return;
      }

      if (reqUrl.pathname === '/api/upload' && req.method === 'POST') {
        const t = reqUrl.searchParams.get('token') ?? '';
        if (t !== this.token) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'invalid token' }));
          return;
        }
        let body = '';
        let aborted = false;
        req.on('data', (chunk) => {
          body += chunk.toString();
          if (body.length > 20 * 1024 * 1024) {
            aborted = true;
            res.writeHead(413);
            res.end();
            req.destroy();
          }
        });
        req.on('end', () => {
          if (aborted) return;
          try {
            const payload = JSON.parse(body) as SyncedPhotoPayload;
            if (!payload.filename || !payload.previewDataUrl) {
              res.writeHead(400);
              res.end(JSON.stringify({ error: 'invalid payload' }));
              return;
            }
            this.receivedCount += 1;
            handlers.onPhoto(payload);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, receivedCount: this.receivedCount }));
          } catch {
            res.writeHead(400);
            res.end(JSON.stringify({ error: 'malformed json' }));
          }
        });
        return;
      }

      if (reqUrl.pathname === '/api/finish' && req.method === 'POST') {
        const t = reqUrl.searchParams.get('token') ?? '';
        if (t !== this.token) {
          res.writeHead(403);
          res.end();
          return;
        }
        handlers.onFinish();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      res.writeHead(404);
      res.end('Not Found');
    });

    await new Promise<void>((resolve, reject) => {
      this.server!.once('error', reject);
      this.server!.listen(0, '0.0.0.0', () => {
        const addr = this.server!.address();
        if (addr && typeof addr === 'object') {
          this.port = addr.port;
        }
        resolve();
      });
    });

    const url = `http://${this.ip}:${this.port}/sync?token=${this.token}`;
    const qrDataUrl = await QRCode.toDataURL(url, {
      width: 320,
      margin: 1,
      color: { dark: '#09090B', light: '#FFFFFF' },
    });

    return {
      url,
      qrDataUrl,
      ip: this.ip,
      port: this.port,
      token: this.token,
      receivedCount: this.receivedCount,
    };
  }

  public async stop(): Promise<void> {
    if (!this.server) return;
    const srv = this.server;
    this.server = null;
    await new Promise<void>((resolve) => srv.close(() => resolve()));
  }
}
