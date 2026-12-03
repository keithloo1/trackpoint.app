import React, { useState, useMemo } from 'react';
import { TrendingUp, TrendingDown, Plus, Trash2, Calendar, Receipt } from 'lucide-react';

const EXPENSE_CATEGORIES = [
  'Rent',
  'Coach Payouts',
  'Equipment / Gear',
  'Utilities',
  'Marketing / Ads',
  'Maintenance',
  'Other'
];

export default function ExpensesProfitPanel({
  transactions = [],
  expenses = [],
  onAddExpense,
  onDeleteExpense
}) {
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [periodMode, setPeriodMode] = useState('month'); // 'month' | 'year'
  const [selectedMonth, setSelectedMonth] = useState(defaultMonth);
  const [selectedYear, setSelectedYear] = useState(String(now.getFullYear()));
  const [catFilter, setCatFilter] = useState('All');

  const [form, setForm] = useState({
    date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
    category: 'Rent',
    description: '',
    amount: ''
  });

  const periodPrefix = periodMode === 'month' ? selectedMonth : selectedYear;

  const { grossRevenue, periodExpenses, totalExpenses, netProfit, marginPct } = useMemo(() => {
    const gross = (transactions || []).reduce((sum, t) => {
      if (!t || !t.created_at) return sum;
      const amt = parseFloat(t.amount) || 0;
      if (amt <= 0) return sum;
      const dateIso = String(t.created_at).slice(0, 10);
      if (dateIso.startsWith(periodPrefix)) {
        return sum + amt;
      }
      return sum;
    }, 0);

    const pExp = (expenses || [])
      .filter((e) => e && e.date && String(e.date).startsWith(periodPrefix))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));

    const totalExp = pExp.reduce((sum, e) => sum + (parseFloat(e.amount) || 0), 0);
    const net = gross - totalExp;
    const margin = gross > 0 ? Math.round((net / gross) * 100) : 0;

    return {
      grossRevenue: gross,
      periodExpenses: pExp,
      totalExpenses: totalExp,
      netProfit: net,
      marginPct: margin
    };
  }, [transactions, expenses, periodPrefix]);

  const filteredExpenses = catFilter === 'All'
    ? periodExpenses
    : periodExpenses.filter((e) => e.category === catFilter);

  const handleSubmit = (e) => {
    e.preventDefault();
    const amt = parseFloat(form.amount);
    if (!form.description.trim() || !amt || amt <= 0) {
      alert('Please enter an expense description and a valid RM amount.');
      return;
    }
    if (onAddExpense) {
      onAddExpense({
        date: form.date,
        category: form.category,
        description: form.description.trim(),
        amount: amt
      });
    }
    setForm((prev) => ({ ...prev, description: '', amount: '' }));
  };

  return (
    <div className="bg-white rounded-[2rem] p-5 md:p-7 border border-gray-150 shadow-sm space-y-6">
      {/* Header & Period Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-black text-[#0B4550] flex items-center gap-2">
            <Receipt size={22} className="text-[#0B4550]" />
            <span>Gym Expenses & True Net Profit</span>
          </h3>
          <p className="text-xs text-[#898A8D] font-medium mt-0.5">
            Track studio costs alongside gross revenue for real-time net profit.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex bg-[#F9F7F2] p-1 rounded-xl border border-gray-200">
            <button
              type="button"
              onClick={() => setPeriodMode('month')}
              className={`px-3 py-1 rounded-lg text-xs font-black cursor-pointer ${
                periodMode === 'month' ? 'bg-[#0B4550] text-[#E6FF2B]' : 'text-[#898A8D]'
              }`}
            >
              Month
            </button>
            <button
              type="button"
              onClick={() => setPeriodMode('year')}
              className={`px-3 py-1 rounded-lg text-xs font-black cursor-pointer ${
                periodMode === 'year' ? 'bg-[#0B4550] text-[#E6FF2B]' : 'text-[#898A8D]'
              }`}
            >
              Full Year
            </button>
          </div>

          {periodMode === 'month' ? (
            <div className="flex items-center gap-1.5 bg-[#F9F7F2] px-3 py-2 rounded-xl border border-gray-200">
              <Calendar size={14} className="text-[#0B4550]" />
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="bg-transparent text-xs font-black text-[#0B4550] outline-none cursor-pointer"
              />
            </div>
          ) : (
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="bg-[#F9F7F2] border border-gray-200 px-3 py-2 rounded-xl text-xs font-black text-[#0B4550] outline-none"
            >
              {[now.getFullYear(), now.getFullYear() - 1].map((yr) => (
                <option key={yr} value={String(yr)}>{yr}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* 4 Net Profit KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#F9F7F2] rounded-2xl p-4 border border-gray-150">
          <p className="text-[10px] font-black uppercase tracking-widest text-[#898A8D] mb-1">Gross Revenue</p>
          <p className="text-xl sm:text-2xl font-black text-[#0B4550]">
            RM {grossRevenue.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
          </p>
        </div>
        <div className="bg-rose-50/70 rounded-2xl p-4 border border-rose-200/70">
          <p className="text-[10px] font-black uppercase tracking-widest text-rose-600 mb-1">Total Expenses</p>
          <p className="text-xl sm:text-2xl font-black text-rose-700">
            RM {totalExpenses.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
          </p>
        </div>
        <div className={`rounded-2xl p-4 border ${netProfit >= 0 ? 'bg-emerald-50/80 border-emerald-200' : 'bg-rose-50 border-rose-200'}`}>
          <p className="text-[10px] font-black uppercase tracking-widest text-[#898A8D] mb-1 flex items-center gap-1">
            {netProfit >= 0 ? <TrendingUp size={12} className="text-emerald-600" /> : <TrendingDown size={12} className="text-rose-600" />}
            True Net Profit
          </p>
          <p className={`text-xl sm:text-2xl font-black ${netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
            RM {netProfit.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
          </p>
        </div>
        <div className="bg-[#0B4550] text-white rounded-2xl p-4">
          <p className="text-[10px] font-black uppercase tracking-widest text-[#E6FF2B] mb-1">Profit Margin</p>
          <p className="text-xl sm:text-2xl font-black text-white">{marginPct}%</p>
        </div>
      </div>

      {/* Add Expense Form */}
      <form onSubmit={handleSubmit} className="bg-[#F9F7F2] rounded-2xl p-4 border border-gray-150 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
        <div className="sm:col-span-2">
          <label className="text-[10px] font-black uppercase text-[#898A8D] block mb-1">Date</label>
          <input
            type="date"
            value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
            className="w-full bg-white border border-gray-200 rounded-xl px-2.5 py-2 text-xs font-bold text-[#0B4550] outline-none"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="text-[10px] font-black uppercase text-[#898A8D] block mb-1">Category</label>
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="w-full bg-white border border-gray-200 rounded-xl px-2.5 py-2 text-xs font-bold text-[#0B4550] outline-none"
          >
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3">
          <label className="text-[10px] font-black uppercase text-[#898A8D] block mb-1">Description</label>
          <input
            type="text"
            placeholder="e.g. Studio Rent / Gloves"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-[#0B4550] outline-none"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="text-[10px] font-black uppercase text-[#898A8D] block mb-1">Amount (RM)</label>
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="0.00"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-[#0B4550] outline-none"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            className="w-full py-2 px-3 rounded-xl bg-[#0B4550] text-[#E6FF2B] font-black text-xs flex items-center justify-center gap-1 hover:brightness-110 cursor-pointer"
          >
            <Plus size={14} strokeWidth={3} /> Add Expense
          </button>
        </div>
      </form>

      {/* Expense Filter Pills + List */}
      <div>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mb-3">
          {['All', ...EXPENSE_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`px-3 py-1 rounded-full text-[11px] font-black whitespace-nowrap cursor-pointer ${
                catFilter === cat ? 'bg-[#0B4550] text-[#E6FF2B]' : 'bg-[#F9F7F2] text-[#898A8D] hover:text-[#0B4550]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {filteredExpenses.length === 0 ? (
          <div className="py-8 text-center text-xs font-bold text-[#898A8D] bg-[#F9F7F2] rounded-2xl border border-dashed border-gray-200">
            No expenses logged for {periodPrefix}. Add rent, coach payouts, or gear costs above.
          </div>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {filteredExpenses.map((exp) => (
              <div
                key={exp.id}
                className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#F9F7F2] border border-gray-150"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-full bg-white border border-gray-200 text-[10px] font-black text-[#0B4550]">
                      {exp.category}
                    </span>
                    <span className="text-xs font-black text-[#0B4550] truncate">{exp.description}</span>
                  </div>
                  <p className="text-[10px] font-bold text-[#898A8D] mt-0.5">{exp.date}</p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="text-sm font-black text-rose-600">
                    - RM {Number(exp.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteExpense && onDeleteExpense(exp.id)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    title="Delete Expense"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
