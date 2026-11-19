import './style.css';
import { THREE, WORLD_FAR, makeRenderer, disposeWeapon, AudioEngine, damp } from './rendering.js';
import { makeSoldier } from './human.js';
import { makeWeapon } from './weapons.js';
import { createWorld, LOCATIONS } from './world.js';
import { Game, WEAPON_DATA } from './game.js';
import { weaponLevel, missionRewards, purchaseWeapon } from './progression.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $=s=>document.querySelector(s);
const app=$('#app');
const paths={
  arrow:'M4 12h16m-6-6 6 6-6 6', chevron:'m9 5 7 7-7 7',back:'m14 5-7 7 7 7',close:'m6 6 12 12M6 18 18 6',
  target:'M12 3v3m0 12v3M3 12h3m12 0h3M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
  shield:'m12 3 8 4v5c0 5-8 9-8 9s-8-4-8-9V7l8-4Zm-4 9 3 3 5-6',
  map:'m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16',
  coin:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm3 5H9v8h6m-6-4h5',
  sound:'m11 4-6 5H2v6h3l6 5V4Zm4 4a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  mute:'m11 4-6 5H2v6h3l6 5V4Zm5 5 6 6m0-6-6 6',
  settings:'m9 3-.5 3-2.7 1-2.5-1.1-2 3.3L3.5 11v2L1.3 15l2 3.3 2.5-1.1 2.7 1L9 21h4l.5-2.8 2.7-1 2.5 1.1 2-3.3-2.2-2v-2l2.2-1.8-2-3.3-2.5 1.1-2.7-1L13 3H9Zm2 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  help:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-3 6a3 3 0 0 1 6 0c0 2-3 2-3 5m0 2v1',
  chat:'M4 4h16v12H9l-5 4V4Zm4 5h8m-8 3h5',
  check:'m5 12 4 4L19 6', lock:'M6 10h12v11H6V10Zm3 0V6a3 3 0 0 1 6 0v4m-3 4v3',
  play:'m9 5 11 7-11 7V5Z', download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  cross:'M12 2v20M2 12h20M6 6h12v12H6z', reload:'M20 9a8 8 0 1 0-1 9m1-15v6h-6',
  globe:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 0c5 5 5 13 0 18-5-5-5-13 0-18ZM3 12h18',
};
const icon=(name,size=20)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]||paths.target}"/></svg>`;
const emblem=`<svg viewBox="0 0 50 58" fill="none" aria-hidden="true"><path d="M25 2 47 14v29L25 56 3 43V14Z" stroke="currentColor" stroke-width="1.5"/><path d="m13 35 12-21 12 21H13Zm12-9v20M7 20l18 10 18-10" stroke="currentColor" stroke-width="2"/></svg>`;
function gunSVG(id='m4a1',className='') {
  const color=WEAPON_DATA[id]?.color||'#8d987b';
  if(id==='m1911')return `<svg class="gun-svg ${className}" viewBox="0 0 420 150" aria-label="M1911 手枪"><g fill="#565e55" stroke="#9ca592" stroke-width="1.2"><path d="M123 40h170v34H175l-12 61h-44l14-65h-10Z"/><path d="M125 41h170v23H125z" fill="#8b9385"/><path d="M172 75h38v24h-40" fill="none"/><path d="M139 79h25l-10 45h-25z" fill="#353e35"/></g></svg>`;
  return `<svg class="gun-svg ${className}" viewBox="0 0 560 165" aria-label="${WEAPON_DATA[id]?.name} 武器侧视图"><defs><linearGradient id="gun-${id}" x2="0" y2="1"><stop stop-color="${color}"/><stop offset="1" stop-color="#353f36"/></linearGradient></defs><g stroke="#adb49a" stroke-width=".7" stroke-linejoin="round"><path d="M30 66h108l18-14h43v54h-37l-32 17H29V66Z" fill="url(#gun-${id})"/><path d="M26 64h12v61H26z" fill="#252c28"/><path d="M64 75h54v13H64z" fill="#1e2923"/><path d="M157 62h62v30h-62z" fill="#414b40"/><path d="M201 56h115v43H201z" fill="#505a4d"/><path d="M215 99h29l-8 43h-29z" fill="#292f2a"/><path d="m258 98 35-1 10 52h-37z" fill="#343e34"/><path d="m267 106 22-1 5 35h-22z" fill="#65705b"/><path d="M315 58h128v35H315z" fill="url(#gun-${id})"/><path d="M443 70h76v10h-76z" fill="#3d463d"/><path d="M516 66h24v17h-24z" fill="#2d352e"/><path d="M200 50h244v7H200z" fill="#808a75"/><path d="M216 38h12v13h-12zM419 40h9v17h-9z" fill="#545e4f"/><path d="M249 100v19h-17M206 73h30v11h-30z" fill="none"/><path d="M322 65h8v21h-8zm18 0h8v21h-8zm18 0h8v21h-8zm18 0h8v21h-8zm18 0h8v21h-8zm18 0h8v21h-8z" fill="#253027"/><path d="M259 60h43v9h-43z" fill="#252e27"/></g></svg>`;
}
const escapeHTML=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const defaultProfile=()=>({coins:1800,equipped:'m4a1',owned:['m4a1'],xp:{m4a1:0},mods:{m4a1:{muzzle:0,optic:0,grip:0,stock:0}},missions:0,kills:0,seenIntro:false,callsign:'先锋'});
function readStorage(key,fallback){try{return JSON.parse(localStorage.getItem(key))||fallback;}catch{return fallback;}}
let profile={...defaultProfile(),...readStorage('mirage-profile-v1',{})};
if(!WEAPON_DATA[profile.equipped]||!profile.owned.includes(profile.equipped))profile.equipped='m4a1';
let settings={sound:true,sensitivity:1,fov:76,quality:'high',...readStorage('mirage-settings-v1',{})};
const save=()=>{try{localStorage.setItem('mirage-profile-v1',JSON.stringify(profile));localStorage.setItem('mirage-settings-v1',JSON.stringify(settings));}catch{}};
const level=id=>weaponLevel(profile.xp[id]||0);
let currentTab='lobby',selectedWeapon=profile.equipped,storeFilter='all',modal=null,screen='menu',gameReady=false,game=null,lobbySoldier=null,world,renderer,lobbyCamera,inspectScene,inspectCamera,inspectMount,inspectWeapon;
const audio=new AudioEngine();
const MODS={
  muzzle:{name:'枪口',en:'MUZZLE',unlock:2,items:[['制退补偿器','降低垂直后坐力'],['战术消音器','降低枪声与暴露范围'],['精密抑制器','进一步提升射击稳定性']]},
  optic:{name:'瞄准镜',en:'OPTIC',unlock:3,items:[['微型红点','清晰的近距离瞄准视野'],['2× 战术镜','提升中距离瞄准倍率'],['全息复合镜','更精确的目标识别']]},
  grip:{name:'枪托',en:'FOREGRIP',unlock:4,items:[['垂直支撑握把','收紧移动射击散布'],['轻量战术握把','提升连续射击稳定性'],['竞技支撑组件','进一步降低射击散布']]},
  stock:{name:'后托',en:'STOCK',unlock:5,items:[['轻型伸缩后托','降低武器摆动'],['战术稳定后托','改善开火控制'],['精密射手后托','提升连续开火稳定性']]},
};

