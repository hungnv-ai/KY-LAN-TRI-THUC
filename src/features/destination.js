import { sfx } from '../audio/sfx.js';
import { VALUES } from '../config.js';
import { getState, stationsDoneCount } from '../game/progress.js';
import { loadJSON, saveJSON } from '../game/storage.js';
import { chooseDestination } from '../ui/destinationView.js';
import { setIntroMode } from '../ui/hud.js';
import { playIntro } from './intro.js';

/** Nhớ nơi chọn lần trước → lần sau thẻ đó sáng sẵn (bấm Enter là đi). */
const STORE_KEY = 'klt-destination';
const PLACES = ['school', 'island'];
/** Ảnh hai thẻ — chụp từ chính game (public/). */
const SCHOOL_IMAGE = '/dest-school.webp';
const ISLAND_IMAGE = '/dest-island.webp';
const SCHOOL_ACCENT = '#C8102E';
const ISLAND_ACCENT = '#1750B5';

/**
 * Vào game: chọn Kỳ lân tham quan Trường VA (ảnh 360° thật — vào thẳng nơi đứng lần trước) hay khám phá Đảo Kỳ Lân
 * (camera lượn chào quanh đảo). Hai nơi dùng chung XP, Xu, km, hạng; đổi nơi lúc nào cũng được bằng nút 🏫 / 🏝️.
 *
 * @param {{ world: object, school: { enter: () => Promise<void>, inSchool: () => boolean,
 *   progress: () => { visited: number, total: number, resume: { name: string, place: string, start: boolean } } } }} deps
 * @returns {Promise<'school' | 'island'>} nơi Kỳ lân đang ở khi xong (vào trường xong / màn chào đảo xong; chọn
 *   Trường mà không tải được ảnh 360° thì là 'island')
 */
export async function chooseStart({ world, school }) {
  const saved = loadJSON(STORE_KEY);
  const { visited, total, resume } = school.progress();
  setIntroMode(true); // ẩn HUD, nút, bản đồ nhỏ cho màn chọn gọn gàng
  const choice = await chooseDestination({
    name: getState().profile.displayName,
    last: PLACES.includes(saved) ? saved : null,
    options: [
      {
        id: 'school',
        icon: '🏫',
        accent: SCHOOL_ACCENT,
        image: SCHOOL_IMAGE,
        tag: '📷 Ảnh 360° thật',
        title: '🏫 Tham quan Trường VA',
        text: 'Kỳ lân dẫn bạn đi từng phòng, lên lầu bằng cầu thang — như một ngày đi học.',
        meta: [
          visited ? `📒 Đã ghé ${visited}/${total} nơi` : `📒 ${total} nơi đang chờ bạn khám phá`,
          resume.start ? `📍 Bắt đầu ở ${resume.name}` : `📍 Tiếp tục: ${resume.name} (${resume.place})`,
        ],
      },
      {
        id: 'island',
        icon: '🏝️',
        accent: ISLAND_ACCENT,
        image: ISLAND_IMAGE,
        tag: '🌳 Đảo 3D',
        title: '🏝️ Khám phá Đảo Kỳ Lân',
        text: 'Chạy khắp đảo, chinh phục 5 Vùng Đất, làm nhiệm vụ và săn kho báu.',
        meta: [`🗺️ Vùng Đất hôm nay: ${stationsDoneCount()}/${VALUES.length}`],
      },
    ],
    note: '⭐ XP · 🪙 Xu · 🏃 km · 🏆 Hạng dùng chung — đi đâu cũng có câu hỏi, xu vàng và hộp quà!',
    hint: 'Đổi nơi lúc nào cũng được: bấm nút 🏫 / 🏝️ bên phải màn hình.',
  });
  saveJSON(STORE_KEY, choice);
  sfx.click();
  if (choice !== 'school') {
    await playIntro({ world });
    return 'island';
  }
  setIntroMode(false);
  await school.enter();
  // Không tải được ảnh 360° → trường đã báo lỗi và đưa Kỳ lân về đảo: coi như vào đảo (có lời chào của đảo).
  return school.inSchool() ? 'school' : 'island';
}
