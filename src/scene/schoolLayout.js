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
/** Không cho Kỳ lân lại quá sát camera (đơn vị game) — ngay dưới chân máy chụp. */
export const MIN_RADIUS = 0.6 * UNITS_PER_METER;
/**
 * Cầu thang khi chuyển tầng: Kỳ lân đi thêm STAIR_RUN theo phương ngang thì cao / thấp hơn sàn STAIR_RISE (đơn vị game)
 * — dốc chừng 30° như bậc thang thật.
 */
export const STAIR_RISE = 1 * UNITS_PER_METER;
export const STAIR_RUN = 1.7 * UNITS_PER_METER;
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

/**
 * Sàn trống trong ảnh (trường `free` của mỗi điểm): 72 hướng cách nhau 5° (bắt đầu từ yaw 0), mỗi hướng một ký tự
 * = bán kính sàn trống tính bằng bội của 0,125 m (đã chừa bề ngang Kỳ lân). Kỳ lân chỉ đứng / đi trong vùng này nên
 * không bao giờ "đứng trên bàn".
 */
const FREE_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
const FREE_STEP_M = 0.125;
const FREE_RAY_DEG = 5;
/** Điểm chưa có dữ liệu sàn trống → coi như trống trong bán kính này (m). */
const FREE_FALLBACK_M = 2.5;
/**
 * Chỗ đứng quen thuộc: cách camera chừng REST_M (thấy rõ cả người), ít nhất REST_MIN_M; tìm lệch tối đa REST_SPREAD độ.
 * Không đứng che mũi tên: huy hiệu mũi tên nào cùng tầm cao với Kỳ lân trên màn hình (từ chân tới bảng tên, lố
 * REST_AVOID_PITCH độ) thì mép huy hiệu cách mép Kỳ lân ít nhất REST_AVOID_DEG độ; tìm gần (trong REST_AVOID_SPREAD độ)
 * trước, phòng chật không tránh hẳn được thì đứng chỗ cách mũi tên xa nhất (đã phải tìm xa mà vẫn che thì tìm ra cả vòng,
 * tới HALF_TURN_DEG mỗi bên).
 */
const REST_M = 2.2;
const REST_MIN_M = 1.7;
const REST_SPREAD = 110;
const REST_AVOID_DEG = 3;
const REST_AVOID_PITCH = 5;
const REST_AVOID_SPREAD = 50;
const HALF_TURN_DEG = 180;
/**
 * Kỳ lân kể cả bảng tên trên đầu cao tới chừng này (đơn vị game; giữa bảng tên — NAME_TAG_Y trong nameTag.js), rộng chừng
 * MASCOT_HALF_W mỗi bên (kể cả tay và bảng tên).
 */
const MASCOT_TOP = 2.95;
const MASCOT_HALF_W = 0.8;
/** Huy hiệu chưa biết bề ngang (mũi tên không kèm `half`, xem restPoint): coi như rộng chừng này mỗi bên (độ). */
const BADGE_HALF_DEG = 12;
/** Huy hiệu mũi tên: mũi tên của tour đặt cao / thấp quá thì kéo về khoảng này (độ) cho dễ thấy. */
const BADGE_PITCH_MIN = -50;
const BADGE_PITCH_MAX = 8;
/**
 * Hai mũi tên của tour đặt quá sát nhau → huy hiệu trên nhấc lên; hai huy hiệu luôn hở nhau ít nhất chừng này (px), kể cả
 * lúc một trong hai đang chọn (to ra) — xem stackBadges.
 */
const BADGE_STACK_GAP = 4;
/** Sai số làm tròn khi so khoảng cách hai huy hiệu (px) — không có thì có lúc 41,999… < 42 làm xếp mãi không xong. */
const BADGE_STACK_EPS = 0.5;
/** Đi tới cửa: ít nhất / nhiều nhất bấy nhiêu mét; hướng mũi tên bị chắn thì tìm lối trống lệch tối đa EXIT_SPREAD độ. */
const EXIT_MIN_M = 1.4;
const EXIT_MAX_M = 7;
const EXIT_SPREAD = 80;
/** Mũi tên đặt cao hơn mức này (độ, gần đường chân trời) thì khoảng cách của tour không đáng tin. */
const FLOOR_HOTSPOT_PITCH = -1;
/** Tới nơi: nhìn lại cửa vừa bước qua nếu lối từ cửa vào đủ dài (m); "đi tiếp" = có mũi tên lệch ≤ AHEAD_SPREAD độ phía trước. */
const LOOK_BACK_MIN_M = 1.8;
const AHEAD_SPREAD = 75;
/**
 * Đi tiếp mà chỗ đứng gần nhất lệch quá bấy nhiêu độ so với phía trước (trước mặt là tường / bàn ghế) → nhìn lại cửa;
 * không nhìn lại được (cửa quá sát) → xoay sẵn ảnh cho camera nhìn thẳng chỗ đứng.
 */
