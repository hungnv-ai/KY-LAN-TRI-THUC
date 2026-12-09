/**
 * Sơ đồ Trường VA (Kỳ lân đi học) — soạn theo các bản sơ đồ mặt bằng của tour VR360 trường
 * (vr360.vaschools.edu.vn): Sảnh & Tuyển sinh, Sân đa năng, Khu Tiểu học, Nhà học chính 6 tầng (Khu 3),
 * Nhà Hội trường (Hội trường chính, EBR, Thư viện, Trung tâm Tham vấn), Khu ăn & Bếp, Hồ bơi, Khu Mầm non.
 *
 * Toạ độ tính bằng mét trong hệ toạ độ riêng của khu trường: x hướng Đông, z hướng Nam, gốc ở giữa sân trường
 * (scene/schoolLayout.js đặt khu trường ra giữa biển). Cổng trường ở phía Nam.
 *
 * Mỗi phòng: { id, name, icon, area, rect: [x0, z0, x1, z1], kind, building?, floor?, doors?, open?, walls?, visit? }
 *   - kind: kiểu bày trí (lớp học, phòng máy, thí nghiệm, sân…) — xem scene/schoolFurniture.js
 *   - doors: cửa trên tường, 'S' = giữa tường Nam, 'E0.3' = tường Đông ở 30% chiều dài (tính từ Bắc / Tây)
 *   - open: các phía không xây tường (nối thẳng sang phòng / hành lang bên cạnh)
 *   - walls: false = khu mở (hành lang, sân), không có tường
 *   - visit: false = không tính vào "đi hết trường" (cầu thang, nhà vệ sinh, kho, hành lang)
 */

/** Các khu của trường (nhóm phòng) — màu dùng cho bản đồ nhỏ & sổ tay. */
export const SCHOOL_AREAS = [
  { id: 'front', name: 'Sảnh & Tuyển sinh', icon: '🏫', color: '#C8102E' },
  { id: 'sports', name: 'Sân Đa năng & Nghệ thuật', icon: '🏀', color: '#E07B39' },
  { id: 'primary', name: 'Khu Tiểu học', icon: '✏️', color: '#2E86DE' },
  { id: 'k3', name: 'Nhà học chính (Khu 3)', icon: '🏢', color: '#7A4FD6' },
  { id: 'hall', name: 'Nhà Hội trường', icon: '🎤', color: '#C49C57' },
  { id: 'canteen', name: 'Khu ăn & Bếp', icon: '🍱', color: '#3BA55C' },
  { id: 'pool', name: 'Hồ bơi', icon: '🏊', color: '#1FA3C7' },
  { id: 'kinder', name: 'Khu Mầm non', icon: '🧸', color: '#F2A0C2' },
];

/** Nhà nhiều tầng: khung (rect) dùng chung cho mọi tầng, số tầng (0 = tầng G), tên tầng. */
export const SCHOOL_BUILDINGS = [
  {
    id: 'k3',
    name: 'Nhà học chính',
    rect: [-62, -6, -6, 18],
    floors: ['Tầng G', 'Tầng 1', 'Tầng 2', 'Tầng 3', 'Tầng 4', 'Tầng 5', 'Sân thượng'],
  },
  {
    id: 'hall',
    name: 'Nhà Hội trường',
    rect: [0, -8, 30, 20],
    floors: ['Tầng G', 'Tầng 1', 'Tầng 2'],
  },
];

/** Chỗ Kỳ lân đứng khi vừa tới trường (ngoài cổng, nhìn vào trong) & toàn khu trường (để giới hạn đi lại). */
export const SCHOOL_SPAWN = { x: -57, z: 52 };
export const SCHOOL_BOUNDS = [-66, -50, 66, 54];
/** Cổng trường (khung cổng + biển tên) đặt trên đường vào sân. */
export const SCHOOL_GATE = { x: -57, z: 46, width: 9 };

// ── Phòng theo từng khu ───────────────────────────────────────────────────

