import { createUI } from '../../ui/index.js';
import { clock } from '../../ui/catalog.js';

const params = new URLSearchParams(location.search);
const capture = params.has('capture');
if (capture || params.has('clean')) document.body.classList.add('clean');

const images = {
  original:'./preview-assets/hospital.jpg',
  flooded:'./preview-assets/flooded.jpg',
  school:'./preview-assets/school.jpg',
  mine:'./preview-assets/mine.jpg',
  forest:'./preview-assets/flooded.jpg',
  warehouse:'./preview-assets/mine.jpg',
  hospital:'./preview-assets/hospital.jpg',
  farm:'./preview-assets/school.jpg',
  subway:'./preview-assets/flooded.jpg',
  lodge:'./preview-assets/school.jpg',
};
const ui = createUI({
  mapImages:images,
  storageKey:'holdStill.ui.preview.v1',
  freezeTimers:capture,
});
window.previewUI = ui;
let timer = 0;
let coopRun = false;
let guest = false;
const background = document.getElementById('background');
const select = document.getElementById('preview-screen');

function setBackground(map = ui.selection.map, still = false) {
  background.src = still ? './preview-assets/still.jpg' : (images[map] ?? images.original);
}

function team() {
  const values = ui.settings.values;
  return [
    { id:1, name:values.playerName === 'Survivor' ? 'Max' : values.playerName, status:'creeping', battery:.68, self:true },
    { id:2, name:'Nora', status:'hiding', battery:.43, distance:8 },
    { id:3, name:'Ellis', status:'downed', battery:.21, distance:2 },
    { id:4, name:'June', status:'active', battery:.91, distance:17 },
  ];
}

function lobby(isGuest = false) {
  guest = isGuest;
  coopRun = true;
  const me = ui.settings.values.playerName === 'Survivor' ? 'Max' : ui.settings.values.playerName;
  const players = [
    { id:1, name:isGuest ? 'Nora' : me, isHost:true },
    { id:2, name:isGuest ? me : 'Nora', isHost:false },
    { id:3, name:'Ellis', isHost:false },
  ];
  ui.hud.setChat([
    { name:'System',text:'Nora joined.' },
    { name:'Nora',text:'I’ll take the east corridor.' },
    { name:'Ellis',text:'Found this place already? Save me a battery.' },
  ]);
  ui.show('lobby');
  ui.setLobby({
    code:'K7RM',
    invite:location.origin === 'null' ? 'https://example.com/play/?room=K7RM' : location.origin + '/play/?room=K7RM',
    hostId:1,
    playerId:isGuest ? 2 : 1,
    players,
    settings:{...ui.selection},
  });
}

function hud(mode = 'solo') {
  clearInterval(timer);
  coopRun = mode !== 'solo';
  ui.hud.reset();
  const s = ui.selection;
  ui.hud.update({
    ...s,
    battery:.68, stamina:.82, noise:.18, flashlightOn:true, burstCooldown:0,
    stance:'creeping', seconds:167, installed:1, carried:1,
    inventory:{slots:['bottle','battery','noisemaker'],selected:0},
    prompt:'[E] Hide in locker',
    coop:coopRun, team:coopRun ? team() : [], room:coopRun ? ui.lobby.code === '----' ? 'K7RM' : ui.lobby.code : '',
  });
  if (mode === 'danger') {
    ui.hud.update({ holdStill:true, fidget:.58, noise:.76, stamina:.21, battery:.24, stance:'still', prompt:'', flashlightOn:true });
  }
  if (mode === 'downed') {
    const t = team();
    t[0].status = 'downed'; t[2].status = 'active';
    ui.hud.update({ localStatus:'downed', spectating:'Nora', team:t, prompt:'' });
  }
  if (mode !== 'danger' && mode !== 'downed') {
    ui.hud.say(coopRun ? 'Quiet. I think it’s on the other side of this wall.' : 'The generator is in the middle of the building.', 8);
  }
  if (coopRun) {
    ui.hud.setChat([
      {name:'Nora',text:'I’m in the locker by the stairs.'},
      {name:'Ellis',text:'I’m down. Can someone reach me?'},
    ]);
  } else ui.hud.setChat([]);
  if (mode === 'coop') {
    ui.hud.update({prompt:'Reviving Ellis… 2s',revive:{progress:.46}});
    ui.hud.notify('Fuse fitted','1 of 3 fuses installed', 'success');
  }
  if (ui.settings.values.captions) ui.hud.caption('Footsteps', 'behind you');
  setBackground(s.map);
  ui.show('hud');
}

