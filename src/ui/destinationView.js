import { h } from './dom.js';

/**
 * Màn chọn nơi Kỳ lân đi khi vào game (ngay sau đăng nhập): mỗi nơi một thẻ lớn có ảnh, tên, mô tả và tiến độ.
 * Thẻ của nơi chọn lần trước có nhãn "Lần trước" và được chọn sẵn (bấm Enter là đi).
 */

const root = document.getElementById('dialog-root');
/** Bấm chọn xong: màn mờ dần trong bấy nhiêu ms rồi mới gỡ (khớp `.dest-screen` trong style.css). */
const LEAVE_MS = 300;

/**
 * @typedef {{ id: string, icon: string, title: string, text: string, meta: string[], image: string, tag: string,
 *   accent: string }} DestinationOption
 *   `icon`: biểu tượng lớn hiện khi ảnh chưa tải / tải lỗi; `meta`: các dòng tiến độ; `tag`: nhãn nhỏ góc ảnh;
 *   `accent`: màu nhấn của thẻ.
 */

/**
 * Hiện màn chọn nơi đi và chờ người chơi chọn.
 *
 * @param {{ name?: string, last?: string | null, options: DestinationOption[], note: string, hint: string }} opts
 *   `name`: tên người chơi (lời chào); `last`: id nơi chọn lần trước; `note`, `hint`: hai dòng ghi chú cuối màn.
 * @returns {Promise<string>} id của nơi được chọn
 */
export function chooseDestination({ name, last = null, options, note, hint }) {
  return new Promise((resolve) => {
    let chosen = false;

    const cards = options.map((option) => {
      const image = h('img', { class: 'dest-photo-img', src: option.image, alt: '', decoding: 'async' });
      image.addEventListener('error', () => image.remove(), { once: true });
      const isLast = option.id === last;
      const card = h(
        'button',
        { class: `dest-option${isLast ? ' is-last' : ''}`, type: 'button', style: { '--accent': option.accent } },
        h(
          'span',
          { class: 'dest-photo', 'aria-hidden': 'true' },
          h('span', { class: 'dest-photo-icon' }, option.icon),
          image,
          h('span', { class: 'dest-tag' }, option.tag),
        ),
        h(
          'span',
          { class: 'dest-body' },
          h('span', { class: 'dest-name' }, option.title),
          h('span', { class: 'dest-text' }, option.text),
          option.meta.map((line) => h('span', { class: 'dest-meta' }, line)),
        ),
        isLast ? h('span', { class: 'dest-last' }, 'Lần trước') : null,
      );
      card.addEventListener('click', () => pick(option.id, card));
      return card;
    });

    const screen = h(
      'div',
      { class: 'dest-screen', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dest-title' },
      h(
        'div',
        { class: 'dest-card' },
        h(
          'div',
          { class: 'dest-head' },
          h('img', { class: 'dest-mascot', src: '/mascot-icon.png', alt: '', width: 66, height: 91 }),
          h(
            'div',
            { class: 'dest-head-text' },
            h('p', { class: 'dest-hello' }, name ? `Chào ${name}! 👋` : 'Chào bạn! 👋'),
            h('h1', { class: 'dest-title', id: 'dest-title' }, 'Hôm nay Kỳ lân đi đâu?'),
          ),
        ),
        h('div', { class: 'dest-options' }, cards),
        h('p', { class: 'dest-note' }, note),
        h('p', { class: 'dest-hint' }, hint),
      ),
    );

    function pick(id, card) {
      if (chosen) return;
      chosen = true;
      card.classList.add('is-chosen');
      screen.classList.add('is-leaving');
      setTimeout(() => screen.remove(), LEAVE_MS);
      resolve(id);
    }

    root.append(screen);
    (cards[options.findIndex((o) => o.id === last)] ?? cards[0]).focus({ preventScroll: true });
  });
}
