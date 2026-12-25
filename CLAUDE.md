# CLAUDE.md — Kỳ Lân Tri Thức

Game giáo dục 3D trên web cho VA Schools. Nhân vật chính là **linh vật Kỳ lân của trường**
(đỏ, chibi, sừng vàng, lông mày vàng xoắn, tay 4 ngón — KHÔNG phải ngựa trắng có sừng), có thể
thay trang phục/phụ kiện. **Đọc `docs/GAME_DESIGN.md` trước** — đó là thiết kế game đã thống nhất
với người dùng (hạng, XP/Xu, 5 giá trị, lộ trình, màu & font thương hiệu).

Người dùng là người mới học lập trình: giải thích bằng tiếng Việt đơn giản, hướng dẫn từng bước
có thể làm theo bằng cách bấm chuột; Claude viết toàn bộ code.

## Stack

- **Vite** (dev server + build), **Three.js** (`three` + `three/addons/...`), HTML5/CSS thuần.
- Trang quản trị dùng thêm `@gltf-transform/*` + `meshoptimizer` (chỉ để nén file .glb, tải lười — game không tải).
- JavaScript ES Modules (không TypeScript, không framework UI). Không thêm dependency mới
  nếu chưa thật sự cần — hỏi người dùng trước.

## Lệnh

```bash
npm install       # cài dependency
npm run dev       # chạy dev server (không có .env.local → chế độ ngoại tuyến, lưu trên máy)
npm run build     # build production vào dist/ — chạy lệnh này để kiểm tra trước khi commit
npm run preview   # xem bản build
npm run gen:sql   # sinh lại supabase/setup.sql từ supabase/sql/*.sql + dữ liệu trong src/
npm run test:sql  # chạy kiểm thử máy chủ trên PostgreSQL 16 tạm (cần initdb/pg_ctl)
```

Chế độ trực tuyến bật khi có `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` (Vercel env hoặc
`.env.local`). Hướng dẫn cài đặt cho người dùng: `docs/HUONG_DAN_TRIEN_KHAI.md`.

## Cấu trúc thư mục