const FORWARD_REST_SPREAD = 70;
/**
 * Bước vào từ cửa: xuất hiện ngay sau chỗ hết sàn trống chừng ENTRY_BEYOND_M (cầu thang: trọn một đoạn STAIR_RUN),
 * xa nhất ENTRY_MAX_M, đi ít nhất ENTRY_WALK_M.
 */
const ENTRY_BEYOND_M = 0.7;
const ENTRY_MAX_M = 6;
const ENTRY_WALK_M = 1.2;
/** Tới nơi rồi nhìn lại cửa: chỗ đứng lệch khỏi đường từ cửa vào tối đa bấy nhiêu độ (để không che mũi tên ở cửa). */
const LOOK_BACK_SPREAD = 50;
/**
 * Đi tiếp (hành lang): Kỳ lân bắt đầu ngay sau lưng camera (ngoài khung hình — lúc đổi ảnh không "hiện ra" đột ngột) rồi
 * bước ra phía trước, hiện dần từ mép dưới khung hình như vừa cùng bước qua cửa.
 */
const ENTRY_BEHIND_M = 0.4;
/**
 * Chỗ rơi xu / hộp quà: cách camera PICKUP_MIN_M…PICKUP_MAX_M — không gần camera hơn chỗ Kỳ lân thường đứng (gần quá
 * thì xu nằm sát mép dưới màn hình, to và bị cắt; xa quá thì bé xíu), lùi vào trong mép sàn trống PICKUP_EDGE_M (Kỳ lân
 * với tới được), cách vật khác ít nhất PICKUP_GAP_M; thử tối đa PICKUP_TRIES chỗ ngẫu nhiên. Nơi chật (sàn trống chỉ là
 * lối đi ra cửa) thì ít xu hoặc không có.
 */
const PICKUP_MIN_M = 1.6;
const PICKUP_MAX_M = 4.5;
const PICKUP_EDGE_M = 0.3;
const PICKUP_GAP_M = 0.8;
const PICKUP_TRIES = 40;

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

// ── Sàn trống, chỗ đứng, đường đi qua cửa ───────────────────────────
const freeCache = new Map();

/**
 * Bán kính sàn trống của điểm thứ `index` theo 72 hướng (đơn vị game).
 * @param {number} index
 * @returns {Float32Array}
 */
export function freeRadii(index) {
  let radii = freeCache.get(index);
  if (radii) return radii;
  const code = SCHOOL_SPOTS[index]?.free ?? '';
  radii = new Float32Array(360 / FREE_RAY_DEG);
  for (let k = 0; k < radii.length; k++) {
    const v = code ? FREE_ALPHABET.indexOf(code[k]) : -1;
    radii[k] = (v >= 0 ? v * FREE_STEP_M : FREE_FALLBACK_M) * UNITS_PER_METER;
  }
  freeCache.set(index, radii);
  return radii;
}

/**
 * Sàn trống theo hướng `yawDeg` (nội suy giữa hai hướng đo gần nhất).
 * @param {number} index
 * @param {number} yawDeg
 * @returns {number} bán kính (đơn vị game)
 */
export function freeRadius(index, yawDeg) {
  const radii = freeRadii(index);
  const n = radii.length;
  const f = (((yawDeg / FREE_RAY_DEG) % n) + n) % n;
  const k = Math.floor(f);
  const t = f - k;
  return radii[k] * (1 - t) + radii[(k + 1) % n] * t;
}

/**
 * Hệ số co / giãn để vị trí (dx, dz) — tính từ chỗ đặt máy chụp — nằm trên sàn trống và không sát camera.
 * @param {number} index
 * @param {number} dx
 * @param {number} dz
 * @returns {number} 1 = đã hợp lệ; khác 1 = nhân (dx, dz) với số này (0 = đang đứng đúng tâm)
 */
export function freeScale(index, dx, dz) {
  const r = Math.hypot(dx, dz);
  if (r < 1e-4) return 0;
  if (r < MIN_RADIUS) return MIN_RADIUS / r;
  const limit = Math.max(MIN_RADIUS, freeRadius(index, dirToYaw(dx, dz)));
  return r > limit ? limit / r : 1;
}

