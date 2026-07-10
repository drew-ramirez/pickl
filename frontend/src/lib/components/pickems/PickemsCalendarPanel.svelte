<script lang="ts">
  // value: current local datetime string (yyyy-mm-ddThh:mm)
  // min: optional local datetime string we should not go below
  // onChange: called with new local datetime string
  // onClose: called when user hits close
  const { value, min, onChange, onClose } = $props<{
    value: string;
    min?: string;
    onChange?: (next: string) => void;
    onClose?: () => void;
  }>();

  let calendarYear = $state(0);
  let calendarMonth = $state(0); // 0-11
  let selectedDay = $state(1);
  let selectedHour = $state(12);
  let selectedMinute = $state(0);
  let selectedMeridiem = $state<'AM' | 'PM'>('AM');

  function parseLocal(local: string): Date | null {
    if (!local) return null;
    const [datePart, timePart] = local.split('T');
    if (!datePart) return null;
    const [y, m, d] = datePart.split('-').map((v) => Number(v));
    const [hh = '0', mm = '0'] = (timePart ?? '').split(':');
    const date = new Date();
    date.setFullYear(y, m - 1, d);
    date.setHours(Number(hh), Number(mm), 0, 0);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function toLocal(date: Date): string {
    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    const day = `${date.getDate()}`.padStart(2, '0');
    const hours = `${date.getHours()}`.padStart(2, '0');
    const minutes = `${date.getMinutes()}`.padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }

  function syncFromDate(date: Date) {
    calendarYear = date.getFullYear();
    calendarMonth = date.getMonth();
    selectedDay = date.getDate();

    const h24 = date.getHours();
    selectedMeridiem = h24 >= 12 ? 'PM' : 'AM';
    selectedHour = h24 % 12 || 12;
    selectedMinute = date.getMinutes();
  }

  function buildDateFromParts(): Date {
    const date = new Date();
    const hour24 =
      selectedMeridiem === 'PM' ? (selectedHour % 12) + 12 : selectedHour % 12;
    date.setFullYear(calendarYear, calendarMonth, selectedDay || 1);
    date.setHours(hour24, selectedMinute, 0, 0);
    return date;
  }

  function ensureMin(date: Date): Date {
    if (!min) return date;
    const minDate = parseLocal(min);
    if (!minDate) return date;
    if (date.getTime() < minDate.getTime()) {
      return minDate;
    }
    return date;
  }

  function emitChange() {
    let date = buildDateFromParts();
    date = ensureMin(date);
    onChange?.(toLocal(date));
  }

  // create calendar cells for month view
  function makeCalendarCells(year: number, month: number) {
    const firstOfMonth = new Date(year, month, 1);
    const startWeekday = firstOfMonth.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrev = new Date(year, month, 0).getDate();

    const cells: Array<{ day: number; inMonth: boolean }> = [];
    for (let i = 0; i < 42; i += 1) {
      const dayNum = i - startWeekday + 1;
      if (dayNum < 1) {
        cells.push({ day: daysInPrev + dayNum, inMonth: false });
      } else if (dayNum > daysInMonth) {
        cells.push({ day: dayNum - daysInMonth, inMonth: false });
      } else {
        cells.push({ day: dayNum, inMonth: true });
      }
    }
    return cells;
  }

  const calendarCells = $derived(
    makeCalendarCells(calendarYear, calendarMonth),
  );

  function prevMonth() {
    const m = calendarMonth - 1;
    if (m < 0) {
      calendarMonth = 11;
      calendarYear -= 1;
    } else {
      calendarMonth = m;
    }
  }

  function nextMonth() {
    const m = calendarMonth + 1;
    if (m > 11) {
      calendarMonth = 0;
      calendarYear += 1;
    } else {
      calendarMonth = m;
    }
  }

  function selectDay(day: number, inMonth: boolean) {
    if (!inMonth) return;
    selectedDay = day;
    emitChange();
  }

  function selectHour(hour: number) {
    selectedHour = hour;
    emitChange();
  }

  function selectMinute(minute: number) {
    selectedMinute = minute;
    emitChange();
  }

  function selectMeridiem(label: 'AM' | 'PM') {
    selectedMeridiem = label;
    emitChange();
  }

  function handleToday() {
    const now = new Date();
    const clamped = ensureMin(now);
    syncFromDate(clamped);
    onChange?.(toLocal(clamped));
  }

  // whenever parent changes value, sync panel
  $effect(() => {
    const parsed = parseLocal(value);
    if (parsed) {
      syncFromDate(parsed);
    } else {
      const now = new Date();
      const clamped = ensureMin(now);
      syncFromDate(clamped);
    }
  });
</script>

<div
  class="absolute top-[calc(100%+0.6rem)] left-0 z-[2100] flex rounded-xl border border-slate-700/80 bg-slate-900/95 text-slate-100 shadow-xl"
>
  <!-- calendar side -->
  <div class="w-72 p-4">
    <div class="mb-3 flex items-center justify-between gap-2">
      <div class="text-sm font-semibold">
        {new Date(calendarYear, calendarMonth, 1).toLocaleString(undefined, {
          month: 'long',
          year: 'numeric',
        })}
      </div>
      <div class="flex gap-1">
        <button
          type="button"
          class="inline-flex rounded-md bg-slate-800/50 p-1 hover:bg-slate-700"
          onclick={prevMonth}
          aria-label="previous month"
        >
          <svg
            viewBox="0 0 20 20"
            class="h-4 w-4"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fill-rule="evenodd"
              d="M12.78 4.22a.75.75 0 0 1 0 1.06L8.06 10l4.72 4.72a.75.75 0 1 1-1.06 1.06l-5.25-5.25a.75.75 0 0 1 0-1.06l5.25-5.25a.75.75 0 0 1 1.06 0Z"
              clip-rule="evenodd"
            />
          </svg>
        </button>
        <button
          type="button"
          class="inline-flex rounded-md bg-slate-800/50 p-1 hover:bg-slate-700"
          onclick={nextMonth}
          aria-label="next month"
        >
          <svg
            viewBox="0 0 20 20"
            class="h-4 w-4"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fill-rule="evenodd"
              d="M7.22 4.22a.75.75 0 0 1 1.06 0l5.25 5.25a.75.75 0 0 1 0 1.06l-5.25 5.25a.75.75 0 1 1-1.06-1.06L11.94 10 7.22 5.28a.75.75 0 0 1 0-1.06Z"
              clip-rule="evenodd"
            />
          </svg>
        </button>
      </div>
    </div>

    <div
      class="grid grid-cols-7 gap-1 text-center text-[0.6rem] text-slate-400 uppercase"
    >
      <span>su</span>
      <span>mo</span>
      <span>tu</span>
      <span>we</span>
      <span>th</span>
      <span>fr</span>
      <span>sa</span>
    </div>
    <div class="mt-2 grid grid-cols-7 gap-1 text-center text-sm">
      {#each calendarCells as cell}
        <button
          type="button"
          class={`h-8 rounded-md text-sm ${
            cell.inMonth
              ? 'text-slate-100 hover:bg-slate-700/50'
              : 'text-slate-500/60'
          } ${
            cell.inMonth && cell.day === selectedDay
              ? 'bg-[var(--color-accent)] text-black hover:brightness-110'
              : ''
          }`}
          onclick={() => selectDay(cell.day, cell.inMonth)}
        >
          {cell.day}
        </button>
      {/each}
    </div>

    <div class="mt-3 flex items-center justify-between text-xs text-slate-400">
      <button
        type="button"
        class="rounded-md px-2 py-1 hover:bg-slate-800/70"
        onclick={handleToday}
      >
        Set Today
      </button>
      <button
        type="button"
        class="rounded-md px-2 py-1 hover:bg-slate-800/70"
        onclick={() => onClose?.()}
      >
        Close
      </button>
    </div>
  </div>

  <!-- time side -->
  <div class="flex border-l border-slate-700/60">
    <!-- hours -->
    <div class="scrollbar-theme max-h-64 w-16 overflow-y-auto p-3">
      {#each Array.from({ length: 12 }, (_, i) => i + 1) as hour}
        <button
          type="button"
          class={`mb-1 flex h-8 w-full items-center justify-center rounded-md text-sm ${
            selectedHour === hour
              ? 'bg-[var(--color-accent)] text-black'
              : 'text-slate-100 hover:bg-slate-700/50'
          }`}
          onclick={() => selectHour(hour)}
        >
          {hour.toString().padStart(2, '0')}
        </button>
      {/each}
    </div>
    <!-- minutes -->
    <div
      class="scrollbar-theme max-h-64 w-16 overflow-y-auto border-l border-slate-700/60 p-3"
    >
      {#each Array.from({ length: 60 }, (_, i) => i) as minute}
        <button
          type="button"
          class={`mb-1 flex h-8 w-full items-center justify-center rounded-md text-sm ${
            selectedMinute === minute
              ? 'bg-[var(--color-accent)] text-black'
              : 'text-slate-100 hover:bg-slate-700/50'
          }`}
          onclick={() => selectMinute(minute)}
        >
          {minute.toString().padStart(2, '0')}
        </button>
      {/each}
    </div>
    <!-- am/pm -->
    <div
      class="scrollbar-theme max-h-64 w-16 overflow-y-auto border-l border-slate-700/60 p-3"
    >
      {#each ['AM', 'PM'] as label}
        <button
          type="button"
          class={`mb-2 flex h-8 w-full items-center justify-center rounded-md text-sm ${
            selectedMeridiem === label
              ? 'bg-[var(--color-accent)] text-black'
              : 'text-slate-100 hover:bg-slate-700/50'
          }`}
          onclick={() => selectMeridiem(label as 'AM' | 'PM')}
        >
          {label}
        </button>
      {/each}
    </div>
  </div>
</div>
