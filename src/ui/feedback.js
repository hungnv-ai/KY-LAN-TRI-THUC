import { h } from './dom.js';

/**
 * Phản hồi nhanh cho người chơi: toast góc phải, hộp thoại xác nhận, hộp thoại chúc mừng,
 * bong bóng lời thoại của Kỳ lân.
 */

const toastRoot = document.getElementById('toasts');
const dialogRoot = document.getElementById('dialog-root');
const speechEl = document.getElementById('speech');

const TOAST_MS = 2800;
const SPEECH_MS = 5000;
/** Mép dưới bong bóng thoại không cao hơn chừng này (px) — chừa chỗ cho thanh HUD. */
const SPEECH_MIN_BOTTOM = 90;
/** Bong bóng thoại cùng cột với toast đang hiện → nằm ngay dưới toast, cách chừng này (px), đọc được trọn lời. */
const SPEECH_TOAST_GAP = 8;
/** Tốc độ bong bóng trượt xuống / về chỗ khi toast hiện / biến mất (1/giây, càng lớn càng nhanh). */
const SPEECH_SLIDE_RATE = 12;

/** Vùng các toast đang hiện trên màn hình (px), null khi không có — bong bóng thoại tránh vùng này. */
let toastLane = null;

/** Đo lại vùng toast (khi thêm / bớt toast — không đo mỗi frame). */
function measureToasts() {
  if (!toastRoot.childElementCount) {
    toastLane = null;
    return;
  }
  const rect = toastRoot.getBoundingClientRect();
  toastLane = { left: rect.left, right: rect.right, bottom: rect.bottom };
}

/**
 * @param {string} message
 * @param {{ type?: 'info' | 'success' | 'warn', icon?: string }} [options]
 */
export function showToast(message, { type = 'info', icon = '' } = {}) {
  const toast = h('div', { class: `toast ${type}`, role: 'status' }, icon && h('span', { 'aria-hidden': 'true' }, icon), message);
  toastRoot.append(toast);
  measureToasts();
  setTimeout(() => {
    toast.classList.add('leaving');
    setTimeout(() => {
      toast.remove();
      measureToasts();
    }, 300);
  }, TOAST_MS);
}

/**
 * Hộp thoại xác nhận (dùng trước khi tiêu Xu).
 *
 * @param {{ icon?: string, title: string, message: string, confirmText?: string, cancelText?: string }} options
 * @returns {Promise<boolean>}
 */
export function confirmDialog({ icon = '❓', title, message, confirmText = 'Đồng ý', cancelText = 'Huỷ' }) {
  return new Promise((resolve) => {
    const close = (result) => {
      dialog.remove();
      document.removeEventListener('keydown', onKey);
      resolve(result);
    };
    const onKey = (e) => e.key === 'Escape' && close(false);

    const confirmBtn = h('button', { class: 'btn', type: 'button', onclick: () => close(true) }, confirmText);
    const dialog = h(
      'div',
      { class: 'dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'dlg-title' },
      h('div', { class: 'sheet-backdrop', onclick: () => close(false) }),
      h(
        'div',
        { class: 'dialog-card' },
        h('div', { class: 'big-emoji', 'aria-hidden': 'true' }, icon),
        h('h2', { class: 'dialog-title', id: 'dlg-title' }, title),
        h('p', { class: 'muted' }, message),
        h(
          'div',
          { class: 'dialog-actions' },
          h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => close(false) }, cancelText),
          confirmBtn,
        ),
      ),
    );
    dialogRoot.append(dialog);
    document.addEventListener('keydown', onKey);
    confirmBtn.focus();
  });
}

/**
 * Hộp thoại chúc mừng (lên hạng…).
 *
 * @param {{ icon: string, title: string, message: string, buttonText?: string }} options
 * @returns {Promise<void>}
 */
