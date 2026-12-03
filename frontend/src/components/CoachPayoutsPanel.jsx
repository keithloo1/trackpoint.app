import React, { useState, useMemo } from 'react';
import { Users, DollarSign, Copy, Check, PlusCircle, Calendar, Settings2 } from 'lucide-react';
import { extractCoachFromSession } from '../lib/wrappedStats';

export default function CoachPayoutsPanel({
  sessions = [],
  coaches = [],
  coachRates = {},
  onUpdateCoachRates,
  onLogExpense
}) {
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [selectedMonth, setSelectedMonth] = useState(defaultMonth);
  const [editingRates, setEditingRates] = useState(false);
  const [copiedCoach, setCopiedCoach] = useState('');

  // Discover all coaches from settings + selected month sessions
  const coachStats = useMemo(() => {
    const monthSessions = (sessions || []).filter((s) => {
      if (!s || s.type === 'Blocked' || !s.date) return false;
      return String(s.date).startsWith(selectedMonth);
    });

    const statsMap = {};
    const ensureCoach = (name) => {
      const clean = (name || 'Coach Keith').trim();
      if (!statsMap[clean]) {
        statsMap[clean] = {
          name: clean,
          groupClasses: 0,
          groupAttendees: 0,
          ptSessions: 0
        };
      }
      return statsMap[clean];
    };

    (coaches || []).forEach(ensureCoach);

    monthSessions.forEach((s) => {
      const coachName = extractCoachFromSession(s);
      const entry = ensureCoach(coachName);
      const activeAttendees = (s.attendees || []).filter((a) => a.status !== 'Cancelled').length;
      const isPt =
        s.type === '1-on-1' ||
        (s.title || '').toLowerCase().includes('1 on 1') ||
        (s.title || '').toLowerCase().includes('pt');

      if (isPt) {
        entry.ptSessions += 1;
      } else {
        entry.groupClasses += 1;
        entry.groupAttendees += activeAttendees;
      }
    });

    return Object.values(statsMap).map((c) => {
      const rate = coachRates[c.name] || { groupFlat: 0, perStudent: 0, ptRate: 0 };
      const groupPay = c.groupClasses * (Number(rate.groupFlat) || 0);
      const headcountPay = c.groupAttendees * (Number(rate.perStudent) || 0);
      const ptPay = c.ptSessions * (Number(rate.ptRate) || 0);
      return {
        ...c,
        rate,
        totalPayout: groupPay + headcountPay + ptPay
      };
    });
  }, [sessions, coaches, coachRates, selectedMonth]);

  const grandTotalPayout = coachStats.reduce((sum, c) => sum + c.totalPayout, 0);

  const handleRateChange = (coachName, field, val) => {
    const num = val === '' ? 0 : Math.max(0, parseFloat(val) || 0);
    const updated = {
      ...coachRates,
      [coachName]: {
        groupFlat: coachRates[coachName]?.groupFlat || 0,
        perStudent: coachRates[coachName]?.perStudent || 0,
        ptRate: coachRates[coachName]?.ptRate || 0,
        [field]: num
      }
    };
    if (onUpdateCoachRates) onUpdateCoachRates(updated);
  };

  const handleCopySummary = (c) => {
    const text = [
      `🥊 BKYD Coach Payout Summary (${selectedMonth})`,
      `Coach: ${c.name}`,
      `• Group Classes: ${c.groupClasses} (${c.groupAttendees} attendees)`,
      `• 1-on-1 PT Sessions: ${c.ptSessions}`,
      `• Total Payout: RM ${c.totalPayout.toFixed(2)}`
    ].join('\n');
    navigator.clipboard.writeText(text);
    setCopiedCoach(c.name);
    setTimeout(() => setCopiedCoach(''), 2000);
  };

  const handlePushToExpenses = (c) => {
    if (c.totalPayout <= 0) {
      alert(`Set payout rates for ${c.name} first so the payout amount is greater than RM 0.`);
      return;
    }
    if (!onLogExpense) return;
    onLogExpense({
      date: `${selectedMonth}-28`,
      category: 'Coach Payouts',
      description: `${c.name} Payout (${selectedMonth} — ${c.groupClasses} Group, ${c.ptSessions} PT)`,
      amount: c.totalPayout
    });
    alert(`Logged RM ${c.totalPayout.toFixed(2)} payout for ${c.name} into Gym Expenses!`);
  };

  return (
    <div className="bg-white rounded-[2rem] p-5 md:p-7 border border-gray-150 shadow-sm space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-black text-[#0B4550] flex items-center gap-2">
            <Users size={22} className="text-[#0B4550]" />
            <span>Multi-Coach Payout Tracker</span>
          </h3>
          <p className="text-xs text-[#898A8D] font-medium mt-0.5">
            Auto-calculated from live classes, attendance headcounts, and 1-on-1 PTs.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 bg-[#F9F7F2] px-3 py-2 rounded-xl border border-gray-200">
            <Calendar size={14} className="text-[#0B4550]" />
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-transparent text-xs font-black text-[#0B4550] outline-none cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={() => setEditingRates((v) => !v)}
            className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border transition-all cursor-pointer ${
              editingRates
                ? 'bg-[#0B4550] text-[#E6FF2B] border-[#0B4550]'
                : 'bg-[#F9F7F2] text-[#0B4550] border-gray-200 hover:border-[#0B4550]'
            }`}
          >
            <Settings2 size={14} />
            <span>{editingRates ? 'Done Editing Rates' : 'Set Coach Rates'}</span>
          </button>
        </div>
      </div>

      {/* Summary Banner */}
      <div className="bg-gradient-to-r from-[#0B4550] to-[#0f5b69] text-white rounded-2xl p-4 flex items-center justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-[#E6FF2B]">
            Total Coach Payroll ({selectedMonth})
          </p>
          <p className="text-2xl sm:text-3xl font-black">
            RM {grandTotalPayout.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
        <div className="w-12 h-12 rounded-2xl bg-[#E6FF2B] text-[#0B4550] flex items-center justify-center shadow-md">
          <DollarSign size={24} />
        </div>
      </div>

      {/* Per-Coach Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {coachStats.map((c) => (
          <div
            key={c.name}
            className="bg-[#F9F7F2] rounded-2xl p-4 border border-gray-150 flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h4 className="font-black text-base text-[#0B4550] truncate">{c.name}</h4>
                <span className="text-sm font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full shrink-0">
                  RM {c.totalPayout.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center mb-3">
                <div className="bg-white rounded-xl p-2 border border-gray-100">
                  <p className="text-base font-black text-[#0B4550]">{c.groupClasses}</p>
                  <p className="text-[9px] font-bold text-[#898A8D] uppercase">Group</p>
                </div>
                <div className="bg-white rounded-xl p-2 border border-gray-100">
                  <p className="text-base font-black text-[#0B4550]">{c.groupAttendees}</p>
                  <p className="text-[9px] font-bold text-[#898A8D] uppercase">Heads</p>
                </div>
                <div className="bg-white rounded-xl p-2 border border-gray-100">
                  <p className="text-base font-black text-[#0B4550]">{c.ptSessions}</p>
                  <p className="text-[9px] font-bold text-[#898A8D] uppercase">PTs</p>
                </div>
              </div>

              {editingRates && (
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-200">
                  <div>
                    <label className="text-[9px] font-black text-[#898A8D] uppercase block mb-0.5">RM/Class</label>
                    <input
                      type="number"
                      min="0"
                      value={c.rate.groupFlat || ''}
                      placeholder="0"
                      onChange={(e) => handleRateChange(c.name, 'groupFlat', e.target.value)}
                      className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs font-bold text-[#0B4550] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-black text-[#898A8D] uppercase block mb-0.5">RM/Head</label>
                    <input
                      type="number"
                      min="0"
                      value={c.rate.perStudent || ''}
                      placeholder="0"
                      onChange={(e) => handleRateChange(c.name, 'perStudent', e.target.value)}
                      className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs font-bold text-[#0B4550] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-black text-[#898A8D] uppercase block mb-0.5">RM/PT</label>
                    <input
                      type="number"
                      min="0"
                      value={c.rate.ptRate || ''}
                      placeholder="0"
                      onChange={(e) => handleRateChange(c.name, 'ptRate', e.target.value)}
                      className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs font-bold text-[#0B4550] outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-gray-200/70">
              <button
                type="button"
                onClick={() => handleCopySummary(c)}
                className="flex-1 py-1.5 px-2.5 rounded-xl bg-white hover:bg-gray-100 border border-gray-200 text-[#0B4550] text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer"
              >
                {copiedCoach === c.name ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                <span>{copiedCoach === c.name ? 'Copied!' : 'Copy Slip'}</span>
              </button>
              <button
                type="button"
                onClick={() => handlePushToExpenses(c)}
                className="flex-1 py-1.5 px-2.5 rounded-xl bg-[#0B4550] text-[#E6FF2B] text-[11px] font-black flex items-center justify-center gap-1 hover:brightness-110 cursor-pointer"
              >
                <PlusCircle size={12} /> Log Expense
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
