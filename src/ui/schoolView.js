import { formatNumber, h } from './dom.js';
import { closeSheet, openSheet } from './sheet.js';

/**
 * Giao diện "Kỳ lân đi học" (Trường VA bằng ảnh 360° thật): viên vị trí 📍, Sổ tay trường dạng album ảnh,
 * bản đồ tầng thật (bấm điểm đã ghé để tới nhanh), màn che mềm khi vào / rời trường hoặc chờ tải ảnh.
 */

/** Thời gian mờ dần của màn che (khớp với CSS .school-veil). */
const VEIL_FADE_MS = 260;

/**
 * Viên "📍 đang ở đâu" trong thanh khám phá (chỉ hiện khi ở trong trường). Bấm để mở Sổ tay trường.
 * @param {() => void} onClick
 * @returns {{ set: (text: string | null) => void }}
 */
export function createSchoolPill(onClick) {
  const label = h('span', {});
  const pill = h(
    'button',
    { class: 'pill pill-btn school-pill', type: 'button', title: 'Sổ tay trường — bấm để xem album ảnh các nơi đã ghé', hidden: true, onclick: onClick },
    h('span', { 'aria-hidden': 'true' }, '📍'),
    label,
  );
  document.querySelector('.explore-bar')?.append(pill);
  let last = null;
  return {
    set(text) {
      if (text === last) return;
      last = text;
      pill.hidden = !text;
      label.textContent = text ?? '';
    },
  };
}

/** Ảnh nhỏ của điểm chụp; ảnh lỗi (vài điểm không có ảnh nhỏ) → đổi sang ảnh thay thế. */
function photo(src, fallback, alt = '') {
  const img = h('img', { src, alt, loading: 'lazy', decoding: 'async' });
  img.addEventListener('error', () => {
    if (img.dataset.fallback || !fallback) return;
    img.dataset.fallback = '1';
    img.src = fallback;
  });
  return img;
}

/**
 * Sổ tay trường: album ảnh các điểm theo từng khu. Đã ghé → ảnh màu, bấm để tới nhanh; chưa ghé → ảnh xám có khoá.
 * @param {{
 *   areas: { id: string, name: string, icon: string, color: string,
 *     spots: { id: string, name: string, place: string, thumb: string, fallback: string, visited: boolean, current: boolean }[] }[],
 *   visited: number, total: number,
 *   reward: { ROOM_XP: number, ROOM_COINS: number, AREA_XP: number, AREA_COINS: number, ALL_XP: number, ALL_COINS: number },
 *   inSchool: boolean, onGo: () => void, onTravel: (id: string) => void, onClose?: () => void,
 * }} opts
 */
