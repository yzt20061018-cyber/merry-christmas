/* ==========================================================================
   hand-gesture.js — Ultra-Low-False-Trigger 3-Gesture MediaPipe Controller
   Runs invisibly in background (zero webcam PiP box) alongside mouse/touch.

   Only 3 mutually exclusive, high-confidence gestures (intermediate hand
   poses fall into NEUTRAL dead-zone and are completely ignored):
     1. 🖐 Five Fingers Open  -> Tree Mode: expand Photo Wall
                                 Photo Wall: enlarge frontmost photo
     2. ✊ Fist / Hand Closed -> Photo Open: close photo cleanly
                                 Photo Wall: gather back into Christmas Tree
     3. ☝️ Index Finger Swipe -> Photo Open: swipe left = next (or 15th finale),
                                             swipe right = previous
                                 Photo Wall: swipe left/right = spin gallery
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

  // Debounce & cooldown state to eliminate false triggers
  let candidatePose = "NEUTRAL";
  let stableFrames = 0;
  let latchedPose = "NEUTRAL"; // Must leave pose or expire cooldown before re-triggering
  let actionCooldownUntil = 0;
  let swipeCooldownUntil = 0;
  let indexTrack = []; // Rolling [{ x, t }] of index fingertip (lm[8]) while in ONE_FINGER pose

  const STABLE_REQUIRED = 7; // ~220ms steady hold required for OPEN / CLOSED
  const ACTION_COOLDOWN_MS = 950;
  const SWIPE_COOLDOWN_MS = 680;
  const SWIPE_WINDOW_MS = 340;
  const SWIPE_MIN_DX = 0.145; // Normalized frame width travel for crisp deliberate swipe

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("show");
    }, 1700);
  }

  function dist2D(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function classifyPoseStrict(lm) {
    const wrist = lm[0];
    const indexExt =
      dist2D(lm[8], wrist) > dist2D(lm[6], wrist) * 1.18 &&
      dist2D(lm[8], wrist) > dist2D(lm[5], wrist) * 1.32;
    const middleExt = dist2D(lm[12], wrist) > dist2D(lm[10], wrist) * 1.18;
    const ringExt = dist2D(lm[16], wrist) > dist2D(lm[14], wrist) * 1.18;
    const pinkyExt = dist2D(lm[20], wrist) > dist2D(lm[18], wrist) * 1.18;

    const indexCurled = dist2D(lm[8], wrist) < dist2D(lm[6], wrist) * 1.05;
    const middleCurled = dist2D(lm[12], wrist) < dist2D(lm[10], wrist) * 1.05;
    const ringCurled = dist2D(lm[16], wrist) < dist2D(lm[14], wrist) * 1.05;
    const pinkyCurled = dist2D(lm[20], wrist) < dist2D(lm[18], wrist) * 1.05;

    // 1. All 4 fingers clearly open -> OPEN
    if (indexExt && middleExt && ringExt && pinkyExt) return "OPEN";

    // 2. All 4 fingers clearly curled -> CLOSED
    if (indexCurled && middleCurled && ringCurled && pinkyCurled) return "CLOSED";

    // 3. Strictly ONLY index finger extended, other 3 curled -> ONE_FINGER
    if (indexExt && middleCurled && ringCurled && pinkyCurled) return "ONE_FINGER";

    // Everything in between is an ignored transition dead-zone!
    return "NEUTRAL";
  }

  function handleIndexSwipe(lm, now) {
    if (now < swipeCooldownUntil) return;
    const tipX = lm[8].x;
    indexTrack.push({ x: tipX, t: now });
    while (indexTrack.length && now - indexTrack[0].t > SWIPE_WINDOW_MS) {
      indexTrack.shift();
    }
    if (indexTrack.length < 3) return;

    const dx = tipX - indexTrack[0].x;
    if (Math.abs(dx) < SWIPE_MIN_DX) return;

    // Raw front camera X is unmirrored: user swiping LEFT increases raw X (+dx)
    const swipedLeft = dx > 0;
    indexTrack = [];
    swipeCooldownUntil = now + SWIPE_COOLDOWN_MS;
    actionCooldownUntil = now + 500;

    if (wall && wall.isSpotlightOpen()) {
      if (wall.isFinaleOpen && wall.isFinaleOpen()) return;
      if (swipedLeft) {
        wall.nextPhoto();
        showToast("☝️ 下一张");
      } else {
        wall.prevPhoto();
        showToast("☝️ 上一张");
      }
    } else if (app.isGalaxy && app.isGalaxy()) {
      // Gently spin the 3D Photo Wall carousel left/right to bring another photo forward
      if (typeof app.nudgeOrbit === "function") {
        app.nudgeOrbit(swipedLeft ? -0.78 : 0.78);
      }
      showToast(swipedLeft ? "☝️ 向左切换照片" : "☝️ 向右切换照片");
    }
  }

  function handleSteadyPose(pose, now) {
    if (pose === "NEUTRAL" || pose === "ONE_FINGER") {
      latchedPose = pose;
      return;
    }

    if (pose === latchedPose || now < actionCooldownUntil) return;

    const inGalaxy = !!(app.isGalaxy && app.isGalaxy());
    const spotlightOpen = !!(wall && wall.isSpotlightOpen());

    if (pose === "OPEN") {
      latchedPose = "OPEN";
      actionCooldownUntil = now + ACTION_COOLDOWN_MS;
      if (!inGalaxy) {
        app.setScatter(1);
        showToast("🖐 展开回忆照片墙");
      } else if (!spotlightOpen && wall) {
        if (wall.openFrontmost()) {
          showToast("🖐 放大照片");
        }
      }
    } else if (pose === "CLOSED") {
      latchedPose = "CLOSED";
      actionCooldownUntil = now + ACTION_COOLDOWN_MS;
      if (spotlightOpen && wall) {
        wall.closeSpotlight();
        showToast("✊ 收回照片");
      } else if (inGalaxy) {
        app.setScatter(0);
        showToast("✊ 聚拢圣诞树");
      }
    }
  }

  function loop() {
    if (!active) return;
    if (landmarker && video.readyState >= 2) {
      if (video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        const now = performance.now();
        try {
          const res = landmarker.detectForVideo(video, now);
          if (res && res.landmarks && res.landmarks.length > 0) {
            const lm = res.landmarks[0];
            const pose = classifyPoseStrict(lm);

            if (pose === "ONE_FINGER") {
              candidatePose = "ONE_FINGER";
              stableFrames = 0;
              latchedPose = "ONE_FINGER";
              handleIndexSwipe(lm, now);
            } else {
              indexTrack = [];
              if (pose === candidatePose) {
                stableFrames++;
              } else {
                candidatePose = pose;
                stableFrames = 1;
              }
              if (pose === "NEUTRAL" && stableFrames >= 3) {
                latchedPose = "NEUTRAL";
              } else if (stableFrames >= STABLE_REQUIRED) {
                handleSteadyPose(pose, now);
              }
            }
          } else {
            indexTrack = [];
            candidatePose = "NEUTRAL";
            stableFrames = 0;
            latchedPose = "NEUTRAL";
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
      if (!silent) showToast("手势已开启：🖐张开放大 · ✊合拢收回 · ☝️单指划动切换");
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
    indexTrack = [];
    candidatePose = "NEUTRAL";
    latchedPose = "NEUTRAL";
    stableFrames = 0;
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
