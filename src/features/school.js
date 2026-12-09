import { sfx } from '../audio/sfx.js';
import { SCHOOL, SCHOOL_TOUR } from '../config.js';
import { SCHOOL_AREAS, SCHOOL_MAPS, SCHOOL_SPOTS, SCHOOL_START, SCHOOL_VISIT_ROOMS } from '../data/school.js';
import { friendlyError, getSchoolRooms, onProgressChange, visitSchoolRoom } from '../game/progress.js';
import { loadJSON, saveJSON } from '../game/storage.js';
import { lockNameTagFov } from '../scene/nameTag.js';
import { createSchool } from '../scene/school.js';
import {
  WALK_RADIUS,
  angleDiff,
  dirToYaw,
  faceUrl,
  inSchool,
  linkLabel,
  mapById,
  mapImageUrl,
  spotById,
  spotIndex,
  spotIndexAt,
  spotLinks,
  spotOrigin,
  spotPlace,
  thumbUrl,
  yawToDir,
} from '../scene/schoolLayout.js';
import { DEFAULT_FOV } from '../scene/world.js';
import { isDialogOpen, say, showToast } from '../ui/feedback.js';
import { hideInteract, showInteract } from '../ui/interactPrompt.js';
import { addQuickAction } from '../ui/quickActions.js';
import { createSchoolPill, openSchoolMap, openSchoolNotebook, setSchoolVeil } from '../ui/schoolView.js';
import { isSheetOpen } from '../ui/sheet.js';

/** Đứng ở một điểm bấy nhiêu giây → tính là "đã ghé" (máy chủ thưởng qua visit_school_room). */
const DWELL_SEC = 1.1;
/** Chờ thêm chút so với giới hạn của máy chủ giữa hai nơi mới. */
const CLAIM_GAP_MS = (SCHOOL.MIN_INTERVAL_SEC + 0.3) * 1000;
const SOURCE = 'school';
/** Nhớ điểm đứng cuối cùng → lần sau bấm 🏫 tới đúng chỗ đó. */
const STORE_KEY = 'klt-school-spot';
const QUICK_ACTION_ORDER = 2;
/** Cúi nhìn nhẹ để thấy cả Kỳ lân và mũi tên trên sàn (độ). */
const VIEW_PITCH = -12;
/** Kỳ lân đứng trước camera bấy nhiêu đơn vị khi tới một điểm; bước vào từ ARRIVE_FROM. */
const START_DIST = 4.4;
const ARRIVE_FROM = 2.8;
/** Các bước chuyển điểm (giây): quay về phía mũi tên, hoà sang ảnh mới, bước vào. */
const TURN_SEC = 0.35;
const FADE_SEC = 0.75;
const ARRIVE_SEC = 0.45;
/** Vừa tới nơi: chờ chút mới cho tự đi tiếp (tránh đi liền 2 điểm). */
const ARRIVE_COOLDOWN = 0.5;
/** Chờ ảnh tối đa (ms); tải lỗi kéo dài quá LOAD_FAIL_GRACE_MS thì báo lỗi; chờ quá SLOW_LOAD_MS thì báo "đang tải". */
const LOAD_TIMEOUT_MS = 12000;
const LOAD_FAIL_GRACE_MS = 1500;
const SLOW_LOAD_MS = 700;
/** Lệch ≤ PROMPT_ANGLE độ so với mũi tên → hiện nút đi tới; đi chạm mép vòng tròn trong TRIGGER_ANGLE → tự sang điểm mới. */
const PROMPT_ANGLE = 35;
const TRIGGER_ANGLE = 24;
const EDGE_MARGIN = 0.3;
/** Tốc độ (đơn vị/giây) coi như đang cố đi tiếp khi đứng ở mép vòng tròn. */
const PUSH_SPEED = 0.6;
/** Camera tự quay theo Kỳ lân khi lệch quá FOLLOW_DEADZONE độ; vừa tự kéo ảnh thì tạm không quay theo. */
const FOLLOW_DEADZONE = 22;
const FOLLOW_SPEED = 3;
const FOLLOW_PAUSE_MS = 1500;
/** Vừa tới một điểm: tải trước ảnh của mũi tên gần hướng nhìn nhất (lệch ≤ bấy nhiêu độ). */
const PREFETCH_ANGLE = 70;
const PILL_SEC = 0.25;
/** Ảnh 360° chụp ban ngày → ánh sáng chiếu lên Kỳ lân trong trường là buổi trưa. */
const SCHOOL_HOUR = 12;
const ALL_DONE_COLOR = '#F2C230';
const OTHER_COLOR = '#8A8F98';
const DEG = Math.PI / 180;

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const AREA_COLOR = Object.fromEntries(SCHOOL_AREAS.map((a) => [a.id, a.color]));