const FRONT = [
  { id: 'gate', name: 'Cổng trường', icon: '🚪', rect: [-62, 44, -52, 50], kind: 'gate', walls: false },
  { id: 'sanh', name: 'Khu vực sảnh vào', icon: '🌳', rect: [-62, 23, -56, 44], kind: 'plaza', walls: false },
  { id: 'checkin', name: 'Cổng check-in', icon: '🪪', rect: [-56, 38, -49, 44], kind: 'checkin', walls: false },
  { id: 'montessori', name: 'Phòng Montessori', icon: '🧩', rect: [-56, 24, -49, 29.5], kind: 'montessori', doors: ['S0.85'] },
  { id: 'luuniem', name: 'Phòng lưu niệm & thay đồ', icon: '🎁', rect: [-49, 24, -46, 30], kind: 'shop', doors: ['S'] },
  { id: 'tuyensinh', name: 'Phòng Tuyển sinh', icon: '📝', rect: [-46, 24, -35, 30.5], kind: 'reception', doors: ['S0.25', 'S0.8'] },
  { id: 'vanphong', name: 'Văn phòng', icon: '🗂️', rect: [-35, 24, -28, 29.5], kind: 'office', doors: ['S'] },
  { id: 'yte', name: 'Phòng Y tế', icon: '🩺', rect: [-56, 30, -51, 35.5], kind: 'medical', doors: ['E'] },
  { id: 'snack', name: 'Sảnh trung tâm', icon: '☕', rect: [-51, 30.5, -32, 34], kind: 'lounge', walls: false, visit: false },
  { id: 'santh', name: 'Sân chơi Tiểu học / Thể dục', icon: '⚽', rect: [-49, 34, -32, 44], kind: 'playground', walls: false },
  { id: 'sanmn', name: 'Sân chơi Mầm non', icon: '🛝', rect: [-32, 29.5, -22, 44], kind: 'kidsPlayground', walls: false },
].map((r) => ({ ...r, area: 'front' }));

const SPORTS = [
  { id: 'sandanang', name: 'Sân Đa năng', icon: '🏀', rect: [-62, -44, -31, -16], kind: 'court', walls: false },
  { id: 'sankhau', name: 'Sân khấu', icon: '🎭', rect: [-31, -40, -27, -20], kind: 'stage', walls: false },
  { id: 'danang1', name: 'Phòng Đa năng 1', icon: '🤸', rect: [-26, -46, -17, -38], kind: 'multi', doors: ['S'] },
  { id: 'danang2', name: 'Phòng Đa năng 2', icon: '🧘', rect: [-17, -46, -8, -38], kind: 'multi', doors: ['S'] },
  { id: 'amnhac', name: 'Phòng Âm nhạc', icon: '🎹', rect: [-26, -36, -15, -29], kind: 'music', doors: ['W'] },
  { id: 'mythuat', name: 'Lớp Mỹ thuật', icon: '🎨', rect: [-13, -36, -6, -22], kind: 'art', doors: ['W0.3'] },
  { id: 'khocanteen', name: 'Kho bàn ghế', icon: '📦', rect: [-26, -28, -15, -21], kind: 'storage', doors: ['W'], visit: false },
].map((r) => ({ ...r, area: 'sports' }));

