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
/**
 * Sai số làm tròn (px) khi xét chỗ thử của huy hiệu (nằm trọn trong màn hình, chạm khung nào không) — nearestFree thử đúng
 * các chỗ vừa khít sát mép khung, cộng trừ số thực lệch chút xíu là thành "chạm" mất.
 */
const DODGE_EPS = 1e-6;
/**
 * Hết chỗ trống cách khung giao diện đủ khoảng hở thường (màn hình điện thoại xoay ngang: nút chiếm gần hết) thì huy hiệu
 * được nằm sát hơn, cách chừng này (px) — dodgeGroups.
 */
const DODGE_TIGHT_GAP = 2;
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
 * Hai huy hiệu xếp chồng: giữa cách giữa bấy nhiêu px theo chiều ngang (spanX — gần hơn là chạm nhau) / chiều dọc (spanY —
 * cái trên nhấc lên tới đó). Chỉ một huy hiệu được chọn mỗi lúc: chừa chỗ cho cái to hơn to ra (`grow`).
 */
function spanX(a, b, grow) {
  return (a.w + b.w) / 2 + grow * Math.max(a.w, b.w) + BADGE_STACK_GAP;
}
function spanY(a, b, grow) {
  return (a.h + b.h) / 2 + grow * Math.max(a.h, b.h) + BADGE_STACK_GAP;
}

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
        if (across(i, j) >= spanX(a, b, grow)) continue;
        const ay = a.y + out[j];
        const need = spanY(a, b, grow);
        if (y <= ay - need || y >= ay + need - BADGE_STACK_EPS) continue;
        y = ay + need;
        moved = true;
      }
    }
    out[i] = y - b.y;
  }
  return out;
}

/** Huy hiệu gốc của cụm chứa huy hiệu `i` (stackGroups — rút ngắn đường đi dần cho lần sau). */
function groupRoot(groups, i) {
  while (groups[i] !== i) {
    groups[i] = groups[groups[i]];
    i = groups[i];
  }
  return i;
}

/**
 * Gom huy hiệu đã xếp chồng (stackBadges) thành cụm: hai huy hiệu nằm sát nhau kiểu xếp chồng (chạm nhau theo chiều ngang,
 * cái này ngay trên cái kia) thuộc cùng một cụm — phải né giao diện thì cả cụm dịch cùng nhau, giữ nguyên hình xếp chồng
 * (dodgeGroups).
 * @param {{ y: number, w: number, h: number }[]} badges như stackBadges (`y` lúc chưa nhấc)
 * @param {number[]} lifts số px nhấc lên của từng huy hiệu (kết quả stackBadges)
 * @param {(a: number, b: number) => number} across khoảng cách ngang (px) giữa huy hiệu thứ `a` và thứ `b`
 * @param {number} [grow] như stackBadges
 * @param {number[]} [out] mảng nhận kết quả (dùng lại mỗi khung hình, khỏi tạo mảng mới)
 * @returns {number[]} cụm của từng huy hiệu: chỉ số huy hiệu gốc của cụm (huy hiệu đứng riêng: chính nó)
 */
export function stackGroups(badges, lifts, across, grow = 0, out = []) {
  const n = badges.length;
  out.length = n;
  for (let i = 0; i < n; i++) out[i] = i;
  for (let i = 0; i < n; i++) {
    const a = badges[i];
    for (let j = i + 1; j < n; j++) {
      const b = badges[j];
      if (across(i, j) >= spanX(a, b, grow)) continue;
      if (Math.abs(a.y + lifts[i] - b.y - lifts[j]) > spanY(a, b, grow) + BADGE_STACK_EPS) continue;
      out[groupRoot(out, j)] = groupRoot(out, i);
    }
  }
  for (let i = 0; i < n; i++) out[i] = groupRoot(out, i);
  return out;
}

/** Kẹp `v` vào đoạn [lo, hi]; đoạn rỗng (vật to hơn chỗ trống) thì lấy giữa. */
function clampSpan(v, lo, hi) {
  return lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v));
}

/** Số px dịch ngang thử khi tìm chỗ trống, gần trước (nearestFree — dùng lại mỗi khung hình, khỏi tạo mảng mới). */
const dodgeXs = [];
/**
 * Ứng với số dịch ngang đang thử: các khoảng số px dịch dọc bị chặn, từng cặp đầu–cuối liền nhau (nearestFree — dùng lại
 * mỗi khung hình).
 */
const blockedSpans = [];

