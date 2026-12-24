import * as THREE from 'three';
import { CLIP_PATTERNS } from '../data/characters.js';
import { EMOTES, PROPS, REST_POSE } from './emotes.js';
import {
  addFlameMane,
  addHorn,
  createBadge,
  createEmojiSprite,
  createEye,
  createFemaleParts,
  createHand,
  createMouth,
  createSpiralBrowGeometry,
  mat,
  mesh,
  placeOnEllipsoid,
} from './mascotParts.js';

/**
 * Linh vật Kỳ lân VA Schools dựng bằng Three.js, có bộ cảm xúc theo sticker mascot.
 *
 * Nét nhận diện bắt buộc (Brand Guideline): bờm lửa đỏ, SỪNG VÀNG, LÔNG MÀY VÀNG XOẮN,
 * mắt to, BÀN TAY 4 NGÓN, áo khoác đỏ có logo VA, quần soóc nâu đỏ, giày đỏ.
 * Hướng mặt: +Z. Chiều cao ~2.7 đơn vị, đứng trên y = 0.
 */

const COLORS = {
  head: 0xd8372e,
  limb: 0xec5a26,
  snout: 0xdd4033,
  gold: 0xe6b04c,
  eye: 0x141010,
  eyeRim: 0x4a2a1a,
  mouth: 0x6e1a12,
  mouthInside: 0x5a0f12,
  tongue: 0xff7b86,
  shorts: 0x5c1a17,
  stitch: 0x3a0f0c,
};

// Tỉ lệ theo ảnh mẫu (docs/mascot-reference/01-dung-chuan-chong-hong.png):
// đầu + bờm ~42% chiều cao, áo khoác dáng hộp, quần tới gối, giày to.
const HEAD_PIVOT_Y = 1.42;
const HEAD_CENTER_Y = 0.46; // so với HEAD_PIVOT_Y (trước khi nhân HEAD_SIZE)
const HEAD_RADIUS = 0.56;
const HEAD_SIZE = 0.88;
const HEAD_SCALE = new THREE.Vector3(1.12, 0.92, 0.9);
const ARM_REST_Z = REST_POSE.armL[1];
const TORSO_Y = 1.05;
/** Độ cao khớp hông (chân xoay quanh điểm này khi bước). */
const HIP_Y = 0.48;
/** Nhịp bước (rad/giây) khi đi; chạy nhanh hơn theo tốc độ. */
const STEP_RATE = 9;
/** Profile áo khoác [bán kính, y] từ gấu áo lên cổ. */
const JACKET_PROFILE = [
  [0.001, -0.34],
  [0.39, -0.34],
  [0.43, -0.3],
  [0.45, -0.1],
  [0.455, 0.1],
  [0.42, 0.27],
  [0.31, 0.37],
  [0.2, 0.4],
  [0.001, 0.41],
];
/** Áo dẹt theo chiều trước–sau. */
export const JACKET_DEPTH = 0.8;

/**
 * Bán kính áo tại độ cao y (nội suy theo JACKET_PROFILE) — phụ kiện ôm sát áo cũng dùng (outfits.js).
 *
 * @param {number} y
 * @returns {number}
 */
export function jacketRadiusAt(y) {
  for (let i = 1; i < JACKET_PROFILE.length; i++) {
    const [r1, y1] = JACKET_PROFILE[i];
    if (y <= y1) {
      const [r0, y0] = JACKET_PROFILE[i - 1];
      return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
    }
  }
  return 0;
}

/** Tốc độ chuyển tư thế (càng lớn càng nhanh). */
const POSE_SPEED = 12;
/** Không có tương tác quá lâu (giây) thì Kỳ lân "chán". */
const IDLE_BORED_SEC = 28;

/**
 * @returns {{
 *   object: THREE.Group,
 *   materials: Record<string, THREE.Material>,
 *   anchors: Record<string, THREE.Object3D>,
 *   update: (delta: number, elapsed: number) => void,
 *   emote: (name: keyof typeof EMOTES) => void,
 *   setMood: (name: keyof typeof EMOTES | null) => void,
 *   setLocomotion: (speed: number) => void,
 *   setLift: (y: number) => void,
 *   onEmote: (fn: (name: string) => void) => () => void,
 *   headWorldPosition: (target?: THREE.Vector3) => THREE.Vector3,
 *   setVariant: (variant: 'male' | 'female') => void,
 *   setCustomModel: (model: { scene: THREE.Object3D, animations?: THREE.AnimationClip[] } | null) => void,
 *   hasCustomModel: () => boolean,
 * }}
 */
