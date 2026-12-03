import React, { useState, useMemo } from 'react';
import { X, MessageSquare, Send, CheckCircle2 } from 'lucide-react';
import { buildWhatsAppUrl, formatDisplayPhone } from '../lib/whatsapp';

const QUICK_PRESETS = [
  {
    id: 'gear',
    label: '🥊 Bring Sparring Gear',
    build: (s) => `Hey {name}! 🥊 Quick heads-up for ${s.title} (${s.date} at ${s.time}) — please remember to bring your shin guards, mouthguard & 16oz gloves for sparring! See you on the mats! 🔥`
  },
  {
    id: 'starting',
    label: '⏰ Class Reminder',
    build: (s) => `Hey {name}! 👋 Just a quick reminder for ${s.title} today at ${s.time} at The Backyard Muay Thai. See you soon! 🥊`
  },
  {
    id: 'update',
    label: '📢 Schedule / Coach Update',
    build: (s) => `Hey {name}! Quick update regarding ${s.title} on ${s.date} at ${s.time}: `
  }
];

export default function ClassBlastModal({ isOpen, onClose, session, clients = [] }) {
  const [messageTemplate, setMessageTemplate] = useState('');
  const [sentIds, setSentIds] = useState(new Set());

  const attendees = useMemo(() => {
    if (!session) return [];
    return (session.attendees || [])
      .filter((a) => a.status !== 'Cancelled')
      .map((a) => {
        const matched = (clients || []).find((c) => c.id === a.client_id);
        return {
          id: a.client_id,
          name: matched?.name || a.name || 'Member',
          phone: matched?.phone || a.phone || ''
        };
      });
  }, [session, clients]);

  if (!isOpen || !session) return null;

  const activeTemplate = messageTemplate || QUICK_PRESETS[0].build(session);

  const buildUrlFor = (member) => {
    if (!member.phone) return '';
    const msg = activeTemplate.replace(/{name}/g, member.name.split(' ')[0]);
    return buildWhatsAppUrl(member.phone, msg);
  };

  const nextMember = attendees.find((m) => !sentIds.has(m.id) && m.phone);

  const markSent = (id) => {
    setSentIds((prev) => new Set([...prev, id]));
  };

  return (
    <div
      className="fixed inset-0 z-[210] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-[2.5rem] p-6 sm:p-7 max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl border border-gray-150 relative animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center cursor-pointer"
        >
          <X size={17} />
        </button>

        <div className="mb-4 pr-8">
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#E6FF2B] text-[#0B4550] text-[10px] font-black uppercase tracking-wider mb-1">
            Class Roster Quick-Blast
          </span>
          <h3 className="text-xl font-black text-[#0B4550] leading-tight">{session.title}</h3>
          <p className="text-xs text-[#898A8D] font-bold mt-0.5">
            {session.date} • {session.time} • {attendees.length} Attendee{attendees.length === 1 ? '' : 's'}
          </p>
        </div>

        {/* Preset Pills */}
        <div className="flex flex-wrap gap-1.5 mb-3">
          {QUICK_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setMessageTemplate(p.build(session))}
              className="px-2.5 py-1 rounded-full bg-[#F9F7F2] hover:bg-[#0B4550] text-[#0B4550] hover:text-[#E6FF2B] border border-gray-200 text-[11px] font-black transition-all cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Message Composer */}
        <textarea
          rows={3}
          value={activeTemplate}
          onChange={(e) => setMessageTemplate(e.target.value)}
          className="w-full bg-[#F9F7F2] border border-gray-200 focus:border-[#0B4550] rounded-2xl p-3 text-xs font-semibold text-[#0B4550] outline-none resize-none mb-3"
          placeholder="Write your message... ({name} auto-fills each member's first name)"
        />

        {/* Send Next Runner */}
        {nextMember && (
          <a
            href={buildUrlFor(nextMember)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => markSent(nextMember.id)}
            className="w-full py-3 px-4 mb-4 rounded-2xl bg-[#25D366] hover:brightness-105 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md no-underline cursor-pointer"
          >
            <Send size={14} />
            <span>Send Next to {nextMember.name.split(' ')[0]} ({sentIds.size}/{attendees.length}) →</span>
          </a>
        )}

        {/* Attendee Queue */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[140px]">
          {attendees.length === 0 ? (
            <div className="py-8 text-center text-xs font-bold text-[#898A8D]">
              No attendees booked in this class yet.
            </div>
          ) : (
            attendees.map((m) => {
              const url = buildUrlFor(m);
              const isSent = sentIds.has(m.id);
              return (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[#F9F7F2] border border-gray-150"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-black text-[#0B4550] truncate flex items-center gap-1.5">
                      <span>{m.name}</span>
                      {isSent && <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />}
                    </p>
                    <p className="text-[10px] font-bold text-[#898A8D]">
                      {formatDisplayPhone(m.phone) || 'No phone number'}
                    </p>
                  </div>

                  {url ? (
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => markSent(m.id)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1 no-underline shrink-0 ${
                        isSent
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-[#25D366] text-white hover:brightness-105'
                      }`}
                    >
                      <MessageSquare size={12} /> {isSent ? 'Resend' : 'Send'}
                    </a>
                  ) : (
                    <span className="text-[10px] font-bold text-gray-400">No Phone</span>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
