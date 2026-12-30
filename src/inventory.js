// The player's pockets and the inventory bar. Fuses and the flashlight never take a slot.
// Exactly ten carryable items — each counters at least one main monster.
export const INVENTORY_SIZE = 3;

export const BATTERY_CHARGE = 0.5;
export const ADRENALINE_SECONDS = 4;
export const SOUND_GRENADE_RANGE = 11;
export const SOUND_GRENADE_SECONDS = 9;
export const MUSIC_BOX_RANGE = 30;
export const MUSIC_BOX_SECONDS = 18;
export const MUSIC_BOX_LURE = 45; // how far the tune pulls noise-seekers
export const FLARE_RANGE = 6;
export const FLARE_SECONDS = 16;
export const SNARE_RANGE = 1;
/** Seconds the trap holds a main monster before the jaws spend. */
export const SNARE_SECONDS = 3.5;
export const SNARE_WILDCARD_SECONDS = 2.5;
export const MIRROR_SECONDS = 8;
export const WORK_LAMP_RANGE = 8;
export const WORK_LAMP_SECONDS = 30;
export const SALTS_SECONDS = 20;
export const SALTS_CLOUD_RANGE = 4;
export const SALTS_CLOUD_SECONDS = 6;
export const SALTS_CLOUD_STUN = 2;
export const SALTS_FRENZY_MIN = 14;
export const SALTS_FRENZY_MAX = 16;
export const SALTS_IMMUNE = 25;

const svg = (paths) => '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' + paths + '</svg>';