export function createMascot() {
  const materials = {
    head: mat(COLORS.head, 0.55),
    limb: mat(COLORS.limb, 0.55),
    snout: mat(COLORS.snout, 0.55),
    gold: mat(COLORS.gold, 0.3, 0.5),
    eye: mat(COLORS.eye, 0.15),
    eyeRim: mat(COLORS.eyeRim, 0.4),
    sclera: mat(0xffffff, 0.3),
    highlight: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    mouth: mat(COLORS.mouth, 0.6),
    mouthInside: mat(COLORS.mouthInside, 0.7),
    tongue: mat(COLORS.tongue, 0.6),
    jacket: mat(0xa8102e, 0.75),
    jacketTrim: mat(0xe2733a, 0.7),
    shorts: mat(COLORS.shorts, 0.8),
    stitch: mat(COLORS.stitch, 0.6),
  };

  const root = new THREE.Group();
  root.name = 'Root';
  // Nhóm "bounce" để nhảy/xoay/ngã cả người mà không đổi vị trí gốc.
  const bounce = new THREE.Group();
  bounce.name = 'Bounce';
  root.add(bounce);

  // Kỳ lân dựng bằng code nằm trong "builtIn"; khi dùng model 3D tải lên thì ẩn nhóm này.
  const builtIn = new THREE.Group();
  builtIn.name = 'BuiltIn';
  bounce.add(builtIn);

  const anchors = { Root: root };
  const { torso, arms, legs, shortsParts, skirt } = buildBody(builtIn, materials, anchors);
  const { head, skull, face, femaleParts } = buildHead(builtIn, materials, anchors);
  femaleParts.forEach((o) => (o.visible = false));
  const custom = createCustomModelSlot(bounce);

  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  // ── Trạng thái animation ────────────────────────────────────────────
  const pose = {
    armL: [...REST_POSE.armL],
    armR: [...REST_POSE.armR],
    head: [...REST_POSE.head],
  };
  let current = null; // { name, def, time }
  let mood = null;
  let idleTime = 0;
  let locomotion = 0; // 0 = đứng, 1 = đi, ~1.8 = chạy
  let stepPhase = 0;
  let lift = 0; // nâng cả người lên (đứng trên ván trượt / mây)
  const props = createPropLayer(head);

  const emoteListeners = new Set();

  function play(name) {
    const def = EMOTES[name];
    if (!def) return;
    emoteListeners.forEach((fn) => fn(name));
    current = { name, def, time: 0, clip: custom.active() && custom.playEmote(name) };
    face.set(def.face);
    props.show(def.prop);
    idleTime = 0;
  }

  function activeDef() {
    if (current) return current.def;
    if (mood) return EMOTES[mood];
    return EMOTES.idle;
  }

  function endEmote() {
    current = null;
    const def = activeDef();
    face.set(def.face);
    props.show(def.prop);
  }

  function update(delta, elapsed) {
    // Thời gian cảm xúc hiện tại.
    if (current) {
      current.time += delta;
      if (current.time >= current.def.duration) endEmote();
    } else if (!mood && locomotion === 0) {
      idleTime += delta;
      if (idleTime > IDLE_BORED_SEC) play('bored');
    }

    // Nội suy tư thế tới đích.
    const def = activeDef();
    const k = 1 - Math.exp(-delta * POSE_SPEED);
    for (const part of ['armL', 'armR', 'head']) {
      const target = def.pose[part] ?? REST_POSE[part];
      pose[part][0] += (target[0] - pose[part][0]) * k;
      pose[part][1] += (target[1] - pose[part][1]) * k;
    }

    // Thở & lắc lư nhẹ.
    const breathe = Math.sin(elapsed * 2.2);
    torso.scale.set(1 + breathe * 0.012, 1 - breathe * 0.012, 1 + breathe * 0.012);
    arms.L.rotation.set(pose.armL[0], 0, pose.armL[1] + breathe * 0.03);
    arms.R.rotation.set(pose.armR[0], 0, pose.armR[1] - breathe * 0.03);
    head.rotation.set(pose.head[0] + Math.sin(elapsed * 0.9) * 0.03, 0, pose.head[1] + Math.sin(elapsed * 1.1) * 0.04);
    bounce.position.set(0, lift, 0);
    bounce.rotation.set(0, 0, 0);

    // Chuyển động riêng của cảm xúc.
    const motion = current?.clip ? null : (current?.def.motion ?? (mood ? EMOTES[mood].motion : null));
    if (motion) {
      const t = current ? current.time / current.def.duration : (elapsed % 2) / 2;
      const env = current ? Math.min(1, t / 0.15, (1 - t) / 0.15) : 1;
      MOTIONS[motion]({ t, env, elapsed, bounce, head, arms });
      if (custom.active()) CUSTOM_MOTIONS[motion]?.({ t, env, elapsed, bounce });
    }

    // Bước đi / chạy: chân bước luân phiên, tay vung ngược chiều, người nhún nhẹ.
    if (locomotion > 0) {
      stepPhase += delta * STEP_RATE * locomotion;
      const swing = Math.sin(stepPhase) * Math.min(0.75, 0.5 * locomotion);
      legs.L.rotation.x = swing;
      legs.R.rotation.x = -swing;
      if (!current) {
        arms.L.rotation.x -= swing * 0.9;
        arms.R.rotation.x += swing * 0.9;
      }
      bounce.position.y += Math.abs(Math.sin(stepPhase)) * 0.05 * locomotion;
      bounce.rotation.x += 0.06 * locomotion;
    } else {
      legs.L.rotation.x *= 0.8;
      legs.R.rotation.x *= 0.8;
    }

    face.update(delta);
    props.update(delta);
    custom.update(delta, locomotion, stepPhase, elapsed);
  }

  const tmp = new THREE.Vector3();
  return {
    object: root,
    materials,
    anchors,
    update,
    emote: play,
    /** @param {(name: string) => void} fn được gọi mỗi khi Kỳ lân thể hiện cảm xúc */
    onEmote(fn) {
      emoteListeners.add(fn);
      return () => emoteListeners.delete(fn);
    },
    /** @param {number} speed 0 = đứng, 1 = đi bộ, >1 = chạy */
    /** Nâng cả người Kỳ lân lên `y` mét (đứng trên thú cưỡi). @param {number} y */
    setLift(y) {
      lift = y;
    },
    setLocomotion(speed) {
      locomotion = speed;
      if (speed > 0) idleTime = 0;
    },
    setMood(name) {
      mood = name && EMOTES[name] ? name : null;
      idleTime = 0;
      if (!current) endEmote();
    },
    headWorldPosition: (target) => (custom.active() ? custom.top : skull).getWorldPosition(target ?? tmp),
    /** Kỳ lân Nam (mặc định) hoặc Kỳ lân Nữ (lông mi, má hồng, nơ). */
    setVariant(variant) {
      const female = variant === 'female';
      femaleParts.forEach((o) => (o.visible = female));
      skirt.visible = female;
      shortsParts.forEach((o) => (o.visible = !female));
    },
    /** Thay bằng model 3D tải lên (null = quay về Kỳ lân dựng sẵn). */
    setCustomModel(model) {
      custom.set(model);
      builtIn.visible = !custom.active();
      props.show(custom.active() ? null : activeDef().prop);
    },
    hasCustomModel: () => custom.active(),
  };
}

