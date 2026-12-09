/**
 * Bày trí trong từng phòng của Trường VA theo `kind` (lớp học, phòng máy, thí nghiệm, thư viện, sân bóng…).
 * Chỉ sinh DANH SÁCH khối hình (hộp / trụ / cầu) — scene/school.js gom lại thành InstancedMesh theo tầng
 * nên cả trường chỉ tốn vài lần vẽ. Toạ độ trong trường (m), `y` là đáy khối tính từ mặt sàn.
 *
 * Khối: { s: 'box' | 'cyl' | 'sph', x, y, z, w, h, d, ry?, c, solid? } — `solid` = Kỳ lân không đi xuyên qua
 * (tủ, quầy, giường, piano…); bàn ghế nhỏ thì đi xuyên được cho dễ di chuyển.
 * Sàn nâng (sân khấu) trả về trong `platforms`: { rect: [x0, z0, x1, z1], h } — Kỳ lân bước lên được.
 */

const C = {
  desk: '#D9A86C',
  deskTop: '#E8C08A',
  chair: '#2E6FD6',
  chairRed: '#C8102E',
  board: '#1F5A3E',
  boardFrame: '#8A6A44',
  white: '#F7F7F2',
  steel: '#B8BEC6',
  dark: '#2B2B30',
  screen: '#1E2A3A',
  wood: '#A0703F',
  woodDark: '#6E4A2A',
  sofa: '#7A4FD6',
  sofaAlt: '#2E9C8F',
  plant: '#3E9B4F',
  pot: '#C7764A',
  bed: '#EAF2FA',
  pillow: '#FFFFFF',
  shelf: '#8C5A33',
  seat: '#2F6FB8',
  seatAlt: '#5DA7D6',
  line: '#FFFFFF',
  hoop: '#E0582B',
  net: '#E9E9E9',
  sand: '#F1D9A0',
  slide: '#F2B705',
  red: '#C8102E',
  gold: '#F2C230',
  mat: ['#FF8FB1', '#7FD1AE', '#FFD166', '#8EC5FF'],
  books: ['#C8102E', '#2E86DE', '#F2B705', '#3BA55C', '#7A4FD6'],
};

/** Màu sàn theo kiểu phòng. */
export const FLOOR_COLORS = {
  classroom: '#F3E7C9',
  computers: '#DCE9F5',
  lab: '#EEF1F3',
  stem: '#E3F1E6',
  robot: '#E6E3F5',
  teachers: '#E9E1D3',
  office: '#E2DDD5',
  meeting: '#E2DDD5',
  medical: '#EAF4F4',
  montessori: '#EAF3DA',
  kinder: '#FCE6EF',
  reception: '#DDEBF2',
  shop: '#F6E8D8',
  library: '#EFE2CC',
  lounge: '#EDE8E1',
  dining: '#F4EAD3',
  kitchen: '#C9CDD2',
  hall: '#F3E2B3',
  court: '#D7A869',
  stage: '#9E6A3C',
  playground: '#7FA9D9',
  kidsPlayground: '#F4D27A',
  pool: '#DCEEF2',
  pickleball: '#5B9BD5',
  checkin: '#E3DED3',
  gate: '#D9CDB4',
  plaza: '#E3DED3',
  storage: '#D6D0C4',
  wc: '#D9EEF0',
  stairs: '#D5D5D5',
  corridor: '#E7E4DE',
  music: '#F1E3EE',
  art: '#FFF3D6',
  multi: '#DCEFD8',
  interactive: '#E3E8FA',
  counsel: '#F7E6E6',
};

/** Phía có cửa đầu tiên của phòng ('N' | 'S' | 'E' | 'W') — bảng đen đặt ở phía đối diện. */
function doorSide(room) {
  const d = room.doors?.[0];
  return d ? d[0] : 'S';
}

const OPPOSITE = { N: 'S', S: 'N', E: 'W', W: 'E' };

/**
 * Sinh khối bày trí cho một phòng.
 * @param {{ kind: string, rect: number[], doors?: string[] }} room
 * @returns {{ items: object[], platforms: { rect: number[], h: number }[], blockers: number[][], water: number[][] }}
 *   `blockers`: hình chữ nhật [x0, z0, x1, z1] không đi vào được; `water`: mặt nước hồ bơi.
 */
