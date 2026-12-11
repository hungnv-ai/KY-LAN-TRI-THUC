import * as THREE from 'three';
import { SCHOOL_SPOTS } from '../data/school.js';
import { createPanorama, createTileLoader } from './panorama.js';
import {
  EYE_HEIGHT,
  MIN_RADIUS,
  SCHOOL_FLOOR_Y,
  UNITS_PER_METER,
  angleDiff,
  badgePitch,
  dodgeGroups,
  freeScale,
  inSchool,
  linkLabel,
  spotIndexAt,
  spotLinks,
  spotOrigin,
  stackBadges,
  stackGroups,
  tileUrl,
} from './schoolLayout.js';

/** Nửa cạnh khối ảnh 360° (đơn vị game) — đủ xa để Kỳ lân, bạn bè và mũi tên luôn ở bên trong. */
const PANO_HALF = 40;
/** Sàn nhận bóng đổ phủ tới bán kính này (đơn vị) — đủ cho vùng sàn trống xa nhất và chỗ bước vào từ cửa. */
const FLOOR_RADIUS = 18;
/**
 * Mũi tên = huy hiệu đứng thẳng (luôn quay về camera, không méo theo ảnh) đặt đúng chỗ mũi tên của tour:
 * vòng tròn đỏ có mũi tên trắng + tên nơi tới. Cao cố định BADGE_PX điểm ảnh trên màn hình (điện thoại nhỏ hơn chút).
 * Lên / xuống tầng, sang khu khác: thêm dòng chữ nhỏ màu đỏ phía trên tên ("Lên Tầng 2", "Khu 1"), huy hiệu cao
 * BADGE_TWO_LINE_PX (cùng tỉ lệ với BADGE_PX) — nhãn dài vẫn gọn trong màn hình điện thoại.
 */
const BADGE_PX = 42;
const BADGE_PX_PHONE = 36;
const BADGE_TWO_LINE_PX = 56;
/** Vẽ canvas gấp đôi cho chữ sắc nét. */
const BADGE_CANVAS_SCALE = 2;
const BADGE_FONT_SIZE = 19;
const BADGE_FONT = `700 ${BADGE_FONT_SIZE * BADGE_CANVAS_SCALE}px "Be Vietnam Pro", Arial, sans-serif`;
const BADGE_KICKER_FONT_SIZE = 14;
const BADGE_KICKER_FONT = `700 ${BADGE_KICKER_FONT_SIZE * BADGE_CANVAS_SCALE}px "Be Vietnam Pro", Arial, sans-serif`;
/** Huy hiệu hai dòng: giữa dòng nhỏ / dòng tên nằm ở bấy nhiêu phần chiều cao (từ trên xuống). */
const BADGE_KICKER_Y = 0.3;
const BADGE_NAME_Y = 0.665;
/** Huy hiệu cách mắt camera bấy nhiêu đơn vị theo hướng mũi tên (chỉ để chọn chỗ, cỡ trên màn hình không đổi). */
const BADGE_DIST = 12;
/** Vẽ sau cả bảng tên (15): mũi tên bấm được nên lỡ chồng lên Kỳ lân / bảng tên thì vẫn thấy rõ. */
const BADGE_RENDER_ORDER = 16;
const BADGE_RED = '#C8102E';
const BADGE_BG = 'rgba(255, 255, 255, 0.96)';
const BADGE_FOCUS_BG = '#F2C230';
const BADGE_TEXT = '#2E2017';
/** Huy hiệu đang chọn (Kỳ lân sắp đi tới) to hơn chút và nhấp nhô. */
const BADGE_FOCUS_SCALE = 1.12;
const BADGE_PULSE = 0.04;
/** Lúc to nhất, huy hiệu đang chọn to ra mỗi bên bấy nhiêu lần cỡ của nó (xếp chồng chừa sẵn chỗ này). */
const BADGE_FOCUS_GROW = (BADGE_FOCUS_SCALE * (1 + BADGE_PULSE) - 1) / 2;
/** Huy hiệu xếp chồng trượt lên / xuống tới chỗ mới nhanh cỡ này (1/giây) khi quay camera — không giật. */
const BADGE_LIFT_RATE = 12;
/** Huy hiệu sau lưng camera: coi như ở thật xa theo chiều ngang (px), không xếp chồng với huy hiệu nào. */
const BADGE_BEHIND_X = 1e6;
/**
 * Huy hiệu nằm dưới nút / bảng nổi của giao diện (cột nút bên phải, bản đồ nhỏ, thanh trên / dưới, cần điều khiển, nút
 * hành động) hoặc lòi ra mép màn hình mà mũi tên vẫn trong / sát mép màn hình → dịch ra chỗ trống gần nhất, cách mép
 * khung BADGE_DODGE_GAP px (dodgeGroups — huy hiệu xếp chồng dịch cả cụm), trượt êm tới chỗ mới theo BADGE_DODGE_RATE
 * (1/giây) — luôn đọc được, bấm được.
 */
