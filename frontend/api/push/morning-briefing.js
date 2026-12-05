import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const webpush = require('web-push');

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://cehzhfsvlqqjfvmvqorx.supabase.co';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNlaHpoZnN2bHFxamZ2bXZxb3J4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY4MzIxOTgsImV4cCI6MjA5MjQwODE5OH0.owSa24n75rp6Uf87O6OstuZZgpqO0C41H1NTDez_lxM';
const DEFAULT_TRAINER_ID = 'dc8eaec3-1faf-475b-8c00-a4be684e278e';
const SYSTEM_OPS_EMAIL = 'system_ops@trackpoint.app';
const SYSTEM_NOTES_EMAIL = 'system_notes@trackpoint.app';

function supabaseHeaders() {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json'
  };
}

function getMalaysiaDateInfo() {
  const now = new Date();
  const dateStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kuala_Lumpur',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now);
  const prettyDate = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kuala_Lumpur',
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  }).format(now);
  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  return {
    dateStr,
    prettyDate,
    year: parseInt(yearStr, 10),
    month: parseInt(monthStr, 10),
    day: parseInt(dayStr, 10)
  };
}

function isSystemClient(c) {
  if (!c) return true;
  return (
    c.email === 'system_settings@trackpoint.app' ||
    c.email === SYSTEM_NOTES_EMAIL ||
    c.email === SYSTEM_OPS_EMAIL
  );
}

function isExcludedFromRenewalAlerts(c) {
  if (!c) return true;
  if (c.status === 'Archived') return true;
  if (c.member_status === 'Trial' || c.client_type === 'Trial') return true;
  if (c.package && c.package.toLowerCase().includes('trial')) return true;
  return false;
}

function isBirthdayToday(dob, targetMonth, targetDay) {
  if (!dob || typeof dob !== 'string') return false;
  const parts = dob.split('-');
  if (parts.length !== 3) return false;
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);
  return m === targetMonth && d === targetDay;
}

function isExpiringWithin7Days(expiry, todayStr) {
  if (!expiry || typeof expiry !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(expiry)) return false;
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const [ey, em, ed] = expiry.split('-').map(Number);
  const todayMs = Date.UTC(ty, tm - 1, td);
  const expMs = Date.UTC(ey, em - 1, ed);
  const diffDays = Math.round((expMs - todayMs) / (1000 * 60 * 60 * 24));
  return diffDays >= 0 && diffDays <= 7;
}

