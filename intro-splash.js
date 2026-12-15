// The opening poem and the scene share the same snowfall.
(() => {
  "use strict";

  const splash = document.getElementById("intro-splash");
  const canvas = document.getElementById("splash-canvas");
  const quoteEl = document.getElementById("splash-quote");
  const hintEl = document.getElementById("splash-hint");
  if (!splash || !canvas) return;
  const stage=document.getElementById("stage");
  const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Populate custom splash text from config.js if provided
  const cfg = window.NOEL_CONFIG || {};
  if (Array.isArray(cfg.splash) && cfg.splash.length && quoteEl) {
    quoteEl.innerHTML = "";
    cfg.splash.forEach((line) => {
      const p = document.createElement("p");
      p.className = "splash-line";
      p.textContent = line;
      quoteEl.appendChild(p);
    });
  }
  if (cfg.splashHint && hintEl) {
    hintEl.textContent = cfg.splashHint;
  }

  // Bypass splash automatically when deep-linking with ?t=... or ?skipSplash=1
  const params = new URLSearchParams(window.location.search);
  if (params.has("t") || params.get("skipSplash") === "1") {
    splash.hidden = true;
    stage.removeAttribute("inert");
    return;
  }

  const ctx = canvas.getContext("2d");
  let cw = 1, ch = 1, dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = window.innerWidth;
    ch = window.innerHeight;
    canvas.width = Math.max(2, Math.floor(cw * dpr));
    canvas.height = Math.max(2, Math.floor(ch * dpr));
  }
  window.addEventListener("resize", resize);
  resize();

  let running=true, leaving=false;
  function renderSplash(now) {
    if (!running) return;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,cw,ch);
    window.NoelSnow.opening(ctx,cw,ch,reduce ? 0 : now/1000,leaving);
    if(!reduce)requestAnimationFrame(renderSplash);
  }
  requestAnimationFrame(renderSplash);

  /* ------------------------------------------------------------------------
     Click / Tap Anywhere -> Unlock music and begin the snowfall
     ------------------------------------------------------------------------ */
  function enterExperience(e) {
    if (leaving) return;
    if (e) e.stopPropagation();
    leaving = true;
    splash.classList.add("leaving");

    // Music starts with the tap. Only the hand icon may request camera access.
    if (window.NoelAudio && typeof window.NoelAudio.startNow === "function") {
      window.NoelAudio.startNow(1500);
    }
    stage.removeAttribute("inert");

    // Crossfade from the poem into the first flakes.
    setTimeout(() => {
      if (window.NoelApp && typeof window.NoelApp.startExperience === "function") {
        window.NoelApp.startExperience();
      }
    }, reduce?0:420);

    // 3. Remove splash completely after smooth 1.15s fade
    setTimeout(() => {
      running = false;
      splash.hidden = true;
      window.removeEventListener("resize", resize);
      canvas.width=canvas.height=1;
    }, reduce?0:1200);
  }

  splash.addEventListener("click", enterExperience);
  splash.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      enterExperience(e);
    }
  });
})();
