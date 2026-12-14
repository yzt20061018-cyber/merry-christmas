// Flat artwork is a still of this very tree. Keep the note, music and album
// usable when the browser cannot allocate a WebGL context.
window.snowPostcard=function(greeting) {
  const stage=document.getElementById("stage");
  const star=document.getElementById("star-button");
  const callbacks=[];
  let scatter=0;
  stage.classList.remove("warming");
  stage.classList.add("postcard","formed","written","crowned");
  stage.querySelectorAll(".greeting-title,.greeting-to,.poem-line").forEach(el=>el.classList.add("revealed"));
  const lines=document.querySelectorAll(".code-row:not(.blank)");
  lines.forEach(row=>row.classList.add("visible"));
  document.getElementById("scene-canvas").hidden=true;
  const redraw=()=>{
    const aspect=innerWidth/innerHeight;
    const isPortrait=aspect<1.08;
    const cam={time:33.4,width:innerWidth,height:innerHeight,rotY:1.5912,userRotY:0,pitch:-.19,
      aspect,isPortrait,zoom:1,camDist:6.9,camY:0,offsetX:0,scatter,still:true};
    callbacks.forEach(callback=>callback(cam));
  };
  const setScatter=v=>{
    scatter=v?1:0;
    stage.classList.toggle('galaxy-mode',!!scatter);
    if(!scatter)window.NoelPhotoWall?.closeSpotlight();
    window.dispatchEvent(new CustomEvent("noel:galaxy-toggle",{detail:{}}));
    redraw();
  };
  const toggleGalaxy=()=>setScatter(!scatter);
  const wish=()=>window.dispatchEvent(new CustomEvent('noel:star'));
  const noop=()=>{};
  window.NoelApp={
    onFrame:cb=>callbacks.push(cb),isGalaxy:()=>!!scatter,setScatter,toggleGalaxy,redraw,
    getRecipient:()=>greeting.to, startExperience:noop,setMusicEnergy:noop,
    setTargetOrbit:noop,nudgeOrbit:noop,setFinaleBoost:noop,triggerWishBurst:noop,replay:noop
  };
  window.addEventListener('resize',redraw);
  document.getElementById("open-album").addEventListener("click",toggleGalaxy);
  document.getElementById("return-tree").addEventListener("click",toggleGalaxy);
  star.addEventListener("click",wish);
  stage.addEventListener("dblclick",e=>{
    if(!e.target.closest("button,.polaroid-card,.photo-spotlight"))toggleGalaxy();
  });
  if(new URLSearchParams(location.search).get("scatter")==="1")setScatter(1);
};