function notify(message){
  const root=$('#notifications'),node=document.createElement('div');node.className='notification';node.innerHTML=`<span>${icon('check',16)}</span>${escapeHTML(message)}`;root.append(node);setTimeout(()=>{node.classList.add('leaving');setTimeout(()=>node.remove(),300);},3400);
}
function wallet(){return `<span class="wallet">${icon('coin',18)}<b>${profile.coins.toLocaleString()}</b><small>G</small></span>`;}
function header(){
  return `<header class="main-header"><a class="brand" href="#" data-action="tab" data-tab="lobby" aria-label="返回大厅"><span class="brand-mark">${emblem}</span><div><strong>MIRAGE<span>®</span></strong><small>GLOBAL PEACE EMERGENCY</small></div></a><nav class="main-nav" aria-label="主要导航">${[['lobby','作战大厅'],['maps','地图选择'],['store','武器商城'],['prep','战前准备']].map(([id,name],i)=>`<button data-action="tab" data-tab="${id}" class="nav-tab ${currentTab===id?'active':''}"><span>0${i}</span>${name}${currentTab===id?'<i></i>':''}</button>`).join('')}</nav><div class="header-tools"><span class="connection"><i></i>本地行动</span>${wallet()}<button class="icon-button sound-button" data-action="sound" aria-label="${settings.sound?'关闭':'开启'}音效">${icon(settings.sound?'sound':'mute')}</button><button class="icon-button" data-action="settings" aria-label="设置">${icon('settings')}</button></div></header>`;
}
function overviewSVG(extraClass=''){
  return `<svg class="overview-map ${extraClass}" viewBox="0 0 600 440" role="img" aria-label="MIRAGE 哨所战术地图"><defs><pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0v40" fill="none" stroke="#98aa80" stroke-width=".5" opacity=".2"/></pattern><filter id="noise"><feTurbulence type="fractalNoise" baseFrequency=".065" numOctaves="3" stitchTiles="stitch"/></filter></defs><rect width="600" height="440" fill="#303c30"/><rect width="600" height="440" filter="url(#noise)" opacity=".1"/><g fill="none" stroke="#a1a281" opacity=".15"><path d="M-20 130Q150-60 350 80T640 70M-20 145Q150-45 350 95T640 85M-20 160Q150-30 350 110T640 100M-20 320Q170 470 370 300T640 370M-20 335Q170 485 370 315T640 385M-20 350Q170 500 370 330T640 400"/><ellipse cx="480" cy="180" rx="80" ry="60"/><ellipse cx="480" cy="180" rx="95" ry="75"/></g><rect width="600" height="440" fill="url(#grid)"/><path d="M290 440V82" stroke="#93957a" stroke-width="14" opacity=".5"/><path d="M290 440V82" stroke="#c7c3a1" stroke-width="1" stroke-dasharray="6 8" opacity=".5"/><path d="M161 320V70h258v250h-110m-38 0H161" fill="#6c7250" fill-opacity=".15" stroke="#b1bb8f" stroke-width="1.5" stroke-dasharray="4 3"/><g fill="#8b967a" stroke="#c2c6a4" stroke-width=".7"><path d="M196 105h48v32h-48zM324 127h38v25h-38zM332 205h49v30h-49zM185 244h28v29h-28z"/><path d="M194 161h58v49h-58z" fill="none" stroke-dasharray="3 2"/><path d="M239 286h40v8h-40zM229 275h40v8h-40zM369 277h8v31h-8zM381 277h8v31h-8zM177 145h7v28h-7zM187 145h7v28h-7zM341 90h35v10h-35z" fill="#aaa78a"/><path d="M264 308h7v7h-7zM309 308h7v7h-7zM164 73h7v7h-7zM409 73h7v7h-7z"/></g><g font-family="Arial" font-size="9" fill="#c3c8a8" letter-spacing="2"><text x="18" y="24">BASH / SECTOR 07</text><text x="18" y="423">04°18' N  ·  22°36' E</text><text x="560" y="27">N ↑</text></g><g class="map-point" data-action="intel" data-intel="hostages" transform="translate(223 183)"><circle r="18" fill="#d5be80" opacity=".1"/><rect x="-9" y="-9" width="18" height="18" fill="#dabd78"/><text y="4" text-anchor="middle" font-size="11" fill="#29352a" font-weight="bold">A</text></g><g class="map-point" data-action="intel" data-intel="bomb" transform="translate(343 155)"><rect x="-9" y="-9" width="18" height="18" fill="#dabd78"/><text y="4" text-anchor="middle" font-size="11" fill="#29352a" font-weight="bold">B</text></g><g class="map-point" data-action="intel" data-intel="exit" transform="translate(290 381)"><circle r="12" fill="none" stroke="#c7dcc0"/><path d="m0-7 5 10-5-2-5 2z" fill="#c7dcc0"/></g></svg>`;
}
function lobby(){
  const id=profile.equipped,lv=level(id);
  return `<main class="lobby"><div class="scene-vignette"></div><div class="lobby-grid"></div><section class="operation-intro"><div class="eyebrow"><i></i> GPE 特别行动 <span>CHAPTER 01</span></div><h1>禁区疑云<span>OPERATION MIRAGE</span></h1><p class="operation-location">${icon('map',14)} 萨拉 · 巴什地区 <span>04°18′N 22°36′E</span></p><p class="operation-tagline">秩序之外，真相之内。</p><p class="operation-description">潜入阿特拉斯军事禁区，揭开前哨之下的秘密。<br>将他们带回来，然后，让这里化为尘埃。</p><button class="text-button briefing-link" data-action="briefing">查看任务情报 ${icon('arrow',17)}</button><button class="operation-card" data-action="tab" data-tab="maps"><div class="operation-card-image">${overviewSVG()}<span class="map-image-corner">SECTOR 07</span><span class="map-weather">☀ 34°C <i>07:42</i></span><b class="map-card-chip">已选择</b></div><div class="operation-card-info"><span class="chapter-number">01</span><div><strong>MIRAGE 前沿哨所</strong><small>潜入 / 解救 / 爆破</small></div>${icon('chevron',18)}</div></button><div class="mission-meta"><span><i class="small-dot"></i> 单人战役</span><span>${icon('shield',13)} 标准行动</span><span>600 × 600 m</span></div></section>
  <div class="character-annotations"><span class="annotation-line"></span><small>GPE QUICK RESPONSE UNIT</small><h2>先锋 <span>VIPER</span></h2><p>突击干员 <i>/</i> ASSAULT</p><div class="operator-spec"><span>服役单位<b>全球和平应急小组</b></span><span>装备状态<b><i></i> 全部就绪</b></span></div><div class="gear-tags"><span>战术头盔</span><span>模块化防护</span><span>野战携行具</span></div></div>
  <div class="character-floor-label"><i></i><span>GPE — VIPER</span><small>第一快速反应小队</small></div>
  <aside class="loadout-card"><div class="section-micro"><span>当前装备</span><span>PRIMARY / 01</span></div><div class="loadout-weapon">${gunSVG(id)}<span class="loadout-lv">LV.${String(lv).padStart(2,'0')}</span></div><div class="weapon-card-label"><div><strong>${WEAPON_DATA[id].name}</strong><small>${WEAPON_DATA[id].type} <i>·</i> 5.56 / NATO</small></div><button class="icon-button outlined" data-action="tab" data-tab="prep" aria-label="改装武器">${icon('settings',18)}</button></div><div class="xp-track"><i style="width:${((profile.xp[id]||0)%350)/350*100}%"></i></div><p class="xp-caption">武器熟练度 <span>${(profile.xp[id]||0)%350} / 350 XP</span></p></aside>
  <section class="deploy-area"><div class="deploy-details"><span><i class="small-dot"></i> 行动已就绪</span><span>基础奖励 ${icon('coin',12)} 800 <b>+450 XP</b></span></div><button class="deploy-button" data-action="deploy" ${gameReady?'':'disabled'}><span class="deploy-icon">${icon('target',27)}</span><span><strong>${gameReady?'开始行动':'正在载入战区'}</strong><small>DEPLOY TO MIRAGE</small></span><span class="deploy-arrow">${gameReady?icon('arrow',26):'<i class="spinner"></i>'}</span></button><button class="cinematic-link" data-action="intro">${icon('play',12)} 观看序章 <span>THE STORY SO FAR</span></button></section>
  <section class="world-chat"><div class="chat-heading"><button data-action="chat-toggle">${icon('chat',15)} 世界频道 <span>LOCAL</span></button><div><i class="small-dot"></i> GPE 加密通信</div></div><div class="chat-body" id="chat-messages"><p><time>07:40</time><b class="system-name">指挥部</b><span>已接入行动频道，注意隐蔽。</span></p><p><time>07:41</time><b>系统</b><span>设备内频道 · 同浏览器标签页可互聊。</span></p></div><form class="chat-input" id="chat-form"><span>世界</span><input id="chat-input" aria-label="世界聊天消息" maxlength="120" placeholder="输入消息，按 Enter 发送…" autocomplete="off"><button aria-label="发送消息">${icon('arrow',16)}</button></form></section>
  <footer class="lobby-footer"><span><b>GPE</b> SECURE CONNECTION <i></i> BUILD 1.0</span><button data-action="help">${icon('help',13)} 操作指南</button></footer></main>`;
}
function panelHeader(label,title,subtitle){return `<div class="panel-title"><div><small>${label}</small><h1>${title}</h1><p>${subtitle}</p></div><button class="back-button" data-action="tab" data-tab="lobby">${icon('back',16)} 返回大厅</button></div>`;}
function mapsPanel(){return `<main class="screen-panel map-panel">${panelHeader('OPERATIONS / 01','地图选择','每一次深入禁区，都应有一个回来的理由。')}<div class="map-panel-grid"><section class="tactical-map"><div class="map-toolbar"><span><i></i> MIRAGE 战术卫星图</span><small>GPE INTELLIGENCE / 600 × 600 m</small></div>${overviewSVG('large-map')}<div class="map-legend"><span><b>A</b> 拘留区</span><span><b>B</b> 通信中枢</span><span><i>△</i> 撤离点</span><small>点击标记查看情报</small></div><div id="map-intel" class="map-intel">${icon('target',16)} 从南侧检查站进入，优先解救西侧拘留区的平民。</div></section><aside class="map-brief"><span class="chapter-label">CHAPTER 01 <i>可部署</i></span><h2>禁区疑云</h2><p class="map-subtitle">OPERATION MIRAGE</p><div class="map-facts"><span>区域<b>萨拉 · 巴什</b></span><span>环境<b>沙漠 / 稀树草原</b></span><span>敌情<b>12 名 ATLAS 安保</b></span><span>预计时长<b>8–15 分钟</b></span></div><h3>行动目标 <small>MISSION OBJECTIVES</small></h3><div class="brief-objective"><b>01</b><p>解救萨拉平民<span>找到并释放 3 名被拘禁的平民</span></p></div><div class="brief-objective"><b>02</b><p>摧毁通信中枢<span>安放炸弹，切断 ATLAS 指挥链</span></p></div><div class="brief-objective"><b>03</b><p>安全撤离<span>在倒计时内返回南侧 GPE 撤离区</span></p></div><div class="map-rewards">基础报酬 <span>${icon('coin',16)} 800 G <b>+450 武器 XP</b></span></div><button class="primary-button" data-action="deploy" ${gameReady?'':'disabled'}>部署至 MIRAGE ${icon('arrow')}</button></aside></div></main>`;}
function statBar(label,value,max=100){return `<div class="stat-row"><span>${label}</span><div><i style="width:${Math.min(value/max*100,100)}%"></i></div><b>${value}</b></div>`;}
function storePanel(){
 const selected=WEAPON_DATA[selectedWeapon],owned=profile.owned.includes(selectedWeapon);
 return `<main class="screen-panel store-panel">${panelHeader('ARSENAL / GPE SUPPLY','武器商城','完成行动，积累金币，打造你的作战风格。')}<div class="store-toolbar"><div class="filter-tabs">${[['all','全部武器'],['rifle','突击步枪'],['smg','冲锋枪'],['dmr','精确射手']].map(([id,name])=>`<button class="${storeFilter===id?'active':''}" data-action="filter" data-filter="${id}">${name}</button>`).join('')}</div><span>你的资产 ${wallet()}</span></div><div class="store-grid"><div class="weapon-grid">${Object.entries(WEAPON_DATA).filter(([id])=>id!=='m1911'&&(storeFilter==='all'||(storeFilter==='rifle'&&['m4a1','scar'].includes(id))||(storeFilter==='smg'&&id==='vector')||(storeFilter==='dmr'&&id==='mk14'))).map(([id,w])=>{const has=profile.owned.includes(id);return `<button class="weapon-shop-card ${selectedWeapon===id?'selected':''}" data-action="select-weapon" data-weapon="${id}"><div class="shop-card-top"><span>${w.type}</span>${profile.equipped===id?'<b>已装备</b>':has?'<b class="owned-label">已拥有</b>':icon('lock',13)}</div>${gunSVG(id)}<div class="shop-card-bottom"><div><strong>${w.name}</strong><small>${id==='m4a1'?'可靠，从第一发开始。':id==='scar'?'每一发，都是决定性的。':id==='vector'?'近距离，先声夺人。':'让距离成为你的优势。'}</small></div><span>${has?'GPE 制式装备':`${icon('coin',14)} ${w.price.toLocaleString()}`}</span></div></button>`;}).join('')}</div><aside class="weapon-detail"><div class="section-micro"><span>武器档案</span><span>GPE ARSENAL</span></div><h2>${selected.name}</h2><p>${selected.type} / ${selectedWeapon==='scar'?'7.62':selectedWeapon==='vector'?'.45 ACP':selectedWeapon==='mk14'?'7.62':'5.56'} NATO</p><div class="weapon-blueprint">${gunSVG(selectedWeapon)}<span>FIELD-TESTED / MIL-SPEC</span></div><div class="weapon-stats">${statBar('伤害',selected.damage)}${statBar('射速',selected.rpm,1100)}${statBar('稳定',Math.round(100-selected.recoil*1600))}${statBar('射程',selected.range,320)}</div><div class="weapon-detail-meta"><span>弹匣容量<b>${selected.mag} 发</b></span><span>换弹时间<b>${selected.reload}s</b></span><span>武器等级<b>LV.${String(level(selectedWeapon)).padStart(2,'0')}</b></span></div><button class="primary-button" data-action="${owned?'equip-weapon':'buy-weapon'}" data-weapon="${selectedWeapon}" ${profile.equipped===selectedWeapon?'disabled':''}>${profile.equipped===selectedWeapon?'当前已装备':owned?'装备武器':`${icon('coin',17)} ${selected.price.toLocaleString()} · 购买武器`}${profile.equipped!==selectedWeapon?icon('arrow',18):icon('check',18)}</button><small class="purchase-note">金币通过完成任务与击杀获得 · 本地自动存档</small></aside></div></main>`;
}
function prepPanel(){
 const id=profile.equipped,lv=level(id),mods=profile.mods[id]||{};
 return `<main class="screen-panel prep-panel">${panelHeader('LOADOUT / WEAPON WORKSHOP','战前准备','每一个细节，都会在战场上给你答案。')}<div class="prep-layout"><aside class="prep-inventory"><div class="section-micro">主武器 <span>PRIMARY</span></div>${profile.owned.map(w=>`<button class="inventory-weapon ${id===w?'selected':''}" data-action="equip-weapon" data-weapon="${w}"><span>${WEAPON_DATA[w].name}<small>LV.${String(level(w)).padStart(2,'0')}</small></span>${gunSVG(w)}</button>`).join('')}<div class="section-micro secondary-title">副武器 <span>SECONDARY</span></div><div class="inventory-weapon secondary"><span>M1911<small>制式配发</small></span>${gunSVG('m1911')}</div><button class="text-button" data-action="tab" data-tab="store">前往武器商城 ${icon('arrow',16)}</button></aside><section class="weapon-inspect"><div class="inspect-title"><h2>${WEAPON_DATA[id].name}</h2><p>${WEAPON_DATA[id].type} <span>LV.${String(lv).padStart(2,'0')}</span></p></div><div class="inspect-guide"><span>01 — GPE ARMORY</span><small>按住并拖动以旋转武器</small><span>FIELD READY</span></div><div class="inspect-bottom"><div class="inspect-xp"><span>武器熟练度 <b>${profile.xp[id]||0} XP</b></span><div class="xp-track"><i style="width:${((profile.xp[id]||0)%350)/350*100}%"></i></div><small>${lv===12?'已达到最高等级':`距离 LV.${String(lv+1).padStart(2,'0')} 还需 ${350-(profile.xp[id]||0)%350} XP`}</small></div><div class="mini-stats">${statBar('伤害',WEAPON_DATA[id].damage)}${statBar('稳定',Math.round(100-WEAPON_DATA[id].recoil*1600+(mods.stock||0)*3+(mods.muzzle||0)*3))}</div></div></section><aside class="mod-panel"><div class="section-micro"><span>武器改装</span><span>${Object.values(mods).filter(v=>v>0).length} / 4 SLOTS</span></div>${Object.entries(MODS).map(([key,m],i)=>`<button class="mod-slot ${lv<m.unlock?'locked':''}" data-action="mod-menu" data-slot="${key}"><span class="mod-slot-icon">${icon(lv<m.unlock?'lock':key==='optic'?'target':'settings',21)}</span><span><small>0${i+1} / ${m.en}</small><strong>${m.name}</strong><em>${mods[key]?m.items[mods[key]-1][0]:lv<m.unlock?`LV.${String(m.unlock).padStart(2,'0')} 解锁槽位`:'原厂配置'}</em></span>${icon('chevron',16)}</button>`).join('')}<p class="mod-help">通过实战获得武器经验。每 350 XP 提升 1 级，逐步解锁改装槽位与 12 款配件。</p><button class="primary-button" data-action="deploy" ${gameReady?'':'disabled'}>装备就绪 · 开始行动 ${icon('arrow',18)}</button></aside></div></main>`;
}
function sceneLighting(cinematic=false){if(!world)return;world.sun.target.position.set(0,0,cinematic?-28:35);world.sun.position.set(-65,95,cinematic?-73:-10);const r=cinematic?90:13;Object.assign(world.sun.shadow.camera,{left:-r,right:r,top:r,bottom:-r});world.sun.shadow.camera.updateProjectionMatrix();}
function renderMenu(){
 sceneLighting();
 screen='menu';app.className=`menu-ui tab-${currentTab}`;app.innerHTML=header()+(currentTab==='lobby'?lobby():currentTab==='maps'?mapsPanel():currentTab==='store'?storePanel():prepPanel())+'<div id="modal-root"></div>';
 if(lobbySoldier){lobbySoldier.root.visible=currentTab!=='prep';lobbySoldier.setWeapon(profile.equipped,profile.mods[profile.equipped]||{});}
 if(currentTab==='prep')refreshInspect();
 if(currentTab==='lobby')bindChat();
}
function refreshInspect(){if(!inspectMount)return;if(inspectWeapon){inspectMount.remove(inspectWeapon);disposeWeapon(inspectWeapon);}inspectWeapon=makeWeapon(profile.equipped,profile.mods[profile.equipped]||{});inspectWeapon.scale.setScalar(1.74);inspectWeapon.position.copy(inspectWeapon.userData.center).multiplyScalar(-inspectWeapon.scale.x);inspectMount.rotation.y=inspectAngle;inspectMount.add(inspectWeapon);}
let chatChannel;
try{chatChannel=new BroadcastChannel('mirage-world-chat');chatChannel.onmessage=e=>addChat(e.data.name,e.data.text);}catch{}
function addChat(name,text){const body=$('#chat-messages');if(!body)return;const row=document.createElement('p');const date=new Date();row.innerHTML=`<time>${date.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})}</time><b>${escapeHTML(name)}</b><span>${escapeHTML(text)}</span>`;body.append(row);while(body.children.length>12)body.firstChild.remove();body.scrollTop=body.scrollHeight;}
function bindChat(){const form=$('#chat-form');if(!form)return;form.addEventListener('submit',e=>{e.preventDefault();const input=$('#chat-input'),text=input.value.trim();if(!text)return;addChat(profile.callsign,text);chatChannel?.postMessage({name:profile.callsign,text});input.value='';audio.click();});}