const BADGE_DODGE_GAP = 8;
const BADGE_DODGE_RATE = 14;
/**
 * Bảng tên (của mình, của bạn cùng điểm) nằm dưới huy hiệu mũi tên trên màn hình — vd Kỳ lân đi về phía cửa, bảng tên trên
 * đầu lướt qua đúng huy hiệu của cửa đó — thì mờ còn chừng này cho chữ trên huy hiệu đọc rõ; hở nhau chưa tới
 * TAG_FADE_MARGIN px đã bắt đầu mờ (khỏi nhấp nháy ở mép), mờ / rõ dần theo TAG_FADE_RATE (1/giây).
 */
const TAG_UNDER_BADGE_OPACITY = 0.3;
const TAG_FADE_MARGIN = 6;
const TAG_FADE_RATE = 10;
/** Danh sách bảng tên lấy lại sau mỗi chừng này giây (khỏi tạo mảng mới mỗi khung hình). */
const TAG_LIST_SEC = 0.5;
/** Bóng đổ trên sàn ảnh: độ đậm, và vệt bóng mềm dưới chân Kỳ lân (ẩn khi đang trên cầu thang). */
const FLOOR_SHADOW_OPACITY = 0.24;
const BLOB_RADIUS = 1.05;
const BLOB_OPACITY = 0.38;
const BLOB_MAX_LIFT = 0.2;
/** Ô ảnh nét (mức 1) giữ tối đa: điện thoại ít hơn máy tính cho đỡ tốn bộ nhớ. */
const SHARP_TILES_DESKTOP = 48;
const SHARP_TILES_PHONE = 28;
const FACES = ['f', 'r', 'b', 'l', 'u', 'd'];
const DEG = Math.PI / 180;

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

/**
 * Kích thước huy hiệu có nhãn `label` trên canvas (điểm ảnh canvas): cao `h` (có dòng nhỏ thì cao hơn), lề `pad`, vòng tròn
 * `circle`, rộng `w`.
 * @param {CanvasRenderingContext2D} ctx dùng để đo chữ
 * @param {{ kicker: string | null, name: string }} label
 */
function badgeLayout(ctx, label) {
  const k = BADGE_CANVAS_SCALE;
  const h = (label.kicker ? BADGE_TWO_LINE_PX : BADGE_PX) * k;
  const pad = 6 * k;
  const circle = BADGE_PX * k - pad * 2;
  ctx.font = BADGE_FONT;
  let textW = ctx.measureText(label.name).width;
  if (label.kicker) {
    ctx.font = BADGE_KICKER_FONT;
    textW = Math.max(textW, ctx.measureText(label.kicker).width);
  }
  const w = pad + circle + 10 * k + Math.ceil(textW) + 16 * k;
  return { h, pad, circle, w };
}

/**
 * Vẽ huy hiệu mũi tên: vòng tròn đỏ có mũi tên trắng (lên / xuống lầu: ▲ / ▼, còn lại: ︽) + tên nơi tới.
 * @param {'up' | 'down' | 'go'} kind
 * @param {{ kicker: string | null, name: string }} label nhãn (linkLabel): `kicker` là dòng nhỏ màu đỏ phía trên tên
 * @param {boolean} focus nền vàng (Kỳ lân đang hướng tới)
 * @returns {HTMLCanvasElement}
 */
