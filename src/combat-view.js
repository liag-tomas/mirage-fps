import { THREE } from './rendering.js';
import { palmFrame } from './glove-poses.js';

export const VIEW_WEAPON_FOV = 65;
export const VIEW_WEAPON_NEAR = .024;
const ease = THREE.MathUtils.smootherstep;
const lerp = THREE.MathUtils.lerp;
const lensHeight = Math.tan(THREE.MathUtils.degToRad(VIEW_WEAPON_FOV / 2));
const cropPoint = new THREE.Vector3();
const seated = new THREE.Vector3();
const straight = new THREE.Quaternion();
const magazinePalm = palmFrame([-.28, -.46, .84], [-1, 0, .14]);
const pocket = new THREE.Vector3(-.22, -.32, .11);
const pocketTurn = new THREE.Quaternion().setFromEuler(new THREE.Euler(.23, .16, -.25));
const presenting = new THREE.Vector3(-.058, -.118, -.016);
const presentingTurn = new THREE.Quaternion().setFromEuler(new THREE.Euler(.065, .10, -.14));

export function createMagazineAnimation(gun) {
  const { magazine, magazineSize } = gun.userData;
  const mount = magazine.position.clone();
  const spare = magazine.clone();
  spare.name = 'Replacement magazine';
  spare.visible = false;
  magazine.parent.add(spare);

  const cleared = new THREE.Vector3(-.016, -Math.max(.10, magazineSize.y * .77), -.014);
  const releaseTurn = new THREE.Quaternion().setFromEuler(new THREE.Euler(.025, .04, -.047));
  const palmOnMagazine = new THREE.Vector3(-magazineSize.x / 2 - .012, -magazineSize.y * .56, -.004);
  const offset = new THREE.Vector3(), rotation = new THREE.Quaternion();
  const hand = { position: new THREE.Vector3(), rotation: new THREE.Quaternion(), weight: 0 };

  function interpolate(from, to, fromTurn, toTurn, weight) {
    offset.lerpVectors(from, to, weight);
    rotation.slerpQuaternions(fromTurn, toTurn, weight);
  }

  return function animateMagazine(progress) {
    if (progress <= 0 || progress >= 1) {
      magazine.position.copy(mount);
      magazine.quaternion.identity();
      magazine.visible = true;
      spare.visible = false;
      return null;
    }

    // The meshes trade places below the frame. The support hand follows the
    // same path on either side of the exchange, including during a pause.
    if (progress < .34) {
      interpolate(seated, cleared, straight, releaseTurn, ease(progress, .20, .34));
    } else if (progress < .48) {
      interpolate(cleared, pocket, releaseTurn, pocketTurn, ease(progress, .34, .48));
    } else if (progress < .65) {
      interpolate(pocket, presenting, pocketTurn, presentingTurn, ease(progress, .48, .65));
    } else {
      interpolate(presenting, seated, presentingTurn, straight, ease(progress, .65, .78));
    }

    const replacing = progress >= .48 && progress < .78;
    magazine.visible = progress < .48 || progress >= .78;
    spare.visible = replacing;
    const moving = replacing ? spare : magazine;
    moving.position.copy(mount).add(offset);
    moving.quaternion.copy(rotation);
    hand.position.copy(palmOnMagazine).applyQuaternion(rotation).add(moving.position);
    hand.rotation.copy(rotation).multiply(magazinePalm);
    hand.weight = ease(progress, .035, .20) * (1 - ease(progress, .78, .98));
    return hand;
  };
}

function cropRearStock(gun, aspect) {
  let below = -Infinity, right = -Infinity, near = -Infinity;
  for (const corner of gun.userData.stockCrop) {
    cropPoint.copy(corner).multiply(gun.scale).applyQuaternion(gun.quaternion);
    below = Math.max(below, (cropPoint.y + gun.position.y) / lensHeight - cropPoint.z);
    right = Math.max(right, -(cropPoint.x + gun.position.x) / (lensHeight * aspect) - cropPoint.z);
    near = Math.max(near, -VIEW_WEAPON_NEAR - cropPoint.z);
  }
  // Use the nearest frame edge that hides the rear of the stock for this pose.
  gun.position.z = Math.max(gun.position.z, Math.min(below, right, near));
}

export function poseViewWeapon(gun, { aim, bob, bobScale, turnX, turnY, kick, reload, switching, aspect }) {
  const hip = 1 - aim;
  const pistol = gun.userData.sidearm;
  const spacing = Math.min(1, aspect / 1.30);
  const sightY = -gun.userData.sightHeight * gun.scale.x;
  const lift = ease(reload, 0, .20) * (1 - ease(reload, .75, 1));
  const pull = ease(reload, .20, .38) * (1 - ease(reload, .47, .65));
  const seat = ease(reload, .71, .78) * (1 - ease(reload, .78, .88));
  const holdDepth = lerp(pistol ? -.335 : -.439, pistol ? -.340 : -.296, aim);
  gun.position.set(
    ((pistol ? .135 : .159) * spacing + Math.sin(bob) * bobScale * .43 + turnX * .20) * hip + lift * .015 * spacing,
    lerp(pistol ? -.163 : -.174, sightY, aim) + Math.sin(bob * 2) * bobScale * .38 * hip + lift * .130 - pull * .012 + seat * .008,
    lerp(holdDepth, pistol ? -.439 : -.396, lift) + kick * .43,
  );
  gun.rotation.set(
    kick * .68 + (.068 + turnY * .53) * hip - lift * .145 + seat * .025,
    (.122 + turnX * .50 + Math.sin(bob * .5) * bobScale) * hip + lift * .275 + pull * .032,
    -(.050 + kick * .28) * hip - lift * .30 - pull * .023,
    'YXZ',
  );

  if (switching > 0) {
    const lower = Math.sin(switching / .35 * Math.PI / 2);
    gun.position.y -= lower * .24;
    gun.rotation.x -= lower * .28;
  }
  if (!pistol) cropRearStock(gun, aspect);
}
