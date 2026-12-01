import { THREE } from './rendering.js';
import { GRID, nearestTrail, noise, smooth, terrainHeight, trailWidth } from './valley-layout.js';

function attribute(values,size){return new THREE.Float32BufferAttribute(values,size);}
// A coverage texture places ruts and soft shoulders on the collision surface itself.
function roadCoverage(){
  const bounds={x:-153,z:-181,w:275,d:398};
  const width=560,depth=802,texels=new Uint8Array(width*depth*2),sample={};
  for(let row=0;row<depth;row++)for(let col=0;col<width;col++){
    const x=bounds.x+(col+.5)*bounds.w/width,z=bounds.z+(row+.5)*bounds.d/depth;
    nearestTrail(x,z,sample);
    const d=sample.distance,roadWidth=trailWidth(sample.index);
    if(d>roadWidth+1.25)continue;
    const edge=roadWidth+.9*(noise(x*.69,z*.69)-.5);
    const shoulder=1-smooth((d-edge+.6)/1.27);
    const rutOffset=(d-roadWidth*.53)/.25;
    const rut=Math.exp(-rutOffset*rutOffset)*shoulder;
    const i=(row*width+col)*2;
    texels[i]=Math.round(shoulder*255);
    texels[i+1]=Math.round(rut*255);
  }
  const tex=new THREE.DataTexture(texels,width,depth,THREE.RGFormat);
  tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;
  return {tex,bounds:new THREE.Vector4(bounds.x,bounds.z,bounds.w,bounds.d)};
}

