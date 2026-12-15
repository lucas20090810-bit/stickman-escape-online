import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export type CameraPreset = 'hangar' | 'weapon' | 'portrait';

interface Lobby3DSceneProps {
  mode: 'auth' | 'lobby';
  characterId: string;
  characterRarity: 'common' | 'epic' | 'legendary' | 'mythic';
  weaponName: string;
  weaponSkin?: string | null;
  cameraPreset?: CameraPreset;
  autoOrbit?: boolean;
}

interface OperatorTheme {
  armorColor: number;
  clothColor: number;
  accentColor: number;
  visorGlow: number;
  hasCape: boolean;
  hasFrostCrystals: boolean;
  hasSkullVisor: boolean;
  hasNvg: boolean;
}

function getOperatorTheme(characterId: string, rarity: Lobby3DSceneProps['characterRarity']): OperatorTheme {
  if (characterId === 'char_mythic_frost') {
    return {
      armorColor: 0xbfd4e8,
      clothColor: 0x0f1f33,
      accentColor: 0x38bdf8,
      visorGlow: 0x5eead4,
      hasCape: true,
      hasFrostCrystals: true,
      hasSkullVisor: false,
      hasNvg: false,
    };
  }
  if (characterId === 'char_mythic_templar') {
    return {
      armorColor: 0x181c26,
      clothColor: 0x262c38,
      accentColor: 0xef4444,
      visorGlow: 0xf97316,
      hasCape: true,
      hasFrostCrystals: false,
      hasSkullVisor: true,
      hasNvg: false,
    };
  }
  if (characterId === 'char_mythic_seaspirit' || characterId === 'char_mythic_siren') {
    return {
      armorColor: 0x133845,
      clothColor: 0x0b1f29,
      accentColor: 0x2dd4bf,
      visorGlow: 0x38bdf8,
      hasCape: true,
      hasFrostCrystals: true,
      hasSkullVisor: false,
      hasNvg: false,
    };
  }
  if (characterId.startsWith('char_leg_') || rarity === 'legendary') {
    return {
      armorColor: 0x181b22,
      clothColor: 0x242830,
      accentColor: 0xf59e0b,
      visorGlow: 0xfbbf24,
      hasCape: false,
      hasFrostCrystals: false,
      hasSkullVisor: true,
      hasNvg: false,
    };
  }
  if (rarity === 'mythic') {
    return {
      armorColor: 0x222938,
      clothColor: 0x121824,
      accentColor: 0xf43f5e,
      visorGlow: 0xfb7185,
      hasCape: true,
      hasFrostCrystals: true,
      hasSkullVisor: false,
      hasNvg: false,
    };
  }
  if (rarity === 'epic') {
    return {
      armorColor: 0x243447,
      clothColor: 0x1b2430,
      accentColor: 0x38bdf8,
      visorGlow: 0x38bdf8,
      hasCape: false,
      hasFrostCrystals: false,
      hasSkullVisor: false,
      hasNvg: true,
    };
  }
  return {
    armorColor: 0x2a332d,
    clothColor: 0x1c242b,
    accentColor: 0x4ade80,
    visorGlow: 0x4ade80,
    hasCape: false,
    hasFrostCrystals: false,
    hasSkullVisor: false,
    hasNvg: true,
  };
}

function createDeckTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f1722';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle brushed metal grain
  for (let i = 0; i < 1600; i++) {
    const x = (i * 73) % 512;
    const y = (i * 197) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 18, 1);
  }

  // Tactical steel tile grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 2;
  for (let g = 0; g <= 512; g += 128) {
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(512, g);
    ctx.stroke();
  }

  // Corner bolts
  ctx.fillStyle = 'rgba(203, 213, 225, 0.18)';
  for (let x = 10; x < 512; x += 128) {
    for (let y = 10; y < 512; y += 128) {
      ctx.fillRect(x, y, 4, 4);
      ctx.fillRect(x + 104, y, 4, 4);
    }
  }

  // Subtle amber hazard strip on tile seam
  ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
  for (let s = 0; s < 512; s += 32) {
    ctx.fillRect(s, 0, 14, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createArmorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  // Carbon fiber / Kevlar weave pattern
  for (let y = 0; y < 256; y += 8) {
    for (let x = 0; x < 256; x += 8) {
      ctx.fillStyle = (x + y) % 16 === 0 ? '#969696' : '#6c6c6c';
      ctx.fillRect(x, y, 7, 3);
      ctx.fillStyle = (x + y) % 16 === 0 ? '#747474' : '#8e8e8e';
      ctx.fillRect(x + 1, y + 4, 6, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createSoftGlowTexture(colorHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, colorHex);
  grad.addColorStop(0.35, colorHex);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeObject3D(obj: THREE.Object3D) {
  const mats = new Set<THREE.Material>();
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const m = mesh.material;
    if (Array.isArray(m)) {
      m.forEach((mat) => mats.add(mat));
    } else if (m) {
      mats.add(m);
    }
  });
  mats.forEach((mat) => {
    const std = mat as THREE.MeshStandardMaterial;
    if (std.map && std.map.userData?.ownTexture) std.map.dispose();
    mat.dispose();
  });
}

interface WeaponBuildResult {
  group: THREE.Group;
  energyCores: THREE.Mesh[];
  isMelee: boolean;
}

function build3DWeapon(weaponName: string, weaponSkin: string | null | undefined, armorBump: THREE.CanvasTexture): WeaponBuildResult {
  const group = new THREE.Group();
  const energyCores: THREE.Mesh[] = [];

  const fullName = `${weaponSkin || ''} ${weaponName}`.toLowerCase();
  const isMelee =
    fullName.includes('鋸') ||
    fullName.includes('刀') ||
    fullName.includes('斧') ||
    fullName.includes('爪') ||
    fullName.includes('棍') ||
    fullName.includes('拳') ||
    fullName.includes('鐮');
  const isSniper =
    fullName.includes('dl q') ||
    fullName.includes('locus') ||
    fullName.includes('arctic') ||
    fullName.includes('hdr') ||
    fullName.includes('lw3') ||
    fullName.includes('svd') ||
    fullName.includes('sks') ||
    fullName.includes('kar98') ||
    fullName.includes('狙');
  const isBullpup = fullName.includes('f2000') || fullName.includes('bp50') || fullName.includes('p90') || fullName.includes('cbr4');
  const isSmg =
    fullName.includes('qq9') ||
    fullName.includes('fennec') ||
    fullName.includes('switchblade') ||
    fullName.includes('mx9') ||
    fullName.includes('cx-9') ||
    fullName.includes('pdw') ||
    fullName.includes('mac');
  const isLmg =
    fullName.includes('rpd') ||
    fullName.includes('holger') ||
    fullName.includes('chopper') ||
    fullName.includes('mg42') ||
    fullName.includes('hades') ||
    fullName.includes('pkm');

  // Skin theme detection
  const hasSkin = Boolean(weaponSkin && weaponSkin.trim() && weaponSkin !== weaponName);
  let bodyColor = 0x1e2530;
  let trimColor = 0x475569;
  let glowColor = 0x38bdf8;
  let emissiveBoost = hasSkin ? 1.7 : 0.65;

  if (fullName.includes('凜冽') || fullName.includes('冰') || fullName.includes('寒') || fullName.includes('霜') || fullName.includes('天界')) {
    bodyColor = 0x17293c;
    trimColor = 0xcbd5e1;
    glowColor = 0x38bdf8;
    emissiveBoost = 2.1;
  } else if (fullName.includes('焰') || fullName.includes('惡魔') || fullName.includes('血') || fullName.includes('聖殿') || fullName.includes('紅')) {
    bodyColor = 0x23151a;
    trimColor = 0xb45309;
    glowColor = 0xef4444;
    emissiveBoost = 2.0;
  } else if (hasSkin) {
    bodyColor = 0x1d202b;
    trimColor = 0xd97706;
    glowColor = 0xfbbf24;
    emissiveBoost = 1.9;
  }

  const metalMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    metalness: 0.72,
    roughness: 0.3,
    bumpMap: armorBump,
    bumpScale: 0.008,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimColor,
    metalness: 0.86,
    roughness: 0.22,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x0f1218,
    metalness: 0.2,
    roughness: 0.82,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: glowColor,
    emissive: glowColor,
    emissiveIntensity: emissiveBoost,
    roughness: 0.2,
    metalness: 0.3,
  });

  if (isMelee) {
    // Tactical energized chainsaw / cyber-blade
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.045), gripMat);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.06), trimMat);
    guard.position.set(0.08, 0.02, 0);
    const bladeBody = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.09, 0.03), metalMat);
    bladeBody.position.set(0.42, 0.02, 0);
    const edgeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.022, 0.036), glowMat);
    edgeGlow.position.set(0.43, -0.025, 0);
    energyCores.push(edgeGlow);
    group.add(hilt, guard, bladeBody, edgeGlow);
    group.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        c.castShadow = true;
      }
    });
    return { group, energyCores, isMelee: true };
  }

  // Modular firearm aligned along +X axis (muzzle toward +X, stock toward -X)
  const barrelLen = isSniper ? 0.62 : isLmg ? 0.46 : isSmg ? 0.22 : isBullpup ? 0.28 : 0.36;
  const receiverLen = isBullpup ? 0.42 : 0.36;

  // Receiver
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(receiverLen, 0.105, 0.065), metalMat);
  group.add(receiver);

  // Stylized bullpup shroud or tactical upper rail
  if (isBullpup) {
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.072), trimMat);
    shroud.position.set(0.03, 0.045, 0);
    group.add(shroud);
  } else {
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(receiverLen + 0.14, 0.022, 0.044), trimMat);
    topRail.position.set(0.06, 0.062, 0);
    group.add(topRail);
  }

  // Glowing mythic/tactical energy core strip along receiver side
  const coreStrip = new THREE.Mesh(new THREE.BoxGeometry(receiverLen * 0.72, 0.022, 0.07), glowMat);
  coreStrip.position.set(0.02, 0.012, 0);
  energyCores.push(coreStrip);
  group.add(coreStrip);

  // Handguard
  const handguardLen = isSniper ? 0.32 : isSmg ? 0.15 : 0.24;
  const handguard = new THREE.Mesh(new THREE.BoxGeometry(handguardLen, 0.078, 0.056), metalMat);
  handguard.position.set(receiverLen / 2 + handguardLen / 2 - 0.01, 0.015, 0);
  group.add(handguard);

  // Outer fluted barrel + Suppressor / Muzzle brake
  const barrelStart = receiverLen / 2 + handguardLen - 0.02;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, barrelLen, 12), trimMat);
  barrel.rotation.z = Math.PI / 2;
  barrel.position.set(barrelStart + barrelLen * 0.42, 0.022, 0);
  group.add(barrel);

  const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.17, 14), metalMat);
  suppressor.rotation.z = Math.PI / 2;
  suppressor.position.set(barrelStart + barrelLen * 0.78, 0.022, 0);
  group.add(suppressor);

  const muzzleRing = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.018, 14), glowMat);
  muzzleRing.rotation.z = Math.PI / 2;
  muzzleRing.position.set(barrelStart + barrelLen * 0.78 - 0.06, 0.022, 0);
  energyCores.push(muzzleRing);
  group.add(muzzleRing);

  // Buttstock
  const stockLen = isBullpup ? 0.16 : isSmg ? 0.2 : 0.27;
  const stockBar = new THREE.Mesh(new THREE.BoxGeometry(stockLen, 0.048, 0.046), metalMat);
  stockBar.position.set(-receiverLen / 2 - stockLen / 2 + 0.02, 0.018, 0);
  const stockPad = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.125, 0.052), gripMat);
  stockPad.position.set(-receiverLen / 2 - stockLen + 0.02, -0.012, 0);
  group.add(stockBar, stockPad);

  // Pistol grip & angled foregrip
  const pistolGrip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.12, 0.042), gripMat);
  pistolGrip.position.set(-0.07, -0.095, 0);
  pistolGrip.rotation.z = 0.28;
  group.add(pistolGrip);

  const foregrip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.085, 0.036), gripMat);
  foregrip.position.set(receiverLen / 2 + handguardLen * 0.52, -0.06, 0);
  foregrip.rotation.z = -0.18;
  group.add(foregrip);

  // Magazine
  if (isLmg) {
    const boxMag = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.11), metalMat);
    boxMag.position.set(0.08, -0.11, 0);
    group.add(boxMag);
  } else {
    const mag = new THREE.Mesh(new THREE.BoxGeometry(isSmg ? 0.036 : 0.058, isSniper ? 0.11 : 0.17, 0.038), trimMat);
    mag.position.set(isBullpup ? -0.17 : 0.08, -0.12, 0);
    mag.rotation.z = isSmg ? -0.12 : -0.22;
    group.add(mag);
  }

  // Optic / Sniper Scope
  if (isSniper) {
    const scopeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.28, 14), metalMat);
    scopeBody.rotation.z = Math.PI / 2;
    scopeBody.position.set(0.04, 0.11, 0);
    const scopeFront = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.028, 0.07, 14), trimMat);
    scopeFront.rotation.z = Math.PI / 2;
    scopeFront.position.set(0.18, 0.11, 0);
    const scopeLens = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.029, 0.01, 14), glowMat);
    scopeLens.rotation.z = Math.PI / 2;
    scopeLens.position.set(0.215, 0.11, 0);
    group.add(scopeBody, scopeFront, scopeLens);
  } else {
    const opticMount = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.048), metalMat);
    opticMount.position.set(0.03, 0.095, 0);
    const opticLens = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.036, 0.036), glowMat);
    opticLens.position.set(0.075, 0.096, 0);
    group.add(opticMount, opticLens);
  }

  // Side PEQ laser unit + thin forward holographic beam
  const peqBox = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.03, 0.035), gripMat);
  peqBox.position.set(receiverLen / 2 + handguardLen * 0.65, 0.03, 0.044);
  const laserMat = new THREE.MeshBasicMaterial({
    color: glowColor,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const laserBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 1.35, 6), laserMat);
  laserBeam.rotation.z = Math.PI / 2;
  laserBeam.position.set(receiverLen / 2 + handguardLen * 0.65 + 0.72, 0.03, 0.048);
  group.add(peqBox, laserBeam);

  // Floating mythic weapon crystals when equipped with special skin
  if (hasSkin) {
    const shardGeo = new THREE.OctahedronGeometry(0.022, 0);
    for (let i = 0; i < 3; i++) {
      const shard = new THREE.Mesh(shardGeo, glowMat);
      shard.position.set(-0.08 + i * 0.16, 0.14, i % 2 === 0 ? 0.055 : -0.055);
      energyCores.push(shard);
      group.add(shard);
    }
  }

  group.traverse((c) => {
    if ((c as THREE.Mesh).isMesh && c !== laserBeam) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });

  return { group, energyCores, isMelee: false };
}

