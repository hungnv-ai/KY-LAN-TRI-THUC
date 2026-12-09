import { h } from './dom.js';

/** Kích thước vẽ (px, chưa nhân mật độ điểm ảnh). */
const SIZE = 104;
/** Trong Trường VA: bản đồ nhỏ thấy bấy nhiêu phần cạnh dài của sơ đồ tầng (giới hạn theo đơn vị ảnh sơ đồ). */
const SCHOOL_VIEW_FRACTION = 0.5;
const SCHOOL_VIEW_MIN = 360;
const SCHOOL_VIEW_MAX = 900;
/** Bán kính hình quạt hướng nhìn (px). */
const VIEW_CONE_R = 24;
/** Đứng sát mép sơ đồ: khung nhìn dịch vào trong ảnh, nhưng chấm của mình cách tâm tối đa bấy nhiêu phần bán kính. */
const SCHOOL_ME_MAX_OFFSET = 0.6;
const DEG = Math.PI / 180;
const TITLE_ISLAND = 'Bản đồ đảo — bấm để xem toàn cảnh';
const TITLE_SCHOOL = 'Sơ đồ tầng — bấm để mở bản đồ Trường VA';

/**
 * Bản đồ nhỏ hình tròn ở góc màn hình: đảo, đường đi, hồ, 5 Vùng Đất, bạn bè (chấm trắng),
 * vị trí & hướng của mình (mũi tên đỏ). Bấm vào để mở Toàn cảnh.
 *
 * @returns {{ draw: (state: {
 *   beachRadius: number, grassRadius: number, ringRadius: number, pathEnd: number,
 *   lake: { x: number, z: number, r: number },
 *   stations: { x: number, z: number, color: string, done: boolean }[],
 *   landmarks: { x: number, z: number, icon: string }[],
 *   targets?: { x: number, z: number }[],
 *   treasure?: { x: number, z: number, r: number } | null,
 *   peers: { x: number, z: number }[],
 *   me: { x: number, z: number, heading: number },
 *   school?: { image: string, w: number, h: number,
 *     spots: { x: number, y: number, color: string, visited: boolean }[],
 *     me: { x: number, y: number, bearing: number | null, fov: number }, peers: { x: number, y: number }[] } | null,
 * }) => void }}
 *   Trong Trường VA: toạ độ theo ảnh sơ đồ tầng (w × h); `bearing`: hướng nhìn, độ theo chiều kim đồng hồ từ phía trên sơ đồ.
 */
