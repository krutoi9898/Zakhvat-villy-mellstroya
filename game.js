(() => {
  "use strict";

  // ===================== КОНСТАНТЫ И НАСТРОЙКИ =====================
  const WORLD_SIZE = 1800;
  const MAIN_TRENCH = { x: 180, y: 180 };
  const WALK_SPEED = 12.6;     // ~1130м / 12.6 = ~90 сек (1 мин 30 сек)
  const SPRINT_SPEED = 16.5;
  const ESCORT_SPEED = 11.2;

  const DIFFS = {
    easy:   { label: "Лёгкий",   hungerRate: 0.28, heatMult: 0.65, enemyDmg: 0.58, ewMult: 0.55, initGuards: 34, maxGuards: 44, patrolAggro: 0.72, vehDroneCd: 12.5, initEnemyCars: 2, initEnemyTanks: 0, maxEnemyVeh: 2, enemyTankChance: 0.12, enemyVehCd: 52 },
    normal: { label: "Средний",  hungerRate: 0.46, heatMult: 1.00, enemyDmg: 1.00, ewMult: 1.00, initGuards: 48, maxGuards: 62, patrolAggro: 1.00, vehDroneCd: 9.0,  initEnemyCars: 3, initEnemyTanks: 1, maxEnemyVeh: 4, enemyTankChance: 0.30, enemyVehCd: 38 },
    hard:   { label: "Сложный",  hungerRate: 0.68, heatMult: 1.35, enemyDmg: 1.35, ewMult: 1.35, initGuards: 64, maxGuards: 80, patrolAggro: 1.32, vehDroneCd: 6.8,  initEnemyCars: 3, initEnemyTanks: 2, maxEnemyVeh: 6, enemyTankChance: 0.55, enemyVehCd: 26 },
    insane: { label: "Хардкор",  hungerRate: 0.88, heatMult: 1.70, enemyDmg: 1.72, ewMult: 1.65, initGuards: 80, maxGuards: 98, patrolAggro: 1.65, vehDroneCd: 5.0,  initEnemyCars: 3, initEnemyTanks: 5, maxEnemyVeh: 9, enemyTankChance: 0.82, enemyVehCd: 17 }
  };

  // Все 4 виллы имеют абсолютно ОДИНАКОВУЮ планировку из 7 секторов!
  const SECTOR_DEFS = [
    { name: "Главный особняк",     ox:   0, oy:   0, w: 30, d: 24, h: 14, col: "#ece7dc", roof: "#cfa23e", accent: "#d4a94a", isMain: true },
    { name: "Стрим-студия",        ox: -36, oy: -10, w: 22, d: 20, h: 11, col: "#2c1e3e", roof: "#7e22ce", accent: "#c084fc", isStudio: true },
    { name: "Бассейн и терраса",   ox:  35, oy:  -6, w: 26, d: 22, h:  3.6, col: "#e6e2d8", roof: "#d4cfc2", accent: "#06b6d4", isPool: true },
    { name: "Гараж суперкаров",    ox: -28, oy:  30, w: 26, d: 18, h:  8, col: "#353b45", roof: "#dc2626", accent: "#f87171" },
    { name: "Казарма охраны",      ox:  30, oy:  30, w: 24, d: 18, h:  9, col: "#4c5448", roof: "#363d33", accent: "#3b82f6" },
    { name: "Вертолётная площадка",ox:   2, oy: -36, w: 24, d: 24, h:  3.2, col: "#525866", roof: "#64748b", accent: "#facc15", isHeli: true },
    { name: "Вышка РЭБ и склад",   ox:   0, oy:  40, w: 18, d: 18, h: 14, col: "#3f4652", roof: "#1e293b", accent: "#ef4444", isEW: true }
  ];

  // ===================== DOM И КОНТЕКСТЫ =====================
  const glCanvas = document.getElementById("glCanvas");
  const ovCanvas = document.getElementById("overlayCanvas");
  const ovCtx = ovCanvas.getContext("2d");

  const minimapCanvas = document.getElementById("minimapCanvas");
  const miniCtx = minimapCanvas.getContext("2d");

  const bigMapCanvas = document.getElementById("bigMapCanvas");
  const bigMapCtx = bigMapCanvas.getContext("2d");

  // Буфер стоп-кадра дрона при попадании (NO SIGNAL 1.5 сек!)
  const freezeCanvas = document.createElement("canvas");
  const freezeCtx = freezeCanvas.getContext("2d");

  const FOG_RES = 180;
  const fogCanvas = document.createElement("canvas");
  fogCanvas.width = FOG_RES;
  fogCanvas.height = FOG_RES;
  const fogCtx = fogCanvas.getContext("2d");

  const R3D = new window.Renderer3D(glCanvas);

  const el = {
    startScreen: document.getElementById("startScreen"),
    endScreen: document.getElementById("endScreen"),
    hud: document.getElementById("hud"),
    menuMellImg: document.getElementById("menuMellImg"),
    streamMellImg: document.getElementById("streamMellImg"),
    endMellImg: document.getElementById("endMellImg"),
    diffSelector: document.getElementById("diffSelector"),
    btnStartGame: document.getElementById("btnStartGame"),
    btnRestart: document.getElementById("btnRestart"),

    hpBar: document.getElementById("hpBar"),
    hpVal: document.getElementById("hpVal"),
    armorBar: document.getElementById("armorBar"),
    armorVal: document.getElementById("armorVal"),
    foodBar: document.getElementById("foodBar"),
    foodVal: document.getElementById("foodVal"),
    foodResVal: document.getElementById("foodResVal"),
    foodPillBtn: document.getElementById("foodPillBtn"),
    heatBar: document.getElementById("heatBar"),
    heatVal: document.getElementById("heatVal"),
    ptsVal: document.getElementById("ptsVal"),
    ammoVal: document.getElementById("ammoVal"),
    villaVal: document.getElementById("villaVal"),

    modeBadge: document.getElementById("modeBadge"),
    objectiveText: document.getElementById("objectiveText"),
    stealthBadge: document.getElementById("stealthBadge"),
    r280Alert: document.getElementById("r280Alert"),
    enemyDroneAlert: document.getElementById("enemyDroneAlert"),
    shahedAlert: document.getElementById("shahedAlert"),
    krosSpeechBanner: document.getElementById("krosSpeechBanner"),
    alertToast: document.getElementById("alertToast"),
    contextActionBtn: document.getElementById("contextActionBtn"),
    crosshair: document.getElementById("crosshair"),
    hitmarker: document.getElementById("hitmarker"),

    droneHud: document.getElementById("droneHud"),
    btnDriftMode: document.getElementById("btnDriftMode"),
    btnAutoLock: document.getElementById("btnAutoLock"),
    btnDroneExit: document.getElementById("btnDroneExit"),
    vehicleHud: document.getElementById("vehicleHud"),
    vehName: document.getElementById("vehName"),
    vehHpText: document.getElementById("vehHpText"),
    vehDefenseText: document.getElementById("vehDefenseText"),
    btnMountNearby: document.getElementById("btnMountNearby"),
    btnQuickBuyMount: document.getElementById("btnQuickBuyMount"),
    btnExitVehicle: document.getElementById("btnExitVehicle"),

    streamWidget: document.getElementById("streamWidget"),
    streamToggleHeader: document.getElementById("streamToggleHeader"),
    btnToggleStream: document.getElementById("btnToggleStream"),
    streamViewers: document.getElementById("streamViewers"),
    streamCaption: document.getElementById("streamCaption"),
    streamChat: document.getElementById("streamChat"),

    minimapBox: document.getElementById("minimapBox"),
    mapModal: document.getElementById("mapModal"),
    btnCloseMap: document.getElementById("btnCloseMap"),
    mapStatsText: document.getElementById("mapStatsText"),
    btnMapZoomIn: document.getElementById("btnMapZoomIn"),
    btnMapZoomOut: document.getElementById("btnMapZoomOut"),
    btnMapReset: document.getElementById("btnMapReset"),
    btnMapArtillery: document.getElementById("btnMapArtillery"),
    mapZoomTag: document.getElementById("mapZoomTag"),

    shopModal: document.getElementById("shopModal"),
    btnCloseShop: document.getElementById("btnCloseShop"),
    shopPtsVal: document.getElementById("shopPtsVal"),
    trooperList: document.getElementById("trooperList"),

    btnUnitMain: document.getElementById("btnUnitMain"),
    btnSwitchTrooper: document.getElementById("btnSwitchTrooper"),
    btnLaunchAnalog: document.getElementById("btnLaunchAnalog"),
    btnLaunchFiber: document.getElementById("btnLaunchFiber"),
    btnLaunchDrop: document.getElementById("btnLaunchDrop"),
    btnLaunchMissile: document.getElementById("btnLaunchMissile"),
    btnEatReserve: document.getElementById("btnEatReserve"),
    eatDockTag: document.getElementById("eatDockTag"),
    btnOpenShop: document.getElementById("btnOpenShop"),
    btnMute: document.getElementById("btnMute"),

    trooperCountTag: document.getElementById("trooperCountTag"),
    analogCountTag: document.getElementById("analogCountTag"),
    fiberCountTag: document.getElementById("fiberCountTag"),
    dropCountTag: document.getElementById("dropCountTag"),
    missileCountTag: document.getElementById("missileCountTag"),
    muteTag: document.getElementById("muteTag"),

    mobileControls: document.getElementById("mobileControls"),
    btnToggleTouch: document.getElementById("btnToggleTouch"),
    btnFullscreen: document.getElementById("btnFullscreen"),
    btnMenuFullscreen: document.getElementById("btnMenuFullscreen"),
    joyZone: document.getElementById("joyZone"),
    joyStick: document.getElementById("joyStick"),
    droneAltBtns: document.getElementById("droneAltBtns"),
    footMobBtns: document.getElementById("footMobBtns"),
    btnAltUp: document.getElementById("btnAltUp"),
    btnAltDown: document.getElementById("btnAltDown"),
    btnReturnBase: document.getElementById("btnReturnBase"),
    btnMobAim: document.getElementById("btnMobAim"),
    btnMobSprint: document.getElementById("btnMobSprint"),
    btnMobReload: document.getElementById("btnMobReload"),
    btnMobFire: document.getElementById("btnMobFire"),
    btnMobFireLeft: document.getElementById("btnMobFireLeft"),

    endTitle: document.getElementById("endTitle"),
    endSubtitle: document.getElementById("endSubtitle"),
    endStats: document.getElementById("endStats")
  };

  el.menuMellImg.src = window.GAME_ASSETS.mellstroyStreamImg;
  el.streamMellImg.src = window.GAME_ASSETS.mellstroyStreamImg;
  el.endMellImg.src = window.GAME_ASSETS.mellstroyStreamImg;

  // ===================== СОСТОЯНИЕ И ВВОД =====================
  let selectedDiff = "normal";
  let G = null;
  let lastTime = 0;
  let toastTimer = 0;
  let hitmarkerTimer = 0;
  let hitmarkerHead = false;
  let adsLerp = 0;
  const isTouchDevice = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0);
  let touchControlsEnabled = isTouchDevice;
  const mapView = { zoom: 1.0, cx: WORLD_SIZE * 0.5, cy: WORLD_SIZE * 0.5, artyMode: false, dragging: false, moved: false, lastX: 0, lastY: 0 };

  const keys = {};
  const input = {
    fire: false,
    ads: false,
    sprint: false,
    altUp: false,
    altDown: false,
    joyX: 0,
    joyY: 0,
    draggingMouse: false,
    lastMouseX: 0,
    lastMouseY: 0,
    lookTouchId: null,
    lastTouchX: 0,
    lastTouchY: 0,
    joyTouchId: null
  };

  // ===================== УТИЛИТЫ =====================
  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, mn, mx) { return v < mn ? mn : (v > mx ? mx : v); }
  function dist2D(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
  function normAngle(a) {
    if (!Number.isFinite(a)) return 0;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function showToast(msg, dur = 3.0) {
    el.alertToast.textContent = msg;
    el.alertToast.classList.remove("hidden");
    toastTimer = dur;
  }

  function calcAntiDroneChance(trooperCount) {
    if (trooperCount <= 0) return 0;
    return Math.min(0.95, 1 - Math.pow(0.72, trooperCount));
  }

  // ===================== СТРИМ МЕЛЛСТРОЯ =====================
  const CHAT_USERS = ["mell_fan777", "donater_pro", "azino_king", "sanya_fpv", "twitch_ban", "luxury_boy", "shaurma_lord", "kiber_kot", "dubai_2026", "vanya_okop"];
  const AMBIENT_CHAT = [
    "хахахахах 4 одинаковые виллы ищи теперь",
    "МЕЛЛ ОГЛЯНИСЬ ТАМ ТАНК ЕДЕТ",
    "запускайте рой FPV на эту тачку!!",
    "донат 10000р: чекни крышу бро",
    "АХАХАХА ЛОГИСТ БЕЖИТ С ЕДОЙ",
    "штурмовики на броне сбивают дроны!",
    "куб меллстроя имба ахахах",
    "попадание в кабину будет жёстко",
    "хэдшот прямо в шлем 🔥"
  ];

  function addStreamChat(user, text, isSystem = false) {
    const div = document.createElement("div");
    div.className = "chat-line";
    div.innerHTML = isSystem
      ? `<b style="color:#facc15">★ ${user}:</b> ${text}`
      : `<b>${user}:</b> ${text}`;
    el.streamChat.appendChild(div);
    while (el.streamChat.children.length > 5) {
      el.streamChat.removeChild(el.streamChat.firstChild);
    }
  }

  function triggerStreamEvent(caption, chatMsg, viewerSpike = 0) {
    if (!G) return;
    el.streamCaption.textContent = `«${caption}»`;
    G.streamViewers = Math.max(45000, G.streamViewers + viewerSpike);
    el.streamViewers.textContent = `👁 ${(G.streamViewers / 1000).toFixed(1)}K`;
    if (chatMsg) addStreamChat("ДОНАТ", chatMsg, true);
    for (let i = 0; i < 2; i++) {
      const u = CHAT_USERS[Math.floor(Math.random() * CHAT_USERS.length)];
      addStreamChat(u, AMBIENT_CHAT[Math.floor(Math.random() * AMBIENT_CHAT.length)]);
    }
  }

  // ===================== ТУМАН ВОЙНЫ =====================
  function initFog() {
    fogCtx.globalCompositeOperation = "source-over";
    fogCtx.fillStyle = "#080d12";
    fogCtx.fillRect(0, 0, FOG_RES, FOG_RES);
  }

  function revealFog(wx, wy, radiusMeters) {
    const fx = (wx / WORLD_SIZE) * FOG_RES;
    const fy = (wy / WORLD_SIZE) * FOG_RES;
    const fr = (radiusMeters / WORLD_SIZE) * FOG_RES;
    fogCtx.save();
    fogCtx.globalCompositeOperation = "destination-out";
    const grad = fogCtx.createRadialGradient(fx, fy, fr * 0.45, fx, fy, fr);
    grad.addColorStop(0, "rgba(0,0,0,1)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    fogCtx.fillStyle = grad;
    fogCtx.beginPath();
    fogCtx.arc(fx, fy, fr, 0, Math.PI * 2);
    fogCtx.fill();
    fogCtx.restore();
  }

  function computeFogPercent() {
    const data = fogCtx.getImageData(0, 0, FOG_RES, FOG_RES).data;
    let cleared = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 120) cleared++;
    return Math.round((cleared / (FOG_RES * FOG_RES)) * 100);
  }

  // ===================== ГЕНЕРАЦИЯ МИРА =====================
  function createGame(diffKey) {
    const cfg = DIFFS[diffKey] || DIFFS.normal;

    // 1. НАСТОЯЩИЕ ОКОПЫ ПРЯМ В ГРУНТЕ (-1.55м): главный FPV-комплекс + 4 FPV-базы + 4 боевых зигзаг-окопа!
    function buildDugTrench(id, name, cellX, cellZ, span, isMain, isFpvBase) {
      const TILE = 30; // совпадает с сеткой рельефа 60x60 (1800/60 = 30м)
      const x0 = cellX * TILE, y0 = cellZ * TILE;
      const size = span * TILE;
      const cx = x0 + size * 0.5, cy = y0 + size * 0.5;
      const N = span === 2 ? 16 : 10;
      const cellSize = size / N;
      const grid = new Float32Array(N * N); // 0 = уровень грунта

      const setRect = (gx0, gz0, gx1, gz1, h) => {
        for (let gz = Math.max(0, gz0); gz <= Math.min(N - 1, gz1); gz++) {
          for (let gx = Math.max(0, gx0); gx <= Math.min(N - 1, gx1); gx++) {
            grid[gz * N + gx] = h;
          }
        }
      };

      let dugout = null;
      if (span === 2) {
        // Главный укреплённый окопный комплекс 60x60м (выкопан прямо в земле!)
        // Внешний грунтовый бруствер (+0.55м)
        setRect(2, 2, 13, 13, 0.55);
        setRect(3, 3, 12, 12, 0.0);
        // Стрелковая ступенька по периметру (-0.65м)
        setRect(3, 3, 12, 12, -0.65);
        // Глубокий периметровый и крестовой ход сообщения (-1.55м ниже уровня земли!)
        setRect(4, 4, 11, 5, -1.55);
        setRect(4, 10, 11, 11, -1.55);
        setRect(4, 4, 5, 11, -1.55);
        setRect(10, 4, 11, 11, -1.55);
        // Центральный блиндажный отсек и ходы (-1.55м)
        setRect(6, 6, 9, 9, -1.55);
        // Пологие спуски-выходы (аппарели) на восток и юг
        setRect(12, 7, 12, 8, -1.0);
        setRect(13, 7, 13, 8, -0.45);
        setRect(14, 7, 14, 8, 0.0);
        setRect(7, 12, 8, 12, -1.0);
        setRect(7, 13, 8, 13, -0.45);
        setRect(7, 14, 8, 14, 0.0);

        dugout = { x: x0 + 5.0 * cellSize, y: y0 + 5.0 * cellSize, w: cellSize * 2.1, d: cellSize * 2.1 };
      } else {
        // Полевой / FPV окоп 30x30м (зигзагообразная траншея в грунте!)
        // Бруствер (+0.52м) вокруг траншеи
        setRect(1, 1, 8, 8, 0.52);
        setRect(2, 2, 7, 7, 0.0);
        // Стрелковая ступенька (-0.65м)
        setRect(2, 2, 7, 7, -0.65);
        // Зигзаг глубокой траншеи (-1.55м)
        setRect(3, 2, 4, 6, -1.55);
        setRect(4, 5, 7, 6, -1.55);
        setRect(6, 3, 7, 7, -1.55);
        // Пологий спуск-вход со стороны базы (-X и -Z)
        setRect(2, 4, 2, 4, -1.0);
        setRect(1, 4, 1, 4, -0.45);
        setRect(0, 4, 0, 4, 0.0);
        setRect(5, 7, 5, 7, -1.0);
        setRect(5, 8, 5, 8, -0.45);
        setRect(5, 9, 5, 9, 0.0);

        dugout = { x: x0 + 3.5 * cellSize, y: y0 + 3.0 * cellSize, w: cellSize * 1.9, d: cellSize * 1.8 };
      }

      const padX = isMain ? (x0 + 10.5 * cellSize) : (x0 + 6.5 * cellSize);
      const padY = isMain ? (y0 + 10.5 * cellSize) : (y0 + 3.5 * cellSize);
      const padZ = -1.55;
      const antX = x0 + (isMain ? 2.5 : 1.5) * cellSize;
      const antY = y0 + (isMain ? 2.5 : 1.5) * cellSize;

      return {
        id, name, cellX, cellZ, span,
        x0, y0, size, x: cx, y: cy,
        radius: size * 0.45,
        N, cellSize, grid,
        dugout, isMain, isFpvBase,
        padX, padY, padZ, antX, antY
      };
    }

    const trenches = [
      buildDugTrench(0, "Главный окоп FPV",    5,  5, 2, true,  true),  // центр (180, 180)
      buildDugTrench(1, "FPV-база «Север»",   22,  8, 1, false, true),  // (675, 255)
      buildDugTrench(2, "FPV-база «Запад»",    8, 24, 1, false, true),  // (255, 735)
      buildDugTrench(3, "FPV-база «Центр»",   25, 25, 1, false, true),  // (765, 765)
      buildDugTrench(4, "FPV-база «Восток»",  40, 15, 1, false, true),  // (1215, 465)
      // Дополнительные боевые окопы в грунте на подступах!
      buildDugTrench(5, "Окоп «Передовой-1»", 15, 15, 1, false, false), // (465, 465)
      buildDugTrench(6, "Окоп «Южный»",       17, 33, 1, false, false), // (525, 1005)
      buildDugTrench(7, "Окоп «Восточный»",   33, 19, 1, false, false), // (1005, 585)
      buildDugTrench(8, "Окоп «Штурмовой»",   34, 34, 1, false, false)  // (1035, 1035)
    ];

    // 1b. РЕКА (x = 890), ШИРОКАЯ ТРАССА Р-280 (y = 900, МИНЫ + РОЙ FPV) И 8-ПРОЛЁТНЫЙ РАЗРУШАЕМЫЙ/ЧИНИМЫЙ МОСТ!
    const river = { x: 890, halfW: 56 };
    const highwayR280 = { y: 900, width: 15.5, dangerBand: 62 };

    const bridgeSpans = [];
    const brStart = 810, brSpanLen = 20, brCount = 8;
    for (let i = 0; i < brCount; i++) {
      bridgeSpans.push({
        id: i,
        x0: brStart + i * brSpanLen,
        x1: brStart + (i + 1) * brSpanLen,
        cx: brStart + (i + 0.5) * brSpanLen,
        hp: 200,
        maxHp: 200,
        alive: true
      });
    }
    const bridge = {
      y: highwayR280.y,
      cx: brStart + (brCount * brSpanLen) * 0.5, // 890
      xStart: brStart,                           // 810
      xEnd: brStart + brCount * brSpanLen,       // 970
      rampWestStart: 755,
      rampEastEnd: 1025,
      width: 15.5,
      deckY: 6.2,
      spanLen: brSpanLen,
      spans: bridgeSpans,
      repairingSpanId: null
    };

    function distToRiver(x, y) {
      return Math.abs(x - river.x);
    }

    // 2. 4 ПОЛНОСТЬЮ ОДИНАКОВЫЕ ВИЛЛЫ (не пересекаются с рекой, мостом и трассой Р-280!)
    const villas = [];
    let rvx = 1320, rvy = 1320;
    for (let tries = 0; tries < 300; tries++) {
      const ang = rand(0.10, Math.PI * 0.48);
      const d = rand(1060, 1240);
      const tx = MAIN_TRENCH.x + Math.cos(ang) * d;
      const ty = MAIN_TRENCH.y + Math.sin(ang) * d;
      if (tx > 240 && tx < WORLD_SIZE - 190 && ty > 240 && ty < WORLD_SIZE - 190) {
        const okRiver = Math.abs(tx - river.x) > river.halfW + 105;
        const okHw = Math.abs(ty - highwayR280.y) > 108;
        if (okRiver && okHw && trenches.every(tr => dist2D(tx, ty, tr.x, tr.y) > 175)) {
          rvx = tx; rvy = ty; break;
        }
      }
    }

    const villaCoords = [{ x: rvx, y: rvy, isReal: true }];
    for (let k = 0; k < 3; k++) {
      let fx = 1380, fy = 420;
      for (let t = 0; t < 300; t++) {
        fx = rand(260, WORLD_SIZE - 190);
        fy = rand(260, WORLD_SIZE - 190);
        const okRiver = Math.abs(fx - river.x) > river.halfW + 105;
        const okHw = Math.abs(fy - highwayR280.y) > 108;
        const okTrench = trenches.every(tr => dist2D(fx, fy, tr.x, tr.y) > 180);
        const okMain = dist2D(fx, fy, MAIN_TRENCH.x, MAIN_TRENCH.y) > 420;
        const okVillas = villaCoords.every(vc => dist2D(fx, fy, vc.x, vc.y) > 350);
        if (okRiver && okHw && okTrench && okMain && okVillas) break;
      }
      villaCoords.push({ x: fx, y: fy, isReal: false });
    }

    villaCoords.forEach((vc, vIdx) => {
      const sectors = SECTOR_DEFS.map((s, sIdx) => ({
        id: vIdx * 10 + sIdx,
        name: s.name,
        x: vc.x + s.ox,
        y: vc.y + s.oy,
        w: s.w, d: s.d, h: s.h,
        col: s.col, roof: s.roof, accent: s.accent,
        isMain: !!s.isMain,
        isStudio: !!s.isStudio,
        isPool: !!s.isPool,
        isHeli: !!s.isHeli,
        isEW: !!s.isEW,
        hp: 400,
        alive: true
      }));
      villas.push({
        id: vIdx,
        isReal: vc.isReal,
        x: vc.x,
        y: vc.y,
        sectors
      });
    });

    const realVilla = villas[0];

    // 3. Грунтовые дороги между окопами
    function makeTrimmedRoad(a, b, padA, padB, w) {
      const dx = b.x - a.x, dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      if (len <= padA + padB + 10) return null;
      return {
        x1: a.x + (dx / len) * padA,
        y1: a.y + (dy / len) * padA,
        x2: b.x - (dx / len) * padB,
        y2: b.y - (dy / len) * padB,
        w
      };
    }
    const roads = [
      makeTrimmedRoad(trenches[0], trenches[1], 36, 22, 7),
      makeTrimmedRoad(trenches[0], trenches[2], 36, 22, 7),
      makeTrimmedRoad(trenches[0], trenches[5], 36, 22, 7),
      makeTrimmedRoad(trenches[5], trenches[3], 22, 22, 7),
      makeTrimmedRoad(trenches[1], trenches[4], 22, 22, 6.5)
    ].filter(Boolean);

    // 3b. ОБЫЧНЫЕ ГРУНТОВЫЕ ТРОПИНКИ (по ним патрулируют машины и танки Меллстроя, в обход заминированной Р-280!)
    const trails = [
      { name: "Северная тропа", w: 4.2, pts: [
        { x: 350, y: 170 }, { x: 560, y: 165 }, { x: 780, y: 185 }, { x: 1020, y: 195 },
        { x: 1290, y: 240 }, { x: 1560, y: 310 }, { x: 1620, y: 580 }, { x: 1410, y: 690 },
        { x: 1120, y: 710 }, { x: 740, y: 580 }, { x: 420, y: 340 }
      ]},
      { name: "Южная тропа", w: 4.2, pts: [
        { x: 240, y: 1150 }, { x: 490, y: 1220 }, { x: 760, y: 1320 }, { x: 1080, y: 1330 },
        { x: 1390, y: 1440 }, { x: 1610, y: 1340 }, { x: 1640, y: 1090 }, { x: 1360, y: 1080 },
        { x: 1140, y: 1150 }, { x: 640, y: 1130 }, { x: 330, y: 1080 }
      ]},
      { name: "Восточная тропа", w: 4.0, pts: [
        { x: 1120, y: 280 }, { x: 1420, y: 360 }, { x: 1540, y: 650 }, { x: 1520, y: 1090 },
        { x: 1440, y: 1490 }, { x: 1160, y: 1560 }, { x: 1110, y: 1160 }, { x: 1130, y: 680 }
      ]},
      { name: "Западная тропа", w: 4.0, pts: [
        { x: 360, y: 290 }, { x: 610, y: 380 }, { x: 640, y: 640 }, { x: 580, y: 1120 },
        { x: 620, y: 1480 }, { x: 310, y: 1510 }, { x: 190, y: 1180 }, { x: 160, y: 580 }
      ]},
      { name: "Тропа виллы", w: 3.8, pts: [
        { x: clamp(realVilla.x - 115, 70, WORLD_SIZE - 70), y: clamp(realVilla.y - 95, 70, WORLD_SIZE - 70) },
        { x: clamp(realVilla.x + 115, 70, WORLD_SIZE - 70), y: clamp(realVilla.y - 95, 70, WORLD_SIZE - 70) },
        { x: clamp(realVilla.x + 120, 70, WORLD_SIZE - 70), y: clamp(realVilla.y + 105, 70, WORLD_SIZE - 70) },
        { x: clamp(realVilla.x - 115, 70, WORLD_SIZE - 70), y: clamp(realVilla.y + 105, 70, WORLD_SIZE - 70) }
      ]}
    ];

    // 3c. МИНЫ НА ТРАССЕ Р-280 (~46 мин вдоль полотна и обочин!)
    const mines = [];
    for (let mx = 85; mx < WORLD_SIZE - 85; mx += 36) {
      if (mx > bridge.xStart + 8 && mx < bridge.xEnd - 8) continue;
      mines.push({
        id: Math.random(),
        x: mx + rand(-10, 10),
        y: highwayR280.y + rand(-highwayR280.width * 0.52, highwayR280.width * 0.52),
        alive: true
      });
      if (Math.random() < 0.35) {
        mines.push({
          id: Math.random(),
          x: mx + rand(-12, 12),
          y: highwayR280.y + (Math.random() < 0.5 ? -1 : 1) * rand(highwayR280.width * 0.45, highwayR280.width * 0.85),
          alive: true
        });
      }
    }

    // 3c2. ЕДИНСТВЕННЫЙ ХАММАМ НА КАРТЕ (ФУЛЛ СЕЙФ-ЗОНА, ОРУЖИЕ ЗАБИРАЕТСЯ, КРОССОВКИ x2 + МУЖИК!)
    const hammam = {
      x: 365, y: 535,
      w: 15.0, d: 13.0, h: 4.8,
      sneakerX: 365 - 1.5, sneakerY: 535 - 2.6,
      guyX: 365 - 3.8, guyY: 535 - 2.6,
      guyYaw: 0.25,
      sneakersTaken: false,
      talkTimer: 0
    };

    // 3c3. АРТИЛЛЕРИЙСКАЯ ПУШКА (ГАУБИЦА 152ММ НА БАЗЕ — ЗАРЯЖАЕТСЯ, ОГОНЬ ПО КАРТЕ, МОГУТ УНИЧТОЖИТЬ!)
    const artillery = {
      x: MAIN_TRENCH.x + 14,
      y: MAIN_TRENCH.y + 48,
      yaw: 0.65,
      hp: 220,
      maxHp: 220,
      alive: true,
      shellsLoaded: 0,
      maxShells: 3,
      loading: false,
      loadTimer: 0,
      loadDuration: 1.8,
      recoil: 0,
      muzzleFlash: 0
    };

    // 3d. БЕТОННЫЕ УКРЫТИЯ ОТ ДРОНОВ И ШАХЕДОВ (у базы, у обоих въездов на мост Р-280, у FPV-баз и в сёлах!)
    const shelters = [
      { id: 0, name: "Бетонный бункер (База)",     x: MAIN_TRENCH.x - 36, y: MAIN_TRENCH.y + 8,  w: 9.5, d: 8.5, h: 3.3, yaw: 0.0 },
      { id: 1, name: "Бетонный бункер (База-2)",   x: MAIN_TRENCH.x + 8,  y: MAIN_TRENCH.y - 36, w: 9.5, d: 8.5, h: 3.3, yaw: Math.PI * 0.5 },
      { id: 2, name: "Укрытие «Мост Р-280 Запад»", x: 735, y: 860, w: 8.8, d: 7.8, h: 3.2, yaw: 0.0 },
      { id: 3, name: "Укрытие «Мост Р-280 Восток»",x: 1045, y: 860, w: 8.8, d: 7.8, h: 3.2, yaw: Math.PI },
      { id: 4, name: "Укрытие «Трасса Р-280»",     x: 420, y: 865, w: 8.5, d: 7.5, h: 3.2, yaw: 0.4 },
      { id: 5, name: "Укрытие «Центр-FPV»",        x: 735, y: 745, w: 8.5, d: 7.5, h: 3.2, yaw: 0.2 },
      { id: 6, name: "Укрытие «Восток-FPV»",       x: 1185, y: 445, w: 8.5, d: 7.5, h: 3.2, yaw: -0.4 },
      { id: 7, name: "Укрытие «Штурм»",            x: 1065, y: 1045, w: 8.5, d: 7.5, h: 3.2, yaw: 0.6 }
    ];

    // 3e. ЖИЛЫЕ ДОМА 3-5 ЭТАЖЕЙ И МЕЛКИЕ СЁЛА (вокруг КАЖДОЙ виллы + 3 отдельных села — в обход реки и трассы Р-280!)
    const buildings = [];
    const civilians = [];
    let bldSeq = 1;

    const APT_COLORS = [
      [0.74, 0.72, 0.66], [0.68, 0.72, 0.74], [0.76, 0.67, 0.58], [0.70, 0.68, 0.64], [0.78, 0.75, 0.68]
    ];
    const COT_WALLS = [
      [0.80, 0.76, 0.66], [0.72, 0.58, 0.42], [0.78, 0.72, 0.62], [0.65, 0.72, 0.62]
    ];
    const COT_ROOFS = [
      [0.58, 0.22, 0.16], [0.24, 0.36, 0.26], [0.34, 0.36, 0.40], [0.52, 0.32, 0.18]
    ];
    const COAT_COLS = [
      [0.86, 0.24, 0.22], [0.22, 0.56, 0.86], [0.92, 0.74, 0.18], [0.85, 0.85, 0.88], [0.26, 0.72, 0.42], [0.68, 0.36, 0.78]
    ];
    const HAIR_COLS = [
      [0.14, 0.11, 0.09], [0.42, 0.28, 0.14], [0.68, 0.55, 0.28], [0.22, 0.20, 0.20]
    ];

    function canPlaceBuilding(bx, by, rad) {
      if (bx < 75 || bx > WORLD_SIZE - 75 || by < 75 || by > WORLD_SIZE - 75) return false;
      if (Math.abs(bx - river.x) < river.halfW + rad + 20) return false;
      if (Math.abs(by - highwayR280.y) < highwayR280.width * 0.5 + rad + 20) return false;
      for (const tr of trenches) if (dist2D(bx, by, tr.x, tr.y) < tr.radius + rad + 18) return false;
      for (const v of villas) if (dist2D(bx, by, v.x, v.y) < 62) return false;
      if (dist2D(bx, by, hammam.x, hammam.y) < rad + 26) return false;
      if (dist2D(bx, by, artillery.x, artillery.y) < rad + 20) return false;
      for (const sh of shelters) if (dist2D(bx, by, sh.x, sh.y) < rad + 14) return false;
      for (const b of buildings) if (dist2D(bx, by, b.x, b.y) < rad + Math.max(b.w, b.d) * 0.6 + 6) return false;
      return true;
    }

    function addBuildingAndResidents(bx, by, kind, yaw) {
      const isApt = kind === "apartment";
      const numFloors = isApt ? (3 + Math.floor(Math.random() * 3)) : (1 + (Math.random() < 0.35 ? 1 : 0));
      const floorH = isApt ? 3.5 : 3.1;
      const w = isApt ? rand(13.5, 18.0) : rand(7.5, 10.5);
      const d = isApt ? rand(9.0, 11.5) : rand(6.5, 8.8);
      const floors = [];
      for (let i = 0; i < numFloors; i++) {
        floors.push({ idx: i, hp: isApt ? 135 : 85, maxHp: isApt ? 135 : 85, alive: true });
      }
      const bld = {
        id: bldSeq++,
        kind,
        x: bx, y: by, yaw,
        w, d, floorH,
        floors,
        wallCol: isApt ? APT_COLORS[bldSeq % APT_COLORS.length] : COT_WALLS[bldSeq % COT_WALLS.length],
        roofCol: COT_ROOFS[bldSeq % COT_ROOFS.length]
      };
      buildings.push(bld);

      const resCount = isApt ? (2 + Math.floor(Math.random() * 2)) : (Math.random() < 0.72 ? 1 : 0);
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      for (let k = 0; k < resCount; k++) {
        const insideFloor = (k > 0 && isApt) ? (1 + Math.floor(Math.random() * (numFloors - 1))) : 0;
        const lx = rand(-w * 0.30, w * 0.30);
        const lz = insideFloor > 0 ? (d * 0.56) : (d * 0.5 + rand(2.2, 5.5));
        const cx = bx + lx * cy - lz * sy;
        const cy2 = by + lx * sy + lz * cy;
        civilians.push({
          id: Math.random(),
          buildingId: bld.id,
          floorIdx: insideFloor,
          x: cx, y: cy2,
          z: insideFloor * floorH,
          homeX: cx, homeY: cy2,
          targetX: cx, targetY: cy2,
          yaw: yaw + Math.PI * 0.5,
          hp: 40, alive: true,
          panic: false, panicTimer: 0,
          animPhase: rand(0, 6.28),
          aiTimer: rand(1, 4),
          coatCol: COAT_COLS[Math.floor(Math.random() * COAT_COLS.length)],
          hairCol: HAIR_COLS[Math.floor(Math.random() * HAIR_COLS.length)]
        });
      }
    }

    // 1) Жилые дома 3-5 этажей + домики вокруг КАЖДОЙ из 4 вилл!
    for (const v of villas) {
      let placedApt = 0, placedCot = 0;
      for (let t = 0; t < 130 && (placedApt < 5 || placedCot < 4); t++) {
        const ang = rand(0, Math.PI * 2);
        const r = rand(72, 134);
        const bx = v.x + Math.cos(ang) * r;
        const by = v.y + Math.sin(ang) * r;
        const wantApt = placedApt < 5 && (t % 2 === 0 || placedCot >= 4);
        if (canPlaceBuilding(bx, by, wantApt ? 12 : 8)) {
          addBuildingAndResidents(bx, by, wantApt ? "apartment" : "cottage", ang + Math.PI * 0.5);
          if (wantApt) placedApt++; else placedCot++;
        }
      }
      for (let t = 0; t < 35; t++) {
        const ang = rand(0, Math.PI * 2);
        const sx = v.x + Math.cos(ang) * rand(90, 135);
        const sy = v.y + Math.sin(ang) * rand(90, 135);
        if (canPlaceBuilding(sx, sy, 8)) {
          shelters.push({ id: shelters.length, name: "Бетонное укрытие", x: sx, y: sy, w: 8.5, d: 7.5, h: 3.2, yaw: rand(0, 6.28) });
          break;
        }
      }
    }

    // 2) 3 отдельных мелких села по обе стороны от реки и трассы Р-280!
    const villages = [
      { name: "Село «Берёзовка»", x: 430, y: 280 },
      { name: "Село «Речное»",    x: 560, y: 1220 },
      { name: "Село «Озёрное»",   x: 1200, y: 680 }
    ];
    for (const vil of villages) {
      let aCnt = 0, cCnt = 0;
      for (let t = 0; t < 110 && (aCnt < 2 || cCnt < 6); t++) {
        const ang = rand(0, Math.PI * 2);
        const r = rand(18, 86);
        const bx = vil.x + Math.cos(ang) * r;
        const by = vil.y + Math.sin(ang) * r;
        const wantApt = aCnt < 2 && t < 35;
        if (canPlaceBuilding(bx, by, wantApt ? 12 : 7.5)) {
          addBuildingAndResidents(bx, by, wantApt ? "apartment" : "cottage", rand(0, Math.PI));
          if (wantApt) aCnt++; else cCnt++;
        }
      }
      if (canPlaceBuilding(vil.x, vil.y, 7)) {
        shelters.push({ id: shelters.length, name: `Укрытие (${vil.name})`, x: vil.x, y: vil.y, w: 8.5, d: 7.5, h: 3.2, yaw: rand(0, 6.28) });
      }
    }

    function isClearOfStructures(x, y, padV = 74, padT = 32) {
      if (Math.abs(x - river.x) < river.halfW + 14) return false;
      if (Math.abs(y - highwayR280.y) < highwayR280.width * 0.5 + 14) return false;
      for (const tr of trenches) if (dist2D(x, y, tr.x, tr.y) < tr.radius + padT) return false;
      for (const v of villas) if (dist2D(x, y, v.x, v.y) < padV) return false;
      if (dist2D(x, y, hammam.x, hammam.y) < 18) return false;
      if (dist2D(x, y, artillery.x, artillery.y) < 14) return false;
      for (const sh of shelters) if (dist2D(x, y, sh.x, sh.y) < 11) return false;
      for (const b of buildings) if (dist2D(x, y, b.x, b.y) < Math.max(b.w, b.d) * 0.65 + 4) return false;
      return true;
    }

    // 4. Укрытия (камни, бетонные блоки) + БОГАТАЯ РАСТИТЕЛЬНОСТЬ (деревья, кусты, трава!)
    const covers = [];
    for (let i = 0; i < 135; i++) {
      const cx = rand(60, WORLD_SIZE - 60), cy = rand(60, WORLD_SIZE - 60);
      if (!isClearOfStructures(cx, cy, 66, 26)) continue;
      covers.push({ x: cx, y: cy, w: rand(4.5, 9), d: rand(4, 8), h: rand(2.2, 4.0), yaw: rand(0, 3.14), type: Math.random() < 0.52 ? "rock" : "bunker" });
    }

    const trees = [];
    for (let i = 0; i < 380; i++) {
      const tx = rand(40, WORLD_SIZE - 40), ty = rand(40, WORLD_SIZE - 40);
      if (!isClearOfStructures(tx, ty, 70, 26)) continue;
      trees.push({
        x: tx, y: ty,
        h: rand(7.5, 15.5),
        r: rand(2.6, 4.8),
        yaw: rand(0, 6.28),
        shade: rand(-0.4, 0.5),
        kind: Math.random() < 0.62 ? "pine" : "leafy"
      });
    }

    const bushes = [];
    for (let i = 0; i < 450; i++) {
      const bx = rand(35, WORLD_SIZE - 35), by = rand(35, WORLD_SIZE - 35);
      if (!isClearOfStructures(bx, by, 62, 20)) continue;
      bushes.push({ x: bx, y: by, s: rand(1.8, 3.4), yaw: rand(0, 6.28), tint: rand(-0.4, 0.6) });
    }

    const grass = [];
    for (let i = 0; i < 500; i++) {
      const gx = rand(30, WORLD_SIZE - 30), gy = rand(30, WORLD_SIZE - 30);
      if (!isClearOfStructures(gx, gy, 58, 12)) continue;
      grass.push({ x: gx, y: gy, w: rand(1.2, 2.2), h: rand(0.95, 1.65), yaw: rand(0, 3.14), tint: rand(-0.4, 0.5) });
    }

    // 5. Главный боец в окопе
    const mainUnit = {
      id: "main",
      name: "Оператор (Я)",
      isMain: true,
      x: MAIN_TRENCH.x,
      y: MAIN_TRENCH.y,
      z: 0.17,
      yaw: Math.atan2(realVilla.y - MAIN_TRENCH.y, realVilla.x - MAIN_TRENCH.x) + rand(-0.5, 0.5),
      pitch: 0,
      hp: 100, maxHp: 100, armor: 0, maxArmor: 100, lastFireTime: -10,
      mag: 30, reserve: 270, // 300 патронов!
      reloadTimer: 0, fireCd: 0,
      alive: true, recoil: 0, muzzleFlash: 0, bobPhase: 0,
      inVehicleId: null
    };

    // 6. Стартовая машина припаркована рядом с главным окопом!
    const vehicles = [
      createVehicleObj("car", MAIN_TRENCH.x + 48, MAIN_TRENCH.y + 4, 0.4, 1)
    ];

    // 7. 3D Куб Меллстроя на НАСТОЯЩЕЙ вилле!
    const mellstroy = {
      x: realVilla.x - 8,
      y: realVilla.y + 14,
      z: 0,
      yaw: 0,
      captured: false,
      carrierId: null,
      inVehicleId: null,
      alive: true
    };

    G = {
      diffKey, cfg,
      time: 0, over: false, paused: false,
      points: 0, food: 100, foodReserve: 2, maxFoodReserve: 10, heat: 0,
      recentDroneLaunches: [],
      analogDrones: 15, fiberDrones: 0, dropDrones: 3, missiles: 0,
      droneDriftMode: false, // Изначально БЕЗ ЗАНОСА!
      droneNoSignal: { active: false, timer: 0, maxTimer: 1.5, reason: "", isFiber: false },

      trenches, villas, realVilla, realVillaFound: false, roads,
      river, highwayR280, bridge, trails, mines,
      bridgeMissiles: [], bridgeDebris: [], bridgeMissileTimer: 9.0,
      hammam, artillery, shelters, villages, buildings, civilians,
      inHammam: false, hasSneakers: false, droppedBombs: [], artilleryShells: [],
      debris: [], shaheds: [], ambientShahedTimer: rand(26, 42), civilianKills: 0, nextShahedAt: 3,
      bridgeRepair: { active: false, spanId: null, startHp: 0, wasBroken: false, soundCd: 0 },
      covers, trees, bushes, grass,
      mainUnit, troopers: [], trooperSeq: 1,
      activeUnitId: "main",

      vehicles, vehicleSeq: 2, activeVehicleId: null,
      controlMode: "foot", // 'foot' | 'vehicle' | 'drone_analog' | 'drone_fiber' | 'missile'
      activeDrone: null,
      activeMissile: null,
      lastMissileRenderTime: 0,

      mellstroy,
      baseFood: {
        x: MAIN_TRENCH.x - 5.2,
        y: MAIN_TRENCH.y - 3.2,
        rations: 4,
        maxRations: 4,
        resupplyTimer: 55,
        resupplyInterval: 55
      },
      enemies: [],
      enemyVehicles: [], // Вражеские машины и танки военных Меллстроя!
      enemyVehTimer: cfg.enemyVehCd,
      corpses: [],       // ТРУПЫ ОСТАЮТСЯ!
      foodDrops: [],
      enemyDrones: [],   // Вражеские 3D FPV-дроны (атакуют технику и бойцов!)
      bullets: [],       // Реальные 3D баллистические пули и танковые снаряды!
      particles: [],

      waypoint: null,
      streamViewers: 148200,
      streamAmbientTimer: 4,
      reinforceTimer: 15,
      logisticianTimer: 7,
      enemyDroneSpawnTimer: 12,
      screenShake: 0,
      damageFlash: 0,

      stats: {
        kills: 0, headshots: 0, logisticianKills: 0,
        foodStolen: 0, dronesUsed: 0, missilesUsed: 0,
        enemyDronesShotDown: 0, enemyVehDestroyed: 0, sectorsDestroyed: 0,
        troopersBought: 0, vehiclesBought: 0, bridgeRepairs: 0, bridgeCashEarned: 0, shahedsShotDown: 0, artyShots: 0
      },
      getActiveHumanUnit: () => getActiveHumanUnit(),
      getAllAliveFriendlies: () => getAllAliveFriendlies(),
      getGroundHeight: (x, y) => getGroundHeight(x, y)
    };

    // Спавним МНОГО ВОЯК вокруг ВСЕХ 4 одинаковых вилл + патрули + окопы!
    for (let i = 0; i < cfg.initGuards; i++) {
      if (i < Math.floor(cfg.initGuards * 0.65)) {
        const vPick = villas[i % villas.length];
        spawnSoldier("villa", vPick);
      } else {
        spawnSoldier("patrol");
      }
    }
    for (let i = 0; i < 6; i++) spawnLogistician();
    for (let i = 0; i < cfg.initEnemyCars; i++) spawnEnemyVehicle("car", villas[i % villas.length]);
    for (let i = 0; i < cfg.initEnemyTanks; i++) spawnEnemyVehicle("tank", villas[i % villas.length]);

    // Строим статичный WebGL 3D мир (деревья, кусты, трава, дороги, окопы FPV)
    R3D.buildStaticWorld(G, WORLD_SIZE);

    initFog();
    revealFog(MAIN_TRENCH.x, MAIN_TRENCH.y, 130);

    el.streamChat.innerHTML = "";
    triggerStreamEvent("4 абсолютно одинаковые виллы, фейки не помечены — ищи мой 3D Куб ахахах!", "СТРИМ ЗАПУЩЕН! Вояки с синей изолентой и рой FPV готовы!", 0);
    updateDockUI();
    updateHUD();
  }

  function createVehicleObj(kind, x, y, yaw, seq) {
    const isTank = kind === "tank";
    return {
      id: "veh_" + seq,
      kind,
      name: isTank ? `🚜 ТАНК #${seq}` : `🚙 МАШИНА #${seq}`,
      x, y, yaw,
      turretYaw: yaw,
      speed: 0,
      maxSpeed: isTank ? 19.5 : 31.5,
      hp: isTank ? 260 : 120,
      maxHp: isTank ? 260 : 120,
      alive: true,
      driverId: null,
      maxTroopers: isTank ? 8 : 6,
      mountedTroopers: [],
      cannonCd: 0,
      cannonRecoil: 0,
      muzzleFlash: 0,
      wheelRot: 0
    };
  }

  function spawnEnemyVehicle(kind, targetVilla = null) {
    if (!G || !G.trails || G.trails.length === 0) return;
    const isTank = kind === "tank";
    const trailIdx = Math.floor(Math.random() * G.trails.length);
    const trl = G.trails[trailIdx];
    let wpIdx = Math.floor(Math.random() * trl.pts.length);
    let sx = trl.pts[wpIdx].x, sy = trl.pts[wpIdx].y;
    for (let t = 0; t < trl.pts.length; t++) {
      const idx = (wpIdx + t) % trl.pts.length;
      if (dist2D(trl.pts[idx].x, trl.pts[idx].y, MAIN_TRENCH.x, MAIN_TRENCH.y) > 220) {
        wpIdx = idx; sx = trl.pts[idx].x; sy = trl.pts[idx].y; break;
      }
    }
    const wpDir = Math.random() < 0.5 ? 1 : -1;
    const nextWp = (wpIdx + wpDir + trl.pts.length) % trl.pts.length;
    const initYaw = Math.atan2(trl.pts[nextWp].y - sy, trl.pts[nextWp].x - sx);

    G.enemyVehicles.push({
      id: "ev_" + Math.random().toString(36).slice(2, 8),
      kind,
      isEnemy: true,
      name: isTank ? "ВРАЖ. ТАНК" : "ВРАЖ. МАШИНА",
      x: sx, y: sy,
      yaw: initYaw,
      turretYaw: initYaw,
      speed: 0,
      maxSpeed: isTank ? 12.2 : 21.5,
      hp: isTank ? 220 : 100,
      maxHp: isTank ? 220 : 100,
      alive: true,
      trailIdx,
      wpIdx: nextWp,
      wpDir,
      mountedTroopers: [],
      fireCd: rand(1.4, 3.0),
      aiTimer: rand(1, 3),
      cannonRecoil: 0,
      muzzleFlash: 0,
      wheelRot: 0,
      spottedTimer: 0,
      topGunnerAlive: true,
      topGunnerHp: 65,
      topGunnerActive: false,
      topGunnerPop: 0,
      topGunnerYaw: initYaw,
      topGunnerFireCd: 0.45,
      topGunnerMuzzleFlash: 0,
      encounterNotified: false,
      passengers: (() => {
        const total = Math.floor(Math.random() * 7); // от 0 до 6 человек в машине!
        const aaCnt = total > 0 ? Math.min(total, 1 + Math.floor(Math.random() * 3)) : 0; // от 1 до 3 на ПВО (косые!)
        const arr = [];
        for (let pi = 0; pi < total; pi++) {
          arr.push({
            id: pi,
            alive: true,
            hp: 55,
            isAA: pi < aaCnt,
            aimYaw: initYaw,
            fireCd: rand(0.45, 1.25),
            muzzleFlash: 0
          });
        }
        return arr;
      })()
    });
  }

  function damageEnemyVehicle(ev, dmg) {
    if (!ev || !ev.alive) return false;
    ev.hp -= dmg;
    ev.spottedTimer = 10;
    if (ev.hp <= 0) {
      ev.alive = false;
      ev.hp = 0;
      ev.topGunnerAlive = false;
      ev.topGunnerActive = false;
      ev.topGunnerPop = 0;
      const isTank = ev.kind === "tank";
      const pts = isTank ? 140 : 70;
      G.points += pts;
      G.stats.enemyVehDestroyed++;
      window.SFX.playExplosion(true);
      spawnParticles(ev.x, ev.y, Math.max(0, getGroundHeight(ev.x, ev.y)) + 1.8, isTank ? 36 : 22, isTank ? 28 : 18, 0.9, 3.6, [1.0, 0.45, 0.08], 1.6);
      let passDead = 0;
      if (ev.passengers) {
        for (const ps of ev.passengers) {
          if (ps.alive) {
            ps.alive = false;
            passDead++;
            G.stats.kills++;
            addCorpse(ev.x + rand(-4.5, 4.5), ev.y + rand(-4.5, 4.5), rand(0, 6.28), false, false);
          }
        }
      }
      if (passDead > 0) G.points += passDead * 15;
      addCorpse(ev.x + rand(-3.5, 3.5), ev.y + rand(-3.5, 3.5), rand(0, 6.28), false, false);
      showToast(`🔥 Уничтожен ${ev.name} Меллстроя! (+${pts} ★)`, 3.2);
      triggerStreamEvent(
        isTank ? "АААА!! НАШ ТАНК ПОДБИЛИ!! КТО ОХРАНЯТЬ БУДЕТ?!" : "МИНУС НАША ТАЧКА НА ТРОПИНКЕ!!",
        `🔥 ${ev.name} уничтожен (+${pts} ★)!`,
        isTank ? 26000 : 12000
      );
      return true;
    }
    return false;
  }

  function getEnemyTopGunnerPos(ev) {
    const baseY = Math.max(0, getGroundHeight(ev.x, ev.y));
    const pop = ev.topGunnerPop || 0;
    if (ev.kind === "tank") {
      const ty = ev.turretYaw;
      const gx = ev.x + (-0.55) * Math.cos(ty) - (-0.45) * Math.sin(ty);
      const gy = ev.y + (-0.55) * Math.sin(ty) + (-0.45) * Math.cos(ty);
      return { x: gx, y: gy, z: baseY + 1.82 + pop * 0.88 + 1.15 };
    } else {
      const cy = Math.cos(ev.yaw), sy = Math.sin(ev.yaw);
      const gx = ev.x + 0.25 * cy;
      const gy = ev.y + 0.25 * sy;
      return { x: gx, y: gy, z: baseY + 1.55 + pop * 0.85 + 1.15 };
    }
  }

  function updateEnemyVehicles(dt) {
    if (!G || !G.enemyVehicles) return;
    const friendlies = getAllAliveFriendlies();
    const camPos = getCamera();
    const alivePlayerVehs = G.vehicles.filter(v => v.alive);

    for (const ev of G.enemyVehicles) {
      if (!ev.alive) continue;
      if (ev.spottedTimer > 0) ev.spottedTimer -= dt;
      if (ev.fireCd > 0) ev.fireCd -= dt;
      if (ev.topGunnerFireCd > 0) ev.topGunnerFireCd -= dt;
      if (ev.cannonRecoil > 0) ev.cannonRecoil = Math.max(0, ev.cannonRecoil - dt * 3.0);
      if (ev.muzzleFlash > 0) ev.muzzleFlash -= dt;
      if (ev.topGunnerMuzzleFlash > 0) ev.topGunnerMuzzleFlash -= dt;
      ev.aiTimer -= dt;

      if (dist2D(ev.x, ev.y, camPos.x, camPos.y) < (G.controlMode === "foot" ? 160 : 250)) {
        ev.spottedTimer = Math.max(ev.spottedTimer, 6.0);
      }

      // 1. ВСТРЕЧА МАШИН: при встрече с твоей техникой или другой машиной рядом с боем сверху вылезает вояка с синей изолентой!
      let metPlayerVeh = null, metPlayerVehDist = 9999;
      for (const pv of alivePlayerVehs) {
        const d = dist2D(ev.x, ev.y, pv.x, pv.y);
        if (d < metPlayerVehDist) { metPlayerVehDist = d; metPlayerVeh = pv; }
      }
      let metOtherVeh = false;
      for (const ev2 of G.enemyVehicles) {
        if (ev2 === ev || !ev2.alive) continue;
        if (dist2D(ev.x, ev.y, ev2.x, ev2.y) < 52) { metOtherVeh = true; break; }
      }

      let nearHuman = null, nearHumanDist = 9999;
      for (const f of friendlies) {
        const d = dist2D(ev.x, ev.y, f.x, f.y);
        if (d < nearHumanDist) { nearHumanDist = d; nearHuman = f; }
      }

      const vehiclesMet = (metPlayerVeh && metPlayerVehDist < 145) || (metOtherVeh && nearHumanDist < 220);
      if (ev.topGunnerAlive) {
        if (vehiclesMet) {
          if (!ev.topGunnerActive) {
            ev.topGunnerActive = true;
            if (metPlayerVeh && metPlayerVehDist < 145 && !ev.encounterNotified) {
              ev.encounterNotified = true;
              showToast(`⚠ ВСТРЕЧА МАШИН! Сверху ${ev.name} вылез вояка и открыл огонь!`, 3.2);
              window.SFX.playAlert();
            }
          }
          ev.topGunnerPop = Math.min(1, ev.topGunnerPop + dt * 2.8);
        } else {
          ev.topGunnerActive = false;
          ev.encounterNotified = false;
          ev.topGunnerPop = Math.max(0, ev.topGunnerPop - dt * 1.8);
        }
      } else {
        ev.topGunnerActive = false;
        ev.topGunnerPop = 0;
      }

      // 2. ДВИЖЕНИЕ ПО ОБЫЧНЫМ ЛЕСНЫМ ТРОПИНКАМ (G.trails — в обход заминированной Р-280!)
      const isTank = ev.kind === "tank";
      const trl = G.trails[ev.trailIdx % G.trails.length];
      let wp = trl.pts[ev.wpIdx % trl.pts.length];
      if (dist2D(ev.x, ev.y, wp.x, wp.y) < 16) {
        ev.wpIdx = (ev.wpIdx + ev.wpDir + trl.pts.length) % trl.pts.length;
        wp = trl.pts[ev.wpIdx];
      }

      const moveSpd = ev.maxSpeed * (vehiclesMet ? 0.55 : 0.78);
      const gAng = Math.atan2(wp.y - ev.y, wp.x - ev.x);
      const diff = normAngle(gAng - ev.yaw);
      ev.yaw = normAngle(ev.yaw + clamp(diff, -(isTank ? 1.2 : 1.9) * dt, (isTank ? 1.2 : 1.9) * dt));

      const nx = clamp(ev.x + Math.cos(ev.yaw) * moveSpd * dt, 35, WORLD_SIZE - 35);
      const ny = clamp(ev.y + Math.sin(ev.yaw) * moveSpd * dt, 35, WORLD_SIZE - 35);
      if (getGroundHeight(nx, ny) >= -0.4) {
        ev.x = nx; ev.y = ny;
        ev.wheelRot += moveSpd * dt * 1.25;
      } else {
        ev.yaw = normAngle(ev.yaw + 1.3 * dt);
      }

      // 3. СТРЕЛЬБА ВЫЛЕЗШЕГО СВЕРХУ ВОЯКИ ПРИ ВСТРЕЧЕ МАШИН!
      const shootTarget = (metPlayerVeh && metPlayerVehDist < 145) ? metPlayerVeh : nearHuman;
      const shootDist = shootTarget ? dist2D(ev.x, ev.y, shootTarget.x, shootTarget.y) : 9999;

      if (ev.topGunnerAlive && ev.topGunnerPop > 0.65 && shootTarget && shootDist < 155) {
        const angG = Math.atan2(shootTarget.y - ev.y, shootTarget.x - ev.x);
        ev.topGunnerYaw = angG;
        if (ev.topGunnerFireCd <= 0) {
          ev.topGunnerFireCd = rand(0.20, 0.36) / G.cfg.patrolAggro;
          ev.topGunnerMuzzleFlash = 0.075;
          if (shootDist < 145) window.SFX.playEnemyShoot(0.085);
          const gp = getEnemyTopGunnerPos(ev);
          const spd = 290;
          const syaw = angG + rand(-0.045, 0.045);
          G.bullets.push({
            x: gp.x, y: gp.y, z: gp.z,
            vx: Math.cos(syaw) * spd, vy: Math.sin(syaw) * spd, vz: -2.0,
            life: 0.6, isEnemy: true, isTankShell: false, dmg: 0
          });
          if (shootTarget.kind === "car" || shootTarget.kind === "tank") {
            const hitP = (shootTarget.kind === "car" ? 0.45 : 0.25) * (1 - shootDist / 180);
            if (Math.random() < hitP) {
              shootTarget.hp -= (shootTarget.kind === "car" ? 5.5 : 2.5) * G.cfg.enemyDmg;
              if (G.activeVehicleId === shootTarget.id) {
                G.damageFlash = Math.max(G.damageFlash, 0.28);
                G.screenShake = Math.max(G.screenShake, 0.12);
              }
              if (shootTarget.hp <= 0) destroyVehicle(shootTarget);
            }
          } else if (shootTarget.hp !== undefined && !shootTarget.inVehicleId) {
            if (!getContainingShelter(shootTarget.x, shootTarget.y)) {
              const inCov = isDeepInTrench(shootTarget.x, shootTarget.y);
              const hidden = !!getFoliageConcealment(shootTarget);
              if (Math.random() < (inCov || hidden ? 0.10 : 0.28) * (1 - shootDist / 170)) {
                applyUnitDamage(shootTarget, (inCov ? 3.5 : 8.5) * G.cfg.enemyDmg, "РАССТРЕЛЯН ВОЯКОЙ С КРЫШИ МАШИНЫ МЕЛЛСТРОЯ!");
              }
            }
          }
        }
      }

      // 4. ГЛАВНОЕ ОРУДИЕ ВРАЖЕСКОГО ТАНКА
      const hHidden = nearHuman && !nearHuman.inVehicleId && !!getFoliageConcealment(nearHuman);
      if (isTank && nearHuman && nearHumanDist < (hHidden ? 38 : 220)) {
        const angToT = Math.atan2(nearHuman.y - ev.y, nearHuman.x - ev.x);
        const tDiff = normAngle(angToT - ev.turretYaw);
        ev.turretYaw = normAngle(ev.turretYaw + clamp(tDiff, -1.5 * dt, 1.5 * dt));

        if (ev.fireCd <= 0 && Math.abs(tDiff) < 0.22) {
          ev.fireCd = rand(3.6, 5.0) / G.cfg.patrolAggro;
          ev.cannonRecoil = 1.0;
          ev.muzzleFlash = 0.16;
          if (nearHumanDist < 210) window.SFX.playTankCannon();
          const spd = 215;
          const ty = ev.turretYaw + rand(-0.025, 0.025);
          const tH = nearHuman.inVehicleId ? 1.8 : (getGroundHeight(nearHuman.x, nearHuman.y) + 1.1);
          const flightT = nearHumanDist / spd;
          const vz = ((tH - 2.2) + 0.5 * 9.5 * flightT * flightT) / Math.max(0.1, flightT);
          G.bullets.push({
            x: ev.x + Math.cos(ty) * 5.6,
            y: ev.y + Math.sin(ty) * 5.6,
            z: Math.max(0, getGroundHeight(ev.x, ev.y)) + 2.2,
            vx: Math.cos(ty) * spd, vy: Math.sin(ty) * spd, vz: clamp(vz, -15, 22),
            life: 2.2, isEnemy: true, isTankShell: true, dmg: 70 * G.cfg.enemyDmg
          });
        }
      } else {
        ev.turretYaw = normAngle(ev.turretYaw + clamp(normAngle(ev.yaw - ev.turretYaw), -1.2 * dt, 1.2 * dt));
      }

      // 5. ПВО-ПАССАЖИРЫ В МАШИНЕ ВРАГА (1..3 косых стрелка палят вверх по нашим дронам!)
      if (ev.passengers && ev.passengers.length > 0) {
        const pDrone = G.activeDrone;
        for (const ps of ev.passengers) {
          if (!ps.alive) continue;
          if (ps.muzzleFlash > 0) ps.muzzleFlash -= dt;
          if (ps.fireCd > 0) ps.fireCd -= dt;

          if (ps.isAA && pDrone && (G.controlMode === "drone_analog" || G.controlMode === "drone_fiber" || G.controlMode === "drone_drop" || G.controlMode === "drone_drop")) {
            const dDr = dist2D(ev.x, ev.y, pDrone.x, pDrone.y);
            if (dDr < 145 && pDrone.z < 90) {
              ps.aimYaw = Math.atan2(pDrone.y - ev.y, pDrone.x - ev.x);
              if (ps.fireCd <= 0) {
                ps.fireCd = rand(0.55, 1.15);
                ps.muzzleFlash = 0.08;
                if (dDr < 110) window.SFX.playEnemyShoot(0.055);
                // Косые трассеры в небо в сторону дрона (сильный разброс!)
                const missX = pDrone.x + rand(-18, 18);
                const missY = pDrone.y + rand(-18, 18);
                const missZ = pDrone.z + rand(-10, 14);
                const bdx = missX - ev.x, bdy = missY - ev.y, bdz = missZ - 2.1;
                const blen = Math.hypot(bdx, bdy, bdz) || 1;
                G.bullets.push({
                  x: ev.x + rand(-1, 1), y: ev.y + rand(-1, 1), z: 2.1,
                  vx: (bdx / blen) * 260, vy: (bdy / blen) * 260, vz: (bdz / blen) * 260,
                  life: 0.45, isEnemy: true, isTankShell: false, dmg: 0
                });
                // Низкий шанс попадания (они косые! ~7% если дрон близко и низко)
                const hitChance = (dDr < 68 && pDrone.z < 40) ? 0.075 : 0.025;
                if (Math.random() < hitChance) {
                  showToast("💥 Косой ПВО-шник из машины Меллстроя случайно сбил твой дрон!", 2.8);
                  detonateDrone("СБИТ ПВО ИЗ МАШИНЫ");
                  return;
                }
              }
            }
          }
        }
      }
    }
  }

  // ===================== ТРАССА Р-280: МИНЫ, 8-ПРОЛЁТНЫЙ МОСТ И БАЛЛИСТИЧЕСКИЕ РАКЕТЫ ПО МОСТУ =====================
  function isOnHighwayR280(x, y) {
    if (!G || !G.highwayR280) return false;
    return Math.abs(y - G.highwayR280.y) < G.highwayR280.dangerBand;
  }

  function spawnBridgeBallisticMissile() {
    if (!G || !G.bridge) return;
    const br = G.bridge;
    const aliveSpans = br.spans.filter(s => s.alive);
    const targetSpan = aliveSpans.length > 0
      ? aliveSpans[Math.floor(Math.random() * aliveSpans.length)]
      : br.spans[Math.floor(Math.random() * br.spans.length)];

    const tx = targetSpan.cx + rand(-7, 7);
    const ty = br.y + rand(-5, 5);
    const tz = targetSpan.alive ? br.deckY : 0.5;

    const fromEast = Math.random() < 0.7;
    const sx = tx + (fromEast ? rand(320, 440) : -rand(320, 440));
    const sy = ty + rand(-65, 65);
    const sz = rand(300, 390);
    const flightTime = rand(4.2, 5.4);

    G.bridgeMissiles.push({
      id: Math.random(),
      x: sx, y: sy, z: sz,
      vx: (tx - sx) / flightTime,
      vy: (ty - sy) / flightTime,
      vz: (tz - sz) / flightTime,
      targetSpanId: targetSpan.id,
      smokeCd: 0
    });

    const cam = getCamera();
    if (dist2D(cam.x, cam.y, br.cx, br.y) < 420) {
      window.SFX.playMissileIncoming();
      showToast("🚀 ВНИМАНИЕ: ПО МОСТУ Р-280 ЛЕТИТ БАЛЛИСТИЧЕСКАЯ РАКЕТА!", 2.5);
    }
  }

  function getBridgeHealthPercent() {
    if (!G || !G.bridge) return 100;
    let cur = 0, mx = 0;
    for (const sp of G.bridge.spans) {
      cur += sp.alive ? Math.max(0, sp.hp) : 0;
      mx += (sp.maxHp || 200);
    }
    return Math.round((cur / Math.max(1, mx)) * 100);
  }

  function getSpanStageName(sp) {
    if (!sp.alive || sp.hp <= 0) return "ОБРУШЕН";
    const pct = sp.hp / (sp.maxHp || 200);
    if (pct > 0.75) return "ЦЕЛ";
    if (pct > 0.50) return "ТРЕЩИНЫ";
    if (pct > 0.25) return "ПРОЛОМ";
    return "КРИТИЧ.";
  }

  function damageBridgeSpan(span, dmg, impactX, impactY) {
    if (!G || !span || !span.alive) return;
    const prevStage = getSpanStageName(span);
    span.hp = Math.max(0, span.hp - dmg);
    const pct = span.hp / (span.maxHp || 200);
    const debCount = span.hp <= 0 ? 18 : (pct <= 0.25 ? 11 : (pct <= 0.50 ? 8 : 5));
    spawnBridgeDebrisPieces(impactX, impactY, G.bridge.deckY, debCount);

    const cam = getCamera();
    const nearCam = dist2D(cam.x, cam.y, span.cx, G.bridge.y) < 550;

    if (span.hp <= 0) {
      span.alive = false;
      span.hp = 0;
      const rem = G.bridge.spans.filter(s => s.alive).length;
      if (nearCam) {
        showToast(`💥 ПРОЛЁТ #${span.id + 1} МОСТА Р-280 ОБРУШИЛСЯ! (${rem}/8 цело — почини [E] за +90 ★!)`, 3.6);
      }
      if (rem === 6 || rem === 3 || rem === 0) {
        triggerStreamEvent(
          rem === 0 ? "ВСЁ!! МОСТ НА Р-280 ПОЛНОСТЬЮ РАЗЛЕТЕЛСЯ!!" : `ПО МОСТУ НА Р-280 ПРИЛЁТ!! ОСТАЛОСЬ ${rem} ПРОЛЁТОВ!!`,
          `💥 Мост на трассе Р-280 разрушается (${rem}/${G.bridge.spans.length} цело)!`,
          14000
        );
      }
    } else {
      const newStage = getSpanStageName(span);
      if (nearCam && newStage !== prevStage) {
        showToast(`⚠ Пролёт #${span.id + 1} моста Р-280: ${newStage} (${Math.round(pct * 100)}%) — чини [E] за бабки!`, 2.8);
      }
    }
  }

  function spawnBridgeDebrisPieces(x, y, z, count) {
    for (let i = 0; i < count; i++) {
      const ang = rand(0, Math.PI * 2);
      const spd = rand(6, 28);
      const dark = Math.random() < 0.4;
      G.bridgeDebris.push({
        x: x + rand(-4, 4),
        y: y + rand(-4, 4),
        z: z + rand(0, 1.5),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        vz: rand(9, 26),
        sx: rand(0.9, 2.8),
        sy: rand(0.45, 1.3),
        sz: rand(0.8, 2.4),
        yaw: rand(0, 6.28), pitch: rand(0, 6.28), roll: rand(0, 6.28),
        vRot: rand(-4.5, 4.5),
        r: dark ? 0.22 : 0.44,
        g: dark ? 0.22 : 0.46,
        b: dark ? 0.23 : 0.48,
        life: rand(6, 13)
      });
    }
    if (G.bridgeDebris.length > 90) G.bridgeDebris.splice(0, G.bridgeDebris.length - 90);
  }

  function updateBridgeMissilesAndDebris(dt) {
    if (!G || !G.bridge) return;

    G.bridgeMissileTimer -= dt;
    if (G.bridgeMissileTimer <= 0) {
      const hasAliveSpans = G.bridge.spans.some(s => s.alive);
      const baseCd = G.diffKey === "insane" ? 11 : (G.diffKey === "hard" ? 14 : 18);
      G.bridgeMissileTimer = (hasAliveSpans ? baseCd : baseCd * 2.2) * rand(0.8, 1.25);
      spawnBridgeBallisticMissile();
    }

    for (let i = G.bridgeMissiles.length - 1; i >= 0; i--) {
      const ms = G.bridgeMissiles[i];
      ms.x += ms.vx * dt;
      ms.y += ms.vy * dt;
      ms.z += ms.vz * dt;
      ms.smokeCd -= dt;
      if (ms.smokeCd <= 0) {
        ms.smokeCd = 0.045;
        G.particles.push({
          x: ms.x, y: ms.y, z: ms.z,
          vx: rand(-2, 2), vy: rand(-2, 2), vz: rand(0.5, 2.5),
          life: 1.1, maxLife: 1.1, size: 1.6,
          r: 0.85, g: 0.82, b: 0.78, rot: rand(0, 6.28)
        });
      }

      const groundAt = Math.max(0.4, getGroundHeight(ms.x, ms.y));
      if (ms.z <= groundAt) {
        G.bridgeMissiles.splice(i, 1);
        const cam = getCamera();
        const dCam = dist2D(cam.x, cam.y, ms.x, ms.y);
        if (dCam < 520) {
          window.SFX.playExplosion(true);
          if (dCam < 180) G.screenShake = Math.max(G.screenShake, 0.55 * (1 - dCam / 180));
        }
        // Слабее нашей ракеты: радиус 26м, урон 65, не наказывает игрока за чужую ракету!
        spawnExplosion(ms.x, ms.y, Math.max(1.2, groundAt), 26, 65, false, false);

        for (const sp of G.bridge.spans) {
          if (!sp.alive) continue;
          const dxSp = Math.abs(ms.x - sp.cx);
          if (Math.abs(ms.y - G.bridge.y) < G.bridge.width * 1.5) {
            if (dxSp < G.bridge.spanLen * 0.58) {
              damageBridgeSpan(sp, 50, ms.x, ms.y);
            } else if (dxSp < G.bridge.spanLen * 1.25) {
              damageBridgeSpan(sp, 22, sp.cx, G.bridge.y);
            }
          }
        }
        for (const f of getAllAliveFriendlies()) {
          const df = dist2D(ms.x, ms.y, f.x, f.y);
          if (df < 24) {
            if (f.inVehicleId) {
              const pv = G.vehicles.find(vh => vh.id === f.inVehicleId && vh.alive);
              if (pv) {
                pv.hp -= 55 * (1 - df / 28);
                if (pv.hp <= 0) destroyVehicle(pv);
              }
            } else if (!getContainingShelter(f.x, f.y)) {
              applyUnitDamage(f, 58 * (1 - df / 26), "💥 НАКРЫТ БАЛЛИСТИЧЕСКОЙ РАКЕТОЙ НА МОСТУ Р-280!");
            }
          }
        }
      }
    }

    for (let i = G.bridgeDebris.length - 1; i >= 0; i--) {
      const p = G.bridgeDebris[i];
      p.life -= dt;
      if (p.life <= 0) { G.bridgeDebris.splice(i, 1); continue; }
      if (p.z > 0.35 || p.vz > 0) {
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.vz -= 24 * dt;
        p.yaw += p.vRot * dt; p.pitch += p.vRot * 0.7 * dt; p.roll += p.vRot * 0.5 * dt;
        if (p.z <= 0.35) {
          p.z = 0.35;
          p.vx *= 0.3; p.vy *= 0.3;
          p.vz = Math.abs(p.vz) > 4 ? -p.vz * 0.25 : 0;
          p.vRot *= 0.35;
        }
      }
    }
  }

  function detonateMine(mn, shotByPlayer = false) {
    if (!mn || !mn.alive) return;
    mn.alive = false;
    window.SFX.playExplosion(false);
    spawnExplosion(mn.x, mn.y, Math.max(0.5, getGroundHeight(mn.x, mn.y) + 0.5), 14, 95, false, shotByPlayer);

    if (shotByPlayer) {
      G.points += 5;
      showToast("💥 Мина на Р-280 разминирована выстрелом (+5 ★)", 1.9);
      return;
    }

    for (const pv of G.vehicles) {
      if (!pv.alive) continue;
      const dv = dist2D(mn.x, mn.y, pv.x, pv.y);
      if (dv < 9) {
        pv.hp -= (pv.kind === "tank" ? 55 : 78) * (1 - dv / 12);
        if (G.activeVehicleId === pv.id) { G.damageFlash = 0.65; G.screenShake = 0.55; }
        showToast("💥 ПОДРЫВ НА МИНЕ НА ТРАССЕ Р-280!", 2.8);
        if (pv.hp <= 0) destroyVehicle(pv);
      }
    }
    for (const f of getAllAliveFriendlies()) {
      if (f.inVehicleId) continue;
      const df = dist2D(mn.x, mn.y, f.x, f.y);
      if (df < 9.5) {
        showToast("💥 ПОДРЫВ НА МИНЕ НА ТРАССЕ Р-280!", 2.8);
        applyUnitDamage(f, 72 * (1 - df / 11), "💥 ПОДОРВАЛСЯ НА МИНЕ НА ТРАССЕ Р-280!");
      }
    }
  }

  function updateMines() {
    if (!G || !G.mines) return;
    const friendlies = getAllAliveFriendlies();
    for (const mn of G.mines) {
      if (!mn.alive) continue;
      let triggered = false;
      for (const pv of G.vehicles) {
        if (pv.alive && dist2D(mn.x, mn.y, pv.x, pv.y) < 3.8) { triggered = true; break; }
      }
      if (!triggered) {
        for (const f of friendlies) {
          if (!f.inVehicleId && dist2D(mn.x, mn.y, f.x, f.y) < 2.5) { triggered = true; break; }
        }
      }
      if (!triggered) {
        for (const en of G.enemies) {
          if (dist2D(mn.x, mn.y, en.x, en.y) < 2.2) { triggered = true; break; }
        }
      }
      if (triggered) detonateMine(mn, false);
    }
  }

  function eatFromReserve() {
    if (!G || G.over) return;
    if (G.foodReserve <= 0) {
      window.SFX.playAlert();
      showToast("Запас еды пуст! Возьми пайки в главном окопе или побей логистов!", 2.5);
      return;
    }
    const u = getActiveHumanUnit();
    if (G.food >= 98 && (!u || u.hp >= 98)) {
      showToast("Ты уже полностью сыт и здоров!", 1.8);
      return;
    }
    G.foodReserve--;
    G.food = clamp(G.food + 45, 0, 100);
    if (u && u.alive) u.hp = clamp(u.hp + 20, 0, u.maxHp);
    window.SFX.playLoot();
    showToast(`🍔 Съел паёк из запаса! +45% еды, +20 HP (осталось в запасе: ${G.foodReserve})`, 2.4);
    updateHUD();
  }

  function toggleDroneDriftMode() {
    if (!G) return;
    G.droneDriftMode = !G.droneDriftMode;
    window.SFX.playTone(G.droneDriftMode ? 680 : 480, 0.08, "triangle", 0.11);
    showToast(G.droneDriftMode
      ? "✈ Режим полёта: ЗАНОС ВКЛ (инерция при поворотах!)"
      : "✈ Режим полёта: БЕЗ ЗАНОСА (точное управление)", 2.2);
    updateDroneHUD();
  }

  function getLockTargetWorldPos(lt) {
    if (!lt || !lt.ref) return null;
    if (lt.kind === "enemy") {
      if (!G.enemies.includes(lt.ref)) return null;
      const gy = getGroundHeight(lt.ref.x, lt.ref.y);
      return { x: lt.ref.x, y: lt.ref.y, z: gy + 1.2, hitR: 2.8 };
    }
    if (lt.kind === "enemy_veh") {
      if (!lt.ref.alive) return null;
      return { x: lt.ref.x, y: lt.ref.y, z: 1.8, hitR: 4.8 };
    }
    if (lt.kind === "enemy_drone") {
      if (!G.enemyDrones.includes(lt.ref)) return null;
      return { x: lt.ref.x, y: lt.ref.y, z: lt.ref.z, hitR: 3.4 };
    }
    if (lt.kind === "shahed") {
      if (!G.shaheds || !G.shaheds.includes(lt.ref)) return null;
      return { x: lt.ref.x, y: lt.ref.y, z: lt.ref.z, hitR: 5.0 };
    }
    if (lt.kind === "mellstroy") {
      if (G.mellstroy.inVehicleId) return null;
      return { x: G.mellstroy.x, y: G.mellstroy.y, z: 1.7, hitR: 3.2 };
    }
    if (lt.kind === "sector") {
      if (!lt.ref.alive) return null;
      return { x: lt.ref.x, y: lt.ref.y, z: Math.max(3, lt.ref.h * 0.55), hitR: Math.max(lt.ref.w, lt.ref.d) * 0.45 };
    }
    return null;
  }

  function tryLockDroneTargetAtScreen(screenX, screenY, maxRadiusPx = 95) {
    if (!G || !G.activeDrone) return false;
    if (G.controlMode !== "drone_analog" && G.controlMode !== "drone_fiber") return false;
    const d = G.activeDrone;
    const W = ovCanvas.width, H = ovCanvas.height;
    let best = null, bestPx = maxRadiusPx;

    const consider = (kind, ref, label, wx, wy, wz, maxRange) => {
      if (dist2D(d.x, d.y, wx, wy) > maxRange) return;
      const pr = R3D.projectToScreen(wx, wy, wz, W, H);
      if (!pr || pr.sx < 0 || pr.sx > W || pr.sy < 0 || pr.sy > H) return;
      const pDist = Math.hypot(pr.sx - screenX, pr.sy - screenY);
      if (pDist < bestPx) {
        bestPx = pDist;
        best = { kind, ref, label };
      }
    };

    for (const ev of G.enemyVehicles) {
      if (!ev.alive) continue;
      consider("enemy_veh", ev, ev.name, ev.x, ev.y, 1.8, 420);
    }
    for (const en of G.enemies) {
      const gy = getGroundHeight(en.x, en.y);
      consider("enemy", en, en.type === "logistician" ? "ЛОГИСТ" : "ВОЕННЫЙ", en.x, en.y, gy + 1.2, 340);
    }
    for (const ed of G.enemyDrones) {
      consider("enemy_drone", ed, "FPV-ВРАГ", ed.x, ed.y, ed.z, 320);
    }
    if (G.shaheds) {
      for (const sh of G.shaheds) {
        consider("shahed", sh, "ШАХЕД", sh.x, sh.y, sh.z, 480);
      }
    }
    if (!G.mellstroy.inVehicleId) {
      consider("mellstroy", G.mellstroy, "КУБ МЕЛЛСТРОЯ", G.mellstroy.x, G.mellstroy.y, 1.7, 320);
    }
    for (const v of G.villas) {
      for (const s of v.sectors) {
        if (!s.alive) continue;
        consider("sector", s, s.name.toUpperCase(), s.x, s.y, s.h * 0.55, 520);
      }
    }

    if (best) {
      d.lockTarget = best;
      window.SFX.playLockOn();
      showToast(`🔒 АВТОНАВОДКА ЗАХВАЧЕНА: ${best.label}! Ускорение ×1.65!`, 2.2);
      updateDroneHUD();
      return true;
    }
    return false;
  }

  function toggleAutoLockCrosshair() {
    if (!G || !G.activeDrone) return;
    if (G.activeDrone.lockTarget) {
      G.activeDrone.lockTarget = null;
      showToast("Автонаводка сброшена", 1.4);
      updateDroneHUD();
      return;
    }
    const ok = tryLockDroneTargetAtScreen(ovCanvas.width * 0.5, ovCanvas.height * 0.5, Math.min(ovCanvas.width, ovCanvas.height) * 0.28);
    if (!ok) {
      window.SFX.playAlert();
      showToast("Наведи на цель и нажми 2 раза по ней (или [T])!", 2.0);
    }
  }

  function updateDroneHUD() {
    const isDrone = G && (G.controlMode === "drone_analog" || G.controlMode === "drone_fiber" || G.controlMode === "drone_drop") && G.activeDrone;
    if (!isDrone) {
      el.droneHud.classList.add("hidden");
      return;
    }
    el.droneHud.classList.remove("hidden");
    el.btnDriftMode.textContent = G.droneDriftMode ? "✈ РЕЖИМ: ЗАНОС [C]" : "✈ БЕЗ ЗАНОСА [C]";
    el.btnDriftMode.classList.toggle("active", G.droneDriftMode);
    const locked = !!G.activeDrone.lockTarget;
    el.btnAutoLock.textContent = locked ? `🔒 СБРОС (${G.activeDrone.lockTarget.label})` : "🎯 АВТОНАВОДКА [T / 2×ТАП]";
    el.btnAutoLock.classList.toggle("active", locked);
  }

  function spawnSoldier(zone = "patrol", targetVilla = null) {
    if (!G) return;
    let sx, sy, homeX, homeY;
    if (zone === "villa" && targetVilla) {
      const ang = rand(0, Math.PI * 2);
      const r = rand(26, 95);
      sx = clamp(targetVilla.x + Math.cos(ang) * r, 35, WORLD_SIZE - 35);
      sy = clamp(targetVilla.y + Math.sin(ang) * r, 35, WORLD_SIZE - 35);
      homeX = targetVilla.x; homeY = targetVilla.y;
    } else {
      for (let t = 0; t < 25; t++) {
        sx = rand(180, WORLD_SIZE - 100);
        sy = rand(180, WORLD_SIZE - 100);
        if (dist2D(sx, sy, MAIN_TRENCH.x, MAIN_TRENCH.y) > 220) break;
      }
      homeX = sx; homeY = sy;
    }
    G.enemies.push({
      id: Math.random(),
      type: "soldier",
      x: sx, y: sy,
      yaw: rand(0, 6.28),
      homeX, homeY,
      targetX: sx, targetY: sy,
      hp: 65, maxHp: 65,
      state: "patrol",
      crouched: false,
      fireCd: rand(0.6, 1.8),
      aiTimer: rand(1, 3),
      spottedTimer: 0,
      animPhase: rand(0, 6.28),
      muzzleFlash: 0
    });
  }

  function spawnLogistician() {
    if (!G) return;
    const side = Math.floor(Math.random() * 4);
    let sx, sy;
    if (side === 0) { sx = rand(340, WORLD_SIZE - 90); sy = 90; }
    else if (side === 1) { sx = 90; sy = rand(340, WORLD_SIZE - 90); }
    else if (side === 2) { sx = WORLD_SIZE - 90; sy = rand(200, WORLD_SIZE - 90); }
    else { sx = rand(320, 950); sy = rand(320, 950); }
    const dstV = G.villas[Math.floor(Math.random() * G.villas.length)];
    G.enemies.push({
      id: Math.random(),
      type: "logistician",
      x: sx, y: sy,
      yaw: 0,
      homeX: sx, homeY: sy,
      targetX: dstV.x + rand(-40, 40),
      targetY: dstV.y + rand(-40, 40),
      hp: 55, maxHp: 55,
      state: "supply",
      crouched: false,
      fireCd: 2, aiTimer: 2, spottedTimer: 0,
      animPhase: rand(0, 6.28), muzzleFlash: 0
    });
  }

  function getActiveHumanUnit() {
    if (!G) return null;
    if (G.activeUnitId === "main") return G.mainUnit;
    const tr = G.troopers.find(t => t.id === G.activeUnitId && t.alive);
    if (tr) return tr;
    G.activeUnitId = "main";
    return G.mainUnit;
  }

  function getAllAliveFriendlies() {
    const arr = [];
    if (G.mainUnit.alive) arr.push(G.mainUnit);
    for (const t of G.troopers) if (t.alive) arr.push(t);
    return arr;
  }

  function getActiveVehicle() {
    if (!G || !G.activeVehicleId) return null;
    return G.vehicles.find(v => v.id === G.activeVehicleId && v.alive) || null;
  }

  function getContainingTrench(x, y) {
    if (!G) return null;
    for (const tr of G.trenches) {
      if (x >= tr.x0 && x <= tr.x0 + tr.size && y >= tr.y0 && y <= tr.y0 + tr.size) return tr;
    }
    return null;
  }

  function getGroundHeight(x, y) {
    if (!G) return 0;
    // Проверка высоты 8-пролётного моста Р-280 (подъезды-рампы + уцелевшие пролёты; обрушенные = 0м!)
    if (G.bridge && Math.abs(y - G.bridge.y) <= G.bridge.width * 0.52) {
      const br = G.bridge;
      if (x >= br.rampWestStart && x < br.xStart) {
        return ((x - br.rampWestStart) / (br.xStart - br.rampWestStart)) * br.deckY;
      }
      if (x > br.xEnd && x <= br.rampEastEnd) {
        return ((br.rampEastEnd - x) / (br.rampEastEnd - br.xEnd)) * br.deckY;
      }
      if (x >= br.xStart && x <= br.xEnd) {
        for (const sp of br.spans) {
          if (x >= sp.x0 && x <= sp.x1) return sp.alive ? br.deckY : 0;
        }
      }
    }
    for (const tr of G.trenches) {
      if (x >= tr.x0 && x < tr.x0 + tr.size && y >= tr.y0 && y < tr.y0 + tr.size) {
        const gx = clamp(Math.floor((x - tr.x0) / tr.cellSize), 0, tr.N - 1);
        const gz = clamp(Math.floor((y - tr.y0) / tr.cellSize), 0, tr.N - 1);
        return tr.grid[gz * tr.N + gx];
      }
    }
    return 0;
  }

  function isDeepInTrench(x, y) {
    return getGroundHeight(x, y) < -0.55;
  }

  function isInHammam(x, y) {
    if (!G || !G.hammam) return false;
    const hm = G.hammam;
    return Math.abs(x - hm.x) < hm.w * 0.48 && Math.abs(y - hm.y) < hm.d * 0.48;
  }

  function isNearHammamExterior(x, y, pad = 1.6) {
    if (!G || !G.hammam) return false;
    const hm = G.hammam;
    return Math.abs(x - hm.x) < hm.w * 0.5 + pad && Math.abs(y - hm.y) < hm.d * 0.5 + pad;
  }

  function damageArtillery(dmg, sourceTxt = "вражеский удар") {
    if (!G || !G.artillery || !G.artillery.alive) return;
    G.artillery.hp = Math.max(0, G.artillery.hp - dmg);
    showToast(`⚠ По вашей артиллерии попал ${sourceTxt}! (HP: ${Math.round(G.artillery.hp)}/${G.artillery.maxHp})`, 2.6);
    if (G.artillery.hp <= 0) {
      G.artillery.alive = false;
      G.artillery.shellsLoaded = 0;
      G.artillery.loading = false;
      mapView.artyMode = false;
      window.SFX.playExplosion(true);
      spawnParticles(G.artillery.x, G.artillery.y, 1.8, 32, 24, 0.8, 3.2, [1.0, 0.42, 0.08], 1.5);
      showToast("💥 ВАША АРТИЛЛЕРИЙСКАЯ ПУШКА УНИЧТОЖЕНА! Восстанови её в магазине [B] за 50 ★!", 4.4);
      triggerStreamEvent("АХАХАХА МИНУС ВАША ГАУБИЦА!! БОЛЬШЕ НЕ ПОСТРЕЛЯЕТЕ!!", "💥 Артиллерия уничтожена!", 24000);
      updateMapToolbarUI();
    }
  }

  function fireArtilleryAt(tx, ty) {
    if (!G || !G.artillery) return false;
    const art = G.artillery;
    if (!art.alive) {
      window.SFX.playAlert();
      showToast("💥 Артиллерия уничтожена! Восстанови в магазине [B] (50 ★)", 2.6);
      return false;
    }
    if (art.shellsLoaded <= 0) {
      window.SFX.playAlert();
      showToast("Артиллерия не заряжена! Подойди к пушке у базы и заряди [E]!", 2.8);
      return false;
    }

    art.shellsLoaded--;
    art.yaw = Math.atan2(ty - art.y, tx - art.x);
    art.recoil = 1.0;
    art.muzzleFlash = 0.22;
    G.stats.artyShots++;
    addHeat(14 * G.cfg.heatMult);
    window.SFX.playArtilleryShot();

    // Высокая баллистическая дуга 152мм снаряда до выбранной точки!
    const dist = dist2D(art.x, art.y, tx, ty);
    const flightTime = clamp(2.4 + dist / 340, 2.5, 6.2);
    const grav = 38;
    const sx = art.x + Math.cos(art.yaw) * 5.2;
    const sy = art.y + Math.sin(art.yaw) * 5.2;
    const sz = 4.2;
    const vx = (tx - sx) / flightTime;
    const vy = (ty - sy) / flightTime;
    const vz = ((0.5 - sz) + 0.5 * grav * flightTime * flightTime) / flightTime;

    G.artilleryShells.push({
      x: sx, y: sy, z: sz,
      vx, vy, vz, grav,
      tx, ty,
      eta: flightTime,
      smokeCd: 0
    });

    spawnParticles(sx, sy, sz, 18, 14, 0.7, 2.2, [0.95, 0.85, 0.65], 0.9);
    showToast(`💥 ЗАЛП АРТИЛЛЕРИИ 152мм! Прилёт через ${flightTime.toFixed(1)}с (заряжено: ${art.shellsLoaded}/${art.maxShells})`, 3.0);

    // Выстрел артиллерии демаскирует пушку — враг может выслать FPV-дрон на её уничтожение!
    if (Math.random() < 0.62 && G.enemyDrones.length < 5) {
      setTimeout(() => {
        if (G && !G.over && G.artillery && G.artillery.alive) {
          spawnEnemyFPVDrone(null, true);
          showToast("⚠ КОНТРБАТАРЕЙНЫЙ FPV-ДРОН ЛЕТИТ УНИЧТОЖИТЬ ВАШУ АРТИЛЛЕРИЮ!", 3.2);
        }
      }, 2800);
    }

    if (art.shellsLoaded <= 0) mapView.artyMode = false;
    updateMapToolbarUI();
    return true;
  }

  function updateArtilleryAndBombs(dt) {
    if (!G) return;

    // 1. Откат и зарядка пушки
    if (G.artillery) {
      const art = G.artillery;
      if (art.recoil > 0) art.recoil = Math.max(0, art.recoil - dt * 2.2);
      if (art.muzzleFlash > 0) art.muzzleFlash = Math.max(0, art.muzzleFlash - dt);

      if (art.loading) {
        const u = getActiveHumanUnit();
        if (!art.alive || art.shellsLoaded >= art.maxShells || !u || !u.alive || G.controlMode !== "foot" || dist2D(u.x, u.y, art.x, art.y) > 14) {
          art.loading = false;
        } else {
          art.loadTimer -= dt;
          if (art.loadTimer <= 0) {
            art.shellsLoaded++;
            art.loading = false;
            window.SFX.playBuy();
            showToast(`💣 Снаряд заряжен в артиллерию (${art.shellsLoaded}/${art.maxShells})! Открой карту [M] и выбери цель!`, 3.2);
            updateMapToolbarUI();
          }
        }
      }
    }

    // 2. Падающие 3D-бомбы дрона со сбросом
    for (let i = G.droppedBombs.length - 1; i >= 0; i--) {
      const bm = G.droppedBombs[i];
      bm.x += bm.vx * dt;
      bm.y += bm.vy * dt;
      bm.z += bm.vz * dt;
      bm.vz -= 22.0 * dt;
      const gH = Math.max(0, getGroundHeight(bm.x, bm.y));
      if (bm.z <= gH + 0.3) {
        G.droppedBombs.splice(i, 1);
        if (isNearHammamExterior(bm.x, bm.y, 1.5)) {
          window.SFX.playExplosion(false);
          spawnParticles(bm.x, bm.y, gH + 1.5, 14, 12, 0.5, 1.4, [0.4, 0.9, 0.95], 0.7);
          showToast("🛡 Хаммам полностью впитал взрыв сброса!", 2.0);
        } else {
          window.SFX.playExplosion(false);
          spawnExplosion(bm.x, bm.y, gH + 0.6, 22, 165, false, true);
          revealFog(bm.x, bm.y, 90);
        }
      }
    }

    // 3. Летящие 152мм снаряды артиллерии
    for (let i = G.artilleryShells.length - 1; i >= 0; i--) {
      const sh = G.artilleryShells[i];
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.z += sh.vz * dt;
      sh.vz -= sh.grav * dt;
      sh.smokeCd -= dt;
      if (sh.smokeCd <= 0) {
        sh.smokeCd = 0.05;
        G.particles.push({
          x: sh.x, y: sh.y, z: sh.z,
          vx: rand(-1.5, 1.5), vy: rand(-1.5, 1.5), vz: 1.0,
          life: 0.9, maxLife: 0.9, size: 1.4, r: 0.88, g: 0.84, b: 0.75, rot: 0
        });
      }
      const gH = Math.max(0, getGroundHeight(sh.x, sh.y));
      if (sh.z <= gH + 0.5) {
        G.artilleryShells.splice(i, 1);
        if (isNearHammamExterior(sh.x, sh.y, 4.0)) {
          window.SFX.playExplosion(true);
          showToast("🛡 Хаммам впитал артиллерийский удар (0 урона зданию)!", 2.5);
        } else {
          window.SFX.playExplosion(true);
          G.screenShake = Math.max(G.screenShake, 0.55);
          spawnExplosion(sh.x, sh.y, gH + 1.5, 38, 250, true, true);
          revealFog(sh.x, sh.y, 175);
          // Артиллерия также повреждает сектора вилл при прямом попадании!
          for (const v of G.villas) {
            for (const s of v.sectors) {
              if (s.alive && dist2D(sh.x, sh.y, s.x, s.y) < 34) {
                s.hp -= 140;
                if (s.hp <= 0) destroyVillaSector(v, s);
                else showToast(`💥 Артиллерия накрыла «${s.name}»!`, 2.2);
              }
            }
          }
        }
      }
    }

    // 4. Таймер речи мужика в Хаммаме
    if (G.hammam && G.hammam.talkTimer > 0) {
      G.hammam.talkTimer -= dt;
      if (G.hammam.talkTimer <= 0) {
        el.krosSpeechBanner.classList.add("hidden");
      }
    }
  }

  function spawnAmbientShahed() {
    if (!G || G.over) return;
    // Изредка пролетает сам по себе через небо — можно сбить и заработать бабок (+100 ★)!
    const fromSide = Math.floor(Math.random() * 4);
    let sx, sy, tx, ty;
    if (fromSide === 0) { sx = 50; sy = rand(180, WORLD_SIZE - 180); tx = WORLD_SIZE - 50; ty = rand(180, WORLD_SIZE - 180); }
    else if (fromSide === 1) { sx = WORLD_SIZE - 50; sy = rand(180, WORLD_SIZE - 180); tx = 50; ty = rand(180, WORLD_SIZE - 180); }
    else if (fromSide === 2) { sx = rand(180, WORLD_SIZE - 180); sy = 50; tx = rand(180, WORLD_SIZE - 180); ty = WORLD_SIZE - 50; }
    else { sx = rand(180, WORLD_SIZE - 180); sy = WORLD_SIZE - 50; tx = rand(180, WORLD_SIZE - 180); ty = 50; }

    const alt = rand(68, 108);
    G.shaheds.push({
      id: Math.random(),
      isAmbient: true,
      x: sx, y: sy, z: alt,
      tx, ty, tz: alt,
      yaw: Math.atan2(ty - sy, tx - sx),
      pitch: 0,
      speed: 44,
      hp: 115
    });
    showToast("✈ В небе пролетает ШАХЕД! Сбей его и получи +100 ★!", 3.2);
  }

  function getContainingShelter(x, y) {
    if (!G || !G.shelters) return null;
    for (const sh of G.shelters) {
      const dx = x - sh.x, dy = y - sh.y;
      const c = Math.cos(-(sh.yaw || 0)), s = Math.sin(-(sh.yaw || 0));
      const lx = dx * c - dy * s;
      const ly = dx * s + dy * c;
      if (Math.abs(lx) < sh.w * 0.48 && Math.abs(ly) < sh.d * 0.48) return sh;
    }
    return null;
  }

  function getFoliageConcealment(u) {
    if (!G || !u) return null;
    if (G.time - (u.lastFireTime || -10) < 2.2) return null; // Стрельба временно демаскирует!
    for (const b of G.bushes) {
      if (dist2D(u.x, u.y, b.x, b.y) < b.s * 1.15) return "bush";
    }
    for (const gr of G.grass) {
      if (dist2D(u.x, u.y, gr.x, gr.y) < 1.95) return "grass";
    }
    return null;
  }

  function isOnIntactBridge(x, y) {
    if (!G || !G.bridge) return false;
    const br = G.bridge;
    if (Math.abs(y - br.y) > br.width * 0.55) return false;
    if (x >= br.rampWestStart && x < br.xStart) return true;
    if (x > br.xEnd && x <= br.rampEastEnd) return true;
    if (x >= br.xStart && x <= br.xEnd) {
      for (const sp of br.spans) {
        if (sp.alive && x >= sp.x0 && x <= sp.x1) return true;
      }
    }
    return false;
  }

  function isInRiverWater(x, y) {
    if (!G || !G.river) return false;
    if (Math.abs(x - G.river.x) > G.river.halfW) return false;
    // Северный и южный лесные броды (где идут тропинки) — неглубокие!
    if (y < 235 || y > 1255) return false;
    return !isOnIntactBridge(x, y);
  }

  // Единый расчёт урона бойцу с учётом купленного БРОНИКА (65% урона берёт броня!)
  function applyUnitDamage(u, rawDmg, reasonMsg, bypassArmor = false) {
    if (!u || !u.alive) return;
    if (isInHammam(u.x, u.y)) return; // Хаммам — фулл сейф-зона, весь урон впитывает!
    let hpDmg = rawDmg;
    if (!bypassArmor && u.armor > 0) {
      const absorbed = Math.min(u.armor, rawDmg * 0.65);
      u.armor = Math.max(0, u.armor - absorbed);
      hpDmg = rawDmg - absorbed;
      if (u.armor <= 0 && u.id === G.activeUnitId) {
        showToast("🦺 Твой броник пробит! Можно купить новый в магазине (20 ★)", 2.5);
      }
    }
    u.hp -= hpDmg;
    if (u.id === G.activeUnitId) {
      G.damageFlash = Math.min(0.85, G.damageFlash + 0.42);
      G.screenShake = Math.max(G.screenShake, 0.18);
    }
    if (u.hp <= 0) handleFriendlyDeath(u, reasonMsg);
  }

  // ===== ФИЗИКА РАЗРУШЕНИЯ ДОМОВ + ПАДАЮЩИЕ ОБЛОМКИ СТЕН (НАНОСЯТ УРОН!) =====
  function spawnWallDebris(x, y, zBase, wallCol, count, blastX, blastY, ownerIsPlayer) {
    for (let i = 0; i < count; i++) {
      const ang = Math.atan2(y - blastY, x - blastX) + rand(-1.3, 1.3);
      const spd = rand(5, 19);
      G.debris.push({
        x: x + rand(-4, 4),
        y: y + rand(-4, 4),
        z: Math.max(1.2, zBase + rand(0, 3.0)),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        vz: rand(3.5, 13.5),
        sx: rand(1.1, 2.5),
        sy: rand(0.7, 1.6),
        sz: rand(0.45, 1.1),
        yaw: rand(0, 6.28), pitch: rand(0, 6.28), roll: rand(0, 6.28),
        vyaw: rand(-4.5, 4.5), vpitch: rand(-4.5, 4.5), vroll: rand(-4.5, 4.5),
        r: wallCol[0] * rand(0.82, 1.0),
        g: wallCol[1] * rand(0.82, 1.0),
        b: wallCol[2] * rand(0.82, 1.0),
        settled: false,
        canDamage: true,
        ownerIsPlayer: !!ownerIsPlayer,
        life: 32
      });
    }
    while (G.debris.length > 130) G.debris.shift();
  }

  function damageBuildingsInRadius(x, y, z, radius, maxDmg, ownerIsPlayer = true) {
    if (!G || !G.buildings) return;
    let anyCollapsed = false;

    for (const bld of G.buildings) {
      const dist = dist2D(x, y, bld.x, bld.y);
      const reach = radius + Math.max(bld.w, bld.d) * 0.55;
      if (dist > reach) continue;

      const dmg = maxDmg * (1 - dist / (reach * 1.15));
      if (dmg < 18) continue;

      for (let i = 0; i < bld.floors.length; i++) {
        const fl = bld.floors[i];
        if (!fl.alive) continue;
        const flY = i * bld.floorH + bld.floorH * 0.5;
        if (Math.abs(z - flY) > radius + 5) continue;

        fl.hp -= dmg;
        if (fl.hp <= 0) {
          // Обрушение этажа + структурное обрушение всех этажей ВЫШЕ!
          anyCollapsed = true;
          for (let j = i; j < bld.floors.length; j++) {
            if (!bld.floors[j].alive) continue;
            bld.floors[j].alive = false;
            bld.floors[j].hp = 0;
            spawnWallDebris(bld.x, bld.y, j * bld.floorH + 1.5, bld.wallCol, 7, x, y, ownerIsPlayer);
            // Жители внутри рухнувшего этажа могут погибнуть под завалами!
            for (const civ of G.civilians) {
              if (!civ.alive) continue;
              if (civ.buildingId === bld.id && civ.floorIdx === j) {
                killCivilian(civ, ownerIsPlayer, "обрушение этажа");
              }
            }
          }
          break;
        }
      }
    }

    if (anyCollapsed) {
      window.SFX.playCollapse();
      G.screenShake = Math.max(G.screenShake, 0.45);
      showToast("🏚 Здание разрушено! Осторожно — падающие обломки стен наносят урон!", 2.8);
    }


  }

  function updateDebrisPhysics(dt) {
    if (!G || !G.debris) return;
    const friendlies = getAllAliveFriendlies();

    for (let i = G.debris.length - 1; i >= 0; i--) {
      const deb = G.debris[i];
      deb.life -= dt;
      if (deb.life <= 0) { G.debris.splice(i, 1); continue; }
      if (deb.settled) continue;

      deb.x += deb.vx * dt;
      deb.y += deb.vy * dt;
      deb.z += deb.vz * dt;
      deb.vz -= 20.0 * dt;
      deb.yaw += deb.vyaw * dt;
      deb.pitch += deb.vpitch * dt;
      deb.roll += deb.vroll * dt;

      const spd = Math.hypot(deb.vx, deb.vy, deb.vz);

      // Летящие и падающие остатки стен НАНОСЯТ РЕАЛЬНЫЙ УРОН всем, в кого прилетят!
      if (deb.canDamage && spd > 4.2) {
        // 1. По воякам и логистам
        for (let eIdx = G.enemies.length - 1; eIdx >= 0; eIdx--) {
          const en = G.enemies[eIdx];
          const gy = getGroundHeight(en.x, en.y);
          if (dist2D(deb.x, deb.y, en.x, en.y) < 2.2 && deb.z >= gy && deb.z <= gy + 2.4) {
            en.hp -= 45;
            deb.canDamage = false;
            spawnParticles(en.x, en.y, gy + 1.1, 6, 8, 0.14, 0.30, [0.72, 0.12, 0.12], 0.45);
            if (en.hp <= 0) {
              killEnemy(eIdx, false);
              showToast("🧱 Обломок стены пришиб вояку! (+30 ★)", 2.0);
            }
            break;
          }
        }
        // 2. По гражданским
        if (deb.canDamage) {
          for (const civ of G.civilians) {
            if (!civ.alive) continue;
            if (dist2D(deb.x, deb.y, civ.x, civ.y) < 2.1 && Math.abs(deb.z - (civ.z + 1.0)) < 1.6) {
              deb.canDamage = false;
              killCivilian(civ, deb.ownerIsPlayer, "упавший обломок стены");
              break;
            }
          }
        }
        // 3. По нашим бойцам (если не в бетонном укрытии!)
        if (deb.canDamage) {
          for (const f of friendlies) {
            if (f.inVehicleId || getContainingShelter(f.x, f.y)) continue;
            const gy = getGroundHeight(f.x, f.y);
            if (dist2D(deb.x, deb.y, f.x, f.y) < 2.1 && deb.z >= gy && deb.z <= gy + 2.3) {
              deb.canDamage = false;
              applyUnitDamage(f, 34, "🧱 НАКРЫЛО ОБЛОМКАМИ РАЗРУШЕННОЙ СТЕНЫ!");
              if (f.id === G.activeUnitId) showToast("🧱 В тебя прилетел обломок стены!", 2.0);
              break;
            }
          }
        }
      }

      // Отскок и остывание на грунте
      const floorZ = getGroundHeight(deb.x, deb.y) + deb.sy * 0.45;
      if (deb.z <= floorZ) {
        deb.z = floorZ;
        if (Math.abs(deb.vz) > 3.2) {
          deb.vz = -deb.vz * 0.30;
          deb.vx *= 0.55;
          deb.vy *= 0.55;
          deb.vyaw *= 0.45; deb.vpitch *= 0.45; deb.vroll *= 0.45;
        } else {
          deb.settled = true;
          deb.canDamage = false;
          deb.vx = deb.vy = deb.vz = 0;
          deb.pitch = 0; deb.roll = 0;
        }
      }
    }
  }

  // ===== ГРАЖДАНСКИЕ ЖИТЕЛИ И ВОЗМЕЗДИЕ ШАХЕДОМ ПО УКРЫТИЮ! =====
  function killCivilian(civ, byPlayer = true, cause = "") {
    if (!civ || !civ.alive) return;
    civ.alive = false;
    civ.hp = 0;
    addCorpse(civ.x, civ.y, civ.yaw, false, false);
    if (byPlayer) {
      G.civilianKills++;
      window.SFX.playAlert();
      showToast(`⚠ ПОГИБ ГРАЖДАНСКИЙ (${G.civilianKills}/${G.nextShahedAt} до удара ШАХЕДА по базе!)`, 3.2);
      if (G.civilianKills === 1) {
        triggerStreamEvent("ЭЭЭ ТЫ ПО МИРНЫМ В ЖИЛЫХ ДОМАХ ЛУПИШЬ?! ЗА ЭТО ПРИЛЕТИТ ШАХЕД!!", "⚠ Удар по гражданским!", 14000);
      }
      if (G.civilianKills >= G.nextShahedAt) {
        G.nextShahedAt += 3;
        launchRetaliatoryShahed();
      }
    }
  }

  function launchRetaliatoryShahed() {
    if (!G || G.over) return;
    // Целится прямо в укрытие / окоп игрока (где сидят штурмовики и оператор!)
    const targetX = MAIN_TRENCH.x + rand(-8, 8);
    const targetY = MAIN_TRENCH.y + rand(-8, 8);
    const ang = rand(0.15, 1.35);
    const startDist = 520;
    const sx = clamp(targetX + Math.cos(ang) * startDist, 40, WORLD_SIZE - 40);
    const sy = clamp(targetY + Math.sin(ang) * startDist, 40, WORLD_SIZE - 40);

    G.shaheds.push({
      id: Math.random(),
      x: sx, y: sy, z: 165,
      tx: targetX, ty: targetY, tz: 0.2,
      yaw: Math.atan2(targetY - sy, targetX - sx),
      pitch: -0.28,
      speed: 48,
      hp: 160
    });
    window.SFX.playAlert();
    showToast("🚨 МНОГОЧИСЛЕННЫЕ ЖЕРТВЫ СРЕДИ ГРАЖДАНСКИХ! ШАХЕД ЛЕТИТ НА ВАШЕ УКРЫТИЕ — БЕГИ В БЕТОННЫЙ БУНКЕР!", 5.5);
    triggerStreamEvent("ЗА УДАРЫ ПО ЖИЛЫМ ДОМАМ ПО ВАШЕМУ ОКОПУ ВЫЛЕТЕЛ ШАХЕД!! ВСЕМ ШТУРМОВИКАМ ХАНА!!", "🚨 ШАХЕД НАЦЕЛЕН НА ВАШЕ УКРЫТИЕ!", 48000);
  }

  function updateCivilians(dt) {
    if (!G || !G.civilians) return;
    for (const civ of G.civilians) {
      if (!civ.alive) continue;
      civ.aiTimer -= dt;
      if (civ.panicTimer > 0) {
        civ.panicTimer -= dt;
        if (civ.panicTimer <= 0) civ.panic = false;
      }

      // Жители на верхних этажах стоят у балконов/окон; при панике спускаются на землю и бегут в укрытие!
      if (civ.floorIdx > 0) {
        if (civ.panic) {
          civ.floorIdx = 0;
          civ.z = 0;
        } else {
          civ.yaw = Math.sin(G.time * 0.6 + civ.id * 10) * 0.8;
          continue;
        }
      }

      const spd = civ.panic ? 8.2 : 2.8;
      if (civ.aiTimer <= 0 || dist2D(civ.x, civ.y, civ.targetX, civ.targetY) < 4) {
        if (civ.panic) {
          // Бегут к ближайшему бетонному укрытию!
          let bestSh = null, bestD = 220;
          for (const sh of G.shelters) {
            const d = dist2D(civ.x, civ.y, sh.x, sh.y);
            if (d < bestD) { bestD = d; bestSh = sh; }
          }
          if (bestSh) {
            civ.targetX = bestSh.x + rand(-2.5, 2.5);
            civ.targetY = bestSh.y + rand(-2.5, 2.5);
          } else {
            civ.targetX = clamp(civ.x + rand(-45, 45), 40, WORLD_SIZE - 40);
            civ.targetY = clamp(civ.y + rand(-45, 45), 40, WORLD_SIZE - 40);
          }
        } else {
          civ.targetX = clamp(civ.homeX + rand(-18, 18), 40, WORLD_SIZE - 40);
          civ.targetY = clamp(civ.homeY + rand(-18, 18), 40, WORLD_SIZE - 40);
        }
        civ.aiTimer = rand(3, 7);
      }

      const ang = Math.atan2(civ.targetY - civ.y, civ.targetX - civ.x);
      civ.yaw = ang;
      const nx = clamp(civ.x + Math.cos(ang) * spd * dt, 30, WORLD_SIZE - 30);
      const ny = clamp(civ.y + Math.sin(ang) * spd * dt, 30, WORLD_SIZE - 30);
      if (!isInRiverWater(nx, ny)) {
        civ.x = nx; civ.y = ny;
        civ.z = getGroundHeight(civ.x, civ.y);
      }
      civ.animPhase += dt * (civ.panic ? 11 : 4.5);
    }
  }

  function updateShaheds(dt) {
    if (!G || !G.shaheds) return;
    let closestD = 9999;

    for (let i = G.shaheds.length - 1; i >= 0; i--) {
      const sh = G.shaheds[i];
      const dx = sh.tx - sh.x, dy = sh.ty - sh.y, dz = sh.tz - sh.z;
      const d3 = Math.hypot(dx, dy, dz) || 1;
      const d2 = Math.hypot(dx, dy);
      if (d2 < closestD) closestD = d2;

      sh.yaw = Math.atan2(dy, dx);
      sh.pitch = Math.atan2(dz, d2 || 1);
      sh.x += (dx / d3) * sh.speed * dt;
      sh.y += (dy / d3) * sh.speed * dt;
      sh.z += (dz / d3) * sh.speed * dt;

      if (d3 < 10 || (!sh.isAmbient && sh.z <= 1.2)) {
        G.shaheds.splice(i, 1);
        if (sh.isAmbient) continue; // Случайный пролетающий Шахед улетел за горизонт!
        // ДЕТОНАЦИЯ ШАХЕДА ВОЗМЕЗДИЯ ПО ВАШЕМУ УКРЫТИЮ!
        window.SFX.playExplosion(true);
        window.SFX.playCollapse();
        spawnParticles(sh.x, sh.y, 2.5, 45, 36, 1.5, 5.0, [1.0, 0.42, 0.06], 1.8);
        spawnParticles(sh.x, sh.y, 4.0, 28, 22, 2.0, 5.5, [0.22, 0.22, 0.24], 2.4);
        G.screenShake = 0.95;

        const blastR = 44;
        let deadTroopers = 0;
        let savedInBunker = false;

        for (const f of getAllAliveFriendlies()) {
          const df = dist2D(sh.x, sh.y, f.x, f.y);
          if (df > blastR) continue;
          // Бетонное укрытие и Хаммам СПАСАЮТ от Шахеда!
          if (getContainingShelter(f.x, f.y) || isInHammam(f.x, f.y)) {
            if (f.id === G.activeUnitId) savedInBunker = true;
            continue;
          }
          if (!f.isMain) {
            // Убивает ВСЕХ штурмовиков в радиусе взрыва Шахеда!
            deadTroopers++;
            handleFriendlyDeath(f, "💥 ШТУРМОВИК УНИЧТОЖЕН УДАРОМ ШАХЕДА!");
          } else {
            // Главный оператор получает мощный урон (убьёт без броника/бункера, с полным броником может чудом выжить на краю!)
            applyUnitDamage(f, 115 * (1 - df / (blastR * 1.4)), "💥 ШАХЕД НАКРЫЛ ВАШЕ УКРЫТИЕ ЗА УДАРЫ ПО ГРАЖДАНСКИМ! Прячься в бетонный бункер!");
          }
        }
        if (G.artillery && G.artillery.alive && dist2D(sh.x, sh.y, G.artillery.x, G.artillery.y) < blastR + 12) {
          damageArtillery(140, "взрыв Шахеда");
        }
        for (const v of G.vehicles) {
          if (v.alive && dist2D(sh.x, sh.y, v.x, v.y) < blastR) {
            v.hp -= 120;
            if (v.hp <= 0) destroyVehicle(v);
          }
        }

        if (savedInBunker) {
          showToast(`🛡 БЕТОННОЕ УКРЫТИЕ СПАСЛО ТЕБЯ ОТ ШАХЕДА! Погибло штурмовиков снаружи: ${deadTroopers}`, 4.2);
        } else if (deadTroopers > 0) {
          showToast(`💥 ПРИЛЁТ ШАХЕДА ПО БАЗЕ! Уничтожено штурмовиков в радиусе взрыва: −${deadTroopers}!`, 4.5);
        } else {
          showToast("💥 ПРИЛЁТ ШАХЕДА ПО УКРЫТИЮ! Не бей по гражданским в жилых домах!", 4.0);
        }
      }
    }

    const hasHostileShahed = G.shaheds.some(s => !s.isAmbient);
    if (closestD < 560) {
      const prox = clamp(1 - closestD / 560, 0, 1);
      window.SFX.updateShahedHum(prox);
      el.shahedAlert.textContent = hasHostileShahed
        ? `🚨 ШАХЕД ЛЕТИТ НА ВАШЕ УКРЫТИЕ (${Math.round(closestD)}м)! В БЕТОННЫЙ БУНКЕР / ХАММАМ!`
        : `✈ В НЕБЕ ПРОЛЕТАЕТ ШАХЕД (${Math.round(closestD)}м) — СБЕЙ ЗА +100 ★!`;
      el.shahedAlert.classList.remove("hidden");
    } else {
      window.SFX.stopShahedHum();
      el.shahedAlert.classList.add("hidden");
    }
  }

  function markRealVillaFound(reasonText) {
    if (!G || G.realVillaFound) return;
    G.realVillaFound = true;
    window.SFX.playCapture();
    showToast(`👑 РИЛ БАЗА МЕЛЛСТРОЯ НАЙДЕНА И ПОМЕЧЕНА НА КАРТЕ! (${reasonText})`, 4.8);
    triggerStreamEvent(
      "ВСЁ ПАЦАНЫ, ОНИ НАШЛИ МОЮ РЕАЛЬНУЮ ВИЛЛУ!! ОТМЕТИЛИ НА КАРТЕ!! ОХРАНА ПО МЕСТАМ!!",
      "👑 РИЛ БАЗА МЕЛЛСТРОЯ ПОМЕЧЕНА НА КАРТЕ!",
      38000
    );
  }

  function addCorpse(x, y, yaw, isFriendly, isLogistician) {
    G.corpses.push({
      x, y, yaw: yaw || rand(0, 6.28),
      isFriendly, isLogistician,
      fallProgress: 0.15
    });
    if (G.corpses.length > 95) G.corpses.shift();
  }

  // ===================== ПОКУПКИ, ТЕХНИКА, ОБОРОНА ШТУРМОВИКАМИ =====================
  function spawnTrooperAt(x, y) {
    const id = "tr_" + G.trooperSeq++;
    const tr = {
      id,
      name: `Штурмовик #${G.trooperSeq - 1}`,
      isMain: false,
      x, y, z: 1.72,
      yaw: G.mainUnit.yaw, pitch: 0,
      hp: 100, maxHp: 100, armor: 0, maxArmor: 100, lastFireTime: -10,
      mag: 30, reserve: 150,
      reloadTimer: 0, fireCd: 0,
      alive: true, recoil: 0, muzzleFlash: 0, bobPhase: 0,
      inVehicleId: null,
      aimYaw: 0
    };
    G.troopers.push(tr);
    G.stats.troopersBought++;
    return tr;
  }

  function buyItem(kind) {
    if (!G || G.over) return;
    const prices = { armor: 20, trooper: 5, analog: 10, fiber: 15, drop: 20, artillery: 50, car: 25, tank: 60, missile: 100 };
    const cost = prices[kind];
    if (G.points < cost) {
      window.SFX.playAlert();
      showToast(`Не хватает очков! Нужно ${cost} ★`, 2.0);
      return;
    }
    G.points -= cost;
    window.SFX.playBuy();

    if (kind === "armor") {
      const u = getActiveHumanUnit();
      if (u && u.armor >= u.maxArmor) {
        G.points += cost; // возврат, броник уже целый
        showToast("Броник уже 100% целый!", 1.8);
        return;
      }
      if (u) u.armor = u.maxArmor;
      showToast("🦺 Куплен броник 6Б45 (+100 брони, гасит 65% урона)!", 2.5);
    } else if (kind === "trooper") {
      const ang = rand(0, 6.28);
      const tr = spawnTrooperAt(MAIN_TRENCH.x + Math.cos(ang) * rand(7, 15), MAIN_TRENCH.y + Math.sin(ang) * rand(7, 15));
      showToast(`Куплен ${tr.name}! [2] — от 1 лица или [V] — на броню техники`, 2.6);
    } else if (kind === "analog") {
      G.analogDrones++;
      showToast("Куплен аналоговый FPV-дрон (+1)", 1.8);
    } else if (kind === "fiber") {
      G.fiberDrones++;
      showToast("Куплен оптоволоконный дрон (+1) — 0% РЭБ!", 2.1);
    } else if (kind === "drop") {
      G.dropDrones++;
      showToast("💣 Куплен дрон со сбросом (+1, по 3 бомбы)!", 2.2);
    } else if (kind === "artillery") {
      if (G.artillery.alive && G.artillery.hp >= G.artillery.maxHp) {
        G.points += cost;
        showToast("Артиллерийская пушка уже 100% целая!", 1.8);
        return;
      }
      G.artillery.alive = true;
      G.artillery.hp = G.artillery.maxHp;
      showToast("🎯 Артиллерийская пушка на базе восстановлена до 100% HP!", 2.6);
      updateMapToolbarUI();
    } else if (kind === "car" || kind === "tank") {
      const ang = rand(-0.6, 1.4);
      const vx = MAIN_TRENCH.x + Math.cos(ang) * rand(44, 54);
      const vy = MAIN_TRENCH.y + Math.sin(ang) * rand(44, 54);
      const veh = createVehicleObj(kind, vx, vy, 0.5, G.vehicleSeq++);
      G.vehicles.push(veh);
      G.stats.vehiclesBought++;
      showToast(`${veh.name} доставлен к главному окопу! Садись [E] и сажай штурмовиков [V]!`, 3.4);
    } else if (kind === "missile") {
      G.missiles++;
      showToast("Куплена баллистическая ракета (+1)! Запуск [X]", 2.4);
    }
    updateShopUI();
    updateDockUI();
    updateHUD();
  }

  function enterVehicle(veh) {
    if (!G || !veh || !veh.alive || G.controlMode !== "foot") return;
    const u = getActiveHumanUnit();
    if (!u || !u.alive) return;
    u.inVehicleId = veh.id;
    veh.driverId = u.id;
    G.activeVehicleId = veh.id;
    G.controlMode = "vehicle";
    input.ads = false;
    el.btnMobAim.classList.remove("active");

    // Если ведём пленного Меллстроя — он садится в машину/танк с нами!
    if (G.mellstroy.captured && G.mellstroy.carrierId === u.id) {
      G.mellstroy.inVehicleId = veh.id;
      showToast(`🔗 Меллстрой посажен в ${veh.name}! Гони к главному окопу!`, 3.2);
    } else {
      const cnt = veh.mountedTroopers.length;
      showToast(`Ты за рулём ${veh.name}! Штурмовиков ПВО: ${cnt}/${veh.maxTroopers}. Нажми [V] чтобы посадить оборону!`, 3.2);
    }

    // При посадке в технику вражеские дроны быстрее выходят на охоту!
    G.enemyDroneSpawnTimer = Math.min(G.enemyDroneSpawnTimer, 5.5);
    updateDockUI();
    updateMobileActionVisibility();
    updateVehicleHUD();
  }

  function exitVehicle(skipReposition = false) {
    if (!G) return;
    // Ищем технику по activeVehicleId ДАЖЕ если она уже подбита (!v.alive), чтобы никогда не зависнуть в режиме техники!
    const veh = G.activeVehicleId ? G.vehicles.find(v => v.id === G.activeVehicleId) : null;
    window.SFX.stopEngineHum();
    window.SFX.stopShahedHum();

    if (veh) {
      // Находим именно водителя этой техники (а не переключённого mainUnit!)
      const driver = veh.driverId
        ? (veh.driverId === "main" ? G.mainUnit : G.troopers.find(t => t.id === veh.driverId))
        : null;

      if (driver) {
        driver.inVehicleId = null;
        if (!skipReposition && driver.alive) {
          driver.x = clamp(veh.x - Math.sin(veh.yaw) * 4.5, 20, WORLD_SIZE - 20);
          driver.y = clamp(veh.y + Math.cos(veh.yaw) * 4.5, 20, WORLD_SIZE - 20);
          driver.z = getGroundHeight(driver.x, driver.y) + 1.72;
          driver.yaw = veh.yaw;
          driver.pitch = 0;
        }
      }

      if (G.mellstroy.inVehicleId === veh.id) {
        G.mellstroy.inVehicleId = null;
        const dropRef = (driver && driver.alive) ? driver : veh;
        G.mellstroy.x = clamp(dropRef.x - 1.8, 20, WORLD_SIZE - 20);
        G.mellstroy.y = clamp(dropRef.y - 1.8, 20, WORLD_SIZE - 20);
        if (!driver || !driver.alive) {
          G.mellstroy.captured = false;
          G.mellstroy.carrierId = null;
        }
      }

      veh.driverId = null;
      veh.speed = 0;
    }

    G.activeVehicleId = null;
    if (G.controlMode === "vehicle") {
      G.controlMode = "foot";
    }
    input.fire = false;
    input.ads = false;
    el.btnMobAim.classList.remove("active");
    updateDockUI();
    updateMobileActionVisibility();
    updateVehicleHUD();
    updateHUD();
  }

  function destroyVehicle(veh) {
    if (!G || !veh || !veh.alive) return;
    veh.alive = false;
    veh.hp = 0;
    showToast(`🔥 ${veh.name} ПОДБИТ И ГОРИТ!`, 3.2);
    // Высаживаем оставшихся живых штурмовиков рядом, если вдруг кто-то выжил на броне
    for (const tr of veh.mountedTroopers) {
      tr.inVehicleId = null;
      if (tr.alive) {
        tr.x = clamp(veh.x + rand(-5, 5), 20, WORLD_SIZE - 20);
        tr.y = clamp(veh.y + rand(-5, 5), 20, WORLD_SIZE - 20);
      }
    }
    veh.mountedTroopers = [];
    if (G.activeVehicleId === veh.id) {
      exitVehicle(false);
    } else if (veh.driverId) {
      const drv = veh.driverId === "main" ? G.mainUnit : G.troopers.find(t => t.id === veh.driverId);
      if (drv) drv.inVehicleId = null;
      veh.driverId = null;
    }
    updateVehicleHUD();
    updateDockUI();
  }

  function mountNearbyTroopers(veh) {
    if (!G || !veh || !veh.alive) return;
    if (veh.mountedTroopers.length >= veh.maxTroopers) {
      showToast(`Все места обороны заняты (${veh.maxTroopers}/${veh.maxTroopers})!`, 2.0);
      return;
    }
    let boarded = 0;
    for (const tr of G.troopers) {
      if (!tr.alive || tr.inVehicleId || tr.id === veh.driverId) continue;
      if (veh.mountedTroopers.length >= veh.maxTroopers) break;
      // Сажаем всех свободных штурмовиков поблизости (в радиусе 85м или если техника у базы)
      const near = dist2D(tr.x, tr.y, veh.x, veh.y) < 85 || dist2D(veh.x, veh.y, MAIN_TRENCH.x, MAIN_TRENCH.y) < 80;
      if (near) {
        tr.inVehicleId = veh.id;
        veh.mountedTroopers.push(tr);
        boarded++;
      }
    }
    if (boarded > 0) {
      window.SFX.playBuy();
      const ch = Math.round(calcAntiDroneChance(veh.mountedTroopers.length) * 100);
      showToast(`🛡 На броню сели штурмовики (+${boarded})! Шанс сбития FPV: ${ch}%`, 2.5);
    } else {
      showToast("Нет свободных штурмовиков рядом — купи за 5 ★ кнопкой «+ ШТУРМ НА БРОНЮ»!", 2.6);
    }
    updateVehicleHUD();
  }

  function quickBuyMountTrooper() {
    const veh = getActiveVehicle();
    if (!G || !veh) return;
    if (veh.mountedTroopers.length >= veh.maxTroopers) {
      showToast("Броня заполнена на максимум!", 1.8);
      return;
    }
    if (G.points < 5) {
      window.SFX.playAlert();
      showToast("Нужно 5 ★ для найма штурмовика на оборону!", 1.8);
      return;
    }
    G.points -= 5;
    window.SFX.playBuy();
    const tr = spawnTrooperAt(veh.x, veh.y);
    tr.inVehicleId = veh.id;
    veh.mountedTroopers.push(tr);
    const ch = Math.round(calcAntiDroneChance(veh.mountedTroopers.length) * 100);
    showToast(`🛡 +1 штурмовик на ПВО-обороне! (${veh.mountedTroopers.length}/${veh.maxTroopers}, сбитие FPV: ${ch}%)`, 2.3);
    updateVehicleHUD();
    updateDockUI();
    updateHUD();
  }

  // ===================== ПЕРЕКЛЮЧЕНИЕ ЮНИТОВ И ЗАПУСК ДРОНОВ / РАКЕТЫ =====================
  function switchUnit(target) {
    if (!G || G.over) return;
    if (G.controlMode === "missile") {
      showToast("Ракета уже пикирует — наведи до удара!", 1.8);
      return;
    }
    if (G.controlMode === "drone_nosignal") { G.droneNoSignal.active = false; G.controlMode = "foot"; }
    if (G.controlMode === "drone_analog" || G.controlMode === "drone_fiber" || G.controlMode === "drone_drop") abandonDrone();
    if (G.controlMode === "vehicle") exitVehicle();

    if (target === "main") {
      G.activeUnitId = "main";
      showToast("Управление: Главный оператор", 1.5);
    } else if (target === "next_trooper") {
      const alive = G.troopers.filter(t => t.alive && !t.inVehicleId);
      if (alive.length === 0) {
        showToast("Нет свободных пеших штурмовиков! Купи в магазине за 5 ★", 2.2);
        return;
      }
      const idx = alive.findIndex(t => t.id === G.activeUnitId);
      const next = alive[(idx + 1) % alive.length];
      G.activeUnitId = next.id;
      showToast(`Управление от 1 лица: ${next.name}`, 1.8);
    } else {
      const found = G.troopers.find(t => t.id === target && t.alive && !t.inVehicleId);
      if (found) {
        G.activeUnitId = found.id;
        showToast(`Управление от 1 лица: ${found.name}`, 1.8);
      }
    }
    updateDockUI();
    updateMobileActionVisibility();
  }

  function launchDrone(kind) {
    // kind: false / "analog" | true / "fiber" | "drop"
    if (!G || G.over) return;
    if (G.inHammam) {
      window.SFX.playAlert();
      showToast("🧖 В Хаммаме оружие и дроны сданы — выйди наружу!", 2.2);
      return;
    }
    if (G.controlMode !== "foot") {
      showToast("Выйди из техники / заверши полёт, чтобы запустить дрон!", 1.8);
      return;
    }
    const isDrop = kind === "drop";
    const isFiber = kind === true || kind === "fiber";

    if (isDrop && G.dropDrones <= 0) { showToast("Нет дронов со сбросом! Купи в магазине за 20 ★", 2.2); return; }
    if (isFiber && G.fiberDrones <= 0) { showToast("Нет оптоволоконных дронов! Магазин: 15 ★", 2.2); return; }
    if (!isFiber && !isDrop && G.analogDrones <= 0) { showToast("Нет аналоговых дронов! Магазин: 10 ★", 2.2); return; }

    if (isDrop) G.dropDrones--;
    else if (isFiber) G.fiberDrones--;
    else G.analogDrones--;
    G.stats.dronesUsed++;
    input.ads = false;

    const now = G.time;
    G.recentDroneLaunches = G.recentDroneLaunches.filter(t => now - t < 35);
    G.recentDroneLaunches.push(now);
    addHeat((6.0 + (G.recentDroneLaunches.length - 1) * 5.2) * G.cfg.heatMult);

    const u = getActiveHumanUnit();
    const inFpvBase = !!getContainingTrench(u.x, u.y);
    G.activeDrone = {
      isFiber: isFiber || isDrop,
      isDrop,
      bombs: isDrop ? 3 : 0,
      maxBombs: isDrop ? 3 : 0,
      dropCd: 0,
      x: u.x, y: u.y, z: Math.max(10, getGroundHeight(u.x, u.y) + 12),
      originX: u.x, originY: u.y,
      fromTrench: inFpvBase,
      yaw: u.yaw, pitch: -0.18,
      vx: 0, vy: 0, vz: 0,
      lockTarget: null,
      battery: 100,
      speed: isFiber ? 78 : 68,
      maxCable: 2600, cableUsed: 0,
      ewNoise: 0, signalLostTimer: 0
    };
    G.controlMode = isDrop ? "drone_drop" : (isFiber ? "drone_fiber" : "drone_analog");
    window.SFX.startDroneHum(false);
    showToast(isDrop
      ? "💣 ДРОН СО СБРОСОМ В ВОЗДУХЕ (3 бомбы)! Нажми ОГОНЬ/Пробел для сброса, «↩ ВЕРНУТЬ» — вернуть дрон!"
      : (isFiber ? "⚡ ОПТОВОЛОКОННЫЙ ДРОН — 0% помех!" : (inFpvBase ? "🛸 АНАЛОГОВЫЙ ДРОН (усиленный сигнал с окопа FPV!)" : "🛸 АНАЛОГОВЫЙ ДРОН — осторожно, РЭБ!")), 2.8);
    closeAllModals();
    updateDockUI();
    updateMobileActionVisibility();
    updateDroneHUD();
  }

  function abandonDrone() {
    if (!G || !G.activeDrone) return;
    const d = G.activeDrone;
    if (d.isDrop && d.bombs > 0) {
      G.dropDrones++;
      showToast(`💣 Дрон со сбросом вернулся на базу (сохранён, осталось дронов: ${G.dropDrones})`, 2.2);
    }
    window.SFX.stopDroneHum();
    G.activeDrone = null;
    G.controlMode = "foot";
    updateDockUI();
    updateMobileActionVisibility();
    updateDroneHUD();
  }

  function detonateDrone(reason = "ПОПАДАНИЕ / ДЕТОНАЦИЯ") {
    if (!G || !G.activeDrone) return;
    const d = G.activeDrone;

    // 1. Снимаем СТОП-КАДР последнего момента видео дрона перед взрывом (держится 1.5 сек + NO SIGNAL!)
    try {
      freezeCanvas.width = glCanvas.width;
      freezeCanvas.height = glCanvas.height;
      freezeCtx.drawImage(glCanvas, 0, 0);
    } catch (e) {}

    window.SFX.stopDroneHum();
    window.SFX.playExplosion(false);
    window.SFX.playStaticNoise(1.45);
    spawnExplosion(d.x, d.y, Math.max(1, d.z), 26, 250, false);
    revealFog(d.x, d.y, 140);

    G.activeDrone = null;
    G.controlMode = "drone_nosignal";
    G.droneNoSignal = { active: true, timer: 1.5, maxTimer: 1.5, reason, isFiber: d.isFiber };
    G.screenShake = 0.35;
    input.fire = false;
    updateDockUI();
    updateMobileActionVisibility();
    updateDroneHUD();
  }

  function launchBallisticMissile() {
    if (!G || G.over) return;
    if (G.inHammam) { showToast("🧖 В Хаммаме оружие сдано — выйди наружу!", 2.0); return; }
    if (G.controlMode !== "foot") { showToast("Сначала выйди из техники / заверши полёт!", 1.8); return; }
    if (G.missiles <= 0) { showToast("Нет баллистических ракет! Купи в магазине за 100 ★", 2.2); return; }
    G.missiles--;
    G.stats.missilesUsed++;
    addHeat(16 * G.cfg.heatMult);

    const u = getActiveHumanUnit();
    let tx, ty;
    if (G.waypoint) {
      tx = G.waypoint.x;
      ty = G.waypoint.y;
    } else if (G.realVillaFound) {
      tx = G.realVilla.x;
      ty = G.realVilla.y;
    } else {
      // Старт над центром карты — с высоты 860м и скоростью 195м/с достанет ЛЮБУЮ виллу и фейк!
      tx = WORLD_SIZE * 0.5;
      ty = WORLD_SIZE * 0.5;
    }

    const startX = clamp(tx - 120, 100, WORLD_SIZE - 100);
    const startY = clamp(ty - 120, 100, WORLD_SIZE - 100);
    G.activeMissile = {
      x: startX,
      y: startY,
      z: 860,
      yaw: Math.atan2(ty - startY, tx - startX),
      pitch: -1.26,
      descentSpeed: 22,  // ~39 сек полёта на крейсерском снижении -> достанет любую точку карты!
      steerSpeed: 195    // быстрый манёвр по всей карте 1800x1800
    };
    G.controlMode = "missile";
    G.lastMissileRenderTime = 0;
    window.SFX.startDroneHum(true);
    closeAllModals();
    showToast("🚀 БАЛЛИСТИЧЕСКАЯ РАКЕТА! (5 FPS — наведи точно на НАСТОЯЩУЮ виллу!)", 3.2);
    triggerStreamEvent("ПАЦАНЫ БАЛЛИСТИКА ЛЕТИТ!! НАДЕЮСЬ ОН ПО ФЕЙКОВОЙ ВИЛЛЕ ПРОМАЖЕТ!!", "🚀 ЗАПУСК БАЛЛИСТИЧЕСКОЙ РАКЕТЫ!", 26000);
    updateDockUI();
    updateMobileActionVisibility();
  }

  function impactBallisticMissile() {
    if (!G || !G.activeMissile) return;
    const m = G.activeMissile;
    window.SFX.stopDroneHum();
    window.SFX.playExplosion(true);
    spawnExplosion(m.x, m.y, 3, 76, 320, true);
    revealFog(m.x, m.y, 240);
    G.screenShake = 0.85;

    // Проверяем, по какой из 4 одинаковых вилл попали!
    let hitVilla = null, bestDV = 140;
    for (const v of G.villas) {
      const d = dist2D(m.x, m.y, v.x, v.y);
      if (d < bestDV) { bestDV = d; hitVilla = v; }
    }

    if (hitVilla) {
      const aliveSectors = hitVilla.sectors.filter(s => s.alive);
      if (aliveSectors.length > 0) {
        aliveSectors.sort((a, b) => dist2D(m.x, m.y, a.x, a.y) - dist2D(m.x, m.y, b.x, b.y));
        const hitSec = aliveSectors[0];
        destroyVillaSector(hitVilla, hitSec);
      }
    } else {
      showToast("💥 Ракета ударила в лес — квадрат зачищен!", 2.8);
    }

    G.activeMissile = null;
    G.controlMode = "foot";
    updateDockUI();
    updateMobileActionVisibility();
  }

  function destroyVillaSector(villa, sector) {
    if (!sector.alive) return;
    sector.alive = false;
    sector.hp = 0;

    if (villa.isReal) {
      markRealVillaFound("Подтверждено прямым ударом по сектору!");
      G.stats.sectorsDestroyed++;
      const rem = villa.sectors.filter(s => s.alive).length;
      showToast(`💥 ПРЯМОЕ ПОПАДАНИЕ ПО НАСТОЯЩЕЙ ВИЛЛЕ! −1/7 («${sector.name}»). Осталось: ${rem}/7`, 4.2);
      triggerStreamEvent(
        `АААА!! ЭТО МОЯ ВИЛЛА!! МИНУС ${sector.name.toUpperCase()}!!`,
        `💥 СЕКТОР НАСТОЯЩЕЙ ВИЛЛЫ УНИЧТОЖЕН (${7 - rem}/7)!`,
        45000
      );
      if (rem === 0) {
        setTimeout(() => {
          if (G && !G.over) {
            endGame(true, "НАСТОЯЩАЯ ВИЛЛА МЕЛЛСТРОЯ РАЗНЕСЕНА (7/7)!", "Все 7 секторов настоящей виллы стерты в пыль! Стрим оборвался, охрана бежала!");
          }
        }, 1500);
      }
    } else {
      showToast(`💥 Снесён сектор «${sector.name}»... но счётчик цели не упал — похоже это была копия!`, 3.8);
      triggerStreamEvent(
        "АХАХАХАХАХ ТЫ ПО ФЕЙКОВОЙ ВИЛЛЕ ВЪЕБАЛ!! МОЯ ЦЕЛАЯ 7/7!!",
        "😂 Ракета попала по вилле-двойнику!",
        18000
      );
    }
  }

  function addHeat(amount) {
    if (!G) return;
    G.heat = clamp(G.heat + amount, 0, 100);
  }

  function spawnParticles(x, y, z, count, speedMax, sizeMin, sizeMax, colRGB, lifeMax = 0.8) {
    for (let i = 0; i < count; i++) {
      const ang = rand(0, Math.PI * 2);
      const spd = rand(1.5, speedMax);
      G.particles.push({
        x, y, z: Math.max(0.2, z),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        vz: rand(1.5, speedMax * 0.9),
        life: rand(lifeMax * 0.4, lifeMax),
        maxLife: lifeMax,
        size: rand(sizeMin, sizeMax),
        r: colRGB[0], g: colRGB[1], b: colRGB[2],
        rot: rand(0, 6.28)
      });
    }
  }

  function spawnExplosion(x, y, z, radius, maxDmg, isBig, ownerIsPlayer = true) {
    spawnParticles(x, y, z, isBig ? 38 : 18, isBig ? 34 : 18, isBig ? 1.5 : 0.7, isBig ? 4.8 : 2.1, [1.0, 0.48, 0.08], isBig ? 1.8 : 1.0);
    spawnParticles(x, y, z + 1, isBig ? 24 : 10, isBig ? 22 : 12, isBig ? 1.8 : 0.8, isBig ? 5.2 : 2.3, [0.24, 0.24, 0.26], isBig ? 2.2 : 1.2);

    let killedNow = 0;
    for (let i = G.enemies.length - 1; i >= 0; i--) {
      const en = G.enemies[i];
      const d = dist2D(x, y, en.x, en.y);
      if (d <= radius) {
        const dmg = maxDmg * (1 - d / (radius * 1.15));
        en.hp -= dmg;
        if (en.hp <= 0) {
          killEnemy(i, false);
          killedNow++;
        } else {
          en.state = "cover";
        }
      }
    }
    // Перехват Шахеда в воздухе дроном / взрывом!
    if (G.shaheds) {
      for (let sIdx = G.shaheds.length - 1; sIdx >= 0; sIdx--) {
        const sh = G.shaheds[sIdx];
        if (Math.hypot(x - sh.x, y - sh.y, z - sh.z) < radius + 6) {
          const ptsSh = sh.isAmbient ? 100 : 80;
          G.shaheds.splice(sIdx, 1);
          G.points += ptsSh;
          G.stats.shahedsShotDown++;
          showToast(`💥 ШАХЕД ПЕРЕХВАЧЕН В ВОЗДУХЕ! (+${ptsSh} ★)`, 3.2);
        }
      }
    }

    // Урон вражеским танкам и машинам Меллстроя от взрывов дронов / танковых снарядов / ракет!
    if (G.enemyVehicles) {
      for (const ev of G.enemyVehicles) {
        if (!ev.alive) continue;
        const d = dist2D(x, y, ev.x, ev.y);
        if (d <= radius + 4.5) {
          const vDmg = maxDmg * (1 - d / (radius * 1.35 + 4.5));
          if (vDmg > 15) {
            hitmarkerTimer = 0.24;
            damageEnemyVehicle(ev, vDmg);
          }
        }
      }
    }

    // Детонация мин и разрушение пролётов моста Р-280 от взрывов!
    if (G.mines) {
      for (const mn of G.mines) {
        if (mn.alive && dist2D(x, y, mn.x, mn.y) < radius * 0.75) mn.alive = false;
      }
    }
    if (G.bridge && maxDmg >= 120 && Math.abs(y - G.bridge.y) < G.bridge.width + radius * 0.5) {
      for (const sp of G.bridge.spans) {
        if (sp.alive && Math.abs(x - sp.cx) < G.bridge.spanLen * 0.5 + radius * 0.5) {
          damageBridgeSpan(sp, Math.min(110, maxDmg * 0.45), x, y);
        }
      }
    }

    // Разрушаем жилые дома / сёла с физикой обломков стен!
    damageBuildingsInRadius(x, y, z, radius, maxDmg, ownerIsPlayer);

    // Взрыв пугает и ранит гражданских рядом!
    if (G.civilians) {
      for (const civ of G.civilians) {
        if (!civ.alive) continue;
        const dc = dist2D(x, y, civ.x, civ.y);
        if (dc < radius * 2.6) {
          civ.panic = true;
          civ.panicTimer = 18;
        }
        if (dc < radius * 0.85) {
          killCivilian(civ, ownerIsPlayer, "взрывная волна");
        }
      }
    }

    if (killedNow > 0) {
      hitmarkerTimer = 0.24;
      hitmarkerHead = true;
      showToast(`💥 Уничтожено врагов: ${killedNow} (+${killedNow * 30} ★)`, 2.2);
    }
  }

  function killEnemy(index, isHeadshot = false) {
    const en = G.enemies[index];
    // Оставляем 3D ТРУП на земле!
    addCorpse(en.x, en.y, en.yaw, false, en.type === "logistician");
    G.enemies.splice(index, 1);

    G.points += 30;
    G.stats.kills++;
    if (isHeadshot) G.stats.headshots++;
    window.SFX.playKill();

    if (en.type === "logistician") {
      G.stats.logisticianKills++;
      G.foodDrops.push({
        id: Math.random(),
        x: en.x + rand(-0.6, 0.6),
        y: en.y + rand(-0.6, 0.6),
        foodAmount: 45,
        ammoAmount: 30
      });
      showToast("🎒 Логист убит (+30 ★)! Выпал 3D рюкзак с ЕДОЙ — подойди и забери [E]", 3.2);
      triggerStreamEvent("ЭЭЭ ВЫ МОЕГО ЛОГИСТА ПОЛОЖИЛИ!! ТАМ МОЯ ЕДА!!", "🎒 Выпал рюкзак с едой!", 8000);
    } else if (isHeadshot) {
      showToast("🎯 ХЭДШОТ! Вояка с синей изолентой ликвидирован (+30 ★)", 1.9);
    }
  }

  // ===================== НОРМАЛЬНАЯ 3D БАЛЛИСТИЧЕСКАЯ СТРЕЛЬБА =====================
  function fireRifle(u) {
    if (G && G.inHammam) return; // В Хаммаме оружие сдано!
    if (u.reloadTimer > 0 || u.fireCd > 0) return;
    if (u.mag <= 0) { startReload(u); return; }

    u.mag--;
    u.fireCd = 0.108;
    u.lastFireTime = G.time;
    const adsFactor = 1 - adsLerp * 0.68;
    u.recoil = Math.min(1.4, u.recoil + 0.55 * adsFactor);
    u.muzzleFlash = 0.055;
    // Лёгкий реалистичный подброс прицела вверх!
    u.pitch = clamp(u.pitch + rand(0.005, 0.011) * adsFactor, -1.1, 1.1);
    u.yaw = normAngle(u.yaw + rand(-0.004, 0.004) * adsFactor);

    window.SFX.playShoot();
    addHeat(1.9 * G.cfg.heatMult);

    // Разброс (в ADS почти лазерная точность!)
    const spread = (0.004 + u.recoil * 0.012) * adsFactor;
    const syaw = u.yaw + rand(-spread, spread);
    const spitch = u.pitch + rand(-spread, spread);

    const speed = 370;
    const vx = Math.cos(syaw) * Math.cos(spitch) * speed;
    const vy = Math.sin(syaw) * Math.cos(spitch) * speed;
    const vz = Math.sin(spitch) * speed;

    G.bullets.push({
      x: u.x + Math.cos(u.yaw) * 0.8,
      y: u.y + Math.sin(u.yaw) * 0.8,
      z: u.z - 0.06,
      vx, vy, vz,
      life: 1.0,
      isEnemy: false,
      isTankShell: false,
      dmg: 32
    });

    // Враги рядом слышат стрельбу
    for (const en of G.enemies) {
      if (en.type === "soldier" && dist2D(en.x, en.y, u.x, u.y) < 165) {
        if (Math.random() < 0.55) en.state = "cover";
        else en.state = "hunt";
      }
    }
    if (u.mag === 0 && u.reserve > 0) startReload(u);
  }

  function fireVehicleWeapon(veh) {
    if (!veh || !veh.alive || veh.cannonCd > 0) return;

    if (veh.kind === "tank") {
      veh.cannonCd = 2.8;
      veh.cannonRecoil = 1.0;
      veh.muzzleFlash = 0.14;
      G.screenShake = 0.32;
      window.SFX.playTankCannon();
      addHeat(9 * G.cfg.heatMult);

      const ty = veh.turretYaw;
      const spd = 250;
      G.bullets.push({
        x: veh.x + Math.cos(ty) * 5.8,
        y: veh.y + Math.sin(ty) * 5.8,
        z: 2.2,
        vx: Math.cos(ty) * spd,
        vy: Math.sin(ty) * spd,
        vz: -2.0,
        life: 2.2,
        isEnemy: false,
        isTankShell: true,
        dmg: 220
      });
    } else {
      // Бортовой пулемёт машины
      veh.cannonCd = 0.13;
      veh.muzzleFlash = 0.06;
      window.SFX.playShoot();
      addHeat(1.8 * G.cfg.heatMult);
      const ty = veh.turretYaw + rand(-0.015, 0.015);
      const spd = 340;
      G.bullets.push({
        x: veh.x + Math.cos(ty) * 2.5,
        y: veh.y + Math.sin(ty) * 2.5,
        z: 2.1,
        vx: Math.cos(ty) * spd,
        vy: Math.sin(ty) * spd,
        vz: 0,
        life: 0.9,
        isEnemy: false,
        isTankShell: false,
        dmg: 32
      });
    }
  }

  function startReload(u) {
    if (u.reloadTimer > 0 || u.mag === 30 || u.reserve <= 0) return;
    u.reloadTimer = 1.55;
    window.SFX.playReload();
  }

  // ===================== ВРАЖЕСКИЕ FPV-ДРОНЫ И ПВО-ОБОРОНА ШТУРМОВИКОВ =====================
  function spawnEnemyFPVDrone(targetVehicle = null, targetArtillery = false) {
    if (!G) return;
    const focus = targetArtillery ? G.artillery : (targetVehicle || getActiveHumanUnit());
    if (!focus) return;

    const ang = rand(0, Math.PI * 2);
    const dist = rand(145, 195);
    const dx = clamp(focus.x + Math.cos(ang) * dist, 30, WORLD_SIZE - 30);
    const dy = clamp(focus.y + Math.sin(ang) * dist, 30, WORLD_SIZE - 30);

    G.enemyDrones.push({
      id: Math.random(),
      x: dx, y: dy, z: rand(34, 58),
      yaw: Math.atan2(focus.y - dy, focus.x - dx),
      speed: targetVehicle ? rand(34, 42) : rand(26, 33),
      hp: 25,
      targetVehId: targetVehicle ? targetVehicle.id : null,
      targetArtillery: !!targetArtillery,
      defenseRolled: false
    });
    window.SFX.playAlert();
  }

  function updateEnemyDrones(dt) {
    let closestDist = 9999;

    for (let i = G.enemyDrones.length - 1; i >= 0; i--) {
      const ed = G.enemyDrones[i];
      let target = null;
      let isVehTarget = false;

      let isArtyTarget = false;
      if (ed.targetArtillery && G.artillery && G.artillery.alive) {
        target = G.artillery;
        isArtyTarget = true;
      } else if (ed.targetVehId) {
        target = G.vehicles.find(v => v.id === ed.targetVehId && v.alive);
        if (target) isVehTarget = true;
      }
      if (!target) {
        target = getActiveVehicle() || getActiveHumanUnit();
        isVehTarget = !!getActiveVehicle();
      }
      if (!target) { G.enemyDrones.splice(i, 1); continue; }

      const dx = target.x - ed.x;
      const dy = target.y - ed.y;
      const tz = isVehTarget ? 2.0 : 1.4;
      const dz = tz - ed.z;
      const d3 = Math.hypot(dx, dy, dz) || 1;
      const d2 = Math.hypot(dx, dy);
      if (d2 < closestDist) closestDist = d2;

      ed.yaw = Math.atan2(dy, dx);
      ed.x += (dx / d3) * ed.speed * dt;
      ed.y += (dy / d3) * ed.speed * dt;
      ed.z += (dz / d3) * ed.speed * dt;

      // ПВО-ОБОРОНА ШТУРМОВИКОВ НА ТЕХНИКЕ!
      if (isVehTarget && target.mountedTroopers.length > 0 && d2 < 95) {
        for (const tr of target.mountedTroopers) {
          tr.aimYaw = Math.atan2(ed.y - target.y, ed.x - target.x);
          tr.fireCd -= dt;
          if (tr.fireCd <= 0) {
            tr.fireCd = rand(0.18, 0.36);
            tr.muzzleFlash = 0.06;
            window.SFX.playEnemyShoot(0.05);
            // Видимая зелёная трассирующая очередь штурмовика в небо по дрону!
            const spd = 290;
            const bx = ed.x - target.x + rand(-2, 2);
            const by = ed.y - target.y + rand(-2, 2);
            const bz = ed.z - 2.3 + rand(-1.5, 1.5);
            const blen = Math.hypot(bx, by, bz) || 1;
            G.bullets.push({
              x: target.x + rand(-1, 1), y: target.y + rand(-1, 1), z: 2.3,
              vx: (bx / blen) * spd, vy: (by / blen) * spd, vz: (bz / blen) * spd,
              life: 0.32, isEnemy: false, isTrooperAA: true, dmg: 0
            });
          }
        }

        // Решающий расчёт сбития на подлёте (~24м) — чем больше штурмовиков, тем выше шанс!
        if (!ed.defenseRolled && d3 < 25) {
          ed.defenseRolled = true;
          const chance = calcAntiDroneChance(target.mountedTroopers.length);
          if (Math.random() < chance) {
            window.SFX.playExplosion(false);
            spawnParticles(ed.x, ed.y, ed.z, 18, 16, 0.6, 1.8, [1.0, 0.62, 0.12], 0.9);
            G.enemyDrones.splice(i, 1);
            G.points += 15;
            G.stats.enemyDronesShotDown++;
            showToast(`🛡 Штурмовики на броне СБИЛИ вражеский FPV-дрон! (+15 ★)`, 2.2);
            continue;
          }
        }
      }

      // ХАММАМ ВПИТЫВАЕТ УДАР ВРАЖЕСКИХ ДРОНОВ (НЕ ЛОМАЕТСЯ, 0 УРОНА!)
      if (isNearHammamExterior(ed.x, ed.y, 2.0) && ed.z < 9.5) {
        G.enemyDrones.splice(i, 1);
        window.SFX.playExplosion(false);
        spawnParticles(ed.x, ed.y, ed.z + 0.5, 16, 14, 0.5, 1.4, [0.25, 0.90, 0.95], 0.8);
        showToast("🛡 Хаммам полностью впитал удар вражеского дрона! (Сейф-зона)", 2.4);
        continue;
      }

      // ПОПАДАНИЕ ВРАЖЕСКОГО FPV-ДРОНА!
      if (d3 < (isArtyTarget ? 4.6 : (isVehTarget ? 4.4 : 2.6))) {
        G.enemyDrones.splice(i, 1);
        window.SFX.playExplosion(true);
        spawnParticles(ed.x, ed.y, ed.z + 1, 28, 22, 0.8, 2.8, [1.0, 0.4, 0.08], 1.2);
        G.screenShake = 0.7;

        if (isArtyTarget) {
          damageArtillery(85, "вражеский FPV-дрон");
        } else if (isVehTarget) {
          handleEnemyDroneHitVehicle(target);
        } else {
          // БЕТОННОЕ УКРЫТИЕ ПОЛНОСТЬЮ СПАСАЕТ ОТ ВРАЖЕСКИХ FPV-ДРОНОВ!
          if (getContainingShelter(target.x, target.y)) {
            showToast("🛡 БЕТОННОЕ УКРЫТИЕ СПАСЛО ТЕБЯ ОТ ВРАЖЕСКОГО FPV-ДРОНА! (0 урона)", 3.0);
          } else {
            const inTr = !!getContainingTrench(target.x, target.y);
            const rawD = (inTr ? 28 : 65) * G.cfg.enemyDmg;
            showToast(inTr ? "💥 Вражеский FPV взорвался у бруствера окопа!" : "💥 Прямой прилёт вражеского FPV-дрона!", 2.8);
            applyUnitDamage(target, rawD, "УНИЧТОЖЕН ВРАЖЕСКИМ FPV-ДРОНОМ!");
          }
        }
      }
    }

    // Звук и красный баннер приближающегося FPV-дрона!
    if (closestDist < 170) {
      const prox = clamp(1 - closestDist / 170, 0, 1);
      window.SFX.updateEnemyDroneHum(prox);
      el.enemyDroneAlert.textContent = `⚠ ВРАЖЕСКИЙ FPV-ДРОН НА ПОДЛЁТЕ! (${Math.round(closestDist)}м)`;
      el.enemyDroneAlert.classList.remove("hidden");
    } else {
      window.SFX.stopEnemyDroneHum();
      el.enemyDroneAlert.classList.add("hidden");
    }
  }

  function handleEnemyDroneHitVehicle(veh) {
    const isTank = veh.kind === "tank";
    const hasTroopers = veh.mountedTroopers.length > 0;
    // Шанс попадания прямо в КАБИНУ vs по КОРПУСУ/ДЕСАНТУ:
    const cabHitChance = hasTroopers
      ? (isTank ? 0.20 : 0.28)
      : (isTank ? 0.42 : 0.62);

    const hitCab = Math.random() < cabHitChance;

    if (hitCab && veh.driverId) {
      // ПОПАДАНИЕ ПРЯМО В КАБИНУ -> МИНУС ТЫ!
      const driver = getAllAliveFriendlies().find(u => u.id === veh.driverId);
      triggerStreamEvent("ПЯТЬСОТ БАЛЛОВ!! ПРЯМО В КАБИНУ ДРОНОМ ЗАЛЕТЕЛИ!! АХАХАХА!!", "💥 ВРАЖЕСКИЙ FPV ПОПАЛ В КАБИНУ!", 35000);
      if (driver) {
        if (G.activeVehicleId === veh.id) exitVehicle(true);
        else { driver.inVehicleId = null; veh.driverId = null; }
        handleFriendlyDeath(driver, "💥 ВРАЖЕСКИЙ FPV ПОПАЛ ПРЯМО В КАБИНУ! Сажай больше штурмовиков на ПВО-оборону!");
      }
      return;
    }

    // ПОПАДАНИЕ ПО БРОНЕ / КУЗОВУ -> МИНУС ВСЕ ШТУРМОВИКИ НА ТЕХНИКЕ!
    const deadCount = veh.mountedTroopers.length;
    if (deadCount > 0) {
      for (const tr of veh.mountedTroopers) {
        tr.alive = false;
        tr.hp = 0;
        tr.inVehicleId = null;
        addCorpse(veh.x + rand(-4.5, 4.5), veh.y + rand(-4.5, 4.5), rand(0, 6.28), true, false);
      }
      veh.mountedTroopers = [];
      showToast(`💥 ВРАЖЕСКИЙ FPV ПОПАЛ ПО БРОНЕ! МИНУС ВСЕ ШТУРМОВИКИ (−${deadCount})!`, 4.0);
      triggerStreamEvent(`АХАХАХА МИНУС ВЕСЬ ДЕСАНТ НА БРОНЕ (−${deadCount})!!`, `💥 FPV снёс всех штурмовиков с ${veh.name}!`, 22000);
    } else {
      showToast(`💥 ВРАЖЕСКИЙ FPV УДАРИЛ ПО ${veh.name}! (Сажай штурмовиков [V]!)`, 3.0);
    }

    veh.hp -= isTank ? 65 : 48;
    G.damageFlash = 0.55;
    if (veh.hp <= 0) {
      destroyVehicle(veh);
    }
    updateVehicleHUD();
    updateDockUI();
  }

  // ===================== КОНТЕКСТНЫЕ ДЕЙСТВИЯ (ПЛЕН / ЕДА / ТЕХНИКА) =====================
  function getAvailableContextAction() {
    if (!G || G.over) return null;
    if (G.controlMode === "vehicle") return null;
    if (G.controlMode !== "foot") return null;
    const u = getActiveHumanUnit();
    if (!u || !u.alive) return null;

    // 0a. Взять КРОССОВКИ ADIDAS в Хаммаме (×2 скорость + мужик рядом рассказывает описание!)
    if (G.hammam && !G.hammam.sneakersTaken && dist2D(u.x, u.y, G.hammam.sneakerX, G.hammam.sneakerY) < 6.5) {
      return { type: "sneakers", label: "👟 ВЗЯТЬ КРОССОВКИ ADIDAS (×2 СКОРОСТЬ) [E]", cls: "capture" };
    }

    // 0b. Зарядить АРТИЛЛЕРИЙСКУЮ ПУШКУ на базе!
    if (G.artillery && dist2D(u.x, u.y, G.artillery.x, G.artillery.y) < 12.5) {
      const art = G.artillery;
      if (!art.alive) {
        return { type: "artillery_dead", label: "💥 АРТИЛЛЕРИЯ УНИЧТОЖЕНА (купи ремонт в магазине [B] 50★)", cls: "" };
      }
      if (art.loading) {
        const pct = Math.min(99, Math.round((1 - art.loadTimer / art.loadDuration) * 100));
        return { type: "load_artillery", label: `💣 ЗАРЯЖАЕМ АРТИЛЛЕРИЮ... ${pct}%`, cls: "capture" };
      }
      if (art.shellsLoaded < art.maxShells) {
        return { type: "load_artillery", label: `💣 ЗАРЯДИТЬ АРТИЛЛЕРИЮ (${art.shellsLoaded}/${art.maxShells}) [E]`, cls: "capture" };
      }
      return { type: "open_arty_map", label: `🎯 АРТИЛЛЕРИЯ ЗАРЯЖЕНА (${art.shellsLoaded}/${art.maxShells}) — ОТКРЫТЬ КАРТУ [E]`, cls: "vehicle" };
    }

    // 1. Взять 3D Куб Меллстроя в плен лично!
    if (!G.mellstroy.captured) {
      if (dist2D(u.x, u.y, G.mellstroy.x, G.mellstroy.y) < 18) {
        return { type: "capture", label: "🔗 ВЗЯТЬ КУБ МЕЛЛСТРОЯ В ПЛЕН [E]", cls: "capture" };
      }
    }

    // 2. Еда на базе прямо в главном окопе (можно взять паёк в ЗАПАС или поесть!)
    if (G.baseFood && dist2D(u.x, u.y, G.baseFood.x, G.baseFood.y) < 10.5) {
      const bf = G.baseFood;
      if (bf.rations > 0) {
        const canPack = G.foodReserve < G.maxFoodReserve;
        return {
          type: "base_food",
          label: canPack
            ? `🥫 ВЗЯТЬ ПАЁК В ЗАПАС (ящик ${bf.rations}/${bf.maxRations} • запас ${G.foodReserve}/${G.maxFoodReserve}) [E]`
            : `🥫 ПОЕСТЬ В ОКОПЕ (запас полный ${G.foodReserve}/${G.maxFoodReserve}) [E]`,
          cls: ""
        };
      } else {
        return {
          type: "base_food",
          label: `🥫 ЕДА В ОКОПЕ: подвоз через ${Math.ceil(bf.resupplyTimer)}с`,
          cls: ""
        };
      }
    }

    // 2b. Спиздить еду из рюкзака логиста (+2 пайка в запас + 30 патр!)
    let nearFood = null, bestFD = 13;
    for (const fd of G.foodDrops) {
      const d = dist2D(u.x, u.y, fd.x, fd.y);
      if (d < bestFD) { bestFD = d; nearFood = fd; }
    }
    if (nearFood) {
      return { type: "food", drop: nearFood, label: "🎒 СПИЗДИТЬ ЕДУ (+2 пайка в запас, +30 патр) [E]", cls: "" };
    }

    // 2c. Починить ЛЮБОЙ повреждённый или обрушенный пролёт моста Р-280 за бабки [E]!
    if (G.bridge) {
      const needRepair = G.bridge.spans.filter(s => !s.alive || s.hp < s.maxHp);
      if (needRepair.length > 0) {
        let nearSpan = null, bestD = 9999;
        for (const sp of needRepair) {
          const d = dist2D(u.x, u.y, sp.cx, G.bridge.y);
          if (d < bestD) { bestD = d; nearSpan = sp; }
        }
        const nearRamp = dist2D(u.x, u.y, G.bridge.xStart, G.bridge.y) < 42 || dist2D(u.x, u.y, G.bridge.xEnd, G.bridge.y) < 42;
        if (nearSpan && (bestD < 44 || nearRamp)) {
          const pct = Math.round(((nearSpan.alive ? nearSpan.hp : 0) / nearSpan.maxHp) * 100);
          const rewardPreview = !nearSpan.alive
            ? 90
            : Math.max(25, Math.round(((nearSpan.maxHp - nearSpan.hp) / nearSpan.maxHp) * 70));
          if (G.bridgeRepair.active && G.bridgeRepair.spanId === nearSpan.id) {
            return {
              type: "repair_bridge",
              span: nearSpan,
              label: `🔧 ЧИНИМ ПРОЛЁТ #${nearSpan.id + 1}... ${pct}% (+${rewardPreview} ★)`,
              cls: "capture"
            };
          }
          const stTxt = nearSpan.alive ? `${pct}%` : "ОБРУШЕН";
          return {
            type: "repair_bridge",
            span: nearSpan,
            label: `🔧 ПОЧИНИТЬ МОСТ #${nearSpan.id + 1} (${stTxt}) • +${rewardPreview} ★ [E]`,
            cls: "capture"
          };
        }
      }
    }

    // 3. Сесть в ближайшую Машину или Танк
    let nearVeh = null, bestVD = 12;
    for (const v of G.vehicles) {
      if (!v.alive) continue;
      const d = dist2D(u.x, u.y, v.x, v.y);
      if (d < bestVD) { bestVD = d; nearVeh = v; }
    }
    if (nearVeh) {
      return { type: "vehicle", veh: nearVeh, label: `🔑 СЕСТЬ В ${nearVeh.name} [E]`, cls: "vehicle" };
    }

    return null;
  }

  function performContextAction() {
    if (G.controlMode === "vehicle") {
      exitVehicle();
      return;
    }
    const act = getAvailableContextAction();
    if (!act) return;
    const u = getActiveHumanUnit();

    if (act.type === "sneakers") {
      G.hammam.sneakersTaken = true;
      G.hammam.talkTimer = 12.0;
      G.hasSneakers = true;
      window.SFX.playKrosovki();
      el.krosSpeechBanner.textContent = "🧔 Мужик рядом: «О, да ты чё! Это же Adidas супер ультра мега степ бумбокс вилон ведрон одеколон 545 848 СРТ ФГ 880 яйцо электрофорез полтинник изи плюс драм бейс!!»";
      el.krosSpeechBanner.classList.remove("hidden");
      showToast("👟 КРОССОВКИ ПОЛУЧЕНЫ! Твоя скорость умножена на ×2!", 4.5);
    } else if (act.type === "load_artillery") {
      if (G.artillery && G.artillery.alive && !G.artillery.loading && G.artillery.shellsLoaded < G.artillery.maxShells) {
        G.artillery.loading = true;
        G.artillery.loadTimer = G.artillery.loadDuration;
        window.SFX.playReload();
        showToast("💣 Заряжаем 152мм снаряд в гаубицу...", 1.8);
      }
    } else if (act.type === "open_arty_map") {
      mapView.artyMode = true;
      openBigMap();
    } else if (act.type === "artillery_dead") {
      openShop();
    } else if (act.type === "capture") {
      markRealVillaFound("Личный захват Куба Меллстроя!");
      G.mellstroy.captured = true;
      G.mellstroy.carrierId = u.id;
      window.SFX.playCapture();
      addHeat(35);
      showToast("🔥 3D КУБ МЕЛЛСТРОЯ В ПЛЕНУ! Увези его в главный ОКОП (можно на машине/танке)!", 5.0);
      triggerStreamEvent("ПАЦАНЫ МЕНЯ ЛИЧНО ВЯЖУТ!! НАШЛИ НАСТОЯЩУЮ ВИЛЛУ!! АААА!!", "🚨 КУБ МЕЛЛСТРОЯ ВЗЯТ В ПЛЕН! ВЕЗИ В ОКОП!", 95000);
      for (const en of G.enemies) {
        if (dist2D(en.x, en.y, u.x, u.y) < 360) en.state = "hunt";
      }
    } else if (act.type === "base_food") {
      const bf = G.baseFood;
      if (!bf || bf.rations <= 0) {
        window.SFX.playAlert();
        showToast(`Сухпайки в окопе закончились — подвоз через ${Math.ceil(bf.resupplyTimer)}с!`, 2.4);
        return;
      }
      if (G.food < 45) {
        // Если сильно голодный — сразу перекусывает!
        bf.rations--;
        G.food = clamp(G.food + 45, 0, 100);
        u.hp = clamp(u.hp + 15, 0, u.maxHp);
        window.SFX.playLoot();
        showToast(`🥫 Быстро перекусил в окопе! +45% еды (ящик: ${bf.rations}/${bf.maxRations})`, 2.4);
      } else if (G.foodReserve < G.maxFoodReserve) {
        bf.rations--;
        G.foodReserve++;
        window.SFX.playLoot();
        showToast(`🎒 Взял паёк в запас! Запас с собой: ${G.foodReserve}/${G.maxFoodReserve} (съесть: [H] или кнопка «Паёк»)`, 2.8);
      } else if (G.food < 98 || u.hp < 98) {
        bf.rations--;
        G.food = clamp(G.food + 45, 0, 100);
        u.hp = clamp(u.hp + 15, 0, u.maxHp);
        window.SFX.playLoot();
        showToast(`🥫 Перекусил на базе! +45% еды, +15 HP`, 2.2);
      } else {
        showToast(`Запас еды полный (${G.foodReserve}/${G.maxFoodReserve}) и ты сыт!`, 2.0);
      }
    } else if (act.type === "food") {
      const idx = G.foodDrops.indexOf(act.drop);
      if (idx !== -1) G.foodDrops.splice(idx, 1);
      const added = Math.min(2, G.maxFoodReserve - G.foodReserve);
      G.foodReserve += added;
      if (added < 2) G.food = clamp(G.food + 40, 0, 100);
      u.reserve += act.drop.ammoAmount;
      G.stats.foodStolen++;
      window.SFX.playLoot();
      showToast(`🎒 Еда спизжена! +${added} пайка в запас (всего ${G.foodReserve}) и +30 патр!`, 2.8);
      triggerStreamEvent("ОНИ МОЮ ЕДУ У ЛОГИСТА СПИЗДИЛИ!!", "🍔 Еда Меллстроя похищена в запас!", 6000);
    } else if (act.type === "repair_bridge") {
      if (!G.bridgeRepair.active) {
        const sp = act.span;
        G.bridgeRepair = {
          active: true,
          spanId: sp.id,
          startHp: sp.alive ? sp.hp : 0,
          wasBroken: !sp.alive,
          soundCd: 0
        };
        G.bridge.repairingSpanId = sp.id;
        window.SFX.playRepair();
        showToast(`🔧 Ремонт пролёта #${sp.id + 1} моста Р-280 начат — держись рядом!`, 2.4);
      }
    } else if (act.type === "vehicle") {
      enterVehicle(act.veh);
    }
  }

  // ===================== ГЛАВНЫЙ ЦИКЛ ОБНОВЛЕНИЯ =====================
  function update(dt) {
    if (!G || G.over || G.paused) return;
    G.time += dt;

    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) el.alertToast.classList.add("hidden");
    }
    if (hitmarkerTimer > 0) {
      hitmarkerTimer -= dt;
      el.hitmarker.classList.toggle("hidden", hitmarkerTimer <= 0);
      el.hitmarker.classList.toggle("headshot", hitmarkerHead);
    }
    if (G.screenShake > 0) G.screenShake = Math.max(0, G.screenShake - dt * 1.4);
    if (G.damageFlash > 0) G.damageFlash = Math.max(0, G.damageFlash - dt * 2.4);

    // Плавный переход прицеливания ADS (только пешком)
    const targetAds = (G.controlMode === "foot" && input.ads) ? 1 : 0;
    adsLerp += (targetAds - adsLerp) * Math.min(1, dt * 14);

    // 1. Голод + подвоз сухпайков на склад в главном окопе базы
    G.food = Math.max(0, G.food - G.cfg.hungerRate * dt);
    if (G.baseFood && G.baseFood.rations < G.baseFood.maxRations) {
      G.baseFood.resupplyTimer -= dt;
      if (G.baseFood.resupplyTimer <= 0) {
        G.baseFood.rations++;
        G.baseFood.resupplyTimer = G.baseFood.resupplyInterval;
        const au = getActiveHumanUnit();
        if (au && dist2D(au.x, au.y, G.baseFood.x, G.baseFood.y) < 120) {
          showToast(`📦 На базу в окоп доставлен свежий сухпай (${G.baseFood.rations}/${G.baseFood.maxRations})`, 2.4);
        }
      }
    }
    if (G.food <= 0) {
      G.mainUnit.hp -= 3.2 * dt;
      if (G.mainUnit.hp <= 0) {
        endGame(false, "ТЫ УМЕР ОТ ГОЛОДА!", "Еда закончилась! Убивай логистов с большими 3D рюкзаками и забирай еду [E].");
        return;
      }
    }

    // 2. Спад палева
    const activeU = getActiveHumanUnit();
    const inTrench = G.controlMode === "foot" && !!getContainingTrench(activeU.x, activeU.y);
    G.heat = Math.max(0, G.heat - (inTrench ? 2.5 : 0.75) * dt);

    // 2b. Защита от рассинхрона управления после смерти штурмовика или уничтожения техники
    if (G.controlMode === "vehicle") {
      const av = getActiveVehicle();
      const drv = av && av.driverId
        ? (av.driverId === "main" ? G.mainUnit : G.troopers.find(t => t.id === av.driverId))
        : null;
      if (!av || !av.alive || !drv || !drv.alive) {
        exitVehicle(true);
        if (G.activeUnitId !== "main") {
          const cur = G.troopers.find(t => t.id === G.activeUnitId && t.alive);
          if (!cur) G.activeUnitId = "main";
        }
      }
    } else if ((G.controlMode === "drone_analog" || G.controlMode === "drone_fiber" || G.controlMode === "drone_drop") && !G.activeDrone) {
      G.controlMode = "foot";
      updateDockUI();
      updateMobileActionVisibility();
    } else if (G.controlMode === "missile" && !G.activeMissile) {
      G.controlMode = "foot";
      updateDockUI();
      updateMobileActionVisibility();
    }

    // 3. Управление по режиму
    if (G.controlMode === "foot") {
      updateFootControl(activeU, dt);
      window.SFX.stopEngineHum();
    window.SFX.stopShahedHum();
    } else if (G.controlMode === "vehicle") {
      updateVehicleControl(dt);
    } else if (G.controlMode === "drone_analog" || G.controlMode === "drone_fiber" || G.controlMode === "drone_drop") {
      updateDroneControl(dt);
    } else if (G.controlMode === "drone_nosignal") {
      G.droneNoSignal.timer -= dt;
      if (G.droneNoSignal.timer <= 0) {
        G.droneNoSignal.active = false;
        G.controlMode = "foot";
        updateDockUI();
        updateMobileActionVisibility();
        updateDroneHUD();
      }
    } else if (G.controlMode === "missile") {
      updateMissileControl(dt);
    }

    // 4. Обновление всех наших юнитов и перезарядки
    for (const u of getAllAliveFriendlies()) {
      if (u.fireCd > 0) u.fireCd -= dt;
      if (u.recoil > 0) u.recoil = Math.max(0, u.recoil - dt * 5.2);
      if (u.muzzleFlash > 0) u.muzzleFlash -= dt;
      if (u.reloadTimer > 0) {
        u.reloadTimer -= dt;
        if (u.reloadTimer <= 0) {
          const take = Math.min(30 - u.mag, u.reserve);
          u.mag += take;
          u.reserve -= take;
        }
      }
      if (!u.inVehicleId && (u.id !== G.activeUnitId || G.controlMode !== "foot")) {
        updateIdleFriendly(u, dt);
      }
    }

    // 5. Кулдауны техники
    for (const v of G.vehicles) {
      if (v.cannonCd > 0) v.cannonCd -= dt;
      if (v.cannonRecoil > 0) v.cannonRecoil = Math.max(0, v.cannonRecoil - dt * 3.5);
      if (v.muzzleFlash > 0) v.muzzleFlash -= dt;
      for (const tr of v.mountedTroopers) {
        if (tr.muzzleFlash > 0) tr.muzzleFlash -= dt;
      }
    }

    // 6. Пленный 3D Куб Меллстроя
    if (G.mellstroy.captured) {
      if (G.mellstroy.inVehicleId) {
        const veh = G.vehicles.find(v => v.id === G.mellstroy.inVehicleId && v.alive);
        if (veh) {
          G.mellstroy.x = veh.x; G.mellstroy.y = veh.y;
          if (dist2D(veh.x, veh.y, MAIN_TRENCH.x, MAIN_TRENCH.y) < 34) {
            window.SFX.playCapture();
            endGame(true, "ЛЕГЕНДАРНАЯ ПОБЕДА! КУБ МЕЛЛСТРОЯ ДОСТАВЛЕН В ОКОП!", "Ты нашёл настоящую виллу среди 4 одинаковых, взял 3D Куб Меллстроя в плен и довёз его до базы!");
            return;
          }
        } else {
          G.mellstroy.inVehicleId = null;
          G.mellstroy.captured = false;
        }
      } else {
        const carrier = getAllAliveFriendlies().find(u => u.id === G.mellstroy.carrierId);
        if (carrier && carrier.alive) {
          G.mellstroy.x = carrier.x - Math.cos(carrier.yaw) * 2.5;
          G.mellstroy.y = carrier.y - Math.sin(carrier.yaw) * 2.5;
          G.mellstroy.yaw = carrier.yaw;
          if (dist2D(carrier.x, carrier.y, MAIN_TRENCH.x, MAIN_TRENCH.y) < 30) {
            window.SFX.playCapture();
            endGame(true, "ЛЕГЕНДАРНАЯ ПОБЕДА! КУБ МЕЛЛСТРОЯ ДОСТАВЛЕН В ОКОП!", "Ты лично прорвался на настоящую виллу, взял 3D Куб Меллстроя в плен и довёл его до окопа!");
            return;
          }
        } else {
          G.mellstroy.captured = false;
          G.mellstroy.carrierId = null;
          showToast("Боец с пленным погиб! Меллстрой остался на точке — схвати снова!", 3.5);
        }
      }
    }

    // 7. Спавн ВРАЖЕСКИХ FPV-ДРОНОВ (в технике И ОСОБЕННО НА ТРАССЕ Р-280 их в ~2.4 раза больше!)
    const posNow = getActiveVehicle() || getActiveHumanUnit();
    const onR280 = posNow ? isOnHighwayR280(posNow.x, posNow.y) : false;
    el.r280Alert.classList.toggle("hidden", !onR280 || G.controlMode === "drone_nosignal");
    if (onR280 && G.bridge) {
      const brPct = getBridgeHealthPercent();
      el.r280Alert.textContent = brPct < 100
        ? `⚠ ТРАССА Р-280: МИНЫ + FPV • МОСТ ${brPct}% (ЧИНИ [E] ЗА БАБКИ!)`
        : "⚠ ТРАССА Р-280: МИНЫ И ПОВЫШЕННЫЙ РОЙ FPV • МОСТ 100%";
    }

    G.enemyDroneSpawnTimer -= dt * (onR280 ? 2.4 : 1.0);
    if (G.enemyDroneSpawnTimer <= 0) {
      const veh = getActiveVehicle();
      const maxFpv = onR280 ? 7 : 4;
      if (veh) {
        const nearAnyVilla = G.villas.some(v => dist2D(veh.x, veh.y, v.x, v.y) < 320);
        G.enemyDroneSpawnTimer = G.cfg.vehDroneCd * (nearAnyVilla ? 0.65 : 1.0) * (onR280 ? 0.55 : 1.0) * rand(0.8, 1.25);
        if (G.enemyDrones.length < maxFpv) spawnEnemyFPVDrone(veh);
      } else if (onR280 && G.controlMode === "foot") {
        G.enemyDroneSpawnTimer = rand(6.5, 10.5);
        if (G.enemyDrones.length < 5) spawnEnemyFPVDrone(null);
      } else {
        G.enemyDroneSpawnTimer = rand(18, 28);
        if (G.heat > 58 && G.enemyDrones.length < 2 && G.controlMode === "foot") {
          spawnEnemyFPVDrone(null);
        }
      }
    }
    updateEnemyDrones(dt);
    updateBridgeMissilesAndDebris(dt);
    updateMines();

    // 8. Баллистика пуль и снарядов танка
    updateBullets(dt);

    // 9. Враги + Вражеские танки и машины + Подкрепления + Логисты + Анимация трупов
    updateEnemies(dt);
    updateEnemyVehicles(dt);
    updateDebrisPhysics(dt);
    updateCivilians(dt);
    updateShaheds(dt);
    updateArtilleryAndBombs(dt);

    // Проверка нахождения в Хаммаме (сейф-зона — оружие забирается!)
    const curHu = getActiveHumanUnit();
    const nowInHm = G.controlMode === "foot" && curHu && curHu.alive && isInHammam(curHu.x, curHu.y);
    if (nowInHm && !G.inHammam) {
      input.fire = false; input.ads = false;
      el.btnMobAim.classList.remove("active");
      showToast("🧖 Ты зашёл в Хаммам! Фулл сейф-зона: оружие сдано, урон полностью впитывается.", 3.2);
    } else if (!nowInHm && G.inHammam) {
      showToast("🔫 Ты вышел из Хаммама — автомат возвращён!", 2.0);
    }
    G.inHammam = nowInHm;

    // Изредка в небе сами по себе пролетают Шахеды (можно сбить и заработать +100 ★!)
    G.ambientShahedTimer -= dt;
    if (G.ambientShahedTimer <= 0) {
      G.ambientShahedTimer = rand(38, 62);
      if (G.shaheds.length < 2) spawnAmbientShahed();
    }

    // Плавный прогресс починки любого повреждённого / обрушенного пролёта моста Р-280 с выплатой бабок!
    if (G.bridgeRepair && G.bridgeRepair.active && G.bridge) {
      const sp = G.bridge.spans.find(s => s.id === G.bridgeRepair.spanId);
      const u = getActiveHumanUnit();
      const nearOk = sp && u && (
        dist2D(u.x, u.y, sp.cx, G.bridge.y) < 48 ||
        dist2D(u.x, u.y, G.bridge.xStart, G.bridge.y) < 44 ||
        dist2D(u.x, u.y, G.bridge.xEnd, G.bridge.y) < 44
      );
      if (!sp || (sp.alive && sp.hp >= sp.maxHp) || !u || !u.alive || G.controlMode !== "foot" || !nearOk) {
        G.bridgeRepair.active = false;
        G.bridge.repairingSpanId = null;
      } else {
        // Восстанавливаем постепенно (+58 HP/сек): пролёт визуально переходит от руин -> к целому прямо на глазах!
        if (!sp.alive) {
          sp.alive = true;
          sp.hp = 12;
        }
        sp.hp = Math.min(sp.maxHp, sp.hp + 58 * dt);

        G.bridgeRepair.soundCd -= dt;
        if (G.bridgeRepair.soundCd <= 0) {
          G.bridgeRepair.soundCd = 0.45;
          window.SFX.playRepair();
          spawnParticles(sp.cx + rand(-5, 5), G.bridge.y + rand(-3, 3), G.bridge.deckY + 0.6, 5, 7, 0.14, 0.35, [1.0, 0.85, 0.25], 0.45);
        }

        if (sp.hp >= sp.maxHp) {
          sp.hp = sp.maxHp;
          sp.alive = true;
          const healed = Math.max(1, sp.maxHp - G.bridgeRepair.startHp);
          let cashReward = G.bridgeRepair.wasBroken
            ? 90
            : Math.max(25, Math.round((healed / sp.maxHp) * 70));

          // Проверка бонуса за 100% восстановление ВСЕГО моста Р-280!
          const allFull = G.bridge.spans.every(s => s.alive && s.hp >= s.maxHp);
          let fullBonus = 0;
          if (allFull && G.bridgeRepair.wasBroken) fullBonus = 60;
          else if (allFull && healed >= 80) fullBonus = 40;

          const totalCash = cashReward + fullBonus;
          G.points += totalCash;
          G.stats.bridgeRepairs++;
          G.stats.bridgeCashEarned += totalCash;
          G.bridgeRepair.active = false;
          G.bridge.repairingSpanId = null;

          window.SFX.playCapture();
          spawnParticles(sp.cx, G.bridge.y, G.bridge.deckY + 0.8, 20, 14, 0.4, 1.1, [0.95, 0.84, 0.20], 0.9);
          const brPct = getBridgeHealthPercent();
          if (fullBonus > 0) {
            showToast(`💰 МОСТ Р-280 ПОЛНОСТЬЮ ВОССТАНОВЛЕН (100%)! Бабки за ремонт: +${cashReward} ★ + бонус +${fullBonus} ★!`, 4.2);
            triggerStreamEvent("ОХРЕНЕТЬ ОН МОСТ Р-280 ПОЧИНИЛ И БАБКИ ЗА ЭТО ЛУТАЕТ!! ЧТО ПРОИСХОДИТ?!", `💰 Мост Р-280 восстановлен на 100% (+${totalCash} ★)!`, 11000);
          } else {
            showToast(`💰 Пролёт #${sp.id + 1} моста Р-280 ПОЧИНЕН! Получено бабок: +${totalCash} ★ (Мост: ${brPct}%)`, 3.4);
          }
        }
      }
    }

    G.enemyVehTimer -= dt;
    if (G.enemyVehTimer <= 0 && G.realVilla.sectors.some(s => s.alive)) {
      G.enemyVehTimer = G.cfg.enemyVehCd * rand(0.85, 1.25);
      const aliveEV = G.enemyVehicles.filter(ev => ev.alive).length;
      if (aliveEV < G.cfg.maxEnemyVeh) {
        const isTank = Math.random() < G.cfg.enemyTankChance;
        spawnEnemyVehicle(isTank ? "tank" : "car", G.villas[Math.floor(Math.random() * G.villas.length)]);
      }
    }
    for (const c of G.corpses) {
      if (c.fallProgress < 1) c.fallProgress = Math.min(1, c.fallProgress + dt * 3.2);
    }

    G.logisticianTimer -= dt;
    if (G.logisticianTimer <= 0) {
      G.logisticianTimer = rand(16, 25);
      if (G.enemies.filter(e => e.type === "logistician").length < 6) spawnLogistician();
    }

    G.reinforceTimer -= dt;
    if (G.reinforceTimer <= 0 && G.realVilla.sectors.some(s => s.alive)) {
      G.reinforceTimer = Math.max(9, 22 - G.heat * 0.10);
      if (G.enemies.filter(e => e.type === "soldier").length < G.cfg.maxGuards) {
        const vPick = G.villas[Math.floor(Math.random() * G.villas.length)];
        spawnSoldier(G.heat > 55 ? "patrol" : "villa", vPick);
      }
    }

    // 10. Частицы
    for (let i = G.particles.length - 1; i >= 0; i--) {
      const p = G.particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.z = Math.max(0.15, p.z + p.vz * dt);
      p.vz -= 22 * dt;
      p.rot += dt * 4;
      p.life -= dt;
      if (p.life <= 0) G.particles.splice(i, 1);
    }

    // 10b. Обнаружение реальной базы Меллстроя (когда заметили 3D Куб Меллстроя с дрона, пешком или с техники!)
    if (!G.realVillaFound && G.controlMode !== "missile") {
      const cam = getCamera();
      const dm = dist2D(cam.x, cam.y, G.mellstroy.x, G.mellstroy.y);
      const isDrone = G.controlMode === "drone_analog" || G.controlMode === "drone_fiber" || G.controlMode === "drone_drop";
      if (dm < (isDrone ? 135 : 95)) {
        markRealVillaFound("Замечен 3D Куб Меллстроя!");
      } else if (isDrone && dm < 195) {
        const angToM = Math.atan2(G.mellstroy.y - cam.y, G.mellstroy.x - cam.x);
        if (Math.abs(normAngle(angToM - cam.yaw)) < 0.55) {
          markRealVillaFound("Разведка дроном подтвердила Куб Меллстроя!");
        }
      }
    }

    // 11. Чат стрима
    G.streamAmbientTimer -= dt;
    if (G.streamAmbientTimer <= 0) {
      G.streamAmbientTimer = rand(3.5, 6.2);
      const uName = CHAT_USERS[Math.floor(Math.random() * CHAT_USERS.length)];
      addStreamChat(uName, AMBIENT_CHAT[Math.floor(Math.random() * AMBIENT_CHAT.length)]);
      G.streamViewers += Math.floor(rand(-1200, 1900));
      el.streamViewers.textContent = `👁 ${(Math.max(40000, G.streamViewers) / 1000).toFixed(1)}K`;
    }

    updateHUD();
  }

  function updateFootControl(u, dt) {
    let fwd = 0, str = 0;
    if (keys["KeyW"] || keys["ArrowUp"]) fwd += 1;
    if (keys["KeyS"] || keys["ArrowDown"]) fwd -= 1;
    if (keys["KeyD"] || keys["ArrowRight"]) str += 1;
    if (keys["KeyA"] || keys["ArrowLeft"]) str -= 1;
    if (Math.abs(input.joyX) > 0.08 || Math.abs(input.joyY) > 0.08) {
      str += input.joyX; fwd += -input.joyY;
    }

    const len = Math.hypot(fwd, str);
    if (len > 1) { fwd /= len; str /= len; }

    const carrying = G.mellstroy.captured && G.mellstroy.carrierId === u.id;
    const starvingMult = G.food < 15 ? 0.72 : 1.0;
    const isSprinting = (keys["ShiftLeft"] || keys["ShiftRight"] || input.sprint) && !carrying && !input.ads;
    const adsSlow = input.ads ? 0.62 : 1.0;
    const sneakerMult = G.hasSneakers ? 2.0 : 1.0;
    const speed = (carrying ? ESCORT_SPEED : (isSprinting ? SPRINT_SPEED : WALK_SPEED)) * starvingMult * adsSlow * sneakerMult;

    const vx = (Math.cos(u.yaw) * fwd - Math.sin(u.yaw) * str) * speed;
    const vy = (Math.sin(u.yaw) * fwd + Math.cos(u.yaw) * str) * speed;

    const waterSlow = isInRiverWater(u.x, u.y) ? 0.48 : 1.0;
    u.x = clamp(u.x + vx * waterSlow * dt, 20, WORLD_SIZE - 20);
    u.y = clamp(u.y + vy * waterSlow * dt, 20, WORLD_SIZE - 20);
    const targetZ = getGroundHeight(u.x, u.y) + 1.72;
    u.z += (targetZ - u.z) * Math.min(1, dt * 14);

    if (len > 0.1) u.bobPhase += dt * (isSprinting ? 12.5 : 8.5);
    revealFog(u.x, u.y, 96);

    if (input.fire || keys["Space"]) fireRifle(u);
  }

  function updateVehicleControl(dt) {
    const veh = getActiveVehicle();
    if (!veh) { exitVehicle(true); return; }

    let thr = 0, steer = 0;
    if (keys["KeyW"] || keys["ArrowUp"]) thr += 1;
    if (keys["KeyS"] || keys["ArrowDown"]) thr -= 1;
    if (keys["KeyD"] || keys["ArrowRight"]) steer += 1;
    if (keys["KeyA"] || keys["ArrowLeft"]) steer -= 1;
    if (Math.abs(input.joyX) > 0.08 || Math.abs(input.joyY) > 0.08) {
      steer += input.joyX; thr += -input.joyY;
    }

    const accel = veh.kind === "tank" ? 16 : 26;
    if (Math.abs(thr) > 0.05) {
      veh.speed = clamp(veh.speed + thr * accel * dt, -veh.maxSpeed * 0.45, veh.maxSpeed);
    } else {
      veh.speed *= Math.pow(0.08, dt);
      if (Math.abs(veh.speed) < 0.2) veh.speed = 0;
    }

    const turnRate = veh.kind === "tank" ? 1.35 : (1.85 * (0.25 + 0.75 * Math.min(1, Math.abs(veh.speed) / 8)));
    const revSign = veh.speed >= -0.2 ? 1 : -1;
    veh.yaw = normAngle(veh.yaw + steer * turnRate * revSign * dt);
    if (veh.kind === "car") veh.turretYaw = veh.yaw; // на машине обзор независимый, стрельба по направлению взгляда

    let dmgSlow = 1.0;
    if (G.bridge && Math.abs(veh.y - G.bridge.y) < G.bridge.width * 0.55) {
      for (const sp of G.bridge.spans) {
        if (sp.alive && veh.x >= sp.x0 && veh.x <= sp.x1 && sp.hp < sp.maxHp * 0.5) {
          dmgSlow = sp.hp < sp.maxHp * 0.25 ? 0.52 : 0.74;
          break;
        }
      }
    }
    const nvx = clamp(veh.x + Math.cos(veh.yaw) * veh.speed * dmgSlow * dt, 24, WORLD_SIZE - 24);
    const nvy = clamp(veh.y + Math.sin(veh.yaw) * veh.speed * dmgSlow * dt, 24, WORLD_SIZE - 24);
    if (isInRiverWater(nvx, nvy)) {
      veh.speed *= -0.25;
      if (Math.random() < 0.08) showToast("🌊 Глубокая река! Езжай по мосту Р-280 (почини [E] если разбит) или через брод на севере/юге!", 2.6);
    } else {
      veh.x = nvx; veh.y = nvy;
    }
    veh.wheelRot += veh.speed * dt * 1.4;

    const u = getActiveHumanUnit();
    if (u) { u.x = veh.x; u.y = veh.y; }

    revealFog(veh.x, veh.y, 125);
    addHeat(Math.abs(veh.speed) * 0.05 * G.cfg.heatMult * dt);
    window.SFX.updateEngineHum(true, Math.abs(veh.speed) / veh.maxSpeed, veh.kind === "tank");

    // Можно давить врагов на полном ходу!
    if (Math.abs(veh.speed) > 9) {
      for (let i = G.enemies.length - 1; i >= 0; i--) {
        const en = G.enemies[i];
        if (dist2D(veh.x, veh.y, en.x, en.y) < 3.4) {
          killEnemy(i, false);
        }
      }
    }

    if (input.fire || keys["Space"]) fireVehicleWeapon(veh);
    updateVehicleHUD();
  }

  function updateDroneControl(dt) {
    const d = G.activeDrone;
    if (!d) return;

    let fwd = 0, str = 0, vert = 0;
    if (keys["KeyW"] || keys["ArrowUp"]) fwd += 1;
    if (keys["KeyS"] || keys["ArrowDown"]) fwd -= 1;
    if (keys["KeyD"] || keys["ArrowRight"]) str += 1;
    if (keys["KeyA"] || keys["ArrowLeft"]) str -= 1;
    if (keys["KeyE"] || input.altUp) vert += 1;
    if (keys["KeyQ"] || input.altDown) vert -= 1;
    if (Math.abs(input.joyX) > 0.08 || Math.abs(input.joyY) > 0.08) {
      str += input.joyX; fwd += -input.joyY;
    }

    const prevX = d.x, prevY = d.y;
    let tvx = 0, tvy = 0, tvz = 0;
    let lockActive = false;

    // ===== АВТОНАВОДКА (2× тап по цели / [T]): дрон ускоряется ×1.65 и летит прямо в цель! =====
    if (d.lockTarget) {
      const lp = getLockTargetWorldPos(d.lockTarget);
      if (!lp) {
        d.lockTarget = null;
        updateDroneHUD();
      } else {
        lockActive = true;
        const dx = lp.x - d.x;
        const dy = lp.y - d.y;
        const desiredZ = d.isDrop ? Math.max(lp.z + 18, d.z) : lp.z;
        const dz = desiredZ - d.z;
        const d3 = Math.hypot(dx, dy, dz) || 1;
        const d2 = Math.hypot(dx, dy) || 1;

        const targetYaw = Math.atan2(dy, dx);
        const targetPitch = clamp(Math.atan2(dz, d2), -1.35, 0.55);
        d.yaw = normAngle(d.yaw + clamp(normAngle(targetYaw - d.yaw), -9.5 * dt, 9.5 * dt));
        d.pitch += (targetPitch - d.pitch) * Math.min(1, dt * 9.5);

        const lockSpd = d.speed * 1.65;
        tvx = (dx / d3) * lockSpd;
        tvy = (dy / d3) * lockSpd;
        tvz = (dz / d3) * lockSpd;

        // В режиме автонаводки дрон держит жёсткий курс прямо в цель
        d.vx = tvx; d.vy = tvy; d.vz = tvz;

        if (!d.isDrop && d3 <= lp.hitR) {
          detonateDrone(`ПРЯМОЕ ПОПАДАНИЕ: ${d.lockTarget.label}`);
          return;
        }
      }
    }

    if (!lockActive) {
      const boost = (keys["ShiftLeft"] || keys["ShiftRight"] || input.sprint) ? 1.38 : 1.0;
      const spd = d.speed * boost;
      tvx = (Math.cos(d.yaw) * Math.cos(d.pitch) * fwd - Math.sin(d.yaw) * str) * spd;
      tvy = (Math.sin(d.yaw) * Math.cos(d.pitch) * fwd + Math.cos(d.yaw) * str) * spd;
      tvz = (Math.sin(d.pitch) * fwd * spd * 0.72) + vert * 34;

      if (G.droneDriftMode) {
        // РЕЖИМ «ЗАНОС»: реалистичная инерция и боковой снос на поворотах!
        const hasInput = Math.abs(fwd) > 0.05 || Math.abs(str) > 0.05;
        const grip = hasInput ? 1.75 : 1.10;
        const lerpF = Math.min(1, dt * grip);
        d.vx += (tvx - d.vx) * lerpF;
        d.vy += (tvy - d.vy) * lerpF;
        d.vz += (tvz - d.vz) * Math.min(1, dt * 3.8);
      } else {
        // РЕЖИМ «БЕЗ ЗАНОСА» (по умолчанию): чёткий моментальный отклик без сноса!
        d.vx = tvx;
        d.vy = tvy;
        d.vz = tvz;
      }
    }

    d.x = clamp(d.x + d.vx * dt, 15, WORLD_SIZE - 15);
    d.y = clamp(d.y + d.vy * dt, 15, WORLD_SIZE - 15);
    d.z = clamp(d.z + d.vz * dt, getGroundHeight(d.x, d.y) + 0.35, 160);

    const moved = dist2D(prevX, prevY, d.x, d.y);
    d.cableUsed += moved;
    d.battery = Math.max(0, d.battery - (lockActive ? 2.4 : 1.8) * dt);
    window.SFX.updateDroneHum(clamp(Math.hypot(d.vx, d.vy) / (d.speed * 1.4), 0, 1), false);
    revealFog(d.x, d.y, 145);

    if (d.isFiber) {
      d.ewNoise = 0;
      if (d.cableUsed > d.maxCable) { detonateDrone("ОБРЫВ ОПТОВОЛОКНА"); return; }
    } else {
      const distOp = dist2D(d.x, d.y, d.originX, d.originY);
      const relayBonus = d.fromTrench ? 0.60 : 1.0;
      let noise = 0.05;
      if (distOp > 620) noise += ((distOp - 620) / 1100) * 0.36 * relayBonus;
      if (d.z < 12 && distOp > 350) noise += 0.14;
      for (const v of G.villas) {
        const ew = v.sectors.find(s => s.isEW && s.alive);
        if (ew) {
          const dv = dist2D(d.x, d.y, ew.x, ew.y);
          if (dv < 320) noise += (1 - dv / 320) * (v.isReal ? 0.68 : 0.42) * G.cfg.ewMult;
        }
      }
      noise += (G.heat / 100) * 0.22 * G.cfg.ewMult;
      d.ewNoise = clamp(noise, 0, 0.98);
      if (d.ewNoise > 0.88) {
        d.signalLostTimer += dt;
        if (d.signalLostTimer > 2.2) {
          showToast("📡 АНАЛОГОВЫЙ ДРОН ЗАГЛУШЕН РЭБ! Используй оптоволокно (15 ★)!", 3.0);
          detonateDrone("ПОДАВЛЕН РЭБ");
          return;
        }
      } else {
        d.signalLostTimer = Math.max(0, d.signalLostTimer - dt);
      }
    }

    // Враги ищут укрытие и палят по дрону
    for (const en of G.enemies) {
      const de = dist2D(en.x, en.y, d.x, d.y);
      if (de < 150) {
        en.spottedTimer = 10;
        if (en.type === "soldier") {
          if (de < 110 && en.state !== "cover") en.state = "cover";
          const shootChance = (0.07 + (G.heat / 100) * 0.42 + G.recentDroneLaunches.length * 0.08) * dt * G.cfg.patrolAggro;
          if (de < 90 && d.z < 46 && Math.random() < shootChance) {
            window.SFX.playEnemyShoot();
            if (Math.random() < 0.34) {
              showToast("💥 Вояка с синей изолентой сбил твой дрон!", 2.5);
              detonateDrone("СБИТ ОГНЁМ ОХРАНЫ");
              return;
            }
          }
        }
      }
    }

    // Прямое столкновение дрона с вражеским танком/машиной
    for (const ev of G.enemyVehicles) {
      if (!ev.alive) continue;
      if (dist2D(d.x, d.y, ev.x, ev.y) < 4.2 && d.z < 3.6) {
        detonateDrone(`ПРЯМОЕ ПОПАДАНИЕ: ${ev.name}`);
        return;
      }
    }

    if (d.dropCd > 0) d.dropCd -= dt;
    if (d.isDrop) {
      // ДРОН СО СБРОСОМ: нажимаешь ОГОНЬ/Пробел -> сбрасывает 3D бомбу вниз!
      if ((input.fire || keys["Space"]) && d.dropCd <= 0) {
        input.fire = false;
        if (d.bombs > 0) {
          d.bombs--;
          d.dropCd = 0.65;
          window.SFX.playBombDrop();
          G.droppedBombs.push({
            x: d.x, y: d.y, z: Math.max(1.5, d.z - 0.8),
            vx: d.vx * 0.22, vy: d.vy * 0.22, vz: -4.0
          });
          showToast(d.bombs > 0 ? `💣 СБРОС! Осталось бомб: ${d.bombs}/${d.maxBombs}` : "💣 Последняя бомба сброшена! Нажми «↩ ВЕРНУТЬ» или продолжай разведку", 2.0);
        } else {
          showToast("Бомбы кончились (0/3) — нажми «↩ ВЕРНУТЬ»!", 1.8);
        }
      }
      // На автонаводке дрон со сбросом подлетает ровно НАД целью и сбрасывает бомбу!
      if (d.lockTarget && d.bombs > 0 && d.dropCd <= 0) {
        const lp = getLockTargetWorldPos(d.lockTarget);
        if (lp && dist2D(d.x, d.y, lp.x, lp.y) < 6.0) {
          d.bombs--;
          d.dropCd = 0.85;
          d.lockTarget = null;
          window.SFX.playBombDrop();
          G.droppedBombs.push({ x: d.x, y: d.y, z: Math.max(1.5, d.z - 0.8), vx: 0, vy: 0, vz: -6.0 });
          showToast(`💣 АВТО-СБРОС ПО ЦЕЛИ! Осталось бомб: ${d.bombs}/${d.maxBombs}`, 2.2);
          updateDroneHUD();
        }
      }
      if (d.z <= getGroundHeight(d.x, d.y) + 1.05 || d.battery <= 0) {
        detonateDrone(d.battery <= 0 ? "РАЗРЯД БАТАРЕИ" : "СТОЛКНОВЕНИЕ С ЗЕМЛЁЙ");
      }
    } else {
      if (input.fire || keys["Space"] || d.z <= getGroundHeight(d.x, d.y) + 1.05 || d.battery <= 0) {
        input.fire = false;
        detonateDrone(d.battery <= 0 ? "РАЗРЯД БАТАРЕИ" : "ПОПАДАНИЕ / ПОДРЫВ");
      }
    }
  }

  function updateMissileControl(dt) {
    const m = G.activeMissile;
    if (!m) return;
    let fwd = 0, str = 0;
    if (keys["KeyW"] || keys["ArrowUp"]) fwd += 1;
    if (keys["KeyS"] || keys["ArrowDown"]) fwd -= 1;
    if (keys["KeyD"] || keys["ArrowRight"]) str += 1;
    if (keys["KeyA"] || keys["ArrowLeft"]) str -= 1;
    if (Math.abs(input.joyX) > 0.08 || Math.abs(input.joyY) > 0.08) {
      str += input.joyX; fwd += -input.joyY;
    }

    const diveFast = (input.fire || keys["Space"] || keys["ShiftLeft"]);
    const boost = diveFast ? 5.2 : 1.0;
    m.x = clamp(m.x + (Math.cos(m.yaw) * fwd - Math.sin(m.yaw) * str) * m.steerSpeed * dt, 30, WORLD_SIZE - 30);
    m.y = clamp(m.y + (Math.sin(m.yaw) * fwd + Math.cos(m.yaw) * str) * m.steerSpeed * dt, 30, WORLD_SIZE - 30);
    m.z -= m.descentSpeed * boost * dt;
    revealFog(m.x, m.y, 210);
    window.SFX.updateDroneHum(1 - clamp(m.z / 860, 0, 1), true);
    if (m.z <= 2.5) impactBallisticMissile();
  }

  function updateBullets(dt) {
    for (let i = G.bullets.length - 1; i >= 0; i--) {
      const b = G.bullets[i];
      const px = b.x, py = b.y, pz = b.z;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.vz -= (b.isTankShell ? 9.5 : 3.5) * dt;
      b.life -= dt;

      const bGround = getGroundHeight(b.x, b.y);
      if (b.life <= 0 || b.z <= bGround + 0.08) {
        if (b.isTankShell) {
          window.SFX.playExplosion(true);
          if (b.isEnemy) {
            // Взрыв снаряда ВРАЖЕСКОГО ТАНКА Меллстроя!
            spawnParticles(b.x, b.y, Math.max(0.5, bGround + 0.8), 26, 22, 0.9, 3.0, [1.0, 0.45, 0.08], 1.2);
            for (const f of getAllAliveFriendlies()) {
              const df = dist2D(b.x, b.y, f.x, f.y);
              if (df < 18) {
                if (f.inVehicleId) {
                  const pv = G.vehicles.find(vh => vh.id === f.inVehicleId && vh.alive);
                  if (pv) {
                    pv.hp -= (b.dmg || 60) * (1 - df / 22);
                    G.damageFlash = 0.6; G.screenShake = 0.45;
                    if (pv.hp <= 0) destroyVehicle(pv);
                  }
                } else {
                  if (!getContainingShelter(f.x, f.y)) {
                    const inDeep = isDeepInTrench(f.x, f.y);
                    const dmg = (b.dmg || 60) * (1 - df / 20) * (inDeep ? 0.32 : 1.0);
                    applyUnitDamage(f, dmg, "💥 НАКРЫТ СНАРЯДОМ ВРАЖЕСКОГО ТАНКА МЕЛЛСТРОЯ!");
                  }
                }
              }
            }
          } else {
            spawnExplosion(b.x, b.y, 1.5, 22, 180, false);
          }
        } else if (b.z <= bGround + 0.12) {
          spawnParticles(b.x, b.y, bGround + 0.2, 3, 5, 0.12, 0.28, [0.55, 0.48, 0.35], 0.3);
        }
        G.bullets.splice(i, 1);
        continue;
      }

      if (b.isTrooperAA) continue;

      if (!b.isEnemy) {
        let hitSomething = false;
        const segDx = b.x - px, segDy = b.y - py, segDz = b.z - pz;
        const segLen2_3D = segDx * segDx + segDy * segDy + segDz * segDz + 0.0001;
        const segLen2_2D = segDx * segDx + segDy * segDy + 0.0001;

        // 0. Проверка попадания по ШАХЕДУ в небе (по всему отрезку полёта пули!)
        if (G.shaheds && G.shaheds.length > 0) {
          for (let sIdx = G.shaheds.length - 1; sIdx >= 0; sIdx--) {
            const sh = G.shaheds[sIdx];
            const t = clamp(((sh.x - px) * segDx + (sh.y - py) * segDy + (sh.z - pz) * segDz) / segLen2_3D, 0, 1);
            const cx = px + segDx * t, cy = py + segDy * t, cz = pz + segDz * t;
            if (Math.hypot(cx - sh.x, cy - sh.y, cz - sh.z) < 4.2) {
              sh.hp -= b.isTankShell ? 200 : 38;
              hitmarkerTimer = 0.18; hitmarkerHead = true;
              window.SFX.playHit(true);
              spawnParticles(sh.x, sh.y, sh.z, 10, 12, 0.4, 1.2, [1.0, 0.65, 0.15], 0.6);
              if (sh.hp <= 0) {
                window.SFX.playExplosion(true);
                spawnParticles(sh.x, sh.y, sh.z, 26, 22, 0.8, 2.6, [1.0, 0.48, 0.08], 1.1);
                const ptsSh = sh.isAmbient ? 100 : 80;
                G.shaheds.splice(sIdx, 1);
                G.points += ptsSh;
                G.stats.shahedsShotDown++;
                showToast(`💥 ТЫ СБИЛ ШАХЕД В НЕБЕ! (+${ptsSh} ★)`, 3.2);
              }
              G.bullets.splice(i, 1);
              hitSomething = true;
              break;
            }
          }
        }
        if (hitSomething) continue;

        // 0b. Попадание по гражданским (по отрезку полёта пули)
        if (G.civilians && !b.isTankShell) {
          for (const civ of G.civilians) {
            if (!civ.alive) continue;
            const t = clamp(((civ.x - px) * segDx + (civ.y - py) * segDy) / segLen2_2D, 0, 1);
            const cx = px + segDx * t, cy = py + segDy * t, cz = pz + segDz * t;
            if (Math.hypot(civ.x - cx, civ.y - cy) < 0.72 && cz >= civ.z && cz <= civ.z + 1.85) {
              civ.hp -= b.dmg;
              civ.panic = true; civ.panicTimer = 18;
              if (civ.hp <= 0) killCivilian(civ, true, "пуля");
              G.bullets.splice(i, 1);
              hitSomething = true;
              break;
            }
          }
        }
        if (hitSomething) continue;

        // 1. Проверка попадания по вражеским FPV-дронам в небе!
        for (let dIdx = G.enemyDrones.length - 1; dIdx >= 0; dIdx--) {
          const ed = G.enemyDrones[dIdx];
          if (Math.hypot(b.x - ed.x, b.y - ed.y, b.z - ed.z) < 2.2) {
            window.SFX.playExplosion(false);
            spawnParticles(ed.x, ed.y, ed.z, 15, 14, 0.5, 1.5, [1.0, 0.65, 0.15], 0.8);
            G.enemyDrones.splice(dIdx, 1);
            G.points += 20;
            G.stats.enemyDronesShotDown++;
            hitmarkerTimer = 0.2; hitmarkerHead = true;
            window.SFX.playHit(true);
            showToast("🎯 Ты лично СБИЛ вражеский FPV-дрон в воздухе! (+20 ★)", 2.2);
            hitSomething = true;
            break;
          }
        }
        if (hitSomething) { G.bullets.splice(i, 1); continue; }

        // 2. Проверка попадания по воякам и логистам (ТЕЛО + ГОЛОВА = ХЭДШОТ!)
        for (let eIdx = G.enemies.length - 1; eIdx >= 0; eIdx--) {
          const en = G.enemies[eIdx];
          // Быстрая проверка расстояния до отрезка (px,py) -> (b.x,b.y)
          const dx = b.x - px, dy = b.y - py;
          const len2 = dx * dx + dy * dy + 0.0001;
          const t = clamp(((en.x - px) * dx + (en.y - py) * dy) / len2, 0, 1);
          const cx = px + dx * t, cy = py + dy * t, cz = pz + (b.z - pz) * t;
          const distXY = Math.hypot(en.x - cx, en.y - cy);
          const eGy = getGroundHeight(en.x, en.y);
          const headMin = eGy + (en.crouched ? 0.92 : 1.42);
          const headMax = eGy + (en.crouched ? 1.40 : 2.02);

          if (distXY < 0.74 && cz >= eGy && cz <= headMax) {
            if (b.isTankShell) {
              window.SFX.playExplosion(true);
              spawnExplosion(cx, cy, cz, 22, 190, false);
            } else {
              const isHead = cz >= headMin && distXY < 0.55;
              const dmg = isHead ? 80 : b.dmg;
              en.hp -= dmg;
              en.spottedTimer = 8;
              hitmarkerTimer = 0.18;
              hitmarkerHead = isHead;
              window.SFX.playHit(isHead);
              spawnParticles(cx, cy, cz, isHead ? 8 : 5, 7, 0.10, 0.25, [0.75, 0.05, 0.05], 0.45);
              if (en.hp <= 0) killEnemy(eIdx, isHead);
              else en.state = "cover";
            }
            hitSomething = true;
            break;
          }
        }
        if (hitSomething) { G.bullets.splice(i, 1); continue; }

        // 2a. Попадание по мине на трассе Р-280 (разминирование выстрелом за +5 ★!)
        if (G.mines) {
          for (const mn of G.mines) {
            if (!mn.alive) continue;
            if (dist2D(b.x, b.y, mn.x, mn.y) < 1.35 && Math.abs(b.z - getGroundHeight(mn.x, mn.y)) < 1.2) {
              detonateMine(mn, true);
              G.bullets.splice(i, 1);
              hitSomething = true;
              break;
            }
          }
        }
        if (hitSomething) continue;

        // 2b. Попадание по вылезшему СВЕРХУ вояке И по вражеским машинам/танкам Меллстроя!
        for (const ev of G.enemyVehicles) {
          if (!ev.alive) continue;
          if (ev.topGunnerAlive && ev.topGunnerPop > 0.35 && !b.isTankShell) {
            const gp = getEnemyTopGunnerPos(ev);
            if (dist2D(b.x, b.y, gp.x, gp.y) < 0.85 && b.z >= gp.z - 0.8 && b.z <= gp.z + 0.95) {
              const isHead = b.z >= gp.z + 0.28;
              ev.topGunnerHp -= isHead ? 80 : b.dmg;
              hitmarkerTimer = 0.18; hitmarkerHead = isHead;
              window.SFX.playHit(isHead);
              spawnParticles(b.x, b.y, b.z, 7, 7, 0.12, 0.25, [0.80, 0.06, 0.06], 0.45);
              if (ev.topGunnerHp <= 0) {
                ev.topGunnerAlive = false;
                ev.topGunnerActive = false;
                ev.topGunnerPop = 0;
                G.points += 30; G.stats.kills++;
                if (isHead) G.stats.headshots++;
                window.SFX.playKill();
                addCorpse(ev.x + rand(-2.5, 2.5), ev.y + rand(-2.5, 2.5), rand(0, 6.28), false, false);
                showToast(isHead ? "🎯 ХЭДШОТ! Вояка снят с крыши машины (+30 ★)" : "💥 Вояка сверху машины ликвидирован (+30 ★)", 2.2);
              }
              G.bullets.splice(i, 1);
              hitSomething = true;
              break;
            }
          }
          const evGy = Math.max(0, getGroundHeight(ev.x, ev.y));
          const hitR = ev.kind === "tank" ? 3.8 : 3.0;
          if (dist2D(b.x, b.y, ev.x, ev.y) < hitR && b.z >= evGy && b.z <= evGy + 3.2) {
            if (b.isTankShell) {
              window.SFX.playExplosion(true);
              spawnExplosion(b.x, b.y, b.z, 22, 195, false);
            } else {
              const vDmg = ev.kind === "tank" ? 3.5 : 14; // Машина пробивается автоматом, танк — броня!
              damageEnemyVehicle(ev, vDmg);
              hitmarkerTimer = 0.14; hitmarkerHead = false;
              window.SFX.playHit(false);
              spawnParticles(b.x, b.y, b.z, 5, 8, 0.10, 0.22, [1.0, 0.85, 0.30], 0.35);
            }
            G.bullets.splice(i, 1);
            hitSomething = true;
            break;
          }
        }
        if (hitSomething) continue;

        // 3. Попадание танкового снаряда по зданию виллы!
        if (b.isTankShell) {
          for (const v of G.villas) {
            for (const s of v.sectors) {
              if (!s.alive) continue;
              if (Math.abs(b.x - s.x) < s.w * 0.52 && Math.abs(b.y - s.y) < s.d * 0.52 && b.z < s.h + 1) {
                window.SFX.playExplosion(true);
                spawnExplosion(b.x, b.y, b.z, 24, 180, false);
                s.hp -= 120;
                if (s.hp <= 0) destroyVillaSector(v, s);
                else showToast(`💥 Танковый снаряд пробил «${s.name}»!`, 1.8);
                G.bullets.splice(i, 1);
                hitSomething = true;
                break;
              }
            }
            if (hitSomething) break;
          }
        }
      }
    }
  }

  function updateIdleFriendly(u, dt) {
    if (u.fireCd > 0 || u.reloadTimer > 0) return;
    let target = null, bestD = 115;
    for (const en of G.enemies) {
      const d = dist2D(u.x, u.y, en.x, en.y);
      if (d < bestD) { bestD = d; target = en; }
    }
    if (target && u.mag > 0) {
      u.yaw = Math.atan2(target.y - u.y, target.x - u.x);
      u.fireCd = 0.42;
      u.muzzleFlash = 0.06;
      u.mag--;
      if (u.mag === 0 && u.reserve > 0) startReload(u);
      const spd = 300;
      G.bullets.push({
        x: u.x, y: u.y, z: 1.5,
        vx: Math.cos(u.yaw) * spd, vy: Math.sin(u.yaw) * spd, vz: 0,
        life: 0.45, isEnemy: false, isTankShell: false, dmg: 22
      });
    }
  }

  function updateEnemies(dt) {
    const friendlies = getAllAliveFriendlies();
    const camPos = getCamera();

    for (const en of G.enemies) {
      if (en.spottedTimer > 0) en.spottedTimer -= dt;
      if (en.fireCd > 0) en.fireCd -= dt;
      if (en.muzzleFlash > 0) en.muzzleFlash -= dt;
      en.aiTimer -= dt;

      let nearF = null, nearDist = 9999;
      for (const f of friendlies) {
        const d = dist2D(en.x, en.y, f.x, f.y);
        if (d < nearDist) { nearDist = d; nearF = f; }
      }

      if (dist2D(en.x, en.y, camPos.x, camPos.y) < (G.controlMode === "foot" ? 115 : 165)) {
        en.spottedTimer = Math.max(en.spottedTimer, 4.5);
      }

      if (en.type === "logistician") {
        if (dist2D(en.x, en.y, en.targetX, en.targetY) < 22) {
          const dst = G.villas[Math.floor(Math.random() * G.villas.length)];
          en.targetX = Math.random() < 0.5 ? dst.x + rand(-40, 40) : rand(260, WORLD_SIZE - 140);
          en.targetY = Math.random() < 0.5 ? dst.y + rand(-40, 40) : rand(260, WORLD_SIZE - 140);
        }
        const ang = Math.atan2(en.targetY - en.y, en.targetX - en.x);
        en.yaw = ang;
        en.x = clamp(en.x + Math.cos(ang) * 8.2 * dt, 25, WORLD_SIZE - 25);
        en.y = clamp(en.y + Math.sin(ang) * 8.2 * dt, 25, WORLD_SIZE - 25);
        en.animPhase += dt * 7.5;
        continue;
      }

      const isHidden = nearF && !nearF.inVehicleId && !!getFoliageConcealment(nearF);
      const detectRange = isHidden ? 26 : (110 + G.heat * 1.45);
      if (nearF && nearDist < detectRange) {
        if (en.state !== "cover") en.state = "hunt";
      } else if (G.heat > 65 && en.aiTimer <= 0 && Math.random() < 0.25 * G.cfg.patrolAggro) {
        en.state = "hunt";
        en.targetX = nearF ? nearF.x + rand(-35, 35) : MAIN_TRENCH.x + rand(-40, 40);
        en.targetY = nearF ? nearF.y + rand(-35, 35) : MAIN_TRENCH.y + rand(-40, 40);
      }

      if (en.state === "cover") {
        if (en.aiTimer <= 0) {
          let bestCov = null, bestCD = 125;
          for (const c of G.covers) {
            const dc = dist2D(en.x, en.y, c.x, c.y);
            if (dc < bestCD) { bestCD = dc; bestCov = c; }
          }
          if (bestCov) { en.targetX = bestCov.x + rand(-4, 4); en.targetY = bestCov.y + rand(-4, 4); }
          en.aiTimer = rand(3.5, 6.0);
        }
        if (dist2D(en.x, en.y, en.targetX, en.targetY) > 5) {
          const ang = Math.atan2(en.targetY - en.y, en.targetX - en.x);
          en.yaw = ang;
          en.x = clamp(en.x + Math.cos(ang) * 9.8 * dt, 25, WORLD_SIZE - 25);
          en.y = clamp(en.y + Math.sin(ang) * 9.8 * dt, 25, WORLD_SIZE - 25);
          en.crouched = false; en.animPhase += dt * 9;
        } else {
          en.crouched = true;
          if (nearF) en.yaw = Math.atan2(nearF.y - en.y, nearF.x - en.x);
          if (!G.activeDrone && en.aiTimer < 1.0) { en.state = "patrol"; en.crouched = false; }
        }
      } else if (en.state === "hunt" && nearF) {
        en.crouched = false;
        const ang = Math.atan2(nearF.y - en.y, nearF.x - en.x);
        en.yaw = ang;
        if (nearDist > 42) {
          en.x = clamp(en.x + Math.cos(ang) * 8.6 * dt, 25, WORLD_SIZE - 25);
          en.y = clamp(en.y + Math.sin(ang) * 8.6 * dt, 25, WORLD_SIZE - 25);
          en.animPhase += dt * 8;
        }
      } else {
        en.crouched = false;
        if (en.aiTimer <= 0 || dist2D(en.x, en.y, en.targetX, en.targetY) < 6) {
          en.targetX = clamp(en.homeX + rand(-60, 60), 35, WORLD_SIZE - 35);
          en.targetY = clamp(en.homeY + rand(-60, 60), 35, WORLD_SIZE - 35);
          en.aiTimer = rand(3, 7);
        }
        const ang = Math.atan2(en.targetY - en.y, en.targetX - en.x);
        en.yaw = ang;
        en.x = clamp(en.x + Math.cos(ang) * 5.2 * dt, 25, WORLD_SIZE - 25);
        en.y = clamp(en.y + Math.sin(ang) * 5.2 * dt, 25, WORLD_SIZE - 25);
        en.animPhase += dt * 5;
      }

      // Стрельба врага (если боец скрыт в кустах дальше 32м — враг его не видит!)
      const fHidden = nearF && !nearF.inVehicleId && !!getFoliageConcealment(nearF);
      if (nearF && nearDist < (fHidden ? 32 : 130) && en.fireCd <= 0) {
        en.fireCd = rand(0.9, 1.85) / G.cfg.patrolAggro;
        en.muzzleFlash = 0.08;
        en.yaw = Math.atan2(nearF.y - en.y, nearF.x - en.x);
        if (nearDist < 95) window.SFX.playEnemyShoot();

        const spd = 250;
        G.bullets.push({
          x: en.x, y: en.y, z: en.crouched ? 0.9 : 1.45,
          vx: Math.cos(en.yaw + rand(-0.04, 0.04)) * spd,
          vy: Math.sin(en.yaw + rand(-0.04, 0.04)) * spd,
          vz: 0, life: 0.45, isEnemy: true, dmg: 0
        });

        // Если наш боец в танке/машине — броня защищает от пуль!
        if (nearF.inVehicleId) {
          const v = G.vehicles.find(vh => vh.id === nearF.inVehicleId);
          if (v && v.alive && v.kind === "car" && Math.random() < 0.25) {
            v.hp -= 2.5 * G.cfg.enemyDmg;
            if (v.hp <= 0) destroyVehicle(v);
          }
        } else {
          const inBunk = !!getContainingShelter(nearF.x, nearF.y);
          const inCov = inBunk || isDeepInTrench(nearF.x, nearF.y) || !!getContainingTrench(nearF.x, nearF.y);
          const hidden = !!getFoliageConcealment(nearF);
          const hitProb = (inBunk ? 0.04 : (inCov ? 0.12 : (hidden ? 0.11 : 0.32))) * (1 - nearDist / 165);
          if (Math.random() < hitProb) {
            const rawD = (inCov ? 3.2 : 8.5) * G.cfg.enemyDmg;
            applyUnitDamage(nearF, rawD, "ОПЕРАТОР ПОГИБ В БОЮ! Используй броник, кусты и бетонные укрытия!");
          }
        }
      }
    }
  }

  function handleFriendlyDeath(u, reasonMsg) {
    if (!u || !u.alive) return;
    u.alive = false;
    u.hp = 0;
    addCorpse(u.x, u.y, u.yaw, true, false);

    // Освобождаем любую технику, в которой был или на которой сидел погибший боец
    if (u.inVehicleId) {
      const v = G.vehicles.find(vh => vh.id === u.inVehicleId);
      if (v) {
        if (v.driverId === u.id) v.driverId = null;
        v.mountedTroopers = v.mountedTroopers.filter(tr => tr.id !== u.id);
      }
      u.inVehicleId = null;
    }

    if (u.isMain) {
      endGame(false, "МИССИЯ ПРОВАЛЕНА!", reasonMsg || "Оператор погиб в бою.");
    } else {
      const wasActive = (G.activeUnitId === u.id);
      showToast(`💀 ${u.name} погиб! Возврат к главному оператору.`, 3.0);
      if (wasActive) {
        // Сначала выходим из техники/дрона (не двигая главного оператора!), потом переключаем управление на main
        if (G.controlMode === "vehicle" || G.activeVehicleId) {
          exitVehicle(true);
        }
        if (G.controlMode === "drone_analog" || G.controlMode === "drone_fiber" || G.controlMode === "drone_drop") {
          abandonDrone();
        }
        G.activeUnitId = "main";
        G.mainUnit.inVehicleId = null;
        G.activeVehicleId = null;
        if (G.controlMode !== "missile") {
          G.controlMode = "foot";
        }
        input.fire = false;
        input.ads = false;
        el.btnMobAim.classList.remove("active");
      }
      updateDockUI();
      updateShopUI();
      updateMobileActionVisibility();
      updateVehicleHUD();
      updateHUD();
    }
  }

  function endGame(victory, title, subtitle) {
    G.over = true;
    window.SFX.stopDroneHum();
    window.SFX.stopEnemyDroneHum();
    window.SFX.stopEngineHum();
    window.SFX.stopShahedHum();
    if (document.pointerLockElement) document.exitPointerLock();
    el.hud.classList.add("hidden");
    closeAllModals();
    el.endTitle.textContent = title;
    el.endTitle.style.color = victory ? "#4ade80" : "#f87171";
    el.endSubtitle.textContent = subtitle;
    const mins = Math.floor(G.time / 60), secs = Math.floor(G.time % 60);
    el.endStats.innerHTML = `
      <div><b>Сложность:</b> ${G.cfg.label}</div>
      <div><b>Время операции:</b> ${mins}м ${secs}с</div>
      <div><b>Убито врагов:</b> ${G.stats.kills} (хэдшотов: ${G.stats.headshots}, логистов: ${G.stats.logisticianKills})</div>
      <div><b>Сбито враж. FPV / Подбито враж. техники:</b> ${G.stats.enemyDronesShotDown} / ${G.stats.enemyVehDestroyed}</div>
      <div><b>Спизжено рюкзаков еды:</b> ${G.stats.foodStolen}</div>
      <div><b>Снесено секторов настоящей виллы:</b> ${G.stats.sectorsDestroyed} / 7</div>
      <div><b>Техники / Штурмовиков куплено:</b> ${G.stats.vehiclesBought} / ${G.stats.troopersBought}</div>
      <div><b>Починено пролётов моста:</b> ${G.stats.bridgeRepairs} (+${G.stats.bridgeCashEarned} ★)</div>
      <div><b>Потери среди гражданских:</b> ${G.civilianKills}</div>
      <div><b>Очков осталось:</b> ${G.points} ★</div>
    `;
    el.endScreen.classList.remove("hidden");
  }

  // ===================== КАМЕРА И РЕНДЕР (3D WEBGL + 2D ОВЕРЛЕЙ) =====================
  function getCamera() {
    if (G.controlMode === "drone_analog" || G.controlMode === "drone_fiber" || G.controlMode === "drone_drop") {
      const d = G.activeDrone;
      return { x: d.x, y: d.y, z: d.z, yaw: d.yaw, pitch: d.pitch, fovDeg: 74 };
    }
    if (G.controlMode === "missile") {
      const m = G.activeMissile;
      return { x: m.x, y: m.y, z: m.z, yaw: m.yaw, pitch: m.pitch, fovDeg: 76 };
    }
    if (G.controlMode === "vehicle") {
      const v = getActiveVehicle();
      if (v) {
        // Удобная 3D камера сзади-сверху техники, чтобы видеть 3D танк/машину, пушку и десант штурмовиков!
        const cyaw = v.turretYaw;
        const backDist = v.kind === "tank" ? 13.5 : 11.5;
        const camH = v.kind === "tank" ? 6.2 : 5.4;
        const vGy = Math.max(0, getGroundHeight(v.x, v.y));
        return {
          x: v.x - Math.cos(cyaw) * backDist,
          y: v.y - Math.sin(cyaw) * backDist,
          z: vGy + camH,
          yaw: cyaw,
          pitch: -0.22,
          fovDeg: 70
        };
      }
    }
    const u = getActiveHumanUnit();
    const bob = Math.sin(u.bobPhase) * 0.045 * (1 - adsLerp * 0.7);
    const shake = G.screenShake > 0 ? rand(-0.08, 0.08) * G.screenShake : 0;
    return {
      x: u.x, y: u.y, z: u.z + bob,
      yaw: u.yaw + shake,
      pitch: u.pitch + u.recoil * 0.025 + shake,
      fovDeg: 68 - adsLerp * 26 // Плавный зум в ADS!
    };
  }

  function renderFrame() {
    if (!G) return;
    const cam = getCamera();

    const W = ovCanvas.width, H = ovCanvas.height;

    // 1. WebGL 3D Мир (во время 1.5с NO SIGNAL — картинка стопается!)
    if (G.controlMode === "drone_nosignal") {
      // Стоп-кадр: WebGL НЕ перерисовываем, рисуем сохранённый кадр + NO SIGNAL на оверлее!
      ovCtx.clearRect(0, 0, W, H);
      drawNoSignalOverlay(ovCtx, W, H);
      renderTacticalMap(miniCtx, minimapCanvas.width, minimapCanvas.height, false);
      if (!el.mapModal.classList.contains("hidden")) renderTacticalMap(bigMapCtx, bigMapCanvas.width, bigMapCanvas.height, true);
      return;
    } else if (G.controlMode === "missile") {
      const nowMs = performance.now();
      if (nowMs - G.lastMissileRenderTime >= 200 || G.lastMissileRenderTime === 0) {
        G.lastMissileRenderTime = nowMs;
        R3D.render(G, cam, 0);
      }
    } else {
      R3D.render(G, cam, adsLerp);
    }

    // 2. 2D Оверлей (помехи FPV, автонаводка, рамка ракеты, вспышка урона)
    ovCtx.clearRect(0, 0, W, H);

    if (G.controlMode === "drone_analog" || G.controlMode === "drone_fiber" || G.controlMode === "drone_drop") {
      drawDroneOverlay(ovCtx, W, H);
    } else if (G.controlMode === "missile") {
      drawMissileOverlay(ovCtx, W, H);
    } else if (G.controlMode === "foot" && adsLerp > 0.25) {
      // Лёгкая фокусировка по краям экрана при прицеливании через 3D мушку
      const vig = ovCtx.createRadialGradient(W*0.5, H*0.5, Math.min(W,H)*0.3, W*0.5, H*0.5, Math.max(W,H)*0.68);
      vig.addColorStop(0, "rgba(0,0,0,0)");
      vig.addColorStop(1, `rgba(0,0,0,${adsLerp * 0.42})`);
      ovCtx.fillStyle = vig;
      ovCtx.fillRect(0, 0, W, H);
    }

    if (G.damageFlash > 0) {
      ovCtx.fillStyle = `rgba(220, 38, 38, ${G.damageFlash * 0.42})`;
      ovCtx.fillRect(0, 0, W, H);
    }

    // Динамическое расширение прицела от отдачи / скрытие в полном ADS
    if (G.controlMode === "foot") {
      const u = getActiveHumanUnit();
      const scale = 1 + u.recoil * 0.65;
      el.crosshair.style.opacity = G.inHammam ? "0" : (adsLerp > 0.72 ? "0.18" : "0.9");
      el.crosshair.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(2)})`;
    } else {
      el.crosshair.style.opacity = "0.85";
      el.crosshair.style.transform = "translate(-50%, -50%) scale(1)";
    }

    // 3. Мини-карта и большая карта
    renderTacticalMap(miniCtx, minimapCanvas.width, minimapCanvas.height, false);
    if (!el.mapModal.classList.contains("hidden")) {
      renderTacticalMap(bigMapCtx, bigMapCanvas.width, bigMapCanvas.height, true);
    }
  }

  function drawRedTacticalBox(c, sx, sy, boxW, boxH, title, sub, pulse = false) {
    const x = sx - boxW * 0.5;
    const y = sy - boxH * 0.5;
    const br = Math.max(5, Math.min(boxW, boxH) * 0.28);
    const col = pulse && (Math.floor(G.time * 10) % 2 === 0) ? "#fde047" : "#ff2b2b";

    c.save();
    c.strokeStyle = col;
    c.lineWidth = 1.8;
    // Красная рамка-уголки
    c.beginPath();
    c.moveTo(x, y + br); c.lineTo(x, y); c.lineTo(x + br, y);
    c.moveTo(x + boxW - br, y); c.lineTo(x + boxW, y); c.lineTo(x + boxW, y + br);
    c.moveTo(x, y + boxH - br); c.lineTo(x, y + boxH); c.lineTo(x + br, y + boxH);
    c.moveTo(x + boxW - br, y + boxH); c.lineTo(x + boxW, y + boxH); c.lineTo(x + boxW, y + boxH - br);
    c.stroke();

    // Центральная красная точка
    c.fillStyle = col;
    c.fillRect(sx - 1.5, sy - 1.5, 3, 3);

    // Мелкая сводка рядом с рамкой
    const lx = x + boxW + 5;
    const ly = y + 2;
    c.font = "bold 10px monospace";
    const w1 = c.measureText(title).width;
    c.font = "9px monospace";
    const w2 = sub ? c.measureText(sub).width : 0;
    const tw = Math.max(w1, w2) + 8;
    const th = sub ? 22 : 13;

    c.fillStyle = "rgba(18, 4, 4, 0.78)";
    c.fillRect(lx, ly - 1, tw, th);
    c.fillStyle = col;
    c.fillRect(lx, ly - 1, 2, th);

    c.fillStyle = "#ff5c5c";
    c.font = "bold 10px monospace";
    c.textAlign = "left";
    c.fillText(title, lx + 4, ly + 8);
    if (sub) {
      c.fillStyle = "#fecaca";
      c.font = "9px monospace";
      c.fillText(sub, lx + 4, ly + 18);
    }
    c.restore();
  }

  function drawAnalogRedTargetIntel(c, W, H, d) {
    const targets = [];

    // 1. Военные и Снабжение (логисты)
    for (const en of G.enemies) {
      const dist = dist2D(d.x, d.y, en.x, en.y);
      if (dist > 250) continue;
      const gy = getGroundHeight(en.x, en.y);
      const pr = R3D.projectToScreen(en.x, en.y, gy + 1.15, W, H);
      if (!pr || pr.sx < 10 || pr.sx > W - 10 || pr.sy < 10 || pr.sy > H - 10) continue;
      const sz = clamp(2400 / pr.depth, 16, 62);
      if (en.type === "logistician") {
        targets.push({ dist, sx: pr.sx, sy: pr.sy, bw: sz * 0.85, bh: sz * 1.15, title: "СНАБЖЕНИЕ", sub: `РЮКЗАК ${Math.round(dist)}м`, pulse: false });
      } else {
        const st = en.state === "cover" ? "УКР" : (en.state === "hunt" ? "БОЙ" : "ПАТР");
        targets.push({ dist, sx: pr.sx, sy: pr.sy, bw: sz * 0.78, bh: sz * 1.12, title: "ВОЕННЫЙ", sub: `${st} ${Math.round(dist)}м`, pulse: false });
      }
    }

    // 2. Виллы (все 4 одинаковые — пишет просто ВИЛЛА, или РИЛ ВИЛЛА если уже подтверждена!)
    for (const v of G.villas) {
      const dist = dist2D(d.x, d.y, v.x, v.y);
      if (dist > 560) continue;
      const pr = R3D.projectToScreen(v.x, v.y, 12, W, H);
      if (!pr || pr.sx < 10 || pr.sx > W - 10 || pr.sy < 10 || pr.sy > H - 10) continue;
      const sz = clamp(16000 / pr.depth, 34, 120);
      const lbl = (v.isReal && G.realVillaFound) ? "РИЛ ВИЛЛА" : "ВИЛЛА";
      targets.push({ dist: dist * 0.5, sx: pr.sx, sy: pr.sy, bw: sz, bh: sz * 0.65, title: lbl, sub: `ОБЪЕКТ ${Math.round(dist)}м`, pulse: v.isReal && G.realVillaFound });
    }

    // 3. 3D Куб Меллстроя (подсвечивается вблизи!)
    const dm = dist2D(d.x, d.y, G.mellstroy.x, G.mellstroy.y);
    if (dm < 195 && !G.mellstroy.inVehicleId) {
      const pr = R3D.projectToScreen(G.mellstroy.x, G.mellstroy.y, 1.7, W, H);
      if (pr && pr.sx > 8 && pr.sx < W - 8 && pr.sy > 8 && pr.sy < H - 8) {
        const sz = clamp(3200 / pr.depth, 24, 80);
        targets.push({ dist: 1, sx: pr.sx, sy: pr.sy, bw: sz, bh: sz, title: "МЕЛЛСТРОЙ", sub: `ЦЕЛЬ №1 ${Math.round(dm)}м`, pulse: true });
      }
    }

    // 4. Склад еды в окопе базы + выпавшая еда
    if (G.baseFood) {
      const dist = dist2D(d.x, d.y, G.baseFood.x, G.baseFood.y);
      if (dist < 220) {
        const pr = R3D.projectToScreen(G.baseFood.x, G.baseFood.y, getGroundHeight(G.baseFood.x, G.baseFood.y) + 0.9, W, H);
        if (pr) {
          targets.push({ dist, sx: pr.sx, sy: pr.sy, bw: 24, bh: 22, title: "СКЛАД ЕДЫ", sub: `ПАЙКИ ${G.baseFood.rations}/${G.baseFood.maxRations}`, pulse: false });
        }
      }
    }
    for (const fd of G.foodDrops) {
      const dist = dist2D(d.x, d.y, fd.x, fd.y);
      if (dist > 190) continue;
      const pr = R3D.projectToScreen(fd.x, fd.y, getGroundHeight(fd.x, fd.y) + 0.6, W, H);
      if (!pr) continue;
      targets.push({ dist, sx: pr.sx, sy: pr.sy, bw: 20, bh: 20, title: "ЕДА", sub: `ЛУТ ${Math.round(dist)}м`, pulse: false });
    }

    // 5. Вражеские FPV-дроны
    for (const ed of G.enemyDrones) {
      const dist = dist2D(d.x, d.y, ed.x, ed.y);
      if (dist > 280) continue;
      const pr = R3D.projectToScreen(ed.x, ed.y, ed.z, W, H);
      if (!pr) continue;
      targets.push({ dist: dist * 0.4, sx: pr.sx, sy: pr.sy, bw: 26, bh: 22, title: "FPV-ВРАГ", sub: `УГРОЗА ${Math.round(dist)}м`, pulse: true });
    }

    // 5b. Вражеские танки и машины Меллстроя!
    for (const ev of G.enemyVehicles) {
      if (!ev.alive) continue;
      const dist = dist2D(d.x, d.y, ev.x, ev.y);
      if (dist > 340) continue;
      const pr = R3D.projectToScreen(ev.x, ev.y, 1.9, W, H);
      if (!pr || pr.sx < 8 || pr.sx > W - 8 || pr.sy < 8 || pr.sy > H - 8) continue;
      const sz = clamp(5600 / pr.depth, 28, 86);
      targets.push({
        dist: dist * 0.45, sx: pr.sx, sy: pr.sy, bw: sz, bh: sz * 0.65,
        title: ev.name, sub: `HP ${Math.round(ev.hp)} • ${Math.round(dist)}м`, pulse: true
      });
    }

    // 6. Техника (Танки и машины)
    for (const veh of G.vehicles) {
      if (!veh.alive) continue;
      const dist = dist2D(d.x, d.y, veh.x, veh.y);
      if (dist > 280) continue;
      const pr = R3D.projectToScreen(veh.x, veh.y, 1.8, W, H);
      if (!pr) continue;
      const sz = clamp(5200 / pr.depth, 24, 78);
      targets.push({ dist, sx: pr.sx, sy: pr.sy, bw: sz, bh: sz * 0.62, title: veh.kind === "tank" ? "ТАНК" : "МАШИНА", sub: `СВОЙ ${Math.round(dist)}м`, pulse: false });
    }

    // 6b. Гражданские жители (предупреждение!)
    if (G.civilians) {
      for (const civ of G.civilians) {
        if (!civ.alive) continue;
        const dist = dist2D(d.x, d.y, civ.x, civ.y);
        if (dist > 175) continue;
        const pr = R3D.projectToScreen(civ.x, civ.y, civ.z + 1.1, W, H);
        if (!pr) continue;
        targets.push({ dist: dist + 35, sx: pr.sx, sy: pr.sy, bw: 18, bh: 24, title: "ГРАЖДАНСКИЙ", sub: `НЕ БИТЬ ${Math.round(dist)}м`, pulse: false });
      }
    }
    // 6c. Шахед в небе
    if (G.shaheds) {
      for (const sh of G.shaheds) {
        const dist = dist2D(d.x, d.y, sh.x, sh.y);
        const pr = R3D.projectToScreen(sh.x, sh.y, sh.z, W, H);
        if (!pr) continue;
        targets.push({ dist: 1, sx: pr.sx, sy: pr.sy, bw: 36, bh: 28, title: "ШАХЕД!", sub: `УГРОЗА ${Math.round(dist)}м`, pulse: true });
      }
    }
    // 6d. Мины на Р-280, 8-пролётный Мост Р-280 и входящие ракеты по мосту!
    if (G.mines) {
      for (const mn of G.mines) {
        if (!mn.alive) continue;
        const dist = dist2D(d.x, d.y, mn.x, mn.y);
        if (dist > 140) continue;
        const pr = R3D.projectToScreen(mn.x, mn.y, getGroundHeight(mn.x, mn.y) + 0.3, W, H);
        if (!pr) continue;
        targets.push({ dist: dist + 20, sx: pr.sx, sy: pr.sy, bw: 16, bh: 16, title: "МИНА", sub: `Р-280 ${Math.round(dist)}м`, pulse: false });
      }
    }
    if (G.bridge) {
      const db = dist2D(d.x, d.y, G.bridge.cx, G.bridge.y);
      if (db < 480) {
        const pr = R3D.projectToScreen(G.bridge.cx, G.bridge.y, G.bridge.deckY + 3, W, H);
        if (pr) {
          const aliveSp = G.bridge.spans.filter(s => s.alive).length;
          const brPct = getBridgeHealthPercent();
          targets.push({ dist: db * 0.6, sx: pr.sx, sy: pr.sy, bw: 64, bh: 32, title: "МОСТ Р-280", sub: `${brPct}% (${aliveSp}/8) • ${Math.round(db)}м`, pulse: brPct < 75 });
        }
      }
    }
    if (G.bridgeMissiles) {
      for (const ms of G.bridgeMissiles) {
        const pr = R3D.projectToScreen(ms.x, ms.y, ms.z, W, H);
        if (pr) {
          targets.push({ dist: 2, sx: pr.sx, sy: pr.sy, bw: 28, bh: 28, title: "БАЛЛИСТИКА", sub: "УДАР ПО МОСТУ!", pulse: true });
        }
      }
    }

    // 7. Окопы
    for (const tr of G.trenches) {
      const dist = dist2D(d.x, d.y, tr.x, tr.y);
      if (dist > 240) continue;
      const pr = R3D.projectToScreen(tr.x, tr.y, 0.4, W, H);
      if (!pr) continue;
      targets.push({ dist: dist + 80, sx: pr.sx, sy: pr.sy, bw: 28, bh: 20, title: tr.isFpvBase ? "FPV-ОКОП" : "ОКОП", sub: `${Math.round(dist)}м`, pulse: false });
    }

    targets.sort((a, b) => a.dist - b.dist);
    const maxDraw = Math.min(24, targets.length);
    for (let i = 0; i < maxDraw; i++) {
      const t = targets[i];
      drawRedTacticalBox(c, t.sx, t.sy, t.bw, t.bh, t.title, t.sub, t.pulse);
    }
  }

  function drawDroneOverlay(c, W, H) {
    const d = G.activeDrone;
    if (!d) return;
    c.save();

    if (!d.isFiber) {
      // ===== УСИЛЕННЫЕ АНАЛОГОВЫЕ АРТЕФАКТЫ 5.8GHz (VHS / ГЛИТЧИ / СДВИГ СТРОК / ШУМ) =====
      const n = Math.max(0.22, d.ewNoise);

      // 1. Горизонтальный сдвиг полос картинки (VHS line tearing прямо с WebGL canvas!)
      const tearCount = Math.floor(3 + n * 16);
      for (let i = 0; i < tearCount; i++) {
        const sy = Math.floor(Math.random() * H);
        const sh = Math.floor(rand(3, 14 + n * 24));
        const shift = (Math.random() - 0.5) * (16 + n * 75);
        try {
          c.drawImage(glCanvas, 0, sy, W, sh, shift, sy, W, sh);
        } catch (e) {}
      }

      // 2. Бегущая вертикально полоса синхронизации (VHS rolling bar)
      const rollY = ((G.time * (130 + n * 190)) % (H + 90)) - 45;
      const rollGrad = c.createLinearGradient(0, rollY - 28, 0, rollY + 28);
      rollGrad.addColorStop(0, "rgba(255,255,255,0)");
      rollGrad.addColorStop(0.5, `rgba(210,235,255,${0.12 + n * 0.24})`);
      rollGrad.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = rollGrad;
      c.fillRect(0, rollY - 28, W, 56);

      // 3. Хроматические RGB-полосы помех
      const rgbBands = Math.floor(2 + n * 7);
      for (let i = 0; i < rgbBands; i++) {
        const by = Math.random() * H;
        const bh = rand(2, 7 + n * 12);
        c.fillStyle = i % 2 === 0 ? `rgba(255, 35, 70, ${0.06 + n * 0.14})` : `rgba(40, 235, 255, ${0.06 + n * 0.14})`;
        c.fillRect(0, by, W, bh);
      }

      // 4. Плотные CRT-сканлайны
      c.fillStyle = `rgba(0,0,0,${0.15 + n * 0.20})`;
      for (let y = 0; y < H; y += 3) c.fillRect(0, y, W, 1.3);

      // 5. Белые и чёрные «кометы» и статика 5.8GHz
      const specks = Math.floor(140 + n * 580);
      for (let i = 0; i < specks; i++) {
        const white = Math.random() < 0.55;
        c.fillStyle = white ? `rgba(255,255,255,${0.25 + n * 0.55})` : `rgba(8,8,8,${0.32 + n * 0.58})`;
        c.fillRect(Math.random() * W, Math.random() * H, rand(2, 26 + n * 110), rand(1.2, 3.8));
      }

      // 6. Тёмная виньетка аналоговой камеры
      const vig = c.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.30, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
      vig.addColorStop(0, "rgba(0,0,0,0)");
      vig.addColorStop(1, "rgba(0,0,0,0.58)");
      c.fillStyle = vig;
      c.fillRect(0, 0, W, H);

      // 7. КРАСНАЯ СИСТЕМА РАСПОЗНАВАНИЯ ЦЕЛЕЙ + МЕЛКАЯ СВОДКА ("ВОЕННЫЙ", "СНАБЖЕНИЕ", "ВИЛЛА" и т.д.)
      drawAnalogRedTargetIntel(c, W, H, d);

      if (d.ewNoise > 0.76) {
        c.fillStyle = "rgba(239, 68, 68, 0.94)";
        c.font = "bold 18px monospace";
        c.textAlign = "center";
        c.fillText("⚠ ПОМЕХИ РЭБ — ПОТЕРЯ АНАЛОГОВОГО СИГНАЛА!", W * 0.5, H * 0.28);
      }
    } else {
      // ОПТОВОЛОКНО / ДРОН СО СБРОСОМ: чистейшее HD!
      c.strokeStyle = d.isDrop ? "rgba(74, 222, 128, 0.58)" : "rgba(56, 189, 248, 0.52)";
      c.lineWidth = 4;
      c.strokeRect(10, 10, W - 20, H - 20);

      // Прицел сброса бомбы прямо на земле под дроном!
      if (d.isDrop) {
        const gZ = Math.max(0, getGroundHeight(d.x, d.y));
        const prG = R3D.projectToScreen(d.x, d.y, gZ + 0.3, W, H);
        if (prG && prG.sx > 0 && prG.sx < W && prG.sy > 0 && prG.sy < H) {
          c.strokeStyle = d.bombs > 0 ? "#4ade80" : "#94a3b8";
          c.lineWidth = 2.2;
          c.beginPath(); c.arc(prG.sx, prG.sy, 22, 0, Math.PI * 2); c.stroke();
          c.beginPath();
          c.moveTo(prG.sx - 30, prG.sy); c.lineTo(prG.sx + 30, prG.sy);
          c.moveTo(prG.sx, prG.sy - 30); c.lineTo(prG.sx, prG.sy + 30);
          c.stroke();
          c.fillStyle = "#bbf7d0";
          c.font = "bold 11px monospace";
          c.textAlign = "center";
          c.fillText(d.bombs > 0 ? `💣 СБРОС (${d.bombs}/${d.maxBombs})` : "НЕТ БОМБ", prG.sx, prG.sy - 28);
        }
      }
    }

    // Рамка активной АВТОНАВОДКИ (работает и на аналоге, и на оптоволокне!)
    if (d.lockTarget) {
      const lp = getLockTargetWorldPos(d.lockTarget);
      if (lp) {
        const pr = R3D.projectToScreen(lp.x, lp.y, lp.z, W, H);
        if (pr) {
          const distM = Math.round(Math.hypot(lp.x - d.x, lp.y - d.y, lp.z - d.z));
          const rad = 26 + Math.sin(G.time * 18) * 4;
          c.strokeStyle = "#4ade80";
          c.lineWidth = 2.6;
          c.beginPath();
          c.moveTo(pr.sx, pr.sy - rad); c.lineTo(pr.sx + rad, pr.sy);
          c.lineTo(pr.sx, pr.sy + rad); c.lineTo(pr.sx - rad, pr.sy);
          c.closePath();
          c.stroke();
          c.fillStyle = "rgba(5, 25, 12, 0.85)";
          c.fillRect(pr.sx - 78, pr.sy - rad - 24, 156, 20);
          c.fillStyle = "#4ade80";
          c.font = "bold 11px monospace";
          c.textAlign = "center";
          c.fillText(`🔒 ЗАХВАТ: ${d.lockTarget.label} (${distM}м)`, pr.sx, pr.sy - rad - 10);
        }
      }
      c.fillStyle = "rgba(22, 163, 74, 0.88)";
      c.fillRect(W * 0.5 - 125, H * 0.22, 250, 24);
      c.fillStyle = "#fff";
      c.font = "bold 13px monospace";
      c.textAlign = "center";
      c.fillText("🔒 АВТОНАВОДКА АКТИВНА • УСКОРЕНИЕ ×1.65", W * 0.5, H * 0.22 + 16);
    }

    c.font = "bold 12px monospace";
    c.fillStyle = d.isFiber ? "#7dd3fc" : "#fca5a5";
    c.textAlign = "left";
    const iy = H - 114;
    const rssi = d.isFiber ? 100 : Math.max(4, Math.round((1 - d.ewNoise) * 100));
    const modeStr = G.droneDriftMode ? "ЗАНОС (DRIFT)" : "БЕЗ ЗАНОСА";
    c.fillText(`КАНАЛ: ${d.isDrop ? `СБРОС-ДРОН HD • БОМБЫ: ${d.bombs}/${d.maxBombs}` : (d.isFiber ? "ОПТОВОЛОКНО HD (0% РЭБ)" : `АНАЛОГ 5.8GHz • RSSI ${rssi}% • РЭБ ${Math.round(d.ewNoise * 100)}%`)}  |  ${modeStr}`, 16, iy);
    c.fillText(`ВЫСОТА: ${Math.round(d.z)}м  |  БАТАРЕЯ: ${Math.round(d.battery)}%  |  СКОР: ${Math.round(Math.hypot(d.vx, d.vy))} м/с`, 16, iy + 17);
    c.fillText("2×ТАП ПО ЦЕЛИ / [T] = АВТОНАВОДКА  |  [C] = ЗАНОС  |  ОГОНЬ = ПОДРЫВ", 16, iy + 34);
    c.restore();
  }

  // ===== СТОП-КАДР НА 1.5 СЕК + «NO SIGNAL» ПРИ ПОПАДАНИИ ДРОНА! =====
  function drawNoSignalOverlay(c, W, H) {
    const ns = G.droneNoSignal;
    c.save();

    // 1. Отрисовываем застывший последний кадр (стоп-кадр) с лёгким глитчем
    if (freezeCanvas.width > 0 && freezeCanvas.height > 0) {
      c.drawImage(freezeCanvas, 0, 0, W, H);
      for (let i = 0; i < 10; i++) {
        const sy = Math.floor(Math.random() * H);
        const sh = Math.floor(rand(4, 24));
        const shift = (Math.random() - 0.5) * 65;
        c.drawImage(freezeCanvas, 0, sy * (freezeCanvas.height / H), freezeCanvas.width, sh * (freezeCanvas.height / H), shift, sy, W, sh);
      }
    } else {
      c.fillStyle = "#111";
      c.fillRect(0, 0, W, H);
    }

    // 2. Плотный «снег» потери сигнала поверх стоп-кадра
    c.fillStyle = "rgba(10, 12, 16, 0.52)";
    c.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 3) {
      c.fillStyle = "rgba(0,0,0,0.30)";
      c.fillRect(0, y, W, 1.5);
    }
    for (let i = 0; i < 650; i++) {
      const w = Math.random() < 0.55;
      c.fillStyle = w ? "rgba(255,255,255,0.62)" : "rgba(0,0,0,0.65)";
      c.fillRect(Math.random() * W, Math.random() * H, rand(2, 55), rand(1.5, 4));
    }

    // 3. Центральный блок NO SIGNAL
    const bw = Math.min(440, W * 0.84);
    const bh = 112;
    const bx = W * 0.5 - bw * 0.5;
    const by = H * 0.5 - bh * 0.5;
    c.fillStyle = "rgba(8, 10, 14, 0.88)";
    c.fillRect(bx, by, bw, bh);
    c.strokeStyle = Math.floor(G.time * 12) % 2 === 0 ? "#ef4444" : "#ffffff";
    c.lineWidth = 3;
    c.strokeRect(bx, by, bw, bh);

    c.textAlign = "center";
    c.fillStyle = "#ffffff";
    c.font = `900 ${Math.round(clamp(W * 0.055, 28, 48))}px monospace`;
    c.fillText("NO SIGNAL", W * 0.5, by + 54);

    c.fillStyle = "#f87171";
    c.font = "bold 13px monospace";
    c.fillText(`ПОТЕРЯ ВИДЕО • ${ns.reason || "ПОПАДАНИЕ"}`, W * 0.5, by + 80);

    c.fillStyle = "#cbd5e1";
    c.font = "bold 11px monospace";
    c.fillText(`ЗАПИСЬ ОСТАНОВЛЕНА • ВОЗВРАТ ЧЕРЕЗ ${Math.max(0, ns.timer).toFixed(1)}с`, W * 0.5, by + 100);
    c.restore();
  }

  function drawMissileOverlay(c, W, H) {
    const m = G.activeMissile;
    if (!m) return;
    c.save();
    c.fillStyle = "rgba(35, 6, 8, 0.14)";
    c.fillRect(0, 0, W, H);
    c.strokeStyle = "rgba(248, 113, 113, 0.85)";
    c.lineWidth = 2;
    const r = Math.min(W, H) * 0.14;
    c.beginPath(); c.arc(W * 0.5, H * 0.5, r, 0, Math.PI * 2); c.stroke();
    c.beginPath();
    c.moveTo(W*0.5 - r*1.5, H*0.5); c.lineTo(W*0.5 - r*0.4, H*0.5);
    c.moveTo(W*0.5 + r*0.4, H*0.5); c.lineTo(W*0.5 + r*1.5, H*0.5);
    c.moveTo(W*0.5, H*0.5 - r*1.5); c.lineTo(W*0.5, H*0.5 - r*0.4);
    c.moveTo(W*0.5, H*0.5 + r*0.4); c.lineTo(W*0.5, H*0.5 + r*1.5);
    c.stroke();

    // Подсветка всех 4 вилл с высоты (достанет любую виллу!)
    for (const v of G.villas) {
      const pr = R3D.projectToScreen(v.x, v.y, 12, W, H);
      if (pr && pr.sx > 12 && pr.sx < W - 12 && pr.sy > 12 && pr.sy < H - 12) {
        const isRealKnown = v.isReal && G.realVillaFound;
        drawRedTacticalBox(c, pr.sx, pr.sy, 44, 34, isRealKnown ? "👑 РИЛ ВИЛЛА" : "ВИЛЛА", `${Math.round(dist2D(m.x, m.y, v.x, v.y))}м`, isRealKnown);
      }
    }

    c.font = "bold 13px monospace";
    c.fillStyle = "#fca5a5";
    c.textAlign = "center";
    c.fillText(`🚀 БАЛЛИСТИЧЕСКАЯ РАКЕТА • ВЫСОТА: ${Math.round(m.z)}м • ДАЛЬНОСТЬ: ВСЯ КАРТА`, W * 0.5, H * 0.15);
    c.fillStyle = "#fde047";
    c.fillText("5 FPS • WASD/ДЖОЙСТИК = ПОДРУЛИВАТЬ К ЛЮБОЙ ВИЛЛЕ • ОГОНЬ/ПРОБЕЛ = БЫСТРОЕ ПИКИРОВАНИЕ", W * 0.5, H * 0.19);
    c.restore();
  }

  // ===================== КАРТА (БЕЗ ПОМЕТОК ФЕЙКОВ — ВСЕ 4 ВИЛЛЫ ОДИНАКОВЫЕ!) =====================
  function updateMapToolbarUI() {
    if (!G || !el.btnMapArtillery) return;
    const art = G.artillery;
    if (!art || !art.alive) {
      el.btnMapArtillery.textContent = "💥 АРТА УНИЧТОЖЕНА";
      el.btnMapArtillery.classList.remove("active");
    } else {
      el.btnMapArtillery.textContent = mapView.artyMode
        ? `🎯 КЛИКНИ ЦЕЛЬ НА КАРТЕ (${art.shellsLoaded}/${art.maxShells})`
        : `💥 ОГОНЬ АРТЫ (${art.shellsLoaded}/${art.maxShells})`;
      el.btnMapArtillery.classList.toggle("active", mapView.artyMode);
    }
    if (el.mapZoomTag) {
      el.mapZoomTag.textContent = mapView.zoom >= 1.6
        ? `${mapView.zoom.toFixed(1)}× • ВОЯКИ ПОМЕЧЕНЫ!`
        : `${mapView.zoom.toFixed(1)}×`;
    }
  }

  function screenToMapWorld(clientX, clientY) {
    const rect = bigMapCanvas.getBoundingClientRect();
    const nx = (clientX - rect.left) / Math.max(1, rect.width);
    const ny = (clientY - rect.top) / Math.max(1, rect.height);
    const viewSize = WORLD_SIZE / mapView.zoom;
    const x0 = clamp(mapView.cx - viewSize * 0.5, 0, WORLD_SIZE - viewSize);
    const y0 = clamp(mapView.cy - viewSize * 0.5, 0, WORLD_SIZE - viewSize);
    return {
      wx: clamp(x0 + nx * viewSize, 15, WORLD_SIZE - 15),
      wy: clamp(y0 + ny * viewSize, 15, WORLD_SIZE - 15)
    };
  }

  function renderTacticalMap(mctx, mw, mh, isBig) {
    const zoom = isBig ? mapView.zoom : 1.0;
    const viewSize = WORLD_SIZE / zoom;
    const vx0 = isBig ? clamp(mapView.cx - viewSize * 0.5, 0, WORLD_SIZE - viewSize) : 0;
    const vy0 = isBig ? clamp(mapView.cy - viewSize * 0.5, 0, WORLD_SIZE - viewSize) : 0;
    if (isBig) {
      mapView.cx = vx0 + viewSize * 0.5;
      mapView.cy = vy0 + viewSize * 0.5;
    }

    const sx = mw / WORLD_SIZE, sy = mh / WORLD_SIZE;
    mctx.save();
    mctx.fillStyle = "#1b2b1e";
    mctx.fillRect(0, 0, mw, mh);

    if (isBig && zoom > 1.01) {
      mctx.scale(zoom, zoom);
      mctx.translate(-vx0 * sx, -vy0 * sy);
    }

    // Река (с севера на юг)
    if (G.river) {
      mctx.fillStyle = "rgba(30, 110, 175, 0.65)";
      mctx.fillRect((G.river.x - G.river.halfW) * sx, 0, G.river.halfW * 2 * sx, mh);
    }

    // Лесные тропинки
    if (G.trails) {
      mctx.save();
      mctx.strokeStyle = "rgba(195, 155, 95, 0.42)";
      mctx.lineWidth = (isBig ? 2.0 : 1.0) / zoom;
      mctx.setLineDash([4 / zoom, 3 / zoom]);
      for (const trl of G.trails) {
        mctx.beginPath();
        trl.pts.forEach((p, idx) => {
          if (idx === 0) mctx.moveTo(p.x * sx, p.y * sy);
          else mctx.lineTo(p.x * sx, p.y * sy);
        });
        mctx.closePath();
        mctx.stroke();
      }
      mctx.restore();
    }

    // Широкая асфальтовая трасса Р-280 + 8-пролётный мост!
    if (G.highwayR280 && G.bridge) {
      const hy = G.highwayR280.y * sy;
      mctx.strokeStyle = "#475569";
      mctx.lineWidth = (isBig ? 7 : 3.2) / Math.sqrt(zoom);
      mctx.beginPath(); mctx.moveTo(40 * sx, hy); mctx.lineTo((WORLD_SIZE - 40) * sx, hy); mctx.stroke();
      mctx.strokeStyle = "rgba(250, 204, 21, 0.72)";
      mctx.lineWidth = (isBig ? 1.2 : 0.8) / zoom;
      mctx.beginPath(); mctx.moveTo(40 * sx, hy); mctx.lineTo((WORLD_SIZE - 40) * sx, hy); mctx.stroke();

      for (const sp of G.bridge.spans) {
        const r = sp.alive ? (sp.hp / (sp.maxHp || 200)) : 0;
        mctx.fillStyle = !sp.alive ? "#ef4444" : (r > 0.75 ? "#e2e8f0" : (r > 0.50 ? "#facc15" : (r > 0.25 ? "#fb923c" : "#f97316")));
        mctx.fillRect(sp.x0 * sx, hy - (isBig ? 4.5 : 2.2), (sp.x1 - sp.x0) * sx - 0.5, isBig ? 9 : 4.4);
      }

      if (isBig) {
        const remSp = G.bridge.spans.filter(s => s.alive).length;
        const brPct = getBridgeHealthPercent();
        mctx.fillStyle = "#fef08a";
        mctx.font = `bold ${Math.max(5, Math.round(11 / zoom))}px sans-serif`;
        mctx.fillText("ТРАССА Р-280 (МИНЫ + FPV)", 120 * sx, hy - 8 / zoom);
        mctx.fillText(`МОСТ (${remSp}/8 • ${brPct}%)`, G.bridge.cx * sx - 36 / zoom, hy - 10 / zoom);
      }
    }

    // Мины на Р-280
    if (G.mines && isBig) {
      mctx.fillStyle = "rgba(250, 204, 21, 0.85)";
      for (const mn of G.mines) {
        if (!mn.alive) continue;
        mctx.beginPath(); mctx.arc(mn.x * sx, mn.y * sy, 2.2 / Math.sqrt(zoom), 0, Math.PI * 2); mctx.fill();
      }
    }

    // Жилые дома и сёла
    if (G.buildings) {
      for (const bld of G.buildings) {
        const aliveF = bld.floors.some(f => f.alive);
        mctx.fillStyle = aliveF ? (bld.kind === "apartment" ? "#cbd5e1" : "#94a3b8") : "#44403c";
        const sz = isBig ? (bld.kind === "apartment" ? 4.5 : 3) : 1.8;
        mctx.fillRect(bld.x * sx - sz * 0.5, bld.y * sy - sz * 0.5, sz, sz);
      }
    }

    // Бетонные укрытия от дронов
    if (G.shelters) {
      for (const sh of G.shelters) {
        mctx.fillStyle = "#14b8a6";
        const sz = isBig ? 6 : 3;
        mctx.fillRect(sh.x * sx - sz * 0.5, sh.y * sy - sz * 0.5, sz, sz);
      }
    }

    // Дороги
    mctx.strokeStyle = "rgba(180, 155, 110, 0.35)";
    mctx.lineWidth = (isBig ? 3 : 1.5) / zoom;
    for (const rd of G.roads) {
      mctx.beginPath(); mctx.moveTo(rd.x1 * sx, rd.y1 * sy); mctx.lineTo(rd.x2 * sx, rd.y2 * sy); mctx.stroke();
    }

    // Окопы
    for (const tr of G.trenches) {
      mctx.fillStyle = tr.isMain ? "#22c55e" : "#4ade80";
      mctx.beginPath();
      mctx.arc(tr.x * sx, tr.y * sy, (isBig ? (tr.isMain ? 8 : 5.5) : (tr.isMain ? 4.5 : 3)) / Math.sqrt(zoom), 0, Math.PI * 2);
      mctx.fill();
      if (isBig) {
        mctx.fillStyle = "#bbf7d0";
        mctx.font = `bold ${Math.max(5, Math.round(10 / zoom))}px sans-serif`;
        mctx.fillText(tr.isMain ? "ГЛАВНЫЙ ОКОП" : (tr.isFpvBase ? "ОКОП FPV" : "ОКОП"), tr.x * sx + 9 / zoom, tr.y * sy + 3 / zoom);
      }
    }

    // Все 4 ВИЛЛЫ
    for (const v of G.villas) {
      for (const s of v.sectors) {
        mctx.fillStyle = s.alive ? "#f59e0b" : "#44403c";
        const sz = isBig ? 5.5 : 2.6;
        mctx.fillRect(s.x * sx - sz * 0.5, s.y * sy - sz * 0.5, sz, sz);
      }
    }

    // Туман войны (прячет неразведанное!)
    mctx.drawImage(fogCanvas, 0, 0, mw, mh);

    // ЕДИНСТВЕННЫЙ ХАММАМ (всегда виден на карте как сейф-зона!)
    if (G.hammam) {
      const hx = G.hammam.x * sx, hy = G.hammam.y * sy;
      mctx.fillStyle = "#2dd4bf";
      mctx.strokeStyle = "#fde047";
      mctx.lineWidth = (isBig ? 2.2 : 1.3) / zoom;
      const hsz = (isBig ? 9.5 : 5) / Math.sqrt(zoom);
      mctx.fillRect(hx - hsz * 0.5, hy - hsz * 0.5, hsz, hsz);
      mctx.strokeRect(hx - hsz * 0.5, hy - hsz * 0.5, hsz, hsz);
      if (isBig) {
        mctx.fillStyle = "#99f6e4";
        mctx.font = `bold ${Math.max(5, Math.round(10 / zoom))}px sans-serif`;
        mctx.fillText(G.hammam.sneakersTaken ? "🧖 ХАММАМ (СЕЙФ)" : "🧖 ХАММАМ (👟 ×2)", hx + 8 / zoom, hy + 3 / zoom);
      }
    }

    // АРТИЛЛЕРИЙСКАЯ ПУШКА НА БАЗЕ
    if (G.artillery) {
      const ax = G.artillery.x * sx, ay = G.artillery.y * sy;
      mctx.fillStyle = G.artillery.alive ? "#fb923c" : "#57534e";
      mctx.strokeStyle = G.artillery.alive ? "#ef4444" : "#1c1917";
      mctx.lineWidth = (isBig ? 2 : 1.2) / zoom;
      mctx.beginPath(); mctx.arc(ax, ay, (isBig ? 6 : 3.2) / Math.sqrt(zoom), 0, Math.PI * 2); mctx.fill(); mctx.stroke();
      if (isBig) {
        mctx.fillStyle = G.artillery.alive ? "#fed7aa" : "#a8a29e";
        mctx.font = `bold ${Math.max(5, Math.round(9.5 / zoom))}px sans-serif`;
        mctx.fillText(G.artillery.alive ? `💥 АРТА (${G.artillery.shellsLoaded}/${G.artillery.maxShells})` : "💥 АРТА (СЛОМАНА)", ax + 7 / zoom, ay + 3 / zoom);
      }
    }

    // Летящие снаряды артиллерии + круги зоны поражения!
    if (G.artilleryShells) {
      for (const sh of G.artilleryShells) {
        mctx.strokeStyle = "rgba(239, 68, 68, 0.85)";
        mctx.lineWidth = (isBig ? 2 : 1.2) / zoom;
        mctx.beginPath(); mctx.arc(sh.tx * sx, sh.ty * sy, 38 * sx, 0, Math.PI * 2); mctx.stroke();
        mctx.fillStyle = "#fde047";
        mctx.beginPath(); mctx.arc(sh.x * sx, sh.y * sy, (isBig ? 4 : 2.5) / Math.sqrt(zoom), 0, Math.PI * 2); mctx.fill();
      }
    }

    // ПОМЕТКА РИЛ БАЗЫ МЕЛЛСТРОЯ
    if (G.realVillaFound) {
      const rvx = G.realVilla.x * sx, rvy = G.realVilla.y * sy;
      const pulseR = ((isBig ? 16 : 9) + Math.sin(G.time * 6) * (isBig ? 4 : 2)) / Math.sqrt(zoom);
      mctx.save();
      mctx.strokeStyle = "#fde047";
      mctx.lineWidth = (isBig ? 2.8 : 2) / zoom;
      mctx.beginPath(); mctx.arc(rvx, rvy, pulseR, 0, Math.PI * 2); mctx.stroke();
      mctx.strokeStyle = "#ef4444";
      mctx.lineWidth = (isBig ? 2 : 1.5) / zoom;
      mctx.beginPath(); mctx.arc(rvx, rvy, pulseR * 0.62, 0, Math.PI * 2); mctx.stroke();
      mctx.fillStyle = "#fde047";
      mctx.font = `bold ${Math.max(5, Math.round((isBig ? 11 : 8.5) / Math.sqrt(zoom)))}px sans-serif`;
      mctx.textAlign = "center";
      mctx.fillText(isBig ? `👑 РИЛ БАЗА (${G.realVilla.sectors.filter(s => s.alive).length}/7)` : "👑 РИЛ БАЗА", rvx, rvy - pulseR - 4 / zoom);
      mctx.restore();
    }

    // Склад еды + дропы еды
    if (G.baseFood) {
      const bfx = G.baseFood.x * sx, bfy = G.baseFood.y * sy;
      mctx.fillStyle = G.baseFood.rations > 0 ? "#f59e0b" : "#78716c";
      const bsz = (isBig ? 7 : 3.6) / Math.sqrt(zoom);
      mctx.fillRect(bfx - bsz * 0.5, bfy - bsz * 0.5, bsz, bsz);
    }
    for (const fd of G.foodDrops) {
      mctx.fillStyle = "#fb923c";
      mctx.beginPath(); mctx.arc(fd.x * sx, fd.y * sy, (isBig ? 4.5 : 2.6) / Math.sqrt(zoom), 0, Math.PI * 2); mctx.fill();
    }

    // Своя техника
    for (const v of G.vehicles) {
      if (!v.alive) continue;
      mctx.fillStyle = "#60a5fa";
      const sz = (isBig ? 8 : 4.5) / Math.sqrt(zoom);
      mctx.fillRect(v.x * sx - sz * 0.5, v.y * sy - sz * 0.5, sz, sz);
    }

    // Вражеская техника и вояки: ПРИ ПРИБЛИЖЕНИИ КАРТЫ (zoom >= 1.6) ВОЯКИ ПОМЕЧАЮТСЯ АВТОМАТИЧЕСКИ!
    const zoomRecon = isBig && zoom >= 1.6;
    for (const ev of G.enemyVehicles) {
      if (!ev.alive) continue;
      if (ev.spottedTimer <= 0 && !zoomRecon) continue;
      const sz = (isBig ? (ev.kind === "tank" ? 9 : 7) : (ev.kind === "tank" ? 5 : 3.8)) / Math.sqrt(zoom);
      mctx.fillStyle = "#dc2626";
      mctx.fillRect(ev.x * sx - sz * 0.5, ev.y * sy - sz * 0.5, sz, sz);
      mctx.strokeStyle = "#38bdf8";
      mctx.lineWidth = 1.3 / zoom;
      mctx.strokeRect(ev.x * sx - sz * 0.5, ev.y * sy - sz * 0.5, sz, sz);
      if (zoomRecon) {
        mctx.fillStyle = "#fecaca";
        mctx.font = `bold ${Math.max(4, Math.round(9 / zoom))}px monospace`;
        mctx.fillText(ev.name, ev.x * sx + 6 / zoom, ev.y * sy + 3 / zoom);
      }
    }

    for (const en of G.enemies) {
      if (en.spottedTimer <= 0 && !zoomRecon) continue;
      const ex = en.x * sx, ey = en.y * sy;
      mctx.fillStyle = en.type === "logistician" ? "#fb923c" : "#ef4444";
      mctx.beginPath(); mctx.arc(ex, ey, (isBig ? 3.8 : 2.1) / Math.sqrt(zoom), 0, Math.PI * 2); mctx.fill();
      if (zoomRecon) {
        mctx.strokeStyle = "rgba(254, 202, 202, 0.85)";
        mctx.lineWidth = 1.1 / zoom;
        mctx.beginPath(); mctx.arc(ex, ey, 6.2 / zoom, 0, Math.PI * 2); mctx.stroke();
        if (zoom >= 2.2) {
          mctx.fillStyle = en.type === "logistician" ? "#fed7aa" : "#fca5a5";
          mctx.font = `bold ${Math.max(3.5, Math.round(8.5 / zoom))}px monospace`;
          mctx.fillText(en.type === "logistician" ? "ЛОГИСТ" : "ВОЯКА", ex + 6 / zoom, ey + 2.5 / zoom);
        }
      }
    }

    for (const ed of G.enemyDrones) {
      mctx.fillStyle = "#ff2222";
      mctx.beginPath(); mctx.arc(ed.x * sx, ed.y * sy, (isBig ? 5 : 3.2) / Math.sqrt(zoom), 0, Math.PI * 2); mctx.fill();
    }
    if (G.shaheds) {
      for (const sh of G.shaheds) {
        mctx.fillStyle = "#facc15";
        mctx.strokeStyle = "#dc2626";
        mctx.lineWidth = 2 / zoom;
        mctx.beginPath(); mctx.arc(sh.x * sx, sh.y * sy, (isBig ? 7 : 4.5) / Math.sqrt(zoom), 0, Math.PI * 2); mctx.fill(); mctx.stroke();
      }
    }

    // Штурмовики пешком
    for (const tr of G.troopers) {
      if (!tr.alive || tr.inVehicleId) continue;
      mctx.fillStyle = "#84cc16";
      mctx.beginPath(); mctx.arc(tr.x * sx, tr.y * sy, (isBig ? 4.5 : 2.6) / Math.sqrt(zoom), 0, Math.PI * 2); mctx.fill();
    }

    // Маркер маршрута
    if (G.waypoint) {
      const wx = G.waypoint.x * sx, wy = G.waypoint.y * sy;
      mctx.strokeStyle = "#facc15"; mctx.lineWidth = 2 / zoom;
      mctx.beginPath(); mctx.arc(wx, wy, (isBig ? 7 : 4) / Math.sqrt(zoom), 0, Math.PI * 2); mctx.stroke();
      if (isBig) {
        const u = getActiveHumanUnit();
        const distM = Math.round(dist2D(u.x, u.y, G.waypoint.x, G.waypoint.y));
        const sec = Math.round(distM / (WALK_SPEED * (G.hasSneakers ? 2 : 1)));
        mctx.fillStyle = "#fef08a"; mctx.font = `bold ${Math.max(5, Math.round(11 / zoom))}px sans-serif`;
        mctx.fillText(`${distM}м (~${Math.floor(sec/60)}м ${sec%60}с)`, wx + 10 / zoom, wy + 4 / zoom);
      }
    }

    // Камера игрока / дрона / техники
    const cam = getCamera();
    const px = cam.x * sx, py = cam.y * sy;
    mctx.fillStyle = "rgba(56, 189, 248, 0.28)";
    mctx.beginPath(); mctx.moveTo(px, py); mctx.arc(px, py, (isBig ? 26 : 15) / Math.sqrt(zoom), cam.yaw - 0.55, cam.yaw + 0.55); mctx.closePath(); mctx.fill();
    mctx.fillStyle = G.controlMode === "missile" ? "#f87171" : "#38bdf8";
    mctx.beginPath(); mctx.arc(px, py, (isBig ? 5 : 3.2) / Math.sqrt(zoom), 0, Math.PI * 2); mctx.fill();

    mctx.restore();
  }

  // ===================== ОБНОВЛЕНИЕ HUD =====================
  function updateVehicleHUD() {
    const veh = getActiveVehicle();
    if (!veh || G.controlMode !== "vehicle") {
      el.vehicleHud.classList.add("hidden");
      return;
    }
    el.vehicleHud.classList.remove("hidden");
    const hpPct = Math.max(0, Math.round((veh.hp / veh.maxHp) * 100));
    const cnt = veh.mountedTroopers.length;
    const ch = Math.round(calcAntiDroneChance(cnt) * 100);
    el.vehName.textContent = veh.name;
    el.vehHpText.textContent = `БРОНЯ: ${hpPct}%` + (veh.kind === "tank" ? (veh.cannonCd > 0 ? ` • ПЕРЕЗ ${veh.cannonCd.toFixed(1)}с` : " • ПУШКА ГОТОВА") : "");
    el.vehDefenseText.textContent = `🛡 ПВО: ${cnt}/${veh.maxTroopers} (сбитие FPV: ${ch}%)`;
    el.vehDefenseText.style.color = cnt === 0 ? "#f87171" : (cnt >= 4 ? "#4ade80" : "#facc15");
  }

  function updateHUD() {
    if (!G) return;
    const u = getActiveHumanUnit();
    const hpPct = clamp(Math.round(u.hp), 0, 100);
    el.hpBar.style.width = hpPct + "%"; el.hpVal.textContent = hpPct;
    const armPct = clamp(Math.round(u.armor || 0), 0, 100);
    el.armorBar.style.width = armPct + "%"; el.armorVal.textContent = armPct;

    // Индикатор бетонного укрытия от дронов / скрытности в кустах и траве!
    if (G.controlMode === "foot" && u && u.alive) {
      const inHm = isInHammam(u.x, u.y);
      const inSh = !inHm && getContainingShelter(u.x, u.y);
      const fol = (!inHm && !inSh) ? getFoliageConcealment(u) : null;
      if (inHm) {
        el.stealthBadge.textContent = "🧖 В ХАММАМЕ (СЕЙФ-ЗОНА • ОРУЖИЕ СДАНО • 0 УРОНА)";
        el.stealthBadge.className = "stealth-badge hammam";
      } else if (inSh) {
        el.stealthBadge.textContent = "🛡 В БЕТОННОМ УКРЫТИИ (ЗАЩИТА ОТ ДРОНОВ И ШАХЕДА)";
        el.stealthBadge.className = "stealth-badge bunker";
      } else if (fol === "bush") {
        el.stealthBadge.textContent = "🌿 СКРЫТ В КУСТАХ (ВРАГИ НЕ ВИДЯТ)";
        el.stealthBadge.className = "stealth-badge";
      } else if (fol === "grass") {
        el.stealthBadge.textContent = "🌾 СКРЫТ В ВЫСОКОЙ ТРАВЕ";
        el.stealthBadge.className = "stealth-badge";
      } else {
        el.stealthBadge.classList.add("hidden");
      }
    } else {
      el.stealthBadge.classList.add("hidden");
    }
    const foodPct = Math.round(G.food);
    el.foodBar.style.width = foodPct + "%"; el.foodVal.textContent = foodPct + "%";
    el.foodResVal.textContent = `🎒${G.foodReserve}`;
    el.eatDockTag.textContent = `🎒${G.foodReserve} шт`;
    const heatPct = Math.round(G.heat);
    el.heatBar.style.width = heatPct + "%"; el.heatVal.textContent = heatPct + "%";

    el.ptsVal.textContent = G.points;
    el.ammoVal.textContent = `${u.mag}/${u.reserve}`;
    const aliveReal = G.realVilla.sectors.filter(s => s.alive).length;
    el.villaVal.textContent = `${aliveReal}/7`;

    if (G.controlMode === "drone_analog") {
      el.modeBadge.textContent = `🛸 АНАЛОГОВЫЙ ДРОН (РЭБ ${Math.round(G.activeDrone.ewNoise * 100)}%)`;
    } else if (G.controlMode === "drone_drop") {
      el.modeBadge.textContent = `💣 ДРОН СО СБРОСОМ (БОМБЫ: ${G.activeDrone ? G.activeDrone.bombs : 0}/3)`;
    } else if (G.controlMode === "drone_fiber") {
      el.modeBadge.textContent = "⚡ ОПТОВОЛОКОННЫЙ ДРОН (0% ПОМЕХ)";
    } else if (G.controlMode === "drone_nosignal") {
      el.modeBadge.textContent = "📡 NO SIGNAL — ПОТЕРЯ СВЯЗИ С ДРОНОМ";
    } else if (G.controlMode === "missile") {
      el.modeBadge.textContent = "🚀 БАЛЛИСТИЧЕСКАЯ РАКЕТА (5 FPS)";
    } else if (G.controlMode === "vehicle") {
      const v = getActiveVehicle();
      el.modeBadge.textContent = v ? `${v.name} — В БОЮ (ОСТОРОЖНО FPV!)` : "ТЕХНИКА";
    } else {
      const tr = getContainingTrench(u.x, u.y);
      el.modeBadge.textContent = `${u.name.toUpperCase()} — ${tr ? tr.name.toUpperCase() : "В ПОЛЕ"}`;
    }

    if (G.mellstroy.captured) {
      const dBase = Math.round(dist2D(u.x, u.y, MAIN_TRENCH.x, MAIN_TRENCH.y));
      el.objectiveText.textContent = `🔗 Куб Меллстроя в плену! Доставь в главный окоп: ${dBase}м`;
    } else if (G.realVillaFound) {
      const dV = Math.round(dist2D(u.x, u.y, G.realVilla.x, G.realVilla.y));
      const eta = Math.round(dV / WALK_SPEED);
      el.objectiveText.textContent = `👑 Рил база найдена: ${dV}м (~${Math.floor(eta/60)}м ${eta%60}с) • Возьми Меллстроя в плен [E] или снеси 7/7!`;
    } else {
      el.objectiveText.textContent = "Разведай 4 одинаковые виллы — найди 3D Куб Меллстроя, и база отметится на карте!";
    }

    const ctxAct = getAvailableContextAction();
    if (ctxAct) {
      el.contextActionBtn.textContent = ctxAct.label;
      el.contextActionBtn.className = "context-btn " + ctxAct.cls;
    } else {
      el.contextActionBtn.classList.add("hidden");
    }

    el.analogCountTag.textContent = `${G.analogDrones} шт`;
    el.fiberCountTag.textContent = `${G.fiberDrones} шт`;
    el.dropCountTag.textContent = `${G.dropDrones} шт`;
    el.missileCountTag.textContent = `${G.missiles} шт`;
    const aliveTr = G.troopers.filter(t => t.alive).length;
    el.trooperCountTag.textContent = `${aliveTr} жив`;
  }

  function updateDockUI() {
    if (!G) return;
    el.btnUnitMain.classList.toggle("active", G.controlMode === "foot" && G.activeUnitId === "main");
    el.btnSwitchTrooper.classList.toggle("active", G.controlMode === "foot" && G.activeUnitId !== "main");
    el.btnLaunchAnalog.classList.toggle("active", G.controlMode === "drone_analog");
    el.btnLaunchFiber.classList.toggle("active", G.controlMode === "drone_fiber");
    el.btnLaunchDrop.classList.toggle("active", G.controlMode === "drone_drop");
    el.btnLaunchMissile.classList.toggle("active", G.controlMode === "missile");
  }

  function updateMobileActionVisibility() {
    if (!G) return;
    const isDrone = G.controlMode === "drone_analog" || G.controlMode === "drone_fiber" || G.controlMode === "drone_drop";
    const isMissile = G.controlMode === "missile";
    const isVeh = G.controlMode === "vehicle";
    const isNoSig = G.controlMode === "drone_nosignal";
    el.droneAltBtns.classList.toggle("hidden", !isDrone);
    el.footMobBtns.classList.toggle("hidden", isDrone || isMissile || isVeh || isNoSig);
    el.btnMobFireLeft.classList.toggle("hidden", isNoSig);
    updateDroneHUD();
    el.btnMobFire.textContent = (G.controlMode === "drone_drop") ? "СБРОС" : (isDrone ? "ПОДРЫВ" : (isMissile ? "УСКОР." : (isVeh ? "ПУШКА" : "ОГОНЬ")));
  }

  function updateShopUI() {
    if (!G) return;
    el.shopPtsVal.textContent = G.points;
    const prices = { armor: 20, trooper: 5, analog: 10, fiber: 15, drop: 20, artillery: 50, car: 25, tank: 60, missile: 100 };
    document.querySelectorAll(".buy-btn").forEach(btn => {
      btn.disabled = G.points < prices[btn.dataset.buy];
    });
    const alive = G.troopers.filter(t => t.alive);
    if (alive.length === 0) {
      el.trooperList.innerHTML = "Пока нет купленных штурмовиков";
    } else {
      el.trooperList.innerHTML = "";
      alive.forEach(tr => {
        const b = document.createElement("button");
        b.className = "trooper-chip";
        b.textContent = tr.inVehicleId
          ? `${tr.name} (на ПВО-обороне техники)`
          : `${tr.name} (HP ${Math.round(tr.hp)}) — от 1 лица`;
        b.disabled = !!tr.inVehicleId;
        b.onclick = () => { closeAllModals(); switchUnit(tr.id); };
        el.trooperList.appendChild(b);
      });
    }
  }

  function openShop() {
    if (!G || G.over) return;
    if (document.pointerLockElement) document.exitPointerLock();
    el.mapModal.classList.add("hidden");
    updateShopUI();
    el.shopModal.classList.remove("hidden");
    G.paused = true;
  }

  function openBigMap() {
    if (!G || G.over) return;
    if (document.pointerLockElement) document.exitPointerLock();
    el.shopModal.classList.add("hidden");
    el.mapStatsText.textContent = `Открыто карты: ${computeFogPercent()}%`;
    el.mapModal.classList.remove("hidden");
    updateMapToolbarUI();
    renderTacticalMap(bigMapCtx, bigMapCanvas.width, bigMapCanvas.height, true);
  }

  function closeAllModals() {
    el.shopModal.classList.add("hidden");
    el.mapModal.classList.add("hidden");
    if (G) G.paused = false;
  }

  // ===================== ОБРАБОТЧИКИ ВВОДА (ПК + ТЕЛЕФОН) =====================
  function applyLookDelta(dx, dy) {
    if (!G || G.over || G.paused) return;
    const sens = (G.controlMode === "foot" && input.ads) ? 0.0018 : 0.0031;
    if (G.controlMode === "foot") {
      const u = getActiveHumanUnit();
      u.yaw = normAngle(u.yaw + dx * sens);
      u.pitch = clamp(u.pitch - dy * sens, -0.95, 0.85);
    } else if (G.controlMode === "vehicle") {
      const v = getActiveVehicle();
      if (v) v.turretYaw = normAngle(v.turretYaw + dx * sens);
    } else if (G.controlMode === "drone_analog" || G.controlMode === "drone_fiber" || G.controlMode === "drone_drop") {
      G.activeDrone.yaw = normAngle(G.activeDrone.yaw + dx * sens);
      G.activeDrone.pitch = clamp(G.activeDrone.pitch - dy * sens, -1.35, 0.55);
    } else if (G.controlMode === "missile") {
      G.activeMissile.yaw = normAngle(G.activeMissile.yaw + dx * sens * 0.8);
    }
  }

  let lastTouchEventMs = 0;
  let lastTapTime = 0, lastTapX = 0, lastTapY = 0;
  let lastClickTime = 0, lastClickX = 0, lastClickY = 0;

  window.addEventListener("keydown", e => {
    if (e.code === "Space") e.preventDefault();
    keys[e.code] = true;
    if (!G || G.over) return;
    if (e.code === "KeyM") {
      if (el.mapModal.classList.contains("hidden")) openBigMap(); else closeAllModals();
    } else if (e.code === "KeyB") {
      if (el.shopModal.classList.contains("hidden")) openShop(); else closeAllModals();
    } else if (e.code === "Escape") {
      closeAllModals();
    } else if (e.code === "KeyE" && (G.controlMode === "foot" || G.controlMode === "vehicle")) {
      performContextAction();
    } else if (e.code === "KeyV") {
      const veh = getActiveVehicle() || G.vehicles.find(v => v.alive && dist2D(v.x, v.y, getActiveHumanUnit().x, getActiveHumanUnit().y) < 18);
      if (veh) mountNearbyTroopers(veh);
    } else if (e.code === "KeyR" && G.controlMode === "foot") {
      startReload(getActiveHumanUnit());
    } else if (e.code === "KeyH") {
      eatFromReserve();
    } else if (e.code === "KeyC") {
      toggleDroneDriftMode();
    } else if (e.code === "KeyT") {
      toggleAutoLockCrosshair();
    } else if (e.code === "Digit1") {
      switchUnit("main");
    } else if (e.code === "Digit2") {
      switchUnit("next_trooper");
    } else if (e.code === "Digit3") {
      launchDrone("drop");
    } else if (e.code === "KeyF") {
      launchDrone(false);
    } else if (e.code === "KeyG") {
      launchDrone(true);
    } else if (e.code === "KeyX") {
      launchBallisticMissile();
    } else if (e.code === "KeyP") {
      toggleFullscreen();
    }
  });

  window.addEventListener("keyup", e => { keys[e.code] = false; });

  // ===== МЫШЬ (ПК) + ДВОЙНОЙ КЛИК НА ЦЕЛЬ ДЛЯ АВТОНАВОДКИ ДРОНА =====
  glCanvas.addEventListener("contextmenu", e => e.preventDefault());
  glCanvas.addEventListener("mousedown", e => {
    if (performance.now() - lastTouchEventMs < 750) return;
    if (!G || G.over || G.paused) return;
    window.SFX.init();
    if (!isTouchDevice && !document.pointerLockElement && glCanvas.requestPointerLock) {
      glCanvas.requestPointerLock();
    }

    if (e.button === 0) {
      // Двойной клик по цели в режиме FPV-дрона -> АВТОНАВОДКА (вместо подрыва!)
      const isDrone = G.controlMode === "drone_analog" || G.controlMode === "drone_fiber" || G.controlMode === "drone_drop";
      if (isDrone) {
        const now = performance.now();
        const rect = glCanvas.getBoundingClientRect();
        const sx = (document.pointerLockElement === glCanvas)
          ? ovCanvas.width * 0.5
          : (e.clientX - rect.left) * (ovCanvas.width / Math.max(1, rect.width));
        const sy = (document.pointerLockElement === glCanvas)
          ? ovCanvas.height * 0.5
          : (e.clientY - rect.top) * (ovCanvas.height / Math.max(1, rect.height));
        if (now - lastClickTime < 360 && Math.hypot(sx - lastClickX, sy - lastClickY) < 95) {
          lastClickTime = 0;
          if (tryLockDroneTargetAtScreen(sx, sy, 105)) return;
        }
        lastClickTime = now; lastClickX = sx; lastClickY = sy;
      }
      input.fire = true;
      input.draggingMouse = true;
      input.lastMouseX = e.clientX;
      input.lastMouseY = e.clientY;
    } else if (e.button === 2) {
      if ((G.controlMode === "drone_analog" || G.controlMode === "drone_fiber" || G.controlMode === "drone_drop") && G.activeDrone && G.activeDrone.lockTarget) {
        G.activeDrone.lockTarget = null;
        showToast("Автонаводка сброшена", 1.2);
        updateDroneHUD();
      } else {
        input.ads = true;
      }
    }
  });

  window.addEventListener("mouseup", e => {
    if (performance.now() - lastTouchEventMs < 750) return;
    if (e.button === 0) { input.fire = false; input.draggingMouse = false; }
    if (e.button === 2) { input.ads = false; }
  });

  window.addEventListener("mousemove", e => {
    if (performance.now() - lastTouchEventMs < 750) return;
    if (!G || G.over || G.paused) return;
    if (document.pointerLockElement === glCanvas) {
      applyLookDelta(e.movementX, e.movementY);
    } else if (input.draggingMouse) {
      applyLookDelta(e.clientX - input.lastMouseX, e.clientY - input.lastMouseY);
      input.lastMouseX = e.clientX; input.lastMouseY = e.clientY;
    }
  });

  // ===== ЕДИНЫЙ ГЛОБАЛЬНЫЙ МУЛЬТИТАЧ-КОНТРОЛЛЕР (ХОДЬБА + ПОВОРОТ КАМЕРЫ + СТРЕЛЬБА ОДНОВРЕМЕННО!) =====
  const activeTouches = new Map(); // touch.identifier -> { role, lastX, lastY }

  function isVisibleElem(elem) {
    if (!elem || elem.classList.contains("hidden")) return false;
    const r = elem.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function pointInRect(x, y, elem, pad = 10) {
    if (!isVisibleElem(elem)) return false;
    const r = elem.getBoundingClientRect();
    return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
  }

  function handleJoyMove(cx0, cy0) {
    const rect = el.joyZone.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5, cy = rect.top + rect.height * 0.5;
    const maxR = 44;
    let dx = cx0 - cx, dy = cy0 - cy;
    const d = Math.hypot(dx, dy);
    if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
    input.joyX = dx / maxR; input.joyY = dy / maxR;
    el.joyStick.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }

  function resetJoy() {
    input.joyX = 0; input.joyY = 0; input.joyTouchId = null;
    el.joyStick.style.transform = "translate(-50%, -50%)";
  }

  function syncTouchInputs() {
    let anyFire = false, anyUp = false, anyDown = false, anySprint = false, anyJoy = false;
    for (const st of activeTouches.values()) {
      if (st.role === "fire") anyFire = true;
      else if (st.role === "altUp") anyUp = true;
      else if (st.role === "altDown") anyDown = true;
      else if (st.role === "sprint") anySprint = true;
      else if (st.role === "joy") anyJoy = true;
    }
    input.fire = anyFire;
    input.altUp = anyUp;
    input.altDown = anyDown;
    input.sprint = anySprint;
    if (!anyJoy) resetJoy();
  }

  function isInteractiveUIElement(target) {
    if (!target || !target.closest) return false;
    // Не перехватываем клики по меню, магазину, карте, доку, стриму, кнопкам клика (прицел/перезарядка/контекст/панель техники и дрона)
    return !!target.closest(".overlay-screen, .modal-backdrop, .quick-dock, .minimap-box, .stream-widget, .vehicle-hud, .drone-hud, .right-utility-btns, .context-btn, #foodPillBtn, #btnMobAim, #btnMobReload, #btnReturnBase");
  }

  document.addEventListener("touchstart", e => {
    if (!G || G.over || G.paused) return;
    lastTouchEventMs = performance.now();

    // Проверим каждую новую точку касания отдельно!
    let handledAny = false;
    const touchUIOn = el.mobileControls.classList.contains("visible");

    for (const t of e.changedTouches) {
      const x = t.clientX, y = t.clientY;
      // 1. Сначала проверяем игровые кнопки удержания (даже если палец задел край кнопки!)
      if (touchUIOn && (pointInRect(x, y, el.btnMobFire, 14) || pointInRect(x, y, el.btnMobFireLeft, 12))) {
        activeTouches.set(t.identifier, { role: "fire", lastX: x, lastY: y });
        window.SFX.init();
        handledAny = true;
        continue;
      }
      if (touchUIOn && pointInRect(x, y, el.joyZone, 10)) {
        // Если уже есть другой палец на джойстике, не перезаписываем
        let hasJoy = false;
        for (const st of activeTouches.values()) if (st.role === "joy") hasJoy = true;
        if (!hasJoy) {
          activeTouches.set(t.identifier, { role: "joy", lastX: x, lastY: y });
          input.joyTouchId = t.identifier;
          handleJoyMove(x, y);
          handledAny = true;
          continue;
        }
      }
      if (touchUIOn && pointInRect(x, y, el.btnAltUp, 8)) {
        activeTouches.set(t.identifier, { role: "altUp", lastX: x, lastY: y });
        handledAny = true; continue;
      }
      if (touchUIOn && pointInRect(x, y, el.btnAltDown, 8)) {
        activeTouches.set(t.identifier, { role: "altDown", lastX: x, lastY: y });
        handledAny = true; continue;
      }
      if (touchUIOn && pointInRect(x, y, el.btnMobSprint, 8)) {
        activeTouches.set(t.identifier, { role: "sprint", lastX: x, lastY: y });
        handledAny = true; continue;
      }

      // 2. Если нажали по обычной кнопке интерфейса (магазин, карта, прицел и т.д.) — пропускаем обычный click
      if (isInteractiveUIElement(t.target)) continue;

      // 3. Иначе это поворот камеры (look) + проверка ДВОЙНОГО ТАПА для АВТОНАВОДКИ в режиме дрона!
      window.SFX.init();
      activeTouches.set(t.identifier, { role: "look", lastX: x, lastY: y });
      handledAny = true;

      if (G.controlMode === "drone_analog" || G.controlMode === "drone_fiber" || G.controlMode === "drone_drop") {
        const now = performance.now();
        const rect = glCanvas.getBoundingClientRect();
        const sx = (x - rect.left) * (ovCanvas.width / Math.max(1, rect.width));
        const sy = (y - rect.top) * (ovCanvas.height / Math.max(1, rect.height));
        if (now - lastTapTime < 380 && Math.hypot(sx - lastTapX, sy - lastTapY) < 110) {
          lastTapTime = 0;
          tryLockDroneTargetAtScreen(sx, sy, 115);
        } else {
          lastTapTime = now; lastTapX = sx; lastTapY = sy;
        }
      }
    }

    if (handledAny) {
      e.preventDefault();
      syncTouchInputs();
    }
  }, { passive: false });

  document.addEventListener("touchmove", e => {
    if (!G || G.over || G.paused) return;
    lastTouchEventMs = performance.now();
    let handledAny = false;

    for (const t of e.changedTouches) {
      const st = activeTouches.get(t.identifier);
      if (!st) continue;
      handledAny = true;
      const x = t.clientX, y = t.clientY;
      if (st.role === "joy") {
        handleJoyMove(x, y);
      } else if (st.role === "look") {
        applyLookDelta((x - st.lastX) * 1.48, (y - st.lastY) * 1.48);
      } else if (st.role === "fire") {
        // Во время удержания кнопки ОГОНЬ можно одновременно поворачивать прицел тем же пальцем!
        applyLookDelta((x - st.lastX) * 1.32, (y - st.lastY) * 1.32);
      }
      st.lastX = x; st.lastY = y;
    }

    if (handledAny) e.preventDefault();
  }, { passive: false });

  const handleGlobalTouchEnd = e => {
    lastTouchEventMs = performance.now();
    let removedAny = false;
    for (const t of e.changedTouches) {
      if (activeTouches.delete(t.identifier)) removedAny = true;
    }
    // Надёжная сверка с реально оставшимися на экране пальцами e.touches (ничего не залипнет!)
    if (e.touches) {
      const aliveIds = new Set();
      for (const t of e.touches) aliveIds.add(t.identifier);
      for (const id of Array.from(activeTouches.keys())) {
        if (!aliveIds.has(id)) { activeTouches.delete(id); removedAny = true; }
      }
    }
    if (removedAny) syncTouchInputs();
  };
  document.addEventListener("touchend", handleGlobalTouchEnd, { passive: false });
  document.addEventListener("touchcancel", handleGlobalTouchEnd, { passive: false });

  // Мышиный фоллбэк на мобильные кнопки (если пользователь на ПК включил экранные кнопки 📱)
  function bindDesktopBtnFallback(btn, onDown, onUp) {
    if (!btn) return;
    btn.addEventListener("mousedown", e => {
      if (performance.now() - lastTouchEventMs < 750) return;
      e.preventDefault(); window.SFX.init(); onDown();
    });
    btn.addEventListener("mouseup", () => { if (performance.now() - lastTouchEventMs >= 750) onUp(); });
    btn.addEventListener("mouseleave", () => { if (performance.now() - lastTouchEventMs >= 750) onUp(); });
  }
  bindDesktopBtnFallback(el.btnMobFire, () => { input.fire = true; }, () => { input.fire = false; });
  bindDesktopBtnFallback(el.btnMobFireLeft, () => { input.fire = true; }, () => { input.fire = false; });
  bindDesktopBtnFallback(el.btnAltUp, () => { input.altUp = true; }, () => { input.altUp = false; });
  bindDesktopBtnFallback(el.btnAltDown, () => { input.altDown = true; }, () => { input.altDown = false; });
  bindDesktopBtnFallback(el.btnMobSprint, () => { input.sprint = true; }, () => { input.sprint = false; });

  el.btnMobAim.addEventListener("click", () => {
    input.ads = !input.ads;
    el.btnMobAim.classList.toggle("active", input.ads);
  });
  el.btnMobReload.addEventListener("click", () => { if (G && G.controlMode === "foot") startReload(getActiveHumanUnit()); });
  el.btnReturnBase.addEventListener("click", () => { if (G) abandonDrone(); });

  el.btnToggleTouch.addEventListener("click", () => {
    touchControlsEnabled = !touchControlsEnabled;
    el.mobileControls.classList.toggle("visible", touchControlsEnabled);
  });

  // UI кнопки
  el.diffSelector.addEventListener("click", e => {
    const btn = e.target.closest(".diff-btn");
    if (!btn) return;
    selectedDiff = btn.dataset.diff;
    el.diffSelector.querySelectorAll(".diff-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
  });

  el.btnStartGame.addEventListener("click", () => {
    window.SFX.init();
    if (isTouchDevice && !isFullscreenActive()) {
      enterFullscreen();
    }
    el.startScreen.classList.add("hidden");
    el.hud.classList.remove("hidden");
    el.mobileControls.classList.toggle("visible", touchControlsEnabled);
    if (window.innerWidth < 540 || window.innerHeight < 500) {
      el.streamWidget.classList.add("minimized");
      el.btnToggleStream.textContent = "+";
    }
    resizeCanvases(true);
    createGame(selectedDiff);
    updateMobileActionVisibility();
    updateVehicleHUD();
    scheduleResizeBurst();
  });

  el.btnRestart.addEventListener("click", () => {
    el.endScreen.classList.add("hidden");
    el.startScreen.classList.remove("hidden");
  });

  el.minimapBox.addEventListener("click", openBigMap);
  el.btnCloseMap.addEventListener("click", closeAllModals);
  el.btnCloseShop.addEventListener("click", closeAllModals);
  el.contextActionBtn.addEventListener("click", performContextAction);

  el.btnMountNearby.addEventListener("click", () => { const v = getActiveVehicle(); if (v) mountNearbyTroopers(v); });
  el.btnQuickBuyMount.addEventListener("click", quickBuyMountTrooper);
  el.btnExitVehicle.addEventListener("click", () => exitVehicle(false));

  el.streamToggleHeader.addEventListener("click", () => {
    const min = el.streamWidget.classList.toggle("minimized");
    el.btnToggleStream.textContent = min ? "+" : "−";
  });

  el.btnUnitMain.addEventListener("click", () => switchUnit("main"));
  el.btnSwitchTrooper.addEventListener("click", () => switchUnit("next_trooper"));
  el.btnLaunchAnalog.addEventListener("click", () => launchDrone(false));
  el.btnLaunchFiber.addEventListener("click", () => launchDrone(true));
  el.btnLaunchDrop.addEventListener("click", () => launchDrone("drop"));
  el.btnDroneExit.addEventListener("click", () => { if (G) abandonDrone(); });
  el.btnLaunchMissile.addEventListener("click", () => launchBallisticMissile());
  el.btnEatReserve.addEventListener("click", eatFromReserve);
  el.foodPillBtn.addEventListener("click", eatFromReserve);
  el.btnDriftMode.addEventListener("click", toggleDroneDriftMode);
  el.btnAutoLock.addEventListener("click", toggleAutoLockCrosshair);
  el.btnOpenShop.addEventListener("click", openShop);
  el.btnMute.addEventListener("click", () => {
    const m = window.SFX.toggleMute();
    el.muteTag.textContent = m ? "ВЫКЛ" : "ВКЛ";
  });

  document.querySelectorAll(".buy-btn").forEach(btn => {
    btn.addEventListener("click", () => buyItem(btn.dataset.buy));
  });

  function setMapZoom(newZ) {
    mapView.zoom = clamp(newZ, 1.0, 4.2);
    updateMapToolbarUI();
    if (G) renderTacticalMap(bigMapCtx, bigMapCanvas.width, bigMapCanvas.height, true);
  }

  el.btnMapZoomIn.addEventListener("click", () => setMapZoom(mapView.zoom * 1.4));
  el.btnMapZoomOut.addEventListener("click", () => setMapZoom(mapView.zoom / 1.4));
  el.btnMapReset.addEventListener("click", () => {
    mapView.zoom = 1.0; mapView.cx = WORLD_SIZE * 0.5; mapView.cy = WORLD_SIZE * 0.5;
    updateMapToolbarUI();
    if (G) renderTacticalMap(bigMapCtx, bigMapCanvas.width, bigMapCanvas.height, true);
  });
  el.btnMapArtillery.addEventListener("click", () => {
    if (!G || !G.artillery) return;
    if (!G.artillery.alive) {
      window.SFX.playAlert();
      showToast("💥 Артиллерия уничтожена! Восстанови в магазине [B] (50 ★)", 2.5);
      return;
    }
    if (G.artillery.shellsLoaded <= 0) {
      window.SFX.playAlert();
      showToast("Артиллерия не заряжена! Подойди к пушке у базы и нажми [E]!", 2.5);
      return;
    }
    mapView.artyMode = !mapView.artyMode;
    updateMapToolbarUI();
  });

  bigMapCanvas.addEventListener("wheel", e => {
    e.preventDefault();
    setMapZoom(e.deltaY < 0 ? mapView.zoom * 1.25 : mapView.zoom / 1.25);
  }, { passive: false });

  // Перетаскивание увеличенной карты мышью и пальцем!
  const startMapDrag = (cx, cy) => {
    mapView.dragging = true; mapView.moved = false;
    mapView.lastX = cx; mapView.lastY = cy;
  };
  const moveMapDrag = (cx, cy) => {
    if (!mapView.dragging || mapView.zoom <= 1.01) return;
    const dx = cx - mapView.lastX, dy = cy - mapView.lastY;
    if (Math.hypot(dx, dy) > 4) mapView.moved = true;
    const rect = bigMapCanvas.getBoundingClientRect();
    const viewSize = WORLD_SIZE / mapView.zoom;
    mapView.cx = clamp(mapView.cx - (dx / Math.max(1, rect.width)) * viewSize, viewSize * 0.5, WORLD_SIZE - viewSize * 0.5);
    mapView.cy = clamp(mapView.cy - (dy / Math.max(1, rect.height)) * viewSize, viewSize * 0.5, WORLD_SIZE - viewSize * 0.5);
    mapView.lastX = cx; mapView.lastY = cy;
    if (G) renderTacticalMap(bigMapCtx, bigMapCanvas.width, bigMapCanvas.height, true);
  };
  bigMapCanvas.addEventListener("mousedown", e => startMapDrag(e.clientX, e.clientY));
  window.addEventListener("mousemove", e => { if (mapView.dragging) moveMapDrag(e.clientX, e.clientY); });
  window.addEventListener("mouseup", () => { mapView.dragging = false; });

  bigMapCanvas.addEventListener("touchstart", e => {
    if (e.touches.length === 1) startMapDrag(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });
  bigMapCanvas.addEventListener("touchmove", e => {
    if (e.touches.length === 1 && mapView.zoom > 1.01) {
      e.preventDefault();
      moveMapDrag(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, { passive: false });
  bigMapCanvas.addEventListener("touchend", () => { mapView.dragging = false; });

  bigMapCanvas.addEventListener("click", e => {
    if (!G || mapView.moved) return;
    const pt = screenToMapWorld(e.clientX, e.clientY);
    if (mapView.artyMode) {
      if (fireArtilleryAt(pt.wx, pt.wy)) {
        renderTacticalMap(bigMapCtx, bigMapCanvas.width, bigMapCanvas.height, true);
      }
      return;
    }
    G.waypoint = { x: pt.wx, y: pt.wy };
    window.SFX.playTone(620, 0.08, "sine", 0.1);
    renderTacticalMap(bigMapCtx, bigMapCanvas.width, bigMapCanvas.height, true);
  });

  // ===================== ПОЛНОЭКРАННЫЙ РЕЖИМ И РЕСАЙЗ =====================
  function getFullscreenElement() {
    return document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement ||
      null;
  }

  function isFullscreenActive() {
    return !!getFullscreenElement();
  }

  function updateFullscreenButtons() {
    const fs = isFullscreenActive();
    if (el.btnFullscreen) {
      el.btnFullscreen.textContent = fs ? "✕" : "⛶";
      el.btnFullscreen.classList.toggle("active", fs);
      el.btnFullscreen.title = fs ? "Выйти из полного экрана [P]" : "Полноэкранный режим [P]";
    }
    if (el.btnMenuFullscreen) {
      el.btnMenuFullscreen.textContent = fs ? "✕ ВЫЙТИ ИЗ FULLSCREEN" : "⛶ ПОЛНЫЙ ЭКРАН";
    }
  }

  function enterFullscreen() {
    const target = document.documentElement || document.getElementById("gameRoot") || document.body;
    const req = target.requestFullscreen ||
      target.webkitRequestFullscreen ||
      target.mozRequestFullScreen ||
      target.msRequestFullscreen;

    if (!req) {
      // Фоллбэк для iOS Safari (прячет адресную строку)
      window.scrollTo(0, 1);
      scheduleResizeBurst();
      if (G && !G.over) showToast("В этом браузере нажми «Поделиться → На экран Домой» для полного экрана", 3.0);
      return;
    }

    try {
      const res = req.call(target, { navigationUI: "hide" });
      if (res && typeof res.then === "function") {
        res.then(() => {
          lockLandscapeSafely();
          updateFullscreenButtons();
          scheduleResizeBurst();
        }).catch(() => {
          // Некоторые старые браузеры не принимают аргумент options
          try {
            const res2 = req.call(target);
            if (res2 && typeof res2.then === "function") {
              res2.then(() => { lockLandscapeSafely(); updateFullscreenButtons(); scheduleResizeBurst(); }).catch(() => {});
            }
          } catch (e2) {}
        });
      } else {
        lockLandscapeSafely();
        updateFullscreenButtons();
        scheduleResizeBurst();
      }
    } catch (e) {
      try { req.call(target); } catch (e2) {}
      scheduleResizeBurst();
    }
  }

  function exitFullscreen() {
    const ex = document.exitFullscreen ||
      document.webkitExitFullscreen ||
      document.mozCancelFullScreen ||
      document.msExitFullscreen;
    if (ex) {
      try {
        const res = ex.call(document);
        if (res && typeof res.then === "function") {
          res.then(() => { updateFullscreenButtons(); scheduleResizeBurst(); }).catch(() => {});
        }
      } catch (e) {}
    }
    scheduleResizeBurst();
  }

  function toggleFullscreen() {
    if (isFullscreenActive()) exitFullscreen();
    else enterFullscreen();
  }

  function lockLandscapeSafely() {
    if (isTouchDevice && screen.orientation && typeof screen.orientation.lock === "function") {
      screen.orientation.lock("landscape").catch(() => {});
    }
  }

  if (el.btnFullscreen) el.btnFullscreen.addEventListener("click", toggleFullscreen);
  if (el.btnMenuFullscreen) el.btnMenuFullscreen.addEventListener("click", toggleFullscreen);

  function resizeCanvases(force = false) {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const rect = glCanvas.getBoundingClientRect();
    const vv = window.visualViewport;
    const cssW = Math.max(1, Math.round(rect.width || (vv ? vv.width : window.innerWidth)));
    const cssH = Math.max(1, Math.round(rect.height || (vv ? vv.height : window.innerHeight)));
    const w = Math.max(1, Math.floor(cssW * dpr));
    const h = Math.max(1, Math.floor(cssH * dpr));

    if (force || glCanvas.width !== w || glCanvas.height !== h || ovCanvas.width !== w || ovCanvas.height !== h) {
      glCanvas.width = w;
      glCanvas.height = h;
      ovCanvas.width = w;
      ovCanvas.height = h;
      if (G) G.lastMissileRenderTime = 0; // Чтобы кадр баллистики сразу перерисовался после ресайза
      if (R3D && R3D.gl) R3D.gl.viewport(0, 0, w, h);
    }
  }

  function scheduleResizeBurst() {
    resizeCanvases(true);
    setTimeout(() => resizeCanvases(false), 90);
    setTimeout(() => resizeCanvases(false), 260);
    setTimeout(() => resizeCanvases(false), 550);
  }

  window.addEventListener("resize", () => resizeCanvases(false));
  window.addEventListener("orientationchange", scheduleResizeBurst);
  ["fullscreenchange", "webkitfullscreenchange", "mozfullscreenchange", "MSFullscreenChange"].forEach(ev => {
    document.addEventListener(ev, () => {
      updateFullscreenButtons();
      scheduleResizeBurst();
    });
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", () => resizeCanvases(false));
  }
  updateFullscreenButtons();
  resizeCanvases(true);

  function loop(ts) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (ts - lastTime) / 1000 || 0.016);
    lastTime = ts;
    try {
      resizeCanvases(false); // Авто-синхронизация размера каждый кадр — никаких чёрных полос и обрезки в fullscreen!
      update(dt);
      renderFrame();
    } catch (err) {
      console.error("Game loop error:", err);
    }
  }
  requestAnimationFrame(loop);
})();
