/* ==========================================================================
   hand-gesture.js — Immersive Invisible MediaPipe AI Hand Gesture Control
   Runs completely invisibly in the background (zero webcam PiP box!) and
   activates automatically on the first click entering from the splash screen,
   coexisting seamlessly with mouse & touch controls.
     - ✊ Fist      -> Gather into 3D Christmas Tree (closes photo spotlight)
     - 🖐 Open Palm -> Scatter into 2-Tier 3D Starfield Photo Wall
     - 👌 Pinch     -> Zoom frontmost Polaroid (ONLY when in Photo Wall mode)
     - 👋 Hand Move -> Smooth contactless 3D orbit rotation
   ========================================================================== */

(() => {
  "use strict";

  const app = window.NoelApp;
  const wall = window.NoelPhotoWall;
  const orb = document.getElementById("gesture-orb");
  const video = document.getElementById("gesture-video");
  const toastEl = document.getElementById("gesture-toast");

  if (!app || !orb || !video) return;

  let active = false;
  let starting = false;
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
    }, 1800);
  }

  function dist2D(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function classifyHand(lm) {
    const wrist = lm[0];
    const palmScale = Math.max(0.06, dist2D(wrist, lm[9]));

    // Pinch: thumb tip (4) touches index tip (8)
    if (dist2D(lm[4], lm[8]) / palmScale < 0.34) return "PINCH";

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

  function handleGesture(g, lm) {
    // Contactless 3D orbit from palm center (automatically yields to mouse/touch drag)
    if (lm && lm[9] && typeof app.setTargetOrbit === "function") {
      const targetYaw = (0.5 - lm[9].x) * 4.4;
      const targetPitch = (lm[9].y - 0.5) * 0.65 + 0.09;
      app.setTargetOrbit(targetYaw, targetPitch);
    }

    if (g === "PINCH") {
      // Strictly allow pinching to zoom photos ONLY when already in Galaxy Photo Wall mode
      if (!app.isGalaxy || !app.isGalaxy()) return;
      pinchReleaseFrames = 0;
      if (currentGesture !== "PINCH") {
        currentGesture = "PINCH";
        if (wall && !wall.isSpotlightOpen()) {
          const opened = wall.openFrontmost();
          if (opened) {
            pinchOpenedSpotlight = true;
            showToast("👌 聚焦圣诞回忆");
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
      if (wall && wall.isSpotlightOpen()) {
        wall.closeSpotlight();
        pinchOpenedSpotlight = false;
      }
      if (app.isGalaxy && app.isGalaxy()) {
        app.setScatter(0);
        showToast("✊ 聚拢圣诞树");
      }
    } else if (g === "OPEN") {
      if (!app.isGalaxy || !app.isGalaxy()) {
        app.setScatter(1);
        showToast("🖐 展开回忆照片墙");
      }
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
            candidateGesture = "IDLE";
            stableFrames = 0;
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
      landmarker = await vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: modelUrl, delegate: "CPU" },
        runningMode: "VIDEO",
        numHands: 1,
      });
    }
    return landmarker;
  }

  async function start(silent = false) {
    if (active || starting) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (!silent) showToast("当前浏览器不支持摄像头手势，可用鼠标或触屏操控");
      return;
    }

    starting = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: "user" },
        audio: false,
      });
      video.srcObject = stream;
      await video.play();
    } catch (_) {
      starting = false;
      if (!silent) showToast("未开启摄像头权限，可继续使用鼠标或触屏操控");
      return;
    }

    try {
      await initLandmarker();
      active = true;
      starting = false;
      orb.classList.add("active");
      orb.setAttribute("aria-pressed", "true");
      if (!silent) showToast("AI 手势已开启：🖐星河 · ✊聚树 · 👌看图");
      loop();
    } catch (_) {
      starting = false;
      stop(true);
      if (!silent) showToast("手势模型加载受限，可继续使用鼠标或触屏操控");
    }
  }

  function stop(silent = false) {
    active = false;
    starting = false;
    cancelAnimationFrame(rafId);
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    video.srcObject = null;
    orb.classList.remove("active");
    orb.setAttribute("aria-pressed", "false");
    currentGesture = "IDLE";
    candidateGesture = "IDLE";
    stableFrames = 0;
    pinchOpenedSpotlight = false;
    if (!silent) showToast("AI 手势已关闭");
  }

  orb.addEventListener("click", (e) => {
    e.stopPropagation();
    if (active || starting) stop(false);
    else start(false);
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && active) stop(true);
  });

  window.NoelGesture = {
    start,
    stop,
    isActive: () => active,
  };
})();