```
docs/GAME_DESIGN.md   # thiết kế game đã chốt — nguồn sự thật cho tính năng
docs/HUONG_DAN_TRIEN_KHAI.md # hướng dẫn bấm chuột: Supabase, Google, Vercel, tên miền
docs/mascot-reference/ # ẢNH MẪU mascot chuẩn + bảng sticker → cảm xúc — đối chiếu khi chỉnh hình 3D
index.html            # game: canvas + HUD + thanh điều hướng + bảng trượt + toast + loading
admin.html            # trang quản trị (/admin) cho giáo viên, BGH, quản trị
vercel.json           # cache, header bảo mật, cleanUrls, chuyển tiếp /vr360/ → tour ảnh 360° của trường (vite.config.js: như vậy khi chạy thử)
public/               # icon, manifest.webmanifest + sw.js (PWA), og-image, maintenance-kylan.webp (ảnh bảo trì),
                      #   dest-school.webp / dest-island.webp (ảnh thẻ màn chọn nơi đi)
supabase/
  sql/01..10_*.sql    # máy chủ: 01 bảng, 02 hàm phụ, 03 RPC người chơi, 04 xã hội, 05 nhân viên,
                      #   06 quyền (luôn chạy cuối), 07 đổi quà, 08 thú cưng, 09 sự kiện, 10 Rung Chuông Vàng,
                      #   11 nhân vật (bảng characters + kho Storage "characters" cho file .glb),
                      #   12 nhiệm vụ khám phá đảo (complete_quest) + cho thú ăn (feed_animal),
                      #   13 kho báu ẩn (claim_treasure), 14 Kỳ lân đi học (visit_school_room)
  setup.sql           # SINH TỰ ĐỘNG (npm run gen:sql) — file người dùng dán vào SQL Editor
  tests/              # auth_stub.sql + test_game.sql (npm run test:sql)
scripts/              # gen-seed.mjs (sinh setup.sql), test-sql.sh
src/
  main.js             # entry: lắp ráp module + animation loop duy nhất
  config.js           # hằng số cân bằng game (điểm thưởng, Giờ Vàng, giới hạn ngày…) — cũng được
                      #   gen-seed.mjs đẩy vào bảng game_settings, nên máy chủ dùng cùng con số
  tokens.css / components.css / style.css  # màu-font VA, nút/hộp thoại dùng chung, giao diện game
  data/               # dữ liệu tĩnh, không logic (cũng được sinh vào setup.sql)
    ranks.js          # 7 hạng + getRankInfo(xp)
    items.js          # danh mục trang phục, slot, độ hiếm
    questions.js      # ngân hàng câu hỏi (a[0] luôn là đáp án đúng)
    lines.js          # câu thoại của Kỳ lân
    stickers.js       # 12 sticker gửi nhanh (bộ cố định)
    gifts.js          # quà hiện vật ban đầu (đổi bằng Xu; BGH sửa trong trang quản trị)
    pets.js           # 8 thú cưng + thông số dựng hình (look) + tỉ lệ nở
    events.js         # sự kiện theo mùa: 20/11, Noel, Tết (lịch MM-DD hoặc `ranges` từng năm cho Tết âm lịch, thiệp,
                      #   câu hỏi, kiểu trang trí `decor`) + activeEventId(), eventRange(), findCard()
    characters.js     # nhân vật dựng sẵn Kỳ lân Nam / Nữ + ô động tác (ANIMATION_SLOTS) + nhận diện tên clip (CLIP_PATTERNS,
                      #   SLOW_WALK_PATTERN: clip `walk_slow` đi thong thả, game tự dùng)
    school.js         # Trường VA thật theo tour VR360: 10 khu, 14 sơ đồ tầng (ảnh thật), 91 điểm chụp 360° (mã ảnh,
                      #   vị trí trên sơ đồ, hướng bắc, mũi tên nối điểm — cầu thang nối tầng, sàn trống `free` quanh chỗ
                      #   đặt máy), SCHOOL_VISIT_ROOMS (tính thưởng), SCHOOL_GUIDE (lời Kỳ lân giới thiệu từng nơi)
    schoolWays.js     # lối đi thật của 212 mũi tên, đo bằng mắt trên ảnh 360°: các chỗ Kỳ lân đi qua [hướng, cách máy chụp,
                      #   cao hơn sàn] — đúng cửa, đúng bậc thang; `edge`: mép sàn đầu cầu thang đi xuống
  game/               # logic thuần, KHÔNG đụng DOM/Three.js
    progress.js       # mặt tiền duy nhất UI gọi: đọc đồng bộ, ghi bất đồng bộ (trả {state})
    localBackend.js   # luật thưởng chạy trên máy (ngoại tuyến) — giữ khớp với supabase/sql
    remoteBackend.js  # gọi RPC Supabase cùng tên hàm
    missions.js       # nhiệm vụ ngày (chọn theo ngày) + tiến độ
    milestones.js     # mốc quãng đường (1–42 km): mốc kế tiếp, huy hiệu mốc cao nhất trên bảng tên
    quests.js         # nhiệm vụ khám phá đảo: chọn 3 nhiệm vụ theo ngày (ngoại tuyến) + trạng thái
    storage.js        # localStorage an toàn
    time.js           # ngày (giờ VN), Giờ Vàng
    bellClock.js      # đồng hồ trận Rung Chuông Vàng (cùng công thức với _bell_phase)
    localBell.js      # Rung Chuông Vàng luyện tập ngoại tuyến (bạn ảo, cùng luật máy chủ)
  net/
    supabase.js       # client (tải lười), đăng nhập Google, kiểm tra tên miền email
    multiplayer.js    # cùng đảo: Realtime presence/broadcast (hoặc BroadcastChannel khi ngoại tuyến)
  audio/sfx.js        # âm thanh tổng hợp bằng Web Audio (không file âm thanh: bước chân, chuông trường…), nút tắt tiếng
  scene/              # Three.js
    world.js          # renderer, camera, OrbitControls, chạm vào object (chọn vật đang thấy trên cùng, bỏ qua vật ẩn),
                      #   lệch khung khi mở bảng,
                      #   chế độ nhìn quanh ảnh 360° (setLookAround: kéo để xoay, cuộn / chụm 2 ngón để phóng to;
                      #   setLookAutoZoom: phóng tự động khi Kỳ lân đi xa; lookFov: góc nhìn chưa kể phóng tự động;
                      #   poseLook: đặt camera tạm theo một góc nhìn khác — vẽ cảnh cũ lúc hoà hai cảnh)
    lights.js         # ánh sáng + environment map
    islandLayout.js   # KÍCH THƯỚC & bố cục đảo (bán kính cỏ/cát, vị trí Vùng Đất, đường vòng, điểm nhấn,
                      #   đồi HILLS + terrainHeight, cầu gỗ BRIDGE + bridgeHeight) — nguồn sự thật chung
    island.js         # hòn đảo: quảng trường, 5 đường đi + đường vòng, 5 Vùng Đất (cột + cảnh), bãi cát, va chạm, độ cao
                      #   (+ addRegion: vùng ngoài đảo như Trường VA tự lo độ cao & va chạm; petSpot: chỗ thú cưng đứng)
    schoolLayout.js   # Trường VA giữa biển: mỗi điểm chụp một ô riêng (spotOrigin, spotIndexAt), hướng yaw ↔ toạ độ,
                      #   sàn trống (freeRadius, freeScale), chỗ đứng không che mũi tên (restPoint, badgePitch), xếp chồng
                      #   huy hiệu mũi tên quá sát nhau (stackBadges), né nút / bảng nổi của giao diện theo cụm xếp chồng
                      #   (stackGroups + dodgeGroups: dịch tới chỗ trống gần nhất, không đè nhau; còn chỗ thì né cả khuôn
                      #   mặt Kỳ lân; cụm quá rộng thì né từng huy hiệu), nhãn mũi tên (linkLabel: ⬆️ lên / ⬇️ xuống lầu,
                      #   🚶 sang khu khác + dòng nhỏ "Lên Tầng 2" / tên khu), đường dẫn ảnh tour (tileUrl, thumbUrl,
                      #   mapImageUrl), chỗ rơi xu / hộp quà trên sàn trống, tránh lối ra (pickupPoint) — logic thuần
    schoolPaths.js    # đường đi qua cửa / cầu thang theo schoolWays.js: đường ra (departPath), đường vào nơi mới + chỗ đứng
                      #   (arrivalPlan), cong mềm, vòng quanh camera, chậm lại ở khúc cua / bậc thang (setPathSpeed), độ
                      #   cao bậc thang (wayHeight), chỗ thú cưng đi theo (followSpot) — logic thuần
    lookAim.js        # khung hình & camera êm trong ảnh 360°: hướng nhìn, cúi, phóng để Kỳ lân nằm gọn trong khung
                      #   (frameFor), quay bằng lò xo có giới hạn tốc độ & gia tốc (stepAim) — logic thuần
    dissolve.js       # hoà hai cảnh đang chuyển động như trong phim: chụp khung cảnh cũ (grab), phủ lên cảnh mới (cover)
    panorama.js       # ảnh 360° dạng hộp 6 mặt ghép mảnh (định dạng 3DVista): mờ → nét theo mức, chỉ tải mảnh đang nhìn thấy,
                      #   hàng đợi ưu tiên, giới hạn số mảnh nét (bộ nhớ), hoà ảnh khi chuyển điểm
    school.js         # sân khấu Trường VA: ảnh 360° của điểm đang đứng (+ điểm sắp tới: prepare → swap → showShot / endCross),
                      #   mũi tên trên sàn + huy hiệu đứng thẳng cỡ cố định (bấm được, nhãn nơi tới — lên / xuống lầu hay
                      #   sang khu khác thì hai dòng; quá sát nhau thì tự xếp chồng theo chỗ thật trên màn hình mỗi khung
                      #   hình; nằm dưới nút / bảng nổi của giao diện (hudRects) thì trượt ra chỗ trống — luôn đọc được, bấm
                      #   được; Kỳ lân đứng yên thì né cả khuôn mặt Kỳ lân; arrows: bề ngang & độ cao huy hiệu trên màn
                      #   hình để Kỳ lân đứng không che), bóng Kỳ lân,
                      #   bảng tên lướt qua dưới huy hiệu thì mờ đi cho nhãn đọc rõ (nameTags),
                      #   chỉ cho đi trên sàn trống (region cho island.addRegion; setFreeWalk khi Kỳ lân tự đi)
    nature.js         # cây cối (InstancedMesh: tán tròn, thông, anh đào, lá vàng, dừa), bụi, đá, nấm, cỏ cao + điểm nhấn:
                      #   hồ sen, cối xay gió, khu cắm trại, chòi nghỉ, vườn đá tre, hải đăng, dù bãi biển
    wildlife.js       # động vật: bướm, thỏ & hươu (chạy trốn khi chạy nhanh tới gần; đi chậm thì cho ăn được), vịt, cua
    mounts.js         # thú cưỡi gắn dưới chân Kỳ lân: ván trượt VA, mây thần (dùng chung geometry); vào cua thì cả người
                      #   và ván cùng nghiêng
    treasure.js       # kho báu ẩn: chọn chỗ giấu theo ngày (treasureSpot) + rương lấp lánh nửa vùi
    spring.js         # lò xo tắt dần tới hạn (springTo, turnTo): nhịp bước, quay người, nghiêng người, bám vị trí êm;
                      #   createTurnMeter: đo tốc độ quay người
    movement.js       # điều khiển nhân vật theo hướng camera, va chạm, quay mặt, setSpeedScale (đi chậm trong trường);
                      #   update(…, steer = false) khi nơi khác đang tự điều khiển Kỳ lân (không giành hướng mặt)
    pickups.js        # xu vàng rơi & hộp quà bất ngờ (hiển thị + phát hiện nhặt); setArea: rơi trong vùng riêng (nơi đang
                      #   đứng trong Trường VA: vài xu, cột sáng thấp), null = khắp đảo
    mascot.js         # Kỳ lân VA: lắp ráp thân/đầu, nét mặt, tư thế, emote(), setMood(),
                      #   setVariant('male'|'female'), setCustomModel(glb) (model 3D tải lên → customModel.js),
                      #   onStep (bàn chân chạm đất), setLocomotion(speed, inPlace: bước tại chỗ để quay người)
    customModel.js    # phát động tác model 3D tải lên thật mượt: nhịp chân theo tốc độ thật (không trượt chân), hoà đứng /
                      #   đi thong thả / đi / chạy, cảm xúc tách theo vùng (vừa đi vừa vẫy tay), giữ dáng khi suy nghĩ,
                      #   nghiêng vào cua, quay tại chỗ thì nhấc chân; thiếu động tác đi → tự nhún nhảy
    mascotParts.js    # dựng chi tiết: bờm lửa cánh hoa, sừng, mắt/miệng nhiều kiểu, tay, huy hiệu, nét Kỳ lân Nữ
    emotes.js         # bộ cảm xúc theo sticker (wave, happy, cheer, oops, think, cry, faint, cool, bored)
    outfits.js        # dựng & gắn trang phục 3D theo item.model
    fx.js             # hạt hiệu ứng (xu, sao, vòng sáng) dùng pool
    nameTag.js        # bảng tên trên đầu: "Họ và tên (Google) - Hạng" / phòng ban, dải màu Nhà, huy hiệu mốc
                      #   (lockNameTagFov: giữ cỡ như trên đảo khi camera nhìn rộng trong Trường VA)
    remotePlayers.js  # Kỳ lân người khác: bám vị trí bằng lò xo, chân bước theo đúng tốc độ, LOD theo khoảng cách
                      #   (reveal / keepDetail: hiện đúng người của từng cảnh lúc hoà hai cảnh Trường VA)
    quality.js        # tự giảm/tăng chất lượng theo FPS
    stickerBubble.js  # bong bóng sticker cạnh đầu Kỳ lân
    pets.js           # thú cưng chibi dựng bằng code + đi theo chủ (carry: theo chủ qua cửa, lên xuống bậc thang)
    eventDecor.js     # trang trí đảo theo sự kiện: cổng, hạt rơi theo Kỳ lân (cánh hoa / tuyết), gọi 3 file dưới
    eventProps.js     # đồ quanh quảng trường: Noel (cây thông, người tuyết, xe tuần lộc, lều tuyết), Tết (mai, đào, nêu…)
    snowCover.js      # tuyết phủ cỏ, cây, mái nhà dịp Noel (thêm vào shader của vật liệu có sẵn)
    fireworks.js      # pháo hoa đêm Tết
    seeThrough.js     # vật cao mảnh (cây nêu) tự mờ đi khi chắn giữa camera và Kỳ lân
    lowPoly.js        # part + mergedMesh: ghép nhiều khối khác màu thành một mesh
    goldenBell.js     # chuông vàng 3D trên quảng trường
    scenery.js        # cảnh trang trí: mây, nước nông, đảo xa, hoa trên cỏ, chim
    labelFader.js     # biển chữ mờ dần khi ở xa (sprite.userData.fade = { near, far, overview })
    dayCycle.js       # ngày–hoàng hôn–đêm theo giờ VN (?time=19.5 để xem thử): trời, nắng, sao, đèn lồng, đom đóm
                      #   (setHourOverride: trong Trường VA giữ ánh sáng buổi trưa cho khớp ảnh chụp)
    sea.js            # biển lấp lánh, cá nhảy, thuyền buồm VA
    zoneGrowth.js     # trang trí Vùng Đất theo cấp 0–4 (hoa → pha lê → sao → cầu vồng)
    loader.js         # tải .glb (nhân vật 3D tải lên; clone giữ khung xương, giải nén meshopt)
  ui/                 # DOM
    dom.js            # h() tạo phần tử, formatNumber
    hud.js            # thanh hạng/XP/Xu/chuỗi, thanh Khám phá, số người online, nút âm thanh
    feedback.js       # toast, hộp thoại xác nhận/chúc mừng, bong bóng thoại (trượt xuống dưới toast nếu toast che)
    sheet.js          # bảng trượt dùng chung (variant 'side' = không che Kỳ lân)
    controls.js       # bàn phím (mũi tên/WASD/Shift) + cần điều khiển ảo trên điện thoại
    accountView.js    # màn hình đăng nhập + đặt bảng tên
    profileCard.js    # thẻ người chơi khác: thả tim, gửi lời cảm ơn
    flyFx.js          # xu/XP "bay" lên HUD
    quickActions.js   # cột nút tròn bên phải (sticker, ảnh, quà, thú cưng, sự kiện, 🔔) + bảng chọn sticker
    photoView.js      # đếm ngược, khung ảnh VA, tải về/chia sẻ
    giftShopView.js / petView.js / cardView.js / eventView.js / bellView.js
    peopleView.js     # danh sách người cùng đảo (bấm 👥) + nút "Tới chỗ bạn"
    milestonesView.js # bảng mốc quãng đường (bấm ô 🏃)
    schoolView.js     # Trường VA: viên 📍 vị trí, 📒 Sổ tay trường (album ảnh), 🗺️ bản đồ tầng thật (mở đúng thẻ khu · tầng
                      #   đang đứng, bấm nơi đã ghé để tới nhanh), màn che khi vào / rời trường
    minimap.js        # bản đồ nhỏ góc phải: đảo, đường, Vùng Đất, bạn bè, vị trí & hướng của mình
                      #   (trong trường: ảnh sơ đồ tầng thật + các điểm + hướng đang nhìn)
    badgeTip.js       # chú thích nhỏ cạnh con trỏ (tên mốc khi rê vào huy hiệu bảng tên)
    hudRects.js       # khung các nút / bảng nổi đang hiện (thẻ hạng, hàng viên, thanh khám phá, bản đồ nhỏ, cột nút tròn,
                      #   thanh điều hướng, cần điều khiển, nút hành động) — đo lại 4 lần / giây (bỏ qua lúc nảy / bật ra,
                      #   phủ cả tầm nhấp nhô); huy hiệu mũi tên Trường VA né
    interactPrompt.js # nút hành động nổi ("🥕 Cho thỏ ăn", "⛏️ Đào kho báu", phím E) — nhiều nguồn, ưu tiên theo priority
                      #   (điện thoại: nằm giữa cần điều khiển và cột nút nhanh, không đè chỗ chạm)
    maintenanceView.js # màn hình "Đang bảo trì" (Kỳ lân ló đầu + lời nhắn của quản trị)
    destinationView.js # màn chọn nơi đi khi vào game: thẻ 🏫 Trường VA / 🏝️ Đảo (ảnh, tiến độ, "Lần trước")
    quizView.js / wardrobeView.js (+ tab 🦄 Nhân vật) / ranksView.js / todayView.js / quickQuestionView.js
  features/           # điều phối 1 tính năng lớn: nối scene + game + ui (không chứa luật thưởng)
    session.js        # khởi động: ngoại tuyến hay đăng nhập + hồ sơ (+ chặn khi bảo trì)
    destination.js    # vào game: chọn Tham quan Trường VA hay Khám phá Đảo (nhớ lần trước) → vào trường / màn chào lượn đảo
    maintenance.js    # đang chơi mà quản trị bật bảo trì → hiện màn hình bảo trì; tắt → tự tải lại
    rewards.js        # hiệu ứng nhận thưởng, lên hạng
    milestones.js     # mốc quãng đường: bấm ô 🏃 xem mốc, ăn mừng khi vừa qua mốc
    characters.js     # nhân vật: danh mục, áp nhân vật lên Kỳ lân (mình + người khác), chọn nhân vật
    badgeTips.js      # rê chuột / chạm vào huy hiệu trên bảng tên → hiện tên mốc
    minimap.js        # nối vị trí Kỳ lân / bạn bè / Vùng Đất với bản đồ nhỏ
    menu.js           # các nút điều hướng → mở bảng tương ứng
    quests.js         # nhiệm vụ khám phá (tới điểm nhấn, lên đồi, chạy vòng đảo, tìm thỏ) + cho thú ăn
    treasure.js       # kho báu ẩn: vùng gợi ý trên bản đồ nhỏ, nút ⛏️ Đào, trao thưởng (claim_treasure)
    school.js         # Kỳ lân đi học (ảnh 360° thật): nút 🏫/🏝️ (chuông vào học); bấm mũi tên → Kỳ lân đi tới nơi mới
                      #   (schoolTrip.js); đứng ~1 giây → lời giới thiệu + visit_school_room;
                      #   chỉ thấy người cùng điểm; mở Sổ tay / bản đồ thì khung hình dịch (setPanelFocus) cho bảng bên khỏi
                      #   che Kỳ lân; thưởng như trên đảo: quãng tự đi tính km (explore.addWalked), câu hỏi dọc đường chờ
                      #   đứng lại (setQuestionGate), xu & hộp quà rơi ở nơi đang đứng (placePickups → setPickupArea)
    schoolTrip.js     # một chuyến qua cửa / cầu thang trong Trường VA: quay người → đi đúng lối thật (schoolPaths) → hoà hai
                      #   cảnh đang chuyển động (dissolve: bên cũ Kỳ lân vẫn bước ra, bên mới đã bước vào; máy yếu thì cảnh
                      #   cũ là ảnh tĩnh) → tới chỗ đứng, quay lại nhìn người chơi; camera lookAim; chờ ảnh tải chậm, báo khi
                      #   mất mạng, huỷ giữa chừng; mang theo thú cưng & thú cưỡi
    mounts.js         # nút 🛹: đi bộ → ván trượt → mây thần (mở khoá theo km), tốc độ cưỡi, gửi cho người khác thấy
    explore.js        # Khám phá Vùng Đất: chạy, câu hỏi mỗi 100 m, cột Vùng Đất, xu, hộp quà (dùng chung với Trường VA:
                      #   addWalked, setQuestionGate, setPickupArea)
    social.js         # nhiều người chơi trên đảo + chạm vào Kỳ lân người khác + thiệp sự kiện
    expressions.js    # sticker + chụp ảnh nhóm
    giftShop.js       # đổi Xu lấy quà hiện vật
    pets.js           # thú cưng của mình + trứng nở khi điểm danh
    events.js         # sự kiện theo mùa: trang trí + nút sự kiện
    goldenBell.js     # Rung Chuông Vàng: lịch trận, điều khiển bảng thi theo đồng hồ máy chủ
    overview.js       # 🔭 Toàn cảnh đảo (camera bay lên cao / bay về); trong Trường VA: mở bản đồ tầng
    intro.js          # màn chào: camera lượn quanh đảo (vào game chọn Đảo, chạm để bỏ qua)
    zoneGrowth.js     # Vùng Đất lớn lên theo XP tháng của Nhà (house_standings, ZONE_GROWTH)
  admin/              # trang quản trị (chỉ chạy trực tuyến)
    main.js           # đăng nhập, khung sidebar, điều hướng theo #hash, nhận quyền admin đầu tiên
    api.js / widgets.js / charts.js / admin.css
    glbCompress.js    # nén .glb / tách động tác / kiểm tra file (xương, clip) trước khi tải lên (gltf-transform + meshoptimizer, tải lười)
    modelFile.js      # file .glb quản trị chọn: kiểm tra, nén nếu nặng, tự gán động tác trong file vào ô theo tên
    pages/            # dashboard, questions (CSV), players (vai trò), bell (Rung Chuông Vàng), characters (tải / thay .glb),
                      #   vouchers (+ danh mục quà), settings (+ bật/tắt bảo trì, sự kiện)
```