function groundMaterial({ground,rock}){
  const material=ground.clone(),road=roadCoverage();
  material.name='Valley blended soil and rock';
  material.customProgramCacheKey=()=>'valley-blended-ground';
  material.onBeforeCompile=shader=>{
    shader.uniforms.valleyRock={value:rock.map};
    shader.uniforms.valleyRockNormal={value:rock.normalMap};
    shader.uniforms.valleyRockRoughness={value:rock.roughnessMap};
    shader.uniforms.valleyRoad={value:road.tex};
    shader.uniforms.valleyRoadBounds={value:road.bounds};
    shader.vertexShader=`
      varying vec3 vTerrainPosition;
      varying float vTerrainSlope;
      `+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vTerrainPosition=position;
        vTerrainSlope=1.0-normal.y;`);
    shader.fragmentShader=`
      varying vec3 vTerrainPosition;
      varying float vTerrainSlope;
      uniform sampler2D valleyRock, valleyRockNormal, valleyRockRoughness, valleyRoad;
      uniform vec4 valleyRoadBounds;
      `+shader.fragmentShader.replace('#include <map_fragment>',`
        vec3 p=vTerrainPosition;
        vec2 coverage=texture2D(valleyRoad,(p.xz-valleyRoadBounds.xy)/valleyRoadBounds.zw).rg;
        float drift=sin(p.x*.24+p.z*.17)*sin(p.z*.35-p.x*.12)*.046;
        float exposed=smoothstep(.10,.31,vTerrainSlope+drift)*(1.-coverage.r*.92);
        vec2 rockUV=vec2(p.z+p.x*.3,p.y+p.z*.075+2.*sin(p.x*.04+p.z*.03))/5.8;
        vec4 soil=texture2D(map,vMapUv);
        diffuseColor*=mix(soil,texture2D(valleyRock,rockUV),exposed);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.83,.70,.55),coverage.r*.42);
        diffuseColor.rgb*=1.-coverage.g*.13;
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,roughness*texture2D(valleyRockRoughness,rockUV).g,exposed);
      `).replace('#include <normal_fragment_maps>',`
        vec3 terrainNormal=mix(texture2D(normalMap,vNormalMapUv).xyz,texture2D(valleyRockNormal,rockUV).xyz,exposed)*2.-1.;
        terrainNormal.xy*=normalScale;
        normal=normalize(tbn*terrainNormal);
      `);
  };
  return material;
}

function terrainTile(scene,solids,material,ix,iz,cells) {
  const xyz=[],normals=[],colors=[],uv=[],indices=[];
  const n=new THREE.Vector3(),{step}=GRID;
  for(let j=0;j<=cells;j++)for(let i=0;i<=cells;i++){
    const x=GRID.x+(ix+i)*step,z=GRID.z+(iz+j)*step,h=terrainHeight(x,z);
    n.set(terrainHeight(x-step,z)-terrainHeight(x+step,z),step*2,terrainHeight(x,z-step)-terrainHeight(x,z+step)).normalize();
    xyz.push(x,h,z);normals.push(n.x,n.y,n.z);
    const scrub=noise(x*.021+4,z*.021-9),patch=noise(x*.083,z*.083);
    const lum=.78+.19*patch+.09*noise(x*.008,z*.008);
    colors.push(lum*(1-.12*scrub),lum*(.90+.10*scrub),lum*(.78+.16*scrub));
    uv.push(x/5,z/5);
  }
  for(let j=0;j<cells;j++)for(let i=0;i<cells;i++){
    const a=j*(cells+1)+i,b=a+1,c=a+cells+1,d=c+1;
    indices.push(a,c,b,b,c,d);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',attribute(xyz,3));g.setAttribute('normal',attribute(normals,3));
  g.setAttribute('color',attribute(colors,3));g.setAttribute('uv',attribute(uv,2));
  g.setIndex(indices);g.computeBoundingSphere();
  const mesh=new THREE.Mesh(g,material);mesh.name='Valley terrain';mesh.receiveShadow=mesh.castShadow=true;
  scene.add(mesh);solids.push(mesh);
}

// Concentric terrain skirts carry the basin beyond the accessible ground. The
// innermost ring shares the boundary coordinates of the collision heightfield.
function outerRidges(scene,material){
  const radii=[300,350,418,505,620,780,920,1140],positions=[],uv=[],colors=[],indices=[];
  const sideSteps=120,count=sideSteps*4;
  for(const [rIndex,r] of radii.entries())for(let i=0;i<count;i++){
    const side=Math.floor(i/sideSteps),t=(i%sideSteps)/sideSteps*2-1;
    const x=r*[-1,t,1,-t][side],z=r*[t,1,-t,-1][side],az=Math.atan2(z,x);
    const distant=Math.min(1,(r-300)/110);
    const peak=32+65*noise(x*.006,z*.006)+50*Math.abs(Math.sin(az*3.2+r*.003));
    const height=terrainHeight(x,z)+distant*peak*(rIndex%3===0?.48:1);
    positions.push(x,height,z);uv.push(x/13,z/13);
    const l=.65+.32*noise(x*.017,z*.017);colors.push(l,l*.92,l*.81);
    if(rIndex){const a=(rIndex-1)*count+i,b=(rIndex-1)*count+(i+1)%count;
      indices.push(a,a+count,b,b,a+count,b+count);}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',attribute(positions,3));g.setAttribute('uv',attribute(uv,2));
  g.setAttribute('color',attribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
  const m=new THREE.Mesh(g,material);m.name='Distant escarpments';scene.add(m);
}

const buttes=[
  [-145,183,22,38,39],[-142,123,25,19,28],[-40,190,20,30,28],[-26,141,13,19,17],
  [-144,58,29,27,39],[-151,11,26,23,30],[-122,-44,20,29,27],[-104,-91,18,16,19],
  [52,106,20,16,14],[107,47,29,39,37],[118,-28,26,37,33],[132,-115,20,29,27],
  [116,-200,29,26,32],[45,-222,31,15,24],[-64,-173,22,33,35],
  [-209,198,32,48,33],[-212,75,30,39,47],[204,-55,35,57,52],
];
export function insideButte(x,z){return buttes.some(([cx,cz,rx,rz])=>((x-cx)/(rx*1.12))**2+((z-cz)/(rz*1.12))**2<1);}
function sandstone(scene,solids,colliders,material){
  for(const [id,[cx,cz,rx,rz,h]] of buttes.entries()){
    const xyz=[],uv=[],colors=[],indices=[],sides=48,layers=21,phase=id*2.39;
    const top=terrainHeight(cx,cz)+h;
    for(let j=0;j<=layers;j++)for(let i=0;i<=sides;i++){
      const a=(i%sides)/sides*Math.PI*2,cs=Math.cos(a),sn=Math.sin(a);
      const t=j/layers,seam=j%5===1||j%5===2;
      const buttress=.12*Math.cos(a*3+phase)+.07*Math.sin(a*5+phase*.8)+.048*Math.cos(a*9+phase);
      const shape=(1-.25*t-.075*t**4)*(1+buttress)+(seam?.017:-.014)+.018*Math.sin(a*7-t*4+phase);
      const x=cx+rx*shape*cs+2.7*t*Math.sin(phase),z=cz+rz*shape*sn;
      const base=terrainHeight(cx+rx*cs,cz+rz*sn)-1.9;
      const band=1.5*Math.sin(a*2+phase)+.45*Math.sin(a*7+phase);
      const y=base*(1-t)+top*t+band*Math.sin(Math.PI*t*.55)+Math.max(0,t-.79)*5*Math.sin(a*4+phase);
      xyz.push(x,y,z);uv.push(i/sides*Math.PI*(rx+rz)/5.5,(y+1.65*Math.sin(a*2+phase)+.8*Math.sin(a*6+t*4))/6.4);
      const l=(seam?.72:.94)*(.83+.16*noise(x*.093,z*.093));
      colors.push(l,l*(.80+.05*t),l*(.64+.08*t));
      if(j<layers&&i<sides){const p=j*(sides+1)+i;indices.push(p,p+sides+1,p+1,p+1,p+sides+1,p+sides+2);}
    }
    const cap=xyz.length/3;xyz.push(cx,top+.6,cz);uv.push(0,0);colors.push(.83,.72,.58);
    for(let i=0;i<sides;i++)indices.push(cap,layers*(sides+1)+i+1,layers*(sides+1)+i);
    const g=new THREE.BufferGeometry();g.setAttribute('position',attribute(xyz,3));g.setAttribute('uv',attribute(uv,2));
    g.setAttribute('color',attribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
    const m=new THREE.Mesh(g,material);m.name='Layered sandstone';m.castShadow=m.receiveShadow=true;scene.add(m);solids.push(m);
    for(const [offset,width,depth] of [[0,1.72,.85],[-.50,1.17,.43],[.50,1.15,.43]]){
      colliders.push({x:cx,z:cz+offset*rz,w:rx*width,d:rz*depth,minY:terrainHeight(cx,cz)-9,maxY:top});
    }
  }
}

export function buildValleyTerrain(scene,solids,colliders,materials){
  const tile=30,ground=groundMaterial(materials);
  for(let iz=0;iz<GRID.cells;iz+=tile)for(let ix=0;ix<GRID.cells;ix+=tile)terrainTile(scene,solids,ground,ix,iz,tile);
  outerRidges(scene,materials.rock);sandstone(scene,solids,colliders,materials.rock);
}
