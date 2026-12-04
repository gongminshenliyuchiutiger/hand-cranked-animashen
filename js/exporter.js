/**
 * 專案 JSON 匯入／匯出 與 3D 畫面拍照／錄影合成模組
 */

/**
 * 將目前 3D 畫面與可選浮水印（FB 粉專、版權宣告）合成繪製到目標 Canvas
 * 採用與「預覽取景框」完全相同的中心裁切比例（所見即所得）
 * @param {HTMLCanvasElement} targetCanvas
 * @param {HTMLCanvasElement} sourceWebGLCanvas
 * @param {{ showFb: boolean, showCopyright: boolean }} watermarkOpts
 * @param {[string, string, string]} bgColors
 */
export function drawCompositeFrame(
  targetCanvas,
  sourceWebGLCanvas,
  watermarkOpts,
  bgColors = ["#2c2520", "#191512", "#0f0d0b"]
) {
  const w = targetCanvas.width;
  const h = targetCanvas.height;
  const ctx = targetCanvas.getContext("2d");
  if (!ctx) return;

  // 1. 繪製與目前場景一致的背景漸層
  const cx = w * 0.5;
  const cy = h * 0.44;
  const radius = Math.max(w, h) * 0.72;
  const bgGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  bgGrad.addColorStop(0, bgColors[0] || "#2c2520");
  bgGrad.addColorStop(0.58, bgColors[1] || "#191512");
  bgGrad.addColorStop(1, bgColors[2] || "#0f0d0b");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // 2. 與「取景框預覽」完全一致的中心裁切（所見即所得）
  const sw = sourceWebGLCanvas.width || 1;
  const sh = sourceWebGLCanvas.height || 1;
  const targetAspect = w / h;
  const sourceAspect = sw / sh;

  let cropW = sw;
  let cropH = sh;
  let sx = 0;
  let sy = 0;

  if (sourceAspect > targetAspect) {
    // 來源較寬：裁切左右，保留高度
    cropH = sh;
    cropW = sh * targetAspect;
    sx = (sw - cropW) / 2;
  } else {
    // 來源較高：裁切上下，保留寬度
    cropW = sw;
    cropH = sw / targetAspect;
    sy = (sh - cropH) / 2;
  }

  ctx.drawImage(sourceWebGLCanvas, sx, sy, cropW, cropH, 0, 0, w, h);

  // 3. 繪製底部可選浮水印（FB 粉絲專頁 ICON + 快樂鯉魚秋老虎 / Copyright）
  const hasAnyWatermark = watermarkOpts.showFb || watermarkOpts.showCopyright;
  if (!hasAnyWatermark) return;

  const baseUnit = Math.min(w, h);
  const padBottom = Math.round(baseUnit * 0.028);
  const copyFontSize = Math.max(16, Math.round(baseUnit * 0.022));
  const fbFontSize = Math.max(18, Math.round(baseUnit * 0.025));

  // 底部柔和暗漸層襯底，確保文字永遠清晰可讀
  const fadeH = Math.round(baseUnit * 0.16);
  const fadeGrad = ctx.createLinearGradient(0, h - fadeH, 0, h);
  fadeGrad.addColorStop(0, "rgba(15, 13, 11, 0)");
  fadeGrad.addColorStop(1, "rgba(15, 13, 11, 0.82)");
  ctx.fillStyle = fadeGrad;
  ctx.fillRect(0, h - fadeH, w, fadeH);

  let cursorY = h - padBottom;

  // 3-A. Copyright © Liyuchiutiger Gongminshen（最下方）
  if (watermarkOpts.showCopyright) {
    ctx.save();
    ctx.font = `500 ${copyFontSize}px "Noto Sans TC", sans-serif`;
    ctx.fillStyle = "rgba(235, 223, 208, 0.9)";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText("Copyright © Liyuchiutiger Gongminshen", w / 2, cursorY);
    ctx.restore();
    cursorY -= Math.round(copyFontSize * 1.55);
  }

  // 3-B. FB 粉絲專頁 ICON + 快樂鯉魚秋老虎（在 Copyright 上方）
  if (watermarkOpts.showFb) {
    const labelText = "快樂鯉魚秋老虎";
    const pillPadX = Math.round(fbFontSize * 0.85);
    const pillH = Math.round(fbFontSize * 1.75);
    const iconGap = Math.round(fbFontSize * 0.42);

    ctx.save();
    ctx.font = `700 ${fbFontSize}px "Noto Sans TC", sans-serif`;
    const textW = ctx.measureText(labelText).width;
    const iconW = Math.round(fbFontSize * 1.15);
    const pillW = pillPadX * 2 + iconW + iconGap + textW;
    const pillX = (w - pillW) / 2;
    const pillY = cursorY - pillH;
    const r = pillH / 2;

    // 圓角膠囊背景
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, r);
    ctx.fillStyle = "rgba(24, 119, 242, 0.24)";
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, baseUnit * 0.0022);
    ctx.strokeStyle = "rgba(59, 147, 255, 0.72)";
    ctx.stroke();

    // Font Awesome Facebook 圖示（使用 Font Awesome 6 Brands 字型）
    const centerY = pillY + pillH / 2;
    const iconCenterX = pillX + pillPadX + iconW / 2;

    ctx.font = `400 ${Math.round(fbFontSize * 1.12)}px "Font Awesome 6 Brands"`;
    ctx.fillStyle = "#3b93ff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("\uf09a", iconCenterX, centerY + 1);

    // 粉專名稱文字
    ctx.font = `700 ${fbFontSize}px "Noto Sans TC", sans-serif`;
    ctx.fillStyle = "#eef5ff";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(labelText, pillX + pillPadX + iconW + iconGap, centerY + 1);
    ctx.restore();
  }
}

