import * as THREE from 'three';
import { WALK_RADIUS } from './islandLayout.js';
import { EXPLORE } from '../config.js';

/** Khoảng cách (m) từ Kỳ lân tới vật phẩm để nhặt được. */
const COIN_PICK_RADIUS = 1.0;
/** Xu & hộp quà rơi trong bán kính này (tới sát bãi cát). */
const COIN_MAX_RADIUS = WALK_RADIUS - 3;
const GIFT_PICK_RADIUS = 1.3;
/** Xu lơ lửng cao chừng này trên mặt đất, nhấp nhô lên xuống ± COIN_BOB. */
const COIN_FLOAT = 0.7;
const COIN_BOB = 0.12;
/** Xu / hộp quà mới xuất hiện thì "nảy" ra trong bấy nhiêu giây (không hiện phụt ra). */
const POP_SEC = 0.35;
/** Cỡ lúc mới xuất hiện (tránh cỡ 0 — ma trận suy biến). */
const POP_START = 0.001;
/** Trong vùng riêng chưa tìm được chỗ rơi → thử lại sau bấy nhiêu giây. */
const AREA_RETRY_SEC = 2;
/** Cột sáng chỉ chỗ hộp quà (trên đảo) cao chừng này. */
const BEAM_HEIGHT = 14;

/**
 * Vùng rơi xu / hộp quà riêng thay cho khắp đảo (vd một điểm ảnh 360° trong Trường VA).
 * @typedef {{ coins: number, beam: number,
 *   point: (taken: { x: number, z: number }[]) => ({ x: number, y: number, z: number } | null) }} PickupArea
 *   `coins`: số xu trong vùng; `beam`: cột sáng hộp quà cao bằng bấy nhiêu lần trên đảo; `point`: chỗ rơi ngẫu nhiên
 *   cách các vật đang có (`taken`), null nếu không còn chỗ.
 */

/** Nảy ra: to vượt một chút rồi về đúng cỡ (t: 0 → 1). */
function popScale(t) {
  const u = t - 1;
  return Math.max(POP_START, 1 + 2.70158 * u * u * u + 1.70158 * u * u);
}

/**
 * Vật phẩm trên đảo: xu vàng xoay tròn rải khắp nơi và hộp quà bất ngờ (có cột sáng chỉ đường). Đặt vùng riêng
 * (setArea, vd điểm đang đứng trong Trường VA) thì xu & hộp quà rơi trong vùng đó, ra khỏi vùng thì về lại khắp đảo.
 * Module chỉ lo hiển thị & phát hiện va chạm; việc cộng thưởng do nơi gọi quyết định.
 *
 * @param {THREE.Scene} scene
 * @param {{ randomOpenPoint: () => THREE.Vector3 }} island
 * @param {{ onCoin: (pos: THREE.Vector3) => boolean, onGift: (pos: THREE.Vector3) => void, canSpawnGift: () => boolean }} handlers
 *   `onCoin` trả về false nếu đã hết lượt nhặt xu hôm nay (xu vẫn biến mất cho vui mắt).
 * @returns {{ update: (delta: number, elapsed: number, player: THREE.Vector3, canCollect: boolean) => void,
 *   setArea: (area: PickupArea | null) => void,
 *   giftPosition: () => THREE.Vector3 | null, coinPositions: () => THREE.Vector3[] }}
 */
