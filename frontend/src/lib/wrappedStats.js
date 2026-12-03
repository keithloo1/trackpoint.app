const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export const BKYD_IG_HANDLE = '@thebackyardmy';

const parseDateSafe = (dateStr) => {
  if (!dateStr) return null;
  const clean = String(dateStr).split('T')[0];
  const parts = clean.split('-');
  if (parts.length === 3) {
    const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    if (!Number.isNaN(d.getTime())) return d;
  }
  const fallback = new Date(dateStr);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
};

const getIsoWeekKey = (d) => {
  const temp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((temp - yearStart) / 86400000 + 1) / 7);
  return `${temp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
};

const getWeekIndex = (d) => {
  const temp = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = temp.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  temp.setDate(temp.getDate() + diffToMonday);
  return Math.floor(temp.getTime() / (7 * 86400000));
};

export const extractCoachFromSession = (session) => {
  if (!session) return 'Coach Keith';
  if (session.coach && session.coach.trim()) return session.coach.trim();
  if (session.location && session.location.includes('Coach:')) {
    const part = session.location.split('Coach:')[1]?.trim();
    if (part) return part;
  }
  return 'Coach Keith';
};

const parseDurationHours = (durationStr) => {
  if (!durationStr) return 1;
  const m = String(durationStr).match(/(\d+)/);
  if (!m) return 1;
  const mins = parseInt(m[1], 10);
  if (mins >= 15 && mins <= 240) return mins / 60;
  return 1;
};

const parseHour24 = (timeStr) => {
  if (!timeStr) return 18;
  const m = String(timeStr).match(/(\d+):(\d+)\s*(AM|PM)?/i);
  if (!m) return 18;
  let hr = parseInt(m[1], 10);
  const ampm = (m[3] || '').toUpperCase();
  if (ampm === 'PM' && hr < 12) hr += 12;
  if (ampm === 'AM' && hr === 12) hr = 0;
  return hr;
};

export const computeStreaksAndMilestones = (myBookings = []) => {
  const now = new Date();
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

  const validDates = (myBookings || [])
    .filter((b) => b && b.status !== 'Cancelled')
    .map((b) => parseDateSafe(b.sessions?.date || b.session_date || b.date))
    .filter((d) => d && d <= todayEnd);

  const totalAllTime = validDates.length;

  const weekSet = new Set(validDates.map(getWeekIndex));
  const sortedWeeks = Array.from(weekSet).sort((a, b) => a - b);

  // Longest consecutive week streak
  let bestStreak = 0;
  let run = 0;
  for (let i = 0; i < sortedWeeks.length; i++) {
    if (i === 0 || sortedWeeks[i] === sortedWeeks[i - 1] + 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
  }

  // Current active week streak (includes this week or last week)
  const currentWeekIdx = getWeekIndex(now);
  let currentStreak = 0;
  let cursor = weekSet.has(currentWeekIdx) ? currentWeekIdx : currentWeekIdx - 1;
  while (weekSet.has(cursor)) {
    currentStreak += 1;
    cursor -= 1;
  }

  // Milestone badge
  const milestones = [100, 75, 50, 25, 10, 5];
  const unlockedMilestone = milestones.find((m) => totalAllTime >= m) || 0;
  const nextMilestone = [...milestones].reverse().find((m) => totalAllTime < m) || 150;

  return {
    totalAllTime,
    bestStreak,
    currentStreak,
    unlockedMilestone,
    nextMilestone
  };
};

export const computeMemberWrapped = ({
  client,
  myBookings = [],
  allGymBookings = [],
  sessionsMap = new Map(),
  year = new Date().getFullYear()
}) => {
  const now = new Date();
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

  const yearBookings = (myBookings || [])
    .filter((b) => b && b.status !== 'Cancelled')
    .map((b) => {
      const s = b.sessions || sessionsMap.get(b.session_id) || {};
      const dateStr = s.date || b.session_date || b.date;
      const d = parseDateSafe(dateStr);
      return { ...b, sessionObj: s, dateObj: d, dateStr };
    })
    .filter((b) => b.dateObj && b.dateObj.getFullYear() === year && b.dateObj <= todayEnd);

  const totalSessions = yearBookings.length;
  const totalHours = Number(
    yearBookings.reduce((acc, b) => acc + parseDurationHours(b.sessionObj?.duration), 0).toFixed(1)
  );
  const estRounds = totalSessions * 6;
  const estCalories = Math.round(totalHours * 650);

  // Favorite day, month, time slot, coach, class type
  const dayCounts = {};
  const monthCounts = {};
  const timeCounts = {};
  const coachCounts = {};
  const titleCounts = {};
  let ptCount = 0;
  let groupCount = 0;
  let morningCount = 0;
  let eveningCount = 0;
  let weekendCount = 0;

  yearBookings.forEach((b) => {
    const dayName = DAYS[b.dateObj.getDay()];
    dayCounts[dayName] = (dayCounts[dayName] || 0) + 1;
    if (b.dateObj.getDay() === 0 || b.dateObj.getDay() === 6) weekendCount += 1;

    const mName = MONTHS[b.dateObj.getMonth()];
    monthCounts[mName] = (monthCounts[mName] || 0) + 1;

    const tSlot = b.sessionObj?.time || b.time_slot || '07:00 PM';
    timeCounts[tSlot] = (timeCounts[tSlot] || 0) + 1;

    const hr = parseHour24(tSlot);
    if (hr < 12) morningCount += 1;
    if (hr >= 17) eveningCount += 1;

    const coach = extractCoachFromSession(b.sessionObj);
    coachCounts[coach] = (coachCounts[coach] || 0) + 1;

    const title = b.sessionObj?.title || 'Muay Thai Training';
    titleCounts[title] = (titleCounts[title] || 0) + 1;

    if (b.sessionObj?.type === '1-on-1' || title.toLowerCase().includes('1 on 1') || title.toLowerCase().includes('pt')) {
      ptCount += 1;
    } else {
      groupCount += 1;
    }
  });

  const topOf = (obj, fallback) => {
    const entries = Object.entries(obj).sort((a, b) => b[1] - a[1]);
    return entries.length > 0 ? { label: entries[0][0], count: entries[0][1] } : { label: fallback, count: 0 };
  };

  const favoriteDay = topOf(dayCounts, 'Wednesday');
  const peakMonth = topOf(monthCounts, MONTHS[now.getMonth()]);
  const favoriteTime = topOf(timeCounts, '07:00 PM');
  const topCoach = topOf(coachCounts, 'Coach Keith');
  const topClass = topOf(titleCounts, 'Muay Thai All Levels');

  // Weekly streak within the year
  const weekSet = new Set(yearBookings.map((b) => getWeekIndex(b.dateObj)));
  const sortedWeeks = Array.from(weekSet).sort((a, b) => a - b);
  let bestStreak = 0;
  let run = 0;
  for (let i = 0; i < sortedWeeks.length; i++) {
    if (i === 0 || sortedWeeks[i] === sortedWeeks[i - 1] + 1) run += 1;
    else run = 1;
    if (run > bestStreak) bestStreak = run;
  }

  // Compute gym-wide percentile rank for this year
  const clientTotals = {};
  (allGymBookings || []).forEach((b) => {
    if (!b || b.status === 'Cancelled' || !b.client_id) return;
    const s = sessionsMap.get(b.session_id);
    const d = parseDateSafe(s?.date || b.session_date);
    if (d && d.getFullYear() === year && d <= todayEnd) {
      clientTotals[b.client_id] = (clientTotals[b.client_id] || 0) + 1;
    }
  });
  const countsList = Object.values(clientTotals).sort((a, b) => b - a);
  let rankPercentile = 100;
  if (countsList.length > 0 && totalSessions > 0) {
    const higherCount = countsList.filter((c) => c > totalSessions).length;
    rankPercentile = Math.max(1, Math.ceil(((higherCount + 1) / countsList.length) * 100));
  }

  let rankBadge = 'BKYD Fighter';
  if (totalSessions >= 1) {
    if (rankPercentile <= 5) rankBadge = 'Top 5% at BKYD';
    else if (rankPercentile <= 10) rankBadge = 'Top 10% at BKYD';
    else if (rankPercentile <= 20) rankBadge = 'Top 20% at BKYD';
    else if (rankPercentile <= 35) rankBadge = 'Top 35% at BKYD';
    else rankBadge = 'Dedicated Nak Muay';
  }

  // Fighter Archetype
  let archetype = {
    title: 'The Rising Nak Muay',
    emoji: '🥊',
    desc: 'Building sharp habits, crisp combos, and unstoppable momentum on the BKYD mats.'
  };
  if (totalSessions >= 25 && bestStreak >= 4) {
    archetype = {
      title: 'The Iron Regular',
      emoji: '🔥',
      desc: 'Rain or shine, tired or fresh — your consistency is the heartbeat of The Backyard.'
    };
  } else if (ptCount > groupCount && ptCount >= 4) {
    archetype = {
      title: 'The Precision Technician',
      emoji: '🎯',
      desc: 'Dialed-in 1-on-1 padwork, sharp footwork, and relentless attention to craft.'
    };
  } else if (eveningCount >= totalSessions * 0.6 && totalSessions >= 4) {
    archetype = {
      title: 'The Night Shift Striker',
      emoji: '🌙',
      desc: 'Clocking out of work and straight into gloves — turning evening stress into heavy kicks.'
    };
  } else if (morningCount >= totalSessions * 0.5 && totalSessions >= 4) {
    archetype = {
      title: 'The Dawn Grinder',
      emoji: '☀️',
      desc: 'Throwing elbows before most of KL has even had their first coffee.'
    };
  } else if (weekendCount >= totalSessions * 0.45 && totalSessions >= 4) {
    archetype = {
      title: 'The Weekend Warrior',
      emoji: '⚡',
      desc: 'Bringing huge energy to the mats every weekend and leaving it all in the ring.'
    };
  }

  return {
    year,
    name: client?.name || 'Member',
    totalSessions,
    totalHours,
    estRounds,
    estCalories,
    favoriteDay,
    peakMonth,
    favoriteTime,
    topCoach,
    topClass,
    ptCount,
    groupCount,
    bestStreak,
    rankPercentile,
    rankBadge,
    archetype,
    igHandle: BKYD_IG_HANDLE
  };
};

export const computeGymWrapped = ({ clients = [], sessions = [], year = new Date().getFullYear() }) => {
  const now = new Date();
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

  const yearSessions = (sessions || []).filter((s) => {
    if (!s || s.type === 'Blocked') return false;
    const d = parseDateSafe(s.date);
    return d && d.getFullYear() === year && d <= todayEnd;
  });

  let totalCheckIns = 0;
  let totalHours = 0;
  const monthCheckIns = {};
  const memberCounts = {};
  const coachClassCounts = {};
  const slotCounts = {};

  yearSessions.forEach((s) => {
    const attendees = (s.attendees || []).filter((a) => a.status !== 'Cancelled');
    const count = attendees.length;
    totalCheckIns += count;
    totalHours += count * parseDurationHours(s.duration);

    const d = parseDateSafe(s.date);
    if (d) {
      const mName = MONTHS[d.getMonth()];
      monthCheckIns[mName] = (monthCheckIns[mName] || 0) + count;
    }

    const coach = extractCoachFromSession(s);
    coachClassCounts[coach] = (coachClassCounts[coach] || 0) + 1;

    if (s.time) {
      slotCounts[s.time] = (slotCounts[s.time] || 0) + count;
    }

    attendees.forEach((a) => {
      if (!a.client_id) return;
      if (!memberCounts[a.client_id]) {
        const matched = clients.find((c) => c.id === a.client_id);
        memberCounts[a.client_id] = {
          id: a.client_id,
          name: matched?.name || a.name || 'Member',
          count: 0
        };
      }
      memberCounts[a.client_id].count += 1;
    });
  });

  const topOf = (obj, fallback) => {
    const entries = Object.entries(obj).sort((a, b) => b[1] - a[1]);
    return entries.length > 0 ? { label: entries[0][0], count: entries[0][1] } : { label: fallback, count: 0 };
  };

  const topMembers = Object.values(memberCounts)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const uniqueActiveMembers = Object.keys(memberCounts).length;

  return {
    year,
    name: 'The Backyard Muay Thai',
    totalClassesRun: yearSessions.length,
    totalCheckIns,
    totalHours: Math.round(totalHours),
    uniqueActiveMembers,
    busiestMonth: topOf(monthCheckIns, MONTHS[now.getMonth()]),
    mostPopularTime: topOf(slotCounts, '07:00 PM'),
    topCoach: topOf(coachClassCounts, 'Coach Keith'),
    topMembers,
    igHandle: BKYD_IG_HANDLE
  };
};

// Helper: rounded rect path on canvas
const roundRect = (ctx, x, y, w, h, r) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};

// Render crisp 1080x1920 (9:16) Instagram Story PNG for Member or Gym Wrapped!
export const renderWrappedStoryPng = async (stats, mode = 'member') => {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Background gradient (BKYD Signature Deep Teal)
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#072E36');
  bg.addColorStop(0.55, '#0B4550');
  bg.addColorStop(1, '#041C21');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Kinetic electric-lime ambient glows
  const glow1 = ctx.createRadialGradient(920, 260, 20, 920, 260, 500);
  glow1.addColorStop(0, 'rgba(230, 255, 43, 0.28)');
  glow1.addColorStop(1, 'rgba(230, 255, 43, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(140, 1650, 20, 140, 1650, 520);
  glow2.addColorStop(0, 'rgba(230, 255, 43, 0.22)');
  glow2.addColorStop(1, 'rgba(230, 255, 43, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative diagonal stripes
  ctx.strokeStyle = 'rgba(230, 255, 43, 0.06)';
  ctx.lineWidth = 4;
  for (let i = -H; i < W + H; i += 120) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - 400, H);
    ctx.stroke();
  }

  // Load official BKYD logo inside white circle badge
  await new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(W / 2, 210, 92, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#E6FF2B';
      ctx.stroke();
      ctx.clip();
      const aspect = img.naturalWidth / (img.naturalHeight || 1);
      const drawH = 148;
      const drawW = drawH * aspect;
      ctx.drawImage(img, W / 2 - drawW / 2, 210 - drawH / 2, drawW, drawH);
      ctx.restore();
      resolve();
    };
    img.onerror = () => resolve();
    img.src = '/bkyd-logo.png';
  });

  // Top Pill Badge
  roundRect(ctx, W / 2 - 230, 338, 460, 62, 31);
  ctx.fillStyle = '#E6FF2B';
  ctx.fill();
  ctx.fillStyle = '#0B4550';
  ctx.font = '900 28px "DM Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`BKYD WRAPPED • ${stats.year}`, W / 2, 379);

  // Name / Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 72px "DM Sans", system-ui, sans-serif';
  const displayName = String(stats.name || 'BKYD Fighter').slice(0, 22);
  ctx.fillText(displayName, W / 2, 488);

  if (mode === 'member') {
    // Archetype & Rank subtitle
    ctx.fillStyle = '#E6FF2B';
    ctx.font = '800 36px "DM Sans", system-ui, sans-serif';
    ctx.fillText(`${stats.archetype?.emoji || '🥊'} ${stats.archetype?.title || 'BKYD Fighter'}`, W / 2, 555);

    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '700 28px "DM Sans", system-ui, sans-serif';
    ctx.fillText(stats.rankBadge || 'The Backyard Muay Thai', W / 2, 608);

    // Big Hero Stat Card
    roundRect(ctx, 84, 665, W - 168, 300, 44);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(230, 255, 43, 0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#E6FF2B';
    ctx.font = '900 156px "DM Sans", system-ui, sans-serif';
    ctx.fillText(String(stats.totalSessions), W / 2, 845);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 34px "DM Sans", system-ui, sans-serif';
    ctx.fillText('SESSIONS ON THE MATS IN ' + stats.year, W / 2, 916);

    // 2x2 Stats Grid
    const tiles = [
      { label: 'HOURS TRAINED', value: `${stats.totalHours} hrs`, sub: `~${stats.estCalories.toLocaleString()} kcal` },
      { label: 'LONGEST STREAK', value: `${stats.bestStreak} wks`, sub: `Peak: ${stats.peakMonth?.label || '—'}` },
      { label: 'FAVORITE SLOT', value: stats.favoriteDay?.label || '—', sub: stats.favoriteTime?.label || '' },
      { label: 'TOP COACH', value: (stats.topCoach?.label || 'Coach Keith').replace('Coach ', ''), sub: `${stats.ptCount} PT • ${stats.groupCount} Group` }
    ];

    const boxW = (W - 168 - 32) / 2;
    const boxH = 250;
    tiles.forEach((tile, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = 84 + col * (boxW + 32);
      const by = 1005 + row * (boxH + 32);

      roundRect(ctx, bx, by, boxW, boxH, 36);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = 'rgba(230, 255, 43, 0.85)';
      ctx.font = '800 22px "DM Sans", system-ui, sans-serif';
      ctx.fillText(tile.label, bx + boxW / 2, by + 64);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 54px "DM Sans", system-ui, sans-serif';
      ctx.fillText(String(tile.value).slice(0, 14), bx + boxW / 2, by + 146);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
      ctx.font = '600 26px "DM Sans", system-ui, sans-serif';
      ctx.fillText(tile.sub, bx + boxW / 2, by + 204);
    });
  } else {
    // GYM-WIDE WRAPPED STORY CARD
    ctx.fillStyle = '#E6FF2B';
    ctx.font = '800 34px "DM Sans", system-ui, sans-serif';
    ctx.fillText('GYM YEAR IN REVIEW 🥊', W / 2, 555);

    roundRect(ctx, 84, 610, W - 168, 280, 44);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(230, 255, 43, 0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#E6FF2B';
    ctx.font = '900 144px "DM Sans", system-ui, sans-serif';
    ctx.fillText(stats.totalCheckIns.toLocaleString(), W / 2, 775);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 32px "DM Sans", system-ui, sans-serif';
    ctx.fillText('TOTAL MEMBER CHECK-INS', W / 2, 845);

    const gymTiles = [
      { label: 'CLASSES RUN', value: stats.totalClassesRun.toLocaleString(), sub: `${stats.totalHours.toLocaleString()} member hrs` },
      { label: 'ACTIVE FIGHTERS', value: String(stats.uniqueActiveMembers), sub: `Peak: ${stats.busiestMonth?.label}` }
    ];
    const boxW = (W - 168 - 32) / 2;
    gymTiles.forEach((tile, idx) => {
      const bx = 84 + idx * (boxW + 32);
      const by = 925;
      roundRect(ctx, bx, by, boxW, 220, 36);
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fill();
      ctx.fillStyle = '#E6FF2B';
      ctx.font = '800 22px "DM Sans", system-ui, sans-serif';
      ctx.fillText(tile.label, bx + boxW / 2, by + 56);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 62px "DM Sans", system-ui, sans-serif';
      ctx.fillText(tile.value, bx + boxW / 2, by + 135);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.font = '600 24px "DM Sans", system-ui, sans-serif';
      ctx.fillText(tile.sub, bx + boxW / 2, by + 185);
    });

    // Top 5 Fighters Card
    roundRect(ctx, 84, 1180, W - 168, 410, 36);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fill();
    ctx.fillStyle = '#E6FF2B';
    ctx.font = '800 26px "DM Sans", system-ui, sans-serif';
    ctx.fillText('TOP 5 MOST DEDICATED MEMBERS', W / 2, 1242);

    (stats.topMembers || []).slice(0, 5).forEach((m, i) => {
      const rowY = 1310 + i * 56;
      ctx.textAlign = 'left';
      ctx.fillStyle = i === 0 ? '#E6FF2B' : '#FFFFFF';
      ctx.font = '800 32px "DM Sans", system-ui, sans-serif';
      ctx.fillText(`#${i + 1}  ${String(m.name).slice(0, 20)}`, 140, rowY);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = '700 30px "DM Sans", system-ui, sans-serif';
      ctx.fillText(`${m.count} sessions`, W - 140, rowY);
    });
    ctx.textAlign = 'center';
  }

  // Footer Brand & IG Handle
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 40px "DM Sans", system-ui, sans-serif';
  ctx.fillText('THE BACKYARD MUAY THAI', W / 2, 1740);

  roundRect(ctx, W / 2 - 200, 1775, 400, 66, 33);
  ctx.fillStyle = 'rgba(230, 255, 43, 0.16)';
  ctx.fill();
  ctx.strokeStyle = '#E6FF2B';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#E6FF2B';
  ctx.font = '900 32px "DM Sans", system-ui, sans-serif';
  ctx.fillText(stats.igHandle || BKYD_IG_HANDLE, W / 2, 1819);

  return canvas.toDataURL('image/png');
};
