/* ==========================================================================
   photo-wall.js — 3D Polaroid Memory Wall (Synced to NoelApp WebGL Camera)
   Reads user photos from config.js (window.NOEL_CONFIG.photos);
   gracefully falls back to 6 built-in winter artworks until user imports photos.
   ========================================================================== */

(() => {
  "use strict";

  const app = window.NoelApp;
  if (!app) return;

  const photoStage = document.getElementById("photo-stage");
  const photoSpotlight = document.getElementById("photo-spotlight");
  const spotlightBackdrop = document.getElementById("spotlight-backdrop");
  const spotlightPolaroid = document.getElementById("spotlight-polaroid");
  const spotlightImg = document.getElementById("spotlight-img");
  const spotlightDate = document.getElementById("spotlight-date");
  const spotlightNote = document.getElementById("spotlight-note");
  const spotlightIndex = document.getElementById("spotlight-index");
  const btnSpotlightClose = document.getElementById("btn-spotlight-close");
  const btnPhotoPrev = document.getElementById("btn-photo-prev");
  const btnPhotoNext = document.getElementById("btn-photo-next");
  const btnFinaleTrigger = document.getElementById("btn-finale-trigger");

  const finaleCard = document.getElementById("finale-card");
  const finaleTo = document.getElementById("finale-to");
  const finaleBody = document.getElementById("finale-body");
  const finaleSign = document.getElementById("finale-sign");
  const btnFinaleClose = document.getElementById("btn-finale-close");
  const btnFinaleReplay = document.getElementById("btn-finale-replay");
  const btnFinaleBack = document.getElementById("btn-finale-back");
  const finaleAcceptWrap = document.getElementById("finale-accept-wrap");
  const btnFinaleAccept = document.getElementById("btn-finale-accept");
  const finaleActions = document.getElementById("finale-actions");

  /* ------------------------------------------------------------------------
     1. Curated Default Artworks (Shown until user puts photos into config.js)
     ------------------------------------------------------------------------ */
  const DEFAULT_ART_SPECS = [
    { title: "初雪的约定", sub: "DEC 24 · FIRST SNOW", bg: ["#0d0919", "#2a1230", "#61254d"], accent: "#ff88c2", motif: "pineNight" },
    { title: "热红酒与炉火", sub: "WINTER EVE · WARMTH", bg: ["#1a0b14", "#4b1829", "#8d374c"], accent: "#ffd199", motif: "bokeh" },
    { title: "零点烟花", sub: "00:00 · MIDNIGHT", bg: ["#0a0a1b", "#1e1538", "#4d2352"], accent: "#ff9ed2", motif: "firework" },
    { title: "冬日来信", sub: "DEAR YOU · AURORA", bg: ["#090e1c", "#1c2444", "#582c59"], accent: "#ffc2e2", motif: "aurora" },
    { title: "圣诞星愿", sub: "MAKE A WISH", bg: ["#110818", "#2d1438", "#6d2b57"], accent: "#ffe6f2", motif: "snowglobe" },
    { title: "岁岁平安", sub: "ALWAYS · PEACE", bg: ["#140a16", "#3a1732", "#783155"], accent: "#ff7eb8", motif: "heartSky" },
  ];

  function createArtDataUrl(spec, idx) {
    const c = document.createElement("canvas");
    c.width = 480;
    c.height = 480;
    const ctx = c.getContext("2d");

    const g = ctx.createLinearGradient(0, 0, 0, 480);
    g.addColorStop(0, spec.bg[0]);
    g.addColorStop(0.58, spec.bg[1]);
    g.addColorStop(1, spec.bg[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 480, 480);

    const rad = ctx.createRadialGradient(240, 210, 12, 240, 210, 230);
    rad.addColorStop(0, `${spec.accent}55`);
    rad.addColorStop(0.55, `${spec.accent}18`);
    rad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, 480, 480);

    let s = (idx + 1) * 9731;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };

    for (let i = 0; i < 95; i++) {
      ctx.fillStyle = `rgba(255, 244, 250, ${0.22 + rnd() * 0.65})`;
      ctx.beginPath();
      ctx.arc(rnd() * 480, rnd() * 420, 0.7 + rnd() * 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    if (spec.motif === "pineNight") {
      ctx.fillStyle = "#fff4fa";
      ctx.shadowColor = "#ff85c0";
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.arc(356, 108, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = spec.bg[0];
      ctx.beginPath();
      ctx.arc(369, 98, 27, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 224, 240, 0.14)";
      ctx.beginPath();
      ctx.ellipse(240, 465, 310, 95, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      for (let t = 0; t < 4; t++) {
        const topY = 140 + t * 52;
        const w = 44 + t * 34;
        ctx.fillStyle = `rgba(255, 215, 236, ${0.28 + t * 0.12})`;
        ctx.beginPath();
        ctx.moveTo(240, topY);
        ctx.lineTo(240 - w, topY + 86);
        ctx.lineTo(240 + w, topY + 86);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "#ff78b8";
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(240, 134, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (spec.motif === "bokeh") {
      for (let i = 0; i < 28; i++) {
        const x = 40 + rnd() * 400;
        const y = 60 + rnd() * 350;
        const r = 14 + rnd() * 44;
        const bg = ctx.createRadialGradient(x, y, 2, x, y, r);
        const col = i % 2 === 0 ? "255, 210, 165" : "255, 145, 198";
        bg.addColorStop(0, `rgba(${col}, 0.55)`);
        bg.addColorStop(0.6, `rgba(${col}, 0.18)`);
        bg.addColorStop(1, `rgba(${col}, 0)`);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (spec.motif === "firework") {
      const centers = [[240, 195, 118], [135, 145, 62], [355, 165, 74]];
      for (const [cx, cy, maxR] of centers) {
        for (let k = 0; k < 34; k++) {
          const ang = (k / 34) * Math.PI * 2;
          const len = maxR * (0.55 + rnd() * 0.5);
          const lg = ctx.createLinearGradient(cx, cy, cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
          lg.addColorStop(0, "rgba(255, 250, 253, 0.95)");
          lg.addColorStop(0.55, "rgba(255, 125, 188, 0.65)");
          lg.addColorStop(1, "rgba(255, 125, 188, 0)");
          ctx.strokeStyle = lg;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
          ctx.stroke();
        }
      }
    } else if (spec.motif === "aurora") {
      for (let b = 0; b < 4; b++) {
        ctx.beginPath();
        for (let x = 0; x <= 480; x += 12) {
          const y = 175 + b * 36 + Math.sin(x * 0.014 + b * 1.1) * 44;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = b % 2 === 0 ? "rgba(255, 145, 205, 0.35)" : "rgba(185, 215, 255, 0.25)";
        ctx.lineWidth = 34;
        ctx.lineCap = "round";
        ctx.stroke();
      }
    } else if (spec.motif === "snowglobe") {
      ctx.strokeStyle = "rgba(255, 224, 240, 0.65)";
      ctx.lineWidth = 3;
      ctx.shadowColor = "#ff85c2";
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.arc(240, 225, 122, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(255, 180, 218, 0.12)";
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(255, 215, 235, 0.26)";
      ctx.fillRect(162, 344, 156, 34);
      for (let i = 0; i < 160; i++) {
        const h = rnd();
        const r = (1 - h) * 62 * Math.sqrt(rnd());
        ctx.fillStyle = i % 3 === 0 ? "#ff88c2" : "#fff6fa";
        ctx.fillRect(240 + (rnd() - 0.5) * 2 * r, 320 - h * 150, 2.5, 2.5);
      }
    } else {
      ctx.shadowColor = "#ff6eb4";
      ctx.shadowBlur = 16;
      for (let i = 0; i < 240; i++) {
        const t = (i / 240) * Math.PI * 2;
        const sc = 7.4 * (0.85 + rnd() * 0.2);
        const hx = 16 * Math.pow(Math.sin(t), 3) * sc;
        const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * sc;
        ctx.fillStyle = i % 4 === 0 ? "#ffffff" : "#ff85c0";
        ctx.beginPath();
        ctx.arc(240 + hx, 232 + hy, 1.5 + rnd() * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return c.toDataURL("image/jpeg", 0.88);
  }

  /* ------------------------------------------------------------------------
     2. Resolve Unified Photo List ({ src, date, caption }) from config.js
     ------------------------------------------------------------------------ */
  const cfg = window.NOEL_CONFIG || {};
  const cfgPhotos = Array.isArray(cfg.photos)
    ? cfg.photos.filter((p) => p && p.src)
    : [];

  const photos = cfgPhotos.length
    ? cfgPhotos.map((p, i) => {
        const num = String(i + 1).padStart(2, "0");
        return {
          src: p.src,
          date: p.date || p.sub || `WINTER · ${num}`,
          caption: p.caption || p.title || `第 ${i + 1} 段冬日回忆`,
          label: p.title || `No.${num}`,
        };
      })
    : DEFAULT_ART_SPECS.map((spec, i) => ({
        src: createArtDataUrl(spec, i),
        date: spec.sub,
        caption: spec.title,
        label: spec.title,
      }));

  const finaleConfig = cfg.finale || {
    albumNote: "有一封信，写给你。",
    lines: [
      "翻完这组回忆，才发现原来每一个瞬间都闪着光。",
      "愿今年冬天落下的每一场雪，都带着好运与温暖落在你肩上。",
      "往后的日子，也要一直开心、平安顺遂。",
    ],
    signature: "Merry Christmas & Always",
  };

  let focusedIdx = -1;
  let priorFocus;
  let frontmostIdx = 0;
  let targetedIdx = -1;
  let inGalaxyMode = false;
  let lastClosedAt = 0;
  let loadSeq = 0;
  document.querySelector("#memory-line span").textContent = "// " + (finaleConfig.albumNote || "有一封信，写给你。");
  let finaleTimer = null;
  let acceptTimer = null;
  let signed = false;
  let finaleActive = false;
  let stageWidth = window.innerWidth;
  let stageHeight = window.innerHeight;
  const cardScreenPos = photos.map(() => ({
    x: 0,
    y: 0,
    halfW: 58,
    halfH: 82,
    rz: -10,
    alpha: 0,
    visible: false,
  }));

  const preloadedSet = new Set();
  function preloadPhotoAt(idx) {
    if (idx < 0 || idx >= photos.length) return;
    const src = photos[idx].src;
    if (!src || preloadedSet.has(src)) return;
    preloadedSet.add(src);
    const img = new Image();
    img.decoding = "async";
    img.src = src;
  }

  // The same fifteen nodes are tiny polaroids nestling in the branches and
  // individual prints in the album. Project the ornaments with the tree camera.
  let pendingPhoto=-1;
  function choose(idx){
    if(inGalaxyMode)openSpotlight(idx);
    else {
      pendingPhoto=idx;
      app.setScatter(1);
    }
  }
  const crop=[28,44,20,31,35,34,38,30,37,35,27,16,33,33,48];
  const photoCardEls=photos.map((item,idx)=>{
    const card=document.createElement("article");
    card.className="polaroid-card";
    card.setAttribute("role","button");
    card.tabIndex=-1;
    card.setAttribute("aria-label","查看照片 · "+item.caption);
    card.innerHTML='<div class="polaroid-frame"><img alt="" draggable="false"></div>';
    const number=document.createElement("span");
    number.className="film-number";
    number.setAttribute("aria-hidden","true");
    number.textContent="▸ "+String(idx+1).padStart(2,"0");
    card.appendChild(number);
    if(crop[idx])card.style.setProperty("--crop",crop[idx]+"%");
    const photo=card.querySelector("img");
    photo.src=item.src;
    photo.alt=item.label;
    photo.addEventListener("error",()=>{
      photo.src=createArtDataUrl(DEFAULT_ART_SPECS[idx%DEFAULT_ART_SPECS.length],idx);
      item.src=photo.src;
    },{once:true});
    card.addEventListener("click",e=>{e.stopPropagation(); choose(idx)});
    card.addEventListener("keydown",e=>{
      if(e.key==="Enter"||e.key===" "){e.preventDefault();choose(idx)}
    });
    photoStage.appendChild(card);
    return card;
  });
  function smoothstep(a,b,x){
    const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
    return t*t*(3-2*t);
  }
  const lerp=(a,b,t)=>a+(b-a)*t;
  const noMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const compact=matchMedia('(max-aspect-ratio: 1/1), (max-width: 820px)');
  let ornamentMode=false, lastActive=false;
  const stage=document.getElementById("stage");
  let layout, settledTarget, settledLayout;
  function filmLayout(width,height,n) {
    const portrait=width/height<.86;
    const cols=Math.min(n,portrait?3:5);
    const rows=Math.ceil(n/cols);
    const span=Math.min(height * (portrait ? .765 : .778),width*rows/cols*1.2);
    const pitch=span/rows;
    const printW=Math.min(width*.88/cols,pitch*.804);
    const angle=portrait?-2.25:-3.3;
    const slope=Math.tan(angle*Math.PI/180);
    const positions=photos.map((_,i)=>{
      const row=Math.floor(i/cols);
      const count=Math.min(n-row*cols,cols);
      const u=i%cols-(count-1)/2;
      const side=row%2?1:-1;
      const offset=side*Math.min(printW*.28,(width-printW*cols)*.235);
      const dx=u*(printW-1)+offset;
      return { x:width/2+dx,y:height*.51+(row-(rows-1)/2)*pitch+dx*slope,
        side, row, tilt:angle, delay:row*.24+(side>0?i%cols:count-1-i%cols)*.104 };
    });
    photoStage.style.setProperty("--frame-width",printW+"px");
    return {width,height,positions,printW};
  }
  app.onFrame(cam=>{
    stageWidth=cam.width;
    stageHeight=cam.height;
    const n=photos.length;
    const expanding=stage.classList.contains("galaxy-mode");
    const onTree=noMotion ? !expanding : cam.scatter<.36;
    const reveal=smoothstep(25.25,27.85,cam.time);
    if(!expanding)pendingPhoto=-1;
    if(onTree!==ornamentMode){
      ornamentMode=onTree;
      photoStage.classList.toggle("pendants",onTree);
    }
    inGalaxyMode=expanding && (noMotion || cam.scatter>=.78);
    if(!inGalaxyMode){
      if(targetedIdx!==-1)clearAim();
      if(!photoSpotlight.hidden)closeSpotlight();
    }else if(pendingPhoto>=0){
      const selected=pendingPhoto;
      pendingPhoto=-1;
      openSpotlight(selected);
    }
    if(lastActive!==inGalaxyMode){
      lastActive=inGalaxyMode;
      stage.classList.toggle("album-ready",inGalaxyMode);
      photoCardEls.forEach(card=>card.tabIndex=inGalaxyMode?0:-1);
    }
    if ((expanding || cam.scatter>0) && (!layout || layout.width!==stageWidth || layout.height!==stageHeight)){
      layout=filmLayout(stageWidth,stageHeight,n);
      layout.positions.forEach(({delay},i)=>photoCardEls[i].style.setProperty("--expose",delay+"s"));
    }
    // Once projected, let CSS handle developing the negatives without
    // writing 15 transforms per frame while the reader looks at a still.
    const settled=inGalaxyMode && cam.scatter>=.992;
    if (settled && settledTarget===targetedIdx && layout===settledLayout) return;
    settledTarget=settled?targetedIdx:null;
    settledLayout=layout;
    const positions=layout?.positions || cardScreenPos;
    const printW=layout?.printW || 0;
    const cardWidth=onTree ? (compact.matches?92:116) : printW;
    const sinP=Math.sin(cam.pitch),cosP=Math.cos(cam.pitch);
    const seconds=-Math.log(Math.max(.00001,1-cam.scatter))/4;
    let best=-Infinity;
    for(let i=0;i<n;i++){
      const el=photoCardEls[i];
      const h=.065+Math.pow((i+.5)/n,1.4)*.72;
      const a=i*2.399963+.55+cam.rotY;
      const r=1.55*(1-h)**.87+.085;
      const y=-1.48+h*3.46+Math.sin(cam.time*1.34+i)*.019;
      const z=Math.sin(a)*r;
      const rz=y*sinP+z*cosP;
      const proj=1.04*cam.height/Math.max(.5,cam.camDist-rz);
      const tx=(.5+cam.offsetX*.5)*cam.width+Math.cos(a)*r*proj;
      const ty=.5*cam.height-(y*cosP-z*sinP-cam.camY)*proj;
      const {x:gx,y:gy,tilt:angle=0,side=0,row=0}=positions[i];
      // Convert the engine's exponential scatter to elapsed seconds so each
      // roll threads in from the opposite edge before the light reaches it.
      const start=Math.min(row*.093,.5);
      const sc=noMotion || cam.still ? Number(expanding) :
        expanding ? smoothstep(start,.68+start,seconds) : smoothstep(0,1,cam.scatter);
      const arc=Math.sin(sc*Math.PI);
      const px=lerp(tx,gx,sc)+arc*side*stageWidth*.21;
      const py=lerp(ty,gy,sc)-arc*stageHeight*.038;
      const isTarget=inGalaxyMode && targetedIdx===i;
      const diameter=Math.min(proj*(cam.isPortrait ? .285 : .243),cam.width*.083);
      const w=lerp(diameter,printW,sc);
      const tilt=lerp((i%2?1:-1)*5+Math.sin(a*3)*4,angle,sc)+arc*side*9;
      const alpha=lerp(reveal*smoothstep(25.2+i*.13,26.55+i*.13,cam.time)*smoothstep(-.12,.55,Math.sin(a))*.94,1,sc);
      const clickable=(inGalaxyMode && sc>.92) || (!expanding && cam.scatter<.025 && reveal>.96 && alpha>.7);
      const depth=1-Math.abs(i-(n-1)*.5)/n;
      el.style.transform="translate3d("+px.toFixed(2)+"px,"+py.toFixed(2)+"px,0) translate(-50%,-50%) rotate("+tilt.toFixed(1)+"deg) scale("+(w/cardWidth).toFixed(4)+")";
      el.style.opacity=alpha.toFixed(3);
      el.style.zIndex=String(Math.round(100+lerp(rz,depth,sc)*18+(isTarget?48:0)));
      el.style.pointerEvents=clickable?"auto":"none";
      el.style.cursor=clickable?"pointer":"default";
      if(depth>best){best=depth;frontmostIdx=i}
      Object.assign(cardScreenPos[i],{x:px,y:py,halfW:w*.5,halfH:w*.54,rz:depth,alpha,visible:clickable && inGalaxyMode});
    }
  });

  /* ------------------------------------------------------------------------
     4. Spotlight Modal + Preload/Fade-In + Touch Swipe + 15th Finale Card
     ------------------------------------------------------------------------ */
  function stopFinaleTypewriter() {
    clearTimeout(finaleTimer);
    finaleTimer = null;
  }

  function setFinaleAtmosphere(on) {
    finaleActive = on;
    if (typeof app.setFinaleBoost === "function") {
      app.setFinaleBoost(on ? 1.0 : 0.0);
    }
    window.dispatchEvent(new CustomEvent(on ? "noel:finale-open" : "noel:finale-close"));
  }

  function swapSpotlightImage(src, alt) {
    const seq = ++loadSeq;
    spotlightImg.classList.add("fading");

    const loader = new Image();
    loader.decoding = "async";
    const reveal = () => {
      if (seq !== loadSeq) return;
      spotlightImg.style.aspectRatio = loader.naturalWidth + "/" + loader.naturalHeight;
      spotlightImg.src = src;
      spotlightImg.alt = alt;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (seq === loadSeq) spotlightImg.classList.remove("fading");
        });
      });
    };

    loader.onload = () => {
      if (typeof loader.decode === "function") {
        loader.decode().then(reveal, reveal);
      } else {
        reveal();
      }
    };
    loader.onerror = () => {
      if(seq!==loadSeq) return;
      if(src.startsWith("data:")) {
        spotlightImg.removeAttribute("src");
        spotlightImg.alt=alt;
        spotlightImg.classList.remove("fading");
      } else swapSpotlightImage(createArtDataUrl(DEFAULT_ART_SPECS[0],0),alt);
    };
    loader.src = src;
  }

  function clearAim() {
    if (targetedIdx !== -1 && photoCardEls[targetedIdx]) {
      photoCardEls[targetedIdx].classList.remove("gesture-targeted");
    }
    targetedIdx = -1;
  }

  function setTargetedCard(nextIdx) {
    if (nextIdx === targetedIdx) return;
    if (targetedIdx !== -1 && photoCardEls[targetedIdx]) {
      photoCardEls[targetedIdx].classList.remove("gesture-targeted");
    }
    targetedIdx = nextIdx;
    if (targetedIdx !== -1 && photoCardEls[targetedIdx]) {
      photoCardEls[targetedIdx].classList.add("gesture-targeted");
    }
  }

  function aimAt(normX, normY, lockCurrent = false) {
    const sx = Math.max(0, Math.min(1, normX)) * stageWidth;
    const sy = Math.max(0, Math.min(1, normY)) * stageHeight;
    if (!inGalaxyMode || !photoSpotlight.hidden) {
      clearAim();
      return { idx: -1, sx, sy };
    }
    if (lockCurrent && targetedIdx !== -1 && cardScreenPos[targetedIdx]?.visible) {
      return { idx: targetedIdx, sx, sy };
    }

    let bestHit = -1;
    let bestHitZ = -Infinity;
    let nearest = -1;
    let bestScore = Infinity;
    const pad = Math.min(stageWidth, stageHeight) < 600 ? 18 : 26;
    const maxSnap = Math.min(stageWidth, stageHeight) < 600 ? 135 : 195;

    for (let i = 0; i < cardScreenPos.length; i++) {
      const sp = cardScreenPos[i];
      if (!sp.visible) continue;
      const dx = sx - sp.x;
      const dy = sy - sp.y;
      if (Math.abs(dx) <= sp.halfW + pad && Math.abs(dy) <= sp.halfH + pad) {
        if (sp.rz > bestHitZ) {
          bestHitZ = sp.rz;
          bestHit = i;
        }
      }
      const dist = Math.hypot(dx, dy);
      if (dist <= maxSnap) {
        // Favor cards closer to the front so front-layer photos feel effortless to select
        const depthBonus = Math.max(0, (sp.rz + 2.5) * 9);
        const score = dist - depthBonus;
        if (score < bestScore) {
          bestScore = score;
          nearest = i;
        }
      }
    }

    const picked = bestHit !== -1 ? bestHit : nearest;
    setTargetedCard(picked);
    return { idx: picked, sx, sy };
  }

  function openSpotlight(idx) {
    if (!photos.length || !inGalaxyMode) return;
    clearAim();
    stopFinaleTypewriter();
    if (finaleActive) setFinaleAtmosphere(false);

    clearTimeout(acceptTimer);
    const previous = focusedIdx;
    if(photoSpotlight.hidden) priorFocus=photoCardEls[idx] || document.activeElement;
    focusedIdx = Math.max(0, Math.min(photos.length - 1, idx));
    const item = photos[focusedIdx];
    const isLast = focusedIdx === photos.length - 1;

    if (finaleCard) finaleCard.hidden = true;
    spotlightPolaroid.hidden = false;
    photoSpotlight.hidden = false;
    photoSpotlight.classList.remove("reading");
    photoSpotlight.setAttribute("aria-label","冬日相册");
    if (!spotlightPolaroid.contains(document.activeElement)) btnSpotlightClose.focus({preventScroll:true});
    const print = spotlightImg.parentElement;
    if (!noMotion && previous !== focusedIdx && print.animate) {
      print.getAnimations().forEach(a=>a.cancel());
      // Lift the chosen frame out of its strip. Subsequent prints slide in
      // from the direction of the swipe, without moving the navigation.
      let dx = previous < focusedIdx ? 40 : -40, dy=12, scale=.94;
      if(previous<0 && layout) {
        const origin=layout.positions[focusedIdx];
        const box=print.getBoundingClientRect();
        dx=origin.x-box.x-box.width/2;
        dy=origin.y-box.y-box.height/2;
        scale=Math.min(.6,layout.printW/box.width);
      }
      print.animate([
        { transform:"translate("+dx+"px,"+dy+"px) scale("+scale+") rotate("+(previous<0?-3:dx*.1)+"deg)",opacity:.5 },
        { transform:"none",opacity:1 }
      ], { duration:previous<0?570:410, easing:"cubic-bezier(.2,.8,.25,1)" });
    }

    swapSpotlightImage(item.src, item.caption);
    if (spotlightDate) spotlightDate.textContent = item.date;
    if (spotlightNote) spotlightNote.textContent = item.caption;
    spotlightIndex.textContent = `${focusedIdx + 1} / ${photos.length}`;

    btnPhotoPrev.disabled = focusedIdx === 0;
    if (!isLast && document.activeElement===btnFinaleTrigger) btnSpotlightClose.focus({preventScroll:true});
    btnFinaleTrigger.hidden=!isLast;
    if (isLast && document.activeElement===btnPhotoNext) btnFinaleTrigger.focus({preventScroll:true});
    btnPhotoNext.disabled = isLast;
    btnFinaleTrigger.classList.toggle("last",isLast);
    btnFinaleTrigger.textContent = signed ? "再读一次信" : "拆开这封信";
    if (!spotlightPolaroid.contains(document.activeElement) || document.activeElement.disabled) {
      (isLast ? btnFinaleTrigger : btnPhotoNext).focus({preventScroll:true});
    }

    // Silently preload next & previous images in the background
    preloadPhotoAt(focusedIdx + 1);
    preloadPhotoAt(focusedIdx - 1);
  }

  function goNext() {
    if (focusedIdx >= photos.length - 1) {
      openFinaleCard();
    } else {
      openSpotlight(focusedIdx + 1);
    }
  }

  function goPrev() {
    if (focusedIdx > 0) {
      openSpotlight(focusedIdx - 1);
    }
  }

  function openFinaleCard() {
    if (!finaleCard || !inGalaxyMode || finaleActive) return;
    if (photoSpotlight.hidden) priorFocus=document.activeElement;
    clearAim();
    photoSpotlight.classList.add("reading");
    photoSpotlight.setAttribute("aria-label","圣诞来信");
    stopFinaleTypewriter();
    spotlightPolaroid.hidden = true;
    finaleCard.hidden = false;
    photoSpotlight.hidden = false;

    if (finaleTo) {
      finaleTo.textContent =
        typeof app.getRecipient === "function" ? app.getRecipient() : "To：亲爱的你";
    }
    if (finaleSign) {
      finaleSign.textContent = finaleConfig.signature || "Merry Christmas";
      finaleSign.classList.remove("shown");
    }
    if (finaleAcceptWrap) finaleAcceptWrap.classList.remove("revealed");
    if (finaleActions) finaleActions.classList.remove("revealed");
    if (btnFinaleAccept) {
      btnFinaleAccept.classList.remove("accepted");
      btnFinaleAccept.textContent = finaleConfig.acceptLabel || "收下这份圣诞祝福";
    }

    const lines =
      Array.isArray(finaleConfig.lines) && finaleConfig.lines.length
        ? finaleConfig.lines
        : ["圣诞快乐，愿冬日与好运常伴。"];

    finaleBody.replaceChildren();
    finaleBody.setAttribute("aria-label","轻点信纸可显示全文");
    const lineEls = lines.map(() => {
      const p = document.createElement("p");
      p.className = "finale-line";
      finaleBody.appendChild(p);
      return p;
    });

    setFinaleAtmosphere(true);
    btnFinaleClose.focus({preventScroll:true});

    // Smooth character-by-character typewriter effect (tap letter body to reveal instantly)
    let lineIdx = 0;
    let charIdx = 0;
    let typingDone = false;
    const caret = document.createElement("span");
    caret.className = "finale-caret";
    caret.setAttribute("aria-hidden", "true");

    function finishTyping() {
      if (typingDone) return;
      typingDone = true;
      stopFinaleTypewriter();
      caret.remove();
      for (let i = 0; i < lines.length; i++) {
        lineEls[i].textContent = lines[i];
      }
      if (finaleSign) finaleSign.classList.add("shown");
      finaleAcceptWrap.classList.add("revealed");
      finaleActions.classList.add("revealed");
      if (!manualScroll) finaleCard.scrollTo({ top: finaleCard.scrollHeight, behavior: "smooth" });
    }

    let manualScroll = noMotion || signed;
    finaleCard.onscroll = () => {
      if (finaleCard.scrollTop + 1 < lastScroll) manualScroll = true;
      lastScroll = finaleCard.scrollTop;
    };
    let lastScroll = 0;
    finaleCard.onclick = e => {
      if (e.target.closest("button") || typingDone) return;
      manualScroll = true;
      finishTyping();
    };

    function typeNext() {
      if (typingDone) return;
      if (lineIdx >= lines.length) {
        finishTyping();
        return;
      }
      const text = lines[lineIdx];
      const el = lineEls[lineIdx];
      charIdx++;
      el.textContent = text.slice(0, charIdx);
      el.appendChild(caret);

      if (!manualScroll && finaleCard.scrollHeight > finaleCard.clientHeight) {
        const overflow=caret.getBoundingClientRect().bottom-finaleCard.getBoundingClientRect().bottom+42;
        if (overflow>0) finaleCard.scrollTop+=overflow;
      }

      if (charIdx < text.length) {
        const ch = text[charIdx - 1];
        const delay = /[，。！？：、—…（）]/.test(ch) ? 115 : 34;
        finaleTimer = setTimeout(typeNext, delay);
      } else {
        lineIdx++;
        charIdx = 0;
        finaleTimer = setTimeout(typeNext, 240);
      }
    }

    if (finaleCard) finaleCard.scrollTop = 0;
    if(noMotion || signed)finishTyping();
    else finaleTimer=setTimeout(typeNext,700);
  }

  function closeSpotlight() {
    if (photoSpotlight.hidden && focusedIdx === -1 && !finaleActive) return;
    stopFinaleTypewriter();
    if (finaleActive) setFinaleAtmosphere(false);
    clearTimeout(acceptTimer);
    ++loadSeq;
    focusedIdx = -1;
    lastClosedAt = performance.now();
    photoSpotlight.hidden = true;
    photoSpotlight.classList.remove("reading");
    if(priorFocus && priorFocus.isConnected && priorFocus!==document.body)priorFocus.focus({preventScroll:true});
    spotlightPolaroid.hidden = false;
    if (finaleCard) finaleCard.hidden = true;
  }

  btnSpotlightClose.addEventListener("click", (e) => {
    e.stopPropagation();
    closeSpotlight();
  });
  spotlightBackdrop.addEventListener("click", closeSpotlight);
  // Some touch browsers suppress the first synthetic click after a fling.
  // Use the release itself for taps, preserving native keyboard/mouse clicks.
  function onPageTurn(button,turn) {
    let touch, lastTap=-Infinity;
    button.addEventListener("pointerdown",e=>{
      if(e.isPrimary && e.pointerType==="touch") touch=e;
    });
    button.addEventListener("pointercancel",()=>{touch=null});
    button.addEventListener("pointerup",e=>{
      if(touch?.pointerId!==e.pointerId) return;
      const start=touch;
      touch=null;
      if (button.disabled || Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)>14) return;
      lastTap=performance.now();
      turn();
    });
    button.addEventListener("click",e=>{
      if(e.detail && performance.now()-lastTap<400) return;
      turn();
    });
  }
  onPageTurn(btnPhotoPrev,goPrev);
  onPageTurn(btnPhotoNext,goNext);
  if (btnFinaleTrigger) {
    btnFinaleTrigger.addEventListener("click", (e) => {
      e.stopPropagation();
      openFinaleCard();
    });
  }
  if (btnFinaleClose) {
    btnFinaleClose.addEventListener("click", (e) => {
      e.stopPropagation();
      closeSpotlight();
    });
  }
  if (btnFinaleBack) {
    btnFinaleBack.addEventListener("click", (e) => {
      e.stopPropagation();
      app.setScatter(0);
    });
  }
  if (btnFinaleReplay) {
    btnFinaleReplay.addEventListener("click", (e) => {
      e.stopPropagation();
      openSpotlight(0);
    });
  }
  if (btnFinaleAccept) {
    btnFinaleAccept.addEventListener("click", (e) => {
      e.stopPropagation();
      if (btnFinaleAccept.classList.contains("accepted")) return;
      const rect = btnFinaleAccept.getBoundingClientRect();
      btnFinaleAccept.classList.add("accepted");
      btnFinaleAccept.textContent =
        finaleConfig.acceptedLabel || "✨ 已签收 · 2027 也要一起走";

      // Immediate joyful button sparkle feedback
      window.dispatchEvent(
        new CustomEvent("noel:wish-accepted", {
          detail: {
            x: rect.left + rect.width * 0.5,
            y: rect.top + rect.height * 0.5,
          },
        })
      );

      // Pause briefly (~950ms) so recipient savors the "✨ 已签收" glow, then return to Christmas Tree for the Grand Finale Show!
      acceptTimer=setTimeout(() => {
        signed=true;
        closeSpotlight();
        app.setScatter(0);
        if (typeof app.triggerWishBurst === "function") {
          app.triggerWishBurst();
        }
        window.dispatchEvent(new CustomEvent("noel:grand-finale"));
      }, 950);
    });
  }

  // A tap leaves the print on screen. The backdrop or × returns to the film.
  let swipe=null;
  spotlightPolaroid.addEventListener("pointerdown",e=>{
    if(!e.isPrimary || e.target.closest("button")) return;
    swipe={x:e.clientX, y:e.clientY};
    spotlightPolaroid.setPointerCapture(e.pointerId);
  });
  spotlightPolaroid.addEventListener("pointercancel",()=>{swipe=null});
  spotlightPolaroid.addEventListener("pointerup",e=>{
    if(!e.isPrimary || !swipe) return;
    const dx=e.clientX-swipe.x, dy=e.clientY-swipe.y;
    swipe=null;
    if(Math.abs(dx)>42 && Math.abs(dx)>Math.abs(dy)) dx<0?goNext():goPrev();
  });

  window.addEventListener("keydown", (e) => {
    if (photoSpotlight.hidden) {
      if(e.key==="Escape" && document.getElementById("stage").classList.contains("galaxy-mode")){
        pendingPhoto=-1;
        app.setScatter(0);
      }
      return;
    }
    if(e.key==="Tab"){
      const container=photoSpotlight;
      const buttons=[...container.querySelectorAll("button:not([hidden]):not(:disabled)")].filter(b=>b.getClientRects().length);
      const idx=buttons.indexOf(document.activeElement);
      e.preventDefault();
      buttons[(idx+(e.shiftKey?-1:1)+buttons.length)%buttons.length]?.focus();
      return;
    }
    if (e.key === "Escape") closeSpotlight();
    else if (finaleActive && e.key===" " && !finaleSign.classList.contains("shown")) {
      e.preventDefault();
      finaleBody.click();
    }
    else if (finaleActive && e.key==="ArrowDown") finaleCard.scrollBy(0,66);
    else if (finaleActive && e.key==="ArrowUp") finaleCard.scrollBy(0,-66);
    else if (!finaleActive) {
      if (e.key === "ArrowLeft") goPrev();
      else if (e.key === "ArrowRight") goNext();
    }
  });

  window.NoelPhotoWall = {
    aimAt,
    clearAim,
    getTargetedIndex() {
      return targetedIdx;
    },
    openTargeted() {
      if (!inGalaxyMode) return -1;
      if (performance.now() - lastClosedAt < 850) return -1;
      const target = targetedIdx !== -1 ? targetedIdx : frontmostIdx;
      openSpotlight(target);
      return !photoSpotlight.hidden ? target : -1;
    },
    openFrontmost() {
      if (!inGalaxyMode) return false;
      if (performance.now() - lastClosedAt < 900) return false;
      const target = targetedIdx !== -1 ? targetedIdx : frontmostIdx;
      openSpotlight(target);
      return !photoSpotlight.hidden;
    },
    openAt(idx) {
      openSpotlight(idx);
    },
    nextPhoto() {
      if (photoSpotlight.hidden || finaleActive) return false;
      goNext();
      return true;
    },
    prevPhoto() {
      if (photoSpotlight.hidden || finaleActive) return false;
      goPrev();
      return true;
    },
    openFinale: openFinaleCard,
    closeSpotlight,
    isSpotlightOpen() {
      return !photoSpotlight.hidden;
    },
    isFinaleOpen() {
      return finaleActive;
    },
  };

  window.addEventListener("noel:replay",()=>{
    signed=false;
  });
  app.redraw();
})();
