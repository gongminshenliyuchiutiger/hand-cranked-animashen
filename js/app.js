import { HandCrankedMachine3D } from "./machine3d.js";
import { MechanicalSound } from "./sound.js";
import { generateBirdPreset, generateKoiPreset, generateTigerPreset } from "./defaultFrames.js";
import { initDraggableMascot } from "./mascot.js";
import {
  drawCompositeFrame,
  triggerDownload,
  getTimestamp,
  VideoRecorderController,
} from "./exporter.js";

/**
 * 3D 手搖動畫機主應用程式
 */
class AnimationMachineApp {
  constructor() {
    this.sound = new MechanicalSound();
    this.recorder = new VideoRecorderController();
    this.machine = null;

    // 畫格資料陣列：[{ id, name, src, source }]
    this.frameItems = [];
    this.fitMode = "cover"; // 'cover' | 'contain'
    this.woodStyle = "maple"; // 'maple' | 'walnut' | 'cherry'
    this.sceneTheme = "studio"; // 'studio' | 'starfield' | 'sakura' | 'aurora' | 'cyber'
    this.uploadMode = "append"; // 'append' | 'replace'

    // 運轉物理狀態
    this.autoMotor = false;
    this.targetFps = 10;
    this.direction = 1; // 1 正轉, -1 反轉
    this.velocity = 0; // 當前速度 (frames/sec)，用於慣性滑行與即時 FPS 顯示
    this.isHoldingCrank = false;
    this.virtualCrankDeg = 0;

    // DOM 參照
    this.dom = {
      stageSection: document.querySelector(".stage-section"),
      canvasContainer: document.getElementById("canvasContainer"),
      loadingOverlay: document.getElementById("loadingOverlay"),
      hudFrame: document.getElementById("hudFrame"),
      hudFps: document.getElementById("hudFps"),
      crankWheel: document.getElementById("crankWheel"),
      crankArm: document.getElementById("crankArm"),
      btnResetAll: document.getElementById("btnResetAll"),
      btnHoldCrank: document.getElementById("btnHoldCrank"),
      btnAutoMotor: document.getElementById("btnAutoMotor"),
      btnMotorToggle: document.getElementById("btnMotorToggle"),
      btnSound: document.getElementById("btnSound"),
      btnTogglePanel: document.getElementById("btnTogglePanel"),
      btnClosePanel: document.getElementById("btnClosePanel"),
      controlPanel: document.getElementById("controlPanel"),
      dropZone: document.getElementById("dropZone"),
      fileInput: document.getElementById("fileInput"),
      btnAppendFiles: document.getElementById("btnAppendFiles"),
      btnReplaceFiles: document.getElementById("btnReplaceFiles"),
      btnPresetBird: document.getElementById("btnPresetBird"),
      btnPresetKoi: document.getElementById("btnPresetKoi"),
      btnPresetTiger: document.getElementById("btnPresetTiger"),
      speedRange: document.getElementById("speedRange"),
      speedValue: document.getElementById("speedValue"),
      btnStepPrev: document.getElementById("btnStepPrev"),
      btnStepNext: document.getElementById("btnStepNext"),
      btnReverse: document.getElementById("btnReverse"),
      btnFitMode: document.getElementById("btnFitMode"),
      btnClearFrames: document.getElementById("btnClearFrames"),
      frameCountBadge: document.getElementById("frameCountBadge"),
      frameList: document.getElementById("frameList"),
      mascotWidget: document.getElementById("mascotWidget"),
      toastContainer: document.getElementById("toastContainer"),
      recIndicator: document.getElementById("recIndicator"),
      recTimer: document.getElementById("recTimer"),
      shutterFlash: document.getElementById("shutterFlash"),
      framingOverlay: document.getElementById("framingOverlay"),
      framingBox: document.getElementById("framingBox"),
      framingBadge: document.getElementById("framingBadge"),
      exportSize: document.getElementById("exportSize"),
      chkFramingGuide: document.getElementById("chkFramingGuide"),
      chkWatermarkFb: document.getElementById("chkWatermarkFb"),
      chkWatermarkCopy: document.getElementById("chkWatermarkCopy"),
      btnTakePhoto: document.getElementById("btnTakePhoto"),
      btnRecordVideo: document.getElementById("btnRecordVideo"),
      btnExportJson: document.getElementById("btnExportJson"),
      btnImportJson: document.getElementById("btnImportJson"),
      jsonFileInput: document.getElementById("jsonFileInput"),
    };

    this._init();
  }