// ── Model 3D tải lên (.glb) ───────────────────────────────────────────────

/** Chiều cao chuẩn của nhân vật (bằng Kỳ lân dựng sẵn) để bảng tên, camera không phải đổi. */
const CUSTOM_MODEL_HEIGHT = 2.6;
const ANIM_FADE_SEC = 0.25;
/** Tốc độ (locomotion) từ mức này trở lên thì dùng động tác chạy. */
const RUN_THRESHOLD = 1.3;
/** Động tác di chuyển: tên chuẩn (file động tác tải lên) hoặc chữ thường gặp trong tên clip. */
const { idle: IDLE_RE, walk: WALK_RE, run: RUN_RE, ...EMOTE_PATTERNS } = CLIP_PATTERNS;
const LOCOMOTION_CLIPS = { idle: IDLE_RE, walk: WALK_RE, run: RUN_RE };
/** Cảm xúc → clip trong file (nếu có). Không có clip thì nhân vật nhún / xoay theo MOTIONS. */
const EMOTE_CLIPS = EMOTE_PATTERNS;
/** Cử động tự dựng cho model chưa có động tác đi/chạy: nhún, lắc lư, nghiêng người. */
const PROC_HOP = 0.13;
const PROC_WADDLE = 0.11;
const PROC_LEAN = 0.12;
const PROC_SQUASH = 0.05;
const PROC_BREATHE = 0.015;

