import * as THREE from 'three';
import { gapAngle, polar } from './islandLayout.js';
import { mergedMesh, part } from './lowPoly.js';
import { createSeeThrough } from './seeThrough.js';

/**
 * Đồ trang trí sự kiện quanh quảng trường (đặt trong các khoảng cỏ giữa 5 con đường):
 *   - Noel: cây thông lớn có đèn nhấp nháy + quà, người tuyết, xe tuần lộc, lều tuyết;
 *   - Tết: cây mai, cây đào treo lì xì, cây nêu + mâm bánh chưng, cổng câu đối + trống hội.
 * Khoảng giữa đường 0 và 1 đã có chuông vàng (goldenBell.js).
 */

/** Khoảng cách từ tâm quảng trường tới món trang trí (m). */
const PROP_DISTANCE = 8.6;
/** Khoảng cỏ 4 nằm đúng hướng camera lúc vào game → món đặt ở đây lùi xa và lệch sang bên, không chắn Kỳ lân. */
const ASIDE = { distance: 12.5, turn: 0.42 };
/** Đèn nhấp nháy: số nhóm sáng so le. */
const BULB_PHASES = 3;
const BULB_COLORS = ['#FF5252', '#FFD740', '#40C4FF', '#69F0AE', '#FF80AB'];

/** Khối cầu / hộp / trụ ngắn gọn để ghép (part đã tô màu). */
const ball = (r, color, x, y, z, seg = 12) => part(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 4)), color, x, y, z);
const box = (w, h, d, color, x, y, z) => part(new THREE.BoxGeometry(w, h, d), color, x, y, z);
const tube = (r0, r1, h, color, x, y, z, seg = 10) => part(new THREE.CylinderGeometry(r0, r1, h, seg), color, x, y, z);

/** Thanh thẳng nối hai điểm. */
function rod(a, b, r0, r1, color, seg = 6) {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const dir = to.clone().sub(from);
  const g = new THREE.CylinderGeometry(r1, r0, dir.length(), seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  const mid = from.add(to).multiplyScalar(0.5);
  return part(g, color, mid.x, mid.y, mid.z);
}

function glowMat(color, intensity = 0.7) {
  return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.35 });
}

/** Hộp quà có nơ. */
function giftParts(size, color, ribbon, x, y, z) {
  const h = size * 0.85;
  return [
    box(size, h, size, color, x, y + h / 2, z),
    box(size * 1.03, h * 1.02, size * 0.18, ribbon, x, y + h / 2, z),
    box(size * 0.18, h * 1.02, size * 1.03, ribbon, x, y + h / 2, z),
    ball(size * 0.14, ribbon, x - size * 0.14, y + h + size * 0.08, z, 8),
    ball(size * 0.14, ribbon, x + size * 0.14, y + h + size * 0.08, z, 8),
  ];
}

function starGeometry(outer, inner, depth) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer;
    const a = (i / 10) * Math.PI * 2;
    shape[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return g;
}

// ── Noel ─────────────────────────────────────────────────────────────────

