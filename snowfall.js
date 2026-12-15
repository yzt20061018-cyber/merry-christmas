// The snow in front of the camera and the grains of ice that form the words
// share the tree's clock, including on replay and after a tab is restored.
(() => {
  "use strict";
  const config=window.NOEL_CONFIG || {};
  const lines=[...(config.snowWords || []), ...(config.postscript || [])].slice(0,4);
  const canvas=document.getElementById("snowfall");
  const ctx=canvas.getContext("2d");
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tau=2*Math.PI;
  const lerp=(a,b,t)=>a+(b-a)*t;
  const smooth=(a,b,x)=>{
    const v=Math.min(1,Math.max(0,(x-a)/(b-a)));
    return v*v*(3-2*v);
  };
  let seed=71992;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function sprite(size,paint){
    const c=document.createElement("canvas");
    c.width=c.height=size;
    const g=c.getContext("2d");
    g.translate(size/2,size/2);
    paint(g);
    return c;
  }

  // Six-fold ice crystals. Draw their branches only once, at high resolution.
  const frost=[0,1,2,3].map(kind=>sprite(112,g=>{
    const glow=g.createRadialGradient(0,0,0,0,0,56);
    glow.addColorStop(0,"#daefffba");
    glow.addColorStop(.42,"#b0d5ff35");
    glow.addColorStop(1,"#90aaff00");
    g.fillStyle=glow;
    g.fillRect(-56,-56,112,112);
    g.lineWidth=kind===1?3.1:2.55;
    g.strokeStyle="#f4fbff";
    g.lineCap="round";
    g.beginPath();
    for(let arm=0;arm<6;arm++) {
      g.moveTo(0,0);g.lineTo(0,-45);
      for(const side of [-1,1]){
        for(let j=0;j<(kind===2?4:3);j++){
          const y=13+j*(kind===2?7:10);
          const len=kind===0?13-2*j:kind===1?8+j:kind===2?12-j*2:j===1?15:7;
          g.moveTo(0,-y);g.lineTo(side*len,-y-len*.9);
        }
        if(kind!==1){
          g.moveTo(0,-17);g.lineTo(side*8,-13);g.lineTo(side*9,-6);
        }
      }
      g.rotate(tau/6);
    }
    g.stroke();
  }));
  const powder=sprite(48,g=>{
    const grad=g.createRadialGradient(0,0,0,0,0,24);
    grad.addColorStop(0,"#ffffff");
    grad.addColorStop(.17,"#e6f2ffea");
    grad.addColorStop(.45,"#b8dcff54");
    grad.addColorStop(1,"#bedaff00");
    g.fillStyle=grad;g.fillRect(-24,-24,48,48);
  });
  const field=Array.from({length:520},(_,i)=>({
    x:random(), y:random(), z:random(), phase:random()*tau, speed:random(),
    spin:(random()-.5)*1.05, type:i%12===0?i/12%4:-1
  }));
  function crystal(g,idx,x,y,size,angle,tilt){
    g.save();
    g.translate(x,y);
    g.rotate(angle);
    g.scale(1,tilt);
    g.drawImage(frost[idx],-size/2,-size/2,size,size);
    g.restore();
  }
  function snowfall(g,w,h,t,strength){
    const count=Math.min(field.length,Math.round(105+w*h/2550));
    const scale=Math.min(1.45,Math.max(.75,Math.min(w*1.6,h)/780));
    for(let i=0;i<count;i++){
      const p=field[i];
      const near=p.z*p.z;
      const phase=p.phase+t*(.4+p.speed*.43);
      const y=((p.y+t*(.025+.034*p.speed+.062*near))%1)*(h+116)-58;
      const x=p.x*(w+120)-60+scale*(Math.sin(phase)*(10+near*30)+Math.sin(.44*t+y*.004)*24);
      const opacity=(.28+.24*p.speed+.23*near)*(.83+.17*Math.sin(phase*2));
      if(p.type>=0) {
        g.globalAlpha=opacity*strength;
        crystal(g,p.type,x,y,(16+27*near)*scale,p.phase+t*p.spin,.74+.25*Math.cos(phase));
      } else {
        const bokeh=p.z>.954;
        const size=(bokeh?17+p.speed*32:2+7*near)*scale;
        g.globalAlpha=opacity*strength*(bokeh?.25:.89);
        g.drawImage(powder,x-size/2,y-size/2,size,size);
      }
    }
    g.globalAlpha=1;
  }

  // Sample the ink, so the flakes actually lie on each stroke as the words
  // come into focus. These are local font glyphs, never images or HTML.
  const ink=new Map();
  const font=' "LXGW WenKai", "STKaiti", "KaiTi", serif';
  function glyph(ch){
    if(ink.has(ch))return ink.get(ch);
    const tile=sprite(80,g=>{
      g.font="60px"+font;
      g.textAlign="center";g.textBaseline="middle";
      g.fillStyle="#f1f6ff";
      g.fillText(ch,0,0);
    });
    const pixels=tile.getContext("2d").getImageData(0,0,80,80).data;
    const dots=[];
    for(let i=0;i<pixels.length;i+=4){
      if(pixels[i+3]>110 && random()<.087) {
        dots.push({dx:(i/4%80-40)/60,dy:(Math.floor(i/320)-40)/60,
          vx:random()-.5,vy:random(),phase:random()*tau});
      }
    }
    const item={tile,dots};
    ink.set(ch,item);
    return item;
  }
  document.fonts.load("24px"+font,lines.join("")).then(()=>ink.clear()).catch(()=>{});

  function snowWords(cam,text,index,age){
    const {width:w,height:h,isPortrait:tall}=cam;
    const chars=Array.from(text);
    if(!chars.length)return;
    const size=Math.min(tall?Math.min(w*.052,h*.031):Math.min(w*.0215,h*.041),
      w*(tall?.84:.44)/(chars.length*1.17));
    const width=size*1.17*(chars.length-1);
    const dir=index%2===0 ? 1 : -1;
    const centerX=tall ? .5 : [.415,.65,.235,.751][index];
    const centerY=(tall?[.28,.215,.12,.79]:[.34,.26,.29,.37])[index];
    const cx=w*centerX+dir*size*(age-2.7)*.32;
    const cy=h*centerY+size*(age-2.7)*.57;
    const drift=age*.75+index*2;
    const endpoint=w*(1+cam.offsetX)/2;
    const landing=h*(tall ? .613-index*.118 : .74-index*.167);
    ctx.save();
    ctx.fillStyle="#e3f4ff";
    for(let i=0;i<chars.length;i++){
      const {tile,dots}=glyph(chars[i]);
      const u=i/Math.max(chars.length-1,1);
      const t=age-.64*u;
      const arrive=1-smooth(.08,1.50,t);
      const melt=smooth(3.05,4.95,t);
      const form=smooth(.01,.95,t)*(1-smooth(4.04,4.95,t));
      if(form<.002)continue;
      const phase=drift+u*3.4;
      const angle=-dir*.046+.044*Math.cos(phase);
      const x=cx+(u-.5)*width+size*(.052*Math.cos(phase)+arrive*Math.sin(i)*.65);
      const y=cy+size*(.29*Math.sin(phase)-dir*.53*(u-.5)-arrive*(1.8+.48*Math.cos(i*3)));
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(angle);
      const opacity=(.53+.13*Math.sin(phase-i*1.1))*form*(1-arrive)*(1-smooth(.03,.55,melt));
      ctx.globalAlpha=opacity;
      const side=size*80/60;
      ctx.drawImage(tile,-side/2,-side/2,side,side);
      ctx.restore();
      for (const d of dots){
        const v=smooth(0,1,melt*(1.06+.3*d.vy));
        const blur=arrive*(1.6+d.vy)+Math.sin(v*Math.PI)*1.7;
        const px=x+size*(d.dx+d.vx*blur+Math.sin(d.phase+t)*.028);
        const py=y+size*(d.dy-blur*d.vy+Math.cos(d.phase+t)*.026);
        const targetX=endpoint+d.vx*w*(tall?.56:.27)*(1-.21*index);
        const targetY=landing+(d.vy-.5)*h*.08;
        const sx=lerp(px,targetX,v)+Math.sin(v*Math.PI+d.phase)*v*(1-v)*size*3;
        const sy=lerp(py,targetY,v)+Math.sin(v*Math.PI)*size*.77;
        const light=.5+.5*Math.sin(d.phase+age*2.5);
        ctx.globalAlpha=form*(.2+.44*light)*(.42+arrive*.37+1.05*melt);
        const r=.53+light*.96;
        ctx.fillRect(sx,sy,r,r);
        if(d.vy>.944){
          const glow=size*(.27+.34*light);
          ctx.drawImage(powder,sx-glow/2,sy-glow/2,glow,glow);
        }
      }
      if(dir>0 ? i===0 : i===chars.length-1){
        ctx.globalAlpha=form*.6*(1-melt);
        crystal(ctx,index,x+size*(i===0?-1.25:.96),y+Math.sin(phase)*size*.68,
          size*(i===0?1.12:.65),drift*dir,.94);
      }
    }
    ctx.restore();
  }

  let lastWidth,lastHeight,lastDpr,empty=true,start=0;
  window.addEventListener("noel:replay",()=>{start=0});
  window.NoelSnow={
    opening(g,w,h,t,leaving){
      if (!leaving) start=t+.42;
      snowfall(g,w,h,t,.92);
    },
    draw(cam){
      const {width:w,height:h,time:t,scatter}=cam;
      if(reduced || scatter>.97) {
        if(!empty)ctx.clearRect(0,0,lastWidth,lastHeight);
        empty=true;
        return;
      }
      const dpr=Math.min(devicePixelRatio || 1,2,Math.sqrt(3300000/(w*h)));
      if(lastWidth!==w || lastHeight!==h || lastDpr!==dpr){
        lastWidth=w;lastHeight=h;lastDpr=dpr;
        canvas.width=Math.ceil(w*dpr);
        canvas.height=Math.ceil(h*dpr);
        ctx.setTransform(dpr,0,0,dpr,0,0);
      }
      empty=false;
      ctx.clearRect(0,0,w,h);
      ctx.globalAlpha=1;
      snowfall(ctx,w,h,t+start,(1-scatter)*(1-.56*smooth(13,24,t)));
      if(scatter>.1 || t>22)return;
      lines.forEach((text,index)=>{
        const age=t-.42-index*5.02;
        if(age>0 && age<5.7)snowWords(cam,text,index,age);
      });
    }
  };
})();