export function createPickups(scene, island, handlers) {
  const coinGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.07, 24);
  coinGeo.rotateX(Math.PI / 2);
  const coinMat = new THREE.MeshStandardMaterial({
    color: 0xf5c542,
    emissive: 0xc49c57,
    emissiveIntensity: 0.35,
    roughness: 0.3,
    metalness: 0.6,
  });

  /** @type {PickupArea | null} */
  let area = null;

  // Hộp quà (1 hộp tại một thời điểm).
  const gift = createGiftBox();
  gift.visible = false;
  scene.add(gift);
  let giftTimer = EXPLORE.GIFT_INTERVAL_SEC * 0.4;
  let giftPop = 1;

  /** `active`: đang dùng (trong vùng riêng chỉ dùng vài xu đầu). */
  const coins = [];
  for (let i = 0; i < EXPLORE.COINS_ON_MAP; i++) {
    const mesh = new THREE.Mesh(coinGeo, coinMat);
    mesh.castShadow = true;
    mesh.visible = false;
    scene.add(mesh);
    coins.push({ mesh, active: true, respawnIn: 0, phase: Math.random() * 6, baseY: 0, pop: 1 });
  }
  coins.forEach(placeCoin);

  /** Vị trí các vật đang hiện (trừ `except`) — chỗ rơi mới không chồng lên. */
  function taken(except) {
    const list = [];
    for (const c of coins) if (c !== except && c.active && c.mesh.visible) list.push(c.mesh.position);
    if (except !== gift && gift.visible) list.push(gift.position);
    return list;
  }

  function placeCoin(c) {
    const p = area ? area.point(taken(c)) : island.randomOpenPoint(3, COIN_MAX_RADIUS);
    if (!p) {
      c.mesh.visible = false;
      c.respawnIn = AREA_RETRY_SEC;
      return;
    }
    c.baseY = p.y;
    c.mesh.position.set(p.x, p.y + COIN_FLOAT, p.z);
    c.pop = 0;
    c.mesh.scale.setScalar(POP_START);
    c.mesh.visible = true;
    c.respawnIn = 0;
  }

  /** Đặt hộp quà ở chỗ mới; false nếu không còn chỗ. */
  function placeGift() {
    const p = area ? area.point(taken(gift)) : island.randomOpenPoint(6, COIN_MAX_RADIUS);
    if (!p) return false;
    gift.position.set(p.x, p.y, p.z);
    giftPop = 0;
    gift.scale.setScalar(POP_START);
    return true;
  }

  /**
   * Đổi chỗ rơi: vùng riêng (vd điểm đang đứng trong Trường VA — mỗi nơi mới có xu mới) hoặc null (khắp đảo). Hộp quà
   * đang hiện thì đi theo sang chỗ mới.
   * @param {PickupArea | null} next
   */
  function setArea(next) {
    area = next ?? null;
    const count = area ? Math.min(area.coins, coins.length) : coins.length;
    for (const c of coins) c.mesh.visible = false;
    coins.forEach((c, i) => {
      c.active = i < count;
      if (c.active) placeCoin(c);
    });
    const beam = gift.userData.beam;
    beam.scale.y = area?.beam ?? 1;
    beam.position.y = (BEAM_HEIGHT / 2) * beam.scale.y;
    if (!gift.visible) return;
    gift.visible = false;
    if (placeGift()) gift.visible = true;
    else giftTimer = AREA_RETRY_SEC;
  }

  function update(delta, elapsed, player, canCollect) {
    for (const c of coins) {
      if (!c.active) continue;
      if (!c.mesh.visible) {
        c.respawnIn -= delta;
        if (c.respawnIn <= 0) placeCoin(c);
        continue;
      }
      if (c.pop < 1) {
        c.pop = Math.min(1, c.pop + delta / POP_SEC);
        c.mesh.scale.setScalar(popScale(c.pop));
      }
      c.mesh.rotation.y = elapsed * 2.5 + c.phase;
      c.mesh.position.y = c.baseY + COIN_FLOAT + Math.sin(elapsed * 3 + c.phase) * COIN_BOB;
      if (canCollect && distXZ(c.mesh.position, player) < COIN_PICK_RADIUS) {
        c.mesh.visible = false;
        c.respawnIn = EXPLORE.COIN_RESPAWN_SEC;
        handlers.onCoin(c.mesh.position);
      }
    }

    if (gift.visible) {
      if (giftPop < 1) {
        giftPop = Math.min(1, giftPop + delta / POP_SEC);
        gift.scale.setScalar(popScale(giftPop));
      }
      gift.userData.box.rotation.y = elapsed * 1.2;
      gift.userData.box.position.y = 0.45 + Math.abs(Math.sin(elapsed * 2.5)) * 0.2;
      if (canCollect && distXZ(gift.position, player) < GIFT_PICK_RADIUS) {
        gift.visible = false;
        giftTimer = EXPLORE.GIFT_INTERVAL_SEC;
        handlers.onGift(gift.position);
      }
    } else {
      giftTimer -= delta;
      if (giftTimer <= 0) {
        if (!handlers.canSpawnGift()) giftTimer = EXPLORE.GIFT_INTERVAL_SEC;
        else if (placeGift()) gift.visible = true;
        else giftTimer = AREA_RETRY_SEC;
      }
    }
  }

  return {
    update,
    setArea,
    giftPosition: () => (gift.visible ? gift.position : null),
    coinPositions: () => coins.filter((c) => c.active && c.mesh.visible).map((c) => c.mesh.position),
  };
}

function distXZ(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Hộp quà màu Tri Thức, ruy băng vàng, cột sáng vàng để dễ tìm từ xa. */
function createGiftBox() {
  const group = new THREE.Group();
  const box = new THREE.Group();
  group.add(box);
  group.userData.box = box;

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.55, 0.7),
    new THREE.MeshStandardMaterial({ color: 0x9a0036, roughness: 0.5 }),
  );
  box.add(body);
  const lid = new THREE.Mesh(
    new THREE.BoxGeometry(0.78, 0.16, 0.78),
    new THREE.MeshStandardMaterial({ color: 0xb4002f, roughness: 0.5 }),
  );
  lid.position.y = 0.33;
  box.add(lid);

  const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xf5c542, roughness: 0.3, metalness: 0.4 });
  for (const rotY of [0, Math.PI / 2]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.73, 0.8), ribbonMat);
    band.rotation.y = rotY;
    band.position.y = 0.04;
    box.add(band);
  }
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.04, 8, 16), ribbonMat);
    loop.position.set(0.1 * s, 0.5, 0);
    loop.rotation.z = 0.5 * s;
    box.add(loop);
  }
  box.traverse((o) => o.isMesh && (o.castShadow = true));

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, BEAM_HEIGHT, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffd86b,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  beam.position.y = BEAM_HEIGHT / 2;
  group.add(beam);
  group.userData.beam = beam;
  return group;
}
