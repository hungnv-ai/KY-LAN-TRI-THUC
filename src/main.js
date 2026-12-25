import * as THREE from 'three';
import { initAudio, isMuted, setMuted, sfx } from './audio/sfx.js';
import { MASCOT_LINES } from './data/lines.js';
import { getRankInfo } from './data/ranks.js';
import { createExplore } from './features/explore.js';
import { setupExpressions } from './features/expressions.js';
import { setupGiftShop } from './features/giftShop.js';
import { setupPets } from './features/pets.js';
import { setupEvents } from './features/events.js';
import { setupGoldenBell } from './features/goldenBell.js';
import { setupOverview } from './features/overview.js';
import { chooseStart } from './features/destination.js';
import { setupZoneGrowth } from './features/zoneGrowth.js';
import { setupMenu } from './features/menu.js';
import { createRewards } from './features/rewards.js';
import { setupMilestones } from './features/milestones.js';
import { setupMinimap } from './features/minimap.js';
import { setupMounts } from './features/mounts.js';
import { setupQuests } from './features/quests.js';
import { setupTreasure } from './features/treasure.js';
import { setupSchool } from './features/school.js';
import { setupCharacters } from './features/characters.js';
import { setupBadgeTips } from './features/badgeTips.js';
import { startSession } from './features/session.js';
import { setupMaintenance } from './features/maintenance.js';
import { setupSocial } from './features/social.js';
import {
  getActiveStreak,
  getState,
  hasCheckedInToday,
  onProgressChange,
  refreshState,
} from './game/progress.js';
import { isGoldenHour } from './game/time.js';
import { createFx } from './scene/fx.js';
import { createQualityManager } from './scene/quality.js';
import { createLabelFader } from './scene/labelFader.js';
import { createScenery } from './scene/scenery.js';
import { createDayCycle } from './scene/dayCycle.js';
import { createSea } from './scene/sea.js';
import { setupIsland } from './scene/island.js';
import { createNature } from './scene/nature.js';
import { createWildlife } from './scene/wildlife.js';
import { setupLights } from './scene/lights.js';
import { createMascot } from './scene/mascot.js';
import { NAME_TAG_Y, nameTagPixelHeight } from './scene/nameTag.js';
import { createWardrobe } from './scene/outfits.js';
import { createWorld } from './scene/world.js';
import { say, setSpeechAnchor } from './ui/feedback.js';
import { hideLoading, renderHud, setupSoundButton, showAdminLink } from './ui/hud.js';

/**
 * Entry: lắp ráp các module và chạy vòng lặp duy nhất. Logic chi tiết nằm trong từng module.
 */

// ── 3D (vẽ ngay để màn hình đăng nhập có cảnh đảo phía sau) ─────────────
const world = createWorld(document.getElementById('canvas-container'));
const lights = setupLights(world.scene, world.renderer);
const { sun } = lights;
/** Từ mức chất lượng này trở đi (máy yếu) thì ẩn cỏ cao, nấm, vỏ sò. */
const LOW_DETAIL_LEVEL = 3;
const island = setupIsland(world.scene);
const nature = createNature(world.scene, island);
const wildlife = createWildlife(world.scene, island);
const scenery = createScenery(world.scene);
const sea = createSea(world.scene);
const dayCycle = createDayCycle(world.scene, lights);
const labelFader = createLabelFader(world.scene, world.camera);
const fx = createFx(world.scene);
const mascot = createMascot();
world.scene.add(mascot.object);
const wardrobe = createWardrobe(mascot);
const quality = createQualityManager(world.renderer, world.scene);

/** Các hệ thống chỉ chạy sau khi đã đăng nhập & nạp tiến trình. */
let explore = null;
let social = null;
let pets = null;
let events = null;
let goldenBell = null;
let overview = null;
let zoneGrowth = null;
let minimap = null;
let quests = null;
let mounts = null;
let treasure = null;
let school = null;

