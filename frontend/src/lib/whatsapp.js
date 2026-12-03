/**
 * WhatsApp Helper Utilities & Templates for TrackPoint
 * Handles Malaysian phone normalization, template interpolation, and direct wa.me link generation.
 */

export const normalizeMalaysianPhone = (phone) => {
  if (!phone) return '';
  // Strip all non-digit characters
  let digits = String(phone).replace(/\D/g, '');
  if (!digits) return '';

  // If starts with 0 (e.g. 0123456789 or 0142279216), replace leading 0 with 60 -> 60123456789
  if (digits.startsWith('0')) {
    digits = '60' + digits.slice(1);
  } else if (!digits.startsWith('60') && (digits.length === 9 || digits.length === 10)) {
    // If entered without country code (e.g. 123456789), prepend 60
    digits = '60' + digits;
  }
  return digits;
};

export const formatDisplayPhone = (phone) => {
  if (!phone) return '';
  const normalized = normalizeMalaysianPhone(phone);
  if (normalized.startsWith('60') && normalized.length >= 11) {
    // Format as +60 12-345 6789
    return `+60 ${normalized.slice(2, 4)}-${normalized.slice(4, 7)} ${normalized.slice(7)}`;
  }
  return phone;
};

export const buildWhatsAppUrl = (phone, text) => {
  const normalized = normalizeMalaysianPhone(phone);
  if (!normalized) return '';
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text || '')}`;
};

export const DEFAULT_WHATSAPP_TEMPLATES = {
  session_reminder: `Hi {name}! 👋 Just a quick reminder for your {session} on {date} at {time}{location}. Looking forward to training! Let me know if you need any adjustments. 💪`,
  booking_confirmation: `Hi {name}! 🥊 Your {session} is confirmed for {date} at {time}{location}. See you at the gym!`,
  low_package: `Hi {name}! 👋 Great work in your sessions recently! Just a heads up that you have {sessions_left} session(s) left in your {package}. Would you like to renew for your next pack so you keep your preferred slot?{payment_info}`,
  membership_expiry: `Hi {name}! 👋 Your gym membership expires on {expiry_date} ({days_left} day(s) left). If you'd like to renew, let me know or transfer to:{payment_info}\nLet's keep the momentum going! 🔥`,
  workout_summary: `🥊 Workout Summary — {date} ({name})\n📌 {title}\n\n{content}\n\nAwesome energy today! Hydrate well and recover strong! 💥`,
  payment_receipt: `Hi {name}! 🎉 Thank you for your payment of RM {amount} for {package} on {date}. Your account has been credited. Let's crush your fitness goals! 🚀`,
  inactivity_checkin: `Hey {name}! 👋 Haven't seen you at {gym_name} in a while—hope everything is going well! When are we getting back to the grind? Let me know what day works for you this week! 🥊`,
  birthday: `Happy Birthday {name}! 🎂 Wishing you strength, health and happiness from {gym_name}! Enjoy your special day! 🎉`,
  portal_invite: `Hey {name}! 🥊 Welcome to The Backyard Muay Thai (BKYD)!\n\nHere is your personal link to your BKYD app:\n{portal_link}\n\nUse it to:\n✓ Check your remaining PT & Group sessions\n✓ Book upcoming classes with 1 tap\n✓ Self check-in when you arrive at the gym\n✓ Track your workouts and personal bests\n\nBookmark it or tap 'Add to Home Screen' on your phone so it's always ready! See you on the mats! 🔥`,
  wrapped_2026: `Hey {name}! 🔥 Your 2026 BKYD Wrapped is LIVE!\n\nSee your total sessions, hours on the mats, longest streak, fighter persona & grab your shareable Instagram Story card:\n{portal_link}\n\nDon't forget to tag @thebackyardmy if you post it to your story! 🥊✨`,
  custom: `Hi {name}! 👋 `
};

export const TEMPLATE_LABELS = {
  session_reminder: 'Session Reminder',
  booking_confirmation: 'Booking Confirmed',
  low_package: 'Package Renewal',
  membership_expiry: 'Membership Expiry',
  workout_summary: 'Workout Summary',
  payment_receipt: 'Payment Receipt',
  inactivity_checkin: 'Inactivity Check-in',
  birthday: 'Birthday Wish',
  portal_invite: 'BKYD Portal Invite',
  wrapped_2026: 'BKYD Wrapped 2026',
  custom: 'Custom Message'
};

export const generateWhatsAppMessage = (type, data = {}, customTemplates = {}) => {
  const template = customTemplates[type] || DEFAULT_WHATSAPP_TEMPLATES[type] || DEFAULT_WHATSAPP_TEMPLATES.custom;

  const clientName = data.client?.name || data.name || 'there';
  const sessionName = data.session?.title || data.sessionName || 'Session';
  const dateStr = data.date || data.session?.date || 'today';
  const timeStr = data.time || data.session?.time || '';
  const rawLoc = data.location || data.session?.location || '';
  const locStr = rawLoc ? ` (${rawLoc.split(' | ')[0]})` : '';
  const sessionsLeft = data.sessions_left !== undefined ? data.sessions_left : (data.client?.remaining_package ?? 0);
  const pkgName = data.package || data.client?.package || 'Session Pack';
  const expiryDate = data.expiry_date || data.client?.expiry || '';
  const daysLeft = data.days_left !== undefined ? data.days_left : '';
  const amountStr = data.amount !== undefined ? Number(data.amount).toFixed(2) : '0.00';
  const workoutTitle = data.workout?.title || data.title || 'Workout Log';
  const workoutContent = data.workout?.content || data.content || '';
  const gymName = data.gym_name || 'The Backyard Muay Thai';
  const portalLink = data.portal_link || data.portalLink || (data.client?.id ? `${window.location.origin}/client/${data.client.id}` : '');

  let paymentInfo = '';
  if (data.bank_name && data.bank_account_number) {
    paymentInfo = `\n\n💳 Bank Transfer Details:\n• Bank: ${data.bank_name}\n• Acc Name: ${data.bank_account_name || gymName}\n• Acc No: ${data.bank_account_number}`;
  }

  let text = template
    .replace(/{name}/g, clientName)
    .replace(/{session}/g, sessionName)
    .replace(/{date}/g, dateStr)
    .replace(/{time}/g, timeStr)
    .replace(/{location}/g, locStr)
    .replace(/{sessions_left}/g, String(sessionsLeft))
    .replace(/{package}/g, pkgName)
    .replace(/{expiry_date}/g, expiryDate)
    .replace(/{days_left}/g, String(daysLeft))
    .replace(/{amount}/g, amountStr)
    .replace(/{title}/g, workoutTitle)
    .replace(/{content}/g, workoutContent)
    .replace(/{gym_name}/g, gymName)
    .replace(/{portal_link}/g, portalLink)
    .replace(/{payment_info}/g, paymentInfo);

  return text;
};
