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
const detailPoster = document.querySelector("#detailPoster");
const watchButton = document.querySelector("#watchButton");
const hint = document.querySelector("#hint");
const profileButton = document.querySelector("#profileButton");
const profilePanel = document.querySelector("#profilePanel");
const profileName = document.querySelector("#profileName");
const profileUsername = document.querySelector("#profileUsername");
const profileAvatar = document.querySelector("#profileAvatar");
const favoriteList = document.querySelector("#favoriteList");
const favoriteButton = document.querySelector("#favoriteButton");
const loginButton = document.querySelector("#loginButton");
const logoutButton = document.querySelector("#logoutButton");
const LOGIN_TOKEN_KEY = "movieBattleworldSession";
let webSessionToken = "";
try {
  const loginFragment = new URLSearchParams(window.location.hash.slice(1));
  const incomingToken = loginFragment.get("telegram_login") || "";
  if (/^[A-Za-z0-9_-]{32,128}$/.test(incomingToken)) {
    sessionStorage.setItem(LOGIN_TOKEN_KEY, incomingToken);
    webSessionToken = incomingToken;
    history.replaceState(null, "", window.location.pathname + window.location.search);
  } else {
    webSessionToken = sessionStorage.getItem(LOGIN_TOKEN_KEY) || "";
  }
} catch { webSessionToken = ""; }
function hasUserAuth() {
  return Boolean(window.Telegram?.WebApp?.initData || webSessionToken);
}
function getUserAuthHeaders(extra = {}) {
  const headers = { ...extra };
  const initData = window.Telegram?.WebApp?.initData || "";
  if (initData) headers["X-Telegram-Init-Data"] = initData;
  else if (webSessionToken) headers.Authorization = "Bearer " + webSessionToken;
  return headers;
}
function syncLoginButton() {
  if (!loginButton) return;
  loginButton.hidden = Boolean(window.Telegram?.WebApp?.initData || webSessionToken);
}
function beginTelegramLogin() {
  window.location.href = "https://kino-shari-admin-api.akobir-orolov2010.workers.dev/auth/telegram/start";
}


let movies = [];
let battleworldContinents = [];
let battleworldCountries = [];
let battleworldLodLevel = "";
let currentUser = null;
let favorites = [];
let activeCategory = "Barchasi";
let scene, camera, renderer, globe, starField, moonOrbit, cosmicClock, cosmicBackdrop;
let animationFrameId=0;
let pointers = new Map(), lastX = 0, lastY = 0, velocityX = 0, velocityY = 0, pinchStart = 0, pinchZoom = 0, pointerMoved = false;
let cameraYaw = -0.785, cameraPitch = 0.82, cameraVelocityX = 0, cameraVelocityY = 0;
let pinchDistance = 0, targetZoom = 24.4, selectedMesh = null;
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
const movieMeshes = [];
const SEARCH_ALIASES = {
  "superman po'lat odam":["man of steel","men of steel","polat odam","po'lat odam","steel man"],
  "superman kelajak odami":["superman legacy","legacy of superman","kelajak odami"],
  "spider man":["spiderman","spider-man","o'rgimchak odam","orgimchak odam","urgimchak odam"],
  "iron man":["ironman","iron-man","temir odam"],
  "captain america":["captainamerica","captain-america","kapitan amerika"],
  "black panther":["blackpanther","qora pantera"],
  "batman":["batmen","betmen"],
  "doctor strange":["dr strange","doctorstrange","doktor strenj","dr strenj"],
  "thor":["tor","tór"],
  "guardians of the galaxy":["galaktika qo'riqchilari","galaktika qoriqchilari"],
  "deadpool":["dedpul"],
  "wolverine":["rosomaxa","rosomakha"],
  "black widow":["qora beva"],
  "agent carter":["agent karter","agent kərter"],
  "ghost rider":["arvoh poygachi"],
  "ant man":["antman","ant-man","chumoli odam"],
  "agents of shield":["qalqon agentlari","shield agents"],
  "i am groot":["men grutman","groot seriali"],
  "x men":["x-men","x odamlar","iks odamlar"],
  "captain marvel":["kapitan marvel"],
  "wakanda":["vakanda","vakanda ko'zlari"],
  "punisher":["jazolovchi"],
  "she hulk":["shehulk","she hulk","ayol hulk"],
  "venom":["venom film","zahar","zaharlovchi"],
  "logan":["wolverine logan"],
  "blade":["bleyd"],
  "daredevil":["dedeydevil","dare devil"],
  "what if":["what if","agar shunday bo'lsa","nima bo'lganda edi"],
  "thunderbolts":["momaqaldiroqlar","yangi qasoskorlar"],
  "spider verse":["olamlar aro","olamlar to'ri","o'rgimchak olami"],
  "flash":["flash seriali","the flash","chaqmoq qahramon"],
  "avengers":["qasoskorlar"],
  "avengers doomsday":["qasoskorlar 5 qiyomat kuni","qiyomat kuni"],
  "avengers age of ultron":["qasoskorlar 2 altron davri","altron davri"],
  "avengers endgame":["qasoskorlar 4 intiho","intiho"],
  "avengers infinity war":["qasoskorlar 3 cheksizlik jangi","cheksizlik jangi"],
  "thor the dark world":["tor 2 zulmat dunyosi","zulmat dunyosi"],
  "thor ragnarok":["tor 3 ragnaryok","ragnaryok"],
  "thor love and thunder":["tor 4 sevgi va momaqaldiroq","sevgi va momaqaldiroq"],
  "iron man 2":["temir odam 2"],
  "iron man 3":["temir odam 3"],
  "captain america the first avenger":["kapitan amerika birinchi qasoskor","birinchi qasoskor"],
  "captain america the winter soldier":["kapitan amerika qishki askar","qishki askar"],
  "captain america civil war":["kapitan amerika fuqarolar urushi","fuqarolar urushi"],
  "captain america brave new world":["kapitan amerika jasur dunyo","jasur dunyo"],
  "the amazing spider man":["qoyilmaqom orgimchak odam"],
  "the amazing spider man 2":["qoyilmaqom orgimchak odam 2 yuqori kuchlanish","yuqori kuchlanish"],
  "spider man homecoming":["orgimchak odam uyga qaytish","uyga qaytish"],
  "spider man far from home":["orgimchak odam uydan yiroqda","uydan yiroqda"],
  "spider man no way home":["orgimchak odam uyga yol yoq","uyga yol yoq"],
  "spider man brand new day":["orgimchak odam yap yangi kun","yap yangi kun"],
  "ant man and the wasp":["chumoli odam va ari"],
  "ant man and the wasp quantumania":["chumoli odam va ari kvant olami","kvant olami"],
  "guardians of the galaxy volume 1":["galaktika qorikchilari 1"],
  "guardians of the galaxy volume 2":["galaktika qorikchilari 2"],
  "guardians of the galaxy volume 3":["galaktika qorikchilari 3"],
  "venom let there be carnage":["venom 2 qirgin boshlanishi","qirgin boshlanishi"],
  "venom the last dance":["venom 3 songi raqs","songi raqs"],
  "doctor strange in the multiverse of madness":["dr strenj 2"],
  "black panther wakanda forever":["qora pantera 2"],
  "x men first class":["x odamlar birinchi sinf"],
  "x men days of future past":["x odamlar otkan kelajak"],
  "x men apocalypse":["x odamlar apokalipsis"],
  "x men dark phoenix":["x odamlar qora feniks"],
  "x men the last stand":["x odamlar 3 songi jang"],
  "the wolverine":["rosomaxa olmas"],
  "the punisher":["jazolovchi"],

  "galaktika qoriqchilari 1":["gallaktika qoriqchilari 1","guardians galaxy 1","gotg 1","galaktika qorovullari 1"],
  "galaktika qoriqchilari 2":["gallaktika qoriqchilari 2","guardians galaxy 2","gotg 2","galaktika qorovullari 2"],
  "galaktika qoriqchilari 3":["gallaktika qoriqchilari 3","guardians galaxy 3","gotg 3","galaktika qorovullari 3"],
  "incredible hulk":["the incredible hulk","incrediblehulk","aql bovar qilmas hulk","ulkan hulk"],
  "jessica jones":["jesika jons","jessikajones","jessika jones seriali","jessica jones serial"],
  "legion":["legion seriali","legion tv","legion television","legion serial"],
  "x2 x odamlar birlashishi":["x2 x men united","x men 2","iks odamlar 2","x odamlar 2 birlashishi"],
  "the marvels":["marvels","kapitan marvel 2","marvel qahramonlari 2","the marvels film"],
  "marvel zombies":["marvel zombilari","zombi marvel","marvel zombies serial","marvel zombilar"],
  "ironheart":["iron heart","temir yurak","temiryurak","ironheart seriali"],
  "hulk":["xalk","halk","yashil bahaybat","hulk filmi"],
  "spider woman":["spiderwoman","o'rgimchak ayol","orgimchak ayol","urgimchak ayol"]
};
const SEARCH_SYNONYMS = {
  "supermen":"superman","super man":"superman","spiderman":"spider man",
  "ironman":"iron man","batmen":"batman","betmen":"batman",
  "orgimchak odam":"spider man","urgimchak odam":"spider man",
  "temir odam":"iron man","kapitan amerika":"captain america",
  "qora pantera":"black panther","qora beva":"black widow",
  "dedpul":"deadpool","rosomaxa":"wolverine",
  "arvoh poygachi":"ghost rider","chumoli odam":"ant man","qalqon agentlari":"agents of shield",
  "grutman":"i am groot","x odamlar":"x men","iks odamlar":"x men","kapitan marvel":"captain marvel",
  "vakanda":"wakanda","jazolovchi":"punisher","bleyd":"blade","momaqaldiroqlar":"thunderbolts"
};


