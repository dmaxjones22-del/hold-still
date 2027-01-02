// The player's pockets and the inventory bar. Fuses never take a slot.
// The flashlight has its own dedicated pocket after the general item slots.
// Twenty carryable items. An item with `uses` stays in its pocket until they run out; the rest are spent in one go.
export const INVENTORY_SIZE = 3;
/** Perk-adjusted general slots stay in this range; the flashlight is extra. */
export const MAX_GENERAL_SLOTS = 5;
export const FLASHLIGHT = 'flashlight';

export const BATTERY_CHARGE = 0.5;
export const ADRENALINE_SECONDS = 5;
export const SOUND_GRENADE_RANGE = 11;
export const SOUND_GRENADE_SECONDS = 6;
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
export const SALTS_SECONDS = 10;
export const SALTS_CLOUD_RANGE = 4;
export const SALTS_CLOUD_SECONDS = 6;
export const SALTS_CLOUD_STUN = 2;
export const SALTS_FRENZY_MIN = 14;
export const SALTS_FRENZY_MAX = 16;
export const SALTS_IMMUNE = 25;
export const SALT_LINE_SECONDS = 40;
export const SALT_LINE_RANGE = 1.5;
export const CANDLE_SECONDS = 50;
export const HAND_WARMER_SECONDS = 25;
export const FRESHENER_RANGE = 3.5;
export const FRESHENER_SECONDS = 8;
export const SMOKE_RANGE = 4;
export const SMOKE_SECONDS = 12;
export const TAPE_SECONDS = 45;
export const WEDGE_SECONDS = 35;
export const SHEET_SECONDS = 15;

const svg = (paths) => '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' + paths + '</svg>';

