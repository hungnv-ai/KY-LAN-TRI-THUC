import { SCHOOL_SPOTS } from '../data/school.js';
import { SCHOOL_WAYS } from '../data/schoolWays.js';
import { frameFor, halfWidthFov } from './lookAim.js';
import {
  EYE_HEIGHT,
  MIN_RADIUS,
  UNITS_PER_METER,
  angleDiff,
  clampToFloor,
  dirToYaw,
  freeRadius,
  hotspotDist,
  onFloor,
  restPoint,
  spotIndex,
  spotLinks,
  yawToDir,
} from './schoolLayout.js';

/**
 * Đường đi của Kỳ lân trong ảnh 360° của Trường VA (logic thuần, không Three.js / DOM). Kỳ lân luôn được vẽ đè lên ảnh nên
 * chỉ cần chân lệch khỏi sàn thấy trong ảnh là trông như "đi xuyên tường": mọi đường đi ở đây hoặc nằm trên sàn trống
 * (`free` trong data/school.js), hoặc theo đúng lối đã đo trên ảnh (cửa, bậc thang — data/schoolWays.js).
 *
 * Mọi toạ độ tính từ chân máy chụp, đơn vị game (x sang phải, z ra sau lưng hướng yaw 0, y cao hơn sàn).
 */

/**
 * Vòng qua camera: cách ít nhất CLEARANCE (sát quá thì Kỳ lân to đùng ngay ống kính); lối hẹp thì đi ở CLEAR_SHARE bề rộng
 * lối. Chỗ đầu / cuối đường đang sát camera thì được ra xa dần (mỗi radian vòng quanh thêm CLEAR_GROW lần bán kính).
 */
const CLEARANCE = 1.3 * UNITS_PER_METER;
const CLEAR_SHARE = 0.8;
const CLEAR_GROW = 1.2;
/**
 * Tìm đường ngắn nhất ("căng dây"): chia góc quanh camera mỗi RAY_STEP độ, nắn tối đa RELAX_SWEEPS lượt (mỗi lượt vượt
 * RELAX_OVER lần cho mau tới) tới khi chỗ đổi nhiều nhất dưới RELAX_EPS.
 */
const RAY_STEP = 2.5;
const RELAX_SWEEPS = 500;
const RELAX_OVER = 1.75;
const RELAX_EPS = 1e-6;
/**
 * Chọn vòng qua bên nào của camera: đường ngắn hơn; mỗi đơn vị đường phải lấn ra ngoài sàn trống (chỗ quá chật) tính thêm
 * OFF_FLOOR_COST lần, đi sát camera hơn NEAR_RADIUS tính thêm NEAR_COST lần.
 */
const OFF_FLOOR_COST = 8;
const NEAR_RADIUS = 0.9 * UNITS_PER_METER;
const NEAR_COST = 1.5;
/** Chia đường mỗi SAMPLE đơn vị rồi làm mượt SMOOTH_PASSES lượt (bo góc bán kính chừng 0,25 m), nắn về sàn, làm mượt ROUND_PASSES lượt. */
const SAMPLE = 0.2;
const SMOOTH_PASSES = 12;
const ROUND_PASSES = 3;
/**
 * Tốc độ dọc đường (đơn vị game/giây): vòng quanh camera không quá ORBIT_MAX độ/giây (camera kịp quay theo êm); vào cua không
 * quay người quá TURN_MAX radian/giây; trên bậc thang (dốc hơn STAIR_SLOPE) đi STAIR_SPEED; không chậm hơn SLOW_MIN. Tăng /
 * giảm tốc dọc đường SPEED_EASE đơn vị/giây².
 */
const ORBIT_MAX = 70;
const TURN_MAX = 2.8;
const STAIR_SLOPE = 0.15;
const STAIR_SPEED = 1.9;
const SLOW_MIN = 1.1;
const SPEED_EASE = 2.6;
/**
 * Leo bậc: nhấc người theo từng bậc cao chừng STEP_RISE (nhanh ở mép bậc, đều chân trên mặt bậc) thay vì trượt lên như đi dốc —
 * STEP_FEEL: 0 = như dốc, 1 = từng bậc rõ rệt.
 */
