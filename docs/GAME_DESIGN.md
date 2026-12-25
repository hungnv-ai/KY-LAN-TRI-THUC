# Thiết kế game — Kỳ Lân Tri Thức (đã thống nhất 14/10/2026)

## Nhân vật

Linh vật Kỳ lân của VA Schools (KHÔNG phải ngựa trắng có sừng). Nét nhận diện bắt buộc:

- Đầu/bờm đỏ dạng ngọn lửa nhiều chóp, dáng chibi (đầu to)
- **Sừng vàng** xoắn trên đỉnh đầu
- **Lông mày vàng xoắn** (2 vòng xoắn)
- Mắt to tròn đen, mõm nhỏ, cười hiền
- **Bàn tay 4 ngón**, da đỏ cam
- Trang phục mặc định: áo khoác đỏ đô có logo VA, quần soóc nâu đỏ, giày đỏ đế kem, ba lô đen

Ảnh tham khảo: Google Drive thư mục thương hiệu VA Schools (các file `MASCOT*.png`, `mascot 1.png`...).

## Thương hiệu

- Màu 5 giá trị: Nhân Ái `#009082` · Bản Lĩnh `#725139` · Tri Thức `#9A0036` · Trách Nhiệm `#C49C57` · Khai Phóng `#1750B5`
- Font giao diện: **Be Vietnam Pro** (theo Design System Phòng Công Nghệ)
- Breakpoint: Mobile 375–767 · Tablet 768–1023 · Desktop ≥ 1024; spacing hệ 4px; contrast ≥ 4.5:1
- UX: mọi thao tác xoá phải hỏi lại + loading + toast góc phải

## Quyết định đã chốt

| Hạng mục | Quyết định |
|---|---|
| Người chơi giai đoạn đầu | Nội bộ giáo viên – nhân viên (2–4 tuần), sau đó mở cho học sinh |
| Câu hỏi đố vui | Claude soạn bộ mẫu ~100 câu (5 giá trị, văn hoá VA, kiến thức chung); sau này GV bổ sung |
| Hạng | 7 hạng, từ Đồng trở lên có bậc III–II–I |
| Đăng nhập | Google, chỉ email `@vaschools.edu.vn` |
| Hạ tầng | GitHub → Vercel (hosting) · Supabase (DB + Auth) · tên miền `game.vaschools.edu.vn` |

## Hai loại điểm

- **XP** — chỉ tăng, không tiêu, quyết định hạng.
- **Xu (Coins)** — tiêu để mua trang phục/phụ kiện.
- Mọi điểm phải được **tính và kiểm tra ở server** (chống sửa điểm từ trình duyệt).

## 7 hạng (giả định ~100 XP/ngày)

| Hạng | XP | Thưởng |
|---|---|---|
| Tập Sự | 0 | Áo khoác VA cơ bản |
| Thành Viên | 300 | Ba lô |
| Đồng | 1.500 | Khung avatar đồng |
| Bạc | 5.000 | Giày bạc |
| Vàng | 12.000 | Nón vàng + hiệu ứng |
| Kim Cương | 25.000 | Áo khoác viền kim cương |
| Kỳ Lân Huyền Thoại | 50.000 | Hào quang + danh hiệu |

## Vòng chơi theo 5 giá trị

- **Nhân Ái** — gửi "Lời cảm ơn" (cả hai được Xu, tối đa 3/ngày)
- **Bản Lĩnh** — Thử thách Boss cuối tuần, nhiệm vụ cho Nhà
- **Tri Thức** — Quiz 5 câu / 3 phút
- **Trách Nhiệm** — điểm danh, chuỗi ngày 🔥, làm lại câu sai vẫn được điểm
- **Khai Phóng** — mở vùng đất mới, mini-game sáng tạo

## Chế độ Khám phá Vùng Đất (đã làm)

- Điều khiển: mũi tên / WASD (Shift chạy nhanh); điện thoại dùng cần điều khiển ảo.
  Hướng chạy theo hướng camera; nút 🏠 về Quảng trường.
