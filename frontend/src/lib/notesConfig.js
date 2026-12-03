export const NOTE_CATEGORIES = [
  { id: 'coaching', label: 'Class / Drills', emoji: '🥊', pill: 'bg-[#0B4550]/10 text-[#0B4550] border-[#0B4550]/15' },
  { id: 'client', label: 'Client / PT', emoji: '👤', pill: 'bg-sky-50 text-sky-800 border-sky-200' },
  { id: 'gym_ops', label: 'Gym Ops', emoji: '🔧', pill: 'bg-amber-50 text-amber-800 border-amber-200' },
  { id: 'marketing', label: 'Content / Ideas', emoji: '📱', pill: 'bg-purple-50 text-purple-800 border-purple-200' },
  { id: 'personal', label: 'Personal / Admin', emoji: '📌', pill: 'bg-emerald-50 text-emerald-800 border-emerald-200' }
];

export const NOTE_COLORS = [
  { id: 'white', label: 'Default', cardBg: 'bg-white', swatch: '#FFFFFF', border: 'border-gray-150' },
  { id: 'cream', label: 'Warm', cardBg: 'bg-[#FFFDF4]', swatch: '#FEF3C7', border: 'border-amber-200/70' },
  { id: 'lime', label: 'BKYD Lime', cardBg: 'bg-[#F8FFE5]', swatch: '#E6FF2B', border: 'border-lime-300/70' },
  { id: 'sky', label: 'Sky', cardBg: 'bg-[#F2FAFF]', swatch: '#BAE6FD', border: 'border-sky-200/70' },
  { id: 'rose', label: 'Urgent', cardBg: 'bg-[#FFF5F7]', swatch: '#FECDD3', border: 'border-rose-200/70' },
  { id: 'lavender', label: 'Ideas', cardBg: 'bg-[#F8F5FF]', swatch: '#DDD6FE', border: 'border-purple-200/70' }
];

export const NOTE_TEMPLATES = [
  {
    id: 'class_plan',
    label: '🥊 Class / Padwork Plan',
    category: 'coaching',
    color: 'lime',
    title: 'Class Plan — ',
    body: `WARM-UP (10 min):\n• Shadowboxing + skipping / dynamic mobility\n\nTECHNIQUE FOCUS:\n• \n\nPADWORK COMBOS:\n1. \n2. \n3. \n\nCONDITIONING / FINISHER:\n• `,
    checklist: []
  },
  {
    id: 'client_injury',
    label: '🩺 Client Injury / Focus',
    category: 'client',
    color: 'rose',
    title: 'Client Focus & Health — ',
    body: `INJURY / SENSITIVE AREA:\n• \n\nAVOID / MODIFICATIONS:\n• \n\nTECHNIQUE PRIORITIES:\n• \n\nNEXT SESSION GOAL:\n• `,
    checklist: []
  },
  {
    id: 'lead_followup',
    label: '💬 Lead / Trial Follow-Up',
    category: 'client',
    color: 'sky',
    title: 'Trial Follow-Up — ',
    body: `GOAL / EXPERIENCE:\n• \n\nPACKAGE INTEREST:\n• \n\nNOTES FROM TRIAL:\n• \n\nNEXT TOUCHPOINT:\n• `,
    checklist: [
      { id: 'chk-1', text: 'Send post-trial WhatsApp check-in', done: false },
      { id: 'chk-2', text: 'Share BKYD package options & schedule', done: false },
      { id: 'chk-3', text: 'Book 2nd session / convert to member', done: false }
    ]
  },
  {
    id: 'gym_ops',
    label: '🔧 Gym Ops / Restock',
    category: 'gym_ops',
    color: 'cream',
    title: 'Gym Restock & Maintenance',
    body: '',
    checklist: [
      { id: 'chk-1', text: 'Inspect gloves, shin guards & Thai pads', done: false },
      { id: 'chk-2', text: 'Disinfect mats & wipe heavy bags', done: false },
      { id: 'chk-3', text: 'Restock hand wraps / water / tape', done: false },
      { id: 'chk-4', text: 'Check AC & front-desk QR stand', done: false }
    ]
  }
];

export const getCategoryMeta = (catId) => {
  return NOTE_CATEGORIES.find((c) => c.id === catId) || null;
};

export const getColorMeta = (colorId) => {
  return NOTE_COLORS.find((c) => c.id === colorId) || NOTE_COLORS[0];
};

export const addDaysToDateStr = (baseDateStr, daysToAdd) => {
  const base = baseDateStr ? new Date(`${baseDateStr}T00:00:00`) : new Date();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = base < today ? today : base;
  start.setDate(start.getDate() + daysToAdd);
  const y = start.getFullYear();
  const m = String(start.getMonth() + 1).padStart(2, '0');
  const d = String(start.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const formatNoteForWhatsApp = (note) => {
  const parts = [];
  if (note.title) parts.push(`*${note.title}*`);
  if (note.body && note.body.trim()) parts.push(note.body.trim());
  if (Array.isArray(note.checklist) && note.checklist.length > 0) {
    const items = note.checklist.map((item) => `${item.done ? '✅' : '⬜'} ${item.text}`).join('\n');
    parts.push(items);
  }
  return parts.join('\n\n');
};