export function furnishRoom(room) {
  const [x0, z0, x1, z1] = room.rect;
  const out = { items: [], platforms: [], blockers: [], water: [] };
  const box = (x, y, z, w, h, d, c, extra = {}) => out.items.push({ s: 'box', x, y, z, w, h, d, c, ...extra });
  const cyl = (x, y, z, r, h, c, extra = {}) => out.items.push({ s: 'cyl', x, y, z, w: r * 2, h, d: r * 2, c, ...extra });
  const sph = (x, y, z, r, c, extra = {}) => out.items.push({ s: 'sph', x, y, z, w: r * 2, h: r * 2, d: r * 2, c, ...extra });
  const w = x1 - x0;
  const d = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const plant = (x, z) => {
    cyl(x, 0, z, 0.22, 0.4, C.pot);
    sph(x, 0.45, z, 0.38, C.plant);
  };
  /** Lưới đều trong khung (chừa lề), gọi fn(x, z, i, j). */
  const grid = (ax0, az0, ax1, az1, stepX, stepZ, fn) => {
    const nx = Math.max(1, Math.floor((ax1 - ax0) / stepX));
    const nz = Math.max(1, Math.floor((az1 - az0) / stepZ));
    const ox = ax0 + (ax1 - ax0 - (nx - 1) * stepX) / 2;
    const oz = az0 + (az1 - az0 - (nz - 1) * stepZ) / 2;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) fn(ox + i * stepX, oz + j * stepZ, i, j);
  };
  /** Bảng / màn hình trên tường phía `side` (giữa tường). */
  const wallBoard = (side, len, color, frame = C.boardFrame, y = 0.55, h = 0.9) => {
    const t = 0.08;
    if (side === 'N' || side === 'S') {
      const z = side === 'N' ? z0 + 0.25 : z1 - 0.25;
      box(cx, y - 0.05, z, len + 0.12, h + 0.1, t, frame);
      box(cx, y, z + (side === 'N' ? 0.03 : -0.03), len, h, t, color);
    } else {
      const x = side === 'W' ? x0 + 0.25 : x1 - 0.25;
      box(x, y - 0.05, cz, t, h + 0.1, len + 0.12, frame);
      box(x + (side === 'W' ? 0.03 : -0.03), y, cz, t, h, len, color);
    }
  };
  /**
   * Khối đặt theo bức tường `side`: u = khoảng cách dọc tường (từ góc Tây / Bắc), v = khoảng cách từ tường vào trong,
   * su / sv = kích thước dọc tường / vuông góc tường.
   */
  const wallItem = (side, u, v, su, sv, y, h, c, extra = {}) => {
    if (side === 'N') box(x0 + u, y, z0 + v, su, h, sv, c, extra);
    else if (side === 'S') box(x0 + u, y, z1 - v, su, h, sv, c, extra);
    else if (side === 'W') box(x0 + v, y, z0 + u, sv, h, su, c, extra);
    else box(x1 - v, y, z0 + u, sv, h, su, c, extra);
  };
  const boardSide = OPPOSITE[doorSide(room)];
  /** Khung còn trống sau khi chừa khoảng trước bảng (m). */
  const inner = (margin, front) => {
    let a = [x0 + margin, z0 + margin, x1 - margin, z1 - margin];
    if (boardSide === 'N') a[1] += front;
    if (boardSide === 'S') a[3] -= front;
    if (boardSide === 'W') a[0] += front;
    if (boardSide === 'E') a[2] -= front;
    return a;
  };
  const deskWithChair = (x, z, deskC = C.desk, chairC = C.chair, monitor = false) => {
    box(x, 0.68, z, 1.1, 0.06, 0.6, deskC);
    box(x, 0, z - 0.25, 0.05, 0.68, 0.05, C.steel);
    box(x, 0, z + 0.25, 0.05, 0.68, 0.05, C.steel);
    box(x, 0.4, z + 0.55, 0.42, 0.06, 0.4, chairC);
    box(x, 0.46, z + 0.76, 0.42, 0.42, 0.05, chairC);
    if (monitor) {
      box(x, 0.74, z - 0.15, 0.55, 0.36, 0.05, C.screen);
      box(x, 0.74, z + 0.05, 0.4, 0.02, 0.15, C.dark);
    }
  };
  const sofa = (x, z, len, c, alongX = true) => {
    const [sw, sd] = alongX ? [len, 0.8] : [0.8, len];
    box(x, 0, z, sw, 0.42, sd, c, { solid: true });
    if (alongX) box(x, 0.42, z - 0.32, sw, 0.4, 0.16, c);
    else box(x - 0.32, 0.42, z, 0.16, 0.4, sd, c);
  };
  const roundTable = (x, z, r, c = C.deskTop, chairs = 4, chairC = C.chair) => {
    cyl(x, 0, z, 0.08, 0.7, C.steel);
    cyl(x, 0.7, z, r, 0.06, c);
    for (let k = 0; k < chairs; k++) {
      const a = (k / chairs) * Math.PI * 2;
      cyl(x + Math.sin(a) * (r + 0.45), 0, z + Math.cos(a) * (r + 0.45), 0.2, 0.45, chairC);
    }
  };

  switch (room.kind) {
    case 'classroom':
    case 'kinder':
    case 'montessori': {
      const kid = room.kind !== 'classroom';
      wallBoard(boardSide, Math.min(4, (boardSide === 'N' || boardSide === 'S' ? w : d) - 1.5), C.board);
      const [ax0, az0, ax1, az1] = inner(1.1, 1.6);
      if (kid) {
        grid(ax0, az0, ax1, az1, 2.6, 2.6, (x, z, i, j) => {
          cyl(x, 0, z, 0.6, 0.42, C.mat[(i + j) % 4]);
          for (let k = 0; k < 4; k++) {
            const a = (k / 4) * Math.PI * 2 + 0.6;
            box(x + Math.sin(a) * 0.95, 0, z + Math.cos(a) * 0.95, 0.32, 0.26, 0.32, C.mat[(i + j + k + 1) % 4]);
          }
        });
        // Kệ đồ chơi sát tường cửa.
        box(cx, 0, room.doors?.[0]?.[0] === 'E' ? cz - d / 2 + 0.5 : cz + d / 2 - 0.5, Math.min(3, w - 2), 0.7, 0.4, C.wood, { solid: true });
      } else {
        grid(ax0, az0, ax1, az1, 1.7, 1.6, (x, z) => deskWithChair(x, z));
        // Bàn giáo viên trước bảng.
        const tz = boardSide === 'N' ? z0 + 1.3 : boardSide === 'S' ? z1 - 1.3 : cz;
        const tx = boardSide === 'W' ? x0 + 1.3 : boardSide === 'E' ? x1 - 1.3 : cx + Math.min(2, w / 4);
        box(tx, 0, tz, 1.4, 0.75, 0.7, C.woodDark, { solid: true });
      }
      plant(x0 + 0.5, z0 + 0.5);
      break;
    }
    case 'computers': {
      wallBoard(boardSide, Math.min(3.5, w - 2), C.screen, C.dark, 0.7, 1.1);
      const [ax0, az0, ax1, az1] = inner(1, 1.6);
      grid(ax0, az0, ax1, az1, 1.5, 1.7, (x, z) => deskWithChair(x, z, C.white, C.dark, true));
      break;
    }
    case 'lab': {
      wallBoard(boardSide, Math.min(3.5, w - 2), C.board);
      const [ax0, az0, ax1, az1] = inner(1.2, 1.4);
      grid(ax0, az0, ax1, az1, 3.2, 2.2, (x, z) => {
        box(x, 0, z, 2.4, 0.85, 0.9, C.white, { solid: true });
        box(x, 0.85, z, 2.5, 0.05, 1.0, C.dark);
        cyl(x - 0.6, 0.9, z, 0.08, 0.25, '#8FD3FF');
        cyl(x + 0.6, 0.9, z, 0.06, 0.3, '#B6F0A5');
        for (const sx of [-0.8, 0, 0.8]) cyl(x + sx, 0, z + 0.85, 0.18, 0.6, C.steel);
      });
      box(x1 - 0.5, 0, z0 + 1.2, 0.6, 1.8, 1.6, C.steel, { solid: true }); // tủ hoá chất
      break;
    }
    case 'stem':
    case 'robot': {
      wallBoard(boardSide, Math.min(3, w - 2), C.screen, C.dark, 0.7, 1.0);
      const [ax0, az0, ax1, az1] = inner(1.3, 1.4);
      grid(ax0, az0, ax1, az1, 2.8, 2.6, (x, z, i, j) => {
        roundTable(x, z, 0.75, C.white, 4, C.mat[(i + j) % 4]);
        if (room.kind === 'robot') {
          // Rô-bốt nhỏ trên bàn.
          box(x, 0.76, z, 0.3, 0.22, 0.24, '#9AA4B0');
          box(x, 0.98, z, 0.22, 0.16, 0.18, '#C8102E');
          sph(x, 1.18, z, 0.05, C.gold);
        } else {
          box(x - 0.2, 0.76, z, 0.25, 0.25, 0.25, C.mat[(i + j + 1) % 4]);
          cyl(x + 0.25, 0.76, z, 0.1, 0.3, C.gold);
        }
      });
      box(x1 - 0.6, 0, z1 - 0.8, 0.8, 1.0, 0.8, C.dark, { solid: true }); // máy in 3D
      break;
    }
    case 'teachers': {
      const [ax0, az0, ax1, az1] = [x0 + 1.4, z0 + 1.4, x1 - 1.4, z1 - 1.4];
      grid(ax0, az0, ax1, az1, 3.2, 3.0, (x, z) => {
        box(x, 0.72, z, 2.2, 0.06, 1.4, C.white);
        box(x, 0, z, 0.1, 0.72, 1.2, C.steel);
        for (const [sx, sz] of [[-0.6, -0.95], [0.6, -0.95], [-0.6, 0.95], [0.6, 0.95]]) cyl(x + sx, 0, z + sz, 0.2, 0.45, C.dark);
        box(x - 0.5, 0.78, z - 0.3, 0.45, 0.3, 0.04, C.screen);
        box(x + 0.5, 0.78, z + 0.3, 0.45, 0.3, 0.04, C.screen);
      });
      plant(x1 - 0.5, z0 + 0.5);
      break;
    }
    case 'office': {
      // Bàn làm việc quay lưng vào tường đối diện cửa, kệ hồ sơ ở góc, hai ghế tiếp khách giữa phòng.
      const far = boardSide;
      const along = far === 'N' || far === 'S' ? w : d;
      const across = far === 'N' || far === 'S' ? d : w;
      wallItem(far, along / 2, 1.5, Math.min(2, along - 2), 0.9, 0, 0.75, C.woodDark, { solid: true });
      wallItem(far, along / 2, 0.6, 0.55, 0.55, 0, 1.0, C.dark);
      wallItem(far, 0.75, 0.25, 1.1, 0.4, 0, 1.8, C.shelf, { solid: true });
      for (const k of [-0.6, 0.6]) wallItem(far, along / 2 + k, Math.min(across - 1.6, 3.1), 0.55, 0.55, 0, 0.45, C.sofa);
      plant(far === 'E' || far === 'W' ? cx : x1 - 0.5, far === 'N' || far === 'S' ? cz : z1 - 0.5);
      break;
    }
    case 'meeting': {
      const len = Math.max(1.6, Math.min(w, d) - 2.5);
      const alongX = w >= d;
      box(cx, 0, cz, alongX ? Math.max(len, w - 3) : 1.2, 0.75, alongX ? 1.2 : Math.max(len, d - 3), C.woodDark, { solid: true });
      const n = Math.max(2, Math.floor((alongX ? w - 3 : d - 3) / 0.9));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n - 0.5;
        if (alongX) {
          cyl(cx + t * (w - 3), 0, cz - 1, 0.22, 0.5, C.dark);
          cyl(cx + t * (w - 3), 0, cz + 1, 0.22, 0.5, C.dark);
        } else {
          cyl(cx - 1, 0, cz + t * (d - 3), 0.22, 0.5, C.dark);
          cyl(cx + 1, 0, cz + t * (d - 3), 0.22, 0.5, C.dark);
        }
      }
      wallBoard(boardSide, 2.4, C.screen, C.dark, 0.8, 1.2);
      plant(x0 + 0.5, z0 + 0.5);
      break;
    }
    case 'medical': {
      const n = Math.max(1, Math.floor((w - 1) / 1.6));
      for (let k = 0; k < n; k++) {
        const x = x0 + 1 + k * 1.6;
        box(x, 0, z0 + 1.3, 0.95, 0.55, 2.0, C.bed, { solid: true });
        box(x, 0.55, z0 + 0.55, 0.8, 0.14, 0.4, C.pillow);
        box(x, 0.55, z0 + 1.6, 0.92, 0.06, 1.2, '#9ED0E6');
      }
      box(x1 - 0.4, 0, z1 - 1, 0.5, 1.6, 1.2, C.white, { solid: true });
      box(x1 - 0.14, 1.2, z1 - 1, 0.04, 0.3, 0.3, C.red); // dấu thập đỏ
      box(cx, 0, z1 - 1, 1.2, 0.75, 0.7, C.white);
      break;
    }
    case 'reception': {
      box(cx, 0, z0 + 1.2, w - 3, 0.75, 0.9, C.white, { solid: true });
      box(cx, 0.75, z0 + 1.2, w - 2.9, 0.05, 1.0, C.red);
      roundTable(cx - w / 4, cz + 1, 0.9, C.deskTop, 5, C.chairRed);
      sofa(cx + w / 4, cz + 1.2, 2.4, C.sofaAlt);
      wallBoard('N', 3, C.red, C.gold, 1.6, 0.8);
      plant(x1 - 0.5, z1 - 0.5);
      break;
    }
    case 'shop': {
      box(cx, 0, cz, Math.min(2.2, w - 1.5), 1.0, 0.7, C.wood, { solid: true });
      box(x0 + 0.35, 0, cz, 0.4, 1.7, d - 1.5, C.shelf, { solid: true });
      for (let k = 0; k < 4; k++) box(x0 + 0.4, 0.4 + k * 0.35, cz, 0.3, 0.2, d - 1.8, C.books[k % 5]);
      break;
    }
    case 'library': {
      const alongX = w >= d;
      const n = Math.max(1, Math.floor(((alongX ? w : d) - 2) / 2.2));
      for (let k = 0; k < n; k++) {
        const t = x0 + 1.4 + k * 2.2;
        const tz = z0 + 1.4 + k * 2.2;
        const len = (alongX ? d : w) * 0.45;
        if (alongX) {
          box(t, 0, z0 + len / 2 + 0.6, 0.5, 1.9, len, C.shelf, { solid: true });
          for (let s = 0; s < 4; s++) box(t, 0.25 + s * 0.42, z0 + len / 2 + 0.6, 0.54, 0.28, len - 0.2, C.books[(k + s) % 5]);
        } else {
          box(x0 + len / 2 + 0.6, 0, tz, len, 1.9, 0.5, C.shelf, { solid: true });
          for (let s = 0; s < 4; s++) box(x0 + len / 2 + 0.6, 0.25 + s * 0.42, tz, len - 0.2, 0.28, 0.54, C.books[(k + s) % 5]);
        }
      }
      if (w > 3.5 && d > 3.5) {
        const rx = alongX ? cx : x1 - Math.min(2.4, w / 3);
        const rz = alongX ? z1 - Math.min(2.2, d / 3) : cz;
        box(rx, 0.72, rz, 2.2, 0.06, 1.0, C.deskTop);
        for (const s of [-0.6, 0.6]) {
          cyl(rx + s, 0, rz - 0.8, 0.2, 0.45, C.chairRed);
          cyl(rx + s, 0, rz + 0.8, 0.2, 0.45, C.chairRed);
        }
      }
      break;
    }
    case 'lounge':
    case 'counsel': {
      const big = w * d > 60;
      const spots = big ? 3 : 1;
      for (let k = 0; k < spots; k++) {
        const x = x0 + ((k + 0.5) / spots) * w;
        roundTable(x, cz - (big ? 1.5 : 0.2), 0.5, C.deskTop, 3, k % 2 ? C.sofaAlt : C.sofa);
        if (big) sofa(x, cz + 2.2, 2.2, k % 2 ? C.sofa : C.sofaAlt);
      }
      if (room.kind === 'counsel') {
        const along = boardSide === 'N' || boardSide === 'S' ? w : d;
        wallItem(boardSide, along / 2, 0.45, Math.min(2.4, along - 1.5), 0.8, 0, 0.42, '#E58FA8', { solid: true });
      }
      plant(x0 + 0.6, z0 + 0.6);
      plant(x1 - 0.6, z1 - 0.6);
      break;
    }
    case 'dining': {
      grid(x0 + 1.5, z0 + 1.5, x1 - 1.5, z1 - 1.5, 3.4, 2.8, (x, z) => {
        box(x, 0.72, z, 1.8, 0.06, 0.9, C.desk);
        box(x, 0, z, 0.12, 0.72, 0.7, C.steel);
        for (const s of [-0.6, 0, 0.6]) {
          cyl(x + s, 0, z - 0.75, 0.18, 0.45, C.steel);
          cyl(x + s, 0, z + 0.75, 0.18, 0.45, C.steel);
        }
      });
      break;
    }
    case 'kitchen': {
      box(cx, 0, z1 - 0.6, w - 2, 0.9, 0.8, C.steel, { solid: true });
      box(x1 - 0.6, 0, cz, 0.8, 0.9, d - 3, C.steel, { solid: true });
      box(cx, 0, cz, Math.min(6, w - 6), 0.9, 1.4, C.steel, { solid: true });
      for (let k = 0; k < 4; k++) cyl(cx - 2 + k * 1.3, 0.9, cz, 0.25, 0.3, C.dark);
      for (let k = 0; k < 3; k++) box(x0 + 2 + k * 2.4, 0, z1 - 0.6, 1.0, 1.9, 0.8, C.white, { solid: true });
      break;
    }
    case 'hall': {
      // Sân khấu phía Bắc (bước lên được) + ghế khán giả xếp hàng.
      const stageD = Math.min(4, d * 0.22);
      out.platforms.push({ rect: [x0 + 1, z0, x1 - 1, z0 + stageD], h: 0.45 });
      box(cx, 0, z0 + stageD / 2, w - 2, 0.45, stageD, C.stage);
      box(cx, 0.45, z0 + 0.15, w - 2.5, 2.4, 0.1, C.red);
      box(cx, 2.85, z0 + 0.2, 4, 0.5, 0.1, C.gold);
      grid(x0 + 1.5, z0 + stageD + 1.5, x1 - 1.5, z1 - 1.2, 1.0, 1.15, (x, z, i) => {
        box(x, 0.38, z, 0.6, 0.08, 0.55, i % 2 ? C.seat : C.seatAlt);
        box(x, 0.46, z + 0.26, 0.6, 0.5, 0.06, i % 2 ? C.seat : C.seatAlt);
      });
      break;
    }
    case 'stage': {
      out.platforms.push({ rect: [x0, z0, x1, z1], h: 0.6 });
      box(cx, 0, cz, w, 0.6, d, C.stage);
      box(x0 + 0.1, 0.6, cz, 0.12, 3, d, C.red);
      break;
    }
    case 'court': {
      // Vạch sân bóng rổ + 2 cột rổ.
      const m = 1.4;
      const lx0 = x0 + m;
      const lx1 = x1 - m;
      const lz0 = z0 + m;
      const lz1 = z1 - m;
      box(cx, 0, lz0, lx1 - lx0, 0.012, 0.1, C.line);
      box(cx, 0, lz1, lx1 - lx0, 0.012, 0.1, C.line);
      box(lx0, 0, cz, 0.1, 0.012, lz1 - lz0, C.line);
      box(lx1, 0, cz, 0.1, 0.012, lz1 - lz0, C.line);
      box(cx, 0, cz, 0.1, 0.012, lz1 - lz0, '#C8102E');
      cyl(cx, 0, cz, 1.9, 0.01, C.line);
      cyl(cx, 0.002, cz, 1.8, 0.012, FLOOR_COLORS.court);
      for (const side of [-1, 1]) {
        const hx = side < 0 ? lx0 + 0.6 : lx1 - 0.6;
        box(side < 0 ? lx0 + 2.8 : lx1 - 2.8, 0, cz, 5.4 * 0.02, 0.012, 3.6, C.line);
        cyl(hx - side * 0.2, 0, cz, 0.09, 3.2, C.steel, { solid: true });
        box(hx + side * 0.05, 2.7, cz, 0.08, 1.0, 1.6, C.white);
        cyl(hx + side * 0.4, 2.9, cz, 0.25, 0.03, C.hoop);
      }
      break;
    }
    case 'playground': {
      for (const [fx, fz, r] of [[0.28, 0.3, 2.2], [0.68, 0.62, 2.6]]) cyl(x0 + w * fx, 0, z0 + d * fz, r, 0.04, C.sand);
      // Khung thành bóng đá mini + cầu trượt.
      box(x1 - 1, 0, cz, 0.1, 1.2, 0.1, C.white);
      box(x1 - 1, 1.2, cz + 1.2, 0.1, 0.1, 2.5, C.white);
      box(x1 - 1, 0, cz + 2.4, 0.1, 1.2, 0.1, C.white);
      sph(cx, 0, cz, 0.22, C.white);
      break;
    }
    case 'kidsPlayground': {
      cyl(x0 + w * 0.35, 0, z0 + d * 0.35, 2, 0.05, C.sand);
      box(x0 + w * 0.3, 0, z1 - 3, 1.2, 1.5, 1.2, C.red, { solid: true });
      box(x0 + w * 0.3 + 1.4, 0.3, z1 - 3, 2.2, 0.1, 0.8, C.slide, { ry: 0 });
      out.platforms.push({ rect: [x1 - 2.5, z1 - 8, x1, z1 - 0.5], h: 0.4 });
      box(x1 - 1.25, 0, z1 - 4.25, 2.5, 0.4, 7.5, C.woodDark);
      for (let k = 0; k < 6; k++) sph(x0 + 1 + k * 1.2, 0, z0 + 1.2, 0.3, C.mat[k % 4]);
      break;
    }
    case 'pool': {
      // Mặt nước (không đi vào được, scene/school.js vẽ nước) + thành hồ, vạch bơi, ghế nằm.
      const m = 2;
      const [wx0, wz0, wx1, wz1] = [x0 + m, z0 + m, x1 - m, z1 - m];
      out.blockers.push([wx0, wz0, wx1, wz1]);
      out.water.push([wx0, wz0, wx1, wz1]);
      const rim = 0.3;
      box((wx0 + wx1) / 2, 0, wz0 - rim / 2, wx1 - wx0 + rim * 2, 0.14, rim, C.white);
      box((wx0 + wx1) / 2, 0, wz1 + rim / 2, wx1 - wx0 + rim * 2, 0.14, rim, C.white);
      box(wx0 - rim / 2, 0, (wz0 + wz1) / 2, rim, 0.14, wz1 - wz0, C.white);
      box(wx1 + rim / 2, 0, (wz0 + wz1) / 2, rim, 0.14, wz1 - wz0, C.white);
      const lanes = Math.max(2, Math.floor((wx1 - wx0) / 2.5));
      for (let k = 1; k < lanes; k++) box(wx0 + (k / lanes) * (wx1 - wx0), 0.04, (wz0 + wz1) / 2, 0.08, 0.04, wz1 - wz0 - 1, '#1B5E9E');
      for (let k = 0; k < 4; k++) box(x1 - 0.9, 0, z0 + 2.5 + k * 3.5, 0.7, 0.3, 1.8, C.white, { solid: true });
      break;
    }
    case 'pickleball': {
      const m = 1.5;
      box(cx, 0, z0 + m, w - m * 2, 0.012, 0.08, C.line);
      box(cx, 0, z1 - m, w - m * 2, 0.012, 0.08, C.line);
      box(x0 + m, 0, cz, 0.08, 0.012, d - m * 2, C.line);
      box(x1 - m, 0, cz, 0.08, 0.012, d - m * 2, C.line);
      box(cx, 0, cz, 0.06, 0.9, d - m * 2 + 0.6, C.net, { solid: true });
      box(cx, 0.9, cz, 0.08, 0.06, d - m * 2 + 0.6, C.white);
      break;
    }
    case 'checkin': {
      for (let k = 0; k < 3; k++) {
        const x = x0 + 1.5 + k * 2;
        box(x, 0, cz, 0.35, 1.0, 1.4, C.steel, { solid: true });
        box(x, 1.0, cz - 0.5, 0.3, 0.12, 0.3, '#6FD08C');
      }
      break;
    }
    case 'storage': {
      grid(x0 + 0.8, z0 + 0.8, x1 - 0.8, z1 - 0.8, 1.4, 1.4, (x, z, i, j) => {
        if ((i + j) % 3 === 2) return;
        box(x, 0, z, 0.9, 0.7 + ((i * 7 + j * 3) % 3) * 0.3, 0.9, (i + j) % 2 ? '#C9A46B' : '#B48A55', { solid: true });
      });
      break;
    }
    case 'wc': {
      const n = Math.max(2, Math.floor((w - 1) / 1.2));
      for (let k = 0; k <= n; k++) box(x0 + 0.5 + k * ((w - 1) / n), 0, z0 + 1, 0.06, 1.6, 2, C.white);
      for (let k = 0; k < n; k++) box(x0 + 0.5 + (k + 0.5) * ((w - 1) / n), 0, z0 + 0.4, 0.4, 0.45, 0.5, C.white);
      box(cx, 0, z1 - 0.5, w - 1.5, 0.85, 0.5, C.white, { solid: true });
      break;
    }
    case 'stairs': {
      // Bậc thang dọc bức tường đối diện cửa (+ thang máy ở lõi thang) — chừa lối vào từ cửa.
      const far = OPPOSITE[doorSide(room)];
      const along = far === 'N' || far === 'S' ? w : d;
      const lift = room.id.endsWith('-core');
      const flight = lift ? along * 0.5 - 0.6 : along - 0.8;
      const steps = 7;
      const depth = 1.6;
      for (let k = 0; k < steps; k++) {
        const u = 0.4 + (k + 0.5) * (flight / steps);
        wallItem(far, u, depth / 2, flight / steps, depth, 0, 0.16 * (k + 1), '#BDBDBD', { solid: true });
      }
      if (lift) {
        wallItem(far, along * 0.75, 0.8, 2.2, 1.6, 0, 2.6, '#8E959E', { solid: true });
        wallItem(far, along * 0.75, 1.62, 1.2, 0.04, 0, 2.1, '#C9CED4');
        wallItem(far, along * 0.75 + 0.9, 1.66, 0.12, 0.04, 1.2, 0.12, '#6FD08C');
      }
      break;
    }
    case 'music': {
      box(x0 + 1.2, 0, z0 + 1, 1.6, 1.0, 0.7, C.dark, { solid: true }); // piano
      box(x0 + 1.2, 1.0, z0 + 0.8, 1.6, 0.4, 0.1, C.dark);
      cyl(x1 - 1.4, 0, z0 + 1.2, 0.35, 0.5, C.red);
      cyl(x1 - 2.1, 0, z0 + 1.0, 0.28, 0.4, C.gold);
      for (let k = 0; k < 8; k++) {
        const a = Math.PI * (0.15 + (k / 7) * 0.7);
        cyl(cx + Math.cos(a) * 3, 0, z0 + 1.2 + Math.sin(a) * 3, 0.22, 0.45, C.mat[k % 4]);
      }
      break;
    }
    case 'art': {
      grid(x0 + 1.3, z0 + 1.5, x1 - 1.3, z1 - 1.5, 2.6, 3, (x, z, i, j) => {
        box(x, 0.72, z, 1.6, 0.06, 1.0, C.white);
        box(x, 0, z, 0.1, 0.72, 0.8, C.steel);
        for (let k = 0; k < 3; k++) cyl(x - 0.5 + k * 0.5, 0.78, z, 0.08, 0.04, C.books[(i + j + k) % 5]);
        box(x, 0, z + 1.1, 0.7, 1.5, 0.08, C.wood); // giá vẽ
        box(x, 0.8, z + 1.05, 0.6, 0.5, 0.04, C.mat[(i + j) % 4]);
      });
      break;
    }
    case 'multi': {
      grid(x0 + 1.4, z0 + 1.4, x1 - 1.4, z1 - 1.4, 2.4, 2.4, (x, z, i, j) => box(x, 0, z, 1.8, 0.05, 1.8, C.mat[(i + j) % 4]));
      sph(x1 - 1, 0, z0 + 1, 0.3, C.hoop);
      sph(x1 - 1.6, 0, z0 + 1.2, 0.22, C.chair);
      break;
    }
    case 'interactive': {
      wallBoard(boardSide, Math.min(5, w - 2), C.screen, C.dark, 0.5, 1.4);
      grid(x0 + 1.4, z0 + 2.5, x1 - 1.4, z1 - 1.2, 2.2, 2.2, (x, z, i, j) => sph(x, 0, z, 0.45, C.mat[(i + j) % 4]));
      break;
    }
    case 'plaza': {
      for (let k = 0; k < Math.max(1, Math.floor(d / 6)); k++) {
        const z = z0 + 3 + k * 6;
        box(x0 + 0.8, 0, z, 0.5, 0.45, 1.8, C.wood, { solid: true });
        plant(x0 + 0.8, z + 1.8);
      }
      break;
    }
    default:
      break;
  }
  return out;
}