const STEP_RISE = 0.19 * UNITS_PER_METER;
const STEP_FEEL = 0.55;
/** Lối ra chưa đo: đi theo hướng mũi tên, trên sàn trống, tối đa bấy nhiêu mét. */
const WAY_FALLBACK_M = 4;
/**
 * Tới nơi: nhìn lại cửa (thấy Kỳ lân bước vào) nếu chỗ xuất hiện cách camera ít nhất LOOK_BACK_MIN; "đi tiếp" = có mũi tên lệch
 * ≤ AHEAD_SPREAD độ phía trước. Đi tiếp mà chỗ đứng gần nhất lệch quá FORWARD_REST_SPREAD độ so với phía trước (trước mặt là
 * tường / bàn ghế) → nhìn lại cửa. Nhìn lại cửa thì chỗ đứng lệch khỏi hướng cửa tối đa LOOK_BACK_SPREAD độ, cách camera ít
 * nhất LOOK_BACK_REST_MIN.
 */
const LOOK_BACK_MIN = 1.5 * UNITS_PER_METER;
const AHEAD_SPREAD = 75;
const FORWARD_REST_SPREAD = 70;
const LOOK_BACK_SPREAD = 50;
const LOOK_BACK_REST_MIN = 1.2 * UNITS_PER_METER;
/** Thân Kỳ lân nhìn thấy được: đầu cao HEAD_Y, nửa bề ngang BODY_HALF_W (đơn vị game) — ló ra tới đó là đã "vào khung hình". */
const HEAD_Y = 2.3;
const BODY_HALF_W = 0.5;
/** Góc nhìn mặc định (màn hình ngang) khi không cho biết. */
const DEFAULT_VIEW = { fov: 60, aspect: 16 / 9 };
/** Đứng lệch khỏi đoạn đầu của lối không quá bấy nhiêu thì coi như đang ở trên lối. */
const ON_WAY = 0.4 * UNITS_PER_METER;
/** Ở cách lối có bậc không quá bấy nhiêu thì tính là đang đứng trên lối đó (độ cao của bạn bè, thú cưng). */
const WAY_HALF_WIDTH = 0.9 * UNITS_PER_METER;
/** Thú cưng đi sau lưng chủ bấy nhiêu đơn vị khi qua cửa, lên thang. */
const FOLLOW_BEHIND = 1.5;
/** Cửa xa hơn bấy nhiêu mét: đi về phía đó tới đây là đã hiện nút đi tiếp. */
const EXIT_FAR_M = 3.5;

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

/** Điểm hướng `yaw` (độ), cách camera `r`, cao `y` (đơn vị game). */
function polar(yaw, r, y = 0) {
  const d = yawToDir(yaw);
  return { x: d.x * r, y, z: d.z * r };
}

// ── Lối đi đã đo qua từng mũi tên ───────────────────────────────────
/**
 * Lối ra qua mũi tên `link` của điểm `index`: từ chỗ trên sàn trống tới chỗ xa nhất còn thấy rõ (đơn vị game).
 * @param {number} index
 * @param {{ to: string, yaw: number }} link
 * @returns {{ x: number, y: number, z: number }[]} ít nhất một điểm; điểm đầu luôn trên sàn
 */
function wayOut(index, link) {
  const way = SCHOOL_WAYS[SCHOOL_SPOTS[index]?.id]?.[link.to]?.way;
  if (way) return way.map(([yaw, r, y = 0]) => polar(yaw, r * UNITS_PER_METER, y * UNITS_PER_METER));
  return [polar(link.yaw, Math.max(MIN_RADIUS, Math.min(freeRadius(index, link.yaw), WAY_FALLBACK_M * UNITS_PER_METER)))];
}

/**
 * Mép sàn ở đầu cầu thang đi xuống của mũi tên `link` (hai đầu mép, trên mặt sàn) — null nếu lối này không đi xuống bậc.
 * @param {number} index
 * @param {{ to: string }} link
 * @returns {{ x: number, y: number, z: number }[] | null}
 */
export function wayEdge(index, link) {
  const edge = SCHOOL_WAYS[SCHOOL_SPOTS[index]?.id]?.[link.to]?.edge;
  return edge ? edge.map(([yaw, r]) => polar(yaw, r * UNITS_PER_METER)) : null;
}

const stairWays = new Map();
/** Các lối có bậc (cao / thấp hơn sàn) của điểm `index`. */
function stairWaysOf(index) {
  let ways = stairWays.get(index);
  if (!ways) {
    ways = spotLinks(SCHOOL_SPOTS[index]).map((l) => wayOut(index, l)).filter((w) => w.some((p) => p.y !== 0));
    stairWays.set(index, ways);
  }
  return ways;
}

