import * as THREE from 'three';
import { sfx } from '../audio/sfx.js';
import { EXPLORE } from '../config.js';
import { createDissolve } from '../scene/dissolve.js';
import { createAim, frameFor, halfWidthFov, stepAim, stopAim } from '../scene/lookAim.js';
import { angleDiff, dirToYaw, spotIndex, spotIndexAt, spotOrigin, yawToDir } from '../scene/schoolLayout.js';
import { arrivalPlan, departPath, pathAt, setPathSpeed } from '../scene/schoolPaths.js';
import { createSpring, resetSpring, turnTo } from '../scene/spring.js';

/**
 * Kỳ lân tự đi: ~1,3 m/s — chậm, từng bước; đường dài thì nhanh hơn chút cho khỏi quá lâu (đi hết trong WALK_MAX_SEC giây)
 * nhưng không quá WALK_MAX_SPEED — vẫn là dáng đi bộ, không chạy. Qua khúc cua, sát camera, trên bậc thang thì tự chậm lại
 * (setPathSpeed).
 */
const WALK_SPEED = 2.6;
const WALK_MAX_SPEED = 3.4;
const WALK_MAX_SEC = 5;
/** Bắt đầu đi: tăng dần tới tốc độ đi trong bấy nhiêu giây; sắp dừng: giảm tốc STOP_DECEL (đơn vị/giây²), chậm nhất STOP_MIN_SPEED. */
const ACCEL_SEC = 0.45;
const STOP_DECEL = 4.5;
const STOP_MIN_SPEED = 0.45;
/** Còn cách chỗ dừng dưới mức này (đơn vị) là đã tới. */
const STOP_EPS = 0.01;
/** Quay người bám theo khúc cua của đường (lò xo, 1/giây); vừa rời chỗ đứng thì quay nhẹ hơn (TURN_OMEGA → HEADING_OMEGA trong HEADING_EASE đơn vị đầu). */
const HEADING_OMEGA = 20;
const HEADING_EASE = 1.6;
/**
 * Quay người tại chỗ bằng những bước nhỏ (chân vẫn bước, nhanh nhất TURN_STEP_LOCO) với độ nhanh TURN_OMEGA; quay xong khi còn
 * lệch ≤ TURN_DONE radian, lâu nhất TURN_MAX_SEC giây. Sắp đi tới cửa thì còn lệch ≤ TURN_WALK radian là bắt đầu bước (vừa
 * bước vừa quay nốt, như người thật).
 */
const TURN_OMEGA = 7;
const TURN_STEP_LOCO = 0.3;
const TURN_DONE = 0.12;
const TURN_WALK = 0.9;
const TURN_MAX_SEC = 1;
/** Tới chỗ đứng: quay mặt về phía camera (ít nhất SETTLE_MIN_SEC giây) rồi mới cho điều khiển. */
const SETTLE_MIN_SEC = 0.3;
/**
 * Hoà hai cảnh trong CROSS_SEC giây cuối của đường rời đi (đường ngắn quá thì ngắn hơn, ít nhất CROSS_MIN_SEC): cảnh cũ mờ hẳn
 * đúng lúc Kỳ lân tới chỗ xa nhất còn thấy rõ trong ảnh (sau cửa, giữa cầu thang).
 */
const CROSS_SEC = 1.1;
const CROSS_MIN_SEC = 0.7;
/** Kỳ lân đi từ sau lưng camera ra: ló vào khung hình khi đã hoà được chừng này phần thời gian (cảnh mới đã rõ quá nửa). */
const REVEAL_AT = 0.5;
/**
 * Lúc hoà cảnh, camera cảnh cũ đẩy tới (góc nhìn còn PUSH_IN lần); cảnh mới nhìn tiếp về phía trước thì bắt đầu rộng hơn chút
 * (OPEN_WIDE) rồi thu về — hai cảnh nối thành một đà tiến tới.
 */