function showModal(content,className=''){
 modal=className||'open';let root=$('#modal-root');if(!root){root=document.createElement('div');root.id='modal-root';app.append(root);}root.innerHTML=`<div class="modal-backdrop"><section class="modal ${className}" role="dialog" aria-modal="true"><button class="modal-close icon-button" data-action="close-modal" aria-label="关闭弹窗">${icon('close',21)}</button>${content}</section></div>`;
 root.querySelector('button:not(.modal-close),input')?.focus();
}
function closeModal(){if(modal==='pause')return;$('#modal-root')&&( $('#modal-root').innerHTML='');modal=null;}
function showBriefing(){showModal(`<div class="modal-eyebrow">CLASSIFIED / GPE EYES ONLY</div><h2>禁区之下，暗流涌动。</h2><p class="modal-lead">行动代号：MIRAGE · 萨拉共和国，巴什地区</p><div class="story-document"><p>位于非洲中部的萨拉，国土面积仅 20 万平方公里，却掌握着全球 90% 的钻石和稀土产量。部落散落在草原与荒漠之间，资源之下，是长久被忽视的生活。</p><p>军事与商业综合体巨头「阿特拉斯」已占据世界大部分基础能源。如今，他们通过收购巴什企业、租赁土地，将触手伸进了萨拉。</p><p>以「贸易保护」与「人道主义救援」为名，阿特拉斯指责当地掌权者漠视民生，声称只有自己在提供粮食与工作。伴随宣传而来的，却是不断扩张的武装部队。</p><p>有情报表明，前沿哨所 <strong>MIRAGE</strong> 内，大量萨拉人正被迫从事奴役劳动。军事禁区的铁丝网后，没有人敢靠近，更没有人知道真相。</p><p>你是全球和平应急小组 <strong>GPE</strong> 的一员。此次任务：解救被拘禁的萨拉平民，在通信中枢安放炸弹，摧毁这片区域，然后安全撤离。</p></div><div class="modal-actions"><button class="secondary-button" data-action="intro">${icon('play',15)} 观看序章</button><button class="primary-button" data-action="deploy">接受任务 ${icon('arrow',18)}</button></div>`,'briefing-modal');}
const controls=[['W A S D','行走'],['鼠标','环视'],['Space','跳跃'],['C / Ctrl','蹲下'],['Shift','静步'],['鼠标左键','开火'],['鼠标右键','开镜'],['R','装填弹药'],['1 / 2','切换主 / 副武器'],['按住 E','解救 / 安放 / 补给'],['V','切换战术观察视角'],['Esc','暂停行动']];
function helpContent(){return `<div class="modal-eyebrow">FIELD MANUAL / 01</div><h2>行动操作指南</h2><p class="modal-lead">保持冷静。短点射击。利用掩体。</p><div class="controls-grid">${controls.map(([key,label])=>`<div><kbd>${key}</kbd><span>${label}</span></div>`).join('')}</div><div class="help-note">${icon('help',18)} 靠近目标后按住 E 互动。南侧 GPE 补给箱可恢复生命与弹药。脱离交火 7 秒后生命缓慢恢复；连续 7 秒内的击杀可累加连杀分数。</div>`;}
function showSettings(){showModal(`<div class="modal-eyebrow">SYSTEM / PREFERENCES</div><h2>行动设置</h2><p class="modal-lead">找到适合你的视野与手感。</p><div class="settings-fields"><label><span>鼠标灵敏度 <b id="sensitivity-output">${settings.sensitivity.toFixed(1)}</b></span><input type="range" id="sensitivity" min=".3" max="2" step=".1" value="${settings.sensitivity}"></label><label><span>视野范围 <b id="fov-output">${settings.fov}°</b></span><input type="range" id="fov" min="65" max="100" step="1" value="${settings.fov}"></label><label class="setting-inline"><span>战场音效 <small>枪声 / 脚步 / 战术提示</small></span><input id="sound-setting" type="checkbox" ${settings.sound?'checked':''}></label><label class="setting-inline"><span>画面质量<small>低配置设备建议选择流畅</small></span><select id="quality"><option value="high" ${settings.quality==='high'?'selected':''}>高画质</option><option value="medium" ${settings.quality==='medium'?'selected':''}>流畅</option></select></label></div><button class="primary-button" data-action="save-settings">保存设置 ${icon('check',18)}</button>`,'settings-modal');$('#sensitivity').oninput=e=>$('#sensitivity-output').textContent=Number(e.target.value).toFixed(1);$('#fov').oninput=e=>$('#fov-output').textContent=`${e.target.value}°`;}
function showModMenu(slot){
 const m=MODS[slot],lv=level(profile.equipped),selected=profile.mods[profile.equipped]?.[slot]||0;
 showModal(`<div class="modal-eyebrow">GUNSMITH / ${m.en}</div><h2>${m.name}改装</h2><p class="modal-lead">当前武器 LV.${String(lv).padStart(2,'0')} · 实战经验解锁，无需额外购买</p><div class="mod-options"><button class="mod-option ${selected===0?'selected':''}" data-action="apply-mod" data-slot="${slot}" data-tier="0"><span>${icon('settings',22)}</span><div><strong>原厂配置</strong><small>GPE 标准制式组件</small></div>${selected===0?icon('check',18):''}</button>${m.items.map(([name,description],i)=>{const required=m.unlock+i*3,locked=lv<required;return `<button class="mod-option ${selected===i+1?'selected':''} ${locked?'locked':''}" data-action="apply-mod" data-slot="${slot}" data-tier="${i+1}" ${locked?'disabled':''}><span>${icon(locked?'lock':slot==='optic'?'target':'settings',22)}</span><div><strong>${name}</strong><small>${description}</small></div><em>${locked?`LV.${String(required).padStart(2,'0')}`:selected===i+1?'已装备':'已解锁'}</em></button>`;}).join('')}</div><p class="mod-help">槽位在 LV.${m.unlock} 开放，后续配件在 LV.${m.unlock+3}、LV.${m.unlock+6} 依次解锁。</p>`,'mod-modal');
}
function deploymentBrief(){
 showModal(`<div class="modal-eyebrow"><i class="small-dot"></i> READY TO DEPLOY</div><h2>先锋，该出发了。</h2><p class="modal-lead">MIRAGE 前沿哨所 · 标准行动 · ${WEAPON_DATA[profile.equipped].name}</p><div class="deploy-objectives"><div><b>A</b><span>解救 3 名平民<small>西侧拘留区</small></span></div><i>→</i><div><b>B</b><span>安放炸弹<small>通信中枢外侧</small></span></div><i>→</i><div><b>C</b><span>撤离战区<small>南侧 GPE 标记</small></span></div></div><div class="quick-controls"><span><kbd>WASD</kbd> 移动</span><span><kbd>左键</kbd> 开火</span><span><kbd>右键</kbd> 开镜</span><span><kbd>按住 E</kbd> 互动</span></div><div class="help-note">${icon('help',17)} 点击「进入行动」后鼠标将锁定到游戏。按 Esc 可暂停、重新开始或返回大厅。</div><button class="primary-button large" data-action="enter-game" ${gameReady?'':'disabled'}>${gameReady?'进入行动':'战区载入中…'} ${icon('arrow',22)}</button>`,'deploy-modal');
}