export function openSchoolNotebook({ areas, visited, total, reward, inSchool, onGo, onTravel, onClose }) {
  const pct = total ? Math.min(100, (visited / total) * 100) : 0;
  const head = h(
    'div',
    { class: 'ms-head' },
    h('div', { class: 'ms-total' }, h('span', { 'aria-hidden': 'true' }, '🏫 '), `${visited}/${total} nơi đã ghé`),
    h(
      'p',
      { class: 'muted' },
      visited >= total
        ? 'Bạn đã đi hết Trường VA! Kỳ lân thật là chăm học 🎓'
        : `Mỗi nơi mới +${reward.ROOM_XP} XP, +${reward.ROOM_COINS} Xu · đủ một khu +${reward.AREA_XP} XP, +${reward.AREA_COINS} Xu · đi hết trường +${reward.ALL_XP} XP, +${formatNumber(reward.ALL_COINS)} Xu`,
    ),
    h('div', { class: 'ms-bar', role: 'progressbar', 'aria-valuenow': String(Math.round(pct)), 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('span', { style: { width: `${pct}%` } })),
  );
  const go = inSchool
    ? null
    : h('button', { type: 'button', class: 'btn btn-block school-go', onclick: () => { closeSheet(); onGo(); } }, '🏫 Tới Trường VA');
  const hint = h('p', { class: 'muted school-hint', 'aria-live': 'polite' }, 'Bấm ảnh nơi đã ghé để tới nhanh. Ảnh xám 🔒 là nơi chưa ghé — đi bộ tới đó để mở khoá nhé!');

  const card = (s) =>
    h(
      'button',
      {
        type: 'button',
        class: `school-photo${s.visited ? ' is-visited' : ''}${s.current ? ' is-current' : ''}`,
        title: s.visited ? `${s.name} — bấm để tới` : `${s.name} — chưa ghé`,
        onclick: () => {
          if (s.current) {
            hint.textContent = `📍 Bạn đang ở ${s.name}.`;
          } else if (!s.visited) {
            hint.textContent = `🔒 ${s.name} (${s.place}) — chưa ghé. Đi bộ theo mũi tên tới đó để mở khoá nhé!`;
          } else {
            closeSheet();
            onTravel(s.id);
          }
        },
      },
      photo(s.thumb, s.fallback),
      h('span', { class: 'school-photo-badge', 'aria-hidden': 'true' }, s.current ? '📍' : s.visited ? '✓' : '🔒'),
      h('span', { class: 'school-photo-name' }, s.name),
      h('span', { class: 'school-photo-place' }, s.place),
    );

  const sections = areas.map((area) => {
    const done = area.spots.filter((s) => s.visited).length;
    const complete = done >= area.spots.length;
    return h(
      'details',
      { class: `school-area${complete ? ' is-done' : ''}`, style: { '--area': area.color }, open: area.spots.some((s) => s.current) },
      h(
        'summary',
        {},
        h('span', { class: 'school-area-icon', 'aria-hidden': 'true' }, area.icon),
        h('strong', {}, area.name),
        h('span', { class: 'school-area-count' }, complete ? '✓' : `${done}/${area.spots.length}`),
      ),
      h('div', { class: 'school-album' }, ...area.spots.map(card)),
    );
  });

  openSheet({
    title: '📒 Sổ tay Trường VA',
    content: h(
      'div',
      {},
      head,
      go,
      hint,
      h('div', { class: 'school-areas' }, ...sections),
      h('p', { class: 'muted ms-note' }, 'Ảnh 360° thật của Trường VA (tour VR360 của trường). Đi theo mũi tên trên sàn, lên lầu bằng cầu thang ⬆️.'),
    ),
    variant: 'side',
    onClose,
  });
}

/**
 * Bản đồ tầng thật của trường: chọn khu · tầng, chấm các điểm (đã ghé tô màu khu), bấm điểm đã ghé để tới nhanh.
 * @param {{
 *   maps: { id: string, title: string, image: string, w: number, h: number, done: number, total: number,
 *     spots: { id: string, name: string, x: number, y: number, color: string, visited: boolean, current: boolean }[] }[],
 *   initial: string | null, onTravel: (id: string) => void, onClose?: () => void,
 * }} opts
 */
export function openSchoolMap({ maps, initial, onTravel, onClose }) {
  const panel = h('div', { class: 'school-map-panel', role: 'tabpanel' });
  const hint = h('p', { class: 'muted school-hint', 'aria-live': 'polite' }, 'Chấm màu: nơi đã ghé (bấm để tới nhanh) · chấm trắng: chưa ghé · 📍 bạn đang ở đây.');
  const tabBar = h(
    'div',
    { class: 'tabs school-map-tabs', role: 'tablist', 'aria-label': 'Khu và tầng' },
    maps.map((m) =>
      h(
        'button',
        { class: 'tab', type: 'button', role: 'tab', 'data-tab': m.id, onclick: () => select(m.id) },
        m.title,
        h('span', { class: `school-map-count${m.total && m.done >= m.total ? ' is-done' : ''}` }, m.total && m.done >= m.total ? '✓' : `${m.done}/${m.total}`),
      ),
    ),
  );

  function pick(s) {
    if (s.current) {
      hint.textContent = `📍 Bạn đang ở ${s.name}.`;
    } else if (!s.visited) {
      hint.textContent = `🔒 ${s.name} — chưa ghé. Đi bộ theo mũi tên tới đó để mở khoá nhé!`;
    } else {
      closeSheet();
      onTravel(s.id);
    }
  }

  /** Cuộn hàng thẻ khu · tầng cho thẻ đang chọn nằm giữa (chỉ cuộn hàng thẻ, không cuộn trang). */
  function revealTab() {
    const tab = tabBar.querySelector('.tab[aria-selected="true"]');
    if (!tab) return;
    const t = tab.getBoundingClientRect();
    const bar = tabBar.getBoundingClientRect();
    tabBar.scrollLeft += t.left + t.width / 2 - (bar.left + bar.width / 2);
  }

  function select(id) {
    const m = maps.find((x) => x.id === id) ?? maps[0];
    tabBar.querySelectorAll('.tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === m.id)));
    revealTab();
    const pins = m.spots.map((s) =>
      h(
        'button',
        {
          type: 'button',
          class: `school-pin${s.visited ? ' is-visited' : ''}${s.current ? ' is-current' : ''}`,
          style: { left: `${(s.x / m.w) * 100}%`, top: `${(s.y / m.h) * 100}%`, '--area': s.color },
          title: s.name,
          'aria-label': `${s.name}${s.current ? ' — bạn đang ở đây' : s.visited ? ' — đã ghé' : ' — chưa ghé'}`,
          onclick: () => pick(s),
        },
        s.current ? '📍' : '',
      ),
    );
    panel.replaceChildren(
      h(
        'div',
        { class: 'school-map', style: { aspectRatio: `${m.w} / ${m.h}` } },
        h('img', { src: m.image, alt: `Sơ đồ ${m.title}`, decoding: 'async', draggable: 'false' }),
        ...pins,
      ),
    );
  }

  select(initial ?? maps[0].id);
  openSheet({ title: '🗺️ Bản đồ Trường VA', content: h('div', {}, tabBar, panel, hint), variant: 'side', onClose });
  // Hàng thẻ chỉ cuộn được khi đã nằm trong bảng trên màn hình: tới ngay thẻ tầng đang đứng (vd Khu 3 · Tầng G).
  revealTab();
}

let veil = null;
let veilText = null;
let veilTimer = null;
let veilResolve = null;

/** Chờ `ms` rồi gọi `done`; lần gọi mới huỷ lần chờ cũ nhưng vẫn báo xong cho nơi đang chờ (không treo). */
function veilWait(ms, done) {
  clearTimeout(veilTimer);
  veilResolve?.();
  return new Promise((resolve) => {
    veilResolve = resolve;
    veilTimer = setTimeout(() => {
      veilResolve = null;
      done?.();
      resolve();
    }, ms);
  });
}

/**
 * Màn che mềm phủ lên cảnh 3D (dưới thanh HUD) khi vào / rời Trường VA hoặc chờ tải ảnh 360°.
 * @param {{ text: string } | null} state null = ẩn
 * @returns {Promise<void>} xong hiệu ứng hiện / ẩn
 */
export function setSchoolVeil(state) {
  if (!veil) {
    veilText = h('span', { class: 'school-veil-text' });
    veil = h(
      'div',
      { class: 'school-veil', hidden: true, 'aria-live': 'polite' },
      h('div', { class: 'school-veil-box' }, h('span', { class: 'school-veil-icon', 'aria-hidden': 'true' }, '🦄'), veilText),
    );
    // Ngay sau khung vẽ 3D → nằm dưới HUD, bảng, nút.
    document.getElementById('canvas-container').after(veil);
  }
  if (state) {
    veilText.textContent = state.text;
    const wasHidden = veil.hidden;
    veil.hidden = false;
    if (wasHidden) void veil.offsetWidth; // để trình duyệt chạy hiệu ứng mờ dần
    veil.classList.add('is-on');
    return veilWait(wasHidden ? VEIL_FADE_MS : 0);
  }
  if (veil.hidden) return veilWait(0);
  veil.classList.remove('is-on');
  return veilWait(VEIL_FADE_MS, () => (veil.hidden = true));
}