const PUSH_IN = 0.88;
const OPEN_WIDE = 1.08;
/** Máy yếu (mức chất lượng từ đây trở đi): cảnh cũ mờ dần là một khung hình đứng yên, khỏi vẽ hai cảnh cùng lúc. */
const STILL_LEVEL = 4;
/** Người chơi vừa tự kéo ảnh (trong AIM_PAUSE_MS) thì camera nhường, không tự quay. */
const AIM_PAUSE_MS = 900;
/**
 * Tới nơi xong (đã trả điều khiển) mà camera còn đang quay: lướt nốt tới Kỳ lân cho êm, tới khi còn lệch dưới
 * AIM_SETTLED độ và quay chậm hơn AIM_SETTLED độ/giây (hoặc người chơi tự đi / kéo ảnh).
 */
const AIM_SETTLED = 8;
/**
 * Đang đi: camera nhìn hơi về phía trước Kỳ lân theo đường đi (về điểm cách LEAD_DIST đơn vị phía trước) — thấy nơi sắp tới,
 * camera quay đúng chiều Kỳ lân đi kể cả khi đường vòng ngược phía; Kỳ lân lệch khỏi giữa khung tối đa LEAN_EDGE × nửa góc
 * nhìn ngang.
 */
const LEAD_DIST = 3;
const LEAN_EDGE = 0.6;
/**
 * Kỳ lân đang khuất (camera nhìn chỗ khác, vd người chơi quay ra sau bấm mũi tên): bỏ qua đoạn đường khuất, Kỳ lân bắt đầu
 * ngay ngoài mép khung hình (lố SKIP_MARGIN độ) rồi bước vào — dò dọc đường mỗi SKIP_STEP đơn vị.
 */
const SKIP_MARGIN = 8;
const SKIP_STEP = 0.1;
/** Chờ ảnh tối đa (ms); tải lỗi kéo dài quá LOAD_FAIL_GRACE_MS thì báo lỗi; chờ quá SLOW_LOAD_MS thì báo "đang tải". */
export const LOAD_TIMEOUT_MS = 12000;
export const LOAD_FAIL_GRACE_MS = 1500;
export const SLOW_LOAD_MS = 700;
/** Tốc độ (đơn vị/giây) coi như người chơi đang tự đi. */
export const PUSH_SPEED = 0.6;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);
/** Chênh lệch góc (radian) trong khoảng [-π, π]. */
const angleGap = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** Chỗ bắt đầu hoà cảnh trên đường rời đi: `at` = quãng, sao cho đoạn còn lại đi hết trong `sec` giây. */
function crossStart(path) {
  const { s, limits } = path;
  let sec = 0;
  let i = s.length - 1;
  while (i > 0 && sec < CROSS_SEC) {
    sec += (s[i] - s[i - 1]) / ((limits[i] + limits[i - 1]) / 2);
    i--;
  }
  return { at: s[i], sec: clamp(sec, CROSS_MIN_SEC, CROSS_SEC) };
}