const colors = {Marvel:"#426ca6",Action:"#a34c3c",Comedy:"#9a7541",Other:"#4d7771"};
const DEFAULT_ZOOM=24.4;
const MAX_ZOOM_PERCENT=180;
const MIN_ZOOM=DEFAULT_ZOOM/(MAX_ZOOM_PERCENT/100),MAX_ZOOM=500000;
const zoomSlider=document.querySelector("#zoomSlider");
const zoomPercent=document.querySelector("#zoomPercent");
const zoomOutButton=document.querySelector("#zoomOut");
const zoomInButton=document.querySelector("#zoomIn");
let lastZoomLabel="";


function getZoomSliderValue(radius){
  return Math.round((Math.log(MAX_ZOOM)-Math.log(radius))/(Math.log(MAX_ZOOM)-Math.log(MIN_ZOOM))*100);
}
function getZoomPercent(radius){
  return Math.max(.01,DEFAULT_ZOOM/radius*100);
}
function updateZoomControl(){
  if(!zoomSlider||!zoomPercent)return;
  const radius=Math.max(camera?.position.length()||targetZoom,MIN_ZOOM);
  const sliderValue=String(getZoomSliderValue(radius));
  if(zoomSlider.value!==sliderValue)zoomSlider.value=sliderValue;
  const percent=getZoomPercent(radius);
  const label=percent>=100?Math.round(percent)+"%":percent>=10?percent.toFixed(1)+"%":percent.toFixed(2)+"%";
  if(label!==lastZoomLabel){zoomPercent.textContent=label;lastZoomLabel=label;}
}
function setZoomFromSlider(value){
  const t=THREE.MathUtils.clamp(Number(value)/100,0,1);
  targetZoom=Math.exp(Math.log(MAX_ZOOM)-(Math.log(MAX_ZOOM)-Math.log(MIN_ZOOM))*t);
}
zoomSlider?.addEventListener("input",()=>setZoomFromSlider(zoomSlider.value));
zoomOutButton?.addEventListener("click",()=>{targetZoom=THREE.MathUtils.clamp(targetZoom*1.25,MIN_ZOOM,MAX_ZOOM)});
zoomInButton?.addEventListener("click",()=>{targetZoom=THREE.MathUtils.clamp(targetZoom/1.25,MIN_ZOOM,MAX_ZOOM)});

const BATTLEWORLD_MAP_SIZE={width:2048,height:1024};
let BATTLEWORLD_CONTINENT_REGIONS=[];
let BATTLEWORLD_REGIONS=[];
const BATTLEWORLD_PALETTE=[
  {fill:"#355d83",edge:"#a6d4f5"},{fill:"#6a4c85",edge:"#d4b0f2"},
  {fill:"#3f766d",edge:"#9be0d3"},{fill:"#8a6541",edge:"#f0c58c"},
  {fill:"#476b91",edge:"#a9d2ff"},{fill:"#80515b",edge:"#edb0ba"},
  {fill:"#597b49",edge:"#c1e29a"},{fill:"#6c6b83",edge:"#d2d0f2"}
];
const BATTLEWORLD_CONTINENT_LAYOUT=[
  [256,245,190,122],[768,245,190,122],[1280,245,190,122],[1792,245,190,122],
  [256,760,190,122],[768,760,190,122],[1280,760,190,122],[1792,760,190,122]
];
function stableHash(value){let h=2166136261;for(const ch of String(value||"")){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0}
function organicPolygon(cx,cy,rx,ry,seed){
  const points=[],count=72,phase=(seed%997)/997*Math.PI*2;
  for(let i=0;i<count;i++){const angle=i/count*Math.PI*2,wave=1+.105*Math.sin(angle*3+phase)+.065*Math.cos(angle*5-phase*.7)+.035*Math.sin(angle*9+phase*1.4);points.push([cx+Math.cos(angle)*rx*wave,cy+Math.sin(angle)*ry*wave])}
  return points;
}
function drawSmoothPolygon(ctx,points){
  if(!points||points.length<3)return;
  const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2],first=mid(points[points.length-1],points[0]);
  ctx.beginPath();ctx.moveTo(first[0],first[1]);
  for(let i=0;i<points.length;i++){const p=points[i],m=mid(p,points[(i+1)%points.length]);ctx.quadraticCurveTo(p[0],p[1],m[0],m[1])}
  ctx.closePath();
}
function makeCountrySite(continent,index,country,existingSites=[]){
  const [cx,cy,rx,ry]=continent.layout,angle=index*2.399963229728653+(stableHash(country.slug)%1000)/1000*.22;
  const radius=.29+((stableHash(country.slug)>>8)%18)/100;
  const hasSaved=country.map_x!==null&&country.map_x!==undefined&&country.map_y!==null&&country.map_y!==undefined&&Number.isFinite(Number(country.map_x))&&Number.isFinite(Number(country.map_y));
  let point=hasSaved?{x:Number(country.map_x),y:Number(country.map_y)}:{x:cx+Math.cos(angle)*rx*radius,y:cy+Math.sin(angle)*ry*radius};
  const inside=site=>isPointInBattleworldRegion(site.x,site.y,{points:continent.points});
  if(hasSaved&&inside(point))return point;
  const nearestGap=site=>existingSites.length?Math.min(...existingSites.map(other=>Math.hypot(site.x-other.x,site.y-other.y))):Infinity;
  if(!hasSaved&&inside(point)&&nearestGap(point)>=170)return point;
  const polygon=continent.points;
  const minX=Math.max(0,Math.floor(Math.min(...polygon.map(p=>p[0])))),maxX=Math.min(BATTLEWORLD_MAP_SIZE.width,Math.ceil(Math.max(...polygon.map(p=>p[0]))));
  const minY=Math.max(0,Math.floor(Math.min(...polygon.map(p=>p[1])))),maxY=Math.min(BATTLEWORLD_MAP_SIZE.height,Math.ceil(Math.max(...polygon.map(p=>p[1]))));
  let best=null,bestScore=Infinity;
  for(let y=minY+9;y<=maxY;y+=18)for(let x=minX+9;x<=maxX;x+=18){
    const candidate={x,y};if(!inside(candidate))continue;
    const gap=nearestGap(candidate),distance=Math.hypot(x-point.x,y-point.y);
    const crowdPenalty=Number.isFinite(gap)?Math.max(0,180-gap)*4.5:0;
    const score=distance+crowdPenalty;
    if(score<bestScore){best=candidate;bestScore=score}
  }
  return best||point;
}
function clipVoronoiCell(polygon,site,otherSites){
  let output=polygon.map(([x,y])=>({x,y}));
  for(const other of otherSites){
    if(other===site)continue;
    const A=2*(other.x-site.x),B=2*(other.y-site.y),C=other.x*other.x+other.y*other.y-site.x*site.x-site.y*site.y;
    const input=output;output=[];if(!input.length)break;
    for(let i=0;i<input.length;i++){
      const current=input[i],previous=input[(i+input.length-1)%input.length],dc=A*current.x+B*current.y-C,dp=A*previous.x+B*previous.y-C;
      const currentInside=dc<=1e-6,previousInside=dp<=1e-6;
      if(currentInside!==previousInside){const t=dp/(dp-dc);output.push({x:previous.x+(current.x-previous.x)*t,y:previous.y+(current.y-previous.y)*t})}
      if(currentInside)output.push(current);
    }
  }
  return output.map(p=>[p.x,p.y]);
}
function buildBattleworldRegions(){
  const palette=BATTLEWORLD_PALETTE;
  BATTLEWORLD_CONTINENT_REGIONS=battleworldContinents.slice(0,8).map((continent,index)=>{
    const layout=BATTLEWORLD_CONTINENT_LAYOUT[index]||BATTLEWORLD_CONTINENT_LAYOUT[7],[cx,cy,rx,ry]=layout,tint=palette[index%palette.length];
    let savedPolygon=continent.map_polygon;if(typeof savedPolygon==="string"){try{savedPolygon=JSON.parse(savedPolygon)}catch{savedPolygon=null}}const validPolygon=Array.isArray(savedPolygon)&&savedPolygon.length>=3&&savedPolygon.length<=200&&savedPolygon.every(point=>Array.isArray(point)&&point.length===2&&Number.isFinite(Number(point[0]))&&Number.isFinite(Number(point[1]))&&Number(point[0])>=0&&Number(point[0])<=2048&&Number(point[1])>=0&&Number(point[1])<=1024);return {...continent,layout,center:[cx,cy],color:tint.fill,edge:tint.edge,points:validPolygon?savedPolygon.map(point=>[Number(point[0]),Number(point[1])]):organicPolygon(cx,cy,rx,ry,stableHash(continent.slug||continent.name||index))};
  });
  BATTLEWORLD_REGIONS=[];
  BATTLEWORLD_CONTINENT_REGIONS.forEach((continent,index)=>{
    const countries=battleworldCountries.filter(country=>Number(country.continent_id)===Number(continent.id)&&country.planet_type!=="genre").sort((a,b)=>(Number(a.sort_order)||0)-(Number(b.sort_order)||0)||Number(a.id)-Number(b.id));
    if(!countries.length)return;
    const sites=[];countries.forEach((country,i)=>sites.push(makeCountrySite(continent,i,country,sites)));
    countries.forEach((country,i)=>{
      const points=clipVoronoiCell(continent.points,sites[i],sites);if(points.length<3)return;
      const tint=palette[(index+i)%palette.length];
      BATTLEWORLD_REGIONS.push({...country,slug:country.slug,name:String(country.name||country.slug).toUpperCase(),kind:String(country.planet_type||"COUNTRY").toUpperCase(),center:[sites[i].x,sites[i].y],color:tint.fill,edge:tint.edge,points,continent_id:continent.id,continent_slug:continent.slug});
    });
  });
}
function isPointInBattleworldRegion(x,y,region){
  let inside=false;
  for(let i=0,j=region.points.length-1;i<region.points.length;j=i++){
    const [xi,yi]=region.points[i],[xj,yj]=region.points[j];
    if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside;
  }
  return inside;
}
function battleworldPointToNormal(x,y){
  const u=x/BATTLEWORLD_MAP_SIZE.width,theta=Math.PI*y/BATTLEWORLD_MAP_SIZE.height,phi=Math.PI*2*u;
  return new THREE.Vector3(-Math.sin(theta)*Math.cos(phi),Math.cos(theta),Math.sin(theta)*Math.sin(phi)).normalize();
}

