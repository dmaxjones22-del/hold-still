// Dawn — survive until sunrise. No fetch quests; the clock is the objective.
import { clock, livingCount } from './common.js';
import {
  DAWN_SECONDS_DEFAULT, clampDawnDuration, dawnAnger, dawnLost, dawnProgress, dawnWon,
} from './logic.js';

export const meta = {
  id: 'dawn',
  name: 'Dawn',
  blurb: 'Survive until sunrise. The clock is ticking, and it gets hungrier as the light comes.',
};

export function setup(o, { duration = DAWN_SECONDS_DEFAULT } = {}) {
  o.dawnDuration = clampDawnDuration(duration);
  o.dawnElapsed = 0;
  o.dawnWon = false;
  o.game.hud.say('Stay alive until sunrise. It gets worse as the light comes.', 8);
}

export function update(o, dt) {
  if (o.dawnWon) return;
  o.dawnElapsed += dt;
  const progress = dawnProgress(o.dawnElapsed, o.dawnDuration);
  o.game.monster.anger = Math.max(o.game.monster.anger ?? 0, dawnAnger(progress));

  const living = livingCount(o.game);
  if (dawnLost({ elapsed: o.dawnElapsed, duration: o.dawnDuration, living })) return;
  if (!dawnWon({ elapsed: o.dawnElapsed, duration: o.dawnDuration, living })) return;

  o.dawnWon = true;
  o.exitUnlocked = true;
  // Sunrise win: no exit cell required. Co-op: anyone still standing counts as making it.
  if (o.game.coop?.active) {
    if (!o.game.coop.isHost) return;
    if (!o.game.coop.out) o.game.coop.markEscaped(o.game.coop.playerId);
    for (const remote of o.game.coop.remotes.values()) {
      if (remote.living) o.game.coop.markEscaped(remote.id);
    }
  } else {
    o.game.look.tint.setRGB(1, 0.72, 0.35);
    o.game.escape();
  }
}

export function canEscape() {
  // Dawn never uses the exit door; winning is the sunrise timer.
  return false;
}

export function ending(escaped) {
  if (!escaped) return null;
  return ['Sunrise', 'The dark lets go — for now. You made it to dawn.'];
}

export function snapshot(o) {
  return {
    dawnElapsed: o.dawnElapsed,
    dawnDuration: o.dawnDuration,
    dawnWon: o.dawnWon,
    exitUnlocked: o.exitUnlocked,
  };
}

export function applySnapshot(o, state) {
  if (!state) return;
  if (typeof state.dawnElapsed === 'number') o.dawnElapsed = state.dawnElapsed;
  if (typeof state.dawnDuration === 'number') o.dawnDuration = state.dawnDuration;
  o.dawnWon = !!state.dawnWon;
  o.exitUnlocked = !!state.exitUnlocked;
  const progress = dawnProgress(o.dawnElapsed, o.dawnDuration);
  o.game.monster.anger = Math.max(o.game.monster.anger ?? 0, dawnAnger(progress));
}

export function hud(o) {
  const left = Math.max(0, o.dawnDuration - o.dawnElapsed);
  const progress = dawnProgress(o.dawnElapsed, o.dawnDuration);
  const title = 'Dawn';
  const lines = [
    `<span class="line ${o.dawnWon ? 'done' : progress > 0.75 ? 'warn' : ''}">Sunrise in ${clock(left)}</span>`,
    `<span class="line">Stay alive. It grows restless.</span>`,
  ];
  return { title, lines, progress };
}

export function carrying(o) {
  const progress = dawnProgress(o.dawnElapsed, o.dawnDuration);
  // Three pips fill as dawn approaches.
  return [0, 1, 2].map((i) => (progress > (i + 1) / 3 ? 'fitted' : progress > i / 3 ? 'carried' : ''))
    .map((s) => `<i class="${s}"></i>`).join('');
}

export function hudState(o) {
  return {
    dawnLeft: Math.max(0, o.dawnDuration - o.dawnElapsed),
    dawnProgress: dawnProgress(o.dawnElapsed, o.dawnDuration),
    dawnWon: !!o.dawnWon,
  };
}