function renderHUD(){
 app.className='game-ui';app.innerHTML=`<div class="hud"><div class="hud-top-left"><div class="minimap-frame"><canvas id="minimap" width="240" height="240" aria-label="战术小地图"></canvas><span class="minimap-n">N</span><div class="minimap-cross"></div></div><div class="minimap-caption"><strong>MIRAGE</strong><span id="coordinates">0 / -48</span><i></i></div><div class="mission-panel"><div class="mission-panel-title">禁区疑云 <span>MISSION / 01</span></div><div id="mission-items"></div></div></div><div class="compass"><div class="compass-scale"><span>W</span><i>∣ · · ∣ · · ∣</i><b id="compass-direction">N</b><i>∣ · · ∣ · · ∣</i><span>E</span></div><span id="compass-heading">000°</span></div><div class="hud-top-right"><div class="hud-operation"><i class="small-dot"></i> GPE / IN OPERATION <span id="match-timer">00:00</span></div><div class="combat-stats"><span>得分 <b id="hud-score">0</b></span><span>击杀 <b id="hud-kills">0</b></span></div><div id="killfeed" class="killfeed"></div></div><div id="bomb-countdown" class="bomb-countdown"><span>撤离倒计时</span><b id="bomb-timer">01:50</b></div><div id="objective-marker" class="objective-marker"></div><div id="crosshair" class="crosshair"><i></i><i></i><i></i><i></i><b></b></div><div id="hitmarker" class="hitmarker"><i></i><i></i><i></i><i></i></div><div id="interaction" class="interaction"><kbd>E</kbd><span><small>按住互动</small><strong id="interaction-label"></strong><i><b id="interaction-progress"></b></i></span></div><div id="streak-banner" class="streak-banner"></div><div id="kill-toast" class="kill-toast"></div><div class="hud-bottom-left"><div class="health-info"><span class="health-icon">＋</span><strong id="health-value">100</strong><small>生命值</small><span class="operator-callsign">VIPER / 先锋</span></div><div class="health-track"><i id="health-fill"></i></div><div class="stance-info"><span id="stance">站立</span><small>SHIFT 静步 <i>·</i> C 蹲伏 <i>·</i> SPACE 跳跃</small></div></div><div class="hud-bottom-center"><span>GPE QUICK RESPONSE</span><small><kbd>Esc</kbd> 暂停 <i>·</i> <kbd>V</kbd> 战术观察</small></div><div class="hud-bottom-right"><div id="ammo-block" class="ammo-block"><div><strong id="hud-weapon-name">M4A1</strong><small id="hud-weapon-type">突击步枪</small></div><span id="ammo-current">30</span><i>/</i><b id="ammo-reserve">180</b></div><p id="reload-label" class="fire-mode">AUTO / 720 RPM</p><div class="hud-weapon-slots"><span class="hud-weapon-slot selected" data-weapon="${profile.equipped}"><kbd>1</kbd>${WEAPON_DATA[profile.equipped].name}</span><span class="hud-weapon-slot" data-weapon="m1911"><kbd>2</kbd>M1911</span></div></div><div id="damage-vignette" class="damage-vignette"></div><div id="tactical-board" class="tactical-board"><strong>MIRAGE / 战术情报</strong><p>剩余敌军 <b id="remaining-enemies">12</b> 人</p><p>拘留区：西北侧 · A 标记<br>通信中枢：东北侧 · B 标记<br>撤离点：入口南侧 · C 标记</p><small>再次按 Tab 关闭</small></div><button class="hud-pause-button" data-action="pause" aria-label="暂停游戏">Ⅱ</button></div><div id="modal-root"></div>`;
}
function enterGame(){closeModal();screen='game';lobbySoldier.root.visible=false;renderHUD();game.start(profile,settings);}
function showPause(){showModal(`<div class="modal-eyebrow">OPERATION PAUSED</div><h2>行动暂停</h2><p class="modal-lead">禁区疑云 · 所有行动进度已暂时保留</p><div class="pause-stats"><span>击杀<b>${game.stats.kills}</b></span><span>得分<b>${game.score}</b></span><span>平民<b>${game.stats.hostages} / 3</b></span></div><div class="pause-buttons"><button class="primary-button" data-action="resume">继续行动 ${icon('play',17)}</button><button class="secondary-button" data-action="restart">重新开始 ${icon('reload',17)}</button><button class="secondary-button" data-action="return-lobby">返回主界面 ${icon('back',17)}</button></div><small class="pause-note">重新开始或返回大厅会结束本次行动，未结算的奖励不会保存。</small>`,'pause');}
let outro=null;
function onMissionFinished(result){
 if(!result.success){finishMission(result);return;}
 screen='outro';lobbySoldier.root.visible=false;sceneLighting(true);
 const group=new THREE.Group();group.position.set(23,0,-59);world.scene.add(group);
 const particles=[];
 for(let i=0;i<34;i++){
  const material=new THREE.MeshBasicMaterial({color:i<13?'#e5a248':'#595b45',transparent:true,opacity:i<13?.9:.65,depthWrite:false});
  const mesh=new THREE.Mesh(new THREE.IcosahedronGeometry(.8,1),material);mesh.position.set((Math.random()-.5)*5,1+Math.random()*2,(Math.random()-.5)*5);group.add(mesh);
  particles.push({mesh,velocity:new THREE.Vector3((Math.random()-.5)*8,3+Math.random()*8,(Math.random()-.5)*8),fire:i<13});
 }
 const light=new THREE.PointLight('#fbd297',120,100);light.position.y=5;group.add(light);
 const ring=new THREE.Mesh(new THREE.RingGeometry(.9,1.1,64),new THREE.MeshBasicMaterial({color:'#c8b58a',transparent:true,opacity:.6,side:THREE.DoubleSide,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.position.y=.2;group.add(ring);
 outro={time:0,group,particles,light,ring,result};audio.shot();audio.tone(55,2.4,'triangle',.8,18);
 app.className='intro-ui';app.innerHTML=`<div class="cinematic outro"><div class="cinematic-top"><span>${emblem} GPE QUICK RESPONSE</span><b>EXTRACTION CONFIRMED</b></div><div class="cinematic-chapter"><span>OPERATION MIRAGE / COMPLETE</span><h1>他们自由了。</h1></div><div class="cinematic-subtitle">「先锋，撤离确认。通信中枢已摧毁。所有平民安全，任务完成。」</div></div>`;
}
function finishMission(result){
 const {coins,xp}=missionRewards(result);
 const previous=level(result.weaponId);profile.coins+=coins;profile.xp[result.weaponId]=(profile.xp[result.weaponId]||0)+xp;profile.kills+=result.kills;if(result.success)profile.missions++;save();
 screen='result';currentTab='lobby';lobbySoldier.root.visible=true;world.scene.fog.density=.012;sceneLighting();
 const lv=level(result.weaponId),mins=Math.floor(result.elapsed/60),secs=Math.floor(result.elapsed%60).toString().padStart(2,'0');
 app.className='result-ui';app.innerHTML=`<div class="result-screen"><div class="result-topline">GPE AFTER ACTION REPORT <span>OPERATION MIRAGE / 01</span></div><div class="result-title"><span>${icon(result.success?'shield':'target',46)}</span><small>${result.success?'MISSION ACCOMPLISHED':'OPERATION ENDED'}</small><h1>${result.success?'行动完成':'行动结束'}</h1><p>${escapeHTML(result.reason)}</p></div><div class="result-summary"><div><span>作战得分</span><b>${result.score.toLocaleString()}</b></div><div><span>确认击杀</span><b>${result.kills}<small> / 12</small></b></div><div><span>爆头击杀</span><b>${result.headshots}</b></div><div><span>命中率</span><b>${result.shots?Math.round(result.hits/result.shots*100):0}<small>%</small></b></div><div><span>行动用时</span><b>${mins}:${secs}</b></div></div><div class="result-rewards"><div>${icon('coin',25)}<span>行动报酬<strong>+${coins.toLocaleString()} G</strong></span></div><div>${icon('target',25)}<span>${WEAPON_DATA[result.weaponId].name} 熟练度<strong>+${xp} XP</strong></span></div><div class="result-level"><span>LV.${String(lv).padStart(2,'0')}</span><p>${lv>previous?`等级提升 · 解锁新的改装选择`:'继续行动以解锁武器配件'}<small>${(profile.xp[result.weaponId]||0)%350} / 350 XP</small></p></div></div><div class="result-actions"><button class="secondary-button" data-action="restart">${icon('reload',18)} 再次行动</button><button class="primary-button" data-action="return-lobby">返回大厅 ${icon('arrow',20)}</button></div><small class="result-save">${icon('check',13)} 金币与武器经验已自动保存至此设备</small></div><div id="modal-root"></div>`;
}

const storyShots=[
 {label:'2031 / SARA REPUBLIC',title:'富饶之地，沉默之国。',text:'非洲中部，萨拉。20 万平方公里的土地，孕育着全球 90% 的钻石与稀土产量。',from:[108,42,110],to:[75,29,48],look:[0,0,-25]},
 {label:'ATLAS / CORPORATE EXPANSION',title:'他们带着契约而来。',text:'阿特拉斯，掌控世界能源的军事商业巨头。以收购企业、租赁土地之名，进入资源丰富的巴什地区。',from:[42,5,25],to:[24,3,24],look:[18,1,-12]},
 {label:'TRADE PROTECTION / A FALSE PROMISE',title:'以救援之名，筑起高墙。',text:'粮食、工作、人道主义——承诺背后，武装力量不断增加。铁丝网划出的边界，逐渐吞没了当地人的生活。',from:[-7,2.6,25],to:[3,3.8,19],look:[0,3,16]},
 {label:'MIRAGE / RESTRICTED AREA',title:'禁区里，没有自由。',text:'情报显示，大量萨拉人正被囚禁于 MIRAGE 前沿哨所，被迫劳动。没有人敢靠近这片军事禁区。',from:[-10,6,-14],to:[-18,4.8,-23],look:[-26,1,-35]},
 {label:'GPE / YOUR MISSION',title:'把他们带回来。',text:'你是全球和平应急小组的一员。潜入哨所，解救平民，在通信中枢安放炸弹。摧毁这里，然后安全撤离。',from:[39,15,-39],to:[30,9,-45],look:[23,3,-65]},
];
let cinematic=null,recording=null;
function playIntro(record=false,deployAfter=false){
 closeModal();screen='intro';lobbySoldier.root.visible=false;
 cinematic={time:0,length:32,deployAfter,record,lastIndex:-1};
 app.className='intro-ui';app.innerHTML=`<div class="cinematic"><div class="cinematic-top"><span>${emblem} GPE INTELLIGENCE</span><b>机密档案 / MIRAGE</b></div><div class="cinematic-chapter"><span id="story-label"></span><h1 id="story-title"></h1></div><div class="cinematic-subtitle" id="story-text"></div><div class="cinematic-bottom"><span id="story-number">01 / 05</span><div class="cinematic-track"><i id="story-progress"></i></div><button data-action="${record?'cancel-recording':'record-intro'}">${icon(record?'close':'download',14)} ${record?'取消录制':'导出剧情短片'}</button><button data-action="skip-intro">跳过序章 ${icon('chevron',16)}</button></div>${record?'<div class="recording-indicator"><i></i> 正在录制剧情短片 · 32 秒后自动下载</div>':''}</div>`;
 world.scene.fog.density=.0038;sceneLighting(true);
 if(game){game.dynamic.visible=true;game.avatar.root.visible=false;game.enemies.forEach((e,i)=>{e.root.visible=true;e.root.position.copy(e.spawn);e.root.rotation.set(0,i*.7,0);});game.civilians.forEach((c,i)=>{c.root.visible=true;c.root.position.set(-28+i*2.1,0,-35+(i%2)*1.2);});}
 if(record)startRecording();
}
function startRecording(){
 if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream){notify('此浏览器不支持录制，可直接观看实时剧情。');return;}
 const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;const ctx=canvas.getContext('2d');
 let mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(x=>MediaRecorder.isTypeSupported(x));
 try{const stream=canvas.captureStream(30),recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:4500000}),chunks=[];
 recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};recorder.onstop=()=>{stream.getTracks().forEach(t=>t.stop());if(!recording?.cancelled){const blob=new Blob(chunks,{type:mime}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='MIRAGE-禁区疑云-序章.webm';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);notify('剧情短片已导出为 WebM 视频');}recording=null;};
 recording={canvas,ctx,recorder,cancelled:false};recorder.start(1000);
 }catch{notify('无法启动录制，请直接观看实时序章。');}
}
function recordFrame(shot){if(!recording)return;const {ctx,canvas}=recording;ctx.drawImage(renderer.domElement,0,0,1280,720);ctx.fillStyle='#0b100e';ctx.fillRect(0,0,1280,58);ctx.fillRect(0,594,1280,126);ctx.fillStyle='#e4e6d3';ctx.font='18px Arial';ctx.fillText('GPE INTELLIGENCE / OPERATION MIRAGE',48,36);ctx.font='bold 32px "Microsoft YaHei",sans-serif';ctx.fillText(shot.title,48,550);ctx.font='18px "Microsoft YaHei",sans-serif';let line='',y=635;for(const c of shot.text){if(ctx.measureText(line+c).width>1170){ctx.fillText(line,48,y);line=c;y+=30;}else line+=c;}ctx.fillText(line,48,y);ctx.fillStyle='#c5be92';ctx.fillRect(0,716,1280*cinematic.time/cinematic.length,4);}
function endIntro(){const after=cinematic?.deployAfter;if(recording&&recording.recorder.state==='recording')recording.recorder.stop();cinematic=null;if(game)game.dynamic.visible=false;profile.seenIntro=true;save();renderMenu();world.scene.fog.density=.012;if(after)deploymentBrief();}

