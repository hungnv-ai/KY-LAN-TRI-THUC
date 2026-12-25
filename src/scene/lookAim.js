import { EYE_HEIGHT, angleDiff, dirToYaw } from './schoolLayout.js';

/**
 * Khung hình & camera êm khi nhìn quanh ảnh 360° (Trường VA) — logic thuần, không Three.js / DOM: camera đứng tại chỗ máy chụp,
 * chỉ quay / cúi / phóng để Kỳ lân luôn nằm gọn trong khung.
 */

/** Giữa người Kỳ lân cao chừng này trên sàn; camera nhìn cao hơn Kỳ lân FRAME_LIFT độ (Kỳ lân ở nửa dưới màn hình). */
const MASCOT_MID_Y = 1.3;
const FRAME_LIFT = 12;
/** Kỳ lân sát camera hơn chừng này (đơn vị) thì tính như ở chừng này. */
export const FRAME_MIN_R = 1.2;
const PITCH_MIN = -55;
const PITCH_MAX = 6;
/** Kỳ lân xa hơn ZOOM_REF (đơn vị) thì camera phóng to dần cho thấy rõ, hẹp nhất tới ZOOM_MIN. */
const ZOOM_REF = 6.8;
const ZOOM_MIN = 0.6;
/**
 * Camera tự quay / cúi / phóng như lò xo (tăng tốc rồi dừng êm, không giật) với tần số AIM_OMEGA (1/giây); quay nhanh nhất
 * AIM_MAX_YAW, cúi nhanh nhất AIM_MAX_PITCH (độ/giây); lúc bắt đầu quay tăng tốc nhiều nhất AIM_MAX_ACCEL (độ/giây²) cho nhẹ
 * nhàng; mỗi bước tính tối đa AIM_MAX_DT giây.
 */
const AIM_OMEGA = 4.5;
const AIM_MAX_YAW = 90;
const AIM_MAX_PITCH = 60;
const AIM_MAX_ACCEL = 280;
const AIM_MAX_DT = 0.04;
const DEG = Math.PI / 180;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * Hướng nhìn để thấy rõ Kỳ lân ở (dx, dz) — tính từ chỗ đặt máy chụp —, cao `lift` so với sàn: quay về phía nó, cúi vừa đủ,
 * phóng to khi ở xa.
 * @param {number} dx
 * @param {number} dz
 * @param {number} lift
 * @param {{ yaw: number, pitch: number, zoom: number }} out
 */
export function frameFor(dx, dz, lift, out) {
  const r = Math.max(Math.hypot(dx, dz), FRAME_MIN_R);
  out.zoom = clamp(ZOOM_REF / r, ZOOM_MIN, 1);
  out.pitch = clamp(-Math.atan2(EYE_HEIGHT - lift - MASCOT_MID_Y, r) / DEG + FRAME_LIFT * out.zoom, PITCH_MIN, PITCH_MAX);
  out.yaw = dirToYaw(dx, dz);
  return out;
}

/**
 * Nửa góc nhìn ngang (độ) khi góc nhìn dọc là `fov`.
 * @param {number} fov độ
 * @param {number} aspect ngang / cao của khung hình
 */
export function halfWidthFov(fov, aspect) {
  return Math.atan(Math.tan((fov * DEG) / 2) * aspect) / DEG;
}

/** Hướng nhìn đang tự quay: `yaw`, `pitch` (độ), `zoom` (nhân góc nhìn) và vận tốc của từng thứ (mỗi giây). */
export function createAim() {
  return { yaw: 0, pitch: 0, zoom: 1, vYaw: 0, vPitch: 0, vZoom: 0 };
}

/** Camera đứng yên tại hướng đang nhìn. @param {ReturnType<typeof createAim>} aim */
export function stopAim(aim) {
  aim.vYaw = 0;
  aim.vPitch = 0;
  aim.vZoom = 0;
}

/** Gia tốc lò xo kéo góc còn lệch `gap` về 0 khi đang quay `v`; đang nhanh lên thì không quá AIM_MAX_ACCEL. */
function pull(gap, v) {
  const a = AIM_OMEGA * AIM_OMEGA * gap - 2 * AIM_OMEGA * v;
  return a * v >= 0 ? clamp(a, -AIM_MAX_ACCEL, AIM_MAX_ACCEL) : a;
}

/**
 * Quay / cúi / phóng một bước tới hướng mong muốn `goal` như lò xo: tăng tốc dần, chậm dần khi gần tới, không giật kể cả khi
 * hướng mong muốn đổi đột ngột.
 * @param {ReturnType<typeof createAim>} aim
 * @param {{ yaw: number, pitch: number, zoom: number }} goal
 * @param {number} delta giây
 */
export function stepAim(aim, goal, delta) {
  const w = AIM_OMEGA;
  const steps = Math.min(4, Math.max(1, Math.ceil(delta / AIM_MAX_DT)));
  const dt = delta / steps;
  for (let i = 0; i < steps; i++) {
    aim.vYaw = clamp(aim.vYaw + pull(angleDiff(goal.yaw, aim.yaw), aim.vYaw) * dt, -AIM_MAX_YAW, AIM_MAX_YAW);
    aim.vPitch = clamp(aim.vPitch + pull(goal.pitch - aim.pitch, aim.vPitch) * dt, -AIM_MAX_PITCH, AIM_MAX_PITCH);
    aim.vZoom += (w * w * (goal.zoom - aim.zoom) - 2 * w * aim.vZoom) * dt;
    aim.yaw += aim.vYaw * dt;
    aim.pitch += aim.vPitch * dt;
    aim.zoom += aim.vZoom * dt;
  }
}
