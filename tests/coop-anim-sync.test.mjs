// Co-op animation sync: clip indices, sliding/revive snapshot fields, threat states, and latency.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { describe, it } from 'node:test';
import {
  CLIP_SNAP_SECONDS, clipDurationOf, clipIndexOf, clipNameOf, dequantiseClipTime, killClipShouldRestart,
  quantiseClipTime, readClipState, registerClipDurations,
  reviveTargetsFromPlayers, smoothClipTime, survivorClipCatalog, survivorClipFallback, threatClipCatalog,
  tickClipClock, writeClipState,
} from '../src/net/animSync.js';
import { cleanPose, cleanSnapshot } from '../server/animRelay.mjs';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

const { readSnapshot, writeThreatBody } = await import('../src/net/snapshot.js');
const { resolveAnimatedSurvivorClip, resolveAnimatedMonsterClip, resetReviveClipMemory } = await import('../src/models/animatedClips.js');

describe('co-op snapshot animation fields', () => {
  it('keeps sliding, revive progress, clip index and quantised time', () => {
    const catalog = survivorClipCatalog();
    const clip = writeClipState('Run', 1.25, catalog, { once: false });
    assert.ok(clip);
    assert.equal(clipNameOf(catalog, clip.clipI), 'Run');
    const snap = readSnapshot({
      players: [{
        id: 2, x: 1, z: 2, sliding: true, sprinting: true, reviving: { id: 1, p: 0.4 }, ...clip,
      }],
    });
    assert.equal(snap.players[0].sliding, true);
    assert.equal(snap.players[0].sprinting, true);
    assert.equal(snap.players[0].reviving.p, 0.4);
    assert.equal(snap.players[0].reviving.id, 1);
    assert.equal(snap.players[0].clipI, clip.clipI);
    assert.equal(snap.players[0].clipT, quantiseClipTime(1.25));
  });

  it('keeps lantern lost and the other missing threat states', () => {
    for (const state of ['lost', 'boil', 'drag', 'haze', 'wail', 'release']) {
      assert.equal(readSnapshot({ monster: { state, x: 0, z: 0 } }).monster.state, state, state);
    }
  });

  it('still reads an old snapshot that has no clip fields', () => {
    const snap = readSnapshot({
      players: [{ id: 1, x: 0, z: 0 }],
      monster: { state: 'patrol', x: 1, z: 1, speed: 1 },
    });
    assert.equal(snap.players[0].clipI, undefined);
    assert.equal(snap.monster.clipI, undefined);
    assert.equal(snap.players[0].sliding, false);
  });

  it('drops a hostile clip index instead of throwing', () => {
    const snap = readSnapshot({
      players: [{ id: 1, clipI: 'Walk', clipT: 'nope' }],
      monster: { clipI: 9999, clipT: -4 },
    });
    assert.equal(snap.players[0].clipI, undefined);
    assert.equal(snap.monster.clipI, undefined);
  });
});

