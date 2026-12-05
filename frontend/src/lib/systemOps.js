import { supabase } from '../supabaseClient';

export const SYSTEM_OPS_EMAIL = 'system_ops@trackpoint.app';
export const DEFAULT_TRAINER_ID = 'dc8eaec3-1faf-475b-8c00-a4be684e278e';

export const DEFAULT_SYSTEM_OPS = {
  announcements: [],
  expenses: [],
  coachRates: {},
  whatsappTemplates: null,
  pushSubscriptions: []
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
        pushSubscriptions: Array.isArray(parsed.pushSubscriptions) ? parsed.pushSubscriptions : []
      };
    }
  } catch (e) {}
  return { ...DEFAULT_SYSTEM_OPS };
};

export const fetchSystemOpsFromCloud = async () => {
  try {
    const { data } = await supabase
      .from('clients')
      .select('id, notes')
      .eq('email', SYSTEM_OPS_EMAIL)
      .limit(1);

    if (data && data[0]) {
      return { id: data[0].id, ops: parseSystemOps(data[0].notes) };
    }
    return { id: null, ops: { ...DEFAULT_SYSTEM_OPS } };
  } catch (err) {
    console.error('Error fetching system ops:', err);
    return { id: null, ops: { ...DEFAULT_SYSTEM_OPS } };
  }
};

export const saveSystemOpsToCloud = async (updatedOps, existingId = null) => {
  try {
    let targetId = existingId;
    if (!targetId) {
      const { data: existing } = await supabase
        .from('clients')
        .select('id')
        .eq('email', SYSTEM_OPS_EMAIL)
        .limit(1);
      if (existing && existing[0]) {
        targetId = existing[0].id;
      }
    }

    const payloadStr = JSON.stringify(updatedOps);

    if (targetId) {
      await supabase.from('clients').update({ notes: payloadStr }).eq('id', targetId);
      return targetId;
    }

    const { data: authData } = await supabase.auth.getUser();
    const trainerId = authData?.user?.id || DEFAULT_TRAINER_ID;

    const { data: ins } = await supabase
      .from('clients')
      .insert([
        {
          trainer_id: trainerId,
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
