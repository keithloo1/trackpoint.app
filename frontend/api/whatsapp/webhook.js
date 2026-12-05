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

function normalizePhoneDigits(raw = '') {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `60${digits.slice(1)}`;
  return digits;
}

function getMalaysiaTodayStr() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kuala_Lumpur',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function formatNiceDate(dateStr) {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const d = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function fillTemplate(tpl, vars) {
  return String(tpl || '')
    .replace(/\{\{gymName\}\}/g, vars.gymName || 'our gym')
    .replace(/\{\{coachName\}\}/g, vars.coachName || 'our coach')
    .replace(/\{\{trialUrl\}\}/g, vars.trialUrl || '')
    .replace(/\{\{address\}\}/g, vars.address || '');
}

async function generateBotReply({ trainerId, senderPhone, messageText, origin }) {
  const todayStr = getMalaysiaTodayStr();
  const cleanText = String(messageText || '').trim();
  const lower = cleanText.toLowerCase();

  // Fetch gym profile, system_ops, upcoming classes, packages, and gym clients in parallel
  const [profileRes, opsRes, sessionsRes, packagesRes, clientsRes] = await Promise.all([
    fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${trainerId}&select=id,full_name,company_name,company_address,company_phone`, {
      headers: supabaseHeaders()
    }),
    fetch(`${SUPABASE_URL}/rest/v1/clients?email=eq.${encodeURIComponent(SYSTEM_OPS_EMAIL)}&trainer_id=eq.${trainerId}&select=id,notes`, {
      headers: supabaseHeaders()
    }),
    fetch(`${SUPABASE_URL}/rest/v1/sessions?trainer_id=eq.${trainerId}&type=neq.Blocked&type=neq.1-on-1&date=gte.${todayStr}&order=date.asc,time.asc&limit=5&select=id,title,date,time,location`, {
      headers: supabaseHeaders()
    }),
    fetch(`${SUPABASE_URL}/rest/v1/packages?trainer_id=eq.${trainerId}&order=price.asc&limit=8&select=name,price,session_count,validity_days`, {
      headers: supabaseHeaders()
    }),
    fetch(`${SUPABASE_URL}/rest/v1/clients?trainer_id=eq.${trainerId}&status=neq.Archived&select=id,name,phone,email,package,remaining_package,unlimited,expiry`, {
      headers: supabaseHeaders()
    })
  ]);

  const profiles = profileRes.ok ? await profileRes.json() : [];
  const opsRows = opsRes.ok ? await opsRes.json() : [];
  const upcomingSessions = sessionsRes.ok ? await sessionsRes.json() : [];
  const packages = packagesRes.ok ? await packagesRes.json() : [];
  const clients = clientsRes.ok ? await clientsRes.json() : [];

  const profile = profiles[0] || {};
  let parsedOps = {};
  try {
    parsedOps = opsRows[0]?.notes ? JSON.parse(opsRows[0].notes) : {};
  } catch {
    parsedOps = {};
  }

  const brand = parsedOps.gymBrand || {};
  const botConfig = {
    greetingMessage:
      'Hey! Thanks for messaging {{gymName}} 🥊 Reply with:\n1️⃣ "SCHEDULE" to see upcoming classes\n2️⃣ "TRIAL" to book a first-timer trial\n3️⃣ "CREDITS" to check your remaining sessions\n4️⃣ "LOCATION" for our gym address',
    pricingReply:
      'We offer flexible class packs & unlimited memberships! Book a first-timer trial here: {{trialUrl}}',
    fallbackReply:
      'Got your message! {{coachName}} will get back to you shortly. In the meantime you can book a trial slot here: {{trialUrl}}',
    ...(parsedOps.whatsappBot || {})
  };

  const isBkyd = trainerId === DEFAULT_TRAINER_ID;
  const gymName = brand.gymName || profile.company_name || (isBkyd ? 'The Backyard Muay Thai' : 'TrackPoint Gym');
  const coachName = brand.coachName || (profile.full_name ? `Coach ${profile.full_name.split(' ')[0]}` : 'Coach');
  const address = brand.address || profile.company_address || (isBkyd ? '6-1-1, Jalan Jalil Perkasa 14 (Bukit Jalil)' : '');
  const slug = brand.slug || (isBkyd ? 'bkyd' : '');
  const baseOrigin = origin || 'https://trackpoint.app';
  const trialUrl = slug && !isBkyd ? `${baseOrigin}/trial/${slug}` : `${baseOrigin}/trial`;

  // Match sender phone to an existing member of THIS gym only
  const senderDigits = normalizePhoneDigits(senderPhone);
  const matchedMember = senderDigits
    ? clients.find((c) => {
        if (!c.phone || (c.email || '').includes('system_')) return false;
        const cDigits = normalizePhoneDigits(c.phone);
        return cDigits && (cDigits === senderDigits || cDigits.endsWith(senderDigits.slice(-8)) || senderDigits.endsWith(cDigits.slice(-8)));
      })
    : null;

  const vars = { gymName, coachName, trialUrl, address };

  // Intent 1: Member credit / package lookup
  if (/(credit|balance|left|remain|package|membership|expiry|portal|3\b)/.test(lower)) {
    if (matchedMember) {
      const portalUrl = `${baseOrigin}/client/${matchedMember.id}`;
      const balText = matchedMember.unlimited
        ? 'Unlimited Access'
        : `${matchedMember.remaining_package ?? 0} session(s) remaining`;
      const expText = matchedMember.expiry ? `\nValid until: ${matchedMember.expiry}` : '';
      return {
        intent: 'member_credits',
        matchedMember: { id: matchedMember.id, name: matchedMember.name },
        replyText: `Hi ${matchedMember.name.split(' ')[0]}! 🥊 Here is your ${gymName} membership status:\n\n• Plan: ${matchedMember.package || 'Active Member'}\n• Balance: ${balText}${expText}\n\nBook classes or view your portal anytime:\n${portalUrl}`
      };
    }
    return {
      intent: 'member_credits_not_found',
      matchedMember: null,
      replyText: `I couldn't find a member account linked to this WhatsApp number yet. If you're new to ${gymName}, you can book a beginner-friendly trial class in 30 seconds here:\n${trialUrl}`
    };
  }

  // Intent 2: Live Class Schedule
  if (/(schedule|class|time|today|tomorrow|timetable|1\b)/.test(lower)) {
    if (upcomingSessions.length > 0) {
      const lines = upcomingSessions.map(
        (s) => `• ${formatNiceDate(s.date)} • ${s.time} — ${s.title}`
      );
      return {
        intent: 'schedule',
        matchedMember: matchedMember ? { id: matchedMember.id, name: matchedMember.name } : null,
        replyText: `📅 Upcoming Classes at ${gymName}:\n\n${lines.join('\n')}\n\nReserve your spot here:\n${matchedMember ? `${baseOrigin}/client/${matchedMember.id}` : trialUrl}`
      };
    }
    return {
      intent: 'schedule_empty',
      matchedMember: matchedMember ? { id: matchedMember.id, name: matchedMember.name } : null,
      replyText: `Our upcoming schedule is being updated — book your preferred trial slot here and ${coachName} will confirm with you:\n${trialUrl}`
    };
  }

  // Intent 3: Pricing / Packages
  if (/(price|pricing|rate|cost|fee|how much|rm|pack)/.test(lower)) {
    if (packages.length > 0) {
      const pkgLines = packages.slice(0, 6).map(
        (p) => `• ${p.name}: RM ${p.price}${p.session_count ? ` (${p.session_count} sessions)` : ''}`
      );
      return {
        intent: 'pricing',
        matchedMember: matchedMember ? { id: matchedMember.id, name: matchedMember.name } : null,
        replyText: `💰 ${gymName} Packages:\n\n${pkgLines.join('\n')}\n\nWant to try a class first? Book a trial here:\n${trialUrl}`
      };
    }
    return {
      intent: 'pricing',
      matchedMember: matchedMember ? { id: matchedMember.id, name: matchedMember.name } : null,
      replyText: fillTemplate(botConfig.pricingReply, vars)
    };
  }

  // Intent 4: Trial / Book
  if (/(trial|book|join|sign up|beginner|first time|2\b)/.test(lower)) {
    return {
      intent: 'trial_booking',
      matchedMember: matchedMember ? { id: matchedMember.id, name: matchedMember.name } : null,
      replyText: `Awesome! Beginners are 100% welcome at ${gymName} 🥊\n\nPick your class and lock in your trial spot in 30 seconds:\n${trialUrl}\n\nGloves are provided — just bring sportswear, water & a towel!`
    };
  }

  // Intent 5: Location / Address
  if (/(location|address|where|map|waze|parking|4\b)/.test(lower)) {
    return {
      intent: 'location',
      matchedMember: matchedMember ? { id: matchedMember.id, name: matchedMember.name } : null,
      replyText: address
        ? `📍 Find ${gymName} at:\n${address}\n\nReady to drop in? Book your spot here:\n${trialUrl}`
        : `Message ${coachName} for our exact pin! Or reserve a trial here:\n${trialUrl}`
    };
  }

  // Intent 6: Greeting / Menu
  if (/^(hi|hello|hey|yo|menu|start|help|morning|afternoon|evening)\b/.test(lower)) {
    return {
      intent: 'greeting',
      matchedMember: matchedMember ? { id: matchedMember.id, name: matchedMember.name } : null,
      replyText: fillTemplate(botConfig.greetingMessage, vars)
    };
  }

  // Fallback
  return {
    intent: 'fallback',
    matchedMember: matchedMember ? { id: matchedMember.id, name: matchedMember.name } : null,
    replyText: fillTemplate(botConfig.fallbackReply, vars)
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // 1. Meta WhatsApp Cloud API Webhook Verification (GET)
  if (req.method === 'GET') {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN || 'trackpoint_whatsapp_verify';

    if (mode === 'subscribe' && token === expectedToken) {
      return res.status(200).send(challenge);
    }
    return res.status(403).json({ error: 'Webhook verification failed' });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const proto = req.headers['x-forwarded-proto'] || 'https';
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'trackpoint.app';
    const origin = `${proto}://${host}`;

    // 2. Interactive In-App Bot Simulator Mode (works with zero Meta credentials!)
    if (body.simulate) {
      const trainerId = body.trainerId || DEFAULT_TRAINER_ID;
      const result = await generateBotReply({
        trainerId,
        senderPhone: body.from || '',
        messageText: body.text || '',
        origin
      });
      return res.status(200).json({ ok: true, simulated: true, ...result });
    }

    // 3. Real Meta WhatsApp Cloud API Webhook Event
    const entry = body?.entry?.[0];
    const change = entry?.changes?.[0]?.value;
    const incomingMsg = change?.messages?.[0];

    if (!incomingMsg || incomingMsg.type !== 'text') {
      // Acknowledge status receipts / non-text webhooks with 200 so Meta never retries
      return res.status(200).json({ ok: true, ignored: true });
    }

    const senderWaId = incomingMsg.from;
    const textBody = incomingMsg.text?.body || '';
    const trainerId = process.env.WHATSAPP_DEFAULT_TRAINER_ID || DEFAULT_TRAINER_ID;

    const reply = await generateBotReply({
      trainerId,
      senderPhone: senderWaId,
      messageText: textBody,
      origin
    });

    // Send live reply via Meta WhatsApp Cloud API if configured
    const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
    const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();

    let metaSent = false;
    if (accessToken && phoneNumberId) {
      const graphResp = await fetch(
        `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: senderWaId,
            type: 'text',
            text: { body: reply.replyText }
          })
        }
      );
      metaSent = graphResp.ok;
    }

    // Notify Coach's lock screen via TrackPoint Web Push
    await fetch(`${origin}/api/push/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        trainerId,
        title: `WhatsApp Bot: ${reply.matchedMember?.name || senderWaId} 💬`,
        body: `"${textBody.slice(0, 70)}" → Auto-replied (${reply.intent})`,
        url: '/dashboard',
        tag: `trackpoint-wa-${senderWaId}`
      })
    }).catch(() => {});

    return res.status(200).json({ ok: true, metaSent, intent: reply.intent });
  } catch (err) {
    console.error('WhatsApp webhook error:', err);
    return res.status(500).json({ error: err.message || 'Webhook processing error' });
  }
}