export const ITEMS = {
  bottle: {
    label: 'Glass Bottle',
    marker: 'O',
    description: 'Throw as a noise lure — pulls the Hollow',
    hint: 'Throw the bottle. The Hollow follows the smash. It also breaks Puppeteer strings and shatters the Faceless.',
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
    description: 'Five-second sprint burst — also refills your breath against the Tally',
    hint: 'Adrenaline gives a short sprint and fills your lungs. Use it when the Tally is close and you are out of breath.',
    icon: svg('<path d="M8 20l12-12 4 4-12 12-5 1zM20 8l3-3M21 3l8 8M13 15l3 3M16 12l3 3M7 25l-4 4"/>'),
  },
  soundgrenade: {
    label: 'Sound Grenade',
    description: 'Burst that stuns anything that can hear it and see the blast',
    hint: 'Throw a sound grenade near a listener to stun it for a few seconds. It needs a clear line to the blast. Far away, or behind a wall, the noise only calls it. Also overloads the Hush up close.',
    icon: svg('<rect x="11" y="11" width="10" height="17" rx="3"/><path d="M13 11V7h6v4M19 7l5 3v6M11 17h10M11 22h10M5 14c-2 3-2 7 0 10M27 19c1 2 1 4 0 6"/>'),
  },
  musicbox: {
    label: 'Music Box',
    marker: 'N',
    fallback: 2,
    description: 'Lures noise-seekers for ' + MUSIC_BOX_SECONDS + 's; calms the Lullaby',
    hint: 'Wind and throw the music box. Its tune pulls the Hollow, Tally and other listeners to it, keeps the Lullaby calm, and pleases La Llorona. Two close hits overload the Hush.',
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
    description: 'Self buff, wake a sleeper, or throw a pungent cloud that stuns then frenzies',
    hint: 'Use smelling salts for 10 seconds: no blinking (against the Grinner), stamina holds, and slows or drains shake off. They also wake anyone asleep from Anesthetist gas. Throw them to shatter a pungent cloud — monsters inside gag for ~2s, then frenzy for ~15s (immune to salts for ~25s after). Once per match, if you would go down with salts in a slot, they get you back up.',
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
  salt: {
    label: 'Salt',
    uses: 3,
    description: 'Pour a line spirits can’t cross; keeps the Rot back',
    hint: 'Pour salt on the floor. The Wraith can’t cross it and the Rot can’t grow over it for a while. Salt near La Llorona pleases her. Poured beside an illusion it breaks it, and beside the Illusioner it drives it out.',
    icon: svg('<path d="M10 11h12v17H10zM10 11l2-6h8l2 6M13 16h6M14 7h.1M16 8h.1M18 7h.1"/><path d="M5 28h2M25 28h2"/>'),
  },
  crowbar: {
    label: 'Crowbar',
    uses: 4,
    description: 'Swing just before it grabs you; pries locks, wedges doors, breaks glass',
    hint: 'The swing takes a moment to land and only reaches an arm’s length, so time it as something lunges. A hit knocks it back; a miss is loud. With nothing near, it pries a jammed locker, breaks a mirror or wedges a doorway.',
    icon: svg('<path d="M8 27L22 9c2-3 5-2 5 1M8 27l-2-2M22 9l-3-3M20 6l5 1"/>'),
  },
  soulcandle: {
    label: 'Soul Candle',
    uses: 2,
    description: 'Warm light that keeps the cold off and draws the Wraith to it',
    hint: 'Stand the candle on the floor. Its warmth holds the Cold One back, and the Wraith takes its flame for a soul and goes to snuff it instead of you.',
    icon: svg('<path d="M12 14h8v14h-8zM9 28h14M16 14v-3M16 3c3 3 3 5 0 8-3-3-3-5 0-8z"/>'),
  },
  handwarmer: {
    label: 'Hand Warmer',
    uses: 3,
    description: 'Keeps you warm on the move — but the Rot likes warmth too',
    hint: 'Snap the hand warmer for 25 seconds of heat that goes where you go. The Cold One won’t close in on you while it lasts. The Rot grows towards it.',
    icon: svg('<rect x="7" y="9" width="18" height="17" rx="4"/><path d="M12 22c-2-3 2-4 0-7M16 22c-2-3 2-4 0-7M20 22c-2-3 2-4 0-7M13 5h6"/>'),
  },
  airfreshener: {
    label: 'Air Freshener',
    uses: 3,
    description: 'Wipes your scent trail and confuses anything that walks in',
    hint: 'Spray it where you have walked to wipe your scent. Whatever walks into the cloud loses track of you for a few seconds.',
    icon: svg('<path d="M11 13h10v15H11zM12 13V9h8v4M14 9V6h4v3M22 7h2M24 4l2-1M24 10l2 1M11 19h10"/>'),
  },
  walkietalkie: {
    label: 'Walkie-Talkie',
    uses: 4,
    description: 'Check on your team, or listen for how close it is; exposes the Caller',
    hint: 'Key the walkie-talkie to hear where your team is. Alone, the static thickens the closer it is. If a voice has just called you, key it to check: the Caller hates being caught out.',
    icon: svg('<rect x="10" y="10" width="12" height="18" rx="2"/><path d="M13 10V3M13 14h6v4h-6zM14 22h.1M18 22h.1M16 25h.1"/>'),
  },
  sheet: {
    label: 'Old Sheet',
    uses: 3,
    description: 'Cover a mirror, hide under it while still, or slow Anesthetist gas',
    hint: 'Throw the sheet over a mirror, window or puddle to shut the Reflection out of it. Away from one, it goes over you: hold still and nothing can see you. Under it, sleeping gas builds more slowly.',
    icon: svg('<path d="M6 7c6-3 14-3 20 0v19l-4-3-3 4-3-4-3 4-3-4-4 3zM12 12c0 4-1 6-2 8M19 12c0 4 1 6 2 8"/>'),
  },
  ducttape: {
    label: 'Duct Tape',
    uses: 3,
    description: 'Tapes a doorway shut, seals a vent, patches worn gear except bandages',
    hint: 'Face a doorway to tape it shut: it slows a monster down, and you can still duck through. Up against a wall it seals the vents there. Look at the floor to patch a used-up item instead. Bandages cannot be patched.',
    icon: svg('<circle cx="14" cy="15" r="10"/><circle cx="14" cy="15" r="5"/><path d="M14 25h13v-4"/>'),
  },
  smokebomb: {
    label: 'Smoke Bomb',
    uses: 2,
    description: 'Thrown smoke hides you, wipes scent and confuses',
    hint: 'Throw a smoke bomb. Nothing sees through the smoke, scent doesn’t survive it, and anything caught inside loses you.',
    icon: svg('<circle cx="14" cy="19" r="8"/><path d="M19 13l3-3M22 10c1-3 4-3 5-1M10 19a4 4 0 0 1 4-4"/>'),
  },
  bandage: {
    label: 'Bandage',
    uses: 2,
    description: 'Gets a downed teammate straight up; steadies you and clears the Rot',
    hint: 'Use a bandage beside a downed teammate to get them up at once. On yourself it brings back your breath and cleans out the Rot. With Field Medic, a self-bandage also speeds stamina regen for a short while.',
    icon: svg('<path d="M5 20L20 5l7 7-15 15zM13 13l6 6M14 18h.1M16 16h.1M18 14h.1"/>'),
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
export const isFlashlight = (kind) => kind === FLASHLIGHT;
export const isInventoryItem = (kind) => Object.hasOwn(ITEMS, kind ?? '');
/** Index of the dedicated flashlight pocket: always just after the general slots. */
export const flashlightSlotIndex = (slots) => (slots?.length ?? INVENTORY_SIZE);
export const isFlashlightSlot = (inventory, index = inventory?.selected) =>
  Number.isInteger(index) && index === flashlightSlotIndex(inventory?.slots);

/** Drop a flashlight that was stored in a general pocket (old saves / checkpoints). */
export function stripFlashlightFromSlots(slots) {
  if (!Array.isArray(slots)) return [];
  return slots.map((kind) => (kind === FLASHLIGHT ? null : kind));
}

export function stripFlashlightFromList(kinds) {
  if (!Array.isArray(kinds)) return [];
  return kinds.filter((kind) => kind && kind !== FLASHLIGHT);
}
/** Kept in code and assets, but not given out until Max brings them back. */
export const SHELVED_ITEM_IDS = new Set(['handwarmer']);
export const itemInPlay = (kind) => isInventoryItem(kind) && !SHELVED_ITEM_IDS.has(kind);

/** How many times a pocketed item can still be used. `charges` runs alongside `slots`; a gap means it is unused. */
export const usesLeft = (slots, charges, i) => (slots[i] === null ? 0 : charges?.[i] ?? ITEMS[slots[i]]?.uses ?? 1);

/** Takes one use, emptying the pocket on the last. Returns the uses left. */
export function spendUse(slots, charges, i) {
  const left = usesLeft(slots, charges, i) - 1;
  charges[i] = left > 0 ? left : null;
  if (left <= 0) slots[i] = null;
  return Math.max(0, left);
}

export class Inventory {
  constructor() {
    this.reset();
  }

  reset() {
    this.slots = Array(INVENTORY_SIZE).fill(null);
    this.charges = Array(INVENTORY_SIZE).fill(null);
    this.selected = 0;
  }

  get flashlightIndex() { return flashlightSlotIndex(this.slots); }
  get holdingFlashlight() { return this.selected === this.flashlightIndex; }
  get current() { return this.holdingFlashlight ? FLASHLIGHT : this.slots[this.selected]; }
  get full() { return !this.slots.includes(null); }
  count(kind) { return this.slots.filter((slot) => slot === kind).length; }

  add(kind, charges = null) {
    if (isFlashlight(kind) || !isInventoryItem(kind)) return false;
    const free = this.slots.indexOf(null);
    if (free < 0) return false;
    this.slots[free] = kind;
    this.charges[free] = Number.isInteger(charges) && charges > 0 ? charges : null;
    if (!this.holdingFlashlight && this.slots[this.selected] === null) this.selected = free;
    return true;
  }

  /** Pull the selected general-slot item out. The flashlight pocket cannot be emptied this way. */
  takeSelected() {
    if (this.holdingFlashlight) return null;
    const i = this.selected;
    const kind = this.slots[i];
    if (!kind || isFlashlight(kind) || !isInventoryItem(kind)) return null;
    const charges = this.charges[i];
    this.slots[i] = null;
    this.charges[i] = null;
    return { kind, charges, slot: i };
  }

  /** Remove one instance of a kind; returns true if found. */
  consume(kind) {
    const i = this.slots.indexOf(kind);
    if (i < 0) return false;
    this.slots[i] = null;
    this.charges[i] = null;
    return true;
  }

  select(index) {
    const n = this.flashlightIndex;
    if (Number.isInteger(index) && index >= 0 && index <= n) this.selected = index;
  }

  cycle(step) {
    const n = this.flashlightIndex + 1;
    this.selected = (this.selected + step + n) % n;
  }

  handleAction(action) {
    if (action === 'slot-flashlight') {
      this.select(this.flashlightIndex);
      return true;
    }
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
  position: relative; width: 86px; height: 68px; padding: 9px 4px 4px;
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
#inventory-hud .inventory-flashlight { border-style: dashed; }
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
    old?.closest('.item')?.classList.add('hidden');

    const list = document.querySelector('#screen-title .controls');
    if (list && !list.querySelector('[data-inventory-control]')) {
      for (const entry of list.querySelectorAll('li')) {
        if (entry.textContent.includes('Throw a bottle')) entry.innerHTML = '<kbd>Right click</kbd><kbd>Q</kbd> Use selected item';
      }
      const select = document.createElement('li');
      select.innerHTML = Array.from({ length: INVENTORY_SIZE }, (_, i) => '<kbd>' + (i + 1) + '</kbd>').join('')
        + '<kbd>' + (INVENTORY_SIZE + 1) + '</kbd> Flashlight <kbd>Wheel</kbd> Choose an item';
      list.append(select);
    }
  }

  update(player) {
    const inventory = player.inventory;
    const effect = player.adrenaline > 0 ? Math.ceil(player.adrenaline * 10) / 10 : 0;
    const mirror = player.mirrorFor > 0 ? Math.ceil(player.mirrorFor * 10) / 10 : 0;
    const salts = player.saltsFor > 0 ? Math.ceil(player.saltsFor * 10) / 10 : 0;
    const key = JSON.stringify([inventory.slots, inventory.charges, inventory.selected, effect, mirror, salts, player.flashlightOn, player.battery]);
    if (key === this.last) return;
    this.last = key;
    const current = inventory.current;
    const slots = inventory.slots.map((kind, i) => {
      const item = isInventoryItem(kind) ? ITEMS[kind] : null;
      return '<div class="inventory-slot' + (i === inventory.selected ? ' selected' : '') + (item ? '' : ' inventory-empty') + '" data-slot="' + i + '" data-item="' + (item ? kind : '') + '">'
        + '<span class="inventory-key">' + (i + 1) + '</span>'
        + (item ? item.icon : '')
        + '<span class="inventory-label">' + (item ? item.label + (item.uses ? ' ×' + usesLeft(inventory.slots, inventory.charges, i) : '') : 'Empty') + '</span></div>';
    }).join('')
      + '<div class="inventory-slot inventory-flashlight' + (inventory.holdingFlashlight ? ' selected' : '') + '" data-slot="' + inventory.flashlightIndex + '" data-item="flashlight">'
      + '<span class="inventory-key">' + (inventory.flashlightIndex + 1) + '</span>'
      + ITEMS.battery.icon
      + '<span class="inventory-label">Flashlight</span></div>';
    const help = current === FLASHLIGHT
      ? 'Flashlight &nbsp;·&nbsp; Right click / Q or F to toggle'
      : isInventoryItem(current)
        ? ITEMS[current].description + ' &nbsp;·&nbsp; Right click / Q to use'
        : '1–' + (inventory.flashlightIndex + 1) + ' / Wheel to select &nbsp;·&nbsp; Right click / Q to use &nbsp;·&nbsp; X drop';
    const banners = [];
    if (effect > 0) banners.push('<div class="inventory-effect">Adrenaline ' + effect.toFixed(1) + 's</div>');
    if (salts > 0) banners.push('<div class="inventory-effect">Salts ' + salts.toFixed(1) + 's</div>');
    if (mirror > 0) banners.push('<div class="inventory-effect">Mirror ' + mirror.toFixed(1) + 's</div>');
    this.root.innerHTML = banners.join('')
      + '<div class="inventory-help">' + help + '</div><div class="inventory-slots">' + slots + '</div>';
  }
}