- Bản đồ: đảo bán kính ~63 m (cỏ 56 m + bãi cát đi dạo được); Quảng trường ở giữa; 5 đường dẫn tới 5 Vùng Đất
  cách 30 m, nối với **đường vòng quanh đảo** (bán kính 43 m). Giữa các Vùng Đất có điểm nhấn: hồ sen (vịt bơi),
  cối xay gió & ruộng hoa, khu cắm trại (lửa sáng ban đêm) trong rừng thông có hươu sao, chòi nghỉ giữa vườn anh đào,
  vườn đá tre, hải đăng (đèn quay ban đêm). Động vật: bướm, thỏ, hươu (chạy trốn khi tới gần), vịt, cua. Bản đồ nhỏ ở góc phải.
  5 Vùng Đất:
  Nhân Ái (vườn hoa, trái tim) · Bản Lĩnh (núi tuyết, đá) · Tri Thức (cây, chồng sách) ·
  Trách Nhiệm (cán cân, đồng hồ) · Khai Phóng (hồ, thuyền buồm, máy bay giấy).
- Thưởng (chỉnh trong `src/config.js` → `EXPLORE`):
  - Mỗi 100 m: 1 câu hỏi nhanh (đúng +5 XP +3 Xu, sai +1 XP), tối đa 6 câu có thưởng/ngày.
  - Chạm cột Vùng Đất: câu hỏi đúng giá trị đó (đúng +10 XP +8 Xu, sai +3 XP), mỗi cột 1 lần/ngày.
  - Ghé đủ 5 Vùng Đất trong ngày: "Nhà thám hiểm" +25 XP +25 Xu.
  - Xu vàng rơi: +1 Xu, tối đa 40/ngày. Hộp quà bất ngờ (cột sáng vàng): tối đa 5/ngày,
    60% Xu · 30% XP · 10% trang phục miễn phí.
- Quà hiện vật / "Phiếu quà": để GĐ2 (cần máy chủ chống gian lận, BGH duyệt).
- Mốc quãng đường (tổng mét cộng dồn mọi ngày; `src/config.js` → `MILESTONES`; bấm ô 🏃 để xem):
  1 km 👟 Bước chân đầu tiên +20 Xu · 5 km 🏃 Nhà thám hiểm nhỏ +50 Xu ·
  10 km 🧭 Lữ khách VA +100 Xu + Giày Lữ Khách (độc quyền) · 21 km 🥈 Bán marathon +150 Xu ·
  42 km 🏅 Marathon Kỳ Lân +300 Xu + bảng tên viền vàng. Máy chủ tự trao khi qua mốc, mỗi mốc 1 lần.
  Mốc cao nhất đã đạt hiện thành ô huy hiệu (vd 👟 1 km) bên phải bảng tên và trong danh sách 👥 — ai cũng thấy để thi đua.
- Địa hình: 3 ngọn đồi (Đồi Ngắm Cảnh có cờ VA, ghế, ống nhòm · đồi Cây Cổ Thụ có xích đu · Mũi Hải Đăng),
  cầu gỗ cong bắc ngang Hồ Sen (đi qua được).
- **Nhiệm vụ khám phá** (mỗi ngày 3 nhiệm vụ, chọn theo ngày; `src/config.js` → `QUESTS`; xem trong 📅 Hôm nay,
  nơi cần tới có vòng vàng trên bản đồ nhỏ): đi qua cầu Hồ Sen · ghé Cối Xay Gió / lửa trại / Chòi Anh Đào /
  Vườn Đá Tre · leo Mũi Hải Đăng · lên đỉnh Đồi Ngắm Cảnh · chạy trọn một vòng đường quanh đảo · tìm 5 chú thỏ ·
  cho 3 bạn thú ăn. Mỗi nhiệm vụ +5–10 XP, +8–15 Xu; máy chủ kiểm tra (`complete_quest`).
- **Cho thú ăn**: đi chậm (không chạy) tới gần thỏ / hươu / vịt → nút "🥕 Cho … ăn" (phím E) → thú vui vẻ, ❤️,
  +1 XP +2 Xu; tối đa 8 lần/ngày, cách nhau 3 giây (`FEED`).
