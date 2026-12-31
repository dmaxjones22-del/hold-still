// Shared banish helpers for wildcard mini-games outs.
import { Sounds, cry } from './sounds.js';

export const BANISH_NAMES = {
  hunger: 'The Hunger',
  faceless: 'The Faceless',
  tenant: 'The Tenant',
  warden: 'The Warden',
  collector: 'The Collector',
  hostess: 'The Hostess',
  hush: 'The Hush',
  shadow: 'The Second Shadow',
  puppeteer: 'The Puppeteer',
  swarm: 'The Swarm',
  caller: 'The Caller',
  reflection: 'The Reflection',
  illusioner: 'The Illusioner',
  llorona: 'La Llorona',
  kuchisake: 'Kuchisake-onna',
  domovoi: 'The Domovoi',
  hungryghost: 'The Hungry Ghost',
  banshee: 'The Banshee',
  krasue: 'The Krasue',
  jorogumo: 'The Jorogumo',
  kappa: 'The Kappa',
};

/** Short sting + HUD line. Co-op host also queues a snapshot event. */
export function announceBanish(game, kind) {
  const name = BANISH_NAMES[kind] ?? kind;
  const line = `Banished: ${name}`;
  const dummy = { x: game.player?.x ?? 0, z: game.player?.z ?? 0, audio: game.audio };
  try {
    Sounds.banishSting?.(game.audio, dummy, 1);
  } catch { /* audio may be cold */ }
  game.hud?.say?.(line, 3.2);
  game.coop?.tellAll?.(line, 3.2);
  return line;
}

/** Hide a banished wildcard without removing its identity from the results list. */
export function silenceWildcard(monster) {
  if (!monster) return;
  monster.banished = true;
  monster.state = 'banished';
  monster.speed = 0;
  if (monster.model?.root) monster.model.root.visible = false;
}