const PRIMARY_X = [7, 20.75, 34.5, 48.25, 62];
const PRIMARY = [
  { id: 'vpth1', name: 'Văn phòng Tiểu học', icon: '🗂️', rect: [0, -46, 7, -36], kind: 'office', doors: ['S'] },
  { id: 'vpth2', name: 'Phòng Tổ trưởng', icon: '📚', rect: [0, -32, 7, -22], kind: 'office', doors: ['N'] },
  { id: 'hlth', name: 'Hành lang Tiểu học', icon: '🚶', rect: [0, -36, 62, -32], kind: 'corridor', walls: false, visit: false },
  ...['01', '02', '03', '04'].map((n, i) => ({
    id: `lopth${n}`,
    name: `Lớp Tiểu học ${n}`,
    icon: '✏️',
    rect: [PRIMARY_X[i], -46, PRIMARY_X[i + 1], -36],
    kind: 'classroom',
    doors: ['S0.2', 'S0.8'],
  })),
  ...[
    ['tinhoc4', 'Phòng Tin học 4', '💻', 'computers'],
    ['lopth05', 'Lớp Tiểu học 05', '✏️', 'classroom'],
    ['lopth06', 'Lớp Tiểu học 06', '✏️', 'classroom'],
    ['lopth07', 'Lớp Tiểu học 07', '✏️', 'classroom'],
  ].map(([id, name, icon, kind], i) => ({
    id,
    name,
    icon,
    rect: [PRIMARY_X[i], -32, PRIMARY_X[i + 1], -22],
    kind,
    doors: ['N0.2', 'N0.8'],
  })),
].map((r) => ({ ...r, area: 'primary' }));

// Nhà học chính (Khu 3): hàng phòng phía Bắc z −6…4, hành lang 4…8, hàng phía Nam 8…18.
const K3_NORTH = [-6, 4];
const K3_SOUTH = [8, 18];
/** Một tầng của Khu 3: lõi thang máy + nhà vệ sinh + cầu thang cố định, phần còn lại theo danh sách. */
function k3Floor(floor, north, south) {
  const tag = floor === 0 ? 'g' : String(floor);
  const fixed = [
    { id: `k3-${tag}-hl`, name: `Hành lang ${floor === 0 ? 'Tầng G' : `Tầng ${floor}`}`, icon: '🚶', rect: [-62, 4, -6, 8], kind: 'corridor', walls: false, visit: false },
    { id: `k3-${tag}-core`, name: 'Thang máy & cầu thang', icon: '🛗', rect: [-18, -6, -12, 4], kind: 'stairs', doors: ['S'], visit: false },
    { id: `k3-${tag}-wc`, name: 'Nhà vệ sinh', icon: '🚻', rect: [-12, -6, -6, 4], kind: 'wc', doors: ['S'], visit: false },
    { id: `k3-${tag}-stairs`, name: 'Cầu thang', icon: '🪜', rect: [-62, 8, -56, 18], kind: 'stairs', doors: ['N'], visit: false },
  ];
  const rows = [
    ...north.map(([x0, x1, id, name, icon, kind, extra = {}]) => ({ id: `k3-${tag}-${id}`, name, icon, rect: [x0, K3_NORTH[0], x1, K3_NORTH[1]], kind, doors: ['S'], ...extra })),
    ...south.map(([x0, x1, id, name, icon, kind, extra = {}]) => ({ id: `k3-${tag}-${id}`, name, icon, rect: [x0, K3_SOUTH[0], x1, K3_SOUTH[1]], kind, doors: ['N'], ...extra })),
  ];
  return [...fixed, ...rows].map((r) => ({ ...r, area: 'k3', building: 'k3', floor }));
}

/** Tầng học điển hình (tầng 2–3): 4 lớp phía Bắc, 4 lớp + phòng giáo viên phía Nam. */
function k3ClassFloor(floor) {
  return k3Floor(
    floor,
    [
      [-62, -51, 'l1', `Lớp ${floor}.1`, '✏️', 'classroom'],
      [-51, -40, 'l2', `Lớp ${floor}.2`, '✏️', 'classroom'],
      [-40, -29, 'l3', `Lớp ${floor}.3`, '✏️', 'classroom'],
      [-29, -18, 'l4', `Lớp ${floor}.4`, '✏️', 'classroom'],
    ],
    [
      [-56, -47, 'l5', `Lớp ${floor}.5`, '✏️', 'classroom'],
      [-47, -38, 'l6', `Lớp ${floor}.6`, '✏️', 'classroom'],
      [-38, -29, 'l7', `Lớp ${floor}.7`, '✏️', 'classroom'],
      [-29, -20, 'l8', `Lớp ${floor}.8`, '✏️', 'classroom'],
      [-20, -6, 'gv', `Phòng Giáo viên Tầng ${floor}`, '👩‍🏫', 'teachers'],
    ],
  );
}

