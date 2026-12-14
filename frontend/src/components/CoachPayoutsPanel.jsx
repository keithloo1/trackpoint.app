import React, { useState, useMemo } from 'react';
import {
  Users, DollarSign, Copy, Check, PlusCircle, Calendar, Settings2,
  ChevronDown, ChevronUp, ChevronLeft, ChevronRight, Plus, X, UserPlus
} from 'lucide-react';
import { extractCoachFromSession } from '../lib/wrappedStats';

const DEFAULT_GROUP_HOURLY = 50; // RM 50 / hour
const DEFAULT_PT_HOURLY = 100; // RM 100 / hour
const DEFAULT_CLASS_THRESHOLD = 5; // After 5 students per class
const DEFAULT_EXTRA_HEAD_BONUS = 10; // +RM 10 per extra head

const formatMinutesToTime = (totalMins) => {
  const normalized = ((totalMins % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const m = normalized % 60;
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
};

// Decompose a coach's group sessions on a single day into 1-hour class slots so
// e.g. 6pm (2 pax) + 7pm (4 pax) + 6-8pm (8 pax) produces:
//   - 6:00 PM–7:00 PM: 10 pax (2 + 8)
//   - 7:00 PM–8:00 PM: 12 pax (4 + 8)
// Deduplicates by client_id within the same class slot if anyone was accidentally booked twice.
const buildPerClassSlots = (groupSessions = []) => {
  const slotMap = new Map();

  groupSessions.forEach((s) => {
    const activeAttendees = (s.attendees || []).filter((a) => a && a.status !== 'Cancelled');
    const hrs = getEffectiveSessionHours(s);
    const durationMin = Math.max(15, Math.round(hrs * 60));
    const startMin = parseTimeToMinutes(s.time);

    const addToSlot = (key, start, end, label) => {
      if (!slotMap.has(key)) {
        slotMap.set(key, {
          key,
          start,
          end,
          label,
          clientIds: new Set(),
          anonymousCount: 0
        });
      }
      const slot = slotMap.get(key);
      activeAttendees.forEach((a) => {
        if (a.client_id) slot.clientIds.add(a.client_id);
        else slot.anonymousCount += 1;
      });
    };

    if (startMin === null) {
      addToSlot(`unparsed-${s.id || s.title}`, 9999, 9999, s.title || 'Group Class');
      return;
    }

    const endMin = startMin + durationMin;
    if (durationMin > 60) {
      // Split multi-hour combined classes (e.g. 6-8pm = 120 min) into their underlying 1-hour class slots
      let cursor = startMin;
      while (cursor < endMin) {
        const nextEnd = Math.min(cursor + 60, endMin);
        const key = `${cursor}-${nextEnd}`;
        addToSlot(key, cursor, nextEnd, `${formatMinutesToTime(cursor)}–${formatMinutesToTime(nextEnd)}`);
        cursor = nextEnd;
      }
    } else {
      const key = `${startMin}-${endMin}`;
      addToSlot(key, startMin, endMin, `${formatMinutesToTime(startMin)}–${formatMinutesToTime(endMin)}`);
    }
  });

  return Array.from(slotMap.values())
    .sort((a, b) => a.start - b.start || a.end - b.end)
    .map((slot) => ({
      key: slot.key,
      start: slot.start,
      end: slot.end,
      label: slot.label,
      attendees: slot.clientIds.size + slot.anonymousCount
    }));
};

const parseDurationHours = (durationStr) => {
  if (!durationStr) return 1;
  const m = String(durationStr).match(/(\d+(?:\.\d+)?)/);
  if (!m) return 1;
  const val = parseFloat(m[1]);
  if (String(durationStr).toLowerCase().includes('hr') || String(durationStr).toLowerCase().includes('hour')) {
    return val > 0 && val <= 12 ? val : 1;
  }
  if (val >= 15 && val <= 360) return Number((val / 60).toFixed(2));
  return 1;
};

// Detect explicit time ranges in class titles like "(6-8pm)", "6pm-8pm", "6:30-8:30pm"
// so a "6-8pm" class accidentally saved with duration "60 min" still counts as 2 hours (6-7pm + 7-8pm)
const parseTitleRangeHours = (title = '') => {
  if (!title) return 0;
  const m = String(title).match(
    /(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\s*[-–to]+\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)/i
  );
  if (!m) return 0;
  let startH = parseInt(m[1], 10);
  const startM = parseInt(m[2] || '0', 10);
  const endAmPm = m[6].toUpperCase();
  const startAmPm = (m[3] || endAmPm).toUpperCase();
  let endH = parseInt(m[4], 10);
  const endM = parseInt(m[5] || '0', 10);

  if (startAmPm === 'PM' && startH < 12) startH += 12;
  if (startAmPm === 'AM' && startH === 12) startH = 0;
  if (endAmPm === 'PM' && endH < 12) endH += 12;
  if (endAmPm === 'AM' && endH === 12) endH = 0;

  let diffMins = (endH * 60 + endM) - (startH * 60 + startM);
  if (diffMins <= 0 && !m[3] && startH > endH) {
    // e.g. "11-1pm" -> start was AM, end was PM
    diffMins = (endH * 60 + endM) - ((startH - 12) * 60 + startM);
  }
  if (diffMins >= 30 && diffMins <= 360) {
    return Number((diffMins / 60).toFixed(2));
  }
  return 0;
};

const getEffectiveSessionHours = (session) => {
  const fromDuration = parseDurationHours(session?.duration);
  const fromTitle = parseTitleRangeHours(session?.title);
  return Math.max(fromDuration, fromTitle);
};

const parseTimeToMinutes = (timeStr) => {
  if (!timeStr) return null;
  const clean = String(timeStr).trim().replace('.', ':');
  const m = clean.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!m) return null;
  let hours = parseInt(m[1], 10);
  const mins = parseInt(m[2] || '0', 10);
  const ampm = m[3] ? m[3].toUpperCase() : null;
  if (ampm === 'PM' && hours < 12) hours += 12;
  if (ampm === 'AM' && hours === 12) hours = 0;
  if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return null;
  return hours * 60 + mins;
};

// Merge overlapping/adjacent time intervals so e.g. 6pm (1h) + 7pm (1h) + 6-8pm (2h) = 2h worked (not 4h)
const computeMergedIntervalHours = (intervals = []) => {
  if (!intervals || intervals.length === 0) return 0;
  const sorted = [...intervals]
    .filter((iv) => iv && iv.end > iv.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  if (sorted.length === 0) return 0;

  const merged = [{ start: sorted[0].start, end: sorted[0].end }];
  for (let i = 1; i < sorted.length; i += 1) {
    const cur = sorted[i];
    const last = merged[merged.length - 1];
    if (cur.start <= last.end) {
      last.end = Math.max(last.end, cur.end);
    } else {
      merged.push({ start: cur.start, end: cur.end });
    }
  }
  const totalMins = merged.reduce((sum, iv) => sum + (iv.end - iv.start), 0);
  return Number((totalMins / 60).toFixed(2));
};

const toIsoDate = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const getMondayOfWeek = (dateObj) => {
  const d = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
  const day = d.getDay(); // 0 = Sun, 1 = Mon...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
};

const formatShortDay = (isoStr) => {
  if (!isoStr) return '';
  const parts = isoStr.split('-');
  if (parts.length !== 3) return isoStr;
  const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  return d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' });
};

export default function CoachPayoutsPanel({
  sessions = [],
  coaches = [],
  coachRates = {},
  onUpdateCoachRates,
  onLogExpense
}) {
  const [periodMode, setPeriodMode] = useState('week'); // 'week' (default) | 'month'
  const [weekStart, setWeekStart] = useState(() => getMondayOfWeek(new Date()));
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [editingRates, setEditingRates] = useState(false);
  const [showAddCoach, setShowAddCoach] = useState(false);
  const [newCoachName, setNewCoachName] = useState('');
  const [copiedCoach, setCopiedCoach] = useState('');
  const [expandedCoach, setExpandedCoach] = useState('');

  // Compute active date range strings
  const { startIso, endIso, periodLabel } = useMemo(() => {
    if (periodMode === 'week') {
      const start = getMondayOfWeek(weekStart);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      const sIso = toIsoDate(start);
      const eIso = toIsoDate(end);
      const label = `${start.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })} – ${end.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}`;
      return { startIso: sIso, endIso: eIso, periodLabel: label };
    }
    const [yr, mo] = selectedMonth.split('-').map(Number);
    const first = new Date(yr, mo - 1, 1);
    const last = new Date(yr, mo, 0);
    return {
      startIso: toIsoDate(first),
      endIso: toIsoDate(last),
      periodLabel: first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    };
  }, [periodMode, weekStart, selectedMonth]);

  // All known coaches from settings + sessions (for quick re-add suggestions)
  const discoveredCoaches = useMemo(() => {
    const set = new Set();
    (coaches || []).forEach((c) => {
      if (c && c.trim()) set.add(c.trim());
    });
    (sessions || []).forEach((s) => {
      if (s && s.type !== 'Blocked') {
        const name = extractCoachFromSession(s);
        if (name) set.add(name.trim());
      }
    });
    Object.keys(coachRates || {}).forEach((k) => {
      if (k && !k.startsWith('__')) set.add(k.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [coaches, sessions, coachRates]);

  // Active payroll roster (respects Keith's custom add/remove list!)
  const activePayrollCoaches = useMemo(() => {
    if (Array.isArray(coachRates?.__payrollRoster)) {
      return coachRates.__payrollRoster;
    }
    return discoveredCoaches;
  }, [coachRates, discoveredCoaches]);

  const availableToAdd = useMemo(() => {
    const lowerActive = new Set(activePayrollCoaches.map((n) => n.toLowerCase()));
    return discoveredCoaches.filter((n) => !lowerActive.has(n.toLowerCase()));
  }, [discoveredCoaches, activePayrollCoaches]);

  const handleAddCoachToPayroll = (nameToAdd) => {
    const clean = (nameToAdd || '').trim();
    if (!clean) return;
    if (activePayrollCoaches.some((n) => n.toLowerCase() === clean.toLowerCase())) {
      alert(`${clean} is already in your Coach Payout list.`);
      return;
    }
    const nextRoster = [...activePayrollCoaches, clean];
    const nextRates = {
      ...coachRates,
      __payrollRoster: nextRoster,
      [clean]: coachRates[clean] || {
        groupHourly: DEFAULT_GROUP_HOURLY,
        ptHourly: DEFAULT_PT_HOURLY,
        bonusThreshold: DEFAULT_CLASS_THRESHOLD,
        perStudent: DEFAULT_EXTRA_HEAD_BONUS
      }
    };
    if (onUpdateCoachRates) onUpdateCoachRates(nextRates);
    setNewCoachName('');
    setShowAddCoach(false);
  };

  const handleRemoveCoachFromPayroll = (coachName) => {
    if (!window.confirm(`Remove ${coachName} from Coach Payouts? (You can re-add them anytime.)`)) return;
    const nextRoster = activePayrollCoaches.filter((n) => n !== coachName);
    const nextRates = {
      ...coachRates,
      __payrollRoster: nextRoster
    };
    if (onUpdateCoachRates) onUpdateCoachRates(nextRates);
  };

  // Compute weekly/monthly payout per active coach with DAILY headcount bonus (>5 students/day = +RM10/head)
  const coachStats = useMemo(() => {
    const periodSessions = (sessions || []).filter((s) => {
      if (!s || s.type === 'Blocked' || !s.date) return false;
      const dStr = String(s.date).slice(0, 10);
      return dStr >= startIso && dStr <= endIso;
    });

    const statsMap = {};
    activePayrollCoaches.forEach((rawName) => {
      const clean = (rawName || '').trim();
      if (!clean) return;
      const saved = coachRates[clean] || {};
      const groupHourly =
        saved.groupHourly !== undefined && saved.groupHourly !== ''
          ? Number(saved.groupHourly)
          : DEFAULT_GROUP_HOURLY;
      const ptHourly =
        saved.ptHourly !== undefined && saved.ptHourly !== ''
          ? Number(saved.ptHourly)
          : saved.ptRate !== undefined && saved.ptRate !== '' && Number(saved.ptRate) > 0
            ? Number(saved.ptRate)
            : DEFAULT_PT_HOURLY;
      const bonusThreshold =
        saved.bonusThreshold !== undefined && saved.bonusThreshold !== ''
          ? Number(saved.bonusThreshold)
          : DEFAULT_CLASS_THRESHOLD;
      const perStudent =
        saved.perStudent !== undefined && saved.perStudent !== ''
          ? Number(saved.perStudent)
          : DEFAULT_EXTRA_HEAD_BONUS;

      statsMap[clean.toLowerCase()] = {
        name: clean,
        groupClasses: 0,
        groupHours: 0,
        groupAttendees: 0,
        ptSessions: 0,
        ptHours: 0,
        daysMap: {},
        rate: {
          groupHourly,
          ptHourly,
          bonusThreshold,
          perStudent
        }
      };
    });

    periodSessions.forEach((s) => {
      const coachName = extractCoachFromSession(s).trim();
      const entry = statsMap[coachName.toLowerCase()];
      if (!entry) return; // Skip coaches Keith removed from payroll!

      const dateStr = String(s.date).slice(0, 10);
      if (!entry.daysMap[dateStr]) {
        entry.daysMap[dateStr] = {
          date: dateStr,
          groupClasses: 0,
          groupHours: 0,
          rawGroupHours: 0,
          groupIntervals: [],
          groupRawSessions: [],
          unparsedGroupHours: 0,
          groupAttendees: 0,
          ptSessions: 0,
          ptHours: 0,
          sessions: []
        };
      }
      const dayEntry = entry.daysMap[dateStr];
      const activeAttendees = (s.attendees || []).filter((a) => a.status !== 'Cancelled').length;
      const hrs = getEffectiveSessionHours(s);
      const isPt =
        s.type === '1-on-1' ||
        (s.title || '').toLowerCase().includes('1 on 1') ||
        (s.title || '').toLowerCase().includes('pt');

      if (isPt) {
        entry.ptSessions += 1;
        entry.ptHours = Number((entry.ptHours + hrs).toFixed(2));
        dayEntry.ptSessions += 1;
        dayEntry.ptHours = Number((dayEntry.ptHours + hrs).toFixed(2));
      } else {
        entry.groupClasses += 1;
        entry.groupAttendees += activeAttendees;
        dayEntry.groupClasses += 1;
        dayEntry.rawGroupHours = Number((dayEntry.rawGroupHours + hrs).toFixed(2));
        dayEntry.groupAttendees += activeAttendees;
        dayEntry.groupRawSessions.push(s);

        const startMin = parseTimeToMinutes(s.time);
        if (startMin !== null) {
          const durationMin = Math.max(15, Math.round(hrs * 60));
          dayEntry.groupIntervals.push({ start: startMin, end: startMin + durationMin });
        } else {
          dayEntry.unparsedGroupHours = Number((dayEntry.unparsedGroupHours + hrs).toFixed(2));
        }
      }

      dayEntry.sessions.push({
        id: s.id,
        title: s.title,
        time: s.time,
        hours: hrs,
        isPt,
        attendees: activeAttendees
      });
    });

    return Object.values(statsMap).map((c) => {
      // Calculate merged group hours (union of overlapping slots like 6pm + 7pm + 6-8pm = 2h)
      // AND per-class headcount bonus (splitting 6-8pm into 6-7pm & 7-8pm so e.g. 2+8=10 -> +50, 4+8=12 -> +70)
      const dailyBreakdown = Object.values(c.daysMap)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((day) => {
          const mergedGroupHours = Number(
            (computeMergedIntervalHours(day.groupIntervals) + (day.unparsedGroupHours || 0)).toFixed(2)
          );
          const classSlots = buildPerClassSlots(day.groupRawSessions).map((slot) => {
            const extraHeads = Math.max(0, slot.attendees - c.rate.bonusThreshold);
            const bonusPay = extraHeads * c.rate.perStudent;
            return {
              ...slot,
              extraHeads,
              bonusPay
            };
          });
          const extraHeads = classSlots.reduce((sum, slot) => sum + slot.extraHeads, 0);
          const groupPay = mergedGroupHours * c.rate.groupHourly;
          const bonusPay = extraHeads * c.rate.perStudent;
          const ptPay = day.ptHours * c.rate.ptHourly;
          return {
            ...day,
            groupHours: mergedGroupHours,
            hadOverlapMerged: day.rawGroupHours > mergedGroupHours,
            classSlots,
            actualClassCount: classSlots.length,
            extraHeads,
            groupPay,
            bonusPay,
            ptPay,
            dayTotal: groupPay + bonusPay + ptPay
          };
        });

      const totalGroupHours = Number(
        dailyBreakdown.reduce((sum, d) => sum + d.groupHours, 0).toFixed(2)
      );
      const totalGroupClassSlots = dailyBreakdown.reduce((sum, d) => sum + d.actualClassCount, 0);
      const totalExtraHeads = dailyBreakdown.reduce((sum, d) => sum + d.extraHeads, 0);
      const groupPay = totalGroupHours * c.rate.groupHourly;
      const extraHeadPay = totalExtraHeads * c.rate.perStudent;
      const ptPay = c.ptHours * c.rate.ptHourly;

      return {
        ...c,
        groupClasses: totalGroupClassSlots,
        groupHours: totalGroupHours,
        dailyBreakdown,
        extraHeads: totalExtraHeads,
        groupPay,
        extraHeadPay,
        ptPay,
        totalPayout: groupPay + extraHeadPay + ptPay
      };
    });
  }, [sessions, activePayrollCoaches, coachRates, startIso, endIso]);

  const grandTotalPayout = coachStats.reduce((sum, c) => sum + c.totalPayout, 0);

  const handleRateChange = (coachName, field, val) => {
    const num = val === '' ? 0 : Math.max(0, parseFloat(val) || 0);
    const prev = coachRates[coachName] || {};
    const updated = {
      ...coachRates,
      __payrollRoster: activePayrollCoaches,
      [coachName]: {
        groupHourly: prev.groupHourly ?? DEFAULT_GROUP_HOURLY,
        ptHourly: prev.ptHourly ?? DEFAULT_PT_HOURLY,
        bonusThreshold: prev.bonusThreshold ?? DEFAULT_CLASS_THRESHOLD,
        perStudent: prev.perStudent ?? DEFAULT_EXTRA_HEAD_BONUS,
        [field]: num
      }
    };
    if (onUpdateCoachRates) onUpdateCoachRates(updated);
  };

  const shiftWeek = (deltaDays) => {
    setWeekStart((prev) => {
      const next = new Date(prev);
      next.setDate(next.getDate() + deltaDays);
      return next;
    });
  };

  const handleCopySummary = (c) => {
    const dayLines = c.dailyBreakdown.map((d) => {
      const slotStr = (d.classSlots || [])
        .map(
          (sl) =>
            `${sl.label}: ${sl.attendees} pax${sl.extraHeads > 0 ? ` (+RM${sl.bonusPay})` : ''}`
        )
        .join(' | ');
      return `  • ${formatShortDay(d.date)}: ${d.groupHours}h Group${
        slotStr ? ` [${slotStr}]` : ''
      }${d.ptHours > 0 ? ` + ${d.ptHours}h PT` : ''} = RM ${d.dayTotal.toFixed(2)}`;
    });

    const text = [
      `🥊 BKYD Weekly Coach Payout (${periodLabel})`,
      `Coach: ${c.name}`,
      `• Base Group (${c.groupHours} hrs × RM ${c.rate.groupHourly}/hr): RM ${c.groupPay.toFixed(2)}`,
      `• Class Headcount Bonus (>${c.rate.bonusThreshold}/class × RM ${c.rate.perStudent}): +${c.extraHeads} heads (+RM ${c.extraHeadPay.toFixed(2)})`,
      `• Base PT (${c.ptHours} hrs × RM ${c.rate.ptHourly}/hr): RM ${c.ptPay.toFixed(2)}`,
      ...(dayLines.length > 0 ? ['', 'Day-by-Day:', ...dayLines] : []),
      '',
      `💰 Total Payout: RM ${c.totalPayout.toFixed(2)}`
    ].join('\n');

    navigator.clipboard.writeText(text);
    setCopiedCoach(c.name);
    setTimeout(() => setCopiedCoach(''), 2000);
  };

  const handlePushToExpenses = (c) => {
    if (c.totalPayout <= 0) {
      alert(`Total payout for ${c.name} in this period is RM 0.`);
      return;
    }
    if (!onLogExpense) return;
    onLogExpense({
      date: endIso,
      category: 'Coach Payouts',
      description: `${c.name} Weekly Payout (${periodLabel} — ${c.groupHours}h Group, +${c.extraHeads} bonus heads, ${c.ptHours}h PT)`,
      amount: Number(c.totalPayout.toFixed(2))
    });
    alert(`Logged RM ${c.totalPayout.toFixed(2)} payout for ${c.name} into Gym Expenses!`);
  };

  return (
    <div className="bg-white rounded-[2rem] p-5 md:p-7 border border-gray-150 shadow-sm space-y-5">
      {/* HEADER & PERIOD NAVIGATION */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-black text-[#0B4550] flex items-center gap-2">
            <Users size={22} className="text-[#0B4550]" />
            <span>Weekly Coach Payroll</span>
          </h3>
          <p className="text-xs text-[#898A8D] font-medium mt-0.5">
            Default rates: <span className="text-[#0B4550] font-black">RM {DEFAULT_GROUP_HOURLY}/hr Group</span> •{' '}
            <span className="text-[#0B4550] font-black">RM {DEFAULT_PT_HOURLY}/hr PT</span> •{' '}
            <span className="text-emerald-700 font-black">+RM {DEFAULT_EXTRA_HEAD_BONUS}/head after {DEFAULT_CLASS_THRESHOLD} students/class</span>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Week vs Month Toggle */}
          <div className="flex bg-[#F9F7F2] p-1 rounded-xl border border-gray-200">
            <button
              type="button"
              onClick={() => setPeriodMode('week')}
              className={`px-3 py-1 rounded-lg text-xs font-black cursor-pointer ${
                periodMode === 'week' ? 'bg-[#0B4550] text-[#E6FF2B]' : 'text-[#898A8D]'
              }`}
            >
              Weekly
            </button>
            <button
              type="button"
              onClick={() => setPeriodMode('month')}
              className={`px-3 py-1 rounded-lg text-xs font-black cursor-pointer ${
                periodMode === 'month' ? 'bg-[#0B4550] text-[#E6FF2B]' : 'text-[#898A8D]'
              }`}
            >
              Monthly
            </button>
          </div>

          {periodMode === 'week' ? (
            <div className="flex items-center gap-1 bg-[#F9F7F2] p-1 rounded-xl border border-gray-200">
              <button
                type="button"
                onClick={() => shiftWeek(-7)}
                className="p-1.5 rounded-lg hover:bg-white text-[#0B4550] cursor-pointer"
                title="Previous Week"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => setWeekStart(getMondayOfWeek(new Date()))}
                className="px-2.5 py-1 rounded-lg text-xs font-black text-[#0B4550] hover:bg-white cursor-pointer whitespace-nowrap"
                title="Jump to This Week"
              >
                {periodLabel}
              </button>
              <button
                type="button"
                onClick={() => shiftWeek(7)}
                className="p-1.5 rounded-lg hover:bg-white text-[#0B4550] cursor-pointer"
                title="Next Week"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 bg-[#F9F7F2] px-3 py-2 rounded-xl border border-gray-200">
              <Calendar size={14} className="text-[#0B4550]" />
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="bg-transparent text-xs font-black text-[#0B4550] outline-none cursor-pointer"
              />
            </div>
          )}

          {/* Add Coach Button */}
          <button
            type="button"
            onClick={() => setShowAddCoach((v) => !v)}
            className="px-3 py-2 rounded-xl bg-[#E6FF2B] text-[#0B4550] text-xs font-black flex items-center gap-1.5 hover:brightness-95 transition-all cursor-pointer shadow-xs"
          >
            <UserPlus size={14} />
            <span>Add Coach</span>
          </button>

          {/* Edit Rates Toggle */}
          <button
            type="button"
            onClick={() => setEditingRates((v) => !v)}
            className={`px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border transition-all cursor-pointer ${
              editingRates
                ? 'bg-[#0B4550] text-[#E6FF2B] border-[#0B4550]'
                : 'bg-[#F9F7F2] text-[#0B4550] border-gray-200 hover:border-[#0B4550]'
            }`}
          >
            <Settings2 size={14} />
            <span>{editingRates ? 'Done' : 'Rates'}</span>
          </button>
        </div>
      </div>

      {/* ADD COACH PANEL */}
      {showAddCoach && (
        <div className="bg-[#F9F7F2] rounded-2xl p-4 border border-gray-200 space-y-3 animate-in fade-in duration-150">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-[#0B4550]">
              Add Coach to Payroll
            </span>
            <button
              type="button"
              onClick={() => setShowAddCoach(false)}
              className="text-gray-400 hover:text-[#0B4550] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          {availableToAdd.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-[#898A8D]">From Schedule:</span>
              {availableToAdd.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => handleAddCoachToPayroll(name)}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#0B4550] text-[#0B4550] hover:text-[#E6FF2B] border border-gray-200 text-xs font-black flex items-center gap-1 transition-all cursor-pointer"
                >
                  <Plus size={12} strokeWidth={3} /> {name}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAddCoachToPayroll(newCoachName);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              placeholder="Or type coach name (e.g. Coach Harith, Coach Jeff)..."
              value={newCoachName}
              onChange={(e) => setNewCoachName(e.target.value)}
              className="flex-1 bg-white border border-gray-200 focus:border-[#0B4550] rounded-xl px-3 py-2 text-xs font-bold text-[#0B4550] outline-none"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#0B4550] text-[#E6FF2B] text-xs font-black hover:brightness-110 cursor-pointer shrink-0"
            >
              + Add
            </button>
          </form>
        </div>
      )}

      {/* SUMMARY BANNER */}
      <div className="bg-gradient-to-r from-[#0B4550] to-[#0f5b69] text-white rounded-2xl p-4 sm:p-5 flex items-center justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-[#E6FF2B]">
            Total {periodMode === 'week' ? 'Weekly' : 'Monthly'} Coach Payout ({periodLabel})
          </p>
          <p className="text-2xl sm:text-3xl font-black mt-0.5">
            RM {grandTotalPayout.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-white/70 font-semibold mt-0.5">
            {coachStats.length} active coach{coachStats.length === 1 ? '' : 'es'} on payroll
          </p>
        </div>
        <div className="w-12 h-12 rounded-2xl bg-[#E6FF2B] text-[#0B4550] flex items-center justify-center shadow-md shrink-0">
          <DollarSign size={24} />
        </div>
      </div>

      {/* PER-COACH CARDS */}
      {coachStats.length === 0 ? (
        <div className="py-10 text-center bg-[#F9F7F2] rounded-2xl border border-dashed border-gray-200">
          <p className="text-sm font-black text-[#0B4550] mb-1">No coaches selected for payroll</p>
          <p className="text-xs text-[#898A8D] font-medium mb-4">
            Click "+ Add Coach" above to pick which coaches you want to track and pay.
          </p>
          <button
            type="button"
            onClick={() => setShowAddCoach(true)}
            className="px-4 py-2 rounded-xl bg-[#0B4550] text-[#E6FF2B] text-xs font-black cursor-pointer"
          >
            + Add Coach
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {coachStats.map((c) => {
            const isExpanded = expandedCoach === c.name;
            return (
              <div
                key={c.name}
                className="bg-[#F9F7F2] rounded-2xl p-4 border border-gray-150 flex flex-col justify-between gap-3 relative"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div className="min-w-0">
                      <h4 className="font-black text-base text-[#0B4550] truncate">{c.name}</h4>
                      <p className="text-[10px] font-bold text-[#898A8D]">
                        RM {c.rate.groupHourly}/hr Grp • RM {c.rate.ptHourly}/hr PT • +RM {c.rate.perStudent}/head &gt;{c.rate.bonusThreshold}/class
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-sm font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                        RM {c.totalPayout.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveCoachFromPayroll(c.name)}
                        className="p-1 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        title={`Remove ${c.name} from payroll`}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>

                  {/* Quick Stats Tiles */}
                  <div className="grid grid-cols-3 gap-2 text-center my-3">
                    <div className="bg-white rounded-xl p-2 border border-gray-100">
                      <p className="text-base font-black text-[#0B4550]">{c.groupHours}h</p>
                      <p className="text-[9px] font-bold text-[#898A8D] uppercase">
                        Group ({c.groupClasses})
                      </p>
                    </div>
                    <div className="bg-white rounded-xl p-2 border border-gray-100">
                      <p className="text-base font-black text-emerald-600">+{c.extraHeads}</p>
                      <p className="text-[9px] font-bold text-[#898A8D] uppercase">
                        Bonus (&gt;{c.rate.bonusThreshold}/cls)
                      </p>
                    </div>
                    <div className="bg-white rounded-xl p-2 border border-gray-100">
                      <p className="text-base font-black text-[#0B4550]">{c.ptHours}h</p>
                      <p className="text-[9px] font-bold text-[#898A8D] uppercase">
                        PT ({c.ptSessions})
                      </p>
                    </div>
                  </div>

                  {/* Payout Breakdown */}
                  <div className="text-[11px] font-bold text-[#0B4550] bg-white/85 rounded-xl px-3 py-2 border border-gray-150 space-y-0.5 mb-2">
                    <div className="flex justify-between">
                      <span className="text-[#898A8D]">Base Group ({c.groupHours}h × RM{c.rate.groupHourly})</span>
                      <span>RM {c.groupPay.toFixed(0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#898A8D]">Class Bonus ({c.extraHeads} × RM{c.rate.perStudent})</span>
                      <span className="text-emerald-700">+RM {c.extraHeadPay.toFixed(0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#898A8D]">Base PT ({c.ptHours}h × RM{c.rate.ptHourly})</span>
                      <span>RM {c.ptPay.toFixed(0)}</span>
                    </div>
                  </div>

                  {/* Editable Rates */}
                  {editingRates && (
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-200 mb-2">
                      <div>
                        <label className="text-[9px] font-black text-[#898A8D] uppercase block mb-0.5">Group RM / Hour</label>
                        <input
                          type="number"
                          min="0"
                          value={c.rate.groupHourly}
                          onChange={(e) => handleRateChange(c.name, 'groupHourly', e.target.value)}
                          className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs font-bold text-[#0B4550] outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[9px] font-black text-[#898A8D] uppercase block mb-0.5">PT RM / Hour</label>
                        <input
                          type="number"
                          min="0"
                          value={c.rate.ptHourly}
                          onChange={(e) => handleRateChange(c.name, 'ptHourly', e.target.value)}
                          className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs font-bold text-[#0B4550] outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[9px] font-black text-[#898A8D] uppercase block mb-0.5">Class Cap (Heads)</label>
                        <input
                          type="number"
                          min="0"
                          value={c.rate.bonusThreshold}
                          onChange={(e) => handleRateChange(c.name, 'bonusThreshold', e.target.value)}
                          className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs font-bold text-[#0B4550] outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[9px] font-black text-[#898A8D] uppercase block mb-0.5">+RM / Extra Head</label>
                        <input
                          type="number"
                          min="0"
                          value={c.rate.perStudent}
                          onChange={(e) => handleRateChange(c.name, 'perStudent', e.target.value)}
                          className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs font-bold text-[#0B4550] outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {/* Day-by-Day Breakdown Drawer */}
                  {c.dailyBreakdown.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setExpandedCoach(isExpanded ? '' : c.name)}
                      className="w-full text-[10px] font-black text-[#0B4550]/75 hover:text-[#0B4550] flex items-center justify-center gap-1 py-1 cursor-pointer"
                    >
                      <span>{isExpanded ? 'Hide' : 'View'} Day-by-Day Breakdown ({c.dailyBreakdown.length}d)</span>
                      {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                    </button>
                  )}

                  {isExpanded && (
                    <div className="mt-1.5 max-h-44 overflow-y-auto space-y-1.5 pr-1">
                      {c.dailyBreakdown.map((day) => (
                        <div
                          key={day.date}
                          className="bg-white px-2.5 py-2 rounded-xl border border-gray-150 text-[10px]"
                        >
                          <div className="flex items-center justify-between font-black text-[#0B4550]">
                            <span>{formatShortDay(day.date)}</span>
                            <span>RM {day.dayTotal.toFixed(0)}</span>
                          </div>
                          <div className="text-[#898A8D] font-semibold mt-0.5 space-y-0.5">
                            {day.groupHours > 0 && (
                              <div>
                                Group: {day.groupHours}h{day.hadOverlapMerged ? ' (merged)' : ''} (RM{day.groupPay})
                              </div>
                            )}
                            {(day.classSlots || []).map((slot) => (
                              <div key={slot.key} className="pl-2 text-[10px] text-[#0B4550]/80 flex items-center justify-between gap-2">
                                <span>• {slot.label}: {slot.attendees} pax</span>
                                {slot.extraHeads > 0 ? (
                                  <strong className="text-emerald-700">+{slot.extraHeads} = +RM{slot.bonusPay}</strong>
                                ) : (
                                  <span className="text-gray-400">RM0</span>
                                )}
                              </div>
                            ))}
                            {day.ptHours > 0 && <div>PT: {day.ptHours}h (RM{day.ptPay})</div>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2 pt-2 border-t border-gray-200/70">
                  <button
                    type="button"
                    onClick={() => handleCopySummary(c)}
                    className="flex-1 py-1.5 px-2.5 rounded-xl bg-white hover:bg-gray-100 border border-gray-200 text-[#0B4550] text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer"
                  >
                    {copiedCoach === c.name ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                    <span>{copiedCoach === c.name ? 'Copied!' : 'Copy Slip'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePushToExpenses(c)}
                    className="flex-1 py-1.5 px-2.5 rounded-xl bg-[#0B4550] text-[#E6FF2B] text-[11px] font-black flex items-center justify-center gap-1 hover:brightness-110 cursor-pointer"
                  >
                    <PlusCircle size={12} /> Log Expense
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