function haltonSequence(index,base){
  let result=0,fraction=1/base;
  while(index>0){result+=fraction*(index%base);index=Math.floor(index/base);fraction/=base;}
  return result;
}
function getMovieTerritorySlug(movie){
  const explicit=movie.planet_slug||movie.planetSlug||movie.territory_slug,raw=String(explicit||movie.category||"").trim().toLowerCase();
  const slug=raw.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
  const aliases={"sehrgarlik":"magic","universal-pictures":"universal","disney":"disney-animation","disney-animation-studios":"disney-animation","warner-bros-pictures":"warner-bros"};
  const normalized=aliases[slug]||slug;
  return BATTLEWORLD_REGIONS.some(region=>region.slug===normalized)?normalized:null;
}
function getMovieTerritorySlugs(movie){
  const ids=Array.isArray(movie.country_ids)?movie.country_ids.map(Number):[];
  const slugs=ids.map(id=>battleworldCountries.find(country=>Number(country.id)===id)?.slug).filter(Boolean);
  if(!slugs.length){const fallback=getMovieTerritorySlug(movie);if(fallback)slugs.push(fallback)}
  return [...new Set(slugs)];
}
function generateTerritoryMoviePoints(region,count){
  if(!count)return [];
  const xs=region.points.map(point=>point[0]),ys=region.points.map(point=>point[1]);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const horizontalScale=Math.max(.25,Math.sin(Math.PI*region.center[1]/BATTLEWORLD_MAP_SIZE.height));
  for(const minDistance of [18,16,14,12]){
    const points=[],buckets=new Map(),limit=Math.max(800,count*420);
    for(let n=1;n<=limit&&points.length<count;n++){
      const x=minX+haltonSequence(n,2)*(maxX-minX),y=minY+haltonSequence(n,3)*(maxY-minY);
      if(!isPointInBattleworldRegion(x,y,region))continue;
      const px=x*horizontalScale,gx=Math.floor(px/minDistance),gy=Math.floor(y/minDistance);
      let crowded=false;
      for(let ox=-1;ox<=1&&!crowded;ox++)for(let oy=-1;oy<=1&&!crowded;oy++){
        const nearby=buckets.get((gx+ox)+":"+(gy+oy))||[];
        if(nearby.some(point=>Math.hypot(px-point.px,y-point.y)<minDistance))crowded=true;
      }
      if(crowded)continue;
      const point={x,y,px};points.push(point);
      const key=gx+":"+gy;if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(point);
    }
    if(points.length===count)return points;
  }
  const points=[],limit=Math.max(2000,count*900);
  for(let n=1;n<=limit&&points.length<count;n++){
    const x=minX+haltonSequence(n,2)*(maxX-minX),y=minY+haltonSequence(n,3)*(maxY-minY);
    if(isPointInBattleworldRegion(x,y,region))points.push({x,y});
  }
  return points;
}
function buildMovieTerritoryPlacements(allMovies){
  const groups=new Map();
  allMovies.forEach(movie=>getMovieTerritorySlugs(movie).forEach(slug=>{if(!groups.has(slug))groups.set(slug,[]);groups.get(slug).push(movie)}));
  const placements=new Map();
  groups.forEach((group,slug)=>{
    const region=BATTLEWORLD_REGIONS.find(item=>item.slug===slug);if(!region)return;
    const points=generateTerritoryMoviePoints(region,group.length),densityScale=Math.max(.65,Math.min(1,Math.sqrt(20/group.length)));
    group.forEach((movie,index)=>{
      const key=String(movie.id??movie.command??movie.title)+"::"+slug;
      let saved=movie.globe_position;if(typeof saved==="string"){try{saved=JSON.parse(saved)}catch{saved=null}}
      const primarySlug=movie.planet_slug||movie.planetSlug||"";
      if(slug===primarySlug&&saved&&Number.isFinite(Number(saved.x))&&Number.isFinite(Number(saved.y))&&Number.isFinite(Number(saved.z))){
        const stored=new THREE.Vector3(Number(saved.x),Number(saved.y),Number(saved.z));
        if(stored.lengthSq()>.0001){placements.set(key,{normal:stored.normalize(),scale:densityScale});return}
      }
      const point=points[index]||region.center;placements.set(key,{normal:battleworldPointToNormal(point.x,point.y),scale:densityScale});
    });
  });
  return placements;
}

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
  const heightCanvas=document.createElement("canvas");heightCanvas.width=512;heightCanvas.height=256;
  const hctx=heightCanvas.getContext("2d");const heightImage=hctx.createImageData(512,256);
  let state=seed>>>0;const rand=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296};
  const hex=c=>{const n=parseInt(String(c).replace("#",""),16);return [(n>>16)&255,(n>>8)&255,n&255]};
  const a=hex(base),b=hex(accent);
  const hash=(x,y)=>{let n=(Math.imul(x,374761393)+Math.imul(y,668265667)+Math.imul(seed,1442695041))|0;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295};
  const smooth=t=>t*t*(3-2*t);
  const noise=(x,y)=>{const ix=Math.floor(x),iy=Math.floor(y),fx=smooth(x-ix),fy=smooth(y-iy),p=hash(ix,iy),q=hash(ix+1,iy),r=hash(ix,iy+1),u=hash(ix+1,iy+1);return (p+(q-p)*fx)*(1-fy)+(r+(u-r)*fx)*fy};
  const gas=seed===21||seed===22||seed===23;
  for(let y=0;y<256;y++)for(let x=0;x<512;x++){
    const v=y/256,lat=Math.abs(v-.5)*2;
    const broad=noise(x/54,y/30),mid=noise(x/18,y/11),fine=noise(x/5.2,y/3.8),micro=noise(x/1.8,y/1.5);
    const n=broad*.43+mid*.29+fine*.18+micro*.10;
    const band=gas?(Math.sin(v*92+noise(x/74,y/24)*5.2+fine*.8)*.5+.5):n;
    let t=gas?THREE.MathUtils.clamp(.22+band*.62+(n-.5)*.24,0,1):THREE.MathUtils.clamp((n-.37)*2.05,0,1);
    if(seed===19){const continents=noise(x/39,y/23)+noise(x/12,y/8)*.12;t=continents>.54?.78+fine*.2:.08+mid*.22;}
    if(seed===20){t=THREE.MathUtils.clamp(.15+broad*.48+mid*.25+Math.sin(v*34)*.06,0,1);}
    const polar=THREE.MathUtils.smoothstep(lat,.78,.99);
    if(seed===19||seed===20)t=THREE.MathUtils.lerp(t,.88,polar*.82);
    const variation=(micro-.5)*13+(fine-.5)*9;
    const shade=1-lat*.16;
    const k=(y*512+x)*4;
    image.data[k]=Math.round(THREE.MathUtils.clamp((a[0]*(1-t)+b[0]*t+variation)*shade,0,255));
    image.data[k+1]=Math.round(THREE.MathUtils.clamp((a[1]*(1-t)+b[1]*t+variation*.82)*shade,0,255));
    image.data[k+2]=Math.round(THREE.MathUtils.clamp((a[2]*(1-t)+b[2]*t+variation*.65)*shade,0,255));
    image.data[k+3]=255;
    const relief=gas?band*.72+n*.28:THREE.MathUtils.clamp(n*.82+fine*.18,0,1);
    const h=Math.round(THREE.MathUtils.clamp(relief*210+22,0,255));
    const hk=(y*512+x)*4;heightImage.data[hk]=h;heightImage.data[hk+1]=h;heightImage.data[hk+2]=h;heightImage.data[hk+3]=255;
  }
  lctx.putImageData(image,0,0);hctx.putImageData(heightImage,0,0);
  ctx.imageSmoothingEnabled=true;ctx.drawImage(low,0,0,1024,512);
  if(!gas){
    for(let i=0;i<190;i++){
      const x=rand()*1024,y=rand()*512,r=rand()*8+1.2;
      const g=ctx.createRadialGradient(x-r*.2,y-r*.2,Math.max(.2,r*.08),x,y,r);
      g.addColorStop(0,"rgba(255,255,255,.12)");g.addColorStop(.52,"rgba(12,16,22,.035)");g.addColorStop(1,"rgba(0,0,0,.18)");
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
      const hg=hctx.createRadialGradient(x/2-r*.1,y/2-r*.1,.2,x/2,y/2,r/2);
      hg.addColorStop(0,"rgba(0,0,0,.16)");hg.addColorStop(.65,"rgba(0,0,0,.03)");hg.addColorStop(1,"rgba(255,255,255,.18)");
      hctx.fillStyle=hg;hctx.beginPath();hctx.arc(x/2,y/2,r/2,0,Math.PI*2);hctx.fill();
    }
  }else{
    ctx.globalAlpha=.14;
    for(let i=0;i<110;i++){const y=rand()*512;ctx.fillStyle=rand()>.5?"#fff":"#251d25";ctx.fillRect(0,y,1024,rand()*2.4+0.5)}
    ctx.globalAlpha=1;
  }
  const shade=ctx.createLinearGradient(0,0,0,512);shade.addColorStop(0,"rgba(255,255,255,.08)");shade.addColorStop(.48,"rgba(0,0,0,0)");shade.addColorStop(1,"rgba(0,0,0,.30)");ctx.fillStyle=shade;ctx.fillRect(0,0,1024,512);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
  const bumpMap=new THREE.CanvasTexture(heightCanvas);bumpMap.anisotropy=4;
  return {map:texture,bumpMap};
}
function makeCloudTexture(seed){
  const canvas=document.createElement("canvas");canvas.width=512;canvas.height=256;
  const ctx=canvas.getContext("2d"),image=ctx.createImageData(512,256);
  const hash=(x,y)=>{let n=(Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(seed,1442695041))|0;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295};
  const smooth=t=>t*t*(3-2*t);
  const noise=(x,y)=>{const ix=Math.floor(x),iy=Math.floor(y),fx=smooth(x-ix),fy=smooth(y-iy),p=hash(ix,iy),q=hash(ix+1,iy),r=hash(ix,iy+1),u=hash(ix+1,iy+1);return (p+(q-p)*fx)*(1-fy)+(r+(u-r)*fx)*fy};
  for(let y=0;y<256;y++)for(let x=0;x<512;x++){
    const n=noise(x/38,y/19)*.58+noise(x/12,y/6)*.3+noise(x/3.5,y/2.4)*.12;
    const alpha=THREE.MathUtils.smoothstep(n,.53,.76)*190;
    const k=(y*512+x)*4;image.data[k]=238;image.data[k+1]=244;image.data[k+2]=250;image.data[k+3]=alpha;
  }
  ctx.putImageData(image,0,0);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;return texture;
}