const K3 = [
  ...k3Floor(
    0,
    [
      [-62, -56, 'kho', 'Kho', '📦', 'storage', { visit: false }],
      [-56, -46, 'hoa', 'Phòng TN Hoá học', '⚗️', 'lab'],
      [-46, -43, 'kho2', 'Kho hoá chất', '📦', 'storage', { visit: false }],
      [-43, -34, 'ly', 'Phòng TN Vật lý', '🔭', 'lab'],
      [-34, -26, 'stem', 'Phòng STEM', '🔬', 'stem'],
      [-26, -18, 'robot', 'Phòng Robot', '🤖', 'robot'],
    ],
    [
      [-56, -40, 'sanh', 'Sảnh Tầng G', '🛋️', 'lounge', { walls: false, visit: false }],
      [-40, -23, 'tin1', 'Phòng Tin học 1', '💻', 'computers'],
      [-23, -6, 'tin2', 'Phòng Tin học 2', '💻', 'computers'],
    ],
  ),
  ...k3Floor(
    1,
    [
      [-62, -55, 'ht', 'Phòng Hiệu trưởng Tập đoàn', '🏛️', 'office'],
      [-55, -46, 'l1', 'Lớp 1.1', '✏️', 'classroom'],
      [-46, -37, 'l2', 'Lớp 1.2', '✏️', 'classroom'],
      [-37, -28, 'l3', 'Lớp 1.3', '✏️', 'classroom'],
      [-28, -18, 'tuongtac', 'Phòng Tương tác', '🖐️', 'interactive'],
    ],
    [
      [-56, -47, 'l4', 'Lớp 1.4', '✏️', 'classroom'],
      [-47, -38, 'l5', 'Lớp 1.5', '✏️', 'classroom'],
      [-38, -29, 'l6', 'Lớp 1.6', '✏️', 'classroom'],
      [-29, -20, 'l7', 'Lớp 1.7', '✏️', 'classroom'],
      [-20, -6, 'gv', 'Phòng Giáo viên Tầng 1', '👩‍🏫', 'teachers'],
    ],
  ),
  ...k3ClassFloor(2),
  ...k3ClassFloor(3),
  ...k3Floor(
    4,
    [
      [-62, -51, 'l1', 'Lớp 4.1', '✏️', 'classroom'],
      [-51, -40, 'l2', 'Lớp 4.2', '✏️', 'classroom'],
      [-40, -29, 'l3', 'Lớp 4.3', '✏️', 'classroom'],
      [-29, -18, 'vpt', 'Văn phòng Trưởng Tầng 4', '🗂️', 'office'],
    ],
    [
      [-56, -47, 'l4', 'Lớp 4.4', '✏️', 'classroom'],
      [-47, -38, 'l5', 'Lớp 4.5', '✏️', 'classroom'],
      [-38, -29, 'l6', 'Lớp 4.6', '✏️', 'classroom'],
      [-29, -20, 'l7', 'Lớp 4.7', '✏️', 'classroom'],
      [-20, -6, 'gv', 'Phòng Giáo viên Tầng 4', '👩‍🏫', 'teachers'],
    ],
  ),
  ...k3Floor(
    5,
    [
      [-62, -56, 'it', 'Phòng IT', '🖥️', 'computers'],
      [-56, -48, 'l1', 'Lớp 5.1', '✏️', 'classroom'],
      [-48, -40, 'l2', 'Lớp 5.2', '✏️', 'classroom'],
      [-40, -32, 'l3', 'Lớp 5.3', '✏️', 'classroom'],
      [-32, -25, 'l4', 'Lớp 5.4', '✏️', 'classroom'],
      [-25, -18, 'l5', 'Lớp 5.5', '✏️', 'classroom'],
    ],
    [
      [-56, -50, 'kho', 'Kho', '📦', 'storage', { visit: false }],
      [-50, -40, 'gv1', 'Phòng Giáo viên 1 Tầng 5', '👩‍🏫', 'teachers'],
      [-40, -34, 'thietbi', 'Phòng Thiết bị', '🧰', 'storage'],
      [-34, -26, 'gv2', 'Phòng Giáo viên 2 Tầng 5', '👩‍🏫', 'teachers'],
      [-26, -19, 'bgh', 'Phòng Ban Giám hiệu', '🏅', 'meeting'],
      [-19, -12.5, 'hieupho', 'Phòng Hiệu phó cấp 3', '🗂️', 'office'],
      [-12.5, -6, 'ht', 'Phòng Hiệu trưởng', '🎓', 'office'],
    ],
  ),
  // Sân thượng: 2 sân Pickleball ngoài trời (không tường), lõi thang máy vẫn giữ.
  ...[
    { id: 'k3-6-hl', name: 'Sân thượng', icon: '☀️', rect: [-62, 4, -6, 8], kind: 'corridor', walls: false, visit: false },
    { id: 'k3-6-core', name: 'Thang máy & cầu thang', icon: '🛗', rect: [-18, -6, -12, 4], kind: 'stairs', doors: ['S'], visit: false },
    { id: 'k3-6-stairs', name: 'Cầu thang', icon: '🪜', rect: [-62, 8, -56, 18], kind: 'stairs', doors: ['N'], visit: false },
    { id: 'k3-6-pb1', name: 'Sân Pickleball 1', icon: '🏓', rect: [-56, 8, -31, 18], kind: 'pickleball', walls: false },
    { id: 'k3-6-pb2', name: 'Sân Pickleball 2', icon: '🏓', rect: [-31, 8, -6, 18], kind: 'pickleball', walls: false },
  ].map((r) => ({ ...r, area: 'k3', building: 'k3', floor: 6 })),
];