document.addEventListener('click',e=>{
 const button=e.target.closest('[data-action]');if(!button||button.disabled)return;const a=button.dataset.action;
 if(button.tagName==='A')e.preventDefault();audio.click();
 if(a==='tab'){closeModal();currentTab=button.dataset.tab;renderMenu();}
 if(a==='briefing')showBriefing();
 if(a==='help')showModal(helpContent(),'help-modal');
 if(a==='settings')showSettings();
 if(a==='sound'){settings.sound=!settings.sound;audio.init();audio.volume(settings.sound);save();if(screen==='menu')renderMenu();}
 if(a==='close-modal')closeModal();
 if(a==='chat-toggle')$('.world-chat')?.classList.toggle('collapsed');
 if(a==='deploy'){if(!gameReady)return;audio.init();if(!profile.seenIntro)playIntro(false,true);else deploymentBrief();}
 if(a==='enter-game')enterGame();
 if(a==='intro')playIntro(false,false);
 if(a==='record-intro')playIntro(true,cinematic?.deployAfter||false);
 if(a==='cancel-recording'){if(recording){recording.cancelled=true;recording.recorder.stop();}endIntro();}
 if(a==='skip-intro')endIntro();
 if(a==='filter'){storeFilter=button.dataset.filter;renderMenu();}
 if(a==='select-weapon'){selectedWeapon=button.dataset.weapon;renderMenu();}
 if(a==='buy-weapon'){const id=button.dataset.weapon,w=WEAPON_DATA[id],purchase=purchaseWeapon(profile,id,WEAPON_DATA);if(!purchase.ok){if(purchase.reason==='funds')notify(`金币不足，还需 ${purchase.missing.toLocaleString()} G。完成行动可获得金币。`);return;}save();notify(`${w.name} 已加入武器库`);renderMenu();}
 if(a==='equip-weapon'){const id=button.dataset.weapon;if(!profile.owned.includes(id))return;profile.equipped=id;selectedWeapon=id;save();renderMenu();notify(`已装备 ${WEAPON_DATA[id].name}`);}
 if(a==='mod-menu')showModMenu(button.dataset.slot);
 if(a==='apply-mod'){const slot=button.dataset.slot,tier=Number(button.dataset.tier);if(tier&&level(profile.equipped)<MODS[slot].unlock+(tier-1)*3)return;profile.mods[profile.equipped]||={};profile.mods[profile.equipped][slot]=tier;save();closeModal();renderMenu();notify(tier?`已安装 ${MODS[slot].items[tier-1][0]}`:'已恢复原厂配置');}
 if(a==='intel'){const intel={hostages:'A / 西侧拘留区：3 名平民被关押于遮阳棚下。从东侧缺口进入。',bomb:'B / 通信中枢：完成解救后，在建筑南侧电力面板安放炸弹。',exit:'C / GPE 撤离点：南侧入口外的圆形信标，爆破启动后 110 秒内抵达。'};$('#map-intel').innerHTML=icon('target',16)+intel[button.dataset.intel];}
 if(a==='save-settings'){settings.sensitivity=Number($('#sensitivity').value);settings.fov=Number($('#fov').value);settings.sound=$('#sound-setting').checked;settings.quality=$('#quality').value;audio.volume(settings.sound);renderer.setPixelRatio(Math.min(devicePixelRatio,settings.quality==='high'?1.65:1));renderer.shadowMap.enabled=settings.quality==='high';save();closeModal();notify('设置已保存');}
 if(a==='pause')game.pause();
 if(a==='resume'){$('#modal-root').innerHTML='';modal=null;game.resume();}
 if(a==='restart'){game.stop();modal=null;enterGame();}
 if(a==='return-lobby'){game.stop();modal=null;currentTab='lobby';world.scene.fog.density=.012;renderMenu();}
});
document.addEventListener('keydown',e=>{if(e.code==='Escape'&&screen==='intro')endIntro();else if(e.code==='Escape'&&modal&&modal!=='pause')closeModal();});
let dragging=false,lastDrag=0,inspectAngle=-1.17;
document.addEventListener('mousedown',e=>{if(currentTab==='prep'&&screen==='menu'&&!modal&&e.clientX>innerWidth*.25&&e.clientX<innerWidth*.72&&e.clientY>190&&e.clientY<innerHeight-170){dragging=true;lastDrag=e.clientX;}});
document.addEventListener('mousemove',e=>{if(dragging&&inspectWeapon){inspectAngle+=(e.clientX-lastDrag)*.008;lastDrag=e.clientX;}});document.addEventListener('mouseup',()=>dragging=false);