/** Huy hiệu giữa ở (x, y), nửa cỡ (kể cả lề) ew × eh có chồng lên khung nào không (chạm mép thì không tính). */
function hitsBlock(x, y, ew, eh, blocks) {
  for (const r of blocks) {
    const acrossX = x + ew > r.left + DODGE_EPS && x - ew < r.right - DODGE_EPS;
    if (acrossX && y + eh > r.top + DODGE_EPS && y - eh < r.bottom - DODGE_EPS) return true;
  }
  return false;
}

/**
 * Mũi tên ở (x, y) (px, toạ độ cửa sổ), huy hiệu nửa cỡ (kể cả lề) ew × eh: dịch huy hiệu né giao diện được bao nhiêu
 * phần — 1 khi mũi tên còn trong màn hình hay mới ra khỏi mép chưa quá ew / eh (huy hiệu ở chỗ thật còn lòi vào màn
 * hình: kéo vào trọn cho đọc được, khỏi nằm nửa dưới nút); ra xa hơn thì giảm dần, 0 khi huy hiệu ở chỗ thật đã khuất
 * hẳn — huy hiệu trôi đi theo ảnh, không ghim mãi ở mép (và không nhảy cóc).
 */
function slideIn(x, y, ew, eh, width, height) {
  const outside = Math.max(Math.max(-x, x - width) / ew, Math.max(-y, y - height) / eh);
  return Math.min(1, Math.max(0, 2 - outside));
}

/**
 * Khối huy hiệu `moving` (dịch cùng nhau: cả cụm xếp chồng, hay một huy hiệu) dịch (dx, dy) px có vướng không: huy hiệu
 * nào chồng khung giao diện (`hud`, tính cả khoảng hở `gap` px; null = bỏ qua) hay chạm huy hiệu đã đặt (`placed` — khung
 * đã nới BADGE_STACK_GAP). Xét đúng chỗ từng huy hiệu chiếm — góc trống cạnh cụm xếp bậc thang không tính.
 */
function blockedAt(moving, dx, dy, gap, hud, placed) {
  for (const m of moving) {
    const x = m.x + dx;
    const y = m.y + dy;
    if ((hud !== null && hitsBlock(x, y, m.hw + gap, m.hh + gap, hud)) || hitsBlock(x, y, m.hw, m.hh, placed)) return true;
  }
  return false;
}

/** Khoảng số px dịch giữ khối trọn trong màn hình (restSpot ghi — dùng lại mỗi khung hình). */
const shiftRange = { minX: 0, maxX: 0, minY: 0, maxY: 0 };

/**
 * Khối `moving` dịch vừa đủ để nằm trọn trong màn hình, cách mép `gap` px (trọn rồi thì giữ nguyên): ghi số px dịch vào
 * `spot`, khoảng dịch được vào shiftRange. Trả true nếu khối vừa màn hình và ở đó không vướng gì (blockedAt).
 */
function restSpot(moving, hud, placed, width, height, gap, spot) {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const m of moving) {
    left = Math.min(left, m.x - m.hw);
    top = Math.min(top, m.y - m.hh);
    right = Math.max(right, m.x + m.hw);
    bottom = Math.max(bottom, m.y + m.hh);
  }
  shiftRange.minX = gap - left;
  shiftRange.maxX = width - gap - right;
  shiftRange.minY = gap - top;
  shiftRange.maxY = height - gap - bottom;
  spot.x = clampSpan(0, shiftRange.minX, shiftRange.maxX);
  spot.y = clampSpan(0, shiftRange.minY, shiftRange.maxY);
  if (shiftRange.minX > shiftRange.maxX || shiftRange.minY > shiftRange.maxY) return false;
  return !blockedAt(moving, spot.x, spot.y, gap, hud, placed);
}

/** Thêm số px dịch thử `v` (bỏ nếu ra ngoài [lo, hi]) vào `list`, giữ thứ tự gần `v0` trước — sắp chèn, vài chục số. */
function addShift(list, v, v0, lo, hi) {
  if (v < lo - DODGE_EPS || v > hi + DODGE_EPS) return;
  const d = Math.abs(v - v0);
  let k = list.length;
  list.push(v);
  for (; k > 0 && Math.abs(list[k - 1] - v0) > d; k--) list[k] = list[k - 1];
  list[k] = v;
}

/**
 * Khung (nửa cỡ kể cả khoảng hở ew × eh) giữa ở hoành độ `x`, tung độ `y` (chưa dịch dọc) chồng theo chiều ngang lên khung
 * nào trong `rects` thì dịch dọc trong khoảng tương ứng là chạm khung đó → ghi khoảng ấy vào blockedSpans.
 */