/**
 * Chỗ gắn model .glb: tự co giãn về chiều cao chuẩn, đặt chân chạm đất, chạy animation
 * đứng / đi / chạy / cảm xúc nếu file có. Model chưa có khung xương thì tự nhún nhảy khi chạy.
 */
function createCustomModelSlot(parent) {
  const holder = new THREE.Group();
  holder.name = 'CustomModel';
  parent.add(holder);
  const top = new THREE.Object3D();
  holder.add(top);
  let model = null;
  let mixer = null;
  let actions = {};
  let emoteActions = {};
  let playing = null;
  let emoteAction = null;
  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();

  function pick(clips, re) {
    return clips.find((c) => re.test(c.name)) ?? null;
  }

  function set(next) {
    if (model) holder.remove(model);
    mixer?.stopAllAction();
    model = null;
    mixer = null;
    actions = {};
    emoteActions = {};
    playing = null;
    emoteAction = null;
    holder.position.set(0, 0, 0);
    holder.rotation.set(0, 0, 0);
    holder.scale.set(1, 1, 1);
    if (!next?.scene) return;

    model = next.scene;
    model.updateMatrixWorld(true);
    box.setFromObject(model);
    box.getSize(size);
    const scale = size.y > 0 ? CUSTOM_MODEL_HEIGHT / size.y : 1;
    model.scale.multiplyScalar(scale);
    model.updateMatrixWorld(true);
    box.setFromObject(model);
    box.getCenter(center);
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= box.min.y;
    holder.add(model);
    top.position.set(0, CUSTOM_MODEL_HEIGHT * 0.85, 0);

    // Bỏ clip không khớp khung xương của model (vd file động tác của nhân vật khác).
    const clips = (next.animations ?? []).filter((clip) => bindsTo(model, clip));
    if (!clips.length) return;
    // Game tự di chuyển nhân vật → bỏ phần "bước tới" có sẵn trong động tác (tránh giật lùi khi lặp lại).
    clips.forEach(removeRootDrift);
    mixer = new THREE.AnimationMixer(model);
    const found = Object.fromEntries(Object.entries(LOCOMOTION_CLIPS).map(([k, re]) => [k, pick(clips, re)]));
    const used = new Set(Object.values(found).filter(Boolean));
    // Không có clip nào mang tên đứng/đi/chạy → coi clip đầu tiên là "đứng yên".
    found.idle ??= used.size ? null : clips[0];
    found.walk ??= found.run;
    found.run ??= found.walk;
    for (const [key, clip] of Object.entries(found)) if (clip) actions[key] = mixer.clipAction(clip);
    for (const [name, re] of Object.entries(EMOTE_CLIPS)) {
      const clip = clips.find((c) => re.test(c.name) && !used.has(c));
      if (clip) {
        const action = mixer.clipAction(clip);
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
        emoteActions[name] = action;
      }
    }
    mixer.addEventListener('finished', (e) => {
      if (e.action !== emoteAction) return;
      emoteAction.fadeOut(ANIM_FADE_SEC);
      emoteAction = null;
      const back = playing;
      playing = null;
      if (back) play(Object.keys(actions).find((k) => actions[k] === back) ?? 'idle');
    });
    play('idle');
  }

  function play(key) {
    const action = actions[key] ?? actions.idle;
    if (!action) {
      // Không có clip đứng yên: dừng động tác đi khi đứng lại.
      if (playing && !emoteAction) playing.fadeOut(ANIM_FADE_SEC);
      playing = null;
      return;
    }
    if (action === playing) return;
    action.reset().fadeIn(ANIM_FADE_SEC).play();
    if (!emoteAction) playing?.fadeOut(ANIM_FADE_SEC);
    playing = action;
  }

  /** Chạy clip cảm xúc nếu file có; trả về true nếu đã chạy (khi đó không cần nhún/xoay thay thế). */
  function playEmote(name) {
    const action = emoteActions[name];
    if (!action) return false;
    emoteAction?.fadeOut(ANIM_FADE_SEC);
    playing?.fadeOut(ANIM_FADE_SEC);
    action.reset().fadeIn(ANIM_FADE_SEC).play();
    emoteAction = action;
    return true;
  }

  function update(delta, locomotion, stepPhase, elapsed) {
    if (!model) return;
    if (mixer) {
      if (!emoteAction) play(locomotion >= RUN_THRESHOLD ? 'run' : locomotion > 0 ? 'walk' : 'idle');
      mixer.update(delta);
    }
    // Model chưa có động tác đi/chạy: tự nhún, lắc lư, nghiêng người cho có cảm giác chạy.
    if (actions.walk) return;
    const k = Math.min(1.5, locomotion);
    const step = Math.sin(stepPhase);
    if (k > 0) {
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

  return { set, update, playEmote, top, active: () => Boolean(model) };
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

/** Clip có điều khiển được ít nhất một bộ phận của model không (so tên xương / node). */
function bindsTo(model, clip) {
  return clip.tracks.some((track) => {
    const { nodeName } = THREE.PropertyBinding.parseTrackName(track.name);
    return Boolean(THREE.PropertyBinding.findNode(model, nodeName));
  });
}

/** Cảm xúc chỉ cử động tay/đầu (Kỳ lân dựng sẵn) → model tải lên lắc cả người thay thế. */
const CUSTOM_MOTIONS = {
  wave({ env, elapsed, bounce }) {
    bounce.rotation.z += Math.sin(elapsed * 9) * 0.12 * env;
  },
  shake({ t, bounce }) {
    bounce.rotation.y = Math.sin(t * Math.PI * 5) * 0.35 * (1 - t);
  },
};

// ── Chuyển động thêm cho từng cảm xúc ─────────────────────────────────────

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

const MOTIONS = {
  wave({ env, elapsed, arms }) {
    arms.R.rotation.z += Math.sin(elapsed * 14) * 0.3 * env;
  },
  hop({ t, bounce }) {
    bounce.position.y = Math.abs(Math.sin(t * Math.PI * 3)) * 0.12;
  },
  jumpSpin({ t, bounce }) {
    bounce.position.y = Math.sin(t * Math.PI) * 0.45;
    bounce.rotation.y = easeInOut(t) * Math.PI * 2;
  },
  shake({ t, head }) {
    head.rotation.y = Math.sin(t * Math.PI * 5) * 0.22 * (1 - t);
  },
  sob({ env, elapsed, bounce, head }) {
    bounce.position.y = Math.abs(Math.sin(elapsed * 16)) * 0.025 * env;
    head.rotation.y = Math.sin(elapsed * 6) * 0.08 * env;
  },
  faint({ t, bounce }) {
    // Ngã nghiêng sang một bên (vẫn thấy mặt), nằm một lúc rồi đứng dậy.
    const fall = smoothstep(0, 0.14, t) * (1 - smoothstep(0.8, 1, t));
    bounce.rotation.z = 1.45 * fall;
    bounce.position.x = 1.0 * fall;
    bounce.position.y = 0.33 * fall;
  },
  lean({ env, bounce }) {
    bounce.rotation.z = -0.08 * env;
  },
};

// ── Dựng thân & đầu ───────────────────────────────────────────────────────

function buildBody(bounce, materials, anchors) {
  // Chân ngắn, chắc (khớp ở hông để bước đi) & điểm gắn giày.
  const legGeo = new THREE.CylinderGeometry(0.12, 0.13, 0.36, 16);
  const legs = {};
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(0.17 * side, HIP_Y, 0);
    bounce.add(hip);

    const leg = mesh(legGeo, materials.limb);
    leg.position.y = 0.3 - HIP_Y;
    hip.add(leg);

    const foot = new THREE.Group();
    foot.name = side < 0 ? 'FootR' : 'FootL';
    foot.position.set(0, -HIP_Y, 0.03);
    hip.add(foot);
    anchors[foot.name] = foot;
    legs[side < 0 ? 'R' : 'L'] = hip;
  }

  // Quần soóc dài tới gối, ống rộng (Kỳ lân Nam).
  const shortsParts = [];
  const shorts = mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.24, 28), materials.shorts);
  shorts.position.y = 0.62;
  bounce.add(shorts);
  shortsParts.push(shorts);
  for (const side of [-1, 1]) {
    const cuff = mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.2, 20), materials.shorts);
    cuff.position.set(0.18 * side, 0.48, 0);
    bounce.add(cuff);
    shortsParts.push(cuff);
  }
  // Váy xoè cùng màu (Kỳ lân Nữ) — ẩn mặc định.
  const skirt = new THREE.Group();
  skirt.visible = false;
  const skirtBody = mesh(new THREE.CylinderGeometry(0.37, 0.52, 0.32, 32, 1, true), materials.shorts);
  skirtBody.material = materials.shorts.clone();
  skirtBody.material.side = THREE.DoubleSide;
  skirtBody.position.y = 0.6;
  skirt.add(skirtBody);
  const skirtHem = mesh(new THREE.TorusGeometry(0.515, 0.022, 8, 40), materials.jacketTrim);
  skirtHem.rotation.x = Math.PI / 2;
  skirtHem.position.y = 0.44;
  skirt.add(skirtHem);
  bounce.add(skirt);

  // Thân áo khoác dáng hộp bo tròn (tiện tròn theo profile, dẹt trước–sau).
  const torso = new THREE.Group();
  torso.name = 'Torso';
  torso.position.y = TORSO_Y;
  bounce.add(torso);
  anchors.Torso = torso;

  const jacketGeo = new THREE.LatheGeometry(
    JACKET_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)),
    40,
  );
  jacketGeo.scale(1, 1, JACKET_DEPTH);
  torso.add(mesh(jacketGeo, materials.jacket));

  const hem = mesh(new THREE.TorusGeometry(0.415, 0.03, 12, 40), materials.jacketTrim);
  hem.rotation.x = Math.PI / 2;
  hem.scale.set(1, JACKET_DEPTH, 1);
  hem.position.y = -0.31;
  torso.add(hem);

  const collar = mesh(new THREE.TorusGeometry(0.2, 0.06, 12, 32), materials.jacket);
  collar.rotation.x = Math.PI / 2;
  collar.scale.set(1, 0.9, 1);
  collar.position.y = 0.38;
  torso.add(collar);

  // Khoá kéo chạy dọc mặt trước áo.
  const zipPts = [];
  for (let i = 0; i <= 12; i++) {
    const y = THREE.MathUtils.lerp(-0.32, 0.34, i / 12);
    zipPts.push(new THREE.Vector3(0, y, jacketRadiusAt(y) * JACKET_DEPTH + 0.006));
  }
  torso.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(zipPts), 24, 0.011, 6), materials.stitch));

  // Logo VA trên ngực trái (bên phải người xem).
  const badge = createBadge();
  const bx = 0.2;
  const by = 0.1;
  const bz = JACKET_DEPTH * Math.sqrt(jacketRadiusAt(by) ** 2 - bx ** 2);
  const normal = new THREE.Vector3(bx, 0, bz / JACKET_DEPTH ** 2).normalize();
  badge.position.set(bx, by, bz).addScaledVector(normal, 0.006);
  badge.lookAt(badge.position.clone().add(normal));
  torso.add(badge);

  const back = new THREE.Group();
  back.name = 'Back';
  back.position.set(0, 0.02, -jacketRadiusAt(0) * JACKET_DEPTH + 0.02);
  torso.add(back);
  anchors.Back = back;

  // Tay: vai → tay áo → bàn tay 4 ngón.
  const arms = {};
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.name = side < 0 ? 'ArmR' : 'ArmL';
    shoulder.position.set(0.4 * side, 0.22, 0);
    shoulder.rotation.z = ARM_REST_Z * side;
    torso.add(shoulder);

    const sleeve = mesh(new THREE.CapsuleGeometry(0.15, 0.22, 8, 16), materials.jacket);
    sleeve.position.y = -0.2;
    shoulder.add(sleeve);

    const cuff = mesh(new THREE.TorusGeometry(0.115, 0.032, 10, 24), materials.jacketTrim);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.4;
    shoulder.add(cuff);

    const hand = createHand(materials.limb, side);
    hand.position.y = -0.5;
    shoulder.add(hand);

    arms[side < 0 ? 'R' : 'L'] = shoulder;
  }

  return { torso, arms, legs, shortsParts, skirt };
}

