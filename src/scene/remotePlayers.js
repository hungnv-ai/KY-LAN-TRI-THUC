import * as THREE from 'three';
import { EXPLORE, MULTIPLAYER } from '../config.js';
import { createMascot } from './mascot.js';
import { createMountRig } from './mounts.js';
import { createNameTag } from './nameTag.js';
import { createWardrobe } from './outfits.js';
import { createStickerBubble } from './stickerBubble.js';
import { createPetFollower } from './pets.js';
import { createSpring, resetSpring, springTo, turnTo } from './spring.js';
import { milestoneBadge } from '../game/milestones.js';

/**
 * Bám theo vị trí / hướng nhận được bằng lò xo (càng lớn càng sát, càng nhỏ càng mượt). Vị trí chỉ tới khoảng
 * SEND_RATE_HZ lần mỗi giây nhưng tốc độ vẫn đều, không giật theo từng lần nhận.
 */
const FOLLOW_OMEGA = 10;
const TURN_OMEGA = 10;
/** Chậm hơn mức này (m/s) coi như đứng yên. */
const STILL_SPEED = 0.25;
/** Chân bước nhanh nhất bằng mức này (1 = đi bộ) — mạng khựng rồi đuổi theo thì không quay chân tít. */
const MAX_LOCOMOTION = (EXPLORE.RUN_SPEED / EXPLORE.WALK_SPEED) * 1.2;
/** Bao lâu sắp xếp lại ai được vẽ đầy đủ (giây). */
const LOD_INTERVAL = 0.5;
/** Vị trí mới cách xa hơn bấy nhiêu (dịch chuyển, sang điểm ảnh khác trong Trường VA) → đặt thẳng tới, không trượt. */
const SNAP_DIST = 25;

/**
 * Kỳ lân của người chơi khác: bảng tên (hạng, tên, bộ phận, Nhà), trang phục đúng như họ đã mua,
 * di chuyển mượt (lò xo), chân bước theo đúng tốc độ, cảm xúc. Kỳ lân ở xa chỉ hiện bảng tên để game vẫn mượt trên điện thoại.
 *
 * @param {{ scene: THREE.Scene, island: { groundHeight: (x: number, z: number) => number },
 *   onTap: (object: THREE.Object3D, handler: () => void) => () => void,
 *   onSelect: (id: string) => void, applyCharacter?: (mascot: object, id: string | null | undefined) => void,
 *   isVisible?: (position: THREE.Vector3) => boolean }} deps  `isVisible`: ẩn người ở nơi khác (Trường VA: khác điểm ảnh)
 */