function addBlockedSpans(x, y, ew, eh, rects) {
  for (const r of rects) {
    if (x + ew > r.left + DODGE_EPS && x - ew < r.right - DODGE_EPS) blockedSpans.push(r.top - eh - y, r.bottom + eh - y);
  }
}

/** Số px dịch dọc `ty` có rơi vào khoảng bị chặn nào (blockedSpans) không — sát mép khoảng thì không tính. */
function inBlockedSpan(ty) {
  for (let s = 0; s < blockedSpans.length; s += 2) {
    if (ty > blockedSpans[s] + DODGE_EPS && ty < blockedSpans[s + 1] - DODGE_EPS) return true;
  }
  return false;
}

/**
 * Số px dịch gần nhất đưa khối `moving` tới chỗ trống: trọn trong màn hình, huy hiệu nào cũng cách mép khung giao diện
 * (`hud`; null = được đè lên) / mép màn hình `gap` px, không chạm huy hiệu đã đặt (`placed`). Chỗ trống gần nhất có mỗi
 * toạ độ hoặc giữ nguyên, hoặc đặt một huy hiệu sát mép một khung / mép màn hình. Thử từng số dịch ngang như thế, gần
 * trước: với mỗi số, gom các khoảng dịch dọc bị chặn (khung chồng theo chiều ngang) rồi lấy số dịch dọc trống gần nhất —
 * giữ nguyên hay sát đầu / cuối một khoảng (kể cả góc chật giữa nhiều khung, cụm xếp bậc thang lách quanh góc khung);
 * dịch ngang thôi đã xa hơn chỗ tìm được thì dừng. Ghi vào `spot`; không có chỗ nào (to hơn màn hình, màn hình chật kín)
 * thì `spot` = số px kéo vào màn hình, trả false.
 */
function nearestFree(moving, hud, placed, width, height, gap, spot) {
  if (restSpot(moving, hud, placed, width, height, gap, spot)) return true;
  const { minX, maxX, minY, maxY } = shiftRange;
  if (minX > maxX || minY > maxY) return false;
  const x0 = spot.x;
  const y0 = spot.y;
  dodgeXs.length = 0;
  addShift(dodgeXs, x0, x0, minX, maxX);
  addShift(dodgeXs, minX, x0, minX, maxX);
  addShift(dodgeXs, maxX, x0, minX, maxX);
  for (const m of moving) {
    if (hud !== null) {
      for (const r of hud) {
        addShift(dodgeXs, r.left - m.hw - gap - m.x, x0, minX, maxX);
        addShift(dodgeXs, r.right + m.hw + gap - m.x, x0, minX, maxX);
      }
    }
    for (const r of placed) {
      addShift(dodgeXs, r.left - m.hw - m.x, x0, minX, maxX);
      addShift(dodgeXs, r.right + m.hw - m.x, x0, minX, maxX);
    }
  }
  let best = Infinity;
  for (const tx of dodgeXs) {
    const ax = (tx - x0) * (tx - x0);
    if (ax >= best) break;
    blockedSpans.length = 0;
    for (const m of moving) {
      if (hud !== null) addBlockedSpans(m.x + tx, m.y, m.hw + gap, m.hh + gap, hud);
      addBlockedSpans(m.x + tx, m.y, m.hw, m.hh, placed);
    }
    // Số dịch dọc thử: giữ nguyên, sát mép màn hình, sát đầu / cuối từng khoảng bị chặn.
    for (let s = -3; s < blockedSpans.length; s++) {
      const ty = s === -3 ? y0 : s === -2 ? minY : s === -1 ? maxY : blockedSpans[s];
      if (ty < minY - DODGE_EPS || ty > maxY + DODGE_EPS) continue;
      const d = ax + (ty - y0) * (ty - y0);
      if (d >= best || inBlockedSpan(ty)) continue;
      best = d;
      spot.x = tx;
      spot.y = ty;
    }
  }
  return best < Infinity;
}

/** Chỗ trống tìm được — số px dịch (findSpot / restSpot — dùng lại mỗi khung hình). */
const freeSpot = { x: 0, y: 0 };
/**
 * Từng huy hiệu (dodgeGroups — dùng lại mỗi khung hình, theo chỉ số huy hiệu `i`): giữa (px, toạ độ cửa sổ — đã nhấc,
 * chưa né) và nửa cỡ lúc to nhất.
 */
const badgeRects = [];
/** Khối đang tìm chỗ: cả cụm, hay từng huy hiệu khi cả cụm không vừa chỗ nào (dodgeGroups — dùng lại mỗi khung hình). */
const moving = [];
/**
 * Từng cụm (dodgeGroups — dùng lại mỗi khung hình, giữ ở chỉ số huy hiệu gốc của cụm): dịch được bao nhiêu phần (`k`,
 * slideIn), thứ tự đặt (`rank`), có huy hiệu trước camera không.
 */