describe('remote survivor clip choice', () => {
  it('plays Revive Tend while revive progress is set', () => {
    resetReviveClipMemory();
    assert.equal(resolveAnimatedSurvivorClip({ reviveProgress: 0.4, eye: 1.65, x: 0, z: 0 }).name, 'Revive Tend');
  });

  it('plays Revive Helped Up on the downed revive target', () => {
    resetReviveClipMemory();
    assert.equal(resolveAnimatedSurvivorClip({ downed: true, helped: true, eye: 0.4, x: 0, z: 0 }).name, 'Revive Helped Up');
    assert.equal(resolveAnimatedSurvivorClip({ downed: true, helped: false, eye: 0.4, x: 0, z: 0 }).name, 'Hurt');
  });

  it('plays Revive Get Up once after a tend finishes, then returns to idle', () => {
    resetReviveClipMemory();
    const reviver = { id: 4, eye: 1.65, x: 0, z: 0, clipNow: 10 };
    assert.equal(resolveAnimatedSurvivorClip({ ...reviver, reviveProgress: 0.5 }).name, 'Revive Tend');
    const rising = resolveAnimatedSurvivorClip({ ...reviver, reviveProgress: 0, clipNow: 10.2 });
    assert.equal(rising.name, 'Revive Get Up');
    assert.equal(rising.once, true);
    assert.equal(resolveAnimatedSurvivorClip({ ...reviver, reviveProgress: 0, clipNow: 10.8 }).name, 'Revive Get Up');
    assert.equal(resolveAnimatedSurvivorClip({ ...reviver, reviveProgress: 0, clipNow: 11.3 }).name, 'Idle');
  });

  it('does not play Get Up on the player who was helped up', () => {
    resetReviveClipMemory();
    const downed = { id: 5, downed: true, helped: true, eye: 0.4, x: 0, z: 0, clipNow: 3 };
    assert.equal(resolveAnimatedSurvivorClip(downed).name, 'Revive Helped Up');
    assert.equal(resolveAnimatedSurvivorClip({ id: 5, downed: false, helped: false, eye: 1.65, x: 0, z: 0, clipNow: 3.2 }).name, 'Idle');
  });

  it('falls back when the revive clips are not on the body yet', () => {
    assert.equal(survivorClipFallback('Revive Helped Up', { Hurt: {} }), 'Hurt');
    assert.equal(survivorClipFallback('Revive Tend', { Use: {} }), 'Use');
    assert.equal(survivorClipFallback('Revive Helped Up', { 'Revive Helped Up': {}, Hurt: {} }), 'Revive Helped Up');
  });

  it('plays Hurt while sliding', () => {
    resetReviveClipMemory();
    assert.equal(resolveAnimatedSurvivorClip({ sliding: true, eye: 1.65 }).name, 'Hurt');
  });

  it('plays Run for a sprint from the owner speed, not the smoothing gap', () => {
    const clip = resolveAnimatedSurvivorClip({
      eye: 1.65, moveSpeed: 5.2, sprinting: true, x: 0, z: 0, _tx: 0.01, _tz: 0,
    });
    assert.equal(clip.name, 'Run');
  });

  it('plays Run as soon as sprinting is set, before speed reaches the run gait', () => {
    const clip = resolveAnimatedSurvivorClip({
      eye: 1.65, moveSpeed: 1.2, sprinting: true, x: 0, z: 0,
    });
    assert.equal(clip.name, 'Run');
  });
});

describe('kill clip restart', () => {
  it('does not restart a kill that is already playing for the same victim', () => {
    assert.equal(killClipShouldRestart({
      playing: true, currentName: 'Kill 1 Lights out', nextName: 'Kill 1 Lights out',
      clipTime: 3.03, currentVictim: 2, nextVictim: 2,
    }), false);
  });

  it('restarts when the kill clip is not already underway', () => {
    assert.equal(killClipShouldRestart({
      playing: false, currentName: 'Kill 1 Lights out', nextName: 'Kill 1 Lights out',
      clipTime: 0, currentVictim: 2, nextVictim: 2,
    }), true);
  });
});

describe('illusioner haze catalog', () => {
  it('keeps haze and exposed clip indices from being read on the wrong body', async () => {
    const masked = await glbClipNames('illusioner.glb');
    const exposed = await glbClipNames('illusioner-exposed.glb');
    const maskedCatalog = threatClipCatalog({ actions: Object.fromEntries(masked.map((name) => [name, {}])) });
    const exposedCatalog = threatClipCatalog({ actions: Object.fromEntries(exposed.map((name) => [name, {}])) });
    const idle = writeClipState('Idle', 0.05, exposedCatalog);
    assert.equal(clipNameOf(exposedCatalog, idle.clipI), 'Idle');
    assert.equal(clipNameOf(maskedCatalog, idle.clipI), 'Glide');
    assert.equal(resolveAnimatedMonsterClip('illusioner', { state: 'haze', speed: 0 }).name, 'Haze drops');
    assert.equal(resolveAnimatedMonsterClip('illusioner', { state: 'haze', speed: 0, model: { exposed: true } }).name, 'Idle');
  });

  it('sends stateTime and the exposed flag so the guest can swap bodies with the host', () => {
    const threat = {
      x: 1, z: 2, heading: 0, state: 'haze', stateTime: 1.2, speed: 0, anger: 0, kind: 'illusioner', wildcard: true,
      model: {
        exposed: true,
        actions: { Attack: {}, Idle: {}, Run: {}, Walk: {} },
        _lastClipName: 'Idle',
        _current: { time: 0.05, getClip: () => ({ name: 'Idle', duration: 1 }) },
      },
    };
    const body = writeThreatBody(threat, { lockers: [] });
    assert.equal(body.exposed, true);
    assert.equal(body.stateTime, 1.2);
    const read = readSnapshot({ wildcardBodies: [body] }).wildcardBodies[0];
    assert.equal(read.exposed, true);
    assert.equal(read.stateTime, 1.2);
    assert.equal(read.clipI, body.clipI);
  });
});