// ── Vòng lặp duy nhất ───────────────────────────────────────────────────
const timer = new THREE.Timer();
timer.connect(document); // tạm dừng delta khi tab bị ẩn
const tagPos = new THREE.Vector3();
/** Khoảng hở giữa bong bóng thoại và mép trên bảng tên (px). */
const SPEECH_GAP_PX = 10;

world.renderer.setAnimationLoop((timestamp) => {
  timer.update(timestamp);
  const delta = Math.min(timer.getDelta(), 0.1); // tránh "nhảy cóc" sau khi tab bị treo
  const elapsed = timer.getElapsed();

  quality.update(delta);
  explore?.update(delta, elapsed);
  school?.update(delta, elapsed);
  social?.update(delta, elapsed);
  pets?.update(delta, elapsed);
  events?.update(delta, elapsed);
  goldenBell?.update(delta, elapsed);
  mascot.update(delta, elapsed);
  fx.update(delta);
  wardrobe.update(delta, elapsed);
  island.update(delta, elapsed);
  scenery.update(delta, elapsed);
  sea.update(delta, elapsed);
  dayCycle.update(delta, elapsed);
  nature.setNight(dayCycle.nightFactor());
  nature.setDetail(quality.level() < LOW_DETAIL_LEVEL);
  nature.update(delta, elapsed);
  wildlife.update(delta, elapsed, mascot.object.position);
  quests?.update(delta);
  mounts?.update(delta, elapsed);
  treasure?.update(delta, elapsed);
  zoneGrowth?.update(delta, elapsed);
  minimap?.update(delta);
  overview?.update(delta);
  labelFader.update(delta, world.isOverview());
  world.update(delta); // gồm cả OrbitControls (bỏ qua khi đang nhìn quanh ảnh 360°)

  // Bong bóng thoại nằm ngay trên bảng tên (không đè lên nhau dù zoom gần/xa).
  mascot.object.getWorldPosition(tagPos);
  tagPos.y += NAME_TAG_Y;
  const p = world.toScreen(tagPos);
  setSpeechAnchor(p.x, p.y - nameTagPixelHeight(world.camera, window.innerHeight) - SPEECH_GAP_PX);

  // Đang sang nơi khác trong Trường VA: hai cảnh hoà vào nhau, trường tự vẽ khung hình này.
  if (!school?.render()) world.renderer.render(world.scene, world.camera);
});

// ── Âm thanh ────────────────────────────────────────────────────────────
initAudio();
setupSoundButton(isMuted(), setMuted);
// Tiếng "tách" nhẹ khi bấm các nút giao diện (câu trả lời quiz có âm thanh riêng).
document.addEventListener('click', (e) => {
  if (e.target.closest('.nav-btn, .btn, .tab, .item-card, .icon-btn, .pill-btn, .rank-card')) sfx.click();
});

// Cài game như ứng dụng + mở lại nhanh hơn (chỉ ở bản chạy thật).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

hideLoading();
boot().catch((err) => {
  console.error('[main] Khởi động thất bại:', err);
  say('Ôi, có lỗi khi khởi động. Bạn tải lại trang giúp mình nhé!');
});

