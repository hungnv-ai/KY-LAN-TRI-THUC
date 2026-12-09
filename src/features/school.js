import { sfx } from '../audio/sfx.js';
import { SCHOOL } from '../config.js';
import { SCHOOL_AREAS, SCHOOL_ROOMS, SCHOOL_SPAWN, SCHOOL_VISIT_ROOMS } from '../data/school.js';
import { friendlyError, getSchoolRooms, onProgressChange, visitSchoolRoom } from '../game/progress.js';
import { createSchool } from '../scene/school.js';
import {
  FLOOR_HEIGHT,
  LEVEL_ROOMS,
  SCHOOL_CENTER,
  SCHOOL_GROUND_Y,
  SCHOOL_RADIUS,
  buildingAtLocal,
  buildingById,
  doorInside,
  stairsOnFloor,
  toLocal,
  toWorld,
} from '../scene/schoolLayout.js';
import { isDialogOpen, say, showToast } from '../ui/feedback.js';
import { hideInteract, showInteract } from '../ui/interactPrompt.js';
import { addQuickAction } from '../ui/quickActions.js';
import { createSchoolPill, openFloorPicker, openSchoolNotebook } from '../ui/schoolView.js';
import { isSheetOpen } from '../ui/sheet.js';

/** Kiểm tra phòng đang đứng mỗi bấy nhiêu giây. */
const CHECK_SEC = 0.15;
/** Đứng trong phòng bấy nhiêu giây mới tính là "đã ghé". */
const DWELL_SEC = 1.2;
/** Chờ thêm chút so với giới hạn của máy chủ giữa hai phòng mới. */
const CLAIM_GAP_MS = (SCHOOL.MIN_INTERVAL_SEC + 0.3) * 1000;
const SOURCE = 'school';
/** Kỳ lân khác cùng tầng nếu chênh độ cao ít hơn bấy nhiêu mét. */
const SAME_LEVEL_DY = 1.5;
const QUICK_ACTION_ORDER = 2;
const floorLabel = (room) => {
  if (!room.building) return '';
  const b = buildingById(room.building);
  return b ? `${b.floors[room.floor]}` : '';
};

/**
 * Kỳ lân đi học: khu Trường VA giữa biển (dựng theo sơ đồ tour VR360). Nút 🏫 đưa Kỳ lân tới cổng trường,
 * 🏝️ đưa về đảo. Đi vào từng phòng để đánh dấu Sổ tay trường (máy chủ thưởng: visit_school_room).
 * Thang máy / cầu thang → chọn tầng.
 *
 * @param {{ scene: import('three').Scene, world: ReturnType<typeof import('../scene/world.js').createWorld>,
 *   island: { addRegion: Function }, mascot: { object: import('three').Object3D, emote: (n: string) => void },
 *   explore: { teleport: (x: number, z: number) => void },
 *   rewards: ReturnType<typeof import('./rewards.js').createRewards>,
 *   fx: ReturnType<typeof import('../scene/fx.js').createFx> }} deps
 * @returns {{ update: (delta: number, elapsed: number) => void, inSchool: () => boolean,
 *   motionY: () => number | null, peerVisible: (pos: { x: number, y: number, z: number }) => boolean,
 *   minimap: (peers: { x: number, z: number }[]) => object | null, goToSchool: () => void,
 *   prepareTeleport: (x: number, z: number, y?: number) => void }}
 */
