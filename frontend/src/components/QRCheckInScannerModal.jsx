import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import jsQR from 'jsqr';
import { X, QrCode, Camera, CheckCircle2, AlertCircle, RefreshCw, Clock, Sparkles, ShieldCheck } from 'lucide-react';

// Validates that the scanned QR code belongs to this gym's studio check-in stand
function isValidGymCheckInQR(rawText) {
  if (!rawText || typeof rawText !== 'string') return false;
  const normalized = rawText.trim().toLowerCase();
  return (
    normalized.includes('/checkin') ||
    normalized.includes('trackpoint.app/checkin') ||
    normalized.startsWith('trackpoint-checkin:') ||
    normalized.startsWith('bkyd-checkin')
  );
}

export default function QRCheckInScannerModal({
  isOpen,
  onClose,
  gymName = 'The Backyard Muay Thai',
  todayOptions = [], // Array of { session, isScheduledByMe, alreadyAttended, isPt }
  isUnlimited = false,
  isSubmitting = false,
  onSelectClassAfterScan,
  onVerifiedAutoCheckIn
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const lastDecodeAtRef = useRef(0);
  const scannedLockRef = useRef(false);

  const [step, setStep] = useState('scanning'); // 'scanning' | 'verified-pick' | 'processing'
  const [cameraError, setCameraError] = useState('');
  const [scanWarning, setScanWarning] = useState('');
  const [retrySeed, setRetrySeed] = useState(0);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
      } catch {}
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setStep('scanning');
      setCameraError('');
      setScanWarning('');
      scannedLockRef.current = false;
      return;
    }

    let cancelled = false;
    scannedLockRef.current = false;
    setStep('scanning');
    setCameraError('');
    setScanWarning('');

    const startCamera = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Camera access is not available on this browser. Please open your portal in Safari or Chrome over HTTPS.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          },
          audio: false
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          video.setAttribute('playsinline', 'true');
          await video.play().catch(() => {});
        }

        const scanLoop = (ts) => {
          if (cancelled || scannedLockRef.current) return;

          if (ts - lastDecodeAtRef.current >= 120) {
            lastDecodeAtRef.current = ts;
            const v = videoRef.current;
            const c = canvasRef.current;
            if (v && c && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
              const scale = Math.min(1, 640 / v.videoWidth);
              const w = Math.floor(v.videoWidth * scale);
              const h = Math.floor(v.videoHeight * scale);
              if (c.width !== w) c.width = w;
              if (c.height !== h) c.height = h;
              const ctx = c.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(v, 0, 0, w, h);
                const imgData = ctx.getImageData(0, 0, w, h);
                const code = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
                if (code && code.data) {
                  if (isValidGymCheckInQR(code.data)) {
                    scannedLockRef.current = true;
                    stopCamera();
                    try {
                      if (navigator.vibrate) navigator.vibrate(70);
                    } catch {}
                    handleValidScan();
                    return;
                  } else {
                    setScanWarning('That is not the studio check-in QR code. Please scan the QR stand at the gym front desk.');
                  }
                }
              }
            }
          }

          rafRef.current = requestAnimationFrame(scanLoop);
        };

        rafRef.current = requestAnimationFrame(scanLoop);
      } catch (err) {
        if (cancelled) return;
        const msg =
          err?.name === 'NotAllowedError'
            ? 'Camera permission was denied. Please allow Camera access in your phone browser settings and tap Retry.'
            : err?.name === 'NotFoundError'
              ? 'No camera detected on this device.'
              : `Could not open camera: ${err?.message || 'Unknown error'}`;
        setCameraError(msg);
      }
    };

    const handleValidScan = () => {
      // Unattended options available today
      const unattended = (todayOptions || []).filter((o) => !o.alreadyAttended);
      const scheduledUnattended = unattended.filter((o) => o.isScheduledByMe);

      // Priority 1: If member has exactly 1 scheduled booking today (e.g. 1-on-1 PT or pre-booked group),
      // auto-confirm attendance immediately with zero extra tap!
      if (scheduledUnattended.length === 1) {
        setStep('processing');
        onVerifiedAutoCheckIn(scheduledUnattended[0]);
        return;
      }

      // Priority 2: If there is only 1 eligible class today total, auto-check-in immediately!
      if (unattended.length === 1) {
        setStep('processing');
        onVerifiedAutoCheckIn(unattended[0]);
        return;
      }

      // Priority 3: Multiple options today (e.g. 6pm, 7pm, 6-8pm group classes) -> let member pick the exact slot
      setStep('verified-pick');
    };

    startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen, retrySeed]);

  if (!isOpen) return null;

  const unattendedOptions = (todayOptions || []).filter((o) => !o.alreadyAttended);
  const alreadyAttendedOptions = (todayOptions || []).filter((o) => o.alreadyAttended);

  const modalContent = (
    <div
      className="fixed inset-0 z-[9990] bg-[#062329]/92 flex items-center justify-center p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <style>{`
        @keyframes qrScanLine {
          0%, 100% { transform: translateY(0%); opacity: 0.9; }
          50% { transform: translateY(210px); opacity: 1; }
        }
        .qr-scan-line {
          animation: qrScanLine 2.2s ease-in-out infinite;
        }
      `}</style>

      <div
        className="w-full max-w-md bg-[#0B4550] text-white rounded-[2.5rem] overflow-hidden shadow-2xl border border-[#E6FF2B]/30 relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between px-6 pt-5 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#E6FF2B] text-[#0B4550] flex items-center justify-center shadow-sm">
              <QrCode size={18} />
            </div>
            <div>
              <h3 className="text-base font-black leading-tight">Studio QR Check-In</h3>
              <p className="text-[11px] text-white/70 font-semibold">{gymName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* STEP 1: LIVE CAMERA QR SCANNER */}
        {step === 'scanning' && (
          <div className="px-6 pb-6 space-y-4">
            <div className="relative w-full aspect-square max-h-[320px] rounded-3xl overflow-hidden bg-black border-2 border-white/15 shadow-inner flex items-center justify-center">
              {cameraError ? (
                <div className="p-6 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-red-500/20 text-red-300 flex items-center justify-center mx-auto">
                    <Camera size={24} />
                  </div>
                  <p className="text-xs font-bold text-white/90 leading-relaxed">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => setRetrySeed((s) => s + 1)}
                    className="px-4 py-2 rounded-xl bg-[#E6FF2B] text-[#0B4550] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw size={14} /> Retry Camera
                  </button>
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className="w-full h-full object-cover"
                  />
                  <canvas ref={canvasRef} className="hidden" />

                  {/* Viewfinder overlay */}
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="w-56 h-56 relative">
                      {/* 4 Neon Corner Brackets */}
                      <span className="absolute top-0 left-0 w-9 h-9 border-t-4 border-l-4 border-[#E6FF2B] rounded-tl-2xl" />
                      <span className="absolute top-0 right-0 w-9 h-9 border-t-4 border-r-4 border-[#E6FF2B] rounded-tr-2xl" />
                      <span className="absolute bottom-0 left-0 w-9 h-9 border-b-4 border-l-4 border-[#E6FF2B] rounded-bl-2xl" />
                      <span className="absolute bottom-0 right-0 w-9 h-9 border-b-4 border-r-4 border-[#E6FF2B] rounded-br-2xl" />
                      {/* Animated Laser Line */}
                      <div className="qr-scan-line absolute top-1 left-2 right-2 h-0.5 bg-[#E6FF2B] shadow-[0_0_12px_#E6FF2B]" />
                    </div>
                  </div>
                </>
              )}
            </div>

            {scanWarning && (
              <div className="p-3 rounded-2xl bg-amber-500/20 border border-amber-300/40 text-amber-100 text-xs font-bold flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5 text-amber-300" />
                <span>{scanWarning}</span>
              </div>
            )}

            <div className="bg-white/10 rounded-2xl p-3.5 text-center space-y-1">
              <p className="text-xs font-black text-[#E6FF2B]">Point your camera at the gym QR stand</p>
              <p className="text-[11px] text-white/75 font-medium">
                Scanning verifies you are at the gym so you never check in by accident.
              </p>
            </div>
          </div>
        )}

        {/* STEP 2: PROCESSING */}
        {step === 'processing' && (
          <div className="px-6 py-12 text-center space-y-3">
            <div className="w-16 h-16 rounded-full bg-[#E6FF2B] text-[#0B4550] flex items-center justify-center mx-auto animate-bounce shadow-lg">
              <CheckCircle2 size={34} />
            </div>
            <h4 className="text-xl font-black text-white">Studio QR Verified!</h4>
            <p className="text-xs text-white/75 font-semibold">Recording your attendance & stamping your card...</p>
          </div>
        )}

        {/* STEP 3: STUDIO QR VERIFIED — PICK CLASS (when multiple classes run today) */}
        {step === 'verified-pick' && (
          <div className="px-6 pb-6 space-y-4">
            <div className="p-3.5 rounded-2xl bg-emerald-500/20 border border-emerald-300/40 flex items-center gap-2.5">
              <ShieldCheck size={20} className="text-[#E6FF2B] shrink-0" />
              <div>
                <p className="text-xs font-black text-[#E6FF2B]">Studio QR Verified ✓</p>
                <p className="text-[11px] text-white/85 font-medium">
                  Select the class you are attending right now:
                </p>
              </div>
            </div>

            {unattendedOptions.length === 0 ? (
              <div className="p-5 rounded-2xl bg-white/10 text-center space-y-2">
                <p className="text-sm font-black text-white">
                  {alreadyAttendedOptions.length > 0
                    ? "You're already checked in for today's class! 🥊"
                    : 'No classes scheduled for today.'}
                </p>
                <p className="text-xs text-white/70 font-medium">
                  {alreadyAttendedOptions.length > 0
                    ? alreadyAttendedOptions.map((o) => `${o.session.title} (${o.session.time})`).join(', ')
                    : 'Check with your coach if you are dropping in for an unscheduled session.'}
                </p>
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-2.5 pr-0.5">
                {unattendedOptions.map((opt) => (
                  <button
                    key={opt.session.id}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      setStep('processing');
                      onSelectClassAfterScan(opt);
                    }}
                    className={`w-full text-left p-4 rounded-2xl border-2 transition-all active:scale-[0.98] cursor-pointer flex items-center justify-between gap-3 ${
                      opt.isScheduledByMe
                        ? 'bg-[#E6FF2B] text-[#0B4550] border-[#E6FF2B] shadow-md'
                        : 'bg-white text-[#0B4550] border-white hover:border-[#E6FF2B]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                        {opt.isScheduledByMe ? (
                          <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#0B4550] text-[#E6FF2B]">
                            Scheduled • Confirm Attendance
                          </span>
                        ) : (
                          <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#0B4550]/10 text-[#0B4550]">
                            Group Walk-In • {isUnlimited ? 'Unlimited' : '-1 Credit'}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-black truncate">{opt.session.title}</p>
                      <p className="text-[11px] font-bold opacity-75 flex items-center gap-1 mt-0.5">
                        <Clock size={11} /> {opt.session.time}
                      </p>
                    </div>
                    <div className="px-3 py-2 rounded-xl bg-[#0B4550] text-[#E6FF2B] text-[11px] font-black shrink-0 flex items-center gap-1">
                      <Sparkles size={12} /> Stamp
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
