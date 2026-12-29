// The monster roster and the picker. Loaded from main.js with one line; everything else lives in this folder.
//
//   ?monster=still | hollow | crawler | listener      (listener is the original, and the default)
//
// The choice is also offered on the title screen and remembered in localStorage.
import { Monster } from '../monster.js';
import { MonsterModel } from '../monsterModel.js';
import { StillOne } from './stillOne.js';
import { Hollow } from './hollow.js';
import { Crawler } from './crawler.js';
import { CrawlerModel, HollowModel, StillOneModel } from './models.js';

export const ROSTER = [
  {
    id: 'listener',
    name: 'The Listener',
    blurb: 'Blind, and listening. Hold still and it can’t find you. The squeal and sound grenades deafen it.',
    make: (options) => new Monster({ ...options, model: new MonsterModel() }),
  },
  {
    id: 'still',
    name: 'The Still One',
    blurb: 'It only moves when you aren’t looking. Keep your eyes and your light on it. Flares hold it still.',
    make: (options) => new StillOne({ ...options, model: new StillOneModel() }),
  },
  {
    id: 'hollow',
    name: 'The Hollow',
    blurb: 'Blind, and it hears further than anything. The squeal only calls it. Use sound grenades and music boxes.',
    make: (options) => new Hollow({ ...options, model: new HollowModel() }),
  },
  {
    id: 'crawler',
    name: 'The Crawler',
    blurb: 'It travels through the vents and walls. Listen for the rattling. Glass pulls it away, snares hold it.',
    make: (options) => new Crawler({ ...options, model: new CrawlerModel() }),
  },
];

const STORE_KEY = 'holdStill.monster';

export function chosenId() {
  const asked = new URLSearchParams(location.search).get('monster');
  let saved = null;
  try { saved = localStorage.getItem(STORE_KEY); } catch {}
  const id = asked ?? saved ?? 'listener';
  return ROSTER.some((entry) => entry.id === id) ? id : 'listener';
}

/** Swaps the game's monster for another kind, keeping its place in the scene. */
export function setMonster(game, id) {
  const entry = ROSTER.find((item) => item.id === id) ?? ROSTER[0];
  const previous = game.monster;
  if (previous?.kind === entry.id) return previous;
  game.monsterLift.remove(previous.model.root);
  const monster = entry.make({ level: game.level, audio: game.audio, onCatch: (reason) => game.caught(reason) });
  monster.kind = entry.id;
  monster.anger = previous.anger ?? 0;
  game.monster = monster;
  game.monsterLift.add(monster.model.root);
  game.monsterInfo = entry;
  return monster;
}

function buildPicker(game, current) {
  const box = document.createElement('div');
  box.id = 'monster-picker';
  box.innerHTML = '<span class="picker-label">What’s down there</span><div class="picker-options"></div><p class="picker-blurb"></p>';
  const options = box.querySelector('.picker-options');
  const blurb = box.querySelector('.picker-blurb');
  const buttons = ROSTER.map((entry) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pick';
    button.dataset.monster = entry.id;
    button.textContent = entry.name;
    button.onclick = () => select(entry.id);
    options.append(button);
    return button;
  });

  function select(id, remember = true) {
    const entry = ROSTER.find((item) => item.id === id) ?? ROSTER[0];
    setMonster(game, entry.id);
    for (const button of buttons) button.classList.toggle('chosen', button.dataset.monster === entry.id);
    blurb.textContent = entry.blurb;
    if (!remember) return;
    try { localStorage.setItem(STORE_KEY, entry.id); } catch {}
    const url = new URL(location.href);
    url.searchParams.set('monster', entry.id);
    history.replaceState(null, '', url);
  }

  const start = document.querySelector('#start');
  start.before(box);
  select(current, false);

  const style = document.createElement('style');
  style.textContent = `
    #monster-picker { display: flex; flex-direction: column; gap: 4px; max-width: 600px; }
    .picker-label { color: var(--dim); font-size: 12px; letter-spacing: .16em; text-transform: uppercase; }
    .picker-options { display: flex; flex-wrap: wrap; gap: 6px; }
    .pick { padding: 5px 12px; border: 1px solid rgba(217, 210, 192, .35); border-radius: 2px; background: rgba(0, 0, 0, .48);
      color: var(--dim); font: inherit; font-size: 14px; cursor: pointer; }
    .pick:hover, .pick:focus-visible { border-color: var(--bone); color: var(--bone); outline: none; }
    .pick.chosen { border-color: var(--blood); background: rgba(163, 23, 15, .38); color: #fff; }
    .picker-blurb { color: var(--dim); font-size: 13px; min-height: 1.4em; line-height: 1.35; }
  `;
  document.head.append(style);
}

/** Called once from main.js, after the game exists and before the first frame. */
export function installMonsterPicker(game) {
  game.monster.kind = 'listener';
  const id = chosenId();
  buildPicker(game, id);
  game.monsterId = () => game.monster.kind;
  // Chase music for monsters whose HUD "coming for you" flag is deliberately off.
  const update = game.audio.update.bind(game.audio);
  game.audio.update = (dt, info) => update(dt, { ...info, chased: info.chased || Boolean(info.monster.chasing) });
}
