import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SCHOOL_AREAS, SCHOOL_BOUNDS, SCHOOL_BUILDINGS, SCHOOL_GATE } from '../data/school.js';
import { FLOOR_COLORS, furnishRoom } from './schoolFurniture.js';
import {
  FLOOR_HEIGHT,
  LEVEL_ROOMS,
  SCHOOL_GROUND_Y,
  SCHOOL_ORIGIN,
  WALL_HEIGHT,
  buildingById,
  floorY,
  inSchool,
  levelKey,
  roomAtLocal,
  roomWalls,
  toLocal,
} from './schoolLayout.js';

/**
 * Khu Trường VA 3D ("Kỳ lân đi học"): sân, phòng (sàn màu theo kiểu phòng, tường thấp kiểu nhà búp bê có lỗ cửa,
 * bày trí bằng InstancedMesh), cổng trường, nhiều tầng cho Nhà học chính & Nhà Hội trường.
 *
 * Dựng lười: chỉ dựng lần đầu Kỳ lân tới trường (người chỉ chơi trên đảo không tốn gì).
 * Mỗi "tầng" (ground = tầng G cả trường, `k3-2` = tầng 2 Nhà học chính…) có nhóm hình & vật cản riêng;
 * chỉ hiện tầng G + đúng tầng Kỳ lân đang đứng.
 */

const [BX0, BZ0, BX1, BZ1] = SCHOOL_BOUNDS;
/** Dải cỏ & cát quanh khu trường (m). */
const GRASS_MARGIN = 10;
const SAND_MARGIN = 15;
const BASE_BOTTOM = -1.4;
/** Hiện khu trường khi Kỳ lân cách trường trong vòng bấy nhiêu mét (ngoài ra ẩn để đỡ tốn). */
const SHOW_MARGIN = 140;
/** Vùng tính là "trong trường" (dùng độ cao & va chạm của trường) — rộng hơn khung đi lại một chút. */
const REGION_MARGIN = 12;
/** Ô lưới tra vật cản (m). */
const CELL = 4;
/** Hàng rào trước cổng trường (cao, dày). */
const FENCE_HEIGHT = 0.9;
const FENCE_THICKNESS = 0.18;
const GATE_HEIGHT = 4.4;
const GATE_PILLAR = 0.9;
/** Lan can kính ở mép tầng trên. */
const RAIL_HEIGHT = 1.05;
/** Biển tên phòng: hiện rõ khi camera trong `near` mét, mất hẳn khi xa hơn `far`. */
const ROOM_LABEL_FADE = { near: 17, far: 27, overview: 'hide' };
const AREA_LABEL_FADE = { near: 55, far: 105, overview: 'show' };
const ROOM_LABEL_Y = 2.3;
const ROOM_LABEL_BACK = 1.2;
const AREA_LABEL_Y = 7;
const LABEL_SCREEN_HEIGHT = 0.026;
/** Chiều cao ảnh biển tên (px) — nhỏ vừa đủ nét để đỡ tốn bộ nhớ (trường có ~150 biển). */
const LABEL_CANVAS_H = 64;
const AREA_LABEL_SCREEN_HEIGHT = 0.034;
const VISITED_LABEL_COLOR = '#2E9C5A';
const TREE_SPACING = 7;

const COLORS = {
  sand: '#EED9A6',
  grass: '#8CC46B',
  paving: '#E7E0D1',
  path: '#D9CDB4',
  wall: '#FBF6EC',
  wallTop: '#6B5E55',
  slab: '#D4CEC3',
  fence: '#FFFFFF',
  fencePost: '#C8102E',
  brick: '#B5452F',
  red: '#C8102E',
  gold: '#F2C230',
  hedge: '#4E9A4A',
  trunk: '#8A5A35',
  crown: ['#5FAF4E', '#4C9A45', '#78BE5A'],
  shell: '#F3ECDD',
  window: '#9FCBE0',
};

const tmpColor = new THREE.Color();
const tmpTop = new THREE.Color();
const tmpMatrix = new THREE.Matrix4();
const tmpPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

