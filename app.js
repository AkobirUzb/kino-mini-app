import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const stage = document.querySelector("#stage");
const menuButton = document.querySelector("#menuButton");
const drawerBackdrop = document.querySelector("#drawerBackdrop");
const categoryList = document.querySelector("#categoryList");
const searchInput = document.querySelector("#searchInput");
const detailBackdrop = document.querySelector("#detailBackdrop");
const detailTitle = document.querySelector("#detailTitle");
const detailCategory = document.querySelector("#detailCategory");
const detailDescription = document.querySelector("#detailDescription");
const detailMeta = document.querySelector("#detailMeta");
const watchButton = document.querySelector("#watchButton");
const hint = document.querySelector("#hint");
const profileButton = document.querySelector("#profileButton");
const profilePanel = document.querySelector("#profilePanel");
const profileName = document.querySelector("#profileName");
const profileUsername = document.querySelector("#profileUsername");
const profileAvatar = document.querySelector("#profileAvatar");
const favoriteList = document.querySelector("#favoriteList");
const favoriteButton = document.querySelector("#favoriteButton");

let movies = [];
let currentUser = null;
let favorites = [];
let activeCategory = "Barchasi";
let scene, camera, renderer, globe, starField, moonOrbit, cosmicClock;
let pointers = new Map(), lastX = 0, lastY = 0, velocityX = 0, velocityY = 0, pinchStart = 0, pinchZoom = 0, pointerMoved = false;
let cameraYaw = 0, cameraPitch = 0.08, cameraVelocityX = 0, cameraVelocityY = 0;
let pinchDistance = 0, targetZoom = 10.8, selectedMesh = null;
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
const movieMeshes = [];
const categoryNames = ["Barchasi","Marvel","Action","Comedy","Other"];
const colors = {Marvel:"#426ca6",Action:"#a34c3c",Comedy:"#9a7541",Other:"#4d7771"};

function makePosterTexture(movie,index){
  const canvas=document.createElement("canvas");canvas.width=512;canvas.height=320;
  const ctx=canvas.getContext("2d");
  const base=colors[movie.category]||"#52627c";
  const grad=ctx.createLinearGradient(0,0,512,320);grad.addColorStop(0,base);grad.addColorStop(1,"#0a1220");
  ctx.fillStyle=grad;ctx.fillRect(0,0,512,320);
  ctx.fillStyle="rgba(255,255,255,.07)";
  for(let i=0;i<7;i++){ctx.beginPath();ctx.arc(420-i*32,35+i*18,90-i*8,0,Math.PI*2);ctx.fill()}
  ctx.fillStyle="rgba(4,9,18,.48)";ctx.fillRect(0,205,512,115);
  ctx.fillStyle="#fff";ctx.textAlign="center";ctx.textBaseline="middle";
  let title=movie.title.toUpperCase();let words=title.split(" ");let lines=[],line="";
  for(const word of words){const test=line?line+" "+word:word;if(ctx.measureText(test).width>430&&line){lines.push(line);line=word}else line=test}
  if(line)lines.push(line);ctx.font="800 39px Arial";
  const shown=lines.slice(0,2);shown.forEach((s,i)=>ctx.fillText(s,256,239+i*43));
  ctx.font="600 15px Arial";ctx.fillStyle="rgba(255,255,255,.68)";ctx.fillText((movie.category||"KINO").toUpperCase(),256,292);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
}