let previous=performance.now(),globalTime=0;
function frame(now){
 requestAnimationFrame(frame);const dt=Math.min((now-previous)/1000,.05);previous=now;globalTime+=dt;
 if(!renderer||!world)return;
 if(screen==='game') {game.update(dt,globalTime);renderer.render(world.scene,game.camera);}
 else if(screen==='outro'&&outro){
  outro.time+=dt;
  lobbyCamera.fov=53;lobbyCamera.position.set(39+Math.sin(globalTime*40)*Math.max(0,.1-outro.time*.03),22,24);lobbyCamera.lookAt(12,1,-48);lobbyCamera.updateProjectionMatrix();
  for(const p of outro.particles){p.mesh.position.addScaledVector(p.velocity,dt);p.mesh.scale.setScalar(1+outro.time*(p.fire?2.2:3));p.mesh.material.opacity=Math.max(0,(p.fire?.9:.65)-outro.time*(p.fire?.27:.08));p.mesh.rotation.y+=dt*.5;}
  outro.light.intensity=120*Math.exp(-outro.time*2);outro.ring.scale.setScalar(1+outro.time*20);outro.ring.material.opacity=Math.max(0,.6-outro.time*.2);renderer.render(world.scene,lobbyCamera);
  if(outro.time>3.8){const result=outro.result;world.scene.remove(outro.group);outro.group.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose();}});outro=null;finishMission(result);}
 }
 else if(screen==='intro'&&cinematic){
  cinematic.time+=dt;const portion=cinematic.time/cinematic.length,index=Math.min(4,Math.floor(portion*5)),shot=storyShots[index],t=(portion*5)%1,s=t*t*(3-2*t);
  lobbyCamera.position.fromArray(shot.from).lerp(new THREE.Vector3(...shot.to),s);lobbyCamera.lookAt(...shot.look);lobbyCamera.fov=53;lobbyCamera.updateProjectionMatrix();
  if(index!==cinematic.lastIndex){cinematic.lastIndex=index;$('#story-label').textContent=shot.label;$('#story-title').textContent=shot.title;$('#story-text').textContent=shot.text;$('#story-number').textContent=`0${index+1} / 05`;$('.cinematic-chapter').classList.remove('animate-in');void $('.cinematic-chapter').offsetWidth;$('.cinematic-chapter').classList.add('animate-in');}
  $('#story-progress').style.width=`${portion*100}%`;game?.enemies.forEach(e=>e.soldier.animate(dt,globalTime+e.phase,false));renderer.render(world.scene,lobbyCamera);recordFrame(shot);if(cinematic.time>=cinematic.length)endIntro();
 }else if(screen==='menu'&&currentTab==='prep'&&inspectScene){
  inspectMount.rotation.y=damp(inspectMount.rotation.y,inspectAngle+Math.sin(globalTime*.3)*.05,10,dt);renderer.render(inspectScene,inspectCamera);
 }else{
  lobbyCamera.fov=34;lobbyCamera.position.set(1.36+Math.sin(globalTime*.15)*.08,1.44,39.0);lobbyCamera.lookAt(0,1.02,35);lobbyCamera.updateProjectionMatrix();
  if(lobbySoldier)lobbySoldier.animate(dt,globalTime);
  world.dust.rotation.y=globalTime*.006;renderer.render(world.scene,lobbyCamera);
 }
}
window.addEventListener('resize',()=>{if(!renderer)return;renderer.setSize(innerWidth,innerHeight);lobbyCamera.aspect=innerWidth/innerHeight;lobbyCamera.updateProjectionMatrix();inspectCamera.aspect=innerWidth/innerHeight;inspectCamera.updateProjectionMatrix();game?.resize();});