/**
 * Chuyến đi của Kỳ lân qua một mũi tên trong Trường VA, theo đúng lối trong ảnh 360° thật: quay người → đi từng bước trên sàn tới
 * cửa, qua cửa / leo từng bậc thang → hai cảnh hoà vào nhau (cảnh cũ: Kỳ lân khuất dần; cảnh mới: Kỳ lân bước vào) → đi tới chỗ
 * đứng, quay mặt về camera. Camera (đứng ở chỗ máy chụp) dõi theo Kỳ lân êm như lò xo.
 *
 * @param {{ world: ReturnType<typeof import('../scene/world.js').createWorld>,
 *   mascot: ReturnType<typeof import('../scene/mascot.js').createMascot>,
 *   explore: ReturnType<typeof import('./explore.js').createExplore>,
 *   stage: ReturnType<typeof import('../scene/school.js').createSchool>, sun: THREE.DirectionalLight,
 *   quality: { level: () => number },
 *   getPet?: () => { object: () => THREE.Object3D | null, carry: (pos: THREE.Vector3, heading: number) => void } | null,
 *   getPeers?: () => { reveal: (sees: ((pos: THREE.Vector3) => boolean) | null) => void,
 *     keepDetail: (focus: THREE.Vector3 | null) => void } | null,
 *   onSwitch: (trip: { index: number, fromIndex: number, rest: { x: number, z: number } }) => void,
 *   onArrive: (trip: { path: ReturnType<typeof departPath> }) => void, onFinish: () => void, onSlow: () => void, onFail: () => void }} deps
 *   `getPet` / `getPeers`: thú cưng của mình, bạn bè — cũng có mặt trong cảnh cũ đang mờ dần; `onSwitch`: vừa sang nơi mới
 *   (đang hoà cảnh); `onArrive`: cảnh cũ đã mờ hẳn; `onFinish`: Kỳ lân đứng yên, trả điều khiển; `onSlow`: ảnh nơi tới tải
 *   lâu; `onFail`: không tải được ảnh (chuyến đi đã huỷ)
 * @returns {{ start: (index: number, link: object) => boolean, cancel: () => void, active: () => boolean,
 *   update: (delta: number) => void, glide: (delta: number) => boolean, stop: () => void, render: () => boolean,
 *   state: () => object | null }} `glide`: vừa tới nơi, camera lướt nốt tới Kỳ lân (false: đã đứng yên); `render`: đang hoà hai
 *   cảnh thì tự vẽ khung hình này (true)
 */