/** Chỗ gần nhất trên các lối có bậc: `dist` đơn vị, ở đó cao `y`. */
const NEAREST = { dist: Infinity, y: 0 };
function nearestStair(index, x, z) {
  NEAREST.dist = Infinity;
  NEAREST.y = 0;
  for (const way of stairWaysOf(index)) {
    for (let i = 1; i < way.length; i++) {
      const a = way[i - 1];
      const b = way[i];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / Math.max(1e-9, dx * dx + dz * dz), 0, 1);
      const dist = Math.hypot(a.x + dx * t - x, a.z + dz * t - z);
      if (dist >= NEAREST.dist) continue;
      NEAREST.dist = dist;
      NEAREST.y = lerp(a.y, b.y, t);
    }
  }
  return NEAREST;
}

/**
 * Độ cao mặt sàn (so với sàn của điểm) tại (x, z): ngoài sàn trống mà ở trên bậc thang / thềm đã đo thì theo bậc, còn lại là 0 —
 * cho bạn bè và thú cưng leo thang cùng.
 * @param {number} index
 * @param {number} x
 * @param {number} z
 * @returns {number}
 */
export function wayHeight(index, x, z) {
  if (onFloor(index, x, z)) return 0;
  const near = nearestStair(index, x, z);
  return near.dist < WAY_HALF_WIDTH ? near.y : 0;
}

/**
 * Chỗ thú cưng đi theo chủ: `spot` (cạnh chủ) nằm trên sàn trống thì giữ nguyên; vướng tường, lan can hay chủ đang qua cửa, lên
 * thang thì đi ngay sau lưng chủ — đúng lối chủ vừa đi.
 * @param {number} index
 * @param {{ x: number, z: number }} spot sửa tại chỗ (tính từ chỗ đặt máy chụp)
 * @param {{ x: number, z: number }} owner chỗ chủ đang đứng
 * @param {number} heading hướng mặt chủ (radian, như rotation.y)
 */
export function followSpot(index, spot, owner, heading) {
  if (onFloor(index, spot.x, spot.z)) return;
  const x = owner.x - Math.sin(heading) * FOLLOW_BEHIND;
  const z = owner.z - Math.cos(heading) * FOLLOW_BEHIND;
  if (onFloor(index, owner.x, owner.z) && !onFloor(index, x, z)) {
    clampToFloor(index, spot);
    return;
  }
  spot.x = x;
  spot.z = z;
}

/**
 * Lối ra của mũi tên `link` trên sàn trống: đi tới gần đó thì hiện nút đi tiếp / tự bước qua, xu không rơi ở đó. Cửa ở xa thì
 * không bắt đi tới tận nơi: từ EXIT_FAR_M (hoặc chỗ đặt mũi tên của tour, nếu xa hơn) là được.
 * @param {number} index
 * @param {{ to: string, yaw: number, pitch: number, dist: number }} link
 * @returns {{ yaw: number, r: number }}
 */
export function exitPoint(index, link) {
  const [door] = wayOut(index, link);
  const far = Math.max(EXIT_FAR_M * UNITS_PER_METER, hotspotDist(link));
  return { yaw: dirToYaw(door.x, door.z), r: Math.max(MIN_RADIUS, Math.min(Math.hypot(door.x, door.z), far)) };
}

// ── Tìm đường trên sàn trống, vòng qua camera ───────────────────────
/**
 * Đường ngắn nhất từ `a` tới `b` quanh camera theo chiều `dir` (+1: yaw tăng, -1: yaw giảm), nằm giữa vòng tròn chừa quanh
 * camera và mép sàn trống. Trên mỗi hướng chỉ có một chỗ đi qua, cách camera r; đường thẳng thì 1/r của ba hướng cách đều nhau
 * liên hệ u₋ + u₊ = 2·cos(bước)·u — nắn dần cho đúng, chỗ nào vướng thì áp sát mép (như sợi dây căng quanh vật cản).
 * @returns {{ points: { x: number, y: number, z: number }[], cost: number }}
 */
