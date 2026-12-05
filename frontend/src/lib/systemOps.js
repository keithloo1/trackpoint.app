import { supabase } from '../supabaseClient';

export const SYSTEM_OPS_EMAIL = 'system_ops@trackpoint.app';
export const DEFAULT_TRAINER_ID = 'dc8eaec3-1faf-475b-8c00-a4be684e278e';

export const DEFAULT_SYSTEM_OPS = {
  announcements: [],
  expenses: [],
  coachRates: {},
  whatsappTemplates: null,
  pushSubscriptions: [],
  gymBrand: null,
  whatsappBot: null
};

export const isSystemClient = (client) => {
  if (!client) return false;
  return (
    client.email === 'system_settings@trackpoint.app' ||
    client.email === 'system_notes@trackpoint.app' ||
    client.email === SYSTEM_OPS_EMAIL
  );
};

export const parseSystemOps = (rawNotes) => {
  if (!rawNotes) return { ...DEFAULT_SYSTEM_OPS };
  try {
    const parsed = JSON.parse(rawNotes);
    if (parsed && typeof parsed === 'object') {
      return {
        announcements: Array.isArray(parsed.announcements) ? parsed.announcements : [],
        expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
        coachRates: parsed.coachRates && typeof parsed.coachRates === 'object' ? parsed.coachRates : {},
        whatsappTemplates:
          parsed.whatsappTemplates && typeof parsed.whatsappTemplates === 'object'
            ? parsed.whatsappTemplates
            : null,
        pushSubscriptions: Array.isArray(parsed.pushSubscriptions) ? parsed.pushSubscriptions : [],
        gymBrand: parsed.gymBrand && typeof parsed.gymBrand === 'object' ? parsed.gymBrand : null,
        whatsappBot: parsed.whatsappBot && typeof parsed.whatsappBot === 'object' ? parsed.whatsappBot : null
      };
    }
  } catch (e) {}
  return { ...DEFAULT_SYSTEM_OPS };
};

export const fetchSystemOpsFromCloud = async (trainerId = null) => {
  try {
    let targetTrainerId = trainerId;
    if (!targetTrainerId) {
      const { data: authData } = await supabase.auth.getUser();
      targetTrainerId = authData?.user?.id || DEFAULT_TRAINER_ID;
    }

    const { data } = await supabase
      .from('clients')
      .select('id, trainer_id, notes')
      .eq('email', SYSTEM_OPS_EMAIL)
      .eq('trainer_id', targetTrainerId)
      .limit(1);

    if (data && data[0]) {
      return { id: data[0].id, trainerId: targetTrainerId, ops: parseSystemOps(data[0].notes) };
    }
    return { id: null, trainerId: targetTrainerId, ops: { ...DEFAULT_SYSTEM_OPS } };
  } catch (err) {
    console.error('Error fetching system ops:', err);
    return { id: null, trainerId: trainerId || DEFAULT_TRAINER_ID, ops: { ...DEFAULT_SYSTEM_OPS } };
  }
};

export const saveSystemOpsToCloud = async (updatedOps, existingId = null, trainerId = null) => {
  try {
    let targetTrainerId = trainerId;
    if (!targetTrainerId) {
      const { data: authData } = await supabase.auth.getUser();
      targetTrainerId = authData?.user?.id || DEFAULT_TRAINER_ID;
    }

    let targetId = existingId;
    if (!targetId) {
      const { data: existing } = await supabase
        .from('clients')
        .select('id')
        .eq('email', SYSTEM_OPS_EMAIL)
        .eq('trainer_id', targetTrainerId)
        .limit(1);
      if (existing && existing[0]) {
        targetId = existing[0].id;
      }
    }

    const payloadStr = JSON.stringify(updatedOps);

    if (targetId) {
      await supabase
        .from('clients')
        .update({ notes: payloadStr })
        .eq('id', targetId)
        .eq('trainer_id', targetTrainerId);
      return targetId;
    }

    const { data: ins } = await supabase
      .from('clients')
      .insert([
        {
          trainer_id: targetTrainerId,
          name: '__SYSTEM_OPS__',
          email: SYSTEM_OPS_EMAIL,
          phone: '00000000',
          notes: payloadStr,
          package: 'System',
          status: 'Active',
          initial_package: 0,
          remaining_package: 0,
          used_sessions: 0,
          unlimited: true
        }
      ])
      .select('id');

    return ins && ins[0] ? ins[0].id : null;
  } catch (err) {
    console.error('Error saving system ops:', err);
    return existingId;
  }
};

