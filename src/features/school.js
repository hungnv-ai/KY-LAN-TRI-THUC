import { sfx } from '../audio/sfx.js';
import { EXPLORE, SCHOOL, SCHOOL_TOUR } from '../config.js';
import { SCHOOL_AREAS, SCHOOL_GUIDE, SCHOOL_MAPS, SCHOOL_SPOTS, SCHOOL_START, SCHOOL_VISIT_ROOMS } from '../data/school.js';
import { friendlyError, getSchoolRooms, onProgressChange, visitSchoolRoom } from '../game/progress.js';
import { loadJSON, saveJSON } from '../game/storage.js';
import { lockNameTagFov } from '../scene/nameTag.js';
import { createSchool } from '../scene/school.js';
import { createSpring, turnTo } from '../scene/spring.js';
import {
  EYE_HEIGHT,
  MIN_RADIUS,
  STAIR_RISE,
  STAIR_RUN,
  angleDiff,
  arrivalPlan,
  dirToYaw,
  exitPoint,
  faceUrl,
  floorName,
  freeRadius,
  inSchool,
  linkLabel,
  mapById,
  mapImageUrl,
  pickupPoint,
  restPoint,
  spotById,
  spotIndex,
  spotIndexAt,
  spotLinks,
  spotOrigin,
  spotPlace,
  thumbUrl,
  yawToDir,
} from '../scene/schoolLayout.js';
import { DEFAULT_FOV } from '../scene/world.js';
import { isDialogOpen, say, showToast } from '../ui/feedback.js';
import { hudRects } from '../ui/hudRects.js';
import { hideInteract, showInteract } from '../ui/interactPrompt.js';
import { addQuickAction } from '../ui/quickActions.js';
import { createSchoolPill, openSchoolMap, openSchoolNotebook, setSchoolVeil } from '../ui/schoolView.js';
import { isSheetOpen } from '../ui/sheet.js';

/** Đứng ở một điểm bấy nhiêu giây → tính là "đã ghé" (máy chủ thưởng qua visit_school_room). */
const DWELL_SEC = 1.1;
/** Chờ thêm chút so với giới hạn của máy chủ giữa hai nơi mới. */
const CLAIM_GAP_MS = (SCHOOL.MIN_INTERVAL_SEC + 0.3) * 1000;
const SOURCE = 'school';
/** Nhớ điểm đứng cuối cùng → lần sau bấm 🏫 tới đúng chỗ đó. */
const STORE_KEY = 'klt-school-spot';
const QUICK_ACTION_ORDER = 2;
/** Đi bộ trong trường chậm hơn trên đảo (ảnh thật, phòng nhỏ). */
const SCHOOL_SPEED_SCALE = 0.65;
/**
 * Kỳ lân tự đi (tới cửa, bước vào phòng): ~1,3 m/s — chậm, từng bước; đường dài thì nhanh hơn chút cho khỏi quá lâu
 * (đi hết trong AUTO_WALK_MAX_SEC giây) nhưng không quá AUTO_WALK_MAX_SPEED — vẫn là dáng đi bộ, không chạy.
 */
const AUTO_WALK_SPEED = 2.6;
const AUTO_WALK_MAX_SPEED = 3.6;
const AUTO_WALK_MAX_SEC = 4.5;
/** Bắt đầu đi: tăng dần tới tốc độ đi trong bấy nhiêu giây; sắp dừng: giảm tốc STOP_DECEL (đơn vị/giây²), chậm nhất STOP_MIN_SPEED. */
const AUTO_ACCEL_SEC = 0.45;
const STOP_DECEL = 4.5;
const STOP_MIN_SPEED = 0.45;
/**
 * Đi ngang qua sát camera (phòng chật): Kỳ lân bước chậm lại để vòng quanh camera không quá ORBIT_MAX độ/giây — camera
 * kịp quay theo êm; chậm nhất ORBIT_MIN_SPEED, giảm tốc dần từ trước (ORBIT_DECEL đơn vị/giây²) nên không khựng.
 */
const ORBIT_MAX = 70;
const ORBIT_MIN_SPEED = 1.3;
const ORBIT_DECEL = 2.5;
/**
 * Quay người tại chỗ bằng những bước nhỏ (chân vẫn bước, nhanh nhất TURN_STEP_LOCO) với tốc độ quay TURN_RATE;
 * quay xong khi còn lệch ≤ TURN_DONE radian, lâu nhất TURN_MAX_SEC giây. Sắp đi tới cửa thì còn lệch ≤ TURN_WALK
 * radian là bắt đầu bước (vừa bước vừa quay nốt, như người thật).
 */
const TURN_RATE = 7;
const TURN_STEP_LOCO = 0.3;
const TURN_DONE = 0.12;
const TURN_WALK = 0.9;
const TURN_MAX_SEC = 0.8;
/**
 * Bước qua cửa: nửa đầu hoà ảnh kéo dài THROUGH_SEC giây, Kỳ lân vẫn bước đều qua ngưỡng cửa; cầu thang: đi trọn một
 * đoạn STAIR_RUN (lên / xuống STAIR_RISE). Camera đẩy tới (phóng thêm THROUGH_ZOOM). Nửa sau (ảnh cũ mờ hẳn) dài bằng
 * nửa đầu — trong khoảng FADE_HALF_MIN…FADE_HALF_MAX giây — để độ mờ đổi đều, không khựng ở giữa.
 */
const THROUGH_SEC = 0.85;
const THROUGH_ZOOM = 0.8;
const FADE_HALF_MIN = 0.6;
const FADE_HALF_MAX = 1.5;
/** Tới chỗ đứng: quay mặt về phía camera (ít nhất SETTLE_MIN_SEC giây) rồi mới cho điều khiển. */
const SETTLE_MIN_SEC = 0.3;
/** Vừa tới nơi: chờ chút mới cho tự đi tiếp (tránh đi liền 2 điểm). */
const ARRIVE_COOLDOWN = 0.6;
/** Vừa bước vào: chưa gợi ý / tự đi ngược ra cửa cũ cho tới khi Kỳ lân rời chỗ đứng chừng này (đơn vị). */
const BACK_CLEAR = 2;
/** Khung hình: giữa người Kỳ lân cao chừng này trên sàn; camera nhìn cao hơn Kỳ lân FRAME_LIFT độ (Kỳ lân ở nửa dưới màn hình). */
const MASCOT_MID_Y = 1.3;
const FRAME_LIFT = 12;
const FRAME_MIN_R = 1.2;
const PITCH_MIN = -55;
const PITCH_MAX = 6;
/** Kỳ lân xa hơn ZOOM_REF (đơn vị) thì camera phóng to dần cho thấy rõ, hẹp nhất tới ZOOM_MIN. */
const ZOOM_REF = 6.8;
const ZOOM_MIN = 0.6;
/**
 * Camera tự quay / cúi / phóng như lò xo (tăng tốc rồi dừng êm, không giật) với tần số AIM_OMEGA (1/giây); quay nhanh nhất
 * AIM_MAX_YAW, cúi nhanh nhất AIM_MAX_PITCH (độ/giây); mỗi bước tính tối đa AIM_MAX_DT giây. Người chơi vừa tự kéo ảnh
 * (trong AIM_PAUSE_MS) thì camera nhường, không tự quay.
 */
const AIM_OMEGA = 4.5;
const AIM_MAX_YAW = 90;
const AIM_MAX_PITCH = 60;
const AIM_MAX_DT = 0.04;
const AIM_PAUSE_MS = 900;
/**
 * Tới nơi xong (đã trả điều khiển) mà camera còn đang quay: lướt nốt tới Kỳ lân cho êm, tới khi còn lệch dưới
 * AIM_SETTLED độ và quay chậm hơn AIM_SETTLED độ/giây (hoặc người chơi tự đi / kéo ảnh).
 */
const AIM_SETTLED = 8;
/**
 * Đang đi tới cửa: camera nhìn hơi về phía trước Kỳ lân theo đường đi (về điểm cách LEAD_DIST đơn vị phía trước trên
 * đường; sắp tới cửa thì là cửa) — thấy nơi sắp tới, camera quay đúng chiều Kỳ lân đi kể cả khi đường vòng ngược phía;
 * Kỳ lân lệch khỏi giữa khung tối đa LEAN_EDGE × nửa góc nhìn ngang.
 */
const LEAD_DIST = 3;
const LEAN_EDGE = 0.6;
/**
 * Kỳ lân đang khuất (camera nhìn chỗ khác, vd. người chơi quay ra sau bấm mũi tên): bỏ qua đoạn đường khuất, Kỳ lân bắt đầu
 * ngay ngoài mép khung hình (lố SKIP_MARGIN độ) rồi bước vào — dò dọc đường mỗi SKIP_STEP đơn vị.
 */
