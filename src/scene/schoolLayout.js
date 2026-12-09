import { SCHOOL_TOUR } from '../config.js';
import { SCHOOL_FLOOR_NAMES, SCHOOL_MAPS, SCHOOL_SPOTS } from '../data/school.js';

/**
 * Bố cục Trường VA thật (logic thuần, không Three.js / DOM): mỗi điểm chụp 360° là một "ô" riêng trong
 * một lưới đặt trên cao, xa hẳn hòn đảo. Kỳ lân đứng trong ô của điểm đang xem; người chơi khác cùng ô
 * = cùng phòng. Hướng theo quy ước tour 3DVista: yaw 0° = giữa mặt trước của ảnh, dương = quay sang phải.
 */

/** 1 mét ngoài đời = bấy nhiêu đơn vị trong game (Kỳ lân cao ~2,6 đơn vị ≈ một bạn nhỏ cao 1,3 m). */
export const UNITS_PER_METER = 2;
/** Máy chụp 360° của tour đặt cao 1,7 m (quy ước 3DVista) → mắt camera trong game cao đúng chừng đó. */
export const EYE_HEIGHT = 1.7 * UNITS_PER_METER;
/** Kỳ lân đi lại trong vòng tròn bán kính này quanh chỗ đặt máy chụp (đơn vị game). */
export const WALK_RADIUS = 3.2 * UNITS_PER_METER;
/** Không cho Kỳ lân lại quá sát camera. */
export const MIN_RADIUS = 1.1 * UNITS_PER_METER;
/** Lưới ô: góc (x0, z0), độ cao sàn y, số cột và khoảng cách giữa hai ô (đủ xa để phòng này không thấy phòng kia). */
const GRID = { x0: -270, z0: -400, y: 400, cols: 10, spacing: 60 };
/** Biên của cả lưới (để biết một vị trí có đang ở trong trường không). */
const GRID_ROWS = Math.ceil(SCHOOL_SPOTS.length / GRID.cols);
const HALF = GRID.spacing / 2;
const BOUNDS = {
  x0: GRID.x0 - HALF,
  x1: GRID.x0 + (GRID.cols - 1) * GRID.spacing + HALF,
  z0: GRID.z0 - (GRID_ROWS - 1) * GRID.spacing - HALF,
  z1: GRID.z0 + HALF,
};
/** Độ cao sàn của mọi phòng trong trường (đơn vị game). */
export const SCHOOL_FLOOR_Y = GRID.y;

const INDEX = new Map(SCHOOL_SPOTS.map((s, i) => [s.id, i]));
const MAPS = new Map(SCHOOL_MAPS.map((m) => [m.id, m]));
const DEG = Math.PI / 180;

/** @param {string} id @returns {number} thứ tự điểm chụp (-1 nếu không có) */
export function spotIndex(id) {
  return INDEX.get(id) ?? -1;
}

/** @param {string} id */
export function spotById(id) {
  return SCHOOL_SPOTS[spotIndex(id)] ?? null;
}

/** @param {string} id */
export function mapById(id) {
  return MAPS.get(id) ?? null;
}

/**
 * Tâm ô (chỗ đặt máy chụp, trên mặt sàn) của điểm thứ `index`.
 * @param {number} index
 * @returns {{ x: number, y: number, z: number }}
 */
export function spotOrigin(index) {
  return {
    x: GRID.x0 + (index % GRID.cols) * GRID.spacing,
    y: GRID.y,
    z: GRID.z0 - Math.floor(index / GRID.cols) * GRID.spacing,
  };
}

/** @param {number} x @param {number} z @returns {boolean} vị trí nằm trong khu Trường VA (lưới ô) */
export function inSchool(x, z) {
  return x >= BOUNDS.x0 && x <= BOUNDS.x1 && z >= BOUNDS.z0 && z <= BOUNDS.z1;
}

/**
 * Điểm chụp có ô chứa (x, z).
 * @param {number} x
 * @param {number} z
 * @returns {number} thứ tự điểm, -1 nếu ngoài trường
 */
export function spotIndexAt(x, z) {
  if (!inSchool(x, z)) return -1;
  const col = Math.round((x - GRID.x0) / GRID.spacing);
  const row = Math.round((GRID.z0 - z) / GRID.spacing);
  const i = row * GRID.cols + col;
  return col >= 0 && col < GRID.cols && i >= 0 && i < SCHOOL_SPOTS.length ? i : -1;
}