export function createMinimap() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const canvas = h('canvas', { width: SIZE * ratio, height: SIZE * ratio, 'aria-hidden': 'true' });
  const button = h('button', { class: 'minimap', type: 'button', title: TITLE_ISLAND, 'aria-label': TITLE_ISLAND, onclick: () => document.getElementById('overview-btn')?.click() }, canvas);
  document.body.append(button);
  const ctx = canvas.getContext('2d');
  const images = new Map();

  /** Ảnh sơ đồ tầng (tải một lần, vẽ khi đã tải xong). */
  function mapImage(url) {
    let img = images.get(url);
    if (!img) {
      img = new Image();
      img.decoding = 'async';
      img.src = url;
      images.set(url, img);
    }
    return img.complete && img.naturalWidth ? img : null;
  }

  function setTitle(text) {
    if (button.title === text) return;
    button.title = text;
    button.setAttribute('aria-label', text);
  }

  /**
   * Trong Trường VA: ảnh sơ đồ tầng thật quanh chỗ đang đứng — các điểm chụp (đã ghé tô màu khu, chưa ghé chấm trắng),
   * bạn bè cùng tầng (chấm đen), mình (chấm đỏ) và hình quạt hướng đang nhìn.
   */
  function drawSchool(st) {
    const c = SIZE / 2;
    const view = Math.min(SCHOOL_VIEW_MAX, Math.max(SCHOOL_VIEW_MIN, Math.max(st.w, st.h) * SCHOOL_VIEW_FRACTION));
    const k = SIZE / view;
    // Tâm khung nhìn: theo mình nhưng không trượt ra ngoài ảnh sơ đồ (đỡ trống một mảng khi đứng sát mép)…
    const inside = (me, size) => (size <= view ? size / 2 : Math.min(size - view / 2, Math.max(view / 2, me)));
    let cx = inside(st.me.x, st.w);
    let cy = inside(st.me.y, st.h);
    // …và chấm của mình vẫn nằm gọn trong bản đồ tròn.
    const maxOff = (view / 2) * SCHOOL_ME_MAX_OFFSET;
    const off = Math.hypot(st.me.x - cx, st.me.y - cy);
    if (off > maxOff) {
      cx = st.me.x + ((cx - st.me.x) * maxOff) / off;
      cy = st.me.y + ((cy - st.me.y) * maxOff) / off;
    }
    const px = (x) => c + (x - cx) * k;
    const py = (y) => c + (y - cy) * k;
    const meX = px(st.me.x);
    const meY = py(st.me.y);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = '#F4EFE6';
    ctx.fillRect(0, 0, SIZE, SIZE);
    const img = mapImage(st.image);
    if (img) ctx.drawImage(img, px(0), py(0), st.w * k, st.h * k);

    if (st.me.bearing !== null) {
      const half = (Math.min(st.me.fov || 90, 150) / 2) * DEG;
      const dir = st.me.bearing * DEG - Math.PI / 2; // 0° = phía trên sơ đồ
      const g = ctx.createRadialGradient(meX, meY, 2, meX, meY, VIEW_CONE_R);
      g.addColorStop(0, 'rgba(200, 16, 46, 0.55)');
      g.addColorStop(1, 'rgba(200, 16, 46, 0)');
      ctx.beginPath();
      ctx.moveTo(meX, meY);
      ctx.arc(meX, meY, VIEW_CONE_R, dir - half, dir + half);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
    }

    for (const sp of st.spots) {
      ctx.beginPath();
      ctx.arc(px(sp.x), py(sp.y), 2.6, 0, Math.PI * 2);
      ctx.fillStyle = sp.visited ? sp.color : '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = sp.visited ? '#FFFFFF' : sp.color;
      ctx.stroke();
    }
    for (const p of st.peers) {
      ctx.beginPath();
      ctx.arc(px(p.x) + 3, py(p.y) - 3, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#2E2017';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(meX, meY, 4.4, 0, Math.PI * 2);
    ctx.fillStyle = '#C8102E';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
  }

  function draw(state) {
    setTitle(state.school ? TITLE_SCHOOL : TITLE_ISLAND);
    if (state.school) {
      drawSchool(state.school);
      return;
    }
    const c = SIZE / 2;
    const k = (c - 3) / state.beachRadius; // mét → px
    const px = (x) => c + x * k;
    const py = (z) => c + z * k;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);

    const disc = (x, z, r, fill) => {
      ctx.beginPath();
      ctx.arc(px(x), py(z), r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    };
    disc(0, 0, state.beachRadius * k, '#F3DFAE');
    disc(0, 0, state.grassRadius * k, '#A9D98B');
    disc(state.lake.x, state.lake.z, state.lake.r * k, '#6FBDE6');

    // Đường đi.
    ctx.strokeStyle = '#F4E8CC';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c, c, state.ringRadius * k, 0, Math.PI * 2);
    ctx.stroke();
    for (const s of state.stations) {
      const d = Math.hypot(s.x, s.z) || 1;
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.lineTo(px((s.x / d) * state.pathEnd), py((s.z / d) * state.pathEnd));
      ctx.stroke();
    }

    ctx.font = '9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const lm of state.landmarks) ctx.fillText(lm.icon, px(lm.x), py(lm.z));

    // Kho báu ẩn: vùng gợi ý nét đứt + 💎 ở giữa (rương nằm đâu đó trong vùng).
    if (state.treasure) {
      const t = state.treasure;
      ctx.save();
      ctx.setLineDash([3, 2]);
      ctx.strokeStyle = '#C8102E';
      ctx.fillStyle = 'rgba(242, 194, 48, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px(t.x), py(t.z), t.r * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.font = '9px sans-serif';
      ctx.fillText('💎', px(t.x), py(t.z));
    }

    // Nhiệm vụ khám phá chưa xong: vòng vàng nhấp nháy quanh nơi cần tới.
    const pulse = 4.5 + Math.sin(performance.now() / 260) * 1.2;
    ctx.strokeStyle = '#F2B705';
    ctx.lineWidth = 1.6;
    for (const t of state.targets ?? []) {
      ctx.beginPath();
      ctx.arc(px(t.x), py(t.z), pulse, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const s of state.stations) {
      disc(s.x, s.z, 5, '#FFFFFF');
      disc(s.x, s.z, 3.8, s.color);
      if (s.done) {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 7px sans-serif';
        ctx.fillText('✓', px(s.x), py(s.z) + 0.5);
      }
    }
    for (const p of state.peers) {
      disc(p.x, p.z, 3, '#2E2017');
      disc(p.x, p.z, 2, '#FFFFFF');
    }

    drawMe(px(state.me.x), py(state.me.z), state.me.heading);
  }

  /** Mình: mũi tên đỏ quay theo hướng nhìn. */
  function drawMe(x, y, heading) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-heading);
    ctx.beginPath();
    ctx.moveTo(0, 6.5);
    ctx.lineTo(4.4, -4.5);
    ctx.lineTo(0, -2);
    ctx.lineTo(-4.4, -4.5);
    ctx.closePath();
    ctx.fillStyle = '#C8102E';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  return { draw };
}