// Resolve a public /trial/:slug or /checkin/:slug to a specific gym's trainer_id, profile, and systemOps
export const resolvePublicGym = async (rawSlug = '') => {
  const cleanSlug = String(rawSlug || '').trim().toLowerCase();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanSlug);

  let trainerId = DEFAULT_TRAINER_ID;
  let matchedOps = { ...DEFAULT_SYSTEM_OPS };

  try {
    if (!cleanSlug || cleanSlug === 'bkyd' || cleanSlug === 'thebackyard') {
      trainerId = DEFAULT_TRAINER_ID;
      const { ops } = await fetchSystemOpsFromCloud(trainerId);
      matchedOps = ops;
    } else if (isUuid) {
      trainerId = cleanSlug;
      const { ops } = await fetchSystemOpsFromCloud(trainerId);
      matchedOps = ops;
    } else {
      const { data: opsRows } = await supabase
        .from('clients')
        .select('id, trainer_id, notes')
        .eq('email', SYSTEM_OPS_EMAIL);

      const matchedRow = (opsRows || []).find((row) => {
        const parsed = parseSystemOps(row.notes);
        return parsed.gymBrand?.slug && parsed.gymBrand.slug.toLowerCase() === cleanSlug;
      });

      if (matchedRow) {
        trainerId = matchedRow.trainer_id;
        matchedOps = parseSystemOps(matchedRow.notes);
      } else {
        // Fallback: match against profiles.company_name slugified
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, company_name, full_name, company_phone, company_address, company_logo');
        const matchedProfile = (profiles || []).find((p) => {
          const slugified = String(p.company_name || '')
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9-]+/g, '-')
            .replace(/^-+|-+$/g, '');
          return slugified && slugified === cleanSlug;
        });
        if (matchedProfile) {
          trainerId = matchedProfile.id;
          const { ops } = await fetchSystemOpsFromCloud(trainerId);
          matchedOps = ops;
        } else {
          return { notFound: true, trainerId: null, profile: null, ops: { ...DEFAULT_SYSTEM_OPS } };
        }
      }
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('id, full_name, company_name, company_phone, company_email, company_address, company_logo')
      .eq('id', trainerId)
      .maybeSingle();

    return { notFound: false, trainerId, profile: profile || null, ops: matchedOps };
  } catch (err) {
    console.error('Error resolving public gym:', err);
    return { notFound: false, trainerId: DEFAULT_TRAINER_ID, profile: null, ops: { ...DEFAULT_SYSTEM_OPS } };
  }
};

export const getActiveAnnouncements = (announcements = []) => {
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return (announcements || []).filter((a) => {
    if (!a || !a.title) return false;
    if (a.expiresAt && a.expiresAt < todayStr) return false;
    return true;
  });
};

export const upsertPushSubscriptionInList = (list = [], subJson, trainerId, deviceLabel = 'Coach Device') => {
  if (!subJson || !subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
    return Array.isArray(list) ? list : [];
  }
  const filtered = (Array.isArray(list) ? list : []).filter(
    (item) => item && item.endpoint && item.endpoint !== subJson.endpoint
  );
  return [
    ...filtered,
    {
      endpoint: subJson.endpoint,
      keys: {
        p256dh: subJson.keys.p256dh,
        auth: subJson.keys.auth
      },
      trainer_id: trainerId || DEFAULT_TRAINER_ID,
      deviceLabel: deviceLabel || 'Coach Device',
      updatedAt: new Date().toISOString()
    }
  ];
};

export const removePushSubscriptionFromList = (list = [], endpoint) => {
  if (!endpoint) return Array.isArray(list) ? list : [];
  return (Array.isArray(list) ? list : []).filter((item) => item && item.endpoint !== endpoint);
};