describe('authority clip clock', () => {
  it('wraps looping clips once the duration is known', () => {
    registerClipDurations([{ name: 'Walk', duration: 1.2 }]);
    assert.equal(clipDurationOf('Walk'), 1.2);
    let clock = { name: 'Walk', time: 1.1, once: false, speed: 1 };
    clock = tickClipClock(clock, { name: 'Walk', speed: 1 }, 0.2, clipDurationOf('Walk'));
    assert.ok(clock.time < 0.2);
  });
});

describe('clip time smoothing', () => {
  it('snaps when the drift is over 0.25 s and otherwise lerps the rate', () => {
    const snap = smoothClipTime(0.1, 0.5, 2, true, 1);
    assert.equal(snap.snapped, true);
    assert.equal(snap.time, 0.5);
    const soft = smoothClipTime(1.0, 1.1, 2, true, 1);
    assert.equal(soft.snapped, false);
    assert.ok(soft.rate > 1);
    assert.ok(Math.abs(0.1) < CLIP_SNAP_SECONDS);
  });
});

describe('revive target sync', () => {
  it('reads the revive target from the helper and from a helped flag for late join', () => {
    const snap = readSnapshot({
      players: [
        { id: 1, x: 0, z: 0, reviving: { id: 2, p: 0.35 } },
        { id: 2, x: 1, z: 0, downed: true, helped: true },
      ],
    });
    assert.equal(snap.players[0].reviving.id, 2);
    assert.equal(snap.players[1].helped, true);
    assert.equal(reviveTargetsFromPlayers(snap.players).get(2), 1);

    const legacy = readSnapshot({
      players: [
        { id: 1, x: 0, z: 0, reviving: { id: 2, p: 0.2 } },
        { id: 2, x: 1, z: 0, downed: true },
      ],
    });
    assert.equal(legacy.players[1].helped, false);
    assert.equal(reviveTargetsFromPlayers(legacy.players).get(2), 1);
  });

  it('drops a revive target that is missing, self, or not in the snapshot', () => {
    const pose = cleanPose({ revivingId: '2', x: 0 });
    assert.equal(pose.revivingId, null);
    const state = cleanSnapshot({
      players: [
        { id: 1, downed: false, reviving: { id: 1, p: 0.5 }, helped: true },
        { id: 2, downed: true, reviving: { id: 99, p: 0.4 }, helped: true },
        { id: 3, downed: true, helped: true },
      ],
    });
    assert.equal(state.players[0].reviving, null);
    assert.equal(state.players[0].helped, false);
    assert.equal(state.players[1].reviving, null);
    assert.equal(state.players[1].helped, false);
    assert.equal(state.players[2].helped, false);

    const kept = cleanSnapshot({
      players: [
        { id: 1, reviving: { id: 2, p: 0.6 } },
        { id: 2, downed: true, helped: true },
      ],
    });
    assert.equal(kept.players[0].reviving.id, 2);
    assert.equal(kept.players[1].helped, true);
  });
});

describe('relay sanitiser keeps old and new clients compatible', () => {
  it('passes through an old pose and snapshot unchanged apart from copies', () => {
    const pose = cleanPose({ x: 1, z: 2, sliding: true });
    assert.equal(pose.x, 1);
    assert.equal(pose.sliding, true);
    assert.equal(pose.clipI, undefined);
    const state = cleanSnapshot({ seconds: 3, players: [{ id: 1, x: 0 }], monster: { state: 'patrol' } });
    assert.equal(state.seconds, 3);
    assert.equal(state.monster.state, 'patrol');
  });

  it('strips a bad clip field so a new guest does not throw', () => {
    const pose = cleanPose({ clipI: 'Run', clipT: 12, x: 0 });
    assert.equal(pose.clipI, undefined);
    const state = cleanSnapshot({
      players: [{ id: 1, clipI: 3, clipT: 9.5 }],
      monster: { clipI: 2, clipT: 8.5, killN: 4 },
    });
    assert.equal(state.players[0].clipI, 3);
    assert.equal(state.players[0].clipT, 0);
    assert.equal(state.monster.clipT, 0);
    assert.equal(state.monster.killN, 4);
  });
});

