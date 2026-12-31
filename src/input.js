// Keyboard and mouse. Held keys live in `keys`; one-shot actions and mouse movement are reported through callbacks.

import { INVENTORY_SIZE } from './inventory.js';

const KEY_ACTIONS = { KeyE: 'interact', KeyF: 'flashlight', KeyQ: 'throw', KeyC: 'crouch' };
for (let i = 0; i < Math.min(INVENTORY_SIZE, 9); i++) {
  KEY_ACTIONS['Digit' + (i + 1)] = 'slot:' + i;
  KEY_ACTIONS['Numpad' + (i + 1)] = 'slot:' + i;
}
KEY_ACTIONS.Digit4 = 'slot-flashlight';
KEY_ACTIONS.Numpad4 = 'slot-flashlight';
const MOUSE_ACTIONS = { 0: 'burst', 2: 'throw' };
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'Space', ...Object.keys(KEY_ACTIONS)]);

export class Input {
  constructor({ onAction, onLook }) {
    this.keys = new Set();
    this.enabled = false;
    this.wheelDelta = 0;

    window.addEventListener('keydown', (e) => {
      if (!this.enabled || !GAME_KEYS.has(e.code) || e.target.matches?.('input, select, textarea')) return;
      e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (KEY_ACTIONS[e.code]) onAction(KEY_ACTIONS[e.code]);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('mousedown', (e) => {
      if (this.enabled && MOUSE_ACTIONS[e.button]) onAction(MOUSE_ACTIONS[e.button]);
    });
    window.addEventListener('mousemove', (e) => {
      if (this.enabled) onLook(e.movementX, e.movementY);
    });
    window.addEventListener('wheel', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      const delta = (e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 800 : 1);
      if (!delta) return;
      if (Math.sign(delta) !== Math.sign(this.wheelDelta)) this.wheelDelta = 0;
      this.wheelDelta += delta;
      if (Math.abs(this.wheelDelta) >= 30) {
        onAction(this.wheelDelta > 0 ? 'slot-next' : 'slot-prev');
        this.wheelDelta = 0;
      }
    }, { passive: false });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    this.wheelDelta = 0;
    this.keys.clear();
  }
}
