import { DEFAULT_TRAINER_ID } from './systemOps';

export const BKYD_DEFAULT_BRAND = {
  slug: 'bkyd',
  gymName: 'The Backyard Muay Thai',
  shortName: 'BKYD',
  coachName: 'Coach Keith',
  whatsappNumber: '60142279216',
  instagramHandle: '@thebackyardmy',
  address: '6-1-1, Jalan Jalil Perkasa 14 (Bukit Jalil)',
  city: 'Bukit Jalil',
  tagline: 'Book your trial class in 30 seconds. No experience needed — gloves provided!',
  logoUrl: '/bkyd-logo.png',
  badgeText: 'First-Timer Friendly • Bukit Jalil',
  whatToBring: [
    'Comfortable sportswear, water bottle & small towel',
    'Boxing gloves & shin guards are provided for your trial!'
  ]
};

export const GENERIC_DEFAULT_BRAND = {
  slug: '',
  gymName: 'My Fitness Studio',
  shortName: 'Studio',
  coachName: 'Head Coach',
  whatsappNumber: '',
  instagramHandle: '',
  address: '',
  city: '',
  tagline: 'Book your trial class in 30 seconds. All levels welcome!',
  logoUrl: '',
  badgeText: 'First-Timer Friendly',
  whatToBring: [
    'Comfortable sportswear, water bottle & small towel',
    'Arrive 10 minutes early for quick intro & warm-up'
  ]
};

export const DEFAULT_WHATSAPP_BOT_CONFIG = {
  enabled: false,
  autoReplyNewLeads: true,
  autoLookupMemberCredits: true,
  notifyCoachOnMessage: true,
  greetingMessage:
    'Hey! Thanks for messaging {{gymName}} 🥊 Reply with:\n1️⃣ "SCHEDULE" to see upcoming classes\n2️⃣ "TRIAL" to book a first-timer trial\n3️⃣ "CREDITS" to check your remaining sessions\n4️⃣ "LOCATION" for our gym address',
  pricingReply:
    'We offer flexible drop-in, class packs, and unlimited monthly memberships! Book a first-timer trial here and we will walk you through the best option: {{trialUrl}}',
  fallbackReply:
    'Got your message! {{coachName}} will get back to you shortly. In the meantime you can book a trial slot here: {{trialUrl}}'
};

export function sanitizeGymSlug(raw = '') {
  return String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function cleanWhatsAppDigits(raw = '') {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `60${digits.slice(1)}`;
  return digits;
}

export function resolveGymBrand({ trainerId, profile = null, gymBrand = null } = {}) {
  const isBkyd = !trainerId || trainerId === DEFAULT_TRAINER_ID;
  const base = isBkyd ? BKYD_DEFAULT_BRAND : GENERIC_DEFAULT_BRAND;
  const saved = gymBrand && typeof gymBrand === 'object' ? gymBrand : {};

  const gymName =
    saved.gymName ||
    profile?.company_name ||
    base.gymName;

  const shortName =
    saved.shortName ||
    (isBkyd
      ? BKYD_DEFAULT_BRAND.shortName
      : gymName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 3)
          .map((w) => w[0])
          .join('')
          .toUpperCase() || 'GYM');

  const coachName =
    saved.coachName ||
    (profile?.full_name ? (profile.full_name.toLowerCase().startsWith('coach') ? profile.full_name : `Coach ${profile.full_name.split(' ')[0]}`) : base.coachName);

  const whatsappNumber =
    cleanWhatsAppDigits(saved.whatsappNumber || profile?.company_phone || profile?.phone || base.whatsappNumber);

  const instagramHandle = saved.instagramHandle || base.instagramHandle || '';
  const address = saved.address || profile?.company_address || base.address || '';
  const city = saved.city || base.city || '';
  const logoUrl = saved.logoUrl || profile?.company_logo || base.logoUrl || '';
  const slug = sanitizeGymSlug(saved.slug || (isBkyd ? 'bkyd' : sanitizeGymSlug(gymName)));

  return {
    ...base,
    ...saved,
    slug,
    gymName,
    shortName,
    coachName,
    whatsappNumber,
    instagramHandle,
    address,
    city,
    logoUrl,
    tagline: saved.tagline || base.tagline,
    badgeText: saved.badgeText || (city ? `First-Timer Friendly • ${city}` : base.badgeText),
    whatToBring:
      Array.isArray(saved.whatToBring) && saved.whatToBring.length > 0
        ? saved.whatToBring
        : base.whatToBring
  };
}

export function mergeWhatsAppBotConfig(saved = null) {
  return {
    ...DEFAULT_WHATSAPP_BOT_CONFIG,
    ...(saved && typeof saved === 'object' ? saved : {})
  };
}
