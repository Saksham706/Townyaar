import { Clock } from 'lucide-react';
import { Store, StoreDaySchedule, WeekDay } from '../types';

export const WEEK_DAYS: WeekDay[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function createDefaultWeeklySchedule(
  openTime = '09:00',
  closeTime = '21:00'
): StoreDaySchedule[] {
  return WEEK_DAYS.map((day) => ({
    day,
    isOpen: true,
    openTime,
    closeTime,
  }));
}

export function formatTime12h(hhmm?: string): string {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '09:00';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatBranchTimingSummary(store: Pick<Store, 'openingTime' | 'closingTime' | 'weeklySchedule'>): string {
  const open = formatTime12h(store.openingTime || '09:00');
  const close = formatTime12h(store.closingTime || '21:00');
  const openDays = (store.weeklySchedule || []).filter((d) => d.isOpen).map((d) => d.day);
  let daysLabel = 'All 7 Days';
  if (openDays.length > 0 && openDays.length < 7) {
    daysLabel = openDays.join(', ');
  } else if (store.weeklySchedule && openDays.length === 0) {
    daysLabel = 'Closed all week';
  }
  return `${open} – ${close} • ${daysLabel}`;
}

interface BranchScheduleFieldsProps {
  openingTime: string;
  closingTime: string;
  weeklySchedule: StoreDaySchedule[];
  onChange: (next: {
    openingTime: string;
    closingTime: string;
    weeklySchedule: StoreDaySchedule[];
  }) => void;
}

export function BranchScheduleFields({
  openingTime,
  closingTime,
  weeklySchedule,
  onChange,
}: BranchScheduleFieldsProps) {
  const applyDefaultToOpenDays = (open = openingTime, close = closingTime) => {
    onChange({
      openingTime: open,
      closingTime: close,
      weeklySchedule: weeklySchedule.map((item) =>
        item.isOpen ? { ...item, openTime: open, closeTime: close } : item
      ),
    });
  };

  const applyPreset = (openDays: WeekDay[]) => {
    onChange({
      openingTime,
      closingTime,
      weeklySchedule: weeklySchedule.map((item) => ({
        ...item,
        isOpen: openDays.includes(item.day),
        openTime: item.openTime || openingTime,
        closeTime: item.closeTime || closingTime,
      })),
    });
  };

  const updateDay = (day: WeekDay, patch: Partial<StoreDaySchedule>) => {
    onChange({
      openingTime,
      closingTime,
      weeklySchedule: weeklySchedule.map((item) =>
        item.day === day ? { ...item, ...patch } : item
      ),
    });
  };

  return (
    <div className="ty-surface-soft rounded-2xl p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-navy dark:text-[#F5C451]">
          <Clock className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451]" />
          <span>Branch Opening &amp; Weekly Timing</span>
        </div>
        <button
          type="button"
          onClick={() => applyDefaultToOpenDays()}
          className="text-[10px] font-bold text-[#FF5A00] dark:text-[#F5C451] hover:underline cursor-pointer"
        >
          Apply to all open days
        </button>
      </div>

      {/* Default Branch Opening & Closing Time */}
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
            Branch Opening Time
          </label>
          <input
            type="time"
            required
            placeholder="09:00"
            value={openingTime}
            onChange={(e) =>
              onChange({
                openingTime: e.target.value,
                closingTime,
                weeklySchedule,
              })
            }
            className="ty-input w-full rounded-xl px-3 py-2 text-xs font-semibold"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
            Branch Closing Time
          </label>
          <input
            type="time"
            required
            placeholder="21:00"
            value={closingTime}
            onChange={(e) =>
              onChange({
                openingTime,
                closingTime: e.target.value,
                weeklySchedule,
              })
            }
            className="ty-input w-full rounded-xl px-3 py-2 text-xs font-semibold"
          />
        </div>
      </div>

      {/* Quick Weekly Presets */}
      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        <span className="text-[10px] font-bold uppercase text-slate-400 dark:text-zinc-500 mr-1">
          Week Preset:
        </span>
        {[
          { label: 'All 7 Days', days: WEEK_DAYS },
          { label: 'Mon – Sat', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as WeekDay[] },
          { label: 'Mon – Fri', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as WeekDay[] },
        ].map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => applyPreset(preset.days)}
            className="rounded-lg border border-orange-200/80 dark:border-[#D4AF37]/30 bg-white/90 dark:bg-[#141418] px-2.5 py-1 text-[10px] font-bold text-navy dark:text-[#F5C451] hover:bg-orange-50 dark:hover:bg-[#19191F] transition cursor-pointer"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Day-by-Day Weekly Timing */}
      <div className="space-y-1.5">
        {weeklySchedule.map((row) => (
          <div
            key={row.day}
            className="flex items-center justify-between gap-2 rounded-xl bg-white/85 dark:bg-[#121216] border border-orange-100 dark:border-[#D4AF37]/20 px-2.5 py-1.5 text-xs"
          >
            <button
              type="button"
              onClick={() => updateDay(row.day, { isOpen: !row.isOpen })}
              className={`w-18 shrink-0 flex items-center justify-between rounded-lg px-2 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                row.isOpen
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-slate-200 text-slate-600 dark:bg-zinc-800 dark:text-zinc-400'
              }`}
            >
              <span>{row.day}</span>
              <span className="text-[9px] uppercase">{row.isOpen ? 'Open' : 'Off'}</span>
            </button>

            {row.isOpen ? (
              <div className="flex items-center gap-1.5 flex-1 justify-end">
                <input
                  type="time"
                  placeholder="09:00"
                  value={row.openTime}
                  onChange={(e) => updateDay(row.day, { openTime: e.target.value })}
                  className="ty-input rounded-lg px-2 py-1 text-[11px] font-semibold w-26"
                />
                <span className="text-[10px] text-slate-400 dark:text-zinc-500">to</span>
                <input
                  type="time"
                  placeholder="21:00"
                  value={row.closeTime}
                  onChange={(e) => updateDay(row.day, { closeTime: e.target.value })}
                  className="ty-input rounded-lg px-2 py-1 text-[11px] font-semibold w-26"
                />
              </div>
            ) : (
              <span className="text-[11px] font-semibold text-slate-400 dark:text-zinc-500 pr-2">
                Closed on {row.day}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