function makeStars(){
  starField=new THREE.Group();
  const layers=[
    {count:2600,min:38,max:105,size:.045,opacity:.72,color:0xc4d7ff},
    {count:1050,min:32,max:92,size:.075,opacity:.78,color:0xe0eaff},
    {count:260,min:42,max:110,size:.12,opacity:.86,color:0xffe8c7}
  ];
  layers.forEach(layer=>{
    const positions=[];
    for(let i=0;i<layer.count;i++){
      const radius=THREE.MathUtils.randFloat(layer.min,layer.max);
      const azimuth=Math.random()*Math.PI*2;
      const elevation=Math.acos(THREE.MathUtils.randFloatSpread(2));
      positions.push(
        radius*Math.sin(elevation)*Math.cos(azimuth),
        radius*Math.cos(elevation),
        radius*Math.sin(elevation)*Math.sin(azimuth)
      );
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    const material=new THREE.PointsMaterial({
      color:layer.color,size:layer.size,sizeAttenuation:true,
      transparent:true,opacity:layer.opacity,depthWrite:false
    });
    const points=new THREE.Points(geometry,material);
    points.userData.baseOpacity=layer.opacity;
    points.userData.twinkleSpeed=THREE.MathUtils.randFloat(.35,1.1);
    points.userData.twinklePhase=Math.random()*Math.PI*2;
    starField.add(points);
  });
  scene.add(starField);
}

function makeGlowTexture(inner,outer){
  const canvas=document.createElement("canvas");canvas.width=256;canvas.height=256;
  const ctx=canvas.getContext("2d");
  const g=ctx.createRadialGradient(128,128,4,128,128,126);
  g.addColorStop(0,inner);g.addColorStop(.22,inner);g.addColorStop(1,outer);
  ctx.fillStyle=g;ctx.fillRect(0,0,256,256);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
}
function addCosmicBackdrop(){
  const nebula=new THREE.Sprite(new THREE.SpriteMaterial({map:makeGlowTexture("rgba(72,119,205,.20)","rgba(35,65,125,0)"),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  nebula.position.set(-22,12,-48);nebula.scale.set(34,22,1);scene.add(nebula);
  const violet=new THREE.Sprite(new THREE.SpriteMaterial({map:makeGlowTexture("rgba(112,65,160,.13)","rgba(65,35,110,0)"),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  violet.position.set(26,-16,-55);violet.scale.set(38,25,1);scene.add(violet);
  const sunGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:makeGlowTexture("rgba(255,220,150,.95)","rgba(255,130,55,0)"),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  sunGlow.position.set(-25,15,-52);sunGlow.scale.set(13,13,1);scene.add(sunGlow);
  const sun=new THREE.Mesh(new THREE.SphereGeometry(1.05,32,24),new THREE.MeshBasicMaterial({color:0xffbd68}));
  sun.position.set(-25,15,-54);scene.add(sun);
  [{p:[13,6,-24],r:.62,c:0x9b83bd},{p:[-15,-8,-31],r:.38,c:0x6d9bb8},{p:[17,-11,-34],r:.52,c:0xb77c62}].forEach(d=>{
    const planet=new THREE.Mesh(new THREE.SphereGeometry(d.r,24,18),new THREE.MeshStandardMaterial({color:d.c,roughness:1}));
    planet.position.set(...d.p);scene.add(planet);
  });
  moonOrbit=new THREE.Group();scene.add(moonOrbit);
  const moon=new THREE.Mesh(new THREE.SphereGeometry(.43,28,20),new THREE.MeshStandardMaterial({color:0xb7c2d1,roughness:1}));
  moon.position.set(13.5,0,0);moonOrbit.add(moon);
  const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:makeGlowTexture("rgba(185,210,245,.28)","rgba(130,165,220,0)"),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  halo.position.copy(moon.position);halo.scale.set(2.1,2.1,1);moonOrbit.add(halo);
}

function init3D(){
  scene=new THREE.Scene();scene.background=new THREE.Color("#101a35");
  camera=new THREE.PerspectiveCamera(innerWidth<700?60:42,innerWidth/innerHeight,.1,140);if(innerWidth<700)targetZoom=5.8;camera.position.set(0,0,targetZoom);
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:"high-performance"});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;stage.appendChild(renderer.domElement);
  scene.add(new THREE.AmbientLight(0x9eb8df,1.4));
  const key=new THREE.DirectionalLight(0xd7e8ff,2.1);key.position.set(-5,7,9);scene.add(key);
  const rim=new THREE.PointLight(0x387bd2,26,30);rim.position.set(6,-3,-7);scene.add(rim);
  globe=new THREE.Group();scene.add(globe);
  const sphere=new THREE.Mesh(new THREE.SphereGeometry(4.45,64,48),new THREE.MeshStandardMaterial({color:0x0e1a2b,roughness:.78,metalness:.12,transparent:true,opacity:.93}));
  globe.add(sphere);
  const wire=new THREE.Mesh(new THREE.SphereGeometry(4.48,36,24),new THREE.MeshBasicMaterial({color:0x35547c,wireframe:true,transparent:true,opacity:.14}));globe.add(wire);
  makeStars();
  addCosmicBackdrop();
  cosmicClock = new THREE.Clock();
  addMovieTiles();
  renderer.domElement.addEventListener("pointerdown",onPointerDown);
  renderer.domElement.addEventListener("pointermove",onPointerMove);
  renderer.domElement.addEventListener("pointerup",onPointerUp);
  renderer.domElement.addEventListener("pointercancel",onPointerUp);
  renderer.domElement.addEventListener("wheel",onWheel,{passive:false});
  animate();
}

function addMovieTiles(){
  movieMeshes.forEach(m=>{globe.remove(m);m.material.map?.dispose();m.material.dispose();m.geometry.dispose()});movieMeshes.length=0;
  const visible=movies.filter(m=>(activeCategory==="Barchasi"||m.category===activeCategory)&&m.title.toLowerCase().includes(searchInput.value.trim().toLowerCase()));
  const count=visible.length;
  visible.forEach((movie,i)=>{
    const y=1-2*(i+.5)/Math.max(count,1),radius=Math.sqrt(1-y*y),theta=i*Math.PI*(3-Math.sqrt(5));
    const normal=new THREE.Vector3(Math.cos(theta)*radius,y,Math.sin(theta)*radius);
    const position=normal.clone().multiplyScalar(4.49);
    const material=new THREE.MeshBasicMaterial({map:makePosterTexture(movie,i),side:THREE.DoubleSide,transparent:true});
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1.65,1.04),material);
    if(movie.poster_url){
      const loader=new THREE.TextureLoader();loader.setCrossOrigin("anonymous");
      loader.load(movie.poster_url,texture=>{
        texture.colorSpace=THREE.SRGBColorSpace;
        // Posterning asl nisbatini saqlash: landscape, portrait yoki square.
        const imageWidth=texture.image?.naturalWidth||texture.image?.width||1;
        const imageHeight=texture.image?.naturalHeight||texture.image?.height||1;
        const aspect=imageWidth/imageHeight;
        const maxSide=1.65;
        const tileWidth=aspect>=1?maxSide:maxSide*aspect;
        const tileHeight=aspect>=1?maxSide/aspect:maxSide;
        mesh.geometry.dispose();
        mesh.geometry=new THREE.PlaneGeometry(tileWidth,tileHeight);
        const crop=movie.crop_settings||{};const zoom=THREE.MathUtils.clamp(Number(crop.zoom)||1,1,3);
        texture.repeat.set(1/zoom,1/zoom);
        texture.offset.set((1-1/zoom)*(0.5+(Number(crop.x)||0)/200),(1-1/zoom)*(0.5+(Number(crop.y)||0)/200));
        material.map?.dispose();material.map=texture;material.needsUpdate=true;
      },undefined,err=>console.warn("Poster yuklanmadi:",movie.title,err));
    }
    mesh.position.copy(position);
    // Poster yuzasi sfera normaliga qaraydi, yuqori qirrasi esa global shimol tomonga yo'naladi.
    const posterUp=new THREE.Vector3(0,1,0);
    if(Math.abs(normal.dot(posterUp))>0.98)posterUp.set(0,0,1);
    const posterX=new THREE.Vector3().crossVectors(posterUp,normal).normalize();
    const posterY=new THREE.Vector3().crossVectors(normal,posterX).normalize();
    const posterBasis=new THREE.Matrix4().makeBasis(posterX,posterY,normal);
    mesh.quaternion.setFromRotationMatrix(posterBasis);
    mesh.userData.movie=movie;mesh.userData.normal=normal.clone();globe.add(mesh);movieMeshes.push(mesh);
  });
}

function onPointerDown(e){
  renderer.domElement.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pointers.size===1){lastX=e.clientX;lastY=e.clientY;velocityX=velocityY=0;pointerMoved=false}
  if(pointers.size===2){
    const pts=[...pointers.values()];
    pinchStart=Math.hypot(pts[1].x-pts[0].x,pts[1].y-pts[0].y);
    pinchZoom=targetZoom;
  }
}
function onPointerMove(e){
  if(!pointers.has(e.pointerId))return;
  const previous=pointers.get(e.pointerId);
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pointers.size>=2){
    const pts=[...pointers.values()].slice(0,2);
    const distance=Math.hypot(pts[1].x-pts[0].x,pts[1].y-pts[0].y);
    if(pinchStart>0)targetZoom=THREE.MathUtils.clamp(pinchZoom-(distance-pinchStart)*.04,innerWidth<700?4.62:4.62,innerWidth<700?30:24);
    return;
  }
  const dx=e.clientX-previous.x,dy=e.clientY-previous.y;
  if(Math.abs(dx)+Math.abs(dy)>6)pointerMoved=true;
  if(!document.body.classList.contains("menu-open")&&!detailBackdrop.classList.contains("open")){
    cameraYaw-=dx*.0052;
    cameraPitch=THREE.MathUtils.clamp(cameraPitch+dy*.0052,-1.45,1.45);
  }
  lastX=e.clientX;lastY=e.clientY;
}
function onPointerUp(e){
  const wasSingle=pointers.size===1;
  pointers.delete(e.pointerId);
  if(pointers.size<2)pinchStart=0;
  if(wasSingle&&!pointerMoved)pickMovie(e);
  pointerMoved=false;
}
function onWheel(e){e.preventDefault();targetZoom=THREE.MathUtils.clamp(targetZoom+e.deltaY*.008,innerWidth<700?4.62:4.62,innerWidth<700?30:24)}
function pickMovie(e){
  const rect=renderer.domElement.getBoundingClientRect();pointerNdc.x=((e.clientX-rect.left)/rect.width)*2-1;pointerNdc.y=-((e.clientY-rect.top)/rect.height)*2+1;
  raycaster.setFromCamera(pointerNdc,camera);const hits=raycaster.intersectObjects(movieMeshes,false);
  if(hits.length){const mesh=hits[0].object;const worldNormal=mesh.userData.normal.clone().applyQuaternion(globe.quaternion);if(worldNormal.dot(camera.position.clone().normalize())>-.15)openMovie(mesh.userData.movie)}
}
function animate(){
  requestAnimationFrame(animate);
  const orbitRadius=THREE.MathUtils.lerp(camera.position.length(),targetZoom,.09);
  const cosPitch=Math.cos(cameraPitch);
  camera.position.set(
    orbitRadius*Math.sin(cameraYaw)*cosPitch,
    orbitRadius*Math.sin(cameraPitch),
    orbitRadius*Math.cos(cameraYaw)*cosPitch
  );
  camera.lookAt(0,0,0);
  globe.rotation.y+=.00022;
  starField.rotation.y+=.000018;
  starField.children.forEach(layer=>{const t=cosmicClock.getElapsedTime()*layer.userData.twinkleSpeed+layer.userData.twinklePhase;layer.material.opacity=layer.userData.baseOpacity*(.82+.18*Math.sin(t));});
  if(moonOrbit&&cosmicClock){const t=cosmicClock.getElapsedTime();moonOrbit.rotation.y=t*.055;moonOrbit.rotation.x=.38+Math.sin(t*.12)*.035;}
  renderer.render(scene,camera);
}
function openMovie(movie){
  selectedMesh=movie;
  favoriteButton.textContent=favorites.some(x=>x.id===movie.id)?"♥ Sevimlilardan olib tashlash":"♡ Sevimlilarga qo‘shish";
  favoriteButton.disabled=!window.Telegram?.WebApp?.initData;
  detailTitle.textContent=movie.title;
  detailCategory.textContent=movie.category||"KINO";
  detailDescription.textContent=(movie.description||"").trim()||"Bu kino haqida tavsif hozircha qo‘shilmagan.";
  detailMeta.textContent=movie.release_year?String(movie.release_year):"";
  watchButton.href="#";
  watchButton.setAttribute("aria-disabled",String(!movie.command));
  watchButton.tabIndex=movie.command?0:-1;
  watchButton.classList.toggle("disabled",!movie.command);
  watchButton.textContent=movie.command?"▶ TOMOSHA QILISH":"TOMOSHA QILISH";
  detailBackdrop.classList.add("open");
}

watchButton.addEventListener("click",async event=>{
  event.preventDefault();
  if(!selectedMesh?.command||watchButton.classList.contains("disabled"))return;
  const initData=window.Telegram?.WebApp?.initData||"";
  if(!initData){alert("Kino yuborish uchun Mini App’ni Telegram bot ichidan oching.");return}
  watchButton.textContent="YUBORILMOQDA…";
  watchButton.classList.add("disabled");
  try{
    const response=await fetch("https://qasoskorlar-bot-api.akobir-orolov2010.workers.dev/watch",{
      method:"POST",
      headers:{"Content-Type":"application/json","X-Telegram-Init-Data":initData},
      body:JSON.stringify({command:selectedMesh.command})
    });
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Videoni yuborishda xatolik.");
    watchButton.textContent=data.sent+" ta video yuborildi ✓";
  }catch(error){
    alert(error.message);
    watchButton.textContent="▶ TOMOSHA QILISH";
  }finally{
    watchButton.classList.remove("disabled");
  }
});

favoriteButton.addEventListener("click",async()=>{
  if(!selectedMesh?.id||!window.Telegram?.WebApp?.initData)return;
  const exists=favorites.some(x=>x.id===selectedMesh.id);
  try{
    const response=await fetch("https://kino-shari-admin-api.akobir-orolov2010.workers.dev/me/favorites"+(exists?"/"+selectedMesh.id:""),{
      method:exists?"DELETE":"POST",
      headers:{"Content-Type":"application/json","X-Telegram-Init-Data":window.Telegram.WebApp.initData},
      body:exists?undefined:JSON.stringify({movie_id:selectedMesh.id})
    });
    const data=await response.json();if(!response.ok)throw new Error(data.error||"Saqlashda xatolik");
    await loadProfile();
    favoriteButton.textContent=favorites.some(x=>x.id===selectedMesh.id)?"♥ Sevimlilardan olib tashlash":"♡ Sevimlilarga qo‘shish";
  }catch(error){alert(error.message)}
});
async function loadProfile(){
  const initData=window.Telegram?.WebApp?.initData||"";
  if(!initData){profileName.textContent="Telegram ichida oching";profileUsername.textContent="Profil uchun bot orqali kirish kerak.";favoriteList.innerHTML="";return}
  try{
    const response=await fetch("https://kino-shari-admin-api.akobir-orolov2010.workers.dev/me",{headers:{"X-Telegram-Init-Data":initData},cache:"no-store"});
    const data=await response.json();if(!response.ok)throw new Error(data.error||"Profil yuklanmadi");
    currentUser=data.user;favorites=data.favorites||[];
    profileName.textContent=[currentUser.first_name,currentUser.last_name].filter(Boolean).join(" ")||"Telegram foydalanuvchisi";
    profileUsername.textContent=currentUser.username?"@"+currentUser.username:"Telegram profili";
    profileAvatar.innerHTML="";
    if(currentUser.photo_url){const img=document.createElement("img");img.src=currentUser.photo_url;img.alt="";profileAvatar.appendChild(img)}else profileAvatar.textContent=(currentUser.first_name||"K").slice(0,1).toUpperCase();
    renderFavorites();
  }catch(error){profileName.textContent="Profil yuklanmadi";profileUsername.textContent=error.message}
}
function renderFavorites(){
  favoriteList.innerHTML="";
  if(!favorites.length){favoriteList.textContent="Hozircha sevimli kinolar yo‘q.";return}
  favorites.forEach(movie=>{
    const item=document.createElement("button");item.className="favorite-item";
    const title=document.createElement("span");title.textContent=movie.title;
    const remove=document.createElement("span");remove.textContent="♥";remove.setAttribute("aria-hidden","true");
    item.append(title,remove);item.addEventListener("click",()=>{closeMenu();openMovie(movie)});favoriteList.appendChild(item);
  });
}
profileButton.addEventListener("click",()=>{profilePanel.hidden=!profilePanel.hidden;if(!profilePanel.hidden)loadProfile()});
function closeMovie(){detailBackdrop.classList.remove("open")}
function renderCategories(){
  categoryList.innerHTML="";
  categoryNames.forEach(name=>{const b=document.createElement("button");b.className="category"+(name===activeCategory?" active":"");b.textContent=name==="Barchasi"?"Barcha kinolar":name;b.addEventListener("click",()=>{activeCategory=name;renderCategories();addMovieTiles();closeMenu()});categoryList.appendChild(b)});
}
function openMenu(){document.body.classList.add("menu-open");menuButton.setAttribute("aria-expanded","true")}
function closeMenu(){document.body.classList.remove("menu-open");menuButton.setAttribute("aria-expanded","false")}
menuButton.addEventListener("click",()=>document.body.classList.contains("menu-open")?closeMenu():openMenu());
drawerBackdrop.addEventListener("click",closeMenu);
searchInput.addEventListener("input",addMovieTiles);
document.querySelector("#closeDetail").addEventListener("click",closeMovie);
document.querySelector("#backButton").addEventListener("click",closeMovie);
detailBackdrop.addEventListener("click",e=>{if(e.target===detailBackdrop)closeMovie()});
window.addEventListener("keydown",e=>{if(e.key==="Escape"){closeMenu();closeMovie()}});
window.addEventListener("resize",()=>{if(!renderer)return;camera.aspect=innerWidth/innerHeight;camera.fov=innerWidth<700?60:42;camera.updateProjectionMatrix();if(innerWidth<700)targetZoom=Math.min(targetZoom,5.8);renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.6))});

async function start(){
  try{
    let loadedFromApi=false;
    try{
      const response=await fetch("https://kino-shari-admin-api.akobir-orolov2010.workers.dev/movies",{cache:"no-store"});
      if(!response.ok)throw new Error("D1 API javob bermadi");
      const data=await response.json();movies=Array.isArray(data.movies)?data.movies:[];loadedFromApi=true;
    }catch(apiError){
      console.warn("D1 yuklanmadi, movies.json fallback:",apiError);
      const response=await fetch("./movies.json",{cache:"no-store"});if(!response.ok)throw new Error("D1 API ham, movies.json ham yuklanmadi");
      const data=await response.json();movies=Array.isArray(data.movies)?data.movies:[];
    }
    window.Telegram?.WebApp?.ready();
    window.Telegram?.WebApp?.expand();
    console.info(loadedFromApi?"Kinolar D1 bazadan yuklandi":"Kinolar movies.json faylidan yuklandi");
    renderCategories();init3D();
  }catch(error){stage.innerHTML='<div style="position:absolute;inset:0;display:grid;place-items:center;padding:30px;text-align:center;color:#fff">Kinolar ro‘yxatini yuklab bo‘lmadi.<br>movies.json faylini tekshiring.</div>';console.error(error)}
}
start();