/**
 * Độ cao (pitch, độ) đặt huy hiệu của mũi tên `link`: đúng chỗ mũi tên của tour, cao / thấp quá thì kéo vào khoảng dễ thấy.
 * @param {{ pitch: number }} link
 * @returns {number}
 */
export function badgePitch(link) {
  return Math.min(BADGE_PITCH_MAX, Math.max(BADGE_PITCH_MIN, link.pitch));
}

/** Thứ tự xếp huy hiệu (dùng lại mỗi khung hình — stackBadges chạy theo từng khung hình). */
const stackOrder = [];

/**
 * Xếp huy hiệu mũi tên không đè nhau trên màn hình: lần lượt từ huy hiệu thấp nhất (theo `rank`) lên, huy hiệu nào chồng
 * lên huy hiệu đã xếp (hai mũi tên của tour đặt quá sát nhau) thì nhấc lên vừa đủ, cách BADGE_STACK_GAP px. Chừa sẵn chỗ
 * cho huy hiệu đang chọn to ra (`grow`): đứng sát cạnh nhau tới mức to ra là chạm thì cũng xếp chồng.
 * @param {{ y: number, w: number, h: number, rank: number }[]} badges chỗ trên màn hình (`y`, px, hướng lên — chưa nhấc), cỡ
 *   (px) và thứ tự xếp: `rank` nhỏ xếp trước (độ cao mũi tên — quay camera không làm hai huy hiệu đổi chỗ cho nhau)
 * @param {(a: number, b: number) => number} across khoảng cách ngang (px) giữa huy hiệu thứ `a` và thứ `b`
 * @param {number} [grow] huy hiệu đang chọn to ra mỗi bên bấy nhiêu lần cỡ của nó
 * @param {number[]} [out] mảng nhận kết quả (dùng lại mỗi khung hình, khỏi tạo mảng mới)
 * @returns {number[]} số px nhấc lên của từng huy hiệu (cùng thứ tự `badges`; 0: giữ nguyên chỗ)
 */
export function stackBadges(badges, across, grow = 0, out = []) {
  const n = badges.length;
  out.length = n;
  stackOrder.length = n;
  // Sắp chèn theo rank (vài huy hiệu): rank bằng nhau giữ thứ tự cũ.
  for (let i = 0; i < n; i++) {
    let k = i;
    for (; k > 0 && badges[stackOrder[k - 1]].rank > badges[i].rank; k--) stackOrder[k] = stackOrder[k - 1];
    stackOrder[k] = i;
  }
  for (let o = 0; o < n; o++) {
    const i = stackOrder[o];
    const b = badges[i];
    let y = b.y;
    // Mỗi huy hiệu đã xếp đẩy huy hiệu này lên nhiều nhất một lần → tối đa o + 1 lượt (chắc chắn dừng).
    for (let pass = 0, moved = true; moved && pass <= o; pass++) {
      moved = false;
      for (let q = 0; q < o; q++) {
        const j = stackOrder[q];
        const a = badges[j];
        // Chỉ một huy hiệu được chọn mỗi lúc: chừa chỗ cho cái to hơn to ra.
        if (across(i, j) >= (a.w + b.w) / 2 + grow * Math.max(a.w, b.w) + BADGE_STACK_GAP) continue;
        const ay = a.y + out[j];
        const need = (a.h + b.h) / 2 + grow * Math.max(a.h, b.h) + BADGE_STACK_GAP;
        if (y <= ay - need || y >= ay + need - BADGE_STACK_EPS) continue;
        y = ay + need;
        moved = true;
      }
    }
    out[i] = y - b.y;
  }
  return out;
}

/**
 * Kỳ lân đứng ở hướng `yaw`, cách camera `r`: mép Kỳ lân cách mép huy hiệu mũi tên gần nhất bao nhiêu độ (âm: chồng lên
 * nhau) — chỉ xét huy hiệu cùng tầm cao với Kỳ lân trên màn hình (cao hơn bảng tên / thấp hơn chân thì không che); đủ
 * REST_AVOID_DEG là thôi.
 */
