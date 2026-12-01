import * as THREE from 'three';
import { terrainHeight } from './valley-layout.js';

const sunDir=new THREE.Vector3(-.63,.64,-.43).normalize();
const probeWidth=108,probeDepth=128,sampleHeights=[.7,4.8,16];
const extent={x:-185,z:-210,w:351,d:432};
const sampleDirs=[[.84,.50,.16],[-.74,.58,.34],[.22,.47,-.85],[-.26,.50,.82],
  [.54,.81,-.25],[-.51,.80,-.30],[.08,.97,.22],[.76,-.53,-.37],[-.60,-.61,.52]];

// The static probe bake uses architectural bounds for visibility and one
// diffuse reflection. Direct light and moving shadows remain separate.
function boxDistance(x,y,z,dx,dy,dz,b,limit,hit){
  let near=0,far=limit,face=0;
  for(let axis=0;axis<3;axis++){
    const origin=axis===0?x:axis===1?y:z,dir=axis===0?dx:axis===1?dy:dz;
    const min=b.min[axis],max=b.max[axis];
    if(Math.abs(dir)<.0001){if(origin<min||origin>max)return false;continue;}
    const a=(min-origin)/dir,c=(max-origin)/dir,enter=Math.min(a,c);
    if(enter>near){near=enter;face=(axis+1)*(dir>0?-1:1);}
    far=Math.min(far,Math.max(a,c));if(near>=far)return false;
  }
  if(near<.08)return false;
  hit.t=near;hit.face=face;return true;
}
function bakeVolume(colliders){
  const bins=new Map(),cell=14,reach=23,empty=[];
  for(const c of colliders){
    if(c.w*c.d<.65||c.maxY-c.minY<.45)continue;
    const b={min:[c.x-c.w/2,c.minY,c.z-c.d/2],max:[c.x+c.w/2,c.maxY,c.z+c.d/2],color:c.bounce||[.41,.36,.28]};
    for(let i=Math.floor((b.min[0]-reach)/cell);i<=Math.floor((b.max[0]+reach)/cell);i++)
      for(let j=Math.floor((b.min[2]-reach)/cell);j<=Math.floor((b.max[2]+reach)/cell);j++){
        const key=i*512+j;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(b);
      }
  }
  const data=new Uint8Array(probeWidth*probeDepth*4*4),hit={};
  for(let j=0;j<probeDepth;j++)for(let i=0;i<probeWidth;i++){
    const x=extent.x+(i+.5)*extent.w/probeWidth,z=extent.z+(j+.5)*extent.d/probeDepth;
    const ground=terrainHeight(x,z),nearby=bins.get(Math.floor(x/cell)*512+Math.floor(z/cell))||empty;
    const index=j*probeWidth+i,layer=probeWidth*probeDepth;
    data[(index+3*layer)*4]=Math.round(THREE.MathUtils.clamp((ground+8)/128,0,1)*255);
    for(const [k,height] of sampleHeights.entries()){
      const y=ground+height;let open=0,red=0,green=0,blue=0;
      for(const [dx,dy,dz] of sampleDirs){
        let dist=reach,wall=null,face=0;
        for(const b of nearby)if(boxDistance(x,y,z,dx,dy,dz,b,dist,hit)){dist=hit.t;face=hit.face;wall=b;}
        let groundHit=false;
        for(const t of [3.5,9,18,32]){
          if(wall&&t>=dist)break;
          if(y+t*dy<terrainHeight(x+t*dx,z+t*dz)){groundHit=true;wall=null;dist=t;face=2;break;}
        }
        if(!wall&&!groundHit){if(dy>0)open++;continue;}
        const axis=Math.abs(face),cosine=Math.max(0,Math.sign(face)*(axis===1?sunDir.x:axis===2?sunDir.y:sunDir.z));
        const px=x+dx*dist+(axis===1?Math.sign(face)*.16:0),py=y+dy*dist+(axis===2?.24:0),pz=z+dz*dist+(axis===3?Math.sign(face)*.16:0);
        const lit=cosine>0&&!nearby.some(b=>b!==wall&&boxDistance(px,py,pz,sunDir.x,sunDir.y,sunDir.z,b,reach,hit));
        const energy=(.18+(lit?1.85*cosine:0))*(.72+.28*(1-Math.min(1,dist/reach)))/sampleDirs.length;
        const color=wall?wall.color:[.62,.41,.23];red+=color[0]*energy;green+=color[1]*energy;blue+=color[2]*energy;
      }
      const off=(index+k*layer)*4;
      data[off]=Math.min(255,Math.round(red*255));data[off+1]=Math.min(255,Math.round(green*255));data[off+2]=Math.min(255,Math.round(blue*255));data[off+3]=Math.round(open/7*255);
    }
  }
  const texture=new THREE.DataTexture(data,probeWidth,probeDepth*4,THREE.RGBAFormat);
  texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true;texture.name='Bash valley baked diffuse irradiance';
  return texture;
}

