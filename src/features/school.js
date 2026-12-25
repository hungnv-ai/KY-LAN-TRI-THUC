import { sfx } from '../audio/sfx.js';
import { SCHOOL, SCHOOL_TOUR } from '../config.js';
import { SCHOOL_AREAS, SCHOOL_GUIDE, SCHOOL_MAPS, SCHOOL_SPOTS, SCHOOL_START, SCHOOL_VISIT_ROOMS } from '../data/school.js';
import { friendlyError, getSchoolRooms, onProgressChange, visitSchoolRoom } from '../game/progress.js';
import { loadJSON, saveJSON } from '../game/storage.js';
import { FRAME_MIN_R, frameFor, halfWidthFov } from '../scene/lookAim.js';
import { lockNameTagFov } from '../scene/nameTag.js';
import { createSchool } from '../scene/school.js';
import {
  angleDiff,
  dirToYaw,
  faceUrl,
  floorName,
  freeRadius,
  inSchool,
  linkLabel,
  mapById,
  mapImageUrl,
  pickupPoint,
  restPoint,
  spotById,
  spotIndex,
  spotIndexAt,
  spotLinks,
  spotOrigin,
  spotPlace,
  thumbUrl,
  yawToDir,
} from '../scene/schoolLayout.js';
import { exitPoint } from '../scene/schoolPaths.js';
import { DEFAULT_FOV } from '../scene/world.js';
import { hush, isDialogOpen, say, showToast } from '../ui/feedback.js';
import { hudRects } from '../ui/hudRects.js';
import { hideInteract, showInteract } from '../ui/interactPrompt.js';
import { addQuickAction } from '../ui/quickActions.js';
import { createSchoolPill, openSchoolMap, openSchoolNotebook, setSchoolVeil } from '../ui/schoolView.js';
import { isSheetOpen } from '../ui/sheet.js';
import { LOAD_FAIL_GRACE_MS, LOAD_TIMEOUT_MS, PUSH_SPEED, SLOW_LOAD_MS, createSchoolTrip } from './schoolTrip.js';

/** Đứng ở một điểm bấy nhiêu giây → tính là "đã ghé" (máy chủ thưởng qua visit_school_room). */
const DWELL_SEC = 1.1;
/** Chờ thêm chút so với giới hạn của máy chủ giữa hai nơi mới. */
const CLAIM_GAP_MS = (SCHOOL.MIN_INTERVAL_SEC + 0.3) * 1000;
const SOURCE = 'school';
/** Nhớ điểm đứng cuối cùng → lần sau bấm 🏫 tới đúng chỗ đó. */
const STORE_KEY = 'klt-school-spot';
const QUICK_ACTION_ORDER = 2;
/** Đi bộ trong trường chậm hơn trên đảo (ảnh thật, phòng nhỏ). */
const SCHOOL_SPEED_SCALE = 0.65;
/** Vừa tới nơi: chờ chút mới cho tự đi tiếp (tránh đi liền 2 điểm). */
const ARRIVE_COOLDOWN = 0.6;
/** Vừa bước vào: chưa gợi ý / tự đi ngược ra cửa cũ cho tới khi Kỳ lân rời chỗ đứng chừng này (đơn vị). */
const BACK_CLEAR = 2;
/**
 * Lệch ≤ PROMPT_ANGLE độ so với lối ra → hiện nút đi tới. Đi tới sát lối ra (còn EXIT_REACH đơn vị) lệch ≤ TRIGGER_ANGLE,
 * mặt hướng ra cửa (lệch ≤ TRIGGER_FACING) và vẫn bấm đi → Kỳ lân tự bước qua.
 */
const PROMPT_ANGLE = 35;
const TRIGGER_ANGLE = 22;
const TRIGGER_FACING = 60;
const EXIT_REACH = 0.7;
/** Chưa ra khỏi chân máy chụp chừng này thì chưa xét hướng (đơn vị). */
const PROMPT_MIN_R = 1.6;
/**
 * Xu & hộp quà như trên đảo (giới hạn mỗi ngày dùng chung): mỗi nơi PICKUP_COINS xu rơi trên sàn trống, không ở lối ra —
 * lệch ≤ PICKUP_EXIT_ANGLE độ so với lối ra thì phải cách tầm "bước qua cửa" thêm PICKUP_EXIT_MARGIN đơn vị (đi nhặt
 * không bước nhầm sang nơi khác), không nằm trên đường Kỳ lân bước vào (xét mỗi PICKUP_PATH_STEP đơn vị). Cột sáng hộp
 * quà thấp còn PICKUP_BEAM lần (dưới trần phòng).
 */