function loading(goToHud = true, done) {
  clearInterval(timer);
  const steps = ['Preparing the building…','Placing items…','Listening…','Ready'];
  ui.setLoading({progress:0,label:steps[0],selection:{...ui.selection},tip:'Creeping is slow, but your footsteps carry much less far.'});
  setBackground();
  let p = 0;
  const finish = () => {
    if (done) done();
    else hud(coopRun ? 'coop' : 'solo');
  };
  const id = setInterval(() => {
    if (ui.screen !== 'loading') { clearInterval(id); return; }
    p = Math.min(100,p+10);
    ui.setLoading({progress:p/100,label:steps[Math.min(3,Math.floor(p/30))]});
    if (p >= 100) {
      clearInterval(id);
      if (goToHud) finish();
    }
  },140);
}

function results(escaped) {
  const h = ui.hud.state;
  const s = {...ui.selection};
  if (!h.seconds) hud(coopRun ? 'coop' : 'solo');
  const current = ui.hud.state;
  if (escaped && s.mission === 'fuses') ui.hud.update({installed:3,carried:0,powered:true});
  const data = {
    ...s, coop:coopRun, escaped,
    title:escaped ? 'You got out' : coopRun ? 'No one made it' : 'It caught you',
    note:escaped ? 'It took you ' + clock(current.seconds || 167) + '. It is still down there.' :
      coopRun ? 'Everyone was caught. It is still down there.' : 'It runs at every sound you make. Stop moving and it can’t find you.',
    seconds:current.seconds || 167,
    reason:escaped ? undefined : 'chase',
    team:coopRun ? team().map((p,i) => ({...p,status:escaped ? (i===2?'downed':'escaped') : 'downed'})) : [],
  };
  ui.showResults(data);
}

function applyPreviewSettings() {
  const v = ui.settings.values;
  background.style.filter = 'brightness(' + (v.brightness/100) + ')';
  background.style.imageRendering = v.resolution === 'native' || v.resolution === 'high' ? 'auto' : 'pixelated';
}

ui.setHandlers({
  selection:(s) => setBackground(s.map),
  solo:() => { coopRun=false; loading(); },
  host:() => { coopRun=true; loading(true,()=>lobby(false)); },
  join:({code}) => {
    if (code === '0000') { ui.toast('Room not found','danger'); return; }
    lobby(true);
    const url = new URL(ui.lobby.invite); url.searchParams.set('room',code);
    ui.setLobby({code,invite:url.href});
  },
  'start-coop':(s) => { ui.setSelection(s); coopRun=true; loading(); },
  'leave-lobby':() => { coopRun=false; ui.show('menu'); },
  pause:() => ui.show('pause'),
  resume:() => ui.show('hud'),
  restart:() => loading(),
  retry:() => loading(),
  abandon:() => { coopRun=false; ui.show('menu'); },
  'change-run':() => { ui.show('menu'); ui.show('setup',{mode:'solo'}); },
  'return-lobby':() => lobby(guest),
  'main-menu':() => { coopRun=false; ui.show('menu'); },
  chat:({text}) => ui.addChat({name:ui.settings.values.playerName || 'Survivor',text}),
  exit:() => ui.toast('In the game, this returns you to the Hold Still website.'),
  settings:applyPreviewSettings,
});