function buildHead(bounce, materials, anchors) {
  const head = new THREE.Group();
  head.name = 'Head';
  head.position.y = HEAD_PIVOT_Y;
  head.scale.setScalar(HEAD_SIZE);
  bounce.add(head);
  anchors.Head = head;

  const center = new THREE.Vector3(0, HEAD_CENTER_Y, 0);
  const radii = HEAD_SCALE.clone().multiplyScalar(HEAD_RADIUS);

  const skull = mesh(new THREE.SphereGeometry(HEAD_RADIUS, 48, 36), materials.head);
  skull.scale.copy(HEAD_SCALE);
  skull.position.copy(center);
  head.add(skull);

  // Má bầu: nửa dưới mặt rộng hơn (giống ảnh mẫu).
  for (const side of [-1, 1]) {
    const cheek = mesh(new THREE.SphereGeometry(0.27, 32, 24), materials.head);
    cheek.scale.set(1, 0.85, 0.9);
    cheek.position.set(0.26 * side, center.y - 0.16, 0.1);
    head.add(cheek);
  }

  addFlameMane(head, center, radii, materials.head);
  addHorn(head, center, radii, materials.gold);

  const faceGroup = new THREE.Group();
  faceGroup.name = 'Face';
  faceGroup.position.copy(center);
  head.add(faceGroup);
  anchors.Face = faceGroup;

  // Mõm nhỏ + lỗ mũi.
  const snout = mesh(new THREE.SphereGeometry(0.13, 28, 20), materials.snout);
  snout.scale.set(0.95, 0.52, 0.3);
  snout.position.set(0, -0.175, radii.z - 0.06);
  faceGroup.add(snout);
  for (const side of [-1, 1]) {
    const nostril = mesh(new THREE.SphereGeometry(0.011, 10, 8), materials.mouth);
    nostril.position.set(0.04 * side, -0.155, radii.z - 0.012);
    faceGroup.add(nostril);
  }

  const face = createFaceController(faceGroup, radii, materials);
  const femaleParts = createFemaleParts({ head, faceGroup, eyes: face.eyes, center, radii });

  // Điểm gắn nón: đỉnh đầu (trên bờm).
  const headTop = new THREE.Group();
  headTop.name = 'HeadTop';
  headTop.position.set(0, center.y + radii.y * 0.78, -0.04);
  head.add(headTop);
  anchors.HeadTop = headTop;

  return { head, skull, face, femaleParts };
}