export function setupSchool({ scene, world, island, mascot, explore, rewards, fx }) {
  const player = mascot.object.position;
  const school = createSchool(scene);
  island.addRegion(school.region);

  let visited = new Set(getSchoolRooms());
  school.setVisited(visited);
  onProgressChange(() => {
    const now = getSchoolRooms();
    if (now.length === visited.size && now.every((id) => visited.has(id))) return;
    visited = new Set(now);
    school.setVisited(visited);
  });

  const goButton = addQuickAction({ icon: '🏫', label: 'Kỳ lân đi học — tới Trường VA', accent: '#C8102E', order: QUICK_ACTION_ORDER, onClick: goToSchool });
  const backButton = addQuickAction({ icon: '🏝️', label: 'Về đảo Kỳ Lân', accent: '#2E86DE', order: QUICK_ACTION_ORDER, onClick: backToIsland });
  backButton.setHidden(true);
  const pill = createSchoolPill(openNotebook);

  let inside = false;
  let timer = 0;
  let dwellId = null;
  let dwell = 0;
  let claiming = false;
  let lastClaimAt = 0;
  const failed = new Set();

  function goToSchool() {
    school.ensureBuilt();
    school.setLevel(null, 0);
    const p = toWorld(SCHOOL_SPAWN.x, SCHOOL_SPAWN.z);
    explore.teleport(p.x, p.z);
    mascot.emote('wave');
    sfx.pop();
    say(`Chào mừng tới Trường VA! Đi vào từng phòng để ghi vào Sổ tay trường nhé 📒 (${countVisited()}/${SCHOOL_VISIT_ROOMS.length})`);
  }

  function backToIsland() {
    school.setLevel(null, 0);
    explore.teleport(0, 0);
    mascot.emote('wave');
    sfx.pop();
    say('Về đảo Kỳ Lân rồi! Muốn đi học tiếp thì bấm 🏫 nhé.');
  }

  function countVisited() {
    return SCHOOL_VISIT_ROOMS.filter((r) => visited.has(r.id)).length;
  }

  function openNotebook() {
    const areas = SCHOOL_AREAS.map((area) => ({
      ...area,
      rooms: SCHOOL_ROOMS.filter((r) => r.visit && r.area === area.id).map((r) => ({
        id: r.id,
        name: r.name,
        icon: r.icon,
        where: floorLabel(r),
        visited: visited.has(r.id),
      })),
    }));
    openSchoolNotebook({ areas, visited: countVisited(), total: SCHOOL_VISIT_ROOMS.length, reward: SCHOOL, inSchool: inside, onGo: goToSchool });
  }

  // ── Thang máy / cầu thang ────────────────────────────────────────────
  function openStairs(room) {
    const b = buildingById(room.building);
    if (!b) return;
    const current = school.level().floor;
    const floors = b.floors.map((name, floor) => {
      const rooms = SCHOOL_ROOMS.filter((r) => r.visit && r.building === b.id && r.floor === floor);
      return { floor, name, total: rooms.length, visited: rooms.filter((r) => visited.has(r.id)).length, current: floor === current };
    });
    openFloorPicker({
      title: `${room.icon} ${b.name}`,
      floors,
      onPick: (floor) => {
        const target = stairsOnFloor(room, floor);
        if (!target) return;
        school.setLevel(b.id, floor);
        const local = doorInside(target);
        const p = toWorld(local.x, local.z);
        explore.teleport(p.x, p.z);
        sfx.pop();
        mascot.emote('wave');
        say(`${b.name} · ${b.floors[floor]} ${floor > 0 ? '⬆️' : '⬇️'}`);
      },
    });
  }

  // ── Ghé phòng ────────────────────────────────────────────────────────
  async function claim(room) {
    claiming = true;
    lastClaimAt = Date.now();
    try {
      const result = await visitSchoolRoom(room.id);
      visited.add(room.id);
      if (!result) return;
      sfx.gift();
      const area = result.area ? SCHOOL_AREAS.find((a) => a.id === result.area) : null;
      if (result.all || area) {
        rewards.celebrate(result.all ? '#F2C230' : area.color);
        fx.pillar(player, result.all ? '#F2C230' : area.color);
        say(result.all ? 'Bạn đã đi hết Trường VA! Kỳ lân thật chăm học 🎓🎉' : `Đã ghé hết ${area.icon} ${area.name}! 🎉`);
      } else {
        mascot.emote('happy');
      }
      await rewards.announce(result.reward, `📒 ${room.name} (${result.visited}/${result.total})`);
    } catch (err) {
      if (String(err?.message ?? err).includes('school_too_fast')) return; // thử lại sau
      failed.add(room.id);
      showToast(friendlyError(err), { type: 'warn', icon: '📒' });
    } finally {
      claiming = false;
    }
  }

  function check(dt) {
    const room = school.roomAt(player.x, player.z);
    const level = school.level();
    const b = level.building ? buildingById(level.building) : room?.building ? buildingById(room.building) : null;
    const where = b ? `${b.floors[level.floor]} · ` : '';
    pill.set(`${countVisited()}/${SCHOOL_VISIT_ROOMS.length} · ${where}${room?.name ?? 'Sân trường'}`);

    const busy = isSheetOpen() || isDialogOpen();
    if (room?.kind === 'stairs' && room.building && !busy) {
      const lift = room.id.endsWith('-core');
      showInteract({ source: SOURCE, key: room.id, icon: lift ? '🛗' : '🪜', label: lift ? 'Đi thang máy' : 'Lên / xuống cầu thang', onClick: () => openStairs(room) });
    } else {
      hideInteract(SOURCE);
    }

    if (!room?.visit || visited.has(room.id) || failed.has(room.id)) {
      dwellId = null;
      return;
    }
    if (room.id !== dwellId) {
      dwellId = room.id;
      dwell = 0;
    }
    dwell += dt;
    if (dwell >= DWELL_SEC && !claiming && Date.now() - lastClaimAt >= CLAIM_GAP_MS) claim(room);
  }

  function setInside(on) {
    inside = on;
    goButton.setHidden(on);
    backButton.setHidden(!on);
    world.setOverviewArea(on ? SCHOOL_CENTER : null, SCHOOL_RADIUS);
    if (!on) {
      pill.set(null);
      hideInteract(SOURCE);
      dwellId = null;
    }
  }

  function update(delta, elapsed) {
    school.update(delta, elapsed, player);
    const now = school.region.contains(player.x, player.z);
    if (now !== inside) setInside(now);
    if (!inside) return;
    timer -= delta;
    if (timer > 0) return;
    check(CHECK_SEC - timer);
    timer = CHECK_SEC;
  }

  /** Dữ liệu bản đồ nhỏ khi ở trong trường (toạ độ trong trường). */
  const minimapRooms = new Map(
    [...LEVEL_ROOMS].map(([key, rooms]) => [
      key,
      rooms.map((r) => ({ id: r.id, rect: r.rect, visit: r.visit, kind: r.kind, color: SCHOOL_AREAS.find((a) => a.id === r.area)?.color ?? '#999' })),
    ]),
  );

  return {
    update,
    inSchool: () => inside,
    /** Độ cao gửi cho người chơi khác (chỉ khi ở trong trường — có nhiều tầng). */
    motionY: () => (inside ? Math.round(player.y * 100) / 100 : null),
    /** Kỳ lân người khác có hiện không (ẩn người ở tầng khác). */
    peerVisible(pos) {
      if (!inside) return true;
      if (Math.abs(pos.y - player.y) < SAME_LEVEL_DY) return true;
      const level = school.level();
      if (pos.y > 1 || level.floor === 0) return false;
      // Mình ở tầng trên, bạn ở dưới đất: thấy nếu bạn không ở trong toà nhà mình đang đứng (bị sàn che).
      const p = toLocal(pos.x, pos.z);
      const [x0, z0, x1, z1] = buildingById(level.building).rect;
      return !(p.x >= x0 && p.x <= x1 && p.z >= z0 && p.z <= z1);
    },
    minimap(peers) {
      if (!inside) return null;
      const level = school.level();
      const me = toLocal(player.x, player.z);
      return {
        rooms: minimapRooms.get(level.key),
        building: level.building ? buildingById(level.building).rect : null,
        visited,
        me: { x: me.x, z: me.z, heading: mascot.object.rotation.y },
        peers: peers.map((p) => toLocal(p.x, p.z)),
      };
    },
    goToSchool,
    /**
     * Chuẩn bị dịch chuyển tới (x, y, z) — vd "Tới chỗ bạn": trong trường thì chọn đúng toà nhà & tầng theo độ cao,
     * ngoài trường thì về tầng G. Gọi TRƯỚC khi dịch chuyển.
     */
    prepareTeleport(x, z, y = 0) {
      if (!school.region.contains(x, z)) {
        school.setLevel(null, 0);
        return;
      }
      school.ensureBuilt();
      const p = toLocal(x, z);
      const b = buildingAtLocal(p.x, p.z);
      const floor = b ? Math.max(0, Math.min(b.floors.length - 1, Math.round((y - SCHOOL_GROUND_Y) / FLOOR_HEIGHT))) : 0;
      school.setLevel(b?.id ?? null, floor);
    },
  };
}