async function boot() {
  const session = await startSession();
  setupMaintenance({ online: session.mode === 'remote' });
  wardrobe.equipAll(getState().equipped);
  if (['teacher', 'bgh', 'admin'].includes(getState().profile.role)) showAdminLink();

  // HUD
  const refreshHud = () => {
    const state = getState();
    renderHud({
      xp: state.xp,
      coins: state.coins,
      streak: getActiveStreak(),
      rankInfo: getRankInfo(state.xp),
      golden: isGoldenHour(),
      canCheckIn: !hasCheckedInToday(),
    });
  };
  onProgressChange(refreshHud);
  refreshHud();
  setInterval(refreshHud, 60_000); // cập nhật Giờ Vàng
  // Quay lại tab sau một lúc (có thể đã sang ngày mới) → tải lại trạng thái.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshState().catch(() => {});
  });

  const rewards = createRewards({ world, mascot, fx, onRankUp: () => social?.notifyProfileChanged() });
  const characters = setupCharacters({ mascot, onChanged: () => social?.notifyProfileChanged() });
  const milestones = setupMilestones({ rewards, onBadgeChanged: () => social?.notifyProfileChanged() });

  explore = createExplore({
    world,
    island,
    mascot,
    sun,
    fx,
    onRankUp: (reward) => rewards.announceRankUp(reward.rankUp),
    onMilestones: (reached) => milestones.celebrate(reached),
  });
  quests = setupQuests({ mascot, wildlife, rewards, fx });
  mounts = setupMounts({ mascot, fx, explore });
  treasure = setupTreasure({ scene: world.scene, island, mascot, rewards, fx });
  // social, pets dựng ngay sau (cần school) → lấy bảng tên, bạn bè, thú cưng lúc dùng.
  school = setupSchool({
    scene: world.scene, world, island, mascot, explore, rewards, fx, dayCycle, quality, sun: lights.sun,
    nameTags: () => social?.nameTagSprites() ?? [],
    getPeers: () => social?.peers ?? null,
    getPet: () => pets?.follower ?? null,
  });

  social = setupSocial({
    world,
    island,
    mascot,
    supabase: session.supabase,
    userId: session.userId,
    isMoving: () => explore.isMoving(),
    getMount: () => mounts.current(),
    onGoTo: (x, z) => {
      // Bạn đang ở Trường VA → tới đúng điểm ảnh 360° của bạn; bạn ở trên đảo → chạy tới cạnh bạn.
      if (!school.goTo(x, z)) explore.teleportNear(x, z);
    },
    applyCharacter: (target, id) => characters.apply(target, id),
    peerVisible: (pos) => school.peerVisible(pos),
  });

  setupBadgeTips({ world, getSprites: () => social.nameTagSprites() });
  setupExpressions({ world, mascot, social });
  setupGiftShop({ mascot, fx });
  pets = setupPets({ world, island, mascot, fx, onPetChanged: () => social.notifyProfileChanged() });

  const menu = setupMenu({
    world,
    mascot,
    wardrobe,
    fx,
    rewards,
    onOutfitChanged: () => social.notifyProfileChanged(),
    onCheckedIn: (result) => pets.handleEgg(result.egg),
    characters,
    questProgress: (id) => quests.progress(id),
    treasureFound: () => treasure.found(),
  });
  events = setupEvents({ world, island, mascot, nightFactor: () => dayCycle.nightFactor(), openWardrobe: () => menu.wardrobe() });
  goldenBell = setupGoldenBell({ world, island, mascot, fx, rewards });
  overview = setupOverview({ world, isMoving: () => explore.isMoving(), inSchool: () => school.inSchool(), openSchoolMap: () => school.openMap() });
  zoneGrowth = setupZoneGrowth({ world, island });
  minimap = setupMinimap({
    island,
    mascot,
    getPeers: () => social.peerPositions(),
    getTargets: () => quests.targets(),
    getTreasure: () => treasure.hint(),
    getSchool: (peers) => school.minimap(peers),
  });
  // Chọn nơi đi: Trường VA (vào thẳng, chuông vào học + lời chào riêng) hay Đảo (camera lượn chào quanh đảo).
  const start = await chooseStart({ world, school });

  // Chạm vào Kỳ lân của mình: cảm xúc ngẫu nhiên + câu nói về 5 giá trị.
  const TAP_EMOTES = ['wave', 'happy', 'cool', 'think', 'cheer'];
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  world.onTap(mascot.object, () => {
    mascot.emote(pick(TAP_EMOTES));
    say(pick(MASCOT_LINES));
  });

  // Lời chào trên đảo (vào trường thì đã có chuông vào học + lời chào riêng).
  if (start !== 'island') return;
  setTimeout(() => {
    mascot.emote('wave');
    const name = getState().profile.displayName;
    say(
      hasCheckedInToday()
        ? `Chào mừng trở lại${name ? `, ${name}` : ''}! Làm một lượt Tri Thức nhé?`
        : `Xin chào${name ? ` ${name}` : ''}! Bấm "Hôm nay" để điểm danh nhận quà nhé! 🎁`,
    );
  }, 700);
}
