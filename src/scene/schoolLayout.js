import { SCHOOL_BOUNDS, SCHOOL_BUILDINGS, SCHOOL_ROOMS } from '../data/school.js';

/**
 * Vị trí & kích thước khu Trường VA trong thế giới 3D — nguồn sự thật chung (giống islandLayout.js cho đảo).
 * Khu trường nằm giữa biển, phía Nam đảo Kỳ Lân (đủ xa để sương mù che đảo), cổng trường quay về phía đảo.
 */

/** Tâm khu trường trong thế giới (m). Đảo ở gốc toạ độ; biển rộng bán kính 520 m. */
export const SCHOOL_ORIGIN = { x: 0, z: -330 };
/** Chiều cao mỗi tầng nhà (m). */
export const FLOOR_HEIGHT = 4.2;
/** Mặt sàn tầng G cao hơn mặt biển một chút. */
export const SCHOOL_GROUND_Y = 0.05;
/** Chiều cao tường "cắt ngang" (thấp để camera nhìn được vào phòng, như mô hình nhà búp bê). */
export const WALL_HEIGHT = 1.35;
export const WALL_THICKNESS = 0.22;
export const DOOR_WIDTH = 1.7;

const [BX0, BZ0, BX1, BZ1] = SCHOOL_BOUNDS;

/** Đổi toạ độ trong trường → thế giới. */
export function toWorld(x, z) {
  return { x: x + SCHOOL_ORIGIN.x, z: z + SCHOOL_ORIGIN.z };
}

/** Đổi toạ độ thế giới → trong trường. */
export function toLocal(x, z) {
  return { x: x - SCHOOL_ORIGIN.x, z: z - SCHOOL_ORIGIN.z };
}

/** Điểm thế giới (x, z) có nằm trong khu trường (kể cả sân trước cổng) không. */
export function inSchool(x, z, margin = 0) {
  const p = toLocal(x, z);
  return p.x >= BX0 - margin && p.x <= BX1 + margin && p.z >= BZ0 - margin && p.z <= BZ1 + margin;
}

/** Tâm & bán kính bao quanh khu trường (thế giới) — cho Toàn cảnh / bản đồ nhỏ. */
export const SCHOOL_CENTER = toWorld((BX0 + BX1) / 2, (BZ0 + BZ1) / 2);
export const SCHOOL_RADIUS = Math.hypot(BX1 - BX0, BZ1 - BZ0) / 2;

/** Toà nhà chứa điểm trong trường (toạ độ trong trường), hoặc null. */
export function buildingAtLocal(x, z) {
  return SCHOOL_BUILDINGS.find((b) => x >= b.rect[0] && x <= b.rect[2] && z >= b.rect[1] && z <= b.rect[3]) ?? null;
}

/** Độ cao mặt sàn của một tầng. */
export function floorY(floor) {
  return SCHOOL_GROUND_Y + floor * FLOOR_HEIGHT;
}

/**
 * Phòng chứa điểm (toạ độ trong trường) ở đúng toà nhà / tầng; ưu tiên phòng có tường (không phải hành lang).
 * @param {number} x
 * @param {number} z
 * @param {string | null} building  toà nhà đang đứng (null = ngoài trời / tầng G không thuộc toà nào)
 * @param {number} floor
 */
export function roomAtLocal(x, z, building, floor) {
  let best = null;
  for (const r of SCHOOL_ROOMS) {
    if (r.floor !== floor || (floor > 0 && r.building !== building)) continue;
    const [x0, z0, x1, z1] = r.rect;
    if (x < x0 || x > x1 || z < z0 || z > z1) continue;
    if (!best || (best.walls === false && r.walls !== false)) best = r;
  }
  return best;
}

/**
 * Khoá "tầng" dùng cho vẽ & va chạm: 'ground' (tầng G của cả trường) hoặc `${building}-${floor}` (tầng trên).
 * @param {string | null} building
 * @param {number} floor
 * @returns {string}
 */
export function levelKey(building, floor) {
  return floor > 0 && building ? `${building}-${floor}` : 'ground';
}