// Nhà Hội trường: cầu thang cố định ở góc Đông Nam, mỗi tầng một kiểu.
const HALL_STAIRS = (floor) => ({
  id: `hall-${floor}-stairs`,
  name: 'Cầu thang',
  icon: '🪜',
  rect: [26, 14, 30, 20],
  kind: 'stairs',
  doors: ['W'],
  visit: false,
});
const HALL = [
  ...[
    HALL_STAIRS(0),
    { id: 'hall-0-main', name: 'Hội trường chính', icon: '🎤', rect: [4, -8, 26, 12], kind: 'hall', doors: ['S0.25', 'S0.75'] },
    { id: 'hall-0-khobd', name: 'Kho bàn di động', icon: '📦', rect: [0, -8, 4, 2], kind: 'storage', doors: ['S'], visit: false },
    { id: 'hall-0-khobg', name: 'Kho bàn ghế di động', icon: '📦', rect: [26, -8, 30, 0], kind: 'storage', doors: ['E'], visit: false },
    { id: 'hall-0-thietbi', name: 'Phòng Thiết bị Hội trường', icon: '🎛️', rect: [26, 0, 30, 8], kind: 'storage', doors: ['S'] },
    { id: 'hall-0-sanh', name: 'Sảnh Hội trường', icon: '🚶', rect: [0, 12, 26, 20], kind: 'corridor', walls: false, visit: false },
  ].map((r) => ({ ...r, floor: 0 })),
  ...[
    HALL_STAIRS(1),
    { id: 'hall-1-hop', name: 'Phòng Hội đồng', icon: '🤝', rect: [0, -8, 10, 0], kind: 'meeting', doors: ['S'] },
    { id: 'hall-1-wc', name: 'Nhà vệ sinh', icon: '🚻', rect: [10, -8, 17, 0], kind: 'wc', doors: ['S'], visit: false },
    { id: 'hall-1-ebr', name: 'EBR — Phòng sinh hoạt chung', icon: '🛋️', rect: [0, 0, 18, 20], kind: 'lounge', walls: false },
    { id: 'hall-1-hop2', name: 'Phòng Hội đồng 2', icon: '🤝', rect: [17, -8, 21, 0], kind: 'meeting', doors: ['S'] },
    { id: 'hall-1-tv1', name: 'Thư viện', icon: '📚', rect: [21, -8, 30, 14], kind: 'library', doors: ['W0.6'] },
    { id: 'hall-1-tv2', name: 'Góc đọc sách', icon: '📖', rect: [18, 0, 21, 14], kind: 'library', walls: false },
  ].map((r) => ({ ...r, floor: 1 })),
  ...[
    HALL_STAIRS(2),
    { id: 'hall-2-tv1', name: 'Phòng Tham vấn 1', icon: '💬', rect: [0, -8, 12, 0], kind: 'counsel', doors: ['S'] },
    { id: 'hall-2-tv2', name: 'Phòng Tham vấn 2', icon: '💬', rect: [12, -8, 24, 0], kind: 'counsel', doors: ['S'] },
    { id: 'hall-2-main', name: 'Trung tâm Tham vấn Học đường', icon: '💗', rect: [0, 0, 26, 14], kind: 'lounge', walls: false },
    { id: 'hall-2-tv3', name: 'Phòng Tham vấn 3', icon: '💬', rect: [0, 14, 12, 20], kind: 'counsel', doors: ['N'] },
    { id: 'hall-2-tv4', name: 'Phòng Tham vấn 4', icon: '💬', rect: [12, 14, 24, 20], kind: 'counsel', doors: ['N'] },
  ].map((r) => ({ ...r, floor: 2 })),
].map((r) => ({ ...r, area: 'hall', building: 'hall' }));