/**
 * 觸發瀏覽器下載 Blob 或 DataURL
 */
export function triggerDownload(urlOrBlob, filename) {
  const isBlob = urlOrBlob instanceof Blob;
  const href = isBlob ? URL.createObjectURL(urlOrBlob) : urlOrBlob;
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (isBlob) {
    setTimeout(() => URL.revokeObjectURL(href), 3000);
  }
}

/**
 * 產生時間戳記字串 (YYYYMMDD-HHmmss)
 */
export function getTimestamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

/**
 * 錄影控制器（支援自訂輸出尺寸與可選浮水印）
 */
export class VideoRecorderController {
  constructor() {
    this.isRecording = false;
    this.mediaRecorder = null;
    this.chunks = [];
    this.rafId = null;
    this.offscreenCanvas = document.createElement("canvas");
    this.startTime = 0;
    this.mimeType = "video/webm";
  }

  _pickMimeType() {
    const candidates = [
      "video/mp4;codecs=avc1",
      "video/mp4",
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm",
    ];
    for (const mime of candidates) {
      if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    }
    return "video/webm";
  }

  /**
   * 開始錄影
   * @param {object} config
   * @param {number} config.width
   * @param {number} config.height
   * @param {() => HTMLCanvasElement} config.getSourceCanvas
   * @param {() => { showFb: boolean, showCopyright: boolean }} config.getWatermarkOptions
   * @param {(seconds: number) => void} config.onTick
   * @param {(blob: Blob, ext: string) => void} config.onFinished
   */
  start(config) {
    if (this.isRecording) return false;
    if (typeof MediaRecorder === "undefined") return false;

    this.offscreenCanvas.width = config.width;
    this.offscreenCanvas.height = config.height;
    this.chunks = [];
    this.mimeType = this._pickMimeType();

    // 先繪製第一幀避免錄到黑畫面
    drawCompositeFrame(
      this.offscreenCanvas,
      config.getSourceCanvas(),
      config.getWatermarkOptions(),
      config.getBgColors ? config.getBgColors() : undefined
    );

    const stream = this.offscreenCanvas.captureStream(30);
    try {
      this.mediaRecorder = new MediaRecorder(stream, {
        mimeType: this.mimeType,
        videoBitsPerSecond: 6_000_000,
      });
    } catch {
      this.mediaRecorder = new MediaRecorder(stream);
      this.mimeType = this.mediaRecorder.mimeType || "video/webm";
    }

    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        this.chunks.push(e.data);
      }
    };

    this.mediaRecorder.onstop = () => {
      const ext = this.mimeType.includes("mp4") ? "mp4" : "webm";
      const blob = new Blob(this.chunks, { type: this.mimeType });
      this.chunks = [];
      if (config.onFinished) config.onFinished(blob, ext);
    };

    this.isRecording = true;
    this.startTime = performance.now();
    this.mediaRecorder.start(200);

    const renderLoop = () => {
      if (!this.isRecording) return;
      drawCompositeFrame(
        this.offscreenCanvas,
        config.getSourceCanvas(),
        config.getWatermarkOptions(),
        config.getBgColors ? config.getBgColors() : undefined
      );
      if (config.onTick) {
        config.onTick((performance.now() - this.startTime) / 1000);
      }
      this.rafId = requestAnimationFrame(renderLoop);
    };
    this.rafId = requestAnimationFrame(renderLoop);
    return true;
  }

  stop() {
    if (!this.isRecording) return;
    this.isRecording = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
      this.mediaRecorder.stop();
    }
  }
}
