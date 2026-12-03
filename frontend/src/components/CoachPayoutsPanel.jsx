import React, { useState, useMemo } from 'react';
import { Users, DollarSign, Copy, Check, PlusCircle, Calendar, Settings2, ChevronDown, ChevronUp } from 'lucide-react';
import { extractCoachFromSession } from '../lib/wrappedStats';

const DEFAULT_THRESHOLD = 5;
const DEFAULT_EXTRA_HEAD_BONUS = 10;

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
  const [expandedCoach, setExpandedCoach] = useState('');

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
        const savedRate = coachRates[clean] || {};
        const threshold =
          savedRate.bonusThreshold !== undefined && savedRate.bonusThreshold !== ''
            ? Number(savedRate.bonusThreshold)
            : DEFAULT_THRESHOLD;
        const perStudent =
          savedRate.perStudent !== undefined && savedRate.perStudent !== ''
            ? Number(savedRate.perStudent)
            : DEFAULT_EXTRA_HEAD_BONUS;

        statsMap[clean] = {
          name: clean,
          groupClasses: 0,
          groupAttendees: 0,
          extraHeads: 0,
          ptSessions: 0,
          classDetails: [],
          rate: {
            groupFlat: Number(savedRate.groupFlat) || 0,
            bonusThreshold: threshold,
            perStudent,
            ptRate: Number(savedRate.ptRate) || 0
          }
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
        entry.classDetails.push({
          id: s.id,
          date: s.date,
          time: s.time,
          title: s.title,
          isPt: true,
          attendees: activeAttendees,
          extraHeads: 0,
          pay: entry.rate.ptRate
        });
      } else {
        const extra = Math.max(0, activeAttendees - entry.rate.bonusThreshold);
        const classPay = entry.rate.groupFlat + extra * entry.rate.perStudent;
        entry.groupClasses += 1;
        entry.groupAttendees += activeAttendees;
        entry.extraHeads += extra;
        entry.classDetails.push({
          id: s.id,
          date: s.date,
          time: s.time,
          title: s.title,
          isPt: false,
          attendees: activeAttendees,
          extraHeads: extra,
          pay: classPay
        });
      }
    });

    return Object.values(statsMap).map((c) => {
      const groupPay = c.groupClasses * c.rate.groupFlat;
      const extraHeadPay = c.extraHeads * c.rate.perStudent;
      const ptPay = c.ptSessions * c.rate.ptRate;
      return {
        ...c,
        groupPay,
        extraHeadPay,
        ptPay,
        totalPayout: groupPay + extraHeadPay + ptPay
      };
    });
  }, [sessions, coaches, coachRates, selectedMonth]);

  const grandTotalPayout = coachStats.reduce((sum, c) => sum + c.totalPayout, 0);

  const handleRateChange = (coachName, field, val) => {
    const num = val === '' ? 0 : Math.max(0, parseFloat(val) || 0);
    const prev = coachRates[coachName] || {};
    const updated = {
      ...coachRates,
      [coachName]: {
        groupFlat: prev.groupFlat ?? 0,
        bonusThreshold: prev.bonusThreshold ?? DEFAULT_THRESHOLD,
        perStudent: prev.perStudent ?? DEFAULT_EXTRA_HEAD_BONUS,
        ptRate: prev.ptRate ?? 0,
        [field]: num
      }
    };
    if (onUpdateCoachRates) onUpdateCoachRates(updated);
  };

  const handleCopySummary = (c) => {
    const text = [
      `🥊 BKYD Coach Payout Summary (${selectedMonth})`,
      `Coach: ${c.name}`,
      `• Group Classes: ${c.groupClasses} (${c.groupAttendees} total attendees)`,
      `• Extra Head Bonus (>${c.rate.bonusThreshold} students @ RM ${c.rate.perStudent}/head): ${c.extraHeads} extra heads (+RM ${c.extraHeadPay.toFixed(2)})`,
      `• 1-on-1 PT Sessions: ${c.ptSessions} (RM ${c.ptPay.toFixed(2)})`,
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
      description: `${c.name} Payout (${selectedMonth} — ${c.groupClasses} Group, ${c.extraHeads} extra heads >${c.rate.bonusThreshold}, ${c.ptSessions} PT)`,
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
            Base class rate + <span className="text-[#0B4550] font-black">RM {DEFAULT_EXTRA_HEAD_BONUS}/head after {DEFAULT_THRESHOLD} students</span> per class + 1-on-1 PT rate.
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
        {coachStats.map((c) => {
          const isExpanded = expandedCoach === c.name;
          return (
            <div
              key={c.name}
              className="bg-[#F9F7F2] rounded-2xl p-4 border border-gray-150 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h4 className="font-black text-base text-[#0B4550] truncate">{c.name}</h4>
                  <span className="text-sm font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full shrink-0">
                    RM {c.totalPayout.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                  </span>
                </div>

                {/* Active rate formula summary pill */}
                <p className="text-[10px] font-bold text-[#898A8D] mb-3">
                  RM {c.rate.groupFlat}/class • +RM {c.rate.perStudent}/head after {c.rate.bonusThreshold} • RM {c.rate.ptRate}/PT
                </p>

                <div className="grid grid-cols-3 gap-2 text-center mb-3">
                  <div className="bg-white rounded-xl p-2 border border-gray-100">
                    <p className="text-base font-black text-[#0B4550]">{c.groupClasses}</p>
                    <p className="text-[9px] font-bold text-[#898A8D] uppercase">Group</p>
                  </div>
                  <div className="bg-white rounded-xl p-2 border border-gray-100">
                    <p className="text-base font-black text-emerald-600">+{c.extraHeads}</p>
                    <p className="text-[9px] font-bold text-[#898A8D] uppercase">Heads &gt;{c.rate.bonusThreshold}</p>
                  </div>
                  <div className="bg-white rounded-xl p-2 border border-gray-100">
                    <p className="text-base font-black text-[#0B4550]">{c.ptSessions}</p>
                    <p className="text-[9px] font-bold text-[#898A8D] uppercase">PTs</p>
                  </div>
                </div>

                {/* Payout Breakdown mini-row */}
                <div className="text-[11px] font-bold text-[#0B4550] bg-white/80 rounded-xl px-3 py-2 border border-gray-150 space-y-0.5 mb-2">
                  <div className="flex justify-between">
                    <span className="text-[#898A8D]">Base Group ({c.groupClasses})</span>
                    <span>RM {c.groupPay.toFixed(0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#898A8D]">Extra Head Bonus ({c.extraHeads} × RM{c.rate.perStudent})</span>
                    <span className="text-emerald-700">+RM {c.extraHeadPay.toFixed(0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#898A8D]">1-on-1 PTs ({c.ptSessions})</span>
                    <span>RM {c.ptPay.toFixed(0)}</span>
                  </div>
                </div>

                {editingRates && (
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-200 mb-2">
                    <div>
                      <label className="text-[9px] font-black text-[#898A8D] uppercase block mb-0.5">RM / Group Class</label>
                      <input
                        type="number"
                        min="0"
                        value={c.rate.groupFlat}
                        onChange={(e) => handleRateChange(c.name, 'groupFlat', e.target.value)}
                        className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs font-bold text-[#0B4550] outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[9px] font-black text-[#898A8D] uppercase block mb-0.5">RM / PT Session</label>
                      <input
                        type="number"
                        min="0"
                        value={c.rate.ptRate}
                        onChange={(e) => handleRateChange(c.name, 'ptRate', e.target.value)}
                        className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs font-bold text-[#0B4550] outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[9px] font-black text-[#898A8D] uppercase block mb-0.5">Bonus After (Heads)</label>
                      <input
                        type="number"
                        min="0"
                        value={c.rate.bonusThreshold}
                        onChange={(e) => handleRateChange(c.name, 'bonusThreshold', e.target.value)}
                        className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs font-bold text-[#0B4550] outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[9px] font-black text-[#898A8D] uppercase block mb-0.5">+RM / Extra Head</label>
                      <input
                        type="number"
                        min="0"
                        value={c.rate.perStudent}
                        onChange={(e) => handleRateChange(c.name, 'perStudent', e.target.value)}
                        className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs font-bold text-[#0B4550] outline-none"
                      />
                    </div>
                  </div>
                )}

                {/* Collapsible Class-by-Class Breakdown */}
                {c.classDetails.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setExpandedCoach(isExpanded ? '' : c.name)}
                    className="w-full text-[10px] font-black text-[#0B4550]/75 hover:text-[#0B4550] flex items-center justify-center gap-1 py-1 cursor-pointer"
                  >
                    <span>{isExpanded ? 'Hide' : 'View'} {c.classDetails.length} Class Breakdown</span>
                    {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                  </button>
                )}

                {isExpanded && (
                  <div className="mt-1.5 max-h-40 overflow-y-auto space-y-1 pr-1">
                    {c.classDetails.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between text-[10px] bg-white px-2.5 py-1.5 rounded-lg border border-gray-150"
                      >
                        <div className="min-w-0 pr-2">
                          <span className="font-bold text-[#0B4550] block truncate">{item.title}</span>
                          <span className="text-[#898A8D]">
                            {item.date} • {item.isPt ? '1-on-1 PT' : `${item.attendees} pax${item.extraHeads > 0 ? ` (+${item.extraHeads} bonus)` : ''}`}
                          </span>
                        </div>
                        <span className="font-black text-[#0B4550] shrink-0">RM {item.pay}</span>
                      </div>
                    ))}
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
          );
        })}
      </div>
    </div>
  );
}