export function celebrateDialog({ icon, title, message, buttonText = 'Tuyệt vời!' }) {
  return new Promise((resolve) => {
    const close = () => {
      dialog.remove();
      resolve();
    };
    const okBtn = h('button', { class: 'btn btn-block', type: 'button', onclick: close }, buttonText);
    const dialog = h(
      'div',
      { class: 'dialog celebrate', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'cel-title' },
      h('div', { class: 'sheet-backdrop', onclick: close }),
      h(
        'div',
        { class: 'dialog-card' },
        h('div', { class: 'big-emoji', 'aria-hidden': 'true' }, icon),
        h('h2', { class: 'dialog-title', id: 'cel-title' }, title),
        h('p', { class: 'muted' }, message),
        h('div', { class: 'dialog-actions single' }, okBtn),
      ),
    );
    dialogRoot.append(dialog);
    okBtn.focus();
  });
}

let speechTimer = 0;
/** Cỡ bong bóng (px), đo khi đổi lời. */
let speechW = 0;
let speechH = 0;
/** Đang đẩy bong bóng xuống bao nhiêu px (tránh toast), lần đặt vị trí trước (ms), lần đặt đầu sau khi hiện. */
let speechPush = 0;
let speechAt = 0;
let speechSnap = false;

/**
 * Hiện lời thoại phía trên đầu Kỳ lân.
 *
 * @param {string} text
 */
export function say(text) {
  speechSnap ||= speechEl.hidden; // vừa hiện: đặt ngay đúng chỗ, không trượt
  speechEl.textContent = text;
  speechEl.hidden = false;
  speechW = speechEl.offsetWidth;
  speechH = speechEl.offsetHeight;
  clearTimeout(speechTimer);
  speechTimer = setTimeout(() => (speechEl.hidden = true), SPEECH_MS);
}

/** Cất bong bóng thoại đang hiện (vd Kỳ lân vừa bước sang phòng khác). */
export function hush() {
  clearTimeout(speechTimer);
  speechEl.hidden = true;
}

/**
 * Cập nhật vị trí bong bóng theo toạ độ màn hình của đầu Kỳ lân (gọi mỗi frame). Toast đang hiện cùng cột (điện thoại:
 * toast trải ngang màn hình) thì bong bóng trượt xuống dưới toast — toast nằm trên, sẽ che mất mấy dòng đầu lời thoại.
 *
 * @param {number} x px
 * @param {number} y px — mép dưới bong bóng
 */
export function setSpeechAnchor(x, y) {
  if (speechEl.hidden) return;
  const bottom = Math.max(SPEECH_MIN_BOTTOM, y);
  const lane = toastLane;
  const blocked = lane && x + speechW / 2 > lane.left && x - speechW / 2 < lane.right;
  const target = blocked ? Math.max(0, lane.bottom + SPEECH_TOAST_GAP + speechH - bottom) : 0;
  const now = performance.now();
  if (speechSnap) {
    speechPush = target;
    speechSnap = false;
  } else {
    const dt = Math.min(0.1, (now - speechAt) / 1000);
    speechPush += (target - speechPush) * (1 - Math.exp(-SPEECH_SLIDE_RATE * dt));
  }
  speechAt = now;
  speechEl.style.left = `${x}px`;
  speechEl.style.top = `${bottom + speechPush}px`;
}

/** @returns {boolean} đang có hộp thoại (xác nhận / chúc mừng) mở */
export function isDialogOpen() {
  return dialogRoot.childElementCount > 0;
}

/**
 * Hộp thoại tuỳ biến (ảnh chụp, thiệp…): tự gắn nền mờ, đóng bằng Esc/bấm nền.
 *
 * @param {{ className?: string, labelledBy?: string, children: (Node | string)[], onClose?: () => void }} options
 * @returns {() => void} hàm đóng hộp thoại
 */
export function openCustomDialog({ className = '', labelledBy, children, onClose }) {
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    dialog.remove();
    document.removeEventListener('keydown', onKey);
    onClose?.();
  };
  const onKey = (e) => e.key === 'Escape' && close();
  const dialog = h(
    'div',
    { class: `dialog ${className}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': labelledBy },
    h('div', { class: 'sheet-backdrop', onclick: close }),
    h('div', { class: 'dialog-card' }, ...children),
  );
  dialogRoot.append(dialog);
  document.addEventListener('keydown', onKey);
  return close;
}
