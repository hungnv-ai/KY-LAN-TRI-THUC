import { sfx } from '../audio/sfx.js';
import { TREASURE } from '../config.js';
import { claimTreasure, friendlyError, isTreasureFound, onProgressChange } from '../game/progress.js';
import { dayKey } from '../game/time.js';
import { createTreasureChest, treasureSpot } from '../scene/treasure.js';
import { isDialogOpen, say, showToast } from '../ui/feedback.js';
import { hideInteract, showInteract } from '../ui/interactPrompt.js';
import { isSheetOpen } from '../ui/sheet.js';

const CHECK_SEC = 0.2;
/** Nút "Đào" ưu tiên hơn nút "Cho thú ăn" khi cả hai cùng hiện. */
const DIG_PRIORITY = 1;
const SOURCE = 'treasure';

/**
 * Kho báu ẩn (E): mỗi ngày một rương giấu ở chỗ ngẫu nhiên trên đảo (mọi người cùng chỗ).
 * Bản đồ nhỏ khoanh vùng gợi ý; lại gần thì rương lấp lánh hiện ra; đứng sát → nút "⛏️ Đào kho báu".
 * Máy chủ trao thưởng (claim_treasure, một lần/ngày, cần chạy đủ TREASURE.MIN_DISTANCE m).
 *
 * @param {{ scene: import('three').Scene,
 *   island: { isFree: Function, groundHeight: (x: number, z: number) => number },
 *   mascot: { object: import('three').Object3D, emote: (n: string) => void },
 *   rewards: ReturnType<typeof import('./rewards.js').createRewards>,
 *   fx: ReturnType<typeof import('../scene/fx.js').createFx> }} deps
 * @returns {{ update: (delta: number, elapsed: number) => void,
 *   hint: () => { x: number, z: number, r: number } | null, found: () => boolean }}
 */
export function setupTreasure({ scene, island, mascot, rewards, fx }) {
  const player = mascot.object.position;
  const chest = createTreasureChest(scene);
  let day = null;
  let spot = null;
  let hinted = false;
  let digging = false;
  let timer = 0;
  let distance = Infinity;

  function hide() {
    day = dayKey();
    spot = treasureSpot(day, island);
    hinted = false;
    chest.place(spot.x, spot.z, island.groundHeight(spot.x, spot.z));
    chest.setOpened(isTreasureFound());
  }
  hide();
  onProgressChange(() => {
    if (day !== dayKey()) hide();
    else chest.setOpened(isTreasureFound());
  });

  async function dig() {
    if (digging || isTreasureFound()) return;
    digging = true;
    try {
      mascot.emote('think');
      const result = await claimTreasure();
      if (!result) return;
      chest.setOpened(true);
      sfx.gift();
      mascot.emote('cheer');
      const top = chest.position.clone().setY(chest.position.y + 0.8);
      fx.burst(top, { colors: ['#F2C230', '#FFE680', '#FF5C8A', '#FFFFFF'], count: 50, speed: 3, up: 4 });
      fx.pillar(chest.position, '#FFD86B');
      rewards.celebrate('#F2C230');
      say('Tìm thấy kho báu rồi! Mai rương sẽ được giấu ở chỗ khác nhé 💎');
      await rewards.announce(result.reward, '💎 Kho báu ẩn');
      if (result.item) showToast(`Trong rương còn có: ${result.item.name} — xem trong Tủ đồ!`, { type: 'success', icon: '🎁' });
    } catch (err) {
      showToast(friendlyError(err), { type: 'warn', icon: '🔒' });
    } finally {
      digging = false;
    }
  }

  function check() {
    distance = Math.hypot(player.x - spot.x, player.z - spot.z);
    const found = isTreasureFound();
    if (!found && !hinted && Math.hypot(player.x - spot.hint.x, player.z - spot.hint.z) < TREASURE.HINT_RADIUS) {
      hinted = true;
      say('Kho báu ở quanh đây! Tìm chỗ đất lấp lánh nhé ✨');
    }
    const canDig = !found && distance < TREASURE.DIG_DISTANCE && !isSheetOpen() && !isDialogOpen();
    if (canDig) {
      showInteract({ source: SOURCE, priority: DIG_PRIORITY, key: String(digging), icon: '⛏️', label: digging ? 'Đang đào…' : 'Đào kho báu', onClick: dig });
    } else {
      hideInteract(SOURCE);
    }
  }

  function update(delta, elapsed) {
    timer -= delta;
    if (timer <= 0) {
      timer = CHECK_SEC;
      check();
    }
    chest.update(delta, elapsed, distance);
  }

  return {
    update,
    /** Vùng gợi ý cho bản đồ nhỏ (null khi đã tìm thấy hôm nay). */
    hint: () => (isTreasureFound() ? null : { x: spot.hint.x, z: spot.hint.z, r: TREASURE.HINT_RADIUS }),
    found: isTreasureFound,
  };
}