function makePlanetPhysicalMaterial(surfaceMaps,color,radius,seed){
  const gas=seed===21||seed===22||seed===23;
  const material=new THREE.MeshPhysicalMaterial({
    map:surfaceMaps.map,bumpMap:surfaceMaps.bumpMap,bumpScale:radius*.024,
    color,roughness:gas?.72:.84,metalness:0,clearcoat:.055,clearcoatRoughness:.82,
    specularIntensity:.28,specularColor:new THREE.Color(0xa8c6e8)
  });
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace(
      "#include <common>",
      "#include <common>\nvarying vec3 vPlanetLocalPosition;"
    );
    shader.vertexShader=shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvPlanetLocalPosition=normalize(position);"
    );
    shader.fragmentShader=shader.fragmentShader.replace(
      "#include <common>",
      "#include <common>\nvarying vec3 vPlanetLocalPosition;\nfloat planetHash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}\nfloat planetNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);float n000=planetHash(i);float n100=planetHash(i+vec3(1.0,0.0,0.0));float n010=planetHash(i+vec3(0.0,1.0,0.0));float n110=planetHash(i+vec3(1.0,1.0,0.0));float n001=planetHash(i+vec3(0.0,0.0,1.0));float n101=planetHash(i+vec3(1.0,0.0,1.0));float n011=planetHash(i+vec3(0.0,1.0,1.0));float n111=planetHash(i+vec3(1.0,1.0,1.0));float nx00=mix(n000,n100,f.x);float nx10=mix(n010,n110,f.x);float nx01=mix(n001,n101,f.x);float nx11=mix(n011,n111,f.x);return mix(mix(nx00,nx10,f.y),mix(nx01,nx11,f.y),f.z);}"
    );
    shader.fragmentShader=shader.fragmentShader.replace(
      "#include <color_fragment>",
      "#include <color_fragment>\nfloat planetMacro=planetNoise(vPlanetLocalPosition*34.0);float planetFine=planetNoise(vPlanetLocalPosition*142.0);diffuseColor.rgb*=0.968+planetMacro*0.045+planetFine*0.025;"
    );
    shader.fragmentShader=shader.fragmentShader.replace(
      "#include <roughnessmap_fragment>",
      "#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+(planetFine-.5)*.075,.58,1.0);"
    );
  };
  material.customProgramCacheKey=()=> "movie-battleworld-planet-surface-v1-"+seed;
  return material;
}

function makeBattleworldTexture(level="countries"){
  const canvas=document.createElement("canvas");canvas.width=BATTLEWORLD_MAP_SIZE.width;canvas.height=BATTLEWORLD_MAP_SIZE.height;
  const ctx=canvas.getContext("2d"),ocean=ctx.createLinearGradient(0,0,canvas.width,canvas.height);
  ocean.addColorStop(0,"#102b43");ocean.addColorStop(.5,"#091b31");ocean.addColorStop(1,"#14283d");ctx.fillStyle=ocean;ctx.fillRect(0,0,canvas.width,canvas.height);
  let seed=73021;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
  for(let i=0;i<1400;i++){const x=rand()*canvas.width,y=rand()*canvas.height,r=rand()*1.7+.35;ctx.fillStyle="rgba(190,220,255,"+(rand()*.18)+")";ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()}
  BATTLEWORLD_CONTINENT_REGIONS.forEach(region=>{
    drawSmoothPolygon(ctx,region.points);ctx.save();ctx.shadowColor=region.edge;ctx.shadowBlur=level==="continents"?24:10;
    ctx.fillStyle=region.color;ctx.globalAlpha=level==="continents"?.96:.42;ctx.fill();ctx.globalAlpha=1;
    ctx.lineWidth=level==="continents"?7:3;ctx.strokeStyle=region.edge;ctx.stroke();
    if(level==="continents"){ctx.textAlign="center";ctx.textBaseline="middle";const label=String(region.name||"").toUpperCase(),size=label.length>12?25:label.length>8?30:36;ctx.font="900 "+size+"px Arial";ctx.fillStyle="#f4f7ff";ctx.shadowBlur=8;ctx.fillText(label,region.center[0],region.center[1])}
    ctx.restore();
  });
  if(level!=="continents")BATTLEWORLD_REGIONS.forEach(region=>{
    drawSmoothPolygon(ctx,region.points);ctx.save();ctx.fillStyle=region.color;ctx.globalAlpha=level==="countries"?.62:.2;ctx.fill();
    ctx.globalAlpha=1;ctx.strokeStyle=region.edge;ctx.lineWidth=level==="countries"?5:2.5;ctx.stroke();
    if(level==="countries"){ctx.textAlign="center";ctx.textBaseline="middle";const label=String(region.name||"").toUpperCase(),size=label.length>14?17:label.length>9?20:24;ctx.font="800 "+size+"px Arial";ctx.fillStyle="#f6f8ff";ctx.shadowColor="#07101d";ctx.shadowBlur=5;ctx.fillText(label,region.center[0],region.center[1])}
    ctx.restore();
  });
  const shade=ctx.createLinearGradient(0,0,0,canvas.height);shade.addColorStop(0,"rgba(255,255,255,.12)");shade.addColorStop(.48,"rgba(0,0,0,0)");shade.addColorStop(1,"rgba(0,0,0,.28)");ctx.fillStyle=shade;ctx.fillRect(0,0,canvas.width,canvas.height);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;return texture;
}
function updateBattleworldLod(radius){
  if(!globe?.userData?.surface)return;
  const level=radius>60?"continents":radius>34?"countries":"detail";
  if(level!==battleworldLodLevel){battleworldLodLevel=level;const texture=globe.userData.lodTextures[level];if(texture){globe.userData.surface.material.map=texture;globe.userData.surface.material.needsUpdate=true}}
  const movieOpacity=THREE.MathUtils.clamp((60-radius)/26,0,1);
  movieMeshes.forEach(mesh=>{mesh.visible=movieOpacity>.015;mesh.material.opacity=movieOpacity});
}
function addAtmosphere(parent,radius,color,opacity=.22){
  const material=new THREE.ShaderMaterial({
    uniforms:{uAtmosphereColor:{value:new THREE.Color(color)},uAtmosphereOpacity:{value:opacity}},
    vertexShader:"varying vec3 vAtmosphereNormal; varying vec3 vAtmosphereView; void main(){vec4 mvPosition=modelViewMatrix*vec4(position,1.0);vAtmosphereNormal=normalize(normalMatrix*normal);vAtmosphereView=-mvPosition.xyz;gl_Position=projectionMatrix*mvPosition;}",
    fragmentShader:"uniform vec3 uAtmosphereColor; uniform float uAtmosphereOpacity; varying vec3 vAtmosphereNormal; varying vec3 vAtmosphereView; void main(){float facing=abs(dot(normalize(vAtmosphereNormal),normalize(vAtmosphereView)));float rim=pow(1.0-clamp(facing,0.0,1.0),2.45);float alpha=clamp(rim*uAtmosphereOpacity*1.65,0.0,.72);gl_FragColor=vec4(uAtmosphereColor,alpha);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>}",
    transparent:true,side:THREE.BackSide,blending:THREE.AdditiveBlending,depthWrite:false,depthTest:true
  });
  const glow=new THREE.Mesh(new THREE.SphereGeometry(radius*1.045,64,48),material);
  parent.add(glow);
  return glow;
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


function addDistantSystems(){
  const group=new THREE.Group();
  const specs=[[420,150,-280,2.2,0xffd18b],[-560,210,-390,1.6,0x9bcaff],[180,-430,-620,2.8,0xffa7a0],[5200,2100,-6800,18,0xffd89b],[-7600,3400,-9200,22,0x9bcaff],[9200,-2800,-11500,16,0xffa7bd],[42000,18000,-56000,95,0xffd18b],[-68000,26000,-82000,125,0x9bcaff],[108000,-42000,-126000,190,0xffa7bd]];
  specs.forEach(([x,y,z,size,color],i)=>{
    const system=new THREE.Group();system.position.set(x,y,z);
    system.add(new THREE.Mesh(new THREE.SphereGeometry(size*.62,18,14),new THREE.MeshBasicMaterial({color})));
    const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:makeGlowTexture("rgba(255,245,220,.9)","rgba(255,150,80,0)"),color,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));glow.scale.set(size*12,size*12,1);system.add(glow);
    const orbit=new THREE.Mesh(new THREE.TorusGeometry(size*3.2,size*.025,6,48),new THREE.MeshBasicMaterial({color:0x9ebbd9,transparent:true,opacity:.38}));orbit.rotation.x=Math.PI*.5;system.add(orbit);
    const planet=new THREE.Mesh(new THREE.SphereGeometry(size*.22,14,10),new THREE.MeshStandardMaterial({color:i%2?0x4f83b7:0x9b735d,roughness:1}));planet.position.set(size*3.2,size*.16,0);system.add(planet);group.add(system);
  });
  scene.add(group);return group;
}