export function applyValleyGI(scene,colliders){
  const atlas=bakeVolume(colliders),materials=new Set();
  scene.traverse(o=>{if(o.isMesh)for(const m of [].concat(o.material))if(m.isMeshStandardMaterial)materials.add(m);});
  for(const m of materials){
    const original=m.onBeforeCompile.bind(m);
    m.onBeforeCompile=(shader,renderer)=>{
      original(shader,renderer);shader.uniforms.valleyIrradiance={value:atlas};
      shader.vertexShader='varying vec3 vValleyWorld;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
        vec4 probePoint=vec4(transformed,1.);
        #ifdef USE_BATCHING
          probePoint=batchingMatrix*probePoint;
        #endif
        #ifdef USE_INSTANCING
          probePoint=instanceMatrix*probePoint;
        #endif
        vValleyWorld=(modelMatrix*probePoint).xyz;`);
      shader.fragmentShader='varying vec3 vValleyWorld; uniform sampler2D valleyIrradiance;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        vec2 probeXY=clamp((vValleyWorld.xz-vec2(-185.,-210.))/vec2(351.,432.),vec2(.005),vec2(.995));
        vec2 baseUV=vec2(probeXY.x,probeXY.y*.25);
        float terrainDatum=texture2D(valleyIrradiance,baseUV+vec2(0.,.75)).r*128.-8.;
        float altitude=vValleyWorld.y-terrainDatum;
        vec4 localLight=mix(texture2D(valleyIrradiance,baseUV),texture2D(valleyIrradiance,baseUV+vec2(0.,.25)),smoothstep(.7,4.8,altitude));
        localLight=mix(localLight,texture2D(valleyIrradiance,baseUV+vec2(0.,.5)),smoothstep(4.8,16.,altitude));
        reflectedLight.indirectDiffuse*=mix(.20,1.,localLight.a);
        reflectedLight.indirectDiffuse+=material.diffuseColor*localLight.rgb;
        reflectedLight.indirectSpecular*=mix(.48,1.,localLight.a);`);
    };
    m.needsUpdate=true;
  }
  return atlas;
}

function skyDome(){
  const material=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,
    uniforms:{sunDirection:{value:sunDir}},
    vertexShader:'varying vec3 skyRay;void main(){skyRay=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 skyRay;uniform vec3 sunDirection;
      float hash(vec2 p){return fract(sin(dot(p,vec2(21.127,73.341)))*43758.545);}
      float noise2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      void main(){vec3 d=normalize(skyRay);float h=max(0.,d.y),sun=max(0.,dot(d,sunDirection));
        vec3 horizon=vec3(.89,.83,.68),zenith=vec3(.115,.33,.61);
        vec3 col=mix(horizon,zenith,pow(min(h,1.),.5));
        vec2 p=d.xz/(h+.15)*3.1+vec2(4.5,8.2);float n=noise2(p)*.54+noise2(p*2.04)*.27+noise2(p*4.19)*.13+noise2(p*8.3)*.06;
        float clouds=smoothstep(.56,.76,n)*smoothstep(.035,.24,h);
        col=mix(col,vec3(1.15,1.12,1.03),clouds*.62);col+=vec3(.45,.35,.20)*pow(sun,17.)+vec3(3.1,2.7,2.1)*smoothstep(.99960,.99991,sun);
        col=mix(vec3(.32,.24,.15),col,smoothstep(-.23,.015,d.y));
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const sky=new THREE.Mesh(new THREE.SphereGeometry(1500,36,20),material);sky.name='Bash daylight sky';sky.renderOrder=-5;return sky;
}
export function valleyDaylight(scene){
  const dome=skyDome();scene.add(dome);
  const sh=new THREE.SphericalHarmonics3(),basis=[],dir=new THREE.Vector3(),light=new THREE.Vector3();
  for(let i=0;i<96;i++){
    const y=1-(i+.5)*2/96,r=Math.sqrt(1-y*y),a=i*2.399963;
    dir.set(r*Math.cos(a),y,r*Math.sin(a));THREE.SphericalHarmonics3.getBasisAt(dir,basis);
    if(y>0)light.set(.51-.13*y,.61+.03*y,.73+.16*y);else light.set(.22,.155,.09);
    for(let k=0;k<9;k++)sh.coefficients[k].addScaledVector(light,basis[k]*4*Math.PI/96);
  }
  const probe=new THREE.LightProbe(sh,.68);scene.add(probe);
  const sun=new THREE.DirectionalLight('#ffddb4',2.7);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
  sun.shadow.normalBias=.032;sun.shadow.bias=-.00016;
  Object.assign(sun.shadow.camera,{near:1,far:290,left:-74,right:74,top:74,bottom:-74});sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun,sun.target);trackSun(sun,0,20,0,74);
  return {dome,sun,probe};
}
export function trackSun(sun,x,y,z,radius=64){
  if(!sun)return;
  const cam=sun.shadow.camera;
  if(cam.right!==radius){Object.assign(cam,{left:-radius,right:radius,top:radius,bottom:-radius});cam.updateProjectionMatrix();}
  const spacing=2*radius/sun.shadow.mapSize.x;
  sun.target.position.set(Math.round(x/spacing)*spacing,Math.round(y/spacing)*spacing,Math.round(z/spacing)*spacing);
  sun.position.copy(sun.target.position).addScaledVector(sunDir,142);
}