## Quy tắc viết code mô-đun hoá

1. **Một module = một trách nhiệm.** Không nhồi logic mới vào `main.js`. `main.js` chỉ
   lắp ráp (wiring) các module và chạy vòng lặp. Tính năng mới → file mới đúng thư mục
   (`data/` dữ liệu, `game/` logic & luật thưởng, `scene/` 3D, `ui/` giao diện,
   `features/` điều phối một tính năng lớn dùng cả ba lớp).
2. **Chỉ dùng named export.** Không `export default`. Module xuất hàm `setupX(scene)` /
   `createX()` trả về object cần thiết; không dựa vào biến toàn cục hay `window.*`.
3. **Không side-effect khi import**, trừ việc lấy tham chiếu DOM cố định trong `ui/*`.
   Khởi tạo phải được gọi tường minh từ `main.js`.
4. **Ranh giới DOM:** chỉ các module `ui/*` được đụng tới DOM (dùng `h()` — không chèn
   `innerHTML` từ dữ liệu). Nơi khác gọi API của chúng (`showToast`, `renderHud`…).
5. **Kỳ lân & trang phục.** Nhân vật dựng trong `scene/mascot.js` + `mascotParts.js`, giữ đủ nét
   nhận diện bắt buộc (đầu đỏ, sừng vàng, lông mày vàng xoắn, tay 4 ngón, bờm lửa cánh hoa, áo VA).
   **Luôn đối chiếu ảnh trong `docs/mascot-reference/`** trước/sau khi chỉnh hình.
   - Phản ứng của Kỳ lân: gọi `mascot.emote('tên')` (một lần) hoặc `mascot.setMood('tên' | null)`
     (kéo dài, ví dụ `think` khi đang làm quiz). Thêm cảm xúc mới = thêm entry trong `emotes.js`. Điểm gắn phụ kiện:
   `HeadTop`, `Face`, `Torso`, `Back`, `FootL/FootR`, `Root` (`mascot.anchors`).
   - Thêm trang phục = thêm entry vào `data/items.js` (+ builder trong `scene/outfits.js`
     nếu là `model` mới). Mỗi slot chỉ mặc một món; `createWardrobe().equip` tự gỡ món cũ.
   - File `.glb` chỉ tải qua `scene/loader.js`; không tạo `GLTFLoader` ở nơi khác.
   - Nhân vật: Kỳ lân Nam/Nữ là biến thể dựng bằng code (`setVariant`); nhân vật 3D tải lên gắn qua
     `setCustomModel` (ẩn Kỳ lân dựng sẵn → trang phục/nét mặt không hiện trên model này). Clip đi / chạy là "đi tại
     chỗ", pha 0 = bàn chân trái chạm đất, tốc độ gốc của clip khớp `GAIT_SPEEDS` trong `customModel.js`.
