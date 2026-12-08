import React from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Flame, X, Award } from 'lucide-react';

const formatNiceExpiry = (expiryStr) => {
  if (!expiryStr) return null;
  const parts = String(expiryStr).split('-');
  if (parts.length !== 3) return String(expiryStr);
  const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  if (Number.isNaN(d.getTime())) return String(expiryStr);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
};

export default function CheckInStampModal({
  checkInData,
  onClose
}) {
  if (!checkInData) return null;

  const title = String(checkInData.title || 'Training Session');
  const time = String(checkInData.time || '');
  const memberName = String(checkInData.memberName || 'Fighter');
  const gymName = String(checkInData.gymName || 'The Backyard Muay Thai');
  const mode = checkInData.mode || 'confirmed_scheduled';
  const isUnlimited = Boolean(checkInData.isUnlimited);
  const remaining = Number.isFinite(Number(checkInData.remaining)) ? Math.max(0, Number(checkInData.remaining)) : 0;
  const used = Number.isFinite(Number(checkInData.used)) ? Math.max(0, Number(checkInData.used)) : 1;
  const total = Number.isFinite(Number(checkInData.total)) ? Number(checkInData.total) : (used + remaining || 10);
  const expiry = checkInData.expiry || null;
  const daysLeft = checkInData.daysLeft !== undefined && checkInData.daysLeft !== null && Number.isFinite(Number(checkInData.daysLeft))
    ? Number(checkInData.daysLeft)
    : null;

  const firstName = memberName.trim().split(/\s+/)[0] || 'Fighter';
  const gymBadgeWord = gymName.trim().split(/\s+/)[0] || 'BKYD';
  const prettyExpiry = formatNiceExpiry(expiry);

  // Build visual stamp card grid (safe finite integer between 1 and 12)
  const rawSlots = isUnlimited ? 8 : (total > 0 ? total : Math.max(1, used + remaining));
  const totalSlots = Math.max(1, Math.min(12, Math.round(rawSlots) || 10));
  const stampedCount = isUnlimited
    ? Math.max(1, ((Math.max(1, Math.round(used)) - 1) % totalSlots) + 1)
    : Math.min(totalSlots, Math.max(1, totalSlots - Math.max(0, Math.round(remaining))));
  const newestStampIndex = stampedCount - 1;

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] bg-[#062329]/88 flex items-center justify-center p-4 animate-in fade-in duration-200 overflow-y-auto"
      onClick={onClose}
    >
      <style>{`
        @keyframes stampCardEnter {
          0% { transform: scale(0.9) translateY(16px); opacity: 0; }
          100% { transform: scale(1) translateY(0); opacity: 1; }
        }
        @keyframes stampSlam {
          0% { transform: scale(2.6) rotate(-20deg); opacity: 0; }
          60% { transform: scale(0.92) rotate(-6deg); opacity: 1; }
          80% { transform: scale(1.05) rotate(-9deg); opacity: 1; }
          100% { transform: scale(1) rotate(-8deg); opacity: 1; }
        }
        @keyframes slotPop {
          0% { transform: scale(2.1) rotate(-16deg); opacity: 0; }
          65% { transform: scale(0.92) rotate(4deg); opacity: 1; }
          100% { transform: scale(1) rotate(0deg); opacity: 1; }
        }
        @keyframes confettiFloat {
          0% { transform: translateY(0) scale(0.5); opacity: 0; }
          25% { opacity: 1; }
          100% { transform: translateY(-44px) scale(1.1); opacity: 0; }
        }
        .stamp-card-enter {
          animation: stampCardEnter 0.32s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .rubber-stamp-slam {
          animation: stampSlam 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.16s both;
        }
        .slot-stamp-pop {
          animation: slotPop 0.5s cubic-bezier(0.22, 1, 0.36, 1) 0.3s both;
        }
        .confetti-dot {
          animation: confettiFloat 1.4s ease-out 0.24s both;
        }
      `}</style>

      <div
        className="stamp-card-enter w-full max-w-sm bg-white rounded-[2.5rem] shadow-2xl overflow-hidden relative border border-white/20 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 z-20 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <X size={16} />
        </button>

        {/* TOP TICKET HEADER WITH RUBBER STAMP SLAM */}
        <div className="bg-gradient-to-br from-[#072E36] via-[#0B4550] to-[#0E5968] text-white px-6 pt-7 pb-8 relative overflow-hidden text-center">
          {/* Celebratory floating sparkles */}
          <span className="confetti-dot pointer-events-none absolute top-10 left-10 w-2.5 h-2.5 rounded-full bg-[#E6FF2B]" />
          <span className="confetti-dot pointer-events-none absolute top-14 right-12 w-2 h-2 rounded-full bg-emerald-400" />
          <span className="confetti-dot pointer-events-none absolute top-8 right-24 w-2 h-2 rounded-full bg-white/80" />
          <span className="confetti-dot pointer-events-none absolute top-16 left-24 w-1.5 h-1.5 rounded-full bg-[#E6FF2B]" />

          {/* Animated Circular Rubber Stamp */}
          <div className="rubber-stamp-slam mx-auto mb-3 w-24 h-24 rounded-full border-[3.5px] border-dashed border-[#E6FF2B] bg-[#E6FF2B]/15 flex flex-col items-center justify-center shadow-[0_0_28px_rgba(230,255,43,0.28)]">
            <span className="text-2xl leading-none">🥊</span>
            <span className="text-[10px] font-black uppercase tracking-widest text-[#E6FF2B] mt-1">
              STAMPED!
            </span>
            <span className="text-[8px] font-extrabold uppercase tracking-wider text-white/90">
              ATTENDED ✓
            </span>
          </div>

          <h2 className="text-2xl font-black tracking-tight text-white">
            Session Checked In!
          </h2>
          <p className="text-xs font-bold text-[#E6FF2B] mt-1">
            {title}{time ? ` • ${time}` : ''}
          </p>
          <p className="text-[11px] text-white/75 font-semibold mt-1">
            {mode === 'group_assigned'
              ? isUnlimited
                ? `Added to class & confirmed attended — crush it, ${firstName}!`
                : `Assigned to class (-1 session) & confirmed attended!`
              : `Scheduled session confirmed as attended — let's work, ${firstName}!`}
          </p>
        </div>

        {/* TICKET PERFORATION DIVIDER */}
        <div className="relative h-4 bg-white flex items-center">
          <div className="absolute -left-3 w-6 h-6 rounded-full bg-[#062329]" />
          <div className="w-full border-t-2 border-dashed border-gray-200 mx-4" />
          <div className="absolute -right-3 w-6 h-6 rounded-full bg-[#062329]" />
        </div>

        {/* STAMP CARD BODY */}
        <div className="px-6 pt-3 pb-6 space-y-4">
          {/* Visual Stamp Grid */}
          <div className="bg-[#F9F7F2] rounded-3xl p-4 border border-gray-150">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[10px] font-black uppercase tracking-widest text-[#898A8D]">
                {isUnlimited ? 'VIP Training Stamp Card' : 'Session Stamp Card'}
              </span>
              <span className="text-[10px] font-black text-[#0B4550] bg-[#E6FF2B] px-2 py-0.5 rounded-full">
                {gymBadgeWord} PASS
              </span>
            </div>

            <div className={`grid gap-2 ${totalSlots <= 5 ? 'grid-cols-5' : totalSlots <= 8 ? 'grid-cols-4' : 'grid-cols-5'}`}>
              {Array.from({ length: totalSlots }).map((_, idx) => {
                const isStamped = idx < stampedCount;
                const isNewest = idx === newestStampIndex;
                return (
                  <div
                    key={idx}
                    className={`aspect-square rounded-2xl flex flex-col items-center justify-center border-2 transition-all ${
                      isNewest
                        ? 'slot-stamp-pop bg-[#0B4550] border-[#E6FF2B] text-[#E6FF2B] shadow-md ring-4 ring-[#E6FF2B]/35'
                        : isStamped
                          ? 'bg-[#0B4550]/90 border-[#0B4550] text-[#E6FF2B]'
                          : 'bg-white border-dashed border-gray-250 text-gray-300'
                    }`}
                  >
                    {isStamped ? (
                      <>
                        <span className="text-base leading-none">🥊</span>
                        <span className="text-[8px] font-black uppercase mt-0.5">
                          {isNewest ? 'NEW' : `#${idx + 1}`}
                        </span>
                      </>
                    ) : (
                      <span className="text-[10px] font-black text-gray-300">{idx + 1}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Remaining Balance / Validity Highlight */}
          <div className="rounded-2xl bg-[#0B4550]/5 border border-[#0B4550]/10 p-4 flex items-center justify-between gap-3">
            {isUnlimited ? (
              <div className="w-full flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-[#898A8D]">
                    Unlimited Plan Validity
                  </p>
                  <p className="text-base font-black text-[#0B4550] mt-0.5">
                    {prettyExpiry ? `Valid till ${prettyExpiry}` : 'Unlimited Access Active'}
                  </p>
                  {daysLeft !== null && daysLeft >= 0 && (
                    <p className="text-[11px] font-bold text-emerald-700 mt-0.5 flex items-center gap-1">
                      <Calendar size={12} /> {daysLeft} day{daysLeft === 1 ? '' : 's'} remaining
                    </p>
                  )}
                </div>
                <div className="w-11 h-11 rounded-2xl bg-[#0B4550] text-[#E6FF2B] flex items-center justify-center shrink-0">
                  <Award size={22} />
                </div>
              </div>
            ) : (
              <div className="w-full flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-[#898A8D]">
                    Remaining Balance
                  </p>
                  <p className="text-xl font-black text-[#0B4550] mt-0.5">
                    {remaining} Session{remaining === 1 ? '' : 's'} Left
                  </p>
                  {prettyExpiry && (
                    <p className="text-[11px] font-bold text-[#898A8D] mt-0.5 flex items-center gap-1">
                      <Calendar size={11} /> Valid till {prettyExpiry}
                    </p>
                  )}
                </div>
                <div className="w-11 h-11 rounded-2xl bg-[#E6FF2B] text-[#0B4550] flex items-center justify-center font-black text-lg shrink-0 shadow-xs">
                  {remaining}
                </div>
              </div>
            )}
          </div>

          {/* Action CTA */}
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3.5 rounded-2xl bg-[#0B4550] hover:bg-[#125866] text-[#E6FF2B] font-black text-sm shadow-lg active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Flame size={16} />
            <span>Let's Train! 🥊</span>
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