function christmasTree() {
  const g = new THREE.Group();
  const parts = [tube(0.28, 0.4, 1.1, '#6E4F38', 0, 0.55, 0)];
  const TIERS = [[2.3, 2.3, 1.9], [1.85, 2.1, 3.2], [1.4, 1.9, 4.4], [0.95, 1.6, 5.5]];
  TIERS.forEach(([r, h, y], i) => {
    parts.push(part(new THREE.ConeGeometry(r, h, 14), i % 2 ? '#2F7D4A' : '#276B3E', 0, y, 0));
    parts.push(part(new THREE.ConeGeometry(r * 0.55, h * 0.5, 14), '#F4F9FF', 0, y + h * 0.27, 0)); // tuyết đọng trên từng tầng
  });
  // Quà dưới gốc cây.
  const GIFTS = [['#C62828', '#FFD54F', 0.7], ['#1750B5', '#FFFFFF', 0.55], ['#C49C57', '#C62828', 0.6], ['#2E7D32', '#FFD54F', 0.5], ['#FFFFFF', '#C62828', 0.6], ['#8E24AA', '#FFD54F', 0.45], ['#009082', '#FFFFFF', 0.62]];
  GIFTS.forEach(([c, r, s], i) => {
    const a = (i / GIFTS.length) * Math.PI * 2;
    parts.push(...giftParts(s, c, r, Math.sin(a) * 1.75, 0, Math.cos(a) * 1.75));
  });
  g.add(mergedMesh(parts));

  // Dây đèn xoắn quanh cây, chia nhóm để nhấp nháy so le.
  const bulbGeo = new THREE.SphereGeometry(0.1, 8, 6);
  const BULBS = 96;
  const perColor = BULB_COLORS.map(() => []);
  for (let i = 0; i < BULBS; i++) {
    const t = i / BULBS;
    const y = 1.15 + t * 4.9;
    const r = 2.25 * (1 - t) + 0.22;
    const a = t * Math.PI * 2 * 6.5;
    perColor[i % BULB_COLORS.length].push([Math.sin(a) * r, y, Math.cos(a) * r]);
  }
  const bulbs = perColor.map((list, k) => {
    const mesh = new THREE.InstancedMesh(bulbGeo, glowMat(BULB_COLORS[k]), list.length);
    const m = new THREE.Matrix4();
    list.forEach((p, i) => mesh.setMatrixAt(i, m.setPosition(...p)));
    g.add(mesh);
    return mesh.material;
  });
  const star = new THREE.Mesh(starGeometry(0.55, 0.24, 0.16), glowMat('#FFC93C', 0.9));
  star.position.y = 6.75;
  g.add(star);
  const light = new THREE.PointLight('#FFD9A0', 0, 16, 1.5);
  light.position.set(0, 3, 0);
  g.add(light);
  return {
    object: g,
    radius: 2.2,
    update(elapsed, night) {
      bulbs.forEach((m, k) => (m.emissiveIntensity = (0.35 + night * 1.6) * (0.55 + 0.45 * Math.sin(elapsed * 2.6 + ((k % BULB_PHASES) * Math.PI * 2) / BULB_PHASES))));
      star.rotation.y = elapsed * 0.9;
      star.material.emissiveIntensity = 0.7 + night * 1.3;
      light.intensity = night * 26;
    },
  };
}

function snowman(scale = 1, hat = '#1B1B1B', scarf = '#C62828') {
  const white = '#F7FBFF';
  const parts = [
    ball(0.75, white, 0, 0.62, 0, 18),
    ball(0.54, white, 0, 1.58, 0, 18),
    ball(0.4, white, 0, 2.3, 0, 18),
    ball(0.05, '#1B1B1B', -0.14, 2.4, 0.36, 8),
    ball(0.05, '#1B1B1B', 0.14, 2.4, 0.36, 8),
    rod([0, 2.3, 0.36], [0, 2.26, 0.78], 0.07, 0.005, '#F57C00', 8),
    part(new THREE.TorusGeometry(0.4, 0.1, 8, 20).rotateX(Math.PI / 2), scarf, 0, 1.98, 0),
    box(0.18, 0.6, 0.08, scarf, 0.2, 1.68, 0.5),
    tube(0.5, 0.5, 0.06, hat, 0, 2.62, 0, 18),
    tube(0.3, 0.32, 0.45, hat, 0, 2.86, 0, 18),
    tube(0.33, 0.33, 0.1, scarf, 0, 2.7, 0, 18),
    rod([-0.45, 1.7, 0], [-1.15, 2.15, 0.1], 0.04, 0.025, '#6E4F38'),
    rod([0.45, 1.7, 0], [1.15, 2.1, 0.1], 0.04, 0.025, '#6E4F38'),
  ];
  for (let i = 0; i < 5; i++) {
    const a = (i / 4 - 0.5) * 1.1;
    parts.push(ball(0.025, '#1B1B1B', Math.sin(a) * 0.24, 2.2 - Math.cos(a) * 0.05, 0.36, 6)); // miệng cười
  }
  for (let i = 0; i < 3; i++) parts.push(ball(0.05, '#C62828', 0, 1.38 + i * 0.2, 0.53 - Math.abs(i - 1) * 0.03, 8));
  const mesh = mergedMesh(parts, { roughness: 0.9 });
  mesh.scale.setScalar(scale);
  return mesh;
}