const SKIP_MARGIN = 8;
const SKIP_STEP = 0.1;
/**
 * Đường đi không lọt vào gần chân máy chụp (Kỳ lân sẽ to đùng, đi xuyên ống kính): vòng quanh như sợi dây quấn qua cột ở
 * bán kính AROUND_RADII (thử vòng rộng trước, phòng chật thì vòng sát hơn), cung tròn chia mỗi ARC_STEP độ.
 * Bàn ghế / góc tường chắn lối đó: đi theo vòng tròn quanh camera, rộng nhất có thể (giảm dần mỗi RING_STEP đơn vị), rồi
 * nắn thẳng chỗ đi tắt được nhưng không sát camera hơn RING_REACH × bán kính vòng.
 * Kiểm tra sàn trống dọc đường mỗi PATH_SAMPLE đơn vị, lố PATH_TOLERANCE vẫn được.
 */
const AROUND_RADII = [3.2, 2.6, 2, 1.6];
const ARC_STEP = 12;
const RING_STEP = 0.4;
const RING_REACH = 0.9;
const PATH_SAMPLE = 0.25;
const PATH_TOLERANCE = 0.3;
/** Chờ ảnh tối đa (ms); tải lỗi kéo dài quá LOAD_FAIL_GRACE_MS thì báo lỗi; chờ quá SLOW_LOAD_MS thì báo "đang tải". */
const LOAD_TIMEOUT_MS = 12000;
const LOAD_FAIL_GRACE_MS = 1500;
const SLOW_LOAD_MS = 700;
/**
 * Lệch ≤ PROMPT_ANGLE độ so với lối ra → hiện nút đi tới. Đi tới sát lối ra (còn EXIT_REACH đơn vị) lệch ≤ TRIGGER_ANGLE,
 * mặt hướng ra cửa (lệch ≤ TRIGGER_FACING) và vẫn bấm đi → Kỳ lân tự bước qua.
 */
const PROMPT_ANGLE = 35;
const TRIGGER_ANGLE = 22;
const TRIGGER_FACING = 60;
const EXIT_REACH = 0.7;
/** Chưa ra khỏi chân máy chụp chừng này thì chưa xét hướng (đơn vị). */
const PROMPT_MIN_R = 1.6;
/** Tốc độ (đơn vị/giây) coi như đang cố đi tiếp. */
const PUSH_SPEED = 0.6;
/**
 * Xu & hộp quà như trên đảo (giới hạn mỗi ngày dùng chung): mỗi nơi PICKUP_COINS xu rơi trên sàn trống, không ở lối ra —
 * lệch ≤ PICKUP_EXIT_ANGLE độ so với lối ra thì phải cách tầm "bước qua cửa" thêm PICKUP_EXIT_MARGIN đơn vị (đi nhặt
 * không bước nhầm sang nơi khác), không nằm trên đường Kỳ lân bước vào (xét mỗi PICKUP_PATH_STEP đơn vị). Cột sáng hộp
 * quà thấp còn PICKUP_BEAM lần (dưới trần phòng).
 */
const PICKUP_COINS = 3;
const PICKUP_EXIT_ANGLE = TRIGGER_ANGLE + 10;
const PICKUP_EXIT_MARGIN = EXIT_REACH + 1.2;
const PICKUP_PATH_STEP = 1;
const PICKUP_BEAM = 0.35;
/** Câu hỏi dọc đường (đủ 100 m) trong trường: chờ Kỳ lân đứng ở một nơi bấy nhiêu giây (giới thiệu xong nơi đó) mới hỏi. */
const QUESTION_AFTER_SEC = 3.5;
/**
 * Camera tự quay theo Kỳ lân khi lệch quá FOLLOW_DEADZONE độ (màn hình hẹp: tối đa FOLLOW_EDGE × nửa góc nhìn ngang);
 * vừa tự kéo ảnh thì tạm không quay theo.
 */
const FOLLOW_DEADZONE = 22;
const FOLLOW_EDGE = 0.55;
const FOLLOW_SPEED = 3;
const FOLLOW_PAUSE_MS = 1500;
/** Vào trường / tới nhanh: hướng nhìn lệch khỏi Kỳ lân tối đa bấy nhiêu độ (màn hình hẹp: tối đa ENTER_VIEW_EDGE × nửa góc nhìn ngang). */
const ENTER_VIEW_SPREAD = 25;
const ENTER_VIEW_EDGE = 0.5;
/** Vừa tới một điểm: tải trước ảnh của mũi tên gần hướng nhìn nhất (lệch ≤ bấy nhiêu độ). */
const PREFETCH_ANGLE = 70;
const PILL_SEC = 0.25;
/** Ảnh 360° chụp ban ngày → ánh sáng chiếu lên Kỳ lân trong trường là buổi trưa. */
const SCHOOL_HOUR = 12;
const ALL_DONE_COLOR = '#F2C230';
const OTHER_COLOR = '#8A8F98';
const DEG = Math.PI / 180;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);
/** Chênh lệch góc (radian) trong khoảng [-π, π]. */
const angleGap = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const AREA_COLOR = Object.fromEntries(SCHOOL_AREAS.map((a) => [a.id, a.color]));

/** Lời Kỳ lân giới thiệu nơi này (SCHOOL_GUIDE), null nếu không có. */
function guideLine(spot) {
  return SCHOOL_GUIDE.find((g) => g.keys.some((k) => spot.name.includes(k)))?.text ?? null;
}

/** Điểm cách chỗ đặt máy chụp `r` đơn vị theo hướng `yaw` (độ). */
function polar(yaw, r) {
  const d = yawToDir(yaw);
  return { x: d.x * r, z: d.z * r };
}

/** Các điểm cách nhau không quá PICKUP_PATH_STEP trên đoạn a → b (kể cả hai đầu). */
function segmentSamples(a, b) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / PICKUP_PATH_STEP));
  const out = [];
  for (let k = 0; k <= n; k++) out.push({ x: lerp(a.x, b.x, k / n), z: lerp(a.z, b.z, k / n) });
  return out;
}

/** Hướng `yaw` (độ, quy ước tour) → góc quay người (radian, như rotation.y). */
function yawToRotation(yaw) {
  const d = yawToDir(yaw);
  return Math.atan2(d.x, d.z);
}

/** Đường đi qua các điểm (toạ độ tính từ chỗ đặt máy chụp; bỏ điểm trùng), kèm quãng đường cộng dồn để đi đều. */
function makePath(input) {
  const points = [input[0]];
  const lens = [0];
  for (const p of input) {
    const last = points[points.length - 1];
    const len = Math.hypot(p.x - last.x, p.z - last.z);
    if (len < 1e-3) continue;
    points.push(p);
    lens.push(lens[lens.length - 1] + len);
  }
  if (points.length < 2) {
    points.push(points[0]);
    lens.push(0);
  }
  return { points, lens, total: lens[lens.length - 1] };
}

/** Vị trí sau quãng `s` trên đường (ghi vào `out`); trả về hướng đang đi (radian, như rotation.y). */
function pathAt(path, s, out) {
  const { points, lens } = path;
  let i = 1;
  while (i < points.length - 1 && lens[i] < s) i++;
  const a = points[i - 1];
  const b = points[i];
  const t = clamp((s - lens[i - 1]) / Math.max(1e-6, lens[i] - lens[i - 1]), 0, 1);
  out.x = a.x + (b.x - a.x) * t;
  out.z = a.z + (b.z - a.z) * t;
  return Math.atan2(b.x - a.x, b.z - a.z);
}

/** Hướng bước đầu tiên của đường (radian); đường quá ngắn → `fallback`. */
function pathHeading(path, fallback) {
  const [a] = path.points;
  for (const p of path.points) {
    if (Math.hypot(p.x - a.x, p.z - a.z) > 0.05) return Math.atan2(p.x - a.x, p.z - a.z);
  }
  return fallback;
}

/**
 * Tốc độ đi tối đa dọc đường `path` (mỗi PATH_SAMPLE đơn vị, không quá `top`): đi ngang qua sát camera thì chậm lại cho
 * góc quét quanh camera không quá ORBIT_MAX độ/giây, giảm tốc dần từ trước đó.
 * @returns {Float32Array}
 */
function orbitLimits(path, top) {
  const n = Math.max(1, Math.ceil(path.total / PATH_SAMPLE));
  const limits = new Float32Array(n + 1);
  const p = { x: 0, z: 0 };
  for (let i = 0; i <= n; i++) {
    const heading = pathAt(path, (path.total * i) / n, p);
    const r = Math.hypot(p.x, p.z);
    // Phần đi vòng quanh camera của mỗi bước = |sin| góc giữa hướng đi và hướng ra xa camera.
    const across = r > 1e-3 ? Math.abs(p.x * Math.cos(heading) - p.z * Math.sin(heading)) / r : 0;
    limits[i] = across > 1e-3 ? clamp((ORBIT_MAX * DEG * r) / across, ORBIT_MIN_SPEED, top) : top;
  }
  const ds = path.total / n;
  for (let i = n - 1; i >= 0; i--) limits[i] = Math.min(limits[i], Math.sqrt(limits[i + 1] ** 2 + 2 * ORBIT_DECEL * ds));
  return limits;
}

