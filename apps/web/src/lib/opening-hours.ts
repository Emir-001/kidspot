import type { OpeningHours } from './types';

export const VENUE_TIME_ZONE = 'Europe/Istanbul';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** Day of week (0 = Sunday) and minutes since midnight in the venue's time zone. */
export function localClock(date: Date, timeZone = VENUE_TIME_ZONE): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return {
    day: WEEKDAYS.indexOf(get('weekday')),
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
  };
}

/**
 * Whether a venue is open at `date`. Handles slots that close after midnight
 * (e.g. 18:00–02:00). Returns `null` when no hours are known.
 */
export function isOpenAt(hours: OpeningHours[], date: Date, timeZone = VENUE_TIME_ZONE): boolean | null {
  if (hours.length === 0) return null;
  const { day, minutes } = localClock(date, timeZone);
  const previousDay = (day + 6) % 7;
  return hours.some((slot) => {
    const opens = toMinutes(slot.opensAt);
    const closes = toMinutes(slot.closesAt);
    const overnight = closes <= opens;
    if (slot.dayOfWeek === day) {
      return overnight ? minutes >= opens : minutes >= opens && minutes < closes;
    }
    if (overnight && slot.dayOfWeek === previousDay) {
      return minutes < closes;
    }
    return false;
  });
}

/** Hours grouped by weekday, Monday first (Turkish convention). */
export function hoursByDay(hours: OpeningHours[]): { dayOfWeek: number; slots: OpeningHours[] }[] {
  const order = [1, 2, 3, 4, 5, 6, 0];
  return order.map((dayOfWeek) => ({
    dayOfWeek,
    slots: hours
      .filter((h) => h.dayOfWeek === dayOfWeek)
      .sort((a, b) => toMinutes(a.opensAt) - toMinutes(b.opensAt)),
  }));
}