function snowmen() {
  const g = new THREE.Group();
  const big = snowman(1);
  const small = snowman(0.62, '#1750B5', '#FFB300');
  small.position.set(1.55, 0, 0.55);
  g.add(big, small);
  return {
    object: g,
    radius: 1.5,
    update(elapsed) {
      big.rotation.z = Math.sin(elapsed * 1.4) * 0.03;
      small.rotation.z = Math.sin(elapsed * 1.9 + 1) * 0.05;
    },
  };
}

function reindeerParts(x, z, nose) {
  const fur = '#9A6A43';
  const dark = '#6E4527';
  const horn = '#D9B88A';
  const parts = [
    part(new THREE.CapsuleGeometry(0.3, 0.75, 6, 12).rotateX(Math.PI / 2), fur, x, 1.05, z),
    rod([x, 1.2, z + 0.5], [x, 1.75, z + 0.8], 0.17, 0.13, fur, 8),
    part(new THREE.SphereGeometry(0.22, 12, 8).scale(1, 0.95, 1.35), fur, x, 1.88, z + 0.95),
    ball(0.075, nose, x, 1.86, z + 1.27, 8),
    ball(0.03, '#1B1B1B', x - 0.13, 1.96, z + 1.12, 6),
    ball(0.03, '#1B1B1B', x + 0.13, 1.96, z + 1.12, 6),
    ball(0.1, '#FFF4E0', x, 1.15, z - 0.68, 8),
    part(new THREE.TorusGeometry(0.17, 0.045, 6, 14).rotateX(Math.PI / 2 - 0.5), '#C62828', x, 1.5, z + 0.67),
  ];
  for (const s of [-1, 1]) {
    for (const dz of [-0.4, 0.42]) parts.push(tube(0.07, 0.055, 0.85, dark, x + s * 0.17, 0.42, z + dz, 8));
    parts.push(rod([x + s * 0.09, 2.05, z + 0.9], [x + s * 0.32, 2.5, z + 0.78], 0.035, 0.025, horn));
    parts.push(rod([x + s * 0.32, 2.5, z + 0.78], [x + s * 0.24, 2.78, z + 0.88], 0.025, 0.015, horn));
    parts.push(rod([x + s * 0.22, 2.3, z + 0.83], [x + s * 0.44, 2.42, z + 1.0], 0.025, 0.012, horn));
    parts.push(rod([x + s * 0.32, 2.5, z + 0.78], [x + s * 0.52, 2.66, z + 0.7], 0.022, 0.012, horn));
  }
  return parts;
}

function sleigh() {
  const red = '#B71C1C';
  const gold = '#E2B04A';
  const z = -1.5;
  const parts = [
    box(1.35, 0.14, 1.9, red, 0, 0.5, z),
    box(1.35, 0.95, 0.14, red, 0, 0.95, z - 0.9),
    box(1.35, 0.55, 0.14, red, 0, 0.75, z + 0.9),
    box(1.0, 0.35, 0.5, '#7B4A2E', 0, 0.72, z - 0.45),
    box(1.45, 0.08, 0.2, gold, 0, 1.45, z - 0.9),
    box(1.45, 0.08, 0.2, gold, 0, 1.05, z + 0.9),
    // Túi quà to phía sau.
    part(new THREE.SphereGeometry(0.62, 16, 12).scale(1, 1.05, 0.8), '#8D5A34', 0, 1.35, z - 0.25),
    ...giftParts(0.38, '#1750B5', '#FFFFFF', -0.28, 1.75, z - 0.2),
    ...giftParts(0.34, '#2E7D32', '#FFD54F', 0.26, 1.8, z - 0.3),
    ...reindeerParts(-0.55, 1.6, '#E53935'),
    ...reindeerParts(0.55, 1.6, '#3E2723'),
  ];
  for (const s of [-1, 1]) {
    parts.push(box(0.12, 0.6, 1.9, red, s * 0.66, 0.8, z));
    parts.push(rod([s * 0.55, 0.12, z - 1.1], [s * 0.55, 0.12, z + 1.1], 0.05, 0.05, gold, 8));
    parts.push(rod([s * 0.55, 0.12, z + 1.1], [s * 0.55, 0.5, z + 1.5], 0.05, 0.04, gold, 8));
    for (const dz of [-0.6, 0.6]) parts.push(rod([s * 0.55, 0.12, z + dz], [s * 0.55, 0.45, z + dz], 0.035, 0.035, gold));
    parts.push(rod([s * 0.5, 0.7, z + 0.95], [s * 0.55, 1.1, 1.2], 0.02, 0.02, '#4E342E'));
  }
  const g = new THREE.Group();
  g.add(mergedMesh(parts));
  return { object: g, radius: 1.7 };
}

