// Per-monster hearing. Noise events carry a loudness (metres the Watcher would hear them).
// Effective range = loudness * mul * occlusion. Hush silences nearby noise for everyone.
// `breath` replaces `mul` for breathing, which is what the Tally hunts by.
// Occlusion (walls / closed doors / props, openings diffract): src/occlusion.js — same Level
// geometry the host and clients already share, so co-op hearing stays consistent.

import { soundOcclusion } from '../occlusion.js';
import { lookupInherited } from './families.js';

/** How far each kind hears relative to the Watcher (mul 1 = baseline). */
export const HEARING = {
  // Blind sound-hunters — farthest ears.
  watcher: { mul: 1.0, note: 'Retired baseline hearing; hunts by sound first, with poor sight up close.' },
  hollow: { mul: 1.55, note: 'Base sound-hunter. Hears further than anything; pierces thin barriers (occlusion PIERCE 1.55).' },
  patientzero: { mul: 0.32, note: 'Hears only loud sounds: sprinting and breaking glass.' },
  // Sound-aware movers.
  crawler: { mul: 0.7, note: 'Hears vents and loud lures; ignores quiet steps far away.' },
  mimic: { mul: 0.55, note: 'Listens enough to learn habits; not a pure sound-hunter.' },
  tally: { mul: 0.45, breath: 1, note: 'Breath over footsteps; still notices a nearby smash.' },
  lullaby: { mul: 0.5, note: 'Drawn to music; dull to other noise while calm.' },
  anesthetist: { mul: 0.85, note: 'Hears walking at 8 m, sprinting at 20 m, and snoring across the ward.' },
  collector: { mul: 0.5, note: 'Notices loud thefts and smashed glass nearby.' },
  tenant: { mul: 0.4, note: 'Keys and doors; short ears for footfalls.' },
  // Sight / presence based — short range only.
  still: { mul: 0.28, note: 'Mostly vision; a close smash can draw its stare.' },
  moth: { mul: 0.25, note: 'Light-hunter; barely notices sound.' },
  lantern: { mul: 0.25, note: 'Sees in the dark; barely notices sound.' },
  twins: { mul: 0.28, note: 'The Watcher twin looks; short hearing like the Still One.' },
  understudy: { mul: 0.5, note: 'Learns routes more than it listens.' },
  warden: { mul: 0.4, note: 'Seals rooms; short ears for footfalls.' },
  grinner: { mul: 0.22, note: 'Peripheral vision; short hearing.' },
  taxidermist: { mul: 0.3, note: 'Waits on flicker; hears only close noise.' },
  shadow: { mul: 0.3, note: 'Hunts light; short hearing when detached.' },
  faceless: { mul: 0.35, note: 'Copies survivors; notices nearby noise.' },
  echo: { mul: 0.35, note: 'Follows your path; short hearing.' },
  hostess: { mul: 0.4, note: 'Resets the building; hears close work.' },
  puppeteer: { mul: 0.3, note: 'Invisible handler; short hearing at the puppet.' },
  swarm: { mul: 0.2, note: 'Makes noise more than it listens.' },
  // Senses other than hearing.
  wraith: { mul: 0, note: 'Deaf. Feels souls, not sound.' },
  mourner: { mul: 0.3, note: 'Hunts by scent; wanders over to close noise.' },
  cold: { mul: 0.3, note: 'Always knows where you are; barely listens.' },
  inquisitor: { mul: 0.35, note: 'Feels iron move; short hearing.' },
  sleeper: { mul: 1, note: 'Every noise in range wakes it a little.' },
  rot: { mul: 0.5, note: 'Grows towards noise.' },
  caller: { mul: 0.35, note: 'Waits in its lair; short hearing.' },
  reflection: { mul: 0.15, note: 'Behind glass; hears almost nothing.' },
  illusioner: { mul: 0.3, note: 'Watches more than it listens.' },
  wendigo: { mul: 0.3, note: 'Hunts from a perch; short hearing.' },
  shuck: { mul: 0.22, note: 'Edge of vision; short hearing.' },
  gashadokuro: { mul: 0.2, note: 'Too big for rooms; teeth are the tell.' },
  llorona: { mul: 0.4, note: 'Weeping; hears enough to find you.' },
  kuchisake: { mul: 0.3, note: 'Asks up close.' },
  domovoi: { mul: 0.35, note: 'House spirit; hears the hearth.' },
  hungryghost: { mul: 0, note: 'Deaf. Drains soul, not sound.' },
  banshee: { mul: 0.45, note: 'Wails; hears who she pointed at.' },
  krasue: { mul: 0, note: 'Deaf. The head feels living blood.' },
  jorogumo: { mul: 0.25, note: 'Waits in the shroud.' },
  kappa: { mul: 0.4, note: 'Water lurker; hears splashes.' },
  // Specials.
  hunger: { mul: 0.15, note: 'Growth; barely reacts to sound.' },
  hush: { mul: 0, silence: true, silenceRange: 10, note: 'Deaf. Steals sound within ~10 m.' },
};