/** Các phòng theo khoá tầng: Map levelKey → phòng[]. */
export const LEVEL_ROOMS = SCHOOL_ROOMS.reduce((map, room) => {
  const key = levelKey(room.building, room.floor);
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(room);
  return map;
}, new Map());

/** Toà nhà theo id. @param {string} id */
export function buildingById(id) {
  return SCHOOL_BUILDINGS.find((b) => b.id === id) ?? null;
}

/**
 * Cửa của phòng: phía ('N' | 'S' | 'E' | 'W') và toạ độ tâm cửa dọc theo tường (x với tường N/S, z với tường E/W).
 * @param {{ rect: number[] }} room
 * @param {string} spec  'S' = giữa tường Nam, 'E0.3' = tường Đông ở 30% chiều dài (tính từ Bắc / Tây)
 * @returns {{ side: string, at: number }}
 */
export function parseDoor(room, spec) {
  const side = spec[0];
  const frac = spec.length > 1 ? Number(spec.slice(1)) : 0.5;
  const [x0, z0, x1, z1] = room.rect;
  const at = side === 'N' || side === 'S' ? x0 + (x1 - x0) * frac : z0 + (z1 - z0) * frac;
  return { side, at };
}

/**
 * Điểm ngay phía trong một cửa (lùi vào phòng `inset` mét) — chỗ đứng khi vừa lên / xuống tầng.
 * @param {{ rect: number[], doors: string[] }} room
 * @param {number} [inset]
 * @returns {{ x: number, z: number }} toạ độ trong trường
 */
export function doorInside(room, inset = 1.2) {
  const [x0, z0, x1, z1] = room.rect;
  if (!room.doors.length) return { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
  const { side, at } = parseDoor(room, room.doors[0]);
  if (side === 'N') return { x: at, z: z0 + inset };
  if (side === 'S') return { x: at, z: z1 - inset };
  if (side === 'W') return { x: x0 + inset, z: at };
  return { x: x1 - inset, z: at };
}

/**
 * Các khối tường của một phòng (toạ độ trong trường, đã chừa lỗ cửa). Tường nằm phía TRONG mép phòng nên hai
 * phòng sát nhau không chồng tường lên nhau.
 * @param {{ rect: number[], walls: boolean, doors: string[], open: string[] }} room
 * @returns {number[][]} danh sách [x0, z0, x1, z1]
 */
export function roomWalls(room) {
  if (room.walls === false) return [];
  const [x0, z0, x1, z1] = room.rect;
  const t = WALL_THICKNESS;
  const out = [];
  const split = (from, to, side, make) => {
    const doors = room.doors.filter((d) => d[0] === side).map((d) => parseDoor(room, d).at).sort((a, b) => a - b);
    let cur = from;
    for (const at of doors) {
      const gapA = at - DOOR_WIDTH / 2;
      if (gapA > cur + 0.05) make(cur, Math.min(gapA, to));
      cur = Math.max(cur, at + DOOR_WIDTH / 2);
    }
    if (to > cur + 0.05) make(cur, to);
  };
  for (const side of ['N', 'S', 'E', 'W']) {
    if (room.open.includes(side)) continue;
    if (side === 'N') split(x0, x1, side, (a, b) => out.push([a, z0, b, z0 + t]));
    if (side === 'S') split(x0, x1, side, (a, b) => out.push([a, z1 - t, b, z1]));
    if (side === 'W') split(z0 + t, z1 - t, side, (a, b) => out.push([x0, a, x0 + t, b]));
    if (side === 'E') split(z0 + t, z1 - t, side, (a, b) => out.push([x1 - t, a, x1, b]));
  }
  return out;
}

/**
 * Cầu thang / thang máy cùng vị trí ở một tầng khác của toà nhà.
 * @param {{ rect: number[], building: string | null }} room  phòng cầu thang đang đứng
 * @param {number} floor  tầng muốn tới
 */
export function stairsOnFloor(room, floor) {
  return SCHOOL_ROOMS.find(
    (r) => r.kind === 'stairs' && r.building === room.building && r.floor === floor && r.rect.every((v, i) => v === room.rect[i]),
  ) ?? null;
}