function igloo() {
  const parts = [part(new THREE.SphereGeometry(1.7, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#EAF4FF', 0, 0, 0)];
  // Đường ghép các khối băng.
  for (const [r, y] of [[1.65, 0.5], [1.42, 0.98], [0.98, 1.41]]) parts.push(part(new THREE.TorusGeometry(r, 0.025, 5, 36).rotateX(Math.PI / 2), '#B7D3EC', 0, y, 0));
  parts.push(part(new THREE.CylinderGeometry(0.72, 0.72, 1.1, 18, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).rotateZ(0), '#F5FAFF', 0, 0.02, 1.75));
  parts.push(part(new THREE.CircleGeometry(0.52, 18, 0, Math.PI), '#35506E', 0, 0.02, 2.315));
  const g = new THREE.Group();
  g.add(mergedMesh(parts, { roughness: 0.6 }));
  return { object: g, radius: 1.8 };
}

function candyCane(height = 1.5) {
  const STRIPES = 12;
  const parts = [];
  const hook = 0.28;
  const pts = [];
  for (let i = 0; i <= STRIPES * 2; i++) {
    const t = i / (STRIPES * 2);
    if (t < 0.68) pts.push(new THREE.Vector3(0, (t / 0.68) * height, 0));
    else {
      const a = ((t - 0.68) / 0.32) * Math.PI;
      pts.push(new THREE.Vector3(hook - Math.cos(a) * hook, height + Math.sin(a) * hook, 0));
    }
  }
  for (let i = 0; i < pts.length - 1; i++) parts.push(rod(pts[i].toArray(), pts[i + 1].toArray(), 0.075, 0.075, i % 2 ? '#FFFFFF' : '#D32F2F', 8));
  return mergedMesh(parts, { roughness: 0.35 });
}

// ── Tết ──────────────────────────────────────────────────────────────────

/** Cây hoa trong chậu: thân uốn, cành toả, hoa 5 cánh rải trên cành (InstancedMesh), lì xì đung đưa. */
function blossomTree({ petal, center, bud }, rng) {
  const g = new THREE.Group();
  const bark = '#6B4A35';
  const parts = [
    tube(1.0, 0.72, 0.85, '#B3122A', 0, 0.42, 0, 20),
    tube(1.08, 1.08, 0.14, '#E2B04A', 0, 0.86, 0, 20),
    tube(0.95, 0.95, 0.06, '#5B4030', 0, 0.9, 0, 20),
  ];
  const twigs = [];
  const trunk = [[0, 0.9, 0], [0.12, 1.5, 0.05], [-0.1, 2.1, -0.05], [0.05, 2.8, 0.05], [0, 3.5, 0]];
  for (let i = 0; i < trunk.length - 1; i++) parts.push(rod(trunk[i], trunk[i + 1], 0.2 - i * 0.04, 0.16 - i * 0.04, bark, 8));
  const BRANCHES = 15;
  for (let i = 0; i < BRANCHES; i++) {
    const t = i / (BRANCHES - 1);
    const y = 1.55 + t * 1.9;
    const len = 1.75 * (1 - t * 0.55);
    const a = i * 2.4;
    const start = [0, y, 0];
    const mid = [Math.sin(a) * len * 0.55, y + 0.28, Math.cos(a) * len * 0.55];
    const end = [Math.sin(a + 0.25) * len, y + 0.75, Math.cos(a + 0.25) * len];
    parts.push(rod(start, mid, 0.07, 0.05, bark), rod(mid, end, 0.05, 0.02, bark));
    twigs.push([start, mid], [mid, end], [mid, end]);
    const side = [mid[0] + Math.sin(a - 0.9) * 0.55, mid[1] + 0.4, mid[2] + Math.cos(a - 0.9) * 0.55];
    parts.push(rod(mid, side, 0.035, 0.015, bark));
    twigs.push([mid, side]);
  }
  twigs.push([trunk[3], [0, 3.95, 0]]);
  g.add(mergedMesh(parts, { roughness: 0.7 }));

  // Hoa.
  const flower = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    flower.push(part(new THREE.SphereGeometry(0.085, 7, 5).scale(1, 0.45, 1), petal, Math.cos(a) * 0.085, 0, Math.sin(a) * 0.085));
  }
  flower.push(ball(0.05, center, 0, 0.03, 0, 6));
  const one = mergedMesh(flower, { roughness: 0.55 });
  const COUNT = 330;
  const flowers = new THREE.InstancedMesh(one.geometry, one.material, COUNT);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  for (let i = 0; i < COUNT; i++) {
    const [a, b] = twigs[i % twigs.length];
    const t = 0.15 + rng() * 0.9;
    p.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
    p.x += (rng() - 0.5) * 0.36;
    p.y += (rng() - 0.35) * 0.3;
    p.z += (rng() - 0.5) * 0.36;
    q.setFromEuler(e.set((rng() - 0.5) * 2.2, rng() * 6, (rng() - 0.5) * 2.2));
    s.setScalar(0.75 + rng() * 0.75);
    flowers.setMatrixAt(i, m.compose(p, q, s));
  }
  flowers.castShadow = true;
  g.add(flowers);
  g.add(mergedMesh(Array.from({ length: 40 }, () => {
    const [a, b] = twigs[Math.floor(rng() * twigs.length)];
    const t = 0.4 + rng() * 0.7;
    return ball(0.05, bud, a[0] + (b[0] - a[0]) * t + (rng() - 0.5) * 0.3, a[1] + (b[1] - a[1]) * t + rng() * 0.2, a[2] + (b[2] - a[2]) * t + (rng() - 0.5) * 0.3, 6);
  })));

  // Bao lì xì treo trên cành.
  const envelopes = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 0.2;
    const r = 1.05 + (i % 3) * 0.25;
    const lixi = mergedMesh([box(0.24, 0.36, 0.03, '#D50000', 0, -0.36, 0), box(0.245, 0.09, 0.034, '#FFC107', 0, -0.25, 0), ball(0.045, '#FFC107', 0, -0.38, 0.02, 8), rod([0, 0, 0], [0, -0.2, 0], 0.008, 0.008, '#FFC107', 4)]);
    lixi.position.set(Math.sin(a) * r, 1.95 + (i % 4) * 0.22, Math.cos(a) * r);
    lixi.rotation.y = a;
    g.add(lixi);
    envelopes.push(lixi);
  }
  return {
    object: g,
    radius: 1.2,
    update: (elapsed) => envelopes.forEach((o, i) => (o.rotation.z = Math.sin(elapsed * 1.7 + i) * 0.16)),
  };
}

/** Lồng đèn đỏ tròn (gốc toạ độ ở chỗ treo). */
function lantern(scale = 1) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 12), glowMat('#D50000', 0.25));
  body.scale.y = 0.85;
  body.position.y = -0.5;
  g.add(body);
  const parts = [
    rod([0, 0, 0], [0, -0.2, 0], 0.012, 0.012, '#E2B04A', 4),
    tube(0.17, 0.17, 0.07, '#E2B04A', 0, -0.23, 0, 14),
    tube(0.17, 0.17, 0.07, '#E2B04A', 0, -0.78, 0, 14),
    tube(0.03, 0.06, 0.32, '#FFC107', 0, -0.98, 0, 8),
  ];
  g.add(mergedMesh(parts));
  g.scale.setScalar(scale);
  g.userData.glow = body.material;
  return g;
}