function routeAround(index, a, b, dir) {
  const ra = Math.max(1e-3, Math.hypot(a.x, a.z));
  const rb = Math.max(1e-3, Math.hypot(b.x, b.z));
  const ya = dirToYaw(a.x, a.z);
  const travel = (((dir * (dirToYaw(b.x, b.z) - ya)) % 360) + 360) % 360;
  const n = Math.max(0, Math.ceil(travel / RAY_STEP) - 1);
  const step = travel / (n + 1);
  const u = new Float64Array(n + 2);
  const uMin = new Float64Array(n + 2);
  const uMax = new Float64Array(n + 2);
  const free = new Float64Array(n + 2);
  u[0] = 1 / ra;
  u[n + 1] = 1 / rb;
  for (let j = 1; j <= n; j++) {
    free[j] = freeRadius(index, ya + dir * step * j);
    const outer = Math.max(MIN_RADIUS, free[j]);
    const inner = Math.min(
      CLEARANCE,
      Math.max(MIN_RADIUS, outer * CLEAR_SHARE),
      ra * (1 + CLEAR_GROW * step * j * DEG),
      rb * (1 + CLEAR_GROW * step * (n + 1 - j) * DEG),
    );
    uMin[j] = 1 / Math.max(outer, inner);
    uMax[j] = 1 / inner;
    u[j] = clamp(lerp(u[0], u[n + 1], j / (n + 1)), uMin[j], uMax[j]);
  }
  const k = 1 / (2 * Math.cos(step * DEG));
  for (let sweep = 0; sweep < RELAX_SWEEPS; sweep++) {
    let change = 0;
    for (let j = 1; j <= n; j++) {
      const want = clamp(u[j] + RELAX_OVER * ((u[j - 1] + u[j + 1]) * k - u[j]), uMin[j], uMax[j]);
      change = Math.max(change, Math.abs(want - u[j]));
      u[j] = want;
    }
    if (change < RELAX_EPS) break;
  }
  const points = [{ x: a.x, y: 0, z: a.z }];
  let cost = 0;
  for (let j = 1; j <= n + 1; j++) {
    const r = 1 / u[j];
    const p = j > n ? { x: b.x, y: 0, z: b.z } : polar(ya + dir * step * j, r);
    const last = points[points.length - 1];
    const len = Math.hypot(p.x - last.x, p.z - last.z);
    cost += len;
    if (j <= n) cost += len * (OFF_FLOOR_COST * Math.max(0, r - free[j]) + NEAR_COST * Math.max(0, 1 - r / NEAR_RADIUS));
    points.push(p);
  }
  return { points, cost };
}

/** Đường trên sàn trống từ `a` tới `b` (các điểm gấp khúc): thử vòng qua cả hai bên camera, lấy bên gọn hơn. */
function floorRoute(index, a, b) {
  if (Math.hypot(b.x - a.x, b.z - a.z) < 1e-3) return [{ x: a.x, y: 0, z: a.z }];
  const right = routeAround(index, a, b, 1);
  const left = routeAround(index, a, b, -1);
  return (right.cost <= left.cost ? right : left).points;
}

// ── Đường đi mượt: chia đều, bo góc, tốc độ ─────────────────────────
/** Một lượt làm mượt [1 2 1] (giữ nguyên hai đầu). */
function smoothPass(v) {
  let prev = v[0];
  for (let i = 1; i < v.length - 1; i++) {
    const cur = v[i];
    v[i] = (prev + 2 * cur + v[i + 1]) / 4;
    prev = cur;
  }
}

/**
 * Đường đi mượt qua các điểm gấp khúc.
 * @param {number} index điểm chụp (để giữ phần đi trên sàn không lấn ra ngoài sàn trống)
 * @param {{ x: number, y: number, z: number, way?: boolean }[]} points `way`: thuộc lối đã đo (cửa, bậc thang) — đoạn nối tới
 *   điểm này không bị nắn về sàn trống
 */