function makeGalaxyTexture(seed,arms){
  const canvas=document.createElement("canvas");canvas.width=512;canvas.height=256;
  const ctx=canvas.getContext("2d"),image=ctx.createImageData(512,256);
  let state=seed>>>0;const rand=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296};
  const armField=(x,y)=>{
    const radius=Math.sqrt(x*x+y*y),angle=Math.atan2(y,x);
    if(radius<.015||radius>1)return 0;
    const twist=angle-Math.log(radius+.035)*2.25;
    const nearest=Math.abs(Math.sin(twist*arms*.5));
    return Math.min(1,Math.exp(-radius*radius*15)*.75+Math.exp(-nearest*nearest*34)*Math.exp(-radius*1.5)*.9);
  };
  for(let y=0;y<256;y++)for(let x=0;x<512;x++){
    const nx=(x/512-.5)*2,ny=(y/256-.5)*2.15,radius=Math.sqrt(nx*nx+ny*ny*1.9);
    const edge=1-THREE.MathUtils.smoothstep(radius,.72,1.08);
    const dust=armField(nx,ny),mottling=.72+rand()*.28;
    const alpha=Math.round(THREE.MathUtils.clamp((dust*.66+Math.exp(-radius*radius*5)*.22)*mottling*edge*220,0,220));
    const k=(y*512+x)*4;image.data[k]=255;image.data[k+1]=255;image.data[k+2]=255;image.data[k+3]=alpha;
  }
  ctx.putImageData(image,0,0);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;return texture;
}

function addOuterUniverse(){
  const universe=new THREE.Group();
  const galaxyLods=[];
  const galaxySpecs=[
    [-78000,72000,185000,0x9b79ff,15000,3],[78000,62000,172000,0x5daeff,18000,4],
    [-72000,-82000,205000,0xff8fc8,12500,3],[72000,-92000,198000,0x67e3d4,16500,4],
    [-42000,128000,220000,0xffc18c,13000,2],[52000,-132000,215000,0x9bafff,19000,4],
    [-84000,12000,245000,0x75aaff,17000,3],[84000,-18000,238000,0xe79cff,14500,3],
    [-68000,30000,118000,0x6bd7ee,11500,4],[68000,42000,112000,0xffb36f,13500,3],
    [-26000,-52000,275000,0xc58aff,18500,4],[30000,76000,286000,0x8ed7ff,15500,3],
    [-78000,-108000,300000,0xffa5a5,14500,3],[78000,108000,310000,0x9be6bb,17000,4]
  ];
  galaxySpecs.forEach(([cx,cy,cz,color,radius,arms],index)=>{
    const positions=[],colors=[],tint=new THREE.Color(color),count=620+(index%3)*140;
    for(let i=0;i<count;i++){
      const arm=i%arms,progress=Math.pow(Math.random(),.78);
      const angle=progress*Math.PI*5+arm*Math.PI*2/arms+(Math.random()-.5)*.42;
      const r=progress*radius,spread=(Math.random()-.5)*radius*.12;
      positions.push(cx+Math.cos(angle)*r+Math.cos(angle+Math.PI/2)*spread,
        cy+Math.sin(angle)*r*.48+Math.sin(angle+Math.PI/2)*spread*.5,
        cz+(Math.random()-.5)*radius*.09);
      const c=tint.clone().multiplyScalar(.45+Math.random()*.75);colors.push(c.r,c.g,c.b);
    }
    const galaxyDisc=new THREE.Sprite(new THREE.SpriteMaterial({map:makeGalaxyTexture(9001+index*37,arms),color,transparent:true,opacity:.48,blending:THREE.AdditiveBlending,depthWrite:false}));
    galaxyDisc.position.set(cx,cy,cz);galaxyDisc.scale.set(radius*2.9,radius*1.42,1);universe.add(galaxyDisc);
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
    const starDetail=new THREE.Points(geometry,new THREE.PointsMaterial({size:480,vertexColors:true,transparent:true,opacity:.76,depthWrite:false,sizeAttenuation:true}));
    universe.add(starDetail);
    const nebula=new THREE.Sprite(new THREE.SpriteMaterial({map:makeGlowTexture("rgba(255,255,255,.8)","rgba(255,255,255,0)"),color,transparent:true,opacity:.16,blending:THREE.AdditiveBlending,depthWrite:false}));
    nebula.position.set(cx,cy,cz);nebula.scale.set(radius*3.8,radius*2.4,1);universe.add(nebula);
    const core=new THREE.Sprite(new THREE.SpriteMaterial({map:makeGlowTexture("rgba(255,255,255,.9)","rgba(255,255,255,0)"),color,transparent:true,opacity:.34,blending:THREE.AdditiveBlending,depthWrite:false}));
    core.position.set(cx,cy,cz);core.scale.set(radius*.72,radius*.72,1);universe.add(core);
    galaxyLods.push({center:new THREE.Vector3(cx,cy,cz),radius,galaxyDisc,starDetail,nebula,core});
  });
  function makeSingularity(x,color,glowColor,isWhite){
    const hole=new THREE.Group();hole.position.set(x,0,132000);
    hole.add(new THREE.Mesh(new THREE.SphereGeometry(isWhite?15500:14200,64,48),new THREE.MeshBasicMaterial({color:isWhite?0xf4f7ff:0x010106})));
    const disk=new THREE.Mesh(new THREE.TorusGeometry(isWhite?28500:27000,isWhite?3600:2900,18,144),new THREE.MeshBasicMaterial({color,transparent:true,opacity:isWhite?.9:.86,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,depthWrite:false}));
    disk.rotation.x=Math.PI*.37;hole.add(disk);
    const inner=new THREE.Mesh(new THREE.TorusGeometry(19500,900,12,128),new THREE.MeshBasicMaterial({color:glowColor,transparent:true,opacity:.82,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,depthWrite:false}));
    inner.rotation.x=Math.PI*.37;hole.add(inner);
    const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:makeGlowTexture(isWhite?"rgba(255,255,255,.98)":"rgba(120,145,255,.8)","rgba(255,255,255,0)"),color:glowColor,transparent:true,opacity:isWhite?.72:.62,blending:THREE.AdditiveBlending,depthWrite:false}));
    halo.scale.set(82000,82000,1);hole.add(halo);
    const outer=new THREE.Mesh(new THREE.TorusGeometry(39000,850,8,144),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.32,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,depthWrite:false}));
    outer.rotation.x=Math.PI*.37;hole.add(outer);universe.add(hole);
    return {group:hole,disk,inner,outer};
  }
  const blackHole=makeSingularity(-50000,0xffa45f,0x7c9dff,false);
  const whiteHole=makeSingularity(50000,0xe9f4ff,0x9edcff,true);
  scene.add(universe);return {universe,blackHole,whiteHole,galaxyLods};
}