/** Bánh chưng gói lá, buộc lạt. */
function banhChungParts(size, x, y, z) {
  const h = size * 0.42;
  const tie = '#F1E3B0';
  const parts = [box(size, h, size, '#2F7A35', x, y + h / 2, z)];
  for (const o of [-0.22, 0.22]) {
    parts.push(box(size * 1.02, h * 1.03, size * 0.05, tie, x, y + h / 2, z + o * size));
    parts.push(box(size * 0.05, h * 1.03, size * 1.02, tie, x + o * size, y + h / 2, z));
  }
  return parts;
}

/** Cây nêu + mâm bánh chưng, bánh tét, dưa hấu. */
function tetFeast() {
  const g = new THREE.Group();
  const parts = [
    // Bàn thấp trải khăn đỏ.
    box(2.9, 0.12, 1.7, '#B3122A', 0, 0.62, 0),
    box(2.96, 0.2, 1.76, '#E2B04A', 0, 0.5, 0),
    ...banhChungParts(0.62, -0.95, 0.68, 0.2),
    ...banhChungParts(0.62, -0.28, 0.68, 0.2),
    ...banhChungParts(0.62, -0.62, 0.94, 0.2),
    // Dưa hấu.
    part(new THREE.SphereGeometry(0.34, 16, 12).scale(1.12, 1, 1), '#2E7D32', 0.62, 1.0, 0.25),
    part(new THREE.SphereGeometry(0.3, 16, 12), '#388E3C', 1.15, 0.96, -0.1),
  ];
  for (const [x, z] of [[-1.2, -0.65], [1.2, -0.65], [-1.2, 0.65], [1.2, 0.65]]) parts.push(tube(0.07, 0.07, 0.5, '#5B2A1E', x, 0.25, z, 8));
  for (let i = 0; i < 3; i++) {
    // Bánh tét.
    const x = -0.75 + i * 0.42;
    parts.push(part(new THREE.CapsuleGeometry(0.14, 0.5, 5, 12).rotateX(Math.PI / 2), '#3C8C40', x, 0.82, -0.5));
    for (const dz of [-0.2, 0, 0.2]) parts.push(part(new THREE.TorusGeometry(0.145, 0.016, 5, 14), '#F1E3B0', x, 0.82, -0.5 + dz));
  }
  for (const [c, x, z] of [['#FFB300', 0.35, -0.5], ['#F57C00', 0.62, -0.55], ['#D32F2F', 0.48, -0.3], ['#FBC02D', 0.85, -0.45]]) parts.push(ball(0.16, c, x, 0.83, z, 10));
  g.add(mergedMesh(parts));

  // Cây nêu: thân tre có đốt, ngọn cong, vòng treo cá chép & dải lụa. Để riêng khỏi mâm cỗ vì cây tự mờ khi chắn Kỳ lân.
  const tree = new THREE.Group();
  g.add(tree);
  const poleParts = [];
  const pole = [[-2.1, 0, -0.6], [-2.1, 2.2, -0.6], [-2.05, 4.4, -0.6], [-1.85, 6.2, -0.6], [-1.3, 7.4, -0.6], [-0.6, 7.7, -0.6]];
  for (let i = 0; i < pole.length - 1; i++) {
    poleParts.push(rod(pole[i], pole[i + 1], 0.09 - i * 0.013, 0.08 - i * 0.013, i % 2 ? '#8DB55A' : '#7CA64C', 8));
    poleParts.push(ball(0.095 - i * 0.012, '#5E8A35', ...pole[i + 1], 8));
  }
  tree.add(mergedMesh(poleParts));

  const charm = new THREE.Group();
  charm.position.set(-0.6, 7.7, -0.6);
  const charmParts = [
    rod([0, 0, 0], [0, -0.7, 0], 0.012, 0.012, '#E2B04A', 4),
    part(new THREE.TorusGeometry(0.42, 0.03, 6, 24).rotateX(Math.PI / 2), '#E2B04A', 0, -0.7, 0),
    box(0.34, 1.6, 0.02, '#D50000', 0, -1.6, 0),
    box(0.2, 0.2, 0.03, '#FFC107', 0, -1.2, 0),
    box(0.2, 0.2, 0.03, '#FFC107', 0, -1.65, 0),
  ];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const x = Math.sin(a) * 0.42;
    const z = Math.cos(a) * 0.42;
    charmParts.push(rod([x, -0.7, z], [x, -1.0, z], 0.008, 0.008, '#E2B04A', 4));
    charmParts.push(part(new THREE.SphereGeometry(0.13, 10, 8).scale(0.6, 1.5, 1), '#F4511E', x, -1.2, z));
    charmParts.push(part(new THREE.ConeGeometry(0.11, 0.2, 6).scale(0.5, 1, 1), '#FF8A65', x, -1.45, z));
  }
  charm.add(mergedMesh(charmParts));
  tree.add(charm);
  const lamp = lantern(1.1);
  lamp.position.set(-2.0, 4.2, -0.35);
  tree.add(lamp);
  const seeThrough = createSeeThrough(tree, [
    { x: -2.05, z: -0.5, radius: 0.4, bottom: 0, top: 6.4 }, // thân tre + lồng đèn
    { x: -0.6, z: -0.6, radius: 0.55, bottom: 5.2, top: 7.8 }, // vòng cá chép + dải lụa
  ]);
  return {
    object: g,
    radius: 1.6,
    update(elapsed, night, delta, view) {
      seeThrough.update(delta, view.camera, view.focus);
      charm.rotation.z = Math.sin(elapsed * 1.1) * 0.08;
      charm.rotation.y = elapsed * 0.5;
      lamp.rotation.z = Math.sin(elapsed * 1.5) * 0.08;
      lamp.userData.glow.emissiveIntensity = 0.25 + night * 1.2;
    },
  };
}

