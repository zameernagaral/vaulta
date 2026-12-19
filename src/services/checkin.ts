import type { Cache } from './cache';
import { localDate } from './model';

export const DEFAULT_CHECKIN_TIME = '22:00';
export const CHECKIN_NOTIFICATION_TITLE = '10-second check-in';
export const CHECKIN_NOTIFICATION_BODY = "Log today's cash/UPI?";
export const CHECKIN_PRESETS = ['20:00', '21:00', '22:00', '22:30', '23:00'] as const;

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseCheckinTime(value: string | null | undefined): { hour: number; minute: number } | null {
  if (!value) return null;
  const match = TIME_PATTERN.exec(value.trim());
  if (!match) return null;
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

export function formatCheckinTime(value: string | null | undefined): string {
  const parsed = parseCheckinTime(value);
  if (!parsed) return 'Off';
  const period = parsed.hour >= 12 ? 'PM' : 'AM';
  const hour12 = parsed.hour % 12 === 0 ? 12 : parsed.hour % 12;
  return `${hour12}:${String(parsed.minute).padStart(2, '0')} ${period}`;
}

export function shiftCheckinTime(value: string | null | undefined, deltaMinutes: number): string {
  const parsed = parseCheckinTime(value) ?? { hour: 22, minute: 0 };
  const total = (((parsed.hour * 60 + parsed.minute + deltaMinutes) % 1440) + 1440) % 1440;
  const hour = Math.floor(total / 60);
  const minute = total % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export type CheckinSummary = {
  enabled: boolean;
  time: string | null;
  formattedTime: string;
  nextFireLabel: string;
  todayCount: number;
  todayExpensePaise: number;
  todayIncomePaise: number;
  loggedToday: boolean;
  streak: number;
};

export function summarizeCheckin(cache: Cache, now = new Date()): CheckinSummary {
  const profile = cache.list('profile')[0]?.data;
  const today = localDate(now);
  let todayCount = 0;
  let todayExpensePaise = 0;
  let todayIncomePaise = 0;

  const todayPeriod = today.slice(0, 7);
  const rows =
    cache.period === todayPeriod
      ? cache.list('transactions')
      : (cache.transactionsFor(todayPeriod) ?? []);
  for (const row of rows) {
    if (row.data.deletedAt) continue;
    if (localDate(new Date(row.data.occurredAt)) !== today) continue;
    todayCount += 1;
    if (row.data.type === 'expense') todayExpensePaise += row.data.amountPaise;
    if (row.data.type === 'income') todayIncomePaise += row.data.amountPaise;
  }

  const parsed = parseCheckinTime(profile?.dailyReminderTime);
  const time = parsed && profile?.dailyReminderTime ? profile.dailyReminderTime.trim() : null;
  const enabled = time !== null && parsed !== null;
  const formattedTime = formatCheckinTime(time);

  let nextFireLabel = 'Not scheduled';
  if (enabled && parsed) {
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const targetMinutes = parsed.hour * 60 + parsed.minute;
    nextFireLabel =
      currentMinutes < targetMinutes ? `Tonight at ${formattedTime}` : `Tomorrow at ${formattedTime}`;
  }

  const streak =
    profile?.lastLogDate && Date.parse(today) - Date.parse(profile.lastLogDate) <= 86400000
      ? profile.streakCount
      : 0;

  return {
    enabled,
    time,
    formattedTime,
    nextFireLabel,
    todayCount,
    todayExpensePaise,
    todayIncomePaise,
    loggedToday: todayCount > 0,
    streak,
  };
}
