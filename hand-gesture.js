/* ==========================================================================
   hand-gesture.js — Minimal On-Demand MediaPipe AI Hand Gesture Control
   Only activates when the visitor taps the top-right Hand Orb (zero popup
   on page open). Supports:
     - ✊ Fist      -> Gather into 3D Christmas Tree
     - 🖐 Open Palm -> Scatter into 2-Tier 3D Starfield Photo Galaxy
     - 👌 Pinch     -> Zoom frontmost Polaroid into 3:4 Portrait Spotlight
     - 👋 Hand Move -> Smooth contactless 3D orbit rotation
   ========================================================================== */

(() => {
  "use strict";

  const app = window.NoelApp;
  const wall = window.NoelPhotoWall;
  const orb = document.getElementById("gesture-orb");
  const hud = document.getElementById("gesture-hud");
  const video = document.getElementById("gesture-video");
  const skelCanvas = document.getElementById("gesture-skeleton");
  const liveDot = document.getElementById("gesture-live-dot");
  const stateEl = document.getElementById("gesture-state");
  const closeBtn = document.getElementById("btn-gesture-close");
  const toastEl = document.getElementById("gesture-toast");

  if (!app || !orb || !hud || !video || !skelCanvas) return;

  const HAND_CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20],
    [0, 17],
  ];

  let active = false;
  let stream = null;
  let landmarker = null;
  let rafId = 0;
  let lastVideoTime = -1;
  let toastTimer = null;

  let candidateGesture = "IDLE";
  let stableFrames = 0;
  let currentGesture = "IDLE";
  let pinchOpenedSpotlight = false;
  let pinchReleaseFrames = 0;

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("show");
    }, 2000);
  }

  function dist2D(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function classifyHand(lm) {
    const wrist = lm[0];
    const palmScale = Math.max(0.06, dist2D(wrist, lm[9]));

    // Pinch: thumb tip (4) touches index tip (8)
    const pinchRatio = dist2D(lm[4], lm[8]) / palmScale;
    if (pinchRatio < 0.34) return "PINCH";

    const fingers = [
      [8, 6],
      [12, 10],
      [16, 14],
      [20, 18],
    ];
    let extended = 0;
    for (const [tip, pip] of fingers) {
      if (dist2D(lm[tip], wrist) > dist2D(lm[pip], wrist) * 1.12) {
        extended++;
      }
    }
    if (extended === 0) return "FIST";
    if (extended >= 3) return "OPEN";
    return "MOVE";
  }

  function drawSkeleton(lm) {
    const ctx = skelCanvas.getContext("2d");
    const w = skelCanvas.width;
    const h = skelCanvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!lm) return;

    ctx.strokeStyle = "rgba(255, 146, 202, 0.85)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.moveTo(lm[a].x * w, lm[a].y * h);
      ctx.lineTo(lm[b].x * w, lm[b].y * h);
    }
    ctx.stroke();

    for (let i = 0; i < lm.length; i++) {
      const isPinchTip = i === 4 || i === 8;
      ctx.fillStyle = isPinchTip ? "#ffe4b5" : "#ff85c0";
      ctx.beginPath();
      ctx.arc(lm[i].x * w, lm[i].y * h, isPinchTip ? 4 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function handleGesture(g, lm) {
    // Contactless 3D orbit from palm center (landmark 9)
    if (lm && lm[9] && typeof app.setTargetOrbit === "function") {
      const targetYaw = (0.5 - lm[9].x) * 4.4;
      const targetPitch = (lm[9].y - 0.5) * 0.65 + 0.09;
      app.setTargetOrbit(targetYaw, targetPitch);
    }

    if (g === "PINCH") {
      // Only allow pinching to zoom photos when already in Galaxy Photo Wall mode!
      if (!app.isGalaxy || !app.isGalaxy()) {
        return;
      }
      pinchReleaseFrames = 0;
      if (currentGesture !== "PINCH") {
        currentGesture = "PINCH";
        stateEl.textContent = "👌 捏合 · 查看照片";
        if (wall && !wall.isSpotlightOpen()) {
          const opened = wall.openFrontmost();
          if (opened) {
            pinchOpenedSpotlight = true;
            showToast("👌 捏合 · 聚焦圣诞回忆");
          }
        }
      }
      return;
    }

    if (pinchOpenedSpotlight && wall && wall.isSpotlightOpen()) {
      pinchReleaseFrames++;
      if (pinchReleaseFrames > 10) {
        wall.closeSpotlight();
        pinchOpenedSpotlight = false;
      }
    }

    if (g === currentGesture) return;
    currentGesture = g;

    if (g === "FIST") {
      stateEl.textContent = "✊ 握拳 · 聚拢成树";
      if (wall && wall.isSpotlightOpen()) {
        wall.closeSpotlight();
        pinchOpenedSpotlight = false;
      }
      app.setScatter(0);
      showToast("✊ 握拳 · 聚拢圣诞树");
    } else if (g === "OPEN") {
      stateEl.textContent = "🖐 张开 · 星河照片墙";
      app.setScatter(1);
      showToast("🖐 张开 · 展开回忆星河");
    } else if (g === "MOVE") {
      stateEl.textContent = "👋 移动 · 隔空旋转";
    }
  }

  function loop() {
    if (!active) return;
    if (landmarker && video.readyState >= 2) {
      if (video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        try {
          const res = landmarker.detectForVideo(video, performance.now());
          if (res && res.landmarks && res.landmarks.length > 0) {
            const lm = res.landmarks[0];
            drawSkeleton(lm);
            const g = classifyHand(lm);
            if (g === candidateGesture) {
              stableFrames++;
            } else {
              candidateGesture = g;
              stableFrames = 1;
            }
            if (stableFrames >= 4) {
              handleGesture(g, lm);
            }
          } else {
            drawSkeleton(null);
            stateEl.textContent = "请将手掌举到镜头前";
          }
        } catch (_) {
          // ignore transient inference frame error
        }
      }
    }
    rafId = requestAnimationFrame(loop);
  }

  async function initLandmarker() {
    if (landmarker) return landmarker;
    const vision = await import(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs"
    );
    const fileset = await vision.FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm"
    );
    const modelUrl =
      "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
    try {
      landmarker = await vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: modelUrl, delegate: "GPU" },
        runningMode: "VIDEO",
        numHands: 1,
      });
    } catch (_) {
      // Automatic CPU fallback for devices where WebGL delegate is unavailable
      landmarker = await vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: modelUrl, delegate: "CPU" },
        runningMode: "VIDEO",
        numHands: 1,
      });
    }
    return landmarker;
  }

  async function start() {
    active = true;
    hud.hidden = false;
    orb.classList.add("active");
    orb.setAttribute("aria-pressed", "true");
    liveDot.classList.remove("ready");
    stateEl.textContent = "正在申请摄像头权限…";

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      stateEl.textContent = "当前环境不支持摄像头";
      showToast("当前浏览器不支持摄像头手势，仍可双击星空体验");
      return;
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: "user" },
        audio: false,
      });
      if (!active) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
        return;
      }
      video.srcObject = stream;
      await video.play();
    } catch (_) {
      stateEl.textContent = "未开启摄像头权限";
      showToast("未授权摄像头，仍可双击星空或轻点照片体验");
      return;
    }

    stateEl.textContent = "正在加载 AI 手势模型…";
    try {
      await initLandmarker();
      if (!active) return;
      liveDot.classList.add("ready");
      stateEl.textContent = "手势已就绪 · 举起手掌试试";
      showToast("AI 手势已开启：✊聚树 · 🖐星河 · 👌看图");
      loop();
    } catch (_) {
      stateEl.textContent = "模型加载受限（网络原因）";
      showToast("手势模型加载受限，可双击星空切换星河");
    }
  }

  function stop() {
    active = false;
    cancelAnimationFrame(rafId);
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    video.srcObject = null;
    drawSkeleton(null);
    hud.hidden = true;
    orb.classList.remove("active");
    orb.setAttribute("aria-pressed", "false");
    liveDot.classList.remove("ready");
    currentGesture = "IDLE";
    candidateGesture = "IDLE";
    stableFrames = 0;
    pinchOpenedSpotlight = false;
  }

  orb.addEventListener("click", (e) => {
    e.stopPropagation();
    if (active) stop();
    else start();
  });

  if (closeBtn) {
    closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      stop();
    });
  }

  // Stop camera cleanly if tab becomes hidden
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && active) stop();
  });
})();
