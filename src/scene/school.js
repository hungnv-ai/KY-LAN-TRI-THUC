import * as THREE from 'three';
import { SCHOOL_SPOTS } from '../data/school.js';
import { createPanorama, createTileLoader } from './panorama.js';
import {
  EYE_HEIGHT,
  MIN_RADIUS,
  SCHOOL_FLOOR_Y,
  UNITS_PER_METER,
  WALK_RADIUS,
  inSchool,
  linkLabel,
  spotIndexAt,
  spotLinks,
  spotOrigin,
  tileUrl,
  yawToDir,
} from './schoolLayout.js';

/** Nửa cạnh khối ảnh 360° (đơn vị game) — đủ xa để Kỳ lân, bạn bè và mũi tên luôn ở bên trong. */
const PANO_HALF = 40;
/** Chuyển sang điểm mới: khối ảnh cũ lùi lại, khối mới tiến tới bấy nhiêu đơn vị (cảm giác bước tới). */
const STEP_DIST = 12;
/** Mũi tên trên sàn đặt theo đúng hướng mũi tên của tour, cách chỗ đứng trong khoảng này (m). */
const ARROW_MIN_M = 2.4;
const ARROW_MAX_M = 6;
/** Chiều rộng mũi tên (đơn vị game) và độ nổi trên sàn. */
const ARROW_SIZE = 1.5;
const ARROW_LIFT = 0.03;
const ARROW_COLOR = '#FFFFFF';
const ARROW_FOCUS_COLOR = '#F2C230';
/** Nhãn trên mũi tên: chiều cao cố định trên màn hình (đơn vị sprite không co giãn). */
const LABEL_SCREEN_H = 0.034;
const LABEL_CANVAS_H = 72;
const LABEL_FONT = '700 38px "Be Vietnam Pro", Arial, sans-serif';
/** Bóng đổ trên sàn ảnh: độ đậm, và vệt bóng mềm dưới chân Kỳ lân. */
const FLOOR_SHADOW_OPACITY = 0.24;
const BLOB_RADIUS = 1.05;
const BLOB_OPACITY = 0.38;
/** Ô ảnh nét (mức 1) giữ tối đa: điện thoại ít hơn máy tính cho đỡ tốn bộ nhớ. */
const SHARP_TILES_DESKTOP = 48;
const SHARP_TILES_PHONE = 28;
/** Ảnh mới hiện rõ dần trong khoảng [FADE_FROM, FADE_TO] của thời gian chuyển cảnh. */
const FADE_FROM = 0.08;
const FADE_TO = 0.8;
const FACES = ['f', 'r', 'b', 'l', 'u', 'd'];
const DEG = Math.PI / 180;

/** Mũi tên đôi "︽" nằm trên sàn, chỉ về -z (yaw 0). Dùng chung cho mọi mũi tên. */
function createArrowGeometry() {
  const chevron = (dy) => {
    const s = new THREE.Shape();
    s.moveTo(0, 0.5 + dy);
    s.lineTo(0.5, 0.06 + dy);
    s.lineTo(0.34, -0.1 + dy);
    s.lineTo(0, 0.2 + dy);
    s.lineTo(-0.34, -0.1 + dy);
    s.lineTo(-0.5, 0.06 + dy);
    s.closePath();
    return s;
  };
  const geo = new THREE.ShapeGeometry([chevron(0), chevron(-0.42)]);
  geo.rotateX(-Math.PI / 2); // nằm trên sàn, mũi chỉ về -z
  geo.scale(ARROW_SIZE, 1, ARROW_SIZE);
  geo.userData.shared = true;
  return geo;
}

