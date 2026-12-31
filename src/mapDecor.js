// Themed surfaces and non-blocking decorations for the additional maps.
import * as THREE from 'three';
import { bake } from './bake.js';
import { CELL, SIDES, WALL_HEIGHT } from './level.js';
import { dressMap } from './decor/dress.js';
import { applyAtmosphere } from './mapAtmosphere.js';

let seed = 17;
const rand = (a = 0, b = 1) => {
  seed = (seed * 16807) % 2147483647;
  return a + ((seed - 1) / 2147483646) * (b - a);
};

function texture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  for (let i = 0; i < width * height / 12; i++) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.07)';
    ctx.fillRect(Math.floor(rand(0, width)), Math.floor(rand(0, height)), 2, 2);
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function stains(ctx, colour, count = 12) {
  for (let i = 0; i < count; i++) {
    const x = rand(0, ctx.canvas.width), y = rand(0, ctx.canvas.height), r = rand(8, 35);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, colour);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function fill(ctx, colour, w, h) {
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, w, h);
}

function surfaces(style) {
  if (style === 'flooded') {
    return {
      wall: texture(128, 192, (ctx, w, h) => {
        fill(ctx, '#25332e', w, h);
        for (let y = 0, row = 0; y < h; y += 16, row++) {
          for (let x = -(row % 2) * 16; x < w; x += 32) {
            const v = rand(-10, 10);
            ctx.fillStyle = 'rgb(' + (65 + v) + ',' + (88 + v) + ',' + (81 + v) + ')';
            ctx.fillRect(x + 1, y + 1, 30, 14);
          }
        }
        ctx.fillStyle = 'rgba(16,43,31,.65)';
        ctx.fillRect(0, 132, w, h - 132);
        ctx.fillStyle = 'rgba(150,158,112,.65)';
        ctx.fillRect(0, 131, w, 4);
        for (let i = 0; i < 14; i++) {
          ctx.fillStyle = 'rgba(12,35,24,.5)';
          ctx.fillRect(rand(0, w), rand(0, 80), rand(2, 7), rand(50, 150));
        }
        stains(ctx, 'rgba(8,22,16,.7)');
      }),
      floor: texture(128, 128, (ctx, w, h) => {
        fill(ctx, '#40534a', w, h);
        stains(ctx, 'rgba(10,26,22,.75)', 18);
        ctx.strokeStyle = 'rgba(15,25,22,.8)';
        ctx.strokeRect(0, 0, w, h);
      }),
      ceiling: texture(128, 128, (ctx, w, h) => {
        fill(ctx, '#3d4840', w, h);
        stains(ctx, 'rgba(8,20,15,.8)', 16);
      }),
    };
  }
  if (style === 'school') {
    return {
      wall: texture(128, 192, (ctx, w, h) => {
        fill(ctx, '#ad9b70', w, h);
        ctx.fillStyle = '#794b37';
        ctx.fillRect(0, 116, w, h - 116);
        ctx.fillStyle = '#d0bd8e';
        ctx.fillRect(0, 110, w, 6);
        ctx.fillStyle = '#39291f';
        ctx.fillRect(0, h - 9, w, 9);
        for (let i = 0; i < 12; i++) {
          ctx.fillStyle = 'rgba(225,211,170,.28)';
          ctx.beginPath();
          const x = rand(0, w), y = rand(0, 150);
          ctx.moveTo(x, y);
          for (let j = 0; j < 5; j++) ctx.lineTo(x + rand(-10, 10), y + rand(-14, 14));
          ctx.fill();
        }
        stains(ctx, 'rgba(35,25,15,.5)');
      }),
      floor: texture(128, 128, (ctx, w, h) => {
        fill(ctx, '#2b2018', w, h);
        for (let x = 0; x < w; x += 16) {
          const v = rand(-12, 12);
          ctx.fillStyle = 'rgb(' + (111 + v) + ',' + (83 + v) + ',' + (54 + v) + ')';
          ctx.fillRect(x + 1, 0, 15, h);
          ctx.fillStyle = '#39291c';
          ctx.fillRect(x, (x * 3 + 32) % h, 16, 2);
        }
        stains(ctx, 'rgba(20,15,10,.55)');
      }),
      ceiling: texture(128, 128, (ctx, w, h) => {
        fill(ctx, '#81765c', w, h);
        ctx.fillStyle = '#3d3427';
        for (const p of [0, 64]) { ctx.fillRect(p, 0, 2, h); ctx.fillRect(0, p, w, 2); }
        stains(ctx, 'rgba(55,36,15,.65)', 8);
      }),
    };
  }
  if (style === 'forest') {
    return {
      wall: texture(128, 192, (ctx, w, h) => {
        fill(ctx, '#243428', w, h);
        for (let i = 0; i < 28; i++) {
          const x = rand(0, w), v = rand(-18, 18);
          ctx.fillStyle = 'rgb(' + (52 + v) + ',' + (68 + v) + ',' + (44 + v) + ')';
          ctx.fillRect(x, 0, rand(8, 18), h);
          ctx.fillStyle = 'rgba(12,22,14,.45)';
          ctx.fillRect(x + 2, 0, 3, h);
        }
        stains(ctx, 'rgba(8,18,10,.55)', 14);
      }),
      // Slightly lighter needles/dirt so moonlight and sky fill can read the ground.
      floor: texture(128, 128, (ctx, w, h) => {
        fill(ctx, '#3a3424', w, h);
        for (let i = 0; i < 40; i++) {
          ctx.fillStyle = rand() < .5 ? 'rgba(75,65,40,.55)' : 'rgba(35,45,28,.4)';
          ctx.fillRect(rand(0, w), rand(0, h), rand(2, 8), rand(2, 6));
        }
        stains(ctx, 'rgba(10,16,8,.45)', 12);
      }),
      ceiling: texture(128, 128, (ctx, w, h) => {
        fill(ctx, '#0c140f', w, h);
        stains(ctx, 'rgba(4,10,6,.8)', 10);
      }),
    };
  }
  if (style === 'warehouse') {
    return {
      wall: texture(128, 192, (ctx, w, h) => {
        fill(ctx, '#6a6254', w, h);
        for (let y = 0; y < h; y += 24) {
          ctx.fillStyle = 'rgba(40,36,28,.35)';
          ctx.fillRect(0, y, w, 2);
        }
        for (let i = 0; i < 10; i++) {
          ctx.fillStyle = 'rgba(180,120,40,.12)';
          ctx.fillRect(rand(0, w), rand(0, h), rand(20, 50), rand(8, 20));
        }
        stains(ctx, 'rgba(30,22,12,.55)', 14);
      }),
      floor: texture(128, 128, (ctx, w, h) => {
        fill(ctx, '#3a3832', w, h);
        ctx.strokeStyle = 'rgba(200,140,40,.25)';
        ctx.lineWidth = 3;
        ctx.strokeRect(8, 8, w - 16, h - 16);
        stains(ctx, 'rgba(20,16,10,.6)', 16);
      }),
      ceiling: texture(128, 128, (ctx, w, h) => {
        fill(ctx, '#4a463c', w, h);
        ctx.fillStyle = '#2a2820';
        for (const p of [0, 64]) { ctx.fillRect(p, 0, 3, h); ctx.fillRect(0, p, w, 3); }
        stains(ctx, 'rgba(40,30,15,.5)', 8);
      }),
    };
  }
  if (style === 'hospital') {
    return {
      wall: texture(128, 192, (ctx, w, h) => {
        fill(ctx, '#c8cfc4', w, h);
        ctx.fillStyle = '#8a9a8e';
        ctx.fillRect(0, 118, w, h - 118);
        ctx.fillStyle = '#d8e0d4';
        ctx.fillRect(0, 112, w, 6);
        for (let i = 0; i < 16; i++) {
          ctx.fillStyle = 'rgba(120,140,110,.2)';
          ctx.fillRect(rand(0, w), rand(0, 110), rand(4, 18), rand(10, 40));
        }
        stains(ctx, 'rgba(90,40,40,.35)', 10);
      }),
      floor: texture(128, 128, (ctx, w, h) => {
        fill(ctx, '#6a7268', w, h);
        for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 32) {
          ctx.fillStyle = ((x + y) / 32) % 2 ? 'rgba(90,98,88,.4)' : 'rgba(70,78,68,.35)';
          ctx.fillRect(x, y, 32, 32);
        }
        stains(ctx, 'rgba(40,50,40,.45)', 10);
      }),
      ceiling: texture(128, 128, (ctx, w, h) => {
        fill(ctx, '#9aa494', w, h);
        stains(ctx, 'rgba(60,50,40,.4)', 12);
        ctx.fillStyle = 'rgba(30,40,30,.5)';
        ctx.fillRect(40, 40, 48, 12);
      }),
    };
  }
  if (style === 'farm') {
    return {
      wall: texture(128, 192, (ctx, w, h) => {
        fill(ctx, '#6a4a2a', w, h);
        for (let y = 0; y < h; y += 14) {
          const v = rand(-12, 12);
          ctx.fillStyle = 'rgb(' + (120 + v) + ',' + (78 + v) + ',' + (42 + v) + ')';
          ctx.fillRect(0, y + 1, w, 12);
          ctx.fillStyle = 'rgba(40,24,12,.45)';
          ctx.fillRect(0, y, w, 1);
        }
        stains(ctx, 'rgba(30,18,8,.55)', 12);
      }),
      floor: texture(128, 128, (ctx, w, h) => {
        fill(ctx, '#3a2e1c', w, h);
        for (let i = 0; i < 50; i++) {
          ctx.fillStyle = 'rgba(' + (70 + rand(-10, 20)) + ',' + (52 + rand(-10, 15)) + ',' + (28 + rand(-8, 12)) + ',.5)';
          ctx.fillRect(rand(0, w), rand(0, h), rand(3, 10), rand(2, 5));
        }
        stains(ctx, 'rgba(20,14,8,.55)', 10);
      }),
      ceiling: texture(128, 128, (ctx, w, h) => {
        fill(ctx, '#4a3824', w, h);
        stains(ctx, 'rgba(25,16,8,.65)', 14);
      }),
    };
  }
  if (style === 'subway') {
    return {
      wall: texture(128, 192, (ctx, w, h) => {
        fill(ctx, '#2a343c', w, h);
        for (let y = 0; y < h; y += 20) {
          ctx.fillStyle = 'rgba(180,190,200,.08)';
          ctx.fillRect(0, y, w, 2);
        }
        for (let i = 0; i < 12; i++) {
          ctx.fillStyle = 'rgba(60,120,180,.15)';
          ctx.fillRect(rand(0, w), rand(20, 100), rand(30, 60), rand(12, 24));
        }
        ctx.fillStyle = 'rgba(10,40,30,.55)';
        ctx.fillRect(0, 140, w, h - 140);
        stains(ctx, 'rgba(8,20,28,.7)', 14);
      }),
      floor: texture(128, 128, (ctx, w, h) => {
        fill(ctx, '#3a444c', w, h);
        ctx.strokeStyle = 'rgba(220,200,80,.2)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
        stains(ctx, 'rgba(10,30,35,.65)', 16);
      }),
      ceiling: texture(128, 128, (ctx, w, h) => {
        fill(ctx, '#1a2228', w, h);
        stains(ctx, 'rgba(5,15,20,.75)', 10);
      }),
    };
  }
  if (style === 'lodge') {
    return {
      wall: texture(128, 192, (ctx, w, h) => {
        fill(ctx, '#5a3e28', w, h);
        for (let y = 0; y < h; y += 16) {
          const v = rand(-10, 14);
          ctx.fillStyle = 'rgb(' + (110 + v) + ',' + (72 + v) + ',' + (42 + v) + ')';
          ctx.fillRect(0, y + 1, w, 14);
        }
        ctx.fillStyle = '#2a4050';
        ctx.fillRect(0, 0, w, 28);
        stains(ctx, 'rgba(40,25,12,.5)', 10);
      }),
      floor: texture(128, 128, (ctx, w, h) => {
        fill(ctx, '#4a3420', w, h);
        for (let x = 0; x < w; x += 18) {
          ctx.fillStyle = 'rgba(80,55,30,.4)';
          ctx.fillRect(x, 0, 16, h);
        }
        stains(ctx, 'rgba(30,20,10,.45)', 8);
      }),
      ceiling: texture(128, 128, (ctx, w, h) => {
        fill(ctx, '#3a2e22', w, h);
        stains(ctx, 'rgba(20,14,8,.6)', 12);
      }),
    };
  }
  const rock = (base, count) => texture(128, 128, (ctx, w, h) => {
    fill(ctx, 'rgb(' + base.map(v => Math.round(v * .55)).join(',') + ')', w, h);
    for (let i = 0; i < count; i++) {
      const x = rand(-10, w), y = rand(-10, h), r = rand(8, 25);
      const v = rand(-15, 18);
      ctx.fillStyle = 'rgb(' + (base[0] + v) + ',' + (base[1] + v) + ',' + (base[2] + v) + ')';
      ctx.beginPath();
      for (let j = 0; j < 7; j++) {
        const a = j / 7 * Math.PI * 2;
        ctx.lineTo(x + Math.cos(a) * r * rand(.7, 1.2), y + Math.sin(a) * r * rand(.6, 1.1));
      }
      ctx.fill();
    }
  });
  return { wall: rock([105, 68, 52], 55), floor: rock([77, 61, 49], 100), ceiling: rock([65, 49, 42], 60) };
}