async function init(){
 app.innerHTML=`<div class="boot-screen"><span class="boot-emblem">${emblem}</span><strong>MIRAGE</strong><p>正在建立 GPE 安全连接</p><div><i></i></div><small>LOADING TACTICAL ENVIRONMENT</small></div>`;
 try{
 renderer=makeRenderer($('#world'));if(settings.quality==='medium'){renderer.setPixelRatio(1);renderer.shadowMap.enabled=false;}
 world=createWorld({lobby:true});lobbyCamera=new THREE.PerspectiveCamera(34,innerWidth/innerHeight,.08,WORLD_FAR);
 inspectScene=new THREE.Scene();inspectMount=new THREE.Group();inspectMount.position.y=.34;inspectScene.add(inspectMount);
 const back=document.createElement('canvas');back.width=back.height=512;const paint=back.getContext('2d');const gradient=paint.createRadialGradient(256,256,18,256,256,348);
 gradient.addColorStop(0,'#2d4137');gradient.addColorStop(.58,'#1a2822');gradient.addColorStop(1,'#101813');paint.fillStyle=gradient;paint.fillRect(0,0,512,512);
 inspectScene.background=new THREE.CanvasTexture(back);inspectScene.background.colorSpace=THREE.SRGBColorSpace;inspectScene.add(new THREE.HemisphereLight('#dce7cd','#4e5642',2.4));
 const key=new THREE.DirectionalLight('#fff1d3',3.2);key.position.set(-2,4,3);inspectScene.add(key);const rim=new THREE.PointLight('#b4d1be',8);rim.position.set(2,2,-2);inspectScene.add(rim);
 const environmentScene=new RoomEnvironment(),pmrem=new THREE.PMREMGenerator(renderer),environment=pmrem.fromScene(environmentScene,.04).texture;world.scene.environment=environment;world.scene.environmentIntensity=.42;inspectScene.environment=environment;inspectScene.environmentIntensity=.8;environmentScene.dispose();pmrem.dispose();
 inspectCamera=new THREE.PerspectiveCamera(37,innerWidth/innerHeight,.05,100);inspectCamera.position.set(.1,1.15,3.4);inspectCamera.lookAt(0,.3,0);
 requestAnimationFrame(frame);
 lobbySoldier=await makeSoldier({weapon:profile.equipped,attachments:profile.mods[profile.equipped]||{}});lobbySoldier.root.position.set(0,0,35);lobbySoldier.root.rotation.y=.22;world.scene.add(lobbySoldier.root);
 const fill=new THREE.PointLight('#dbe6d2',16,9);fill.position.set(2,2.8,38);world.scene.add(fill);const edge=new THREE.PointLight('#f7c181',8,7);edge.position.set(-1,2.8,33.3);world.scene.add(edge);
 renderMenu();game=new Game(world,renderer,audio,{notify,pause:showPause,finish:onMissionFinished});await game.prepare();gameReady=true;if(screen==='menu')renderMenu();
 }catch(error){console.error(error);app.innerHTML=`<div class="boot-screen error-screen"><strong>MIRAGE</strong><h2>战区载入未完成</h2><p>请使用支持 WebGL 2 的现代浏览器，并确认硬件加速已开启。</p><pre>${escapeHTML(error.message)}</pre><button class="primary-button" onclick="location.reload()">重新连接</button></div>`;}
}
init();