describe('latency and jitter: clips match on both sides', () => {
  it('keeps the receiver on the authority clip through 150 ms ± 50 ms delay', () => {
    const catalog = survivorClipCatalog();
    const walkI = clipIndexOf(catalog, 'Walk');
    const runI = clipIndexOf(catalog, 'Run');
    assert.ok(walkI >= 0 && runI >= 0);

    let authority = { name: 'Walk', time: 0, once: false, speed: 1 };
    let receiver = { name: 'Idle', time: 0, rate: 1 };
    const duration = 1.2;
    const dt = 1 / 60;
    const pending = [];
    const history = [];
    let now = 0;
    let snapAcc = 0;
    const samples = [];

    const delay = () => 0.15 + (Math.random() * 0.1 - 0.05);
    let lastArrive = 0;
    const clipAt = (t) => {
      for (let i = history.length - 1; i >= 0; i--) if (history[i].t <= t) return history[i];
      return history[0];
    };

    for (let step = 0; step < 60 * 6; step++) {
      now += dt;
      if (now > 2 && now < 4) authority = tickClipClock(authority, { name: 'Run', speed: 1.2 }, dt, duration);
      else authority = tickClipClock(authority, { name: 'Walk', speed: 1 }, dt, duration);
      history.push({ t: now, name: authority.name, time: authority.time });

      snapAcc += dt;
      if (snapAcc >= 1 / 15) {
        snapAcc = 0;
        const packed = writeClipState(authority.name, authority.time, catalog);
        const at = Math.max(now + delay(), lastArrive);
        lastArrive = at;
        pending.push({ at, packed, name: authority.name, sent: now });
      }

      while (pending.length && pending[0].at <= now) {
        const msg = pending.shift();
        const name = clipNameOf(catalog, msg.packed.clipI);
        const target = dequantiseClipTime(msg.packed.clipT);
        if (receiver.name !== name) {
          receiver = { name, time: target, rate: 1 };
        } else {
          const smoothed = smoothClipTime(receiver.time, target, duration, true, 1);
          receiver.time = smoothed.snapped ? smoothed.time : receiver.time;
          receiver.rate = smoothed.rate;
        }
      }

      receiver.time = (receiver.time + dt * receiver.rate) % duration;
      if (now > 0.8) {
        const held = clipAt(now - 0.3);
        const settled = held.name === authority.name;
        samples.push({
          auth: settled ? authority.name : held.name,
          recv: receiver.name,
          dt: Math.abs((settled ? authority.time : held.time) - receiver.time),
          settled,
        });
      }
    }

    const mismatches = samples.filter((row) => row.settled && row.auth !== row.recv);
    assert.equal(mismatches.length, 0, `clip mismatches: ${JSON.stringify(mismatches.slice(0, 5))}`);
    const late = samples.filter((row) => row.settled && row.dt > 0.35 && row.dt < duration - 0.35);
    assert.ok(late.length < samples.length * 0.08, `time drift samples: ${late.length}/${samples.length}`);
  });
});

async function glbClipNames(file) {
  const buf = await readFile(new URL(`../assets/models/animated/${file}`, import.meta.url));
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  return (json.animations ?? []).map((clip) => clip.name);
}

describe('renamed roster clips stay in the threat catalog', () => {
  it('round-trips every space-separated clip on lantern-man, twins, understudy and warden', async () => {
    const files = ['lantern-man.glb', 'twins-hunter.glb', 'twins-watcher.glb', 'understudy.glb', 'warden.glb'];
    for (const file of files) {
      const names = await glbClipNames(file);
      assert.ok(names.length > 0, file);
      assert.equal(names.some((name) => name.includes('_')), false, `${file} still has underscore clip names`);
      const catalog = threatClipCatalog({ actions: Object.fromEntries(names.map((name) => [name, {}])) });
      assert.deepEqual(catalog, [...names].sort());
      for (const name of names) {
        const packed = writeClipState(name, 0.4, catalog, { once: name.includes('Kill') });
        assert.ok(packed, `${file} ${name}`);
        assert.equal(clipNameOf(catalog, packed.clipI), name);
      }
    }
  });
});

describe('writeThreatBody includes clip fields when the model has actions', () => {
  it('adds a clip index from the live mixer name', () => {
    const threat = {
      x: 1, z: 2, heading: 0, state: 'lost', speed: 1.2, anger: 0,
      model: {
        actions: { Idle: {}, Walk: {}, Lunge: {} },
        _lastClipName: 'Walk',
        _current: { time: 0.5, getClip: () => ({ name: 'Walk', duration: 1 }) },
      },
    };
    const body = writeThreatBody(threat, { lockers: [] });
    assert.equal(body.state, 'lost');
    assert.equal(typeof body.clipI, 'number');
    assert.equal(body.clipT, quantiseClipTime(0.5));
    const read = readSnapshot({ monster: body }).monster;
    assert.equal(read.state, 'lost');
    assert.equal(read.clipI, body.clipI);
  });
});

void readClipState;
