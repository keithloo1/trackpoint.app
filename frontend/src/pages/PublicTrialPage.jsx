import React, { useState, useEffect } from 'react';
import { supabase } from '../supabaseClient';
import {
  Calendar, Clock, MapPin, CheckCircle2, MessageSquare,
  Sparkles, User, Phone, ShieldCheck, ArrowRight, Loader2, Flame
} from 'lucide-react';
import { DEFAULT_TRAINER_ID } from '../lib/systemOps';
import { firePushAlert } from '../lib/webPush';
import { extractCoachFromSession, BKYD_IG_HANDLE } from '../lib/wrappedStats';

const COACH_WHATSAPP = '60142279216';

const EXPERIENCE_LEVELS = ['Complete Beginner', 'Some Experience', 'Experienced'];
const GOALS = ['Fitness & Fat Loss', 'Learn Muay Thai', 'Self-Defense', 'Stress Relief', '1-on-1 Coaching'];

const formatNiceDate = (dateStr) => {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};

export default function PublicTrialPage() {
  const [sessions, setSessions] = useState([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [trialType, setTrialType] = useState('Group'); // 'Group' | 'PT'
  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    experience: 'Complete Beginner',
    goal: 'Fitness & Fat Loss'
  });
  const [submitting, setSubmitting] = useState(false);
  const [submittedInfo, setSubmittedInfo] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    document.title = 'Book a Trial • The Backyard Muay Thai (BKYD)';

    const loadClasses = async () => {
      try {
        const now = new Date();
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const { data } = await supabase
          .from('sessions')
          .select('*')
          .eq('trainer_id', DEFAULT_TRAINER_ID)
          .neq('type', 'Blocked')
          .neq('type', '1-on-1')
          .gte('date', todayStr)
          .order('date', { ascending: true })
          .order('time', { ascending: true })
          .limit(12);

        if (data && data.length > 0) {
          setSessions(data);
          setSelectedSessionId(data[0].id);
        }
      } catch (e) {
        console.error('Error loading trial classes:', e);
      } finally {
        setLoadingSessions(false);
      }
    };

    loadClasses();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!form.name.trim() || !form.phone.trim()) {
      setErrorMsg('Please enter your name and WhatsApp phone number.');
      return;
    }

    setSubmitting(true);
    try {
      const chosenSession = trialType === 'Group' ? sessions.find((s) => s.id === selectedSessionId) : null;

      const trialNotesText = [
        `IG Bio Trial Lead (${BKYD_IG_HANDLE})`,
        `Trial Type: ${trialType === 'PT' ? '1-on-1 PT Trial' : 'Group Class Trial'}`,
        `Experience: ${form.experience}`,
        `Goal: ${form.goal}`,
        chosenSession ? `Booked Class: ${chosenSession.title} (${chosenSession.date} at ${chosenSession.time})` : 'Preferred: Coach to arrange slot'
      ].join('\n');

      const trialMeta = {
        checklist: [Boolean(chosenSession), false, false, false],
        status: 'Pending'
      };
      const serializedNotes = `${trialNotesText}\n\n---TRIAL_META---\n${JSON.stringify(trialMeta)}`;

      const { data: insertedClient, error: cErr } = await supabase
        .from('clients')
        .insert([
          {
            trainer_id: DEFAULT_TRAINER_ID,
            name: form.name.trim(),
            phone: form.phone.trim(),
            email: form.email.trim() || '',
            notes: serializedNotes,
            package: trialType === 'PT' ? 'PT Trial' : 'Group Trial',
            client_type: trialType === 'PT' ? 'PT' : 'Group',
            member_status: 'Trial',
            status: 'Active',
            initial_package: 1,
            remaining_package: chosenSession ? 0 : 1,
            total_sessions: 1,
            used_sessions: chosenSession ? 1 : 0,
            unlimited: false
          }
        ])
        .select('id')
        .single();

      if (cErr) throw cErr;

      if (chosenSession && insertedClient?.id) {
        await supabase.from('bookings').insert([
          {
            client_id: insertedClient.id,
            session_id: chosenSession.id,
            session_date: chosenSession.date,
            time_slot: chosenSession.time,
            status: 'Booked'
          }
        ]);
      }

      firePushAlert({
        trainerId: DEFAULT_TRAINER_ID,
        title: 'New Trial Booking! 🥋',
        body: chosenSession
          ? `${form.name.trim()} booked ${chosenSession.title} (${formatNiceDate(chosenSession.date)} at ${chosenSession.time})`
          : `${form.name.trim()} requested a ${trialType === 'PT' ? '1-on-1 PT' : 'Group'} Trial via ${BKYD_IG_HANDLE}`,
        url: '/dashboard',
        tag: `trackpoint-trial-${insertedClient?.id || Date.now()}`
      });

      setSubmittedInfo({
        name: form.name.trim(),
        trialType,
        experience: form.experience,
        goal: form.goal,
        session: chosenSession
      });
    } catch (err) {
      console.error('Trial signup error:', err);
      setErrorMsg('Something went wrong booking your spot. Please try again or WhatsApp us directly.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedInfo) {
    const waText = submittedInfo.session
      ? `Hi Coach Keith! 🥊 I just booked my trial class at The Backyard Muay Thai!\n\nName: ${submittedInfo.name}\nClass: ${submittedInfo.session.title}\nDate: ${formatNiceDate(submittedInfo.session.date)} at ${submittedInfo.session.time}\nExperience: ${submittedInfo.experience}`
      : `Hi Coach Keith! 🥊 I just requested a ${submittedInfo.trialType === 'PT' ? '1-on-1 PT' : 'Muay Thai'} trial at The Backyard Muay Thai!\n\nName: ${submittedInfo.name}\nExperience: ${submittedInfo.experience}\nGoal: ${submittedInfo.goal}\nWhen is a good time to come in?`;

    return (
      <div className="min-h-screen bg-[#072E36] text-white flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white text-[#0B4550] rounded-[2.5rem] p-7 sm:p-8 shadow-2xl text-center animate-in zoom-in-95 duration-300">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 size={36} />
          </div>
          <span className="inline-block px-3 py-1 rounded-full bg-[#E6FF2B] text-[#0B4550] text-[10px] font-black uppercase tracking-widest mb-2">
            You're On The List!
          </span>
          <h1 className="text-3xl font-black text-[#0B4550] mb-2">
            See You on the Mats, {submittedInfo.name.split(' ')[0]}! 🥊
          </h1>
          <p className="text-sm text-[#898A8D] font-medium mb-5">
            {submittedInfo.session
              ? `Your spot for ${submittedInfo.session.title} on ${formatNiceDate(submittedInfo.session.date)} at ${submittedInfo.session.time} is reserved.`
              : 'Coach Keith has received your trial request and will confirm your slot shortly.'}
          </p>

          <div className="bg-[#F9F7F2] rounded-2xl p-4 text-left space-y-2 mb-6 border border-gray-150">
            <p className="text-[11px] font-black uppercase tracking-wider text-[#0B4550]">What to Bring:</p>
            <p className="text-xs text-[#898A8D] font-semibold">• Comfortable sportswear, water bottle & small towel</p>
            <p className="text-xs text-[#898A8D] font-semibold">• Boxing gloves & shin guards are provided for your trial!</p>
            <p className="text-xs text-[#0B4550] font-bold flex items-center gap-1.5 pt-1">
              <MapPin size={13} /> 6-1-1, Jalan Jalil Perkasa 14 (Bukit Jalil)
            </p>
          </div>

          <a
            href={`https://wa.me/${COACH_WHATSAPP}?text=${encodeURIComponent(waText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-4 px-5 rounded-2xl bg-[#25D366] hover:brightness-105 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg transition-all no-underline mb-3"
          >
            <MessageSquare size={18} /> Confirm via WhatsApp
          </a>
          <p className="text-[11px] font-bold text-[#898A8D]">
            Follow us on Instagram: <span className="text-[#0B4550] font-black">{BKYD_IG_HANDLE}</span>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#072E36] via-[#0B4550] to-[#062329] text-white py-8 px-4">
      <div className="max-w-lg mx-auto">
        {/* Top Brand Hero */}
        <div className="text-center mb-7">
          <div className="w-20 h-20 rounded-full bg-white p-2 border-4 border-[#E6FF2B] shadow-xl mx-auto mb-4 overflow-hidden">
            <img src="/bkyd-logo.png" alt="The Backyard Muay Thai" className="w-full h-full object-contain" />
          </div>
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#E6FF2B] text-[#0B4550] text-[10px] font-black uppercase tracking-widest mb-3">
            <Flame size={12} /> First-Timer Friendly • Bukit Jalil
          </span>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight mb-2">
            The Backyard Muay Thai
          </h1>
          <p className="text-white/75 text-sm font-medium max-w-sm mx-auto">
            Book your trial class in 30 seconds. No experience needed — gloves provided!
          </p>

          <div className="flex items-center justify-center gap-3 flex-wrap mt-4 text-[11px] font-bold text-white/80">
            <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15">🥊 All Levels Welcome</span>
            <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15">📍 Jalan Jalil Perkasa 14</span>
            <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15">{BKYD_IG_HANDLE}</span>
          </div>
        </div>

        {/* Main Booking Card */}
        <form
          onSubmit={handleSubmit}
          className="bg-white text-[#0B4550] rounded-[2.5rem] p-6 sm:p-8 shadow-2xl space-y-5"
        >
          {/* Trial Type Toggle */}
          <div>
            <label className="text-[11px] font-black uppercase tracking-widest text-[#898A8D] block mb-2">
              1. Choose Trial Type
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setTrialType('Group')}
                className={`py-3 px-3 rounded-2xl text-xs font-black border-2 transition-all cursor-pointer ${
                  trialType === 'Group'
                    ? 'bg-[#0B4550] text-[#E6FF2B] border-[#0B4550] shadow-md'
                    : 'bg-[#F9F7F2] text-[#0B4550] border-transparent hover:border-gray-200'
                }`}
              >
                👥 Group Class Trial
              </button>
              <button
                type="button"
                onClick={() => setTrialType('PT')}
                className={`py-3 px-3 rounded-2xl text-xs font-black border-2 transition-all cursor-pointer ${
                  trialType === 'PT'
                    ? 'bg-[#0B4550] text-[#E6FF2B] border-[#0B4550] shadow-md'
                    : 'bg-[#F9F7F2] text-[#0B4550] border-transparent hover:border-gray-200'
                }`}
              >
                🥊 1-on-1 PT Trial
              </button>
            </div>
          </div>

          {/* Upcoming Classes Picker (for Group Trial) */}
          {trialType === 'Group' && (
            <div>
              <label className="text-[11px] font-black uppercase tracking-widest text-[#898A8D] block mb-2">
                2. Pick Your Trial Class
              </label>
              {loadingSessions ? (
                <div className="py-6 flex justify-center text-[#898A8D]">
                  <Loader2 className="animate-spin" size={22} />
                </div>
              ) : sessions.length === 0 ? (
                <div className="p-3.5 rounded-2xl bg-[#F9F7F2] text-xs font-bold text-[#898A8D]">
                  Submit your info below and Coach Keith will text you our next available slot!
                </div>
              ) : (
                <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
                  {sessions.map((s) => {
                    const active = selectedSessionId === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedSessionId(s.id)}
                        className={`w-full text-left p-3.5 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 cursor-pointer ${
                          active
                            ? 'bg-[#0B4550] text-white border-[#0B4550] shadow-sm'
                            : 'bg-[#F9F7F2] text-[#0B4550] border-transparent hover:border-gray-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-black truncate">{s.title}</p>
                          <p className={`text-[11px] font-bold flex items-center gap-2 mt-0.5 ${active ? 'text-[#E6FF2B]' : 'text-[#898A8D]'}`}>
                            <span className="flex items-center gap-1"><Calendar size={11} /> {formatNiceDate(s.date)}</span>
                            <span className="flex items-center gap-1"><Clock size={11} /> {s.time}</span>
                          </p>
                        </div>
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full shrink-0 ${active ? 'bg-[#E6FF2B] text-[#0B4550]' : 'bg-white text-[#898A8D]'}`}>
                          {extractCoachFromSession(s).replace('Coach ', '')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Member Details */}
          <div className="space-y-3">
            <label className="text-[11px] font-black uppercase tracking-widest text-[#898A8D] block">
              {trialType === 'Group' ? '3. Your Details' : '2. Your Details'}
            </label>

            <div className="relative">
              <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#898A8D]" />
              <input
                type="text"
                required
                placeholder="Full Name *"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full bg-[#F9F7F2] border border-gray-200 focus:border-[#0B4550] rounded-2xl py-3 pl-10 pr-4 text-sm font-bold text-[#0B4550] outline-none"
              />
            </div>

            <div className="relative">
              <Phone size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#898A8D]" />
              <input
                type="tel"
                required
                placeholder="WhatsApp Number (e.g. 012-345 6789) *"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full bg-[#F9F7F2] border border-gray-200 focus:border-[#0B4550] rounded-2xl py-3 pl-10 pr-4 text-sm font-bold text-[#0B4550] outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-[#898A8D] block mb-1">
                  Experience Level
                </label>
                <select
                  value={form.experience}
                  onChange={(e) => setForm({ ...form, experience: e.target.value })}
                  className="w-full bg-[#F9F7F2] border border-gray-200 rounded-xl py-2.5 px-3 text-xs font-bold text-[#0B4550] outline-none"
                >
                  {EXPERIENCE_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>{lvl}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-[#898A8D] block mb-1">
                  Main Goal
                </label>
                <select
                  value={form.goal}
                  onChange={(e) => setForm({ ...form, goal: e.target.value })}
                  className="w-full bg-[#F9F7F2] border border-gray-200 rounded-xl py-2.5 px-3 text-xs font-bold text-[#0B4550] outline-none"
                >
                  {GOALS.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl p-3">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 rounded-2xl bg-[#0B4550] text-[#E6FF2B] font-black text-base flex items-center justify-center gap-2 shadow-lg hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="animate-spin" size={20} />
            ) : (
              <>
                <Sparkles size={18} />
                <span>Reserve My Trial Spot</span>
                <ArrowRight size={18} />
              </>
            )}
          </button>

          <p className="text-[11px] text-center text-[#898A8D] font-semibold flex items-center justify-center gap-1">
            <ShieldCheck size={13} className="text-emerald-600" />
            No upfront payment required to reserve your trial
          </p>
        </form>
      </div>
    </div>
  );
}
