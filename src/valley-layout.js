import { CatmullRomCurve3, Vector3 } from 'three';

export const BOUNDS={minX:-235,maxX:235,minZ:-260,maxZ:248};
export const SITES={
  landing:{x:-100,z:190,h:7,name:'南谷降落区'},
  overlook:{x:-54,z:99,h:39,name:'风口观察哨'},
  camp:{x:-82,z:24,h:13,name:'小兵营',halfX:27,halfZ:22},
  station:{x:22,z:-35,h:10,name:'巴什货运站',halfX:35,halfZ:26},
  outpost:{x:62,z:-147,h:35,name:'尖塔哨所',halfX:44,halfZ:31},
};
export const LOCATIONS={
  spawn:SITES.landing,hostages:{x:43,z:-145},bomb:{x:68,z:-158},exit:{x:19,z:-11},
};
export const CIVILIAN_SPAWNS=[[40,-145],[43,-144],[46,-145]];
export const ENEMY_SPAWNS=[
  [-80,34],[-85,19],[-79,10],[22,-23],[24,-44],[25,-53],
  [61,-124],[57,-132],[42,-140],[72,-137],[65,-153],[84,-154],
];
export const WAYPOINTS=[
  {...SITES.overlook,radius:13,task:'沿山径登上观察点'},
  {...SITES.camp,radius:19,task:'下山穿过小兵营'},
  {...SITES.station,radius:20,task:'穿过巴什货运站'},
  {x:62,z:-119,radius:17,name:SITES.outpost.name,task:'沿上坡公路进入哨所'},
];