function arrowGap(yaw, r, arrows) {
  const feet = -Math.atan2(EYE_HEIGHT, r) / DEG - REST_AVOID_PITCH;
  const head = -Math.atan2(EYE_HEIGHT - MASCOT_TOP, r) / DEG + REST_AVOID_PITCH;
  const body = Math.atan2(MASCOT_HALF_W, r) / DEG;
  let gap = REST_AVOID_DEG;
  for (const arrow of arrows) {
    const pitch = arrow.badge ?? badgePitch(arrow);
    if (pitch <= feet || pitch >= head) continue;
    // Huy hiệu ở trên / dưới tầm mắt: cùng bề ngang trên màn hình nhưng trải trên nhiều độ hướng (yaw) hơn.
    const half = (arrow.half ?? BADGE_HALF_DEG) / Math.cos(pitch * DEG);
    gap = Math.min(gap, Math.abs(angleDiff(yaw, arrow.yaw)) - half - body);
  }
  return gap;
}

/**
 * Chỗ đứng gần hướng `yawDeg` nhất mà dưới chân là sàn trống, cách camera vừa đủ để thấy rõ cả người, không che mũi tên
 * (`avoid`) — phòng chật không tránh hẳn được thì đứng chỗ cách mũi tên xa nhất. Không hướng nào đủ rộng (phòng quá chật)
 * → đứng ở hướng có sàn trống xa nhất.
 * @param {number} index
 * @param {number} yawDeg
 * @param {{ avoid?: { yaw: number, pitch: number, half?: number, badge?: number }[], spread?: number }} [opts] `avoid`:
 *   các mũi tên của điểm này (như spotLinks; `half`: nửa bề ngang huy hiệu trên màn hình, độ; `badge`: độ cao huy hiệu
 *   sau khi xếp chồng, độ — mặc định badgePitch); `spread`: lệch tối đa (độ) — đã phải
 *   tìm xa (quá REST_AVOID_SPREAD) mà chỗ tốt nhất vẫn che mũi tên thì tìm tiếp ra cả vòng
 * @returns {{ yaw: number, r: number }} r: đơn vị game
 */
export function restPoint(index, yawDeg, { avoid = [], spread = REST_SPREAD } = {}) {
  const want = REST_M * UNITS_PER_METER;
  const min = REST_MIN_M * UNITS_PER_METER;
  // Tìm gần trước; gần đó không có chỗ nào đủ rộng mới tìm xa hơn (tới `spread`). Đã tìm xa (camera quay / ảnh xoay sẵn
  // về chỗ đứng) mà chỗ tốt nhất vẫn che mũi tên → tìm tiếp ra cả vòng, tới khi gặp chỗ không che.
  for (const limit of spread > REST_AVOID_SPREAD ? [REST_AVOID_SPREAD, spread] : [spread]) {
    const far = limit > REST_AVOID_SPREAD;
    let best = null;
    for (let d = 0; d <= HALF_TURN_DEG; d += FREE_RAY_DEG) {
      if (best?.gap >= REST_AVOID_DEG || (d > limit && !(far && best?.gap < 0))) break;
      for (const yaw of d ? [yawDeg + d, yawDeg - d] : [yawDeg]) {
        const free = freeRadius(index, yaw);
        if (free < min) continue;
        const r = Math.min(want, free);
        const gap = arrowGap(yaw, r, avoid);
        if (!best || gap > best.gap) best = { yaw, r, gap };
      }
    }
    if (best) return { yaw: best.yaw, r: best.r };
  }
  const radii = freeRadii(index);
  let best = 0;
  for (let k = 1; k < radii.length; k++) if (radii[k] > radii[best]) best = k;
  return { yaw: best * FREE_RAY_DEG, r: Math.max(MIN_RADIUS, Math.min(want, radii[best])) };
}

/** Khoảng cách (m) tới chỗ đặt mũi tên trên sàn; mũi tên treo cao (trên cửa) → không biết (Infinity). */
function hotspotFloorDist(link) {
  return link.pitch < FLOOR_HOTSPOT_PITCH ? link.dist : Infinity;
}

/**
 * Kỳ lân đi tới đâu trước khi bước qua mũi tên `link` (tới cửa, chân cầu thang…): theo hướng mũi tên, trên sàn trống.
 * Hướng mũi tên bị bàn ghế chắn ngay trước camera → đi theo lối trống tiến về phía đó được nhiều nhất.
 * @param {number} index điểm đang đứng
 * @param {{ yaw: number, pitch: number, dist: number }} link
 * @returns {{ yaw: number, r: number }} r: đơn vị game
 */