6. **Logic game tách khỏi giao diện.** `game/*` không đụng DOM/Three.js; UI gọi API của
   `game/progress.js`. GĐ2 chuyển tính điểm sang server nhưng giữ nguyên API đó.
7. **Vòng lặp duy nhất:** chỉ có `renderer.setAnimationLoop` trong `main.js`. Module cần
   cập nhật theo frame thì xuất `update(delta, elapsed)` và được gọi từ hàm `update` của
   `main.js`. Dùng `delta` (giây) cho mọi chuyển động, không giả định FPS cố định.
8. **Three.js hiện đại (r18x):** import addon từ `three/addons/...`; dùng `THREE.Timer`
   (không dùng `THREE.Clock` — đã deprecated); dùng `PCFShadowMap` (`PCFSoftShadowMap`
   đã bị gỡ). Mesh mới cần đặt `castShadow`/`receiveShadow` phù hợp.
9. **Giải phóng bộ nhớ:** khi gỡ object khỏi scene vĩnh viễn, `dispose()` geometry,
   material, texture không còn dùng (xem `disposeTree` trong `outfits.js`). Lưu ý `loadGLB`
   trả bản clone dùng chung geometry/material với cache — không dispose tài nguyên đang cache.
10. **Hằng số đặt tên rõ ràng**, gom ở đầu file hoặc `src/config.js` khi dùng ở nhiều nơi.
   Không "magic number" rải rác.