const groupBoxes = [];
/** Cụm theo thứ tự đặt, cụm còn vướng, huy hiệu theo thứ tự rank (dodgeGroups — dùng lại mỗi khung hình). */
const groupOrder = [];
const groupPending = [];
const memberOrder = [];
/** Huy hiệu đã đặt chỗ (dodgeGroups — dùng lại mỗi khung hình): khung đã nới BADGE_STACK_GAP mỗi bên. */
const placedBlocks = [];
const placedPool = [];

/** Gom các huy hiệu (trước camera) của cụm `g` vào `moving`, thấp trước. */
function collectGroup(groups, g) {
  moving.length = 0;
  for (const i of memberOrder) if (groups[i] === g) moving.push(badgeRects[i]);
}

/**
 * Chỗ trống cho khối `moving` — cách khung giao diện `gap` px, chật quá thì sát hơn (DODGE_TIGHT_GAP); không chạm huy
 * hiệu đã đặt. Ghi số px dịch vào freeSpot; không có chỗ thì trả false.
 */
function findSpot(hud, width, height, gap) {
  if (nearestFree(moving, hud, placedBlocks, width, height, gap, freeSpot)) return true;
  return gap > DODGE_TIGHT_GAP && nearestFree(moving, hud, placedBlocks, width, height, DODGE_TIGHT_GAP, freeSpot);
}

/**
 * Khối `moving` dịch (dx, dy) px (toạ độ cửa sổ, y xuống dưới): ghi vào `out` (y hướng lên như `y` huy hiệu); `place` thì
 * chỗ mới thành chỗ cấm cho cái đặt sau — hở nhau BADGE_STACK_GAP px như khi xếp chồng.
 */
function shiftMoving(dx, dy, out, place) {
  for (const m of moving) {
    out.x[m.i] = dx;
    out.y[m.i] = -dy;
    if (!place) continue;
    const r = (placedPool[placedBlocks.length] ??= { left: 0, top: 0, right: 0, bottom: 0 });
    r.left = m.x + dx - m.hw - BADGE_STACK_GAP;
    r.top = m.y + dy - m.hh - BADGE_STACK_GAP;
    r.right = m.x + dx + m.hw + BADGE_STACK_GAP;
    r.bottom = m.y + dy + m.hh + BADGE_STACK_GAP;
    placedBlocks.push(r);
  }
}

/**
 * Né khung giao diện theo cụm (stackGroups): mỗi cụm huy hiệu xếp chồng dịch như một khối tới chỗ trống gần nhất
 * (nearestFree) — giữ nguyên hình xếp chồng, huy hiệu trên không bị nhấc vào khung giao diện. Xét đúng chỗ từng huy hiệu
 * chiếm (góc trống cạnh cụm xếp bậc thang vẫn là chỗ trống). Đặt lần lượt theo `rank` (huy hiệu thấp trước): cụm không
 * vướng gì giữ chỗ (chỉ kéo vào màn hình); cụm vướng khung giao diện / huy hiệu đã đặt thì tìm chỗ sau cùng, tránh cả
 * những gì đã đặt (hở nhau BADGE_STACK_GAP px) — né xong không đè nhau. Chật quá thì được nằm sát khung giao diện hơn
 * (DODGE_TIGHT_GAP). Cả cụm không vừa chỗ trống nào (cụm xếp bậc thang quá rộng so với màn hình điện thoại) thì né từng
 * huy hiệu một, thấp trước; huy hiệu nào hết hẳn chỗ trống (điện thoại xoay ngang: nút chiếm gần hết màn hình) thì chỉ
 * tránh huy hiệu khác — đè khung giao diện còn hơn đè chữ của nhau. Cụm có mũi tên ra xa ngoài màn hình hết thì dịch ít
 * dần (slideIn) và không chặn cụm khác.
 * @param {{ x: number, y: number, w: number, h: number, kMax: number, rank: number, behind?: boolean }[]} badges chỗ mũi
 *   tên trên màn hình (`x`, `y`: px tính từ giữa, `y` hướng lên — chưa nhấc, chưa né), cỡ thường (px), lúc to nhất gấp
 *   mấy lần (`kMax` — huy hiệu đang chọn to ra), thứ tự xếp, sau lưng camera (không né)
 * @param {number[]} lifts số px nhấc lên của từng huy hiệu (stackBadges)
 * @param {number[]} groups cụm của từng huy hiệu (stackGroups)
 * @param {{ left: number, top: number, right: number, bottom: number }[]} blocks khung giao diện (px, toạ độ cửa sổ)
 * @param {number} width cỡ màn hình (px)
 * @param {number} height
 * @param {number} gap huy hiệu cách mép khung giao diện / mép màn hình bấy nhiêu px
 * @param {{ x: number[], y: number[] }} [out] nhận kết quả (dùng lại mỗi khung hình, khỏi tạo mảng mới)
 * @returns {{ x: number[], y: number[] }} số px dịch của từng huy hiệu (x sang phải, y hướng lên — như `y` của huy hiệu)
 */