/** Tốc độ tối đa ở quãng `s` của đường (nội suy giữa hai mẫu của orbitLimits). */
function limitAt(limits, total, s) {
  const n = limits.length - 1;
  const f = clamp(s / Math.max(1e-6, total), 0, 1) * n;
  const k = Math.min(n - 1, Math.floor(f));
  return limits[k] + (limits[k + 1] - limits[k]) * (f - k);
}

/** Điểm (x, z) có nằm trên sàn trống của điểm `index` không (lố PATH_TOLERANCE vẫn được). */
function pointFree(index, x, z) {
  return Math.hypot(x, z) <= freeRadius(index, dirToYaw(x, z)) + PATH_TOLERANCE;
}

/** Đoạn a → b có nằm trên sàn trống của điểm `index` không (xét mỗi PATH_SAMPLE đơn vị, không xét điểm đầu). */
function segmentFree(index, a, b) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / PATH_SAMPLE));
  for (let k = 1; k <= n; k++) if (!pointFree(index, lerp(a.x, b.x, k / n), lerp(a.z, b.z, k / n))) return false;
  return true;
}

/** Cả đường gấp khúc `points` có nằm trên sàn trống của điểm `index` không (điểm đầu là chỗ đang đứng, không xét). */
function pathFree(index, points) {
  for (let i = 1; i < points.length; i++) if (!segmentFree(index, points[i - 1], points[i])) return false;
  return true;
}

/** Khoảng cách gần nhất từ chân máy chụp tới đoạn a → b. */
function segmentReach(a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = clamp(-(a.x * dx + a.z * dz) / Math.max(1e-9, dx * dx + dz * dz), 0, 1);
  return Math.hypot(a.x + dx * t, a.z + dz * t);
}

/** Đi theo vòng tròn bán kính `radius` quanh camera: từ `a` thẳng vào vòng, dọc vòng theo chiều `dir`, rồi thẳng ra `b`. */
function ringPoints(a, b, radius, dir) {
  const ya = dirToYaw(a.x, a.z);
  const travel = (((dir * (dirToYaw(b.x, b.z) - ya)) % 360) + 360) % 360;
  const n = Math.max(1, Math.ceil(travel / ARC_STEP));
  const points = [a];
  for (let i = 0; i <= n; i++) points.push(polar(ya + (dir * travel * i) / n, radius));
  points.push(b);
  return points;
}

/** Nắn thẳng đường gấp khúc: bỏ những góc đi tắt được (đoạn tắt vẫn trên sàn trống, không sát camera hơn `reach`). */
function straighten(index, points, reach) {
  const out = [points[0]];
  let i = 0;
  while (i < points.length - 1) {
    let j = points.length - 1;
    while (j > i + 1 && !(segmentReach(points[i], points[j]) >= reach && segmentFree(index, points[i], points[j]))) j--;
    out.push(points[j]);
    i = j;
  }
  return out;
}

/**
 * Đường từ `a` tới `b` không lọt vào vòng tròn bán kính `radius` quanh chân máy chụp, vòng theo chiều `dir` (+1: yaw tăng,
 * -1: yaw giảm): đoạn thẳng a → b không cắt vòng tròn thì đi thẳng; cắt thì đi theo tiếp tuyến → cung tròn → tiếp tuyến
 * (như sợi dây quấn qua cột — đường ngắn nhất).
 * @returns {{ x: number, z: number }[] | null} null: đi thẳng được nhưng ở chiều kia
 */
function aroundPoints(a, b, radius, dir) {
  const ra = Math.hypot(a.x, a.z);
  const rb = Math.hypot(b.x, b.z);
  const ya = dirToYaw(a.x, a.z);
  const travel = (((dir * (dirToYaw(b.x, b.z) - ya)) % 360) + 360) % 360;
  const r = Math.min(radius, ra, rb);
  const ta = Math.acos(clamp(r / ra, -1, 1)) / DEG;
  const tb = Math.acos(clamp(r / rb, -1, 1)) / DEG;
  if (travel <= ta + tb) return travel <= 180 ? [a, b] : null;
  const arc = travel - ta - tb;
  const from = ya + dir * ta;
  const n = Math.max(1, Math.ceil(arc / ARC_STEP));
  const points = [a];
  for (let i = 0; i <= n; i++) points.push(polar(from + (dir * arc * i) / n, r));
  points.push(b);
  return points;
}

/**
 * Đường từ `from` tới `to` trên sàn trống, không đi sát / xuyên qua camera:
 *   1. như sợi dây quấn qua cột, phía gần (vòng rộng trước, chật thì vòng sát hơn);
 *   2. bàn ghế / góc tường chắn: theo vòng tròn quanh camera (rộng nhất có thể; phía gần trước, rồi phía kia), nắn thẳng;
 *   3. phòng quá chật: vòng sát chân máy phía gần.
 */
function walkPath(index, from, to) {
  const near = angleDiff(dirToYaw(to.x, to.z), dirToYaw(from.x, from.z)) >= 0 ? 1 : -1;
  for (const radius of AROUND_RADII) {
    const points = aroundPoints(from, to, radius, near);
    if (points && pathFree(index, points)) return makePath(points);
  }
  const top = Math.min(Math.hypot(from.x, from.z), Math.hypot(to.x, to.z));
  for (const dir of [near, -near]) {
    for (let step = 0; ; step++) {
      const radius = Math.max(MIN_RADIUS, top - step * RING_STEP);
      const points = ringPoints(from, to, radius, dir);
      if (pathFree(index, points)) return makePath(straighten(index, points, radius * RING_REACH));
      if (radius <= MIN_RADIUS) break;
    }
  }
  return makePath(aroundPoints(from, to, MIN_RADIUS, near) ?? [from, to]);
}

/** Hướng nhìn để thấy rõ Kỳ lân ở (dx, dz), cao `lift` so với sàn: quay về phía nó, cúi vừa đủ, phóng to khi ở xa. */
const FRAME = { yaw: 0, pitch: 0, zoom: 1 };
function frameFor(dx, dz, lift) {
  const r = Math.max(Math.hypot(dx, dz), FRAME_MIN_R);
  FRAME.zoom = clamp(ZOOM_REF / r, ZOOM_MIN, 1);
  FRAME.pitch = clamp(-Math.atan2(EYE_HEIGHT - lift - MASCOT_MID_Y, r) / DEG + FRAME_LIFT * FRAME.zoom, PITCH_MIN, PITCH_MAX);
  FRAME.yaw = dirToYaw(dx, dz);
  return FRAME;
}

/**
 * Kỳ lân đi học: Trường VA bằng ẢNH 360° THẬT của tour VR360 (đúng vị trí trên sơ đồ tầng, lên lầu bằng cầu thang).
 * Nút 🏫 đưa Kỳ lân tới trường (điểm đứng lần trước), 🏝️ về đảo. Kỳ lân chỉ đi trên sàn trống của ảnh; bấm mũi tên
 * (hoặc nút E, hoặc tự đi tới cửa) thì Kỳ lân đi từng bước tới cửa / chân cầu thang, ảnh hoà dần qua cửa, rồi Kỳ lân
 * bước vào nơi mới (vào phòng / lên xuống cầu thang: camera trong phòng nhìn lại cửa, thấy Kỳ lân đi vào; hành lang:
 * camera nhìn tiếp về phía trước). Đứng ở mỗi nơi mới một chút → ghi vào Sổ tay (máy chủ thưởng: visit_school_room).
 * Sổ tay là album ảnh; bản đồ tầng thật (nút 🔭 / bản đồ nhỏ) — bấm nơi đã ghé để tới nhanh.
 *
 * @param {{ scene: import('three').Scene, world: ReturnType<typeof import('../scene/world.js').createWorld>,
 *   island: { addRegion: Function }, mascot: ReturnType<typeof import('../scene/mascot.js').createMascot>,
 *   explore: ReturnType<typeof import('./explore.js').createExplore>,
 *   rewards: ReturnType<typeof import('./rewards.js').createRewards>,
 *   fx: ReturnType<typeof import('../scene/fx.js').createFx>,
 *   dayCycle: { setHourOverride: (h: number | null) => void }, quality: { level: () => number },
 *   nameTags?: () => import('three').Sprite[] }} deps  `nameTags`: bảng tên trên đầu các Kỳ lân (nằm dưới huy hiệu mũi
 *   tên thì mờ đi)
 * @returns {{ update: (delta: number, elapsed: number) => void, inSchool: () => boolean,
 *   peerVisible: (pos: { x: number, z: number }) => boolean,
 *   minimap: (peers: { x: number, z: number }[]) => object | null, openMap: () => void,
 *   goTo: (x: number, z: number) => boolean, enter: () => Promise<void>,
 *   progress: () => { visited: number, total: number, resume: { name: string, place: string, start: boolean } } }}
 *   `resume.start`: nơi sẽ tới là cổng trường (điểm bắt đầu).
 *   Trong trường cũng có như trên đảo: km (kể cả quãng Kỳ lân tự đi), câu hỏi dọc đường mỗi 100 m (hỏi lúc đứng lại),
 *   xu vàng & hộp quà rơi trên sàn trống của nơi đang đứng.
 */