11. **Tài liệu & đặt tên:** mỗi hàm export có JSDoc ngắn (mô tả, `@param`, `@returns`).
    Comment và text hiển thị cho người chơi viết bằng **tiếng Việt**; tên biến/hàm bằng
    tiếng Anh: `camelCase` cho hàm/biến, `PascalCase` cho class, `UPPER_SNAKE_CASE`
    cho hằng số.
12. **Style:** 2 spaces, dấu nháy đơn, có dấu chấm phẩy, trailing comma ở multiline.
13. **Hiệu năng:** `pixelRatio` tối đa 2; tránh tạo object mới (`new Vector3`, …) trong
    vòng lặp — tái sử dụng biến tạm ở cấp module. Vật trang trí số lượng lớn (cây, cỏ, hoa) phải dùng
    `InstancedMesh` (xem `scene/nature.js`); chi tiết nhỏ đăng ký vào `setDetail` để ẩn khi máy yếu.
14. **Kích thước đảo:** không ghi cứng bán kính / vị trí trong module — lấy từ `scene/islandLayout.js`
    (Trường VA: `scene/schoolLayout.js`; điểm chụp, mũi tên, sơ đồ tầng trong `data/school.js`; ảnh tải qua
    `SCHOOL_TOUR.BASE_URL` trong `config.js`).

