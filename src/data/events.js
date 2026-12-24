/**
 * Sự kiện theo mùa. Mỗi năm tự bật theo ngày (giờ Việt Nam), hoặc BGH/Quản trị bật/tắt thủ công
 * trong trang quản trị (Cài đặt → Sự kiện). Lịch của một sự kiện là một trong hai kiểu:
 *   - `start` / `end` dạng MM-DD: năm nào cũng như nhau (20/11, Noel);
 *   - `ranges`: từng khoảng ngày YYYY-MM-DD cho sự kiện theo ÂM LỊCH (Tết). Hết danh sách thì thêm năm mới.
 * Thêm sự kiện mới = thêm một mục ở đây (+ trang phục `event` trong items.js, câu hỏi `event` trong
 * EVENT_QUESTIONS, kiểu trang trí `decor` trong scene/eventDecor.js). Mã thiệp không trùng giữa các sự kiện.
 */
export const EVENTS = [
  {
    id: 'tri-an-2011',
    name: 'Tuần lễ Tri ân 20/11',
    icon: '🌸',
    color: '#D81B60',
    accent: '#F48FB1',
    decor: 'flowers',
    start: '11-10',
    end: '11-22',
    banner: 'Tri ân Thầy Cô 20/11',
    intro: 'Cùng gửi thiệp tri ân thầy cô, đồng nghiệp; diện trang phục sự kiện và trả lời câu hỏi về nghề giáo!',
    activities: [
      'Gửi thiệp tri ân 20/11 (chạm vào Kỳ lân của đồng nghiệp) — cả hai được thêm Xu',
      'Diện trang phục giới hạn: Áo Tri ân, Vòng hoa, Mưa cánh hoa',
      'Trả lời câu hỏi chủ đề "Tôn sư trọng đạo" trong Tri Thức và khi chạy',
    ],
    /** Thiệp chỉ gửi được trong sự kiện. */
    cardName: 'thiệp tri ân',
    cardHint: 'Ví dụ: Cảm ơn cô đã luôn tận tâm với học trò! Chúc cô 20/11 thật vui!',
    cards: [
      { id: 'hoa-hong', icon: '🌹', title: 'Tri ân Thầy Cô', colors: ['#FCE4EC', '#D81B60'] },
      { id: 'sach-but', icon: '📚', title: 'Cảm ơn người lái đò', colors: ['#E3F2FD', '#1750B5'] },
      { id: 'trai-tim', icon: '💝', title: 'Biết ơn bạn thật nhiều', colors: ['#FFF8E1', '#C49C57'] },
    ],
    /** Xu thưởng thêm cho người gửi và người nhận thiệp (cộng vào lời cảm ơn thường). */
    cardBonusCoins: 5,
  },
  {
    id: 'noel',
    name: 'Giáng sinh an lành',
    icon: '🎄',
    color: '#C62828',
    accent: '#2E7D32',
    decor: 'noel',
    start: '12-01',
    end: '12-31',
    banner: 'Giáng sinh an lành',
    intro: 'Đảo Tri Thức phủ tuyết trắng rồi! Ngắm cây thông Noel ở quảng trường, diện mũ ông già Noel và gửi thiệp Giáng sinh cho mọi người nhé!',
    activities: [
      'Ngắm cây thông Noel, người tuyết và xe tuần lộc quanh quảng trường — tối đến đèn sáng lung linh',
      'Gửi thiệp Giáng sinh (chạm vào Kỳ lân của đồng nghiệp) — cả hai được thêm Xu',
      'Diện trang phục giới hạn: Mũ ông già Noel, Băng đô tuần lộc, Áo Noel, Túi quà Noel, Tuyết rơi',
      'Trả lời câu hỏi về mùa Giáng sinh trong Tri Thức và khi chạy',
    ],
    cardName: 'thiệp Giáng sinh',
    cardHint: 'Ví dụ: Chúc bạn và gia đình một mùa Giáng sinh an lành, ấm áp!',
    cards: [
      { id: 'cay-thong', icon: '🎄', title: 'Giáng sinh an lành', colors: ['#E8F5E9', '#1B6B32'] },
      { id: 'ong-gia-noel', icon: '🎅', title: 'Ho ho ho! Noel vui vẻ', colors: ['#FFEBEE', '#B71C1C'] },
      { id: 'nguoi-tuyet', icon: '⛄', title: 'Mùa đông thật ấm áp', colors: ['#E3F2FD', '#1750B5'] },
      { id: 'qua-noel', icon: '🎁', title: 'Tặng bạn một niềm vui', colors: ['#FFF8E1', '#8A5A00'] },
    ],
    cardBonusCoins: 5,
  },
  {
    id: 'tet',
    name: 'Tết Nguyên đán',
    icon: '🧧',
    color: '#C8102E',
    accent: '#E07B00',
    decor: 'tet',
    /** Từ 3 tuần trước mùng Một tới hết mùng Mười (âm lịch). Mùng Một: 6/2/2027, 26/1/2028, 13/2/2029, 2/2/2030, 23/1/2031. */
    ranges: [
      { from: '2027-01-16', to: '2027-02-15' },
      { from: '2028-01-05', to: '2028-02-04' },
      { from: '2029-01-23', to: '2029-02-22' },
      { from: '2030-01-12', to: '2030-02-11' },
      { from: '2031-01-02', to: '2031-02-01' },
    ],
    banner: 'Chúc Mừng Năm Mới',
    intro: 'Tết đến rồi! Đảo Tri Thức ngập hoa mai, hoa đào, lồng đèn và bánh chưng xanh. Diện khăn đóng, gửi thiệp chúc Tết để cả năm may mắn nhé!',
    activities: [
      'Du xuân quanh quảng trường: cây mai, cây đào, cây nêu, mâm bánh chưng — tối đến có bắn pháo hoa',
      'Gửi thiệp chúc Tết (chạm vào Kỳ lân của đồng nghiệp) — cả hai được thêm Xu',
      'Diện trang phục giới hạn: Khăn đóng, Áo gấm Tết, Gùi hoa mai, Mưa hoa mai, Mưa hoa đào',
      'Trả lời câu hỏi về phong tục ngày Tết trong Tri Thức và khi chạy',
    ],
    cardName: 'thiệp chúc Tết',
    cardHint: 'Ví dụ: Chúc thầy cô năm mới an khang, dồi dào sức khoẻ và thật nhiều niềm vui!',
    cards: [
      { id: 'li-xi', icon: '🧧', title: 'Chúc mừng năm mới', colors: ['#FFEBEE', '#C8102E'] },
      { id: 'hoa-mai', icon: '🌼', title: 'Vạn sự như ý', colors: ['#FFF8E1', '#8A5A00'] },
      { id: 'hoa-dao', icon: '🌸', title: 'Xuân an khang', colors: ['#FCE4EC', '#AD1457'] },
      { id: 'long-den', icon: '🏮', title: 'Năm mới bình an', colors: ['#FFF3E0', '#B23C00'] },
    ],
    cardBonusCoins: 5,
  },
];