const views = [
  ['menu','Main menu'],
  ['setup','Solo setup'],
  ['coop','Co-op: host / join'],
  ['host','Co-op: host setup'],
  ['lobby','Co-op lobby'],
  ['lobby-guest','Co-op lobby (guest)'],
  ['loading','Loading'],
  ['hud','HUD: solo'],
  ['hud-coop','HUD: co-op'],
  ['hud-danger','HUD: danger'],
  ['hud-downed','HUD: downed'],
  ['hud-keycard','HUD: keycard mission'],
  ['hud-radio','HUD: radio mission'],
  ['hud-rescue','HUD: rescue mission'],
  ['pause','Pause'],
  ['settings-graphics','Settings: graphics'],
  ['settings-audio','Settings: audio'],
  ['settings-controls','Settings: controls'],
  ['settings-gameplay','Settings: gameplay'],
  ['settings-accessibility','Settings: accessibility'],
  ['howto','How to survive'],
  ['results-escape','Results: escaped'],
  ['results-death','Results: caught'],
  ['results-coop','Results: co-op'],
  ['credits','Credits'],
];
for (const [value,label] of views) select.add(new Option(label,value));

function go(view) {
  clearInterval(timer);
  setBackground();
  document.body.classList.remove('viewing');
  // Reset nested navigation so each direct preview is independent.
  if (ui.screen !== 'menu') ui.show('menu');
  if (view.startsWith('settings-')) {
    ui.show('settings',{tab:view.slice(9)});
  } else if (view === 'lobby') lobby(false);
  else if (view === 'lobby-guest') lobby(true);
  else if (view === 'host') ui.show('setup',{mode:'host'});
  else if (view === 'loading') ui.setLoading({progress:.64,label:'Placing items…',selection:{...ui.selection}});
  else if (view === 'hud') hud('solo');
  else if (view === 'hud-coop') hud('coop');
  else if (view === 'hud-danger') { hud('danger'); const t=team(); void t; }
  else if (view === 'hud-downed') hud('downed');
  else if (['hud-keycard','hud-radio','hud-rescue'].includes(view)) {
    hud('solo');
    ui.hud.update({
      mission:view.slice(4),hasCard:true,notesFound:2,code:'4 7 _',
      carryingRadio:true,survivorFollowing:true,survivorDistance:3,
      adrenaline:view === 'hud-radio' ? 2.6 : 0,
      prompt:'',
    });
    if (view === 'hud-rescue') ui.hud.say('“Please… don’t leave me.” They are making noise.',8);
  }
  else if (view === 'pause') { hud('solo'); ui.show('pause'); }
  else if (view.startsWith('results-')) {
    hud(view === 'results-coop' ? 'coop' : 'solo');
    results(view !== 'results-death');
    if (view !== 'results-death') {
      ui.showResults({...ui.result,best:167,isNewBest:true});
    }
  } else ui.show(view);
  // Clear synthetic background focus styling for clean captures.
  if (capture) ui.root.activeElement?.blur?.();
  select.value = view;
}
window.previewGo = go;
select.addEventListener('change',() => { go(select.value); select.blur(); });
document.getElementById('preview-clean').addEventListener('click',() => document.body.classList.add('clean'));
window.addEventListener('keydown',(e) => {
  if (e.key === 'F2') { e.preventDefault(); document.body.classList.toggle('clean'); }
});
ui.on('screen',({screen}) => {
  // Keep the selector roughly in sync with in-app navigation.
  const candidates = views.filter(([v]) => v === screen || v === 'hud-' + screen);
  if (screen === 'settings') select.value = 'settings-' + ui.tab;
  else if (candidates.length) select.value = candidates[0][0];
});
applyPreviewSettings();
go(views.some(([v]) => v === params.get('screen')) ? params.get('screen') : 'menu');
