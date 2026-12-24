/**
 * Danh mục trang phục/phụ kiện. Hình 3D của từng món được dựng trong `src/scene/outfits.js`
 * theo `model` (+ `params`).
 *
 * - `price`: giá Xu (0 = miễn phí).
 * - `rank`: id hạng cần đạt để mở khoá (phần thưởng lên hạng, miễn phí khi đủ hạng).
 * - `milestone`: id mốc quãng đường (MILESTONES trong config.js) — chỉ nhận được khi đạt mốc, không bán.
 * - `rarity`: common | rare | epic | legendary.
 * - `icon`: emoji hiển thị trong Tủ đồ cho món không có màu đại diện.
 * - `model: null` = "Không mặc" cho slot đó.
 */

export const SLOTS = [
  { id: 'jacket', name: 'Áo khoác', icon: '🧥' },
  { id: 'hat', name: 'Nón', icon: '🧢' },
  { id: 'glasses', name: 'Kính', icon: '👓' },
  { id: 'shoes', name: 'Giày', icon: '👟' },
  { id: 'backpack', name: 'Ba lô', icon: '🎒' },
  { id: 'aura', name: 'Hiệu ứng', icon: '✨' },
];

export const RARITY = {
  common: { name: 'Thường', color: '#737373' },
  rare: { name: 'Hiếm', color: '#1750B5' },
  epic: { name: 'Sử thi', color: '#7A2FB0' },
  legendary: { name: 'Huyền thoại', color: '#C49C57' },
};