// ── Nét mặt ───────────────────────────────────────────────────────────────

const PUPIL_OFFSETS = {
  lookUp: [0.015, 0.03],
  half: [0.028, -0.01],
};

function createFaceController(faceGroup, radii, materials) {
  const eyes = [];
  const brows = [];
  for (const side of [-1, 1]) {
    const eye = createEye(materials, side);
    faceGroup.add(placeOnEllipsoid(eye.group, radii, 0.22 * side, -0.05, 0));
    eyes.push({ side, ...eye });

    const brow = mesh(createSpiralBrowGeometry(side), materials.gold);
    placeOnEllipsoid(brow, radii, 0.23 * side, 0.165, 0.012);
    faceGroup.add(brow);
    brows.push({ mesh: brow, baseY: brow.position.y });
  }

  const mouth = createMouth(materials);
  faceGroup.add(placeOnEllipsoid(mouth.group, radii, 0, -0.27, 0.004));

  const shades = createShades();
  shades.position.set(0, -0.045, radii.z + 0.06);
  shades.visible = false;
  faceGroup.add(shades);

  let eyesMode = 'open';
  let blinkTimer = 2 + Math.random() * 2;
  let blink = 0;

  function set({ eyes: mode = 'open', mouth: mouthMode = 'smile', browLift = 0, shades: withShades = false } = {}) {
    eyesMode = mode;
    shades.visible = withShades;
    for (const eye of eyes) {
      let variant = mode;
      if (mode === 'lookUp' || mode === 'half') variant = 'open';
      if (mode === 'wink') variant = eye.side > 0 ? 'happy' : 'open';
      for (const [name, obj] of Object.entries(eye.variants)) obj.visible = name === variant;

      eye.lid.visible = mode === 'half';
      const [ox, oy] = PUPIL_OFFSETS[mode] ?? [0, 0];
      eye.pupil.position.set(ox, oy, 0);
    }
    for (const [name, obj] of Object.entries(mouth.variants)) obj.visible = name === mouthMode;
    for (const brow of brows) brow.mesh.position.y = brow.baseY + browLift;
  }

  function update(delta) {
    blinkTimer -= delta;
    if (blinkTimer <= 0) {
      blink = 0.16;
      blinkTimer = 2.5 + Math.random() * 3;
    }
    blink = Math.max(0, blink - delta);
    const canBlink = ['open', 'lookUp', 'wide', 'wink'].includes(eyesMode);
    const scaleY = canBlink && blink > 0 ? 0.12 : 1;
    for (const eye of eyes) {
      const isOpen = eye.variants.open.visible || eye.variants.wide.visible;
      eye.group.scale.y = isOpen ? scaleY : 1;
    }
  }

  set();
  return { set, update, eyes };
}