function board(kind, variant) {
  return texture(256, 128, (ctx, w, h) => {
    if (kind === 'board') {
      fill(ctx, '#5a3b24', w, h);
      ctx.fillStyle = '#1d352d';
      ctx.fillRect(7, 7, w - 14, h - 14);
      stains(ctx, 'rgba(210,220,200,.08)', 8);
      ctx.fillStyle = 'rgba(220,220,200,.8)';
      ctx.font = 'bold 25px cursive';
      ctx.textAlign = 'center';
      const lines = [
        ['ROLL CALL', 'ALL STILL HERE'],
        ['2 + 2 = 4', 'DO NOT LOOK UP'],
        ['QUIET PLEASE', 'IT IS LISTENING'],
      ][variant % 3];
      ctx.fillText(lines[0], w / 2, 52);
      ctx.fillText(lines[1], w / 2, 88);
    } else {
      fill(ctx, '#b8ad8e', w, h);
      ctx.strokeStyle = ['#8d2c22', '#283b55', '#3e5140'][variant % 3];
      ctx.lineWidth = 4;
      ctx.strokeRect(45, 52, 65, 53);
      ctx.beginPath(); ctx.moveTo(38, 53); ctx.lineTo(77, 20); ctx.lineTo(117, 53); ctx.stroke();
      ctx.beginPath(); ctx.arc(164, 24, 12, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(164, 36); ctx.lineTo(164, 88);
      ctx.moveTo(128, 83); ctx.lineTo(164, 48); ctx.lineTo(201, 83);
      ctx.moveTo(149, 116); ctx.lineTo(164, 88); ctx.lineTo(180, 116);
      ctx.stroke();
    }
  });
}

/** Recolours the shell and adds decorations. None of these block movement or change the grid. */
export function decorateMap(world, scene) {
  const { level } = world;
  const map = level.map;
  const theme = map.theme;
  const style = theme.style;
  seed = 17;

  scene.fog.color.setHex(theme.fog);
  scene.fog.density = theme.fogDensity;
  scene.background.setHex(theme.fog);

  // Generated maps know their rooms by name and bring their own dressing.
  if (map.rooms) {
    dressMap(world, scene);
    return;
  }

  const tex = surfaces(style);
  if (world.shell) {
    for (const { mesh, kind } of world.shell) {
      mesh.material.map?.dispose();
      mesh.material.map = tex[kind];
      if (style === 'flooded' && kind === 'floor') mesh.material.roughness = 0.15;
      mesh.material.needsUpdate = true;
    }
  }

  const addWater = (addFn) => {
    const ripple = texture(128, 128, (ctx, w, h) => {
      fill(ctx, '#397c72', w, h);
      ctx.strokeStyle = 'rgba(170,220,205,.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 18; i++) {
        ctx.beginPath();
        ctx.ellipse(rand(0, w), rand(0, h), rand(5, 22), rand(2, 7), 0, 0, Math.PI * 1.5);
        ctx.stroke();
      }
    });
    const waterMat = new THREE.MeshStandardMaterial({
      map: ripple, color: 0x79b8aa, transparent: true, opacity: .48,
      roughness: .12, metalness: .25, depthWrite: false,
    });
    const waterGroup = new THREE.Group();
    for (const { row, col, x, z } of level.cells) {
      if (!world.isRoom(row, col)) continue;
      const water = addFn(new THREE.PlaneGeometry(CELL, CELL), waterMat, x, .035, z, waterGroup);
      water.rotation.x = -Math.PI / 2;
    }
    bake(waterGroup, []);
    world.group.add(waterGroup);
    world.water = ripple;
  };

  // Signature landmarks / sky / tall racks live in mapAtmosphere — skip the light per-cell pass for those styles.
  const ATMOSPHERE = new Set(['forest', 'warehouse', 'hospital', 'farm', 'subway', 'lodge']);
  if (ATMOSPHERE.has(style)) {
    applyAtmosphere(world, scene, style);
    if (style === 'subway' && theme.floodedTrack) {
      const addFn = (geometry, material, x, y, z, parent) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(x, y, z);
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
      };
      addWater(addFn);
    }
    return;
  }

  const details = new THREE.Group();
  world.group.add(details);
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: .8, ...extra });
  const add = (geometry, material, x, y, z, parent = details) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const used = new Set(map.scrawls.map(([r, c, [dr, dc]]) => [r, c, dr, dc].join(',')));
  for (const cabinet of level.find('F')) {
    const side = SIDES.find(([r, c]) => level.at(cabinet.row + r, cabinet.col + c).char === '#');
    used.add([cabinet.row, cabinet.col, side[0], side[1]].join(','));
  }

  const wood = mat(0x62452b);
  const darkWood = mat(0x3d2b1e);
  const pipe = mat(0x4f6258, { roughness: .4, metalness: .35 });
  const rust = mat(0x75432b, { metalness: .2 });
  const valve = mat(0x8b3022);
  const rail = mat(0x55514b, { metalness: .45, roughness: .45 });
  const moss = mat(0x294b32);
  const paper = mat(0xa69c7e);
  const pine = mat(0x243528);
  const bark = mat(0x3a2a18);
  const steel = mat(0x6a6860, { metalness: .55, roughness: .4 });
  const sodium = mat(0xc47a28, { emissive: 0x3a2008, emissiveIntensity: .15 });
  const tile = mat(0xb8c0b4);
  const hay = mat(0xb89648);
  const corn = mat(0x8a9a3a);
  const sign = mat(0xc8d0a0, { emissive: 0x3a4020, emissiveIntensity: .2 });
  const snow = mat(0xd8e4f0, { roughness: .95 });
  const ember = mat(0xc45a20, { emissive: 0x802010, emissiveIntensity: .4 });

  const boards = style === 'school' ? Array.from({ length: 3 }, (_, i) => mat(0xffffff, { map: board('board', i) })) : [];
  const drawings = style === 'school' ? Array.from({ length: 3 }, (_, i) => mat(0xffffff, { map: board('drawing', i) })) : [];

  const wallItem = (cell, [dr, dc], object) => {
    const anchor = new THREE.Group();
    anchor.position.set(cell.x + dc * CELL / 2, 0, cell.z + dr * CELL / 2);
    anchor.rotation.y = Math.atan2(-dc, -dr);
    anchor.add(object);
    details.add(anchor);
  };

  for (const cell of level.cells) {
    const { row, col, x, z } = cell;
    if (!world.isRoom(row, col)) continue;

    if (style === 'flooded') {
      for (const side of SIDES) {
        const [dr, dc] = side;
        if (level.at(row + dr, col + dc)?.char !== '#') continue;
        const n = (row * 31 + col * 17 + dr * 3 + dc * 5 + 1000) % 11;
        if (n === 0 && !used.has([row, col, dr, dc].join(','))) {
          const p = new THREE.Group();
          add(new THREE.CylinderGeometry(.14, .14, WALL_HEIGHT, 8), pipe, 0, WALL_HEIGHT / 2, .16, p);
          add(new THREE.BoxGeometry(.38, .09, .38), rust, 0, .65, .16, p);
          add(new THREE.BoxGeometry(.38, .09, .38), rust, 0, 2.15, .16, p);
          add(new THREE.TorusGeometry(.17, .035, 6, 12), valve, 0, 1.35, .35, p);
          wallItem(cell, side, p);
        } else if (n < 4) {
          const p = new THREE.Group();
          const clump = add(new THREE.DodecahedronGeometry(.3, 0), moss, 0, .06, .08, p);
          clump.scale.set(1.5, .35, .35);
          wallItem(cell, side, p);
        }
      }
      if ((row + col) % 5 === 0) {
        const beam = add(new THREE.CylinderGeometry(.16, .16, CELL, 10), pipe, x, 2.72, z);
        beam.rotation.z = Math.PI / 2;
      }
    } else if (style === 'school') {
      const corridor = row === 6 || row === 7 || row === 16 || row === 17;
      for (const side of SIDES) {
        const [dr, dc] = side;
        if (level.at(row + dr, col + dc)?.char !== '#' || used.has([row, col, dr, dc].join(','))) continue;
        const n = (row * 13 + col * 7 + dr * 3 + dc * 5 + 1000) % 9;
        if (n !== 0 && n !== 3) continue;
        const p = new THREE.Group();
        if (!corridor && n === 0) {
          add(new THREE.PlaneGeometry(1.8, .9), boards[(row + col) % 3], 0, 1.55, .018, p);
        } else {
          add(new THREE.PlaneGeometry(.65, .4), drawings[(row + col) % 3], 0, 1.65, .018, p);
        }
        wallItem(cell, side, p);
      }
      if (rand() < .16) {
        const sheet = add(new THREE.PlaneGeometry(.22, .3), paper, x + rand(-.7, .7), .008, z + rand(-.7, .7));
        sheet.rotation.set(-Math.PI / 2, 0, rand(0, 3));
      }
    } else if (style === 'mine') {
      const ew = world.isRoom(row, col - 1) && world.isRoom(row, col + 1);
      const ns = world.isRoom(row - 1, col) && world.isRoom(row + 1, col);
      if ((row + col) % 3 === 0) {
        const frame = new THREE.Group();
        frame.position.set(x, 0, z);
        const alongX = ew && !ns;
        if (alongX) frame.rotation.y = Math.PI / 2;
        // Rotation by +90 degrees around Y maps local +X to world -Z.
        const sides = alongX ? [[1, 0], [-1, 0]] : [[0, -1], [0, 1]];
        sides.forEach(([dr, dc], i) => {
          if (!world.isRoom(row + dr, col + dc)) {
            add(new THREE.BoxGeometry(.16, WALL_HEIGHT, .18), wood, (i ? 1 : -1) * .91, WALL_HEIGHT / 2, 0, frame);
          }
        });
        add(new THREE.BoxGeometry(CELL, .18, .2), wood, 0, WALL_HEIGHT - .1, 0, frame);
        details.add(frame);
      }
      const straightEW = ew && !world.isRoom(row - 1, col) && !world.isRoom(row + 1, col);
      const straightNS = ns && !world.isRoom(row, col - 1) && !world.isRoom(row, col + 1);
      if (straightEW || straightNS) {
        const track = new THREE.Group();
        track.position.set(x, 0, z);
        track.rotation.y = straightEW ? Math.PI / 2 : 0;
        for (const offset of [-.38, .38]) add(new THREE.BoxGeometry(.06, .035, CELL), rail, offset, .025, 0, track);
        for (const offset of [-.65, 0, .65]) add(new THREE.BoxGeometry(1.05, .025, .15), darkWood, 0, .012, offset, track);
        details.add(track);
      }
    } else if (style === 'forest') {
      for (const side of SIDES) {
        const [dr, dc] = side;
        if (level.at(row + dr, col + dc)?.char !== '#') continue;
        const n = (row * 17 + col * 11 + dr * 3 + dc * 5) % 9;
        if (n === 0 && !used.has([row, col, dr, dc].join(','))) {
          const p = new THREE.Group();
          add(new THREE.CylinderGeometry(.18, .22, WALL_HEIGHT, 6), bark, 0, WALL_HEIGHT / 2, .2, p);
          add(new THREE.ConeGeometry(.55, .9, 6), pine, 0, WALL_HEIGHT - .2, .2, p);
          wallItem(cell, side, p);
        } else if (n === 2) {
          const p = new THREE.Group();
          const log = add(new THREE.CylinderGeometry(.12, .14, 1.1, 6), bark, 0, .12, .25, p);
          log.rotation.z = Math.PI / 2;
          wallItem(cell, side, p);
        }
      }
      if ((row + col) % 7 === 0 && rand() < .45) {
        add(new THREE.ConeGeometry(.4, .7, 5), pine, x + rand(-.4, .4), .35, z + rand(-.4, .4));
      }
    } else if (style === 'warehouse') {
      const nsAisle = world.isRoom(row - 1, col) && world.isRoom(row + 1, col)
        && !world.isRoom(row, col - 1) && !world.isRoom(row, col + 1);
      if (nsAisle && row % 2 === 0) {
        for (const side of [-.82, .82]) {
          add(new THREE.BoxGeometry(.28, 2.2, CELL * .85), steel, x + side, 1.1, z);
          add(new THREE.BoxGeometry(.26, .07, CELL * .8), rust, x + side, .65, z);
          add(new THREE.BoxGeometry(.26, .07, CELL * .8), rust, x + side, 1.4, z);
        }
      }
      if ((row * 3 + col) % 11 === 0) {
        add(new THREE.BoxGeometry(.5, .15, .5), sodium, x, WALL_HEIGHT - .2, z);
      }
      if (rand() < .08) {
        add(new THREE.BoxGeometry(.7, .45, .5), rust, x + rand(-.5, .5), .22, z + rand(-.5, .5));
      }
    } else if (style === 'hospital') {
      for (const side of SIDES) {
        const [dr, dc] = side;
        if (level.at(row + dr, col + dc)?.char !== '#' || used.has([row, col, dr, dc].join(','))) continue;
        const n = (row * 11 + col * 5 + dr + dc) % 8;
        if (n === 0) {
          const p = new THREE.Group();
          add(new THREE.PlaneGeometry(.5, .7), tile, 0, 1.5, .02, p);
          wallItem(cell, side, p);
        } else if (n === 3) {
          const p = new THREE.Group();
          add(new THREE.BoxGeometry(.08, .9, .08), rail, 0, .9, .1, p);
          add(new THREE.BoxGeometry(.5, .08, .08), rail, 0, 1.2, .1, p);
          wallItem(cell, side, p);
        }
      }
      if (rand() < .1) {
        const chair = add(new THREE.BoxGeometry(.45, .55, .45), rail, x + rand(-.6, .6), .28, z + rand(-.6, .6));
        chair.rotation.y = rand(0, 6);
      }
    } else if (style === 'farm') {
      for (const side of SIDES) {
        const [dr, dc] = side;
        if (level.at(row + dr, col + dc)?.char !== '#') continue;
        const n = (row * 9 + col * 13 + dr * 2 + dc) % 8;
        if (n === 0 && !used.has([row, col, dr, dc].join(','))) {
          const p = new THREE.Group();
          add(new THREE.BoxGeometry(.12, WALL_HEIGHT, .12), wood, -.35, WALL_HEIGHT / 2, .1, p);
          add(new THREE.BoxGeometry(.12, WALL_HEIGHT, .12), wood, .35, WALL_HEIGHT / 2, .1, p);
          add(new THREE.BoxGeometry(.9, .12, .12), wood, 0, WALL_HEIGHT - .15, .1, p);
          wallItem(cell, side, p);
        }
      }
      if ((row + col) % 4 === 0 && row > 12 && col < 10) {
        add(new THREE.CylinderGeometry(.04, .05, 1.4, 5), corn, x + rand(-.5, .5), .7, z + rand(-.5, .5));
      }
      if (rand() < .12) {
        add(new THREE.BoxGeometry(.6, .35, .4), hay, x + rand(-.5, .5), .18, z + rand(-.5, .5));
      }
    } else if (style === 'subway') {
      for (const side of SIDES) {
        const [dr, dc] = side;
        if (level.at(row + dr, col + dc)?.char !== '#' || used.has([row, col, dr, dc].join(','))) continue;
        const n = (row * 7 + col * 11 + dr + dc) % 10;
        if (n === 0) {
          const p = new THREE.Group();
          add(new THREE.BoxGeometry(1.2, .35, .06), sign, 0, 2.1, .05, p);
          wallItem(cell, side, p);
        } else if (n === 3) {
          const p = new THREE.Group();
          add(new THREE.CylinderGeometry(.06, .06, WALL_HEIGHT, 6), rail, 0, WALL_HEIGHT / 2, .12, p);
          wallItem(cell, side, p);
        }
      }
      // Stalled-train feel on the open central platform rows.
      if (row >= 10 && row <= 12 && col > 4 && col < 28 && (col % 4 === 0)) {
        add(new THREE.BoxGeometry(.15, 2.2, CELL * .9), steel, x - .9, 1.1, z);
        add(new THREE.BoxGeometry(.15, 2.2, CELL * .9), steel, x + .9, 1.1, z);
      }
      if ((row + col) % 6 === 0) {
        add(new THREE.BoxGeometry(.4, .05, CELL), rail, x, .02, z);
      }
    } else if (style === 'lodge') {
      for (const side of SIDES) {
        const [dr, dc] = side;
        if (level.at(row + dr, col + dc)?.char !== '#') continue;
        const n = (row * 5 + col * 9 + dr * 2 + dc) % 9;
        if (n === 0 && !used.has([row, col, dr, dc].join(','))) {
          const p = new THREE.Group();
          add(new THREE.BoxGeometry(.9, 1.1, .08), wood, 0, 1.4, .06, p);
          add(new THREE.BoxGeometry(.5, .35, .06), ember, 0, 1.15, .1, p);
          wallItem(cell, side, p);
        }
      }
      if (row >= 10 && row <= 12 && rand() < .2) {
        add(new THREE.SphereGeometry(.12, 6, 4), snow, x + rand(-.7, .7), .06, z + rand(-.7, .7));
      }
      if ((row + col) % 8 === 0) {
        add(new THREE.BoxGeometry(.08, 1.6, .08), wood, x + rand(-.6, .6), .8, z + rand(-.6, .6));
      }
    }
  }

  bake(details, []);

  if (style === 'flooded') addWater(add);
}