- **Thú cưỡi** (nút 🛹): 🛹 Ván trượt VA (có ngay) · ☁️ Mây thần (mở khi chạy đủ 5 km). Đang cưỡi đi nhanh 11 m/s,
  người khác cũng thấy; chạy nhanh thì thú hoảng chạy — muốn cho ăn hãy xuống đi bộ.
- **Kho báu ẩn** (`TREASURE`): mỗi ngày một rương giấu ở chỗ ngẫu nhiên trên đảo (mọi người cùng chỗ).
  Bản đồ nhỏ khoanh vùng gợi ý 💎; lại gần ~7 m thì rương lấp lánh hiện ra; đứng sát → "⛏️ Đào kho báu".
  Cần chạy ≥ 150 m trong ngày; thưởng +15 XP +30 Xu, 25% có thêm một trang phục chưa có; mỗi người 1 lần/ngày.
- **Kỳ lân đi học — Trường VA** (`SCHOOL`, ẢNH 360° THẬT của tour VR360 vr360.vaschools.edu.vn, dữ liệu
  `src/data/school.js`): mỗi lần vào game có màn chọn **🏫 Tham quan Trường VA** hay **🏝️ Khám phá Đảo Kỳ Lân**
  (nhớ lựa chọn lần trước; thẻ Trường ghi số nơi đã ghé và nơi sẽ tiếp tục; chọn Đảo thì camera lượn chào quanh đảo
  như cũ). Đang chơi vẫn đổi được: nút 🏫 đưa Kỳ lân vào trường (đảo Kỳ Lân giữ nguyên; 🏝️ hoặc 🏠 để về). Mỗi nơi là một
  ảnh 360° chụp thật — 91 điểm trên 14 sơ đồ tầng thật của Khu 1–4 (cổng & đón tiếp, thư viện & tham vấn, Tiểu học,
  Mầm non, STEM & thí nghiệm, nhà học 6 tầng, nghệ thuật & đa năng, hồ bơi, hội trường & EBR). Kéo màn hình để nhìn
  quanh; Kỳ lân đứng trước mặt, chỉ đi trên sàn trống của ảnh (không đứng lên bàn ghế). Bấm mũi tên (hoặc nút nổi /
  phím E, hoặc tự đi tới cửa) → Kỳ lân đi từng bước tới cửa / chân cầu thang (cửa ở sau lưng thì đi vòng quanh, không
  xuyên qua camera) theo **lối đi thật** đo trên ảnh cho cả 212 mũi tên (`src/data/schoolWays.js`): qua đúng khung cửa,
  bước đúng bậc thang, không băng qua tường hay lan can. Hai cảnh hoà vào nhau như trong phim, cả hai đều đang chuyển
  động: bên cũ Kỳ lân vẫn bước ra, bên mới đã bước vào. Vào phòng / lên xuống cầu
  thang thì camera trong phòng nhìn lại cửa, thấy Kỳ lân đi vào (lên lầu: từ dưới bậc thang đi lên); hành lang thì
  camera nhìn tiếp về phía trước, Kỳ lân bước ra từ sau lưng người xem. Camera tự quay êm theo Kỳ lân, nhìn hơi về phía
  trước trên đường đi (đi sát camera thì Kỳ lân bước chậm lại); mũi tên đứng thẳng, chữ rõ (⬆️ lên / ⬇️ xuống lầu,
  🚶 sang khu khác — thêm dòng nhỏ màu đỏ "Lên Tầng 2" / tên khu phía trên tên nơi tới để nhãn không quá dài; hai
  mũi tên của tour đặt quá sát nhau thì nhãn tự xếp chồng lên nhau, nhìn hướng nào cũng không đè chữ; nhãn nằm dưới
  nút / bảng nổi của giao diện — cột nút tròn, bản đồ nhỏ, thanh trên / dưới, cần điều khiển — thì tự trượt ra chỗ trống
  gần nhất, cả chồng nhãn trượt cùng nhau, luôn đọc được và bấm được; còn chỗ thì tránh cả khuôn mặt Kỳ lân), Kỳ lân đứng chỗ không che mũi tên (tính theo bề
  ngang nhãn trên màn hình).
  Vào trường có chuông "reng reng"; lần đầu đứng lại ở mỗi nơi, Kỳ lân giới thiệu nơi đó như một bạn học sinh dẫn
  bạn mới đi tham quan (lời trong `SCHOOL_GUIDE`).
  "Vùng Đất" ở đây là **đi hết trường**: đứng ở một nơi ~1 giây là ghi vào 📒 Sổ tay trường (album ảnh, 79 nơi —
  nhà vệ sinh không tính; 10 khu). Nơi mới +3 XP +5 Xu · đủ một khu +20 XP +30 Xu · đi hết trường +150 XP +300 Xu —
  mỗi nơi chỉ tính một lần (không theo ngày), hai nơi mới cách nhau ≥ 2 giây (`visit_school_room`). Bản đồ nhỏ hiện
  sơ đồ tầng thật + hướng đang nhìn; 🔭 mở bản đồ tầng (bấm nơi đã ghé để tới nhanh). Chỉ thấy Kỳ lân của người
  đang đứng cùng điểm; "Tới chỗ bạn" đưa tới đúng điểm của bạn. Ảnh tải qua `/vr360/` (Vercel chuyển tiếp) vì trang
  tour chưa bật CORS; mỗi lần xem một nơi tốn khoảng 1–1,5 MB (máy bật "tiết kiệm dữ liệu" chỉ tải ảnh mờ).
  **Thưởng như trên đảo** (XP, Xu, km, hạng dùng chung — đi đâu cũng lên hạng): quãng Kỳ lân đi trong trường (tự đi theo
  mũi tên hay tự điều khiển) cộng vào km và mốc quãng đường; đủ 100 m có câu hỏi dọc đường — chờ Kỳ lân đứng lại ở một
  nơi ~3,5 giây (nghe giới thiệu xong) mới hỏi, không hỏi giữa lúc đang đi. Mỗi nơi có tối đa 3 xu vàng trên sàn trống
  (không gần camera hơn chỗ Kỳ lân đứng, không ở lối ra, không chắn đường bước vào; nơi chật ít xu hơn; sang nơi mới có xu
  mới); hộp quà bất ngờ cũng rơi ngay nơi đang đứng (cột sáng thấp dưới trần) và đi theo Kỳ lân sang nơi mới (nơi quá
  chật thì tạm ẩn). Giới hạn mỗi ngày dùng chung với đảo (40 xu, 5 hộp quà, 6 câu có thưởng).