/**
 * Kỳ lân đi học: Trường VA bằng ẢNH 360° THẬT của tour VR360 (đúng vị trí trên sơ đồ tầng, lên lầu bằng cầu thang).
 * Nút 🏫 đưa Kỳ lân tới trường (điểm đứng lần trước), 🏝️ về đảo. Kỳ lân đi lại trong ảnh, đi về phía mũi tên trên sàn
 * (hoặc bấm mũi tên / nút E) để sang điểm kế tiếp. Đứng ở mỗi nơi mới một chút → ghi vào Sổ tay (máy chủ thưởng:
 * visit_school_room). Sổ tay là album ảnh; bản đồ tầng thật (nút 🔭 / bản đồ nhỏ) — bấm nơi đã ghé để tới nhanh.
 *
 * @param {{ scene: import('three').Scene, world: ReturnType<typeof import('../scene/world.js').createWorld>,
 *   island: { addRegion: Function }, mascot: ReturnType<typeof import('../scene/mascot.js').createMascot>,
 *   explore: ReturnType<typeof import('./explore.js').createExplore>,
 *   rewards: ReturnType<typeof import('./rewards.js').createRewards>,
 *   fx: ReturnType<typeof import('../scene/fx.js').createFx>,
 *   dayCycle: { setHourOverride: (h: number | null) => void }, quality: { level: () => number } }} deps
 * @returns {{ update: (delta: number, elapsed: number) => void, inSchool: () => boolean,
 *   peerVisible: (pos: { x: number, z: number }) => boolean,
 *   minimap: (peers: { x: number, z: number }[]) => object | null, openMap: () => void,
 *   goTo: (x: number, z: number) => boolean, enter: () => void }}
 */