/** Hộp có màu đỉnh (mặt trên) riêng — gộp nhiều hộp thành 1 lần vẽ (vertexColors). */
function boxGeom(x0, y0, z0, x1, y1, z1, color, topColor = color) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  g.deleteAttribute('uv');
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  tmpColor.set(color);
  tmpTop.set(topColor);
  for (let i = 0; i < n; i++) {
    const c = i >= 8 && i < 12 ? tmpTop : tmpColor; // đỉnh hộp: đỉnh 8–11 (mặt +y)
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Gộp danh sách hộp thành một Mesh (rỗng → null). */
function mergedMesh(geoms, material, { cast = false, receive = true } = {}) {
  if (!geoms.length) return null;
  const merged = mergeGeometries(geoms);
  geoms.forEach((g) => g.dispose());
  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

/** Biển chữ dạng viên thuốc (sprite cố định cỡ trên màn hình). */
function drawLabel(sprite, text, color, screenHeight) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = 'bold 40px "Be Vietnam Pro", Arial, sans-serif';
  ctx.font = font;
  const width = Math.ceil(ctx.measureText(text).width) + 48;
  canvas.width = width;
  canvas.height = LABEL_CANVAS_H;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(3, 3, width - 6, LABEL_CANVAS_H - 6, (LABEL_CANVAS_H - 6) / 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, LABEL_CANVAS_H / 2 + 3);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  sprite.material.map?.dispose();
  sprite.material.map = texture;
  sprite.material.needsUpdate = true;
  sprite.scale.set((screenHeight * width) / LABEL_CANVAS_H, screenHeight, 1);
}

function createLabel(text, color, screenHeight, fade) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, sizeAttenuation: false }));
  drawLabel(sprite, text, color, screenHeight);
  sprite.userData.fade = fade;
  sprite.renderOrder = 2;
  return sprite;
}

/** Biển tên trên xà cổng trường. */
function gateSignTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = COLORS.red;
  ctx.fillRect(0, 0, 1024, 128);
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 1008, 112);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 50px "Be Vietnam Pro", Arial, sans-serif';
  ctx.fillText('VIETNAM AMERICAN SCHOOL', 512, 50);
  ctx.font = 'bold 28px "Be Vietnam Pro", Arial, sans-serif';
  ctx.fillStyle = COLORS.gold;
  ctx.fillText('TRƯỜNG VA · KỲ LÂN ĐI HỌC', 512, 98);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Hoạ tiết mặt ngoài nhà (tường + 2 ô cửa sổ mỗi ô 4 m × 1 tầng). */
function facadeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = COLORS.shell;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#E2D8C4';
  ctx.fillRect(0, 118, 128, 10);
  ctx.fillStyle = COLORS.window;
  ctx.fillRect(14, 30, 42, 56);
  ctx.fillRect(72, 30, 42, 56);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(33, 30, 4, 56);
  ctx.fillRect(91, 30, 4, 56);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Lưới tra nhanh vật cản hình chữ nhật [x0, z0, x1, z1]. */
function createBoxGrid(boxes) {
  const cells = new Map();
  for (const b of boxes) {
    for (let ix = Math.floor(b[0] / CELL); ix <= Math.floor(b[2] / CELL); ix++) {
      for (let iz = Math.floor(b[1] / CELL); iz <= Math.floor(b[3] / CELL); iz++) {
        const key = ix * 1000 + iz;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(b);
      }
    }
  }
  return {
    /** Gọi fn(box) cho các vật cản quanh (x, z) trong bán kính r. */
    near(x, z, r, fn) {
      for (let ix = Math.floor((x - r) / CELL); ix <= Math.floor((x + r) / CELL); ix++) {
        for (let iz = Math.floor((z - r) / CELL); iz <= Math.floor((z + r) / CELL); iz++) {
          const list = cells.get(ix * 1000 + iz);
          if (list) for (const b of list) fn(b);
        }
      }
    },
  };
}

/**
 * @param {THREE.Scene} scene
 * @returns {{
 *   region: { contains: (x: number, z: number) => boolean, groundHeight: (x: number, z: number) => number,
 *     resolve: (pos: THREE.Vector3, radius: number) => void },
 *   ensureBuilt: () => void,
 *   setLevel: (building: string | null, floor: number) => void,
 *   level: () => { building: string | null, floor: number, key: string },
 *   roomAt: (x: number, z: number) => object | null,
 *   setVisited: (ids: Iterable<string>) => void,
 *   update: (delta: number, elapsed: number, player: THREE.Vector3) => void,
 * }}
 */