function drawBadge(kind, label, focus) {
  const k = BADGE_CANVAS_SCALE;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const { h, pad, circle, w } = badgeLayout(ctx, label);
  canvas.width = w;
  canvas.height = h;
  // Viên nền bo tròn, viền đỏ.
  ctx.fillStyle = focus ? BADGE_FOCUS_BG : BADGE_BG;
  ctx.strokeStyle = BADGE_RED;
  ctx.lineWidth = 2.5 * k;
  ctx.beginPath();
  ctx.roundRect(ctx.lineWidth / 2, ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth, (h - ctx.lineWidth) / 2);
  ctx.fill();
  ctx.stroke();
  // Vòng tròn đỏ + mũi tên trắng.
  const cx = pad + circle / 2;
  const cy = h / 2;
  ctx.fillStyle = BADGE_RED;
  ctx.beginPath();
  ctx.arc(cx, cy, circle / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3.2 * k;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const s = circle * 0.2;
  if (kind === 'go') {
    for (const dy of [-0.55, 0.45]) {
      ctx.beginPath();
      ctx.moveTo(cx - s, cy + dy * s + s * 0.5);
      ctx.lineTo(cx, cy + dy * s - s * 0.5);
      ctx.lineTo(cx + s, cy + dy * s + s * 0.5);
      ctx.stroke();
    }
  } else {
    const dir = kind === 'up' ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(cx, cy + dir * s * 1.25);
    ctx.lineTo(cx + s * 1.15, cy - dir * s * 0.85);
    ctx.lineTo(cx - s * 1.15, cy - dir * s * 0.85);
    ctx.closePath();
    ctx.fill();
  }
  // Tên nơi tới (lên / xuống tầng, sang khu khác: dòng nhỏ màu đỏ phía trên).
  const x = pad + circle + 10 * k;
  ctx.textBaseline = 'middle';
  if (label.kicker) {
    ctx.font = BADGE_KICKER_FONT;
    ctx.fillStyle = BADGE_RED;
    ctx.fillText(label.kicker, x, h * BADGE_KICKER_Y + k);
  }
  ctx.font = BADGE_FONT;
  ctx.fillStyle = BADGE_TEXT;
  ctx.fillText(label.name, x, (label.kicker ? h * BADGE_NAME_Y : h / 2) + k);
  return canvas;
}

function canvasTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
}

/** Vật đang hiện thật: nó và mọi lớp cha đều hiện (vd bảng tên của Kỳ lân bạn ở điểm khác thì đang ẩn). */
function isShown(object) {
  for (let o = object; o; o = o.parent) if (!o.visible) return false;
  return true;
}

/**
 * Trường VA bằng ảnh 360° thật: mỗi điểm chụp là một "ô" trên cao (xem schoolLayout.js). Ở điểm đang đứng có khối ảnh
 * 360° bao quanh camera, huy hiệu mũi tên tới các điểm khác (bấm được), bóng đổ của Kỳ lân trên sàn ảnh.
 * Kỳ lân chỉ đứng / đi trên sàn trống của ảnh (region.resolve). Chuyển điểm (điều phối ở features/school.js):
 * nửa đầu ảnh mới hiện dần (fadeIn), giữa chừng đổi hẳn sang điểm mới (swap), nửa sau ảnh cũ mờ dần (fadeOut).
 *
 * @param {THREE.Scene} scene
 * @param {{ renderer: THREE.WebGLRenderer, onTap: (object: THREE.Object3D, handler: () => void) => () => void,
 *   sharpLevel: () => number, lookFov: () => number, nameTags?: () => THREE.Sprite[],
 *   hudRects?: () => { left: number, top: number, right: number, bottom: number }[] }} deps  `sharpLevel`: mức ảnh nét
 *   nhất nên tải (1 nét nhất – 3 chỉ ảnh mờ), theo sức máy; `lookFov`: góc nhìn dọc (độ) khi nhìn quanh ảnh 360° — để xếp
 *   huy hiệu không đè nhau; `nameTags`: bảng tên trên đầu các Kỳ lân — nằm dưới huy hiệu thì mờ đi; `hudRects`: khung
 *   (px, toạ độ cửa sổ) các nút / bảng nổi của giao diện — huy hiệu né ra chỗ trống.
 * @returns {{
 *   region: { contains: (x: number, z: number) => boolean, groundHeight: () => number, resolve: (pos: THREE.Vector3) => void },
 *   enter: (index: number) => { ready: Promise<void>, failed: () => boolean },
 *   prepare: (index: number) => { ready: Promise<void>, failed: () => boolean },
 *   fadeIn: (alpha: number, align: number) => void, swap: (align: number, alpha: number) => void,
 *   fadeOut: (alpha: number) => void, cancelPrepare: () => void,
 *   leave: () => void, prefetch: (index: number) => void, eye: (index: number) => THREE.Vector3,
 *   setArrowsVisible: (on: boolean) => void, focusArrow: (to: string | null) => void, setFreeWalk: (on: boolean) => void,
 *   arrows: (index: number, fov: number) => { to: string, yaw: number, pitch: number, dist: number, arriveYaw: number,
 *     half: number, badge: number }[],
 *   onArrowTap: (handler: (link: { to: string, yaw: number, pitch: number, dist: number, arriveYaw: number }) => void) => void,
 *   update: (delta: number, elapsed: number, camera: THREE.PerspectiveCamera, player: THREE.Vector3) => void,
 * }}
 */
