// Dawn: survive until sunrise. No fetch quests; the clock is the objective.
import { everyoneOut } from './common.js';
import { between, clock } from './placement.js';
import { DAWN_SECONDS_DEFAULT, clampDawnDuration, dawnAnger, dawnProgress, dawnRestlessEvery } from './logic.js';

/** Fits inside every monster's idea of a small noise. The Crawler takes anything from 40 up for breaking glass. */
const RESTLESS_RANGE = 39;
const OMENS = [[0.5, 'It is getting restless.'], [0.8, 'The sky is turning grey. It knows.']];

export function setup(o) {
  const handicapDawn = Number(o.game.handicap?.dawnSeconds);
  const allowShort = Number.isFinite(handicapDawn) && handicapDawn > 0 && handicapDawn < DAWN_SECONDS_DEFAULT;
  o.dawnDuration = clampDawnDuration(
    Number.isFinite(handicapDawn) && handicapDawn > 0 ? handicapDawn : DAWN_SECONDS_DEFAULT,
    { allowShort },
  );
  o.dawnElapsed = 0;
  o.dawnWon = false;
  o.restlessIn = dawnRestlessEvery(0);
  o.omens = 0;
  o.game.hud.say('Stay alive until sunrise. It gets worse as the light comes.', 8);
}

export function update(o, dt) {
  const { game } = o;
  o.dawnElapsed += dt;
  const progress = dawnProgress(o.dawnElapsed, o.dawnDuration);
  game.monster.anger = Math.max(game.monster.anger, dawnAnger(progress));
  if (OMENS[o.omens] && progress >= OMENS[o.omens][0]) game.announce(OMENS[o.omens++][1], 4);

  o.restlessIn -= dt;
  if (o.restlessIn <= 0) {
    o.restlessIn = dawnRestlessEvery(progress);
    comeCloser(game);
  }

  if (progress < 1) return;
  o.dawnWon = true;
  everyoneOut(o);
  game.look.tint.setRGB(1, 0.72, 0.35);
}

/** Draws it to somewhere near one of the survivors, but not right on top of them. */
function comeCloser({ coop, level, monster, player }) {
  const party = coop?.active ? coop.livingSurvivors() : [player];
  const near = party[Math.floor(Math.random() * party.length)];
  if (!near) return;
  const spots = level.floor.filter((cell) => between(cell, near) > 4 && between(cell, near) < 9);
  const spot = spots[Math.floor(Math.random() * spots.length)];
  if (spot) monster.hear(spot.x, spot.z, RESTLESS_RANGE);
}

/** The exit stays shut. Only the sunrise ends it. */
export const canEscape = () => false;

export const ending = () => ['Sunrise', 'The dark lets go, for now. You made it to dawn.'];

export function snapshot(o) {
  return { dawnElapsed: o.dawnElapsed, dawnDuration: o.dawnDuration, dawnWon: o.dawnWon };
}

export function applySnapshot(o, state) {
  o.dawnElapsed = state.dawnElapsed;
  o.dawnDuration = state.dawnDuration;
  o.dawnWon = state.dawnWon;
}

export function hud(o) {
  const late = dawnProgress(o.dawnElapsed, o.dawnDuration) > 0.75;
  return {
    title: 'Dawn',
    lines: [`<span class="line ${late ? 'warn' : ''}">Sunrise in ${clock(o.dawnDuration - o.dawnElapsed)}</span>`],
  };
}

export function hudState(o) {
  return {
    dawnLeft: Math.max(0, o.dawnDuration - o.dawnElapsed),
    dawnProgress: dawnProgress(o.dawnElapsed, o.dawnDuration),
    dawnWon: o.dawnWon,
  };
}
