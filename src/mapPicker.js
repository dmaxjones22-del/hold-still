// Map selection on the title screen. Changing maps reloads the page with ?map=, so the whole game starts clean.
import { DEFAULT_MAP, MAP_CHOICES, MONSTER_FOR_MAP, selectedMap } from './maps.js';

export function mountMapPicker() {
  const current = selectedMap.id;
  const style = document.createElement('style');
  style.textContent = [
    '#map-picker{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;max-width:min(600px,86vw)}',
    '#map-picker label{color:var(--dim);font-size:12px;letter-spacing:.16em;text-transform:uppercase}',
    '#map-select{padding:5px 26px 5px 10px;border:1px solid rgba(217,210,192,.45);border-radius:2px;background:#100f0d;color:var(--bone);font:inherit;font-size:15px;cursor:pointer}',
    '#map-select:focus-visible{outline:1px solid var(--amber);outline-offset:2px}',
    '#map-description{flex-basis:100%;color:var(--dim);font-size:13px;line-height:1.35}',
    '.map-return{padding:7px 18px;font-size:14px;margin:0}',
  ].join('\n');
  document.head.append(style);

  const wrapper = document.createElement('div');
  wrapper.id = 'map-picker';
  const label = document.createElement('label');
  label.htmlFor = 'map-select';
  label.textContent = 'Map';
  const select = document.createElement('select');
  select.id = 'map-select';
  for (const choice of MAP_CHOICES) {
    const option = document.createElement('option');
    option.value = choice.id;
    option.textContent = choice.name;
    select.append(option);
  }
  select.value = current;
  const description = document.createElement('p');
  description.id = 'map-description';
  description.textContent = MAP_CHOICES.find((choice) => choice.id === current).description;
  wrapper.append(label, select, description);
  document.querySelector('#start').before(wrapper);

  const go = (id) => {
    const parts = location.search.slice(1).split('&').filter((part) => {
      const key = part.split('=')[0];
      return part && key !== 'map' && key !== 'monster';
    });
    if (id !== DEFAULT_MAP) parts.push('map=' + encodeURIComponent(id));
    const home = MONSTER_FOR_MAP[id];
    if (home && home !== 'watcher') parts.push('monster=' + encodeURIComponent(home));
    const url = new URL(location.href);
    url.search = parts.join('&');
    location.assign(url.href);
  };
  select.addEventListener('change', () => go(select.value));

  // Let the player choose another map after a run, or abandon a paused one.
  for (const [panel, text] of [['#screen-end', 'Choose another map'], ['#screen-paused', 'Abandon run and choose map']]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn map-return';
    button.textContent = text;
    button.onclick = () => location.reload();
    document.querySelector(panel).append(button);
  }
}
