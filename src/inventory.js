// The player's pockets and the inventory bar. Fuses and the flashlight never take a slot.
export const INVENTORY_SIZE = 3;

export const BATTERY_CHARGE = 0.5;
export const ADRENALINE_SECONDS = 4;
export const NOISEMAKER_SECONDS = 6;
export const NOISEMAKER_RADIUS = 60;
export const SOUND_GRENADE_RANGE = 11;
export const SOUND_GRENADE_SECONDS = 9;
export const MUSIC_BOX_RANGE = 30;
export const MUSIC_BOX_SECONDS = 14;
export const FLARE_RANGE = 6;
export const FLARE_SECONDS = 16;
export const SNARE_RANGE = 1;
export const SNARE_SECONDS = 9;

const svg = (paths) => '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' + paths + '</svg>';

export const ITEMS = {
  bottle: {
    label: 'Bottle',
    marker: 'O',
    description: 'Throw to distract it',
    hint: 'Select the bottle with 1–3 or the wheel. Right-click or Q to throw. It goes where the glass breaks.',
    icon: svg('<path d="M13 3h6v7l4 6v13H9V16l4-6z"/><path d="M9 19h14v6H9zM13 6h6"/>'),
  },
  battery: {
    label: 'Battery',
    marker: 'B',
    description: 'Restores 50% flashlight charge',
    hint: 'Select the battery and use it with right-click or Q to recharge your flashlight.',
    icon: svg('<path d="M12 6V3h8v3M9 6h14v23H9z"/><path d="M17 10l-5 8h8l-5 8"/>'),
  },
  noisemaker: {
    label: 'Noisemaker',
    marker: 'N',
    fallback: 3,
    description: 'Throw to ring for 6 seconds',
    hint: 'Throw the noisemaker. It keeps ringing where it lands, and carries farther than broken glass.',
    icon: svg('<circle cx="16" cy="18" r="9"/><path d="M16 12v6l4 3M5 11a5 5 0 0 1 7-6l-3 5zM27 11a5 5 0 0 0-7-6l3 5zM9 25l-3 4M23 25l3 4"/>'),
  },
  adrenaline: {
    label: 'Adrenaline',
    marker: 'A',
    fallback: 2,
    description: '4 seconds of fast, loud running',
    hint: 'Use the adrenaline for a few seconds of fast running. It will hear you.',
    icon: svg('<path d="M8 20l12-12 4 4-12 12-5 1zM20 8l3-3M21 3l8 8M13 15l3 3M16 12l3 3M7 25l-4 4"/>'),
  },
  // Each of these is made for particular monsters, and only turns up when one of them is down there (see items.js).
  soundgrenade: {
    label: 'Sound grenade',
    description: 'Throw close to it to deafen it for ' + SOUND_GRENADE_SECONDS + ' seconds',
    hint: 'A sound grenade. Throw it near something that hunts by ear and it goes deaf. Too far away, and it only calls it.',
    icon: svg('<rect x="11" y="11" width="10" height="17" rx="3"/><path d="M13 11V7h6v4M19 7l5 3v6M11 17h10M11 22h10M5 14c-2 3-2 7 0 10M27 19c1 2 1 4 0 6"/>'),
  },
  musicbox: {
    label: 'Music box',
    description: 'Throw it. The Hollow follows the tune for ' + MUSIC_BOX_SECONDS + ' seconds',
    hint: 'A music box. Throw it away from where you are going. The Hollow hears nothing else until the tune ends.',
    icon: svg('<path d="M5 16h22v11H5zM5 16l3-7h19v7M13 23v-4l6-1v4"/><circle cx="12" cy="23" r="1.4"/><circle cx="18" cy="22" r="1.4"/>'),
  },
  flare: {
    label: 'Flare',
    description: 'Throw it. The Still One can’t move in its light',
    hint: 'A road flare. While it burns, The Still One can’t move in its light, even if you look away.',
    icon: svg('<path d="M7 27l12-12 3 3-12 12zM21 13l2-6M24 15l5-1M22 11l5-6"/>'),
  },
  snare: {
    label: 'Snare',
    description: 'Set it at your feet. It holds The Crawler for ' + SNARE_SECONDS + ' seconds',
    hint: 'A snare. Set it on the floor, keep it between you and The Crawler, and let it run across.',
    icon: svg('<path d="M4 20c2-9 22-9 24 0M4 20c2 8 22 8 24 0M8 15l2 4 3-6 3 6 3-6 3 6 2-4M8 25l2-4 3 5 3-5 3 5 3-5 2 4"/>'),
  },
  // Mission-only pickups (modes place them; no map legend letter, no auto-spawn).
  medicine: {
    label: 'Medicine',
    description: 'Deliver to the safe room',
    hint: 'Carry the medicine back to the safe room, one at a time.',
    icon: svg('<rect x="10" y="4" width="12" height="24" rx="2"/><path d="M14 10h4M16 8v8M10 18h12"/>'),
  },
  camera: {
    label: 'Camera',
    description: 'Aim at an anomaly and use to photograph',
    hint: 'Select the camera. Aim at a glowing anomaly and use it (right-click / Q). The flash is loud.',
    icon: svg('<rect x="4" y="10" width="24" height="14" rx="2"/><circle cx="16" cy="17" r="5"/><path d="M10 10l2-4h8l2 4M22 14h3"/>'),
  },
  fuel: {
    label: 'Fuel can',
    description: 'Pour into the getaway vehicle',
    hint: 'Carry the fuel can to the vehicle and use [E] to pour it in.',
    icon: svg('<path d="M8 6h12l4 4v16H8zM12 6V3h6v3M20 12h4v8"/><path d="M12 14h6"/>'),
  },
  carkeys: {
    label: 'Car keys',
    description: 'Needed to start the vehicle',
    hint: 'The car is by the exit. Put the keys in with [E].',
    icon: svg('<circle cx="12" cy="14" r="5"/><path d="M16 14h10l-2 3M22 14v5M25 14v3"/>'),
  },
};