## Tính năng mở rộng (đã làm, theo lựa chọn của người dùng)

- **Sticker & chụp ảnh nhóm**: 12 sticker cố định gửi cho mọi người cùng đảo (Kỳ lân làm cảm xúc
  tương ứng); chụp ảnh có đếm ngược và khung VA, tải về / chia sẻ.
- **Đổi Xu lấy quà thật**: cửa hàng quà hiện vật (sổ tay, bình nước, áo VA…), tối đa 2 phiếu chờ duyệt
  và 3 lần/tháng; BGH duyệt → trao tại trường; không duyệt → hoàn Xu tự động.
- **Thú cưng ấp trứng**: điểm danh 3 ngày → trứng nở 1 trong 8 bạn (Thường → Huyền thoại), dắt đi
  cùng, người khác nhìn thấy. Đủ bộ → trứng nở ra Xu.
- **Sự kiện theo mùa — Tuần lễ Tri ân 20/11** (10/11–22/11, BGH bật sớm được): cổng hoa + cánh hoa
  rơi, 3 trang phục giới hạn, thiệp tri ân (cả hai +5 Xu), 14 câu hỏi "Tôn sư trọng đạo".
- **Sự kiện Noel** (01/12–31/12): đảo phủ tuyết, tuyết rơi, cây thông có đèn, người tuyết, xe tuần lộc, lều tuyết;
  5 trang phục (Mũ ông già Noel, Băng đô tuần lộc, Áo Noel, Túi quà, Tuyết rơi), 4 thiệp, 13 câu hỏi.
