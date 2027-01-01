// Sanitises animation fields on co-op poses and snapshots so old and new clients can share a room.
// Unknown keys stay in place: an old client ignores clipI/clipT, and a new client falls back when they are missing.

const MAX_CLIP_INDEX = 512;
const MAX_CLIP_TICKS = 60 * 120;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function cleanClip(target) {
  if (!isObject(target)) return target;
  if ('clipI' in target) {
    if (Number.isInteger(target.clipI) && target.clipI >= 0 && target.clipI <= MAX_CLIP_INDEX) {
      target.clipI = target.clipI;
    } else {
      delete target.clipI;
      delete target.clipT;
      delete target.clipO;
    }
  }
  if ('clipT' in target) {
    target.clipT = Number.isInteger(target.clipT)
      ? Math.min(MAX_CLIP_TICKS, Math.max(0, target.clipT))
      : 0;
  }
  if ('clipO' in target) target.clipO = target.clipO === 1 || target.clipO === true ? 1 : 0;
  if ('killN' in target) {
    if (Number.isInteger(target.killN) && target.killN >= 0 && target.killN <= 1e6) target.killN = target.killN;
    else delete target.killN;
  }
  return target;
}

export function cleanPose(pose) {
  if (!isObject(pose)) return pose;
  const next = { ...pose };
  cleanClip(next);
  if ('sliding' in next) next.sliding = next.sliding === true;
  if ('sprinting' in next) next.sprinting = next.sprinting === true;
  if ('holdingBreath' in next) next.holdingBreath = next.holdingBreath === true;
  return next;
}

export function cleanSnapshot(state) {
  if (!isObject(state)) return state;
  const next = { ...state };
  if (Array.isArray(next.players)) {
    next.players = next.players.map((player) => {
      if (!isObject(player)) return player;
      const cleaned = cleanClip({ ...player });
      if ('sliding' in cleaned) cleaned.sliding = cleaned.sliding === true;
      if ('sprinting' in cleaned) cleaned.sprinting = cleaned.sprinting === true;
      return cleaned;
    });
  }
  if (isObject(next.monster)) next.monster = cleanClip({ ...next.monster });
  if (Array.isArray(next.wildcardBodies)) {
    next.wildcardBodies = next.wildcardBodies.map((body) => (isObject(body) ? cleanClip({ ...body }) : body));
  }
  return next;
}
