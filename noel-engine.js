/* ==========================================================================
   noel-engine.js — 3D Luminous Particle Christmas Tree & Galaxy Engine
   Pure WebGL + Custom GLSL Shaders + Multi-Pass Dual-Scale HDR Bloom
   Desktop + Mobile (iOS / Android / WeChat) Adaptive Performance & Gestures
   ========================================================================== */

(() => {
  "use strict";

  /* ------------------------------------------------------------------------
     1. Load Greeting from config.js + XSS-Safe Dynamic ?to= URL Parameter
     ------------------------------------------------------------------------ */
  const USER_CFG = window.NOEL_CONFIG || {};

  function sanitizeParamText(raw, maxLen = 24) {
    if (typeof raw !== "string") return "";
    // Strip control chars, angle brackets (defense-in-depth alongside textContent), collapse spaces
    return raw
      .replace(/[\u0000-\u001F\u007F<>]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, maxLen);
  }

  function formatRecipientLine(rawName) {
    const clean = sanitizeParamText(rawName, 24);
    if (!clean) return "TO: 亲爱的你";
    if (/^to\s*[:：]/i.test(clean)) return clean;
    return `To：${clean}`;
  }

  // Fallback chain: ?to= URL param -> config.toName -> config.to -> "亲爱的你"
  let recipientRaw = USER_CFG.toName || USER_CFG.to || "亲爱的你";
  let titleRaw = USER_CFG.title || "Merry Christmas";
  let poemLines =
    Array.isArray(USER_CFG.poem) && USER_CFG.poem.length
      ? [...USER_CFG.poem]
      : [
          "圣诞快乐！",
          "但愿这个冬天，爱与好运同在，",
          "在无法预料的未来里，",
          "我们平安就好。",
          "祝眉目舒展，顺问冬安。",
        ];

  try {
    const params = new URLSearchParams(window.location.search);
    const urlTo = sanitizeParamText(params.get("to") || "", 24);
    if (urlTo) recipientRaw = urlTo;
    const urlTitle = sanitizeParamText(params.get("title") || "", 36);
    if (urlTitle) titleRaw = urlTitle;
    if (params.get("poem")) {
      const lines = params
        .get("poem")
        .split("\n")
        .map((l) => sanitizeParamText(l, 48))
        .filter(Boolean);
      if (lines.length) poemLines = lines;
    }
  } catch (_) {
    // ignore malformed params
  }

  const greeting = {
    title: titleRaw,
    to: formatRecipientLine(recipientRaw),
    poem: poemLines,
  };

  document.title = greeting.title || "Merry Christmas";

  const name = greeting.to.replace(/^to\s*[:：]\s*/i,"");
  const lastNote=USER_CFG.postscript || ["希望你往后的日子，","比我认识你时更加快乐。"];
  // The typewriter, letter particles and shader share this clock. Each effect
  // begins when its statement lands. Source text is displayed, never evaluated.
  const CODE_SCRIPT = [
    ["// Christmas Eve", .10, .93],
    ["const light = gift.open();", 1.17, 2.42, "gift"],
    ["await light.spiral();", 3.16, 4.12, "spiral"],
    ["",4.13,4.14],
    ["const dust = light.scatter();", 5.12, 6.36, "scatter"],
    ["await dust.gather();", 7.02, 7.96, "gather"],
    ["",7.97,7.98],
    ["const tree = new Pine();", 8.58, 9.56, "seed"],
    ["await tree.bloom(dust);", 9.85, 10.88, "tree"],
    ["await dust.trace(ribbon);", 13.17, 14.36, "ribbon"],
    ["tree.tip = heart(dust);", 15.88, 16.97, "heart"],
    ["",16.98,16.99],
    ["const you = "+JSON.stringify(name)+";", 18.43,19.88,"name"],
    ["write("+JSON.stringify(greeting.title)+", you);", 20.24,21.57,"write"],
    ["",21.58,21.59],
    ...lastNote.map((line,i)=>["// "+line,26.25+i*1.36,27.48+i*1.36]),
  ].map(([text,start,end,cue],i)=>({text,start,end,cue,num:i+1}));
  const T_WRITE_START=21.57;
  const FINISHED=Math.max(30,CODE_SCRIPT[CODE_SCRIPT.length-1].end+1);

  /* ------------------------------------------------------------------------
     2. Syntax Highlighter for noel.js
     ------------------------------------------------------------------------ */
  const KEYWORDS = new Set(["const", "new", "await", "let", "var"]);

  function escapeHtml(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function highlightLine(text) {
    if (!text) return "";
    if (text.trimStart().startsWith("//")) {
      return `<span class="tok-comment">${escapeHtml(text)}</span>`;
    }
    let out = "";
    let i = 0;
    while (i < text.length) {
      const ch = text[i];
      if (ch === '"' || ch === "'") {
        let j = i + 1;
        while (j < text.length && text[j] !== ch) j++;
        if (j < text.length) j++;
        out += `<span class="tok-string">${escapeHtml(text.slice(i, j))}</span>`;
        i = j;
      } else if (/[A-Za-z_$]/.test(ch)) {
        let j = i + 1;
        while (j < text.length && /[A-Za-z0-9_$]/.test(text[j])) j++;
        const word = text.slice(i, j);
        const cls = KEYWORDS.has(word) ? "tok-keyword" : "tok-ident";
        out += `<span class="${cls}">${escapeHtml(word)}</span>`;
        i = j;
      } else if (/\s/.test(ch)) {
        out += ch;
        i++;
      } else {
        out += `<span class="tok-punct">${escapeHtml(ch)}</span>`;
        i++;
      }
    }
    return out;
  }

  /* ------------------------------------------------------------------------
     3. Deterministic PRNG & Math Helpers
     ------------------------------------------------------------------------ */
  function createRNG(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function treeEnvelopeRadius(h) {
    return 1.55 * Math.pow(clamp(1 - h, 0, 1), 0.87) + 0.02;
  }

  /* ------------------------------------------------------------------------
     4. Adaptive Particle Budget (Mobile 60fps + Desktop Ultra-Dense)
     ------------------------------------------------------------------------ */
  const isCompactDevice =
    Math.min(window.innerWidth, window.innerHeight) < 620 ||
    /Mobi|Android|iPhone|iPad|MicroMessenger/i.test(navigator.userAgent);

  function buildSceneData() {
    const rand = createRNG(20261225);
    const k = isCompactDevice ? 0.55 : 1.0;

    const N_TREE = Math.round(85800 * k);
    const N_SPARKLE = Math.round(1840 * k);
    const N_RIBBON = Math.round(14400 * k);
    const N_HEART = Math.round(2020 * k);
    const N_GIFT = Math.round(4420 * k);
    const N_FLOOR = Math.round(5750 * k);
    const N_COMET = Math.round(4650 * k);
    const N_SNOW = Math.round(1670 * k);
    const N_EMBERS = Math.round(148 * k);

    const total =
      N_TREE + N_SPARKLE + N_RIBBON + N_HEART + N_GIFT + N_FLOOR + N_COMET + N_SNOW + N_EMBERS;

    const aTarget = new Float32Array(total * 3);
    const aNebula = new Float32Array(total * 3);
    const aColor = new Float32Array(total * 3);
    const aMeta = new Float32Array(total * 4);
    const aExtra = new Float32Array(total * 4);

    let idx = 0;

    function pushParticle(
      tx, ty, tz,
      nx, ny, nz,
      r, g, b,
      size, role, prog, seed,
      shapeType, ex1, ex2, ex3
    ) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      aTarget[i3] = tx;
      aTarget[i3 + 1] = ty;
      aTarget[i3 + 2] = tz;

      aNebula[i3] = nx;
      aNebula[i3 + 1] = ny;
      aNebula[i3 + 2] = nz;

      aColor[i3] = r;
      aColor[i3 + 1] = g;
      aColor[i3 + 2] = b;

      aMeta[i4] = size;
      aMeta[i4 + 1] = role;
      aMeta[i4 + 2] = prog;
      aMeta[i4 + 3] = seed;

      aExtra[i4] = shapeType;
      aExtra[i4 + 1] = ex1;
      aExtra[i4 + 2] = ex2;
      aExtra[i4 + 3] = ex3;
      idx++;
    }

    function sampleNebulaDisc() {
      const a = rand() * Math.PI * 2;
      const rad = Math.pow(rand(), 0.65) * 1.65;
      const thickness = (1.0 - rad / 1.9) * 0.24 + 0.04;
      const ny = -0.68 + (rand() - 0.5) * thickness * 2.0 + Math.sin(a * 3.0) * 0.04;
      return [Math.cos(a) * rad, ny, Math.sin(a) * rad];
    }

    const Y_BOTTOM = -1.46;
    const Y_TOP = 2.00;
    const TREE_H = Y_TOP - Y_BOTTOM;
    const mobileBoost = isCompactDevice ? 1.14 : 1.0;

    /* The same branch geometry drives the snow, needles, lights and glass. */
    const TAU = Math.PI * 2;
    const tiers = 11;
    const boughs = [];
    let weightSum = 0;
    for (let t=0;t<tiers;t++) {
      const h = 1 - Math.pow(1-t/tiers,1.24);
      const count = Math.round(16-h*9);
      for (let j=0;j<count;j++) {
        const len = treeEnvelopeRadius(h) * (.86+.17*rand());
        weightSum += Math.pow(len,1.1)+.12;
        boughs.push({
          theta: (j + rand()*.32)*TAU/count + t*2.4,
          y: Y_BOTTOM + h*TREE_H + (rand()-.5)*.178, h,
          len, weightSum, bend: (rand()-.5)*.28, hue:rand(),
          forks: Math.round(8+len*6), tilt: .7+.46*rand()
        });
      }
    }
    // The main bough droops under the weight of the snow, then curls up at its tip.
    function frond(b,u,side,f,length) {
      const w = (1-b.h*.68) * (.5+Math.sin(Math.PI*u)*.58);
      const q = (.7 + .3*Math.sin(83*u+26*b.theta))*w*f;
      const angle = b.theta+b.bend*u;
      const r = b.len*(u+(1-u)*f*.28);
      const s = side*q*length;
      const y = b.y + (.49*(1-u)**1.5+.097*u**8)*(1-b.h*.55)*b.tilt
        + (.047+.145*f)*q + .032*Math.sin(25*u+b.theta*2)*w;
      return [r*Math.cos(angle)-s*Math.sin(angle),y,r*Math.sin(angle)+s*Math.cos(angle)];
    }
    let bi = 0;
    for (let i=0; i<N_TREE; i++) {
      while(bi+1<boughs.length && boughs[bi].weightSum < weightSum*i/N_TREE) bi++;
      const b=boughs[bi];
      const fork=Math.floor(rand()*b.forks), side=rand()>.5?1:-1;
      const u=(fork+.6)/b.forks, f=rand()**.85;
      const [x,y,z]=frond(b,u,side,f,.31);
      const ice=rand();
      const lit=clamp(.16+f*.48+u*.38+(rand()-.5)*.32,0,1);
      const shade=(.31+.89*u)*(.55+.81*f)*(.79+.57*rand())*1.39;
      const flake = ice>.49;
      const tip=ice>.918;
      const spread=(.075+.095*(1-f))*(1-b.h*.5);
      const [nx,ny,nz]=sampleNebulaDisc();
      const rim=lit*lit;
      const c=tip ? [1.19,.96,1.06] :
        flake ? [.46+.59*rim,.32+.47*rim,.41+.57*rim] :
        b.hue>.34 ? [.35+.39*rim,.061+.087*rim,.18+.28*rim] :
                     [.22+.25*rim,.128+.092*rim,.25+.14*rim];
      pushParticle(x+(rand()-.5)*spread,y+(ice-.4)*spread*1.44,z+(rand()-.5)*spread,
        nx,ny,nz,c[0]*shade,c[1]*shade,c[2]*shade,
        (tip ? 2+rand()*1.9 : 1.86+rand()*3.46)*mobileBoost,0,b.h,rand()*TAU,
        0,0,0,0);
    }
    // Little hanging stars. Light rays pulse on separate beats.
    for (let i=0;i<N_SPARKLE;i++){
      const b=boughs[Math.floor(rand()*boughs.length)];
      const u=.54+.52*rand(), big=i<168;
      const [x,y,z]=frond(b,u,rand()<.5?-1:1,rand(),.32);
      const hue=rand();
      const col=hue<.12?[1.63,.91,.36]:hue<.54?[1.47,.40,.78]:[1.42,1.21,1.35];
      const [nx,ny,nz]=sampleNebulaDisc();
      pushParticle(x,y,z,
        nx,ny,nz,...col,(big ? 18+rand()*22 : 3.6+rand()**3*7),
        0,b.h,rand()*TAU, big?3:1,0,0,0);
    }

    /* Pink silk. Two strands turn around each other under the moving light. */
    for(let i=0;i<N_RIBBON;i++){
      const p=1-Math.sqrt(1-i/N_RIBBON);
      const a=TAU*4.16*p+.16, h=.014+p*.955;
      const q=rand(), wisp=q<.67;
      const width=.127*(1-.51*p);
      const d=wisp?(rand()+rand()+rand()-1.5)*1.95: q<.74?-.26:.40;
      const twist=Math.sin(p*44+.2);
      const offset=d*width*twist+(rand()-.5)*.024;
      const r=treeEnvelopeRadius(h)*1.035+.033+d*width*Math.cos(p*44+.2);
      const y=Y_BOTTOM+h*TREE_H+.10+offset+.08*Math.sin(p*28+1);
      const pearl=i%53===0;
      const color=pearl?[1.6,1.24,1.41]:wisp?(rand()<.75?[1.21,.094,.39]:[1.1,.55,.84]):
        q<.74?[.99,.36,.73]:[1.33,.34,.67];
      const x=r*Math.cos(a),z=r*Math.sin(a);
      pushParticle(x,y,z,x*.35,-.65,z*.35,...color,
        pearl?16+rand()*11:wisp?1.66+rand()*3.26:2.76+rand()*1.02,
        1,p,rand()*TAU,pearl?3:0,0,0,0);
    }

    /* ---- D. 3D Sparkling Particle Heart Topper + Crystal Jewel Core ---- */
    const HEART_Y = Y_TOP + 0.21;
    const HEART_SCALE = 0.0189;
    for (let i = 0; i < N_HEART; i++) {
      // Reserve last 24 points for radiant 4-point diamond jewel glint at heart center
      if (i >= N_HEART - 24) {
        const a = rand() * Math.PI * 2;
        const dr = rand() * 0.05;
        pushParticle(
          Math.cos(a) * dr,
          HEART_Y + 0.03 + Math.sin(a) * dr,
          (rand() - 0.5) * 0.03,
          0, HEART_Y + 0.5, 0,
          1.75 * mobileBoost, 1.42 * mobileBoost, 1.62 * mobileBoost,
          (5.5 + rand() * 5.2) * mobileBoost,
          2, rand(), rand() * 6.283,
          1, 0, 0, 0
        );
        continue;
      }

      const t = rand() * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hy =
        13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);

      const onRim = rand() < 0.88;
      const fill = onRim ? 0.875 + rand() * 0.148 : 0.26 + Math.sqrt(rand()) * 0.64;
      const maxDepth = Math.sqrt(Math.max(0.02, 1.0 - fill * fill * 0.82)) * 4.4;
      const hz = (rand() - 0.5) * 2.0 * maxDepth;

      const rimBoost = onRim ? 1.08 : 0.45;
      const sparkle = rand() < 0.14;
      const cr = (1.34 + 0.4 * rimBoost) * (sparkle ? 1.15 : 1.0) * mobileBoost;
      const cg = (0.116 + 0.24 * rimBoost) * (sparkle ? 1.38 : 1.0) * mobileBoost;
      const cb = (0.50 + 0.37 * rimBoost) * (sparkle ? 1.22 : 1.0) * mobileBoost;

      pushParticle(
        hx * fill * HEART_SCALE,
        HEART_Y + (hy + 2.4) * fill * HEART_SCALE,
        hz * HEART_SCALE,
        (rand() - 0.5) * 0.85, HEART_Y + 0.55, (rand() - 0.5) * 0.85,
        cr, cg, cb,
        (sparkle ? 4.4 + rand() * 3.0 : 1.85 + rand() * 2.15) * mobileBoost,
        2, rand(), rand() * 6.283,
        sparkle ? 1 : 0, 0, 0, 0
      );
    }

    /* ---- E. Luxury 3-Box Gift Cluster at Base (Hero Silver + Gold & Blush Minis) ---- */
    const GIFT_Y = -1.86;
    const giftSpecs = [
      // Hero center silver-white gift box with neon-pink bow (opens on gift.open())
      { cx: 0.0, cz: 0.50, gw: 0.17, gh: 0.16, rot: 0.35, frac: 0.62,
        boxCol: [0.98, 0.96, 1.06], ribCol: [1.42, 0.52, 0.90], canOpen: true },
      // Left companion warm champagne-gold mini gift with rose bow
      { cx: -0.35, cz: 0.36, gw: 0.105, gh: 0.11, rot: -0.42, frac: 0.19,
        boxCol: [1.18, 0.96, 0.68], ribCol: [1.38, 0.50, 0.84], canOpen: false },
      // Right companion blush-pink mini gift with frosted white bow
      { cx: 0.35, cz: 0.30, gw: 0.115, gh: 0.095, rot: 0.62, frac: 0.19,
        boxCol: [1.16, 0.72, 0.94], ribCol: [1.28, 1.22, 1.32], canOpen: false },
    ];

    for (let i = 0; i < N_GIFT; i++) {
      const f = i / N_GIFT;
      const spec = f < 0.62 ? giftSpecs[0] : (f < 0.81 ? giftSpecs[1] : giftSpecs[2]);
      const GW = spec.gw;
      const GH = spec.gh;
      let tx = 0, ty = 0, tz = 0;
      let cr = spec.boxCol[0], cg = spec.boxCol[1], cb = spec.boxCol[2];
      let size = 1.85 + rand() * 1.4;
      let isLid = 0;

      const part = rand();
      const ribHalf = GW * 0.2;
      if (part < 0.54) {
        const face = Math.floor(rand() * 5);
        const u = (rand() - 0.5) * 2.0;
        const v = rand();
        const edgeU = rand() < 0.34 ? (u < 0 ? -0.98 : 0.98) : u;
        if (face === 0) { tx = edgeU * GW; ty = GIFT_Y + v * GH; tz = GW; }
        else if (face === 1) { tx = edgeU * GW; ty = GIFT_Y + v * GH; tz = -GW; }
        else if (face === 2) { tx = GW; ty = GIFT_Y + v * GH; tz = edgeU * GW; }
        else if (face === 3) { tx = -GW; ty = GIFT_Y + v * GH; tz = edgeU * GW; }
        else { tx = u * GW; ty = GIFT_Y; tz = (rand() - 0.5) * 2.0 * GW; }

        if (Math.abs(tx) < ribHalf || Math.abs(tz) < ribHalf) {
          cr = spec.ribCol[0]; cg = spec.ribCol[1]; cb = spec.ribCol[2]; size += 0.55;
        } else {
          const eb =
            Math.abs(Math.abs(tx) - GW) < 0.02 || Math.abs(Math.abs(tz) - GW) < 0.02
              ? 1.24
              : 0.84;
          cr *= eb; cg *= eb; cb *= eb;
        }
      } else if (part < 0.78) {
        isLid = spec.canOpen ? 1 : 0;
        const LW = GW * 1.08;
        const LH = GH * 0.27;
        if (rand() < 0.62) {
          tx = (rand() - 0.5) * 2.0 * LW;
          tz = (rand() - 0.5) * 2.0 * LW;
          ty = GIFT_Y + GH + LH;
        } else {
          const s = Math.floor(rand() * 4);
          const u = (rand() - 0.5) * 2.0 * LW;
          if (s === 0) { tx = u; tz = LW; }
          else if (s === 1) { tx = u; tz = -LW; }
          else if (s === 2) { tx = LW; tz = u; }
          else { tx = -LW; tz = u; }
          ty = GIFT_Y + GH + rand() * LH;
        }
        if (Math.abs(tx) < ribHalf * 1.1 || Math.abs(tz) < ribHalf * 1.1) {
          cr = spec.ribCol[0] * 1.05; cg = spec.ribCol[1] * 1.05; cb = spec.ribCol[2] * 1.05;
          size += 0.55;
        } else {
          cr *= 1.08; cg *= 1.08; cb *= 1.08;
        }
      } else {
        isLid = spec.canOpen ? 1 : 0;
        const a = rand() * Math.PI * 2;
        const bowR = GW * 0.62 * Math.abs(Math.sin(2.0 * a)) + 0.014;
        tx = Math.cos(a) * bowR;
        tz = Math.sin(a) * bowR * 0.58 + (rand() - 0.5) * 0.025;
        ty = GIFT_Y + GH + GH * 0.30 + Math.abs(Math.sin(a * 2.0)) * (GH * 0.44) + (rand() - 0.5) * 0.012;
        cr = spec.ribCol[0] * 1.08; cg = spec.ribCol[1] * 1.08; cb = spec.ribCol[2] * 1.08;
        size = 1.9 + rand() * 1.6;
      }

      const ca = Math.cos(spec.rot), sa = Math.sin(spec.rot);
      const rx = tx * ca - tz * sa + spec.cx;
      const rz = tx * sa + tz * ca + spec.cz;

      pushParticle(
        rx, ty, rz, rx, ty, rz,
        cr * mobileBoost, cg * mobileBoost, cb * mobileBoost,
        size * mobileBoost, 3, spec.canOpen ? 0.0 : 0.6, rand() * 6.283,
        0, 0, 0, isLid
      );
    }

    /* ---- F. Concentric Stardust Floor Rings ---- */
    const FLOOR_Y = -1.89;
    for (let i = 0; i < N_FLOOR; i++) {
      const a = rand() * Math.PI * 2;
      let rad, ringIntensity;
      if (rand() < 0.62) {
        const ringIdx = Math.floor(rand() * 7);
        const ringRadii = [0.62, 1.05, 1.48, 1.92, 2.4, 2.92, 3.5];
        rad = ringRadii[ringIdx] + (rand() + rand() - 1.0) * (0.1 + ringIdx * 0.025);
        ringIntensity = 1.15 - ringIdx * 0.1;
      } else {
        rad = 0.18 + Math.pow(rand(), 0.72) * 3.55;
        ringIntensity = 0.78 * (1.0 - smoothstep(0.5, 3.6, rad));
      }

      const tx = Math.cos(a) * rad;
      const tz = Math.sin(a) * rad;
      const fade = (1.0 - smoothstep(1.85, 3.85, rad)) * ringIntensity * mobileBoost;
      const isPink = rand() < 0.72;

      pushParticle(
        tx, FLOOR_Y + (rand() - 0.5) * 0.025, tz,
        tx * 0.2, FLOOR_Y, tz * 0.2,
        (isPink ? 1.22 : 1.18) * fade,
        (isPink ? 0.51 : 0.86) * fade,
        (isPink ? 0.82 : 1.14) * fade,
        (1.12 + rand() * 2.0) * mobileBoost,
        4, clamp(rad / 3.6, 0, 1), rand() * 6.283,
        0, 0, 0, 0
      );
    }

    /* ---- G. Comet Orb, Lens Flare & Nebula Vortex ---- */
    const cometCoreCount = Math.round(240 * k);
    const cometTrailEnd = Math.round(3390 * k);
    for (let i = 0; i < N_COMET; i++) {
      let subType = 1;
      if (i < cometCoreCount) subType = 0;
      else if (i >= cometTrailEnd) subType = 2;

      const prog =
        subType === 1
          ? (i - cometCoreCount) / Math.max(1, cometTrailEnd - cometCoreCount)
          : rand();
      const [nx, ny, nz] = sampleNebulaDisc();

      let cr = 1.45, cg = 0.78, cb = 1.12;
      let size = 2.4 + rand() * 2.4;
      let shape = 0;
      let ex1 = (rand() - 0.5) * 2.0;
      let ex2 = (rand() - 0.5) * 2.0;

      if (subType === 0) {
        if (i < cometCoreCount * 0.46) {
          const ca = rand() * Math.PI * 2;
          const crDist = Math.pow(rand(), 1.9) * 0.11;
          const coreFall = Math.exp(-crDist * crDist * 110.0);
          cr = 1.95 * (0.55 + 0.45 * coreFall);
          cg = 1.55 * (0.55 + 0.45 * coreFall);
          cb = 1.8 * (0.55 + 0.45 * coreFall);
          size = i < 16 ? 6.5 + rand() * 5.0 : 2.8 + rand() * 3.2;
          shape = i < 16 ? 1 : 0;
          ex1 = Math.cos(ca) * crDist;
          ex2 = Math.sin(ca) * crDist;
        } else {
          const sign = rand() < 0.5 ? -1 : 1;
          const dist = Math.pow(rand(), 1.85);
          const fall = Math.exp(-dist * 3.4);
          cr = 1.65 * fall;
          cg = 1.02 * fall;
          cb = 1.38 * fall;
          size = 1.8 + fall * 3.8;
          ex1 = sign * dist * 1.25;
          ex2 = (rand() - 0.5) * 0.025 * fall;
        }
      } else if (subType === 1) {
        const isSpark = rand() < 0.24;
        cr = isSpark ? 1.58 : 1.32;
        cg = isSpark ? 1.02 : 0.48;
        cb = isSpark ? 1.36 : 0.88;
        size = isSpark ? 4.2 + rand() * 3.4 : 1.8 + rand() * 2.6;
        shape = isSpark ? 1 : 0;
      } else {
        cr = 1.26; cg = 0.46; cb = 0.86;
        size = 1.8 + rand() * 2.4;
      }

      const sa = rand() * Math.PI * 2;
      const sr = 0.4 + Math.pow(rand(), 0.55) * 2.55;
      pushParticle(
        Math.cos(sa) * sr, -0.35 + (rand() - 0.5) * 2.75, Math.sin(sa) * sr,
        nx, ny, nz,
        cr * mobileBoost, cg * mobileBoost, cb * mobileBoost,
        size * mobileBoost, 5, prog, rand() * 6.283,
        shape, ex1, ex2, subType
      );
    }

    /* ---- H. Ambient Snowfall & Starfield ---- */
    for (let i = 0; i < N_SNOW; i++) {
      const isCloseFlake = rand() < 0.35;
      const lum = isCloseFlake ? 0.58 + rand() * 0.42 : 0.24 + rand() * 0.38;
      const tint = rand() < 0.22;

      pushParticle(
        (rand() - 0.5) * 14.5,
        (rand() - 0.5) * 9.5,
        (rand() - 0.5) * 9.5 - 1.2,
        0, 0, 0,
        lum * (tint ? 1.0 : 0.94),
        lum * (tint ? 0.84 : 0.95),
        lum * 1.02,
        isCloseFlake ? 1.75 + rand() ** 3 * 5.6 : 1.2 + rand() * 1.3,
        6, rand(), rand() * 6.283,
        isCloseFlake && rand() < 0.14 ? 1 : 0,
        0.075 + rand() * 0.21,
        (rand() - 0.5) * 0.35,
        0
      );
    }

    /* ---- I. Dreamy Rising Wish Embers / Warm Bokeh Fireflies (role = 7) ---- */
    for (let i = 0; i < N_EMBERS; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = 1.05 + rand() * 2.35;
      const isGold = rand() < 0.45;
      pushParticle(
        Math.cos(ang) * rad,
        -1.9 + rand() * 4.6,
        Math.sin(ang) * rad,
        0, 0, 0,
        (isGold ? 1.12 : 1.08) * mobileBoost,
        (isGold ? 0.96 : 0.52) * mobileBoost,
        (isGold ? 0.56 : 0.88) * mobileBoost,
        (4.2 + rand() * 5.8) * mobileBoost,
        7, rand(), rand() * 6.283,
        2, // shapeType = 2 -> silky soft bokeh orb
        0.16 + rand() * 0.24, // upward rise speed
        rad,
        ang
      );
    }

    return { total, aTarget, aNebula, aColor, aMeta, aExtra };
  }

  /* ------------------------------------------------------------------------
     5. GLSL Shaders (Particle Choreography + Galaxy Morph + HDR Bloom)
     ------------------------------------------------------------------------ */
  const PARTICLE_VS = `
    precision highp float;

    attribute vec3 aTarget;
    attribute vec3 aNebula;
    attribute vec3 aColor;
    attribute vec4 aMeta;
    attribute vec4 aExtra;

    uniform float uTime;
    uniform float uDpr;
    uniform float uAspect;
    uniform float uRotY;
    uniform float uUserRotY;
    uniform float uPitch;
    uniform float uCamDist;
    uniform float uCamY;
    uniform float uOffsetX;
    uniform float uScatter;
    uniform float uBeat;
    uniform float uFinaleBoost;
    uniform float uWishBurst;
    uniform float uUnit;
    uniform float uSnow;
    float square(float a){return a*a;}

    varying vec3 vColor;
    varying float vAlpha;
    varying float vShape;
    varying float vScreen;

    float clamp01(float x) { return clamp(x, 0.0, 1.0); }
    float ss(float a, float b, float x) {
      float t = clamp01((x - a) / (b - a));
      return t * t * (3.0 - 2.0 * t);
    }
    float easeOut(float t) {
      float u = 1.0 - clamp01(t);
      return 1.0 - u * u * u;
    }

    vec3 rotY(vec3 p, float a) {
      float c = cos(a);
      float s = sin(a);
      return vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
    }

    vec3 rotX(vec3 p, float a) {
      float c = cos(a);
      float s = sin(a);
      return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
    }

    vec3 cometPos(float p) {
      float h = clamp01(p);
      float ang = h * 3.15 * 6.2831853 + 1.1;
      float r = (1.18 * pow(1.0 - h, 0.72) + 0.05) * ss(0.0, 0.12, h);
      float y = -1.48 + h * 3.55;
      return vec3(cos(ang) * r, y, sin(ang) * r);
    }

    void main() {
      float size = aMeta.x;
      float role = aMeta.y;
      float prog = aMeta.z;
      float seed = aMeta.w;

      vec3 pos = aTarget;
      vec3 col = aColor;
      float alpha = 0.0;
      float shape = aExtra.x;
      float rotAngle = uRotY;
      vScreen=0.;

      if (role < 0.5) {
        float formT = ss(10.86, 14.30, uTime);
        float rank=prog*.78+.084*fract(seed*1.72);
        float appear = ss(rank, rank+.18, formT);
        if (appear > 0.001) {
          float settle = easeOut(appear);
          vec3 startP = rotY(aNebula, (1.0-settle)*3.1 + uTime*.81);
          startP.y += (1.0 - settle) * 0.28 * sin(seed + uTime * 3.0);
          pos = mix(startP, aTarget, settle);
          pos=rotY(pos,(1.-settle)*2.1);

          float waveFlash = exp(-square((appear - 0.55) * 4.5));
          col = mix(col, vec3(1.55, 0.62, 1.05), waveFlash * 0.35);

          float twinkle = 0.86 + 0.14 * sin(uTime * 2.6 + seed * 3.0);
          if (shape > 0.5) {
            twinkle = 0.45 + 0.75 * pow(0.5 + 0.5 * sin(uTime * 3.4 + seed * 5.0), 2.5);
          }
          if (shape>2.5 && shape<3.5){
            twinkle=.18+2.3*pow(.5+.5*sin(uTime*2.04+seed*6.),6.);
          }
          if (uWishBurst > 0.01) {
            float wavePos = fract(uTime * 0.48);
            float sweep = exp(-square((prog - wavePos) * 6.5)) * uWishBurst;
            col = mix(col, col * vec3(1.8,2.5,1.1), sweep * .67);
            col *= (1.0 + uWishBurst * 0.35);
            size *= (1.0 + sweep * 0.45);
          }
          alpha = smoothstep(0.0, 0.25, appear) * twinkle;
          pos = rotY(pos, rotAngle);
          float depth=pos.z/(1.78-1.57*prog);
          float occlusion=mix(.16,1.,ss(-.57,.52,depth));
          if(shape<.5) {
            alpha*=occlusion*(.74+.076*uBeat);
            vScreen=.24*(1.-uScatter);
          } else {
            alpha*=mix(ss(-.28,.46,depth),1.,uScatter)*(.87+.25*uBeat);
          }
        }
      } else if (role < 1.5) {
        float ribT = ss(14.30, 17.05, uTime);
        float appear = ss(prog * 0.90, prog * 0.90 + 0.10, ribT);
        if (appear > 0.001) {
          float headBoost = exp(-square((ribT - prog) * 14.0)) * (1.0 - ss(16.86, 17.34, uTime));
          pos = aTarget + vec3(0.0, (1.0 - appear) * 0.08, 0.0);
          pos = rotY(pos, rotAngle);

          float frontShade = mix(0.24,1.18,ss(-.54,.34,pos.z/(1.68-1.43*prog)));
          // Flowing liquid-starlight shimmer ascending smoothly along the ribbon
          float flowWave = 0.86 + 0.28 * pow(0.5 + 0.5 * sin(prog * 22.0 - uTime * 2.8), 3.0);
          float pulse = (0.92 + 0.08 * sin(uTime * 2.2 - prog * 12.0 + seed)) * flowWave;
          col *= (frontShade * pulse + headBoost * 1.15 + uBeat * 0.24);
          size *= (1.0 + headBoost * 0.65 + uBeat * 0.08);
          alpha = appear * frontShade;
        }
      } else if (role < 2.5) {
        float heartT = ss(16.96, 18.25, uTime);
        if (heartT > 0.001) {
          float settle = easeOut(heartT);
          vec3 swirl = rotY(aNebula, (1.0 - settle) * 5.0);
          pos = mix(swirl, aTarget, settle);
          float beat = 1.0 + 0.028 * sin(uTime * 2.6) + uBeat * 0.045 + uWishBurst * (0.09 + 0.06 * sin(uTime * 9.0));
          beat+=.028*pow(.5+.5*sin(5.28*uTime),7.);
          pos.xz *= beat;
          pos.y = 2.21 + (pos.y - 2.21) * beat;
          pos = rotY(pos, sin(uTime * 0.85) * 0.19 + sin(uUserRotY)*.36);

          float ignFlash = exp(-square((heartT - 0.72) * 5.0));
          float burstTwinkle = uWishBurst * (1.15 + 0.75 * sin(uTime * 13.0 + seed * 8.0));
          col = mix(col, vec3(1.95, 1.55, 1.15), uWishBurst * 0.35);
          col *= (0.98 + 0.55 * ignFlash + uBeat * 0.26 + burstTwinkle);
          size *= (1.0 + uWishBurst * 0.45);
          float tw = 0.76 + 0.24 * sin(uTime * 4.2 + seed * 6.0);
          alpha = smoothstep(0.0, 0.35, heartT) * tw;
        }
      } else if (role < 3.5) {
        // Hero box appears at t=0; companion mini gifts materialize gracefully as the tree finishes
        float intro = prog < 0.3 ? ss(3.20, 3.73, uTime) : ss(13.22, 14.67, uTime);
        float lidOpen = ss(3.81, 4.22, uTime) * (1.0 - ss(5.70, 6.80, uTime));
        if (aExtra.w > 0.5) {
          pos.y += lidOpen * 0.14;
          pos.x += lidOpen * 0.03;
        }
        float openGlow = exp(-square((uTime - 4.21) * 1.6));
        col += vec3(0.45, 0.20, 0.35) * openGlow * (prog < 0.3 ? 1.0 : 0.25);
        pos = rotY(pos, sin(uUserRotY)*.24);
        alpha = intro * .90;
      } else if (role < 4.5) {
        float initHalo = ss(2.73, 4.2, uTime) * (1.0 - ss(0.18, 0.45, prog)) * 0.42;
        float bloomT = ss(9.50, 14.9, uTime);
        float ringAppear = ss(prog * 0.72, prog * 0.72 + 0.28, bloomT);
        alpha = max(initHalo, ringAppear * 0.95);
        if (alpha > 0.001) {
          pos = rotY(aTarget, -uTime * 0.08 + uRotY * 0.35);
          // Outward expanding starlight ripple wave across concentric floor rings
          float rippleSpd = 0.13 + uWishBurst * 0.22;
          float ripple = exp(-square(fract(prog - uTime * rippleSpd) - 0.5) * 18.0) * (0.42 + uBeat * 0.45 + uWishBurst * 1.1);
          col *= (1.0 + ripple + uWishBurst * 0.35);
          alpha *= (0.80 + 0.20 * sin(uTime * 1.8 + seed * 4.0));
        }
      } else if (role < 5.5) {
        float subType = aExtra.w;
        float spT = (uTime - 4.15) / 2.23;
        float scT = (uTime - 6.38) / 1.59;
        float gaT = (uTime - 7.97) / 2.87;
        float absorb = 1.0 - ss(11.13, 13.7, uTime);

        if (uTime >= 3.94 && absorb > 0.001) {
          if (subType < 0.5) {
            float born = ss(3.94, 4.15, uTime);
            float alive = 1.0 - ss(6.32, 6.72, uTime);
            vec3 head = mix(vec3(0.0, -1.48, 0.0), cometPos(clamp01(spT)), ss(4.11, 4.19, uTime));
            head = rotY(head, rotAngle * 0.4);
            pos = head + vec3(aExtra.y, aExtra.z, 0.0) * (0.25 + 0.85 * ss(4.15, 4.65, uTime));
            alpha = born * alive;
          } else if (subType < 1.5) {
            if (uTime < 6.38) {
              float trailAge = spT - prog;
              if (trailAge >= 0.0 && trailAge < 0.52) {
                vec3 cp = cometPos(prog);
                float spread = trailAge * 0.42;
                pos = cp + vec3(aExtra.y, aExtra.z, sin(seed)) * spread;
                pos = rotY(pos, rotAngle * 0.4);
                alpha = (1.0 - trailAge / 0.52) * ss(0.0, 0.03, trailAge);
              }
            } else {
              vec3 burst = mix(cometPos(prog), aTarget, easeOut(clamp01(scT)));
              vec3 disc = rotY(aNebula, uTime * 1.15 + gaT*1.55);
              pos = mix(burst, disc, ss(0.,1.,gaT));
              pos=rotY(pos,ss(0.,1.,gaT)*3.32);
              pos = rotY(pos, rotAngle * 0.5);
              alpha = absorb * (0.75 + 0.25 * sin(uTime * 5.0 + seed));
            }
          } else {
            float appear = ss(6.38, 7.64, uTime);
            vec3 burst = aTarget * 1.15;
            vec3 disc = rotY(aNebula, uTime * 1.35 + seed * 0.2);
            pos = mix(burst, disc, ss(0.,1.,gaT));
              pos=rotY(pos,ss(0.,1.,gaT)*3.32);
            pos = rotY(pos, rotAngle * 0.5);
            alpha = appear * absorb * 0.88;
          }
        }
      } else if (role < 6.5) {
        float speed = aExtra.y;
        float sway = aExtra.z * (1.0 + uFinaleBoost * 0.35 + uWishBurst * 0.65);
        float yWrap = mod(aTarget.y - uSnow * speed + 4.75, 9.5) - 4.75;
        float xSway = aTarget.x + sin(uTime * 0.55 + seed) * sway;
        pos = vec3(xSway, yWrap, aTarget.z);
        col *= (1.0 + uFinaleBoost * 0.55 + uWishBurst * 0.85);
        size *= (1.0 + uFinaleBoost * 0.25 + uWishBurst * 0.42);
        alpha = (0.55 + 0.45 * sin(uTime * 1.9 + seed * 3.0)) * (1.0 + uFinaleBoost * 0.35 + uWishBurst * 0.45);
      } else {
        // Role 7: Dreamy rising warm bokeh wish embers spiraling gently around the tree
        float appear = ss(10.32, 14.90, uTime);
        float rise = aExtra.y * (1.0 + uFinaleBoost * 0.4 + uWishBurst * 1.2);
        float rad = aExtra.z * (1.0 + uScatter * 0.65);
        float ang = aExtra.w + uTime * 0.16 + sin(uTime * 0.5 + seed) * 0.25;
        float cycle = fract(prog + uSnow * aExtra.y * 0.16);
        float y = -1.9 + cycle * 4.7;
        pos = vec3(cos(ang) * rad, y, sin(ang) * rad);
        pos = rotY(pos, uUserRotY * 0.85);
        float edgeFade = sin(cycle * 3.14159265);
        float flicker = 0.55 + 0.45 * sin(uTime * 2.4 + seed * 4.0);
        col *= (1.0 + uFinaleBoost * 0.45 + uWishBurst * 0.75);
        size *= (1.0 + uFinaleBoost * 0.22 + uWishBurst * 0.35);
        alpha = appear * edgeFade * flicker * (0.48 + uBeat * 0.25 + uFinaleBoost * 0.35 + uWishBurst * 0.4);
      }

      // Smooth GPU Galaxy Scatter Morph (Double-tap: Tree <-> Starfield Photo Galaxy)
      if (uScatter > 0.001 && role < 5.5) {
        float sc = smoothstep(0.0, 1.0, uScatter);
        float swirlA = seed * 3.17 + prog * 9.42 + uTime * 0.14;
        float arm = floor(fract(seed * 7.13) * 3.0) * 2.0943951;
        float gRad = 1.45 + fract(seed * 13.71 + prog * 1.9) * 4.35;
        float gAng = arm + gRad * 0.68 + (fract(seed * 5.31) - 0.5) * 1.1 + uTime * 0.10;
        float gY = (fract(seed * 19.47) - 0.5) * (2.65 - gRad * 0.22) + sin(swirlA) * 0.24;
        vec3 galaxyPos = vec3(cos(gAng) * gRad, gY, sin(gAng) * gRad);
        galaxyPos = rotY(galaxyPos, uUserRotY * 0.9);

        vec3 midPos = rotY(pos, sc * (1.8 + fract(seed * 2.7) * 2.4));
        pos = mix(midPos, galaxyPos, sc);

        if (role > 2.5 && role < 3.5) {
          alpha *= (1.0 - sc * 0.88);
        } else if (role > 3.5 && role < 4.5) {
          alpha *= (1.0 - sc * 0.42);
        } else {
          col = mix(col, col * vec3(1.12, 1.08, 1.18), sc * 0.65);
        }
      }

      if(role<5.5 && uScatter>0.0){
        float g=smoothstep(0.,1.,uScatter);
        if(shape>2.5) shape=1.;
        alpha*=1.-g*.49;
        size*=1.-g*.36;
        col=mix(col,vec3(.84,.48,.76)*length(col),g*.8);
      }
      vec3 camP = pos;
      bool isTreeSpace = (role < 5.5 || role > 6.5);
      if (isTreeSpace) {
        camP = rotX(camP, uPitch);
      }
      camP.z -= uCamDist;
      camP.y -= uCamY;

      float fov = 2.08;
      float invZ = 1.0 / max(0.35, -camP.z);
      vec2 ndc = vec2(
        (camP.x * fov / uAspect) * invZ + (isTreeSpace ? uOffsetX : 0.0),
        (camP.y * fov) * invZ
      );

      gl_Position = vec4(ndc, clamp((-camP.z - 0.5) / 24.0, -1.0, 1.0), 1.0);

      float perspScale = (5.4 * invZ) * uDpr * (uCamDist / 6.25) * 0.92;
      float finalSize = size * perspScale;
      if(role<4.5) {
        float sceneScale=uUnit * 6.0 * invZ;
        finalSize=size*uDpr*mix(sceneScale,perspScale/uDpr,uScatter);
        if (finalSize<1.0) alpha*=max(.23,finalSize);
      }
      if(role>5.5 && role<6.5) alpha*=.62*ss(0.,4.5,uTime);
      if(role>6.5) alpha*=.69;
      if(-camP.z<.52 || alpha < .002) {
        gl_Position=vec4(2.,2.,2.,1.); alpha=0.;
      }
      gl_PointSize = alpha <= 0.002 ? 0.0 : clamp(finalSize, 1.0, 42.0 * uDpr);

      vColor = col;
      vAlpha = alpha;
      vShape = shape;
    }
  `;

  const PARTICLE_FS = `
    precision highp float;
    varying vec3 vColor;
    varying float vAlpha;
    varying float vShape;
    varying float vScreen;

    void main() {
      if (vAlpha <= 0.002) discard;

      vec2 p = gl_PointCoord * 2.0 - 1.0;
      float d2 = dot(p, p);
      if (d2 > 1.0) discard;

      float mask;
      if(vShape>2.5) {
        vec2 q=abs(p);
        float rays=exp(-q.x*42.-q.y*2.2)+exp(-q.y*44.-q.x*2.7);
        mask=(exp(-d2*125.)*1.55+exp(-d2*13.)*.15+rays*1.17)*(1.-d2);
      } else if (vShape > 1.5) {
        // Silky soft depth-of-field bokeh orb (for rising wish embers)
        float soft = exp(-d2 * 2.4) * 0.68 + exp(-d2 * 7.5) * 0.32;
        mask = soft * (1.-smoothstep(0.2,1.,d2));
      } else if (vShape > 0.5) {
        float ax = abs(p.x);
        float ay = abs(p.y);
        float crossRay =
          exp(-ay * 10.5) * exp(-ax * 2.3) +
          exp(-ax * 10.5) * exp(-ay * 2.3);
        float core = exp(-d2 * 14.0);
        mask = clamp(core * 1.15 + crossRay * 0.68, 0.0, 1.0) * (1.-smoothstep(0.55,1.,d2));
      } else {
        float core = exp(-d2 * 10.5) * 0.88;
        float halo = exp(-d2 * 3.0) * 0.24;
        mask = (core + halo) * (1.-smoothstep(0.45,1.,d2));
      }

      float a = mask * vAlpha;
      gl_FragColor = vec4(vColor * a, a*vScreen);
    }
  `;

  const QUAD_VS = `
    precision highp float;
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = aPos * 0.5 + 0.5;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const BRIGHT_FS = `
    precision highp float;
    uniform sampler2D uTex;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(uTex, vUv).rgb;
      float lum = max(c.r, max(c.g, c.b));
      float soft = smoothstep(0.24, 0.92, lum);
      gl_FragColor = vec4(c * soft, 1.0);
    }
  `;

  const BLUR_FS = `
    precision highp float;
    uniform sampler2D uTex;
    uniform vec2 uDir;
    varying vec2 vUv;
    void main() {
      vec3 sum = texture2D(uTex, vUv).rgb * 0.227027;
      sum += texture2D(uTex, vUv + uDir * 1.384615).rgb * 0.316216;
      sum += texture2D(uTex, vUv - uDir * 1.384615).rgb * 0.316216;
      sum += texture2D(uTex, vUv + uDir * 3.230769).rgb * 0.070270;
      sum += texture2D(uTex, vUv - uDir * 3.230769).rgb * 0.070270;
      gl_FragColor = vec4(sum, 1.0);
    }
  `;

  const COMPOSITE_FS = `
    precision highp float;
    uniform sampler2D uScene;
    uniform sampler2D uBloomTight;
    uniform sampler2D uBloomWide;
    uniform vec4 uStage;
    uniform vec4 uCrown;
    uniform vec2 uFloor;
    varying vec2 vUv;
    void main(){
      vec3 base=texture2D(uScene,vUv).rgb;
      vec3 soft=texture2D(uBloomTight,vUv).rgb;
      vec3 glow=texture2D(uBloomWide,vUv).rgb;
      float aspect=uStage.x, time=uStage.y, scatter=uStage.z, beat=uStage.w;
      vec2 pos=(vUv-uCrown.xy)*vec2(aspect,1.);
      vec2 k=pos/uCrown.w;
      float d=length(k);
      float a=atan(k.y,k.x+.000001);
      float shimmer=uCrown.z*(.89+.09*sin(time*2.78)+beat*.18);
      float diffraction=exp(-abs(k.y)*130.-abs(k.x)*1.72)+exp(-abs(k.x)*110.-abs(k.y)*4.1);
      float glint=pow(abs(cos(4.*a)),38.)*exp(-d*5.)*.93+1.4*exp(-d*17.);
      vec3 star=(vec3(1.,.61,.72)*(.47*diffraction+glint)+vec3(.29,.022,.096)*exp(-d*1.3))*shimmer;
      vec2 g=vec2(pos.x*.29,vUv.y-uFloor.x)/uCrown.w;
      vec3 haze=vec3(.062,.009,.033)*exp(-dot(g,g)*.51)*uFloor.y;
      vec3 hdr=base*1.18+soft*.59+glow*.68+(haze+star)*(1.-scatter);
      gl_FragColor=vec4(1.-exp(-hdr*1.29),1.);
    }
  `;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error("Shader error:", gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error("Program link error:", gl.getProgramInfoLog(prog));
      return null;
    }
    return prog;
  }

  function createFBO(gl, width, height) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return ok ? { fbo, tex, width, height } : null;
  }

  /* ------------------------------------------------------------------------
     6. DOM Setup for noel.js, Greeting & Whisper Hint
     ------------------------------------------------------------------------ */
  const stage = document.getElementById("stage");
  const canvas = document.getElementById("scene-canvas");
  const codeLinesEl = document.getElementById("code-lines");
  const greetingPanelEl = document.getElementById("greeting-panel");
  const greetingTitleEl = document.getElementById("greeting-title");
  const greetingToEl = document.getElementById("greeting-to");
  const greetingPoemEl = document.getElementById("greeting-poem");
  const giftHotspot = document.getElementById("gift-hotspot");
  const starButton=document.getElementById("star-button");
  const whisperHint = document.getElementById("whisper-hint");

  greetingTitleEl.textContent = greeting.title;
  greetingTitleEl.classList.toggle("long",greeting.title.length>17);
  greetingToEl.textContent = greeting.to;
  greetingPoemEl.innerHTML = "";
  const poemLineEls = greeting.poem.map((line) => {
    const p = document.createElement("p");
    p.className = "poem-line";
    p.textContent = line;
    greetingPoemEl.appendChild(p);
    return p;
  });

  codeLinesEl.innerHTML = "";
  const codeRowEls = CODE_SCRIPT.map((item) => {
    const li = document.createElement("li");
    li.className = "code-row";
    if(item.cue)li.dataset.cue=item.cue;
    if(item.num>14)li.classList.add("ps");
    if(!item.text)li.classList.add("blank");
    li.innerHTML = `<span class="line-num">${item.num}</span><span class="line-content"></span>`;
    codeLinesEl.appendChild(li);
    return {
      li,
      content: li.querySelector(".line-content"),
      lastChars: -1,
      wasActive: false,
    };
  });

  let celebrationBannerUntil = 0;
  let shownRow=-1;
  const editor=codeLinesEl.parentElement;
  function followCursor(index) {
    if(shownRow===index)return;
    shownRow=index;
    if(innerWidth>=1.08*innerHeight) {
      editor.style.height="";
      codeLinesEl.style.removeProperty("--offset");
      return;
    }
    const used=codeRowEls.slice(0,index+1).filter(row=>!row.li.classList.contains("blank"));
    const first=used[Math.max(0,used.length-8)]?.li;
    if(!first)return;
    const offset=first.offsetTop-codeRowEls[0].li.offsetTop;
    codeLinesEl.style.setProperty("--offset",-offset+"px");
    const active=codeRowEls[index].li;
    const fromTop=editor.getBoundingClientRect().top;
    editor.style.height=Math.max(36,Math.min(innerHeight*.244-fromTop,active.offsetTop-first.offsetTop+active.offsetHeight+4))+"px";
  }
  window.addEventListener("resize",()=>{
    const index=shownRow;
    shownRow=-1;
    followCursor(Math.max(0,index));
  });


  function updateWhisperHint() {
    if (!whisperHint) return;
    const now = performance.now();
    const inBanner = now < celebrationBannerUntil;
    whisperHint.classList.toggle("visible", inBanner);
    const text = inBanner ? (USER_CFG.finale?.acceptedLabel || "圣诞快乐") : "";
    if (whisperHint.textContent!==text) whisperHint.textContent=text;
  }

  function updateCodeAndGreeting(timeSec) {
    let activeIdx = 0;
    for (let i = 0; i < CODE_SCRIPT.length; i++) {
      if (CODE_SCRIPT[i].text && timeSec >= CODE_SCRIPT[i].start) activeIdx = i;
    }

    for (let i = 0; i < CODE_SCRIPT.length; i++) {
      const spec = CODE_SCRIPT[i];
      const row = codeRowEls[i];
      const visible = timeSec >= spec.start;
      row.li.classList.toggle("visible", visible);
      const isActive = visible && i === activeIdx;
      const cue=spec.cue;
      if (cue && timeSec>=spec.end && timeSec<spec.end+1.04) {
        const elapsed=(timeSec-spec.end)/1.04;
        row.content.style.opacity=(1-.72*Math.sin(Math.PI*Math.pow(elapsed,.51))**2).toFixed(2);
      } else if(row.content.style.opacity)row.content.style.removeProperty("opacity");
      row.li.classList.toggle("active", isActive);

      if (!visible) {
        if (row.lastChars !== 0) {
          row.content.innerHTML = "";
          row.lastChars = 0;
        }
        row.wasActive = false;
        continue;
      }

      const dur = Math.max(0.01, spec.end - spec.start);
      const frac = clamp((timeSec - spec.start) / dur, 0, 1);
      const chars = Math.floor(frac * spec.text.length);
      if (chars !== row.lastChars || isActive !== row.wasActive) {
        const sliced = spec.text.slice(0, chars);
        const caret = isActive ? '<span class="caret" aria-hidden="true"></span>' : "";
        row.content.innerHTML = highlightLine(sliced) + caret;
        row.lastChars = chars;
        row.wasActive = isActive;
      }
    }

    followCursor(activeIdx);
    greetingTitleEl.classList.toggle("revealed",timeSec>=T_WRITE_START);
    greetingTitleEl.style.setProperty("--ink", (smoothstep(T_WRITE_START,T_WRITE_START+1.72,timeSec)*119-9)+"%");
    greetingPanelEl.classList.toggle("written",timeSec>T_WRITE_START+1.72);
    stage.classList.toggle("crowned",timeSec>18.15);
    stage.classList.toggle("writing",timeSec>.01 && timeSec<18.2);
    stage.classList.toggle("invitation",timeSec>29.2 && timeSec<35.5);
    stage.classList.toggle("replayable",timeSec>=18.25);
    greetingToEl.classList.toggle("revealed", timeSec >= T_WRITE_START + 1.16);
    for (let i = 0; i < poemLineEls.length; i++) {
      poemLineEls[i].classList.toggle(
        "revealed",
        timeSec >= T_WRITE_START + 1.85 + i * 0.58
      );
    }
    stage.classList.toggle("formed",timeSec>=FINISHED);
    updateWhisperHint();
  }

  /* ------------------------------------------------------------------------
     7. Initialize WebGL Renderer & Dual-Scale HDR Bloom
     ------------------------------------------------------------------------ */
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    powerPreference: "high-performance",
  });

  if (!gl) {
    updateCodeAndGreeting(FINISHED);
    return window.snowPostcard(greeting);
  }

  const particleProg = createProgram(gl, PARTICLE_VS, PARTICLE_FS);
  const brightProg = createProgram(gl, QUAD_VS, BRIGHT_FS);
  const blurProg = createProgram(gl, QUAD_VS, BLUR_FS);
  const compositeProg = createProgram(gl, QUAD_VS, COMPOSITE_FS);

  if(!particleProg || !compositeProg || !blurProg || !brightProg) {
    updateCodeAndGreeting(FINISHED);
    return window.snowPostcard(greeting);
  }
  const sceneData = buildSceneData();
  const compositing={};
  for (const key of ['uCrown','uStage','uFloor','uScene','uBloomTight','uBloomWide'])
    compositing[key]=gl.getUniformLocation(compositeProg,key);

  function makeBuffer(data) {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return buf;
  }

  const bufTarget = makeBuffer(sceneData.aTarget);
  const bufNebula = makeBuffer(sceneData.aNebula);
  const bufColor = makeBuffer(sceneData.aColor);
  const bufMeta = makeBuffer(sceneData.aMeta);
  const bufExtra = makeBuffer(sceneData.aExtra);
  for (const key of ['aTarget','aNebula','aColor','aMeta','aExtra'])delete sceneData[key];
  const quadBuf = makeBuffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));

  const locP = {
    aTarget: gl.getAttribLocation(particleProg, "aTarget"),
    aNebula: gl.getAttribLocation(particleProg, "aNebula"),
    aColor: gl.getAttribLocation(particleProg, "aColor"),
    aMeta: gl.getAttribLocation(particleProg, "aMeta"),
    aExtra: gl.getAttribLocation(particleProg, "aExtra"),
    uTime: gl.getUniformLocation(particleProg, "uTime"),
    uDpr: gl.getUniformLocation(particleProg, "uDpr"),
    uAspect: gl.getUniformLocation(particleProg, "uAspect"),
    uRotY: gl.getUniformLocation(particleProg, "uRotY"),
    uUserRotY: gl.getUniformLocation(particleProg, "uUserRotY"),
    uPitch: gl.getUniformLocation(particleProg, "uPitch"),
    uCamDist: gl.getUniformLocation(particleProg, "uCamDist"),
    uCamY: gl.getUniformLocation(particleProg, "uCamY"),
    uOffsetX: gl.getUniformLocation(particleProg, "uOffsetX"),
    uScatter: gl.getUniformLocation(particleProg, "uScatter"),
    uBeat: gl.getUniformLocation(particleProg, "uBeat"),
    uFinaleBoost: gl.getUniformLocation(particleProg, "uFinaleBoost"),
    uUnit: gl.getUniformLocation(particleProg, "uUnit"),
    uSnow: gl.getUniformLocation(particleProg, "uSnow"),
    uWishBurst: gl.getUniformLocation(particleProg, "uWishBurst"),
  };

  let fboScene = null, fboBloomA = null, fboBloomB = null, fboBloomC = null, fboBloomD = null;
  let useBloom = true;
  let renderW = 1, renderH = 1, dpr = 1;

  function resize() {
    dpr = Math.min(Math.max(1.25,window.devicePixelRatio || 1), 2.5,
      Math.sqrt(3600000/Math.max(1,innerWidth*innerHeight)));
    for(const old of [fboScene,fboBloomA,fboBloomB,fboBloomC,fboBloomD]) if(old) {
      gl.deleteTexture(old.tex);
      gl.deleteFramebuffer(old.fbo);
    }
    renderW = Math.max(2, Math.floor(window.innerWidth * dpr));
    renderH = Math.max(2, Math.floor(window.innerHeight * dpr));
    canvas.width = renderW;
    canvas.height = renderH;

    const halfW = Math.max(2, renderW >> 1);
    const halfH = Math.max(2, renderH >> 1);
    const quarterW = Math.max(2, renderW >> 2);
    const quarterH = Math.max(2, renderH >> 2);

    fboScene = createFBO(gl, renderW, renderH);
    fboBloomA = createFBO(gl, halfW, halfH);
    fboBloomB = createFBO(gl, halfW, halfH);
    fboBloomC = createFBO(gl, quarterW, quarterH);
    fboBloomD = createFBO(gl, quarterW, quarterH);
    useBloom = !!(fboScene && fboBloomA && fboBloomB && fboBloomC && fboBloomD);
  }

  let sizing;
  window.addEventListener("resize", () => {
    clearTimeout(sizing);
    if(!gl.isContextLost())sizing=setTimeout(resize,115);
  });
  resize();

  function bindParticleAttribs() {
    const binds = [
      [locP.aTarget, bufTarget, 3],
      [locP.aNebula, bufNebula, 3],
      [locP.aColor, bufColor, 3],
      [locP.aMeta, bufMeta, 4],
      [locP.aExtra, bufExtra, 4],
    ];
    for (const [loc, buf, size] of binds) {
      if (loc < 0) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    }
  }

  function drawQuad(prog) {
    const loc = gl.getAttribLocation(prog, "aPos");
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /* ------------------------------------------------------------------------
     8. Responsive Camera Framing & Render Loop
     ------------------------------------------------------------------------ */
  const state = {
    time: 0,
    paused: false,
    rotY: 0,
    targetUserRotY: 0,
    userRotY: 0,
    targetPitch: -.128,
    pitch: -.128,
    targetZoom: 1.0,
    zoom: 1.0,
    targetScatter: 0.0,
    scatter: 0.0,
    beat: 0.0,
    targetFinaleBoost: 0.0,
    finaleBoost: 0.0,
    wishBurst: 0.0,
    snow: 0,
  };

  const frameListeners = [];

  function setScatterTarget(val, immediate = false) {
    state.targetScatter = clamp(val, 0, 1);
    state.targetZoom=1;
    state.targetPitch=-.128;
    if (immediate) state.scatter = state.targetScatter;
    if (state.targetScatter > 0.5 && state.time < FINISHED) {
      state.time = FINISHED;
      greetingPanelEl.classList.add("instant-reveal");
    }
    if (state.time>=FINISHED) updateCodeAndGreeting(state.time);
    if (state.targetScatter < 0.5 && window.NoelPhotoWall && window.NoelPhotoWall.closeSpotlight) {
      window.NoelPhotoWall.closeSpotlight();
    }
    stage.classList.toggle("galaxy-mode", state.targetScatter > 0.5);
    updateWhisperHint();
  }

  function replay() {
    window.dispatchEvent(new Event("noel:replay"));
    greetingPanelEl.classList.remove("instant-reveal");
    codeLinesEl.style.transition="none";
    requestAnimationFrame(()=>requestAnimationFrame(()=>codeLinesEl.style.removeProperty("transition")));
    state.time = 0;
    state.wishBurst=state.rotY=state.snow=state.targetUserRotY=state.userRotY=celebrationBannerUntil=0;
    state.targetZoom=1;
    state.targetPitch=-.128;
    state.paused = false;
    setScatterTarget(0, true);
    updateCodeAndGreeting(0);
  }

  function computeCameraParams(aspect) {
    const isPortrait=aspect<1.08;
    const D=isPortrait ? Math.max(9.94,4.37/aspect) : Math.max(5.77,8.58/aspect);
    const baseDist=D+(6.9-D)*state.scatter;
    const cy=isPortrait ? .025 : -.036;
    const camY=cy*(1-state.scatter);
    const offsetX=(isPortrait?0:-.034)*(1-state.scatter);
    return {
      camDist: baseDist / state.zoom,
      camY,
      offsetX,
      isPortrait,
    };
  }

  function updateGiftHotspot(cam) {
    if (!giftHotspot) return;
    const canReplay = state.time >= 19.3 && state.scatter < 0.15 && state.targetScatter<.1;
    giftHotspot.classList.toggle("active", canReplay);
    if (!canReplay) return;

    // Project base gift center (0, -1.76, 0.46) to screen coordinates
    const cosY = Math.cos(.24*Math.sin(state.userRotY)), sinY = Math.sin(.24*Math.sin(state.userRotY));
    const cosP = Math.cos(state.pitch), sinP = Math.sin(state.pitch);
    const gx = -0.46 * sinY;
    const gz0 = 0.46 * cosY;
    const gy = -1.76 * cosP - gz0 * sinP;
    const gz = -1.76 * sinP + gz0 * cosP;
    const cz = gz - cam.camDist;
    const cy = gy - cam.camY;
    if (cz >= -0.4) return;
    const invZ = 1.0 / -cz;
    const ndcX = (gx * 2.08 / cam.aspect) * invZ + cam.offsetX;
    const ndcY = (cy * 2.08) * invZ;
    giftHotspot.style.left = `${((ndcX * 0.5 + 0.5) * cam.width).toFixed(1)}px`;
    giftHotspot.style.top = `${((0.5 - ndcY * 0.5) * cam.height).toFixed(1)}px`;
  }

  function drawFrame() {
    const aspect = innerWidth / Math.max(innerHeight,1);
    if (gl.isContextLost()) {
      const still={width:innerWidth,height:innerHeight,aspect,rotY:state.rotY,userRotY:state.userRotY,
        time:state.time,scatter:state.scatter,zoom:1,pitch:-.128,...computeCameraParams(aspect)};
      for(const cb of frameListeners)cb(still);
      return;
    }
    const { camDist, camY, offsetX, isPortrait } = computeCameraParams(aspect);

    if (useBloom) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fboScene.fbo);
      gl.viewport(0, 0, fboScene.width, fboScene.height);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, renderW, renderH);
    }

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    gl.useProgram(particleProg);
    bindParticleAttribs();

    gl.uniform1f(locP.uSnow,state.snow);
    gl.uniform1f(locP.uUnit, Math.max(.48,Math.min(2.24,innerHeight/900))*(isCompactDevice?1.18:1.0));
    gl.uniform1f(locP.uTime, state.time);
    gl.uniform1f(locP.uDpr, dpr);
    gl.uniform1f(locP.uAspect, aspect);
    gl.uniform1f(locP.uRotY, state.rotY + state.userRotY);
    gl.uniform1f(locP.uUserRotY, state.userRotY);
    gl.uniform1f(locP.uPitch, state.pitch);
    gl.uniform1f(locP.uCamDist, camDist);
    gl.uniform1f(locP.uCamY, camY);
    gl.uniform1f(locP.uOffsetX, offsetX);
    gl.uniform1f(locP.uScatter, state.scatter);
    gl.uniform1f(locP.uBeat, state.beat);
    gl.uniform1f(locP.uFinaleBoost, state.finaleBoost);
    gl.uniform1f(locP.uWishBurst, state.wishBurst);

    gl.drawArrays(gl.POINTS, 0, sceneData.total);

    const camSnap = {
      time: state.time,
      rotY: state.rotY + state.userRotY,
      userRotY: state.userRotY,
      pitch: state.pitch,
      zoom: state.zoom,
      camDist,
      camY,
      offsetX,
      aspect,
      isPortrait,
      scatter: state.scatter,
      width: window.innerWidth,
      height: window.innerHeight,
    };

    updateGiftHotspot(camSnap);
    window.drawSourceDust?.(camSnap,CODE_SCRIPT);
    for (const cb of frameListeners) cb(camSnap);

    if (!useBloom) return;

    gl.disable(gl.BLEND);

    // Bright-pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, fboBloomA.fbo);
    gl.viewport(0, 0, fboBloomA.width, fboBloomA.height);
    gl.useProgram(brightProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fboScene.tex);
    gl.uniform1i(gl.getUniformLocation(brightProg, "uTex"), 0);
    drawQuad(brightProg);

    // Tight Gaussian Blur
    gl.useProgram(blurProg);
    const uBlurTex = gl.getUniformLocation(blurProg, "uTex");
    const uBlurDir = gl.getUniformLocation(blurProg, "uDir");
    gl.uniform1i(uBlurTex, 0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fboBloomB.fbo);
    gl.viewport(0, 0, fboBloomB.width, fboBloomB.height);
    gl.bindTexture(gl.TEXTURE_2D, fboBloomA.tex);
    gl.uniform2f(uBlurDir, 1.4 / fboBloomA.width, 0.0);
    drawQuad(blurProg);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fboBloomA.fbo);
    gl.viewport(0, 0, fboBloomA.width, fboBloomA.height);
    gl.bindTexture(gl.TEXTURE_2D, fboBloomB.tex);
    gl.uniform2f(uBlurDir, 0.0, 1.4 / fboBloomA.height);
    drawQuad(blurProg);

    // Wide Gaussian Blur
    gl.bindFramebuffer(gl.FRAMEBUFFER, fboBloomC.fbo);
    gl.viewport(0, 0, fboBloomC.width, fboBloomC.height);
    gl.bindTexture(gl.TEXTURE_2D, fboBloomA.tex);
    gl.uniform2f(uBlurDir, 1.8 / fboBloomC.width, 0.0);
    drawQuad(blurProg);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fboBloomD.fbo);
    gl.viewport(0, 0, fboBloomD.width, fboBloomD.height);
    gl.bindTexture(gl.TEXTURE_2D, fboBloomC.tex);
    gl.uniform2f(uBlurDir, 0.0, 1.8 / fboBloomD.height);
    drawQuad(blurProg);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fboBloomC.fbo);
    gl.bindTexture(gl.TEXTURE_2D, fboBloomD.tex);
    gl.uniform2f(uBlurDir, 2.6 / fboBloomC.width, 0.0);
    drawQuad(blurProg);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fboBloomD.fbo);
    gl.bindTexture(gl.TEXTURE_2D, fboBloomC.tex);
    gl.uniform2f(uBlurDir, 0.0, 2.6 / fboBloomD.height);
    drawQuad(blurProg);

    // Final Filmic Composite
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, renderW, renderH);
    gl.useProgram(compositeProg);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fboScene.tex);
    gl.uniform1i(compositing.uScene, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, fboBloomA.tex);
    gl.uniform1i(compositing.uBloomTight, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, fboBloomD.tex);
    gl.uniform1i(compositing.uBloomWide, 2);

    const sinP=Math.sin(state.pitch), cosP=Math.cos(state.pitch);
    const projectY=y=>.5+(y*cosP-camY)*1.04/(camDist-y*sinP);
    const crownY=projectY(2.21);
    const starGlow=smoothstep(17.25,18.14,state.time);
    const cx=(1+offsetX)*.5;
    const floor=projectY(-1.92);
    gl.uniform4f(compositing.uStage,aspect,state.time,state.scatter,state.wishBurst);
    gl.uniform4f(compositing.uCrown,cx,crownY,starGlow,.38/camDist);
    gl.uniform2f(compositing.uFloor,floor,smoothstep(2.7,4.3,state.time));
    drawQuad(compositeProg);
    if (starButton && starGlow>0) {
      starButton.style.left=(cx*100)+'%';
      starButton.style.top=((1-crownY)*100)+'%';
    }
  }

  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lastFrameMs = performance.now();
  let live=false;
  function tick(now) {
    if (document.hidden || now-lastFrameMs < 1000/72) {requestAnimationFrame(tick);return}
    const dt = clamp((now-lastFrameMs)/1000,0,.12);
    if(state.paused && state.time===0 && !document.getElementById("intro-splash").hidden){
      lastFrameMs=now;
      requestAnimationFrame(tick);
      return;
    }
    lastFrameMs = now;

    if (!state.paused) {
      if(!reducedMotion || state.time<FINISHED){
        state.time+=dt;
        state.rotY+=dt*(state.scatter>.5?.038:.125);
        state.snow+=dt*(1+state.finaleBoost*.45+state.wishBurst*1.26);
      }
    }

    const ease=1-Math.exp(-dt*7.4);
    state.userRotY += (state.targetUserRotY - state.userRotY) * ease;
    state.pitch += (state.targetPitch - state.pitch) * ease;
    state.zoom += (state.targetZoom - state.zoom) * ease;
    state.scatter += (state.targetScatter - state.scatter) * (1-Math.exp(-dt*(reducedMotion?24:4.0)));
    state.finaleBoost += (state.targetFinaleBoost - state.finaleBoost) * 0.055;
    // Linger luxuriously (~10s) during the grand tree celebration finale
    state.wishBurst *= Math.pow(0.71, dt);
    if (state.wishBurst < 0.002) state.wishBurst = 0;

    if(state.time<36. || !stage.classList.contains("formed"))updateCodeAndGreeting(state.time);
    else if (stage.classList.contains("invitation"))stage.classList.remove("invitation");
    else if(celebrationBannerUntil>0){
      updateWhisperHint();
      if(now>=celebrationBannerUntil)celebrationBannerUntil=0;
    }
    drawFrame();
    if(!live) {
      live=true;
      stage.classList.remove("warming");
    }
    requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------------------
     9. Seamless Desktop & Mobile Touch Gestures (Zero Buttons Needed)
        - Single drag: Orbit 3D view
        - Two-finger pinch / mouse wheel: Zoom
        - Double-tap / double-click sky: Toggle Tree <-> Starfield Photo Galaxy
        - Tap base gift box: Replay opening choreography
     ------------------------------------------------------------------------ */
  const pointers = new Map();
  let lastTapTime = 0;
  let lastTapX = 0;
  let lastTapY = 0;
  let downX = 0;
  let downY = 0;
  let movedDist = 0;
  let lastPinchDist = 0;

  function toggleGalaxy(tapX, tapY) {
    setScatterTarget(state.targetScatter > 0.5 ? 0 : 1);
    window.dispatchEvent(
      new CustomEvent("noel:galaxy-toggle", { detail: { x: tapX, y: tapY } })
    );
  }

  let lastPointerDragAt = 0;

  stage.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".photo-spotlight, .polaroid-card, button, .top-orbs, .long-note .inside")) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      downX = e.clientX;
      downY = e.clientY;
      movedDist = 0;
    } else if (pointers.size === 2) {
      const [a, b] = Array.from(pointers.values());
      lastPinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });

  window.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 1) {
      movedDist += Math.hypot(dx, dy);
      if (movedDist > 3) lastPointerDragAt = performance.now();
      state.targetUserRotY += dx * 0.0075;
      state.targetPitch = clamp(state.targetPitch + dy * 0.0042, -0.35, 0.55);
    } else if (pointers.size === 2) {
      const [a, b] = Array.from(pointers.values());
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (lastPinchDist > 0) {
        state.targetZoom = clamp(state.targetZoom * (dist / lastPinchDist), 0.72, 1.55);
      }
      lastPinchDist = dist;
      movedDist = 999;
    }
  });

  window.addEventListener("pointerup", (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastPinchDist = 0;

    // Detect clean double-tap / double-click on the sky
    if (pointers.size === 0 && movedDist < 12) {
      const now = performance.now();
      const dt = now - lastTapTime;
      const tapDist = Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY);
      if (dt < 340 && tapDist < 38) {
        lastTapTime = 0;
        toggleGalaxy(e.clientX, e.clientY);
      } else {
        lastTapTime = now;
        lastTapX = e.clientX;
        lastTapY = e.clientY;
      }
    }
  });

  window.addEventListener("pointercancel", (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastPinchDist = 0;
  });

  stage.addEventListener(
    "wheel",
    (e) => {
      if (e.target.closest(".photo-spotlight, .long-note .inside")) return;
      e.preventDefault();
      state.targetZoom = clamp(state.targetZoom - e.deltaY * 0.0008, 0.72, 1.55);
    },
    { passive: false }
  );

  if (giftHotspot) {
    giftHotspot.addEventListener("click", (e) => {
      e.stopPropagation();
      window.NoelAudio?.startNow();
      replay();
    });
  }

  // Subtle keyboard conveniences on desktop
  window.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || !document.getElementById("intro-splash").hidden ||
        window.NoelPhotoWall?.isSpotlightOpen() || e.target.closest("button, .polaroid-card")) return;
    if (e.key==="Escape" && state.time<18.25) {
      state.time=FINISHED;updateCodeAndGreeting(state.time);
    }
    if ((e.key === "r" || e.key === "R") && !e.ctrlKey && !e.metaKey) replay();
    else if (e.key === " ") {
      e.preventDefault();
      toggleGalaxy();
    }
  });

  starButton?.addEventListener("click",()=>{
    window.NoelAudio?.startNow();
    if (state.paused) state.paused=false;
    state.wishBurst=1;
    window.dispatchEvent(new CustomEvent("noel:star"));
  });
  document.getElementById("open-album")?.addEventListener("click",()=>toggleGalaxy());
  document.getElementById("return-tree")?.addEventListener("click",()=>toggleGalaxy());
  document.getElementById("skip-intro")?.addEventListener("click",()=>{state.time=FINISHED;updateCodeAndGreeting(state.time);});
  window.NoelApp = {
    onFrame(cb) {
      frameListeners.push(cb);
    },
    isGalaxy() {
      return state.targetScatter > 0.5 && state.scatter > 0.55;
    },
    setScatter(val, immediate = false) {
      const prev = state.targetScatter;
      setScatterTarget(val, immediate);
      if (!immediate && Math.abs(state.targetScatter - prev) > 0.4) {
        window.dispatchEvent(new CustomEvent("noel:galaxy-toggle", { detail: {} }));
      }
    },
    setTargetOrbit(yaw, pitch) {
      // Yield politely while mouse/touch drag is active so both controls feel silky & conflict-free
      if (pointers.size > 0 || performance.now() - lastPointerDragAt < 1100) return;
      state.targetUserRotY = yaw;
      state.targetPitch = clamp(pitch, -0.35, 0.55);
    },
    nudgeOrbit(deltaYaw) {
      state.targetUserRotY += deltaYaw;
    },
    setMusicEnergy(val) {
      state.beat = clamp(val, 0, 1);
    },
    setFinaleBoost(val) {
      state.targetFinaleBoost = clamp(val, 0, 1);
    },
    triggerWishBurst() {
      state.wishBurst = 1.0;
      celebrationBannerUntil = performance.now() + 10500;
      updateWhisperHint();
    },
    getRecipient() {
      return greeting.to;
    },
    startExperience() {
      state.paused=false;
      state.time=reducedMotion?FINISHED:0;
      lastFrameMs=performance.now();
      updateCodeAndGreeting(state.time);
    },
    toggleGalaxy,
    replay,
    redraw: drawFrame,
  };

  window.__noelSeek = (sec, opts = {}) => {
    state.time = sec;
    state.rotY = sec * .125;
    state.snow=sec;
    if (typeof opts.paused === "boolean") state.paused = opts.paused;
    if (typeof opts.scatter === "number") setScatterTarget(opts.scatter, true);
    greetingPanelEl.classList.add("instant-reveal");
    updateCodeAndGreeting(state.time);
    drawFrame();
  };

  canvas.addEventListener("webglcontextlost",e=>{
    e.preventDefault();
    stage.classList.add("postcard");
    state.time=FINISHED;
    updateCodeAndGreeting(state.time);
  });
  canvas.addEventListener("webglcontextrestored",()=>location.reload());
  const initParams = new URLSearchParams(window.location.search);
  const hasSplashEl = !!document.getElementById("intro-splash");
  if (initParams.has("t")) {
    const tVal = parseFloat(initParams.get("t"));
    if (Number.isFinite(tVal)) {
      state.time = tVal;
      state.rotY = tVal * .125;
      state.snow=tVal;
      state.paused = initParams.get("pause") === "1";
      greetingPanelEl.classList.add("instant-reveal");
    }
  } else if (hasSplashEl && initParams.get("skipSplash") !== "1") {
    state.time=0;
    state.paused=true;
  }
  if (initParams.has("scatter")) {
    const sVal = parseFloat(initParams.get("scatter"));
    if (Number.isFinite(sVal)) setScatterTarget(sVal, true);
  }

  updateCodeAndGreeting(state.time);
  requestAnimationFrame(tick);
})();