export const hearingOf = (kind) => lookupInherited(HEARING, kind, { mul: 0.35 });

/** Metres from which this kind can hear a noise of the given loudness. `sound` is 'breath' for breathing. */
export function hearingRange(kind, loudness, sound = null) {
  const ears = hearingOf(kind);
  const mul = (sound === 'breath' ? ears.breath : null) ?? ears.mul;
  if (mul <= 0 || !(loudness > 0)) return 0;
  // Walk noise is 15 and sprint noise is 35, so one multiplier cannot hit both 8 m and 20 m.
  if (kind === 'anesthetist' && sound !== 'breath') {
    if (loudness >= 41) return loudness * mul;
    if (loudness >= 30) return 20;
    if (loudness >= 12) return 8;
  }
  return loudness * mul;
}

/**
 * If a living Hush is near the noise, damp how far everyone else hears it.
 * Returns a 0..1 scale applied to loudness.
 */
export function hushMuteScale(threats, x, z) {
  let scale = 1;
  for (const threat of threats ?? []) {
    if (!threat || threat.banished) continue;
    const entry = hearingOf(threat.kind);
    if (!entry.silence) continue;
    const range = entry.silenceRange ?? 10;
    const d = Math.hypot(threat.x - x, threat.z - z);
    if (d < range) scale = Math.min(scale, 0.12 + (d / range) * 0.25);
  }
  return scale;
}

/**
 * Lets every threat know about a noise. Each gets the range its own ears give it, and the loudness itself for telling
 * a footstep from a smash. Walls / closed doors shrink range via soundOcclusion; open doorways and corridors stay clearer.
 * Loudness passed to hear() stays the pre-occlusion value so bottles stay bottles through a wall — only reach shrinks.
 */
export function broadcastNoise(threats, x, z, loudness, sound = null) {
  const heard = loudness * hushMuteScale(threats, x, z);
  for (const threat of threats) {
    if (!threat || threat.banished || typeof threat.hear !== 'function') continue;
    const level = threat.level;
    const transmission = level
      ? soundOcclusion(level, threat.x, threat.z, x, z, { pierceKind: threat.kind }).transmission
      : 1;
    const range = hearingRange(threat.kind, heard * transmission, sound);
    if (range <= 0) continue;
    // Upstairs and down it goes by the real distance, though on the plan the other storey is a long way off.
    const there = level?.storeys ? level.fold({ x, z }, threat.x) : null;
    if (!there?.storeys) threat.hear(x, z, range, heard);
    else {
      // Stairs carry a loud noise by the real distance. The floor slab still muffles it, but not below a hall's share.
      const away = level.reach ? level.reach(threat, { x, z }) : Math.hypot(there.x - threat.x, there.z - threat.z, there.y - level.heightAt(threat.x, threat.z));
      const open = transmission > 0;
      const reach = open ? hearingRange(threat.kind, heard, sound) : 0;
      threat.hear(x, z, away <= reach ? Infinity : 0, heard);
    }
  }
}