const PICKUP_COINS = 3;
const PICKUP_EXIT_ANGLE = TRIGGER_ANGLE + 10;
const PICKUP_EXIT_MARGIN = EXIT_REACH + 1.2;
const PICKUP_PATH_STEP = 1;
const PICKUP_BEAM = 0.35;
/** Câu hỏi dọc đường (đủ 100 m) trong trường: chờ Kỳ lân đứng ở một nơi bấy nhiêu giây (giới thiệu xong nơi đó) mới hỏi. */
const QUESTION_AFTER_SEC = 3.5;
/**
 * Camera tự quay theo Kỳ lân khi lệch quá FOLLOW_DEADZONE độ (màn hình hẹp: tối đa FOLLOW_EDGE × nửa góc nhìn ngang);
 * vừa tự kéo ảnh thì tạm không quay theo.
 */
const FOLLOW_DEADZONE = 22;
const FOLLOW_EDGE = 0.55;
const FOLLOW_SPEED = 3;
const FOLLOW_PAUSE_MS = 1500;
/** Vào trường / tới nhanh: hướng nhìn lệch khỏi Kỳ lân tối đa bấy nhiêu độ (màn hình hẹp: tối đa ENTER_VIEW_EDGE × nửa góc nhìn ngang). */
const ENTER_VIEW_SPREAD = 25;
const ENTER_VIEW_EDGE = 0.5;
/** Vừa tới một điểm: tải trước ảnh của mũi tên gần hướng nhìn nhất (lệch ≤ bấy nhiêu độ). */
const PREFETCH_ANGLE = 70;
const PILL_SEC = 0.25;
/** Ảnh 360° chụp ban ngày → ánh sáng chiếu lên Kỳ lân trong trường là buổi trưa. */
const SCHOOL_HOUR = 12;
const ALL_DONE_COLOR = '#F2C230';
const OTHER_COLOR = '#8A8F98';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const AREA_COLOR = Object.fromEntries(SCHOOL_AREAS.map((a) => [a.id, a.color]));

/** Lời Kỳ lân giới thiệu nơi này (SCHOOL_GUIDE), null nếu không có. */
function guideLine(spot) {
  return SCHOOL_GUIDE.find((g) => g.keys.some((k) => spot.name.includes(k)))?.text ?? null;
}

/** Điểm cách chỗ đặt máy chụp `r` đơn vị theo hướng `yaw` (độ). */
function polar(yaw, r) {
  const d = yawToDir(yaw);
  return { x: d.x * r, z: d.z * r };
}

/** Các điểm trên đường `path` cách nhau chừng PICKUP_PATH_STEP (kể cả điểm cuối). */
function pathSamples({ x, z, s, total }) {
  const out = [];
  let next = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] < next && s[i] < total) continue;
    out.push({ x: x[i], z: z[i] });
    next = s[i] + PICKUP_PATH_STEP;
  }
  return out;
}

/**
 * Kỳ lân đi học: Trường VA bằng ẢNH 360° THẬT của tour VR360 (đúng vị trí trên sơ đồ tầng, lên lầu bằng cầu thang).
 * Nút 🏫 đưa Kỳ lân tới trường (điểm đứng lần trước), 🏝️ về đảo. Kỳ lân chỉ đi trên sàn trống của ảnh; bấm mũi tên
 * (hoặc nút E, hoặc tự đi tới cửa) thì Kỳ lân đi đúng lối trong ảnh sang nơi mới — qua cửa, leo từng bậc thang
 * (schoolTrip.js). Đứng ở mỗi nơi mới một chút → ghi vào Sổ tay (máy chủ thưởng: visit_school_room).
 * Sổ tay là album ảnh; bản đồ tầng thật (nút 🔭 / bản đồ nhỏ) — bấm nơi đã ghé để tới nhanh.
 *
 * @param {{ scene: import('three').Scene, world: ReturnType<typeof import('../scene/world.js').createWorld>,
 *   island: { addRegion: Function }, mascot: ReturnType<typeof import('../scene/mascot.js').createMascot>,
 *   explore: ReturnType<typeof import('./explore.js').createExplore>,
 *   rewards: ReturnType<typeof import('./rewards.js').createRewards>,
 *   fx: ReturnType<typeof import('../scene/fx.js').createFx>,
 *   dayCycle: { setHourOverride: (h: number | null) => void }, quality: { level: () => number },
 *   sun: import('three').DirectionalLight, nameTags?: () => import('three').Sprite[],
 *   getPet?: () => object | null, getPeers?: () => object | null }} deps  `nameTags`: bảng tên trên đầu các Kỳ lân (nằm
 *   dưới huy hiệu mũi tên thì mờ đi); `getPet`, `getPeers`: xem createSchoolTrip
 * @returns {{ update: (delta: number, elapsed: number) => void, render: () => boolean, inSchool: () => boolean,
 *   peerVisible: (pos: { x: number, z: number }) => boolean,
 *   minimap: (peers: { x: number, z: number }[]) => object | null, openMap: () => void,
 *   goTo: (x: number, z: number) => boolean, enter: () => Promise<void>,
 *   progress: () => { visited: number, total: number, resume: { name: string, place: string, start: boolean } } }}
 *   `render`: đang hoà hai cảnh khi sang nơi khác thì tự vẽ khung hình này (true); `resume.start`: nơi sẽ tới là cổng trường
 *   (điểm bắt đầu).
 *   Trong trường cũng có như trên đảo: km (kể cả quãng Kỳ lân tự đi), câu hỏi dọc đường mỗi 100 m (hỏi lúc đứng lại),
 *   xu vàng & hộp quà rơi trên sàn trống của nơi đang đứng.
 */