export default async function handler(req, res) {
  // Optional CRON_SECRET verification when configured in Vercel
  if (process.env.CRON_SECRET) {
    const authHeader = req.headers.authorization || '';
    if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return res.status(401).json({ error: 'Unauthorized cron request' });
    }
  }

  const vapidPublicKey = (process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY || '').trim();
  const vapidPrivateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();

  if (!vapidPublicKey || !vapidPrivateKey) {
    return res.status(503).json({
      error: 'Missing VAPID_PUBLIC_KEY or VAPID_PRIVATE_KEY environment variables.'
    });
  }

  try {
    webpush.setVapidDetails('mailto:support@trackpoint.app', vapidPublicKey, vapidPrivateKey);

    const { dateStr, prettyDate, month, day } = getMalaysiaDateInfo();

    // Fetch clients and today's sessions in parallel
    const [clientsResp, sessionsResp] = await Promise.all([
      fetch(`${SUPABASE_URL}/rest/v1/clients?select=id,trainer_id,name,email,status,member_status,client_type,package,unlimited,remaining_package,expiry,dob,notes`, {
        headers: supabaseHeaders()
      }),
      fetch(`${SUPABASE_URL}/rest/v1/sessions?date=eq.${dateStr}&type=neq.Blocked&select=id,trainer_id,title,time`, {
        headers: supabaseHeaders()
      })
    ]);

    if (!clientsResp.ok || !sessionsResp.ok) {
      throw new Error('Failed to load briefing data from Supabase');
    }

    const allClients = await clientsResp.json();
    const todaySessions = await sessionsResp.json();

    const opsRows = allClients.filter((c) => c.email === SYSTEM_OPS_EMAIL);
    const notesRows = allClients.filter((c) => c.email === SYSTEM_NOTES_EMAIL);
    const realClients = allClients.filter((c) => !isSystemClient(c));

    let totalSent = 0;
    let totalFailed = 0;
    let totalPruned = 0;

    for (const opsRow of opsRows) {
      let parsedOps = {};
      try {
        parsedOps = opsRow.notes ? JSON.parse(opsRow.notes) : {};
      } catch {
        parsedOps = {};
      }

      const allSubs = Array.isArray(parsedOps.pushSubscriptions) ? parsedOps.pushSubscriptions : [];
      if (allSubs.length === 0) continue;

      // Group subscriptions by trainer_id
      const subsByTrainer = new Map();
      allSubs.forEach((sub) => {
        if (!sub || !sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) return;
        const tid = sub.trainer_id || opsRow.trainer_id || DEFAULT_TRAINER_ID;
        if (!subsByTrainer.has(tid)) subsByTrainer.set(tid, []);
        subsByTrainer.get(tid).push(sub);
      });

      const expiredEndpoints = new Set();

      for (const [trainerId, trainerSubs] of subsByTrainer.entries()) {
        const trainerClients = realClients.filter(
          (c) => !c.trainer_id || c.trainer_id === trainerId
        );
        const trainerSessions = todaySessions.filter(
          (s) => !s.trainer_id || s.trainer_id === trainerId
        );

        const birthdays = trainerClients.filter(
          (c) => c.status !== 'Archived' && isBirthdayToday(c.dob, month, day)
        );
        const lowPackages = trainerClients.filter((c) => {
          if (c.unlimited || isExcludedFromRenewalAlerts(c)) return false;
          const rem = c.remaining_package !== null && c.remaining_package !== undefined ? Number(c.remaining_package) : null;
          return rem !== null && rem <= 2 && rem >= 0;
        });
        const expiring = trainerClients.filter(
          (c) => !isExcludedFromRenewalAlerts(c) && isExpiringWithin7Days(c.expiry, dateStr)
        );

        // Parse due reminders from system_notes@trackpoint.app
        const trainerNotesRow =
          notesRows.find((r) => r.trainer_id === trainerId) || notesRows[0];
        let dueReminders = 0;
        if (trainerNotesRow?.notes) {
          try {
            const parsedNotes = JSON.parse(trainerNotesRow.notes);
            if (Array.isArray(parsedNotes)) {
              dueReminders = parsedNotes.filter(
                (n) => n && n.isReminder && !n.reminderDone && n.reminderDate && n.reminderDate <= dateStr
              ).length;
            }
          } catch {
            // ignore malformed notes JSON
          }
        }

        const parts = [];
        if (trainerSessions.length > 0) {
          parts.push(`📅 ${trainerSessions.length} session${trainerSessions.length === 1 ? '' : 's'} today`);
        }
        if (birthdays.length > 0) {
          parts.push(`🎂 ${birthdays.map((b) => b.name.split(' ')[0]).join(', ')}`);
        }
        if (lowPackages.length > 0) {
          parts.push(`⚠️ ${lowPackages.length} low package${lowPackages.length === 1 ? '' : 's'}`);
        }
        if (expiring.length > 0) {
          parts.push(`⏳ ${expiring.length} expiring soon`);
        }
        if (dueReminders > 0) {
          parts.push(`🔔 ${dueReminders} reminder${dueReminders === 1 ? '' : 's'} due`);
        }

        const summaryBody =
          parts.length > 0
            ? parts.join(' • ')
            : 'All clear today! Tap to open your TrackPoint HQ.';

        const payloadStr = JSON.stringify({
          title: `TrackPoint 8AM Briefing • ${prettyDate}`,
          body: summaryBody,
          url: '/dashboard',
          tag: `trackpoint-morning-${dateStr}`,
          icon: '/apple-touch-icon.png',
          badge: '/favicon-32x32.png'
        });

        const results = await Promise.allSettled(
          trainerSubs.map(async (sub) => {
            try {
              await webpush.sendNotification(
                { endpoint: sub.endpoint, keys: sub.keys },
                payloadStr,
                { TTL: 43200 }
              );
              return true;
            } catch (err) {
              const status = err?.statusCode || 0;
              if (status === 404 || status === 410) {
                expiredEndpoints.add(sub.endpoint);
              }
              throw err;
            }
          })
        );

        results.forEach((r) => {
          if (r.status === 'fulfilled') totalSent += 1;
          else totalFailed += 1;
        });
      }

      if (expiredEndpoints.size > 0) {
        totalPruned += expiredEndpoints.size;
        const cleanedSubs = allSubs.filter((sub) => !expiredEndpoints.has(sub.endpoint));
        const updatedOps = { ...parsedOps, pushSubscriptions: cleanedSubs };
        await fetch(`${SUPABASE_URL}/rest/v1/clients?id=eq.${opsRow.id}`, {
          method: 'PATCH',
          headers: supabaseHeaders(),
          body: JSON.stringify({ notes: JSON.stringify(updatedOps) })
        }).catch(() => {});
      }
    }

    return res.status(200).json({
      ok: true,
      date: dateStr,
      sent: totalSent,
      failed: totalFailed,
      pruned: totalPruned
    });
  } catch (err) {
    console.error('Morning briefing cron error:', err);
    return res.status(500).json({ error: err.message || 'Morning briefing push failed' });
  }
}
