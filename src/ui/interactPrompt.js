import { h } from './dom.js';

let el = null;
/** Mỗi nguồn (cho thú ăn, đào kho báu…) giữ một lời mời; hiện lời mời có `priority` cao nhất. */
const offers = new Map();
let shown = null;

function ensureEl() {
  if (el) return;
  el = h('button', { class: 'interact-btn', type: 'button', hidden: true });
  el.addEventListener('click', () => shown?.onClick());
  document.body.append(el);
  window.addEventListener('keydown', (e) => {
    if (!shown || el.hidden || e.repeat) return;
    if (e.code === 'KeyE' || (e.code === 'Enter' && document.activeElement === document.body)) shown.onClick();
  });
}

function render() {
  ensureEl();
  let best = null;
  for (const offer of offers.values()) if (!best || offer.priority > best.priority) best = offer;
  shown = best;
  if (!best) {
    el.hidden = true;
    el.dataset.key = '';
    return;
  }
  const key = `${best.source}:${best.key}`;
  if (el.dataset.key !== key) {
    el.dataset.key = key;
    el.replaceChildren(h('span', { class: 'interact-icon', 'aria-hidden': 'true' }, best.icon), best.label, h('kbd', { class: 'interact-key' }, 'E'));
  }
  el.hidden = false;
}

/**
 * Nút hành động nổi giữa màn hình (vd "🥕 Cho thỏ ăn", "⛏️ Đào kho báu") khi Kỳ lân đứng gần thứ tương tác được.
 * Bấm nút hoặc phím E / Enter để làm. Gọi lại với cùng `key` thì không vẽ lại.
 *
 * @param {{ source?: string, priority?: number, key: string, icon: string, label: string, onClick: () => void }} opts
 */
export function showInteract({ source = 'default', priority = 0, key, icon, label, onClick }) {
  offers.set(source, { source, priority, key, icon, label, onClick });
  render();
}

/**
 * Bỏ lời mời của một nguồn (nguồn khác vẫn có thể đang hiện).
 * @param {string} [source]
 */
export function hideInteract(source = 'default') {
  if (!offers.delete(source) && el) return;
  render();
}