/** Câu hỏi chỉ xuất hiện khi sự kiện đang diễn ra (a[0] là đáp án đúng). */
export const EVENT_QUESTIONS = [
  { event: 'tri-an-2011', topic: 'event', q: 'Ngày 20/11 hằng năm là ngày gì?', a: ['Ngày Nhà giáo Việt Nam', 'Ngày Phụ nữ Việt Nam', 'Ngày Sách và Văn hoá đọc', 'Ngày Khoa học và Công nghệ'] },
  { event: 'tri-an-2011', topic: 'event', q: 'Ngày 20/11 chính thức mang tên "Ngày Nhà giáo Việt Nam" từ năm nào?', a: ['1982', '1958', '1975', '1990'], explain: 'Quyết định 167-HĐBT ngày 28/9/1982 lấy ngày 20/11 làm Ngày Nhà giáo Việt Nam.' },
  { event: 'tri-an-2011', topic: 'event', q: 'Trước năm 1982, ngày 20/11 ở Việt Nam được kỷ niệm với tên gọi nào?', a: ['Ngày Quốc tế Hiến chương các nhà giáo', 'Ngày Khuyến học', 'Ngày Sách Việt Nam', 'Ngày Tựu trường'], explain: 'Từ năm 1958, Việt Nam kỷ niệm "Ngày Quốc tế Hiến chương các nhà giáo" vào 20/11.' },
  { event: 'tri-an-2011', topic: 'event', q: 'Ngày Nhà giáo Thế giới (do UNESCO khởi xướng) là ngày nào?', a: ['5/10', '20/11', '1/6', '8/9'] },
  { event: 'tri-an-2011', topic: 'event', q: 'Hoàn thành câu ca dao: "Muốn sang thì bắc cầu Kiều, muốn con hay chữ thì…"', a: ['yêu lấy thầy', 'chăm học bài', 'mua nhiều sách', 'đi học sớm'] },
  { event: 'tri-an-2011', topic: 'event', q: 'Theo tục ngữ "Mồng một tết cha, mồng hai tết mẹ…", Tết thầy là ngày nào?', a: ['Mồng ba', 'Mồng bốn', 'Rằm tháng Giêng', 'Mồng năm'] },
  { event: 'tri-an-2011', topic: 'event', q: '"Tôn sư trọng đạo" có nghĩa là gì?', a: ['Tôn kính thầy, coi trọng đạo lý', 'Tôn trọng luật giao thông', 'Học giỏi để làm thầy', 'Chỉ nghe lời thầy dạy'] },
  { event: 'tri-an-2011', topic: 'event', q: '"Nhất tự vi sư, bán tự vi sư" muốn nói điều gì?', a: ['Dạy ta một chữ, nửa chữ cũng là thầy', 'Một người thầy dạy nửa lớp', 'Chỉ cần học một chữ mỗi ngày', 'Thầy giỏi hơn trò một nửa'] },
  { event: 'tri-an-2011', topic: 'event', q: 'Câu tục ngữ nào nói về vai trò không thể thiếu của người thầy?', a: ['Không thầy đố mày làm nên', 'Ăn quả nhớ kẻ trồng cây', 'Có công mài sắt có ngày nên kim', 'Gần mực thì đen, gần đèn thì rạng'] },
  { event: 'tri-an-2011', topic: 'event', q: 'Người thầy nổi tiếng thời Trần, từng dâng "Thất trảm sớ", là ai?', a: ['Chu Văn An', 'Nguyễn Trãi', 'Lê Quý Đôn', 'Nguyễn Bỉnh Khiêm'] },
  { event: 'tri-an-2011', topic: 'event', q: 'Quốc Tử Giám — được xem là trường đại học đầu tiên của Việt Nam — lập năm nào?', a: ['1076', '1010', '1225', '1428'] },
  { event: 'tri-an-2011', topic: 'event', q: '"Vì lợi ích mười năm thì phải trồng cây, vì lợi ích trăm năm thì phải…"', a: ['trồng người', 'xây trường', 'đọc sách', 'giữ rừng'], explain: 'Lời Chủ tịch Hồ Chí Minh về sự nghiệp giáo dục.' },
  { event: 'tri-an-2011', topic: 'event', q: 'Hình ảnh "người lái đò" trong văn thơ thường ẩn dụ cho ai?', a: ['Thầy cô giáo', 'Người nông dân', 'Bác sĩ', 'Người lính'] },
  { event: 'tri-an-2011', topic: 'event', q: 'Gửi lời tri ân để người khác thấy được quan tâm, trân trọng — đó là biểu hiện của giá trị nào ở VA?', a: ['Nhân ái', 'Khai phóng', 'Bản lĩnh', 'Tri thức'], explain: 'Nhân ái là biết nghĩ cho người khác.' },

  // Noel
  { event: 'noel', topic: 'event', q: 'Lễ Giáng sinh được đón mừng vào ngày nào hằng năm?', a: ['25/12', '24/11', '1/1', '31/10'] },
  { event: 'noel', topic: 'event', q: 'Từ "Noel" mà người Việt quen dùng đến từ ngôn ngữ nào?', a: ['Tiếng Pháp', 'Tiếng Anh', 'Tiếng Đức', 'Tiếng Tây Ban Nha'], explain: 'Trong tiếng Pháp, Giáng sinh là "Noël".' },
  { event: 'noel', topic: 'event', q: '"Merry Christmas" có nghĩa là gì?', a: ['Chúc Giáng sinh vui vẻ', 'Chúc mừng sinh nhật', 'Chúc ngủ ngon', 'Chúc mừng năm mới'] },
  { event: 'noel', topic: 'event', q: 'Trong truyện kể, xe trượt tuyết của ông già Noel do con vật nào kéo?', a: ['Tuần lộc', 'Ngựa vằn', 'Chó sói', 'Lạc đà'] },
  { event: 'noel', topic: 'event', q: 'Chú tuần lộc nổi tiếng có chiếc mũi đỏ tên là gì?', a: ['Rudolph', 'Bambi', 'Olaf', 'Simba'] },
  { event: 'noel', topic: 'event', q: 'Trên đỉnh cây thông Noel người ta thường gắn gì?', a: ['Ngôi sao', 'Quả bóng đá', 'Chiếc lá', 'Đồng hồ'] },
  { event: 'noel', topic: 'event', q: 'Một bông tuyết thường có mấy nhánh chính?', a: ['6', '4', '5', '8'], explain: 'Phân tử nước xếp thành mạng tinh thể hình lục giác nên bông tuyết thường có 6 nhánh.' },
  { event: 'noel', topic: 'event', q: 'Ở Việt Nam, nơi nào mùa đông có thể xuất hiện tuyết hoặc băng giá?', a: ['Đỉnh Fansipan (Lào Cai)', 'Đảo Phú Quốc', 'TP. Cần Thơ', 'Bãi biển Vũng Tàu'] },
  { event: 'noel', topic: 'event', q: 'Người dân nước Úc đón Giáng sinh vào mùa nào?', a: ['Mùa hè', 'Mùa đông', 'Mùa xuân', 'Mùa thu'], explain: 'Úc nằm ở Nam bán cầu nên tháng 12 là mùa hè.' },
  { event: 'noel', topic: 'event', q: 'Trong bài hát "Jingle Bells", "bells" nghĩa là gì?', a: ['Những chiếc chuông', 'Những ngôi sao', 'Những món quà', 'Những bông tuyết'] },
  { event: 'noel', topic: 'event', q: 'Cây thông thuộc nhóm thực vật nào?', a: ['Hạt trần', 'Hạt kín', 'Rêu', 'Dương xỉ'], explain: 'Hạt thông nằm lộ trên vảy của nón, không có quả bao bọc.' },
  { event: 'noel', topic: 'event', q: 'Hằng năm, thành phố nào tặng cây thông Noel cho Quảng trường Trafalgar ở London?', a: ['Oslo (Na Uy)', 'Paris (Pháp)', 'Rome (Ý)', 'Berlin (Đức)'], explain: 'Từ năm 1947, Oslo tặng cây thông để cảm ơn nước Anh đã giúp đỡ trong Thế chiến II.' },
  { event: 'noel', topic: 'event', q: 'Lớp mình góp quà Giáng sinh tặng các bạn có hoàn cảnh khó khăn — đó là biểu hiện của giá trị nào ở VA?', a: ['Nhân ái', 'Khai phóng', 'Trách nhiệm', 'Bản lĩnh'], explain: 'Nhân ái là biết nghĩ cho người khác.' },

  // Tết Nguyên đán
  { event: 'tet', topic: 'event', q: 'Tết Nguyên đán được tính theo lịch nào?', a: ['Âm lịch', 'Dương lịch', 'Lịch học kỳ', 'Lịch Maya'] },
  { event: 'tet', topic: 'event', q: 'Theo truyền thuyết, ai là người làm ra bánh chưng, bánh giầy dâng vua Hùng?', a: ['Lang Liêu', 'Thánh Gióng', 'Sơn Tinh', 'Mai An Tiêm'] },
  { event: 'tet', topic: 'event', q: 'Trong sự tích xưa, chiếc bánh chưng hình vuông tượng trưng cho điều gì?', a: ['Đất', 'Trời', 'Mặt trăng', 'Biển cả'], explain: 'Bánh chưng vuông tượng trưng cho Đất, bánh giầy tròn tượng trưng cho Trời.' },
  { event: 'tet', topic: 'event', q: 'Lễ tiễn ông Công, ông Táo về trời diễn ra vào ngày nào (âm lịch)?', a: ['23 tháng Chạp', '30 tháng Chạp', 'Mùng 1 tháng Giêng', 'Rằm tháng Giêng'] },
  { event: 'tet', topic: 'event', q: 'Theo dân gian, ông Táo cưỡi con vật nào về trời?', a: ['Cá chép', 'Rồng', 'Chim hạc', 'Ngựa trắng'] },
  { event: 'tet', topic: 'event', q: 'Loài hoa nào đặc trưng cho ngày Tết ở miền Nam?', a: ['Hoa mai vàng', 'Hoa đào', 'Hoa phượng', 'Hoa sen'] },
  { event: 'tet', topic: 'event', q: 'Loài hoa nào đặc trưng cho ngày Tết ở miền Bắc?', a: ['Hoa đào', 'Hoa mai vàng', 'Hoa sữa', 'Hoa bằng lăng'] },
  { event: 'tet', topic: 'event', q: 'Tháng cuối cùng của năm âm lịch được gọi là gì?', a: ['Tháng Chạp', 'Tháng Giêng', 'Tháng Một', 'Tháng Ngâu'] },
  { event: 'tet', topic: 'event', q: 'Người đầu tiên bước vào nhà trong năm mới được gọi là người gì?', a: ['Người xông đất', 'Người giữ cửa', 'Người gác đêm', 'Người dẫn đường'] },
  { event: 'tet', topic: 'event', q: 'Thời khắc chuyển từ năm cũ sang năm mới gọi là gì?', a: ['Giao thừa', 'Hoàng hôn', 'Tất niên', 'Nguyên tiêu'] },
  { event: 'tet', topic: 'event', q: 'Hoàn thành câu đối: "Thịt mỡ, dưa hành, câu đối đỏ / Cây nêu, tràng pháo, …"', a: ['bánh chưng xanh', 'hoa mai vàng', 'mâm ngũ quả', 'phong bao đỏ'] },
  { event: 'tet', topic: 'event', q: 'Vua Quang Trung đại phá quân Thanh vào dịp Tết năm nào?', a: ['Kỷ Dậu 1789', 'Mậu Thân 1788', 'Ất Dậu 1285', 'Mậu Tuất 938'], explain: 'Chiến thắng Ngọc Hồi – Đống Đa diễn ra vào mùng 5 Tết Kỷ Dậu 1789.' },
  { event: 'tet', topic: 'event', q: 'Hoàn thành câu nói dân gian: "Đầu năm mua muối, cuối năm mua…"', a: ['vôi', 'gạo', 'đường', 'hoa'] },
  { event: 'tet', topic: 'event', q: 'Năm Đinh Mùi 2027 là năm con gì?', a: ['Con Dê', 'Con Ngựa', 'Con Khỉ', 'Con Rồng'] },
  { event: 'tet', topic: 'event', q: 'Tự tay gói bánh, dọn nhà đón Tết cùng gia đình là cách thể hiện giá trị nào ở VA rõ nhất?', a: ['Trách nhiệm', 'Khai phóng', 'Tri thức', 'Bản lĩnh'], explain: 'Biết góp sức và lo cho việc chung của gia đình là sống có trách nhiệm.' },
];