// One surveyed centerline drives the grading, visible road, navigation and maps.
// The three built districts have level courtyards on the same elevation datum.
const anchors=[
  [-100,7,190],[-94,8,176],[-82,12.5,163],[-76,18.5,148],[-63,25,139],
  [-47,31.5,128],[-45,35.5,114],[-54,39,99],[-50,35.4,85],[-56,28.5,71],
  [-69,21,57],[-82,13,45],[-82,13,25],[-82,13,5],[-67,12.8,-2],
  [-48,11.8,4],[-29,10.7,6],[-9,10,-2],[17,10,-10],[21,10,-22],
  [22,10,-36],[24,10,-53],[29,10,-64],[48,15.6,-73],[67,21.8,-82],
  [79,27,-95],[77,32,-107],[62,35,-117],[62,35,-132],[53,35,-141],
];
const curve=new CatmullRomCurve3(anchors.map(p=>new Vector3(...p)),false,'centripetal');
export const TRAIL=curve.getSpacedPoints(255).map(p=>({x:p.x,z:p.z,h:p.y}));
const bins=new Map(),binSize=32,influence=35;
for(let i=1;i<TRAIL.length;i++){
  const a=TRAIL[i-1],b=TRAIL[i],dx=b.x-a.x,dz=b.z-a.z;
  const segment={a,b,dx,dz,inv:1/(dx*dx+dz*dz),i};
  for(let bx=Math.floor((Math.min(a.x,b.x)-influence)/binSize);bx<=Math.floor((Math.max(a.x,b.x)+influence)/binSize);bx++)
    for(let bz=Math.floor((Math.min(a.z,b.z)-influence)/binSize);bz<=Math.floor((Math.max(a.z,b.z)+influence)/binSize);bz++){
      const key=bx*512+bz;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(segment);
    }
}
const empty=[];
export function nearestTrail(x,z,out={}){
  let best=Infinity;out.h=0;out.index=0;
  for(const s of bins.get(Math.floor(x/binSize)*512+Math.floor(z/binSize))||empty){
    const t=Math.max(0,Math.min(1,((x-s.a.x)*s.dx+(z-s.a.z)*s.dz)*s.inv));
    const ex=x-s.a.x-t*s.dx,ez=z-s.a.z-t*s.dz,dd=ex*ex+ez*ez;
    if(dd<best){best=dd;out.h=s.a.h+(s.b.h-s.a.h)*t;out.index=s.i-1+t;}
  }
  out.distance=Math.sqrt(best);return out;
}
const trailScratch={};
export const trailDistance=(x,z)=>nearestTrail(x,z,trailScratch).distance;
export const trailWidth=index=>index<124?2.3+1.05*Math.min(1,index/105):4;
const pads=[SITES.camp,SITES.station,SITES.outpost];
export const inDistrict=(x,z,margin=0)=>pads.some(s=>Math.abs(x-s.x)<s.halfX+margin&&Math.abs(z-s.z)<s.halfZ+margin);
export const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const lerp=(a,b,t)=>a+(b-a)*t;
const gaussian=(x,z,cx,cz,rx,rz)=>Math.exp(-(((x-cx)/rx)**2+((z-cz)/rz)**2));
export function noise(x,z){
  const ix=Math.floor(x),iz=Math.floor(z),u=smooth(x-ix),v=smooth(z-iz);
  const hash=(a,b)=>{let n=Math.imul(a,374761393)+Math.imul(b,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};
  return lerp(lerp(hash(ix,iz),hash(ix+1,iz),u),lerp(hash(ix,iz+1),hash(ix+1,iz+1),u),v);
}
function landscape(x,z){
  const west=-150+16*Math.sin(z*.022)+9*Math.sin(z*.051);
  const east=135+28*Math.sin(z*.016-.4)+8*Math.cos(z*.041);
  const flank=Math.max(west-x,x-east,0);
  const rim=smooth(flank/77);
  const broad=noise(x*.014+41,z*.014-17),rough=noise(x*.047,z*.047);
  let h=5.6+broad*6+rough*1.9+rim*(48+43*broad+9*rough)+
    28*gaussian(x,z,-56,103,57,43)+16*gaussian(x,z,-132,146,32,77)+
    16*gaussian(x,z,-27,172,36,51)+24*gaussian(x,z,65,-147,79,68);
  h+=rim*(2.5*Math.sin(z*.12+x*.08)+1.8*noise(x*.13,z*.13));
  const near=nearestTrail(x,z,trailScratch);
  const width=trailWidth(near.index);
  h=lerp(near.h,h,smooth((near.distance-width)/17));
  for(const s of pads){
    const d=Math.hypot(Math.max(Math.abs(x-s.x)-s.halfX,0),Math.max(Math.abs(z-s.z)-s.halfZ,0));
    if(d<17)h=lerp(s.h,h,smooth(d/17));
  }
  const ridge=Math.hypot(x-SITES.overlook.x,z-SITES.overlook.z);
  if(ridge<10)h=lerp(SITES.overlook.h,h,smooth((ridge-4)/6));
  const landing=Math.hypot(x-SITES.landing.x,z-SITES.landing.z);
  if(landing<10)h=lerp(SITES.landing.h,h,smooth((landing-4)/6));
  return h;
}

// Physics, terrain triangles and object placement use the same triangulated surface.
export const GRID={x:-300,z:-300,step:2.5,cells:240};
const row=GRID.cells+1, elevations=new Float32Array(row*row);
for(let j=0;j<row;j++)for(let i=0;i<row;i++)elevations[j*row+i]=landscape(GRID.x+i*GRID.step,GRID.z+j*GRID.step);
export function terrainHeight(x,z){
  const gx=(x-GRID.x)/GRID.step,gz=(z-GRID.z)/GRID.step;
  if(gx<0||gz<0||gx>=GRID.cells||gz>=GRID.cells)return landscape(x,z);
  const i=Math.floor(gx),j=Math.floor(gz),t=gx-i,u=gz-j,k=j*row+i;
  const a=elevations[k],b=elevations[k+1],c=elevations[k+row],d=elevations[k+row+1];
  return t+u<=1?a+(b-a)*t+(c-a)*u:d+(c-d)*(1-t)+(b-d)*(1-u);
}
