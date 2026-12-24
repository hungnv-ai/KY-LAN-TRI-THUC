import * as THREE from 'three';
import { EXPLORE } from '../config.js';
import { CLIP_PATTERNS, SLOW_WALK_PATTERN } from '../data/characters.js';
import { createSpring, createTurnMeter, resetSpring, springTo } from './spring.js';

/**
 * Nhân vật 3D tải lên (.glb): tự co giãn về chiều cao chuẩn, đặt chân chạm đất và phát động tác MƯỢT:
 *
 * - Đứng / đi thong thả / đi / chạy luôn cùng nhịp chân, hoà vào nhau theo tốc độ thật → không khựng khi đổi. Nhịp bước
 *   chỉnh theo quãng đường nên bàn chân không trượt trên đất; dừng lại thì bước nốt cho hai chân khép về.
 * - Cảm xúc tách theo vùng cơ thể (thân + chân / hai tay / đầu): đang đi vẫn vẫy tay, cười… mà chân bước đều.
 * - Tâm trạng (vd suy nghĩ khi làm câu hỏi): vào dáng, đung đưa êm ở đoạn giữa clip, thôi thì về dáng đứng.
 * - Quán tính nhẹ: nghiêng vào khúc cua, đổ người tới lúc lấy đà, ngả ra lúc hãm; quay tại chỗ thì nhấc chân.
 *
 * File chưa có động tác đi → tự nhún nhảy, lắc lư khi chạy.
 */

/** Chiều cao chuẩn của nhân vật (bằng Kỳ lân dựng sẵn) để bảng tên, camera không phải đổi. */
const MODEL_HEIGHT = 2.6;

const { idle: IDLE_RE, walk: WALK_RE, run: RUN_RE, ...EMOTE_CLIPS } = CLIP_PATTERNS;

// ── Nhịp bước ─────────────────────────────────────────────────────────────
/** Tốc độ (locomotion: 1 = đi bộ) mà mỗi dáng di chuyển phát đúng nhịp gốc của clip, chậm → nhanh. */
const GAIT_SPEEDS = { slow: 0.65, walk: 1, run: EXPLORE.RUN_SPEED / EXPLORE.WALK_SPEED };
/** Đổi dáng khi tốc độ qua chừng này quãng giữa hai dáng; khoảng đệm để không nhảy qua lại. */
const GEAR_SPLIT = 0.47;
const GEAR_MARGIN = 0.04;
/** Nhịp chân không thưa hơn mức này (so với nhịp gốc) — chậm nữa thì bước ngắn lại. */
const MIN_RATE = 0.5;
/** Độ "bám" của tốc độ / độ dài bước / dáng di chuyển (lò xo, càng lớn càng nhanh). */
const SPEED_OMEGA = 18;
const STRIDE_OMEGA = 15;
const GEAR_OMEGA = 13;
/** Pha 0 và 0,5 = lúc bàn chân chạm đất; hai chân khép gần nhau nhất ở 0,25 và 0,75 → dừng lại ở đó. */
const CLOSED_PHASE = 0.25;
/** Vừa khép chân xong mà dừng thì lùi về chỗ khép, không bước thêm nửa vòng nữa (vòng). */
const STOP_BACK = 0.1;
const STOP_OMEGA = 11;
/** Quay tại chỗ nhanh hơn TURN_STEP_FROM (rad/giây) thì nhấc chân theo; nhanh từ TURN_STEP_FULL: bước dài TURN_STRIDE. */
const TURN_STEP_FROM = 0.8;
const TURN_STEP_FULL = 4;
const TURN_STRIDE = 0.45;

// ── Quán tính ─────────────────────────────────────────────────────────────
const LEAN_OMEGA = 9;
/** Nghiêng vào khúc cua: radian cho mỗi (rad/giây × locomotion), tối đa ROLL_MAX. */
const ROLL_GAIN = 0.022;
const ROLL_MAX = 0.13;
/** Đổ người theo gia tốc (locomotion mỗi giây): tới khi lấy đà, ngả ra khi hãm. */
const PITCH_GAIN = 0.02;
const PITCH_MAX = 0.09;