/** Cộng năm vào mốc MM-DD của lịch cố định; `end` nhỏ hơn `start` = vắt qua năm mới. */
function yearlyRange(event, year) {
  return { from: `${year}-${event.start}`, to: `${event.start <= event.end ? year : year + 1}-${event.end}` };
}

/**
 * Đợt đang diễn ra hoặc sắp tới gần nhất của một sự kiện.
 *
 * @param {(typeof EVENTS)[number]} event
 * @param {string} todayIso ngày YYYY-MM-DD
 * @returns {{ from: string, to: string } | null} null = chưa có lịch (hết danh sách năm)
 */
export function eventRange(event, todayIso) {
  const year = Number(todayIso.slice(0, 4));
  const ranges = event.ranges ?? [year - 1, year, year + 1].map((y) => yearlyRange(event, y));
  return ranges.find((r) => r.to >= todayIso) ?? null;
}

/**
 * Sự kiện đang diễn ra theo ngày. Máy chủ dùng cùng luật: `_event_on` trong supabase/sql/09_events.sql.
 *
 * @param {Date} date
 * @param {{ id?: string, mode?: 'auto' | 'on' | 'off' } | null} [override]
 * @returns {string | null} id sự kiện
 */
export function activeEventId(date, override = null) {
  if (override?.mode === 'on' && override.id) return override.id;
  if (override?.mode === 'off') return null;
  const pad = (n) => String(n).padStart(2, '0');
  const today = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const e = EVENTS.find((ev) => {
    const range = eventRange(ev, today);
    return range && range.from <= today;
  });
  return e?.id ?? null;
}

/**
 * @param {string | null | undefined} id
 * @returns {(typeof EVENTS)[number] | undefined}
 */
export function getEvent(id) {
  return EVENTS.find((e) => e.id === id);
}

/**
 * Tìm mẫu thiệp trong mọi sự kiện (thiệp nhận được vẫn mở được khi sự kiện đã qua).
 *
 * @param {string} cardId
 * @returns {{ event: (typeof EVENTS)[number], card: (typeof EVENTS)[number]['cards'][number] } | null}
 */
export function findCard(cardId) {
  for (const event of EVENTS) {
    const card = event.cards.find((c) => c.id === cardId);
    if (card) return { event, card };
  }
  return null;
}
