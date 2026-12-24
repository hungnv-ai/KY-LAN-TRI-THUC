import { loadJSON, saveJSON } from '../game/storage.js';

/**
 * Hiệu ứng âm thanh tổng hợp bằng Web Audio (không cần file âm thanh → tải nhanh, nhẹ).
 * Trình duyệt chỉ cho phát âm thanh sau thao tác đầu tiên của người chơi, nên AudioContext
 * được tạo ở lần chạm/bấm phím đầu tiên.
 */

const MUTE_KEY = 'klt-muted';
const MASTER_VOLUME = 0.5;

let ctx = null;
let master = null;
let muted = loadJSON(MUTE_KEY) === true;

/** Gắn sự kiện mở khoá âm thanh ở thao tác đầu tiên. Gọi một lần lúc khởi động. */
export function initAudio() {
  const unlock = () => {
    ensureContext();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

function ensureContext() {
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_VOLUME;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

/** @returns {boolean} */
export function isMuted() {
  return muted;
}

/** @param {boolean} value */
export function setMuted(value) {
  muted = value;
  saveJSON(MUTE_KEY, muted);
  if (master) master.gain.value = muted ? 0 : MASTER_VOLUME;
}

/**
 * Một nốt có bao âm (attack nhanh, tắt dần).
 *
 * @param {number} freq Hz
 * @param {number} at giây tính từ bây giờ
 * @param {number} dur giây
 * @param {{ type?: OscillatorType, vol?: number, slideTo?: number }} [opts]
 */
function tone(freq, at, dur, { type = 'sine', vol = 0.25, slideTo } = {}) {
  const c = ensureContext();
  if (!c || muted) return;
  const t0 = c.currentTime + at;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

/** Tiếng lấp lánh (nhiễu trắng lọc cao) cho hiệu ứng quà, lên hạng. */
function shimmer(at, dur, vol = 0.08) {
  const c = ensureContext();
  if (!c || muted) return;
  const t0 = c.currentTime + at;
  const length = Math.floor(c.sampleRate * dur);
  const buffer = c.createBuffer(1, length, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const src = c.createBufferSource();
  src.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 6000;
  const gain = c.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

/** Tiếng gió "vút" (nhiễu lọc dải, tần số trượt từ `from` tới `to`) — khi bước sang chỗ mới. */
function swoosh(at, dur, from, to, vol = 0.12) {
  const c = ensureContext();
  if (!c || muted) return;
  const t0 = c.currentTime + at;
  const length = Math.floor(c.sampleRate * dur);
  const buffer = c.createBuffer(1, length, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 1.2;
  filter.frequency.setValueAtTime(from, t0);
  filter.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.35);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

/** Tiếng gõ khẽ (nhiễu lọc thấp, tắt rất nhanh) — một bước chân. */
function tap(at, dur, freq, vol) {
  const c = ensureContext();
  if (!c || muted) return;
  const t0 = c.currentTime + at;
  const length = Math.floor(c.sampleRate * dur);
  const buffer = c.createBuffer(1, length, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
  const src = c.createBufferSource();
  src.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = freq;
  const gain = c.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

// Tần số nốt (Hz).
const G4 = 392;
const C5 = 523.25;
const D5 = 587.33;
const E5 = 659.25;
const G5 = 783.99;
const A5 = 880;
const B5 = 987.77;
const C6 = 1046.5;
const E6 = 1318.5;
const G6 = 1568;

/** Thư viện âm thanh của game. */
export const sfx = {
  /** Nhặt xu: "ting-ting" kiểu nạp tiền. */
  coin() {
    tone(B5, 0, 0.08, { type: 'square', vol: 0.12 });
    tone(E6, 0.07, 0.22, { type: 'square', vol: 0.12 });
  },
  /** Nhiều xu đổ vào ví. */
  coins(count = 5) {
    const n = Math.min(count, 8);
    for (let i = 0; i < n; i++) tone(i % 2 ? E6 : B5, i * 0.06, 0.12, { type: 'square', vol: 0.08 });
  },
  /** Mở hộp quà: arpeggio đi lên + lấp lánh. */
  gift() {
    [C5, E5, G5, C6, E6].forEach((f, i) => tone(f, i * 0.08, 0.35, { type: 'triangle', vol: 0.2 }));
    shimmer(0.25, 0.8);
  },
  /** Trả lời đúng. */
  correct() {
    tone(E5, 0, 0.12, { type: 'triangle', vol: 0.22 });
    tone(A5, 0.1, 0.28, { type: 'triangle', vol: 0.22 });
  },
  /** Trả lời sai: nhẹ nhàng, không gây áp lực. */
  wrong() {
    tone(330, 0, 0.18, { type: 'sine', vol: 0.18, slideTo: 247 });
  },
  /** Ăn mừng (điểm danh, đúng hết). */
  cheer() {
    [C5, E5, G5, C6].forEach((f, i) => tone(f, i * 0.09, 0.25, { type: 'triangle', vol: 0.2 }));
    tone(G6, 0.4, 0.4, { type: 'sine', vol: 0.1 });
    shimmer(0.3, 0.6, 0.06);
  },
  /** Lên hạng: kèn chiến thắng. */
  rankUp() {
    [C5, C5, C5, G5].forEach((f, i) => tone(f, i * 0.12, i === 3 ? 0.5 : 0.1, { type: 'sawtooth', vol: 0.1 }));
    [E5, G5, C6].forEach((f) => tone(f, 0.6, 0.9, { type: 'triangle', vol: 0.14 }));
    shimmer(0.6, 1.2, 0.08);
  },
  /** Mở câu hỏi / bảng. */
  pop() {
    tone(G5, 0, 0.09, { type: 'sine', vol: 0.15, slideTo: C6 });
  },
  /** Bấm nút. */
  click() {
    tone(1200, 0, 0.04, { type: 'sine', vol: 0.06 });
  },
  /** Ngất xỉu (hết giờ). */
  faint() {
    tone(440, 0, 0.6, { type: 'triangle', vol: 0.16, slideTo: 110 });
  },
  /** Đếm ngược (bíp). */
  tick() {
    tone(880, 0, 0.08, { type: 'sine', vol: 0.12 });
  },
  /** Màn trập máy ảnh. */
  shutter() {
    shimmer(0, 0.12, 0.25);
    tone(1800, 0, 0.03, { type: 'square', vol: 0.05 });
  },
  /** Chuông vàng ngân (Rung Chuông Vàng). */
  bell() {
    [C6, G6, C6].forEach((f, i) => tone(f, i * 0.02, 1.6, { type: 'sine', vol: 0.12 }));
    tone(E6, 0.01, 1.2, { type: 'triangle', vol: 0.06 });
  },
  /** Chuông vào học (Kỳ lân tới Trường VA): ding – dong – ding – dong, hai câu. */
  schoolBell() {
    [E5, C5, D5, G4, G4, D5, E5, C5].forEach((f, i) => {
      const at = i * 0.34 + (i >= 4 ? 0.25 : 0);
      tone(f, at, 1.1, { type: 'sine', vol: 0.09 });
      tone(f * 2, at, 0.5, { type: 'triangle', vol: 0.025 });
    });
  },
  /** Chuông Giáng sinh leng keng (câu đầu điệp khúc "Jingle Bells"). */
  jingle() {
    const NOTES = [[E5, 0], [E5, 1], [E5, 2], [E5, 4], [E5, 5], [E5, 6], [E5, 8], [G5, 9], [C5, 10], [D5, 11.5], [E5, 12]];
    for (const [f, beat] of NOTES) {
      tone(f * 2, beat * 0.17, 0.5, { type: 'sine', vol: 0.09 });
      tone(f * 4, beat * 0.17, 0.25, { type: 'sine', vol: 0.03 });
    }
    for (let i = 0; i < 7; i++) shimmer(i * 0.34, 0.12, 0.05);
  },
  /** Trống múa lân ngày Tết: "tùng tùng cắc tùng cắc tùng…". */
  lionDrum() {
    const BEATS = 'TT.CT.CT.TTCT..TTT';
    [...BEATS].forEach((b, i) => {
      if (b === 'T') {
        tone(150, i * 0.14, 0.24, { type: 'sine', vol: 0.4, slideTo: 62 });
        tap(i * 0.14, 0.08, 500, 0.3);
      } else if (b === 'C') tone(1050, i * 0.14, 0.05, { type: 'square', vol: 0.06, slideTo: 700 });
    });
  },
  /** Bước sang điểm mới trong Trường VA (ảnh 360°). */
  whoosh() {
    swoosh(0, 0.5, 380, 1500);
  },
  /** Một bước chân (Kỳ lân tự đi trong Trường VA). */
  step() {
    tap(0, 0.07, 700 + Math.random() * 350, 0.32);
  },
  /** Trứng nở. */
  hatch() {
    tone(300, 0, 0.06, { type: 'square', vol: 0.08 });
    tone(360, 0.12, 0.06, { type: 'square', vol: 0.08 });
    [G5, C6, E6, G6].forEach((f, i) => tone(f, 0.3 + i * 0.07, 0.3, { type: 'triangle', vol: 0.16 }));
    shimmer(0.45, 0.7, 0.07);
  },
};
