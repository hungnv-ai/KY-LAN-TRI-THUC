/**
 * Lò xo tắt dần tới hạn: đuổi theo đích êm cả lúc bắt đầu lẫn lúc dừng, không nảy quá đích. Dùng cho chuyển động cần
 * uyển chuyển (nhịp bước, quay người, nghiêng người). Tính đúng theo công thức nghiệm nên không phụ thuộc số khung
 * hình mỗi giây.
 */

/**
 * @param {number} [value] giá trị ban đầu
 * @returns {{ value: number, velocity: number }}
 */
export function createSpring(value = 0) {
  return { value, velocity: 0 };
}

/**
 * Đặt thẳng tới `value` và đứng yên ở đó.
 *
 * @param {{ value: number, velocity: number }} spring
 * @param {number} value
 */
export function resetSpring(spring, value) {
  spring.value = value;
  spring.velocity = 0;
}

/**
 * Tiến một bước về phía `target`.
 *
 * @param {{ value: number, velocity: number }} spring
 * @param {number} target
 * @param {number} omega độ nhanh (càng lớn càng nhanh; tới gần đích sau khoảng 4 / omega giây)
 * @param {number} delta giây
 */
export function springTo(spring, target, omega, delta) {
  const decay = Math.exp(-omega * delta);
  const x = spring.value - target;
  const v = (spring.velocity + omega * x) * delta;
  spring.value = target + (x + v) * decay;
  spring.velocity = (spring.velocity - omega * v) * decay;
}

/**
 * Quay góc `current` (radian) một bước về hướng `target` theo chiều ngắn nhất. Nơi khác vừa đặt lại góc (khác giá trị
 * lần trước) thì bắt đầu quay từ đứng yên.
 *
 * @param {{ value: number, velocity: number }} spring
 * @param {number} current góc hiện tại
 * @param {number} target hướng cần quay tới
 * @param {number} omega
 * @param {number} delta giây
 * @returns {number} góc mới
 */
export function turnTo(spring, current, target, omega, delta) {
  if (spring.value !== current) resetSpring(spring, current);
  springTo(spring, current + Math.atan2(Math.sin(target - current), Math.cos(target - current)), omega, delta);
  return spring.value;
}