function smoothPath(index, points) {
  const raw = [points[0]];
  for (const p of points) {
    const last = raw[raw.length - 1];
    if (Math.hypot(p.x - last.x, p.z - last.z) >= 1e-3) raw.push(p);
  }
  const lens = [0];
  for (let i = 1; i < raw.length; i++) lens.push(lens[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z));
  const rawTotal = lens[lens.length - 1];
  const n = Math.max(1, Math.ceil(rawTotal / SAMPLE));
  const x = new Float32Array(n + 1);
  const y = new Float32Array(n + 1);
  const z = new Float32Array(n + 1);
  const onFloor = new Uint8Array(n + 1);
  for (let i = 0, k = 1; i <= n; i++) {
    const s = (rawTotal * i) / n;
    while (k < raw.length - 1 && lens[k] < s) k++;
    const a = raw[k - 1] ?? raw[0];
    const b = raw[k] ?? raw[0];
    const t = clamp((s - (lens[k - 1] ?? 0)) / Math.max(1e-6, (lens[k] ?? 0) - (lens[k - 1] ?? 0)), 0, 1);
    x[i] = lerp(a.x, b.x, t);
    y[i] = lerp(a.y, b.y, t);
    z[i] = lerp(a.z, b.z, t);
    onFloor[i] = !b.way && !a.way ? 1 : 0;
  }
  const relax = (passes) => {
    for (let i = 0; i < passes; i++) {
      smoothPass(x);
      smoothPass(z);
      smoothPass(y);
    }
  };
  relax(SMOOTH_PASSES);
  const p = { x: 0, z: 0 };
  for (let i = 1; i < n; i++) {
    if (!onFloor[i]) continue;
    p.x = x[i];
    p.z = z[i];
    clampToFloor(index, p);
    x[i] = p.x;
    z[i] = p.z;
  }
  relax(ROUND_PASSES);
  const s = new Float32Array(n + 1);
  for (let i = 1; i <= n; i++) s[i] = s[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]);
  const heading = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n, i + 1);
    const h = Math.atan2(x[b] - x[a], z[b] - z[a]);
    // Liền mạch qua ±180° để nội suy không quay ngược.
    heading[i] = i === 0 ? h : heading[i - 1] + Math.atan2(Math.sin(h - heading[i - 1]), Math.cos(h - heading[i - 1]));
  }
  let floorEnd = 0;
  let top = 0;
  for (let i = 0; i <= n; i++) {
    if (onFloor[i]) floorEnd = s[i];
    top = Math.max(top, Math.abs(y[i]));
  }
  // Lối đo dừng ở giữa bậc cuối còn thấy rõ → số bậc tính tới nửa bậc.
  const rise = top > 0 ? top / Math.max(1, Math.round((2 * top) / STEP_RISE) / 2) : 0;
  return { x, y, z, s, heading, total: s[n], floorEnd, rise, limits: null };
}

/** Độ cao trên lối dốc → độ cao khi bước từng bậc cao `rise`. */
function onSteps(y, rise) {
  if (!rise) return y;
  const k = Math.floor(y / rise);
  const f = y / rise - k;
  return rise * (k + lerp(f, f * f * (3 - 2 * f), STEP_FEEL));
}

/**
 * Tốc độ tối đa dọc đường (không quá `top`): chậm lại khi vòng sát camera, vào cua, lên xuống bậc; đổi tốc độ từ từ.
 * @param {ReturnType<typeof smoothPath>} path
 * @param {number} top đơn vị game/giây
 */
export function setPathSpeed(path, top) {
  const { x, y, z, s, heading } = path;
  const n = s.length - 1;
  const limits = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n, i + 1);
    const ds = Math.max(1e-4, s[b] - s[a]);
    let v = top;
    const r = Math.hypot(x[i], z[i]);
    // Phần đi vòng quanh camera của mỗi bước = |sin| góc giữa hướng đi và hướng ra xa camera.
    const across = r > 1e-3 ? Math.abs(x[i] * Math.cos(heading[i]) - z[i] * Math.sin(heading[i])) / r : 0;
    if (across > 1e-3) v = Math.min(v, (ORBIT_MAX * DEG * r) / across);
    const bend = Math.abs(heading[b] - heading[a]) / ds;
    if (bend > 1e-3) v = Math.min(v, TURN_MAX / bend);
    if (Math.abs(y[b] - y[a]) / ds > STAIR_SLOPE) v = Math.min(v, STAIR_SPEED);
    limits[i] = Math.max(Math.min(SLOW_MIN, top), v);
  }
  for (let i = 1; i <= n; i++) limits[i] = Math.min(limits[i], Math.sqrt(limits[i - 1] ** 2 + 2 * SPEED_EASE * (s[i] - s[i - 1])));
  for (let i = n - 1; i >= 0; i--) limits[i] = Math.min(limits[i], Math.sqrt(limits[i + 1] ** 2 + 2 * SPEED_EASE * (s[i + 1] - s[i])));
  path.limits = limits;
  return path;
}

