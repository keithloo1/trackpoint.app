import React from 'react';
import { BellRing, CheckCircle2, Smartphone, Send, AlertCircle, BellOff, Loader2 } from 'lucide-react';
import { isIOSDevice, isStandalonePWA, isPushSupported } from '../lib/webPush';

export default function PushNotificationCard({
  compact = false,
  pushSubscribed = false,
  pushBusy = false,
  pushStatusMsg = null,
  subscribedCount = 0,
  onEnable,
  onDisable,
  onSendTest
}) {
  const isIOS = isIOSDevice();
  const isStandalone = isStandalonePWA();
  const supported = isPushSupported();
  const needsIOSHomeScreen = isIOS && !isStandalone;

  return (
    <div
      className={
        compact
          ? 'mb-6 p-4 rounded-2xl bg-[#F9F7F2] border border-gray-150 space-y-3'
          : 'bg-white rounded-3xl p-5 md:p-8 shadow-sm border border-gray-100 space-y-5'
      }
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`${
              compact ? 'w-9 h-9 rounded-xl' : 'w-12 h-12 rounded-2xl'
            } bg-[#0B4550] text-[#E6FF2B] flex items-center justify-center shrink-0 shadow-sm`}
          >
            <BellRing size={compact ? 18 : 22} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className={`${compact ? 'text-xs' : 'text-xl'} font-black text-[#0B4550]`}>
                Lock-Screen Push Notifications
              </h3>
              {pushSubscribed ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                  <CheckCircle2 size={12} /> Active on This Device
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-[#898A8D] bg-gray-200/70 px-2.5 py-0.5 rounded-full">
                  Not Enabled
                </span>
              )}
            </div>
            <p className={`${compact ? 'text-[11px]' : 'text-xs'} text-[#898A8D] font-medium mt-1`}>
              {pushSubscribed
                ? `Background push is armed (${subscribedCount} device${subscribedCount === 1 ? '' : 's'} connected). Alerts arrive on your lock screen even when TrackPoint is closed.`
                : 'Receive your 8:00 AM daily briefing, new IG trial bookings, and QR check-ins straight on your lock screen — even when the app is closed.'}
            </p>
          </div>
        </div>
      </div>

      {needsIOSHomeScreen && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-start gap-2">
          <Smartphone size={16} className="shrink-0 mt-0.5 text-amber-600" />
          <span>
            <strong>iPhone / iPad Tip:</strong> Apple only delivers lock-screen Web Push to apps opened from your Home Screen. Tap <strong>Share → Add to Home Screen</strong>, then open TrackPoint from that icon and enable push.
          </span>
        </div>
      )}

      {!supported && !needsIOSHomeScreen && (
        <div className="p-3 rounded-xl bg-gray-100 border border-gray-200 text-gray-600 text-xs font-semibold flex items-start gap-2">
          <AlertCircle size={15} className="shrink-0 mt-0.5" />
          <span>This browser does not support background Web Push. Try Chrome, Edge, or Safari (Home Screen PWA on iOS 16.4+).</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        {!pushSubscribed ? (
          <button
            type="button"
            disabled={pushBusy || (!supported && !needsIOSHomeScreen)}
            onClick={onEnable}
            className="bg-[#0B4550] text-[#E6FF2B] px-4 py-2.5 rounded-xl font-black text-xs shadow-sm hover:brightness-110 active:scale-95 transition-all disabled:opacity-50 flex items-center gap-2 cursor-pointer"
          >
            {pushBusy ? <Loader2 size={14} className="animate-spin" /> : <BellRing size={14} />}
            <span>{pushBusy ? 'Enabling...' : 'Enable Lock-Screen Push'}</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={pushBusy}
              onClick={onSendTest}
              className="bg-[#0B4550] text-[#E6FF2B] px-4 py-2.5 rounded-xl font-black text-xs shadow-sm hover:brightness-110 active:scale-95 transition-all disabled:opacity-50 flex items-center gap-2 cursor-pointer"
            >
              {pushBusy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              <span>{pushBusy ? 'Sending...' : 'Send Test Lock-Screen Push'}</span>
            </button>
            <button
              type="button"
              disabled={pushBusy}
              onClick={onDisable}
              className="bg-white border border-gray-200 hover:border-red-200 hover:text-red-600 text-[#898A8D] px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
            >
              <BellOff size={14} />
              <span>Disable on This Device</span>
            </button>
          </>
        )}
      </div>

      {!compact && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          <div className="p-3 rounded-2xl bg-[#F9F7F2] border border-gray-100">
            <p className="text-[11px] font-black text-[#0B4550]">☀️ 8:00 AM Briefing</p>
            <p className="text-[11px] text-[#898A8D] font-medium mt-0.5">Daily classes, birthdays, low packages & due reminders</p>
          </div>
          <div className="p-3 rounded-2xl bg-[#F9F7F2] border border-gray-100">
            <p className="text-[11px] font-black text-[#0B4550]">🥋 Instant Trial Leads</p>
            <p className="text-[11px] text-[#898A8D] font-medium mt-0.5">Immediate ping whenever someone books via /trial</p>
          </div>
          <div className="p-3 rounded-2xl bg-[#F9F7F2] border border-gray-100">
            <p className="text-[11px] font-black text-[#0B4550]">🥊 Member Check-Ins</p>
            <p className="text-[11px] text-[#898A8D] font-medium mt-0.5">Live arrival alert when members scan /checkin</p>
          </div>
        </div>
      )}

      {pushStatusMsg && (
        <div
          className={`p-3 rounded-xl text-xs font-bold flex items-start gap-2 ${
            pushStatusMsg.type === 'error'
              ? 'bg-red-50 text-red-700 border border-red-100'
              : 'bg-emerald-50 text-emerald-700 border border-emerald-100'
          }`}
        >
          {pushStatusMsg.type === 'error' ? (
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
          )}
          <span>{pushStatusMsg.text}</span>
        </div>
      )}
    </div>
  );
}
