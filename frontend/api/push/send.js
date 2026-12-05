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

function supabaseHeaders() {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json'
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const vapidPublicKey = (process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY || '').trim();
  const vapidPrivateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();

  if (!vapidPublicKey || !vapidPrivateKey) {
    return res.status(503).json({
      error:
        'Push server keys are not configured yet. Add VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in Vercel Environment Variables.'
    });
  }

  try {
    webpush.setVapidDetails('mailto:support@trackpoint.app', vapidPublicKey, vapidPrivateKey);

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const {
      trainerId = DEFAULT_TRAINER_ID,
      title = 'TrackPoint HQ',
      body: messageBody = 'You have a new update.',
      url = '/dashboard',
      tag = 'trackpoint-alert',
      endpoint = null
    } = body;

    // Fetch system_ops row(s) containing pushSubscriptions
    const opsResp = await fetch(
      `${SUPABASE_URL}/rest/v1/clients?email=eq.${encodeURIComponent(SYSTEM_OPS_EMAIL)}&select=id,trainer_id,notes`,
      { headers: supabaseHeaders() }
    );

    if (!opsResp.ok) {
      throw new Error(`Supabase fetch failed (${opsResp.status})`);
    }

    const opsRows = await opsResp.json();
    if (!Array.isArray(opsRows) || opsRows.length === 0) {
      return res.status(200).json({ ok: true, sent: 0, failed: 0, pruned: 0, message: 'No subscribed devices yet.' });
    }

    const payloadStr = JSON.stringify({
      title,
      body: messageBody,
      url,
      tag,
      icon: '/apple-touch-icon.png',
      badge: '/favicon-32x32.png'
    });

    let totalSent = 0;
    let totalFailed = 0;
    let totalPruned = 0;

    for (const row of opsRows) {
      let parsedOps = {};
      try {
        parsedOps = row.notes ? JSON.parse(row.notes) : {};
      } catch {
        parsedOps = {};
      }

      const allSubs = Array.isArray(parsedOps.pushSubscriptions) ? parsedOps.pushSubscriptions : [];
      if (allSubs.length === 0) continue;

      const matchingSubs = allSubs.filter((sub) => {
        if (!sub || !sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) return false;
        if (endpoint && sub.endpoint !== endpoint) return false;
        if (trainerId && sub.trainer_id && sub.trainer_id !== trainerId) return false;
        return true;
      });

      if (matchingSubs.length === 0) continue;

      const expiredEndpoints = new Set();

      const results = await Promise.allSettled(
        matchingSubs.map(async (sub) => {
          try {
            await webpush.sendNotification(
              { endpoint: sub.endpoint, keys: sub.keys },
              payloadStr,
              { TTL: 3600 }
            );
            return { ok: true, endpoint: sub.endpoint };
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

      if (expiredEndpoints.size > 0) {
        totalPruned += expiredEndpoints.size;
        const cleanedSubs = allSubs.filter((sub) => !expiredEndpoints.has(sub.endpoint));
        const updatedOps = { ...parsedOps, pushSubscriptions: cleanedSubs };
        await fetch(`${SUPABASE_URL}/rest/v1/clients?id=eq.${row.id}`, {
          method: 'PATCH',
          headers: supabaseHeaders(),
          body: JSON.stringify({ notes: JSON.stringify(updatedOps) })
        }).catch(() => {});
      }
    }

    return res.status(200).json({
      ok: true,
      sent: totalSent,
      failed: totalFailed,
      pruned: totalPruned
    });
  } catch (err) {
    console.error('Push send error:', err);
    return res.status(500).json({ error: err.message || 'Failed to send push notification.' });
  }
}
