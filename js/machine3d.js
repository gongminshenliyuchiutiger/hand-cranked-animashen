import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

/**
 * 產生程序化木紋貼圖
 */
function createWoodTexture(style = "maple") {
  const palettes = {
    maple: { base: "#dfc096", grain: "#b88a55", highlight: "#f1d7b4", knot: "#9c6d3c" },
    walnut: { base: "#6c4830", grain: "#452a19", highlight: "#875c3e", knot: "#321c0f" },
    cherry: { base: "#b46540", grain: "#823d20", highlight: "#cf7d54", knot: "#622a13" },
  };
  const p = palettes[style] || palettes.maple;

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = p.base;
  ctx.fillRect(0, 0, 512, 512);

  // 柔和木紋條紋
  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.045) * 0.5 + Math.sin(y * 0.13) * 0.3;
    const alpha = 0.08 + Math.abs(wave) * 0.14;
    ctx.fillStyle = wave > 0 ? p.grain : p.highlight;
    ctx.globalAlpha = alpha;
    ctx.fillRect(0, y, 512, 2);
  }

  // 細緻纖維線條
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = p.grain;
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 42; i++) {
    const y0 = (i / 42) * 512;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    for (let x = 0; x <= 512; x += 32) {
      const dy = Math.sin(x * 0.015 + i * 0.7) * 6;
      ctx.lineTo(x, y0 + dy);
    }
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * 將任意圖片或 Canvas 切割為上下兩半的高解析度 Three.js 貼圖
 * @param {HTMLImageElement|HTMLCanvasElement} source
 * @param {'cover'|'contain'} fitMode
 */
function buildSplitTextures(source, fitMode = "cover") {
  const fullSize = 512;
  const halfH = fullSize / 2;

  // 先繪製到標準 512x512 卡片畫布
  const fullCanvas = document.createElement("canvas");
  fullCanvas.width = fullSize;
  fullCanvas.height = fullSize;
  const fctx = fullCanvas.getContext("2d");

  // 溫暖卡紙底色
  fctx.fillStyle = "#f7f1e6";
  fctx.fillRect(0, 0, fullSize, fullSize);

  const sw = source.naturalWidth || source.width || fullSize;
  const sh = source.naturalHeight || source.height || fullSize;

  let drawW = fullSize;
  let drawH = fullSize;
  let offsetX = 0;
  let offsetY = 0;

  if (fitMode === "cover") {
    const scale = Math.max(fullSize / sw, fullSize / sh);
    drawW = sw * scale;
    drawH = sh * scale;
    offsetX = (fullSize - drawW) / 2;
    offsetY = (fullSize - drawH) / 2;
  } else {
    const scale = Math.min(fullSize / sw, fullSize / sh);
    drawW = sw * scale;
    drawH = sh * scale;
    offsetX = (fullSize - drawW) / 2;
    offsetY = (fullSize - drawH) / 2;
  }

  fctx.drawImage(source, offsetX, offsetY, drawW, drawH);

  // 中間微細摺痕陰影（增加真實對折卡紙感）
  const creaseGrad = fctx.createLinearGradient(0, halfH - 8, 0, halfH + 8);
  creaseGrad.addColorStop(0, "rgba(0,0,0,0)");
  creaseGrad.addColorStop(0.5, "rgba(40,25,10,0.12)");
  creaseGrad.addColorStop(1, "rgba(0,0,0,0)");
  fctx.fillStyle = creaseGrad;
  fctx.fillRect(0, halfH - 8, fullSize, 16);

  // 切出上半部
  const topCanvas = document.createElement("canvas");
  topCanvas.width = fullSize;
  topCanvas.height = halfH;
  topCanvas.getContext("2d").drawImage(fullCanvas, 0, 0, fullSize, halfH, 0, 0, fullSize, halfH);

  // 切出下半部
  const bottomCanvas = document.createElement("canvas");
  bottomCanvas.width = fullSize;
  bottomCanvas.height = halfH;
  bottomCanvas.getContext("2d").drawImage(fullCanvas, 0, halfH, fullSize, halfH, 0, 0, fullSize, halfH);

  const topTex = new THREE.CanvasTexture(topCanvas);
  topTex.colorSpace = THREE.SRGBColorSpace;
  topTex.anisotropy = 4;

  const bottomTex = new THREE.CanvasTexture(bottomCanvas);
  bottomTex.colorSpace = THREE.SRGBColorSpace;
  bottomTex.anisotropy = 4;

  return { topTex, bottomTex };
}

/**
 * 3D 手搖翻頁動畫機引擎
 */
export class HandCrankedMachine3D {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;

    this.woodMaterial = null;
    this.woodBurnMaterial = null;
    this.metalMaterial = null;
    this.paperBackMaterial = null;

    // 動畫與機械狀態
    this.frames = []; // [{ topTex, bottomTex }]
    this.position = 0; // 連續浮點畫格位置
    this.lastIntegerFrame = 0;
    this.crankAngle = 0;
    this.drumGroup = null;
    this.crankGroup = null;
    this.crankHitMesh = null;

    // 翻頁葉片組
    this.topStaticMat = null;
    this.bottomStaticMat = null;
    this.flapFrontMat = null;
    this.flapBackMat = null;
    this.flipPivot = null;

    // 攝影機平滑過渡
    this.camLerp = null;

    // 直接在 3D 畫面拖曳曲柄把手
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.isDraggingCrank3D = false;
    this.prevDragY = 0;

    this._initScene();
    this._buildMachine();
    this._bind3DInteraction();
    this._startLoop();
  }

  _initScene() {
    const w = this.container.clientWidth || 800;
    const h = this.container.clientHeight || 600;

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100);
    const initScale = w / h < 1 ? Math.min(1.9, 1.08 / (w / h)) : 1;
    this.camera.position.set(4.8 * initScale, 4.1 * initScale, 7.6 * initScale);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.container.appendChild(this.renderer.domElement);

    // 軌道視角控制
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.target.set(0, 2.25, 0);
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 22;
    this.controls.maxPolarAngle = Math.PI * 0.49;

    // 燈光系統：暖色工作室聚光燈 + 柔光補光
    this.hemiLight = new THREE.HemisphereLight(0xfff3e2, 0x2a211b, 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1dc, 1.85);
    this.keyLight.position.set(5.5, 9.5, 6.5);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 25;
    const d = 6.5;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x9ec5e8, 0.65);
    this.rimLight.position.set(-6.5, 5.0, -5.5);
    this.scene.add(this.rimLight);

    this.frontFill = new THREE.PointLight(0xffdca8, 0.75, 16);
    this.frontFill.position.set(0, 2.8, 5.2);
    this.scene.add(this.frontFill);

    // 柔和桌面承接陰影
    const tableGeo = new THREE.CircleGeometry(9.5, 64);
    this.tableMat = new THREE.MeshStandardMaterial({
      color: 0x1c1714,
      roughness: 0.9,
      metalness: 0.05,
    });
    this.tableMesh = new THREE.Mesh(tableGeo, this.tableMat);
    this.tableMesh.rotation.x = -Math.PI / 2;
    this.tableMesh.position.y = 0;
    this.tableMesh.receiveShadow = true;
    this.scene.add(this.tableMesh);

    // 桌面微光圓環裝飾
    const ringGeo = new THREE.RingGeometry(3.4, 3.46, 64);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xe6a24c,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
    });
    this.ringMesh = new THREE.Mesh(ringGeo, this.ringMat);
    this.ringMesh.rotation.x = -Math.PI / 2;
    this.ringMesh.position.y = 0.005;
    this.scene.add(this.ringMesh);

    // 動態背景環境特效群組
    this.sceneTheme = "studio";
    this.envGroup = new THREE.Group();
    this.scene.add(this.envGroup);
    this.envUpdaters = [];
    this.envStartTime = performance.now();

    // 監聽視窗縮放
    this._resizeObserver = new ResizeObserver(() => this.resize());
    this._resizeObserver.observe(this.container);
  }

  _buildMachine() {
    // 材質初始化
    const woodTex = createWoodTexture("maple");
    this.woodMaterial = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.62,
      metalness: 0.04,
    });

    // 雷射切割微焦木邊緣
    this.woodBurnMaterial = new THREE.MeshStandardMaterial({
      color: 0x4b2f1c,
      roughness: 0.82,
      metalness: 0.05,
    });

    // 金屬軸條與固定件
    this.metalMaterial = new THREE.MeshStandardMaterial({
      color: 0xb8bec6,
      roughness: 0.35,
      metalness: 0.78,
    });

    // 內部卡紙背面
    this.paperBackMaterial = new THREE.MeshStandardMaterial({
      color: 0xf4ecde,
      roughness: 0.85,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    // 整台機器群組
    const machineRoot = new THREE.Group();
    this.scene.add(machineRoot);

    // 1. 水平底座與四顆防滑橡膠墊
    const basePlate = this._createWoodBox(4.75, 0.22, 3.55);
    basePlate.position.set(0, 0.15, -0.05);
    machineRoot.add(basePlate);

    const padGeo = new THREE.CylinderGeometry(0.18, 0.2, 0.06, 16);
    const padMat = new THREE.MeshStandardMaterial({ color: 0x26211e, roughness: 0.95 });
    [
      [-2.0, 0.03, 1.35],
      [2.0, 0.03, 1.35],
      [-2.0, 0.03, -1.45],
      [2.0, 0.03, -1.45],
    ].forEach(([px, py, pz]) => {
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(px, py, pz);
      machineRoot.add(pad);
    });

    // 2. 微仰 9 度機身主體（還原真實手搖動畫機的觀賞仰角）
    const bodyGroup = new THREE.Group();
    bodyGroup.position.set(0, 2.35, 0);
    bodyGroup.rotation.x = -0.14; // 向上仰約 8 度，觀看更舒適
    machineRoot.add(bodyGroup);

    const boxW = 4.35;
    const boxH = 3.95;
    const boxD = 3.1;
    const wallT = 0.2;

    // 左右側板
    const leftWall = this._createWoodBox(wallT, boxH, boxD);
    leftWall.position.set(-boxW / 2 + wallT / 2, 0, 0);
    bodyGroup.add(leftWall);

    const rightWall = this._createWoodBox(wallT, boxH, boxD);
    rightWall.position.set(boxW / 2 - wallT / 2, 0, 0);
    bodyGroup.add(rightWall);

    // 後背板
    const backWall = this._createWoodBox(boxW - wallT * 2, boxH - 0.1, wallT);
    backWall.position.set(0, 0, -boxD / 2 + wallT / 2);
    bodyGroup.add(backWall);

    // 底部內支撐板
    const innerFloor = this._createWoodBox(boxW - wallT * 2, wallT, boxD - wallT);
    innerFloor.position.set(0, -boxH / 2 + wallT / 2, 0.05);
    bodyGroup.add(innerFloor);

    // 頂部前半開放（方便欣賞翻頁），後半有木頂條 + 翻頁擋片
    const topBackBar = this._createWoodBox(boxW, wallT, 1.15);
    topBackBar.position.set(0, boxH / 2 - wallT / 2, -boxD / 2 + 0.58);
    bodyGroup.add(topBackBar);

    // 頂部前方翻頁擋片（撥動卡片翻落的核心小木條）
    const stopperBar = this._createWoodBox(boxW - wallT * 2 + 0.08, 0.16, 0.26);
    stopperBar.position.set(0, 1.66, 0.85);
    bodyGroup.add(stopperBar);

    // 前框四邊（留出中央觀景窗 3.34 x 3.08）
    const frontZ = boxD / 2 - wallT / 2;
    const winW = 3.34;
    const winH = 3.06;
    const topRailH = (boxH - winH) / 2;
    const sideRailW = (boxW - winW) / 2;

    const frontTop = this._createWoodBox(boxW, topRailH, wallT);
    frontTop.position.set(0, boxH / 2 - topRailH / 2, frontZ);
    bodyGroup.add(frontTop);

    const frontBottom = this._createWoodBox(boxW, topRailH, wallT);
    frontBottom.position.set(0, -boxH / 2 + topRailH / 2, frontZ);
    bodyGroup.add(frontBottom);

    const frontLeft = this._createWoodBox(sideRailW, winH, wallT);
    frontLeft.position.set(-boxW / 2 + sideRailW / 2, 0, frontZ);
    bodyGroup.add(frontLeft);

    const frontRight = this._createWoodBox(sideRailW, winH, wallT);
    frontRight.position.set(boxW / 2 - sideRailW / 2, 0, frontZ);
    bodyGroup.add(frontRight);

    // 雷射切割卡榫裝飾（四個角的小木榫，還原說明書外觀）
    const tenonGeo = new THREE.BoxGeometry(0.14, 0.28, 0.24);
    [-1, 1].forEach((sx) => {
      [-1.15, 0, 1.15].forEach((ty) => {
        const tenon = new THREE.Mesh(tenonGeo, this.woodBurnMaterial);
        tenon.position.set(sx * (boxW / 2 + 0.02), ty, frontZ);
        tenon.castShadow = true;
        bodyGroup.add(tenon);
      });
    });

    // 觀景窗內側深色框線（提升畫面對比度）
    const innerBevelMat = new THREE.MeshStandardMaterial({ color: 0x241912, roughness: 0.9 });
    const innerTop = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.05, 0.16), innerBevelMat);
    innerTop.position.set(0, winH / 2, frontZ - 0.05);
    bodyGroup.add(innerTop);

    const innerBottom = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.05, 0.16), innerBevelMat);
    innerBottom.position.set(0, -winH / 2, frontZ - 0.05);
    bodyGroup.add(innerBottom);

    // 3. 旋轉軸心與多孔圓形輪盤群組（精準位於展示頁後方，絕不穿模）
    const drumZ = -0.25;
    this.drumGroup = new THREE.Group();
    this.drumGroup.position.set(0, 0, drumZ);
    bodyGroup.add(this.drumGroup);

    // 中心長條軸心
    const axleGeo = new THREE.CylinderGeometry(0.16, 0.16, boxW + 0.65, 24);
    axleGeo.rotateZ(Math.PI / 2);
    const axleMesh = new THREE.Mesh(axleGeo, this.woodMaterial);
    axleMesh.position.x = 0.22; // 向右延伸連接手搖把手
    axleMesh.castShadow = true;
    this.drumGroup.add(axleMesh);

    // 左右兩側多孔圓形輪盤（還原說明書中的十字孔圓形木板）
    const wheelRadius = 0.96;
    const wheelGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.14, 36);
    wheelGeo.rotateZ(Math.PI / 2);

    const holeGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.16, 10);
    holeGeo.rotateZ(Math.PI / 2);

    const pinGeo = new THREE.CylinderGeometry(0.02, 0.02, 3.42, 8);
    pinGeo.rotateZ(Math.PI / 2);

    [-1.72, 1.72].forEach((wx) => {
      const wheel = new THREE.Mesh(wheelGeo, this.woodMaterial);
      wheel.position.x = wx;
      wheel.castShadow = true;
      wheel.receiveShadow = true;
      this.drumGroup.add(wheel);

      // 輪盤外緣雷射焦邊環
      const rimRingGeo = new THREE.TorusGeometry(wheelRadius, 0.02, 8, 36);
      rimRingGeo.rotateY(Math.PI / 2);
      const rimRing = new THREE.Mesh(rimRingGeo, this.woodBurnMaterial);
      rimRing.position.x = wx;
      this.drumGroup.add(rimRing);
    });

    // 18 支金屬鋼條與內部扇形隨軸旋轉卡紙（嚴格控制在輪盤半徑內，確保不穿過前方畫面）
    const spokeCount = 18;
    const radialCardGeo = new THREE.PlaneGeometry(3.12, 0.64);
    radialCardGeo.translate(0, 0.32, 0);

    for (let i = 0; i < spokeCount; i++) {
      const angle = (i / spokeCount) * Math.PI * 2;
      const pinR = wheelRadius - 0.12;
      const py = Math.cos(angle) * pinR;
      const pz = Math.sin(angle) * pinR;

      // 兩側小孔細節
      [-1.72, 1.72].forEach((wx) => {
        const hole = new THREE.Mesh(holeGeo, this.woodBurnMaterial);
        hole.position.set(wx, py, pz);
        this.drumGroup.add(hole);
      });

      // 貫穿鋼條
      const pin = new THREE.Mesh(pinGeo, this.metalMaterial);
      pin.position.set(0, py, pz);
      this.drumGroup.add(pin);

      // 內部放射狀卡紙（由軸心外緣延伸至鋼條內側，不超出輪盤半徑）
      const holder = new THREE.Group();
      holder.position.set(0, Math.cos(angle) * 0.22, Math.sin(angle) * 0.22);
      holder.rotation.x = angle;
      const card = new THREE.Mesh(radialCardGeo, this.paperBackMaterial);
      holder.add(card);
      this.drumGroup.add(holder);
    }

    // 4. 正前方 Split-Flap 核心翻頁畫面群組
    const displayGroup = new THREE.Group();
    displayGroup.position.set(0, 0, 1.12);
    bodyGroup.add(displayGroup);

    const cardW = 3.16;
    const halfH = 1.44;
    const gap = 0.014;

    this.topStaticMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.65,
      metalness: 0.02,
    });
    this.bottomStaticMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.65,
      metalness: 0.02,
    });
    this.flapFrontMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.02,
    });
    this.flapBackMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.02,
    });

    // 上半靜態頁（顯示下一格上半）
    const topStaticGeo = new THREE.PlaneGeometry(cardW, halfH);
    const topStaticMesh = new THREE.Mesh(topStaticGeo, this.topStaticMat);
    topStaticMesh.position.set(0, halfH / 2 + gap, 0);
    topStaticMesh.receiveShadow = true;
    displayGroup.add(topStaticMesh);

    // 下半靜態頁（顯示目前格下半）
    const bottomStaticGeo = new THREE.PlaneGeometry(cardW, halfH);
    const bottomStaticMesh = new THREE.Mesh(bottomStaticGeo, this.bottomStaticMat);
    bottomStaticMesh.position.set(0, -(halfH / 2 + gap), 0);
    bottomStaticMesh.receiveShadow = true;
    displayGroup.add(bottomStaticMesh);

    // 正在翻落的 3D 雙面葉片（樞軸在中央水平線上）
    this.flipPivot = new THREE.Group();
    this.flipPivot.position.set(0, 0, 0.02);
    displayGroup.add(this.flipPivot);

    // 葉片正面（初始朝上朝前，顯示目前格上半）
    const flapFrontGeo = new THREE.PlaneGeometry(cardW, halfH);
    const flapFrontMesh = new THREE.Mesh(flapFrontGeo, this.flapFrontMat);
    flapFrontMesh.position.set(0, halfH / 2 + gap, 0.008);
    flapFrontMesh.castShadow = true;
    this.flipPivot.add(flapFrontMesh);

    // 葉片背面（翻轉 180 度後朝下朝前，顯示下一格下半）
    const flapBackGeo = new THREE.PlaneGeometry(cardW, halfH);
    const flapBackMesh = new THREE.Mesh(flapBackGeo, this.flapBackMat);
    flapBackMesh.position.set(0, halfH / 2 + gap, -0.008);
    flapBackMesh.rotation.x = Math.PI; // 翻下來時圖案正向不上下顛倒！
    flapBackMesh.castShadow = true;
    this.flipPivot.add(flapBackMesh);

    // 中央水平翻頁細軸條
    const hingeBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, cardW + 0.1, 12).rotateZ(Math.PI / 2),
      this.metalMaterial
    );
    hingeBar.position.set(0, 0, 0.02);
    displayGroup.add(hingeBar);

    // 5. 右側木製手搖曲柄把手（與中心軸完全同軸，支援直接在 3D 畫面拖曳！）
    this.crankGroup = new THREE.Group();
    this.crankGroup.position.set(boxW / 2 + 0.18, 0, drumZ);
    bodyGroup.add(this.crankGroup);

    // 軸心方塊套筒
    const hub = this._createWoodBox(0.28, 0.56, 0.56);
    this.crankGroup.add(hub);

    // 曲柄長臂
    const arm = this._createWoodBox(0.2, 1.55, 0.36);
    arm.position.set(0.14, 0.62, 0);
    this.crankGroup.add(arm);

    // 圓柱木握把
    const handleGeo = new THREE.CylinderGeometry(0.15, 0.17, 1.02, 24);
    handleGeo.rotateZ(Math.PI / 2);
    const handleMesh = new THREE.Mesh(handleGeo, this.woodMaterial);
    handleMesh.position.set(0.68, 1.24, 0);
    handleMesh.castShadow = true;
    this.crankGroup.add(handleMesh);

    // 握把末端木蓋
    const capGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.08, 24);
    capGeo.rotateZ(Math.PI / 2);
    const capMesh = new THREE.Mesh(capGeo, this.woodBurnMaterial);
    capMesh.position.set(1.19, 1.24, 0);
    this.crankGroup.add(capMesh);

    // 透明加大感應區（讓使用者容易在 3D 場景直接抓到把手來搖）
    const hitGeo = new THREE.SphereGeometry(0.95, 16, 16);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.crankHitMesh = new THREE.Mesh(hitGeo, hitMat);
    this.crankHitMesh.position.set(0.65, 1.05, 0);
    this.crankGroup.add(this.crankHitMesh);
  }

  /**
   * 建立帶雷射切割微焦邊緣的木板方塊
   */
  _createWoodBox(w, h, d) {
    const geo = new THREE.BoxGeometry(w, h, d);
    // 左右前後為木紋，較薄的切面可呈現自然深淺質感
    const mesh = new THREE.Mesh(geo, this.woodMaterial);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * 綁定 3D 畫布上的手搖把手直接拖曳互動
   */
  _bind3DInteraction() {
    const dom = this.renderer.domElement;

    const updatePointer = (e) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    dom.addEventListener("pointerdown", (e) => {
      updatePointer(e);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObject(this.crankHitMesh, false);
      if (hits.length > 0) {
        this.isDraggingCrank3D = true;
        this.prevDragY = e.clientY;
        this.controls.enabled = false;
        dom.style.cursor = "grabbing";
        dom.setPointerCapture(e.pointerId);
        if (this.callbacks.onUserCrankStart) this.callbacks.onUserCrankStart();
      }
    });

    dom.addEventListener("pointermove", (e) => {
      if (this.isDraggingCrank3D) {
        const dy = e.clientY - this.prevDragY;
        this.prevDragY = e.clientY;
        if (this.callbacks.onUserCrankDelta) {
          this.callbacks.onUserCrankDelta(dy * 0.032);
        }
        return;
      }

      // 懸停把手時變更游標提示
      updatePointer(e);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObject(this.crankHitMesh, false);
      dom.style.cursor = hits.length > 0 ? "grab" : "";
    });

    const endDrag = () => {
      if (!this.isDraggingCrank3D) return;
      this.isDraggingCrank3D = false;
      this.controls.enabled = true;
      dom.style.cursor = "";
    };

    dom.addEventListener("pointerup", endDrag);
    dom.addEventListener("pointercancel", endDrag);
  }

  /**
   * 切換機身木質風格
   */
  setWoodStyle(style) {
    const newTex = createWoodTexture(style);
    if (this.woodMaterial.map) this.woodMaterial.map.dispose();
    this.woodMaterial.map = newTex;
    this.woodMaterial.needsUpdate = true;
  }

  /**
   * 載入或更新全部畫格貼圖
   * @param {Array<{source: HTMLImageElement|HTMLCanvasElement}>} sources
   * @param {'cover'|'contain'} fitMode
   */
  setFrames(sources, fitMode = "cover") {
    // 釋放舊貼圖記憶體
    this.frames.forEach((f) => {
      f.topTex.dispose();
      f.bottomTex.dispose();
    });
    this.frames = [];

    if (!sources || sources.length === 0) {
      // 建立空白提示畫格
      const emptyCanvas = document.createElement("canvas");
      emptyCanvas.width = 512;
      emptyCanvas.height = 512;
      const ctx = emptyCanvas.getContext("2d");
      ctx.fillStyle = "#f4ebdc";
      ctx.fillRect(0, 0, 512, 512);
      ctx.fillStyle = "#8a7560";
      ctx.font = "bold 28px 'Noto Sans TC', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("請上傳圖片作為動畫畫格", 256, 260);
      this.frames.push(buildSplitTextures(emptyCanvas, "cover"));
    } else {
      for (const item of sources) {
        this.frames.push(buildSplitTextures(item.source, fitMode));
      }
    }

    this.position = 0;
    this.lastIntegerFrame = 0;
    this.updateMechanicalState(0, false);
  }

  /**
   * 推進手搖位置（正值為往前翻頁，負值為倒轉）
   * @param {number} deltaFrames - 推進的畫格數量（可為小數）
   * @param {boolean} triggerSound - 是否在跨頁時觸發翻頁音效
   */
  advance(deltaFrames, triggerSound = true) {
    if (this.frames.length === 0) return;

    this.position += deltaFrames;
    this.crankAngle += deltaFrames * (Math.PI * 2 / 6); // 每轉把手一圈翻 6 頁

    const currInt = Math.floor(this.position);
    if (triggerSound && currInt !== this.lastIntegerFrame) {
      const intensity = Math.min(1.4, 0.65 + Math.abs(deltaFrames) * 5.0);
      if (this.callbacks.onFrameFlip) {
        this.callbacks.onFrameFlip(this.getCurrentFrameIndex(), intensity);
      }
    }
    this.lastIntegerFrame = currInt;

    this.updateMechanicalState(this.position, false);
  }

  /**
   * 直接跳到指定畫格
   */
  jumpToFrame(index) {
    if (this.frames.length === 0) return;
    this.position = index;
    this.lastIntegerFrame = index;
    this.updateMechanicalState(this.position, false);
  }

  getCurrentFrameIndex() {
    const n = this.frames.length;
    if (n === 0) return 0;
    return ((Math.floor(this.position) % n) + n) % n;
  }

  /**
   * 依據目前連續浮點位置更新 3D 翻頁角度、軸心與曲柄旋轉
   */
  updateMechanicalState(pos) {
    const n = this.frames.length;
    if (n === 0) return;

    const baseInt = Math.floor(pos);
    const frac = pos - baseInt; // [0, 1)

    const currIdx = ((baseInt % n) + n) % n;
    const nextIdx = (currIdx + 1) % n;

    const currFrame = this.frames[currIdx];
    const nextFrame = this.frames[nextIdx];

    // 更新四個貼圖面
    if (this.topStaticMat.map !== nextFrame.topTex) {
      this.topStaticMat.map = nextFrame.topTex;
      this.topStaticMat.needsUpdate = true;
    }
    if (this.bottomStaticMat.map !== currFrame.bottomTex) {
      this.bottomStaticMat.map = currFrame.bottomTex;
      this.bottomStaticMat.needsUpdate = true;
    }
    if (this.flapFrontMat.map !== currFrame.topTex) {
      this.flapFrontMat.map = currFrame.topTex;
      this.flapFrontMat.needsUpdate = true;
    }
    if (this.flapBackMat.map !== nextFrame.bottomTex) {
      this.flapBackMat.map = nextFrame.bottomTex;
      this.flapBackMat.needsUpdate = true;
    }

    // 擬真重力翻落曲線：蓄力 -> 加速下翻 -> 落定微彈
    let flipAngle = 0;
    if (frac < 0.12) {
      // 被頂部擋片微抵住蓄力
      flipAngle = (frac / 0.12) * 0.08;
    } else if (frac < 0.88) {
      // 重力加速由上往下翻落
      const k = (frac - 0.12) / 0.76;
      const eased = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      flipAngle = 0.08 + eased * (Math.PI - 0.08);
    } else {
      // 落定極輕微回彈
      const k = (frac - 0.88) / 0.12;
      flipAngle = Math.PI - Math.sin(k * Math.PI) * 0.045;
    }

    this.flipPivot.rotation.x = flipAngle;

    // 同步旋轉中心軸輪盤與右側手搖把手
    if (this.drumGroup) {
      this.drumGroup.rotation.x = this.crankAngle * 0.65;
    }
    if (this.crankGroup) {
      this.crankGroup.rotation.x = this.crankAngle;
    }
  }

  /**
   * 切換預設攝影機視角（帶平滑過渡，並自動適應直式手機螢幕距離）
   */
  setCameraView(viewName) {
    const aspect = this.camera.aspect || 1;
    const scale = aspect < 1 ? Math.min(1.9, 1.08 / aspect) : 1;
    const target = new THREE.Vector3(0, 2.25, 0);

    const views = {
      threequarter: { pos: new THREE.Vector3(4.8, 4.1, 7.6), target: new THREE.Vector3(0, 2.25, 0) },
      front: { pos: new THREE.Vector3(0, 2.55, 7.2), target: new THREE.Vector3(0, 2.25, 0) },
      side: { pos: new THREE.Vector3(7.8, 3.1, 2.4), target: new THREE.Vector3(0.4, 2.25, 0) },
      top: { pos: new THREE.Vector3(0.5, 8.2, 3.6), target: new THREE.Vector3(0, 2.1, 0) },
    };
    const preset = views[viewName] || views.threequarter;
    const scaledPos = preset.target
      .clone()
      .add(preset.pos.clone().sub(preset.target).multiplyScalar(scale));

    this.camLerp = {
      startPos: this.camera.position.clone(),
      endPos: scaledPos,
      startTarget: this.controls.target.clone(),
      endTarget: preset.target.clone(),
      t: 0,
    };
    void target;
  }

  /**
   * 產生發光星芒／花瓣／光點精靈貼圖
   */
  _createParticleTexture(kind = "star") {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");

    if (kind === "star") {
      const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
      grad.addColorStop(0, "rgba(255,255,255,1)");
      grad.addColorStop(0.25, "rgba(255,244,205,0.9)");
      grad.addColorStop(0.6, "rgba(180,220,255,0.28)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);

      // 十字星芒
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.beginPath();
      ctx.moveTo(32, 4);
      ctx.quadraticCurveTo(34, 30, 60, 32);
      ctx.quadraticCurveTo(34, 34, 32, 60);
      ctx.quadraticCurveTo(30, 34, 4, 32);
      ctx.quadraticCurveTo(30, 30, 32, 4);
      ctx.fill();
    } else if (kind === "sakura") {
      ctx.save();
      ctx.translate(32, 32);
      ctx.rotate(-0.3);
      const grad = ctx.createLinearGradient(0, -22, 0, 22);
      grad.addColorStop(0, "#ffd6e6");
      grad.addColorStop(1, "#ff8eb8");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -22);
      ctx.bezierCurveTo(22, -16, 20, 14, 0, 22);
      ctx.bezierCurveTo(-20, 14, -22, -16, 0, -22);
      ctx.fill();
      ctx.restore();
    } else {
      const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
      grad.addColorStop(0, "rgba(255,255,255,1)");
      grad.addColorStop(0.45, "rgba(255,255,255,0.45)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * 產生邊緣完全羽化、帶垂直光絲的真實極光漸層貼圖（絕無生硬方框邊界）
   */
  _createAuroraTexture(bottomHex, midHex, topHex) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext("2d");

    // 1. 垂直極光亮帶漸層（上下完全羽化為透明）
    const vGrad = ctx.createLinearGradient(0, 256, 0, 0);
    vGrad.addColorStop(0.0, "rgba(0,0,0,0)");
    vGrad.addColorStop(0.18, bottomHex);
    vGrad.addColorStop(0.45, midHex);
    vGrad.addColorStop(0.75, topHex);
    vGrad.addColorStop(1.0, "rgba(0,0,0,0)");
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 512, 256);

    // 2. 疊加細緻垂直極光光絲條紋
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 42; i++) {
      const x = (i / 42) * 512 + Math.sin(i * 2.3) * 8;
      const w = 4 + (i % 5) * 3;
      const alpha = 0.04 + ((i * 7) % 10) * 0.014;
      const streak = ctx.createLinearGradient(0, 240, 0, 20);
      streak.addColorStop(0, "rgba(255,255,255,0)");
      streak.addColorStop(0.25, `rgba(255,255,255,${alpha})`);
      streak.addColorStop(0.65, `rgba(255,255,255,${alpha * 0.45})`);
      streak.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = streak;
      ctx.fillRect(x, 0, w, 256);
    }

    // 3. 左右兩端平滑羽化遮罩，完全消除矩形邊緣
    ctx.globalCompositeOperation = "destination-in";
    const hMask = ctx.createLinearGradient(0, 0, 512, 0);
    hMask.addColorStop(0.0, "rgba(0,0,0,0)");
    hMask.addColorStop(0.18, "rgba(0,0,0,0.85)");
    hMask.addColorStop(0.5, "rgba(0,0,0,1)");
    hMask.addColorStop(0.82, "rgba(0,0,0,0.85)");
    hMask.addColorStop(1.0, "rgba(0,0,0,0)");
    ctx.fillStyle = hMask;
    ctx.fillRect(0, 0, 512, 256);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * 切換動畫機外的動態 3D 背景場景
   * @param {'studio'|'starfield'|'sakura'|'aurora'|'cyber'} theme
   */
  setSceneTheme(theme = "studio") {
    this.sceneTheme = theme;

    // 清除先前的動態背景物件並釋放資源
    while (this.envGroup.children.length > 0) {
      const child = this.envGroup.children[0];
      this.envGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => {
            if (m.map) m.map.dispose();
            m.dispose();
          });
        } else {
          if (child.material.map) child.material.map.dispose();
          child.material.dispose();
        }
      }
    }
    this.envUpdaters = [];

    // 預設還原暖光工坊光線與桌面
    this.tableMat.color.setHex(0x1c1714);
    this.ringMat.color.setHex(0xe6a24c);
    this.ringMat.opacity = 0.16;
    this.rimLight.color.setHex(0x9ec5e8);
    this.rimLight.intensity = 0.65;
    this.frontFill.color.setHex(0xffdca8);
    this.frontFill.intensity = 0.75;

    if (theme === "starfield") {
      this.tableMat.color.setHex(0x0d1222);
      this.ringMat.color.setHex(0x7cc8ff);
      this.ringMat.opacity = 0.3;
      this.rimLight.color.setHex(0x7fb8ff);
      this.rimLight.intensity = 1.05;

      const starTex = this._createParticleTexture("star");
      const count = 260;
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const baseColors = [];
      const phases = [];
      const speeds = [];

      const starPalette = [
        new THREE.Color(0xffffff),
        new THREE.Color(0xffe9a6),
        new THREE.Color(0xa6d8ff),
        new THREE.Color(0xffd0ec),
      ];

      for (let i = 0; i < count; i++) {
        const r = 6.2 + Math.random() * 14;
        const theta = Math.random() * Math.PI * 2;
        const y = 0.6 + Math.random() * 12;
        positions[i * 3] = Math.cos(theta) * r;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = Math.sin(theta) * r;

        const col = starPalette[i % starPalette.length];
        baseColors.push(col);
        phases.push(Math.random() * Math.PI * 2);
        speeds.push(1.8 + Math.random() * 3.2);
        colors[i * 3] = col.r;
        colors[i * 3 + 1] = col.g;
        colors[i * 3 + 2] = col.b;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

      const mat = new THREE.PointsMaterial({
        size: 0.68,
        map: starTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      const stars = new THREE.Points(geo, mat);
      this.envGroup.add(stars);

      this.envUpdaters.push((t) => {
        stars.rotation.y = t * 0.045;
        const attr = geo.getAttribute("color");
        for (let i = 0; i < count; i++) {
          const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * speeds[i] + phases[i]));
          const bc = baseColors[i];
          attr.setXYZ(i, bc.r * twinkle, bc.g * twinkle, bc.b * twinkle);
        }
        attr.needsUpdate = true;
      });
    } else if (theme === "sakura") {
      this.tableMat.color.setHex(0x21141c);
      this.ringMat.color.setHex(0xff9ec4);
      this.ringMat.opacity = 0.28;
      this.rimLight.color.setHex(0xffb6d5);
      this.rimLight.intensity = 0.95;

      const petalTex = this._createParticleTexture("sakura");
      const count = 130;
      const positions = new Float32Array(count * 3);
      const drifts = [];

      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 18;
        positions[i * 3 + 1] = Math.random() * 11;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 18;
        drifts.push({
          fall: 0.45 + Math.random() * 0.55,
          sway: 0.6 + Math.random() * 1.1,
          phase: Math.random() * Math.PI * 2,
          windX: 0.25 + Math.random() * 0.25,
        });
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({
        size: 0.52,
        map: petalTex,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      });

      const petals = new THREE.Points(geo, mat);
      this.envGroup.add(petals);

      this.envUpdaters.push((t, dt) => {
        const attr = geo.getAttribute("position");
        for (let i = 0; i < count; i++) {
          const d = drifts[i];
          let x = attr.getX(i) + (d.windX + Math.sin(t * d.sway + d.phase) * 0.35) * dt;
          let y = attr.getY(i) - d.fall * dt;
          let z = attr.getZ(i) + Math.cos(t * d.sway + d.phase) * 0.22 * dt;
          if (y < 0.15) {
            y = 10.8;
            x = (Math.random() - 0.5) * 18;
            z = (Math.random() - 0.5) * 18;
          }
          if (x > 9.5) x = -9.5;
          attr.setXYZ(i, x, y, z);
        }
        attr.needsUpdate = true;
      });
    } else if (theme === "aurora") {
      this.tableMat.color.setHex(0x0b1a20);
      this.ringMat.color.setHex(0x38f2c2);
      this.ringMat.opacity = 0.3;
      this.rimLight.color.setHex(0x52f2c8);
      this.rimLight.intensity = 1.15;

      // 三道羽化柔光的環繞流動極光光簾（無生硬方框）
      const auroraSpecs = [
        {
          colors: ["rgba(44, 245, 181, 0.72)", "rgba(56, 182, 255, 0.42)", "rgba(130, 80, 255, 0.14)"],
          y: 6.4,
          radius: 13.5,
          height: 7.2,
          rotY: 0,
        },
        {
          colors: ["rgba(56, 232, 255, 0.58)", "rgba(140, 92, 255, 0.36)", "rgba(255, 92, 195, 0.1)"],
          y: 7.4,
          radius: 15.2,
          height: 8.2,
          rotY: 0.32,
        },
        {
          colors: ["rgba(92, 255, 168, 0.48)", "rgba(44, 210, 230, 0.28)", "rgba(80, 120, 255, 0.08)"],
          y: 5.8,
          radius: 12.2,
          height: 6.4,
          rotY: -0.28,
        },
      ];

      const ribbons = [];
      auroraSpecs.forEach((spec, idx) => {
        const tex = this._createAuroraTexture(...spec.colors);
        // 寬廣弧形光簾，環繞於遠景天空
        const geo = new THREE.PlaneGeometry(34, spec.height, 48, 4);
        const pos = geo.attributes.position;
        const basePoints = [];
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const y = pos.getY(i);
          const angle = (x / 34) * Math.PI * 1.15;
          const arcX = Math.sin(angle) * spec.radius;
          const arcZ = -Math.cos(angle) * spec.radius;
          pos.setXYZ(i, arcX, y, arcZ);
          basePoints.push({ x: arcX, y, z: arcZ, angle });
        }
        pos.needsUpdate = true;

        const mat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(0, spec.y, 0);
        mesh.rotation.y = spec.rotY;
        this.envGroup.add(mesh);
        ribbons.push({ geo, idx, basePoints });
      });

      // 極光漂浮星塵光點
      const dotTex = this._createParticleTexture("glow");
      const count = 150;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const r = 6.2 + Math.random() * 13;
        const a = Math.random() * Math.PI * 2;
        positions[i * 3] = Math.cos(a) * r;
        positions[i * 3 + 1] = 0.8 + Math.random() * 10;
        positions[i * 3 + 2] = Math.sin(a) * r;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const pMat = new THREE.PointsMaterial({
        size: 0.36,
        map: dotTex,
        color: 0x8efce5,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sparks = new THREE.Points(pGeo, pMat);
      this.envGroup.add(sparks);

      this.envUpdaters.push((t) => {
        sparks.rotation.y = -t * 0.035;
        ribbons.forEach(({ geo, idx, basePoints }) => {
          const pos = geo.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const bp = basePoints[i];
            const wave =
              Math.sin(bp.angle * 3.4 + t * (0.75 + idx * 0.2) + idx * 1.9) * 1.15 +
              Math.cos(bp.angle * 6.0 - t * 0.55) * 0.45;
            pos.setXYZ(i, bp.x, bp.y + wave * 0.28, bp.z + wave);
          }
          pos.needsUpdate = true;
        });
      });
    } else if (theme === "cyber") {
      this.tableMat.color.setHex(0x110c24);
      this.ringMat.color.setHex(0x00f5ff);
      this.ringMat.opacity = 0.48;
      this.rimLight.color.setHex(0xff2a85);
      this.rimLight.intensity = 1.25;
      this.frontFill.color.setHex(0x9ceeff);
      this.frontFill.intensity = 0.85;

      // 地面霓虹透視網格
      const grid = new THREE.GridHelper(24, 24, 0x00f5ff, 0x7b2cbf);
      grid.position.y = 0.015;
      this.envGroup.add(grid);

      // 霓虹漂浮粒子
      const dotTex = this._createParticleTexture("glow");
      const count = 160;
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const cCyan = new THREE.Color(0x00f5ff);
      const cPink = new THREE.Color(0xff2a85);
      for (let i = 0; i < count; i++) {
        const r = 5.5 + Math.random() * 12;
        const a = Math.random() * Math.PI * 2;
        positions[i * 3] = Math.cos(a) * r;
        positions[i * 3 + 1] = 0.5 + Math.random() * 9.5;
        positions[i * 3 + 2] = Math.sin(a) * r;
        const c = i % 2 === 0 ? cCyan : cPink;
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      pGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      const pMat = new THREE.PointsMaterial({
        size: 0.45,
        map: dotTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const neonDust = new THREE.Points(pGeo, pMat);
      this.envGroup.add(neonDust);

      this.envUpdaters.push((t) => {
        neonDust.rotation.y = t * 0.08;
        neonDust.position.y = Math.sin(t * 1.1) * 0.25;
      });
    }
  }

  /**
   * 取得目前場景對應的背景漸層色票（供拍照／錄影合成一致背景）
   */
  getSceneBgColors() {
    const map = {
      studio: ["#2c2520", "#191512", "#0f0d0b"],
      starfield: ["#18254a", "#0c1228", "#050712"],
      sakura: ["#3a2033", "#221320", "#120a12"],
      aurora: ["#103840", "#0b1e2c", "#050b14"],
      cyber: ["#28104a", "#14092a", "#090414"],
    };
    return map[this.sceneTheme] || map.studio;
  }

  /**
   * 取得目前 WebGL 畫布（供錄影即時合成使用）
   */
  getCanvas() {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement;
  }

  /**
   * 以目前視角與高解析度渲染快照（保持與取景框完全一致的所見即所得構圖）
   * @param {(webglCanvas: HTMLCanvasElement) => void} callback
   */
  renderHighResSnapshot(callback) {
    const prevW = this.container.clientWidth || 800;
    const prevH = this.container.clientHeight || 600;
    const prevPixelRatio = this.renderer.getPixelRatio();

    // 以高倍率渲染目前視口比例，讓中心裁切與預覽取景框 100% 一致
    const scaleFactor = Math.max(2, Math.ceil(1920 / Math.min(prevW, prevH)));
    const targetRatio = Math.min(3, scaleFactor);

    this.renderer.setPixelRatio(targetRatio);
    this.renderer.setSize(prevW, prevH, false);
    this.renderer.render(this.scene, this.camera);

    try {
      callback(this.renderer.domElement);
    } finally {
      this.renderer.setPixelRatio(prevPixelRatio);
      this.renderer.setSize(prevW, prevH, false);
      this.renderer.render(this.scene, this.camera);
    }
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    const prevAspect = this.camera.aspect;
    const newAspect = w / h;
    this.camera.aspect = newAspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);

    // 橫直螢幕大幅切換時自動微調鏡頭距離，避免手機直式左右裁切
    if ((prevAspect >= 1 && newAspect < 1) || (prevAspect < 1 && newAspect >= 1)) {
      this.setCameraView("threequarter");
    }
  }

  _startLoop() {
    let prevNow = performance.now();

    const animate = (now) => {
      requestAnimationFrame(animate);
      const dt = Math.min((now - prevNow) / 1000, 0.05);
      prevNow = now;
      const elapsed = (now - this.envStartTime) / 1000;

      if (this.camLerp) {
        this.camLerp.t += 0.065;
        const ease = 1 - Math.pow(1 - Math.min(this.camLerp.t, 1), 3);
        this.camera.position.lerpVectors(this.camLerp.startPos, this.camLerp.endPos, ease);
        this.controls.target.lerpVectors(this.camLerp.startTarget, this.camLerp.endTarget, ease);
        if (this.camLerp.t >= 1) this.camLerp = null;
      }

      for (const updater of this.envUpdaters) {
        updater(elapsed, dt);
      }

      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    requestAnimationFrame(animate);
  }
}