interface OperatorRig {
  root: THREE.Group;
  upperBody: THREE.Group;
  headGroup: THREE.Group;
  weaponGroup: THREE.Group;
  capeGroup: THREE.Group | null;
  crystalsGroup: THREE.Group | null;
  energyCores: THREE.Mesh[];
}

function buildOperator(
  characterId: string,
  characterRarity: Lobby3DSceneProps['characterRarity'],
  weaponName: string,
  weaponSkin: string | null | undefined,
  armorBump: THREE.CanvasTexture
): OperatorRig {
  const theme = getOperatorTheme(characterId, characterRarity);
  const root = new THREE.Group();

  const armorMat = new THREE.MeshStandardMaterial({
    color: theme.armorColor,
    metalness: 0.62,
    roughness: 0.34,
    bumpMap: armorBump,
    bumpScale: 0.012,
  });
  const clothMat = new THREE.MeshStandardMaterial({
    color: theme.clothColor,
    metalness: 0.12,
    roughness: 0.78,
    bumpMap: armorBump,
    bumpScale: 0.008,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: theme.accentColor,
    metalness: 0.75,
    roughness: 0.25,
    emissive: theme.accentColor,
    emissiveIntensity: 0.38,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: theme.visorGlow,
    emissive: theme.visorGlow,
    emissiveIntensity: 2.2,
    roughness: 0.15,
    metalness: 0.5,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x0e1116,
    metalness: 0.2,
    roughness: 0.75,
  });

  // 1. LOWER BODY (planted athletic stance, y=0 is sole bottom)
  const lowerBody = new THREE.Group();
  root.add(lowerBody);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.22), clothMat);
  pelvis.position.set(0, 0.90, 0);
  lowerBody.add(pelvis);

  const buildLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    const hipX = side * 0.13;
    const footX = side * 0.175;

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.28, 6, 12), clothMat);
    thigh.position.set((hipX + footX) * 0.45, 0.67, 0.01);
    thigh.rotation.z = -side * 0.06;
    leg.add(thigh);

    // Drop-leg tactical holster / mag rig
    const legRig = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.15, 0.11), armorMat);
    legRig.position.set(footX + side * 0.075, 0.66, 0.01);
    leg.add(legRig);

    const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.11, 0.09), armorMat);
    kneePad.position.set(footX, 0.48, 0.065);
    leg.add(kneePad);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.27, 6, 12), clothMat);
    shin.position.set(footX, 0.29, -0.01);
    leg.add(shin);

    const shinGuard = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.22, 0.06), armorMat);
    shinGuard.position.set(footX, 0.29, 0.048);
    leg.add(shinGuard);

    const bootUpper = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.12, 0.22), bootMat);
    bootUpper.position.set(footX, 0.075, 0.035);
    const bootSole = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.038, 0.24), armorMat);
    bootSole.position.set(footX, 0.019, 0.04);
    leg.add(bootUpper, bootSole);

    return leg;
  };
  lowerBody.add(buildLeg(-1), buildLeg(1));

  // 2. UPPER BODY (pivots at waist y=0.96 for natural breathing)
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 0.96, 0);
  root.add(upperBody);

  // Tactical battle belt + pouches
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.075, 0.245), armorMat);
  belt.position.set(0, 0.02, 0);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.065, 0.03), accentMat);
  buckle.position.set(0, 0.02, 0.125);
  upperBody.add(belt, buckle);

  // Inner torso core
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.165, 0.48, 12), clothMat);
  torso.scale.set(1.08, 1, 0.72);
  torso.position.set(0, 0.27, 0);
  upperBody.add(torso);

  // Ballistic plate carrier vest
  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.25), armorMat);
  chestPlate.position.set(0, 0.31, 0.01);
  upperBody.add(chestPlate);

  const upperChestTrim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.055, 0.265), accentMat);
  upperChestTrim.position.set(0, 0.44, 0.012);
  upperBody.add(upperChestTrim);

  // 3 front rifle mag pouches
  for (let i = -1; i <= 1; i++) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.115, 0.048), clothMat);
    pouch.position.set(i * 0.085, 0.22, 0.148);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.03, 0.052), armorMat);
    flap.position.set(i * 0.085, 0.265, 0.15);
    upperBody.add(pouch, flap);
  }

  // Collar armor & backpack + whip antenna
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.135, 0.08, 12), armorMat);
  collar.position.set(0, 0.51, 0);
  upperBody.add(collar);

  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.34, 0.14), armorMat);
  backpack.position.set(0, 0.30, -0.17);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.007, 0.36, 6), bootMat);
  antenna.position.set(-0.10, 0.58, -0.20);
  antenna.rotation.z = 0.08;
  const radioTip = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), visorMat);
  radioTip.position.set(-0.115, 0.76, -0.20);
  upperBody.add(backpack, antenna, radioTip);

  // Shoulder pauldrons
  for (const side of [-1, 1] as const) {
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.17), armorMat);
    pauldron.position.set(side * 0.24, 0.43, 0);
    pauldron.rotation.z = -side * 0.22;
    const pauldronStrip = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.1, 0.15), accentMat);
    pauldronStrip.position.set(side * 0.305, 0.43, 0);
    pauldronStrip.rotation.z = -side * 0.22;
    upperBody.add(pauldron, pauldronStrip);
  }

  // Optional Tactical Cape for Mythic operators
  let capeGroup: THREE.Group | null = null;
  if (theme.hasCape) {
    capeGroup = new THREE.Group();
    capeGroup.position.set(0, 0.47, -0.14);
    const capeGeo = new THREE.BoxGeometry(0.56, 1.12, 0.025);
    const capeMat = new THREE.MeshStandardMaterial({
      color: theme.clothColor,
      metalness: 0.18,
      roughness: 0.85,
    });
    const capeMain = new THREE.Mesh(capeGeo, capeMat);
    capeMain.position.set(0, -0.56, -0.05);
    capeMain.rotation.x = 0.12;
    const capeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.04, 0.028), accentMat);
    capeTrim.position.set(0, -1.10, -0.11);
    capeTrim.rotation.x = 0.12;
    capeGroup.add(capeMain, capeTrim);
    upperBody.add(capeGroup);
  }

  // Optional orbiting mythic crystals around shoulders
  let crystalsGroup: THREE.Group | null = null;
  if (theme.hasFrostCrystals) {
    crystalsGroup = new THREE.Group();
    crystalsGroup.position.set(0, 0.48, 0);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), visorMat);
      shard.scale.set(0.65, 1.8, 0.65);
      shard.position.set(Math.cos(ang) * 0.44, Math.sin(i * 1.4) * 0.14, Math.sin(ang) * 0.34);
      shard.rotation.z = Math.cos(ang) * 0.4;
      crystalsGroup.add(shard);
    }
    upperBody.add(crystalsGroup);
  }

  // 3. HEAD & TACTICAL HELMET (pivots at neck y=0.55)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.55, 0);
  upperBody.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.1, 10), clothMat);
  neck.position.set(0, 0.03, 0);
  headGroup.add(neck);

  // Balaclava / face core
  const faceCore = new THREE.Mesh(new THREE.SphereGeometry(0.112, 16, 14), clothMat);
  faceCore.scale.set(0.92, 1.08, 1.0);
  faceCore.position.set(0, 0.145, 0.01);
  headGroup.add(faceCore);

  // Respirator / Skull mask lower face
  const maskMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.145, 0.095, 0.12),
    theme.hasSkullVisor ? accentMat : armorMat
  );
  maskMesh.position.set(0, 0.095, 0.055);
  headGroup.add(maskMesh);

  // Glowing Tactical Visor / Goggles
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.042, 0.085), visorMat);
  visor.position.set(0, 0.165, 0.082);
  headGroup.add(visor);

  // FAST Ballistic Tactical Helmet dome
  const helmetShell = new THREE.Mesh(
    new THREE.SphereGeometry(0.132, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    armorMat
  );
  helmetShell.position.set(0, 0.165, 0);
  helmetShell.rotation.x = -0.14;
  headGroup.add(helmetShell);

  // Side comms headsets + mic
  for (const side of [-1, 1] as const) {
    const earCup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.038, 12), armorMat);
    earCup.rotation.z = Math.PI / 2;
    earCup.position.set(side * 0.122, 0.14, -0.005);
    headGroup.add(earCup);
  }

  // Top helmet crown accent or Quad NVG mount
  if (theme.hasNvg) {
    const nvgMount = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.055), armorMat);
    nvgMount.position.set(0, 0.245, 0.12);
    headGroup.add(nvgMount);
    for (const xOff of [-0.052, -0.02, 0.02, 0.052]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.015, 0.075, 10), armorMat);
      tube.rotation.x = Math.PI / 2 - 0.18;
      tube.position.set(xOff, 0.228, 0.165);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.01, 10), visorMat);
      lens.rotation.x = Math.PI / 2 - 0.18;
      lens.position.set(xOff, 0.222, 0.203);
      headGroup.add(tube, lens);
    }
  } else {
    const crownCrest = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.055, 0.21), accentMat);
    crownCrest.position.set(0, 0.285, 0.01);
    crownCrest.rotation.x = -0.12;
    headGroup.add(crownCrest);
  }

  // 4. ARMS & 3D WEAPON ANCHOR (realistic CODM ready-carry across chest)
  const weaponInfo = build3DWeapon(weaponName, weaponSkin, armorBump);
  const weaponGroup = weaponInfo.group;

  if (weaponInfo.isMelee) {
    weaponGroup.position.set(0.24, 0.24, 0.24);
    weaponGroup.rotation.set(0.15, -0.45, 0.65);
  } else {
    // Held across torso slightly angled forward-right like CODM lobby stance
    weaponGroup.position.set(0.05, 0.26, 0.245);
    weaponGroup.rotation.set(0.08, -0.34, -0.14);
  }
  upperBody.add(weaponGroup);

  // Right arm (upper arm -> forearm gripping stock/pistol grip)
  const rightUpperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.2, 6, 10), clothMat);
  rightUpperArm.position.set(0.245, 0.29, 0.04);
  rightUpperArm.rotation.set(-0.35, 0, -0.24);
  const rightForearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.21, 6, 10), armorMat);
  rightForearm.position.set(0.17, 0.20, 0.19);
  rightForearm.rotation.set(1.15, 0.15, 0.55);
  const rightGlove = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), bootMat);
  rightGlove.position.set(0.02, 0.20, 0.26);
  upperBody.add(rightUpperArm, rightForearm, rightGlove);

  // Left arm (upper arm -> forearm supporting handguard)
  const leftUpperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.2, 6, 10), clothMat);
  leftUpperArm.position.set(-0.245, 0.29, 0.05);
  leftUpperArm.rotation.set(-0.42, 0, 0.26);
  const leftForearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.22, 6, 10), armorMat);
  leftForearm.position.set(-0.14, 0.22, 0.22);
  leftForearm.rotation.set(1.18, -0.3, -0.82);
  const leftGlove = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), bootMat);
  leftGlove.position.set(0.19, 0.22, 0.25);
  upperBody.add(leftUpperArm, leftForearm, leftGlove);

  root.traverse((c) => {
    const mesh = c as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });

  return {
    root,
    upperBody,
    headGroup,
    weaponGroup,
    capeGroup,
    crystalsGroup,
    energyCores: weaponInfo.energyCores,
  };
}