/** Carried for a mission: delivered or aimed, never used up. */
export const isMissionItem = (kind) => ['medicine', 'camera', 'fuel', 'carkeys'].includes(kind);
export const isInventoryItem = (kind) => Object.hasOwn(ITEMS, kind ?? '');

export class Inventory {
  constructor() {
    this.reset();
  }

  reset() {
    this.slots = Array(INVENTORY_SIZE).fill(null);
    this.selected = 0;
  }

  get current() { return this.slots[this.selected]; }
  get full() { return !this.slots.includes(null); }
  count(kind) { return this.slots.filter((slot) => slot === kind).length; }

  add(kind) {
    if (!isInventoryItem(kind)) return false;
    const free = this.slots.indexOf(null);
    if (free < 0) return false;
    this.slots[free] = kind;
    if (this.current === null) this.selected = free;
    return true;
  }

  select(index) {
    if (Number.isInteger(index) && index >= 0 && index < INVENTORY_SIZE) this.selected = index;
  }

  cycle(step) {
    this.selected = (this.selected + step + INVENTORY_SIZE) % INVENTORY_SIZE;
  }

  handleAction(action) {
    if (action.startsWith('slot:')) {
      this.select(Number(action.slice(5)));
      return true;
    }
    if (action === 'slot-next' || action === 'slot-prev') {
      this.cycle(action === 'slot-next' ? 1 : -1);
      return true;
    }
    return false;
  }

  prompt(kind) {
    return this.full ? 'Inventory full — use an item first' : '[E] Take ' + ITEMS[kind].label.toLowerCase();
  }
}

