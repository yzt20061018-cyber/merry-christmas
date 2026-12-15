/* The line on the left is the emitter. Select each printed character with a
   DOM Range, sample its ink once, and carry those pixels to a 3D destination. */
(() => {
  const canvas = document.getElementById("source-dust");
  const g = canvas.getContext("2d");
  const paper = document.createElement("canvas");
  const pen = paper.getContext("2d",{willReadFrequently:true});
  const mix=(a,b,t)=>a+(b-a)*t;
  const sat=x=>Math.min(1,Math.max(0,x));
  const smooth=x=>{x=sat(x);return x*x*(3-2*x)};
  const tau = 2*Math.PI;
  const spans=new Map();
  const durations={gift:1.42,spiral:1.13,scatter:6.96,gather:4.73,seed:3.75,
                   tree:3.41,ribbon:2.82,heart:1.56,name:1.54,write:1.89};
  let cw=0,ch=0,ratio=0,clear=true;
  const cacheReset=()=>{cw=0;spans.clear()};
  document.fonts.ready.then(cacheReset);
  window.addEventListener("resize",cacheReset);
  window.addEventListener("noel:replay",cacheReset);

  const flare=document.createElement("canvas");
  flare.width=flare.height=64;
  const fc=flare.getContext("2d");
  const grad=fc.createRadialGradient(32,32,0,32,32,32);
  grad.addColorStop(0,"#fff9ff");
  grad.addColorStop(.075,"#ffdef5d6");
  grad.addColorStop(.26,"#ff74b23e");
  grad.addColorStop(1,"#ff458000");
  fc.fillStyle=grad;fc.fillRect(0,0,64,64);

  function sampleLine(spec) {
    const el=document.querySelector('[data-cue="'+spec.cue+'"] .line-content');
    if(!el) return null;
    const nodes=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    const range=new Range(), chars=[];
    const font=getComputedStyle(el).font;
    const fontSize=parseFloat(getComputedStyle(el).fontSize);
    let node,seed=11208+spec.num*7331;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    while(node=nodes.nextNode()){
      if(node.parentElement.closest(".caret"))continue;
      const color=getComputedStyle(node.parentElement).color;
      for(let i=0;i<node.length;){
        const char=String.fromCodePoint(node.data.codePointAt(i));
        range.setStart(node,i);
        i+=char.length;range.setEnd(node,i);
        if(!char.trim())continue;
        const box=range.getBoundingClientRect();
        const x=box.x+box.width*.5, y=box.y+box.height*.5;
        paper.width=Math.ceil(fontSize*1.5);
        paper.height=Math.ceil(fontSize*1.6);
        pen.font=font; pen.textAlign="center"; pen.textBaseline="middle";
        pen.fillText(char,paper.width/2,paper.height/2);
        const bits=pen.getImageData(0,0,paper.width,paper.height).data;
        const dots=[];
        for(let j=0;j<bits.length;j+=4)if(bits[j+3]>54 && rand()<.64){
          dots.push([j/4%paper.width-paper.width*.5,Math.floor(j/4/paper.width)-paper.height*.5,
            rand()-.5,rand()-.5,rand(),rand()*tau]);
        }
        chars.push({x,y,char,color,dots,seed:rand(),spin:rand()*tau,rank:rand()});
      }
    }
    if(!chars.length)return null;
    const result={chars,font,fontSize};
    spans.set(spec.cue,result);
    return result;
  }

  function draw(cam,script) {
    const t=cam.time;
    if(!clear)g.clearRect(0,0,cw,ch);
    clear=true;
    if(t<2.4||t>23.7||cam.scatter>.5)return;
    if(cw!==cam.width || ch!==cam.height) {
      cw=cam.width;ch=cam.height;ratio=Math.min(devicePixelRatio||1,2);
      canvas.width=Math.ceil(cw*ratio);canvas.height=Math.ceil(ch*ratio);
      g.setTransform(ratio,0,0,ratio,0,0);spans.clear();
    }
    const cx=(.5+cam.offsetX*.5)*cw, scale=1.04*ch/cam.camDist;
    const sin=Math.sin(cam.pitch),cos=Math.cos(cam.pitch);
    const base=.5*ch+cam.camY*scale;
    const project=(x,y,z)=>{
      const k=scale*cam.camDist/Math.max(.35,cam.camDist-z*cos-y*sin);
      return [cx+x*k,ch*.5-(y*cos-z*sin-cam.camY)*k];
    };
    const sw=Math.min(cw,ch);
    g.globalCompositeOperation="lighter";
    g.textAlign="center";g.textBaseline="middle";
    for (const spec of script) {
      const cue=spec.cue,elapsed=t-spec.end;
      if(!cue||elapsed<0||elapsed>durations[cue])continue;
      const row=spans.get(cue)||sampleLine(spec);
      if(!row)continue;
      clear=false;
      const ink=row.chars, flight=durations[cue];
      g.font=row.font;
      const grouping=["scatter","gather","tree","seed"].includes(cue);
      for(let i=0;i<ink.length;i++){
        const h=ink[i];
        const fraction=i/(ink.length-1||1), delay=(1-fraction)*.27;
        if(elapsed<delay)continue;
        const u=sat((elapsed-delay)/(flight-delay)),v=smooth(u);
        let x,y,dissolve,energy,rotate;
        const S=h.spin, K=h.rank;
        const orbit=Math.cos(S+u*5.2);
        if(grouping){
          // First the glyphs drift freely, then they spiral into the same
          // vortex as the points in the vertex shader. Land on individual boughs.
          const gather=smooth((t-7.98)/2.48);
          const a=S+(t-6.35)*.47+gather*(3.6+K);
          const radius=mix(.60+1.65*h.seed,.55+1.18*h.seed,gather);
          const freeY=mix((K-.5)*3.64,-.68+.25*Math.sin(a*2.16),gather);
          const rise=smooth((t-10.69-K*1.26)/1.37);
          const angle=S+cam.rotY+(1-rise)*2.43;
          const rr=1.54*(1-K)**.87;
          const [X,Y]=project(mix(radius*Math.cos(a),rr*Math.cos(angle),rise),
            mix(freeY,-1.43+K*3.51,rise),mix(radius*Math.sin(a),rr*Math.sin(angle),rise));
          const f=smooth((elapsed-delay)/Math.min(1.5,flight*.44));
          const curve=Math.sin(f*Math.PI);
          x=mix(h.x,X,f)+sw*.095*curve*orbit;
          y=mix(h.y,Y,f)-sw*(.17+.12*Math.sin(S))*curve;
          rotate=f*(S*.36-.85+Math.sin(a)*.83);
          dissolve=smooth((elapsed-delay-.54-h.seed*.94)/.78);
          energy=(.8+.2*orbit)*(1-smooth((t-11.42-K*1.49)/.72))*(1-smooth((u-.76)/.24));
        }else{
          let target, arc=.22;
          if(cue==="gift"){
            target=project((fraction-.5)*.34,-1.86+.2*K,.5+h.seed*.1);
            arc=.23;
          } else if(cue==="spiral"){
            const r=1.08*(1-u*.47);
            target=project(Math.cos(u*8+S*.15)*r,-1.45+u*1.6,Math.sin(u*8+S*.15)*r);
          } else if(cue==="ribbon"){
            const p=smooth((t-14.3)/2.75)*(.86+.14*fraction);
            const a=cam.rotY+.16+tau*4.16*p;
            const r=1.61*(1-p)**.87+.07;
            target=project(Math.cos(a)*r,-1.32+p*3.34+.08*Math.sin(28*p+1),Math.sin(a)*r);
            arc=.14;
          } else if(cue==="heart" || cue==="name"){
            const a=fraction*tau;
            target=project(.286*Math.sin(a)**3,2.21+.018*(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a)+2),0);
            arc=cam.isPortrait?.045:.085;
          } else {
            const rect=document.getElementById("greeting-title").getBoundingClientRect();
            target=[rect.left+rect.width*(.06+.86*smooth((t-21.57)/1.72)),rect.top+rect.height*(.28+.46*K)];
            arc=cam.isPortrait?-.08:-.19;
          }
          const curve=Math.sin(Math.PI*v);
          x=mix(h.x,target[0],v)+curve*sw*(.045*orbit+(cam.isPortrait?.16:0));
          y=mix(h.y,target[1],v)-curve*sw*(arc+.048*Math.sin(S));
          rotate=curve*(.45*Math.sin(S)+u*.4);
          energy=1-smooth((u-.76)/.24);
          dissolve=smooth((u-.25-.11*h.seed)/.34);
        }
        if(energy<.002)continue;
        const depth=1+.52*Math.sin(v*Math.PI);
        if(dissolve<1){
          g.save();
          g.translate(x,y);g.rotate(rotate);g.scale(depth,depth);
          g.globalAlpha=(1-dissolve)*energy;
          g.fillStyle=h.color;
          g.fillText(h.char,0,0);
          g.globalAlpha*=.4;
          g.drawImage(flare,-row.fontSize,-row.fontSize,row.fontSize*2,row.fontSize*2);
          g.restore();
        }
        if(dissolve>.01) {
          let n=0;
          const spread=dissolve*(.012+Math.sin(Math.PI*v)*.082);
          for(const [dx,dy,fx,fy,q,phase] of h.dots){
            const px=x+dx*depth+spread*sw*(fx+.17*Math.sin(t*3.16+phase));
            const py=y+dy*depth+spread*sw*(fy+.14*Math.cos(t*3.2+phase));
            const size=.55+q*1.46;
            g.fillStyle=q<.55?"#ff8ec4":"#fff6e6";
            g.globalAlpha=energy*dissolve*(.44+.52*q);
            g.fillRect(px,py,size,size);
            if(n++%8===0){
              g.globalAlpha*=.72;
              g.drawImage(flare,px-size*4,py-size*4,size*8,size*8);
            }
          }
        }
      }
      // A fast particle leaves the blinking caret first. Fine points trailing
      // behind it describe a single continuous curve into the gift / crown.
      if(cue==="gift" || cue==="heart" || cue==="tree" || cue==="write") {
        const tip=ink[ink.length-1];
        const hot=cue==="gift"?.96:1.08;
        const dest=cue==="gift"?project(0,-1.73,.51):
                   cue==="heart"?project(0,2.21,0):
                   cue==="tree"?project(0,-.68,0):null;
        const title=dest?null:document.getElementById("greeting-title").getBoundingClientRect();
        const startX=tip.x+row.fontSize*.6, startY=tip.y;
        const endX=dest?dest[0]:title.x+title.width*.29;
        const endY=dest?dest[1]:title.y+title.height*.51;
        const progress=elapsed/hot;
        for(let n=0;n<410;n++){
          const fraction=n/410;
          const a=progress-.55*fraction;
          if(a<=0 || a>1.06)continue;
          const v=smooth(a), turn=sw*Math.sin(Math.PI*v);
          const falloff=(1-fraction)**1.52;
          const radius=(.007+.073*fraction)*turn;
          const px=mix(startX,endX,v)+turn*(cam.isPortrait?.183:.045)+Math.cos(n*1.812)*radius;
          const py=mix(startY,endY,v)+turn*(cue==="write" ? .151:cam.isPortrait?-.025:-.124)+Math.sin(n*1.235)*radius;
          g.globalAlpha=falloff*(1-smooth((a-.93)/.13));
          if(n===0) {
            const r=row.fontSize*2.9;
            g.drawImage(flare,px-r,py-r,r*2,r*2);
            g.drawImage(flare,px-r*1.9,py-r*.12,r*3.8,r*.24);
          } else if(n%11===1) {
            const r=row.fontSize*.65;
            g.drawImage(flare,px-r,py-r,r*2,r*2);
          } else {
            g.fillStyle=n%3===0?"#fff4da":"#ff98c6";
            const size=.85+Math.sin(n*1.8)*.75;
            g.fillRect(px,py,size,size);
          }
        }
      }
      const tail=ink[ink.length-1];
      const power=(1-smooth(elapsed/.62));
      if(power>0) {
        const r=power*sw*.055;
        g.globalAlpha=power;g.drawImage(flare,tail.x-r,tail.y-r,r*2,r*2);
        g.drawImage(flare,tail.x-r*2.2,tail.y-r*.12,r*4.4,r*.24);
      }
    }
    g.globalAlpha=1;
  }
  window.drawSourceDust=draw;
})();