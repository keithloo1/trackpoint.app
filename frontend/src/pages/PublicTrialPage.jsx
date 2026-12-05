import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import {
  Calendar, Clock, MapPin, CheckCircle2, MessageSquare,
  Sparkles, User, Phone, ShieldCheck, ArrowRight, Loader2, Flame
} from 'lucide-react';
import { DEFAULT_TRAINER_ID, resolvePublicGym } from '../lib/systemOps';
import { resolveGymBrand } from '../lib/gymConfig';
import { firePushAlert } from '../lib/webPush';
import { extractCoachFromSession } from '../lib/wrappedStats';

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
  const { gymSlug } = useParams();
  const [activeTrainerId, setActiveTrainerId] = useState(DEFAULT_TRAINER_ID);
  const [brand, setBrand] = useState(() => resolveGymBrand({ trainerId: DEFAULT_TRAINER_ID }));
  const [gymNotFound, setGymNotFound] = useState(false);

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
    const loadGymAndClasses = async () => {
      setLoadingSessions(true);
      try {
        const resolved = await resolvePublicGym(gymSlug || '');
        if (resolved.notFound || !resolved.trainerId) {
          setGymNotFound(true);
          setLoadingSessions(false);
          return;
        }

        const resolvedBrand = resolveGymBrand({
          trainerId: resolved.trainerId,
          profile: resolved.profile,
          gymBrand: resolved.ops?.gymBrand
        });
        setActiveTrainerId(resolved.trainerId);
        setBrand(resolvedBrand);
        document.title = `Book a Trial • ${resolvedBrand.gymName} (${resolvedBrand.shortName})`;

        const now = new Date();
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const { data } = await supabase
          .from('sessions')
          .select('*')
          .eq('trainer_id', resolved.trainerId)
          .neq('type', 'Blocked')
          .neq('type', '1-on-1')
          .gte('date', todayStr)
          .order('date', { ascending: true })
          .order('time', { ascending: true })
          .limit(12);

        if (data && data.length > 0) {
          setSessions(data);
          setSelectedSessionId(data[0].id);
        } else {
          setSessions([]);
          setSelectedSessionId('');
        }
      } catch (e) {
        console.error('Error loading trial classes:', e);
      } finally {
        setLoadingSessions(false);
      }
    };

    loadGymAndClasses();
  }, [gymSlug]);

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
        `IG Bio Trial Lead (${brand.instagramHandle || brand.gymName})`,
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
            trainer_id: activeTrainerId,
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
            trainer_id: activeTrainerId,
            client_id: insertedClient.id,
            session_id: chosenSession.id,
            session_date: chosenSession.date,
            time_slot: chosenSession.time,
            status: 'Booked'
          }
        ]);
      }

      firePushAlert({
        trainerId: activeTrainerId,
        title: 'New Trial Booking! 🥋',
        body: chosenSession
          ? `${form.name.trim()} booked ${chosenSession.title} (${formatNiceDate(chosenSession.date)} at ${chosenSession.time})`
          : `${form.name.trim()} requested a ${trialType === 'PT' ? '1-on-1 PT' : 'Group'} Trial via ${brand.instagramHandle || brand.shortName}`,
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

  if (gymNotFound) {
    return (
      <div className="min-h-screen bg-[#072E36] text-white flex items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-white text-[#0B4550] rounded-[2.5rem] p-8 shadow-2xl">
          <h1 className="text-2xl font-black mb-2">Gym Link Not Found</h1>
          <p className="text-sm text-[#898A8D] font-medium">
            We couldn't find a gym matching <strong>/{gymSlug}</strong>. Please double-check the booking link with your coach.
          </p>
        </div>
      </div>
    );
  }

  if (submittedInfo) {
    const waText = submittedInfo.session
      ? `Hi ${brand.coachName}! 🥊 I just booked my trial class at ${brand.gymName}!\n\nName: ${submittedInfo.name}\nClass: ${submittedInfo.session.title}\nDate: ${formatNiceDate(submittedInfo.session.date)} at ${submittedInfo.session.time}\nExperience: ${submittedInfo.experience}`
      : `Hi ${brand.coachName}! 🥊 I just requested a ${submittedInfo.trialType === 'PT' ? '1-on-1 PT' : 'trial'} session at ${brand.gymName}!\n\nName: ${submittedInfo.name}\nExperience: ${submittedInfo.experience}\nGoal: ${submittedInfo.goal}\nWhen is a good time to come in?`;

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
              : `${brand.coachName} has received your trial request and will confirm your slot shortly.`}
          </p>

          <div className="bg-[#F9F7F2] rounded-2xl p-4 text-left space-y-2 mb-6 border border-gray-150">
            <p className="text-[11px] font-black uppercase tracking-wider text-[#0B4550]">What to Bring:</p>
            {(brand.whatToBring || []).map((item, idx) => (
              <p key={idx} className="text-xs text-[#898A8D] font-semibold">• {item}</p>
            ))}
            {brand.address && (
              <p className="text-xs text-[#0B4550] font-bold flex items-center gap-1.5 pt-1">
                <MapPin size={13} /> {brand.address}
              </p>
            )}
          </div>

          {brand.whatsappNumber && (
            <a
              href={`https://wa.me/${brand.whatsappNumber}?text=${encodeURIComponent(waText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-4 px-5 rounded-2xl bg-[#25D366] hover:brightness-105 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg transition-all no-underline mb-3"
            >
              <MessageSquare size={18} /> Confirm via WhatsApp
            </a>
          )}
          {brand.instagramHandle && (
            <p className="text-[11px] font-bold text-[#898A8D]">
              Follow us on Instagram: <span className="text-[#0B4550] font-black">{brand.instagramHandle}</span>
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#072E36] via-[#0B4550] to-[#062329] text-white py-8 px-4">
      <div className="max-w-lg mx-auto">
        {/* Top Brand Hero */}
        <div className="text-center mb-7">
          <div className="w-20 h-20 rounded-full bg-white p-2 border-4 border-[#E6FF2B] shadow-xl mx-auto mb-4 overflow-hidden flex items-center justify-center">
            {brand.logoUrl ? (
              <img src={brand.logoUrl} alt={brand.gymName} className="w-full h-full object-contain" />
            ) : (
              <span className="text-2xl font-black text-[#0B4550]">{brand.shortName}</span>
            )}
          </div>
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#E6FF2B] text-[#0B4550] text-[10px] font-black uppercase tracking-widest mb-3">
            <Flame size={12} /> {brand.badgeText}
          </span>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight mb-2">
            {brand.gymName}
          </h1>
          <p className="text-white/75 text-sm font-medium max-w-sm mx-auto">
            {brand.tagline}
          </p>

          <div className="flex items-center justify-center gap-3 flex-wrap mt-4 text-[11px] font-bold text-white/80">
            <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15">🥊 All Levels Welcome</span>
            {brand.address && (
              <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15">📍 {brand.address.split('(')[0].trim()}</span>
            )}
            {brand.instagramHandle && (
              <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15">{brand.instagramHandle}</span>
            )}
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
                  Submit your info below and {brand.coachName} will text you our next available slot!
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

          {/* Contact Details */}
          <div className="space-y-3">
            <label className="text-[11px] font-black uppercase tracking-widest text-[#898A8D] block">
              {trialType === 'Group' ? '3. Your Details' : '2. Your Details'}
            </label>
            <div className="relative">
              <User size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#898A8D]" />
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Your Full Name *"
                className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-[#F9F7F2] border border-gray-200 text-sm font-bold text-[#0B4550] outline-none focus:border-[#0B4550]"
              />
            </div>
            <div className="relative">
              <Phone size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#898A8D]" />
              <input
                type="tel"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="WhatsApp Number (e.g. 012-3456789) *"
                className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-[#F9F7F2] border border-gray-200 text-sm font-bold text-[#0B4550] outline-none focus:border-[#0B4550]"
              />
            </div>
          </div>

          {/* Experience & Goal */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-[#898A8D] block mb-1.5">
                Experience Level
              </label>
              <select
                value={form.experience}
                onChange={(e) => setForm({ ...form, experience: e.target.value })}
                className="w-full px-3.5 py-3 rounded-2xl bg-[#F9F7F2] border border-gray-200 text-xs font-bold text-[#0B4550] outline-none focus:border-[#0B4550]"
              >
                {EXPERIENCE_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>{lvl}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-[#898A8D] block mb-1.5">
                Main Goal
              </label>
              <select
                value={form.goal}
                onChange={(e) => setForm({ ...form, goal: e.target.value })}
                className="w-full px-3.5 py-3 rounded-2xl bg-[#F9F7F2] border border-gray-200 text-xs font-bold text-[#0B4550] outline-none focus:border-[#0B4550]"
              >
                {GOALS.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 rounded-2xl bg-[#0B4550] hover:bg-[#125866] text-[#E6FF2B] font-black text-base shadow-xl flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 size={18} className="animate-spin" /> Reserving Your Spot...
              </>
            ) : (
              <>
                <Sparkles size={18} /> Reserve My Trial Spot <ArrowRight size={18} />
              </>
            )}
          </button>

          <p className="text-[11px] font-bold text-center text-[#898A8D] flex items-center justify-center gap-1.5">
            <ShieldCheck size={14} className="text-emerald-600" />
            No credit card needed • Beginner friendly
          </p>
        </form>
      </div>
    </div>
  );
}
