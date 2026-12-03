import React, { useState, useEffect } from 'react';
import {
  X, ChevronLeft, ChevronRight, Download, Share2, Flame, Trophy,
  Clock, Calendar, Sparkles, Award, Loader2
} from 'lucide-react';
import { renderWrappedStoryPng, BKYD_IG_HANDLE } from '../lib/wrappedStats';

export default function BKYDWrappedModal({ isOpen, onClose, stats, mode = 'member' }) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [storyPng, setStoryPng] = useState('');
  const [isRendering, setIsRendering] = useState(false);

  const totalSlides = mode === 'member' ? 6 : 4;

  useEffect(() => {
    if (isOpen && stats) {
      setSlideIdx(0);
      setStoryPng('');
      setIsRendering(true);
      renderWrappedStoryPng(stats, mode)
        .then((url) => setStoryPng(url))
        .catch((err) => console.error('Wrapped PNG render error:', err))
        .finally(() => setIsRendering(false));
    }
  }, [isOpen, stats, mode]);

  if (!isOpen || !stats) return null;

  const goNext = () => setSlideIdx((prev) => Math.min(totalSlides - 1, prev + 1));
  const goPrev = () => setSlideIdx((prev) => Math.max(0, prev - 1));

  const handleDownloadCard = () => {
    if (!storyPng) return;
    const link = document.createElement('a');
    link.href = storyPng;
    const slug = (stats.name || 'bkyd').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.download = `bkyd-wrapped-${stats.year}-${slug}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleShareStory = async () => {
    if (!storyPng) return;
    try {
      const res = await fetch(storyPng);
      const blob = await res.blob();
      const file = new File([blob], `bkyd-wrapped-${stats.year}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `My ${stats.year} BKYD Wrapped 🥊`,
          text: `My ${stats.year} on the mats at The Backyard Muay Thai! ${BKYD_IG_HANDLE}`
        });
        return;
      }
    } catch (e) {
      if (e?.name === 'AbortError') return;
    }
    handleDownloadCard();
  };

  const renderMemberSlide = () => {
    switch (slideIdx) {
      case 0:
        return (
          <div className="flex flex-col items-center justify-center text-center h-full px-6 animate-in fade-in zoom-in-95 duration-300">
            <div className="w-24 h-24 rounded-full bg-white p-2 border-4 border-[#E6FF2B] shadow-2xl mb-6 flex items-center justify-center overflow-hidden">
              <img src="/bkyd-logo.png" alt="BKYD" className="w-full h-full object-contain" />
            </div>
            <span className="px-4 py-1.5 rounded-full bg-[#E6FF2B] text-[#0B4550] text-xs font-black uppercase tracking-widest mb-4 shadow-md">
              BKYD WRAPPED • {stats.year}
            </span>
            <h2 className="text-4xl sm:text-5xl font-black text-white tracking-tight leading-tight mb-4">
              {stats.name.split(' ')[0]},<br />what a year on the mats.
            </h2>
            <p className="text-white/75 text-sm sm:text-base font-medium max-w-xs leading-relaxed">
              You wrapped your hands, showed up, and put in the rounds at The Backyard Muay Thai. Ready to see your {stats.year} numbers?
            </p>
          </div>
        );

      case 1:
        return (
          <div className="flex flex-col items-center justify-center text-center h-full px-6 animate-in fade-in slide-in-from-right-6 duration-300">
            <div className="w-14 h-14 rounded-2xl bg-[#E6FF2B]/15 text-[#E6FF2B] flex items-center justify-center mb-5 border border-[#E6FF2B]/30">
              <Flame size={30} />
            </div>
            <p className="text-[#E6FF2B] text-xs font-black uppercase tracking-widest mb-2">
              Total Rounds Put In
            </p>
            <div className="text-7xl sm:text-8xl font-black text-[#E6FF2B] tracking-tighter leading-none mb-2">
              {stats.totalSessions}
            </div>
            <p className="text-xl font-black text-white mb-6">
              {stats.totalSessions === 1 ? 'Session' : 'Sessions'} in {stats.year}
            </p>

            <div className="grid grid-cols-2 gap-3 w-full max-w-xs mb-6">
              <div className="bg-white/10 border border-white/15 rounded-2xl p-3.5">
                <p className="text-2xl font-black text-white">{stats.totalHours} hrs</p>
                <p className="text-[11px] font-bold text-white/60 uppercase">On the Mats</p>
              </div>
              <div className="bg-white/10 border border-white/15 rounded-2xl p-3.5">
                <p className="text-2xl font-black text-white">~{stats.estCalories.toLocaleString()}</p>
                <p className="text-[11px] font-bold text-white/60 uppercase">Est. kcal Burned</p>
              </div>
            </div>

            <div className="px-5 py-2.5 rounded-full bg-[#E6FF2B] text-[#0B4550] font-black text-xs uppercase tracking-wider shadow-lg flex items-center gap-2">
              <Trophy size={15} />
              <span>{stats.rankBadge}</span>
            </div>
          </div>
        );

      case 2:
        return (
          <div className="flex flex-col items-center justify-center text-center h-full px-6 animate-in fade-in slide-in-from-right-6 duration-300">
            <div className="w-14 h-14 rounded-2xl bg-[#E6FF2B]/15 text-[#E6FF2B] flex items-center justify-center mb-4 border border-[#E6FF2B]/30">
              <Clock size={28} />
            </div>
            <p className="text-[#E6FF2B] text-xs font-black uppercase tracking-widest mb-2">
              Your Training DNA
            </p>
            <h3 className="text-3xl font-black text-white mb-6">
              You owned <span className="text-[#E6FF2B]">{stats.favoriteDay?.label}s</span>
            </h3>

            <div className="w-full max-w-xs space-y-3 text-left">
              <div className="bg-white/10 border border-white/15 rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black text-[#E6FF2B] uppercase tracking-wider">Favorite Time</p>
                  <p className="text-lg font-black text-white">{stats.favoriteTime?.label}</p>
                </div>
                <span className="text-2xl">⏰</span>
              </div>
              <div className="bg-white/10 border border-white/15 rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black text-[#E6FF2B] uppercase tracking-wider">Most Trained With</p>
                  <p className="text-lg font-black text-white">{stats.topCoach?.label}</p>
                </div>
                <span className="text-2xl">🥊</span>
              </div>
              <div className="bg-white/10 border border-white/15 rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black text-[#E6FF2B] uppercase tracking-wider">Training Split</p>
                  <p className="text-lg font-black text-white">
                    {stats.ptCount} PT • {stats.groupCount} Group
                  </p>
                </div>
                <span className="text-2xl">💪</span>
              </div>
            </div>
          </div>
        );

      case 3:
        return (
          <div className="flex flex-col items-center justify-center text-center h-full px-6 animate-in fade-in slide-in-from-right-6 duration-300">
            <div className="w-14 h-14 rounded-2xl bg-[#E6FF2B]/15 text-[#E6FF2B] flex items-center justify-center mb-4 border border-[#E6FF2B]/30">
              <Calendar size={28} />
            </div>
            <p className="text-[#E6FF2B] text-xs font-black uppercase tracking-widest mb-2">
              Peak Momentum
            </p>
            <h3 className="text-4xl font-black text-white mb-2">
              {stats.peakMonth?.label}
            </h3>
            <p className="text-white/75 text-sm font-bold mb-8">
              was your biggest month with <span className="text-[#E6FF2B] font-black">{stats.peakMonth?.count || 0} sessions</span>!
            </p>

            <div className="w-full max-w-xs bg-gradient-to-br from-[#E6FF2B] to-[#d6f518] text-[#0B4550] rounded-3xl p-6 shadow-xl">
              <p className="text-[11px] font-black uppercase tracking-widest opacity-70 mb-1">
                Longest Weekly Streak
              </p>
              <p className="text-5xl font-black leading-none mb-1">
                {stats.bestStreak} {stats.bestStreak === 1 ? 'Week' : 'Weeks'}
              </p>
              <p className="text-xs font-extrabold opacity-80">
                Consecutive weeks showing up to BKYD 🔥
              </p>
            </div>
          </div>
        );

      case 4:
        return (
          <div className="flex flex-col items-center justify-center text-center h-full px-6 animate-in fade-in zoom-in-95 duration-300">
            <span className="text-7xl mb-4 drop-shadow-lg">{stats.archetype?.emoji || '🥊'}</span>
            <p className="text-[#E6FF2B] text-xs font-black uppercase tracking-widest mb-2">
              Your {stats.year} Fighter Persona
            </p>
            <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight mb-4">
              {stats.archetype?.title}
            </h2>
            <p className="text-white/80 text-sm sm:text-base font-medium max-w-xs leading-relaxed mb-8">
              {stats.archetype?.desc}
            </p>
            <span className="px-4 py-2 rounded-full bg-white/10 border border-white/20 text-[#E6FF2B] text-xs font-black tracking-wide">
              Tag {BKYD_IG_HANDLE} on the next slide!
            </span>
          </div>
        );

      default:
        return (
          <div className="flex flex-col items-center justify-center text-center h-full px-4 py-2 animate-in fade-in zoom-in-95 duration-300">
            <p className="text-[#E6FF2B] text-[11px] font-black uppercase tracking-widest mb-2 flex items-center gap-1.5">
              <Sparkles size={13} /> Ready for Instagram Stories
            </p>

            <div className="relative flex-1 min-h-0 max-h-[62vh] aspect-[9/16] rounded-3xl overflow-hidden shadow-2xl border-2 border-[#E6FF2B]/50 bg-[#072E36] flex items-center justify-center mb-4">
              {isRendering || !storyPng ? (
                <div className="flex flex-col items-center gap-2 text-white/70">
                  <Loader2 className="animate-spin text-[#E6FF2B]" size={28} />
                  <span className="text-xs font-bold">Rendering HD Story Card...</span>
                </div>
              ) : (
                <img src={storyPng} alt="BKYD Wrapped 2026 Story Card" className="w-full h-full object-contain" />
              )}
            </div>

            <div className="flex items-center gap-2.5 w-full max-w-xs z-30">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); handleShareStory(); }}
                disabled={!storyPng}
                className="flex-1 py-3.5 px-4 rounded-2xl bg-[#E6FF2B] text-[#0B4550] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all cursor-pointer disabled:opacity-50"
              >
                <Share2 size={16} /> Share to IG Story
              </button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); handleDownloadCard(); }}
                disabled={!storyPng}
                className="p-3.5 rounded-2xl bg-white/15 hover:bg-white/25 text-white border border-white/20 flex items-center justify-center active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                title="Save PNG Image"
              >
                <Download size={18} />
              </button>
            </div>
          </div>
        );
    }
  };

  const renderGymSlide = () => {
    switch (slideIdx) {
      case 0:
        return (
          <div className="flex flex-col items-center justify-center text-center h-full px-6 animate-in fade-in zoom-in-95 duration-300">
            <div className="w-24 h-24 rounded-full bg-white p-2 border-4 border-[#E6FF2B] shadow-2xl mb-6 overflow-hidden">
              <img src="/bkyd-logo.png" alt="BKYD" className="w-full h-full object-contain" />
            </div>
            <span className="px-4 py-1.5 rounded-full bg-[#E6FF2B] text-[#0B4550] text-xs font-black uppercase tracking-widest mb-4">
              COACH EDITION • {stats.year}
            </span>
            <h2 className="text-4xl font-black text-white tracking-tight leading-tight mb-3">
              The Backyard Muay Thai<br />Wrapped {stats.year}
            </h2>
            <p className="text-white/75 text-sm font-medium max-w-xs">
              Look at what your coaching team and community built together this year.
            </p>
          </div>
        );

      case 1:
        return (
          <div className="flex flex-col items-center justify-center text-center h-full px-6 animate-in fade-in slide-in-from-right-6 duration-300">
            <p className="text-[#E6FF2B] text-xs font-black uppercase tracking-widest mb-2">Total Gym Check-Ins</p>
            <div className="text-7xl font-black text-[#E6FF2B] leading-none mb-2">
              {stats.totalCheckIns.toLocaleString()}
            </div>
            <p className="text-lg font-black text-white mb-6">Sessions Completed Across BKYD</p>
            <div className="grid grid-cols-2 gap-3 w-full max-w-xs">
              <div className="bg-white/10 border border-white/15 rounded-2xl p-4">
                <p className="text-2xl font-black text-white">{stats.totalClassesRun}</p>
                <p className="text-[10px] font-bold text-white/60 uppercase">Classes & PTs Run</p>
              </div>
              <div className="bg-white/10 border border-white/15 rounded-2xl p-4">
                <p className="text-2xl font-black text-white">{stats.uniqueActiveMembers}</p>
                <p className="text-[10px] font-bold text-white/60 uppercase">Active Members</p>
              </div>
              <div className="bg-white/10 border border-white/15 rounded-2xl p-4">
                <p className="text-xl font-black text-[#E6FF2B]">{stats.busiestMonth?.label}</p>
                <p className="text-[10px] font-bold text-white/60 uppercase">Busiest Month</p>
              </div>
              <div className="bg-white/10 border border-white/15 rounded-2xl p-4">
                <p className="text-xl font-black text-white">{stats.mostPopularTime?.label}</p>
                <p className="text-[10px] font-bold text-white/60 uppercase">Peak Slot</p>
              </div>
            </div>
          </div>
        );

      case 2:
        return (
          <div className="flex flex-col items-center justify-center text-center h-full px-6 animate-in fade-in slide-in-from-right-6 duration-300">
            <Award size={38} className="text-[#E6FF2B] mb-3" />
            <p className="text-[#E6FF2B] text-xs font-black uppercase tracking-widest mb-1">Hall of Fame</p>
            <h3 className="text-2xl font-black text-white mb-5">Top 5 BKYD Grinders</h3>
            <div className="w-full max-w-xs space-y-2.5 text-left">
              {(stats.topMembers || []).map((m, idx) => (
                <div
                  key={m.id || idx}
                  className={`flex items-center justify-between px-4 py-3 rounded-2xl border ${
                    idx === 0
                      ? 'bg-[#E6FF2B] text-[#0B4550] border-[#E6FF2B]'
                      : 'bg-white/10 text-white border-white/15'
                  }`}
                >
                  <span className="font-black text-sm truncate">
                    #{idx + 1} {m.name}
                  </span>
                  <span className="font-black text-xs shrink-0 ml-2">{m.count} sessions</span>
                </div>
              ))}
            </div>
          </div>
        );

      default:
        return (
          <div className="flex flex-col items-center justify-center text-center h-full px-4 py-2 animate-in fade-in zoom-in-95 duration-300">
            <p className="text-[#E6FF2B] text-[11px] font-black uppercase tracking-widest mb-2 flex items-center gap-1.5">
              <Sparkles size={13} /> Post to {BKYD_IG_HANDLE} Story
            </p>
            <div className="relative flex-1 min-h-0 max-h-[62vh] aspect-[9/16] rounded-3xl overflow-hidden shadow-2xl border-2 border-[#E6FF2B]/50 bg-[#072E36] flex items-center justify-center mb-4">
              {isRendering || !storyPng ? (
                <Loader2 className="animate-spin text-[#E6FF2B]" size={28} />
              ) : (
                <img src={storyPng} alt="BKYD Gym Wrapped" className="w-full h-full object-contain" />
              )}
            </div>
            <div className="flex items-center gap-2.5 w-full max-w-xs z-30">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); handleShareStory(); }}
                disabled={!storyPng}
                className="flex-1 py-3.5 px-4 rounded-2xl bg-[#E6FF2B] text-[#0B4550] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <Share2 size={16} /> Share Story Card
              </button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); handleDownloadCard(); }}
                disabled={!storyPng}
                className="p-3.5 rounded-2xl bg-white/15 hover:bg-white/25 text-white border border-white/20 cursor-pointer"
                title="Download PNG"
              >
                <Download size={18} />
              </button>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="fixed inset-0 z-[240] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-md h-[88vh] max-h-[780px] rounded-[2.5rem] bg-gradient-to-br from-[#072E36] via-[#0B4550] to-[#041C21] border border-white/15 shadow-2xl overflow-hidden flex flex-col">
        {/* Decorative background glows */}
        <div className="pointer-events-none absolute -top-20 -right-20 w-64 h-64 rounded-full bg-[#E6FF2B]/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-20 w-64 h-64 rounded-full bg-[#E6FF2B]/15 blur-3xl" />

        {/* Story Progress Bars */}
        <div className="relative z-30 px-4 pt-4 pb-2 flex items-center gap-1.5">
          {Array.from({ length: totalSlides }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setSlideIdx(idx)}
              className="flex-1 h-1.5 rounded-full bg-white/20 overflow-hidden cursor-pointer"
              aria-label={`Slide ${idx + 1}`}
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  idx <= slideIdx ? 'bg-[#E6FF2B] w-full' : 'w-0'
                }`}
              />
            </button>
          ))}
        </div>

        {/* Top Bar: Brand + Close */}
        <div className="relative z-30 px-5 py-1.5 flex items-center justify-between">
          <span className="text-[11px] font-black text-white/80 tracking-wider uppercase">
            The Backyard Muay Thai • {stats.year}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Slide Content Area (tap left/right to navigate on slides before final card) */}
        <div
          className="relative z-20 flex-1 min-h-0"
          onClick={(e) => {
            if (slideIdx === totalSlides - 1) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const x = e.clientX - rect.left;
            if (x < rect.width * 0.35) goPrev();
            else goNext();
          }}
        >
          {mode === 'member' ? renderMemberSlide() : renderGymSlide()}
        </div>

        {/* Bottom Navigation Controls */}
        <div className="relative z-30 px-5 pb-5 pt-2 flex items-center justify-between">
          <button
            type="button"
            onClick={goPrev}
            disabled={slideIdx === 0}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-black flex items-center gap-1 disabled:opacity-25 cursor-pointer"
          >
            <ChevronLeft size={15} /> Back
          </button>

          <span className="text-[11px] font-bold text-white/50">
            {slideIdx + 1} / {totalSlides}
          </span>

          {slideIdx < totalSlides - 1 ? (
            <button
              type="button"
              onClick={goNext}
              className="px-4 py-2 rounded-xl bg-[#E6FF2B] text-[#0B4550] text-xs font-black flex items-center gap-1 shadow-md cursor-pointer"
            >
              Next <ChevronRight size={15} />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-black cursor-pointer"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