  _init() {
    // 1. 初始化左下角可拖曳吉祥物
    initDraggableMascot(this.dom.mascotWidget);

    // 2. 初始化 3D 手搖動畫機引擎
    this.machine = new HandCrankedMachine3D(this.dom.canvasContainer, {
      onFrameFlip: (frameIdx, intensity) => {
        this.sound.playFlip(intensity);
        this._highlightCurrentFrame(frameIdx);
      },
      onUserCrankStart: () => {
        this.sound.unlock();
        if (this.autoMotor) this.setAutoMotor(false);
      },
      onUserCrankDelta: (deltaFrames) => {
        const signedDelta = deltaFrames * this.direction;
        this.machine.advance(signedDelta, true);
        this.velocity = signedDelta * 60;
        this._syncVirtualCrank();
        this._updateHud();
      },
    });

    // 3. 載入預設「飛翔小鳥」動畫
    this.loadPreset("bird");

    // 4. 綁定所有 UI 與互動事件
    this._bindEvents();
    this._bindVirtualCrank();

    // 5. 隱藏載入遮罩並啟動物理迴圈
    setTimeout(() => {
      this.dom.loadingOverlay.classList.add("hidden");
    }, 320);

    this._startPhysicsLoop();
  }

  /**
   * 載入內建範例動畫
   */
  loadPreset(type) {
    let raw;
    if (type === "koi") {
      raw = generateKoiPreset(16);
    } else if (type === "tiger") {
      raw = generateTigerPreset(16);
    } else {
      raw = generateBirdPreset(16);
    }

    this.frameItems = raw.map((item) => ({
      id: item.id,
      name: item.name,
      src: item.src,
      source: item.sourceCanvas,
    }));

    this.dom.btnPresetBird.classList.toggle("active", type === "bird");
    this.dom.btnPresetKoi.classList.toggle("active", type === "koi");
    this.dom.btnPresetTiger.classList.toggle("active", type === "tiger");

    this._rebuildMachineFrames();
    this._renderFrameList();
    this._updateHud();
  }

  /**
   * 同步更新 3D 動畫機內的全部貼圖
   */
  _rebuildMachineFrames() {
    this.machine.setFrames(
      this.frameItems.map((item) => ({ source: item.source })),
      this.fitMode
    );
    this._highlightCurrentFrame(this.machine.getCurrentFrameIndex());
  }

  /**
   * 處理使用者上傳的多張圖片檔案
   */
  async handleFiles(fileList, mode = "append") {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith("image/"));
    if (files.length === 0) {
      this.showToast("fa-circle-exclamation", "請選擇有效的圖片檔案（JPG、PNG、WebP）");
      return;
    }

    // 依檔名自然排序（例如 frame_1.png, frame_2.png, frame_10.png）
    files.sort((a, b) => a.name.localeCompare(b.name, "zh-Hant", { numeric: true }));

    const loadedItems = [];
    for (const file of files) {
      try {
        const item = await this._readImageFile(file);
        loadedItems.push(item);
      } catch {
        // 略過無法解碼的損壞圖片
      }
    }

    if (loadedItems.length === 0) {
      this.showToast("fa-circle-exclamation", "圖片讀取失敗，請重試");
      return;
    }

    if (mode === "replace") {
      this.frameItems = loadedItems;
    } else {
      // 如果目前是內建範例，首次新增使用者圖片時自動取代範例更直覺，或直接接續
      const isOnlyPreset =
        this.frameItems.length > 0 &&
        this.frameItems.every((f) => String(f.id).startsWith("preset-"));
      if (isOnlyPreset) {
        this.frameItems = loadedItems;
      } else {
        this.frameItems = [...this.frameItems, ...loadedItems];
      }
    }

    this.dom.btnPresetBird.classList.remove("active");
    this.dom.btnPresetKoi.classList.remove("active");
    this.dom.btnPresetTiger.classList.remove("active");

