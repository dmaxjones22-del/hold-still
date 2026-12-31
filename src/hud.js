// On-screen info. Only touches the DOM when a value actually changes.
import { FUSES_NEEDED } from './world.js';
import { InventoryHud } from './inventory.js';
import { staminaRatio } from './stamina.js';

const $ = (selector) => document.querySelector(selector);

export class Hud {
  constructor() {
    this.root = $('#hud');
    this.shown = {};
    this.messageLeft = 0;
    this.inventory = new InventoryHud(this.root);
  }

  setVisible(visible) {
    this.root.classList.toggle('hidden', !visible);
  }

  /** Shows a line of text for a few seconds. */
  say(text, seconds) {
    this.messageLeft = seconds;
    this.set('message', text, () => { $('#message').textContent = text; });
  }

  /** Draws "[E] Take fuse" with the E as a key. Built from text, because a prompt can hold another player's name. */
  showPrompt(text) {
    const [, key, rest] = text.match(/^\[(\w)\](.*)$/) ?? [];
    if (!key) {
      $('#prompt').textContent = text;
      return;
    }
    const cap = document.createElement('kbd');
    cap.textContent = key;
    $('#prompt').replaceChildren(cap, rest);
  }

  set(key, value, apply) {
    if (this.shown[key] === value) return;
    this.shown[key] = value;
    apply(value);
  }

  update(dt, { battery, stamina, noise, installed, carried, bottles, prompt, holdStill, fidget, player }) {
    if (player) this.inventory.update(player);
    this.messageLeft -= dt;
    this.set('messageOn', this.messageLeft > 0 && !holdStill, (on) => $('#message').classList.toggle('show', on));

    this.set('battery', Math.ceil(battery * 100), (value) => {
      $('#battery').style.width = `${value}%`;
      $('#battery').classList.toggle('low', value < 30);
    });
    const staminaFill = player ? staminaRatio(player) : stamina;
    this.set('stamina', Math.ceil(staminaFill * 50), (value) => { $('#stamina').style.width = `${value * 2}%`; });
    this.set('noise', Math.ceil(noise * 50), (value) => { $('#noise').style.width = `${value * 2}%`; });
    this.set('fuses', `${installed}/${carried}`, () => {
      const pips = Array.from({ length: FUSES_NEEDED }, (_, i) => (i < installed ? 'fitted' : i < installed + carried ? 'carried' : ''));
      $('#fuses').innerHTML = pips.map((state) => `<i class="${state}"></i>`).join('');
    });
    this.set('bottles', bottles, (value) => { $('#bottles').textContent = value; });
    this.set('prompt', prompt, (text) => this.showPrompt(text));

    this.set('holdStill', holdStill, (on) => $('#hold-still').classList.toggle('show', on));
    if (holdStill) $('#hold-still').style.setProperty('--fidget', Math.min(1, fidget).toFixed(2));
  }
}
