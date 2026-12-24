import { CLIP_PATTERNS, SLOW_WALK_PATTERN } from '../data/characters.js';

/**
 * File nhân vật 3D (.glb) người quản trị chọn: kiểm tra, nén nếu nặng, đọc động tác bên trong và đoán ô cho từng
 * động tác. Thư viện đọc / nén .glb nặng nên chỉ tải khi cần (glbCompress.js).
 */

/** File gốc chọn được tối đa (MB) — sẽ được nén trước khi tải lên. */
const MAX_SOURCE_MB = 300;
/** Sau khi nén vẫn lớn hơn mức này (MB) thì không tải lên — điện thoại tải quá lâu. */
const MAX_MODEL_MB = 25;
/** Khuyến nghị để người chơi tải nhanh trên 4G. */
export const RECOMMENDED_MODEL_MB = 8;
/** File nhỏ hơn mức này (MB) thì tải thẳng, không cần nén. */
const COMPRESS_ABOVE_MB = 2;

const toMB = (bytes) => bytes / 1024 / 1024;

/**
 * Dòng mô tả ngắn cho file vừa chọn (tên, dung lượng, có phải nén không).
 *
 * @param {File} file
 * @returns {string}
 */
export function describeFile(file) {
  const mb = toMB(file.size);
  return `${file.name} · ${mb.toFixed(1)} MB${mb > COMPRESS_ABOVE_MB ? ' — sẽ được tự động nén trước khi tải lên.' : ''}`;
}

/**
 * Lý do không nhận file (null = nhận được).
 *
 * @param {File | undefined} file
 * @returns {string | null}
 */
export function fileProblem(file) {
  if (!file) return 'Chọn file .glb trước nhé.';
  if (!/\.glb$/i.test(file.name)) return 'Chỉ nhận file .glb (glTF dạng nhị phân).';
  if (toMB(file.size) > MAX_SOURCE_MB) return `File lớn hơn ${MAX_SOURCE_MB} MB — hãy xuất lại với chất lượng thấp hơn.`;
  return null;
}

/**
 * Chuẩn bị file để tải lên kho: nén nếu nặng, đọc khung xương và danh sách động tác.
 *
 * @param {File} file
 * @param {(step: string) => void} [onStep] báo bước đang làm (hiện cho người dùng)
 * @returns {Promise<{ blob: Blob, info: { triangles: number, joints: number, clips: { name: string, seconds: number }[] } }>}
 */
export async function prepareModel(file, onStep = () => {}) {
  onStep('Đang đọc file 3D…');
  const { compressGlb, inspectGlb } = await import('./glbCompress.js');
  let blob = file;
  if (toMB(file.size) > COMPRESS_ABOVE_MB) {
    const r = await compressGlb(file, onStep);
    blob = r.blob;
    onStep(`Đã nén: ${toMB(r.before).toFixed(1)} MB → ${toMB(r.after).toFixed(1)} MB`);
  }
  if (toMB(blob.size) > MAX_MODEL_MB) {
    throw new Error(`Sau khi nén file vẫn nặng ${toMB(blob.size).toFixed(1)} MB (tối đa ${MAX_MODEL_MB} MB). Hãy xuất lại từ công cụ 3D với ít lưới hơn.`);
  }
  return { blob, info: await inspectGlb(blob) };
}

/** Clip "đi thong thả": game tự dùng, không gán ô. @param {string} clipName */
export const isSlowWalk = (clipName) => SLOW_WALK_PATTERN.test(clipName);

/**
 * Đoán ô động tác theo tên clip trong file (tên trùng ô được ưu tiên).
 *
 * @param {string} clipName
 * @param {Set<string>} taken các ô đã có động tác
 * @returns {string} id ô, '' nếu không đoán được
 */
export function guessSlot(clipName, taken) {
  if (isSlowWalk(clipName)) return '';
  const exact = clipName.toLowerCase();
  if (exact in CLIP_PATTERNS && !taken.has(exact)) return exact;
  return Object.keys(CLIP_PATTERNS).find((id) => !taken.has(id) && CLIP_PATTERNS[id].test(clipName)) ?? '';
}

/**
 * Tự gán các động tác trong file vào ô.
 *
 * @param {{ name: string }[]} clips
 * @param {string} url đường dẫn file model sau khi tải lên
 * @returns {Record<string, { url: string, clip: string }>} ô → động tác (đúng dạng cột `animations` của nhân vật)
 */
export function assignClips(clips, url) {
  const animations = {};
  const taken = new Set();
  for (const { name } of clips) {
    const slot = guessSlot(name, taken);
    if (!slot) continue;
    taken.add(slot);
    animations[slot] = { url, clip: name };
  }
  return animations;
}

/** Lỗi đọc file 3D → câu dễ hiểu (lỗi khác giữ nguyên). @param {Error} err */
export function fileErrorText(err) {
  return /Invalid|magic|JSON|glTF/i.test(err.message) ? 'File không đọc được — hãy chắc đây là file .glb hợp lệ.' : err.message;
}