    this._rebuildMachineFrames();
    this._renderFrameList();
    this._updateHud();
    this.showToast("fa-circle-check", `已載入 ${loadedItems.length} 張圖片，共 ${this.frameItems.length} 格！`);
  }

  _readImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          resolve({
            id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            src: reader.result,
            source: img,
          });
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  /**
   * 渲染右側畫格縮圖清單
   */
  _renderFrameList() {
    const list = this.dom.frameList;
    this.dom.frameCountBadge.textContent = `${this.frameItems.length} 格`;
    list.innerHTML = "";

    if (this.frameItems.length === 0) {
      const empty = document.createElement("div");
      empty.className = "frame-empty";
      empty.innerHTML = `<i class="fa-solid fa-image"></i> 尚未加入畫格，請上傳圖片或選擇範例`;
      list.appendChild(empty);
      return;
    }

    const currentIdx = this.machine ? this.machine.getCurrentFrameIndex() : 0;
    let draggedIndex = null;

    this.frameItems.forEach((item, idx) => {
      const card = document.createElement("div");
      card.className = `frame-item${idx === currentIdx ? " current" : ""}`;
      card.dataset.index = String(idx);
      card.draggable = true;
      card.title = `${item.name}（點擊跳格，拖曳可調整順序）`;

      const img = document.createElement("img");
      img.src = item.src;
      img.alt = item.name;
      img.loading = "lazy";
      img.draggable = false;

      const num = document.createElement("span");
      num.className = "frame-index";
      num.textContent = String(idx + 1).padStart(2, "0");

      const rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "frame-remove";
      rmBtn.title = "刪除此畫格";
      rmBtn.innerHTML = `<i class="fa-solid fa-xmark"></i>`;
      rmBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.frameItems.splice(idx, 1);
        this._rebuildMachineFrames();
        this._renderFrameList();
        this._updateHud();
      });

      card.addEventListener("click", () => {
        this.sound.unlock();
        if (this.autoMotor) this.setAutoMotor(false);
        this.machine.jumpToFrame(idx);
        this.sound.playFlip(0.8);
        this._highlightCurrentFrame(idx);
        this._updateHud();
      });

      // 拖曳調整圖片順序
      card.addEventListener("dragstart", (e) => {
        draggedIndex = idx;
        card.classList.add("dragging");
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", String(idx));
        }
      });

      card.addEventListener("dragover", (e) => {
        e.preventDefault();
        if (draggedIndex === null || draggedIndex === idx) return;
        if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        card.classList.add("drag-over");
      });

      card.addEventListener("dragleave", () => {
        card.classList.remove("drag-over");
      });

      card.addEventListener("drop", (e) => {
        e.preventDefault();
        card.classList.remove("drag-over");
        if (draggedIndex === null || draggedIndex === idx) return;

        const [moved] = this.frameItems.splice(draggedIndex, 1);
        this.frameItems.splice(idx, 0, moved);
        draggedIndex = null;

        this._rebuildMachineFrames();
        this.machine.jumpToFrame(idx);
        this._renderFrameList();
        this._updateHud();
        this.showToast("fa-arrows-up-down-left-right", `已將畫格移至第 ${idx + 1} 格`);
      });

      card.addEventListener("dragend", () => {
        draggedIndex = null;
        card.classList.remove("dragging");
        list.querySelectorAll(".frame-item.drag-over").forEach((el) => el.classList.remove("drag-over"));
      });

      card.appendChild(img);
      card.appendChild(num);
      card.appendChild(rmBtn);
      list.appendChild(card);
    });
  }

  _highlightCurrentFrame(frameIdx) {
    const nodes = this.dom.frameList.querySelectorAll(".frame-item");
    nodes.forEach((node, i) => {
      node.classList.toggle("current", i === frameIdx);
    });
  }

  /**
   * 綁定右下角實體感虛擬手搖轉盤
   */
  _bindVirtualCrank() {
    const wheel = this.dom.crankWheel;
    let dragging = false;
    let lastAngle = 0;

    const getPointerAngle = (e) => {
      const rect = wheel.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      return Math.atan2(e.clientY - cy, e.clientX - cx);
    };

    wheel.addEventListener("pointerdown", (e) => {
      this.sound.unlock();
      if (this.autoMotor) this.setAutoMotor(false);
      dragging = true;
      wheel.classList.add("active");
      lastAngle = getPointerAngle(e);
      wheel.setPointerCapture(e.pointerId);
      e.preventDefault();
    });

    wheel.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const currAngle = getPointerAngle(e);
      let diff = currAngle - lastAngle;
      // 處理 -PI 與 +PI 跨界跳躍
      if (diff > Math.PI) diff -= Math.PI * 2;
      if (diff < -Math.PI) diff += Math.PI * 2;
      lastAngle = currAngle;

      // 轉盤每轉一圈前進約 6 格
      const deltaFrames = (diff / (Math.PI * 2)) * 6 * this.direction;
      this.machine.advance(deltaFrames, true);
      this.velocity = deltaFrames * 55;
      this._syncVirtualCrank();
      this._updateHud();
    });

    const stop = (e) => {
      if (!dragging) return;
      dragging = false;
      wheel.classList.remove("active");
      if (e.pointerId !== undefined && wheel.hasPointerCapture(e.pointerId)) {
        wheel.releasePointerCapture(e.pointerId);
      }
    };

    wheel.addEventListener("pointerup", stop);
    wheel.addEventListener("pointercancel", stop);
  }

  _syncVirtualCrank() {
    this.virtualCrankDeg = (this.machine.crankAngle * 180) / Math.PI;
    this.dom.crankArm.style.transform = `rotate(${this.virtualCrankDeg}deg)`;
  }

  /**
   * 啟動或停止外接自動馬達
   */
  setAutoMotor(enabled) {
    this.autoMotor = Boolean(enabled);
    if (this.autoMotor) this.sound.unlock();

    this.dom.btnAutoMotor.classList.toggle("active", this.autoMotor);
    this.dom.btnAutoMotor.innerHTML = this.autoMotor
      ? `<i class="fa-solid fa-pause"></i><span>停止</span>`
      : `<i class="fa-solid fa-play"></i><span>自動</span>`;

    this.dom.btnMotorToggle.classList.toggle("active", this.autoMotor);
    this.dom.btnMotorToggle.innerHTML = this.autoMotor
      ? `<i class="fa-solid fa-pause"></i><span>停止馬達</span>`
      : `<i class="fa-solid fa-play"></i><span>啟動馬達</span>`;
  }

  /**
   * 綁定所有控制按鈕與鍵盤事件
   */
  _bindEvents() {
    // 一鍵清除全部重設
    this.dom.btnResetAll.addEventListener("click", () => this.resetAll());

    // 音效開關
    this.dom.btnSound.addEventListener("click", () => {
      const next = !this.sound.enabled;
      this.sound.setEnabled(next);
      if (next) this.sound.unlock();
      this.dom.btnSound.classList.toggle("active", next);
      this.dom.btnSound.innerHTML = next
        ? `<i class="fa-solid fa-volume-high"></i><span class="hide-sm">翻頁音效</span>`
        : `<i class="fa-solid fa-volume-xmark"></i><span class="hide-sm">已靜音</span>`;
    });

    // 手機版側邊面板切換
    const togglePanel = (open) => {
      this.dom.controlPanel.classList.toggle("open", open);
    };
    this.dom.btnTogglePanel.addEventListener("click", () => {
      togglePanel(!this.dom.controlPanel.classList.contains("open"));
    });
    this.dom.btnClosePanel.addEventListener("click", () => togglePanel(false));

    // 視角切換
    document.querySelectorAll(".cam-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".cam-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        this.machine.setCameraView(btn.dataset.view);
      });
    });

    // 木紋風格切換
    document.querySelectorAll(".wood-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._applyWoodStyle(btn.dataset.wood);
      });
    });

    // 背景場景切換
    document.querySelectorAll(".scene-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._applySceneTheme(btn.dataset.scene);
      });
    });

    // 輸出尺寸與取景預覽框連動
    this.dom.exportSize.addEventListener("change", () => this._updateFramingGuide());
    this.dom.chkFramingGuide.addEventListener("change", () => this._updateFramingGuide());
    window.addEventListener("resize", () => this._updateFramingGuide());

    // 按住手搖按鈕
    const startHold = (e) => {
      e.preventDefault();
      this.sound.unlock();
      if (this.autoMotor) this.setAutoMotor(false);
      this.isHoldingCrank = true;
      this.dom.btnHoldCrank.classList.add("active");
    };
    const endHold = () => {
      this.isHoldingCrank = false;
      this.dom.btnHoldCrank.classList.remove("active");
    };
    this.dom.btnHoldCrank.addEventListener("pointerdown", startHold);
    window.addEventListener("pointerup", endHold);
    window.addEventListener("pointercancel", endHold);

    // 自動馬達切換
    this.dom.btnAutoMotor.addEventListener("click", () => this.setAutoMotor(!this.autoMotor));
    this.dom.btnMotorToggle.addEventListener("click", () => this.setAutoMotor(!this.autoMotor));

    // 自動轉速滑桿
    this.dom.speedRange.addEventListener("input", () => {
      this.targetFps = Number(this.dom.speedRange.value);
      this.dom.speedValue.textContent = `${this.targetFps} FPS`;
    });

    // 單格前後步進
    this.dom.btnStepPrev.addEventListener("click", () => {
      this.sound.unlock();
      if (this.autoMotor) this.setAutoMotor(false);
      this.machine.advance(-1, true);
      this._syncVirtualCrank();
      this._updateHud();
    });
    this.dom.btnStepNext.addEventListener("click", () => {
      this.sound.unlock();
      if (this.autoMotor) this.setAutoMotor(false);
      this.machine.advance(1, true);
      this._syncVirtualCrank();
      this._updateHud();
    });

    // 正反轉方向切換
    this.dom.btnReverse.addEventListener("click", () => {
      this.direction *= -1;
      const isRev = this.direction < 0;
      this.dom.btnReverse.classList.toggle("active", isRev);
      this.dom.btnReverse.innerHTML = isRev
        ? `<i class="fa-solid fa-rotate-left"></i><span>方向：反轉</span>`
        : `<i class="fa-solid fa-repeat"></i><span>方向：正轉</span>`;
    });

    // 圖片填滿/完整顯示模式切換
    this.dom.btnFitMode.addEventListener("click", () => {
      this.fitMode = this.fitMode === "cover" ? "contain" : "cover";
      const isContain = this.fitMode === "contain";
      this.dom.btnFitMode.classList.toggle("active", isContain);
      this.dom.btnFitMode.innerHTML = isContain
        ? `<i class="fa-solid fa-compress"></i><span>完整顯示</span>`
        : `<i class="fa-solid fa-expand"></i><span>填滿畫面</span>`;
      this._rebuildMachineFrames();
    });

    // 內建範例切換
    this.dom.btnPresetBird.addEventListener("click", () => {
      this.loadPreset("bird");
      this.showToast("fa-dove", "已切換為內建範例：飛翔小鳥");
    });
    this.dom.btnPresetKoi.addEventListener("click", () => {
      this.loadPreset("koi");
      this.showToast("fa-fish", "已切換為內建範例：躍水鯉魚");
    });
    this.dom.btnPresetTiger.addEventListener("click", () => {
      this.loadPreset("tiger");
      this.showToast("fa-paw", "已切換為內建範例：悠哉老虎");
    });

    // 上傳按鈕與拖放區
    const openPicker = (mode) => {
      this.uploadMode = mode;
      this.dom.fileInput.value = "";
      this.dom.fileInput.click();
    };
    this.dom.dropZone.addEventListener("click", () => openPicker("append"));
    this.dom.dropZone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openPicker("append");
      }
    });
    this.dom.btnAppendFiles.addEventListener("click", () => openPicker("append"));
    this.dom.btnReplaceFiles.addEventListener("click", () => openPicker("replace"));

    this.dom.fileInput.addEventListener("change", (e) => {
      if (e.target.files && e.target.files.length > 0) {
        this.handleFiles(e.target.files, this.uploadMode);
      }
    });

    // 拖放檔案上傳
    ["dragenter", "dragover"].forEach((evt) => {
      this.dom.dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        this.dom.dropZone.classList.add("dragover");
      });
    });
    ["dragleave", "drop"].forEach((evt) => {
      this.dom.dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        this.dom.dropZone.classList.remove("dragover");
      });
    });
    this.dom.dropZone.addEventListener("drop", (e) => {
      if (e.dataTransfer?.files?.length) {
        this.handleFiles(e.dataTransfer.files, "append");
      }
    });

    // 清空畫格
    this.dom.btnClearFrames.addEventListener("click", () => {
      this.frameItems = [];
      this.setAutoMotor(false);
      this._rebuildMachineFrames();
      this._renderFrameList();
      this._updateHud();
      this.showToast("fa-trash-can", "已清空所有畫格");
    });

    // 拍照與錄影
    this.dom.btnTakePhoto.addEventListener("click", () => this.takePhoto());
    this.dom.btnRecordVideo.addEventListener("click", () => this.toggleRecording());

    // JSON 專案匯出與匯入
    this.dom.btnExportJson.addEventListener("click", () => this.exportProjectJson());
    this.dom.btnImportJson.addEventListener("click", () => {
      this.dom.jsonFileInput.value = "";
      this.dom.jsonFileInput.click();
    });
    this.dom.jsonFileInput.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (file) this.importProjectJson(file);
    });

    // 鍵盤快捷鍵
    window.addEventListener("keydown", (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        this.setAutoMotor(!this.autoMotor);
      } else if (e.code === "ArrowRight") {
        this.sound.unlock();
        this.machine.advance(1, true);
        this._syncVirtualCrank();
        this._updateHud();
      } else if (e.code === "ArrowLeft") {
        this.sound.unlock();
        this.machine.advance(-1, true);
        this._syncVirtualCrank();
        this._updateHud();
      }
    });
  }

  /**
   * 物理慣性與自動馬達主迴圈
   */
  _startPhysicsLoop() {
    let lastTime = performance.now();

    const step = (now) => {
      requestAnimationFrame(step);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (this.autoMotor && this.frameItems.length > 0) {
        const targetVel = this.targetFps * this.direction;
        this.velocity += (targetVel - this.velocity) * Math.min(1, dt * 10);
      } else if (this.isHoldingCrank && this.frameItems.length > 0) {
        const targetVel = Math.max(8, this.targetFps) * this.direction;
        this.velocity += (targetVel - this.velocity) * Math.min(1, dt * 8);
      } else {
        // 手搖放開後的自然機械阻尼減速
        this.velocity *= Math.pow(0.06, dt);
        if (Math.abs(this.velocity) < 0.03) this.velocity = 0;
      }

      if (this.velocity !== 0 && this.frameItems.length > 0) {
        this.machine.advance(this.velocity * dt, true);
        this._syncVirtualCrank();
      }

      this._updateHud();
    };

    requestAnimationFrame(step);
  }

  _updateHud() {
    const total = this.frameItems.length;
    const current = total > 0 ? this.machine.getCurrentFrameIndex() + 1 : 0;
    this.dom.hudFrame.textContent = `${String(current).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
    this.dom.hudFps.textContent = `${Math.abs(this.velocity).toFixed(1)} FPS`;
  }

  _applyWoodStyle(style) {
    this.woodStyle = style || "maple";
    document.querySelectorAll(".wood-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.wood === this.woodStyle);
    });
    this.machine.setWoodStyle(this.woodStyle);
  }

  _applySceneTheme(theme) {
    this.sceneTheme = theme || "studio";
    document.querySelectorAll(".scene-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.scene === this.sceneTheme);
    });
    const stage = this.dom.stageSection;
    if (stage) {
      stage.classList.remove("scene-starfield", "scene-sakura", "scene-aurora", "scene-cyber");
      if (this.sceneTheme !== "studio") {
        stage.classList.add(`scene-${this.sceneTheme}`);
      }
    }
    this.machine.setSceneTheme(this.sceneTheme);
  }

  /**
   * 依據所選輸出尺寸更新舞台上的取景框預覽（與實際輸出 100% 所見即所得）
   */
  _updateFramingGuide() {
    const show = Boolean(this.dom.chkFramingGuide?.checked);
    this.dom.framingOverlay.classList.toggle("hidden", !show);
    if (!show) return;

    const { width: targetW, height: targetH } = this._getSelectedExportSize();
    const cw = this.dom.canvasContainer.clientWidth || 800;
    const ch = this.dom.canvasContainer.clientHeight || 600;
    const targetAspect = targetW / targetH;
    const containerAspect = cw / ch;

    let boxW = cw;
    let boxH = ch;
    if (containerAspect > targetAspect) {
      boxH = ch;
      boxW = ch * targetAspect;
    } else {
      boxW = cw;
      boxH = cw / targetAspect;
    }

    this.dom.framingBox.style.width = `${Math.round(boxW)}px`;
    this.dom.framingBox.style.height = `${Math.round(boxH)}px`;
    this.dom.framingBadge.innerHTML = `<i class="fa-solid fa-crop"></i><span>取景範圍 ${targetW} × ${targetH}</span>`;
  }

  /**
   * 一鍵清除全部並重設回初始狀態
   */
  resetAll() {
    if (this.recorder.isRecording) {
      this.recorder.stop();
      this._setRecordingUi(false);
    }
    this.setAutoMotor(false);
    this.velocity = 0;

    // 還原音效
    this.sound.setEnabled(true);
    this.dom.btnSound.classList.add("active");
    this.dom.btnSound.innerHTML = `<i class="fa-solid fa-volume-high"></i><span class="hide-sm">翻頁音效</span>`;

    // 還原轉速與方向
    this.targetFps = 10;
    this.dom.speedRange.value = "10";
    this.dom.speedValue.textContent = "10 FPS";

    this.direction = 1;
    this.dom.btnReverse.classList.remove("active");
    this.dom.btnReverse.innerHTML = `<i class="fa-solid fa-repeat"></i><span>方向：正轉</span>`;

    // 還原圖片縮放模式
    this.fitMode = "cover";
    this.dom.btnFitMode.classList.remove("active");
    this.dom.btnFitMode.innerHTML = `<i class="fa-solid fa-expand"></i><span>填滿畫面</span>`;

    // 還原木質與背景場景
    this._applyWoodStyle("maple");
    this._applySceneTheme("studio");

    // 還原攝影機視角
    document.querySelectorAll(".cam-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === "threequarter");
    });
    this.machine.setCameraView("threequarter");

    // 還原拍照錄影選項與取景框
    this.dom.exportSize.value = "1080x1080";
    this.dom.chkFramingGuide.checked = false;
    this.dom.chkWatermarkFb.checked = true;
    this.dom.chkWatermarkCopy.checked = true;
    this._updateFramingGuide();

    // 吉祥物歸位回預設左下角
    if (this.dom.mascotWidget) {
      this.dom.mascotWidget.style.left = "";
      this.dom.mascotWidget.style.top = "";
      this.dom.mascotWidget.style.right = "";
      this.dom.mascotWidget.style.bottom = "";
    }

    // 重新載入預設範例動畫並歸零轉盤
    this.loadPreset("bird");
    this.machine.crankAngle = 0;
    this._syncVirtualCrank();
    this.showToast("fa-rotate-left", "已清除全部並重設為初始狀態");
  }

  _getSelectedExportSize() {
    const val = this.dom.exportSize?.value || "1080x1080";
    const [w, h] = val.split("x").map((n) => parseInt(n, 10));
    return { width: w || 1080, height: h || 1080 };
  }

  _getWatermarkOptions() {
    return {
      showFb: Boolean(this.dom.chkWatermarkFb?.checked),
      showCopyright: Boolean(this.dom.chkWatermarkCopy?.checked),
    };
  }

  /**
   * 拍照並下載選定尺寸的 PNG 圖片（所見即所得對齊取景範圍）
   */
  takePhoto() {
    const { width, height } = this._getSelectedExportSize();
    const watermarkOpts = this._getWatermarkOptions();
    const bgColors = this.machine.getSceneBgColors();

    // 觸發快門閃光動畫
    const flash = this.dom.shutterFlash;
    flash.classList.remove("flash");
    void flash.offsetWidth;
    flash.classList.add("flash");

    const outCanvas = document.createElement("canvas");
    outCanvas.width = width;
    outCanvas.height = height;

    this.machine.renderHighResSnapshot((webglCanvas) => {
      drawCompositeFrame(outCanvas, webglCanvas, watermarkOpts, bgColors);
    });

    outCanvas.toBlob((blob) => {
      if (!blob) {
        this.showToast("fa-circle-exclamation", "拍照輸出失敗，請重試");
        return;
      }
      triggerDownload(blob, `hand-cranked-animashen-${width}x${height}-${getTimestamp()}.png`);
      this.showToast("fa-camera", `已下載照片（${width}×${height}）`);
    }, "image/png");
  }

  /**
   * 開始或停止錄影（依選定尺寸、場景與浮水印設定輸出影片）
   */
  toggleRecording() {
    if (this.recorder.isRecording) {
      this.recorder.stop();
      this._setRecordingUi(false);
      this.showToast("fa-film", "正在封裝並下載影片…");
      return;
    }

    const { width, height } = this._getSelectedExportSize();
    const started = this.recorder.start({
      width,
      height,
      getSourceCanvas: () => this.machine.getCanvas(),
      getWatermarkOptions: () => this._getWatermarkOptions(),
      getBgColors: () => this.machine.getSceneBgColors(),
      onTick: (sec) => {
        const totalSec = Math.floor(sec);
        const mm = String(Math.floor(totalSec / 60)).padStart(2, "0");
        const ss = String(totalSec % 60).padStart(2, "0");
        this.dom.recTimer.textContent = `REC ${mm}:${ss}`;
      },
      onFinished: (blob, ext) => {
        triggerDownload(blob, `hand-cranked-animashen-${width}x${height}-${getTimestamp()}.${ext}`);
        this.showToast("fa-circle-check", `影片已下載（${width}×${height}.${ext}）`);
      },
    });

    if (!started) {
      this.showToast("fa-circle-exclamation", "目前瀏覽器不支援錄影功能");
      return;
    }

    this._setRecordingUi(true);
    this.showToast("fa-video", `開始錄影（${width}×${height}），可手搖或啟動馬達`);
  }

  _setRecordingUi(recording) {
    this.dom.recIndicator.classList.toggle("hidden", !recording);
    if (!recording) {
      this.dom.recTimer.textContent = "REC 00:00";
    }
    this.dom.btnRecordVideo.classList.toggle("recording", recording);
    this.dom.btnRecordVideo.innerHTML = recording
      ? `<i class="fa-solid fa-stop"></i><span>停止錄影</span>`
      : `<i class="fa-solid fa-video"></i><span>開始錄影</span>`;
    this.dom.exportSize.disabled = recording;
  }

  /**
   * 匯出目前專案設定與所有畫格為 JSON 檔案
   */
  exportProjectJson() {
    const payload = {
      app: "Hand Cranked Animashen",
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: {
        woodStyle: this.woodStyle,
        sceneTheme: this.sceneTheme,
        fitMode: this.fitMode,
        targetFps: this.targetFps,
        direction: this.direction,
      },
      frames: this.frameItems.map((item) => ({
        name: item.name,
        src: item.src,
      })),
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    triggerDownload(blob, `hand-cranked-animashen-${getTimestamp()}.json`);
    this.showToast("fa-file-export", `已匯出專案 JSON（含 ${payload.frames.length} 格）`);
  }

  /**
   * 從 JSON 檔案匯入專案設定與所有畫格
   */
  async importProjectJson(file) {
    try {
      const text = await file.text();
      const data = JSON.parse(text);

      if (!data || !Array.isArray(data.frames)) {
        this.showToast("fa-circle-exclamation", "JSON 格式不正確，缺少 frames 欄位");
        return;
      }

      const loadedFrames = [];
      for (let i = 0; i < data.frames.length; i++) {
        const entry = data.frames[i];
        if (!entry || typeof entry.src !== "string") continue;
        try {
          const img = await this._loadImageFromSrc(entry.src);
          loadedFrames.push({
            id: `json-${Date.now()}-${i}`,
            name: entry.name || `畫格 ${String(i + 1).padStart(2, "0")}`,
            src: entry.src,
            source: img,
          });
        } catch {
          // 略過無法載入的單張圖片
        }
      }

      if (loadedFrames.length === 0) {
        this.showToast("fa-circle-exclamation", "JSON 中沒有可讀取的畫格圖片");
        return;
      }

      // 還原設定
      const s = data.settings || {};
      if (s.woodStyle) this._applyWoodStyle(s.woodStyle);
      if (s.sceneTheme) this._applySceneTheme(s.sceneTheme);
      if (s.fitMode === "cover" || s.fitMode === "contain") {
        this.fitMode = s.fitMode;
        const isContain = this.fitMode === "contain";
        this.dom.btnFitMode.classList.toggle("active", isContain);
        this.dom.btnFitMode.innerHTML = isContain
          ? `<i class="fa-solid fa-compress"></i><span>完整顯示</span>`
          : `<i class="fa-solid fa-expand"></i><span>填滿畫面</span>`;
      }
      if (typeof s.targetFps === "number" && s.targetFps >= 1 && s.targetFps <= 24) {
        this.targetFps = Math.round(s.targetFps);
        this.dom.speedRange.value = String(this.targetFps);
        this.dom.speedValue.textContent = `${this.targetFps} FPS`;
      }
      if (s.direction === 1 || s.direction === -1) {
        this.direction = s.direction;
        const isRev = this.direction < 0;
        this.dom.btnReverse.classList.toggle("active", isRev);
        this.dom.btnReverse.innerHTML = isRev
          ? `<i class="fa-solid fa-rotate-left"></i><span>方向：反轉</span>`
          : `<i class="fa-solid fa-repeat"></i><span>方向：正轉</span>`;
      }

      this.frameItems = loadedFrames;
      this.dom.btnPresetBird.classList.remove("active");
      this.dom.btnPresetKoi.classList.remove("active");
      this.dom.btnPresetTiger.classList.remove("active");

      this._rebuildMachineFrames();
      this._renderFrameList();
      this._updateHud();
      this.showToast("fa-file-import", `已成功匯入專案（共 ${loadedFrames.length} 格）`);
    } catch {
      this.showToast("fa-circle-exclamation", "JSON 解析失敗，請確認檔案格式");
    }
  }

  _loadImageFromSrc(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  showToast(faIcon, message) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.innerHTML = `<i class="fa-solid ${faIcon}"></i><span>${message}</span>`;
    this.dom.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transition = "opacity 0.3s ease";
      setTimeout(() => toast.remove(), 320);
    }, 2600);
  }
}

window.addEventListener("DOMContentLoaded", () => {
  new AnimationMachineApp();
});