export const ITEMS = {
  bottle: {
    label: 'Glass Bottle',
    marker: 'O',
    description: 'Throw as a noise lure — pulls the Watcher and the Hollow',
    hint: 'Throw the bottle. The Watcher and the Hollow follow the smash. It also breaks Puppeteer strings and shatters the Faceless.',
    icon: svg('<path d="M13 3h6v7l4 6v13H9V16l4-6z"/><path d="M9 19h14v6H9zM13 6h6"/>'),
  },
  battery: {
    label: 'Battery',
    marker: 'B',
    description: 'Refills the flashlight — keep the light on the Still One',
    hint: 'Use a battery to recharge your flashlight. The Still One freezes only while you can see it lit.',
    icon: svg('<path d="M12 6V3h8v3M9 6h14v23H9z"/><path d="M17 10l-5 8h8l-5 8"/>'),
  },
  adrenaline: {
    label: 'Adrenaline',
    marker: 'A',
    fallback: 2,
    description: 'Sprint burst — also refills your breath against the Tally',
    hint: 'Adrenaline gives a short sprint and fills your lungs. Use it when the Tally is close and you are out of breath.',
    icon: svg('<path d="M8 20l12-12 4 4-12 12-5 1zM20 8l3-3M21 3l8 8M13 15l3 3M16 12l3 3M7 25l-4 4"/>'),
  },
  soundgrenade: {
    label: 'Sound Grenade',
    description: 'Big burst — stuns the Watcher and the Hollow',
    hint: 'Throw a sound grenade near the Watcher or Hollow to stun it. Far away, the noise only calls it. Also overloads the Hush up close.',
    icon: svg('<rect x="11" y="11" width="10" height="17" rx="3"/><path d="M13 11V7h6v4M19 7l5 3v6M11 17h10M11 22h10M5 14c-2 3-2 7 0 10M27 19c1 2 1 4 0 6"/>'),
  },
  musicbox: {
    label: 'Music Box',
    marker: 'N',
    fallback: 2,
    description: 'Lures noise-seekers for ' + MUSIC_BOX_SECONDS + 's; calms the Lullaby',
    hint: 'Wind and throw the music box. Its tune pulls the Watcher, Hollow, Tally and other listeners to it, and keeps the Lullaby calm. Two close hits overload the Hush.',
    icon: svg('<path d="M5 16h22v11H5zM5 16l3-7h19v7M13 23v-4l6-1v4"/><circle cx="12" cy="23" r="1.4"/><circle cx="18" cy="22" r="1.4"/>'),
  },
  flare: {
    label: 'Flare',
    description: 'Freezes the Still One; thrown, pulls the Moth away',
    hint: 'A flare’s light freezes the Still One. Throw it to draw the Moth off you. Two burns banish the Swarm.',
    icon: svg('<path d="M7 27l12-12 3 3-12 12zM21 13l2-6M24 15l5-1M22 11l5-6"/>'),
  },
  snare: {
    label: 'Snare',
    description: 'Armed jaws on the floor — holds any monster that steps on them',
    hint: 'Set a snare on open floor. Anything that walks over it is clamped for a few seconds, then the trap is spent. The Crawler only trips floor snares and retreats afterward.',
    icon: svg('<path d="M4 20c2-9 22-9 24 0M4 20c2 8 22 8 24 0M8 15l2 4 3-6 3 6 3-6 3 6 2-4M8 25l2-4 3 5 3-5 3 5 3-5 2 4"/>'),
  },
  salts: {
    label: 'Smelling Salts',
    description: 'Self buff, or throw a pungent cloud that stuns then frenzies',
    hint: 'Use smelling salts for 20 seconds: no blinking (against the Grinner), stamina holds, and slows or drains shake off. Throw them to shatter a pungent cloud — monsters inside gag for ~2s, then frenzy for ~15s (immune to salts for ~25s after). If you are downed with salts in a slot, use them to get back up once.',
    icon: svg('<path d="M11 4h10v6l-2 4v14H13V14l-2-4zM13 8h6M14 18h4M14 22h4"/>'),
  },
  mirror: {
    label: 'Hand Mirror',
    description: 'Look behind you — holds the Grinner, exposes the Mimic',
    hint: 'Raise the mirror to watch your back and periphery. The Grinner freezes in the glass; a Mimic shows no reflection. You can also watch the Still One while walking away.',
    icon: svg('<circle cx="16" cy="14" r="9"/><path d="M10 22h12v5H10zM13 8h6M16 5v3"/>'),
  },
  worklamp: {
    label: 'Work Lamp',
    description: 'Steadies lights nearby — stops the Taxidermist; baits the Moth',
    hint: 'Place the work lamp. Within 8 m the lights stay steady for 30 seconds, so the Taxidermist cannot move. It also draws the Moth.',
    icon: svg('<path d="M10 28h12M12 28V16l4-8 4 8v12M16 8V4M11 16h10"/><circle cx="16" cy="16" r="3"/>'),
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

  /** Remove one instance of a kind; returns true if found. */
  consume(kind) {
    const i = this.slots.indexOf(kind);
    if (i < 0) return false;
    this.slots[i] = null;
    return true;
  }

  select(index) {
    const n = this.slots?.length ?? INVENTORY_SIZE;
    if (Number.isInteger(index) && index >= 0 && index < n) this.selected = index;
  }

  cycle(step) {
    const n = this.slots?.length ?? INVENTORY_SIZE;
    this.selected = (this.selected + step + n) % n;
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
    const item = ITEMS[kind];
    if (!item) return '';
    return this.full ? 'Inventory full — use an item first' : `[E] Take ${item.label} — ${item.description}`;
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
    const mirror = player.mirrorFor > 0 ? Math.ceil(player.mirrorFor * 10) / 10 : 0;
    const salts = player.saltsFor > 0 ? Math.ceil(player.saltsFor * 10) / 10 : 0;
    const key = JSON.stringify([inventory.slots, inventory.selected, effect, mirror, salts]);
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
    const banners = [];
    if (effect > 0) banners.push('<div class="inventory-effect">Adrenaline ' + effect.toFixed(1) + 's</div>');
    if (salts > 0) banners.push('<div class="inventory-effect">Salts ' + salts.toFixed(1) + 's</div>');
    if (mirror > 0) banners.push('<div class="inventory-effect">Mirror ' + mirror.toFixed(1) + 's</div>');
    this.root.innerHTML = banners.join('')
      + '<div class="inventory-help">' + help + '</div><div class="inventory-slots">' + slots + '</div>';
  }
}