export function setupSchool({ scene, world, island, mascot, explore, rewards, fx, dayCycle, quality, nameTags }) {
  const player = mascot.object.position;
  // Mức ảnh nét nhất: máy khoẻ tải 2048 px/mặt, máy yếu 1024 px, bật "tiết kiệm dữ liệu" thì chỉ ảnh mờ.
  const sharpLevel = () => (navigator.connection?.saveData ? 3 : quality.level() <= 1 ? 1 : 2);
  // Huy hiệu mũi tên né các nút / bảng nổi (cột nút bên phải, bản đồ nhỏ, thanh trên / dưới…) — luôn đọc được, bấm được.
  const stage = createSchool(scene, {
    renderer: world.renderer,
    onTap: world.onTap,
    sharpLevel,
    lookFov: world.lookFov,
    nameTags,
    hudRects,
  });
  island.addRegion(stage.region);
  stage.onArrowTap((link) => go(link));

  let visited = new Set(getSchoolRooms());
  onProgressChange(() => {
    const now = getSchoolRooms();
    if (now.length === visited.size && now.every((id) => visited.has(id))) return;
    visited = new Set(now);
  });
  const countVisited = () => SCHOOL_VISIT_ROOMS.filter((r) => visited.has(r.id)).length;

  const goButton = addQuickAction({ icon: '🏫', label: 'Kỳ lân đi học — tới Trường VA (ảnh 360° thật)', accent: '#C8102E', order: QUICK_ACTION_ORDER, onClick: () => enter() });
  const backButton = addQuickAction({ icon: '🏝️', label: 'Về đảo Kỳ Lân', accent: '#2E86DE', order: QUICK_ACTION_ORDER, onClick: () => leave() });
  backButton.setHidden(true);
  const pill = createSchoolPill(openNotebook);

  let inside = false;
  let busy = false; // đang vào / rời / tới nhanh (màn che đang hiện)
  let current = -1;
  let links = [];
  /** Lối ra của từng mũi tên ở điểm đang đứng (Kỳ lân đi tới đó rồi bước qua). */
  let exits = [];
  /** Chuyến đi đang diễn ra: quay → đi tới cửa → chờ ảnh → qua cửa → bước vào → đứng lại. */
  let move = null;
  /** Vừa bước vào từ điểm này, đứng ở (x, z): chưa gợi ý đi ngược lại. */
  let cameFrom = null;
  /** Nơi Kỳ lân đã giới thiệu trong lượt chơi này (mỗi nơi nói một lần). */
  const greeted = new Set();
  let cooldown = 0;
  let dwell = 0;
  let focusedTo = null;
  let pillTimer = 0;
  /** Vận tốc camera đang tự quay (độ/giây) / phóng (1/giây) — xem aim(); `glide`: vừa tới nơi, camera đang lướt nốt. */
  const aimVel = { yaw: 0, pitch: 0, zoom: 0 };
  let glide = false;
  /** Kỳ lân đang tự đi (walkFx) trong khung hình này → bàn chân chạm đất thì có tiếng bước. */
  let stepSound = false;
  /** Quay người êm như lò xo; khung hình nào không quay thì lần sau quay lại từ đứng yên. */
  const turning = createSpring();
  let turned = false;
  mascot.onStep(() => {
    if (stepSound) sfx.step();
  });
  const saved = loadJSON(STORE_KEY);
  let lastSpot = typeof saved === 'string' && spotById(saved) ? saved : SCHOOL_START;
  const tmp = { x: 0, z: 0 };

  // ── Vị trí, hướng mặt, camera ────────────────────────────────────────
  /** Đặt Kỳ lân ở (dx, dz) tính từ chỗ đặt máy chụp của điểm đang đứng, cao `lift` so với sàn. */
  function setLocal(dx, dz, lift = 0) {
    const o = spotOrigin(current);
    player.set(o.x + dx, o.y + lift, o.z + dz);
  }

  /** Xoay Kỳ lân dần về hướng `target` (radian, như rotation.y); trả về góc còn lệch (radian, ≥ 0). */
  function turnMascot(target, delta, speed = 10) {
    const r = mascot.object.rotation;
    r.y = turnTo(turning, r.y, target, 2 * speed, delta);
    turned = true;
    return Math.abs(angleGap(target, r.y));
  }

  /** Quay tại chỗ bằng những bước nhỏ (chân bước theo góc còn phải quay); trả về góc còn lệch. */
  function turnInPlace(target, delta) {
    const left = turnMascot(target, delta, TURN_RATE);
    mascot.setLocomotion(Math.min(TURN_STEP_LOCO, left / 1.2), true);
    return left;
  }

  /**
   * Tốc độ tự đi: tăng dần tới `target`; còn `stopIn` đơn vị là phải dừng thì giảm dần cho dừng êm đúng chỗ.
   * @returns {number} tốc độ (đơn vị/giây)
   */
  function stepSpeed(m, target, stopIn, delta) {
    const cap = stopIn == null ? target : Math.min(target, Math.max(STOP_MIN_SPEED, Math.sqrt(2 * STOP_DECEL * Math.max(0, stopIn))));
    if (m.v < cap) m.v = Math.min(cap, m.v + (AUTO_WALK_SPEED / AUTO_ACCEL_SEC) * delta);
    else m.v = Math.max(cap, m.v - STOP_DECEL * 2 * delta);
    return m.v;
  }

  /** Hướng quay mặt về phía camera (radian). */
  function faceCameraYaw() {
    const o = spotOrigin(current);
    return Math.atan2(o.x - player.x, o.z - player.z);
  }

  /** Hướng mặt Kỳ lân (độ, quy ước tour). */
  function facingYaw() {
    const r = mascot.object.rotation.y;
    return dirToYaw(Math.sin(r), Math.cos(r));
  }

  /** Nửa góc nhìn ngang (độ) khi góc nhìn dọc là `fov`. */
  function halfWidthFov(fov) {
    return Math.atan(Math.tan((fov * DEG) / 2) * world.camera.aspect) / DEG;
  }

  /**
   * Camera quay / cúi / phóng tới hướng mong muốn như lò xo: tăng tốc dần, chậm dần khi gần tới, không giật kể cả khi
   * hướng mong muốn đổi đột ngột; người chơi đang tự kéo ảnh thì nhường.
   */
  function aim(delta, yaw, pitch, zoom) {
    const look = world.getLook();
    if (!look) return;
    if (performance.now() - world.lookInputAt() < AIM_PAUSE_MS) {
      stopAim();
      return;
    }
    const w = AIM_OMEGA;
    const steps = Math.min(4, Math.ceil(delta / AIM_MAX_DT));
    const dt = delta / Math.max(1, steps);
    let y = look.yaw;
    let p = look.pitch;
    let z = look.autoZoom;
    for (let i = 0; i < steps; i++) {
      aimVel.yaw = clamp(aimVel.yaw + (w * w * angleDiff(yaw, y) - 2 * w * aimVel.yaw) * dt, -AIM_MAX_YAW, AIM_MAX_YAW);
      aimVel.pitch = clamp(aimVel.pitch + (w * w * (pitch - p) - 2 * w * aimVel.pitch) * dt, -AIM_MAX_PITCH, AIM_MAX_PITCH);
      aimVel.zoom += (w * w * (zoom - z) - 2 * w * aimVel.zoom) * dt;
      y += aimVel.yaw * dt;
      p += aimVel.pitch * dt;
      z += aimVel.zoom * dt;
    }
    world.setLook(y, p);
    world.setLookAutoZoom(z);
  }

  /** Camera đứng yên (bắt đầu / huỷ chuyến đi, người chơi tự kéo ảnh). */
  function stopAim() {
    aimVel.yaw = 0;
    aimVel.pitch = 0;
    aimVel.zoom = 0;
    glide = false;
  }

  /** Vừa tới nơi: camera lướt nốt tới Kỳ lân rồi dừng êm; người chơi tự đi / kéo ảnh thì thôi. */
  function glideCamera(delta) {
    const look = world.getLook();
    const o = spotOrigin(current);
    const f = frameFor(player.x - o.x, player.z - o.z, player.y - o.y);
    const close = look && Math.abs(angleDiff(f.yaw, look.yaw)) < AIM_SETTLED && Math.abs(f.pitch - look.pitch) < AIM_SETTLED;
    const slow = Math.abs(aimVel.yaw) < AIM_SETTLED && Math.abs(aimVel.pitch) < AIM_SETTLED;
    if (!look || (close && slow) || explore.speed() >= PUSH_SPEED || performance.now() - world.lookInputAt() < AIM_PAUSE_MS) {
      stopAim();
      return;
    }
    aim(delta, f.yaw, f.pitch, f.zoom);
  }

  /** Camera dõi theo Kỳ lân (zoom nhân thêm `push` khi đang bước qua cửa). */
  function aimAtMascot(delta, push = 1) {
    const o = spotOrigin(current);
    const f = frameFor(player.x - o.x, player.z - o.z, player.y - o.y);
    aim(delta, f.yaw, f.pitch, f.zoom * push);
  }

  /** Đang đi tới cửa theo đường `m.path`: camera nhìn hơi về phía trước Kỳ lân trên đường đi (thấy nơi sắp tới), Kỳ lân vẫn trong khung. */
  function aimWalk(delta, m) {
    const o = spotOrigin(current);
    pathAt(m.path, Math.min(m.path.total, m.s + LEAD_DIST), tmp);
    const f = frameFor(player.x - o.x, player.z - o.z, player.y - o.y);
    const look = world.getLook();
    const edge = LEAN_EDGE * halfWidthFov(look?.fov ?? DEFAULT_FOV);
    aim(delta, f.yaw + clamp(angleDiff(dirToYaw(tmp.x, tmp.z), f.yaw), -edge, edge), f.pitch, f.zoom);
  }

  /**
   * Chân bước đều theo tốc độ `speed` (`dist`: quãng vừa đi), có tiếng mỗi khi bàn chân chạm đất. Quãng Kỳ lân tự đi
   * cũng được tính km, câu hỏi dọc đường như khi tự chạy trên đảo.
   */
  function walkFx(speed, dist) {
    mascot.setLocomotion(speed / EXPLORE.WALK_SPEED);
    explore.addWalked(dist);
    stepSound = true;
  }

  function refreshPill() {
    const spot = SCHOOL_SPOTS[current];
    pill.set(`${countVisited()}/${SCHOOL_VISIT_ROOMS.length} · ${spotPlace(spot)} · ${spot.name}`);
  }

  /** Chờ ảnh mờ của điểm tải xong; false nếu lỗi / quá lâu. */
  function waitReady(load, onSlow) {
    return new Promise((resolve) => {
      const started = performance.now();
      let done = false;
      let slow = false;
      load.ready.then(() => {
        if (done) return;
        done = true;
        resolve(true);
      });
      const tick = () => {
        if (done) return;
        const t = performance.now() - started;
        if ((load.failed() && t > LOAD_FAIL_GRACE_MS) || t > LOAD_TIMEOUT_MS) {
          done = true;
          resolve(false);
          return;
        }
        if (!slow && t > SLOW_LOAD_MS) {
          slow = true;
          onSlow?.();
        }
        setTimeout(tick, 150);
      };
      tick();
    });
  }

  /** Vừa sang điểm mới (vào trường, qua cửa, tới nhanh). */
  function arriveAt(index) {
    current = index;
    const spot = SCHOOL_SPOTS[index];
    links = spotLinks(spot);
    exits = links.map((l) => exitPoint(index, l));
    lastSpot = spot.id;
    saveJSON(STORE_KEY, spot.id);
    dwell = 0;
    focusedTo = null;
    pillTimer = 0;
    // Tải trước ảnh của mũi tên ở phía trước mặt (bước tiếp theo nhiều khả năng đi về đó).
    const look = world.getLook();
    if (!look) return;
    let ahead = null;
    for (const l of links) {
      const diff = Math.abs(angleDiff(l.yaw, look.yaw));
      if (diff <= PREFETCH_ANGLE && (!ahead || diff < ahead.diff)) ahead = { to: l.to, diff };
    }
    if (ahead) stage.prefetch(spotIndex(ahead.to));
  }

  function setInside(on) {
    inside = on;
    goButton.setHidden(on);
    backButton.setHidden(!on);
    explore.setSpeedScale(on ? SCHOOL_SPEED_SCALE : 1);
    if (on) return;
    explore.setPickupArea(null); // xu & hộp quà về lại khắp đảo
    current = -1;
    links = [];
    exits = [];
    cameFrom = null;
    focusedTo = null;
    pill.set(null);
    hideInteract(SOURCE);
  }

  /**
   * Xu & hộp quà của nơi đang đứng (mỗi nơi mới có xu mới; hộp quà đang hiện đi theo sang): rơi trên sàn trống, tránh
   * lối ra, chỗ Kỳ lân đang đứng và các điểm `keep` (đường bước vào, chỗ sắp đứng — tính từ chỗ đặt máy chụp).
   * @param {{ x: number, z: number }[]} keep
   */
  function placePickups(keep) {
    const index = current;
    const o = spotOrigin(index);
    const spotExits = exits;
    explore.setPickupArea({
      coins: PICKUP_COINS,
      beam: PICKUP_BEAM,
      point(taken) {
        const avoid = [...keep, { x: player.x - o.x, z: player.z - o.z }];
        for (const p of taken) avoid.push({ x: p.x - o.x, z: p.z - o.z });
        const p = pickupPoint(index, { exits: spotExits, avoid, exitAngle: PICKUP_EXIT_ANGLE, exitMargin: PICKUP_EXIT_MARGIN });
        return p && { x: o.x + p.x, y: o.y, z: o.z + p.z };
      },
    });
  }

  // ── Vào / tới nhanh / rời trường ─────────────────────────────────────
  /**
   * Vào trường ở điểm `spotId`, hoặc tới nhanh điểm đó khi đang ở trong trường.
   * @param {string} [spotId]
   * @param {{ near?: { x: number, z: number } | null }} [opts] `near`: đứng cạnh vị trí này (tới chỗ bạn)
   */
  async function enter(spotId = lastSpot, { near = null } = {}) {
    const index = spotIndex(spotId);
    if (busy || index < 0) return;
    cancelMove();
    stopAim();
    busy = true;
    cameFrom = null;
    const wasInside = inside;
    const spot = SCHOOL_SPOTS[index];
    explore.setFrozen(true);
    hideInteract(SOURCE);
    await setSchoolVeil({ text: wasInside ? `Đang tới ${spot.name}…` : 'Kỳ lân đang tới Trường VA…' });
    const load = stage.enter(index);
    const o = spotOrigin(index);
    current = index;
    // Chỗ đứng: cạnh bạn (tới chỗ bạn), không thì trên sàn trống gần hướng nhìn đẹp của ảnh — luôn quay mặt về camera.
    let want = spot.view[0];
    if (near) {
      explore.teleportNear(near.x, near.z);
      stage.region.resolve(player);
      want = dirToYaw(near.x - o.x, near.z - o.z);
    } else {
      const rest = restPoint(index, want, { avoid: stage.arrows(index, world.lookFov()) });
      const p = polar(rest.yaw, rest.r);
      explore.teleport(o.x + p.x, o.z + p.z);
    }
    mascot.object.rotation.y = faceCameraYaw();
    // Camera nhìn về phía Kỳ lân, lệch dần về hướng mong muốn nhưng vẫn giữ Kỳ lân trong khung.
    const f = frameFor(player.x - o.x, player.z - o.z, 0);
    const at = f.yaw;
    const pitch = f.pitch;
    const zoom = f.zoom;
    world.setLookAround({ eye: stage.eye(index), yaw: at, pitch });
    world.setLookAutoZoom(zoom);
    const spread = Math.min(ENTER_VIEW_SPREAD, ENTER_VIEW_EDGE * halfWidthFov(world.camera.fov * zoom));
    world.setLook(at + clamp(angleDiff(want, at), -spread, spread), pitch);
    if (!wasInside) {
      dayCycle.setHourOverride(SCHOOL_HOUR);
      lockNameTagFov(DEFAULT_FOV); // camera nhìn rộng → bảng tên vẫn to như trên đảo
      setInside(true);
      greeted.add(spot.id); // vừa vào trường: giữ lời chào mừng (có hướng dẫn) thay cho lời giới thiệu nơi này
    }
    arriveAt(index);
    placePickups([{ x: player.x - o.x, z: player.z - o.z }]);
    const ok = await waitReady(load, () => setSchoolVeil({ text: 'Đang tải ảnh 360° của trường…' }));
    busy = false;
    explore.setFrozen(false);
    if (!ok) {
      showToast('Chưa tải được ảnh 360° của Trường VA. Kiểm tra mạng rồi bấm 🏫 thử lại nhé!', { type: 'warn', icon: '🏫' });
      await leave({ silent: true });
      return;
    }
    await setSchoolVeil(null);
    mascot.emote('wave');
    if (wasInside) {
      sfx.pop();
      return;
    }
    sfx.schoolBell(); // reng… chuông vào học!
    say(`Reng reng, vào học thôi! Bấm mũi tên để Kỳ lân dẫn bạn đi tham quan Trường VA, lên lầu theo mũi tên ▲ (📒 ${countVisited()}/${SCHOOL_VISIT_ROOMS.length})`);
  }

  /**
   * Rời trường về đảo.
   * @param {{ silent?: boolean, teleport?: boolean }} [opts] `teleport: false` khi Kỳ lân đã được đưa ra ngoài (nút 🏠, tới chỗ bạn)
   */
  async function leave({ silent = false, teleport = true } = {}) {
    if (busy || !inside) return;
    busy = true;
    cancelMove();
    hideInteract(SOURCE);
    if (teleport) {
      explore.setFrozen(true);
      await setSchoolVeil({ text: 'Về đảo Kỳ Lân…' });
    }
    stage.leave();
    if (teleport) explore.teleport(0, 0);
    world.setLookAround(null);
    dayCycle.setHourOverride(null);
    lockNameTagFov(null);
    setInside(false);
    explore.setFrozen(false);
    busy = false;
    await setSchoolVeil(null);
    if (silent) return;
    mascot.emote('wave');
    sfx.pop();
    say('Về đảo Kỳ Lân rồi! Muốn đi học tiếp thì bấm 🏫 nhé.');
  }

  // ── Đi qua mũi tên sang điểm khác: từng bước ─────────────────────────
  /** @param {{ to: string, yaw: number, pitch: number, dist: number, arriveYaw: number }} link */
  function go(link) {
    if (!inside || busy || move || current < 0) return;
    const target = spotIndex(link.to);
    if (target < 0 || !world.getLook()) return;
    const o = spotOrigin(current);
    const from = { x: player.x - o.x, z: player.z - o.z };
    const fromR = Math.hypot(from.x, from.z);
    const fromYaw = dirToYaw(from.x, from.z);
    const i = links.findIndex((l) => l.to === link.to);
    let exit = exits[i] ?? exitPoint(current, link);
    // Đã đứng ở ngay cửa (tự đi tới) → bước qua luôn từ chỗ đang đứng, không lùi lại.
    if (fromR >= exit.r - EXIT_REACH && Math.abs(angleDiff(fromYaw, exit.yaw)) <= TRIGGER_ANGLE) exit = { yaw: fromYaw, r: Math.max(fromR, exit.r) };
    const path = walkPath(current, from, polar(exit.yaw, exit.r));
    // Kỳ lân đang khuất (người chơi quay ra sau bấm mũi tên) → bắt đầu ngay ngoài mép khung hình rồi bước vào, camera
    // không phải quay ngoắt lại tìm Kỳ lân.
    const skip = offscreenSkip(path);
    const speed = clamp((path.total - skip) / AUTO_WALK_MAX_SEC, AUTO_WALK_SPEED, AUTO_WALK_MAX_SPEED);
    const limits = orbitLimits(path, speed);
    const load = stage.prepare(target);
    move = {
      link,
      target,
      exit,
      // Chỗ đứng ở nơi tới không che huy hiệu mũi tên (tính theo bề ngang huy hiệu trên màn hình này).
      plan: arrivalPlan(current, link, stage.arrows(target, world.lookFov())),
      load,
      ready: false,
      slow: false,
      waitStart: 0,
      phase: skip > 0 ? 'walk' : 'turn',
      t: 0,
      path,
      s: skip,
      /** Tốc độ đang đi (tăng / giảm dần), tốc độ muốn đi và tốc độ tối đa dọc đường tới cửa (chậm lại khi sát camera). */
      v: skip > 0 ? limitAt(limits, path.total, skip) : 0,
      speed,
      limits,
      face: pathHeading(path, yawToRotation(exit.yaw)),
      /** Đã bước qua ngưỡng cửa bao xa (đơn vị) và nửa đầu hoà ảnh kéo dài bao lâu (giây). */
      d: 0,
      halfSec: THROUGH_SEC,
      fade: 0,
      span: 0,
      restX: 0,
      restZ: 0,
    };
    load.ready.then(() => {
      if (move?.load === load) move.ready = true;
    });
    if (skip > 0) {
      mascot.object.rotation.y = pathAt(path, skip, tmp);
      setLocal(tmp.x, tmp.z);
    }
    stopAim();
    cameFrom = null;
    explore.setFrozen(true);
    stage.setFreeWalk(true);
    stage.setArrowsVisible(false);
    hideInteract(SOURCE);
  }

  /**
   * Kỳ lân đang ngoài khung hình: quãng đường (đơn vị) bỏ qua được để Kỳ lân bắt đầu ngay ngoài mép khung rồi bước vào.
   * 0 = đang thấy Kỳ lân, hoặc cả đường không lọt vào khung (camera sẽ quay tìm).
   */
  function offscreenSkip(path) {
    const look = world.getLook();
    const edge = halfWidthFov(look.fov) + SKIP_MARGIN;
    const seen = (x, z) => Math.abs(angleDiff(dirToYaw(x, z), look.yaw)) <= edge;
    const [a] = path.points;
    if (seen(a.x, a.z)) return 0;
    for (let s = SKIP_STEP; s < path.total; s += SKIP_STEP) {
      pathAt(path, s, tmp);
      if (seen(tmp.x, tmp.z)) return s - SKIP_STEP;
    }
    return 0;
  }

  /** Bỏ chuyến đi dở (rời trường, tới nhanh, ảnh lỗi): Kỳ lân đứng lại, về sàn trống gần nhất. */
  function cancelMove() {
    if (!move) return;
    move = null;
    stopAim();
    stage.cancelPrepare();
    stage.setFreeWalk(false);
    stage.setArrowsVisible(true);
    explore.setFrozen(false);
    pillTimer = 0;
  }

  function updateMove(delta) {
    const m = move;
    // Thời gian còn lại của khung hình: pha nào xong giữa khung thì pha sau đi tiếp phần còn lại (không bước đôi);
    // camera chỉ tính một lần mỗi khung, theo pha cuối cùng.
    let dt = delta;
    if (m.phase === 'turn') {
      // Quay người về hướng đi bằng những bước nhỏ (camera quay theo) rồi mới bước đi.
      m.t += dt;
      setLocal(m.path.points[0].x, m.path.points[0].z);
      const left = turnInPlace(m.face, dt);
      if (left > TURN_WALK && m.t < TURN_MAX_SEC) {
        aimWalk(delta, m);
        return;
      }
      m.phase = 'walk';
    }
    if (m.phase === 'walk') {
      // Đi từng bước tới cửa / chân cầu thang (tăng tốc dần; ảnh chưa tải xong thì đi chậm lại để dừng êm ở cửa), vòng
      // quanh camera nếu cửa ở phía sau; camera dõi theo, hướng về phía cửa, phóng to dần khi Kỳ lân đi xa.
      const v = stepSpeed(m, limitAt(m.limits, m.path.total, m.s), m.ready ? null : m.path.total - m.s, dt);
      const room = m.path.total - m.s;
      const step = v * dt;
      const moved = Math.min(room, step);
      m.s += moved;
      const face = pathAt(m.path, m.s, tmp);
      setLocal(tmp.x, tmp.z);
      if (m.path.total > 0.05) turnMascot(face, dt);
      walkFx(v, moved);
      if (step < room) {
        aimWalk(delta, m);
        return;
      }
      dt = step > 0 ? dt * (1 - room / step) : dt;
      m.phase = 'wait';
      m.waitStart = performance.now();
    }
    if (m.phase === 'wait') {
      if (!m.ready) {
        // Ảnh nơi tới chưa tải xong: đứng chờ ở cửa.
        m.v = 0;
        turnInPlace(yawToRotation(m.exit.yaw), dt);
        aimAtMascot(delta);
        const waited = performance.now() - m.waitStart;
        if ((m.load.failed() && waited > LOAD_FAIL_GRACE_MS) || waited > LOAD_TIMEOUT_MS) {
          cancelMove();
          showToast('Chưa tải được ảnh của nơi này. Kiểm tra mạng rồi thử lại nhé!', { type: 'warn', icon: '🏫' });
        } else if (!m.slow && waited > SLOW_LOAD_MS) {
          m.slow = true;
          pill.set('⏳ Đang tải ảnh…');
        }
        return;
      }
      m.phase = 'through';
      m.t = 0;
      sfx.whoosh();
      if (m.plan.climb) {
        const to = SCHOOL_SPOTS[m.target];
        pill.set(`${m.plan.climb > 0 ? '⬆️ Đang lên' : '⬇️ Đang xuống'} ${floorName(to.floor)}…`);
      } else if (m.slow) {
        refreshPill();
      }
    }
    if (m.phase === 'through') {
      // Nửa đầu: Kỳ lân bước qua ngưỡng cửa (cầu thang: lên / xuống bậc theo quãng đã đi), ảnh nơi tới hiện dần đều,
      // camera đẩy tới.
      const stairs = m.plan.climb !== 0;
      m.t += dt;
      const v = stepSpeed(m, m.speed, null, dt);
      m.d += v * dt;
      const k = Math.min(1, stairs ? m.d / STAIR_RUN : m.t / THROUGH_SEC);
      const p = polar(m.exit.yaw, m.exit.r + m.d);
      setLocal(p.x, p.z, stairs ? m.plan.climb * STAIR_RISE * k : 0);
      turnMascot(yawToRotation(m.exit.yaw), dt);
      walkFx(v, v * dt);
      stage.fadeIn(smooth(0.5 * k), m.plan.align);
      aimAtMascot(delta, lerp(1, THROUGH_ZOOM, smooth(k)));
      if (k >= 1) swapToTarget();
      return;
    }
    if (m.phase === 'arrive') {
      // Nửa sau: đã ở điểm mới, ảnh cũ mờ dần (cùng nhịp nửa đầu); Kỳ lân bước vào từ cửa / cầu thang (hoặc từ sau lưng
      // camera) cùng nhịp đi lúc nãy rồi chậm dần, dừng đúng chỗ đứng.
      m.fade = Math.min(1, m.fade + dt / m.halfSec);
      stage.fadeOut(1 - smooth(0.5 + 0.5 * m.fade));
      const v = stepSpeed(m, m.speed, m.path.total - m.s, dt);
      const moved = Math.min(m.path.total - m.s, v * dt);
      m.s += moved;
      const face = pathAt(m.path, m.s, tmp);
      // Còn trên cầu thang (đoạn đầu đường vào) → thấp / cao hơn sàn, tới mặt sàn thì bằng.
      const lift = m.span > 0 ? m.plan.entry.y * clamp(1 - m.s / m.span, 0, 1) : 0;
      setLocal(tmp.x, tmp.z, lift);
      if (m.s < m.path.total) {
        turnMascot(face, dt);
        walkFx(v, moved);
      } else if (m.fade < 1) {
        turnInPlace(faceCameraYaw(), dt);
      } else {
        m.phase = 'settle';
        m.t = 0;
        refreshPill();
      }
      if (m.phase === 'arrive') {
        if (m.plan.lookBack) {
          aimAtMascot(delta);
        } else {
          const f = frameFor(m.restX, m.restZ, 0);
          aim(delta, f.yaw, f.pitch, f.zoom);
        }
        return;
      }
    }
    // Tới chỗ đứng: quay mặt về phía camera bằng những bước nhỏ rồi cho điều khiển (camera lướt nốt cho êm).
    m.t += dt;
    const left = turnInPlace(faceCameraYaw(), dt);
    aimAtMascot(delta);
    if (m.t >= SETTLE_MIN_SEC && (left <= TURN_DONE || m.t >= TURN_MAX_SEC)) finishMove();
  }

  /** Giữa lúc qua cửa: sang hẳn điểm mới (ảnh, camera, Kỳ lân); Kỳ lân bắt đầu bước vào. */
  function swapToTarget() {
    const m = move;
    const look = world.getLook();
    const fromId = SCHOOL_SPOTS[current].id;
    stage.swap(m.plan.align, 0.5);
    world.setLookEye(stage.eye(m.target));
    world.setLook(look.yaw + m.plan.align, look.pitch);
    arriveAt(m.target);
    const { entry, rest } = m.plan;
    // r âm (đi tiếp): bắt đầu ngay sau lưng hướng camera đang nhìn — ngoài khung hình, rồi bước ra phía trước.
    const from = entry.r < 0 ? polar(look.yaw + m.plan.align, entry.r) : polar(entry.yaw, entry.r);
    const to = polar(rest.yaw, rest.r);
    m.path = makePath([from, to]);
    m.s = 0;
    m.halfSec = clamp(m.t, FADE_HALF_MIN, FADE_HALF_MAX);
    m.span = entry.y ? Math.min(STAIR_RUN, m.path.total) : 0;
    m.restX = to.x;
    m.restZ = to.z;
    m.phase = 'arrive';
    m.fade = 0;
    if (!m.plan.climb) refreshPill();
    const o = spotOrigin(current);
    explore.teleport(o.x + from.x, o.z + from.z);
    setLocal(from.x, from.z, entry.y);
    placePickups(segmentSamples(from, to));
    mascot.object.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
    cameFrom = { id: fromId, x: o.x + to.x, z: o.z + to.z };
  }

  function finishMove() {
    move = null;
    glide = true;
    cooldown = ARRIVE_COOLDOWN;
    pillTimer = 0;
    stage.setFreeWalk(false);
    stage.setArrowsVisible(true);
    explore.setFrozen(false);
  }

  // ── Đứng trong một điểm: camera theo Kỳ lân, lối ra gần nhất, ghi Sổ tay ──
  function followMascot(delta) {
    const look = world.getLook();
    if (!look || explore.speed() < PUSH_SPEED || performance.now() - world.lookInputAt() < FOLLOW_PAUSE_MS) return;
    const o = spotOrigin(current);
    const dx = player.x - o.x;
    const dz = player.z - o.z;
    if (Math.hypot(dx, dz) < FRAME_MIN_R) return;
    const f = frameFor(dx, dz, 0);
    const diff = angleDiff(f.yaw, look.yaw);
    const excess = Math.abs(diff) - Math.min(FOLLOW_DEADZONE, FOLLOW_EDGE * halfWidthFov(look.fov));
    const k = Math.min(1, delta * FOLLOW_SPEED);
    const yaw = excess > 0 ? look.yaw + Math.sign(diff) * excess * k : look.yaw;
    world.setLook(yaw, look.pitch + (f.pitch - look.pitch) * k);
    world.setLookAutoZoom(look.autoZoom + (f.zoom - look.autoZoom) * k);
  }

  function updateLinks() {
    const spot = SCHOOL_SPOTS[current];
    const o = spotOrigin(current);
    const dx = player.x - o.x;
    const dz = player.z - o.z;
    const r = Math.hypot(dx, dz);
    const at = dirToYaw(dx, dz);
    if (cameFrom && Math.hypot(player.x - cameFrom.x, player.z - cameFrom.z) >= BACK_CLEAR) cameFrom = null;
    let best = -1;
    let bestDiff = PROMPT_ANGLE;
    if (r >= PROMPT_MIN_R) {
      for (let i = 0; i < links.length; i++) {
        if (links[i].to === cameFrom?.id) continue;
        const diff = Math.abs(angleDiff(exits[i].yaw, at));
        if (diff < bestDiff) {
          best = i;
          bestDiff = diff;
        }
      }
    }
    const link = links[best] ?? null;
    const to = link?.to ?? null;
    if (to !== focusedTo) {
      focusedTo = to;
      stage.focusArrow(to);
      if (link) stage.prefetch(spotIndex(link.to));
    }
    if (!link || isSheetOpen() || isDialogOpen()) {
      hideInteract(SOURCE);
      return;
    }
    // Nút nổi chỉ ghi tên nơi tới (biểu tượng ⬆️ / ⬇️ cho biết lên / xuống lầu; huy hiệu đang sáng ghi đủ "Lên Tầng 2").
    const { icon, name } = linkLabel(spot, spotById(link.to));
    showInteract({ source: SOURCE, key: `${spot.id}>${link.to}`, icon, label: name, onClick: () => go(link) });
    // Tự đi tới sát lối ra (hoặc chạm mép sàn trống) về phía mũi tên, mặt hướng ra cửa, vẫn bấm đi → bước qua.
    const reach = Math.min(exits[best].r, freeRadius(current, at)) - EXIT_REACH;
    const pushing = explore.speed() >= PUSH_SPEED && Math.abs(angleDiff(facingYaw(), exits[best].yaw)) <= TRIGGER_FACING;
    if (cooldown <= 0 && r >= reach && bestDiff <= TRIGGER_ANGLE && pushing) go(link);
  }

  // ── Ghi Sổ tay (máy chủ chặn hai nơi mới quá sát nhau → xếp hàng) ─────
  const queue = [];
  const queued = new Set();
  const failed = new Set();
  let claiming = false;
  let claimTimer = null;
  let lastClaimAt = 0;

  function updateDwell(delta) {
    dwell += delta;
    if (dwell < DWELL_SEC) return;
    const spot = SCHOOL_SPOTS[current];
    if (!greeted.has(spot.id)) {
      // Đứng lại ngắm một chút → Kỳ lân giới thiệu nơi này (như bạn học sinh dẫn bạn mới đi tham quan).
      greeted.add(spot.id);
      const line = guideLine(spot);
      if (line && !isSheetOpen() && !isDialogOpen()) say(line);
    }
    if (spot.visit === false || visited.has(spot.id) || queued.has(spot.id) || failed.has(spot.id)) return;
    queued.add(spot.id);
    queue.push(spot);
    pumpClaims();
  }

  function pumpClaims() {
    if (claiming || claimTimer || !queue.length) return;
    const wait = lastClaimAt + CLAIM_GAP_MS - Date.now();
    if (wait > 0) {
      claimTimer = setTimeout(() => {
        claimTimer = null;
        pumpClaims();
      }, wait);
      return;
    }
    claim(queue.shift());
  }

  async function claim(spot) {
    claiming = true;
    lastClaimAt = Date.now();
    try {
      const result = await visitSchoolRoom(spot.id);
      visited.add(spot.id);
      queued.delete(spot.id);
      if (result) celebrate(spot, result).catch(() => {});
    } catch (err) {
      if (String(err?.message ?? err).includes('school_too_fast')) {
        queue.unshift(spot); // thử lại sau
      } else {
        queued.delete(spot.id);
        failed.add(spot.id);
        showToast(friendlyError(err), { type: 'warn', icon: '📒' });
      }
    } finally {
      claiming = false;
      pumpClaims();
    }
  }

  async function celebrate(spot, result) {
    sfx.gift();
    const area = result.area ? SCHOOL_AREAS.find((a) => a.id === result.area) : null;
    if (result.all || area) {
      const color = result.all ? ALL_DONE_COLOR : area.color;
      rewards.celebrate(color);
      fx.pillar(player, color);
      say(result.all ? 'Bạn đã đi hết Trường VA! Kỳ lân thật chăm học 🎓🎉' : `Đã ghé hết ${area.icon} ${area.name}! 🎉`);
    } else if (!move) {
      mascot.emote('happy');
    }
    await rewards.announce(result.reward, `📒 ${spot.name} (${result.visited}/${result.total})`);
  }

  // ── Sổ tay (album ảnh) & bản đồ tầng ─────────────────────────────────
  function openNotebook() {
    const here = inside ? SCHOOL_SPOTS[current]?.id : null;
    const areas = SCHOOL_AREAS.map((area) => ({
      ...area,
      spots: SCHOOL_SPOTS.filter((s) => s.visit !== false && s.area === area.id).map((s) => ({
        id: s.id,
        name: s.name,
        place: spotPlace(s),
        thumb: thumbUrl(s),
        fallback: faceUrl(s),
        visited: visited.has(s.id),
        current: s.id === here,
      })),
    }));
    openSchoolNotebook({
      areas, visited: countVisited(), total: SCHOOL_VISIT_ROOMS.length, reward: SCHOOL, inSchool: inside,
      onGo: () => enter(), onTravel: (id) => enter(id), onClose: unfocusPanel,
    });
    // Gọi sau khi mở: mở bảng mới sẽ đóng bảng cũ (và onClose của nó).
    world.setPanelFocus(true);
  }

  function openMap() {
    const here = inside ? SCHOOL_SPOTS[current] : null;
    const maps = SCHOOL_MAPS.map((m) => {
      const list = SCHOOL_SPOTS.filter((s) => s.map === m.id && (s.visit !== false || s.id === here?.id));
      const counted = list.filter((s) => s.visit !== false);
      return {
        id: m.id,
        title: `${m.building} · ${m.name}`,
        image: mapImageUrl(m),
        w: m.w,
        h: m.h,
        done: counted.filter((s) => visited.has(s.id)).length,
        total: counted.length,
        spots: list.map((s) => ({ id: s.id, name: s.name, x: s.x, y: s.y, color: AREA_COLOR[s.area] ?? OTHER_COLOR, visited: visited.has(s.id), current: s.id === here?.id })),
      };
    });
    openSchoolMap({ maps, initial: (here ?? spotById(lastSpot))?.map ?? null, onTravel: (id) => enter(id), onClose: unfocusPanel });
    world.setPanelFocus(true);
  }

  /** Đóng Sổ tay / bản đồ: khung hình về giữa (lúc mở, khung hình dịch sang trái cho bảng bên phải khỏi che Kỳ lân). */
  function unfocusPanel() {
    world.setPanelFocus(false);
  }

  const mapSpots = new Map(SCHOOL_MAPS.map((m) => [m.id, SCHOOL_SPOTS.filter((s) => s.map === m.id && s.visit !== false)]));

  /** Dữ liệu bản đồ nhỏ khi ở trong trường: ảnh sơ đồ tầng, các điểm, mình (kèm hướng nhìn), bạn bè cùng tầng. */
  function minimapData(peers) {
    if (!inside || current < 0) return null;
    const spot = SCHOOL_SPOTS[current];
    const map = mapById(spot.map);
    const look = world.getLook();
    const fov = look ? 2 * halfWidthFov(look.fov) : 0;
    return {
      image: mapImageUrl(map, SCHOOL_TOUR.MAP_LEVEL_SMALL),
      w: map.w,
      h: map.h,
      spots: mapSpots.get(map.id).map((s) => ({ x: s.x, y: s.y, color: AREA_COLOR[s.area] ?? OTHER_COLOR, visited: visited.has(s.id) })),
      me: { x: spot.x, y: spot.y, bearing: spot.north == null || !look ? null : spot.north + look.yaw, fov },
      peers: peers
        .map((p) => SCHOOL_SPOTS[spotIndexAt(p.x, p.z)])
        .filter((s) => s?.map === spot.map)
        .map((s) => ({ x: s.x, y: s.y })),
    };
  }

  // Câu hỏi dọc đường (đủ 100 m) trong trường: không hỏi giữa lúc đang đi / bước qua cửa — chờ Kỳ lân đứng lại ở một
  // nơi, giới thiệu xong nơi đó rồi mới hỏi.
  explore.setQuestionGate(() => !inside || (!busy && !move && dwell >= QUESTION_AFTER_SEC));

  // ── Mỗi khung hình ───────────────────────────────────────────────────
  function update(delta, elapsed) {
    stepSound = false;
    if (!turned) turning.velocity = 0;
    turned = false;
    stage.update(delta, elapsed, world.camera, player);
    if (!inside || busy) return;
    if (!inSchool(player.x, player.z)) {
      // Bị đưa ra ngoài trường (nút 🏠, tới chỗ bạn trên đảo…) → tắt chế độ ảnh 360°.
      leave({ silent: true, teleport: false });
      return;
    }
    if (move) {
      updateMove(delta);
      return;
    }
    cooldown -= delta;
    if (glide) glideCamera(delta);
    else followMascot(delta);
    updateLinks();
    updateDwell(delta);
    pillTimer -= delta;
    if (pillTimer > 0) return;
    pillTimer = PILL_SEC;
    refreshPill();
  }

  // Chỉ khi chạy `npm run dev`: hỗ trợ kiểm thử tự động (không có trong bản build).
  if (import.meta.env.DEV) {
    window.__kltSchool = {
      enter: (id) => enter(id),
      leave: () => leave(),
      go: (to) => {
        const link = links.find((l) => l.to === to);
        if (link) go(link);
        return Boolean(link);
      },
      state: () => ({
        inside,
        busy,
        spot: SCHOOL_SPOTS[current]?.id ?? null,
        phase: move?.phase ?? null,
        to: move?.link.to ?? null,
        lookBack: move?.plan.lookBack ?? null,
        links: links.map((l) => l.to),
        visited: [...visited],
        dwell,
      }),
    };
  }

  return {
    update,
    inSchool: () => inside,
    /** Kỳ lân người khác có hiện không: trong trường chỉ thấy người cùng điểm (cùng ảnh); trên đảo không thấy người trong trường. */
    peerVisible(pos) {
      const there = inSchool(pos.x, pos.z);
      return inside ? there && spotIndexAt(pos.x, pos.z) === current : !there;
    },
    minimap: minimapData,
    openMap,
    /**
     * "Tới chỗ bạn": bạn ở trong trường → tới đúng điểm của bạn (true); bạn ở trên đảo → rời trường nếu đang ở trong (false,
     * nơi gọi tự dịch chuyển tới cạnh bạn).
     */
    goTo(x, z) {
      if (inSchool(x, z)) {
        const i = spotIndexAt(x, z);
        if (i >= 0) enter(SCHOOL_SPOTS[i].id, { near: { x, z } });
        return true;
      }
      if (inside) leave({ silent: true, teleport: false });
      return false;
    },
    enter: () => enter(),
    /** Tiến độ Sổ tay và nơi sẽ tới khi vào trường (nơi đứng lần trước, lần đầu là cổng trường) — cho màn chọn nơi đi. */
    progress() {
      const spot = spotById(lastSpot) ?? spotById(SCHOOL_START);
      return {
        visited: countVisited(),
        total: SCHOOL_VISIT_ROOMS.length,
        resume: { name: spot.name, place: spotPlace(spot), start: spot.id === SCHOOL_START },
      };
    },
  };
}
