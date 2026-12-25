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
let scene, camera, renderer, globe, starField, moonOrbit, cosmicClock, cosmicBackdrop;
let pointers = new Map(), lastX = 0, lastY = 0, velocityX = 0, velocityY = 0, pinchStart = 0, pinchZoom = 0, pointerMoved = false;
let cameraYaw = 0, cameraPitch = 0.08, cameraVelocityX = 0, cameraVelocityY = 0;
let pinchDistance = 0, targetZoom = 10.8, selectedMesh = null;
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
const movieMeshes = [];
let planetCatalog = [];
let planetMeshes = [];
let activePlanet = null;
let viewMode = "galaxy";
let cameraFocus = new THREE.Vector3(0,0,0);
let targetFocus = new THREE.Vector3(0,0,0);
let flightTarget = null;
let returnCamera = null;
let planetBackButton = null;
const planetRaycaster = new THREE.Raycaster();
const planetNdc = new THREE.Vector2();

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
    {count:4200,min:75,max:190,size:.055,opacity:.76,color:0xc4d7ff},
    {count:1800,min:65,max:175,size:.085,opacity:.8,color:0xe0eaff},
    {count:480,min:80,max:200,size:.14,opacity:.88,color:0xffe8c7}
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
  // Uzoq galaktika tumanliklari: Kino Shari atrofidagi bo'sh fazoni to'ldiradi.
  const galaxy=new THREE.Group();
  const clouds=[
    [-62,34,-92,0x6947b8,58,42,.22],
    [74,-28,-108,0x245ca8,66,48,.19],
    [-18,-62,-125,0x9a3e83,72,46,.16],
    [96,48,72,0x315caa,62,44,.17],
    [-88,12,82,0x633b9a,68,50,.16],
    [8,86,40,0x287f9b,58,42,.13]
  ];
  clouds.forEach(([x,y,z,color,w,h,opacity])=>{
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({
      map:makeGlowTexture("rgba(255,255,255,.68)","rgba(255,255,255,0)"),
      color,transparent:true,opacity,blending:THREE.AdditiveBlending,depthWrite:false
    }));
    sprite.position.set(x,y,z);sprite.scale.set(w,h,1);galaxy.add(sprite);
  });
  scene.add(galaxy);
  starField.userData.galaxy=galaxy;
}

function makeGlowTexture(inner,outer){
  const canvas=document.createElement("canvas");canvas.width=256;canvas.height=256;
  const ctx=canvas.getContext("2d");
  const g=ctx.createRadialGradient(128,128,4,128,128,126);
  g.addColorStop(0,inner);g.addColorStop(.22,inner);g.addColorStop(1,outer);
  ctx.fillStyle=g;ctx.fillRect(0,0,256,256);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
}
function makePlanetSurface(seed,base,accent){
  const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=512;
  const ctx=canvas.getContext("2d");
  const low=document.createElement("canvas");low.width=512;low.height=256;
  const lctx=low.getContext("2d");const image=lctx.createImageData(low.width,low.height);
  let state=seed>>>0;const rand=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296};
  const hex=c=>{const n=parseInt(String(c).replace("#",""),16);return [(n>>16)&255,(n>>8)&255,n&255]};
  const a=hex(base),b=hex(accent);
  const hash=(x,y)=>{let n=(Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(seed,1442695041))|0;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295};
  const smooth=t=>t*t*(3-2*t);
  const noise=(x,y)=>{const ix=Math.floor(x),iy=Math.floor(y),fx=smooth(x-ix),fy=smooth(y-iy);const p=hash(ix,iy),q=hash(ix+1,iy),r=hash(ix,iy+1),u=hash(ix+1,iy+1);return (p+(q-p)*fx)*(1-fy)+(r+(u-r)*fx)*fy};
  const gas=seed===21||seed===22||seed===23;
  for(let y=0;y<256;y++)for(let x=0;x<512;x++){
    const u=x/512,v=y/256,lat=Math.abs(v-.5)*2;
    const n=noise(x/42,y/26)*.48+noise(x/13,y/9)*.25+noise(x/4.5,y/3.5)*.12+rand()*.15;
    let band=gas?(Math.sin(v*95+noise(x/80,y/30)*5)*.5+.5):n;
    let t=gas?THREE.MathUtils.clamp(.25+band*.58+(n-.5)*.3,0,1):THREE.MathUtils.clamp((n-.32)*1.7,0,1);
    if(seed===19){const continents=noise(x/36,y/22);t=continents>.53?.82+noise(x/8,y/7)*.18:.12+noise(x/13,y/10)*.22;}
    if(seed===20){t=THREE.MathUtils.clamp(.18+noise(x/24,y/16)*.62+Math.sin(v*34)*.08,0,1);}
    const shade=1-lat*.22;
    const k=(y*512+x)*4;
    image.data[k]=Math.round((a[0]*(1-t)+b[0]*t)*shade);
    image.data[k+1]=Math.round((a[1]*(1-t)+b[1]*t)*shade);
    image.data[k+2]=Math.round((a[2]*(1-t)+b[2]*t)*shade);
    image.data[k+3]=255;
  }
  lctx.putImageData(image,0,0);ctx.imageSmoothingEnabled=true;ctx.drawImage(low,0,0,1024,512);
  // Terrestrial planets receive layered crater details; gas giants keep flowing atmospheric bands.
  if(!gas){
    for(let i=0;i<260;i++){
      const x=rand()*1024,y=rand()*512,r=rand()*12+1.5;
      const g=ctx.createRadialGradient(x-r*.22,y-r*.25,1,x,y,r);
      g.addColorStop(0,"rgba(255,255,255,.10)");g.addColorStop(.58,"rgba(8,12,20,.04)");g.addColorStop(1,"rgba(0,0,0,.22)");
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    }
  }else{
    ctx.globalAlpha=.18;
    for(let i=0;i<90;i++){const y=rand()*512;ctx.fillStyle=rand()>.5?"#fff":"#251d25";ctx.fillRect(0,y,1024,rand()*3+1)}
    ctx.globalAlpha=1;
  }
  const shade=ctx.createLinearGradient(0,0,0,512);shade.addColorStop(0,"rgba(255,255,255,.16)");shade.addColorStop(.48,"rgba(0,0,0,0)");shade.addColorStop(1,"rgba(0,0,0,.42)");ctx.fillStyle=shade;ctx.fillRect(0,0,1024,512);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;return texture;
}
function addAtmosphere(parent,radius,color,opacity=.22){
  const glow=new THREE.Mesh(new THREE.SphereGeometry(radius*1.07,40,28),new THREE.MeshBasicMaterial({color,transparent:true,opacity,side:THREE.BackSide,blending:THREE.AdditiveBlending,depthWrite:false}));
  parent.add(glow);
}

