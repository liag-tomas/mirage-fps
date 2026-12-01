import * as THREE from 'three';

export function createCanopy() {
  const rig = new THREE.Group();
  rig.name = 'GPE insertion canopy';
  const cloth = new THREE.MeshStandardMaterial({color:'#8b9178', side:THREE.DoubleSide, roughness:.98});
  const panel = cloth.clone();
  panel.color.set('#b8b294');
  const cords = [];
  const cells = 9;
  const surface = (u,v) => new THREE.Vector3(u * 3.35, 4.25 - .83*u*u + .35*Math.sin(v*Math.PI), (v-.5)*2.45);
  for (let i=0; i<cells; i++) {
    const a = i/cells*2-1, b = (i+1)/cells*2-1;
    const profile = new THREE.PlaneGeometry(1,1,3,10);
    const points = profile.attributes.position;
    for (let j=0; j<points.count; j++) {
      const u = points.getX(j)+.5, v = points.getY(j)+.5;
      const p = surface(THREE.MathUtils.lerp(a,b,u),v);
      p.y += .075*Math.sin(u*Math.PI);
      points.setXYZ(j,p.x,p.y,p.z);
    }
    profile.computeVertexNormals();
    rig.add(new THREE.Mesh(profile,i===1||i===7?panel:cloth));
    for (const v of [.14,.84]) {
      cords.push(surface((a+b)/2,v),new THREE.Vector3(i<4?-.47:.47,1.9,.14));
    }
  }
  rig.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(cords),
    new THREE.LineBasicMaterial({color:'#c3ba99'})));
  rig.visible = false;
  return rig;
}

export function updateDescent(player, flight, landing, terrainHeight, yaw, age, canopy) {
  const t = THREE.MathUtils.clamp(age/flight.duration,0,1);
  const ease = t*t*(3-2*t);
  const drift = Math.sin(t*Math.PI);
  const {x,z} = player.position;
  player.position.set(
    THREE.MathUtils.lerp(flight.x,landing.x,ease)+.85*drift,
    THREE.MathUtils.lerp(terrainHeight(flight.x,flight.z)+flight.drop,terrainHeight(landing.x,landing.z),t**1.09),
    THREE.MathUtils.lerp(flight.z,landing.z,ease)
  );
  canopy.position.copy(player.position);
  canopy.rotation.set((z-player.position.z)*.055,yaw,(player.position.x-x)*.055+drift*.03);
  canopy.visible = t<1;
  return t===1;
}