/** Vệt bóng mềm tròn. */
function createBlobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Nhãn "🚪 Thư viện" nổi trên mũi tên (luôn cùng cỡ trên màn hình, không bị vật khác che). */
function createLabel(icon, text) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const content = `${icon} ${text}`;
  const pad = 22;
  ctx.font = LABEL_FONT;
  const w = Math.ceil(ctx.measureText(content).width + pad * 2);
  canvas.width = w;
  canvas.height = LABEL_CANVAS_H;
  ctx.font = LABEL_FONT;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.93)';
  ctx.beginPath();
  ctx.roundRect(2, 2, w - 4, LABEL_CANVAS_H - 4, (LABEL_CANVAS_H - 4) / 2);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(200, 16, 46, 0.85)';
  ctx.stroke();
  ctx.fillStyle = '#2E2017';
  ctx.textBaseline = 'middle';
  ctx.fillText(content, pad, LABEL_CANVAS_H / 2 + 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false, sizeAttenuation: false, toneMapped: false, fog: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set((LABEL_SCREEN_H * w) / LABEL_CANVAS_H, LABEL_SCREEN_H, 1);
  sprite.center.set(0.5, -0.6);
  sprite.renderOrder = 14;
  return sprite;
}

/** Giải phóng hình khối / vật liệu riêng (bỏ qua thứ dùng chung). */
function disposeObject(root) {
  root.traverse((o) => {
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    if (o.material) {
      o.material.map?.dispose();
      o.material.dispose();
    }
  });
}

/**
 * Trường VA bằng ảnh 360° thật: mỗi điểm chụp là một "ô" trên cao (xem schoolLayout.js). Ở điểm đang đứng có khối ảnh
 * 360° bao quanh camera, mũi tên trên sàn tới các điểm khác (bấm được), bóng đổ của Kỳ lân trên sàn ảnh.
 * Chuyển điểm: khối cũ lùi lại, khối mới tiến tới và hiện rõ dần (điều phối ở features/school.js).
 *
 * @param {THREE.Scene} scene
 * @param {{ renderer: THREE.WebGLRenderer, onTap: (object: THREE.Object3D, handler: () => void) => () => void,
 *   sharpLevel: () => number }} deps  `sharpLevel`: mức ảnh nét nhất nên tải (1 nét nhất – 3 chỉ ảnh mờ), theo sức máy.
 * @returns {{
 *   region: { contains: (x: number, z: number) => boolean, groundHeight: () => number, resolve: (pos: THREE.Vector3) => void },
 *   enter: (index: number) => { ready: Promise<void>, failed: () => boolean },
 *   prepare: (index: number) => { ready: Promise<void>, failed: () => boolean },
 *   crossfade: (t: number, travelYaw: number, alignYaw: number) => void, commit: () => void, cancelPrepare: () => void,
 *   leave: () => void, prefetch: (index: number) => void, eye: (index: number) => THREE.Vector3,
 *   setArrowsVisible: (on: boolean) => void, focusArrow: (to: string | null) => void,
 *   onArrowTap: (handler: (link: { to: string, yaw: number, pitch: number, dist: number, arriveYaw: number }) => void) => void,
 *   update: (delta: number, elapsed: number, camera: THREE.Camera, player: THREE.Vector3) => void,
 * }}
 */
