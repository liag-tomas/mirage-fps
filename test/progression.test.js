import test from 'node:test';
import assert from 'node:assert/strict';
import { weaponLevel,missionRewards,purchaseWeapon } from '../src/progression.js';
import { WEAPON_DATA } from '../src/game.js';

test('weapon XP advances on exact thresholds, starts at 1 and caps at 12',()=>{
 assert.equal(weaponLevel(0),1);assert.equal(weaponLevel(349),1);assert.equal(weaponLevel(350),2);assert.equal(weaponLevel(700),3);assert.equal(weaponLevel(999999),12);assert.equal(weaponLevel(-10),1);
});
test('a completed mission awards base pay plus actual combat bonuses; failures get participation only',()=>{
 assert.deepEqual(missionRewards({success:true,score:1450,kills:0,headshots:0}),{coins:974,xp:450});
 assert.deepEqual(missionRewards({success:true,score:1800,kills:2,headshots:1}),{coins:1016,xp:535});
 assert.deepEqual(missionRewards({success:false,score:1800,kills:2,headshots:1}),{coins:40,xp:50});
});
test('purchases reject insufficient funds and duplicate weapons without charging twice',()=>{
 const profile={coins:1800,owned:['m4a1'],xp:{m4a1:0},mods:{m4a1:{}}};
 assert.deepEqual(purchaseWeapon(profile,'scar',WEAPON_DATA),{ok:false,reason:'funds',missing:1000});assert.equal(profile.coins,1800);
 profile.coins=3000;assert.equal(purchaseWeapon(profile,'scar',WEAPON_DATA).ok,true);assert.equal(profile.coins,200);assert.ok(profile.owned.includes('scar'));assert.equal(profile.xp.scar,0);
 assert.deepEqual(purchaseWeapon(profile,'scar',WEAPON_DATA),{ok:false,reason:'owned'});assert.equal(profile.coins,200);
 assert.deepEqual(purchaseWeapon(profile,'unknown',WEAPON_DATA),{ok:false,reason:'invalid'});
});
