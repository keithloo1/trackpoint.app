import React, { useState, useEffect, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import { isSystemClient, DEFAULT_TRAINER_ID, resolvePublicGym } from '../lib/systemOps';
import { resolveGymBrand } from '../lib/gymConfig';
import { firePushAlert } from '../lib/webPush';
import {
  CheckCircle2, Search, Calendar, Clock, MapPin, User, Flame,
  ShieldCheck, ArrowRight, RefreshCw, X, Sparkles, ChevronRight,
  Lock, KeyRound, AlertCircle, Check
} from 'lucide-react';
import newLogo from '../assets/logo.svg';

export default function StudioCheckIn() {
  const { gymSlug } = useParams();
  const [activeTrainerId, setActiveTrainerId] = useState(DEFAULT_TRAINER_ID);
  const [brand, setBrand] = useState(() => resolveGymBrand({ trainerId: DEFAULT_TRAINER_ID }));
  const [clients, setClients] = useState([]);
  const [todaySessions, setTodaySessions] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Selected or remembered client
  const [selectedClient, setSelectedClient] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [isVerifyingPin, setIsVerifyingPin] = useState(false);
  const [isCheckingIn, setIsCheckingIn] = useState(false);
  const [checkInSuccess, setCheckInSuccess] = useState(null); // { session, client, remaining }

  // Malaysia Time today's date string
  const todayDateStr = useMemo(() => {
    try {
      const now = new Date();
      const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kuala_Lumpur',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      });
      return formatter.format(now);
    } catch (e) {
      return new Date().toISOString().split('T')[0];
    }
  }, []);

  // Fetch today's schedule and active clients (strictly scoped to this gym)
  const loadStudioData = async () => {
    setIsLoading(true);
    try {
      const resolved = await resolvePublicGym(gymSlug || '');
      const gymTrainerId = resolved.trainerId || DEFAULT_TRAINER_ID;
      const resolvedBrand = resolveGymBrand({
        trainerId: gymTrainerId,
        profile: resolved.profile,
        gymBrand: resolved.ops?.gymBrand
      });
      setActiveTrainerId(gymTrainerId);
      setBrand(resolvedBrand);
      document.title = `${resolvedBrand.gymName} • Front-Desk Check-In`;

      // 1. Fetch active clients for this gym only
      const { data: clientsData } = await supabase
        .from('clients')
        .select('*')
        .eq('trainer_id', gymTrainerId)
        .neq('status', 'Archived')
        .order('name', { ascending: true });

      if (clientsData) {
        const realClients = clientsData.filter(c => !isSystemClient(c));
        setClients(realClients);

        // Check if phone has remembered client (scoped by gym)
        const rememberedId = localStorage.getItem(`last_bkyd_client_id_${gymTrainerId}`) || localStorage.getItem('last_bkyd_client_id');
        if (rememberedId) {
          const match = realClients.find(c => c.id === rememberedId);
          if (match) setSelectedClient(match);
        }
      }

      // 2. Fetch today's sessions for this gym only
      const { data: sessionsData } = await supabase
        .from('sessions')
        .select('*')
        .eq('trainer_id', gymTrainerId)
        .eq('date', todayDateStr)
        .neq('type', 'Blocked')
        .order('time', { ascending: true });

      const gymSessions = sessionsData || [];
      setTodaySessions(gymSessions);

      // 3. Fetch today's bookings filtered strictly to this gym's sessions
      const sessionIds = gymSessions.map(s => s.id);
      if (sessionIds.length > 0) {
        const { data: bookingsData } = await supabase
          .from('bookings')
          .select('*, clients(name)')
          .eq('session_date', todayDateStr)
          .in('session_id', sessionIds);
        setBookings(bookingsData || []);
      } else {
        setBookings([]);
      }
    } catch (err) {
      console.error("Error loading studio check-in data:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadStudioData();
  }, [todayDateStr, gymSlug]);

  // Parse client PIN from notes
  const getClientPin = (client) => {
    if (!client || !client.notes) return '';
    try {
      if (client.notes.includes('---CLIENT_SECURITY---')) {
        const sec = client.notes.split('---CLIENT_SECURITY---')[1].split('---')[0];
        const parsed = JSON.parse(sec.trim());
        return parsed.pin || '';
      }
    } catch (e) {}
    return '';
  };

  // Filter clients by search query
  const filteredClients = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim();
    return (clients || []).filter(c =>
      (c.name && c.name.toLowerCase().includes(q)) ||
      (c.phone && c.phone.includes(q))
    ).slice(0, 8);
  }, [clients, searchQuery]);

  // Handle client selection
  const handleSelectClient = (client) => {
    setSelectedClient(client);
    setSearchQuery('');
    setPinInput('');
    setPinError('');
    localStorage.setItem('last_bkyd_client_id', client.id);

    const clientPin = getClientPin(client);
    const isUnlocked = localStorage.getItem(`bkyd_unlocked_${client.id}`) === clientPin;
    if (clientPin && !isUnlocked) {
      setIsVerifyingPin(true);
    } else {
      setIsVerifyingPin(false);
    }
  };

  const handleVerifyPin = () => {
    if (!selectedClient) return;
    const clientPin = getClientPin(selectedClient);
    if (pinInput === clientPin) {
      localStorage.setItem(`bkyd_unlocked_${selectedClient.id}`, clientPin);
      setIsVerifyingPin(false);
      setPinError('');
    } else {
      setPinError('Incorrect 4-digit PIN. Please try again.');
    }
  };

  // Perform Self Check-In
  const handleCheckIn = async (session) => {
    if (!selectedClient || isCheckingIn) return;
    setIsCheckingIn(true);
    try {
      const isUnlimited = !!selectedClient.unlimited || (selectedClient.package && selectedClient.package.toLowerCase().includes('unlimited'));
      let remaining = selectedClient.remaining_package !== null && selectedClient.remaining_package !== undefined
        ? Number(selectedClient.remaining_package)
        : 0;

      // 1. Check if already booked
      const existingBooking = bookings.find(b => b.session_id === session.id && b.client_id === selectedClient.id);

      if (existingBooking) {
        // Already pre-booked — just mark status as Attended
        await supabase
          .from('bookings')
          .update({ status: 'Attended' })
          .eq('id', existingBooking.id);
      } else {
        // Walk-in check-in: block expired memberships or 0-credit packages
        const isExpired = Boolean(
          selectedClient.expiry &&
          /^\d{4}-\d{2}-\d{2}$/.test(selectedClient.expiry) &&
          selectedClient.expiry < todayDateStr
        );
        if (isExpired) {
          alert(`Hi ${selectedClient.name.split(' ')[0]}, your membership expired on ${selectedClient.expiry}. Please see your coach to renew before checking in.`);
          setIsCheckingIn(false);
          return;
        }
        if (!isUnlimited && remaining <= 0) {
          alert(`Hi ${selectedClient.name.split(' ')[0]}, you have 0 session credits remaining. Please see your coach to top up your package before checking in.`);
          setIsCheckingIn(false);
          return;
        }

        // Create new booking with status Attended (stamped with trainer_id)
        await supabase.from('bookings').insert([{
          trainer_id: activeTrainerId,
          session_id: session.id,
          client_id: selectedClient.id,
          session_date: session.date,
          time_slot: session.time,
          status: 'Attended'
        }]);

        // Deduct 1 credit if not unlimited
        if (!isUnlimited && remaining > 0) {
          const newRemaining = Math.max(0, remaining - 1);
          const newUsed = (selectedClient.used_sessions || 0) + 1;

          await supabase.from('clients').update({
            remaining_package: newRemaining,
            used_sessions: newUsed
          }).eq('id', selectedClient.id);

          remaining = newRemaining;
        }
      }

      firePushAlert({
        trainerId: selectedClient.trainer_id || session.trainer_id || DEFAULT_TRAINER_ID,
        title: 'Member Checked In 🥊',
        body: `${selectedClient.name} checked into ${session.title} (${session.time})${!isUnlimited ? ` • ${remaining} left` : ''}`,
        url: '/dashboard',
        tag: `trackpoint-checkin-${session.id}-${selectedClient.id}`
      });

      // Success feedback
      setCheckInSuccess({
        session,
        client: selectedClient,
        remaining
      });

      // Reload bookings in background
      loadStudioData();
    } catch (err) {
      console.error("Check-in error:", err);
      alert("Error checking in: " + err.message);
    } finally {
      setIsCheckingIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B4550] text-white flex flex-col items-center justify-start p-4 sm:p-6 md:p-8 font-sans selection:bg-[#E6FF2B] selection:text-[#0B4550]">
      {/* Background ambient lighting */}
      <div className="fixed -top-32 -left-32 w-96 h-96 bg-[#E6FF2B]/10 rounded-full blur-3xl pointer-events-none"></div>
      <div className="fixed -bottom-32 -right-32 w-96 h-96 bg-[#125866]/40 rounded-full blur-3xl pointer-events-none"></div>

      {/* HEADER */}
      <header className="w-full max-w-2xl flex flex-col items-center text-center mb-8 relative z-10 pt-4">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-12 h-12 rounded-2xl bg-[#E6FF2B] text-[#0B4550] flex items-center justify-center font-black text-xl shadow-lg border border-[#E6FF2B]/40">
            🥊
          </div>
          <div className="text-left">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight uppercase text-white">{brand.gymName}</h1>
            <p className="text-[10px] font-black uppercase tracking-widest text-[#E6FF2B]">{brand.shortName} Front-Desk Check-In</p>
          </div>
        </div>
        <p className="text-xs sm:text-sm text-gray-300 font-medium max-w-md">
          Welcome to the gym! Tap your name below to check in for class and mark attendance.
        </p>
      </header>

      {/* MAIN CARD CONTAINER */}
      <main className="w-full max-w-xl bg-white text-[#0B4550] rounded-[2.5rem] p-6 sm:p-8 shadow-2xl relative z-10 border border-white/20 animate-in fade-in duration-300">

        {/* --- STEP 1: SUCCESS STATE --- */}
        {checkInSuccess ? (
          <div className="flex flex-col items-center text-center py-6 animate-in zoom-in-95 duration-300">
            <div className="w-20 h-20 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mb-4 shadow-inner">
              <CheckCircle2 size={48} className="animate-bounce" />
            </div>
            <span className="text-[10px] font-black uppercase tracking-widest bg-emerald-50 text-emerald-700 px-3 py-1 rounded-full border border-emerald-200 mb-2">
              Checked In Successfully ✓
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-[#0B4550] mb-1">
              Have a killer session, {checkInSuccess.client.name.split(' ')[0]}! 🥊
            </h2>
            <p className="text-xs text-gray-500 font-bold mb-6">
              {checkInSuccess.session.title} • {checkInSuccess.session.time}
            </p>

            <div className="bg-[#F9F7F2] rounded-2xl p-4 w-full mb-6 border border-gray-100 flex items-center justify-between">
              <div className="text-left">
                <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">Remaining Balance</p>
                <p className="text-lg font-black text-[#0B4550]">
                  {checkInSuccess.client.unlimited ? 'Unlimited Access Plan' : `${checkInSuccess.remaining} Sessions Left`}
                </p>
              </div>
              <span className="text-2xl">🔥</span>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 w-full">
              <a
                href={`/client/${checkInSuccess.client.id}`}
                className="flex-1 py-3.5 bg-[#0B4550] hover:bg-[#125866] text-[#E6FF2B] rounded-2xl text-xs font-black flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
              >
                <span>Open My BKYD Portal</span>
                <ArrowRight size={15} />
              </a>
              <button
                type="button"
                onClick={() => {
                  setCheckInSuccess(null);
                  setSelectedClient(null);
                  localStorage.removeItem('last_bkyd_client_id');
                }}
                className="py-3.5 px-6 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-2xl text-xs font-bold transition-all cursor-pointer"
              >
                Check In Another Member
              </button>
            </div>
          </div>
        ) : isVerifyingPin ? (
          /* --- STEP 2: PIN VERIFICATION SCREEN --- */
          <div className="flex flex-col items-center text-center py-4 animate-in fade-in duration-300">
            <div className="w-12 h-12 rounded-2xl bg-[#0B4550] text-[#E6FF2B] flex items-center justify-center mb-3">
              <KeyRound size={22} />
            </div>
            <h2 className="text-xl font-black text-[#0B4550] mb-1">Enter Your 4-Digit PIN</h2>
            <p className="text-xs text-gray-500 font-medium mb-6">
              Confirm your PIN for <span className="font-bold text-[#0B4550]">{selectedClient?.name}</span>
            </p>

            {/* 4 Digit Display */}
            <div className="flex items-center gap-3 mb-6">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className={`w-12 h-14 rounded-2xl border-2 flex items-center justify-center text-2xl font-black transition-all ${
                    pinInput.length > idx
                      ? 'border-[#0B4550] bg-[#0B4550] text-[#E6FF2B]'
                      : 'border-gray-200 bg-[#F9F7F2] text-gray-400'
                  }`}
                >
                  {pinInput.length > idx ? '•' : ''}
                </div>
              ))}
            </div>

            {pinError && (
              <p className="text-xs text-red-500 font-bold mb-4 flex items-center gap-1.5 animate-shake">
                <AlertCircle size={14} />
                <span>{pinError}</span>
              </p>
            )}

            {/* Numeric Keypad */}
            <div className="grid grid-cols-3 gap-3 w-full max-w-xs mb-6">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => {
                    if (pinInput.length < 4) {
                      const next = pinInput + digit;
                      setPinInput(next);
                      if (next.length === 4) {
                        const clientPin = getClientPin(selectedClient);
                        if (next === clientPin) {
                          localStorage.setItem(`bkyd_unlocked_${selectedClient.id}`, clientPin);
                          setIsVerifyingPin(false);
                          setPinError('');
                        } else {
                          setPinError('Incorrect 4-digit PIN. Try again.');
                        }
                      }
                    }
                  }}
                  className="h-12 rounded-2xl bg-[#F9F7F2] hover:bg-[#E6FF2B] hover:text-[#0B4550] font-black text-lg transition-all active:scale-95 shadow-xs cursor-pointer"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setPinInput('');
                  setPinError('');
                }}
                className="h-12 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-500 font-bold text-xs uppercase tracking-wider transition-all cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => {
                  if (pinInput.length < 4) {
                    const next = pinInput + '0';
                    setPinInput(next);
                    if (next.length === 4) {
                      const clientPin = getClientPin(selectedClient);
                      if (next === clientPin) {
                        localStorage.setItem(`bkyd_unlocked_${selectedClient.id}`, clientPin);
                        setIsVerifyingPin(false);
                        setPinError('');
                      } else {
                        setPinError('Incorrect 4-digit PIN. Try again.');
                      }
                    }
                  }
                }}
                className="h-12 rounded-2xl bg-[#F9F7F2] hover:bg-[#E6FF2B] hover:text-[#0B4550] font-black text-lg transition-all active:scale-95 cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setPinInput(p => p.slice(0, -1))}
                className="h-12 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-600 font-bold text-sm transition-all cursor-pointer flex items-center justify-center"
              >
                ⌫
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedClient(null);
                setIsVerifyingPin(false);
                setPinInput('');
              }}
              className="text-xs text-gray-400 hover:text-gray-600 font-bold underline cursor-pointer"
            >
              Switch Member
            </button>
          </div>
        ) : selectedClient ? (
          /* --- STEP 3: RECOGNIZED MEMBER & TODAY'S CLASSES --- */
          <div className="space-y-6 animate-in fade-in duration-300">
            {/* Member Profile Card */}
            <div className="flex items-center justify-between p-4 bg-gradient-to-r from-[#0B4550] to-[#125866] text-white rounded-3xl shadow-md">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-[#E6FF2B] text-[#0B4550] flex items-center justify-center text-lg font-black shrink-0 shadow-sm">
                  {selectedClient.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <span className="text-[9px] font-black uppercase tracking-wider text-[#E6FF2B]">Recognized Member</span>
                  <h3 className="text-base font-black truncate">{selectedClient.name}</h3>
                  <p className="text-[11px] text-gray-300 font-medium">
                    {selectedClient.unlimited ? 'Unlimited Plan' : `${selectedClient.remaining_package ?? 0} sessions remaining`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedClient(null);
                  localStorage.removeItem('last_bkyd_client_id');
                }}
                className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-[10px] font-bold transition-all shrink-0 cursor-pointer"
              >
                Switch
              </button>
            </div>

            {/* Today's Classes List */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-[#898A8D]">Today's Scheduled Classes</h4>
                <span className="text-xs font-bold text-[#0B4550] bg-[#E6FF2B] px-2.5 py-0.5 rounded-full">
                  {todaySessions.length} Available
                </span>
              </div>

              {todaySessions.length === 0 ? (
                <div className="p-8 text-center bg-[#F9F7F2] rounded-3xl border border-gray-100">
                  <Calendar size={32} className="mx-auto text-gray-300 mb-2" />
                  <p className="text-sm font-bold text-[#0B4550]">No group classes scheduled for today.</p>
                  <p className="text-xs text-gray-400 mt-1">Ask Coach Keith for 1-on-1 personal training schedule!</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {todaySessions.map((session) => {
                    const isAttended = bookings.some(
                      b => b.session_id === session.id && b.client_id === selectedClient.id && b.status === 'Attended'
                    );

                    return (
                      <div
                        key={session.id}
                        className={`p-4 rounded-3xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isAttended
                            ? 'bg-emerald-50/60 border-emerald-200'
                            : 'bg-white hover:bg-[#F9F7F2] border-gray-150 shadow-sm'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <span className="text-[10px] font-black uppercase px-2 py-0.5 bg-[#0B4550] text-[#E6FF2B] rounded-md">
                              {session.time}
                            </span>
                            {session.location && (
                              <span className="text-xs text-gray-500 font-semibold flex items-center gap-1">
                                <MapPin size={12} className="text-gray-400" />
                                {session.location.split(' | ')[0]}
                              </span>
                            )}
                          </div>
                          <h4 className="text-base font-black text-[#0B4550] truncate">{session.title}</h4>
                          <p className="text-xs text-gray-500 font-medium flex items-center gap-1 mt-0.5">
                            <User size={12} /> Coach {session.trainer || session.coach || 'Keith'}
                          </p>
                        </div>

                        {isAttended ? (
                          <div className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-100 text-emerald-800 rounded-2xl text-xs font-black shrink-0">
                            <CheckCircle2 size={16} className="text-emerald-600" />
                            <span>Checked In ✓</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isCheckingIn}
                            onClick={() => handleCheckIn(session)}
                            className="px-5 py-3 bg-[#E6FF2B] hover:bg-[#d4ee1e] text-[#0B4550] rounded-2xl text-xs font-black shadow-md hover:scale-[1.03] active:scale-[0.97] transition-all flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                          >
                            <Flame size={15} />
                            <span>Check In Now</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Direct Portal Link */}
            <div className="pt-2 text-center">
              <a
                href={`/client/${selectedClient.id}`}
                className="text-xs font-bold text-[#0B4550] hover:text-[#125866] underline inline-flex items-center gap-1"
              >
                <span>View Full BKYD Portal & Workout History</span>
                <ChevronRight size={14} />
              </a>
            </div>
          </div>
        ) : (
          /* --- STEP 4: MEMBER LOOKUP (SEARCH NAME OR PHONE) --- */
          <div className="space-y-6 animate-in fade-in duration-300">
            <div className="text-center">
              <h2 className="text-2xl font-black text-[#0B4550] mb-1">Find Your Profile</h2>
              <p className="text-xs text-gray-500 font-medium">Type your name or phone number to check in</p>
            </div>

            {/* Search Input */}
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="e.g. Keith, Aqil, 012..."
                autoFocus
                className="w-full bg-[#F9F7F2] border-2 border-gray-200 focus:border-[#0B4550] rounded-2xl py-3.5 pl-11 pr-4 text-base font-bold text-[#0B4550] outline-none transition-all"
              />
              <Search size={20} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X size={18} />
                </button>
              )}
            </div>

            {/* Filtered Clients List */}
            {searchQuery.trim() && (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {filteredClients.length === 0 ? (
                  <p className="text-xs text-gray-400 text-center py-6 font-medium">
                    No member found matching "{searchQuery}". Ask Coach Keith to add you!
                  </p>
                ) : (
                  filteredClients.map((client) => (
                    <button
                      key={client.id}
                      type="button"
                      onClick={() => handleSelectClient(client)}
                      className="w-full p-3.5 bg-[#F9F7F2] hover:bg-[#E6FF2B]/20 border border-transparent hover:border-[#E6FF2B] rounded-2xl text-left flex items-center justify-between transition-all cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#0B4550] text-[#E6FF2B] flex items-center justify-center font-black text-sm shrink-0">
                          {client.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-black text-[#0B4550] truncate group-hover:text-[#0B4550]">{client.name}</p>
                          <p className="text-xs text-gray-400 font-medium">
                            {client.phone || client.package || 'Member'}
                          </p>
                        </div>
                      </div>
                      <ChevronRight size={18} className="text-gray-400 group-hover:text-[#0B4550] shrink-0" />
                    </button>
                  ))
                )}
              </div>
            )}

            {/* Quick Helper */}
            {!searchQuery && (
              <div className="p-4 bg-[#F9F7F2] rounded-2xl text-center border border-gray-100">
                <p className="text-xs text-gray-400 font-medium">
                  Once you check in once on your phone, you will be recognized automatically on future visits! 📱✨
                </p>
              </div>
            )}
          </div>
        )}
      </main>

      {/* FOOTER */}
      <footer className="mt-8 text-center text-xs text-white/50 font-medium relative z-10">
        The Backyard Muay Thai • Powered by TrackPoint
      </footer>
    </div>
  );
}