/**
 * Hướng (độ, quy ước tour) → vectơ đơn vị trên mặt sàn (x, z). Yaw 0 nhìn về -z, 90° về +x.
 * @param {number} yawDeg
 * @returns {{ x: number, z: number }}
 */
export function yawToDir(yawDeg) {
  return { x: Math.sin(yawDeg * DEG), z: -Math.cos(yawDeg * DEG) };
}

/** @param {number} x @param {number} z @returns {number} yaw (độ, quy ước tour) của hướng (x, z) */
export function dirToYaw(x, z) {
  return Math.atan2(x, -z) / DEG;
}

/** Chênh lệch góc a − b (độ) trong khoảng [-180, 180). */
export function angleDiff(a, b) {
  return ((((a - b + 180) % 360) + 360) % 360) - 180;
}

/** @param {number} floor @returns {string} 'Tầng G', 'Tầng 2', 'Sân thượng'… */
export function floorName(floor) {
  return SCHOOL_FLOOR_NAMES[floor] ?? `Tầng ${floor}`;
}

/** @param {{ map: string, floor: number }} spot @returns {string} 'Khu 3 · Tầng 2' */
export function spotPlace(spot) {
  const map = mapById(spot.map);
  return `${map?.building ?? 'Trường VA'} · ${floorName(spot.floor)}`;
}

/**
 * Mũi tên của một điểm, dạng đối tượng.
 * @param {{ links: (string | number)[][] }} spot
 * @returns {{ to: string, yaw: number, pitch: number, dist: number, arriveYaw: number }[]}
 */
export function spotLinks(spot) {
  return spot.links.map(([to, yaw, pitch, dist, arriveYaw]) => ({ to, yaw, pitch, dist, arriveYaw }));
}

/**
 * Nhãn mũi tên: đi lên / xuống tầng thì ghi rõ, sang khu khác thì ghi tên khu, cùng tầng thì chỉ tên điểm tới.
 * @param {{ floor: number, map: string }} from
 * @param {{ name: string, floor: number, map: string }} to
 * @returns {{ icon: string, text: string }}
 */
export function linkLabel(from, to) {
  const fromMap = mapById(from.map);
  const toMap = mapById(to.map);
  if (to.floor > from.floor) return { icon: '⬆️', text: `Lên ${floorName(to.floor)} · ${to.name}` };
  if (to.floor < from.floor) return { icon: '⬇️', text: `Xuống ${floorName(to.floor)} · ${to.name}` };
  if (fromMap && toMap && fromMap.building !== toMap.building) return { icon: '🚶', text: `${toMap.building} · ${to.name}` };
  return { icon: '🚪', text: to.name };
}

// ── Đường dẫn ảnh của tour VR360 (qua đường dẫn cùng tên miền, xem SCHOOL_TOUR trong config.js) ──

/** @param {string} path đường dẫn trong trang tour, vd 'media/…' */
export function tourUrl(path) {
  return `${SCHOOL_TOUR.BASE_URL}${path}`;
}

/**
 * Một ô ảnh 360°.
 * @param {string} pano mã ảnh
 * @param {string} face mặt khối: f (trước), r (phải), b (sau), l (trái), u (trên), d (dưới)
 * @param {number} level 3 (mờ, 512 px) → 1 (nét, 2048 px)
 * @param {number} row
 * @param {number} col
 */
export function tileUrl(pano, face, level, row, col) {
  return tourUrl(`media/panorama_${pano}_0/${face}/${level}/${row}_${col}.webp`);
}

/** Ảnh nhỏ toàn cảnh 256×128 của điểm chụp (vài điểm không có → dùng faceUrl). @param {{ pano: string }} spot */
export function thumbUrl(spot) {
  return tourUrl(`media/panorama_${spot.pano}_t.webp`);
}

/** Mặt trước (mờ, 512 px) của ảnh 360° — ảnh thay thế khi điểm không có ảnh nhỏ. @param {{ pano: string }} spot */
export function faceUrl(spot) {
  return tileUrl(spot.pano, 'f', 3, 0, 0);
}

/**
 * Ảnh sơ đồ tầng.
 * @param {{ image: string }} map
 * @param {number} [level] 0 = nét nhất, 1 = một nửa
 */
export function mapImageUrl(map, level = SCHOOL_TOUR.MAP_LEVEL_FULL) {
  return tourUrl(`media/map_${map.image}_vi_${level}.webp`);
}