export function setupSchool({ scene, world, island, mascot, explore, rewards, fx, dayCycle, quality }) {
  const player = mascot.object.position;
  // Mức ảnh nét nhất: máy khoẻ tải 2048 px/mặt, máy yếu 1024 px, bật "tiết kiệm dữ liệu" thì chỉ ảnh mờ.
  const sharpLevel = () => (navigator.connection?.saveData ? 3 : quality.level() <= 1 ? 1 : 2);
  const stage = createSchool(scene, { renderer: world.renderer, onTap: world.onTap, sharpLevel });
  island.addRegion(stage.region);
  stage.onArrowTap((link) => go(link));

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
  let transition = null;
  let arrive = null;
  let cooldown = 0;
  let dwell = 0;
  let focusedTo = null;
  let pillTimer = 0;
  const saved = loadJSON(STORE_KEY);
  let lastSpot = typeof saved === 'string' && spotById(saved) ? saved : SCHOOL_START;

  // ── Vị trí & hướng nhìn ──────────────────────────────────────────────
  /** Đặt Kỳ lân trước camera theo hướng `yaw`, cách `dist`, mặt quay theo hướng đó. */
  function placeMascot(index, yaw, dist = START_DIST) {
    const o = spotOrigin(index);
    const d = yawToDir(yaw);
    explore.teleport(o.x + d.x * dist, o.z + d.z * dist);
    mascot.object.rotation.y = Math.atan2(d.x, d.z);
  }

  /** Xoay Kỳ lân dần về hướng `target` (radian, như rotation.y). */
  function turnMascot(target, delta) {
    const r = mascot.object.rotation;
    r.y += Math.atan2(Math.sin(target - r.y), Math.cos(target - r.y)) * Math.min(1, delta * 12);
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

  /** Vừa đứng ở điểm mới (vào trường, chuyển điểm, tới nhanh). */
  function arriveAt(index) {
    current = index;
    const spot = SCHOOL_SPOTS[index];
    links = spotLinks(spot);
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
    if (on) return;
    current = -1;
    links = [];
    arrive = null;
    focusedTo = null;
    pill.set(null);
    hideInteract(SOURCE);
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
    cancelTransition();
    busy = true;
    arrive = null;
    const wasInside = inside;
    const spot = SCHOOL_SPOTS[index];
    explore.setFrozen(true);
    hideInteract(SOURCE);
    await setSchoolVeil({ text: wasInside ? `Đang tới ${spot.name}…` : 'Kỳ lân đang tới Trường VA…' });
    const load = stage.enter(index);
    const o = spotOrigin(index);
    if (near) explore.teleportNear(near.x, near.z);
    else placeMascot(index, spot.view[0]);
    // Tới chỗ bạn → nhìn về phía bạn; còn lại nhìn theo hướng mặc định của ảnh.
    const yaw = near ? dirToYaw(player.x - o.x, player.z - o.z) : spot.view[0];
    world.setLookAround({ eye: stage.eye(index), yaw, pitch: VIEW_PITCH });
    if (!wasInside) {
      dayCycle.setHourOverride(SCHOOL_HOUR);
      lockNameTagFov(DEFAULT_FOV); // camera nhìn rộng → bảng tên vẫn to như trên đảo
      setInside(true);
    }
    arriveAt(index);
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
    sfx.pop();
    if (!wasInside) {
      say(`Chào mừng tới Trường VA! Đi theo mũi tên trên sàn để khám phá, lên lầu theo mũi tên ⬆️ (📒 ${countVisited()}/${SCHOOL_VISIT_ROOMS.length})`);
    }
  }

  /**
   * Rời trường về đảo.
   * @param {{ silent?: boolean, teleport?: boolean }} [opts] `teleport: false` khi Kỳ lân đã được đưa ra ngoài (nút 🏠, tới chỗ bạn)
   */
  async function leave({ silent = false, teleport = true } = {}) {
    if (busy || !inside) return;
    busy = true;
    cancelTransition();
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

  // ── Đi theo mũi tên sang điểm khác ───────────────────────────────────
  /** @param {{ to: string, yaw: number, arriveYaw: number }} link */
  function go(link) {
    if (!inside || busy || transition || arrive) return;
    const target = spotIndex(link.to);
    const look = world.getLook();
    if (target < 0 || !look) return;
    const o = spotOrigin(current);
    const d = yawToDir(link.yaw);
    const load = stage.prepare(target);
    transition = {
      link,
      target,
      load,
      ready: false,
      phase: 'turn',
      t: 0,
      waitStart: 0,
      slow: false,
      fromYaw: look.yaw,
      toYaw: look.yaw + angleDiff(link.yaw, look.yaw),
      fromPitch: look.pitch,
      fromX: player.x - o.x,
      fromZ: player.z - o.z,
      toX: d.x * (WALK_RADIUS - 0.1),
      toZ: d.z * (WALK_RADIUS - 0.1),
      face: Math.atan2(d.x, d.z),
    };
    load.ready.then(() => {
      if (transition?.load === load) transition.ready = true;
    });
    explore.setFrozen(true);
    hideInteract(SOURCE);
    stage.setArrowsVisible(false);
  }

  function cancelTransition() {
    if (!transition) return;
    transition = null;
    stage.cancelPrepare();
    stage.setArrowsVisible(true);
    explore.setFrozen(false);
    pillTimer = 0;
  }

  function updateTransition(delta) {
    const tr = transition;
    const o = spotOrigin(current);
    if (tr.phase === 'turn') {
      // Camera quay về phía mũi tên, Kỳ lân bước ra mép vòng tròn.
      tr.t = Math.min(1, tr.t + delta / TURN_SEC);
      const e = ease(tr.t);
      world.setLook(lerp(tr.fromYaw, tr.toYaw, e), lerp(tr.fromPitch, VIEW_PITCH, e));
      player.x = o.x + lerp(tr.fromX, tr.toX, e);
      player.z = o.z + lerp(tr.fromZ, tr.toZ, e);
      turnMascot(tr.face, delta);
      mascot.setLocomotion(1);
      if (tr.t >= 1) {
        tr.phase = 'wait';
        tr.waitStart = performance.now();
      }
      return;
    }
    if (tr.phase === 'wait') {
      const waited = performance.now() - tr.waitStart;
      if (!tr.ready) {
        if ((tr.load.failed() && waited > LOAD_FAIL_GRACE_MS) || waited > LOAD_TIMEOUT_MS) {
          cancelTransition();
          showToast('Chưa tải được ảnh của nơi này. Kiểm tra mạng rồi thử lại nhé!', { type: 'warn', icon: '🏫' });
        } else if (!tr.slow && waited > SLOW_LOAD_MS) {
          tr.slow = true;
          pill.set('⏳ Đang tải ảnh…');
        }
        return;
      }
      tr.phase = 'fade';
      tr.t = 0;
      sfx.whoosh();
    }
    // Ảnh cũ lùi lại, ảnh mới tiến tới và hiện rõ dần.
    tr.t = Math.min(1, tr.t + delta / FADE_SEC);
    stage.crossfade(tr.t, tr.link.yaw, tr.link.arriveYaw - tr.link.yaw);
    mascot.setLocomotion(1);
    if (tr.t >= 1) finishTransition();
  }

  function finishTransition() {
    const tr = transition;
    transition = null;
    // Giữ đúng hướng đang nhìn: ảnh mới đã được xoay sao cho "yaw khi tới nơi" trùng hướng đi.
    const yaw = tr.link.arriveYaw + (world.getLook().yaw - tr.link.yaw);
    stage.commit();
    world.setLookEye(stage.eye(tr.target));
    world.setLook(yaw);
    placeMascot(tr.target, yaw, ARRIVE_FROM);
    arrive = { t: 0, yaw };
    arriveAt(tr.target);
  }

  /** Kỳ lân bước vào điểm mới (từ sát camera ra chỗ đứng quen thuộc). */
  function updateArrive(delta) {
    arrive.t = Math.min(1, arrive.t + delta / ARRIVE_SEC);
    const o = spotOrigin(current);
    const d = yawToDir(arrive.yaw);
    const r = lerp(ARRIVE_FROM, START_DIST, 1 - (1 - arrive.t) ** 2);
    player.x = o.x + d.x * r;
    player.z = o.z + d.z * r;
    mascot.setLocomotion(1);
    if (arrive.t < 1) return;
    arrive = null;
    cooldown = ARRIVE_COOLDOWN;
    explore.setFrozen(false);
  }

  // ── Đứng trong một điểm: camera theo Kỳ lân, mũi tên gần nhất, ghi Sổ tay ──
  function followMascot(delta) {
    const look = world.getLook();
    if (!look || explore.speed() < PUSH_SPEED || performance.now() - world.lookInputAt() < FOLLOW_PAUSE_MS) return;
    const o = spotOrigin(current);
    const dx = player.x - o.x;
    const dz = player.z - o.z;
    if (Math.hypot(dx, dz) < 0.5) return;
    const diff = angleDiff(dirToYaw(dx, dz), look.yaw);
    const excess = Math.abs(diff) - FOLLOW_DEADZONE;
    if (excess > 0) world.setLook(look.yaw + Math.sign(diff) * excess * Math.min(1, delta * FOLLOW_SPEED));
  }

  function updateLinks() {
    const spot = SCHOOL_SPOTS[current];
    const o = spotOrigin(current);
    const dx = player.x - o.x;
    const dz = player.z - o.z;
    const at = dirToYaw(dx, dz);
    let best = null;
    let bestDiff = PROMPT_ANGLE;
    for (const link of links) {
      const diff = Math.abs(angleDiff(link.yaw, at));
      if (diff < bestDiff) {
        best = link;
        bestDiff = diff;
      }
    }
    const to = best?.to ?? null;
    if (to !== focusedTo) {
      focusedTo = to;
      stage.focusArrow(to);
      if (best) stage.prefetch(spotIndex(best.to));
    }
    const uiBusy = isSheetOpen() || isDialogOpen();
    if (!best || uiBusy) {
      hideInteract(SOURCE);
      return;
    }
    const { icon, text } = linkLabel(spot, spotById(best.to));
    showInteract({ source: SOURCE, key: `${spot.id}>${best.to}`, icon, label: text, onClick: () => go(best) });
    // Đi chạm mép vòng tròn về phía mũi tên (vẫn đang bấm đi) → sang điểm đó.
    const atEdge = Math.hypot(dx, dz) >= WALK_RADIUS - EDGE_MARGIN;
    if (cooldown <= 0 && atEdge && bestDiff <= TRIGGER_ANGLE && explore.speed() >= PUSH_SPEED) go(best);
  }

  // ── Ghi Sổ tay (máy chủ chặn hai nơi mới quá sát nhau → xếp hàng) ─────
  const queue = [];
  const queued = new Set();
  const failed = new Set();
  let claiming = false;
  let claimTimer = null;
  let lastClaimAt = 0;

  function updateDwell(delta) {
    const spot = SCHOOL_SPOTS[current];
    if (spot.visit === false || visited.has(spot.id) || queued.has(spot.id) || failed.has(spot.id)) return;
    dwell += delta;
    if (dwell < DWELL_SEC) return;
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
    } else if (!transition) {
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
    openSchoolNotebook({ areas, visited: countVisited(), total: SCHOOL_VISIT_ROOMS.length, reward: SCHOOL, inSchool: inside, onGo: () => enter(), onTravel: (id) => enter(id) });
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
    openSchoolMap({ maps, initial: (here ?? spotById(lastSpot))?.map ?? null, onTravel: (id) => enter(id) });
  }

  const mapSpots = new Map(SCHOOL_MAPS.map((m) => [m.id, SCHOOL_SPOTS.filter((s) => s.map === m.id && s.visit !== false)]));

  /** Dữ liệu bản đồ nhỏ khi ở trong trường: ảnh sơ đồ tầng, các điểm, mình (kèm hướng nhìn), bạn bè cùng tầng. */
  function minimapData(peers) {
    if (!inside || current < 0) return null;
    const spot = SCHOOL_SPOTS[current];
    const map = mapById(spot.map);
    const look = world.getLook();
    const fov = look ? (2 * Math.atan(Math.tan((look.fov * DEG) / 2) * world.camera.aspect)) / DEG : 0;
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

  // ── Mỗi khung hình ───────────────────────────────────────────────────
  function update(delta, elapsed) {
    stage.update(delta, elapsed, world.camera, player);
    if (!inside || busy) return;
    if (!inSchool(player.x, player.z)) {
      // Bị đưa ra ngoài trường (nút 🏠, tới chỗ bạn trên đảo…) → tắt chế độ ảnh 360°.
      leave({ silent: true, teleport: false });
      return;
    }
    if (transition) {
      updateTransition(delta);
      return;
    }
    if (arrive) {
      updateArrive(delta);
      return;
    }
    cooldown -= delta;
    followMascot(delta);
    updateLinks();
    updateDwell(delta);
    pillTimer -= delta;
    if (pillTimer > 0) return;
    pillTimer = PILL_SEC;
    const spot = SCHOOL_SPOTS[current];
    pill.set(`${countVisited()}/${SCHOOL_VISIT_ROOMS.length} · ${spotPlace(spot)} · ${spot.name}`);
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
      state: () => ({ inside, busy, spot: SCHOOL_SPOTS[current]?.id ?? null, transition: transition?.phase ?? null, arriving: Boolean(arrive), links: links.map((l) => l.to), visited: [...visited] }),
    };
  }

  return {
    update,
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
  };
}
