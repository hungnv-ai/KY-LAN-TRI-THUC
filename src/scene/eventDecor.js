import * as THREE from 'three';
import { getEvent } from '../data/events.js';
import { buildEventProps } from './eventProps.js';
import { createFireworks } from './fireworks.js';
import { mergedMesh, part } from './lowPoly.js';
import { coverWithSnow } from './snowCover.js';

/**
 * Trang trí đảo theo sự kiện: cổng ở đầu 5 con đường (kèm biển tên sự kiện), cánh hoa / tuyết rơi quanh
 * Kỳ lân, đồ trang trí quanh quảng trường (eventProps.js), tuyết phủ (Noel), pháo hoa đêm (Tết).
 * Bật/tắt theo sự kiện máy chủ báo về; kiểu trang trí lấy từ `decor` trong data/events.js.
 */

const ARCH_DISTANCE = 8.5;
/** Biển trên cổng giữ cỡ cố định trên màn hình (không to khổng lồ khi đứng gần). */
const SIGN_SCREEN_HEIGHT = 0.026;
/** Biển trên cổng chỉ hiện khi Kỳ lân lại gần (đỡ rối màn hình). */
const SIGN_FADE = { near: 9, far: 15, overview: 'hide' };
const ARCH_RADIUS = 1.35;
const ARCH_POST_H = 1.6;
/** Vùng hạt rơi quanh Kỳ lân: nửa cạnh ô vuông & độ cao (m). */
const FALL_AREA = 17;
const FALL_TOP = 10;

/** Kiểu trang trí: cổng (thân, quả trang trí) và hạt rơi. */
const THEMES = {
  flowers: {
    arch: { frame: ['#5E9E4A'], balls: ['#F48FB1', '#FFFFFF', '#FFD54F', '#E57373', '#CE93D8'] },
    fall: { count: 200, size: 0.32, speed: [0.4, 0.9], sway: 0.6, draw: (ctx) => drawPetal(ctx, '#F8BBD0', '244, 143, 177') },
  },
  noel: {
    arch: { frame: ['#D32F2F', '#FFFFFF'], balls: ['#2E7D32', '#FFC93C', '#2E7D32', '#D32F2F', '#2E7D32', '#1E88E5'] },
    fall: { count: 420, size: 0.17, speed: [0.7, 1.5], sway: 0.35, draw: drawSnow },
    snow: true,
  },
  tet: {
    arch: { frame: ['#B3122A'], balls: ['#FFC928', '#F48FB1', '#FFC928', '#FFFFFF', '#F06292'] },
    fall: { count: 220, size: 0.27, speed: [0.4, 0.9], sway: 0.7, draw: (ctx) => drawPetal(ctx, '#FFD54F', '255, 193, 7') },
    fireworks: true,
  },
};