export function createSchoolTrip({
  world, mascot, explore, stage, sun, quality, getPet = () => null, getPeers = () => null, onSwitch, onArrive, onFinish, onSlow, onFail,
}) {
  const player = mascot.object.position;
  const dissolve = createDissolve(world.renderer);
  /** Chuyến đi đang diễn ra: turn (quay người) → walk (đi) → wait (chờ ảnh) → arrive (bước vào) → settle (quay mặt về camera). */
  let trip = null;
  /** Cảnh cũ đang mờ dần: Kỳ lân vẫn đi nốt đoạn cuối ở nơi vừa rời, có camera riêng. */
  let ghost = null;
  /** Camera đang tự quay; `gliding`: vừa tới nơi, camera đang lướt nốt. */
  const aim = createAim();
  let gliding = false;
  const goal = { yaw: 0, pitch: 0, zoom: 1 };
  const at = { x: 0, y: 0, z: 0, heading: 0, limit: 0 };
  const ahead = { x: 0, y: 0, z: 0, heading: 0, limit: 0 };
  /** Quay người êm như lò xo; khung hình nào không quay thì lần sau quay lại từ đứng yên. */
  const turning = createSpring();
  let turned = false;
  /** Kỳ lân đang tự đi trong khung hình này → bàn chân chạm đất thì có tiếng bước. */
  let stepSound = false;
  let lastDelta = 0;
  mascot.onStep(() => {
    if (stepSound) sfx.step();
  });

  // ── Kỳ lân: chỗ đứng, hướng mặt, bước chân ───────────────────────────
  /** Đặt Kỳ lân ở (x, y, z) tính từ chỗ đặt máy chụp của điểm `index`. */
  function setLocal(index, p) {
    const o = spotOrigin(index);
    player.set(o.x + p.x, o.y + p.y, o.z + p.z);
  }

  /** Xoay Kỳ lân dần về hướng `target` (radian, như rotation.y); trả về góc còn lệch (radian, ≥ 0). */
  function turnMascot(target, delta, omega = HEADING_OMEGA) {
    const r = mascot.object.rotation;
    r.y = turnTo(turning, r.y, target, omega, delta);
    turned = true;
    return Math.abs(angleGap(target, r.y));
  }

  /** Quay tại chỗ bằng những bước nhỏ (chân bước theo góc còn phải quay); trả về góc còn lệch. */
  function turnInPlace(target, delta) {
    const left = turnMascot(target, delta, TURN_OMEGA);
    mascot.setLocomotion(explore.riding() ? 0 : Math.min(TURN_STEP_LOCO, left / 1.2), true);
    return left;
  }

  /** Hướng quay mặt về phía camera ở điểm `index` (radian). */
  function faceCamera(index) {
    const o = spotOrigin(index);
    return Math.atan2(o.x - player.x, o.z - player.z);
  }

  /**
   * Tốc độ đi: tăng dần tới `target`; còn `stopIn` đơn vị là phải dừng thì giảm dần cho dừng êm đúng chỗ.
   * @returns {number} tốc độ (đơn vị/giây)
   */
  function stepSpeed(v, target, stopIn, delta) {
    const cap = Math.min(target, Math.max(STOP_MIN_SPEED, Math.sqrt(2 * STOP_DECEL * Math.max(0, stopIn))));
    return v < cap ? Math.min(cap, v + (WALK_SPEED / ACCEL_SEC) * delta) : Math.max(cap, v - STOP_DECEL * 2 * delta);
  }

  /**
   * Chân bước đều theo tốc độ `speed` (`dist`: quãng vừa đi), có tiếng mỗi khi bàn chân chạm đất. Quãng Kỳ lân tự đi
   * cũng được tính km, câu hỏi dọc đường như khi tự chạy trên đảo.
   */
  function walkFx(speed, dist) {
    mascot.setLocomotion(explore.riding() ? 0 : speed / EXPLORE.WALK_SPEED);
    explore.addWalked(dist);
    stepSound = !explore.riding();
  }

  // ── Camera ───────────────────────────────────────────────────────────
  /** Camera tự quay tới `goal`; người chơi đang tự kéo ảnh thì nhường. */
  function steer(delta) {
    const look = world.getLook();
    if (!look) return;
    if (performance.now() - world.lookInputAt() < AIM_PAUSE_MS) {
      stopAim(aim);
      gliding = false;
      return;
    }
    aim.yaw = look.yaw;
    aim.pitch = look.pitch;
    aim.zoom = look.autoZoom;
    stepAim(aim, goal, delta);
    world.setLook(aim.yaw, aim.pitch);
    world.setLookAutoZoom(aim.zoom);
  }

  /** `goal` = khung hình thấy rõ Kỳ lân ở `at` (tính từ chỗ đặt máy chụp). */
  function frameAt() {
    frameFor(at.x, at.z, at.y, goal);
  }

  /** `goal` hơi nhìn về phía trước Kỳ lân trên đường đi (thấy nơi sắp tới), Kỳ lân vẫn trong khung. `fov`: góc nhìn dọc (độ). */
  function frameWalk(path, s, fov) {
    pathAt(path, Math.min(path.total, s + LEAD_DIST), ahead);
    frameAt();
    const edge = LEAN_EDGE * halfWidthFov(fov, world.camera.aspect);
    goal.yaw += clamp(angleDiff(dirToYaw(ahead.x, ahead.z), goal.yaw), -edge, edge);
  }

  /** Camera đứng yên (bắt đầu / huỷ chuyến đi, tới nhanh nơi khác). */
  function stop() {
    stopAim(aim);
    gliding = false;
  }

  /** Vừa tới nơi: camera lướt nốt tới Kỳ lân rồi dừng êm; người chơi tự đi / kéo ảnh thì thôi. */
  function glide(delta) {
    if (!gliding) return false;
    const look = world.getLook();
    const o = spotOrigin(spotIndexAt(player.x, player.z));
    frameFor(player.x - o.x, player.z - o.z, player.y - o.y, goal);
    const close = look && Math.abs(angleDiff(goal.yaw, look.yaw)) < AIM_SETTLED && Math.abs(goal.pitch - look.pitch) < AIM_SETTLED;
    const slow = Math.abs(aim.vYaw) < AIM_SETTLED && Math.abs(aim.vPitch) < AIM_SETTLED;
    if (!look || (close && slow) || explore.speed() >= PUSH_SPEED) stop();
    else steer(delta);
    return gliding;
  }

  // ── Bắt đầu / huỷ ────────────────────────────────────────────────────
  /**
   * Kỳ lân đang ngoài khung hình: quãng đường (đơn vị) bỏ qua được để Kỳ lân bắt đầu ngay ngoài mép khung rồi bước vào.
   * 0 = đang thấy Kỳ lân, hoặc cả đường không lọt vào khung (camera sẽ quay tìm).
   */
  function offscreenSkip(path, max) {
    const look = world.getLook();
    const edge = halfWidthFov(look.fov, world.camera.aspect) + SKIP_MARGIN;
    for (let s = 0; s <= max; s += SKIP_STEP) {
      pathAt(path, s, at);
      if (Math.abs(angleDiff(dirToYaw(at.x, at.z), look.yaw)) <= edge) return Math.max(0, s - SKIP_STEP);
    }
    return 0;
  }

  /**
   * Bắt đầu đi từ điểm `index` qua mũi tên `link`.
   * @param {number} index
   * @param {{ to: string, yaw: number, pitch: number, dist: number, arriveYaw: number }} link
   * @returns {boolean} có đi được không
   */
  function start(index, link) {
    const target = spotIndex(link.to);
    if (trip || target < 0 || !world.getLook()) return false;
    const o = spotOrigin(index);
    const path = departPath(index, { x: player.x - o.x, z: player.z - o.z }, link);
    setPathSpeed(path, clamp(path.total / WALK_MAX_SEC, WALK_SPEED, WALK_MAX_SPEED));
    const cross = crossStart(path);
    // Ảnh nơi tới chưa tải xong thì chờ trên sàn (trước cửa / chân cầu thang), không chờ giữa cầu thang.
    const hold = Math.min(cross.at, path.floorEnd);
    // Kỳ lân đang khuất (người chơi quay ra sau bấm mũi tên) → bắt đầu ngay ngoài mép khung hình rồi bước vào, camera
    // không phải quay ngoắt lại tìm Kỳ lân.
    const skip = offscreenSkip(path, hold);
    // Chỗ đứng ở nơi tới không che huy hiệu mũi tên (tính theo bề ngang huy hiệu trên màn hình này).
    const fov = world.lookFov();
    const plan = arrivalPlan(index, link, {
      arrows: stage.arrows(target, fov), speed: WALK_SPEED, view: { fov, aspect: world.camera.aspect }, lead: cross.sec * REVEAL_AT,
    });
    const rest = yawToDir(plan.rest.yaw);
    const view = { yaw: 0, pitch: 0, zoom: 1 };
    if (plan.lookBack) {
      pathAt(plan.path, 0, at);
      frameFor(at.x, at.z, at.y, view);
    } else {
      frameFor(rest.x * plan.rest.r, rest.z * plan.rest.r, 0, view);
    }
    const load = stage.prepare(target, view);
    dissolve.warm();
    pathAt(path, skip, at);
    trip = {
      index, target, link, plan, path, cross, hold, load, view,
      rest: { x: rest.x * plan.rest.r, z: rest.z * plan.rest.r },
      ready: false,
      slow: false,
      waitStart: 0,
      phase: skip > 0 ? 'walk' : 'turn',
      t: 0,
      s: skip,
      /** Tốc độ đang đi (tăng / giảm dần). */
      v: skip > 0 ? at.limit : 0,
      face: at.heading,
    };
    const started = trip;
    load.ready.then(() => (started.ready = true));
    if (skip > 0) {
      mascot.object.rotation.y = at.heading;
      setLocal(index, at);
    }
    stop();
    return true;
  }

  /** Bỏ chuyến đi dở (rời trường, tới nhanh, ảnh lỗi). */
  function cancel() {
    if (!trip) return;
    trip = null;
    dropGhost();
    stop();
    stage.cancelPrepare();
  }

  // ── Từng khung hình ──────────────────────────────────────────────────
  function update(delta) {
    lastDelta = delta;
    stepSound = false;
    if (!turned) turning.velocity = 0;
    turned = false;
    if (!trip) return;
    if (ghost) updateGhost(delta);
    if (trip.phase === 'turn') updateTurn(delta);
    else if (trip.phase === 'arrive') updateArrive(delta);
    else if (trip.phase === 'settle') updateSettle(delta);
    else updateWalk(delta);
  }

  /** Quay người về hướng đi bằng những bước nhỏ (camera quay theo) rồi mới bước đi. */
  function updateTurn(delta) {
    const m = trip;
    m.t += delta;
    pathAt(m.path, 0, at);
    setLocal(m.index, at);
    const left = turnInPlace(m.face, delta);
    frameWalk(m.path, 0, world.camera.fov);
    steer(delta);
    if (left <= TURN_WALK || m.t >= TURN_MAX_SEC) m.phase = 'walk';
  }

  /**
   * Đi từng bước trên sàn tới cửa, qua cửa / lên xuống bậc thang; camera dõi theo, hướng về phía sắp tới, phóng to dần khi Kỳ lân
   * đi xa. Tới đoạn cuối thì hai cảnh bắt đầu hoà vào nhau.
   */
  function updateWalk(delta) {
    const m = trip;
    const stopIn = m.ready ? Infinity : m.hold - m.s;
    if (stopIn <= STOP_EPS) {
      waitForImage(delta);
      return;
    }
    m.phase = 'walk';
    pathAt(m.path, m.s, at);
    m.v = stepSpeed(m.v, at.limit, stopIn, delta);
    const moved = Math.min(m.v * delta, stopIn, m.path.total - m.s);
    m.s += moved;
    pathAt(m.path, m.s, at);
    setLocal(m.index, at);
    turnMascot(at.heading, delta, lerp(TURN_OMEGA, HEADING_OMEGA, Math.min(1, m.s / HEADING_EASE)));
    walkFx(m.v, moved);
    frameWalk(m.path, m.s, world.camera.fov);
    steer(delta);
    if (m.ready && m.s >= m.cross.at) beginCross();
  }

  /** Ảnh nơi tới chưa tải xong: Kỳ lân đứng chờ ở cửa / chân cầu thang. */
  function waitForImage(delta) {
    const m = trip;
    if (m.phase !== 'wait') {
      m.phase = 'wait';
      m.waitStart = performance.now();
    }
    m.v = 0;
    pathAt(m.path, m.s, at);
    turnInPlace(at.heading, delta);
    frameAt();
    steer(delta);
    const waited = performance.now() - m.waitStart;
    if ((m.load.failed() && waited > LOAD_FAIL_GRACE_MS) || waited > LOAD_TIMEOUT_MS) {
      cancel();
      onFail();
    } else if (!m.slow && waited > SLOW_LOAD_MS) {
      m.slow = true;
      onSlow();
    }
  }

  // ── Hoà hai cảnh ─────────────────────────────────────────────────────
  /**
   * Bắt đầu hoà cảnh: Kỳ lân "thật" sang nơi mới và bắt đầu bước vào (mọi thứ khác trong game đã tính ở nơi mới); cảnh cũ được
   * giữ lại — Kỳ lân trong đó đi nốt đoạn cuối, camera riêng vẫn dõi theo — và mờ dần (render).
   */
  function beginCross() {
    const m = trip;
    const look = world.getLook();
    ghost = {
      index: m.index, path: m.path, s: m.s, v: m.v, t: 0, sec: m.cross.sec, still: quality.level() >= STILL_LEVEL, drawn: false,
      eye: stage.eye(m.index), pos: player.clone(), heading: mascot.object.rotation.y, turning: createSpring(), aim: { ...aim }, fov: world.camera.fov,
    };
    resetSpring(ghost.turning, ghost.heading);
    ghost.turning.velocity = turning.velocity;
    if (look) Object.assign(ghost.aim, { yaw: look.yaw, pitch: look.pitch, zoom: look.autoZoom });
    getPeers()?.keepDetail(ghost.eye);

    stage.swap();
    world.setLookEye(stage.eye(m.target));
    world.setLook(m.view.yaw, m.view.pitch);
    world.setLookAutoZoom(m.view.zoom * (m.plan.lookBack ? 1 : OPEN_WIDE));
    stopAim(aim);
    m.phase = 'arrive';
    m.path = m.plan.path;
    m.s = 0;
    pathAt(m.path, 0, at);
    m.v = Math.min(m.v, at.limit);
    const o = spotOrigin(m.target);
    explore.teleport(o.x + at.x, o.z + at.z);
    setLocal(m.target, at);
    mascot.object.rotation.y = at.heading;
    resetSpring(turning, at.heading);
    getPet()?.carry(ghost.pos, ghost.heading);
    sfx.whoosh();
    onSwitch({ index: m.target, fromIndex: m.index, rest: m.rest });
  }

  /** Cảnh cũ: Kỳ lân đi nốt đoạn cuối, camera dõi theo và đẩy tới chút; mờ hẳn thì dẹp. */
  function updateGhost(delta) {
    const g = ghost;
    g.t += delta;
    if (g.t >= g.sec) {
      dropGhost();
      stage.endCross();
      onArrive({ path: trip.path });
      return;
    }
    pathAt(g.path, g.s, at);
    g.v = stepSpeed(g.v, at.limit, Infinity, delta);
    g.s = Math.min(g.path.total, g.s + g.v * delta);
    pathAt(g.path, g.s, at);
    const o = spotOrigin(g.index);
    g.pos.set(o.x + at.x, o.y + at.y, o.z + at.z);
    g.heading = turnTo(g.turning, g.heading, at.heading, HEADING_OMEGA, delta);
    frameWalk(g.path, g.s, g.fov);
    goal.zoom *= lerp(1, PUSH_IN, smooth(g.t / g.sec));
    stepAim(g.aim, goal, delta);
  }

  function dropGhost() {
    if (!ghost) return;
    ghost = null;
    dissolve.dispose();
    getPeers()?.keepDetail(null);
  }

  // Chỗ đứng thật trong lúc vẽ cảnh cũ (tạm dời Kỳ lân, thú cưng, ánh nắng sang cảnh cũ rồi trả lại ngay).
  const homePos = new THREE.Vector3();
  const sunShift = new THREE.Vector3();
  const petPos = new THREE.Vector3();
  const petOffset = new THREE.Vector3();
  const oldView = { eye: null, yaw: 0, pitch: 0, autoZoom: 1 };
  const seesOld = (pos) => ghost !== null && spotIndexAt(pos.x, pos.z) === ghost.index;

  /** Vẽ cảnh cũ: cùng Kỳ lân, thú cưng ấy nhưng ở nơi vừa rời, nhìn bằng camera của cảnh cũ. */
  function drawGhost() {
    const { renderer, scene, camera } = world;
    const body = mascot.object;
    const pet = getPet()?.object() ?? null;
    const homeYaw = body.rotation.y;
    homePos.copy(player);
    sunShift.subVectors(ghost.pos, homePos);
    player.copy(ghost.pos);
    body.rotation.y = ghost.heading;
    sun.position.add(sunShift);
    sun.target.position.add(sunShift);
    const spin = ghost.heading - homeYaw;
    if (pet) {
      // Thú cưng ở đúng chỗ ấy so với Kỳ lân như trong cảnh mới.
      petPos.copy(pet.position);
      petOffset.subVectors(petPos, homePos).applyAxisAngle(THREE.Object3D.DEFAULT_UP, spin);
      pet.position.addVectors(ghost.pos, petOffset);
      pet.position.y = stage.region.groundHeight(pet.position.x, pet.position.z);
      pet.rotation.y += spin;
    }
    getPeers()?.reveal(seesOld);
    oldView.eye = ghost.eye;
    oldView.yaw = ghost.aim.yaw;
    oldView.pitch = ghost.aim.pitch;
    oldView.autoZoom = ghost.aim.zoom;
    world.poseLook(oldView);
    stage.showShot(true, ghost.pos, lastDelta, camera);
    renderer.render(scene, camera);

    player.copy(homePos);
    body.rotation.y = homeYaw;
    sun.position.sub(sunShift);
    sun.target.position.sub(sunShift);
    if (pet) {
      pet.position.copy(petPos);
      pet.rotation.y -= spin;
    }
    getPeers()?.reveal(null);
    world.poseLook(null);
    stage.showShot(false, player);
    ghost.drawn = true;
  }

  /**
   * Vẽ khung hình khi hai cảnh đang hoà vào nhau: cảnh cũ → chụp lại → cảnh mới → phủ cảnh cũ mờ dần lên.
   * @returns {boolean} false: không hoà cảnh, nơi gọi tự vẽ như thường
   */
  function render() {
    if (!ghost) return false;
    if (!ghost.still || !ghost.drawn) {
      drawGhost();
      dissolve.grab();
    }
    world.renderer.render(world.scene, world.camera);
    dissolve.cover(1 - smooth(ghost.t / ghost.sec));
    return true;
  }

  // ── Bước vào nơi mới ─────────────────────────────────────────────────
  /** Kỳ lân bước vào từ cửa / cầu thang (hoặc từ sau lưng camera) cùng nhịp đi lúc nãy rồi chậm dần, dừng đúng chỗ đứng. */
  function updateArrive(delta) {
    const m = trip;
    pathAt(m.path, m.s, at);
    const left = m.path.total - m.s;
    if (left > STOP_EPS) {
      m.v = stepSpeed(m.v, at.limit, left, delta);
      const moved = Math.min(left, m.v * delta);
      m.s += moved;
      pathAt(m.path, m.s, at);
      setLocal(m.target, at);
      turnMascot(at.heading, delta);
      walkFx(m.v, moved);
    } else {
      setLocal(m.target, at);
      turnInPlace(faceCamera(m.target), delta);
      if (!ghost) {
        m.phase = 'settle';
        m.t = 0;
      }
    }
    if (m.plan.lookBack) frameAt();
    else frameFor(m.rest.x, m.rest.z, 0, goal);
    steer(delta);
  }

  /** Tới chỗ đứng: quay mặt về phía camera bằng những bước nhỏ rồi trả điều khiển (camera lướt nốt cho êm). */
  function updateSettle(delta) {
    const m = trip;
    m.t += delta;
    const left = turnInPlace(faceCamera(m.target), delta);
    pathAt(m.path, m.path.total, at);
    setLocal(m.target, at);
    frameAt();
    steer(delta);
    if (m.t < SETTLE_MIN_SEC || (left > TURN_DONE && m.t < TURN_MAX_SEC)) return;
    trip = null;
    gliding = true;
    onFinish();
  }

  return {
    start,
    cancel,
    active: () => trip !== null,
    update,
    glide,
    stop,
    render,
    /** Cho kiểm thử: đang ở đoạn nào, tới đâu. */
    state: () => trip && {
      phase: trip.phase, to: trip.link.to, lookBack: trip.plan.lookBack, climb: trip.plan.climb, ready: trip.ready,
      s: trip.s, total: trip.path.total, v: trip.v, cross: ghost ? ghost.t / ghost.sec : null,
    },
  };
}
