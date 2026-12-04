/**
 * 內建預設循環動畫產生器
 * 使用 Canvas 2D 繪製高解析度手繪感翻頁畫格：
 * 1. 「飛翔小鳥」— 致敬經典木製手搖動畫機說明書範例
 * 2. 「躍水鯉魚」— 致敬快樂鯉魚秋老虎
 */

const FRAME_SIZE = 512;

/**
 * 繪製溫暖紙張底紋與復古邊框
 */
function drawPaperBase(ctx, bgTop, bgBottom, frameIndex, totalFrames) {
  const grad = ctx.createLinearGradient(0, 0, 0, FRAME_SIZE);
  grad.addColorStop(0, bgTop);
  grad.addColorStop(1, bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FRAME_SIZE, FRAME_SIZE);

  // 細微紙張纖維點綴
  ctx.fillStyle = "rgba(95, 70, 40, 0.035)";
  for (let i = 0; i < 90; i++) {
    const rx = ((frameIndex * 73 + i * 97) % FRAME_SIZE);
    const ry = ((frameIndex * 41 + i * 131) % FRAME_SIZE);
    ctx.fillRect(rx, ry, 3, 2);
  }

  // 復古畫格邊框
  ctx.strokeStyle = "rgba(65, 45, 28, 0.22)";
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, FRAME_SIZE - 28, FRAME_SIZE - 28);

  // 角落頁碼印記
  ctx.fillStyle = "rgba(70, 52, 36, 0.45)";
  ctx.font = "bold 20px 'JetBrains Mono', monospace";
  ctx.textAlign = "right";
  ctx.fillText(
    `${String(frameIndex + 1).padStart(2, "0")}/${String(totalFrames).padStart(2, "0")}`,
    FRAME_SIZE - 28,
    FRAME_SIZE - 28
  );
}

/**
 * 範例 1：飛翔小鳥（16 格無縫循環）
 */
