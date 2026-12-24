import * as THREE from 'three';

/**
 * Vật cao mảnh (cây nêu…) tự mờ đi khi đứng chắn giữa camera và Kỳ lân, đi qua rồi thì rõ lại.
 */

/** Độ rõ còn lại khi đang chắn (vẫn thấy lờ mờ là có cây ở đó). */
const FADED_OPACITY = 0.14;
/** Tốc độ mờ / rõ (càng lớn càng nhanh). */
const FADE_SPEED = 7;
/** Nửa bề ngang và độ cao giữa thân Kỳ lân (m). */
const BODY_HALF_WIDTH = 0.9;
const BODY_MID_Y = 1.2;
/** Bắt đầu mờ sớm hơn một chút trước khi thật sự chắn (m). */
const SOFT_EDGE = 0.5;

const spot = new THREE.Vector3();

/**
 * @param {THREE.Object3D} object vật cần mờ (vật liệu của riêng nó, không dùng chung với vật khác)
 * @param {{ x: number, z: number, radius: number, bottom: number, top: number }[]} columns các cột đứng bao quanh vật,
 *   theo toạ độ của `object`
 * @returns {{ update: (delta: number, camera: THREE.Camera, focus: THREE.Vector3) => void }}
 */
export function createSeeThrough(object, columns) {
  const materials = new Set();
  object.traverse((o) => {
    if (o.material) materials.add(o.material);
  });
  for (const m of materials) m.transparent = true;
  let opacity = 1;

  /** Mức chắn 0–1 của một cột đứng trên đường nhìn từ camera tới Kỳ lân. */
  function blocking({ x, z, radius, bottom, top }, camera, focus) {
    object.localToWorld(spot.set(x, 0, z));
    const from = camera.position;
    const dx = focus.x - from.x;
    const dz = focus.z - from.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) return 0;
    const px = spot.x - from.x;
    const pz = spot.z - from.z;
    const t = (px * dx + pz * dz) / (len * len); // 0 = ngay camera, 1 = ngay Kỳ lân
    if (t <= 0 || t >= 1) return 0;
    const half = BODY_HALF_WIDTH * t; // càng gần camera, phần đường nhìn cần chừa càng hẹp
    const sightY = THREE.MathUtils.lerp(from.y, focus.y + BODY_MID_Y, t) - spot.y;
    if (sightY + half < bottom || sightY - half > top) return 0;
    const aside = Math.abs(px * dz - pz * dx) / len;
    return 1 - THREE.MathUtils.smoothstep(aside, half + radius, half + radius + SOFT_EDGE);
  }

  function update(delta, camera, focus) {
    let block = 0;
    for (const column of columns) block = Math.max(block, blocking(column, camera, focus));
    opacity = THREE.MathUtils.damp(opacity, THREE.MathUtils.lerp(1, FADED_OPACITY, block), FADE_SPEED, delta);
    for (const m of materials) m.opacity = opacity;
  }

  return { update };
}
