import {
  COSMETICS, CHARM_MODELS, DEFAULT_COSMETICS,
  cleanEquippedCosmetics, cleanAppearanceColors,
} from './cosmetics.js';
import {
  loadCosmeticTemplate, cloneCosmeticMeshes, attachSkinnedMeshes, attachRigidMeshes,
  paintNamedMaterial, disposeAttached, findSkin,
} from './models/cosmeticAssets.js';

const HIDEABLE = ['Survivor_Old_Hair', 'Survivor_Old_Jacket', 'Survivor_Old_Pants', 'Survivor_Old_Shoes'];
const WEAR_SLOTS = ['hair', 'hat', 'glasses', 'backpack', 'jacket', 'pants', 'shoes'];

function setPartVisible(root, name, visible) {
  const node = root.getObjectByName(name);
  if (node) node.visible = visible;
}

function resetHides(root) {
  for (const name of HIDEABLE) setPartVisible(root, name, true);
}

function hideParts(root, names) {
  for (const name of names ?? []) setPartVisible(root, name, false);
}

export function clearSurvivorLook(root) {
  if (!root) return;
  disposeAttached(root.userData.attachedCosmetics);
  root.userData.attachedCosmetics = [];
  root.userData.duskCloak = null;
  resetHides(root);
}

async function attachSpec(root, spec, color) {
  if (!spec?.file) return [];
  const tpl = await loadCosmeticTemplate(spec.file);
  if (!tpl) return [];
  const meshes = cloneCosmeticMeshes(tpl);
  const attached = spec.skinned
    ? attachSkinnedMeshes(root, meshes)
    : attachRigidMeshes(root, meshes, spec.bone);
  if (color != null) {
    for (const mesh of attached) paintNamedMaterial(mesh, 'dye', color);
  }
  hideParts(root, spec.hides);
  return attached;
}

export async function applyAccessories(root, equipped, colors) {
  if (!root) return [];
  const look = cleanEquippedCosmetics(equipped);
  const dye = cleanAppearanceColors(colors, look);
  const attached = [];
  for (const slot of WEAR_SLOTS) {
    attached.push(...await attachSpec(root, COSMETICS[look[slot]], dye[slot]));
  }
  return attached;
}

export function applyBodyTints(root, equipped, colors) {
  if (!root) return;
  const look = cleanEquippedCosmetics(equipped);
  const dye = cleanAppearanceColors(colors, look);
  paintNamedMaterial(findSkin(root) ?? root, 'skin', dye.head);
}

async function attachCharm(root, id, packWorn) {
  const spec = CHARM_MODELS[id];
  if (!spec) return [];
  const file = id === 'duskCloak' && packWorn && spec.overPack ? spec.overPack : spec.file;
  const tpl = await loadCosmeticTemplate(file);
  if (!tpl) return [];
  const meshes = cloneCosmeticMeshes(tpl);
  return spec.skinned
    ? attachSkinnedMeshes(root, meshes)
    : attachRigidMeshes(root, meshes, spec.bone);
}

export async function applyWornCharms(root, charmIds, { packWorn = false } = {}) {
  if (!root) return [];
  const attached = [];
  for (const id of [...new Set(charmIds ?? [])]) {
    attached.push(...await attachCharm(root, id, packWorn));
  }
  return attached;
}

export async function applySurvivorLook(root, { cosmetics, charmIds, colors } = {}) {
  if (!root) return null;
  const gen = (root.userData.lookGen ?? 0) + 1;
  root.userData.lookGen = gen;
  const look = cleanEquippedCosmetics(cosmetics ?? DEFAULT_COSMETICS);
  const dye = cleanAppearanceColors(colors, look);
  clearSurvivorLook(root);
  applyBodyTints(root, look, dye);
  const attached = [];
  attached.push(...await applyAccessories(root, look, dye));
  if (root.userData.lookGen !== gen) {
    disposeAttached(attached);
    return look;
  }
  const charms = await applyWornCharms(root, charmIds, { packWorn: look.backpack !== 'pack_none' });
  attached.push(...charms);
  if (root.userData.lookGen !== gen) {
    disposeAttached(attached);
    return look;
  }
  if (charmIds?.includes('duskCloak')) {
    root.userData.duskCloak = charms.filter((m) => m.parent);
  }
  root.userData.attachedCosmetics = attached;
  return look;
}