export const ITEMS = [
  // Áo khoác: đổi màu áo của Kỳ lân.
  { id: 'jacket-va', slot: 'jacket', name: 'Áo khoác VA', price: 0, rarity: 'common', model: 'jacket', params: { body: '#A8102E', trim: '#E2733A' } },
  { id: 'jacket-nhanai', slot: 'jacket', name: 'Áo Nhân Ái', price: 120, rarity: 'rare', model: 'jacket', params: { body: '#009082', trim: '#5DCBBF' } },
  { id: 'jacket-banlinh', slot: 'jacket', name: 'Áo Bản Lĩnh', price: 120, rarity: 'rare', model: 'jacket', params: { body: '#725139', trim: '#AD9A8C' } },
  { id: 'jacket-trachnhiem', slot: 'jacket', name: 'Áo Trách Nhiệm', price: 120, rarity: 'rare', model: 'jacket', params: { body: '#C49C57', trim: '#F6EFE3' } },
  { id: 'jacket-khaiphong', slot: 'jacket', name: 'Áo Khai Phóng', price: 120, rarity: 'rare', model: 'jacket', params: { body: '#1750B5', trim: '#96B5EA' } },
  { id: 'jacket-trian', slot: 'jacket', name: 'Áo Tri ân đỏ thắm', price: 150, rarity: 'epic', model: 'jacket', event: 'tri-an-2011', params: { body: '#C2185B', trim: '#FFD54F' } },
  { id: 'jacket-noel', slot: 'jacket', name: 'Áo Noel', price: 150, rarity: 'epic', model: 'santaJacket', event: 'noel', icon: '🎅', params: { body: '#C4161C', trim: '#FFFFFF' } },
  { id: 'jacket-tet', slot: 'jacket', name: 'Áo gấm Tết', price: 150, rarity: 'epic', model: 'brocadeJacket', event: 'tet', icon: '🧧', params: { body: '#C8102E', trim: '#F2B632' } },
  { id: 'jacket-kimcuong', slot: 'jacket', name: 'Áo Kim Cương', price: 0, rank: 'kimCuong', rarity: 'legendary', model: 'jacket', params: { body: '#EAF4FF', trim: '#63C5FF', sparkle: true } },

  // Nón
  { id: 'hat-none', slot: 'hat', name: 'Không đội', price: 0, rarity: 'common', model: null },
  { id: 'hat-cap', slot: 'hat', name: 'Nón lưỡi trai VA', price: 80, rarity: 'common', model: 'cap', params: { color: '#9A0036' } },
  { id: 'hat-nonla', slot: 'hat', name: 'Nón lá', price: 150, rarity: 'rare', model: 'nonLa', icon: '👒' },
  { id: 'hat-grad', slot: 'hat', name: 'Mũ tốt nghiệp', price: 250, rarity: 'epic', model: 'gradCap', icon: '🎓' },
  { id: 'hat-flower', slot: 'hat', name: 'Vòng hoa Tri ân', price: 120, rarity: 'rare', model: 'flowerCrown', event: 'tri-an-2011', icon: '🌸' },
  { id: 'hat-santa', slot: 'hat', name: 'Mũ ông già Noel', price: 120, rarity: 'rare', model: 'santaHat', event: 'noel', icon: '🎅' },
  { id: 'hat-reindeer', slot: 'hat', name: 'Băng đô tuần lộc', price: 150, rarity: 'epic', model: 'antlers', event: 'noel', icon: '🦌' },
  { id: 'hat-khandong', slot: 'hat', name: 'Khăn đóng', price: 120, rarity: 'rare', model: 'khanDong', event: 'tet', icon: '👳' },
  { id: 'hat-crown', slot: 'hat', name: 'Vương miện vàng', price: 0, rank: 'vang', rarity: 'legendary', model: 'crown', icon: '👑' },

  // Kính
  { id: 'glasses-none', slot: 'glasses', name: 'Không đeo', price: 0, rarity: 'common', model: null },
  { id: 'glasses-round', slot: 'glasses', name: 'Kính học giả', price: 60, rarity: 'common', model: 'glasses', params: { frame: '#4A4A4A', lens: '#DDEEFF', tint: 0.25 } },
  { id: 'glasses-sun', slot: 'glasses', name: 'Kính râm', price: 90, rarity: 'rare', model: 'glasses', params: { frame: '#111111', lens: '#111111', tint: 0.85 } },

  // Giày
  { id: 'shoes-red', slot: 'shoes', name: 'Giày đỏ VA', price: 0, rarity: 'common', model: 'shoes', params: { body: '#B3122A', sole: '#F0C48A' } },
  { id: 'shoes-blue', slot: 'shoes', name: 'Giày Khai Phóng', price: 80, rarity: 'common', model: 'shoes', params: { body: '#1750B5', sole: '#FFFFFF' } },
  { id: 'shoes-white', slot: 'shoes', name: 'Sneaker trắng', price: 100, rarity: 'rare', model: 'shoes', params: { body: '#F5F6F7', sole: '#9A0036' } },
  { id: 'shoes-traveler', slot: 'shoes', name: 'Giày Lữ Khách', price: 0, milestone: 'km10', rarity: 'epic', model: 'shoes', params: { body: '#1F7A5C', sole: '#F2C14E' } },
  { id: 'shoes-silver', slot: 'shoes', name: 'Giày bạc', price: 0, rank: 'bac', rarity: 'epic', model: 'shoes', params: { body: '#C9D1D8', sole: '#5B6670', metal: true } },

  // Ba lô
  { id: 'backpack-none', slot: 'backpack', name: 'Không đeo', price: 0, rarity: 'common', model: null },
  { id: 'backpack-black', slot: 'backpack', name: 'Ba lô đen', price: 0, rank: 'thanhVien', rarity: 'common', model: 'backpack', params: { color: '#222222' } },
  { id: 'backpack-teal', slot: 'backpack', name: 'Ba lô Nhân Ái', price: 100, rarity: 'rare', model: 'backpack', params: { color: '#009082' } },
  { id: 'backpack-noel', slot: 'backpack', name: 'Túi quà Noel', price: 180, rarity: 'epic', model: 'giftSack', event: 'noel', icon: '🎁' },
  { id: 'backpack-mai', slot: 'backpack', name: 'Gùi hoa mai', price: 180, rarity: 'epic', model: 'maiBasket', event: 'tet', icon: '🌼' },

  // Hiệu ứng
  { id: 'aura-none', slot: 'aura', name: 'Không', price: 0, rarity: 'common', model: null },
  { id: 'aura-petals', slot: 'aura', name: 'Mưa cánh hoa', price: 200, rarity: 'epic', model: 'petals', event: 'tri-an-2011', icon: '🌸' },
  { id: 'aura-snow', slot: 'aura', name: 'Tuyết rơi', price: 200, rarity: 'epic', model: 'petals', event: 'noel', icon: '❄️', params: { colors: ['#FFFFFF', '#EAF6FF', '#D6ECFF'], round: true, size: 0.045 } },
  { id: 'aura-mai', slot: 'aura', name: 'Mưa hoa mai', price: 200, rarity: 'epic', model: 'petals', event: 'tet', icon: '🌼', params: { colors: ['#FFD54F', '#FFC107', '#FFE082'] } },
  { id: 'aura-dao', slot: 'aura', name: 'Mưa hoa đào', price: 200, rarity: 'epic', model: 'petals', event: 'tet', icon: '🌸', params: { colors: ['#F06292', '#F8BBD0', '#EC407A', '#FFFFFF'] } },
  { id: 'aura-legend', slot: 'aura', name: 'Hào quang Huyền Thoại', price: 0, rank: 'huyenThoai', rarity: 'legendary', model: 'aura', icon: '🌟' },
];

/** Đồ được sở hữu sẵn khi bắt đầu. */
export const STARTER_ITEMS = ['jacket-va', 'hat-none', 'glasses-none', 'shoes-red', 'backpack-none', 'aura-none'];

/** Trang phục mặc định theo slot. */
export const DEFAULT_EQUIPPED = {
  jacket: 'jacket-va',
  hat: 'hat-none',
  glasses: 'glasses-none',
  shoes: 'shoes-red',
  backpack: 'backpack-none',
  aura: 'aura-none',
};

/**
 * @param {string} id
 * @returns {typeof ITEMS[number] | undefined}
 */
export function getItem(id) {
  return ITEMS.find((item) => item.id === id);
}