export function createSchool(scene, { renderer, onTap, sharpLevel }) {
  const loader = createTileLoader();
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const root = new THREE.Group();
  root.name = 'school';
  root.visible = false;
  scene.add(root);

  // Sàn nhận bóng đổ (trong suốt, chỉ hiện bóng) + vệt bóng mềm dưới chân — Kỳ lân như đứng thật trên sàn ảnh.
  const floorSize = (WALK_RADIUS + 3) * 2;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(floorSize, floorSize), new THREE.ShadowMaterial({ opacity: FLOOR_SHADOW_OPACITY, fog: false }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(BLOB_RADIUS, 24),
    new THREE.MeshBasicMaterial({ map: createBlobTexture(), transparent: true, opacity: BLOB_OPACITY, depthWrite: false, toneMapped: false, fog: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.renderOrder = 1;
  root.add(blob);

  const arrowGeo = createArrowGeometry();
  const arrows = new THREE.Group();
  root.add(arrows);
  /** @type {{ link: object, group: THREE.Group, mat: THREE.MeshBasicMaterial, offTaps: (() => void)[] }[]} */
  let arrowList = [];
  let focused = null;
  let arrowHandler = null;

  /** @type {{ index: number, pano: ReturnType<typeof createPanorama> } | null} */
  let current = null;
  /** @type {{ index: number, pano: ReturnType<typeof createPanorama> } | null} */
  let incoming = null;

  const eyeOf = (index) => {
    const o = spotOrigin(index);
    return new THREE.Vector3(o.x, o.y + EYE_HEIGHT, o.z);
  };

  function makePano(index, maxLevel) {
    const spot = SCHOOL_SPOTS[index];
    const pano = createPanorama({
      loader,
      renderer,
      tileUrl: (face, level, row, col) => tileUrl(spot.pano, face, level, row, col),
      halfSize: PANO_HALF,
      maxLevel,
      maxSharpTiles: coarse ? SHARP_TILES_PHONE : SHARP_TILES_DESKTOP,
    });
    pano.object.position.copy(eyeOf(index));
    root.add(pano.object);
    return pano;
  }

  // ── Mũi tên tới các điểm khác ────────────────────────────────────────
  function clearArrows() {
    for (const a of arrowList) {
      a.offTaps.forEach((off) => off());
      a.group.removeFromParent();
      disposeObject(a.group);
    }
    arrowList = [];
    focused = null;
  }

  function buildArrows(index) {
    clearArrows();
    const spot = SCHOOL_SPOTS[index];
    const o = spotOrigin(index);
    for (const link of spotLinks(spot)) {
      const to = SCHOOL_SPOTS.find((s) => s.id === link.to);
      if (!to) continue;
      const dist = THREE.MathUtils.clamp(link.dist, ARROW_MIN_M, ARROW_MAX_M) * UNITS_PER_METER;
      const dir = yawToDir(link.yaw);
      const group = new THREE.Group();
      group.position.set(o.x + dir.x * dist, o.y + ARROW_LIFT, o.z + dir.z * dist);
      group.rotation.y = -link.yaw * DEG;
      const shadow = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false, fog: false }));
      shadow.position.y = -0.005;
      shadow.renderOrder = 1;
      const mat = new THREE.MeshBasicMaterial({ color: ARROW_COLOR, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, fog: false });
      const arrow = new THREE.Mesh(arrowGeo, mat);
      arrow.renderOrder = 2;
      const { icon, text } = linkLabel(spot, to);
      const label = createLabel(icon, text);
      label.position.y = 0.2;
      group.add(shadow, arrow, label);
      arrows.add(group);
      const fire = () => arrowHandler?.(link);
      arrowList.push({ link, group, shadow, arrow, mat, offTaps: [onTap(arrow, fire), onTap(label, fire)] });
    }
  }

  function place(index) {
    const o = spotOrigin(index);
    floor.position.set(o.x, o.y + 0.005, o.z);
    buildArrows(index);
    arrows.visible = true;
  }

  // ── Vào / chuyển / rời ───────────────────────────────────────────────
  /** Hiện ngay điểm `index` (vào trường, tới chỗ bạn, đi nhanh từ Sổ tay / bản đồ). */
  function enter(index) {
    cancelPrepare();
    current?.pano.dispose();
    current = { index, pano: makePano(index, sharpLevel()) };
    place(index);
    root.visible = true;
    return { ready: current.pano.ready, failed: current.pano.failed };
  }

  /** Bắt đầu tải điểm kế tiếp (chỉ ảnh mờ, chưa hiện) — hiện ra khi chuyển cảnh. */
  function prepare(index) {
    cancelPrepare();
    incoming = { index, pano: makePano(index, 3) };
    incoming.pano.setFade(0);
    incoming.pano.object.position.copy(eyeOf(current ? current.index : index));
    return { ready: incoming.pano.ready, failed: incoming.pano.failed };
  }

  function cancelPrepare() {
    incoming?.pano.dispose();
    incoming = null;
    current?.pano.object.position.copy(eyeOf(current.index)); // lỡ đang chuyển cảnh dở → đặt ảnh cũ về chỗ
  }

  const travel = new THREE.Vector3();
  /**
   * Chuyển cảnh, t 0→1: khối cũ lùi lại theo hướng đi, khối mới (xoay cho khớp hướng tới nơi) tiến tới và hiện rõ dần.
   * @param {number} t
   * @param {number} travelYaw hướng đi (độ)
   * @param {number} alignYaw góc xoay khối mới (độ) = yaw khi tới nơi − hướng đi
   */
  function crossfade(t, travelYaw, alignYaw) {
    if (!current || !incoming) return;
    const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    const d = yawToDir(travelYaw);
    travel.set(d.x, 0, d.z);
    const eye = eyeOf(current.index);
    current.pano.object.position.copy(eye).addScaledVector(travel, -STEP_DIST * e);
    incoming.pano.object.position.copy(eye).addScaledVector(travel, STEP_DIST * (1 - e));
    incoming.pano.object.rotation.y = alignYaw * DEG;
    incoming.pano.setFade(THREE.MathUtils.smoothstep(t, FADE_FROM, FADE_TO));
  }

  /** Kết thúc chuyển cảnh: khối mới thành khối chính, đặt đúng tại ô của điểm mới. */
  function commit() {
    if (!incoming) return;
    current?.pano.dispose();
    current = incoming;
    incoming = null;
    const pano = current.pano;
    pano.object.position.copy(eyeOf(current.index));
    pano.object.rotation.y = 0;
    pano.setFade(null);
    pano.setMaxLevel(sharpLevel());
    place(current.index);
  }

  function leave() {
    cancelPrepare();
    current?.pano.dispose();
    current = null;
    clearArrows();
    root.visible = false;
  }

  /** Tải trước ảnh mờ của một điểm (khi Kỳ lân tiến về phía mũi tên) để chuyển cảnh không phải chờ. */
  const prefetched = new Set();
  function prefetch(index) {
    const spot = SCHOOL_SPOTS[index];
    if (!spot || prefetched.has(spot.pano)) return;
    prefetched.add(spot.pano);
    for (const face of FACES) loader.prefetch(tileUrl(spot.pano, face, 3, 0, 0));
  }

  function setArrowsVisible(on) {
    arrows.visible = on;
  }

  /** Làm nổi mũi tên sắp đi tới (vàng, to hơn). @param {string | null} to */
  function focusArrow(to) {
    if (to === focused) return;
    focused = to;
    for (const a of arrowList) a.mat.color.set(a.link.to === to ? ARROW_FOCUS_COLOR : ARROW_COLOR);
  }

  function update(delta, elapsed, camera, player) {
    if (!root.visible) return;
    current?.pano.update(delta, camera);
    incoming?.pano.update(delta, camera);
    // Mũi tên nhấp nhô nhẹ; mũi tên đang chọn to hơn.
    for (let i = 0; i < arrowList.length; i++) {
      const a = arrowList[i];
      const s = (a.link.to === focused ? 1.25 : 1) * (1 + Math.sin(elapsed * 3.2 + i) * 0.06);
      a.shadow.scale.setScalar(1.14 * s);
      a.arrow.scale.setScalar(s);
    }
    blob.visible = inSchool(player.x, player.z);
    blob.position.set(player.x, SCHOOL_FLOOR_Y + 0.015, player.z);
  }

  const region = {
    contains: inSchool,
    groundHeight: () => SCHOOL_FLOOR_Y,
    /** Giữ Kỳ lân trong vòng tròn quanh chỗ đặt máy chụp của ô đang đứng (không đứng đè lên camera). */
    resolve(pos) {
      const i = spotIndexAt(pos.x, pos.z);
      if (i < 0) return;
      const o = spotOrigin(i);
      const dx = pos.x - o.x;
      const dz = pos.z - o.z;
      const d = Math.hypot(dx, dz);
      if (d > WALK_RADIUS) {
        pos.x = o.x + (dx / d) * WALK_RADIUS;
        pos.z = o.z + (dz / d) * WALK_RADIUS;
      } else if (d < MIN_RADIUS) {
        if (d < 1e-3) {
          pos.z = o.z - MIN_RADIUS;
          return;
        }
        pos.x = o.x + (dx / d) * MIN_RADIUS;
        pos.z = o.z + (dz / d) * MIN_RADIUS;
      }
    },
  };

  return {
    region,
    enter,
    prepare,
    crossfade,
    commit,
    cancelPrepare,
    leave,
    prefetch,
    eye: eyeOf,
    setArrowsVisible,
    focusArrow,
    onArrowTap: (handler) => (arrowHandler = handler),
    update,
  };
}