const STYLE = `#inventory-hud {
  position: absolute; bottom: 22px; left: 50%; transform: translateX(-50%);
  display: flex; flex-direction: column; align-items: center; gap: 5px;
  color: var(--bone); font-size: 13px; text-shadow: 0 0 4px #000;
}
#inventory-hud .inventory-slots { display: flex; gap: 6px; }
#inventory-hud .inventory-slot {
  position: relative; width: 94px; height: 68px; padding: 9px 4px 4px;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  border: 1px solid rgba(217,210,192,.30); border-radius: 2px;
  background: rgba(5,5,5,.62); color: var(--bone);
}
#inventory-hud .inventory-slot.selected {
  border: 1.5px solid var(--amber); background: rgba(55,34,12,.72);
  box-shadow: inset 0 -2px 0 var(--amber);
}
#inventory-hud .inventory-key { position: absolute; top: 2px; left: 5px; color: var(--dim); font-size: 11px; line-height: 1; }
#inventory-hud .selected .inventory-key { color: var(--amber); }
#inventory-hud svg { width: 31px; height: 31px; margin-bottom: 2px; }
#inventory-hud .selected svg { color: var(--amber); }
#inventory-hud .inventory-empty { color: var(--dim); }
#inventory-hud .inventory-label { font-size: 12px; line-height: 1.2; white-space: nowrap; }
#inventory-hud .inventory-help { white-space: nowrap; text-shadow: 0 0 6px #000, 0 0 2px #000; }
#inventory-hud .inventory-effect { color: var(--amber); font-weight: 600; text-shadow: 0 0 6px #000, 0 0 2px #000; }
#hud #message { bottom: max(17%, 145px); }
#hud:has(#inventory-hud .inventory-effect) #message { bottom: max(17%, 168px); }
@media (max-width: 1100px) {
  #hud #message { bottom: max(17%, 250px); }
  #inventory-hud { bottom: 125px; }
}
`;

export class InventoryHud {
  constructor(root) {
    if (!document.getElementById('inventory-style')) {
      const style = document.createElement('style');
      style.id = 'inventory-style';
      style.textContent = STYLE;
      document.head.append(style);
    }
    this.root = document.createElement('div');
    this.root.id = 'inventory-hud';
    this.root.setAttribute('aria-label', 'Inventory');
    root.append(this.root);
    this.last = '';

    // Preserve the fuse display, which other modes also use.
    const old = document.getElementById('bottles');
    if (old) old.closest('.item').classList.add('hidden');

    const list = document.querySelector('#screen-title .controls');
    if (list && !list.querySelector('[data-inventory-control]')) {
      for (const entry of list.querySelectorAll('li')) {
        if (entry.textContent.includes('Throw a bottle')) entry.innerHTML = '<kbd>Right click</kbd><kbd>Q</kbd> Use selected item';
      }
      const select = document.createElement('li');
      select.innerHTML = Array.from({ length: INVENTORY_SIZE }, (_, i) => '<kbd>' + (i + 1) + '</kbd>').join('') + '<kbd>Wheel</kbd> Choose an item';
      list.append(select);
    }
  }

  update(player) {
    const inventory = player.inventory;
    const effect = player.adrenaline > 0 ? Math.ceil(player.adrenaline * 10) / 10 : 0;
    const key = JSON.stringify([inventory.slots, inventory.selected, effect]);
    if (key === this.last) return;
    this.last = key;
    const current = inventory.current;
    const slots = inventory.slots.map((kind, i) => {
      const item = isInventoryItem(kind) ? ITEMS[kind] : null;
      return '<div class="inventory-slot' + (i === inventory.selected ? ' selected' : '') + (item ? '' : ' inventory-empty') + '" data-slot="' + i + '" data-item="' + (item ? kind : '') + '">'
        + '<span class="inventory-key">' + (i + 1) + '</span>'
        + (item ? item.icon : '')
        + '<span class="inventory-label">' + (item ? item.label : 'Empty') + '</span></div>';
    }).join('');
    const help = isInventoryItem(current)
      ? ITEMS[current].description + ' &nbsp;·&nbsp; Right click / Q to use'
      : '1–' + INVENTORY_SIZE + ' / Wheel to select &nbsp;·&nbsp; Right click / Q to use';
    this.root.innerHTML = (effect > 0 ? '<div class="inventory-effect">Adrenaline ' + effect.toFixed(1) + 's</div>' : '')
      + '<div class="inventory-help">' + help + '</div><div class="inventory-slots">' + slots + '</div>';
  }
}
