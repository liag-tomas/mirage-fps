export const XP_PER_LEVEL = 350;
export const MAX_WEAPON_LEVEL = 12;
export function weaponLevel(xp = 0) {
  return Math.max(1,Math.min(MAX_WEAPON_LEVEL,1+Math.floor(Math.max(0,xp)/XP_PER_LEVEL)));
}
export function missionRewards(result) {
  return {
    coins: result.success ? 800+Math.round(result.score*.12) : result.kills*20,
    xp: result.success ? 450+result.kills*35+result.headshots*15 : result.kills*25,
  };
}
export function purchaseWeapon(profile,id,catalogue) {
  const weapon=catalogue[id];
  if(!weapon||id==='m1911')return {ok:false,reason:'invalid'};
  if(profile.owned.includes(id))return {ok:false,reason:'owned'};
  if(profile.coins<weapon.price)return {ok:false,reason:'funds',missing:weapon.price-profile.coins};
  profile.coins-=weapon.price;profile.owned.push(id);profile.xp[id]=0;profile.mods[id]={muzzle:0,optic:0,grip:0,stock:0};
  return {ok:true};
}