// ── Cảm xúc ───────────────────────────────────────────────────────────────
const FADE_IN_SEC = 0.2;
const FADE_OUT_SEC = 0.32;
/** Đang ngồi / nằm mà người chơi bắt đầu đi → đứng dậy nhanh. */
const FADE_MOVE_SEC = 0.28;
/** Chân, thân trả về nhịp đi khi bắt đầu di chuyển giữa lúc làm động tác. */
const BODY_OMEGA = 14;
/** Động tác ngồi, nằm, khoanh tay thở dài: bắt đầu đi thì thôi; gọi lúc đang đi thì chỉ hiện nét mặt. */
const STILL_EMOTES = new Set(['cry', 'faint', 'bored']);
/** Giữ tâm trạng: đung đưa qua lại trong khoảng này của clip (tỉ lệ độ dài). */
const HOLD_FROM = 0.27;
const HOLD_TO = 0.66;
/** Thôi tâm trạng: tua nhanh phần giữ dáng còn lại rồi về dáng đứng với tốc độ thường. */
const RELEASE_SPEED = 2.4;
const RELEASE_EASE = 9;

// ── Model chưa có động tác đi / chạy: nhún, lắc lư, nghiêng người ─────────
const PROC_HOP = 0.13;
const PROC_WADDLE = 0.11;
const PROC_LEAN = 0.12;
const PROC_SQUASH = 0.05;
const PROC_BREATHE = 0.015;

/** Vùng cơ thể: thân + chân, hai tay, đầu — mỗi clip tách làm ba để hoà riêng từng vùng. */
const BODY = 0;
const ARMS = 1;
const HEAD = 2;
const PART_COUNT = 3;
const HEAD_RE = /neck|head/i;
const ARM_RE = /shoulder|clavicle|arm(?!ature)|hand/i;

/** Vùng chạm (thay cho hàng chục nghìn tam giác của model): trụ bao quanh người. */
const HIT_RADIUS = 0.75;

/**
 * @param {THREE.Object3D} parent nhóm gắn model vào
 * @param {{ onStep?: () => void }} [opts] `onStep`: mỗi lần một bàn chân chạm đất khi đang đi / chạy
 * @returns {{
 *   set: (model: { scene: THREE.Object3D, animations?: THREE.AnimationClip[] } | null) => void,
 *   update: (delta: number, locomotion: number, stepPhase: number, elapsed: number) => void,
 *   playEmote: (name: string) => boolean, setMood: (name: string | null) => void, setRiding: (on: boolean) => void,
 *   hasClip: (name: string) => boolean, walks: () => boolean, active: () => boolean, top: THREE.Object3D,
 * }} `playEmote` trả về false nếu file không có động tác đó; `walks`: file có động tác đi; `setRiding`: đang đứng trên ván
 *   trượt / mây (quay người thì chân vẫn đứng yên)
 */