export function exitPoint(index, link) {
  const upm = UNITS_PER_METER;
  const free = freeRadius(index, link.yaw) / upm;
  if (free >= EXIT_MIN_M) {
    const want = Math.max(EXIT_MIN_M, Math.min(hotspotFloorDist(link), EXIT_MAX_M));
    return { yaw: link.yaw, r: Math.min(free, want) * upm };
  }
  let best = null;
  for (let d = -EXIT_SPREAD; d <= EXIT_SPREAD; d += FREE_RAY_DEG) {
    const r = Math.min(freeRadius(index, link.yaw + d) / upm, EXIT_MAX_M);
    if (r < EXIT_MIN_M) continue;
    const gain = r * Math.cos(d * DEG);
    if (!best || gain > best.gain) best = { yaw: link.yaw + d, r, gain };
  }
  if (best) return { yaw: best.yaw, r: best.r * upm };
  return { yaw: link.yaw, r: Math.max(MIN_RADIUS, free * upm) };
}

/**
 * Chỗ rơi ngẫu nhiên cho xu / hộp quà trong ảnh 360° của điểm `index`: trên sàn trống (Kỳ lân với tới được), không sát
 * chân máy chụp, cách các vật `avoid` ít nhất PICKUP_GAP_M, rải đều theo diện tích sàn; không nằm ở lối ra (`exits`:
 * lệch ≤ `exitAngle` độ so với hướng lối ra mà xa hơn `min(lối ra, sàn trống) − exitMargin`) — đi nhặt không bước nhầm
 * qua cửa.
 * @param {number} index
 * @param {{ exits?: { yaw: number, r: number }[], avoid?: { x: number, z: number }[], exitAngle?: number,
 *   exitMargin?: number, random?: () => number }} [opts] `exitMargin`, `avoid`: đơn vị game, tính từ chỗ đặt máy chụp
 * @returns {{ x: number, z: number } | null} tính từ chỗ đặt máy chụp (đơn vị game); null nếu không tìm được chỗ
 */
export function pickupPoint(index, { exits = [], avoid = [], exitAngle = 0, exitMargin = 0, random = Math.random } = {}) {
  const upm = UNITS_PER_METER;
  const min = PICKUP_MIN_M * upm;
  const gap = PICKUP_GAP_M * upm;
  for (let i = 0; i < PICKUP_TRIES; i++) {
    const yaw = random() * 360;
    const free = freeRadius(index, yaw);
    const top = Math.min(PICKUP_MAX_M * upm, free - PICKUP_EDGE_M * upm);
    if (top < min) continue;
    const r = Math.sqrt(min * min + random() * (top * top - min * min));
    if (exits.some((e) => Math.abs(angleDiff(yaw, e.yaw)) <= exitAngle && r >= Math.min(e.r, free) - exitMargin)) continue;
    const d = yawToDir(yaw);
    const x = d.x * r;
    const z = d.z * r;
    if (avoid.some((a) => Math.hypot(a.x - x, a.z - z) < gap)) continue;
    return { x, z };
  }
  return null;
}

/**
 * Bước qua mũi tên `link` từ điểm `fromIndex` sang điểm mới: ảnh mới xoay bao nhiêu cho khớp hướng đi, camera nhìn đâu,
 * Kỳ lân bước vào từ đâu tới đâu.
 *   - Vào phòng cụt / lên xuống cầu thang (lối từ cửa vào là sàn trống): camera trong phòng nhìn lại cửa, Kỳ lân từ cửa
 *     (hoặc từ cầu thang, thấp / cao hơn sàn) đi vào — thấy rõ "đi qua cửa rồi mới vào phòng".
 *   - Hành lang còn đi tiếp được: camera nhìn tiếp theo hướng đi, Kỳ lân từ sau lưng camera bước ra phía trước (phòng
 *     chật, trước mặt không có chỗ đứng: camera nhìn thẳng chỗ đứng luôn).
 * @param {number} fromIndex
 * @param {{ to: string, yaw: number, arriveYaw: number }} link
 * @param {{ to: string, yaw: number, pitch: number, half?: number, badge?: number }[]} [arrows] các mũi tên của điểm tới
 *   kèm bề ngang / độ cao huy hiệu (như `avoid` của restPoint) — để Kỳ lân đứng không che; mặc định: spotLinks của điểm tới
 * @returns {{ toIndex: number, climb: number, lookBack: boolean, align: number, view: number,
 *   entry: { yaw: number, r: number, y: number }, rest: { yaw: number, r: number } }}
 *   `align`: góc xoay ảnh mới (độ) — hướng `yaw` của ảnh mới hiện ở hướng `yaw - align` của ảnh cũ; `climb`: +1 lên, -1 xuống tầng;
 *   `entry.r` âm: bắt đầu sau lưng camera (đi tiếp).
 */
