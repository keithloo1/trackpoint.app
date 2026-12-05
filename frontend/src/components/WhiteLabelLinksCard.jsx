import React, { useState, useEffect } from 'react';
import { Globe, Copy, Check, ExternalLink, Save, Sparkles, ShieldCheck } from 'lucide-react';
import { resolveGymBrand, sanitizeGymSlug, cleanWhatsAppDigits } from '../lib/gymConfig';

export default function WhiteLabelLinksCard({ trainerId, profile, gymBrand, onSaveBrand }) {
  const resolved = resolveGymBrand({ trainerId, profile, gymBrand });
  const [form, setForm] = useState({
    slug: resolved.slug || '',
    gymName: resolved.gymName || '',
    shortName: resolved.shortName || '',
    coachName: resolved.coachName || '',
    whatsappNumber: resolved.whatsappNumber || '',
    instagramHandle: resolved.instagramHandle || '',
    city: resolved.city || '',
    address: resolved.address || '',
    tagline: resolved.tagline || ''
  });
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');

  useEffect(() => {
    const next = resolveGymBrand({ trainerId, profile, gymBrand });
    setForm({
      slug: next.slug || '',
      gymName: next.gymName || '',
      shortName: next.shortName || '',
      coachName: next.coachName || '',
      whatsappNumber: next.whatsappNumber || '',
      instagramHandle: next.instagramHandle || '',
      city: next.city || '',
      address: next.address || '',
      tagline: next.tagline || ''
    });
  }, [trainerId, gymBrand, profile?.company_name, profile?.company_phone, profile?.company_address]);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://trackpoint.app';
  const safeSlug = sanitizeGymSlug(form.slug);
  const trialUrl = safeSlug ? `${origin}/trial/${safeSlug}` : `${origin}/trial`;
  const checkinUrl = safeSlug ? `${origin}/checkin/${safeSlug}` : `${origin}/checkin`;

  const copyLink = async (key, url) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = {
        ...form,
        slug: sanitizeGymSlug(form.slug),
        whatsappNumber: cleanWhatsAppDigits(form.whatsappNumber),
        badgeText: form.city ? `First-Timer Friendly • ${form.city}` : 'First-Timer Friendly'
      };
      await onSaveBrand(payload);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-5 md:p-8 shadow-sm border border-gray-100 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-50">
        <div>
          <h3 className="font-bold text-2xl text-[#0B4550] flex items-center gap-2">
            <Globe size={24} /> Multi-Gym White-Label & Public Links
          </h3>
          <p className="text-xs text-[#898A8D] font-medium mt-1">
            Each gym gets its own isolated Trial Booking page and Front-Desk Check-In link with custom branding.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full self-start sm:self-center">
          <ShieldCheck size={13} /> Tenant Isolated
        </span>
      </div>

      {/* Live Public URLs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="p-4 rounded-2xl bg-[#F9F7F2] border border-gray-150 space-y-2">
          <p className="text-[10px] font-black uppercase tracking-widest text-[#898A8D]">
            IG Bio Trial Booking Link
          </p>
          <p className="text-xs font-bold text-[#0B4550] break-all">{trialUrl}</p>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => copyLink('trial', trialUrl)}
              className="px-3 py-1.5 rounded-xl bg-[#0B4550] text-[#E6FF2B] text-[11px] font-black flex items-center gap-1.5 cursor-pointer"
            >
              {copiedKey === 'trial' ? <Check size={13} /> : <Copy size={13} />}
              {copiedKey === 'trial' ? 'Copied!' : 'Copy Link'}
            </button>
            <a
              href={trialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-xl bg-white border border-gray-200 text-[#0B4550] text-[11px] font-bold flex items-center gap-1 no-underline hover:bg-gray-50"
            >
              Preview <ExternalLink size={12} />
            </a>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#F9F7F2] border border-gray-150 space-y-2">
          <p className="text-[10px] font-black uppercase tracking-widest text-[#898A8D]">
            Front-Desk QR Check-In Link
          </p>
          <p className="text-xs font-bold text-[#0B4550] break-all">{checkinUrl}</p>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => copyLink('checkin', checkinUrl)}
              className="px-3 py-1.5 rounded-xl bg-[#0B4550] text-[#E6FF2B] text-[11px] font-black flex items-center gap-1.5 cursor-pointer"
            >
              {copiedKey === 'checkin' ? <Check size={13} /> : <Copy size={13} />}
              {copiedKey === 'checkin' ? 'Copied!' : 'Copy Link'}
            </button>
            <a
              href={checkinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-xl bg-white border border-gray-200 text-[#0B4550] text-[11px] font-bold flex items-center gap-1 no-underline hover:bg-gray-50"
            >
              Preview <ExternalLink size={12} />
            </a>
          </div>
        </div>
      </div>

      {/* Editable White-Label Brand Fields */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="text-[#898A8D] font-bold text-xs uppercase tracking-widest mb-1.5 block">
            Custom Gym URL Slug
          </label>
          <input
            type="text"
            value={form.slug}
            onChange={(e) => setForm({ ...form, slug: e.target.value })}
            placeholder="e.g. bkyd or iron-boxing"
            className="w-full bg-[#F9F7F2] border border-gray-150 rounded-2xl py-3 px-4 font-semibold text-sm text-[#0B4550] outline-none focus:border-[#0B4550]"
          />
        </div>
        <div>
          <label className="text-[#898A8D] font-bold text-xs uppercase tracking-widest mb-1.5 block">
            Short Gym Code / Badge
          </label>
          <input
            type="text"
            value={form.shortName}
            onChange={(e) => setForm({ ...form, shortName: e.target.value })}
            placeholder="e.g. BKYD"
            className="w-full bg-[#F9F7F2] border border-gray-150 rounded-2xl py-3 px-4 font-semibold text-sm text-[#0B4550] outline-none focus:border-[#0B4550]"
          />
        </div>
        <div>
          <label className="text-[#898A8D] font-bold text-xs uppercase tracking-widest mb-1.5 block">
            WhatsApp Number (for Trial Confirmations)
          </label>
          <input
            type="tel"
            value={form.whatsappNumber}
            onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
            placeholder="e.g. 60142279216"
            className="w-full bg-[#F9F7F2] border border-gray-150 rounded-2xl py-3 px-4 font-semibold text-sm text-[#0B4550] outline-none focus:border-[#0B4550]"
          />
        </div>
        <div>
          <label className="text-[#898A8D] font-bold text-xs uppercase tracking-widest mb-1.5 block">
            Instagram Handle
          </label>
          <input
            type="text"
            value={form.instagramHandle}
            onChange={(e) => setForm({ ...form, instagramHandle: e.target.value })}
            placeholder="e.g. @thebackyardmy"
            className="w-full bg-[#F9F7F2] border border-gray-150 rounded-2xl py-3 px-4 font-semibold text-sm text-[#0B4550] outline-none focus:border-[#0B4550]"
          />
        </div>
        <div>
          <label className="text-[#898A8D] font-bold text-xs uppercase tracking-widest mb-1.5 block">
            Head Coach Display Name
          </label>
          <input
            type="text"
            value={form.coachName}
            onChange={(e) => setForm({ ...form, coachName: e.target.value })}
            placeholder="e.g. Coach Keith"
            className="w-full bg-[#F9F7F2] border border-gray-150 rounded-2xl py-3 px-4 font-semibold text-sm text-[#0B4550] outline-none focus:border-[#0B4550]"
          />
        </div>
        <div>
          <label className="text-[#898A8D] font-bold text-xs uppercase tracking-widest mb-1.5 block">
            Neighborhood / City
          </label>
          <input
            type="text"
            value={form.city}
            onChange={(e) => setForm({ ...form, city: e.target.value })}
            placeholder="e.g. Bukit Jalil"
            className="w-full bg-[#F9F7F2] border border-gray-150 rounded-2xl py-3 px-4 font-semibold text-sm text-[#0B4550] outline-none focus:border-[#0B4550]"
          />
        </div>
      </div>

      <div>
        <label className="text-[#898A8D] font-bold text-xs uppercase tracking-widest mb-1.5 block">
          Public Trial Page Headline Tagline
        </label>
        <input
          type="text"
          value={form.tagline}
          onChange={(e) => setForm({ ...form, tagline: e.target.value })}
          placeholder="Book your trial class in 30 seconds. No experience needed!"
          className="w-full bg-[#F9F7F2] border border-gray-150 rounded-2xl py-3 px-4 font-semibold text-sm text-[#0B4550] outline-none focus:border-[#0B4550]"
        />
      </div>

      <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
        <div className="text-xs font-bold text-emerald-600 flex items-center gap-1.5">
          {savedToast && (
            <>
              <Sparkles size={14} /> White-label brand & links saved to cloud!
            </>
          )}
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="bg-[#0B4550] text-[#E6FF2B] px-5 py-3 rounded-2xl font-black text-xs shadow-sm hover:brightness-110 active:scale-95 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <Save size={15} /> {saving ? 'Saving...' : 'Save White-Label Brand'}
        </button>
      </div>
    </div>
  );
}
