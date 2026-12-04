/**
 * 翻頁機械音效合成模組（Web Audio API）
 * 模擬木製手搖動畫機卡紙「啪嗒」翻落與微弱木軸機械聲
 */
export class MechanicalSound {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.lastPlayTime = 0;
  }

  /**
   * 初始化或喚醒 AudioContext（需在使用者互動後呼叫）
   */
  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
  }

  /**
   * 播放單次翻頁「啪嗒」聲
   * @param {number} intensity - 速度強度 (0.4 ~ 1.5)
   */
  playFlip(intensity = 1.0) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    // 防止極高轉速時音效過度堆疊爆音
    if (now - this.lastPlayTime < 0.032) return;
    this.lastPlayTime = now;

    const gainScale = Math.min(1.2, Math.max(0.35, intensity));

    // 1. 紙片拍擊的短促高頻白噪音
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.038);
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const decay = Math.pow(1 - i / bufferSize, 2.2);
      output[i] = (Math.random() * 2 - 1) * decay;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const bandpass = this.ctx.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.frequency.value = 1450 + Math.random() * 380;
    bandpass.Q.value = 1.6;

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.18 * gainScale, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);

    noise.connect(bandpass);
    bandpass.connect(noiseGain);
    noiseGain.connect(this.ctx.destination);
    noise.start(now);

    // 2. 木框共鳴的溫潤低頻敲擊
    const osc = this.ctx.createOscillator();
    osc.type = "triangle";
    const baseFreq = 195 + Math.random() * 35;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.035);

    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(0.11 * gainScale, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    osc.connect(oscGain);
    oscGain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.042);
  }
}