const CANTEEN = [
  { id: 'canteen', name: 'Canteen', icon: '🧃', rect: [30, 24, 36, 30], kind: 'shop', doors: ['N'] },
  { id: 'khuan', name: 'Khu ăn', icon: '🍱', rect: [6, 24, 30, 34], kind: 'dining', doors: ['W0.5', 'N0.3', 'S0.5'] },
  { id: 'bep', name: 'Khu vực Bếp', icon: '👩‍🍳', rect: [6, 34, 30, 45], kind: 'kitchen', doors: ['N0.5'] },
].map((r) => ({ ...r, area: 'canteen' }));

const POOL = [{ id: 'hoboi', name: 'Hồ bơi VA', icon: '🏊', rect: [-18, 26, 2, 44], kind: 'pool', walls: false, area: 'pool' }];

const KINDER = [
  { id: 'mn-hl', name: 'Hành lang Mầm non', icon: '🚶', rect: [46, 14, 52, 46], kind: 'corridor', walls: false, visit: false },
  ...[0, 1, 2, 3].flatMap((i) => [
    { id: `mn-${i * 2 + 1}`, name: `Lớp Mầm non ${i * 2 + 1}`, icon: '🧸', rect: [38, 14 + i * 8, 46, 22 + i * 8], kind: 'kinder', doors: ['E'] },
    { id: `mn-${i * 2 + 2}`, name: `Lớp Mầm non ${i * 2 + 2}`, icon: '🧸', rect: [52, 14 + i * 8, 60, 22 + i * 8], kind: 'kinder', doors: ['W'] },
  ]),
].map((r) => ({ ...r, area: 'kinder' }));

/** Toàn bộ phòng của trường (mọi tầng). */
export const SCHOOL_ROOMS = [...FRONT, ...SPORTS, ...PRIMARY, ...K3, ...HALL, ...CANTEEN, ...POOL, ...KINDER].map((r) => ({
  floor: 0,
  building: null,
  walls: true,
  visit: true,
  doors: [],
  open: [],
  ...r,
}));

/** Các phòng tính vào "đi hết trường" (máy chủ nhận danh sách này qua game_settings 'SCHOOL'). */
export const SCHOOL_VISIT_ROOMS = SCHOOL_ROOMS.filter((r) => r.visit).map(({ id, area }) => ({ id, area }));