export function arrivalPlan(fromIndex, link, arrows) {
  const upm = UNITS_PER_METER;
  const from = SCHOOL_SPOTS[fromIndex];
  const toIndex = spotIndex(link.to);
  const to = SCHOOL_SPOTS[toIndex];
  const climb = Math.sign(to.floor - from.floor);
  const avoid = arrows ?? spotLinks(to);
  const back = avoid.find((l) => l.to === from.id);
  /**
   * Đi tiếp về phía trước: Kỳ lân từ sau lưng camera bước ra tới chỗ đứng (r âm: sau lưng hướng camera đang nhìn).
   * Phòng chật, chỗ đứng lệch xa phía trước (trước mặt là tường): xoay sẵn ảnh mới cho camera nhìn thẳng chỗ đứng (như
   * cảnh quay ngược) thay vì quay ngoắt camera sau khi qua cửa.
   */
  const forward = (align, ahead) => {
    const rest = restPoint(toIndex, ahead, { avoid });
    const turn = angleDiff(rest.yaw, ahead);
    const shift = Math.abs(turn) > FORWARD_REST_SPREAD ? turn : 0;
    const entry = { yaw: ahead + shift, r: -ENTRY_BEHIND_M * upm, y: 0 };
    return { toIndex, climb, lookBack: false, align: align + shift, view: rest.yaw, entry, rest };
  };
  if (!back) return forward(link.arriveYaw - link.yaw, link.arriveYaw);
  const ahead = back.yaw + 180;
  const doorFree = freeRadius(toIndex, back.yaw);
  if (doorFree < LOOK_BACK_MIN_M * upm) return forward(ahead - link.yaw, ahead);
  const goesOn = to.links.some(([id, yaw]) => id !== from.id && Math.abs(angleDiff(yaw, ahead)) <= AHEAD_SPREAD);
  if (climb === 0 && goesOn) {
    // Hành lang còn đi tiếp: nhìn tiếp về phía trước — trừ khi phía trước không có chỗ đứng (thì nhìn lại cửa).
    const plan = forward(ahead - link.yaw, ahead);
    if (Math.abs(angleDiff(plan.rest.yaw, ahead)) <= FORWARD_REST_SPREAD) return plan;
  }
  // Vào phòng / lên xuống cầu thang: camera nhìn lại cửa, Kỳ lân từ cửa (hoặc từ trên / dưới cầu thang) đi vào.
  const found = restPoint(toIndex, back.yaw, { avoid, spread: LOOK_BACK_SPREAD });
  const rest = Math.abs(angleDiff(found.yaw, back.yaw)) <= LOOK_BACK_SPREAD ? found : { yaw: back.yaw, r: Math.min(REST_M * upm, doorFree) };
  const door = climb ? Infinity : hotspotFloorDist(back) * upm;
  const far = Math.min(door, doorFree + (climb ? STAIR_RUN : ENTRY_BEYOND_M * upm), ENTRY_MAX_M * upm);
  const entry = { yaw: back.yaw, r: Math.max(far, rest.r + ENTRY_WALK_M * upm), y: -climb * STAIR_RISE };
  return { toIndex, climb, lookBack: true, align: back.yaw - link.yaw, view: back.yaw, entry, rest };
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
 * @returns {{ icon: string, kicker: string | null, name: string, text: string }} `kicker`: phần ghi lên / xuống tầng hay
 *   tên khu (huy hiệu vẽ thành dòng nhỏ phía trên `name`), null nếu cùng tầng cùng khu; `text`: cả nhãn trên một dòng
 */
export function linkLabel(from, to) {
  const fromMap = mapById(from.map);
  const toMap = mapById(to.map);
  let icon = '🚪';
  let kicker = null;
  if (to.floor > from.floor) {
    icon = '⬆️';
    kicker = `Lên ${floorName(to.floor)}`;
  } else if (to.floor < from.floor) {
    icon = '⬇️';
    kicker = `Xuống ${floorName(to.floor)}`;
  } else if (fromMap && toMap && fromMap.building !== toMap.building) {
    icon = '🚶';
    kicker = toMap.building;
  }
  return { icon, kicker, name: to.name, text: kicker ? `${kicker} · ${to.name}` : to.name };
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