function addDeepSpaceDecor(){
  const deep=new THREE.Group();
  const glow=makeGlowTexture("rgba(255,255,255,.72)","rgba(255,255,255,0)");
  const clouds=[
    [-104,48,-92,0x5338a8,54,34,.23],[-72,-58,-116,0x1c72a8,66,42,.2],
    [-8,76,-126,0x8b3f9c,72,46,.2],[64,58,-112,0x2456a6,60,38,.2],
    [112,-22,-96,0x873c83,58,42,.19],[88,-76,-128,0x246d91,72,46,.17],
    [-118,-22,-78,0x6b438f,56,38,.18],[18,-88,-118,0x2b589c,74,44,.18],
    [126,72,-138,0x315caa,66,42,.16],[-34,22,-145,0x7b3c8b,78,48,.16],
    [42,-42,96,0x315eaa,64,40,.16],[-92,64,82,0x70418f,62,38,.15]
  ];
  clouds.forEach(([x,y,z,color,w,h,opacity])=>{
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color,transparent:true,opacity,blending:THREE.AdditiveBlending,depthWrite:false}));
    sprite.position.set(x,y,z);sprite.scale.set(w,h,1);deep.add(sprite);
  });
  const galaxyColors=[0x9dc7ff,0xe3b7ff,0xffc4a0,0x8de4e2,0xc9a8ff];
  const centers=[[-118,12,-132],[104,38,-146],[-18,-96,-152],[132,-66,-120],[-82,88,-158]];
  for(let g=0;g<centers.length;g++){
    const positions=[],colors=[],center=centers[g],arms=3+(g%2),tint=new THREE.Color(galaxyColors[g]);
    for(let i=0;i<520;i++){
      const arm=i%arms,progress=Math.random(),angle=progress*Math.PI*5+arm*Math.PI*2/arms;
      const radius=1.2+progress*12,spread=(Math.random()-.5)*(1.2+progress*2.8);
      positions.push(center[0]+Math.cos(angle)*radius+Math.cos(angle+Math.PI/2)*spread,
        center[1]+Math.sin(angle)*radius*.48+Math.sin(angle+Math.PI/2)*spread*.55,
        center[2]+(Math.random()-.5)*2.4);
      const c=tint.clone().multiplyScalar(.48+Math.random()*.72);colors.push(c.r,c.g,c.b);
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
    deep.add(new THREE.Points(geo,new THREE.PointsMaterial({size:.22,vertexColors:true,transparent:true,opacity:.82,depthWrite:false,sizeAttenuation:true})));
    const core=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:galaxyColors[g],transparent:true,opacity:.34,blending:THREE.AdditiveBlending,depthWrite:false}));
    core.position.set(center[0],center[1],center[2]);core.scale.set(17,12,1);deep.add(core);
  }
  const worlds=[
    [-96,34,-74,0x9c5d43,2.5,0xd18c67],[-52,-72,-104,0x477fba,1.65,0x65b7e8],
    [78,76,-86,0x8c6aa8,2.1,0xb18ad8],[118,-48,-72,0x9c754b,1.35,0],
    [36,-104,-96,0x3c8c8a,1.8,0x62d8c8],[-132,-42,-112,0x8b6250,1.25,0]
  ];
  worlds.forEach(([x,y,z,color,r,atmo])=>{
    const planet=new THREE.Mesh(new THREE.SphereGeometry(r,28,20),new THREE.MeshStandardMaterial({color,roughness:.94,metalness:.02}));
    planet.position.set(x,y,z);deep.add(planet);
    if(atmo){
      const halo=new THREE.Mesh(new THREE.SphereGeometry(r*1.12,24,16),new THREE.MeshBasicMaterial({color:atmo,transparent:true,opacity:.16,side:THREE.BackSide,blending:THREE.AdditiveBlending,depthWrite:false}));
      planet.add(halo);
    }
  });
  scene.add(deep);
  return deep;
}

