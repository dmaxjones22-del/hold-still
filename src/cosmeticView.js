import * as THREE from 'three';
import {
  COSMETICS, CHARM_MODELS, DEFAULT_COSMETICS, COSMETIC_SLOTS,
  cleanEquippedCosmetics, cleanAppearanceColors, TROPHY_CHAINS,
} from './cosmetics.js';
import {
  loadCosmeticTemplate, cloneCosmeticMeshes, attachSkinnedMeshes, attachRigidMeshes,
  paintNamedMaterial, disposeAttached, findSkin,
} from './models/cosmeticAssets.js';
import { attachTorchToHand, loadFlashlightSkin, torchSpec } from './flashlightSkin.js';
import { Embers } from './flashlightEffects.js';
import { CHAIN_PLACES, chainOccupied, trophyFileFor, cleanHungTrophies } from './trophies.js';

const HIDEABLE = ['Survivor_Old_Hair', 'Survivor_Old_Jacket', 'Survivor_Old_Pants', 'Survivor_Old_Shoes'];
const WEAR_SLOTS = COSMETIC_SLOTS.filter((s) => s !== 'head' && s !== 'torch');
const BELT_CHARMS = new Set(['rabbitsFoot', 'driedLavender', 'emberStone', 'leadCoin']);
const TROPHY_LOD_M = 8;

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
  root.userData.torchEmbers = null;
  root.userData.duskCloak = null;
  root.userData.trophyMeshes = [];
  resetHides(root);
}

function hairSpecFor(look) {
  const worn = COSMETIC_SLOTS.map((s) => COSMETICS[look[s]]).filter(Boolean);
  const force = worn.find((s) => s.use_hair);
  if (force?.use_hair && COSMETICS[force.use_hair]) return COSMETICS[force.use_hair];
  const hair = COSMETICS[look.hair];
  if (look.hat && look.hat !== 'hat_none' && hair?.use_instead_when_hat_worn) {
    return COSMETICS[hair.use_instead_when_hat_worn] ?? hair;
  }
  return hair;
}

function specForSlot(look, slot) {
  if (slot === 'hair') return hairSpecFor(look);
  return COSMETICS[look[slot]];
}

async function loadSpecTemplate(spec) {
  try {
    return await loadCosmeticTemplate(spec.file);
  } catch {
    if (!spec.placeholderFile) return null;
    try {
      return await loadCosmeticTemplate(spec.placeholderFile);
    } catch {
      return null;
    }
  }
}

async function attachSpec(root, spec, color, skinTone) {
  if (!spec?.file) return [];
  const tpl = await loadSpecTemplate(spec);
  if (!tpl) return [];
  const meshes = cloneCosmeticMeshes(tpl);
  const attached = spec.skinned
    ? attachSkinnedMeshes(root, meshes)
    : attachRigidMeshes(root, meshes, spec.bone);
  if (color != null) {
    for (const mesh of attached) paintNamedMaterial(mesh, 'dye', color);
  }
  if (skinTone != null) {
    for (const mesh of attached) paintNamedMaterial(mesh, 'skin', skinTone);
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
    attached.push(...await attachSpec(root, specForSlot(look, slot), dye[slot], dye.head));
  }
  return attached;
}

export function applyBodyTints(root, equipped, colors) {
  if (!root) return;
  const look = cleanEquippedCosmetics(equipped);
  const dye = cleanAppearanceColors(colors, look);
  paintNamedMaterial(findSkin(root) ?? root, 'skin', dye.head);
}

function beltPush(look) {
  const worn = COSMETIC_SLOTS.map((s) => COSMETICS[look[s]]).filter(Boolean);
  return worn.reduce((n, s) => Math.max(n, Number(s.push_belt_charms_out) || 0), 0);
}

async function attachCharm(root, id, packWorn, look) {
  const spec = CHARM_MODELS[id];
  if (!spec) return [];
  const file = id === 'duskCloak' && packWorn && spec.overPack ? spec.overPack : spec.file;
  const tpl = await loadCosmeticTemplate(file);
  if (!tpl) return [];
  const meshes = cloneCosmeticMeshes(tpl);
  const attached = spec.skinned
    ? attachSkinnedMeshes(root, meshes)
    : attachRigidMeshes(root, meshes, spec.bone);
  const push = beltPush(look);
  if (push && BELT_CHARMS.has(id)) {
    for (const mesh of attached) mesh.position.z += push;
  }
  return attached;
}

export async function applyWornCharms(root, charmIds, { packWorn = false, look = DEFAULT_COSMETICS } = {}) {
  if (!root) return [];
  const attached = [];
  for (const id of [...new Set(charmIds ?? [])]) {
    attached.push(...await attachCharm(root, id, packWorn, look));
  }
  return attached;
}