export function createCustomModelSlot(parent, { onStep } = {}) {
  const holder = new THREE.Group();
  holder.name = 'CustomModel';
  parent.add(holder);
  const top = new THREE.Object3D();
  holder.add(top);
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(HIT_RADIUS, HIT_RADIUS, MODEL_HEIGHT, 8), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = MODEL_HEIGHT / 2;
  hit.visible = false;
  holder.add(hit);

  let model = null;
  let mixer = null;
  /** Tên xương → vùng cơ thể (BODY / ARMS / HEAD). */
  let parts = new Map();
  /** Động tác đứng yên: { duration, actions[vùng] }. */
  let idle = null;
  /** Các dáng di chuyển, chậm → nhanh: { layer, speed }. */
  let gaits = [];
  let emoteClips = {};
  /** Mỗi cảm xúc có tối đa 2 bản để hoà bản đang phát sang bản mới khi gọi lại liên tiếp. */
  let emoteLayers = {};
  /** Cảm xúc đang phát, mới nhất ở cuối; tâm trạng nằm dưới cùng. */
  let voices = [];

  const speed = createSpring();
  const stride = createSpring(); // 0 = đứng, 1 = bước dài hết cỡ
  const gear = createSpring(); // vị trí trong `gaits` (số lẻ = đang hoà hai dáng)
  let gearTarget = 0;
  const stepping = createSpring(CLOSED_PHASE); // pha bước chân, đếm vòng (1 = hai bước)
  const roll = createSpring();
  const pitch = createSpring();
  let closing = null; // pha khép chân đang bước nốt tới (null = đang đi)
  let riding = false; // đứng trên ván trượt / mây: quay người không nhấc chân
  const turnMeter = createTurnMeter(holder);
  let idleTime = 0;
  /** Phần còn lại cho đứng / đi / chạy ở từng vùng, sau khi cảm xúc đã chiếm. */
  const free = [1, 1, 1];

  function set(next) {
    if (model) holder.remove(model);
    hit.visible = Boolean(next?.scene);
    mixer?.stopAllAction();
    model = null;
    mixer = null;
    idle = null;
    gaits = [];
    emoteClips = {};
    emoteLayers = {};
    voices = [];
    [speed, stride, gear, roll, pitch].forEach((s) => resetSpring(s, 0));
    gearTarget = 0;
    resetSpring(stepping, CLOSED_PHASE);
    closing = CLOSED_PHASE;
    idleTime = 0;
    turnMeter.reset();
    free.fill(1);
    holder.position.set(0, 0, 0);
    holder.rotation.set(0, 0, 0);
    holder.scale.set(1, 1, 1);
    if (!next?.scene) return;

    model = next.scene;
    fitModel(model);
    model.traverse((o) => {
      if (o.isMesh) o.raycast = skipRaycast; // chạm trúng vùng chạm là đủ, không dò từng tam giác
    });
    holder.add(model);
    top.position.set(0, MODEL_HEIGHT * 0.85, 0);

    // Bỏ clip không khớp khung xương của model (vd file động tác của nhân vật khác).
    const clips = (next.animations ?? []).filter((clip) => bindsTo(model, clip));
    if (!clips.length) return;
    // Game tự di chuyển nhân vật → bỏ phần "bước tới" có sẵn trong động tác (tránh giật lùi khi lặp lại).
    clips.forEach(removeRootDrift);
    mixer = new THREE.AnimationMixer(model);
    parts = mapParts(model);

    const slow = clips.find((c) => SLOW_WALK_PATTERN.test(c.name)) ?? null;
    const find = (re) => clips.find((c) => c !== slow && re.test(c.name)) ?? null;
    const run = find(RUN_RE);
    const walk = find(WALK_RE) ?? run;
    const used = new Set([find(IDLE_RE), slow, walk, run].filter(Boolean));
    // Không có clip nào mang tên đứng/đi/chạy → coi clip đầu tiên là "đứng yên".
    const still = find(IDLE_RE) ?? (used.size ? null : clips[0]);
    if (still) {
      used.add(still);
      idle = createLayer(still);
      setActive(idle, true);
    }
    // Chỉ có một clip di chuyển → dùng cho mọi tốc độ (nhanh hơn thì bước dày hơn).
    const list = { slow: walk && slow, walk, run: run === walk ? null : run };
    for (const [key, clip] of Object.entries(list)) {
      if (!clip) continue;
      const layer = createLayer(clip);
      setActive(layer, true);
      gaits.push({ layer, speed: GAIT_SPEEDS[key] });
    }
    for (const [name, re] of Object.entries(EMOTE_CLIPS)) {
      const clip = clips.find((c) => re.test(c.name) && !used.has(c));
      if (clip) emoteClips[name] = clip;
    }
  }

  // ── Clip chia theo vùng cơ thể ──────────────────────────────────────────

  /** Tách một clip thành ba phần (dùng chung dữ liệu khung hình, không nhân bản). */
  function createLayer(clip) {
    const tracks = [[], [], []];
    for (const track of clip.tracks) {
      const { nodeName } = THREE.PropertyBinding.parseTrackName(track.name);
      tracks[parts.get(nodeName) ?? BODY].push(track);
    }
    const actions = tracks.map((list, part) =>
      list.length ? mixer.clipAction(new THREE.AnimationClip(`${clip.name}:${part}`, clip.duration, list)) : null,
    );
    return { duration: clip.duration, actions };
  }

  function setActive(layer, on) {
    for (const action of layer.actions) {
      if (!action) continue;
      if (on) action.reset().play();
      else action.stop();
      action.weight = 0;
    }
  }

  /** Đặt thời điểm + độ đậm của một vùng; bộ trộn chỉ đọc hai số này (game tự chạy thời gian). */
  function drive(layer, part, time, weight) {
    const action = layer.actions[part];
    if (!action) return;
    action.time = time;
    action.weight = weight;
  }

  // ── Cảm xúc & tâm trạng ─────────────────────────────────────────────────

  function createVoice(name, hold) {
    const clip = emoteClips[name];
    if (!clip) return null;
    const layers = (emoteLayers[name] ??= []);
    let layer = layers.find((l) => !voices.some((v) => v.layer === l));
    if (!layer && layers.length < 2) {
      layer = createLayer(clip);
      layers.push(layer);
    }
    if (!layer) {
      // Bấm dồn dập: lấy lại bản cũ nhất (đang mờ đi).
      const oldest = voices.find((v) => v.name === name);
      layer = oldest.layer;
      voices.splice(voices.indexOf(oldest), 1);
    }
    setActive(layer, true);
    const onTheMove = speed.value > 0.05;
    return {
      name,
      layer,
      time: 0,
      rate: 1,
      gain: 0,
      fadeSec: 0, // > 0: đang mờ đi trong bấy nhiêu giây
      hold,
      swing: 0, // > 0: đang đung đưa quanh giữa đoạn giữ dáng
      still: STILL_EMOTES.has(name),
      faceOnly: onTheMove && STILL_EMOTES.has(name),
      body: createSpring(onTheMove ? 0 : 1),
      moved: onTheMove,
    };
  }

  function playEmote(name) {
    const held = voices.find((v) => v.hold && v.name === name);
    if (held) {
      // Đang giữ đúng dáng này rồi (vd suy nghĩ lúc làm câu hỏi) → chỉ cho cảm xúc khác mờ đi, không diễn lại từ đầu.
      for (const v of voices) if (v !== held && !v.fadeSec) v.fadeSec = FADE_OUT_SEC;
      return true;
    }
    const voice = createVoice(name, false);
    if (!voice) return false;
    voices.push(voice);
    return true;
  }

  function setMood(name) {
    for (const v of voices) if (v.hold && v.name !== name) v.hold = false;
    if (!name || voices.some((v) => v.hold)) return;
    const voice = createVoice(name, true);
    if (voice) voices.unshift(voice); // dưới các cảm xúc đang phát: cảm xúc xong thì về tâm trạng
  }

  /** Chạy thời gian của một cảm xúc; giữ tâm trạng thì đung đưa êm quanh giữa clip. */
  function advance(v, delta) {
    const { duration } = v.layer;
    if (v.hold) {
      const half = ((HOLD_TO - HOLD_FROM) / 2) * duration;
      const mid = HOLD_FROM * duration + half;
      if (v.swing === 0 && v.time + delta < mid) {
        v.time += delta;
        return;
      }
      v.swing += delta;
      v.time = mid + half * Math.sin(v.swing / half);
      v.rate = Math.cos(v.swing / half);
      return;
    }
    const rate = v.swing > 0 && v.time < HOLD_TO * duration ? RELEASE_SPEED : 1;
    v.rate += (rate - v.rate) * (1 - Math.exp(-delta * RELEASE_EASE));
    v.time = THREE.MathUtils.clamp(v.time + v.rate * delta, 0, duration);
  }

  function updateVoices(delta, moving) {
    free.fill(1);
    for (let i = voices.length - 1; i >= 0; i--) {
      const v = voices[i];
      advance(v, delta);
      if (moving) v.moved = true;
      else if (v.hold) v.moved = false;
      if (moving && v.still && !v.faceOnly && !v.fadeSec) v.fadeSec = FADE_MOVE_SEC;
      if (!v.hold && !v.fadeSec && v.layer.duration - v.time <= FADE_OUT_SEC) {
        v.fadeSec = FADE_OUT_SEC;
        // Cảm xúc kết thúc ở dáng đứng → cho "đứng yên" về đúng đầu clip khi hoà lại (đang khuất nên không thấy đổi).
        if (idle && free[HEAD] > 0 && ease(v.gain) >= 1) idleTime = idle.duration - FADE_OUT_SEC;
      }
      v.gain = v.fadeSec ? v.gain - delta / v.fadeSec : Math.min(1, v.gain + delta / FADE_IN_SEC);
      if (v.gain <= 0) {
        setActive(v.layer, false);
        voices.splice(i, 1);
        continue;
      }
      springTo(v.body, v.moved ? 0 : 1, BODY_OMEGA, delta);
      const w = ease(v.gain);
      claim(v, BODY, w * clamp01(v.body.value));
      claim(v, ARMS, v.faceOnly ? 0 : w);
      claim(v, HEAD, w);
    }
  }

  /** Cảm xúc mới chiếm phần của nó trước, còn lại mới tới cảm xúc cũ hơn rồi đứng / đi / chạy. */
  function claim(v, part, share) {
    const weight = free[part] * share;
    free[part] -= weight;
    drive(v.layer, part, v.time, weight);
  }

  // ── Đứng / đi / chạy ────────────────────────────────────────────────────

  function updateGait(delta, locomotion) {
    const turn = turnMeter.rate(delta);
    springTo(speed, locomotion, SPEED_OMEGA, delta);
    if (gaits.length) updateSteps(delta, locomotion, turn);

    // Quán tính: nghiêng vào khúc cua, đổ người theo gia tốc (xoay quanh chỗ chân chạm đất).
    springTo(roll, THREE.MathUtils.clamp(-turn * speed.value * ROLL_GAIN, -ROLL_MAX, ROLL_MAX), LEAN_OMEGA, delta);
    springTo(pitch, THREE.MathUtils.clamp(speed.velocity * PITCH_GAIN, -PITCH_MAX, PITCH_MAX), LEAN_OMEGA, delta);

    if (idle) idleTime = (idleTime + delta) % idle.duration;
  }

  /** Nhịp chân, độ dài bước, dáng di chuyển theo tốc độ (đứng yên mà quay người thì bước nhỏ tại chỗ). */
  function updateSteps(delta, locomotion, turn) {
    const moving = locomotion > 0;
    const v = Math.max(0, speed.value);
    const turning = moving || riding ? 0 : clamp01((Math.abs(turn) - TURN_STEP_FROM) / (TURN_STEP_FULL - TURN_STEP_FROM));
    const fullStride = MIN_RATE * gaits[0].speed;
    springTo(stride, moving ? Math.min(1, locomotion / fullStride) : turning * TURN_STRIDE, STRIDE_OMEGA, delta);

    if (moving) {
      while (gearTarget < gaits.length - 1 && locomotion > shiftSpeed(gearTarget) + GEAR_MARGIN) gearTarget++;
      while (gearTarget > 0 && locomotion < shiftSpeed(gearTarget - 1) - GEAR_MARGIN) gearTarget--;
      // Đang đứng yên thì vào thẳng dáng cần dùng, không cần đi qua dáng chậm hơn.
      if (stride.value < 0.05) resetSpring(gear, gearTarget);
    }
    springTo(gear, gearTarget, GEAR_OMEGA, delta);

    const before = stepping.value;
    if (moving || turning > 0) {
      closing = null;
      stepping.velocity = 0;
      for (let i = 0; i < gaits.length; i++) {
        const rate = moving ? Math.max(MIN_RATE, v / gaits[i].speed) : 1;
        stepping.velocity += (gearShare(i) * rate) / gaits[i].layer.duration;
      }
      stepping.value += stepping.velocity * delta;
    } else {
      closing ??= Math.ceil((before - CLOSED_PHASE - STOP_BACK) * 2) / 2 + CLOSED_PHASE;
      springTo(stepping, closing, STOP_OMEGA, delta);
    }
    if (moving && Math.floor(stepping.value * 2) > Math.floor(before * 2)) onStep?.();
  }

  /** Tốc độ chuyển từ dáng `i` sang dáng nhanh hơn kế tiếp. */
  function shiftSpeed(i) {
    return THREE.MathUtils.lerp(gaits[i].speed, gaits[i + 1].speed, GEAR_SPLIT);
  }

  /** Dáng di chuyển `i` đang chiếm bao nhiêu phần (0–1). */
  function gearShare(i) {
    return Math.max(0, 1 - Math.abs(THREE.MathUtils.clamp(gear.value, 0, gaits.length - 1) - i));
  }

  /** Chia phần còn lại (sau cảm xúc) cho đứng và các dáng di chuyển ở từng vùng. */
  function applyGait() {
    const move = gaits.length ? clamp01(stride.value) : 0;
    const phase = stepping.value - Math.floor(stepping.value);
    for (let part = 0; part < PART_COUNT; part++) {
      if (idle) drive(idle, part, idleTime, free[part] * (1 - move));
      for (let i = 0; i < gaits.length; i++) {
        const { layer } = gaits[i];
        drive(layer, part, phase * layer.duration, free[part] * move * gearShare(i));
      }
    }
  }

  function update(delta, locomotion, stepPhase, elapsed) {
    if (!model) return;
    if (mixer) {
      updateGait(delta, locomotion);
      updateVoices(delta, locomotion > 0);
      applyGait();
      mixer.update(0);
    }
    if (gaits.length) {
      holder.rotation.x = pitch.value;
      holder.rotation.z = roll.value;
    } else {
      hop(locomotion, stepPhase, elapsed);
    }
  }

  /** Model chưa có động tác đi / chạy: tự nhún, lắc lư, nghiêng người cho có cảm giác chạy. */
  function hop(locomotion, stepPhase, elapsed) {
    const k = Math.min(1.5, locomotion);
    if (k > 0) {
      const step = Math.sin(stepPhase);
      holder.position.y = Math.abs(step) * PROC_HOP * k;
      holder.rotation.z = step * PROC_WADDLE * k;
      holder.rotation.x = PROC_LEAN * k;
      const squash = 1 - Math.abs(Math.cos(stepPhase)) * PROC_SQUASH * k;
      holder.scale.set(2 - squash, squash, 2 - squash);
    } else {
      holder.position.y *= 0.8;
      holder.rotation.z *= 0.8;
      holder.rotation.x *= 0.8;
      const breathe = 1 + Math.sin(elapsed * 2.2) * PROC_BREATHE;
      holder.scale.set(2 - breathe, breathe, 2 - breathe);
    }
  }

  return {
    set,
    update,
    playEmote,
    setMood,
    setRiding(on) {
      riding = on;
    },
    hasClip: (name) => Boolean(emoteClips[name]),
    walks: () => gaits.length > 0,
    active: () => Boolean(model),
    top,
  };
}

