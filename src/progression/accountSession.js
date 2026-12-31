import {
  storeAuth, clearStoredAuth, fetchCloudProfile, loginAccount, registerAccount, readStoredAuth,
} from '../net/accountAuth.js';
import { mergeProfiles, migrateProfile } from './profile.js';

const defaultAuth = {
  storeAuth, clearStoredAuth, fetchCloudProfile, loginAccount, registerAccount, readStoredAuth,
};

export function guestHasProgress(profile) {
  const p = profile.get();
  return p.xp > 0 || p.marks > 0 || p.stats.runs > 0 || Object.keys(p.stash ?? {}).length > 0
    || (p.unlockedCosmetics ?? []).length > 0;
}

function requireCloudProfile(cloud) {
  if (cloud?.profile == null) throw new Error('Could not load account profile');
  return migrateProfile(cloud.profile);
}

export async function applySignedInSession(profile, ui, { token, username, remoteProfile, mergeGuest = false }) {
  if (remoteProfile == null) throw new Error('Could not load account profile');
  const remote = migrateProfile(remoteProfile);
  storeAuth({ token, username });
  profile.setAccount({ token, username });
  // Merge keeps the higher XP/Marks/stash; without merge the cloud profile wins.
  const merged = mergeGuest ? mergeProfiles(profile.get(), remote) : remote;
  profile.save(merged);
  if (ui) {
    ui.equippedLoadout = profile.get().equippedLoadout ?? [];
    ui.equippedCharms = profile.get().equippedCharms ?? [];
    ui.equippedCosmetics = profile.get().equippedCosmetics ?? {};
    ui.appearanceColors = profile.get().appearanceColors ?? {};
    ui.hungTrophies = profile.get().hungTrophies ?? {};
  }
  await profile.pushToCloud();
}

export async function loginAndLoad(profile, username, password, auth = defaultAuth) {
  const session = await auth.loginAccount(username, password);
  const cloud = await auth.fetchCloudProfile(session.token);
  const remoteProfile = requireCloudProfile(cloud);
  return { token: session.token, username: cloud.username || session.username, profile: remoteProfile };
}

export async function registerAndLoad(profile, username, password, auth = defaultAuth) {
  const session = await auth.registerAccount(username, password);
  const cloud = await auth.fetchCloudProfile(session.token);
  const remoteProfile = requireCloudProfile(cloud);
  return { token: session.token, username: cloud.username || session.username, profile: remoteProfile };
}

export async function restoreSignedInSession(profile, ui, auth = defaultAuth) {
  const stored = auth.readStoredAuth();
  if (!stored?.token) return false;
  try {
    const cloud = await auth.fetchCloudProfile(stored.token);
    const remote = requireCloudProfile(cloud);
    profile.setAccount({ token: stored.token, username: cloud.username || stored.username });
    // If a prior merge/push failed, local may be ahead on XP/runs — keep the better side.
    const local = profile.get();
    const localAhead = local.xp > remote.xp || local.stats.runs > remote.stats.runs;
    const next = localAhead ? mergeProfiles(local, remote) : remote;
    profile.save(next);
    if (ui) {
      ui.equippedLoadout = profile.get().equippedLoadout ?? [];
      ui.equippedCharms = profile.get().equippedCharms ?? [];
      ui.equippedCosmetics = profile.get().equippedCosmetics ?? {};
      ui.appearanceColors = profile.get().appearanceColors ?? {};
      ui.hungTrophies = profile.get().hungTrophies ?? {};
    }
    if (localAhead) await profile.pushToCloud().catch(() => {});
    return true;
  } catch {
    auth.clearStoredAuth();
    profile.clearAccount();
    return false;
  }
}

export function signOut(profile, ui) {
  clearStoredAuth();
  profile.clearAccount();
  profile.reset();
  if (ui) {
    ui.equippedLoadout = [];
    ui.equippedCharms = [];
    ui.equippedCosmetics = {};
    ui.appearanceColors = {};
    ui.hungTrophies = {};
  }
}