export function dodgeGroups(badges, lifts, groups, blocks, width, height, gap, out = { x: [], y: [] }) {
  const n = badges.length;
  const halfW = width / 2;
  const halfH = height / 2;
  out.x.length = n;
  out.y.length = n;
  for (let i = 0; i < n; i++) {
    out.x[i] = 0;
    out.y[i] = 0;
    if (groups[i] !== i) continue;
    const box = (groupBoxes[i] ??= { k: 0, rank: 0, shown: false });
    box.k = 0;
    box.rank = Infinity;
    box.shown = false;
  }
  // Chỗ từng huy hiệu (đã nhấc, theo cỡ lúc to nhất); thứ tự rank (sắp chèn — vài huy hiệu; bằng nhau giữ thứ tự cũ).
  // Cụm dịch đủ khi còn ít nhất một mũi tên trong màn hình.
  memberOrder.length = 0;
  for (let i = 0; i < n; i++) {
    const b = badges[i];
    if (b.behind) continue;
    let m = memberOrder.length;
    memberOrder.push(i);
    for (; m > 0 && badges[memberOrder[m - 1]].rank > b.rank; m--) memberOrder[m] = memberOrder[m - 1];
    memberOrder[m] = i;
    const r = (badgeRects[i] ??= { i: 0, x: 0, y: 0, hw: 0, hh: 0 });
    r.i = i;
    r.x = halfW + b.x;
    r.y = halfH - b.y - lifts[i];
    r.hw = (b.w * b.kMax) / 2;
    r.hh = (b.h * b.kMax) / 2;
    const box = groupBoxes[groups[i]];
    box.k = Math.max(box.k, slideIn(r.x, halfH - b.y, r.hw + gap, r.hh + gap, width, height));
    box.rank = Math.min(box.rank, b.rank);
    box.shown = true;
  }
  groupOrder.length = 0;
  for (let i = 0; i < n; i++) {
    if (groups[i] !== i || !groupBoxes[i].shown) continue;
    let m = groupOrder.length;
    groupOrder.push(i);
    for (; m > 0 && groupBoxes[groupOrder[m - 1]].rank > groupBoxes[i].rank; m--) groupOrder[m] = groupOrder[m - 1];
    groupOrder[m] = i;
  }
  placedBlocks.length = 0;
  groupPending.length = 0;
  // Lượt 1: cụm không vướng khung giao diện / huy hiệu đã đặt giữ nguyên chỗ (chỉ kéo vào màn hình).
  for (const g of groupOrder) {
    collectGroup(groups, g);
    if (groupBoxes[g].k < 1 || !restSpot(moving, blocks, placedBlocks, width, height, gap, freeSpot)) {
      groupPending.push(g);
      continue;
    }
    shiftMoving(freeSpot.x, freeSpot.y, out, true);
  }
  // Lượt 2: cụm còn vướng → chỗ trống gần nhất, tránh cả những gì đã đặt.
  for (const g of groupPending) {
    const k = groupBoxes[g].k;
    if (k <= 0) continue;
    collectGroup(groups, g);
    if (findSpot(blocks, width, height, gap)) {
      shiftMoving(freeSpot.x * k, freeSpot.y * k, out, k >= 1);
      continue;
    }
    // Cả cụm không vừa chỗ trống nào → né từng huy hiệu, thấp trước; huy hiệu đặt trước thành chỗ cấm của huy hiệu sau.
    for (const i of memberOrder) {
      if (groups[i] !== g) continue;
      moving.length = 0;
      moving.push(badgeRects[i]);
      // Hết hẳn chỗ trống: chỉ tránh huy hiệu khác (đè khung giao diện còn hơn đè chữ của nhau).
      if (!findSpot(blocks, width, height, gap)) {
        nearestFree(moving, null, placedBlocks, width, height, DODGE_TIGHT_GAP, freeSpot);
      }
      shiftMoving(freeSpot.x * k, freeSpot.y * k, out, k >= 1);
    }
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
