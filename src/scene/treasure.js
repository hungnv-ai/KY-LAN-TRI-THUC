import * as THREE from 'three';
import { TREASURE } from '../config.js';
import { WALK_RADIUS, bridgeHeight } from './islandLayout.js';

/** Không giấu rương sát Quảng trường (m tính từ tâm đảo). */
const MIN_RADIUS = 9;
/** Chừa mép đảo (m) để rương không nằm sát mép nước. */
const EDGE_MARGIN = 3;
/** Khoảng trống quanh rương (m) — không đè cây, đá, cột Vùng Đất. */
const CLEARANCE = 1.4;
const MAX_TRIES = 400;
const POP_SPEED = 6;
const LID_OPEN_ANGLE = -1.9;
const SPARKLE_COUNT = 10;
const COLORS = { wood: '#8A5A2B', woodDark: '#6B4220', gold: '#F2C230', mound: '#B88A5A', gem: '#FF5C8A' };

/** Số giả ngẫu nhiên có hạt giống (mulberry32) — cùng ngày ra cùng chỗ trên mọi máy. */
function seededRandom(text) {
  let a = 2166136261;
  for (let i = 0; i < text.length; i++) a = Math.imul(a ^ text.charCodeAt(i), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Chỗ giấu kho báu hôm nay (giống nhau cho mọi người) + tâm vùng gợi ý (lệch khỏi rương, để phải tìm).
 *
 * @param {string} day  khoá ngày (giờ VN), vd "2026-11-12"
 * @param {{ isFree: (x: number, z: number, margin?: number) => boolean }} island
 * @returns {{ x: number, z: number, hint: { x: number, z: number } }}
 */
export function treasureSpot(day, island) {
  const rand = seededRandom(`${day}treasure`);
  const maxR = WALK_RADIUS - EDGE_MARGIN;
  let spot = null;
  for (let i = 0; i < MAX_TRIES && !spot; i++) {
    const a = rand() * Math.PI * 2;
    const r = MIN_RADIUS + Math.sqrt(rand()) * (maxR - MIN_RADIUS);
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    if (bridgeHeight(x, z) < 0 && island.isFree(x, z, CLEARANCE)) spot = { x, z };
  }
  spot ??= { x: 0, z: -MIN_RADIUS };
  const ha = rand() * Math.PI * 2;
  const hr = rand() * TREASURE.HINT_RADIUS * 0.6;
  return { ...spot, hint: { x: spot.x + Math.sin(ha) * hr, z: spot.z + Math.cos(ha) * hr } };
}

/**
 * Rương kho báu nửa vùi trong ụ đất, chỉ lộ ra (lấp lánh) khi Kỳ lân lại gần. Mở thì nắp bật lên.
 *
 * @param {THREE.Scene} scene
 * @returns {{ place: (x: number, z: number, y: number) => void, setOpened: (opened: boolean) => void,
 *   update: (delta: number, elapsed: number, playerDistance: number) => void, position: THREE.Vector3 }}
 */
export function createTreasureChest(scene) {
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });
  const root = new THREE.Group();
  root.name = 'treasure';
  root.visible = false;
  scene.add(root);

  const mound = new THREE.Mesh(new THREE.SphereGeometry(0.9, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(COLORS.mound, { roughness: 1 }));
  mound.scale.set(1, 0.32, 0.85);
  mound.receiveShadow = true;
  root.add(mound);

  const chest = new THREE.Group();
  chest.position.y = 0.12;
  chest.rotation.z = 0.12; // nghiêng nhẹ như vừa trồi lên khỏi đất
  root.add(chest);
  const wood = mat(COLORS.wood);
  const gold = mat(COLORS.gold, { metalness: 0.6, roughness: 0.3, emissive: '#5A3D00', emissiveIntensity: 0.3 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.36, 0.46), wood);
  body.position.y = 0.18;
  chest.add(body);
  for (const x of [-0.25, 0.25]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.48), gold);
    band.position.set(x, 0.18, 0);
    chest.add(band);
  }
  // Nắp cong, xoay quanh bản lề phía sau.
  const hinge = new THREE.Group();
  hinge.position.set(0, 0.36, -0.23);
  chest.add(hinge);
  const lidGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.7, 16, 1, false, 0, Math.PI);
  lidGeo.rotateZ(Math.PI / 2);
  lidGeo.rotateX(Math.PI / 2);
  lidGeo.translate(0, 0, 0.23);
  const lid = new THREE.Mesh(lidGeo, mat(COLORS.woodDark));
  hinge.add(lid);
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.04), gold);
  lock.position.set(0, 0.3, 0.24);
  chest.add(lock);
  // Đá quý bên trong (hiện khi mở).
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), mat(COLORS.gem, { emissive: COLORS.gem, emissiveIntensity: 0.6, roughness: 0.2 }));
  gem.position.y = 0.42;
  gem.visible = false;
  chest.add(gem);
  chest.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  // Lấp lánh quanh rương.
  const sparkleMat = new THREE.MeshBasicMaterial({ color: '#FFE680', transparent: true, depthWrite: false });
  const sparkleGeo = new THREE.OctahedronGeometry(0.05);
  const sparkles = Array.from({ length: SPARKLE_COUNT }, (_, i) => {
    const s = new THREE.Mesh(sparkleGeo, sparkleMat);
    s.userData = { a: (i / SPARKLE_COUNT) * Math.PI * 2, r: 0.5 + (i % 3) * 0.18, speed: 0.6 + (i % 4) * 0.25 };
    root.add(s);
    return s;
  });

  let reveal = 0;
  let opened = false;
  let lidAngle = 0;

  function place(x, z, y) {
    root.position.set(x, y, z);
    root.rotation.y = Math.atan2(-x, -z); // quay mặt rương về phía tâm đảo
  }

  function setOpened(value) {
    opened = value;
    gem.visible = value;
  }

  function update(delta, elapsed, playerDistance) {
    const want = playerDistance < TREASURE.REVEAL_DISTANCE ? 1 : 0;
    reveal += (want - reveal) * Math.min(1, delta * POP_SPEED);
    root.visible = reveal > 0.02;
    if (!root.visible) return;
    root.scale.setScalar(0.3 + reveal * 0.7);
    lidAngle += ((opened ? LID_OPEN_ANGLE : 0) - lidAngle) * Math.min(1, delta * 4);
    hinge.rotation.x = lidAngle;
    gem.rotation.y = elapsed * 2;
    gem.position.y = 0.42 + Math.sin(elapsed * 3) * 0.04;
    sparkleMat.opacity = (opened ? 0.35 : 0.9) * reveal;
    for (const s of sparkles) {
      const { a, r, speed } = s.userData;
      const t = elapsed * speed + a;
      s.position.set(Math.sin(t) * r, 0.35 + Math.abs(Math.sin(t * 1.7)) * 0.5, Math.cos(t) * r);
      s.rotation.y = t * 2;
    }
  }

  return { place, setOpened, update, position: root.position };
}