function skipRaycast() {}

function clamp01(x) {
  return Math.min(1, Math.max(0, x));
}

function ease(x) {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
}

// ── Kích thước ────────────────────────────────────────────────────────────

/** Co giãn về chiều cao chuẩn, đứng giữa gốc toạ độ, chân chạm đất. */
function fitModel(model) {
  const box = new THREE.Box3();
  model.updateMatrixWorld(true);
  box.setFromObject(model);
  const height = box.max.y - box.min.y;
  if (height > 0) model.scale.multiplyScalar(MODEL_HEIGHT / height);
  model.updateMatrixWorld(true);
  box.setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= box.min.y;
}

// ── Đọc khung xương & clip ────────────────────────────────────────────────

/** Tên node → vùng cơ thể, tính theo node đó và các node cha (ngón tay thuộc tay, tóc thuộc đầu). */
function mapParts(model) {
  const map = new Map();
  model.traverse((node) => {
    let part = BODY;
    for (let n = node; n && n !== model.parent; n = n.parent) {
      if (HEAD_RE.test(n.name)) {
        part = HEAD;
        break;
      }
      if (ARM_RE.test(n.name)) part = ARMS;
    }
    map.set(node.name, part);
  });
  return map;
}

/** Clip có điều khiển được ít nhất một bộ phận của model không (so tên xương / node). */
function bindsTo(model, clip) {
  return clip.tracks.some((track) => {
    const { nodeName } = THREE.PropertyBinding.parseTrackName(track.name);
    return Boolean(THREE.PropertyBinding.findNode(model, nodeName));
  });
}

/**
 * Động tác không "tại chỗ" (root motion): xương hông trôi dần về phía trước rồi nhảy về chỗ cũ
 * khi lặp → nhân vật giật lùi. Trừ đi phần trôi tuyến tính theo chiều ngang (x, z) của mọi track
 * vị trí; nhún lên xuống (y) và lắc lư qua lại (có đầu–cuối trùng nhau) được giữ nguyên.
 * Gọi nhiều lần vẫn an toàn (lần sau không còn gì để trừ).
 */
function removeRootDrift(clip) {
  for (const track of clip.tracks) {
    if (!track.name.endsWith('.position') || track.times.length < 2) continue;
    const v = track.values;
    const last = v.length - 3;
    const dx = v[last] - v[0];
    const dz = v[last + 2] - v[2];
    if (dx === 0 && dz === 0) continue;
    const t0 = track.times[0];
    const span = track.times[track.times.length - 1] - t0 || 1;
    for (let i = 0, k = 0; i < v.length; i += 3, k++) {
      const f = (track.times[k] - t0) / span;
      v[i] -= dx * f;
      v[i + 2] -= dz * f;
    }
  }
}