export function createSchool(scene, { renderer, onTap, sharpLevel, lookFov, nameTags = () => [], hudRects = () => [] }) {
  const loader = createTileLoader();
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const root = new THREE.Group();
  root.name = 'school';
  root.visible = false;
  scene.add(root);

  // Sàn nhận bóng đổ (trong suốt, chỉ hiện bóng) + vệt bóng mềm dưới chân — Kỳ lân như đứng thật trên sàn ảnh.
  const floor = new THREE.Mesh(new THREE.CircleGeometry(FLOOR_RADIUS, 48), new THREE.ShadowMaterial({ opacity: FLOOR_SHADOW_OPACITY, fog: false }));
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

  const badges = new THREE.Group();
  root.add(badges);
  /**
   * `aspect`: ngang / cao; `size`: cao gấp mấy lần huy hiệu một dòng; `w`, `h`: cỡ trên màn hình (px, lúc chưa chọn);
   * `rank`: độ cao mũi tên (thứ tự xếp chồng); `x`, `y`: chỗ mũi tên trên màn hình (px tính từ giữa, `y` hướng lên — cập
   * nhật mỗi khung hình); `lift`: đang nhấc lên bấy nhiêu px (hai mũi tên quá sát nhau — xem layoutBadges); `dx`, `dy`:
   * đang dịch thêm bấy nhiêu px để né nút / bảng nổi (dodgeGroups, `dy` hướng lên) — huy hiệu hiện ở (x + dx,
   * y + lift + dy); `behind`: sau lưng camera; `k`: đang to gấp mấy lần cỡ thường (huy hiệu đang chọn to ra, nhấp nhô),
   * `kMax`: lúc to nhất gấp mấy lần.
   * @type {{ link: object, sprite: THREE.Sprite, normal: THREE.Texture, focus: THREE.Texture, aspect: number, size: number,
   *   w: number, h: number, rank: number, x: number, y: number, dx: number, dy: number, lift: number, behind: boolean,
   *   k: number, kMax: number, offTap: () => void }[]}
   */
  let badgeList = [];
  /**
   * Từng huy hiệu cần nhấc lên bấy nhiêu px, thuộc cụm xếp chồng nào, cần dịch bấy nhiêu px để né giao diện
   * (layoutBadges — dùng lại mỗi khung hình).
   */
  const liftTargets = [];
  const groupIds = [];
  const dodgeTargets = { x: [], y: [] };
  /** Khoảng cách ngang trên màn hình giữa hai mũi tên (px). */
  const acrossScreen = (a, b) => Math.abs(badgeList[a].x - badgeList[b].x);
  const screenPos = new THREE.Vector3();
  const tagScale = new THREE.Vector3();
  /** Bảng tên các Kỳ lân (nameTags), lấy lại mỗi TAG_LIST_SEC giây. */
  let tagList = [];
  let tagListAge = Infinity;
  /** Vừa dựng huy hiệu: khung hình tới đặt thẳng vào chỗ xếp chồng, không trượt. */
  let snapLifts = true;
  let focused = null;
  let arrowHandler = null;
  let freeWalk = false;
  /** Chiều cao huy hiệu (đơn vị sprite) theo khung hình gần nhất — huy hiệu mới dựng dùng ngay, không loé to. */
  let badgeBase = 0;

  /** @type {{ index: number, pano: ReturnType<typeof createPanorama> } | null} */
  let current = null;
  /** Điểm sắp tới (đang tải / đang hiện dần). */
  let incoming = null;
  /** Điểm vừa rời (đang mờ dần sau khi đã đổi sang điểm mới). */
  let outgoing = null;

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

  // ── Huy hiệu mũi tên tới các điểm khác ───────────────────────────────
  function clearBadges() {
    for (const b of badgeList) {
      b.offTap();
      b.sprite.removeFromParent();
      b.normal.dispose();
      b.focus.dispose();
      b.sprite.material.dispose();
    }
    badgeList = [];
    focused = null;
  }

  function buildBadges(index) {
    clearBadges();
    const eye = eyeOf(index);
    for (const { link, label, w, h, pitch, lift } of badgeSpecs(index, lookFov()).specs) {
      const kind = label.icon === '⬆️' ? 'up' : label.icon === '⬇️' ? 'down' : 'go';
      const normalCanvas = drawBadge(kind, label, false);
      const normal = canvasTexture(normalCanvas);
      const focus = canvasTexture(drawBadge(kind, label, true));
      const material = new THREE.SpriteMaterial({ map: normal, transparent: true, depthWrite: false, depthTest: false, sizeAttenuation: false, toneMapped: false, fog: false });
      const sprite = new THREE.Sprite(material);
      sprite.name = `badge:${link.to}`;
      const yaw = link.yaw * DEG;
      const tilt = pitch * DEG;
      sprite.position.set(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), -Math.cos(yaw) * Math.cos(tilt)).multiplyScalar(BADGE_DIST).add(eye);
      // Hai mũi tên quá sát nhau: huy hiệu trên nhấc lên (tính theo điểm ảnh — phóng to / thu nhỏ vẫn không đè nhau).
      sprite.center.set(0.5, 0.5 - lift / h);
      sprite.renderOrder = BADGE_RENDER_ORDER;
      const aspect = normalCanvas.width / normalCanvas.height;
      // Cao gấp bấy nhiêu lần huy hiệu một dòng (huy hiệu hai dòng cao hơn).
      const size = normalCanvas.height / (BADGE_PX * BADGE_CANVAS_SCALE);
      sprite.scale.set(badgeBase * size * aspect, badgeBase * size, 1);
      badges.add(sprite);
      badgeList.push({
        link, sprite, normal, focus, aspect, size, w, h, rank: pitch, x: 0, y: 0, dx: 0, dy: 0, lift, behind: false, k: 1,
        kMax: 1, offTap: onTap(sprite, () => arrowHandler?.(link)),
      });
    }
    snapLifts = true;
  }

  function place(index) {
    const o = spotOrigin(index);
    floor.position.set(o.x, o.y + 0.005, o.z);
    buildBadges(index);
  }

  // ── Vào / chuyển / rời ───────────────────────────────────────────────
  /** Hiện ngay điểm `index` (vào trường, tới chỗ bạn, đi nhanh từ Sổ tay / bản đồ). */
  function enter(index) {
    cancelPrepare();
    current?.pano.dispose();
    current = { index, pano: makePano(index, sharpLevel()) };
    place(index);
    badges.visible = true;
    root.visible = true;
    return { ready: current.pano.ready, failed: current.pano.failed };
  }

  /** Bắt đầu tải điểm kế tiếp (chỉ ảnh mờ, chưa hiện) — hiện ra khi bước qua cửa. */
  function prepare(index) {
    cancelPrepare();
    incoming = { index, pano: makePano(index, 3) };
    incoming.pano.setFade(0);
    incoming.pano.object.position.copy(eyeOf(current ? current.index : index));
    return { ready: incoming.pano.ready, failed: incoming.pano.failed };
  }

  /** Bỏ chuyến đi dở: dẹp ảnh sắp tới / ảnh đang mờ dần, ảnh hiện tại về đúng chỗ. */
  function cancelPrepare() {
    incoming?.pano.dispose();
    incoming = null;
    outgoing?.pano.dispose();
    outgoing = null;
    if (!current) return;
    current.pano.object.position.copy(eyeOf(current.index));
    current.pano.object.rotation.y = 0;
  }

  /**
   * Nửa đầu chuyển cảnh (camera vẫn ở điểm cũ): ảnh mới hiện dần lên, xoay `align` độ cho khớp hướng đi.
   * @param {number} alpha 0 → 0,5
   * @param {number} align xem arrivalPlan() trong schoolLayout.js
   */
  function fadeIn(alpha, align) {
    if (!current || !incoming) return;
    incoming.pano.object.position.copy(eyeOf(current.index));
    incoming.pano.object.rotation.y = align * DEG;
    incoming.pano.setFade(alpha);
  }

  /**
   * Giữa chuyển cảnh: sang hẳn điểm mới (ảnh chính, sàn, mũi tên); ảnh cũ thành lớp phủ mờ dần, xoay ngược cho khớp.
   * Nơi gọi đổi luôn chỗ đứng & hướng nhìn của camera trong cùng khung hình.
   * @param {number} align
   * @param {number} alpha độ đậm còn lại của ảnh cũ
   */
  function swap(align, alpha) {
    if (!incoming) return;
    outgoing?.pano.dispose();
    outgoing = current;
    current = incoming;
    incoming = null;
    const eye = eyeOf(current.index);
    current.pano.object.position.copy(eye);
    current.pano.object.rotation.y = 0;
    current.pano.setFade(null);
    current.pano.setMaxLevel(sharpLevel());
    if (outgoing) {
      outgoing.pano.object.position.copy(eye);
      outgoing.pano.object.rotation.y = -align * DEG;
      outgoing.pano.setFade(alpha);
    }
    place(current.index);
  }

  /** Nửa sau chuyển cảnh: ảnh cũ mờ dần; alpha ≤ 0 → bỏ hẳn. @param {number} alpha */
  function fadeOut(alpha) {
    if (!outgoing) return;
    if (alpha > 0) {
      outgoing.pano.setFade(alpha);
      return;
    }
    outgoing.pano.dispose();
    outgoing = null;
  }

  function leave() {
    cancelPrepare();
    current?.pano.dispose();
    current = null;
    clearBadges();
    root.visible = false;
    // Ra đảo: bảng tên rõ lại hẳn (update không chạy khi ở ngoài trường).
    for (const tag of nameTags()) tag.material.opacity = 1;
    tagListAge = Infinity;
  }

  /** Tải trước ảnh mờ của một điểm (khi Kỳ lân tiến về phía mũi tên) để chuyển cảnh không phải chờ. */
  const prefetched = new Set();
  function prefetch(index) {
    const spot = SCHOOL_SPOTS[index];
    if (!spot || prefetched.has(spot.pano)) return;
    prefetched.add(spot.pano);
    for (const face of FACES) loader.prefetch(tileUrl(spot.pano, face, 3, 0, 0));
  }

  /** Canvas dùng chung để đo chữ huy hiệu (tạo khi cần). */
  let measureCtx = null;

  /**
   * Huy hiệu của điểm `index` khi camera nhìn với góc dọc `fov`: nhãn, cỡ trên màn hình (`w`, `h`, px) và số px nhấc lên
   * (`lift`) để hai huy hiệu quá sát nhau không đè nhau (stackBadges) — ước lượng như khi cụm huy hiệu ở giữa màn hình
   * (đang chơi thì layoutBadges xếp lại theo chỗ thật mỗi khung hình). Điểm tới không có trong dữ liệu → không có huy hiệu.
   * @param {number} index
   * @param {number} fov
   */
  function badgeSpecs(index, fov) {
    const spot = SCHOOL_SPOTS[index];
    measureCtx ??= document.createElement('canvas').getContext('2d');
    // Canvas vẽ theo cỡ BADGE_PX, hiện ra theo cỡ `px`.
    const scale = (coarse ? BADGE_PX_PHONE : BADGE_PX) / (BADGE_PX * BADGE_CANVAS_SCALE);
    // Một điểm ảnh ở giữa màn hình ứng với bấy nhiêu (tan của góc).
    const perPx = (2 * Math.tan((fov * DEG) / 2)) / Math.max(1, renderer.domElement.clientHeight);
    const degPerPx = Math.atan(perPx) / DEG;
    const specs = [];
    for (const link of spotLinks(spot)) {
      const to = SCHOOL_SPOTS.find((s) => s.id === link.to);
      if (!to) continue;
      const label = linkLabel(spot, to);
      const box = badgeLayout(measureCtx, label);
      const pitch = badgePitch(link);
      specs.push({ link, label, yaw: link.yaw, pitch, w: box.w * scale, h: box.h * scale, y: pitch / degPerPx, rank: pitch, lift: 0 });
    }
    // Ở giữa màn hình: một độ hướng (yaw) ngắn lại khi nhìn lên / xuống.
    const across = (a, b) =>
      (Math.abs(angleDiff(specs[a].yaw, specs[b].yaw)) * Math.cos(((specs[a].pitch + specs[b].pitch) / 2) * DEG)) / degPerPx;
    const lifts = stackBadges(specs, across, BADGE_FOCUS_GROW);
    for (let i = 0; i < specs.length; i++) specs[i].lift = lifts[i];
    return { specs, perPx, degPerPx };
  }

  /**
   * Các mũi tên của điểm `index` kèm nửa bề ngang (`half`, độ) và độ cao (`badge`, độ — đã nhấc lên nếu xếp chồng) của
   * huy hiệu khi camera nhìn với góc dọc `fov` — để chọn chỗ Kỳ lân đứng không che huy hiệu (restPoint / arrivalPlan).
   * Nhãn càng dài, huy hiệu càng rộng.
   * @param {number} index
   * @param {number} fov góc nhìn dọc (độ)
   * @returns {{ to: string, yaw: number, pitch: number, dist: number, arriveYaw: number, half: number, badge: number }[]}
   */
  function arrows(index, fov) {
    const { specs, perPx, degPerPx } = badgeSpecs(index, fov);
    return specs.map(({ link, w, pitch, lift }) => ({ ...link, half: Math.atan((w * perPx) / 2) / DEG, badge: pitch + lift * degPerPx }));
  }

  /** Làm nổi huy hiệu sắp đi tới (nền vàng, to hơn). @param {string | null} to */
  function focusArrow(to) {
    if (to === focused) return;
    focused = to;
    for (const b of badgeList) {
      const on = b.link.to === to;
      b.sprite.material.map = on ? b.focus : b.normal;
      b.sprite.material.needsUpdate = true;
      // Vẽ sau cùng: lỡ to ra chạm huy hiệu bên cạnh thì huy hiệu sắp đi tới vẫn hiện trọn.
      b.sprite.renderOrder = on ? BADGE_RENDER_ORDER + 1 : BADGE_RENDER_ORDER;
    }
  }

  /**
   * Chỗ huy hiệu trên màn hình mỗi khung hình: xếp chồng theo chỗ thật của mũi tên (stackBadges — phối cảnh làm hai huy
   * hiệu xích lại gần nhau khi nằm lệch sang bên màn hình, nên tính lại mỗi khung hình), rồi né nút / bảng nổi của giao
   * diện theo cụm (stackGroups + dodgeGroups — cụm xếp chồng dịch cùng nhau, huy hiệu trên không bị nhấc vào khung giao
   * diện; né xong không đè nhau). Chỉ tính từ chỗ mũi tên và khung giao diện, không vòng lại từ chỗ đã né — camera đứng
   * yên thì huy hiệu đứng yên. Huy hiệu trượt êm tới chỗ mới.
   * @param {number} delta
   * @param {THREE.PerspectiveCamera} camera
   */
  function layoutBadges(delta, camera) {
    camera.updateMatrixWorld();
    const width = renderer.domElement.clientWidth;
    const height = renderer.domElement.clientHeight;
    const halfW = width / 2;
    const halfH = height / 2;
    // Đang ẩn / vừa dựng: đặt thẳng vào chỗ, khỏi trượt khi hiện ra.
    const snap = snapLifts || !badges.visible;
    const ease = snap ? 1 : 1 - Math.exp(-BADGE_LIFT_RATE * delta);
    const dodgeEase = snap ? 1 : 1 - Math.exp(-BADGE_DODGE_RATE * delta);
    snapLifts = false;
    for (let i = 0; i < badgeList.length; i++) {
      const b = badgeList[i];
      // Huy hiệu đang chọn to ra, nhấp nhô: né theo cỡ lớn nhất cho khỏi rung theo nhịp.
      b.kMax = b.link.to === focused ? 1 + 2 * BADGE_FOCUS_GROW : 1;
      screenPos.copy(b.sprite.position).applyMatrix4(camera.matrixWorldInverse);
      b.behind = screenPos.z >= 0;
      if (b.behind) {
        b.x = BADGE_BEHIND_X * (i + 1);
        b.y = 0;
        continue;
      }
      screenPos.applyMatrix4(camera.projectionMatrix);
      b.x = screenPos.x * halfW;
      b.y = screenPos.y * halfH;
    }
    stackBadges(badgeList, acrossScreen, BADGE_FOCUS_GROW, liftTargets);
    stackGroups(badgeList, liftTargets, acrossScreen, BADGE_FOCUS_GROW, groupIds);
    dodgeGroups(badgeList, liftTargets, groupIds, hudRects(), width, height, BADGE_DODGE_GAP, dodgeTargets);
    for (let i = 0; i < badgeList.length; i++) {
      const b = badgeList[i];
      b.lift += (liftTargets[i] - b.lift) * (b.behind ? 1 : ease);
      b.dx += (dodgeTargets.x[i] - b.dx) * (b.behind ? 1 : dodgeEase);
      b.dy += (dodgeTargets.y[i] - b.dy) * (b.behind ? 1 : dodgeEase);
    }
  }

  /**
   * Bảng tên nằm dưới huy hiệu mũi tên trên màn hình (huy hiệu vẽ đè lên) → mờ dần còn TAG_UNDER_BADGE_OPACITY cho chữ
   * trên huy hiệu đọc rõ; ra khỏi huy hiệu thì rõ lại. Gọi sau layoutBadges (cần chỗ & cỡ huy hiệu của khung hình này).
   * @param {number} delta
   * @param {THREE.PerspectiveCamera} camera
   */
  function fadeNameTags(delta, camera) {
    const halfW = renderer.domElement.clientWidth / 2;
    const halfH = renderer.domElement.clientHeight / 2;
    const P = camera.projectionMatrix.elements;
    const ease = 1 - Math.exp(-TAG_FADE_RATE * delta);
    tagListAge += delta;
    if (tagListAge >= TAG_LIST_SEC) {
      tagList = nameTags();
      tagListAge = 0;
    }
    for (const tag of tagList) {
      let under = false;
      if (badges.visible && isShown(tag)) {
        tag.getWorldPosition(screenPos).applyMatrix4(camera.matrixWorldInverse);
        if (screenPos.z < 0) {
          screenPos.applyMatrix4(camera.projectionMatrix);
          // Sprite không co giãn: cỡ trên màn hình = scale (kể cả của Kỳ lân chứa nó) × projectionMatrix; neo theo `center`.
          tagScale.setFromMatrixScale(tag.matrixWorld);
          const w = tagScale.x * P[0] * halfW;
          const h = tagScale.y * P[5] * halfH;
          const cx = screenPos.x * halfW + (0.5 - tag.center.x) * w;
          const cy = screenPos.y * halfH + (0.5 - tag.center.y) * h;
          for (const b of badgeList) {
            if (b.behind) continue;
            const gapX = Math.abs(b.x + b.dx - cx) - (b.w * b.k + w) / 2;
            const gapY = Math.abs(b.y + b.lift + b.dy - cy) - (b.h * b.k + h) / 2;
            if (gapX < TAG_FADE_MARGIN && gapY < TAG_FADE_MARGIN) {
              under = true;
              break;
            }
          }
        }
      }
      const m = tag.material;
      m.opacity += ((under ? TAG_UNDER_BADGE_OPACITY : 1) - m.opacity) * ease;
    }
  }

  function update(delta, elapsed, camera, player) {
    if (!root.visible) return;
    current?.pano.update(delta, camera);
    incoming?.pano.update(delta, camera);
    outgoing?.pano.update(delta, camera);
    // Cỡ cố định theo điểm ảnh: sprite không co giãn cao (2·px·tan(fov/2) / chiều cao khung) đơn vị. Tính cả khi
    // đang ẩn để lúc hiện lại (vừa tới nơi) đã đúng cỡ ngay khung hình đầu.
    const px = coarse ? BADGE_PX_PHONE : BADGE_PX;
    badgeBase = (2 * px * Math.tan((camera.fov * DEG) / 2)) / Math.max(1, renderer.domElement.clientHeight) / camera.zoom;
    layoutBadges(delta, camera);
    for (let i = 0; i < badgeList.length; i++) {
      const b = badgeList[i];
      const k = b.link.to === focused ? BADGE_FOCUS_SCALE * (1 + Math.sin(elapsed * 4 + i) * BADGE_PULSE) : 1;
      const h = badgeBase * b.size * k;
      b.k = k;
      b.sprite.scale.set(h * b.aspect, h, 1);
      // To ra quanh giữa huy hiệu: phần nhấc lên / né giao diện giữ nguyên số điểm ảnh (không thì to ra kéo cả huy hiệu lên
      // đè huy hiệu trên).
      b.sprite.center.x = 0.5 - b.dx / (b.w * k);
      b.sprite.center.y = 0.5 - (b.lift + b.dy) / (b.h * k);
    }
    fadeNameTags(delta, camera);
    const lift = player.y - SCHOOL_FLOOR_Y;
    blob.visible = inSchool(player.x, player.z) && Math.abs(lift) < BLOB_MAX_LIFT;
    blob.position.set(player.x, SCHOOL_FLOOR_Y + 0.015, player.z);
  }

  const region = {
    contains: inSchool,
    groundHeight: () => SCHOOL_FLOOR_Y,
    /** Giữ Kỳ lân trên sàn trống của ảnh đang đứng (không đứng lên bàn ghế, không đè lên camera). */
    resolve(pos) {
      if (freeWalk) return;
      const i = spotIndexAt(pos.x, pos.z);
      if (i < 0) return;
      const o = spotOrigin(i);
      const dx = pos.x - o.x;
      const dz = pos.z - o.z;
      const k = freeScale(i, dx, dz);
      if (k === 1) return;
      if (k === 0) {
        pos.z = o.z - MIN_RADIUS;
        return;
      }
      pos.x = o.x + dx * k;
      pos.z = o.z + dz * k;
    },
  };

  return {
    region,
    enter,
    prepare,
    fadeIn,
    swap,
    fadeOut,
    cancelPrepare,
    leave,
    prefetch,
    eye: eyeOf,
    setArrowsVisible: (on) => (badges.visible = on),
    focusArrow,
    arrows,
    /** Tạm bỏ giới hạn sàn trống (Kỳ lân đang tự đi qua cửa / lên cầu thang). @param {boolean} on */
    setFreeWalk: (on) => (freeWalk = on),
    onArrowTap: (handler) => (arrowHandler = handler),
    update,
  };
}