- **Sự kiện Tết Nguyên đán** (3 tuần trước mùng Một → mùng Mười, theo âm lịch, đã ghi sẵn tới 2031): cây mai, cây đào treo
  lì xì, cây nêu, mâm bánh chưng, cổng câu đối + trống hội, pháo hoa buổi tối; 5 trang phục (Khăn đóng, Áo gấm, Gùi hoa mai,
  Mưa hoa mai, Mưa hoa đào), 4 thiệp, 15 câu hỏi.
- **Rung Chuông Vàng**: BGH hẹn giờ; cả trường cùng trả lời, sai là dừng chân, cả vòng sai thì cứu trợ;
  người trụ lại nhận XP + Xu (+ phiếu quà nếu ≤ 3 người). Ngoại tuyến có trận luyện tập với bạn ảo.
- **Chọn nhân vật** (Tủ đồ › 🦄 Nhân vật, miễn phí, đổi lúc nào cũng được, người khác cùng thấy):
  Kỳ lân Nam (mặc định) · Kỳ lân Nữ (nơ hồng, lông mi, má hồng, váy — giữ đủ nét VA) · nhân vật 3D
  (.glb) do BGH / Quản trị tải lên ở trang quản trị › Nhân vật (tự nén; tải thêm file động tác đứng/đi/chạy/vẫy tay/
  vui mừng… cho từng nhân vật, thiếu thì tự nhún nhảy). Nhân vật 3D chưa mặc được trang phục.
  Quản trị đặt ⭐ nhân vật mặc định cho người mới / người chưa tự chọn; ai đã tự chọn thì giữ lựa chọn cho lần sau.

## Cơ chế giữ chân

Chuỗi ngày + Khiên bảo vệ · 3 nhiệm vụ ngày + 1 nhiệm vụ tuần + Rương · Giờ Vàng x2 XP
(12h–13h, 19h–21h) · 5 Nhà theo 5 giá trị + Cúp Kỳ Lân hàng tháng · BXH tuần theo lớp/khối/cơ sở
· Mùa giải theo học kỳ + trang phục giới hạn · Tủ đồ 4 độ hiếm, thăm và thả tim · Không tiền thật,
không gacha; giới hạn thời gian chơi cho học sinh.

## Lộ trình

1. ✅ **GĐ1 – Bản chơi thử**: Kỳ lân 3D đúng mascot, tủ đồ, quiz, Xu/XP/hạng (lưu tạm trên máy), deploy Vercel.
2. ✅ **Khám phá Vùng Đất** (thêm theo yêu cầu): chạy trên đảo, 5 Vùng Đất, câu hỏi theo quãng đường, xu, hộp quà.
3. ✅ **GĐ2 – Chơi thật**: đăng nhập Google `@vaschools.edu.vn`, lưu trên Supabase (máy chủ tính
   điểm, chống gian lận), nhiều người cùng đảo (bảng tên + hạng + trang phục), nhiệm vụ ngày + rương,
   thả tim / gửi lời cảm ơn, bảng xếp hạng, Phiếu quà.
4. ✅ **GĐ3 – Nhà & quản trị**: 5 Nhà theo 5 giá trị + Cúp tháng, trang `/admin` (thống kê, soạn/duyệt
   câu hỏi, nhập CSV, phân quyền, cấp/duyệt Phiếu quà, tên miền email được phép).
5. ✅ **GĐ4 – Hoàn thiện**: tự điều chỉnh chất lượng theo máy, cài như ứng dụng (PWA), biểu tượng,
   cache Vercel. Tên miền `game.vaschools.edu.vn`: chờ IT thêm bản ghi CNAME
   (xem `docs/HUONG_DAN_TRIEN_KHAI.md` Bước 8).

Việc của người dùng để chạy thật: làm theo `docs/HUONG_DAN_TRIEN_KHAI.md`.
6. ✅ **Mở rộng**: sticker & ảnh nhóm, đổi quà thật, thú cưng, sự kiện 20/11 · Noel · Tết, Rung Chuông Vàng.

Ý tưởng tiếp theo (chưa làm): huy hiệu + quét QR sự kiện thật, mini-game ở 5 Vùng Đất, loa phát thanh
BGH, model 3D `.glb` vẽ bởi hoạ sĩ, mở cho học sinh, thêm sự kiện Trung thu.
