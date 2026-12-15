/* ==========================================================================
   audio-magic.js — Studio Christmas BGM Controller + Shooting Stars +
   Interactive Fingertip Magic Stardust Trail & Audio-Reactive Shimmer
   ========================================================================== */

(() => {
  "use strict";

  const app = window.NoelApp;
  const musicBtn = document.getElementById("music-orb");
  const magicCanvas = document.getElementById("magic-canvas");
  const ctx = magicCanvas ? magicCanvas.getContext("2d") : null;

  /* ------------------------------------------------------------------------
     1. Atmospheric Christmas BGM with Silky Fade-In & Mobile Autoplay Rescue
     ------------------------------------------------------------------------ */
  const musicSrc =
    (window.NOEL_CONFIG && window.NOEL_CONFIG.music) || "./audio/christmas-eve.mp3";

  const audio = new Audio();
  const localMusic=location.protocol==="file:" && !musicSrc.startsWith("data:");
  if(!localMusic) audio.crossOrigin="anonymous";
  audio.src=musicSrc;
  audio.loop = true;
  audio.preload = "auto";

  audio.volume = 0.0;

  let isPlaying = false;
  let userMuted = false;
  let audioCtx = null;
  let analyser = null;
  let freqBins = null;
  let fadeRaf = 0;

  function setOrbState(mode) {
    if (!musicBtn) return;
    musicBtn.classList.remove("playing", "waiting", "muted");
    if (mode) musicBtn.classList.add(mode);
    musicBtn.setAttribute("aria-pressed", mode === "playing" ? "true" : "false");
  }

  function connectAnalyser() {
    if (localMusic || analyser || !window.AudioContext && !window.webkitAudioContext) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AC();
      const src = audioCtx.createMediaElementSource(audio);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.82;
      src.connect(analyser);
      analyser.connect(audioCtx.destination);
      freqBins = new Uint8Array(analyser.frequencyBinCount);
    } catch (_) {
      // Safe fallback: audio still plays cleanly even if WebAudio graph is restricted
      analyser = null;
    }
  }

  function fadeVolumeTo(targetVol, durationMs = 1300, onDone) {
    cancelAnimationFrame(fadeRaf);
    const startVol = audio.volume;
    const t0 = performance.now();
    function step(now) {
      const p = Math.min(1, (now - t0) / durationMs);
      const eased = 1 - Math.pow(1 - p, 2.2);
      audio.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * eased));
      if (p < 1) {
        fadeRaf = requestAnimationFrame(step);
      } else if (onDone) {
        onDone();
      }
    }
    fadeRaf = requestAnimationFrame(step);
  }

  async function playMusic(fadeMs = 1400) {
    if (userMuted) return false;
    try {
      connectAnalyser();
      if (audioCtx && audioCtx.state === "suspended") {
        await audioCtx.resume();
      }
      await audio.play();
      isPlaying = true;
      setOrbState("playing");
      fadeVolumeTo(0.72, fadeMs);
      return true;
    } catch (_) {
      isPlaying = false;
      setOrbState("waiting");
      return false;
    }
  }

  function pauseMusic() {
    userMuted = true;
    isPlaying = false;
    setOrbState("muted");
    fadeVolumeTo(0.0, 360, () => {
      audio.pause();
    });
  }

  if (musicBtn) {
    musicBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (isPlaying) {
        pauseMusic();
      } else {
        userMuted = false;
        playMusic(700);
      }
    });
  }

  window.NoelAudio = {
    startNow(fadeMs = 1500) {
      if (!userMuted && !isPlaying) return playMusic(fadeMs);
    },
  };

  setOrbState("waiting");

  // WeChat iOS JSBridge instant autoplay hook (only when splash is not blocking)
  document.addEventListener("WeixinJSBridgeReady", () => {
    const sp = document.getElementById("intro-splash");
    if ((!sp || sp.hidden) && !userMuted && !isPlaying) playMusic(1400);
  });

  function unlockOnFirstGesture(e) {
    if (e.target?.closest?.("#music-orb") || !document.getElementById("intro-splash").hidden) return;
    if (!userMuted && !isPlaying) {
      playMusic(1300);
    }
    window.removeEventListener("pointerdown", unlockOnFirstGesture, true);
    window.removeEventListener("keydown", unlockOnFirstGesture, true);
  }
  window.addEventListener("pointerdown", unlockOnFirstGesture, true);
  window.addEventListener("keydown", unlockOnFirstGesture, true);

  /* ------------------------------------------------------------------------
     2. Shooting Stars + Interactive Fingertip Stardust + Double-Tap Ripple
     ------------------------------------------------------------------------ */
  let cw = 1, ch = 1, dpr = 1;

  function resizeMagic() {
    if (!magicCanvas) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = window.innerWidth;
    ch = window.innerHeight;
    magicCanvas.width = Math.max(2, Math.floor(cw * dpr));
    magicCanvas.height = Math.max(2, Math.floor(ch * dpr));
  }
  window.addEventListener("resize", resizeMagic);
  resizeMagic();

  const trailSparks = [];
  const shootingStars = [];
  const ripples = [];
  const fireworks = [];
  let nextMeteorAt = performance.now() + 2800;

  const FIREWORK_PALETTES = [
    [
      [255, 245, 224],
      [255, 214, 146],
      [255, 168, 210],
    ],
    [
      [255, 246, 252],
      [255, 142, 198],
      [255, 196, 226],
    ],
    [
      [255, 250, 236],
      [255, 226, 162],
      [246, 178, 218],
    ],
  ];

  function spawnFirework(x, y) {
    const pal = FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)];
    const count = cw > 800 ? 64 : 44;
    const ring = [];
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
      const tier = i % 3 === 0 ? 0.55 : 1.0;
      const spd = (1.6 + Math.random() * 3.1) * tier * (cw > 800 ? 1.1 : 0.78);
      const col = pal[i % pal.length];
      ring.push({
        x,
        y,
        px: x,
        py: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.45,
        size: 1.4 + Math.random() * 1.9,
        life: 1.0,
        decay: 0.0095 + Math.random() * 0.007,
        col,
        star: Math.random() < 0.35,
      });
    }
    fireworks.push({
      x,
      y,
      flash: 1.0,
      sparks: ring,
    });
    ripples.push({ x, y, r: 6, maxR: cw > 800 ? 110 : 75, life: 0.75 });
  }

  const SPARK_COLORS = [
    [255, 246, 250], // snow white
    [255, 160, 210], // sakura pink
    [255, 224, 168], // warm champagne gold
    [255, 118, 184], // rose neon
  ];

  function spawnTrailSpark(x, y, vx = 0, vy = 0, burst = false) {
    if (trailSparks.length > 160) trailSparks.shift();
    const col = SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)];
    const ang = Math.random() * Math.PI * 2;
    const spd = burst ? 0.8 + Math.random() * 2.6 : 0.18 + Math.random() * 0.7;
    trailSparks.push({
      x,
      y,
      vx: vx * 0.12 + Math.cos(ang) * spd,
      vy: vy * 0.12 + Math.sin(ang) * spd - (burst ? 0.3 : 0.25),
      size: burst ? 2.2 + Math.random() * 3.0 : 1.4 + Math.random() * 2.4,
      life: 1.0,
      decay: burst ? 0.018 + Math.random() * 0.015 : 0.022 + Math.random() * 0.018,
      star: Math.random() < 0.42,
      col,
    });
  }

  function spawnShootingStar() {
    const fromLeft = Math.random() < 0.72;
    const startX = fromLeft ? cw * (0.08 + Math.random() * 0.45) : cw * (0.55 + Math.random() * 0.38);
    const startY = ch * (0.04 + Math.random() * 0.22);
    const angle = fromLeft ? 0.34 + Math.random() * 0.22 : Math.PI - (0.34 + Math.random() * 0.22);
    const speed = (cw > 900 ? 11.5 : 7.5) + Math.random() * 4.5;
    shootingStars.push({
      x: startX,
      y: startY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      len: 70 + Math.random() * 65,
      life: 1.0,
      decay: 0.016 + Math.random() * 0.01,
    });
  }

  function spawnRipple(x, y) {
    ripples.push({ x, y, r: 8, maxR: 135, life: 1.0 });
    for (let i = 0; i < 18; i++) {
      spawnTrailSpark(x, y, 0, 0, true);
    }
  }

  // Emit delicate stardust trail when gliding mouse or dragging finger
  let lastPtrX = 0, lastPtrY = 0, ptrDown = false;
  window.addEventListener("pointerdown", (e) => {
    ptrDown = true;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    if (!e.target.closest(".photo-spotlight, #music-orb")) {
      for (let i = 0; i < 6; i++) spawnTrailSpark(e.clientX, e.clientY, 0, 0, false);
    }
  });
  window.addEventListener("pointermove", (e) => {
    if (e.target && e.target.closest && e.target.closest(".photo-spotlight")) return;
    const dx = e.clientX - lastPtrX;
    const dy = e.clientY - lastPtrY;
    const d = Math.hypot(dx, dy);
    if (d > (ptrDown ? 5 : 14)) {
      const count = ptrDown ? 2 : 1;
      for (let i = 0; i < count; i++) {
        spawnTrailSpark(e.clientX + (Math.random() - 0.5) * 6, e.clientY + (Math.random() - 0.5) * 6, dx, dy, false);
      }
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
    }
  });
  window.addEventListener("pointerup", () => { ptrDown = false; });
  window.addEventListener("pointercancel", () => { ptrDown = false; });

  // Hook double-tap starburst ripple & finale snow/starlight shower onto NoelApp
  let finaleMode = false;
  let lastFinaleSpark = 0;

  window.addEventListener("noel:galaxy-toggle", (e) => {
    const cx = e.detail && typeof e.detail.x === "number" ? e.detail.x : cw * 0.5;
    const cy = e.detail && typeof e.detail.y === "number" ? e.detail.y : ch * 0.48;
    spawnRipple(cx, cy);
  });

  window.addEventListener("noel:finale-open", () => {
    finaleMode = true;
    for (let i = 0; i < 24; i++) {
      spawnTrailSpark(
        cw * (0.15 + Math.random() * 0.7),
        ch * (0.12 + Math.random() * 0.45),
        0,
        0,
        true
      );
    }
  });

  window.addEventListener("noel:finale-close", () => {
    finaleMode = false;
  });

  window.addEventListener("noel:wish-accepted", (e) => {
    const cx = e.detail && typeof e.detail.x === "number" ? e.detail.x : cw * 0.5;
    const cy = e.detail && typeof e.detail.y === "number" ? e.detail.y : ch * 0.65;
    spawnRipple(cx, cy);
    for (let i = 0; i < 36; i++) {
      spawnTrailSpark(
        cx + (Math.random() - 0.5) * 200,
        cy + (Math.random() - 0.5) * 70,
        (Math.random() - 0.5) * 14,
        -6 - Math.random() * 10,
        true
      );
    }
  });

  // Grand Finale Show right on the Christmas Tree (~9 seconds of fireworks, meteor shower & starlight rain!)
  let grandFinaleEndAt = 0;
  const timers=new Set();
  const schedule=(callback,delay)=>{
    const id=setTimeout(()=>{timers.delete(id);callback()},delay);
    timers.add(id);
  };
  window.addEventListener("noel:replay",()=>{
    for(const id of timers)clearTimeout(id);
    timers.clear();
    grandFinaleEndAt=0;
    shootingStars.length=trailSparks.length=fireworks.length=ripples.length=0;
    nextMeteorAt=performance.now()+5800;
  });
  let lastWish=0;
  window.addEventListener("noel:star",()=>{
    const now=performance.now();
    if(lastWish && now-lastWish<2600)return;
    lastWish=now;
    const tall=cw/ch<1.08;
    [[tall?.16:.21,.26,40],[tall?.81:.5,.23,540],[tall?.5:.35,.16,1180]].forEach(([x,y,delay])=>{
      schedule(()=>{if(!app.isGalaxy())spawnFirework(cw*x,ch*y)},delay);
    });
  });
  window.addEventListener("noel:grand-finale", () => {
    if (quiet) return;
    grandFinaleEndAt = performance.now() + 9500;

    // Choreographed luxury champagne-gold & sakura-pink starburst fireworks framing the tree
    const isWide = cw/ch >= 1.08;
    const shots = isWide
      ? [
          { t: 220, x: 0.24, y: 0.26 },
          { t: 920, x: 0.64, y: 0.22 },
          { t: 1850, x: 0.44, y: 0.16 },
          { t: 2950, x: 0.20, y: 0.34 },
          { t: 4100, x: 0.68, y: 0.30 },
          { t: 5400, x: 0.43, y: 0.20 },
          { t: 6850, x: 0.29, y: 0.22 },
        ]
      : [
          { t: 240, x: 0.22, y: 0.26 },
          { t: 1050, x: 0.78, y: 0.24 },
          { t: 2100, x: 0.50, y: 0.18 },
          { t: 3300, x: 0.26, y: 0.36 },
          { t: 4500, x: 0.76, y: 0.34 },
          { t: 5850, x: 0.50, y: 0.22 },
        ];

    shots.forEach((s) => {
      schedule(() => {
        if(!app.isGalaxy())spawnFirework(cw * (isWide ? s.x - .12 : s.x), ch * s.y);
      }, s.t);
    });

    // Gentle 7-meteor shooting star shower across the starry sky
    [150, 900, 1750, 2700, 3900, 5200, 6600].forEach((delay) => {
      schedule(spawnShootingStar, delay);
    });
  });

  function drawFourPointStar(x, y, r, rgba) {
    ctx.fillStyle = rgba;
    ctx.beginPath();
    ctx.moveTo(x, y - r * 2.1);
    ctx.quadraticCurveTo(x, y, x + r * 2.1, y);
    ctx.quadraticCurveTo(x, y, x, y + r * 2.1);
    ctx.quadraticCurveTo(x, y, x - r * 2.1, y);
    ctx.quadraticCurveTo(x, y, x, y - r * 2.1);
    ctx.fill();
  }

  const quiet=matchMedia("(prefers-reduced-motion: reduce)").matches;
  let smoothBeat = 0, wasClear=false;

  function renderMagic(now) {
    // 1. Feed gentle music-reactive shimmer energy into WebGL NoelApp
    let energy = 0;
    if (isPlaying && analyser && freqBins) {
      analyser.getByteFrequencyData(freqBins);
      let sum = 0;
      const count = Math.min(24, freqBins.length);
      for (let i = 1; i < count; i++) sum += freqBins[i];
      energy = Math.min(1, (sum / (count * 135)));
    } else if (isPlaying) {
      energy = 0.25 + 0.22 * Math.sin(now * 0.0028);
    }
    smoothBeat += (energy - smoothBeat) * 0.12;
    if (app && typeof app.setMusicEnergy === "function") {
      app.setMusicEnergy(smoothBeat);
    }

    if (!ctx) {
      requestAnimationFrame(renderMagic);
      return;
    }

    if(!document.getElementById("intro-splash").hidden) {
      nextMeteorAt=now+5800;
      trailSparks.length=0;
      requestAnimationFrame(renderMagic);
      return;
    }
    if(!shootingStars.length && !trailSparks.length && !ripples.length && !fireworks.length &&
       (quiet||now<nextMeteorAt) && !finaleMode && now>grandFinaleEndAt) {
      if(!wasClear)ctx.clearRect(0,0,cw,ch);
      wasClear=true;
      requestAnimationFrame(renderMagic);
      return;
    }
    wasClear=false;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    ctx.globalCompositeOperation = "lighter";

    // 2. Occasional shooting star across upper sky (slightly more frequent during finale)
    if (!quiet && now >= nextMeteorAt) {
      spawnShootingStar();
      nextMeteorAt = now + (finaleMode ? 2400 + Math.random() * 2200 : 4600 + Math.random() * 4400);
    }

    if ((finaleMode || now < grandFinaleEndAt) && now - lastFinaleSpark > (now < grandFinaleEndAt ? 65 : 140)) {
      lastFinaleSpark = now;
      spawnTrailSpark(Math.random() * cw, Math.random() * ch * 0.55, 0, 1.4, false);
    }

    // 2b. Luxury champagne-gold & sakura starburst fireworks
    for (let i = fireworks.length - 1; i >= 0; i--) {
      const fw = fireworks[i];
      if (fw.flash > 0) {
        const rg = ctx.createRadialGradient(fw.x, fw.y, 0, fw.x, fw.y, 68 * fw.flash);
        rg.addColorStop(0, `rgba(255, 248, 232, ${(fw.flash * 0.55).toFixed(3)})`);
        rg.addColorStop(0.45, `rgba(255, 168, 212, ${(fw.flash * 0.26).toFixed(3)})`);
        rg.addColorStop(1, "rgba(255, 130, 190, 0)");
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(fw.x, fw.y, 68 * fw.flash, 0, Math.PI * 2);
        ctx.fill();
        fw.flash = Math.max(0, fw.flash - 0.06);
      }

      let aliveCount = 0;
      for (let j = fw.sparks.length - 1; j >= 0; j--) {
        const sp = fw.sparks[j];
        sp.px = sp.x;
        sp.py = sp.y;
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vx *= 0.968;
        sp.vy = sp.vy * 0.968 + 0.042; // graceful willow gravity droop
        sp.life -= sp.decay;
        if (sp.life <= 0) {
          fw.sparks.splice(j, 1);
          continue;
        }
        aliveCount++;
        const [r, g, b] = sp.col;
        const tw = 0.65 + 0.35 * Math.sin(now * 0.02 + j);
        const a = Math.max(0, sp.life * tw * 0.92);

        ctx.strokeStyle = `rgba(${r},${g},${b},${(a * 0.62).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.7, sp.size * sp.life * 0.72);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(sp.px, sp.py);
        ctx.lineTo(sp.x, sp.y);
        ctx.stroke();

        if (sp.star && sp.life > 0.25) {
          drawFourPointStar(sp.x, sp.y, sp.size * sp.life * 0.85, `rgba(${r},${g},${b},${a.toFixed(3)})`);
        }
      }
      if (aliveCount === 0 && fw.flash <= 0) {
        fireworks.splice(i, 1);
      }
    }

    for (let i = shootingStars.length - 1; i >= 0; i--) {
      const m = shootingStars[i];
      m.x += m.vx;
      m.y += m.vy;
      m.life -= m.decay;
      if (m.life <= 0) {
        shootingStars.splice(i, 1);
        continue;
      }
      const sp = Math.hypot(m.vx, m.vy) || 1;
      const tx = m.x - (m.vx / sp) * m.len * m.life;
      const ty = m.y - (m.vy / sp) * m.len * m.life;

      const grad = ctx.createLinearGradient(m.x, m.y, tx, ty);
      grad.addColorStop(0, `rgba(255, 248, 252, ${(m.life * 0.92).toFixed(3)})`);
      grad.addColorStop(0.35, `rgba(255, 175, 218, ${(m.life * 0.55).toFixed(3)})`);
      grad.addColorStop(1, "rgba(255, 130, 192, 0)");

      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.8 * m.life + 0.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      drawFourPointStar(m.x, m.y, 2.2 * m.life, `rgba(255, 250, 253, ${(m.life * 0.85).toFixed(3)})`);
    }

    // 3. Double-tap stardust shockwave ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r += (rp.maxR - rp.r) * 0.11;
      rp.life -= 0.032;
      if (rp.life <= 0) {
        ripples.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = `rgba(255, 165, 214, ${(rp.life * 0.36).toFixed(3)})`;
      ctx.lineWidth = 1.6 * rp.life;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 4. Fingertip / cursor magic stardust trail
    for (let i = trailSparks.length - 1; i >= 0; i--) {
      const s = trailSparks[i];
      s.x += s.vx;
      s.y += s.vy;
      s.vx *= 0.96;
      s.vy = s.vy * 0.96 + 0.02;
      s.life -= s.decay;
      if (s.life <= 0) {
        trailSparks.splice(i, 1);
        continue;
      }
      const [r, g, b] = s.col;
      const a = Math.max(0, s.life * 0.85);
      if (s.star) {
        drawFourPointStar(s.x, s.y, s.size * s.life, `rgba(${r},${g},${b},${a.toFixed(3)})`);
      } else {
        const rad = s.size * (0.5 + 0.5 * s.life);
        const rg = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rad * 2.2);
        rg.addColorStop(0, `rgba(${r},${g},${b},${a.toFixed(3)})`);
        rg.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(s.x, s.y, rad * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.globalCompositeOperation = "source-over";
    requestAnimationFrame(renderMagic);
  }

  requestAnimationFrame(renderMagic);
})();