function drawPetal(ctx, mid, edgeRgb) {
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.5, mid);
  g.addColorStop(1, `rgba(${edgeRgb}, 0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(32, 32, 30, 18, 0.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawSnow(ctx) {
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.9)');
  g.addColorStop(1, 'rgba(214,232,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
}

function fallTexture(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function bannerSprite(text, color) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = 'bold 54px "Be Vietnam Pro", Arial, sans-serif';
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 70;
  canvas.width = w;
  canvas.height = 96;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(4, 4, w - 8, 88, 44);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, 52);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, sizeAttenuation: false }));
  sprite.scale.set((SIGN_SCREEN_HEIGHT * w) / 96, SIGN_SCREEN_HEIGHT, 1);
  return sprite;
}

/** Cổng vòm: thân có thể sọc nhiều màu (kẹo gậy Noel), trên vòm gắn hoa / quả châu. */
function buildArch({ frame, balls }, color, label) {
  const parts = [];
  const STRIPES = frame.length > 1 ? 8 : 1;
  for (const s of [-1, 1]) {
    for (let i = 0; i < STRIPES; i++) {
      const h = ARCH_POST_H / STRIPES;
      parts.push(part(new THREE.CylinderGeometry(0.09, 0.09, h, 10), frame[i % frame.length], ARCH_RADIUS * s, h * (i + 0.5), 0));
    }
  }
  const ARC = STRIPES * 2;
  for (let i = 0; i < ARC; i++) {
    const seg = new THREE.TorusGeometry(ARCH_RADIUS, 0.09, 10, Math.ceil(36 / ARC), Math.PI / ARC).rotateZ((i * Math.PI) / ARC);
    parts.push(part(seg, frame[i % frame.length], 0, ARCH_POST_H, 0));
  }
  const COUNT = 15;
  for (let i = 0; i <= COUNT; i++) {
    const a = (i / COUNT) * Math.PI;
    parts.push(part(new THREE.SphereGeometry(0.11 * (0.8 + (i % 3) * 0.2), 10, 8), balls[i % balls.length], Math.cos(a) * ARCH_RADIUS, ARCH_POST_H + Math.sin(a) * ARCH_RADIUS, 0.05 * (i % 2 ? 1 : -1)));
  }
  const arch = new THREE.Group();
  arch.add(mergedMesh(parts, { roughness: 0.55 }));
  const sign = bannerSprite(label, color);
  sign.position.y = ARCH_POST_H + ARCH_RADIUS + 0.35;
  sign.userData.fade = SIGN_FADE;
  arch.add(sign);
  return arch;
}

/** Hạt rơi quanh một điểm đang di chuyển: mỗi hạt cuộn vòng trong ô vuông nên đi tới đâu cũng có. */
function createFall({ count, size, speed, sway, draw }) {
  const flakes = Array.from({ length: count }, () => ({
    x: Math.random() * FALL_AREA * 2,
    z: Math.random() * FALL_AREA * 2,
    y: Math.random() * FALL_TOP,
    v: speed[0] + Math.random() * (speed[1] - speed[0]),
    p: Math.random() * 6,
  }));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ map: fallTexture(draw), size, transparent: true, depthWrite: false }));
  points.frustumCulled = false;
  const wrap = (v, center) => center - FALL_AREA + THREE.MathUtils.euclideanModulo(v - center + FALL_AREA, FALL_AREA * 2);
  return {
    object: points,
    update(delta, elapsed, focus) {
      const pos = geo.attributes.position;
      for (let i = 0; i < count; i++) {
        const f = flakes[i];
        f.y -= f.v * delta;
        if (f.y < 0) f.y += FALL_TOP;
        pos.setXYZ(i, wrap(f.x, focus.x) + Math.sin(elapsed * 0.9 + f.p) * sway, focus.y + f.y, wrap(f.z, focus.z) + Math.cos(elapsed * 0.7 + f.p) * sway * 0.7);
      }
      pos.needsUpdate = true;
    },
  };
}

/**
 * @param {THREE.Scene} scene
 * @param {ReturnType<import('./island.js').setupIsland>} island
 * @param {{ nightFactor: () => number, focus: THREE.Vector3, camera: THREE.Camera }} opts độ đêm 0–1 (đèn, pháo hoa);
 *   vị trí Kỳ lân (hạt rơi đi theo; không rơi trong Trường VA); camera (pháo hoa nở phía đang nhìn,
 *   cây nêu mờ đi khi chắn Kỳ lân)
 * @returns {{ setEvent: (eventId: string | null) => void, update: (delta: number, elapsed: number) => void }}
 */
export function createEventDecor(scene, island, { nightFactor, focus, camera }) {
  const view = { camera, focus };
  let group = null;
  let current = null;
  let fall = null;
  let props = null;
  let fireworks = null;
  let meltSnow = null;

  function clear() {
    if (!group) return;
    scene.remove(group);
    props.removeColliders();
    meltSnow?.();
    group.traverse((o) => {
      o.geometry?.dispose();
      const m = o.material;
      if (m) {
        m.map?.dispose();
        m.dispose();
      }
    });
    group = fall = props = fireworks = meltSnow = null;
  }

  function setEvent(eventId) {
    if (eventId === current) return;
    current = eventId;
    clear();
    const event = getEvent(eventId);
    if (!event) return;
    const theme = THEMES[event.decor] ?? THEMES.flowers;
    group = new THREE.Group();
    group.name = `event:${event.id}`;
    for (const station of island.stations) {
      const dir = station.position.clone().setY(0).normalize();
      const arch = buildArch(theme.arch, event.color, `${event.icon} ${event.banner}`);
      arch.position.copy(dir.multiplyScalar(ARCH_DISTANCE));
      arch.rotation.y = Math.atan2(station.position.x, station.position.z); // mặt cổng vuông góc con đường
      group.add(arch);
    }
    fall = createFall(theme.fall);
    group.add(fall.object);
    props = buildEventProps(event.decor, island);
    group.add(props.object);
    if (theme.fireworks) {
      fireworks = createFireworks();
      group.add(fireworks.object);
    }
    if (theme.snow) meltSnow = coverWithSnow(scene);
    scene.add(group);
  }

  function update(delta, elapsed) {
    if (!group) return;
    group.visible = !island.inRegion(focus.x, focus.z); // đang ở Trường VA → khỏi tính toán
    if (!group.visible) return;
    const night = nightFactor();
    fall.update(delta, elapsed, focus);
    props.update(elapsed, night, delta, view);
    fireworks?.update(delta, night > 0.5, camera);
  }

  return { setEvent, update };
}
