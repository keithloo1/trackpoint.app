import React, { useState, useEffect } from 'react';
import { Bot, Send, Save, Sparkles, CheckCircle2, Copy, Check, DollarSign, Phone, Loader2 } from 'lucide-react';
import { mergeWhatsAppBotConfig } from '../lib/gymConfig';

const QUICK_TEST_PROMPTS = [
  { label: '👋 Hi / Menu', text: 'hi' },
  { label: '📅 Schedule', text: 'schedule' },
  { label: '💰 Pricing', text: 'price' },
  { label: '🥋 Book Trial', text: 'trial' },
  { label: '🎟️ My Credits', text: 'credits' },
  { label: '📍 Location', text: 'location' }
];

export default function WhatsAppBotStudioCard({ trainerId, whatsappBot, onSaveBotConfig }) {
  const [config, setConfig] = useState(() => mergeWhatsAppBotConfig(whatsappBot));
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  // Live Bot Simulator state
  const [simPhone, setSimPhone] = useState('');
  const [simInput, setSimInput] = useState('');
  const [simBusy, setSimBusy] = useState(false);
  const [simChat, setSimChat] = useState([
    {
      role: 'bot',
      text: 'Test your live WhatsApp Bot right here! Tap any quick button below (or type a member phone number + "credits") to see real replies powered by your live Supabase classes, packages, and members.'
    }
  ]);

  useEffect(() => {
    setConfig(mergeWhatsAppBotConfig(whatsappBot));
  }, [whatsappBot]);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://trackpoint.app';
  const webhookUrl = `${origin}/api/whatsapp/webhook`;

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveBotConfig(config);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const runSimulation = async (textOverride = null) => {
    const textToSend = (textOverride !== null ? textOverride : simInput).trim();
    if (!textToSend || simBusy) return;

    setSimChat((prev) => [...prev, { role: 'user', text: textToSend }]);
    if (textOverride === null) setSimInput('');
    setSimBusy(true);

    try {
      const resp = await fetch('/api/whatsapp/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          simulate: true,
          trainerId,
          from: simPhone.trim(),
          text: textToSend
        })
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);

      setSimChat((prev) => [
        ...prev,
        {
          role: 'bot',
          text: data.replyText || 'No reply generated.',
          meta: data.matchedMember
            ? `Matched member: ${data.matchedMember.name} • Intent: ${data.intent}`
            : `Intent: ${data.intent}`
        }
      ]);
    } catch (err) {
      setSimChat((prev) => [
        ...prev,
        {
          role: 'bot',
          text: `Simulator note: ${err.message}. (Live simulator runs on your Vercel deployment!)`
        }
      ]);
    } finally {
      setSimBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-5 md:p-8 shadow-sm border border-gray-100 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-50">
        <div>
          <h3 className="font-bold text-2xl text-[#0B4550] flex items-center gap-2">
            <Bot size={24} /> WhatsApp AI Bot Studio
          </h3>
          <p className="text-xs text-[#898A8D] font-medium mt-1">
            24/7 automated WhatsApp replies for trial leads, class schedules, pricing, and live member credit lookups via Meta Cloud API.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConfig((prev) => ({ ...prev, enabled: !prev.enabled }))}
          className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer shrink-0 ${
            config.enabled
              ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
              : 'bg-gray-100 text-[#898A8D] border border-gray-200'
          }`}
        >
          {config.enabled ? '● Bot Auto-Reply ON' : '○ Bot Auto-Reply OFF'}
        </button>
      </div>

      {/* Cost Transparency Card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-100">
          <p className="text-[10px] font-black uppercase tracking-widest text-emerald-700 flex items-center gap-1">
            <DollarSign size={12} /> Incoming Replies (24h Window)
          </p>
          <p className="text-xl font-black text-emerald-800 mt-1">RM 0 / FREE</p>
          <p className="text-[11px] text-emerald-700/80 font-medium mt-0.5">
            Meta Cloud API gives unlimited free replies whenever a lead or member messages you first.
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-[#F9F7F2] border border-gray-150">
          <p className="text-[10px] font-black uppercase tracking-widest text-[#898A8D]">
            Outbound Automated Reminders
          </p>
          <p className="text-xl font-black text-[#0B4550] mt-1">~RM 0.08 / msg</p>
          <p className="text-[11px] text-[#898A8D] font-medium mt-0.5">
            Only charged if YOU initiate a proactive broadcast/reminder outside a 24-hour chat window.
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-[#F9F7F2] border border-gray-150">
          <p className="text-[10px] font-black uppercase tracking-widest text-[#898A8D]">
            TrackPoint AI Engine Cost
          </p>
          <p className="text-xl font-black text-[#0B4550] mt-1">RM 0 / month</p>
          <p className="text-[11px] text-[#898A8D] font-medium mt-0.5">
            Smart live Supabase intent engine — zero OpenAI/token fees and zero hallucinated class times.
          </p>
        </div>
      </div>

      {/* Interactive Live Bot Simulator */}
      <div className="rounded-3xl bg-[#0B4550] text-white p-4 sm:p-5 space-y-3 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-xs font-black uppercase tracking-widest text-[#E6FF2B]">
              Live Bot Simulator (Connected to Your Real Gym Data)
            </p>
            <p className="text-[11px] text-white/75 font-medium">
              Test what prospects and members receive before connecting your Meta WhatsApp Business number.
            </p>
          </div>
          <div className="relative sm:w-56">
            <Phone size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50" />
            <input
              type="tel"
              value={simPhone}
              onChange={(e) => setSimPhone(e.target.value)}
              placeholder="Optional member phone..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white/10 border border-white/20 text-xs font-bold text-white placeholder:text-white/50 outline-none focus:border-[#E6FF2B]"
            />
          </div>
        </div>

        {/* Quick prompt chips */}
        <div className="flex flex-wrap gap-1.5">
          {QUICK_TEST_PROMPTS.map((qp) => (
            <button
              key={qp.text}
              type="button"
              disabled={simBusy}
              onClick={() => runSimulation(qp.text)}
              className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-[#E6FF2B] hover:text-[#0B4550] text-[11px] font-bold transition-all cursor-pointer disabled:opacity-50"
            >
              {qp.label}
            </button>
          ))}
        </div>

        {/* Chat transcript */}
        <div className="bg-[#072E36] rounded-2xl p-3.5 max-h-64 overflow-y-auto space-y-2.5">
          {simChat.map((m, idx) => (
            <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs whitespace-pre-line ${
                  m.role === 'user'
                    ? 'bg-[#25D366] text-[#072E36] font-bold rounded-br-sm'
                    : 'bg-white text-[#0B4550] font-medium rounded-bl-sm'
                }`}
              >
                {m.text}
                {m.meta && (
                  <p className="text-[10px] font-black text-emerald-700 mt-1.5 pt-1 border-t border-gray-100">
                    ✓ {m.meta}
                  </p>
                )}
              </div>
            </div>
          ))}
          {simBusy && (
            <div className="flex justify-start">
              <div className="bg-white/15 text-white text-xs px-3 py-2 rounded-2xl flex items-center gap-1.5">
                <Loader2 size={13} className="animate-spin" /> Typing reply...
              </div>
            </div>
          )}
        </div>

        {/* Input bar */}
        <div className="flex gap-2">
          <input
            type="text"
            value={simInput}
            onChange={(e) => setSimInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                runSimulation();
              }
            }}
            placeholder='Try typing "schedule", "price", "trial", or "credits"...'
            className="flex-1 px-4 py-2.5 rounded-xl bg-white text-[#0B4550] text-xs font-bold outline-none"
          />
          <button
            type="button"
            disabled={simBusy || !simInput.trim()}
            onClick={() => runSimulation()}
            className="px-4 py-2.5 rounded-xl bg-[#E6FF2B] text-[#0B4550] font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Send size={14} /> Send
          </button>
        </div>
      </div>

      {/* Editable Auto-Reply Templates */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="text-[#898A8D] font-bold text-xs uppercase tracking-widest mb-1.5 block">
            Welcome Menu Message
          </label>
          <textarea
            rows="4"
            value={config.greetingMessage}
            onChange={(e) => setConfig({ ...config, greetingMessage: e.target.value })}
            className="w-full bg-[#F9F7F2] border border-gray-150 rounded-2xl p-3.5 text-xs font-semibold text-[#0B4550] outline-none focus:border-[#0B4550] resize-none"
          />
        </div>
        <div>
          <label className="text-[#898A8D] font-bold text-xs uppercase tracking-widest mb-1.5 block">
            Fallback Reply (Unknown Questions)
          </label>
          <textarea
            rows="4"
            value={config.fallbackReply}
            onChange={(e) => setConfig({ ...config, fallbackReply: e.target.value })}
            className="w-full bg-[#F9F7F2] border border-gray-150 rounded-2xl p-3.5 text-xs font-semibold text-[#0B4550] outline-none focus:border-[#0B4550] resize-none"
          />
        </div>
      </div>

      {/* Meta Cloud API Connection Box */}
      <div className="p-4 rounded-2xl bg-[#F9F7F2] border border-gray-150 space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <p className="text-xs font-black text-[#0B4550] flex items-center gap-1.5">
            <CheckCircle2 size={14} className="text-emerald-600" /> Ready for Meta WhatsApp Cloud API
          </p>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(webhookUrl);
              setCopiedWebhook(true);
              setTimeout(() => setCopiedWebhook(false), 1800);
            }}
            className="text-[11px] font-black text-[#0B4550] bg-white border border-gray-200 px-3 py-1 rounded-xl flex items-center gap-1 cursor-pointer hover:bg-gray-50"
          >
            {copiedWebhook ? <Check size={12} /> : <Copy size={12} />}
            {copiedWebhook ? 'Copied Webhook URL' : 'Copy Webhook URL'}
          </button>
        </div>
        <p className="text-[11px] font-mono text-[#0B4550] break-all">{webhookUrl}</p>
        <p className="text-[11px] text-[#898A8D] font-medium">
          When you're ready to go live on a dedicated WhatsApp Business number, add <code>WHATSAPP_ACCESS_TOKEN</code>, <code>WHATSAPP_PHONE_NUMBER_ID</code>, and <code>WHATSAPP_VERIFY_TOKEN</code> to Vercel and paste the Webhook URL above into Meta Developer Console.
        </p>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="text-xs font-bold text-emerald-600 flex items-center gap-1.5">
          {savedToast && (
            <>
              <Sparkles size={14} /> WhatsApp Bot settings saved to cloud!
            </>
          )}
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="bg-[#0B4550] text-[#E6FF2B] px-5 py-3 rounded-2xl font-black text-xs shadow-sm hover:brightness-110 active:scale-95 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <Save size={15} /> {saving ? 'Saving...' : 'Save Bot Settings'}
        </button>
      </div>
    </div>
  );
}