/**
 * Vị trí sau quãng `s` trên đường (ghi vào `out`): x, y, z, hướng đi `heading` (radian, như rotation.y), tốc độ tối đa `limit`.
 * @param {ReturnType<typeof smoothPath>} path
 * @param {number} s
 * @param {{ x: number, y: number, z: number, heading: number, limit: number }} out
 */
export function pathAt(path, s, out) {
  const n = path.s.length - 1;
  let lo = 0;
  let hi = n;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (path.s[mid] <= s) lo = mid;
    else hi = mid;
  }
  const t = clamp((s - path.s[lo]) / Math.max(1e-6, path.s[hi] - path.s[lo]), 0, 1);
  out.x = lerp(path.x[lo], path.x[hi], t);
  out.y = onSteps(lerp(path.y[lo], path.y[hi], t), path.rise);
  out.z = lerp(path.z[lo], path.z[hi], t);
  out.heading = lerp(path.heading[lo], path.heading[hi], t);
  out.limit = path.limits ? lerp(path.limits[lo], path.limits[hi], t) : Infinity;
  return out;
}

// ── Rời một nơi / bước vào một nơi ──────────────────────────────────
/** `p` đã ở giữa đoạn a → b của lối (lệch sang bên không quá ON_WAY)? */
function onSegment(p, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / Math.max(1e-9, dx * dx + dz * dz);
  return t > 0 && t < 1 && Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z) <= ON_WAY;
}

/**
 * Đường Kỳ lân rời điểm `index` qua mũi tên `link`: từ chỗ đang đứng, trên sàn trống tới cửa / chân cầu thang, rồi theo đúng lối
 * đã đo tới chỗ xa nhất còn thấy rõ. `floorEnd`: quãng tới hết phần đi trên sàn (chờ ảnh ở đó, không chờ giữa cầu thang).
 * @param {number} index
 * @param {{ x: number, z: number }} from chỗ đang đứng
 * @param {{ to: string, yaw: number }} link
 */
export function departPath(index, from, link) {
  const way = wayOut(index, link);
  // Đang đứng quá chỗ đầu lối rồi (tự đi sát cửa) thì đi tiếp luôn, không lùi lại.
  const passed = way.length > 1 && onSegment(from, way[0], way[1]);
  const start = { x: from.x, y: 0, z: from.z };
  const points = passed ? [start] : floorRoute(index, start, way[0]);
  return smoothPath(index, [...points, ...way.slice(1).map((p) => ({ ...p, way: true }))]);
}

/** Cắt bỏ đoạn đầu dài `s` của đường. */
function cutStart(path, s) {
  const n = path.s.length - 1;
  let i = 0;
  while (i < n - 1 && path.s[i + 1] <= s) i++;
  if (i === 0) return path;
  const base = path.s[i];
  const cut = (v) => v.slice(i);
  const next = { ...path, x: cut(path.x), y: cut(path.y), z: cut(path.z), s: cut(path.s), heading: cut(path.heading), limits: cut(path.limits) };
  for (let k = 0; k < next.s.length; k++) next.s[k] -= base;
  next.total = path.total - base;
  next.floorEnd = Math.max(0, path.floorEnd - base);
  return next;
}

/**
 * Kỳ lân đi từ sau lưng camera ra phía trước: bỏ đoạn đầu khuất, chỉ để lại vừa đủ `lead` giây trước lúc ló vào khung hình.
 * @param {ReturnType<typeof smoothPath>} path đã có tốc độ (setPathSpeed)
 * @param {{ yaw: number, r: number }} rest chỗ sắp đứng (camera nhìn về đó)
 * @param {{ fov: number, aspect: number }} view
 * @param {number} lead giây
 */
function trimHidden(path, rest, view, lead) {
  const at = polar(rest.yaw, rest.r);
  const frame = frameFor(at.x, at.z, 0, { yaw: 0, pitch: 0, zoom: 1 });
  const fov = view.fov * frame.zoom;
  const side = halfWidthFov(fov, view.aspect);
  const low = frame.pitch - fov / 2;
  const shown = (k) => {
    const r = Math.max(1e-3, Math.hypot(path.x[k], path.z[k]));
    const off = Math.abs(angleDiff(dirToYaw(path.x[k], path.z[k]), frame.yaw));
    const head = Math.atan2(path.y[k] + HEAD_Y - EYE_HEIGHT, r) / DEG;
    return off <= side + Math.atan2(BODY_HALF_W, r) / DEG && head >= low;
  };
  let i = path.s.length - 1;
  while (i > 0 && shown(i - 1)) i--;
  let t = 0;
  while (i > 0 && t < lead) {
    t += (path.s[i] - path.s[i - 1]) / ((path.limits[i] + path.limits[i - 1]) / 2);
    i--;
  }
  return cutStart(path, path.s[i]);
}