export function createRemotePlayers({ scene, island, onTap, onSelect, applyCharacter, isVisible }) {
  /** @type {Map<string, object>} */
  const players = new Map();
  let lodTimer = 0;
  /** Chỗ thứ hai cũng cần vẽ đầy đủ bạn bè quanh đó (cảnh cũ đang mờ dần khi sang nơi khác trong Trường VA). */
  let extraFocus = null;

  function ensure(id) {
    let p = players.get(id);
    if (p) return p;
    const root = new THREE.Group();
    root.name = `peer:${id}`;
    root.visible = false; // hiện khi nhận vị trí đầu tiên
    scene.add(root);

    const tag = createNameTag();
    root.add(tag.sprite);

    // Vùng chạm vô hình (luôn có, kể cả khi chưa vẽ chi tiết) để mở thẻ hồ sơ.
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 2.8, 8), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 1.4;
    root.add(hit);
    const offTap = onTap(hit, () => onSelect(id));
    const sticker = createStickerBubble(root);

    p = {
      id,
      root,
      tag,
      hit,
      offTap,
      sticker,
      pet: null,
      mascot: null,
      wardrobe: null,
      profile: null,
      target: { x: 0, z: 0, ry: 0 },
      springX: createSpring(),
      springZ: createSpring(),
      turning: createSpring(),
      hasMotion: false,
      detailed: false,
      pendingEmote: null,
    };
    players.set(id, p);
    return p;
  }

  function buildDetail(p) {
    if (p.mascot) return;
    p.mascot = createMascot();
    p.wardrobe = createWardrobe(p.mascot);
    if (p.profile?.equipped) p.wardrobe.equipAll(p.profile.equipped);
    p.root.add(p.mascot.object);
    p.mount = createMountRig(p.mascot);
    p.mount.set(p.target?.m ?? null);
    applyCharacter?.(p.mascot, p.profile?.character);
    if (p.pendingEmote) p.mascot.emote(p.pendingEmote);
    syncPet(p);
  }

  /** Thú cưng chỉ vẽ cho Kỳ lân ở gần (đang vẽ chi tiết). */
  function syncPet(p) {
    const want = p.mascot ? (p.profile?.pet ?? null) : null;
    if (!want) {
      p.pet?.dispose();
      p.pet = null;
      return;
    }
    p.pet ??= createPetFollower(scene, island);
    p.pet.setPet(want);
  }

  function dropDetail(p) {
    if (!p.mascot) return;
    p.pet?.dispose();
    p.pet = null;
    p.mount?.dispose();
    p.mount = null;
    p.root.remove(p.mascot.object);
    // Model 3D tải lên dùng chung geometry/material với cache của loader → gỡ ra, không dispose.
    p.mascot.setCustomModel(null);
    disposeTree(p.mascot.object);
    p.mascot = null;
    p.wardrobe = null;
  }

  /** Cập nhật hồ sơ (tên, hạng, Nhà, trang phục). */
  function updateProfile(profile) {
    const p = ensure(profile.id);
    const changedOutfit = JSON.stringify(p.profile?.equipped) !== JSON.stringify(profile.equipped);
    const changedCharacter = (p.profile?.character ?? null) !== (profile.character ?? null);
    p.profile = profile;
    if (changedCharacter && p.mascot) applyCharacter?.(p.mascot, profile.character);
    try {
      p.tag.set({ name: profile.fullName || profile.displayName, unit: profile.unit, xp: Number(profile.xp) || 0, house: profile.house, badge: milestoneBadge(Number(profile.distance) || 0) });
    } catch (err) {
      // Dữ liệu hồ sơ lạ: vẫn hiện tên tối thiểu thay vì để trống bảng tên.
      console.warn('[remotePlayers] Không vẽ được bảng tên:', err, profile);
      p.tag.set({ name: String(profile.displayName ?? 'Kỳ lân'), xp: 0 });
    }
    if (changedOutfit && p.wardrobe && profile.equipped) p.wardrobe.equipAll(profile.equipped);
    syncPet(p);
  }

  /** Nhận vị trí mới. */
  function setMotion(id, { x, z, ry, m = null }) {
    const p = ensure(id);
    p.target = { x, z, ry, m };
    if (!p.hasMotion || Math.hypot(x - p.root.position.x, z - p.root.position.z) > SNAP_DIST) {
      // Lần đầu, hoặc dịch chuyển xa → đặt thẳng tới chỗ mới.
      p.hasMotion = true;
      resetSpring(p.springX, x);
      resetSpring(p.springZ, z);
      p.root.position.set(x, island.groundHeight(x, z), z);
      p.root.rotation.y = ry;
      p.root.visible = true;
      lodTimer = 0; // dựng hình ngay ở frame kế tiếp
    }
  }

  function playEmote(id, name) {
    const p = ensure(id);
    if (p.mascot) p.mascot.emote(name);
    else p.pendingEmote = name;
  }

  /** Hiện sticker trên đầu người chơi khác. */
  function playSticker(id, emoji) {
    const p = players.get(id);
    if (p?.hasMotion) p.sticker.show(emoji);
  }

  function remove(id) {
    const p = players.get(id);
    if (!p) return;
    p.offTap();
    p.sticker.dispose();
    dropDetail(p);
    p.tag.dispose();
    p.hit.geometry.dispose();
    p.hit.material.dispose();
    scene.remove(p.root);
    players.delete(id);
  }

  /**
   * Chọn những Kỳ lân gần điểm đang nhìn nhất để vẽ đầy đủ; còn lại chỉ hiện bảng tên.
   * Đo từ điểm camera nhìn vào (không phải từ camera) → xem toàn đảo / camera lùi xa trên điện thoại
   * vẫn thấy bạn bè. Đảo nhỏ nên bảng tên luôn hiện.
   */
  function updateLod(focus) {
    const list = [...players.values()].filter((p) => p.hasMotion);
    for (const p of list) {
      p.dist = p.root.position.distanceTo(focus);
      if (extraFocus) p.dist = Math.min(p.dist, p.root.position.distanceTo(extraFocus));
    }
    list.sort((a, b) => a.dist - b.dist);
    list.forEach((p, i) => {
      const detailed = i < MULTIPLAYER.MAX_DETAILED && p.dist < MULTIPLAYER.DETAIL_DISTANCE;
      if (detailed) buildDetail(p);
      else dropDetail(p);
    });
  }

  /**
   * @param {number} delta
   * @param {number} elapsed
   * @param {THREE.Vector3} focus  điểm camera đang nhìn vào (controls.target)
   */
  function update(delta, elapsed, focus) {
    lodTimer -= delta;
    if (lodTimer <= 0) {
      lodTimer = LOD_INTERVAL;
      updateLod(focus);
    }
    for (const p of players.values()) {
      if (!p.hasMotion) continue;
      const { springX, springZ } = p;
      springTo(springX, p.target.x, FOLLOW_OMEGA, delta);
      springTo(springZ, p.target.z, FOLLOW_OMEGA, delta);
      p.root.position.set(springX.value, island.groundHeight(springX.value, springZ.value), springZ.value);
      p.root.visible = !isVisible || isVisible(p.root.position);
      p.root.rotation.y = turnTo(p.turning, p.root.rotation.y, p.target.ry, TURN_OMEGA, delta);
      if (p.mascot) {
        const velocity = Math.hypot(springX.velocity, springZ.velocity);
        const speed = velocity > STILL_SPEED ? velocity : 0;
        p.mount.set(p.target.m);
        // Đang cưỡi ván / mây thì đứng yên trên đó (không bước chân).
        p.mascot.setLocomotion(p.target.m ? 0 : Math.min(MAX_LOCOMOTION, speed / EXPLORE.WALK_SPEED));
        p.mount.update(delta, elapsed, speed);
        p.mascot.update(delta, elapsed);
        p.wardrobe.update(delta, elapsed);
        p.pet?.update(delta, elapsed, p.root);
      }
      p.tag.update(elapsed);
      p.sticker.update(delta);
    }
  }

  /**
   * Chỉ hiện những người `sees` trả về true (vẽ cảnh cũ đang mờ dần); null = như thường (isVisible).
   * @param {((pos: THREE.Vector3) => boolean) | null} sees
   */
  function reveal(sees) {
    const shown = sees ?? isVisible;
    for (const p of players.values()) if (p.hasMotion) p.root.visible = !shown || shown(p.root.position);
  }

  /** @param {THREE.Vector3 | null} focus */
  function keepDetail(focus) {
    extraFocus = focus;
    lodTimer = 0;
  }

  return {
    updateProfile,
    setMotion,
    reveal,
    keepDetail,
    playEmote,
    playSticker,
    remove,
    update,
    get: (id) => players.get(id),
    /** Danh sách người chơi đang thấy trên đảo (cho bảng "Ai đang online"). */
    list: () =>
      [...players.values()].filter((p) => p.hasMotion).map((p) => ({ id: p.id, profile: p.profile, position: p.root.position })),
    /** Bảng tên đang hiện (để rê chuột vào huy hiệu). */
    tagSprites: () => [...players.values()].filter((p) => p.hasMotion).map((p) => p.tag.sprite),
    count: () => players.size,
  };
}

/** Giải phóng hình khối của một Kỳ lân (không đụng texture dùng chung của emoji). */
function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) {
      if (m.map && !m.map.userData?.shared) m.map.dispose();
      m.dispose();
    }
  });
}