export function createSchool(scene) {
  const root = new THREE.Group();
  root.name = 'school';
  root.position.set(SCHOOL_ORIGIN.x, 0, SCHOOL_ORIGIN.z); // mọi thứ bên trong dựng theo toạ độ trong trường
  root.visible = false;
  scene.add(root);

  /** levelKey → { group, grid, platforms, labels: Map<roomId, sprite> } */
  const levels = new Map();
  const shells = new Map(); // buildingId → { shell: Mesh, rail: Group }
  const visited = new Set();
  let built = false;
  let current = { building: null, floor: 0, key: 'ground' };

  const mats = {
    tile: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }),
    wall: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    furniture: new THREE.MeshStandardMaterial({ roughness: 0.7 }),
    water: new THREE.MeshStandardMaterial({ color: '#39A7D8', roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.88 }),
    slab: new THREE.MeshStandardMaterial({ color: COLORS.slab, roughness: 0.95 }),
    glass: new THREE.MeshStandardMaterial({ color: '#BFE6F2', roughness: 0.1, transparent: true, opacity: 0.35, depthWrite: false }),
    railTop: new THREE.MeshStandardMaterial({ color: '#8E959E', roughness: 0.5 }),
    facade: new THREE.MeshStandardMaterial({ map: facadeTexture(), roughness: 0.9 }),
  };
  const unit = {
    box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 14).translate(0, 0.5, 0),
    sph: new THREE.SphereGeometry(0.5, 14, 10).translate(0, 0.5, 0),
  };

  /** Bày trí (InstancedMesh theo hình dạng, màu theo từng khối). */
  function furnitureMeshes(items) {
    const meshes = [];
    for (const shape of ['box', 'cyl', 'sph']) {
      const list = items.filter((it) => it.s === shape);
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(unit[shape], mats.furniture, list.length);
      list.forEach((it, i) => {
        tmpPos.set(it.x, it.y, it.z);
        tmpQuat.setFromAxisAngle(UP, it.ry ?? 0);
        tmpScale.set(Math.max(it.w, 0.001), Math.max(it.h, 0.001), Math.max(it.d, 0.001));
        mesh.setMatrixAt(i, tmpMatrix.compose(tmpPos, tmpQuat, tmpScale));
        mesh.setColorAt(i, tmpColor.set(it.c));
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      meshes.push(mesh);
    }
    return meshes;
  }

  /** Dựng một tầng: sàn phòng, tường, bày trí, mặt nước, biển tên + dữ liệu va chạm. */
  function buildLevel(key, rooms) {
    const group = new THREE.Group();
    const upper = key !== 'ground';
    const building = upper ? buildingById(rooms[0].building) : null;
    const floor = upper ? rooms[0].floor : 0;
    group.position.y = upper ? floorY(floor) : SCHOOL_GROUND_Y;

    const tiles = [];
    const walls = [];
    const items = [];
    const platforms = [];
    const blockers = [];
    const water = [];
    const colliders = [];
    if (upper) {
      const [x0, z0, x1, z1] = building.rect;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.4, z1 - z0), mats.slab);
      slab.position.set((x0 + x1) / 2, -0.21, (z0 + z1) / 2);
      slab.receiveShadow = true;
      group.add(slab);
    }
    for (const room of rooms) {
      const [x0, z0, x1, z1] = room.rect;
      tiles.push(boxGeom(x0, -0.05, z0, x1, 0, z1, FLOOR_COLORS[room.kind] ?? COLORS.paving));
      for (const [a, b, c, d] of roomWalls(room)) {
        walls.push(boxGeom(a, 0, b, c, WALL_HEIGHT, d, COLORS.wall, COLORS.wallTop));
        colliders.push([a, b, c, d]);
      }
      const f = furnishRoom(room);
      items.push(...f.items);
      platforms.push(...f.platforms);
      blockers.push(...f.blockers);
      water.push(...f.water);
    }
    for (const it of items) if (it.solid) colliders.push([it.x - it.w / 2, it.z - it.d / 2, it.x + it.w / 2, it.z + it.d / 2]);
    colliders.push(...blockers);
    if (!upper) colliders.push(...siteColliders());

    const tileMesh = mergedMesh(tiles, mats.tile);
    const wallMesh = mergedMesh(walls, mats.wall, { cast: true });
    const waterMesh = water.length
      ? mergedMesh(water.map(([a, b, c, d]) => boxGeom(a, -0.3, b, c, 0.07, d, '#ffffff')), mats.water, { receive: false })
      : null;
    for (const m of [tileMesh, wallMesh, waterMesh, ...furnitureMeshes(items)]) if (m) group.add(m);

    // Biển tên phòng (bỏ hành lang).
    const labels = new Map();
    for (const room of rooms) {
      if (room.kind === 'corridor') continue;
      const [x0, z0, x1, z1] = room.rect;
      const sprite = createLabel(`${room.icon} ${room.name}`, areaColor(room.area), LABEL_SCREEN_HEIGHT, ROOM_LABEL_FADE);
      // Biển đặt sát tường phía Bắc (như biển tên trên bảng) để không bị Kỳ lân đứng giữa phòng che.
      sprite.position.set((x0 + x1) / 2, ROOM_LABEL_Y, z0 + Math.min(ROOM_LABEL_BACK, (z1 - z0) / 3));
      sprite.userData.room = room;
      group.add(sprite);
      labels.set(room.id, sprite);
    }

    root.add(group);
    levels.set(key, { group, grid: createBoxGrid(colliders), platforms, labels, building, floor });
  }

  function areaColor(id) {
    return SCHOOL_AREAS.find((a) => a.id === id)?.color ?? '#7A7A7A';
  }

  /** Hàng rào trước cổng (z = cổng), chừa lối qua cổng. */
  function fenceSegments() {
    const half = SCHOOL_GATE.width / 2;
    const z = SCHOOL_GATE.z;
    const t = FENCE_THICKNESS / 2;
    return [
      [BX0, z - t, SCHOOL_GATE.x - half, z + t],
      [SCHOOL_GATE.x + half, z - t, BX1, z + t],
    ];
  }

  function siteColliders() {
    const half = SCHOOL_GATE.width / 2;
    const p = GATE_PILLAR / 2;
    const { x, z } = SCHOOL_GATE;
    return [
      ...fenceSegments(),
      [x - half - p, z - p, x - half + p, z + p],
      [x + half - p, z - p, x + half + p, z + p],
    ];
  }

  /** Nền đảo trường (cát, cỏ, sân lát), hàng rào, cổng, cây, biển tên khu. */
  function buildSite() {
    const site = new THREE.Group();
    const base = [
      boxGeom(BX0 - SAND_MARGIN, BASE_BOTTOM, BZ0 - SAND_MARGIN, BX1 + SAND_MARGIN, -0.12, BZ1 + SAND_MARGIN, COLORS.sand),
      boxGeom(BX0 - GRASS_MARGIN, BASE_BOTTOM, BZ0 - GRASS_MARGIN, BX1 + GRASS_MARGIN, -0.02, BZ1 + GRASS_MARGIN, COLORS.grass),
      boxGeom(BX0, -0.1, BZ0, BX1, 0.0, BZ1, COLORS.paving),
      // Đường vào cổng (từ mép cát tới cổng).
      boxGeom(SCHOOL_GATE.x - 2.5, -0.1, BZ1, SCHOOL_GATE.x + 2.5, 0.005, BZ1 + SAND_MARGIN, COLORS.path),
    ];
    site.add(mergedMesh(base, mats.tile));

    // Hàng rào trắng – cột đỏ.
    const fence = [];
    for (const [a, b, c, d] of fenceSegments()) {
      fence.push(boxGeom(a, 0.5, b, c, FENCE_HEIGHT, d, COLORS.fence));
      fence.push(boxGeom(a, 0.2, b, c, 0.3, d, COLORS.fence));
      for (let x = a; x <= c; x += 2.5) fence.push(boxGeom(x - 0.1, 0, b - 0.04, x + 0.1, FENCE_HEIGHT + 0.12, d + 0.04, COLORS.fencePost));
    }
    // Bờ rào cây quanh khu trường (chừa lối vào cổng).
    const hedge = (a, b, c, d) => fence.push(boxGeom(a, 0, b, c, 0.8, d, COLORS.hedge));
    hedge(BX0 - 1, BZ0 - 1, BX1 + 1, BZ0);
    hedge(BX0 - 1, BZ0, BX0, BZ1 + 1);
    hedge(BX1, BZ0, BX1 + 1, BZ1 + 1);
    hedge(BX0 - 1, BZ1, SCHOOL_GATE.x - 2.5, BZ1 + 1);
    hedge(SCHOOL_GATE.x + 2.5, BZ1, BX1 + 1, BZ1 + 1);
    // Cổng: 2 trụ gạch + xà đỏ có biển tên.
    const half = SCHOOL_GATE.width / 2;
    const p = GATE_PILLAR / 2;
    const { x: gx, z: gz } = SCHOOL_GATE;
    for (const sx of [gx - half, gx + half]) {
      fence.push(boxGeom(sx - p, 0, gz - p, sx + p, GATE_HEIGHT, gz + p, COLORS.brick, COLORS.gold));
    }
    const fenceMesh = mergedMesh(fence, mats.wall, { cast: true });
    site.add(fenceMesh);
    const signMat = new THREE.MeshStandardMaterial({ map: gateSignTexture(), roughness: 0.6 });
    const beamMat = new THREE.MeshStandardMaterial({ color: COLORS.red, roughness: 0.6 });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(SCHOOL_GATE.width + GATE_PILLAR, 1.1, 0.5), [beamMat, beamMat, beamMat, beamMat, signMat, signMat]);
    beam.position.set(gx, GATE_HEIGHT - 0.9, gz);
    beam.castShadow = true;
    site.add(beam);

    // Cột cờ ở sảnh vào.
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 9, 10), mats.railTop);
    pole.position.set(-59, 4.5, 40);
    pole.castShadow = true;
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.1, 1.7), beamMat);
    flag.position.set(-59, 8.3, 40.9);
    site.add(pole, flag);

    // Cây quanh trường (trên dải cỏ, ngoài hàng rào).
    const trees = [];
    const ring = GRASS_MARGIN / 2;
    for (let x = BX0 - ring; x <= BX1 + ring; x += TREE_SPACING) {
      trees.push([x, BZ0 - ring]);
      if (Math.abs(x - SCHOOL_GATE.x) > 5) trees.push([x, BZ1 + ring]);
    }
    for (let z = BZ0 - ring + TREE_SPACING; z < BZ1 + ring; z += TREE_SPACING) {
      trees.push([BX0 - ring, z]);
      trees.push([BX1 + ring, z]);
    }
    const trunk = new THREE.InstancedMesh(unit.cyl, mats.furniture, trees.length);
    const crown = new THREE.InstancedMesh(unit.sph, mats.furniture, trees.length);
    trees.forEach(([x, z], i) => {
      const s = 0.85 + ((i * 37) % 10) / 25;
      tmpQuat.identity();
      trunk.setMatrixAt(i, tmpMatrix.compose(tmpPos.set(x, 0, z), tmpQuat, tmpScale.set(0.35, 1.6 * s, 0.35)));
      trunk.setColorAt(i, tmpColor.set(COLORS.trunk));
      crown.setMatrixAt(i, tmpMatrix.compose(tmpPos.set(x, 1.2 * s, z), tmpQuat, tmpScale.set(2.6 * s, 2.6 * s, 2.6 * s)));
      crown.setColorAt(i, tmpColor.set(COLORS.crown[i % COLORS.crown.length]));
    });
    for (const m of [trunk, crown]) {
      m.castShadow = true;
      m.computeBoundingSphere();
      site.add(m);
    }

    // Biển tên các khu (hiện từ xa & khi xem toàn cảnh).
    for (const area of SCHOOL_AREAS) {
      const rooms = LEVEL_ROOMS.get('ground').filter((r) => r.area === area.id);
      if (!rooms.length) continue;
      const b = SCHOOL_BUILDINGS.find((bb) => bb.id === area.id);
      const rect = b?.rect ?? [
        Math.min(...rooms.map((r) => r.rect[0])), Math.min(...rooms.map((r) => r.rect[1])),
        Math.max(...rooms.map((r) => r.rect[2])), Math.max(...rooms.map((r) => r.rect[3])),
      ];
      const floors = b ? ` · ${b.floors.length} tầng` : '';
      const sprite = createLabel(`${area.icon} ${area.name}${floors}`, area.color, AREA_LABEL_SCREEN_HEIGHT, AREA_LABEL_FADE);
      sprite.position.set((rect[0] + rect[2]) / 2, AREA_LABEL_Y, (rect[1] + rect[3]) / 2);
      site.add(sprite);
    }
    root.add(site);
  }

  /** Mặt ngoài nhà (cao tới tầng đang đứng) + lan can kính ở mép tầng — chỉ hiện khi đang ở tầng trên. */
  function buildShells() {
    for (const b of SCHOOL_BUILDINGS) {
      const [x0, z0, x1, z1] = b.rect;
      const shell = new THREE.Mesh(new THREE.BufferGeometry(), mats.facade);
      shell.castShadow = false;
      shell.receiveShadow = true;
      shell.visible = false;
      const rail = new THREE.Group();
      const t = 0.08;
      const sides = [
        [x0, z0, x1, z0 + t],
        [x0, z1 - t, x1, z1],
        [x0, z0, x0 + t, z1],
        [x1 - t, z0, x1, z1],
      ];
      rail.add(mergedMesh(sides.map(([a, bb, c, d]) => boxGeom(a, 0, bb, c, RAIL_HEIGHT, d, '#ffffff')), mats.glass, { receive: false }));
      rail.add(mergedMesh(sides.map(([a, bb, c, d]) => boxGeom(a - 0.02, RAIL_HEIGHT, bb - 0.02, c + 0.02, RAIL_HEIGHT + 0.07, d + 0.02, '#ffffff')), mats.railTop));
      rail.visible = false;
      root.add(shell, rail);
      shells.set(b.id, { shell, rail, rect: b.rect });
    }
  }

  /** Mặt ngoài 4 phía của nhà, từ đất lên tới `height` (UV: mỗi ô 4 m × 1 tầng). */
  function facadeGeometry(rect, height) {
    const [x0, z0, x1, z1] = rect;
    const e = 0.03; // nhô ra ngoài mép sàn một chút
    const quads = [
      [[x0 - e, z1 + e], [x1 + e, z1 + e]], // Nam (nhìn từ +z)
      [[x1 + e, z0 - e], [x0 - e, z0 - e]], // Bắc
      [[x1 + e, z1 + e], [x1 + e, z0 - e]], // Đông
      [[x0 - e, z0 - e], [x0 - e, z1 + e]], // Tây
    ];
    const pos = [];
    const uv = [];
    const idx = [];
    const top = height - 0.02;
    for (const [[ax, az], [bx, bz]] of quads) {
      const len = Math.hypot(bx - ax, bz - az);
      const base = pos.length / 3;
      pos.push(ax, 0, az, bx, 0, bz, bx, top, bz, ax, top, az);
      const u = len / 4;
      const v = top / FLOOR_HEIGHT;
      uv.push(0, 0, u, 0, u, v, 0, v);
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function ensureBuilt() {
    if (built) return;
    built = true;
    buildSite();
    for (const [key, rooms] of LEVEL_ROOMS) buildLevel(key, rooms);
    buildShells();
    applyVisited();
    applyLevel();
  }

  // ── Tầng đang đứng ────────────────────────────────────────────────────
  function applyLevel() {
    if (!built) return;
    for (const [key, lvl] of levels) {
      if (key === 'ground') continue;
      lvl.group.visible = key === current.key;
    }
    // Ở tầng trên: ẩn biển tên tầng G của chính toà nhà đó (bị sàn che).
    for (const sprite of levels.get('ground').labels.values()) {
      const room = sprite.userData.room;
      sprite.visible = !(current.floor > 0 && room.building === current.building);
    }
    for (const [id, s] of shells) {
      const on = current.floor > 0 && current.building === id;
      s.rail.visible = on;
      s.shell.visible = on;
      if (on) {
        s.shell.geometry.dispose();
        s.shell.geometry = facadeGeometry(s.rect, floorY(current.floor) - 0.01);
        s.rail.position.y = floorY(current.floor);
      }
    }
  }

  /**
   * Đổi tầng đang đứng (gọi TRƯỚC khi dịch chuyển Kỳ lân tới cầu thang tầng mới).
   * @param {string | null} building
   * @param {number} floor  0 = tầng G
   */
  function setLevel(building, floor) {
    const key = levelKey(building, floor);
    if (key === current.key) return;
    current = { building: floor > 0 ? building : null, floor: floor > 0 ? floor : 0, key };
    applyLevel();
  }

  // ── Biển tên phòng đã ghé (thêm dấu ✓, đổi màu xanh) ─────────────────
  function applyVisited() {
    if (!built) return;
    for (const lvl of levels.values()) {
      for (const sprite of lvl.labels.values()) {
        const room = sprite.userData.room;
        if (!room.visit) continue;
        const done = visited.has(room.id);
        if (sprite.userData.done === done) continue;
        sprite.userData.done = done;
        drawLabel(sprite, `${done ? '✓' : room.icon} ${room.name}`, done ? VISITED_LABEL_COLOR : areaColor(room.area), LABEL_SCREEN_HEIGHT);
      }
    }
  }

  /** @param {Iterable<string>} ids phòng đã ghé */
  function setVisited(ids) {
    visited.clear();
    for (const id of ids) visited.add(id);
    applyVisited();
  }

  // ── Vùng trường cho island.groundHeight / island.resolve ─────────────
  function platformHeight(lvl, x, z) {
    let hgt = 0;
    for (const p of lvl.platforms) {
      const [x0, z0, x1, z1] = p.rect;
      if (x >= x0 && x <= x1 && z >= z0 && z <= z1) hgt = Math.max(hgt, p.h);
    }
    return hgt;
  }

  function insideRect(rect, x, z) {
    return x >= rect[0] && x <= rect[2] && z >= rect[1] && z <= rect[3];
  }

  const region = {
    contains: (x, z) => inSchool(x, z, REGION_MARGIN),
    groundHeight(x, z) {
      ensureBuilt();
      const p = toLocal(x, z);
      const lvl = levels.get(current.key);
      if (current.floor > 0 && insideRect(lvl.building.rect, p.x, p.z)) return floorY(current.floor) + platformHeight(lvl, p.x, p.z);
      return SCHOOL_GROUND_Y + platformHeight(levels.get('ground'), p.x, p.z);
    },
    resolve(pos, radius) {
      ensureBuilt();
      let x = pos.x - SCHOOL_ORIGIN.x;
      let z = pos.z - SCHOOL_ORIGIN.z;
      const lvl = levels.get(current.key);
      const clampTo = ([x0, z0, x1, z1]) => {
        x = Math.min(Math.max(x, x0 + radius), x1 - radius);
        z = Math.min(Math.max(z, z0 + radius), z1 - radius);
      };
      for (let pass = 0; pass < 2; pass++) {
        lvl.grid.near(x, z, radius, (b) => {
          const cx = Math.min(Math.max(x, b[0]), b[2]);
          const cz = Math.min(Math.max(z, b[1]), b[3]);
          const dx = x - cx;
          const dz = z - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 >= radius * radius) return;
          if (d2 > 1e-10) {
            const d = Math.sqrt(d2);
            x = cx + (dx / d) * radius;
            z = cz + (dz / d) * radius;
          } else {
            // Tâm lọt hẳn vào trong vật cản: đẩy ra cạnh gần nhất.
            const out = [x - b[0], b[2] - x, z - b[1], b[3] - z];
            const m = Math.min(...out);
            if (m === out[0]) x = b[0] - radius;
            else if (m === out[1]) x = b[2] + radius;
            else if (m === out[2]) z = b[1] - radius;
            else z = b[3] + radius;
          }
        });
      }
      if (current.floor > 0) clampTo(lvl.building.rect);
      clampTo(SCHOOL_BOUNDS);
      pos.x = x + SCHOOL_ORIGIN.x;
      pos.z = z + SCHOOL_ORIGIN.z;
    },
  };

  /**
   * Phòng Kỳ lân đang đứng (theo tầng hiện tại), toạ độ thế giới.
   * @param {number} x
   * @param {number} z
   */
  function roomAt(x, z) {
    const p = toLocal(x, z);
    return roomAtLocal(p.x, p.z, current.building, current.floor);
  }

  /** @param {number} _delta @param {number} _elapsed @param {THREE.Vector3} player */
  function update(_delta, _elapsed, player) {
    const near = inSchool(player.x, player.z, SHOW_MARGIN);
    if (near) ensureBuilt();
    root.visible = near;
    if (!region.contains(player.x, player.z) && current.key !== 'ground') setLevel(null, 0); // đã rời trường (vd bấm 🏠)
  }

  return {
    region,
    ensureBuilt,
    setLevel,
    level: () => ({ ...current }),
    roomAt,
    setVisited,
    update,
  };
}