/**
 * Bước qua mũi tên `link` từ điểm `fromIndex` sang điểm mới: Kỳ lân đi từ đâu tới đâu, camera nhìn đâu.
 *   - Vào phòng cụt / lên xuống cầu thang: camera nhìn lại cửa (cầu thang), thấy Kỳ lân bước vào, leo lên / đi xuống từng bậc.
 *   - Hành lang còn đi tiếp được, hoặc cửa sát ngay camera: camera nhìn sẵn chỗ sắp đứng phía trước, Kỳ lân từ sau lưng camera
 *     bước ra.
 * @param {number} fromIndex
 * @param {{ to: string, yaw: number, arriveYaw: number }} link
 * @param {{ arrows?: { to: string, yaw: number, pitch: number, half?: number, badge?: number }[], speed?: number,
 *   view?: { fov: number, aspect: number }, lead?: number }} [opts] `arrows`: các mũi tên của điểm tới kèm bề ngang / độ cao huy
 *   hiệu (như `avoid` của restPoint) — để Kỳ lân đứng không che, mặc định spotLinks của điểm tới; `speed`: tốc độ đi (đơn vị/giây);
 *   `view`: góc nhìn dọc (độ) và tỉ lệ khung hình; `lead`: Kỳ lân đi từ sau lưng camera ra thì ló vào khung hình sau chừng này giây
 *   (vừa lúc cảnh mới hiện rõ)
 * @returns {{ toIndex: number, climb: number, lookBack: boolean, rest: { yaw: number, r: number },
 *   path: ReturnType<typeof smoothPath> }} `climb`: +1 lên, -1 xuống tầng
 */
export function arrivalPlan(fromIndex, link, { arrows, speed = 2.6, view = DEFAULT_VIEW, lead = 0.5 } = {}) {
  const from = SCHOOL_SPOTS[fromIndex];
  const toIndex = spotIndex(link.to);
  const to = SCHOOL_SPOTS[toIndex];
  const climb = Math.sign(to.floor - from.floor);
  const avoid = arrows ?? spotLinks(to);
  const back = avoid.find((l) => l.to === from.id);
  // Không có mũi tên quay lại: đi vào từ sau lưng hướng nhìn của tour.
  const way = back
    ? wayOut(toIndex, back)
    : [polar(link.arriveYaw + 180, Math.max(MIN_RADIUS, Math.min(LOOK_BACK_MIN, freeRadius(toIndex, link.arriveYaw + 180))))];
  const seen = way[way.length - 1];
  const doorYaw = dirToYaw(seen.x, seen.z);
  const ahead = doorYaw + 180;
  const goesOn = to.links.some(([id, yaw]) => id !== from.id && Math.abs(angleDiff(yaw, ahead)) <= AHEAD_SPREAD);
  const forwardRest = () => restPoint(toIndex, ahead, { avoid, entry: seen });
  let rest = null;
  let lookBack = Boolean(back) && Math.hypot(seen.x, seen.z) >= LOOK_BACK_MIN;
  if (lookBack && climb === 0 && goesOn) {
    lookBack = Math.abs(angleDiff(forwardRest().yaw, ahead)) > FORWARD_REST_SPREAD;
  }
  if (lookBack) {
    rest = restPoint(toIndex, doorYaw, { avoid, spread: LOOK_BACK_SPREAD, entry: seen });
    // Phía cửa không có chỗ đứng thoáng (chiếu nghỉ hẹp, cửa sát camera): nhìn về phía khác, Kỳ lân từ cửa đi vòng tới.
    lookBack = Math.abs(angleDiff(rest.yaw, doorYaw)) <= LOOK_BACK_SPREAD && rest.r >= LOOK_BACK_REST_MIN;
  }
  if (!lookBack) rest = forwardRest();
  const inside = floorRoute(toIndex, way[0], polar(rest.yaw, rest.r));
  const path = setPathSpeed(smoothPath(toIndex, [...way.slice(1).reverse().map((p) => ({ ...p, way: true })), ...inside]), speed);
  return { toIndex, climb, lookBack, rest, path: lookBack ? path : trimHidden(path, rest, view, lead) };
}
