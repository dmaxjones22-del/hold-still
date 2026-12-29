// The player's pockets and the inventory bar. Fuses and the flashlight never take a slot.
export const INVENTORY_SIZE = 3;

export const BATTERY_CHARGE = 0.5;
export const ADRENALINE_SECONDS = 4;
export const NOISEMAKER_SECONDS = 6;
export const NOISEMAKER_RADIUS = 60;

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
};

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
  position: relative; width: 84px; height: 68px; padding: 9px 4px 4px;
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