/** Bảng chữ dọc (câu đối) trên nền đỏ. */
function scrollTexture(words) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#C8102E';
  ctx.fillRect(0, 0, 128, 512);
  ctx.strokeStyle = '#FFD54F';
  ctx.lineWidth = 6;
  ctx.strokeRect(9, 9, 110, 494);
  ctx.fillStyle = '#FFE082';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  words.forEach((w, i) => {
    ctx.font = `bold ${w.length > 4 ? 32 : 44}px "Be Vietnam Pro", Arial, sans-serif`;
    ctx.fillText(w, 64, 512 * ((i + 0.5) / words.length));
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Cổng câu đối + trống hội ở giữa. */
function tetGate() {
  const g = new THREE.Group();
  const red = '#A50E24';
  const gold = '#E2B04A';
  const parts = [
    box(4.0, 0.24, 0.3, red, 0, 3.55, 0),
    box(4.5, 0.12, 0.5, gold, 0, 3.74, 0),
    // Trống hội.
    part(new THREE.CylinderGeometry(0.72, 0.72, 0.1, 24).rotateX(Math.PI / 2), '#F6E7C4', 0, 1.35, 0.98),
    part(new THREE.CylinderGeometry(0.72, 0.72, 0.1, 24).rotateX(Math.PI / 2), '#F6E7C4', 0, 1.35, 0.02),
    part(new THREE.TorusGeometry(0.74, 0.05, 6, 28), gold, 0, 1.35, 0.95),
    part(new THREE.TorusGeometry(0.74, 0.05, 6, 28), gold, 0, 1.35, 0.05),
    part(new THREE.SphereGeometry(0.86, 24, 14).scale(1, 1, 0.56), '#C62828', 0, 1.35, 0.5),
    // Hoa văn trên mặt trống.
    part(new THREE.TorusGeometry(0.5, 0.018, 5, 32), '#C8102E', 0, 1.35, 1.03),
    part(starGeometry(0.34, 0.15, 0.02), '#C8102E', 0, 1.35, 1.035),
  ];
  for (const s of [-1, 1]) {
    parts.push(box(0.24, 3.6, 0.24, red, s * 1.75, 1.8, 0));
    parts.push(box(0.36, 0.2, 0.36, gold, s * 1.75, 0.1, 0));
    parts.push(rod([s * 0.75, 0, 0.15], [s * 0.45, 0.85, 0.4], 0.06, 0.06, '#5B2A1E'), rod([s * 0.75, 0, 0.85], [s * 0.45, 0.85, 0.6], 0.06, 0.06, '#5B2A1E'));
    parts.push(rod([s * 0.3, 2.12, 0.35], [s * 0.75, 2.3, 1.1], 0.035, 0.035, '#8D5A34'), ball(0.08, '#D50000', s * 0.3, 2.12, 0.35, 8));
  }
  g.add(mergedMesh(parts));
  const SCROLLS = [['Vạn', 'Sự', 'Như', 'Ý'], ['An', 'Khang', 'Thịnh', 'Vượng']];
  SCROLLS.forEach((words, i) => {
    // Hai mặt trước / sau riêng để chữ không bị ngược khi nhìn từ phía sau.
    const material = new THREE.MeshStandardMaterial({ map: scrollTexture(words), roughness: 0.7 });
    for (const face of [1, -1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 2.48), material);
      m.position.set(i ? 1.75 : -1.75, 1.85, 0.15 * face);
      m.rotation.y = face > 0 ? 0 : Math.PI;
      m.castShadow = true;
      g.add(m);
    }
  });
  const lamps = [-0.95, 0.95].map((x) => {
    const lamp = lantern(1);
    lamp.position.set(x, 3.44, 0);
    g.add(lamp);
    return lamp;
  });
  return {
    object: g,
    radius: 1.7,
    update(elapsed, night) {
      lamps.forEach((lamp, i) => {
        lamp.rotation.z = Math.sin(elapsed * 1.5 + i * 2) * 0.08;
        lamp.userData.glow.emissiveIntensity = 0.25 + night * 1.2;
      });
    },
  };
}

/** Chậu cúc vàng đặt hai bên lối đi. */
function flowerPot() {
  const parts = [tube(0.3, 0.22, 0.4, '#B3122A', 0, 0.2, 0, 14), tube(0.33, 0.33, 0.07, '#E2B04A', 0, 0.4, 0, 14), part(new THREE.SphereGeometry(0.4, 12, 8).scale(1, 0.75, 1), '#4E9A46', 0, 0.62, 0)];
  const N = 26;
  for (let i = 0; i < N; i++) {
    // Rải đều trên nửa cầu (góc vàng).
    const y = 1 - (i / N) * 0.95;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996;
    parts.push(ball(0.085, i % 4 ? '#FFC107' : '#FFE082', Math.sin(a) * r * 0.4, 0.62 + y * 0.31, Math.cos(a) * r * 0.4, 7));
  }
  return mergedMesh(parts);
}

// ── Lắp ráp ──────────────────────────────────────────────────────────────

/** Mỗi kiểu trang trí: món lớn theo khoảng cỏ (chỉ số gapAngle) + món nhỏ đặt hai bên đầu 5 con đường. */
const SETS = {
  noel: {
    gaps: [[2, christmasTree], [1, snowmen], [3, sleigh], [4, igloo, ASIDE]],
    pathside: () => candyCane(),
  },
  tet: {
    gaps: [
      [2, () => blossomTree({ petal: '#FFC928', center: '#E65100', bud: '#9CCC65' }, Math.random)],
      [1, () => blossomTree({ petal: '#F48FB1', center: '#C2185B', bud: '#EC407A' }, Math.random)],
      [3, tetFeast],
      [4, tetGate, ASIDE],
    ],
    pathside: flowerPot,
  },
};
const PATHSIDE = { distance: 5.4, offset: 1.35 };

/**
 * Dựng đồ trang trí quanh quảng trường.
 *
 * @param {'noel' | 'tet' | string} kind kiểu trang trí (kiểu khác → không có đồ)
 * @param {{ stations: { position: THREE.Vector3 }[], addCollider: (x: number, z: number, r: number) => () => void }} island
 * @returns {{ object: THREE.Group, removeColliders: () => void,
 *   update: (elapsed: number, night: number, delta: number, view: { camera: THREE.Camera, focus: THREE.Vector3 }) => void }}
 *   `view`: camera và vị trí Kỳ lân (cây nêu mờ đi khi chắn giữa hai nơi này)
 */
export function buildEventProps(kind, island) {
  const object = new THREE.Group();
  const updates = [];
  const removers = [];
  const set = SETS[kind];
  if (set) {
    for (const [gap, build, { distance, turn } = { distance: PROP_DISTANCE, turn: 0 }] of set.gaps) {
      const prop = build();
      const a = gapAngle(gap) + turn;
      const { x, z } = polar(a, distance);
      prop.object.position.set(x, 0, z);
      prop.object.rotation.y = a + Math.PI; // quay mặt vào quảng trường
      object.add(prop.object);
      if (prop.update) updates.push(prop.update);
      removers.push(island.addCollider(x, z, prop.radius));
    }
    const small = set.pathside();
    for (const station of island.stations) {
      const a = Math.atan2(station.position.x, station.position.z);
      for (const side of [-1, 1]) {
        const mesh = small.clone();
        const c = polar(a, PATHSIDE.distance);
        mesh.position.set(c.x + Math.cos(a) * PATHSIDE.offset * side, 0, c.z - Math.sin(a) * PATHSIDE.offset * side);
        mesh.rotation.y = a + (side < 0 ? 0 : Math.PI); // móc kẹo gậy chụm vào lối đi
        object.add(mesh);
        removers.push(island.addCollider(mesh.position.x, mesh.position.z, 0.2));
      }
    }
  }
  return {
    object,
    update: (elapsed, night, delta, view) => updates.forEach((fn) => fn(elapsed, night, delta, view)),
    removeColliders: () => removers.forEach((fn) => fn()),
  };
}
