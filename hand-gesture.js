/* ==========================================================================
   hand-gesture.js — Balanced, Ergonomic 3-Gesture MediaPipe Controller
   Sweet spot between effortless triggering and rock-solid anti-misfire:
     - Forgiving tilt-tolerant finger scoring (3/4 open, relaxed fist, relaxed point)
     - 4-of-5 rolling majority vote (immune to single-frame landmark flicker)
     - Blur-tolerant one-finger left/right swipe (survives 2 dropped frames)
     - Zero self-camera box; subtle warm-gold halo on top-right Hand Orb when
       your hand is seen in frame.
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

  // Rolling 5-frame majority vote (fast ~160ms response + flicker immune)
  const VOTE_WINDOW = 5;
  const VOTE_NEEDED = 4;
  let poseHistory = [];
  let latchedPose = "NEUTRAL";
  let actionCooldownUntil = 0;

  // Forgiving one-finger swipe tracker
  let swipeCooldownUntil = 0;
  let indexTrack = [];
  let missedPointFrames = 0;

  const ACTION_COOLDOWN_MS = 820;
  const SWIPE_COOLDOWN_MS = 620;
  const SWIPE_WINDOW_MS = 480;
  const SWIPE_MIN_DX = 0.105; // Comfortable wrist flick across ~11% of frame

  function showToast(msg, ms = 1800) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("show");
    }, ms);
  }

  function dist2D(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function classifyPoseBalanced(lm) {
    const wrist = lm[0];
    const rIdx = dist2D(lm[8], wrist) / Math.max(0.02, dist2D(lm[6], wrist));
    const rMid = dist2D(lm[12], wrist) / Math.max(0.02, dist2D(lm[10], wrist));
    const rRing = dist2D(lm[16], wrist) / Math.max(0.02, dist2D(lm[14], wrist));
    const rPink = dist2D(lm[20], wrist) / Math.max(0.02, dist2D(lm[18], wrist));

    const ratios = [rIdx, rMid, rRing, rPink];
    let extCount = 0;
    let strongExt = 0;
    for (const r of ratios) {
      if (r > 1.11) extCount++;
      if (r > 1.17) strongExt++;
    }
    const avg = (rIdx + rMid + rRing + rPink) * 0.25;

    // 1. ☝️ Relaxed pointing finger: index clearly higher than middle & ring
    if (
      rIdx > 1.14 &&
      rIdx - rMid > 0.13 &&
      rIdx - rRing > 0.14 &&
      rMid < 1.16 &&
      rRing < 1.14
    ) {
      return "ONE_FINGER";
    }

    // 2. 🖐 Open hand: at least 3 of 4 fingers extended (works naturally even if pinky tilts)
    if (extCount >= 3 && strongExt >= 2) {
      return "OPEN";
    }

    // 3. ✊ Closed / relaxed fist: no fingers clearly open, low average extension
    if (extCount === 0 || (extCount <= 1 && avg < 1.07 && rIdx < 1.12)) {
      return "CLOSED";
    }

    return "NEUTRAL";
  }

  function majorityPose() {
    if (poseHistory.length < VOTE_WINDOW) return null;
    const counts = { OPEN: 0, CLOSED: 0, NEUTRAL: 0 };
    for (const p of poseHistory) {
      if (counts[p] !== undefined) counts[p]++;
    }
    if (counts.OPEN >= VOTE_NEEDED) return "OPEN";
    if (counts.CLOSED >= VOTE_NEEDED) return "CLOSED";
    if (counts.NEUTRAL >= 3) return "NEUTRAL";
    return null;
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

    // Raw front camera X is unmirrored: swiping real hand LEFT increases raw X (+dx)
    const swipedLeft = dx > 0;
    indexTrack = [];
    swipeCooldownUntil = now + SWIPE_COOLDOWN_MS;
    actionCooldownUntil = now + 480;

    if (wall && wall.isSpotlightOpen()) {
      if (wall.isFinaleOpen && wall.isFinaleOpen()) return;
      if (swipedLeft) {
        wall.nextPhoto();
        showToast("☝️ 下一张", 1200);
      } else {
        wall.prevPhoto();
        showToast("☝️ 上一张", 1200);
      }
    } else if (app.isGalaxy && app.isGalaxy()) {
      if (typeof app.nudgeOrbit === "function") {
        app.nudgeOrbit(swipedLeft ? -0.82 : 0.82);
      }
      showToast(swipedLeft ? "☝️ 切换下一张" : "☝️ 切换上一张", 1200);
    }
  }

  function handleSteadyPose(pose, now) {
    if (pose === "NEUTRAL") {
      latchedPose = "NEUTRAL";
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
            orb.classList.add("hand-seen");
            const lm = res.landmarks[0];
            const pose = classifyPoseBalanced(lm);

            if (pose === "ONE_FINGER") {
              missedPointFrames = 0;
              poseHistory = [];
              latchedPose = "ONE_FINGER";
              handleIndexSwipe(lm, now);
            } else {
              // Tolerate up to 2 blurry frames mid-swipe before clearing index trajectory
              if (indexTrack.length > 0 && missedPointFrames < 2) {
                missedPointFrames++;
                handleIndexSwipe(lm, now);
              } else {
                indexTrack = [];
                missedPointFrames = 0;
              }

              poseHistory.push(pose);
              if (poseHistory.length > VOTE_WINDOW) poseHistory.shift();
              const voted = majorityPose();
              if (voted) handleSteadyPose(voted, now);
            }
          } else {
            orb.classList.remove("hand-seen");
            indexTrack = [];
            missedPointFrames = 0;
            poseHistory = [];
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
      showToast("✨ 手势已就绪：🖐张开放大 · ✊合拢收回 · ☝️单指划动", 2600);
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
    orb.classList.remove("active", "hand-seen");
    orb.setAttribute("aria-pressed", "false");
    indexTrack = [];
    missedPointFrames = 0;
    poseHistory = [];
    latchedPose = "NEUTRAL";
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