function addCosmicBackdrop(){
  const system=new THREE.Group();system.position.set(-54,28,-76);system.scale.setScalar(2.8);scene.add(system);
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
    const surfaceMaps=makePlanetSurface(i+17,base,accent);
    const planet=new THREE.Mesh(new THREE.SphereGeometry(radius,96,64),makePlanetPhysicalMaterial(surfaceMaps,color,radius,i+17));
    planet.position.x=distance;orbit.add(planet);
    let clouds=null;
    if(i===2){clouds=new THREE.Mesh(new THREE.SphereGeometry(radius*1.009,48,36),new THREE.MeshStandardMaterial({map:makeCloudTexture(731),transparent:true,opacity:.72,roughness:1,metalness:0,depthWrite:false}));planet.add(clouds);}
    if(i===5){
      const ring=new THREE.Mesh(new THREE.RingGeometry(radius*1.35,radius*2.25,96),new THREE.MeshStandardMaterial({color:0xc9b88f,roughness:1,metalness:0,side:THREE.DoubleSide,transparent:true,opacity:.78}));
      ring.rotation.x=Math.PI/2.35;planet.add(ring);
    }
    if(atmosphere)addAtmosphere(planet,radius,atmosphere,.32);
    orbiters.push({orbit,planet,clouds,speed:.018/(.55+i*.35),phase:i*.82});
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
  const asteroids=new THREE.InstancedMesh(rockGeometry,rockMaterial,520);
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
  const distantSystems=addDistantSystems();
  const outerUniverse=addOuterUniverse();
  cosmicBackdrop={system,orbiters,belt,asteroids,meteorItems,blackHole,disk,innerDisk,ship,lowerNebula,deepSpace,distantSystems,outerUniverse};
}
function init3D(){
  scene=new THREE.Scene();scene.background=new THREE.Color("#101a35");
  camera=new THREE.PerspectiveCamera(innerWidth<700?60:42,innerWidth/innerHeight,.1,600000);camera.position.set(0,0,targetZoom);
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:"high-performance",logarithmicDepthBuffer:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;stage.appendChild(renderer.domElement);
  scene.add(new THREE.AmbientLight(0x9eb8df,1.4));
  const key=new THREE.DirectionalLight(0xd7e8ff,2.1);key.position.set(-5,7,9);scene.add(key);
  const rim=new THREE.PointLight(0x387bd2,26,30);rim.position.set(6,-3,-7);scene.add(rim);
  globe=new THREE.Group();globe.scale.setScalar(1.35);scene.add(globe);
  const lodTextures={continents:makeBattleworldTexture("continents"),countries:makeBattleworldTexture("countries"),detail:makeBattleworldTexture("detail")};
  const sphere=new THREE.Mesh(new THREE.SphereGeometry(9.8,96,64),new THREE.MeshStandardMaterial({map:lodTextures.countries,color:0xffffff,roughness:.86,metalness:.08}));
  globe.userData.lodTextures=lodTextures;globe.userData.surface=sphere;globe.add(sphere);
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

function normalizeSearch(value){
  const cyrillic={
    "а":"a","б":"b","в":"v","г":"g","д":"d","е":"e","ё":"yo","ж":"j","з":"z","и":"i","й":"y",
    "к":"k","қ":"q","л":"l","м":"m","н":"n","о":"o","ў":"o","п":"p","р":"r","с":"s","т":"t",
    "у":"u","ф":"f","х":"x","ҳ":"h","ц":"ts","ч":"ch","ш":"sh","щ":"shch","ы":"y","ъ":"","ь":"",
    "э":"e","ю":"yu","я":"ya","ғ":"g","і":"i"
  };
  let text=String(value||"").toLowerCase().replace(/[а-яёқғҳўіъь]/g,ch=>cyrillic[ch]??ch);
  text=text.normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  text=text.replace(/[’‘`´ʻʼ']/g,"").replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");
  text=text.split(" ").filter(word=>!["film","kino","movie","serial","seriali","multfilm","qahramon","nomi","uzbek","tilida","tarjima"].includes(word)).join(" ");
  return SEARCH_SYNONYMS[text]||text;
}
function editDistance(a,b){
  if(a===b)return 0;if(!a)return b.length;if(!b)return a.length;
  if(a.length===b.length){let first=-1,second=-1;for(let i=0;i<a.length;i++)if(a[i]!==b[i]){if(first<0)first=i;else if(second<0)second=i;else{first=-2;break;}}if(first>=0&&second===first+1&&a[first]===b[second]&&a[second]===b[first])return 1;}
  if(Math.abs(a.length-b.length)>3)return Math.max(a.length,b.length);
  let prev=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){
    const row=[i];
    for(let j=1;j<=b.length;j++)row[j]=Math.min(row[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));
    prev=row;
  }
  return prev[b.length];
}
function movieSearchTerms(movie){
  // Future-proof indexing: every newly added movie gets search variants from its own metadata.
  const rawFields=[
    movie.title,movie.original_title,movie.title_en,movie.title_uz,movie.title_ru,
    movie.command,movie.search_aliases,movie.aliases
  ];
  const rawValues=rawFields.flatMap(value=>Array.isArray(value)?value:(typeof value==="string"?[value]:[]));
  const titleText=String(movie.title||"");
  // Titles often contain both local and original names in parentheses or after a slash.
  const titleParts=titleText.split(/[\/|()[\]]+/).map(part=>part.trim()).filter(Boolean);
  const generated=[];
  for(const raw of [...rawValues,...titleParts]){
    const normalized=normalizeSearch(raw);
    if(!normalized)continue;
    generated.push(normalized);
    generated.push(normalized.replace(/\s+/g,""));
    generated.push(normalized.replace(/\s+/g,"-"));
    generated.push(normalized.replace(/\s+/g,""));
  }
  // Add curated franchise aliases when a title clearly belongs to that alias family.
  const normalizedTitle=normalizeSearch(titleText);
  const curated=Object.entries(SEARCH_ALIASES)
    .filter(([key,values])=>{
      const candidates=[key,...values].map(normalizeSearch).filter(Boolean);
      return candidates.some(candidate=>normalizedTitle===candidate||normalizedTitle.startsWith(candidate+" ")||normalizedTitle.endsWith(" "+candidate));
    })
    .flatMap(([key,values])=>[key,...values]);
  return [...new Set([...generated,...curated.map(normalizeSearch),normalizeSearch(movie.planet_name||"")].filter(Boolean))];
}
function searchTermScore(term,query){
  if(term===query)return 0;
  const compactTerm=term.replace(/\s+/g,""),compactQuery=query.replace(/\s+/g,"");
  if(compactTerm===compactQuery)return .015;
  if(compactQuery.length>=5&&compactTerm.startsWith(compactQuery))return .08+(compactTerm.length-compactQuery.length)/Math.max(compactTerm.length,1)*.08;
  const queryWords=query.split(" "),termWords=term.split(" ");
  const scores=queryWords.map(q=>{
    let best=1;
    for(const word of termWords){
      if(word===q){best=0;break;}
      if(q.length>=3&&word.startsWith(q)){best=Math.min(best,.12+(word.length-q.length)/Math.max(word.length,1)*.18);continue;}
      const distance=editDistance(q,word);
      const ratio=distance/Math.max(q.length,word.length,1);
      if(distance<=(Math.max(q.length,word.length)>=5?2:1))best=Math.min(best,ratio);
    }
    return best;
  });
  return scores.reduce((sum,score)=>sum+score,0)/Math.max(scores.length,1);
}
function rankSearchResults(items,query){
  if(!query)return items;
  if(query.length<2)return items.filter(movie=>movieSearchTerms(movie).includes(query));
  return items.map((movie,index)=>{
    const title=normalizeSearch(movie.title||"");
    const exactTitle=title===query;
    const score=Math.min(...movieSearchTerms(movie).map(term=>searchTermScore(term,query)));
    return {movie,score,exactTitle,index};
  }).filter(item=>item.score<=.34)
    .sort((a,b)=>Number(b.exactTitle)-Number(a.exactTitle)||a.score-b.score||(a.movie.title||"").length-(b.movie.title||"").length||a.index-b.index)
    .slice(0,12).map(item=>item.movie);
}
function updateSearchHint(query,visible,candidates){
  let hint=document.querySelector("#searchHint");if(!hint)return;
  if(!query){hint.textContent="";hint.hidden=true;return;}
  if(visible.length){
    const suggested=visible[0],exactTitle=normalizeSearch(suggested.title||"")===query;
    if(!exactTitle){hint.textContent="Siz “"+suggested.title+"”ni nazarda tutdingizmi?";hint.onclick=()=>{searchInput.value=suggested.title;addMovieTiles()};hint.style.cursor="pointer";}
    else{hint.textContent=visible.length===1?"1 ta mos natija":visible.length+" ta mos natija";hint.onclick=null;hint.style.cursor="default";}
    hint.hidden=false;return;
  }
  hint.textContent=candidates.length?"Mos kino topilmadi. Boshqacha yozib ko‘ring.":"Bu davlatda hozircha kino yo‘q.";
  hint.onclick=null;hint.style.cursor="default";hint.hidden=false;
}

function addMovieTiles(){
  movieMeshes.forEach(m=>{globe.remove(m);m.material.map?.dispose();m.material.dispose();m.geometry.dispose()});movieMeshes.length=0;
  const placements=buildMovieTerritoryPlacements(movies);
  const candidates=movies.filter(m=>activeCategory==="Barchasi"||getMovieTerritorySlugs(m).includes(activeCategory));
  const query=normalizeSearch(searchInput.value);
  const visible=rankSearchResults(candidates,query);
  updateSearchHint(query,visible,candidates);
  visible.forEach((movie,i)=>{
    const key=String(movie.id??movie.command??movie.title);
    const slugs=getMovieTerritorySlugs(movie),countrySlugs=slugs.length?slugs:[null];
    countrySlugs.forEach(slug=>{
    const placement=placements.get(slug?key+"::"+slug:key);
    let normal=placement?.normal;
    const tileScale=placement?.scale||1;
    if(!normal){
      const originalIndex=Math.max(0,movies.indexOf(movie));
      const y=1-2*(originalIndex+.5)/Math.max(movies.length,1),radius=Math.sqrt(1-y*y),theta=originalIndex*Math.PI*(3-Math.sqrt(5));
      normal=new THREE.Vector3(Math.cos(theta)*radius,y,Math.sin(theta)*radius);
    }
    const position=normal.clone().multiplyScalar(9.88);
    const material=new THREE.MeshBasicMaterial({map:makePosterTexture(movie,i),side:THREE.DoubleSide,transparent:true});
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(.32*tileScale,.2016*tileScale),material);
    if(movie.poster_url){
      const loader=new THREE.TextureLoader();loader.setCrossOrigin("anonymous");
      loader.load(movie.poster_url,texture=>{
        texture.colorSpace=THREE.SRGBColorSpace;
        const imageWidth=texture.image?.naturalWidth||texture.image?.width||1;
        const imageHeight=texture.image?.naturalHeight||texture.image?.height||1;
        const aspect=imageWidth/imageHeight,maxSide=.32*tileScale;
        const tileWidth=aspect>=1?maxSide:maxSide*aspect,tileHeight=aspect>=1?maxSide/aspect:maxSide;
        mesh.geometry.dispose();mesh.geometry=new THREE.PlaneGeometry(tileWidth,tileHeight);
        const crop=movie.crop_settings||{},zoom=THREE.MathUtils.clamp(Number(crop.zoom)||1,1,3);
        texture.repeat.set(1/zoom,1/zoom);
        texture.offset.set((1-1/zoom)*(0.5+(Number(crop.x)||0)/200),(1-1/zoom)*(0.5+(Number(crop.y)||0)/200));
        material.map?.dispose();material.map=texture;material.needsUpdate=true;
      },undefined,err=>console.warn("Poster yuklanmadi:",movie.title,err));
    }
    mesh.position.copy(position);
    const posterUp=new THREE.Vector3(0,1,0);
    if(Math.abs(normal.dot(posterUp))>0.98)posterUp.set(0,0,1);
    const posterX=new THREE.Vector3().crossVectors(posterUp,normal).normalize();
    const posterY=new THREE.Vector3().crossVectors(normal,posterX).normalize();
    const posterBasis=new THREE.Matrix4().makeBasis(posterX,posterY,normal);
    mesh.quaternion.setFromRotationMatrix(posterBasis);
    mesh.userData.movie=movie;mesh.userData.normal=normal.clone();mesh.userData.countrySlug=slug;globe.add(mesh);movieMeshes.push(mesh);
    });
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
    if(pinchStart>0)targetZoom=THREE.MathUtils.clamp(pinchZoom*pinchStart/Math.max(distance,1),MIN_ZOOM,MAX_ZOOM);
    return;
  }
  const dx=e.clientX-previous.x,dy=e.clientY-previous.y;
  if(Math.abs(dx)+Math.abs(dy)>6)pointerMoved=true;
  if(!document.body.classList.contains("menu-open")&&!detailBackdrop.classList.contains("open")){
    const zoomRadius=Math.max(camera.position.length(),MIN_ZOOM);
    const zoomInProgress=THREE.MathUtils.clamp(
      (Math.log(DEFAULT_ZOOM)-Math.log(zoomRadius))/(Math.log(DEFAULT_ZOOM)-Math.log(MIN_ZOOM)),0,1
    );
    const sensitivityPercent=100-(90*zoomInProgress); // Yaqin zoomda minimum 10%.
    const dragSensitivity=.0052*(sensitivityPercent/100);
    cameraYaw-=dx*dragSensitivity;
    cameraPitch=THREE.MathUtils.clamp(cameraPitch+dy*dragSensitivity,-1.45,1.45);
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
function onWheel(e){e.preventDefault();targetZoom=THREE.MathUtils.clamp(targetZoom*Math.exp(e.deltaY*.0015),MIN_ZOOM,MAX_ZOOM)}
function pickMovie(e){
  const rect=renderer.domElement.getBoundingClientRect();pointerNdc.x=((e.clientX-rect.left)/rect.width)*2-1;pointerNdc.y=-((e.clientY-rect.top)/rect.height)*2+1;
  raycaster.setFromCamera(pointerNdc,camera);const hits=raycaster.intersectObjects(movieMeshes,false);
  if(hits.length){const mesh=hits[0].object;const worldNormal=mesh.userData.normal.clone().applyQuaternion(globe.quaternion);if(worldNormal.dot(camera.position.clone().normalize())>-.15)openMovie(mesh.userData.movie)}
}
function updateCosmicLod(cameraPosition){
  if(!cosmicBackdrop)return;
  const localSystemPosition=cosmicBackdrop.system.getWorldPosition(new THREE.Vector3());
  const localDistance=cameraPosition.distanceTo(localSystemPosition);
  const localSystemVisible=localDistance<260;
  cosmicBackdrop.system.visible=localSystemVisible;
  cosmicBackdrop.ship.visible=localDistance<220;
  cosmicBackdrop.lowerNebula.visible=localDistance<260;
  cosmicBackdrop.deepSpace.visible=localDistance<1800;
  cosmicBackdrop.distantSystems.visible=localDistance>900;
  cosmicBackdrop.outerUniverse.galaxyLods.forEach(item=>{
    const distance=cameraPosition.distanceTo(item.center);
    const showFineDetail=distance<item.radius*8;
    item.galaxyDisc.visible=!showFineDetail;
    item.starDetail.visible=showFineDetail;
    item.nebula.visible=showFineDetail;
    item.core.visible=showFineDetail;
  });
}

function animate(){
  if(document.hidden||!renderer){animationFrameId=0;return;}
  animationFrameId=requestAnimationFrame(animate);
  const currentRadius=Math.max(camera.position.length(),MIN_ZOOM);
  const orbitRadius=Math.exp(Math.log(currentRadius)+(Math.log(targetZoom)-Math.log(currentRadius))*.09);
  const cosPitch=Math.cos(cameraPitch);
  camera.position.set(
    orbitRadius*Math.sin(cameraYaw)*cosPitch,
    orbitRadius*Math.sin(cameraPitch),
    orbitRadius*Math.cos(cameraYaw)*cosPitch
  );
  camera.lookAt(0,0,0);
  updateZoomControl();
  updateBattleworldLod(camera.position.length());
  updateCosmicLod(camera.position);
  globe.rotation.y+=.00022;
  starField.rotation.y+=.000018;
  starField.children.forEach(layer=>{const t=cosmicClock.getElapsedTime()*layer.userData.twinkleSpeed+layer.userData.twinklePhase;layer.material.opacity=layer.userData.baseOpacity*(.82+.18*Math.sin(t));});
  if(moonOrbit&&cosmicClock){const t=cosmicClock.getElapsedTime();moonOrbit.rotation.y=t*.055;moonOrbit.rotation.x=.38+Math.sin(t*.12)*.035;}
  if(cosmicBackdrop&&cosmicClock){const t=cosmicClock.getElapsedTime();cosmicBackdrop.orbiters.forEach((item,i)=>{item.orbit.rotation.y=t*item.speed+item.phase;item.planet.rotation.y=t*(.08+i*.006);if(item.clouds)item.clouds.rotation.y=-t*(.105+i*.006)});cosmicBackdrop.belt.rotation.y=t*.012;cosmicBackdrop.asteroids.rotation.y=t*.012;cosmicBackdrop.disk.rotation.z=t*.11;cosmicBackdrop.innerDisk.rotation.z=-t*.16;cosmicBackdrop.outerUniverse.blackHole.disk.rotation.z=t*.08;cosmicBackdrop.outerUniverse.blackHole.inner.rotation.z=-t*.12;cosmicBackdrop.outerUniverse.whiteHole.disk.rotation.z=-t*.07;cosmicBackdrop.outerUniverse.whiteHole.inner.rotation.z=t*.1;cosmicBackdrop.outerUniverse.whiteHole.outer.rotation.z=-t*.035;cosmicBackdrop.ship.position.y=21+Math.sin(t*.22)*.45;cosmicBackdrop.ship.rotation.y=.35+Math.sin(t*.12)*.025;cosmicBackdrop.lowerNebula.rotation.y=Math.sin(t*.025)*.025;cosmicBackdrop.meteorItems.forEach((m,i)=>{const q=(t*m.speed+m.phase)%1;m.group.position.set(20-q*44,12-q*24,-42-q*5);m.group.rotation.z=-.48;m.group.visible=q<.82;});}
  renderer.render(scene,camera);
}
function openMovie(movie){
  selectedMesh=movie;
  favoriteButton.textContent=favorites.some(x=>x.id===movie.id)?"♥ Sevimlilardan olib tashlash":"♡ Sevimlilarga qo‘shish";
  favoriteButton.disabled=!hasUserAuth();
  detailTitle.textContent=movie.title;
  detailCategory.textContent=movie.category||"KINO";
  const posterUrl=String(movie.poster_url||"").trim();
  detailPoster.hidden=!posterUrl;
  if(posterUrl){detailPoster.src=posterUrl;detailPoster.alt=movie.title+" poster";}
  else{detailPoster.removeAttribute("src");detailPoster.alt="";}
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
  "Superman: Poʻlat odam": "https://t.me/c/5944608281/583/1246",
  "Superman: kelajak odami": "https://t.me/c/5944608281/583/1247",
  "Mentalist": "https://t.me/c/5944608281/1084/1086",
  "Flash seriali": "https://t.me/c/5944608281/897/899",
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
  const initData=window.Telegram?.WebApp?.initData||"";
  if(!hasUserAuth()){beginTelegramLogin();return}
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
  if(selectedMesh.command==="/spiderman"){
    const choices=[
      ["Tobey Maguire — Spider-Man 1","https://t.me/c/5944608281/290/313"],
      ["Tobey Maguire — Spider-Man 2","https://t.me/c/5944608281/290/314"],
      ["Tobey Maguire — Spider-Man 3","https://t.me/c/5944608281/290/315"],
      ["The Amazing Spider-Man 1","https://t.me/c/5944608281/290/316"],
      ["The Amazing Spider-Man 2","https://t.me/c/5944608281/290/317"],
      ["Madam Web","https://t.me/c/5944608281/290/318"],
      ["Spider-Man Noir — Season 1","https://t.me/c/5944608281/290/319"],
      ["Spider-Man: Homecoming","https://t.me/c/5944608281/290/327"],
      ["Spider-Man: Far From Home","https://t.me/c/5944608281/290/328"],
      ["Spider-Man: No Way Home","https://t.me/c/5944608281/290/329"],
      ["Into the Spider-Verse","https://t.me/c/5944608281/290/330"],
      ["Across the Spider-Verse","https://t.me/c/5944608281/290/331"],
      ["Spider-Man: Brand New Day","https://t.me/c/5944608281/290/332"]
    ];
    const menu=choices.map((item,i)=>(i+1)+" — "+item[0]).join("\n");
    const answer=window.prompt("Qaysi Spider-Man filmi/seriali?\n\n"+menu,"1");
    if(answer===null)return;
    const index=Number(answer)-1;
    if(!Number.isInteger(index)||index<0||index>=choices.length){
      alert("1 dan 13 gacha raqam kiriting.");
      return;
    }
    const target=choices[index][1];
    const tg=window.Telegram?.WebApp;
    if(tg?.openTelegramLink)tg.openTelegramLink(target);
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
  if(!initData && webSessionToken){alert("Bu kino uchun hali guruh havolasi ulanmagan. Hozircha uni Telegram Mini App ichida tomosha qiling.");return;}
  watchButton.textContent="YUBORILMOQDA…";
  watchButton.classList.add("disabled");
  try{
    const response=await fetch("https://qasoskorlar-bot-api.akobir-orolov2010.workers.dev/watch",{
      method:"POST",
      headers:getUserAuthHeaders({"Content-Type":"application/json"}),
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
  if(!selectedMesh?.id||!hasUserAuth())return;
  const exists=favorites.some(x=>x.id===selectedMesh.id);
  try{
    const response=await fetch("https://kino-shari-admin-api.akobir-orolov2010.workers.dev/me/favorites"+(exists?"/"+selectedMesh.id:""),{
      method:exists?"DELETE":"POST",
      headers:getUserAuthHeaders({"Content-Type":"application/json"}),
      body:exists?undefined:JSON.stringify({movie_id:selectedMesh.id})
    });
    const data=await response.json();if(!response.ok)throw new Error(data.error||"Saqlashda xatolik");
    await loadProfile();
    favoriteButton.textContent=favorites.some(x=>x.id===selectedMesh.id)?"♥ Sevimlilardan olib tashlash":"♡ Sevimlilarga qo‘shish";
  }catch(error){alert(error.message)}
});
async function loadProfile(){
  if(!hasUserAuth()){profileName.textContent="Telegram bilan kiring";profileUsername.textContent="Brauzerda profil va sevimlilar uchun kirish talab qilinadi.";favoriteList.innerHTML="";if(logoutButton)logoutButton.hidden=true;return}
  try{
    const response=await fetch("https://kino-shari-admin-api.akobir-orolov2010.workers.dev/me",{headers:getUserAuthHeaders(),cache:"no-store"});
    const data=await response.json();if(response.status===401){const authError=new Error(data.error||"Telegram sessiyasi eskirgan.");authError.authExpired=true;throw authError}if(!response.ok)throw new Error(data.error||"Profil yuklanmadi");
    currentUser=data.user;favorites=data.favorites||[];
    profileName.textContent=[currentUser.first_name,currentUser.last_name].filter(Boolean).join(" ")||"Telegram foydalanuvchisi";
    profileUsername.textContent=currentUser.username?"@"+currentUser.username:"Telegram profili";
    profileAvatar.innerHTML="";
    if(currentUser.photo_url){const img=document.createElement("img");img.src=currentUser.photo_url;img.alt="";profileAvatar.appendChild(img)}else profileAvatar.textContent=(currentUser.first_name||"K").slice(0,1).toUpperCase();
    renderFavorites();
    if(logoutButton)logoutButton.hidden=!webSessionToken;
    syncLoginButton();
  }catch(error){if(webSessionToken&&error.authExpired){webSessionToken="";try{sessionStorage.removeItem(LOGIN_TOKEN_KEY)}catch{}syncLoginButton();}if(logoutButton)logoutButton.hidden=true;profileName.textContent="Profil yuklanmadi";profileUsername.textContent=error.message}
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
loginButton?.addEventListener("click", beginTelegramLogin);
logoutButton?.addEventListener("click", async () => {
  if (webSessionToken) {
    try {
      await fetch("https://kino-shari-admin-api.akobir-orolov2010.workers.dev/auth/telegram/logout", {
        method: "POST",
        headers: { Authorization: "Bearer " + webSessionToken }
      });
    } catch {}
  }
  webSessionToken = "";
  try { sessionStorage.removeItem(LOGIN_TOKEN_KEY); } catch {}
  favorites = [];
  currentUser = null;
  syncLoginButton();
  await loadProfile();
});
syncLoginButton();
if(webSessionToken)loadProfile();
const loginError = new URLSearchParams(window.location.search).get("telegram_login_error");
if (loginError && loginButton) {
  const messages = {
    not_configured: "Login hali sozlanmagan",
    denied: "Kirish bekor qilindi",
    invalid_response: "Login javobi noto‘g‘ri",
    expired: "Login muddati tugadi",
    login_failed: "Kirish amalga oshmadi"
  };
  loginButton.title = messages[loginError] || "Telegram orqali qayta urinib ko‘ring";
}

function closeMovie(){detailBackdrop.classList.remove("open")}
function renderCategories(){
  categoryList.innerHTML="";
  const states=battleworldCountries.filter(country=>country.is_active!==0&&country.planet_type!=="genre"&&country.continent_id!=null).sort((a,b)=>(Number(a.sort_order)||0)-(Number(b.sort_order)||0)||String(a.name).localeCompare(String(b.name)));
  const entries=[{slug:"Barchasi",name:"Barcha kinolar"},...states.map(country=>({slug:country.slug,name:country.name}))];
  entries.forEach(entry=>{const b=document.createElement("button");b.className="category"+(entry.slug===activeCategory?" active":"");b.textContent=entry.name;b.addEventListener("click",()=>{activeCategory=entry.slug;renderCategories();addMovieTiles();closeMenu()});categoryList.appendChild(b)});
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
window.addEventListener("resize",()=>{if(!renderer)return;camera.aspect=innerWidth/innerHeight;camera.fov=innerWidth<700?60:42;camera.updateProjectionMatrix();targetZoom=Math.max(targetZoom,MIN_ZOOM);renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.6))});
document.addEventListener("visibilitychange",()=>{
  if(document.hidden){if(animationFrameId)cancelAnimationFrame(animationFrameId);animationFrameId=0;return;}
  if(!animationFrameId&&renderer)animate();
});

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
    try{
      const base="https://kino-shari-admin-api.akobir-orolov2010.workers.dev";
      const [territoryResponse,continentResponse]=await Promise.all([fetch(base+"/planets",{cache:"no-store"}),fetch(base+"/continents",{cache:"no-store"})]);
      const [territoryData,continentData]=await Promise.all([territoryResponse.json(),continentResponse.json()]);
      battleworldCountries=territoryResponse.ok&&Array.isArray(territoryData.planets)?territoryData.planets:[];
      battleworldContinents=continentResponse.ok&&Array.isArray(continentData.continents)?continentData.continents:[];
      const territoryByMovie=new Map();
      battleworldCountries.forEach(country=>(Array.isArray(country.movie_ids)?country.movie_ids:[]).forEach(id=>{if(!territoryByMovie.has(String(id)))territoryByMovie.set(String(id),country)}));
      movies=movies.map(movie=>{
        const ids=Array.isArray(movie.country_ids)?movie.country_ids.map(Number):[];
        if(movie.planet_slug||movie.planetSlug||movie.territory_slug)return {...movie,country_ids:ids};
        const country=territoryByMovie.get(String(movie.id));
        return country?{...movie,country_ids:ids.length?ids:[Number(country.id)],planet_id:country.id,planet_slug:country.slug,planet_name:country.name}:{...movie,country_ids:ids};
      });
    }catch(territoryError){
      console.warn("Battleworld qit'alari va davlatlari yuklanmadi:",territoryError);
      battleworldContinents=["Disney","Skydance","Universal","Sony","Amazon","Netflix","Anime","Other"].map((name,index)=>({id:index+1,slug:name.toLowerCase(),name,sort_order:index}));
      battleworldCountries=[];
    }
    buildBattleworldRegions();
    window.Telegram?.WebApp?.ready();
    window.Telegram?.WebApp?.expand();
    console.info(loadedFromApi?"Kinolar D1 bazadan yuklandi":"Kinolar movies.json faylidan yuklandi");
    renderCategories();init3D();
  }catch(error){stage.innerHTML='<div style="position:absolute;inset:0;display:grid;place-items:center;padding:30px;text-align:center;color:#fff">Kinolar ro‘yxatini yuklab bo‘lmadi.<br>movies.json faylini tekshiring.</div>';console.error(error)}
}
start();