export function setupSchool({ scene, world, island, mascot, explore, rewards, fx, dayCycle, quality, sun, nameTags, getPet, getPeers }) {
  const player = mascot.object.position;
  // Mức ảnh nét nhất: máy khoẻ tải 2048 px/mặt, máy yếu 1024 px, bật "tiết kiệm dữ liệu" thì chỉ ảnh mờ.
  const sharpLevel = () => (navigator.connection?.saveData ? 3 : quality.level() <= 1 ? 1 : 2);
  // Huy hiệu mũi tên né các nút / bảng nổi (cột nút bên phải, bản đồ nhỏ, thanh trên / dưới…) — luôn đọc được, bấm được.
  const stage = createSchool(scene, {
    renderer: world.renderer,
    onTap: world.onTap,
    sharpLevel,
    lookFov: world.lookFov,
    nameTags,
    hudRects,
  });
  island.addRegion(stage.region);
  stage.onArrowTap((link) => go(link));
  const trip = createSchoolTrip({
    world, mascot, explore, stage, sun, quality, getPet, getPeers,
    onSwitch: switched,
    onArrive: ({ path }) => placePickups(pathSamples(path)),
    onFinish: finished,
    onSlow: () => pill.set('⏳ Đang tải ảnh…'),
    onFail: () => {
      release();
      showToast('Chưa tải được ảnh của nơi này. Kiểm tra mạng rồi thử lại nhé!', { type: 'warn', icon: '🏫' });
    },
  });

  let visited = new Set(getSchoolRooms());
  onProgressChange(() => {
    const now = getSchoolRooms();
    if (now.length === visited.size && now.every((id) => visited.has(id))) return;
    visited = new Set(now);
  });
  const countVisited = () => SCHOOL_VISIT_ROOMS.filter((r) => visited.has(r.id)).length;

  const goButton = addQuickAction({ icon: '🏫', label: 'Kỳ lân đi học — tới Trường VA (ảnh 360° thật)', accent: '#C8102E', order: QUICK_ACTION_ORDER, onClick: () => enter() });
  const backButton = addQuickAction({ icon: '🏝️', label: 'Về đảo Kỳ Lân', accent: '#2E86DE', order: QUICK_ACTION_ORDER, onClick: () => leave() });
  backButton.setHidden(true);
  const pill = createSchoolPill(openNotebook);

  let inside = false;
  let busy = false; // đang vào / rời / tới nhanh (màn che đang hiện)
  let current = -1;
  let links = [];
  /** Lối ra của từng mũi tên ở điểm đang đứng (Kỳ lân đi tới đó rồi bước qua). */
  let exits = [];
  /** Vừa bước vào từ điểm này, đứng ở (x, z): chưa gợi ý đi ngược lại. */
  let cameFrom = null;
  /** Nơi Kỳ lân đã giới thiệu trong lượt chơi này (mỗi nơi nói một lần). */
  const greeted = new Set();
  let cooldown = 0;
  let dwell = 0;
  let focusedTo = null;
  let pillTimer = 0;
  const saved = loadJSON(STORE_KEY);
  let lastSpot = typeof saved === 'string' && spotById(saved) ? saved : SCHOOL_START;
  /** Khung hình thấy rõ Kỳ lân (frameFor ghi vào). */
  const frame = { yaw: 0, pitch: 0, zoom: 1 };

  // ── Vị trí, hướng mặt, camera ────────────────────────────────────────
  /** Hướng quay mặt về phía camera (radian). */
  function faceCameraYaw() {
    const o = spotOrigin(current);
    return Math.atan2(o.x - player.x, o.z - player.z);
  }

  /** Hướng mặt Kỳ lân (độ, quy ước tour). */
  function facingYaw() {
    const r = mascot.object.rotation.y;
    return dirToYaw(Math.sin(r), Math.cos(r));
  }

  function refreshPill() {
    const spot = SCHOOL_SPOTS[current];
    pill.set(`${countVisited()}/${SCHOOL_VISIT_ROOMS.length} · ${spotPlace(spot)} · ${spot.name}`);
  }

  /** Chờ ảnh mờ của điểm tải xong; false nếu lỗi / quá lâu. */
  function waitReady(load, onSlow) {
    return new Promise((resolve) => {
      const started = performance.now();
      let done = false;
      let slow = false;
      load.ready.then(() => {
        if (done) return;
        done = true;
        resolve(true);
      });
      const tick = () => {
        if (done) return;
        const t = performance.now() - started;
        if ((load.failed() && t > LOAD_FAIL_GRACE_MS) || t > LOAD_TIMEOUT_MS) {
          done = true;
          resolve(false);
          return;
        }
        if (!slow && t > SLOW_LOAD_MS) {
          slow = true;
          onSlow?.();
        }
        setTimeout(tick, 150);
      };
      tick();
    });
  }

  /** Vừa sang điểm mới (vào trường, qua cửa, tới nhanh). */
  function arriveAt(index) {
    current = index;
    const spot = SCHOOL_SPOTS[index];
    links = spotLinks(spot);
    exits = links.map((l) => exitPoint(index, l));
    lastSpot = spot.id;
    saveJSON(STORE_KEY, spot.id);
    dwell = 0;
    focusedTo = null;
    pillTimer = 0;
    // Tải trước ảnh của mũi tên ở phía trước mặt (bước tiếp theo nhiều khả năng đi về đó).
    const look = world.getLook();
    if (!look) return;
    let ahead = null;
    for (const l of links) {
      const diff = Math.abs(angleDiff(l.yaw, look.yaw));
      if (diff <= PREFETCH_ANGLE && (!ahead || diff < ahead.diff)) ahead = { to: l.to, diff };
    }
    if (ahead) stage.prefetch(spotIndex(ahead.to));
  }

  function setInside(on) {
    inside = on;
    goButton.setHidden(on);
    backButton.setHidden(!on);
    explore.setSpeedScale(on ? SCHOOL_SPEED_SCALE : 1);
    if (on) return;
    explore.setPickupArea(null); // xu & hộp quà về lại khắp đảo
    current = -1;
    links = [];
    exits = [];
    cameFrom = null;
    focusedTo = null;
    pill.set(null);
    hideInteract(SOURCE);
  }

  /**
   * Xu & hộp quà của nơi đang đứng (mỗi nơi mới có xu mới; hộp quà đang hiện đi theo sang): rơi trên sàn trống, tránh
   * lối ra, chỗ Kỳ lân đang đứng và các điểm `keep` (đường bước vào, chỗ sắp đứng — tính từ chỗ đặt máy chụp).
   * @param {{ x: number, z: number }[]} keep
   */
  function placePickups(keep) {
    const index = current;
    const o = spotOrigin(index);
    const spotExits = exits;
    explore.setPickupArea({
      coins: PICKUP_COINS,
      beam: PICKUP_BEAM,
      point(taken) {
        const avoid = [...keep, { x: player.x - o.x, z: player.z - o.z }];
        for (const p of taken) avoid.push({ x: p.x - o.x, z: p.z - o.z });
        const p = pickupPoint(index, { exits: spotExits, avoid, exitAngle: PICKUP_EXIT_ANGLE, exitMargin: PICKUP_EXIT_MARGIN });
        return p && { x: o.x + p.x, y: o.y, z: o.z + p.z };
      },
    });
  }

  // ── Vào / tới nhanh / rời trường ─────────────────────────────────────
  /**
   * Vào trường ở điểm `spotId`, hoặc tới nhanh điểm đó khi đang ở trong trường.
   * @param {string} [spotId]
   * @param {{ near?: { x: number, z: number } | null }} [opts] `near`: đứng cạnh vị trí này (tới chỗ bạn)
   */
  async function enter(spotId = lastSpot, { near = null } = {}) {
    const index = spotIndex(spotId);
    if (busy || index < 0) return;
    cancelTrip();
    trip.stop();
    busy = true;
    cameFrom = null;
    const wasInside = inside;
    const spot = SCHOOL_SPOTS[index];
    explore.setFrozen(true);
    hideInteract(SOURCE);
    await setSchoolVeil({ text: wasInside ? `Đang tới ${spot.name}…` : 'Kỳ lân đang tới Trường VA…' });
    const load = stage.enter(index);
    const o = spotOrigin(index);
    current = index;
    // Chỗ đứng: cạnh bạn (tới chỗ bạn), không thì trên sàn trống gần hướng nhìn đẹp của ảnh — luôn quay mặt về camera.
    let want = spot.view[0];
    if (near) {
      explore.teleportNear(near.x, near.z);
      stage.region.resolve(player);
      want = dirToYaw(near.x - o.x, near.z - o.z);
    } else {
      const rest = restPoint(index, want, { avoid: stage.arrows(index, world.lookFov()) });
      const p = polar(rest.yaw, rest.r);
      explore.teleport(o.x + p.x, o.z + p.z);
    }
    mascot.object.rotation.y = faceCameraYaw();
    // Camera nhìn về phía Kỳ lân, lệch dần về hướng mong muốn nhưng vẫn giữ Kỳ lân trong khung.
    const { yaw: at, pitch, zoom } = frameFor(player.x - o.x, player.z - o.z, 0, frame);
    world.setLookAround({ eye: stage.eye(index), yaw: at, pitch });
    world.setLookAutoZoom(zoom);
    const spread = Math.min(ENTER_VIEW_SPREAD, ENTER_VIEW_EDGE * halfWidthFov(world.camera.fov * zoom, world.camera.aspect));
    world.setLook(at + clamp(angleDiff(want, at), -spread, spread), pitch);
    if (!wasInside) {
      dayCycle.setHourOverride(SCHOOL_HOUR);
      lockNameTagFov(DEFAULT_FOV); // camera nhìn rộng → bảng tên vẫn to như trên đảo
      setInside(true);
      greeted.add(spot.id); // vừa vào trường: giữ lời chào mừng (có hướng dẫn) thay cho lời giới thiệu nơi này
    }
    arriveAt(index);
    placePickups([{ x: player.x - o.x, z: player.z - o.z }]);
    const ok = await waitReady(load, () => setSchoolVeil({ text: 'Đang tải ảnh 360° của trường…' }));
    busy = false;
    explore.setFrozen(false);
    if (!ok) {
      showToast('Chưa tải được ảnh 360° của Trường VA. Kiểm tra mạng rồi bấm 🏫 thử lại nhé!', { type: 'warn', icon: '🏫' });
      await leave({ silent: true });
      return;
    }
    await setSchoolVeil(null);
    mascot.emote('wave');
    if (wasInside) {
      sfx.pop();
      return;
    }
    sfx.schoolBell(); // reng… chuông vào học!
    say(`Reng reng, vào học thôi! Bấm mũi tên để Kỳ lân dẫn bạn đi tham quan Trường VA, lên lầu theo mũi tên ▲ (📒 ${countVisited()}/${SCHOOL_VISIT_ROOMS.length})`);
  }

  /**
   * Rời trường về đảo.
   * @param {{ silent?: boolean, teleport?: boolean }} [opts] `teleport: false` khi Kỳ lân đã được đưa ra ngoài (nút 🏠, tới chỗ bạn)
   */
  async function leave({ silent = false, teleport = true } = {}) {
    if (busy || !inside) return;
    busy = true;
    cancelTrip();
    hideInteract(SOURCE);
    if (teleport) {
      explore.setFrozen(true);
      await setSchoolVeil({ text: 'Về đảo Kỳ Lân…' });
    }
    stage.leave();
    if (teleport) explore.teleport(0, 0);
    world.setLookAround(null);
    dayCycle.setHourOverride(null);
    lockNameTagFov(null);
    setInside(false);
    explore.setFrozen(false);
    busy = false;
    await setSchoolVeil(null);
    if (silent) return;
    mascot.emote('wave');
    sfx.pop();
    say('Về đảo Kỳ Lân rồi! Muốn đi học tiếp thì bấm 🏫 nhé.');
  }

  // ── Đi qua mũi tên sang điểm khác (schoolTrip.js) ────────────────────
  /** @param {{ to: string, yaw: number, pitch: number, dist: number, arriveYaw: number }} link */
  function go(link) {
    if (!inside || busy || current < 0 || !trip.start(current, link)) return;
    cameFrom = null;
    explore.setFrozen(true);
    stage.setFreeWalk(true);
    stage.setArrowsVisible(false);
    hideInteract(SOURCE);
    climbPill(SCHOOL_SPOTS[current], spotById(link.to));
  }

  /** Đang lên / xuống lầu: viên 📍 báo tầng sắp tới. @returns {boolean} có phải đổi tầng không */
  function climbPill(from, to) {
    if (from.floor === to.floor) return false;
    pill.set(`${to.floor > from.floor ? '⬆️ Đang lên' : '⬇️ Đang xuống'} ${floorName(to.floor)}…`);
    return true;
  }

  /** Vừa sang nơi mới, Kỳ lân đang bước vào (hai cảnh đang hoà vào nhau). */
  function switched({ index, fromIndex, rest }) {
    const o = spotOrigin(index);
    hush(); // lời giới thiệu nơi cũ còn đang hiện thì cất đi
    arriveAt(index);
    cameFrom = { id: SCHOOL_SPOTS[fromIndex].id, x: o.x + rest.x, z: o.z + rest.z };
    if (!climbPill(SCHOOL_SPOTS[fromIndex], SCHOOL_SPOTS[index])) refreshPill();
  }

  /** Kỳ lân đã đứng yên ở nơi mới. */
  function finished() {
    cooldown = ARRIVE_COOLDOWN;
    release();
  }

  /** Bỏ chuyến đi dở (rời trường, tới nhanh). */
  function cancelTrip() {
    if (!trip.active()) return;
    trip.cancel();
    release();
  }

  /** Hết chuyến đi: trả điều khiển, hiện lại mũi tên. */
  function release() {
    pillTimer = 0;
    stage.setFreeWalk(false);
    stage.setArrowsVisible(true);
    explore.setFrozen(false);
  }

  // ── Đứng trong một điểm: camera theo Kỳ lân, lối ra gần nhất, ghi Sổ tay ──
  function followMascot(delta) {
    const look = world.getLook();
    if (!look || explore.speed() < PUSH_SPEED || performance.now() - world.lookInputAt() < FOLLOW_PAUSE_MS) return;
    const o = spotOrigin(current);
    const dx = player.x - o.x;
    const dz = player.z - o.z;
    if (Math.hypot(dx, dz) < FRAME_MIN_R) return;
    const f = frameFor(dx, dz, 0, frame);
    const diff = angleDiff(f.yaw, look.yaw);
    const excess = Math.abs(diff) - Math.min(FOLLOW_DEADZONE, FOLLOW_EDGE * halfWidthFov(look.fov, world.camera.aspect));
    const k = Math.min(1, delta * FOLLOW_SPEED);
    const yaw = excess > 0 ? look.yaw + Math.sign(diff) * excess * k : look.yaw;
    world.setLook(yaw, look.pitch + (f.pitch - look.pitch) * k);
    world.setLookAutoZoom(look.autoZoom + (f.zoom - look.autoZoom) * k);
  }

  function updateLinks() {
    const spot = SCHOOL_SPOTS[current];
    const o = spotOrigin(current);
    const dx = player.x - o.x;
    const dz = player.z - o.z;
    const r = Math.hypot(dx, dz);
    const at = dirToYaw(dx, dz);
    if (cameFrom && Math.hypot(player.x - cameFrom.x, player.z - cameFrom.z) >= BACK_CLEAR) cameFrom = null;
    let best = -1;
    let bestDiff = PROMPT_ANGLE;
    if (r >= PROMPT_MIN_R) {
      for (let i = 0; i < links.length; i++) {
        if (links[i].to === cameFrom?.id) continue;
        const diff = Math.abs(angleDiff(exits[i].yaw, at));
        if (diff < bestDiff) {
          best = i;
          bestDiff = diff;
        }
      }
    }
    const link = links[best] ?? null;
    const to = link?.to ?? null;
    if (to !== focusedTo) {
      focusedTo = to;
      stage.focusArrow(to);
      if (link) stage.prefetch(spotIndex(link.to));
    }
    if (!link || isSheetOpen() || isDialogOpen()) {
      hideInteract(SOURCE);
      return;
    }
    // Nút nổi chỉ ghi tên nơi tới (biểu tượng ⬆️ / ⬇️ cho biết lên / xuống lầu; huy hiệu đang sáng ghi đủ "Lên Tầng 2").
    const { icon, name } = linkLabel(spot, spotById(link.to));
    showInteract({ source: SOURCE, key: `${spot.id}>${link.to}`, icon, label: name, onClick: () => go(link) });
    // Tự đi tới sát lối ra (hoặc chạm mép sàn trống) về phía mũi tên, mặt hướng ra cửa, vẫn bấm đi → bước qua.
    const reach = Math.min(exits[best].r, freeRadius(current, at)) - EXIT_REACH;
    const pushing = explore.speed() >= PUSH_SPEED && Math.abs(angleDiff(facingYaw(), exits[best].yaw)) <= TRIGGER_FACING;
    if (cooldown <= 0 && r >= reach && bestDiff <= TRIGGER_ANGLE && pushing) go(link);
  }

  // ── Ghi Sổ tay (máy chủ chặn hai nơi mới quá sát nhau → xếp hàng) ─────
  const queue = [];
  const queued = new Set();
  const failed = new Set();
  let claiming = false;
  let claimTimer = null;
  let lastClaimAt = 0;

  function updateDwell(delta) {
    dwell += delta;
    if (dwell < DWELL_SEC) return;
    const spot = SCHOOL_SPOTS[current];
    if (!greeted.has(spot.id)) {
      // Đứng lại ngắm một chút → Kỳ lân giới thiệu nơi này (như bạn học sinh dẫn bạn mới đi tham quan).
      greeted.add(spot.id);
      const line = guideLine(spot);
      if (line && !isSheetOpen() && !isDialogOpen()) say(line);
    }
    if (spot.visit === false || visited.has(spot.id) || queued.has(spot.id) || failed.has(spot.id)) return;
    queued.add(spot.id);
    queue.push(spot);
    pumpClaims();
  }

  function pumpClaims() {
    if (claiming || claimTimer || !queue.length) return;
    const wait = lastClaimAt + CLAIM_GAP_MS - Date.now();
    if (wait > 0) {
      claimTimer = setTimeout(() => {
        claimTimer = null;
        pumpClaims();
      }, wait);
      return;
    }
    claim(queue.shift());
  }

  async function claim(spot) {
    claiming = true;
    lastClaimAt = Date.now();
    try {
      const result = await visitSchoolRoom(spot.id);
      visited.add(spot.id);
      queued.delete(spot.id);
      if (result) celebrate(spot, result).catch(() => {});
    } catch (err) {
      if (String(err?.message ?? err).includes('school_too_fast')) {
        queue.unshift(spot); // thử lại sau
      } else {
        queued.delete(spot.id);
        failed.add(spot.id);
        showToast(friendlyError(err), { type: 'warn', icon: '📒' });
      }
    } finally {
      claiming = false;
      pumpClaims();
    }
  }

  async function celebrate(spot, result) {
    sfx.gift();
    const area = result.area ? SCHOOL_AREAS.find((a) => a.id === result.area) : null;
    if (result.all || area) {
      const color = result.all ? ALL_DONE_COLOR : area.color;
      rewards.celebrate(color);
      fx.pillar(player, color);
      say(result.all ? 'Bạn đã đi hết Trường VA! Kỳ lân thật chăm học 🎓🎉' : `Đã ghé hết ${area.icon} ${area.name}! 🎉`);
    } else if (!trip.active()) {
      mascot.emote('happy');
    }
    await rewards.announce(result.reward, `📒 ${spot.name} (${result.visited}/${result.total})`);
  }

  // ── Sổ tay (album ảnh) & bản đồ tầng ─────────────────────────────────
  function openNotebook() {
    const here = inside ? SCHOOL_SPOTS[current]?.id : null;
    const areas = SCHOOL_AREAS.map((area) => ({
      ...area,
      spots: SCHOOL_SPOTS.filter((s) => s.visit !== false && s.area === area.id).map((s) => ({
        id: s.id,
        name: s.name,
        place: spotPlace(s),
        thumb: thumbUrl(s),
        fallback: faceUrl(s),
        visited: visited.has(s.id),
        current: s.id === here,
      })),
    }));
    openSchoolNotebook({
      areas, visited: countVisited(), total: SCHOOL_VISIT_ROOMS.length, reward: SCHOOL, inSchool: inside,
      onGo: () => enter(), onTravel: (id) => enter(id), onClose: unfocusPanel,
    });
    // Gọi sau khi mở: mở bảng mới sẽ đóng bảng cũ (và onClose của nó).
    world.setPanelFocus(true);
  }

  function openMap() {
    const here = inside ? SCHOOL_SPOTS[current] : null;
    const maps = SCHOOL_MAPS.map((m) => {
      const list = SCHOOL_SPOTS.filter((s) => s.map === m.id && (s.visit !== false || s.id === here?.id));
      const counted = list.filter((s) => s.visit !== false);
      return {
        id: m.id,
        title: `${m.building} · ${m.name}`,
        image: mapImageUrl(m),
        w: m.w,
        h: m.h,
        done: counted.filter((s) => visited.has(s.id)).length,
        total: counted.length,
        spots: list.map((s) => ({ id: s.id, name: s.name, x: s.x, y: s.y, color: AREA_COLOR[s.area] ?? OTHER_COLOR, visited: visited.has(s.id), current: s.id === here?.id })),
      };
    });
    openSchoolMap({ maps, initial: (here ?? spotById(lastSpot))?.map ?? null, onTravel: (id) => enter(id), onClose: unfocusPanel });
    world.setPanelFocus(true);
  }

  /** Đóng Sổ tay / bản đồ: khung hình về giữa (lúc mở, khung hình dịch sang trái cho bảng bên phải khỏi che Kỳ lân). */
  function unfocusPanel() {
    world.setPanelFocus(false);
  }

  const mapSpots = new Map(SCHOOL_MAPS.map((m) => [m.id, SCHOOL_SPOTS.filter((s) => s.map === m.id && s.visit !== false)]));

  /** Dữ liệu bản đồ nhỏ khi ở trong trường: ảnh sơ đồ tầng, các điểm, mình (kèm hướng nhìn), bạn bè cùng tầng. */
  function minimapData(peers) {
    if (!inside || current < 0) return null;
    const spot = SCHOOL_SPOTS[current];
    const map = mapById(spot.map);
    const look = world.getLook();
    const fov = look ? 2 * halfWidthFov(look.fov, world.camera.aspect) : 0;
    return {
      image: mapImageUrl(map, SCHOOL_TOUR.MAP_LEVEL_SMALL),
      w: map.w,
      h: map.h,
      spots: mapSpots.get(map.id).map((s) => ({ x: s.x, y: s.y, color: AREA_COLOR[s.area] ?? OTHER_COLOR, visited: visited.has(s.id) })),
      me: { x: spot.x, y: spot.y, bearing: spot.north == null || !look ? null : spot.north + look.yaw, fov },
      peers: peers
        .map((p) => SCHOOL_SPOTS[spotIndexAt(p.x, p.z)])
        .filter((s) => s?.map === spot.map)
        .map((s) => ({ x: s.x, y: s.y })),
    };
  }

  // Câu hỏi dọc đường (đủ 100 m) trong trường: không hỏi giữa lúc đang đi / bước qua cửa — chờ Kỳ lân đứng lại ở một
  // nơi, giới thiệu xong nơi đó rồi mới hỏi.
  explore.setQuestionGate(() => !inside || (!busy && !trip.active() && dwell >= QUESTION_AFTER_SEC));

  // ── Mỗi khung hình ───────────────────────────────────────────────────
  function update(delta, elapsed) {
    step(delta);
    // Sau khi Kỳ lân đã bước: bóng đổ dưới chân, mũi tên… theo đúng chỗ của khung hình này.
    stage.update(delta, elapsed, world.camera, player);
  }

  function step(delta) {
    if (inside && !busy && !inSchool(player.x, player.z)) {
      // Bị đưa ra ngoài trường (nút 🏠, tới chỗ bạn trên đảo…) → tắt chế độ ảnh 360°.
      leave({ silent: true, teleport: false });
      return;
    }
    trip.update(delta);
    if (!inside || busy || trip.active()) return;
    cooldown -= delta;
    if (!trip.glide(delta)) followMascot(delta);
    updateLinks();
    updateDwell(delta);
    pillTimer -= delta;
    if (pillTimer > 0) return;
    pillTimer = PILL_SEC;
    refreshPill();
  }

  // Chỉ khi chạy `npm run dev`: hỗ trợ kiểm thử tự động (không có trong bản build).
  if (import.meta.env.DEV) {
    window.__kltSchool = {
      enter: (id) => enter(id),
      leave: () => leave(),
      go: (to) => {
        const link = links.find((l) => l.to === to);
        if (link) go(link);
        return Boolean(link);
      },
      state: () => ({
        inside,
        busy,
        spot: SCHOOL_SPOTS[current]?.id ?? null,
        phase: trip.state()?.phase ?? null,
        to: trip.state()?.to ?? null,
        lookBack: trip.state()?.lookBack ?? null,
        trip: trip.state(),
        links: links.map((l) => l.to),
        visited: [...visited],
        dwell,
      }),
    };
  }

  return {
    update,
    render: trip.render,
    inSchool: () => inside,
    /** Kỳ lân người khác có hiện không: trong trường chỉ thấy người cùng điểm (cùng ảnh); trên đảo không thấy người trong trường. */
    peerVisible(pos) {
      const there = inSchool(pos.x, pos.z);
      return inside ? there && spotIndexAt(pos.x, pos.z) === current : !there;
    },
    minimap: minimapData,
    openMap,
    /**
     * "Tới chỗ bạn": bạn ở trong trường → tới đúng điểm của bạn (true); bạn ở trên đảo → rời trường nếu đang ở trong (false,
     * nơi gọi tự dịch chuyển tới cạnh bạn).
     */
    goTo(x, z) {
      if (inSchool(x, z)) {
        const i = spotIndexAt(x, z);
        if (i >= 0) enter(SCHOOL_SPOTS[i].id, { near: { x, z } });
        return true;
      }
      if (inside) leave({ silent: true, teleport: false });
      return false;
    },
    enter: () => enter(),
    /** Tiến độ Sổ tay và nơi sẽ tới khi vào trường (nơi đứng lần trước, lần đầu là cổng trường) — cho màn chọn nơi đi. */
    progress() {
      const spot = spotById(lastSpot) ?? spotById(SCHOOL_START);
      return {
        visited: countVisited(),
        total: SCHOOL_VISIT_ROOMS.length,
        resume: { name: spot.name, place: spotPlace(spot), start: spot.id === SCHOOL_START },
      };
    },
  };
}