/** Kính râm đen (sticker "ngầu"). */
function createShades() {
  const group = new THREE.Group();
  const black = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.15, metalness: 0.4 });
  for (const side of [-1, 1]) {
    const lens = mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 32), black);
    lens.rotation.x = Math.PI / 2;
    lens.scale.set(1.15, 1, 0.85);
    lens.position.x = 0.215 * side;
    group.add(lens);
  }
  const bridge = mesh(new THREE.BoxGeometry(0.14, 0.035, 0.03), black);
  bridge.position.y = 0.05;
  group.add(bridge);
  return group;
}

// ── Hiệu ứng emoji quanh đầu ──────────────────────────────────────────────

function createPropLayer(head) {
  const layers = new Map(); // tên prop → [{ sprite, spec }]
  let active = null;
  let time = 0;

  function show(name) {
    if (active) layers.get(active).forEach(({ sprite }) => (sprite.visible = false));
    active = name && PROPS[name] ? name : null;
    time = 0;
    if (!active) return;
    if (!layers.has(active)) {
      layers.set(
        active,
        PROPS[active].map((spec) => {
          const sprite = createEmojiSprite(spec.char);
          sprite.renderOrder = 10;
          head.add(sprite);
          return { sprite, spec };
        }),
      );
    }
    layers.get(active).forEach(({ sprite }) => (sprite.visible = true));
  }

  function update(delta) {
    if (!active) return;
    time += delta;
    for (const { sprite, spec } of layers.get(active)) {
      const [x, y, z] = spec.pos;
      let s = spec.scale;
      let py = y;
      let opacity = 1;
      switch (spec.anim) {
        case 'twinkle':
          s *= 0.75 + 0.25 * Math.sin(time * 8 + x);
          sprite.material.rotation = time * 0.8;
          break;
        case 'pop':
          s *= Math.min(1, time * 6) * (1 + 0.08 * Math.sin(time * 10));
          break;
        case 'bob':
          py += Math.sin(time * 4) * 0.05;
          break;
        case 'drip': {
          const cycle = (time * 0.9) % 1;
          py -= cycle * 0.35;
          opacity = 1 - cycle;
          break;
        }
        case 'rise':
          py += time * 0.22;
          opacity = Math.max(0, 1 - time / 2.6);
          break;
      }
      sprite.position.set(x, py, z);
      sprite.scale.setScalar(s);
      sprite.material.opacity = opacity;
    }
  }

  return { show, update };
}
