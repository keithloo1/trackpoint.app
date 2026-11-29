import React, { useState } from 'react';
import { QRCodeSVG } from '../lib/qrcode';
import { X, Printer, Copy, Check, ExternalLink, QrCode, Sparkles } from 'lucide-react';

export default function StudioQRModal({ isOpen, onClose }) {
  const [copied, setCopied] = useState(false);
  const checkInUrl = `${window.location.origin}/checkin`;

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(checkInUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      {/* Print Specific CSS */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #printable-qr-stand, #printable-qr-stand * {
            visibility: visible;
          }
          #printable-qr-stand {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            height: 100%;
            background: white !important;
            padding: 40px !important;
            box-shadow: none !important;
            border: none !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="bg-white rounded-[2.5rem] p-6 sm:p-8 max-w-lg w-full shadow-2xl relative border border-gray-100 flex flex-col items-center text-center animate-in zoom-in-95 duration-200">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="no-print absolute top-5 right-5 w-10 h-10 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 hover:text-gray-800 flex items-center justify-center transition-all cursor-pointer"
        >
          <X size={18} />
        </button>

        {/* PRINTABLE STAND CONTAINER */}
        <div id="printable-qr-stand" className="flex flex-col items-center text-center w-full">
          {/* Header & Logo */}
          <div className="w-16 h-16 rounded-3xl bg-[#0B4550] text-[#E6FF2B] flex items-center justify-center text-3xl shadow-md mb-4 border border-[#E6FF2B]/30">
            🥊
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-[#0B4550] tracking-tight uppercase mb-1">
            The Backyard Muay Thai
          </h2>
          <p className="text-xs font-black uppercase tracking-widest text-[#E6FF2B] bg-[#0B4550] px-3 py-1 rounded-full mb-6">
            Member Check-In Stand
          </p>

          {/* QR Code Container */}
          <div className="p-6 bg-white rounded-3xl border-4 border-[#0B4550] shadow-xl mb-4 relative group">
            <QRCodeSVG
              value={checkInUrl}
              size={220}
              fgColor="#0B4550"
              bgColor="#FFFFFF"
            />
          </div>

          <p className="text-sm font-black text-[#0B4550] mb-1">
            Scan to Check In for Class 📱
          </p>
          <p className="text-xs text-gray-400 font-semibold max-w-xs mb-6">
            Open your phone's camera, scan the QR code, and tap your name to record your attendance.
          </p>
        </div>

        {/* CONTROLS (HIDDEN WHEN PRINTING) */}
        <div className="no-print w-full flex flex-col gap-3 pt-2 border-t border-gray-100">
          <div className="flex items-center gap-2 bg-[#F9F7F2] p-2 rounded-2xl border border-gray-150">
            <input
              type="text"
              readOnly
              value={checkInUrl}
              className="bg-transparent text-xs font-bold text-[#0B4550] px-3 flex-1 outline-none truncate"
            />
            <button
              onClick={handleCopy}
              className="px-3 py-2 bg-white hover:bg-[#0B4550] text-[#0B4550] hover:text-[#E6FF2B] rounded-xl text-xs font-bold flex items-center gap-1 shadow-xs transition-all shrink-0 cursor-pointer border border-gray-150"
            >
              {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
              <span>{copied ? 'Copied' : 'Copy Link'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 w-full">
            <button
              onClick={handlePrint}
              className="py-3 bg-[#0B4550] hover:bg-[#125866] text-white rounded-2xl text-xs font-black flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
            >
              <Printer size={16} />
              <span>Print A4 Stand</span>
            </button>

            <a
              href="/checkin"
              target="_blank"
              rel="noreferrer"
              className="py-3 bg-[#E6FF2B] hover:bg-[#d4ee1e] text-[#0B4550] rounded-2xl text-xs font-black flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
            >
              <ExternalLink size={16} />
              <span>Open Kiosk Mode</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