export function generateBirdPreset(totalFrames = 16) {
  const frames = [];

  for (let i = 0; i < totalFrames; i++) {
    const canvas = document.createElement("canvas");
    canvas.width = FRAME_SIZE;
    canvas.height = FRAME_SIZE;
    const ctx = canvas.getContext("2d");

    const t = i / totalFrames;
    const phase = t * Math.PI * 2;

    drawPaperBase(ctx, "#fdf7ec", "#f3e3c9", i, totalFrames);

    // 太陽與溫暖光暈
    ctx.save();
    ctx.fillStyle = "rgba(244, 178, 86, 0.28)";
    ctx.beginPath();
    ctx.arc(390, 118, 56 + Math.sin(phase) * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f2a343";
    ctx.beginPath();
    ctx.arc(390, 118, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 緩慢飄動的雲朵（無縫循環）
    const drawCloud = (cx, cy, scale) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.arc(26, -8, 32, 0, Math.PI * 2);
      ctx.arc(58, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const cloud1X = ((120 - t * 560) % 620 + 620) % 620 - 60;
    const cloud2X = ((420 - t * 560) % 620 + 620) % 620 - 60;
    drawCloud(cloud1X, 128, 1.0);
    drawCloud(cloud2X, 372, 0.8);

    // 遠山輪廓
    ctx.fillStyle = "rgba(138, 112, 85, 0.22)";
    ctx.beginPath();
    ctx.moveTo(14, 498);
    ctx.quadraticCurveTo(140, 395, 260, 445);
    ctx.quadraticCurveTo(390, 385, 498, 455);
    ctx.lineTo(498, 498);
    ctx.closePath();
    ctx.fill();

    // 飛翔小鳥（上下起伏 + 翅膀拍動）
    const birdY = 256 + Math.sin(phase) * 26;
    const wingAngle = Math.sin(phase - 0.5) * 1.05;
    const tailAngle = Math.sin(phase) * 0.18;

    ctx.save();
    ctx.translate(256, birdY);

    // 後翅膀
    ctx.save();
    ctx.translate(-6, -12);
    ctx.rotate(-0.45 + wingAngle * 0.85);
    ctx.fillStyle = "#2b6f86";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-40, -78, -98, -60);
    ctx.quadraticCurveTo(-54, -18, -12, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 尾巴
    ctx.save();
    ctx.translate(-68, 8);
    ctx.rotate(tailAngle);
    ctx.fillStyle = "#2c6d82";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-56, -20);
    ctx.lineTo(-42, 4);
    ctx.lineTo(-58, 22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 身體
    ctx.fillStyle = "#3a8da8";
    ctx.beginPath();
    ctx.ellipse(0, 4, 74, 40, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // 腹部暖白羽毛
    ctx.fillStyle = "#f9f1e2";
    ctx.beginPath();
    ctx.ellipse(8, 16, 52, 23, -0.05, 0, Math.PI);
    ctx.fill();

    // 頭部
    ctx.fillStyle = "#3a8da8";
    ctx.beginPath();
    ctx.arc(64, -16, 30, 0, Math.PI * 2);
    ctx.fill();

    // 喙
    ctx.fillStyle = "#f29d35";
    ctx.beginPath();
    ctx.moveTo(88, -22);
    ctx.lineTo(122, -12);
    ctx.lineTo(88, -2);
    ctx.closePath();
    ctx.fill();

    // 眼睛
    ctx.fillStyle = "#1b1714";
    ctx.beginPath();
    ctx.arc(74, -22, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(76, -24, 2, 0, Math.PI * 2);
    ctx.fill();

    // 前翅膀（大幅度流暢拍動）
    ctx.save();
    ctx.translate(4, -2);
    ctx.rotate(wingAngle);
    ctx.fillStyle = "#4fa9c7";
    ctx.strokeStyle = "#225366";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-24, -108, -96, -82);
    ctx.quadraticCurveTo(-68, -20, -18, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // 速度風線
    ctx.strokeStyle = "rgba(74, 130, 150, 0.25)";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    for (let s = 0; s < 3; s++) {
      const sx = ((420 - (t * 500 + s * 165)) % 460 + 460) % 460 + 20;
      const sy = 190 + s * 65;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 48, sy);
      ctx.stroke();
    }

    frames.push({
      id: `preset-bird-${i}`,
      name: `飛翔小鳥 ${String(i + 1).padStart(2, "0")}`,
      src: canvas.toDataURL("image/png"),
      sourceCanvas: canvas,
    });
  }

  return frames;
}

/**
 * 範例 2：躍水鯉魚（16 格無縫循環）
 */
export function generateKoiPreset(totalFrames = 16) {
  const frames = [];

  for (let i = 0; i < totalFrames; i++) {
    const canvas = document.createElement("canvas");
    canvas.width = FRAME_SIZE;
    canvas.height = FRAME_SIZE;
    const ctx = canvas.getContext("2d");

    const t = i / totalFrames;
    const phase = t * Math.PI * 2;

    drawPaperBase(ctx, "#fef5e7", "#f6dfc2", i, totalFrames);

    // 浮世繪風格大紅日
    ctx.fillStyle = "rgba(222, 82, 54, 0.85)";
    ctx.beginPath();
    ctx.arc(256, 178, 86, 0, Math.PI * 2);
    ctx.fill();

    // 跳躍軌跡（拋物線環形躍出水面）
    const jumpArc = Math.sin(phase);
    const koiX = 256 + Math.cos(phase) * 95;
    const koiY = 300 - jumpArc * 135;
    const heading = Math.atan2(-Math.cos(phase) * 135, -Math.sin(phase) * 95);

    // 繪製躍水鯉魚
    ctx.save();
    ctx.translate(koiX, koiY);
    ctx.rotate(heading);

    const wag = Math.sin(phase * 3) * 0.25;

    // 尾鰭
    ctx.save();
    ctx.translate(-66, 0);
    ctx.rotate(wag);
    ctx.fillStyle = "#e8532f";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-36, -38, -56, -24);
    ctx.quadraticCurveTo(-34, 0, -56, 24);
    ctx.quadraticCurveTo(-36, 38, 0, 0);
    ctx.fill();
    ctx.restore();

    // 鯉魚身體
    ctx.fillStyle = "#f9f6f0";
    ctx.strokeStyle = "#2b211a";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 72, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 橘紅色斑紋（錦鯉花紋）
    ctx.fillStyle = "#eb572d";
    ctx.beginPath();
    ctx.ellipse(18, -8, 28, 16, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-28, 5, 22, 14, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // 胸鰭
    ctx.fillStyle = "#f2a541";
    ctx.beginPath();
    ctx.ellipse(16, 28, 22, 10, 0.65, 0, Math.PI * 2);
    ctx.fill();

    // 鯉魚眼與鬍鬚
    ctx.fillStyle = "#1c1714";
    ctx.beginPath();
    ctx.arc(46, -8, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#d95b26";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 6);
    ctx.quadraticCurveTo(84, 18, 76, 32);
    ctx.stroke();

    ctx.restore();

    // 前景海浪波紋（動態推進）
    const drawWave = (yOffset, color, amp, speedMul) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(14, 498);
      for (let x = 14; x <= 498; x += 16) {
        const y = yOffset + Math.sin((x / 46) + phase * speedMul) * amp;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(498, 498);
      ctx.closePath();
      ctx.fill();
    };

    drawWave(345, "#2b6f8a", 14, 1);
    drawWave(378, "#1f5369", 16, -2);
    drawWave(416, "#163b4c", 12, 2);

    // 水花飛濺圓點
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    for (let d = 0; d < 8; d++) {
      const a = phase + d * 0.8;
      const dx = 256 + Math.cos(a) * (110 + (d % 3) * 20);
      const dy = 335 - Math.abs(Math.sin(a * 1.5)) * 42;
      ctx.beginPath();
      ctx.arc(dx, dy, 4 + (d % 3), 0, Math.PI * 2);
      ctx.fill();
    }

    frames.push({
      id: `preset-koi-${i}`,
      name: `躍水鯉魚 ${String(i + 1).padStart(2, "0")}`,
      src: canvas.toDataURL("image/png"),
      sourceCanvas: canvas,
    });
  }

  return frames;
}

/**
 * 範例 3：悠哉老虎（16 格無縫循環 — 大幅度悠哉搖擺、揮掌打招呼、甩尾哼歌）
 */
export function generateTigerPreset(totalFrames = 16) {
  const frames = [];

  for (let i = 0; i < totalFrames; i++) {
    const canvas = document.createElement("canvas");
    canvas.width = FRAME_SIZE;
    canvas.height = FRAME_SIZE;
    const ctx = canvas.getContext("2d");

    const t = i / totalFrames;
    const phase = t * Math.PI * 2;

    drawPaperBase(ctx, "#fff6e5", "#f6d9b3", i, totalFrames);

    // 秋日暖陽（柔和脈動光芒）
    ctx.save();
    ctx.translate(116, 112);
    ctx.rotate(phase * 0.5);
    ctx.strokeStyle = "rgba(242, 140, 56, 0.45)";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    for (let r = 0; r < 8; r++) {
      const a = (r / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 44, Math.sin(a) * 44);
      ctx.lineTo(Math.cos(a) * 58, Math.sin(a) * 58);
      ctx.stroke();
    }
    ctx.fillStyle = "#f28c38";
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 飄動的秋日白雲（無縫橫移）
    const cloudX = ((380 - t * 560) % 600 + 600) % 600 - 60;
    ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
    ctx.beginPath();
    ctx.arc(cloudX, 108, 22, 0, Math.PI * 2);
    ctx.arc(cloudX + 24, 100, 28, 0, Math.PI * 2);
    ctx.arc(cloudX + 52, 108, 22, 0, Math.PI * 2);
    ctx.fill();

    // 明顯飄落的秋楓葉（無縫循環）
    const drawLeaf = (lx, ly, rot, color, sc) => {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      ctx.scale(sc, sc);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.quadraticCurveTo(16, -4, 12, 12);
      ctx.quadraticCurveTo(0, 8, 0, 16);
      ctx.quadraticCurveTo(0, 8, -12, 12);
      ctx.quadraticCurveTo(-16, -4, 0, -16);
      ctx.fill();
      ctx.restore();
    };

    for (let l = 0; l < 5; l++) {
      const lt = (t + l * 0.2) % 1;
      const lx = 70 + l * 96 + Math.sin(phase + l * 1.4) * 46;
      const ly = 36 + lt * 390;
      const rot = Math.sin(phase + l) * 1.2 + lt * 3.2;
      drawLeaf(lx, ly, rot, l % 2 === 0 ? "#d9532f" : "#e88b2e", 0.9 + (l % 2) * 0.25);
    }

    // 秋日暖綠草丘
    ctx.fillStyle = "#7c9a5e";
    ctx.beginPath();
    ctx.ellipse(256, 474, 300, 102, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#627f47";
    ctx.fillRect(14, 456, 484, 42);

    // 大幅度悠哉搖擺、彈跳與揮手節奏
    const swayX = Math.sin(phase) * 26; // 明顯左右晃動
    const bounceY = Math.abs(Math.sin(phase)) * -22; // 輕快上下律動
    const bodyTilt = Math.sin(phase) * 0.14;
    const headTilt = Math.sin(phase - 0.35) * 0.28; // 大幅可愛歪頭
    const tailWag = Math.sin(phase) * 0.95; // 尾巴大幅甩動
    const waveArmAngle = -1.15 + Math.sin(phase * 2) * 0.65; // 右前掌高舉大幅揮手
    const leftPawBob = Math.sin(phase * 2 + Math.PI) * 10;
    const isBlink = i === 7 || i === 8;
    const isSinging = Math.sin(phase * 2) > 0.15;

    ctx.save();
    ctx.translate(256 + swayX, 352 + bounceY);
    ctx.rotate(bodyTilt);

    // 地面影子（隨彈跳縮放）
    ctx.save();
    ctx.rotate(-bodyTilt);
    ctx.fillStyle = "rgba(50, 62, 34, 0.28)";
    const shadowScale = 1 + bounceY * 0.008;
    ctx.beginPath();
    ctx.ellipse(0, 96 - bounceY, 102 * shadowScale, 18 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 大幅甩動的虎尾巴
    ctx.save();
    ctx.translate(64, 36);
    ctx.rotate(tailWag);
    ctx.strokeStyle = "#e8842a";
    ctx.lineWidth = 24;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(68, -16, 62, -98);
    ctx.stroke();

    ctx.strokeStyle = "#3a2214";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(32, -12);
    ctx.lineTo(44, -24);
    ctx.moveTo(54, -46);
    ctx.lineTo(66, -56);
    ctx.moveTo(58, -76);
    ctx.lineTo(68, -84);
    ctx.stroke();
    ctx.restore();

    // 坐姿圓滾滾身體
    ctx.fillStyle = "#ef8e32";
    ctx.strokeStyle = "#3a2214";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.ellipse(0, 20, 82, 76, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 淺米色圓肚子
    ctx.fillStyle = "#fff2db";
    ctx.beginPath();
    ctx.ellipse(0, 32, 52, 48, 0, 0, Math.PI * 2);
    ctx.fill();

    // 身體兩側虎斑
    ctx.fillStyle = "#3a2214";
    [-1, 1].forEach((dir) => {
      ctx.beginPath();
      ctx.ellipse(dir * 66, 6, 16, 7, dir * 0.25, 0, Math.PI * 2);
      ctx.ellipse(dir * 70, 28, 15, 7, dir * 0.15, 0, Math.PI * 2);
      ctx.fill();
    });

    // 兩隻可愛小後腳
    [-46, 46].forEach((fx, idx) => {
      const kick = Math.sin(phase * 2 + idx * Math.PI) * 7;
      ctx.fillStyle = "#f49c42";
      ctx.strokeStyle = "#3a2214";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(fx, 80 + kick, 28, 18, idx === 0 ? -0.2 : 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 粉紅腳掌肉球
      ctx.fillStyle = "#f3a29a";
      ctx.beginPath();
      ctx.arc(fx, 82 + kick, 9, 0, Math.PI * 2);
      ctx.fill();
    });

    // 左前掌（悠哉拍打膝蓋／肚子）
    ctx.save();
    ctx.translate(-56, 22 + leftPawBob);
    ctx.rotate(0.45 + Math.sin(phase) * 0.25);
    ctx.fillStyle = "#f49c42";
    ctx.strokeStyle = "#3a2214";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 34, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 右前掌（高舉大幅揮手打招呼！）
    ctx.save();
    ctx.translate(58, -6);
    ctx.rotate(waveArmAngle);
    ctx.fillStyle = "#f49c42";
    ctx.strokeStyle = "#3a2214";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(38, 0, 44, 19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 揮手小肉球
    ctx.fillStyle = "#f3a29a";
    ctx.beginPath();
    ctx.arc(64, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 大幅歪頭晃腦的老虎頭
    ctx.save();
    ctx.translate(0, -82);
    ctx.rotate(headTilt);

    // 左右圓耳朵（跟著微微彈動）
    const earTwitch = Math.sin(phase * 2) * 0.14;
    [-54, 54].forEach((ex, idx) => {
      ctx.save();
      ctx.translate(ex, -52);
      ctx.rotate(idx === 0 ? -earTwitch : earTwitch);
      ctx.fillStyle = "#ef8e32";
      ctx.strokeStyle = "#3a2214";
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#f9cfa0";
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // 圓圓老虎臉
    ctx.fillStyle = "#f29438";
    ctx.strokeStyle = "#3a2214";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 76, 66, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 蓬鬆白色臉頰下巴
    ctx.fillStyle = "#fff4e0";
    ctx.beginPath();
    ctx.ellipse(-24, 22, 32, 24, -0.15, 0, Math.PI * 2);
    ctx.ellipse(24, 22, 32, 24, 0.15, 0, Math.PI * 2);
    ctx.fill();

    // 額頭「王」字虎斑
    ctx.strokeStyle = "#3a2214";
    ctx.lineWidth = 5.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-18, -42);
    ctx.lineTo(18, -42);
    ctx.moveTo(-13, -30);
    ctx.lineTo(13, -30);
    ctx.moveTo(0, -48);
    ctx.lineTo(0, -24);
    ctx.stroke();

    // 臉頰兩側虎紋
    [-1, 1].forEach((dir) => {
      ctx.beginPath();
      ctx.moveTo(dir * 72, -8);
      ctx.lineTo(dir * 48, -3);
      ctx.moveTo(dir * 70, 10);
      ctx.lineTo(dir * 50, 13);
      ctx.stroke();
    });

    // 眼睛（開心笑眼與眨眼）
    ctx.strokeStyle = "#2b190e";
    ctx.lineWidth = 5;
    if (isBlink) {
      [-26, 26].forEach((ex) => {
        ctx.beginPath();
        ctx.moveTo(ex - 11, -4);
        ctx.lineTo(ex + 11, -4);
        ctx.stroke();
      });
    } else {
      [-26, 26].forEach((ex) => {
        ctx.beginPath();
        ctx.arc(ex, -1, 11, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      });
    }

    // 粉橘腮紅
    ctx.fillStyle = "rgba(236, 112, 92, 0.4)";
    ctx.beginPath();
    ctx.ellipse(-42, 14, 12, 7, 0, 0, Math.PI * 2);
    ctx.ellipse(42, 14, 12, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // 小鼻子與張合哼歌的嘴巴
    ctx.fillStyle = "#5c2c1d";
    ctx.beginPath();
    ctx.moveTo(-9, 8);
    ctx.lineTo(9, 8);
    ctx.lineTo(0, 18);
    ctx.closePath();
    ctx.fill();

    if (isSinging) {
      ctx.fillStyle = "#d95b5b";
      ctx.strokeStyle = "#3a2214";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(0, 28, 12, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.strokeStyle = "#3a2214";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 18);
      ctx.quadraticCurveTo(-9, 29, -18, 24);
      ctx.moveTo(0, 18);
      ctx.quadraticCurveTo(9, 29, 18, 24);
      ctx.stroke();
    }

    ctx.restore();
    ctx.restore();

    // 隨哼歌飄起的雙音符（無縫上升循環）
    for (let n = 0; n < 2; n++) {
      const nt = (t + n * 0.5) % 1;
      const nx = 352 + n * 38 + Math.sin(phase + n * 2) * 18;
      const ny = 225 - nt * 120;
      const alpha = Math.sin(nt * Math.PI);
      ctx.fillStyle = `rgba(196, 82, 36, ${(alpha * 0.85).toFixed(2)})`;
      ctx.font = "bold 34px 'Noto Sans TC', sans-serif";
      ctx.fillText(n === 0 ? "♪" : "♫", nx, ny);
    }

    frames.push({
      id: `preset-tiger-${i}`,
      name: `悠哉老虎 ${String(i + 1).padStart(2, "0")}`,
      src: canvas.toDataURL("image/png"),
      sourceCanvas: canvas,
    });
  }

  return frames;
}
