import { sfx } from '../audio/sfx.js';
import { eventRange } from '../data/events.js';
import { backendMode, getActiveEvent, getMyKudos, getState, onProgressChange } from '../game/progress.js';
import { createEventDecor } from '../scene/eventDecor.js';
import { say } from '../ui/feedback.js';
import { openEventSheet } from '../ui/eventView.js';
import { addQuickAction } from '../ui/quickActions.js';

const DAY_MS = 864e5;
/** Nhạc hiệu ngắn khi chào sự kiện, theo kiểu trang trí. */
const EVENT_TUNES = { noel: sfx.jingle, tet: sfx.lionDrum };

/**
 * Đợt lịch của sự kiện tính từ "hôm nay" (YYYY-MM-DD): số ngày còn lại; `opensOn` (DD/MM) khi BGH mở sớm trước lịch.
 */
function schedule(event, today) {
  const range = eventRange(event, today);
  if (!range) return { daysLeft: 0, opensOn: null };
  return {
    daysLeft: Math.round((Date.parse(range.to) - Date.parse(today)) / DAY_MS),
    opensOn: range.from > today ? range.from.slice(5).split('-').reverse().join('/') : null,
  };
}

/**
 * Sự kiện theo mùa: trang trí đảo, nút sự kiện bên phải, lời chào của Kỳ lân.
 *
 * @param {{ world: object, island: object, mascot: object, nightFactor: () => number, openWardrobe: () => void }} deps
 * @returns {{ update: (delta: number, elapsed: number) => void }}
 */
export function setupEvents({ world, island, mascot, nightFactor, openWardrobe }) {
  const decor = createEventDecor(world.scene, island, { nightFactor, focus: mascot.object.position, camera: world.camera });
  let greetedFor = null;

  const button = addQuickAction({
    icon: '🎉',
    label: 'Sự kiện',
    order: 5,
    onClick: async () => {
      const event = getActiveEvent();
      if (!event) return;
      let cardsReceived = 0;
      if (backendMode() === 'remote') {
        cardsReceived = (await getMyKudos().catch(() => [])).filter((k) => k.card).length;
      }
      openEventSheet({
        event,
        ...schedule(event, getState().daily.day),
        cardsReceived,
        onOpenWardrobe: openWardrobe,
      });
    },
  });

  function sync() {
    const event = getActiveEvent();
    decor.setEvent(event?.id ?? null);
    button.setHidden(!event);
    button.setPulse(Boolean(event));
    if (event) button.setIcon(event.icon);
    if (event && greetedFor !== event.id) {
      greetedFor = event.id;
      setTimeout(() => {
        (EVENT_TUNES[event.decor] ?? sfx.pop)();
        mascot.emote('happy');
        say(`${event.icon} ${event.name} đang diễn ra! Bấm nút ${event.icon} bên phải để xem hoạt động nhé!`);
      }, 4000);
    }
  }
  onProgressChange(sync);
  sync();

  return { update: (delta, elapsed) => decor.update(delta, elapsed) };
}
