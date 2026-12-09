import { formatNumber, h } from './dom.js';
import { closeSheet, openSheet } from './sheet.js';

/**
 * Giao diện "Kỳ lân đi học": viên vị trí trên thanh khám phá, bảng chọn tầng ở thang máy / cầu thang,
 * Sổ tay trường (các khu → phòng đã ghé / chưa ghé).
 */

/**
 * Viên "📍 đang ở đâu" trong thanh khám phá (chỉ hiện khi ở trong trường). Bấm để mở Sổ tay trường.
 * @param {() => void} onClick
 * @returns {{ set: (text: string | null) => void }}
 */
export function createSchoolPill(onClick) {
  const label = h('span', {});
  const pill = h(
    'button',
    { class: 'pill pill-btn school-pill', type: 'button', title: 'Sổ tay trường — bấm để xem các phòng', hidden: true, onclick: onClick },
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

/**
 * Bảng chọn tầng (thang máy / cầu thang).
 * @param {{ title: string, floors: { floor: number, name: string, visited: number, total: number, current: boolean }[],
 *   onPick: (floor: number) => void }} opts
 */
export function openFloorPicker({ title, floors, onPick }) {
  const list = h(
    'div',
    { class: 'floor-list' },
    ...[...floors].reverse().map((f) =>
      h(
        'button',
        {
          type: 'button',
          class: `floor-btn ${f.current ? 'is-current' : ''} ${f.total && f.visited >= f.total ? 'is-done' : ''}`,
          disabled: f.current,
          onclick: () => {
            closeSheet();
            onPick(f.floor);
          },
        },
        h('strong', {}, f.name),
        h('span', { class: 'muted' }, f.current ? 'Bạn đang ở đây' : f.total ? `${f.visited}/${f.total} phòng đã ghé` : 'Không có phòng mới'),
      ),
    ),
  );
  openSheet({ title, content: h('div', {}, h('p', { class: 'muted' }, 'Chọn tầng muốn tới:'), list), variant: 'side' });
}

/**
 * Sổ tay trường: tiến độ ghé phòng theo từng khu.
 * @param {{
 *   areas: { id: string, name: string, icon: string, color: string,
 *     rooms: { id: string, name: string, icon: string, where: string, visited: boolean }[] }[],
 *   visited: number, total: number,
 *   reward: { ROOM_XP: number, ROOM_COINS: number, AREA_XP: number, AREA_COINS: number, ALL_XP: number, ALL_COINS: number },
 *   inSchool: boolean, onGo: () => void,
 * }} opts
 */
export function openSchoolNotebook({ areas, visited, total, reward, inSchool, onGo }) {
  const pct = total ? Math.min(100, (visited / total) * 100) : 0;
  const head = h(
    'div',
    { class: 'ms-head' },
    h('div', { class: 'ms-total' }, h('span', { 'aria-hidden': 'true' }, '🏫 '), `${visited}/${total} phòng`),
    h(
      'p',
      { class: 'muted' },
      visited >= total
        ? 'Bạn đã đi hết Trường VA! Kỳ lân thật là chăm học 🎓'
        : `Mỗi phòng mới +${reward.ROOM_XP} XP, +${reward.ROOM_COINS} Xu · đủ một khu +${reward.AREA_XP} XP, +${reward.AREA_COINS} Xu · đi hết trường +${reward.ALL_XP} XP, +${formatNumber(reward.ALL_COINS)} Xu`,
    ),
    h('div', { class: 'ms-bar', role: 'progressbar', 'aria-valuenow': String(Math.round(pct)), 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('span', { style: { width: `${pct}%` } })),
  );
  const go = inSchool
    ? null
    : h('button', { type: 'button', class: 'btn btn-block school-go', onclick: () => { closeSheet(); onGo(); } }, '🏫 Tới Trường VA');

  const sections = areas.map((area) => {
    const done = area.rooms.filter((r) => r.visited).length;
    return h(
      'details',
      { class: `school-area ${done >= area.rooms.length ? 'is-done' : ''}`, style: { '--area': area.color } },
      h(
        'summary',
        {},
        h('span', { class: 'school-area-icon', 'aria-hidden': 'true' }, area.icon),
        h('strong', {}, area.name),
        h('span', { class: 'school-area-count' }, done >= area.rooms.length ? '✓' : `${done}/${area.rooms.length}`),
      ),
      h(
        'ul',
        { class: 'school-rooms' },
        ...area.rooms.map((r) =>
          h(
            'li',
            { class: r.visited ? 'is-done' : '' },
            h('span', { 'aria-hidden': 'true' }, r.visited ? '✅' : r.icon),
            h('span', { class: 'school-room-name' }, r.name),
            r.where ? h('span', { class: 'muted' }, r.where) : null,
          ),
        ),
      ),
    );
  });

  openSheet({
    title: '📒 Sổ tay Trường VA',
    content: h(
      'div',
      {},
      head,
      go,
      h('div', { class: 'school-areas' }, ...sections),
      h('p', { class: 'muted ms-note' }, 'Đi vào từng phòng để đánh dấu ✓. Lên tầng bằng thang máy 🛗 hoặc cầu thang 🪜. Sơ đồ theo tour VR360 của trường.'),
    ),
    variant: 'side',
  });
}
