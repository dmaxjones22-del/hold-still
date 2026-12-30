import { storeAuth, clearStoredAuth, fetchCloudProfile, loginAccount, registerAccount } from '../net/accountAuth.js';
import { mergeProfiles } from './profile.js';

export function guestHasProgress(profile) {
  const p = profile.get();
  return p.xp > 0 || p.marks > 0 || p.stats.runs > 0 || Object.keys(p.stash ?? {}).length > 0;
}

export async function applySignedInSession(profile, ui, { token, username, remoteProfile, mergeGuest = false }) {
  if (remoteProfile == null) throw new Error('Could not load account profile');
  storeAuth({ token, username });
  profile.setAccount({ token, username });
  const merged = mergeGuest ? mergeProfiles(profile.get(), remoteProfile) : remoteProfile;
  profile.save(merged);
  if (ui) ui.equippedLoadout = profile.get().equippedLoadout ?? [];
  await profile.pushToCloud();
}

export async function loginAndLoad(profile, username, password) {
  const session = await loginAccount(username, password);
  const cloud = await fetchCloudProfile(session.token);
  return { token: session.token, username: cloud.username || session.username, profile: cloud.profile };
}

export async function registerAndLoad(profile, username, password) {
  const session = await registerAccount(username, password);
  const cloud = await fetchCloudProfile(session.token);
  return { token: session.token, username: cloud.username || session.username, profile: cloud.profile };
}

export async function restoreSignedInSession(profile, ui) {
  const { readStoredAuth } = await import('../net/accountAuth.js');
  const auth = readStoredAuth();
  if (!auth?.token) return false;
  try {
    const cloud = await fetchCloudProfile(auth.token);
    profile.setAccount({ token: auth.token, username: cloud.username || auth.username });
    profile.save(cloud.profile);
    if (ui) ui.equippedLoadout = profile.get().equippedLoadout ?? [];
    return true;
  } catch {
    clearStoredAuth();
    profile.clearAccount();
    return false;
  }
}

export function signOut(profile, ui) {
  clearStoredAuth();
  profile.clearAccount();
  profile.reset();
  if (ui) ui.equippedLoadout = [];
}