export default function Lobby3DScene({
  mode,
  characterId,
  characterRarity,
  weaponName,
  weaponSkin,
  cameraPreset = 'hangar',
  autoOrbit = true,
}: Lobby3DSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  // Refs synced from props so camera transitions & orbit toggles work at 60fps without recreating the scene
  const presetRef = useRef<CameraPreset>(cameraPreset);
  const autoOrbitRef = useRef<boolean>(autoOrbit);
  const modeRef = useRef<'auth' | 'lobby'>(mode);
  presetRef.current = cameraPreset;
  autoOrbitRef.current = autoOrbit;
  modeRef.current = mode;

  // Ref for swapping operator/weapon cleanly inside the live scene
  const swapTargetRef = useRef<THREE.Group | null>(null);
  const armorBumpRef = useRef<THREE.CanvasTexture | null>(null);
  const activeRigRef = useRef<OperatorRig | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070d16');
    scene.fog = new THREE.FogExp2('#091423', 0.032);

    const camera = new THREE.PerspectiveCamera(
      44,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.1,
      80
    );

    const deckTex = createDeckTexture();
    const armorBump = createArmorTexture();
    armorBumpRef.current = armorBump;
    const snowSprite = createSoftGlowTexture('rgba(235, 248, 255, 0.95)');
    const sparkSprite = createSoftGlowTexture('rgba(255, 200, 90, 0.95)');

    // ================== 1. LIGHTING ==================
    const hemiLight = new THREE.HemisphereLight(0x9fd3ff, 0x162233, 1.3);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e2, 2.75);
    keyLight.position.set(4.2, 7.6, 5.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 24;
    keyLight.shadow.camera.left = -7;
    keyLight.shadow.camera.right = 7;
    keyLight.shadow.camera.top = 7;
    keyLight.shadow.camera.bottom = -3;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 2.0);
    rimLight.position.set(-4.5, 4.2, -5.2);
    scene.add(rimLight);

    const frontFillLight = new THREE.PointLight(0xdbeafe, 1.5, 11);
    frontFillLight.position.set(0.9, 1.75, 3.4);
    scene.add(frontFillLight);

    const xmasWarmLight = new THREE.PointLight(0xffb44c, 4.2, 16);
    xmasWarmLight.position.set(3.4, 2.5, -4.1);
    scene.add(xmasWarmLight);

    const holoFillLight = new THREE.PointLight(0x38bdf8, 2.8, 12);
    holoFillLight.position.set(-3.2, 1.7, -3.4);
    scene.add(holoFillLight);

    // ================== 2. HANGAR FLOOR & TURNTABLE PEDESTAL ==================
    const floorMat = new THREE.MeshStandardMaterial({
      map: deckTex,
      metalness: 0.48,
      roughness: 0.42,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const pedestalGroup = new THREE.Group();
    scene.add(pedestalGroup);

    const baseRimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.28 });
    const topDeckMat = new THREE.MeshStandardMaterial({ color: 0x111926, metalness: 0.65, roughness: 0.32 });
    const ledRingMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });
    const goldLedMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    });

    const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.68, 0.07, 8), baseRimMat);
    pedBase.position.y = 0.035;
    pedBase.receiveShadow = true;
    const pedUpper = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.32, 0.07, 16), topDeckMat);
    pedUpper.position.y = 0.105;
    pedUpper.receiveShadow = true;
    const pedLedRing = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.018, 10, 48), ledRingMat);
    pedLedRing.rotation.x = Math.PI / 2;
    pedLedRing.position.y = 0.135;

    const pedReticle = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.02, 6, 1),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    pedReticle.rotation.x = -Math.PI / 2;
    pedReticle.position.y = 0.143;
    pedestalGroup.add(pedBase, pedUpper, pedLedRing, pedReticle);

    // ================== 3. HANGAR ARCHITECTURE + OPEN ARCTIC VISTA ==================
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x1a2332, metalness: 0.72, roughness: 0.42 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x111824, metalness: 0.25, roughness: 0.78 });

    for (let i = 0; i < 4; i++) {
      const zPos = -2.2 - i * 3.4;
      for (const side of [-1, 1] as const) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 6.2, 0.65), steelMat);
        pillar.position.set(side * 6.4, 3.1, zPos);
        pillar.castShadow = true;
        pillar.receiveShadow = true;

        const accentStrip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.8, 0.08), i % 2 === 0 ? ledRingMat : goldLedMat);
        accentStrip.position.set(side * 6.08, 2.7, zPos);

        const wallPanel = new THREE.Mesh(new THREE.BoxGeometry(0.25, 6.0, 3.3), concreteMat);
        wallPanel.position.set(side * 6.8, 3.0, zPos);
        scene.add(pillar, accentStrip, wallPanel);
      }

      // Overhead truss beam
      const truss = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.48, 0.55), steelMat);
      truss.position.set(0, 5.95, zPos);
      scene.add(truss);

      // Festive gold light bulbs along overhead truss
      for (let b = -4; b <= 4; b++) {
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.06, 8, 8),
          b % 2 === 0 ? goldLedMat : ledRingMat
        );
        bulb.position.set(b * 1.15, 5.65 - Math.abs(b) * 0.04, zPos + 0.15);
        scene.add(bulb);
      }
    }

    // Distant open hangar doors + arctic snowy mountain silhouettes
    const mtnMat = new THREE.MeshStandardMaterial({ color: 0x162436, metalness: 0.15, roughness: 0.9 });
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xbcd8ee, metalness: 0.05, roughness: 0.65 });
    const mtnSpecs = [
      { x: -7, z: -26, r: 9.5, h: 11 },
      { x: 1.5, z: -30, r: 12, h: 14 },
      { x: 9.5, z: -25, r: 9, h: 10 },
    ];
    mtnSpecs.forEach((m) => {
      const mtn = new THREE.Mesh(new THREE.ConeGeometry(m.r, m.h, 6), mtnMat);
      mtn.position.set(m.x, m.h / 2 - 0.5, m.z);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(m.r * 0.36, m.h * 0.36, 6), snowCapMat);
      cap.position.set(m.x, m.h * 0.82 - 0.5, m.z);
      scene.add(mtn, cap);
    });

    // Tactical crates & Holographic Command Console
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x2b3629, metalness: 0.35, roughness: 0.65 });
    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.9), crateMat);
    crate1.position.set(4.5, 0.4, -2.5);
    crate1.castShadow = true;
    const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.6, 0.75), crateMat);
    crate2.position.set(4.6, 1.1, -2.4);
    crate2.rotation.y = 0.25;
    crate2.castShadow = true;
    scene.add(crate1, crate2);

    const holoConsole = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.75, 0.95, 8), steelMat);
    holoConsole.position.set(-3.3, 0.475, -3.5);
    holoConsole.castShadow = true;
    scene.add(holoConsole);

    const holoGlobeGroup = new THREE.Group();
    holoGlobeGroup.position.set(-3.3, 1.48, -3.5);
    const holoWire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.45, 1),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.7 })
    );
    const holoOrbitRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.64, 0.015, 8, 40),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.7 })
    );
    holoOrbitRing.rotation.x = 1.15;
    holoGlobeGroup.add(holoWire, holoOrbitRing);
    scene.add(holoGlobeGroup);

    // ================== 4. ANIMATED TACTICAL HELICOPTER ==================
    const heliGroup = new THREE.Group();
    heliGroup.position.set(-3.8, 0.05, -7.8);
    heliGroup.rotation.y = 0.62;
    scene.add(heliGroup);

    const heliBodyMat = new THREE.MeshStandardMaterial({ color: 0x1d2633, metalness: 0.65, roughness: 0.38 });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0x0c2438,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.35,
      metalness: 0.9,
      roughness: 0.15,
    });

    const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.05, 3.6), heliBodyMat);
    fuselage.position.set(0, 1.0, 0);
    fuselage.castShadow = true;
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.78, 1.15), canopyMat);
    nose.position.set(0, 0.92, 2.05);
    nose.rotation.x = 0.25;
    const tailBoom = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 2.8), heliBodyMat);
    tailBoom.position.set(0, 1.15, -3.0);
    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.92, 0.58), heliBodyMat);
    tailFin.position.set(0, 1.55, -4.15);
    tailFin.rotation.x = -0.22;

    // Skids & stub wings
    for (const side of [-1, 1] as const) {
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.2, 8), steelMat);
      skid.rotation.x = Math.PI / 2;
      skid.position.set(side * 0.72, 0.08, 0.2);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.1, 0.55), heliBodyMat);
      wing.position.set(side * 1.18, 1.02, 0.15);
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.72, 10), steelMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(side * 1.55, 0.88, 0.25);
      heliGroup.add(skid, wing, pod);
    }

    const mainRotorHub = new THREE.Group();
    mainRotorHub.position.set(0, 1.72, 0.1);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.36, 10), steelMat);
    mainRotorHub.add(mast);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 3.1), steelMat);
      blade.position.set(Math.sin((b * Math.PI) / 2) * 1.55, 0.16, Math.cos((b * Math.PI) / 2) * 1.55);
      blade.rotation.y = (b * Math.PI) / 2;
      blade.castShadow = true;
      mainRotorHub.add(blade);
    }

    const tailRotorHub = new THREE.Group();
    tailRotorHub.position.set(0.14, 1.65, -4.2);
    for (let b = 0; b < 2; b++) {
      const tblade = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.78, 0.09), steelMat);
      tblade.rotation.x = (b * Math.PI) / 2;
      tailRotorHub.add(tblade);
    }

    const heliStrobe = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    heliStrobe.position.set(0, 2.02, -4.2);

    heliGroup.add(fuselage, nose, tailBoom, tailFin, mainRotorHub, tailRotorHub, heliStrobe);

    // ================== 5. TACTICAL CHRISTMAS TREE (1.32.0 RETURN UPDATE) ==================
    const treeGroup = new THREE.Group();
    treeGroup.position.set(3.45, 0, -4.3);
    scene.add(treeGroup);

    const treeStand = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 0.35, 8), steelMat);
    treeStand.position.y = 0.175;
    treeGroup.add(treeStand);

    const pineMat = new THREE.MeshStandardMaterial({ color: 0x14442b, metalness: 0.1, roughness: 0.8 });
    const snowTipMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, metalness: 0.05, roughness: 0.6 });
    const treeLights: THREE.Mesh[] = [];
    const lightColors = [0xfbbf24, 0x38bdf8, 0xef4444, 0x4ade80];

    const tiers = [
      { y: 0.95, r: 1.08, h: 1.25 },
      { y: 1.68, r: 0.85, h: 1.1 },
      { y: 2.32, r: 0.62, h: 0.95 },
      { y: 2.86, r: 0.39, h: 0.75 },
    ];
    tiers.forEach((tier, ti) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 10), pineMat);
      cone.position.y = tier.y;
      cone.castShadow = true;
      const frost = new THREE.Mesh(new THREE.ConeGeometry(tier.r * 0.42, tier.h * 0.38, 10), snowTipMat);
      frost.position.y = tier.y + tier.h * 0.32;
      treeGroup.add(cone, frost);

      const orbCount = 10 - ti * 2;
      for (let o = 0; o < orbCount; o++) {
        const angle = (o / orbCount) * Math.PI * 2 + ti * 0.5;
        const cHex = lightColors[(o + ti) % lightColors.length];
        const orbMat = new THREE.MeshStandardMaterial({
          color: cHex,
          emissive: cHex,
          emissiveIntensity: 1.8,
        });
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), orbMat);
        orb.position.set(
          Math.cos(angle) * (tier.r * 0.82),
          tier.y - tier.h * 0.25 + (o % 2) * 0.18,
          Math.sin(angle) * (tier.r * 0.82)
        );
        orb.userData.phase = o * 0.9 + ti * 1.4;
        treeLights.push(orb);
        treeGroup.add(orb);
      }
    });

    const starMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.6,
    });
    const treeStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), starMat);
    treeStar.position.y = 3.38;
    treeGroup.add(treeStar);

    // ================== 6. VOLUMETRIC SPOTLIGHT BEAMS ==================
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.048,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const centerBeam = new THREE.Mesh(new THREE.ConeGeometry(2.3, 6.2, 24, 1, true), beamMat);
    centerBeam.position.set(0, 3.1, 0);
    const xmasBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.04,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const treeBeam = new THREE.Mesh(new THREE.ConeGeometry(1.8, 5.8, 20, 1, true), xmasBeamMat);
    treeBeam.position.set(3.45, 2.9, -4.3);
    scene.add(centerBeam, treeBeam);

    // ================== 7. 3D FALLING SNOW + RISING TACTICAL SPARKS ==================
    const SNOW_COUNT = 460;
    const snowPositions = new Float32Array(SNOW_COUNT * 3);
    const snowSpeeds = new Float32Array(SNOW_COUNT);
    for (let i = 0; i < SNOW_COUNT; i++) {
      snowPositions[i * 3] = (Math.random() - 0.5) * 18;
      snowPositions[i * 3 + 1] = Math.random() * 7.2;
      snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 20 - 3;
      snowSpeeds[i] = 0.55 + Math.random() * 0.85;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      map: snowSprite,
      size: 0.14,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const snowPoints = new THREE.Points(snowGeo, snowMat);
    scene.add(snowPoints);

    const SPARK_COUNT = 85;
    const sparkPositions = new Float32Array(SPARK_COUNT * 3);
    const sparkSpeeds = new Float32Array(SPARK_COUNT);
    for (let i = 0; i < SPARK_COUNT; i++) {
      sparkPositions[i * 3] = (Math.random() - 0.5) * 8.5;
      sparkPositions[i * 3 + 1] = Math.random() * 3.5;
      sparkPositions[i * 3 + 2] = (Math.random() - 0.5) * 9 - 2;
      sparkSpeeds[i] = 0.35 + Math.random() * 0.55;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
    const sparkMat = new THREE.PointsMaterial({
      map: sparkSprite,
      size: 0.11,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    scene.add(sparkPoints);

    // ================== 8. OPERATOR MOUNT SLOT ==================
    const operatorSlot = new THREE.Group();
    operatorSlot.position.set(0, 0.14, 0);
    operatorSlot.rotation.y = 0.16;
    scene.add(operatorSlot);
    swapTargetRef.current = operatorSlot;

    const initialRig = buildOperator(characterId, characterRarity, weaponName, weaponSkin, armorBump);
    operatorSlot.add(initialRig.root);
    activeRigRef.current = initialRig;

    // ================== 9. INTERACTIVE ORBIT & CAMERA PRESETS ==================
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let targetYaw = 0.12;
    let currentYaw = 0.12;
    let targetPitch = 0.06;
    let currentPitch = 0.06;
    let hoverOffsetX = 0;
    let hoverOffsetY = 0;

    const currentCamPos = new THREE.Vector3(0, 1.55, 4.1);
    const currentLookAt = new THREE.Vector3(0, 1.08, 0);
    const targetCamPos = new THREE.Vector3();
    const targetLookAt = new THREE.Vector3();

    const onPointerDown = (e: PointerEvent) => {
      if (modeRef.current !== 'lobby') return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      renderer.domElement.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      if (modeRef.current !== 'lobby') return;
      const rect = renderer.domElement.getBoundingClientRect();
      hoverOffsetX = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 0.25;
      hoverOffsetY = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 0.12;

      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      targetYaw -= dx * 0.008;
      targetPitch = Math.max(-0.18, Math.min(0.45, targetPitch + dy * 0.004));
    };

    const onPointerUp = () => {
      dragging = false;
      if (modeRef.current === 'lobby') {
        renderer.domElement.style.cursor = 'grab';
      }
    };

    renderer.domElement.style.cursor = mode === 'lobby' ? 'grab' : 'default';
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // ================== 10. ANIMATION LOOP ==================
    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;

      // Rotate helicopter rotors & strobe
      mainRotorHub.rotation.y += dt * 11.5;
      tailRotorHub.rotation.x += dt * 19.0;
      const strobeOn = Math.sin(elapsed * 5.2) > 0.65;
      (heliStrobe.material as THREE.MeshBasicMaterial).color.setHex(strobeOn ? 0xff4444 : 0x450a0a);

      // Rotate holographic tactical globe & pedestal reticle
      holoGlobeGroup.rotation.y += dt * 0.55;
      holoOrbitRing.rotation.z += dt * 0.9;
      pedReticle.rotation.z -= dt * 0.25;

      // Twinkle Christmas tree fairy lights & star
      treeStar.rotation.y += dt * 1.1;
      for (const orb of treeLights) {
        const phase = orb.userData.phase as number;
        const mat = orb.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = 1.0 + 1.15 * (0.5 + 0.5 * Math.sin(elapsed * 2.8 + phase));
      }

      // Animate 3D snowfall
      const sAttr = snowGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < SNOW_COUNT; i++) {
        let y = sAttr.getY(i) - snowSpeeds[i] * dt;
        let x = sAttr.getX(i) + Math.sin(elapsed * 0.8 + i) * 0.14 * dt;
        if (y < 0.05) {
          y = 7.0;
          x = (Math.random() - 0.5) * 18;
        }
        sAttr.setXY(i, x, y);
      }
      sAttr.needsUpdate = true;

      // Animate rising warm sparks
      const pAttr = sparkGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < SPARK_COUNT; i++) {
        let y = pAttr.getY(i) + sparkSpeeds[i] * dt;
        const x = pAttr.getX(i) + Math.cos(elapsed * 1.4 + i) * 0.12 * dt;
        if (y > 4.2) {
          y = 0.1;
        }
        pAttr.setXY(i, x, y);
      }
      pAttr.needsUpdate = true;

      // Animate 3D operator breathing, tactical head scan, cape wave, & weapon cores
      const rig = activeRigRef.current;
      if (rig) {
        rig.upperBody.position.y = 0.96 + Math.sin(elapsed * 1.85) * 0.011;
        rig.upperBody.rotation.y = Math.sin(elapsed * 0.65) * 0.04;
        rig.headGroup.rotation.y = Math.sin(elapsed * 0.72) * 0.22 + Math.sin(elapsed * 1.35) * 0.05;
        rig.headGroup.rotation.x = Math.sin(elapsed * 1.1) * 0.035;
        rig.weaponGroup.rotation.x = 0.08 + Math.sin(elapsed * 1.85 + 0.6) * 0.018;
        if (rig.capeGroup) {
          rig.capeGroup.rotation.x = 0.06 + Math.sin(elapsed * 2.1) * 0.045;
        }
        if (rig.crystalsGroup) {
          rig.crystalsGroup.rotation.y += dt * 0.9;
          rig.crystalsGroup.position.y = 0.48 + Math.sin(elapsed * 2.3) * 0.04;
        }
        for (const core of rig.energyCores) {
          const mat = core.material as THREE.MeshStandardMaterial;
          if (mat.emissiveIntensity) {
            mat.emissiveIntensity = 1.3 + 0.7 * (0.5 + 0.5 * Math.sin(elapsed * 3.4));
          }
        }
      }

      // Smooth camera orbit + preset transitions
      if (modeRef.current === 'auth') {
        targetYaw = Math.sin(elapsed * 0.22) * 0.55;
        targetPitch = 0.12;
      } else if (!dragging && autoOrbitRef.current) {
        targetYaw += dt * 0.14;
      }

      currentYaw += (targetYaw - currentYaw) * Math.min(1, dt * 6);
      currentPitch += (targetPitch - currentPitch) * Math.min(1, dt * 6);

      const preset = modeRef.current === 'auth' ? 'hangar' : presetRef.current;
      let dist = 4.05;
      let baseHeight = 1.46;
      let lookY = 1.08;
      let lookX = 0;
      let lookZ = 0;

      if (modeRef.current === 'auth') {
        dist = 4.8;
        baseHeight = 1.68;
        lookY = 1.18;
        lookZ = -0.6;
      } else if (preset === 'weapon') {
        dist = 1.82;
        baseHeight = 1.38;
        lookX = 0.06;
        lookY = 1.24;
        lookZ = 0.24;
      } else if (preset === 'portrait') {
        dist = 1.92;
        baseHeight = 1.72;
        lookY = 1.60;
        lookZ = 0.04;
      }

      const effYaw = currentYaw + (modeRef.current === 'lobby' && !dragging ? hoverOffsetX * 0.3 : 0);
      const effPitch = currentPitch + (modeRef.current === 'lobby' && !dragging ? hoverOffsetY * 0.25 : 0);

      targetCamPos.set(
        lookX + Math.sin(effYaw) * dist,
        baseHeight + effPitch * 1.4,
        lookZ + Math.cos(effYaw) * dist
      );
      targetLookAt.set(lookX, lookY, lookZ);

      currentCamPos.lerp(targetCamPos, Math.min(1, dt * 5.5));
      currentLookAt.lerp(targetLookAt, Math.min(1, dt * 5.5));
      camera.position.copy(currentCamPos);
      camera.lookAt(currentLookAt);

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);

      if (activeRigRef.current) {
        disposeObject3D(activeRigRef.current.root);
        activeRigRef.current = null;
      }
      swapTargetRef.current = null;

      deckTex.dispose();
      armorBump.dispose();
      snowSprite.dispose();
      sparkSprite.dispose();
      disposeObject3D(scene);
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Dynamically rebuild ONLY the 3D operator & weapon when character or weapon changes (zero WebGL reload!)
  useEffect(() => {
    const slot = swapTargetRef.current;
    const armorBump = armorBumpRef.current;
    if (!slot || !armorBump) return;

    if (activeRigRef.current) {
      slot.remove(activeRigRef.current.root);
      disposeObject3D(activeRigRef.current.root);
    }

    const nextRig = buildOperator(characterId, characterRarity, weaponName, weaponSkin, armorBump);
    slot.add(nextRig.root);
    activeRigRef.current = nextRig;
  }, [characterId, characterRarity, weaponName, weaponSkin]);

  if (webglError) {
    return (
      <div
        className="lobby-3d-canvas-wrap"
        style={{
          background: 'radial-gradient(circle at 50% 40%, #102136, #070d16)',
        }}
      />
    );
  }

  return <div ref={containerRef} className="lobby-3d-canvas-wrap" />;
}