function addCosmicBackdrop(){
  const system=new THREE.Group();system.position.set(-27,14,-38);system.scale.setScalar(2.8);scene.add(system);
  const sun=new THREE.Mesh(new THREE.SphereGeometry(2.4,64,48),new THREE.MeshBasicMaterial({color:0xffc36c}));
  system.add(sun);
  const sunGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:makeGlowTexture("rgba(255,224,165,.95)","rgba(255,115,35,0)"),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  sunGlow.scale.set(23,23,1);system.add(sunGlow);
  const sunCorona=new THREE.Mesh(new THREE.SphereGeometry(3.2,48,32),new THREE.MeshBasicMaterial({color:0xff9d45,transparent:true,opacity:.11,side:THREE.BackSide,blending:THREE.AdditiveBlending,depthWrite:false}));system.add(sunCorona);
  const specs=[
    [2.8,.20,0x9b9993,"#77736d","#c8c2b5",0],
    [4.0,.34,0xd2a36c,"#b78a56","#e9c48d",0],
    [5.4,.38,0x397ac1,"#164d85","#62b5b0",0x559be8],
    [7.0,.29,0xb85c42,"#873e31","#d58a68",0],
    [10.0,1.15,0xd2a476,"#ad7954","#e6c69c",0],
    [12.6,1.12,0xd9c38e,"#9b7950","#f0d8a0",0],
    [15.2,.86,0x8bd4d9,"#287c86","#c6f4e8",0x77dce8],
    [18.0,.82,0x416bd1,"#193b8d","#8bb5ff",0x527eff],
    [21.0,.28,0xb8a99a,"#746b65","#e0d1c2",0]
  ];
  const orbiters=[];
  specs.forEach((spec,i)=>{
    const [distance,radius,color,base,accent,atmosphere]=spec;
    const orbit=new THREE.Group();orbit.rotation.x=.12+(i%3)*.055;orbit.rotation.z=(i-4)*.018;system.add(orbit);
    const planet=new THREE.Mesh(new THREE.SphereGeometry(radius,48,36),new THREE.MeshStandardMaterial({map:makePlanetSurface(i+17,base,accent),color,roughness:.96,metalness:.01}));
    planet.position.x=distance;orbit.add(planet);
    if(i===5){
      const ring=new THREE.Mesh(new THREE.RingGeometry(radius*1.35,radius*2.25,96),new THREE.MeshStandardMaterial({color:0xc9b88f,roughness:1,metalness:0,side:THREE.DoubleSide,transparent:true,opacity:.78}));
      ring.rotation.x=Math.PI/2.35;planet.add(ring);
    }
    if(atmosphere)addAtmosphere(planet,radius,atmosphere,.32);
    orbiters.push({orbit,planet,speed:.018/(.55+i*.35),phase:i*.82});
  });
  const beltGeometry=new THREE.BufferGeometry();const beltPositions=[];
  for(let i=0;i<1900;i++){const a=Math.random()*Math.PI*2,r=8.15+Math.random()*1.05,y=(Math.random()-.5)*.22;beltPositions.push(Math.cos(a)*r,y,Math.sin(a)*r)}
  beltGeometry.setAttribute("position",new THREE.Float32BufferAttribute(beltPositions,3));
  const belt=new THREE.Points(beltGeometry,new THREE.PointsMaterial({color:0xb5a99a,size:.035,transparent:true,opacity:.5,depthWrite:false}));system.add(belt);
  // Real 3D asteroid bodies layered over the distant dust belt.
  const rockGeometry=new THREE.IcosahedronGeometry(1,3);
  const rockPos=rockGeometry.attributes.position;
  // Broad, rounded geological variation rather than sharp folded-paper facets.
  for(let v=0;v<rockPos.count;v++){
    const p=new THREE.Vector3().fromBufferAttribute(rockPos,v);
    const n=p.clone().normalize();
    const broad=Math.sin(n.x*7.1+n.y*3.7)*Math.cos(n.z*6.3-n.x*2.4);
    const medium=Math.sin(n.y*13.2+n.z*8.4)*Math.cos(n.x*10.1);
    const fine=Math.sin(n.x*24.0+n.y*18.0+n.z*16.0);
    const radius=1+broad*.105+medium*.042+fine*.012;
    p.copy(n.multiplyScalar(radius));rockPos.setXYZ(v,p.x,p.y,p.z);
  }
  rockGeometry.computeVertexNormals();
  const rockMaterial=new THREE.MeshStandardMaterial({color:0x96918a,roughness:.94,metalness:.015,flatShading:false});
  const asteroids=new THREE.InstancedMesh(rockGeometry,rockMaterial,360);
  const dummy=new THREE.Object3D();
  let seed=918273;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
  for(let i=0;i<520;i++){
    const angle=random()*Math.PI*2,r=8.05+random()*1.35;
    dummy.position.set(Math.cos(angle)*r,(random()-.5)*.62,Math.sin(angle)*r);
    dummy.rotation.set(random()*Math.PI,random()*Math.PI,random()*Math.PI);
    const size=.055+Math.pow(random(),1.65)*.24;
    dummy.scale.set(size*(.78+random()*.5),size*(.72+random()*.42),size*(.8+random()*.48));
    dummy.updateMatrix();asteroids.setMatrixAt(i,dummy.matrix);
  }
  asteroids.instanceMatrix.needsUpdate=true;system.add(asteroids);
  const meteorGroup=new THREE.Group();scene.add(meteorGroup);
  const meteorItems=[];
  for(let i=0;i<7;i++){
    const group=new THREE.Group();const head=new THREE.Mesh(new THREE.SphereGeometry(.045,10,8),new THREE.MeshBasicMaterial({color:0xe5f4ff}));
    const tail=new THREE.Mesh(new THREE.ConeGeometry(.035,.9,8),new THREE.MeshBasicMaterial({color:0x8fcaff,transparent:true,opacity:.42}));
    tail.rotation.x=-Math.PI/2;tail.position.z=.43;group.add(head,tail);meteorGroup.add(group);
    meteorItems.push({group,phase:i*.83,speed:.12+i*.018});
  }

  // Uzoq fondagi kichik qora tuynuk: qoramtir markaz va yorqin akkretsiya diski.
  const blackHole=new THREE.Group();
  blackHole.position.set(88,-42,-118);
  blackHole.scale.setScalar(1.05);
  const shadow=new THREE.Mesh(
    new THREE.SphereGeometry(1.05,48,36),
    new THREE.MeshBasicMaterial({color:0x010106})
  );
  blackHole.add(shadow);
  const diskMaterial=new THREE.MeshBasicMaterial({color:0xff9b55,transparent:true,opacity:.82,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
  const disk=new THREE.Mesh(new THREE.TorusGeometry(1.75,.19,12,100),diskMaterial);
  disk.rotation.x=Math.PI*.39;
  blackHole.add(disk);
  const innerDisk=new THREE.Mesh(
    new THREE.TorusGeometry(1.34,.075,10,100),
    new THREE.MeshBasicMaterial({color:0x8fc8ff,transparent:true,opacity:.7,blending:THREE.AdditiveBlending,depthWrite:false})
  );
  innerDisk.rotation.x=Math.PI*.39;
  blackHole.add(innerDisk);
  const lensGlow=new THREE.Sprite(new THREE.SpriteMaterial({
    map:makeGlowTexture("rgba(120,165,255,.52)","rgba(70,90,180,0)"),
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false
  }));
  lensGlow.scale.set(6.8,6.8,1);
  blackHole.add(lensGlow);
  scene.add(blackHole);
  // Pastki qism: keng, yulduzli kosmik tumanlik pardasi.
  const lowerNebula=new THREE.Group();
  const lowerClouds=[
    [-58,-23,-34,0x3159a8,58,22,.22],
    [-12,-29,-46,0x7543a4,74,28,.2],
    [42,-25,-38,0x276f9a,66,25,.2],
    [82,-34,-58,0x8a477e,58,24,.16],
    [-86,-39,-72,0x3d4f9c,62,26,.15],
    [18,-42,-82,0x3a7c9b,82,30,.14]
  ];
  lowerClouds.forEach(([x,y,z,color,w,h,opacity])=>{
    const cloud=new THREE.Sprite(new THREE.SpriteMaterial({
      map:makeGlowTexture("rgba(255,255,255,.7)","rgba(255,255,255,0)"),
      color,transparent:true,opacity,blending:THREE.AdditiveBlending,depthWrite:false
    }));
    cloud.position.set(x,y,z);cloud.scale.set(w,h,1);lowerNebula.add(cloud);
  });
  const lowerStars=[];
  for(let i=0;i<850;i++){
    const a=Math.random()*Math.PI*2,r=THREE.MathUtils.randFloat(18,105);
    lowerStars.push(Math.cos(a)*r,-THREE.MathUtils.randFloat(19,48),Math.sin(a)*r-28);
  }
  const lowerStarGeo=new THREE.BufferGeometry();
  lowerStarGeo.setAttribute("position",new THREE.Float32BufferAttribute(lowerStars,3));
  lowerNebula.add(new THREE.Points(lowerStarGeo,new THREE.PointsMaterial({color:0xc6d9ff,size:.13,transparent:true,opacity:.8,depthWrite:false})));
  scene.add(lowerNebula);

  // Katta, original sci-fi kosmik kreyser — mashhur filmdagi kemaning nusxasi emas.
  const ship=new THREE.Group();
  ship.position.set(42,35,-65);
  ship.rotation.set(-.08,.35,-.05);
  const hullMat=new THREE.MeshStandardMaterial({color:0x8e9bad,metalness:.72,roughness:.34});
  const darkMat=new THREE.MeshStandardMaterial({color:0x26364d,metalness:.55,roughness:.42});
  const glowMat=new THREE.MeshBasicMaterial({color:0x74caff,transparent:true,opacity:.9,blending:THREE.AdditiveBlending});
  const hull=new THREE.Mesh(new THREE.BoxGeometry(3.1,1.15,13.5),hullMat);
  hull.position.z=-.4;ship.add(hull);
  const nose=new THREE.Mesh(new THREE.ConeGeometry(1.55,5.4,4),hullMat);
  nose.rotation.x=Math.PI/2;nose.position.z=8.8;ship.add(nose);
  const bridge=new THREE.Mesh(new THREE.BoxGeometry(1.7,.75,3.1),darkMat);
  bridge.position.set(0,.82,-1.1);ship.add(bridge);
  [-1,1].forEach(side=>{
    const wing=new THREE.Mesh(new THREE.BoxGeometry(7.2,.32,5.1),darkMat);
    wing.position.set(side*4.6,-.15,-2.2);wing.rotation.y=side*.12;ship.add(wing);
    const engine=new THREE.Mesh(new THREE.CylinderGeometry(.48,.62,1.7,16),darkMat);
    engine.rotation.x=Math.PI/2;engine.position.set(side*1.05,0,-7.7);ship.add(engine);
    const exhaust=new THREE.Mesh(new THREE.CylinderGeometry(.27,.4,1.15,16),glowMat);
    exhaust.rotation.x=Math.PI/2;exhaust.position.set(side*1.05,0,-8.85);ship.add(exhaust);
  });
  const spine=new THREE.Mesh(new THREE.BoxGeometry(.42,.22,9.8),glowMat);
  spine.position.set(0,.63,-.2);ship.add(spine);
  // Small illuminated hull windows and navigation lights add scale and surface detail.
  const windowMat=new THREE.MeshBasicMaterial({color:0x9edcff,transparent:true,opacity:.82});
  for(let i=0;i<12;i++){
    const z=4.2-i*.92;
    [-1,1].forEach(side=>{
      const windowMesh=new THREE.Mesh(new THREE.BoxGeometry(.12,.09,.32),windowMat);
      windowMesh.position.set(side*1.57,.25,z);ship.add(windowMesh);
    });
  }
  const navMat=new THREE.MeshBasicMaterial({color:0xff554b});
  const navLight=new THREE.Mesh(new THREE.SphereGeometry(.12,10,8),navMat);
  navLight.position.set(-8.1,-.12,-2.2);ship.add(navLight);
  const navLight2=new THREE.Mesh(new THREE.SphereGeometry(.12,10,8),new THREE.MeshBasicMaterial({color:0x55aaff}));
  navLight2.position.set(8.1,-.12,-2.2);ship.add(navLight2);
  ship.scale.setScalar(1.65);
  scene.add(ship);

  // Orqa fondagi uzoq galaktikalar: katta ko'rinadi, ammo oldingi obyektlardan ancha narida.
  const farGalaxies=new THREE.Group();
  const farSpecs=[
    [-112,62,-178,0x8050c4,105,72,.2],
    [8,86,-205,0x326eb8,126,82,.19],    [128,34,-188,0xb04d8c,112,70,.17],
    [-44,-82,-215,0x397eaa,118,76,.16],
    [112,-76,-232,0x7044aa,132,84,.15]
  ];
  farSpecs.forEach(([x,y,z,color,w,h,opacity])=>{
    const nebula=new THREE.Sprite(new THREE.SpriteMaterial({
      map:makeGlowTexture("rgba(255,255,255,.7)","rgba(255,255,255,0)"),
      color,transparent:true,opacity,blending:THREE.AdditiveBlending,depthWrite:false
    }));
    nebula.position.set(x,y,z);nebula.scale.set(w,h,1);farGalaxies.add(nebula);
  });
  scene.add(farGalaxies);
  const deepSpace=addDeepSpaceDecor();
  cosmicBackdrop={system,orbiters,belt,asteroids,meteorItems,blackHole,disk,innerDisk,ship,lowerNebula,deepSpace};
}
function init3D(){
  scene=new THREE.Scene();scene.background=new THREE.Color("#101a35");
  camera=new THREE.PerspectiveCamera(innerWidth<700?60:42,innerWidth/innerHeight,.1,360);if(innerWidth<700)targetZoom=5.8;camera.position.set(0,0,26);targetZoom=26;
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:"high-performance"});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;stage.appendChild(renderer.domElement);
  scene.add(new THREE.AmbientLight(0x9eb8df,1.4));
  const key=new THREE.DirectionalLight(0xd7e8ff,2.1);key.position.set(-5,7,9);scene.add(key);
  const rim=new THREE.PointLight(0x387bd2,26,30);rim.position.set(6,-3,-7);scene.add(rim);
  globe=new THREE.Group();scene.add(globe);
  const sphere=new THREE.Mesh(new THREE.SphereGeometry(4.9,64,48),new THREE.MeshStandardMaterial({color:0x0e1a2b,roughness:.78,metalness:.12,transparent:true,opacity:.93}));
  globe.add(sphere);
  const wire=new THREE.Mesh(new THREE.SphereGeometry(4.93,36,24),new THREE.MeshBasicMaterial({color:0x35547c,wireframe:true,transparent:true,opacity:.14}));globe.add(wire);
  makeStars();
  addCosmicBackdrop();
  cosmicClock = new THREE.Clock();
  addMovieTiles();
  createPlanetMap();
  globe.visible=false; // Galaktika boshida kino shari bir kadrga chaqnab ko‘rinmasin.
  planetBackButton=createPlanetBackButton();
  renderer.domElement.addEventListener("pointerdown",onPointerDown);
  renderer.domElement.addEventListener("pointermove",onPointerMove);
  renderer.domElement.addEventListener("pointerup",onPointerUp);
  renderer.domElement.addEventListener("pointercancel",onPointerCancel);
  renderer.domElement.addEventListener("wheel",onWheel,{passive:false});
  animate();
}