function chainById(id) {
  return TROPHY_CHAINS.find((c) => c.id === id);
}

async function attachChainAndTrophies(root, hung, profile) {
  const attached = [];
  const trophies = [];
  const layout = cleanHungTrophies(hung);
  for (const [place, meta] of Object.entries(CHAIN_PLACES)) {
    if (!chainOccupied(layout, place)) continue;
    const primary = chainById(meta.chainId);
    if (primary) {
      const tpl = await loadCosmeticTemplate(primary.file);
      if (tpl) attached.push(...attachRigidMeshes(root, cloneCosmeticMeshes(tpl), primary.bone));
    }
    if (meta.row2Id && layout[place].slice(20).some(Boolean)) {
      const row2 = chainById(meta.row2Id);
      if (row2) {
        const tpl = await loadCosmeticTemplate(row2.file);
        if (tpl) attached.push(...attachRigidMeshes(root, cloneCosmeticMeshes(tpl), row2.bone));
      }
    }
    const chain = place === 'waist' ? chainById(meta.chainId) : primary;
    const row2 = place === 'waist' ? chainById(meta.row2Id) : null;
    for (let i = 0; i < layout[place].length; i++) {
      const id = layout[place][i];
      if (!id) continue;
      const file = trophyFileFor(profile, id);
      if (!file) continue;
      const onRow2 = place === 'waist' && i >= 20;
      const host = onRow2 ? row2 : chain;
      const hook = host?.hooks?.[onRow2 ? i - 20 : i];
      if (!host || !hook) continue;
      const tpl = await loadCosmeticTemplate(file);
      if (!tpl) continue;
      const placeMat = new THREE.Matrix4().compose(
        new THREE.Vector3(...hook.position),
        new THREE.Quaternion(...hook.quaternion),
        new THREE.Vector3(1, 1, 1),
      );
      const meshes = attachRigidMeshes(root, cloneCosmeticMeshes(tpl), host.bone, placeMat);
      attached.push(...meshes);
      trophies.push(...meshes);
    }
  }
  root.userData.trophyMeshes = trophies;
  return attached;
}

export function setTrophyLod(root, hide) {
  for (const mesh of root?.userData?.trophyMeshes ?? []) mesh.visible = !hide;
}

export function trophyLodDistance() {
  return TROPHY_LOD_M;
}

export async function applySurvivorLook(root, { cosmetics, charmIds, colors, hungTrophies, profile, holdFlashlight = false } = {}) {
  const options = { holdFlashlight };
  if (!root) return null;
  const gen = (root.userData.lookGen ?? 0) + 1;
  root.userData.lookGen = gen;
  const look = cleanEquippedCosmetics(cosmetics ?? DEFAULT_COSMETICS, profile);
  const dye = cleanAppearanceColors(colors, look);
  clearSurvivorLook(root);
  applyBodyTints(root, look, dye);
  const attached = [];
  attached.push(...await applyAccessories(root, look, dye));
  if (root.userData.lookGen !== gen) {
    disposeAttached(attached);
    return look;
  }
  const charms = await applyWornCharms(root, charmIds, { packWorn: look.backpack !== 'pack_none', look });
  attached.push(...charms);
  if (root.userData.lookGen !== gen) {
    disposeAttached(attached);
    return look;
  }
  if (charmIds?.includes('duskCloak')) {
    root.userData.duskCloak = charms.filter((m) => m.parent);
  }
  attached.push(...await attachChainAndTrophies(root, hungTrophies, profile));
  if (root.userData.lookGen !== gen) {
    disposeAttached(attached);
    return look;
  }
  root.userData.attachedCosmetics = attached;
  if (options.holdFlashlight) {
    const torch = await attachPrepFlashlight(root, look.torch);
    if (torch) attached.push(torch);
  }
  return look;
}

async function attachPrepFlashlight(root, skinId) {
  const spec = torchSpec(skinId);
  const item = await loadFlashlightSkin(skinId);
  item.name = 'prep-flashlight';
  const attached = spec?.attach ? attachTorchToHand(root, item, spec) : null;
  if (!attached) {
    let bone = null;
    root.traverse((node) => {
      if (!bone && (node.name === 'HandR' || /^hand_?\.?R$/i.test(node.name))) bone = node;
    });
    if (!bone) return null;
    bone.add(item);
  }
  if ((spec?.embers ?? 0) > 0) {
    const lens = item.getObjectByName('lens') ?? item;
    const embers = new Embers({ count: spec.embers });
    embers.name = 'torch-embers';
    lens.add(embers);
    root.userData.torchEmbers = embers;
  } else {
    root.userData.torchEmbers = null;
  }
  return item;
}
