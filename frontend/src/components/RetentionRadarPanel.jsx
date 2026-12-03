import React, { useMemo, useState } from 'react';
import { AlertCircle, MessageSquare, User, ChevronRight } from 'lucide-react';
import { isSystemClient } from '../lib/systemOps';

export default function RetentionRadarPanel({
  clients = [],
  sessions = [],
  onNudgeClient,
  onSelectClient
}) {
  const [thresholdDays, setThresholdDays] = useState(14);

  const ghostingMembers = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Map client_id -> latest past/today session date
    const lastVisitMap = {};
    (sessions || []).forEach((s) => {
      if (!s || !s.date || s.type === 'Blocked') return;
      const parts = String(s.date).split('-');
      if (parts.length !== 3) return;
      const sDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      if (sDate > today) return;

      (s.attendees || []).forEach((a) => {
        if (!a || !a.client_id || a.status === 'Cancelled') return;
        const prev = lastVisitMap[a.client_id];
        if (!prev || sDate > prev) {
          lastVisitMap[a.client_id] = sDate;
        }
      });
    });

    const list = [];
    (clients || []).forEach((c) => {
      if (!c || isSystemClient(c)) return;
      if (c.status === 'Archived' || c.status === 'Expired') return;
      if (c.member_status === 'Trial' || c.member_status === 'Non-Member') return;

      // Only check members who still have an active package or unlimited plan
      const hasCredits = c.unlimited || (Number(c.remaining_package) || 0) > 0;
      if (!hasCredits) return;

      // Check expiry hasn't already passed
      if (c.expiry) {
        const expParts = String(c.expiry).split('-');
        if (expParts.length === 3) {
          const expDate = new Date(parseInt(expParts[0], 10), parseInt(expParts[1], 10) - 1, parseInt(expParts[2], 10));
          if (expDate < today) return;
        }
      }

      const lastVisit = lastVisitMap[c.id] || null;
      let daysAbsent = null;
      if (lastVisit) {
        daysAbsent = Math.floor((today - lastVisit) / 86400000);
      } else if (c.created_at) {
        const created = new Date(c.created_at);
        daysAbsent = Math.floor((today - created) / 86400000);
      }

      if (daysAbsent !== null && daysAbsent >= thresholdDays) {
        list.push({
          ...c,
          daysAbsent,
          lastVisitLabel: lastVisit
            ? lastVisit.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
            : 'No check-in yet'
        });
      }
    });

    return list.sort((a, b) => b.daysAbsent - a.daysAbsent);
  }, [clients, sessions, thresholdDays]);

  return (
    <div className="bg-white rounded-[2rem] p-5 md:p-6 shadow-sm border border-gray-150">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-200/70">
            <AlertCircle size={18} />
          </div>
          <div>
            <h3 className="text-lg font-black text-[#0B4550] leading-tight flex items-center gap-2">
              <span>Retention Radar</span>
              <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black">
                {ghostingMembers.length}
              </span>
            </h3>
            <p className="text-xs text-[#898A8D] font-medium">
              Active members with sessions left who haven't trained in {thresholdDays}+ days
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 bg-[#F9F7F2] p-1 rounded-xl border border-gray-200">
          {[14, 21, 30].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setThresholdDays(d)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer transition-all ${
                thresholdDays === d ? 'bg-[#0B4550] text-[#E6FF2B]' : 'text-[#898A8D] hover:text-[#0B4550]'
              }`}
            >
              {d}d+
            </button>
          ))}
        </div>
      </div>

      {ghostingMembers.length === 0 ? (
        <div className="py-5 px-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/70 text-center">
          <p className="text-xs font-black text-emerald-700">
            🎉 Awesome retention! Zero active members missing for {thresholdDays}+ days.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-1">
          {ghostingMembers.slice(0, 12).map((m) => (
            <div
              key={m.id}
              onClick={() => onSelectClient && onSelectClient(m)}
              className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-[#F9F7F2] hover:bg-gray-100 border border-gray-150 transition-all cursor-pointer"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-black text-xs text-[#0B4550] truncate">{m.name}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[9px] font-black shrink-0 ${
                      m.daysAbsent >= 30
                        ? 'bg-rose-100 text-rose-700'
                        : m.daysAbsent >= 21
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-sky-100 text-sky-800'
                    }`}
                  >
                    {m.daysAbsent}d away
                  </span>
                </div>
                <p className="text-[10px] font-bold text-[#898A8D] mt-0.5 truncate">
                  Last: {m.lastVisitLabel} • {m.unlimited ? 'Unlimited' : `${m.remaining_package} left`}
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onNudgeClient && onNudgeClient(m);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-[#25D366] hover:brightness-105 text-white text-[10px] font-black flex items-center gap-1 shadow-xs cursor-pointer"
                  title={`Send check-in nudge to ${m.name}`}
                >
                  <MessageSquare size={12} /> Nudge
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