## Quy trình cho mỗi phiên làm việc

- Đọc file này và các module liên quan trước khi sửa.
- Thay đổi nhỏ, tập trung; chạy `npm run build` (và `npm run dev` để kiểm tra trực quan
  nếu có thể) trước khi commit.
- Cập nhật mục **Cấu trúc thư mục** ở trên khi thêm/xoá module.

## Máy chủ (Supabase) — quy tắc riêng

- **Máy chủ là trọng tài**: mọi phần thưởng tính trong hàm RPC `security definer`
  (`supabase/sql/`). Bảng bật RLS; trình duyệt không ghi bảng trực tiếp. Đáp án câu hỏi không
  bao giờ gửi xuống trình duyệt (dùng "vé câu hỏi").
- Đổi luật thưởng ở **cả hai** nơi: `game/localBackend.js` và hàm SQL tương ứng; con số lấy từ
  `src/config.js` (máy chủ đọc qua `game_settings` / `_cfg`). Thêm hàm RPC mới → thêm wrapper
  cùng tên trong `game/remoteBackend.js` (hoặc `admin/api.js`).
- SQL phải **chạy lại được nhiều lần**: `create … if not exists`, `create or replace function`,
  `drop policy if exists`. Cột mới cho bảng đã có → `alter table … add column if not exists`
  (vì `create table if not exists` không thêm cột). Hàm tên bắt đầu bằng `_` là nội bộ (bị thu
  quyền ở `06_realtime_grants.sql`), không gọi từ RLS policy.
- Câu hỏi sự kiện (`EVENT_QUESTIONS`) không được trùng chữ với câu hỏi thường (gen-seed báo lỗi).
- Rung Chuông Vàng chạy theo đồng hồ: đổi công thức thời gian thì sửa cả `_bell_phase` (SQL) và
  `game/bellClock.js`; luật chốt vòng sửa cả `_bell_settle` và `game/localBell.js`.
- Sau khi sửa `supabase/sql/` hoặc dữ liệu trong `src/data/`, `src/config.js`: chạy
  `npm run gen:sql` + `npm run test:sql`, commit cả `setup.sql`, và nhắc người dùng chạy lại
  Bước 2 trong `docs/HUONG_DAN_TRIEN_KHAI.md`.
