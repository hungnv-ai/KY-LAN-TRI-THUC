/**
 * Khung các nút / bảng nổi luôn có trên màn hình — bảng hạng, Xu, thanh Khám phá, bản đồ nhỏ, cột nút bên phải, thanh
 * điều hướng, cần điều khiển, nút hành động — để vật vẽ trong cảnh 3D khỏi nằm khuất dưới chúng (vd huy hiệu mũi tên
 * trong Trường VA). Bảng trượt, hộp thoại, bong bóng thoại, toast chỉ hiện thoáng qua nên không tính.
 */

/** Các nút / bảng nổi cần né (bộ chọn CSS). */
const SELECTORS = ['#rank-card', '#hud > .pills', '.explore-bar', '.minimap', '#quick-actions', '.nav', '#joystick', '.interact-btn'];
/** Đo lại sau mỗi chừng này ms (đo mỗi khung hình thì trình duyệt phải tính lại bố cục trang liên tục). */
const MEASURE_EVERY_MS = 250;
/**
 * Khung xê dịch không quá chừng này (px, vd nút hành động nhấp nhô) thì gộp vào số đo cũ (khung phủ cả tầm nhấp nhô) —
 * vật né không rung theo, cũng không lấn vào lúc nút nhô lên.
 */
const JITTER_PX = 6;

/** Số đo gần nhất của từng bộ chọn (dùng lại, khỏi tạo object mới mỗi lần đo). */
const measured = SELECTORS.map(() => ({ left: 0, top: 0, right: 0, bottom: 0, shown: false }));
/** Các khung đang hiện (trả về cho nơi gọi, dùng lại giữa các lần gọi). */
const shown = [];
let measuredAt = -Infinity;

/**
 * Phần tử đang chạy hiệu ứng ngắn (nảy lên khi được cộng điểm, bật ra lúc hiện, chuyển cảnh): khung lúc này chưa phải
 * chỗ thật của nó. Hiệu ứng lặp mãi (nút hành động nhấp nhô) không tính — gộp vào khung như xê dịch nhỏ.
 */
function animating(el) {
  if (typeof el.getAnimations !== 'function') return false;
  for (const a of el.getAnimations()) {
    if (a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity) return true;
  }
  return false;
}

/** Hai số đo lệch nhau quá JITTER_PX ở một cạnh nào đó. */
function moved(rect, r) {
  return (
    Math.abs(r.left - rect.left) > JITTER_PX ||
    Math.abs(r.top - rect.top) > JITTER_PX ||
    Math.abs(r.right - rect.right) > JITTER_PX ||
    Math.abs(r.bottom - rect.bottom) > JITTER_PX
  );
}

/**
 * Khung (px, toạ độ cửa sổ) các nút / bảng nổi đang hiện. Gọi mỗi khung hình được: chỉ đo lại sau MEASURE_EVERY_MS;
 * màn chào / màn chọn nơi đi (giao diện đang ẩn) thì không có khung nào.
 * @returns {{ left: number, top: number, right: number, bottom: number }[]} mảng dùng lại giữa các lần gọi — đừng giữ lâu
 */
export function hudRects() {
  const now = performance.now();
  if (now - measuredAt < MEASURE_EVERY_MS) return shown;
  measuredAt = now;
  shown.length = 0;
  const hidden = document.body.classList.contains('is-intro');
  for (let i = 0; i < SELECTORS.length; i++) {
    const rect = measured[i];
    const el = hidden ? null : document.querySelector(SELECTORS[i]);
    const r = el && !el.hidden ? el.getBoundingClientRect() : null;
    if (!r || r.width < 1 || r.height < 1) {
      rect.shown = false;
      continue;
    }
    // Đang nảy / bật ra: giữ số đo cũ (vừa hiện thì chờ hiệu ứng xong mới tính) — vật né không giật theo.
    if (animating(el)) {
      if (rect.shown) shown.push(rect);
      continue;
    }
    if (!rect.shown || moved(rect, r)) {
      rect.left = r.left;
      rect.top = r.top;
      rect.right = r.right;
      rect.bottom = r.bottom;
    } else {
      rect.left = Math.min(rect.left, r.left);
      rect.top = Math.min(rect.top, r.top);
      rect.right = Math.max(rect.right, r.right);
      rect.bottom = Math.max(rect.bottom, r.bottom);
    }
    rect.shown = true;
    shown.push(rect);
  }
  return shown;
}