function addMovieTiles(){
  movieMeshes.forEach(m=>{globe.remove(m);m.material.map?.dispose();m.material.dispose();m.geometry.dispose()});movieMeshes.length=0;
  const allowedIds = activePlanet?.movie_ids?.length ? new Set(activePlanet.movie_ids.map(Number)) : null;
  const visible=movies.filter(m=>(!activePlanet || (allowedIds && allowedIds.has(Number(m.id)))) &&
    (activePlanet || activeCategory==="Barchasi"||m.category===activeCategory) &&
    m.title.toLowerCase().includes(searchInput.value.trim().toLowerCase()));
  const count=visible.length;
  visible.forEach((movie,i)=>{
    const y=1-2*(i+.5)/Math.max(count,1),radius=Math.sqrt(1-y*y),theta=i*Math.PI*(3-Math.sqrt(5));
    const normal=new THREE.Vector3(Math.cos(theta)*radius,y,Math.sin(theta)*radius);
    const position=normal.clone().multiplyScalar(4.94);
    const material=new THREE.MeshBasicMaterial({map:makePosterTexture(movie,i),side:THREE.DoubleSide,transparent:true});
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1.25,.79),material);
    if(movie.poster_url){
      const loader=new THREE.TextureLoader();loader.setCrossOrigin("anonymous");
      loader.load(movie.poster_url,texture=>{
        texture.colorSpace=THREE.SRGBColorSpace;
        // Posterning asl nisbatini saqlash: landscape, portrait yoki square.
        const imageWidth=texture.image?.naturalWidth||texture.image?.width||1;
        const imageHeight=texture.image?.naturalHeight||texture.image?.height||1;
        const aspect=imageWidth/imageHeight;
        const maxSide=1.25;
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

function createPlanetBackButton(){
  const button=document.createElement("button");
  button.textContent="← Galaktikaga qaytish";
  button.style.cssText="position:fixed;z-index:7;top:max(18px,env(safe-area-inset-top));right:18px;padding:12px 16px;border:1px solid rgba(185,205,255,.24);border-radius:14px;background:rgba(10,16,29,.86);backdrop-filter:blur(16px);color:#fff;font:600 13px system-ui;display:none;cursor:pointer";
  button.addEventListener("click",exitPlanet);
  document.body.appendChild(button);
  return button;
}
function createPlanetMap(){
  const fallback=[
    ["marvel","Marvel","universe","#b84b55"],["dc","DC","universe","#4777bd"],
    ["fantasy","Fantasy","genre","#8b69cf"],["magic","Sehrgarlik","genre","#9b6bd1"],
    ["horror","Horror","genre","#a33d45"],["sci-fi","Sci-Fi","genre","#4d9bc7"],
    ["action","Action","genre","#cf8144"],["adventure","Adventure","genre","#58a78b"],
    ["disney-animation","Disney Animation","studio","#6c9be8"],["pixar","Pixar","studio","#e2a74d"],
    ["universal","Universal Pictures","studio","#7896b2"],["warner-bros","Warner Bros.","studio","#7c8eb8"]
  ].map((p,i)=>({slug:p[0],name:p[1],planet_type:p[2],accent_color:p[3],movie_ids:[]}));
  const paint=items=>{
    planetMeshes.forEach(m=>scene.remove(m));planetMeshes=[];
    const radius=12.4;
    items.forEach((planet,i)=>{
      const angle=(i/items.length)*Math.PI*2-Math.PI/2;
      const group=new THREE.Group();
      group.position.set(Math.cos(angle)*radius,Math.sin(angle)*radius*.72,-1.5-Math.sin(angle*2)*1.2);
      const color=new THREE.Color(planet.accent_color||"#7799bb");
      const sphere=new THREE.Mesh(new THREE.SphereGeometry(1.05,36,28),new THREE.MeshStandardMaterial({color,roughness:.84,metalness:.08}));
      group.add(sphere);
      const halo=new THREE.Mesh(new THREE.SphereGeometry(1.16,32,24),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.16,side:THREE.BackSide,blending:THREE.AdditiveBlending,depthWrite:false}));
      group.add(halo);
      const ring=new THREE.Mesh(new THREE.RingGeometry(1.35,1.42,64),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.35,side:THREE.DoubleSide}));
      ring.rotation.x=Math.PI/2.5;group.add(ring);
      group.userData.planet=planet;group.userData.baseY=group.position.y;
      scene.add(group);planetMeshes.push(group);
    });
  };
  paint(fallback);
  fetch("https://kino-shari-admin-api.akobir-orolov2010.workers.dev/planets",{cache:"no-store"})
    .then(r=>{if(!r.ok)throw new Error("Planet API error");return r.json()})
    .then(data=>{if(Array.isArray(data.planets)&&data.planets.length){planetCatalog=data.planets;paint(planetCatalog)}})
    .catch(error=>console.warn("Planet katalogi fallback rejimida:",error));
}
function enterPlanet(planet){
  if(viewMode!=="galaxy")return;
  const destination=planetMeshes.find(m=>m.userData.planet.slug===planet.slug);
  if(!destination){console.warn("Sayyora sahnada topilmadi:",planet.slug);return;}
  returnCamera={position:camera.position.clone(),focus:cameraFocus.clone(),zoom:targetZoom,yaw:cameraYaw,pitch:cameraPitch};
  const world=destination.getWorldPosition(new THREE.Vector3());
  activePlanet=planet;
  viewMode="flight";
  targetZoom=11.5;
  targetFocus.copy(world);
  flightTarget={position:world.clone().add(new THREE.Vector3(0,0,11.5)),focus:world.clone()};
  planetMeshes.forEach(m=>m.visible=false);
  globe.position.copy(world);
  globe.visible=true;
  addMovieTiles();
  planetBackButton.style.display="none";
  hint.textContent=planet.movie_count>0?planet.name+" · Kino Sharini aylantiring":"Tez orada · "+planet.name;
  if(!planet.movie_ids?.length){
    const empty=document.createElement("div");empty.id="emptyPlanetNotice";empty.textContent="TEZ ORADA";
    empty.style.cssText="position:fixed;z-index:4;left:50%;top:18%;transform:translateX(-50%);padding:10px 18px;border:1px solid rgba(185,205,255,.3);border-radius:999px;background:rgba(10,16,29,.8);color:#dceaff;font:700 12px system-ui;letter-spacing:.16em";
    document.body.appendChild(empty);
  }
}
function exitPlanet(){
  if(viewMode!=="planet"||!returnCamera)return;
  viewMode="return";flightTarget={position:returnCamera.position.clone(),focus:returnCamera.focus.clone()};
  activePlanet=null;targetZoom=26;globe.position.set(0,0,0);addMovieTiles();
  planetMeshes.forEach(m=>m.visible=true);
  planetBackButton.style.display="none";
  document.querySelector("#emptyPlanetNotice")?.remove();
  hint.textContent="Sayyorani tanlang · galaktikani aylantiring";
}
function pickPlanet(e){
  const rect=renderer.domElement.getBoundingClientRect();
  planetNdc.x=((e.clientX-rect.left)/rect.width)*2-1;planetNdc.y=-((e.clientY-rect.top)/rect.height)*2+1;
  planetRaycaster.setFromCamera(planetNdc,camera);
  const hits=planetRaycaster.intersectObjects(planetMeshes.flatMap(g=>g.children),true);
  if(hits.length){let node=hits[0].object;while(node&&!node.userData.planet)node=node.parent;if(node?.userData.planet)enterPlanet(node.userData.planet)}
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
  if(wasSingle&&!pointerMoved){if(viewMode==="galaxy")pickPlanet(e);else if(viewMode==="planet")pickMovie(e)}
  pointerMoved=false;
}
function onPointerCancel(e){
  pointers.delete(e.pointerId);
  if(pointers.size<2)pinchStart=0;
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
  if(flightTarget){
    camera.position.lerp(flightTarget.position,.055);
    cameraFocus.lerp(flightTarget.focus,.055);
    camera.lookAt(cameraFocus);
    if(camera.position.distanceTo(flightTarget.position)<.12 && cameraFocus.distanceTo(flightTarget.focus)<.12){
      camera.position.copy(flightTarget.position);cameraFocus.copy(flightTarget.focus);
      if(viewMode==="flight"){viewMode="planet";planetBackButton.style.display="block";}
      else if(viewMode==="return"){viewMode="galaxy";returnCamera=null}
      flightTarget=null;
    }
  }else{
    const orbitRadius=THREE.MathUtils.lerp(camera.position.distanceTo(cameraFocus),targetZoom,.09);
    const cosPitch=Math.cos(cameraPitch);
    camera.position.set(
      cameraFocus.x+orbitRadius*Math.sin(cameraYaw)*cosPitch,
      cameraFocus.y+orbitRadius*Math.sin(cameraPitch),
      cameraFocus.z+orbitRadius*Math.cos(cameraYaw)*cosPitch
    );
    camera.lookAt(cameraFocus);
  }
  if(viewMode==="galaxy")planetMeshes.forEach((p,i)=>{p.rotation.y+=.0012;p.position.y=p.userData.baseY+Math.sin(cosmicClock.getElapsedTime()*.5+i)*.12});
  globe.visible=viewMode!=="galaxy";
  if(viewMode!=="galaxy")globe.rotation.y+=.00022;
  starField.rotation.y+=.000018;
  starField.children.forEach(layer=>{const t=cosmicClock.getElapsedTime()*layer.userData.twinkleSpeed+layer.userData.twinklePhase;layer.material.opacity=layer.userData.baseOpacity*(.82+.18*Math.sin(t));});
  if(moonOrbit&&cosmicClock){const t=cosmicClock.getElapsedTime();moonOrbit.rotation.y=t*.055;moonOrbit.rotation.x=.38+Math.sin(t*.12)*.035;}
  if(cosmicBackdrop&&cosmicClock){const t=cosmicClock.getElapsedTime();cosmicBackdrop.orbiters.forEach((item,i)=>{item.orbit.rotation.y=t*item.speed+item.phase;item.planet.rotation.y=t*(.08+i*.006)});cosmicBackdrop.belt.rotation.y=t*.012;cosmicBackdrop.asteroids.rotation.y=t*.012;cosmicBackdrop.disk.rotation.z=t*.11;cosmicBackdrop.innerDisk.rotation.z=-t*.16;cosmicBackdrop.ship.position.y=21+Math.sin(t*.22)*.45;cosmicBackdrop.ship.rotation.y=.35+Math.sin(t*.12)*.025;cosmicBackdrop.lowerNebula.rotation.y=Math.sin(t*.025)*.025;cosmicBackdrop.meteorItems.forEach((m,i)=>{const q=(t*m.speed+m.phase)%1;m.group.position.set(20-q*44,12-q*24,-42-q*5);m.group.rotation.z=-.48;m.group.visible=q<.82;});}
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

const telegramMovieLinks = {
  "Temir odam / Iron-man": "https://t.me/c/5944608281/47/83",
  "Temir odam 2 / Iron-man 2": "https://t.me/c/5944608281/47/84",
  "Temir odam 3 / Iron-man 3": "https://t.me/c/5944608281/47/85",
  "Hulk": "https://t.me/c/5944608281/59/80",
  "Incredible Hulk": "https://t.me/c/5944608281/59/81",
  "Men Grutman seriali": "https://t.me/c/5944608281/107/110",
  "Örgimchak odam mult-seriali (comic style 2025)": "https://t.me/c/5944608281/153/155",
  "Tor / Thor": "https://t.me/c/5944608281/74/86",
  "Tor 2: Zulmat dunyosi": "https://t.me/c/5944608281/74/87",
  "Tor 3: Ragnaryok": "https://t.me/c/5944608281/74/88",
  "Tor 4: Sevgi va momaqaldiroq": "https://t.me/c/5944608281/74/124",
  "Jessica Jones": "https://t.me/c/5944608281/167/169",
  "Legion": "https://t.me/c/5944608281/206/210",
  "X-Odamlar: Birinchi sinf": "https://t.me/c/5944608281/219/221",
  "X-Odamlar: O'tkan Kelajak": "https://t.me/c/5944608281/219/222",
  "X-Odamlar: Apokalipsis": "https://t.me/c/5944608281/219/223",
  "X-Odamlar: Qora Feniks": "https://t.me/c/5944608281/219/224",
  "X-Odamlar": "https://t.me/c/5944608281/219/227",
  "X2: X-Odamlar Birlashishi": "https://t.me/c/5944608281/219/228",
  "X-Odamlar 3: So'ngi Jang": "https://t.me/c/5944608281/219/229",
  "Rosomaxa: O'lmas": "https://t.me/c/5944608281/219/230",
  "Logan": "https://t.me/c/5944608281/219/231",
  "X-Odamlar Muqaddima: Rosomaxa": "https://t.me/c/5944608281/219/232",
  "Kapitan Amerika: birinchi qasoskor": "https://t.me/c/5944608281/39/89",
  "Kapitan Amerika: Qishki Askar": "https://t.me/c/5944608281/39/90",
  "Kapitan Amerika: Fuqarolar urushi": "https://t.me/c/5944608281/39/91",
  "Kapitan Amerika: Jasur dunyo": "https://t.me/c/5944608281/39/234",
  "Kapitan Marvel": "https://t.me/c/5944608281/45/82",
  "The Marvels": "https://t.me/c/5944608281/45/235",
  "Daredevil": "https://t.me/c/5944608281/125/127",
  "Chumoli odam": "https://t.me/c/5944608281/255/257",
  "Chumoli odam va ari": "https://t.me/c/5944608281/255/258",
  "Chumoli odam va ari: Kvant olami": "https://t.me/c/5944608281/255/259",
  "She Hulk": "https://t.me/c/5944608281/261/280",
  "Örgimchak: odam, noir, ayol, olamlar aro": "https://t.me/c/5944608281/290/313",
  "Dr.Strenj": "https://t.me/c/5944608281/381/383",
  "Dr.Strenj 2": "https://t.me/c/5944608281/381/384",
  "Gallaktika qöriqchilari 1": "https://t.me/c/5944608281/99/105",
  "Gallaktika qöriqchilari 2": "https://t.me/c/5944608281/99/106",
  "Gallaktika qöriqchilari 3": "https://t.me/c/5944608281/99/406",
  "Qora beva": "https://t.me/c/5944608281/419/421",
  "Qasoskorlar": "https://t.me/c/5944608281/407/409",
  "Qasoskorlar 2: Altron davri": "https://t.me/c/5944608281/407/415",
  "Qasoskorlar 3: Cheksizlik jangi": "https://t.me/c/5944608281/407/416",
  "Qasoskorlar 4: Intiho": "https://t.me/c/5944608281/407/417",
  "Qasoskorlar 5: Qiyomat kuni (Avengers: Doomsday)": "https://t.me/c/5944608281/407/418",
  "Agent Karter inglizcha": "https://t.me/c/5944608281/386/388",
  "What if...?": "https://t.me/c/5944608281/349/352",
  "Marvel zombilari": "https://t.me/c/5944608281/349/377",
  "Ironheart": "https://t.me/c/5944608281/430/432",
  "Qalqon Agentlari": "https://t.me/c/5944608281/444/446",
  "Arvoh poygachi / Ghost Rider": "https://t.me/c/5944608281/576/580",
  "Arvoh poygachi 2 / Ghost Rider 2": "https://t.me/c/5944608281/576/581",
  "Momaqaldiroqlar: yangi qasoskorlar": "https://t.me/c/5944608281/609/611",
  "Deadpool": "https://t.me/c/5944608281/439/441",
  "Deadpool 2": "https://t.me/c/5944608281/439/442",
  "Deadpool 3": "https://t.me/c/5944608281/439/443",
  "Punisher / Jazolovchi": "https://t.me/c/5944608281/335/337",
  "Blade 1": "https://t.me/c/5944608281/633/635",
  "Blade 2": "https://t.me/c/5944608281/633/636",
  "Blade 3": "https://t.me/c/5944608281/633/637",
  "Vakanda közlari": "https://t.me/c/5944608281/41/642",
  "Qora pantera 1": "https://t.me/c/5944608281/640/646",
  "Qora pantera 2": "https://t.me/c/5944608281/640/647",
  "Spider-Woman": "https://t.me/c/5944608281/290/318",
  "Spider-Man Noir": "https://t.me/c/5944608281/290/319",
  "Örgimchak odam: Olamlar aro (Into the Spider-Verse)": "https://t.me/c/5944608281/290/330",
  "Örgimchak odam: Olamlar to‘ri (Across the Spider-Verse)": "https://t.me/c/5944608281/290/331"
};

watchButton.addEventListener("click",async event=>{
  event.preventDefault();
  if(!selectedMesh?.command||watchButton.classList.contains("disabled"))return;
  // Venom videolari yopiq Telegram guruhidagi xabarlarda turadi.
  // Bu yo‘l 3 GB fayllarni Worker orqali yuklab/yuborishni chetlab, Telegram xabarini ochadi.
  if(selectedMesh.command==="/venom"){
    const part=window.prompt("Qaysi film? 1 — Venom, 2 — Venom 2, 3 — Venom 3","1");
    if(!["1","2","3"].includes(part)) return;
    const quality=window.prompt("Sifatni tanlang: 1080 yoki 720","1080");
    if(!["1080","720"].includes(quality)) return;
    const links={
      "1":{ "1080":"https://t.me/c/5944608281/2/4", "720":"https://t.me/c/5944608281/2/5" },
      "2":{ "1080":"https://t.me/c/5944608281/2/6", "720":"https://t.me/c/5944608281/2/7" },
      "3":{ "1080":"https://t.me/c/5944608281/2/8", "720":"https://t.me/c/5944608281/2/9" }
    };
    const target=links[part][quality];
    const tg=window.Telegram?.WebApp;
    if(tg?.openTelegramLink) tg.openTelegramLink(target);
    else window.location.href=target;
    return;
  }
  const groupLink=telegramMovieLinks[selectedMesh.title];
  if(groupLink){
    const tg=window.Telegram?.WebApp;
    if(tg?.openTelegramLink) tg.openTelegramLink(groupLink);
    else window.location.href=groupLink;
    return;
  }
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
    if(!response.ok)throw new Error([data.error,data.detail].filter(Boolean).join(" — ")||"Videoni yuborishda xatolik.");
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
window.addEventListener("resize",()=>{if(!renderer)return;camera.aspect=innerWidth/innerHeight;camera.fov=innerWidth<700?60:42;camera.updateProjectionMatrix();if(innerWidth<700&&viewMode==="galaxy")targetZoom=Math.min(targetZoom,26);renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.6))});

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