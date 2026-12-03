import React, { useState, useEffect } from 'react';
import {
  X, Send, Copy, Check, MessageSquare, AlertCircle, Phone, Sparkles, RefreshCw
} from 'lucide-react';
import {
  normalizeMalaysianPhone,
  formatDisplayPhone,
  buildWhatsAppUrl,
  generateWhatsAppMessage,
  TEMPLATE_LABELS
} from '../lib/whatsapp';

export default function WhatsAppModal({
  isOpen,
  onClose,
  client,
  initialType = 'session_reminder',
  data = {},
  customTemplates = {},
  settings = {}
}) {
  const [selectedType, setSelectedType] = useState(initialType);
  const [messageText, setMessageText] = useState('');
  const [customPhone, setCustomPhone] = useState('');
  const [copied, setCopied] = useState(false);

  // Sync state when modal opens or client/type changes
  useEffect(() => {
    if (isOpen) {
      setSelectedType(initialType);
      const phoneToUse = client?.phone || data?.phone || '';
      setCustomPhone(phoneToUse);

      const mergedData = {
        ...data,
        client,
        gym_name: settings?.company_name || 'TrackPoint',
        bank_name: settings?.bank_name || '',
        bank_account_name: settings?.bank_account_name || '',
        bank_account_number: settings?.bank_account_number || ''
      };

      const generated =
        initialType === 'custom' && data?.customMessage
          ? data.customMessage
          : generateWhatsAppMessage(initialType, mergedData, customTemplates);
      setMessageText(generated);
      setCopied(false);
    }
  }, [isOpen, client, initialType, data, customTemplates, settings]);

  if (!isOpen) return null;

  const activePhone = customPhone || client?.phone || '';
  const normalizedPhone = normalizeMalaysianPhone(activePhone);
  const hasValidPhone = Boolean(normalizedPhone);

  const handleTypeChange = (newType) => {
    setSelectedType(newType);
    const mergedData = {
      ...data,
      client,
      gym_name: settings?.company_name || 'TrackPoint',
      bank_name: settings?.bank_name || '',
      bank_account_name: settings?.bank_account_name || '',
      bank_account_number: settings?.bank_account_number || ''
    };
    const generated = generateWhatsAppMessage(newType, mergedData, customTemplates);
    setMessageText(generated);
  };

  const handleResetToDefault = () => {
    const mergedData = {
      ...data,
      client,
      gym_name: settings?.company_name || 'TrackPoint',
      bank_name: settings?.bank_name || '',
      bank_account_name: settings?.bank_account_name || '',
      bank_account_number: settings?.bank_account_number || ''
    };
    const generated = generateWhatsAppMessage(selectedType, mergedData, customTemplates);
    setMessageText(generated);
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(messageText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      console.error('Failed to copy message:', err);
    }
  };

  const handleOpenWhatsApp = () => {
    if (!hasValidPhone) return;
    const url = buildWhatsAppUrl(activePhone, messageText);
    window.open(url, '_blank', 'noopener,noreferrer');
    onClose();
  };

  const availableTypes = [
    'session_reminder',
    'booking_confirmation',
    'portal_invite',
    'wrapped_2026',
    'low_package',
    'membership_expiry',
    'workout_summary',
    'payment_receipt',
    'inactivity_checkin',
    'birthday',
    'custom'
  ];

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-gray-150 overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200">

        {/* Header */}
        <div className="px-6 py-5 bg-[#0B4550] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#25D366] text-white flex items-center justify-center shadow-md shrink-0">
              <MessageSquare size={20} className="fill-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-base text-white truncate">WhatsApp Coach Dispatch</h3>
                <span className="text-[10px] font-black uppercase tracking-wider bg-[#25D366]/20 text-[#25D366] px-2 py-0.5 rounded-full border border-[#25D366]/30 shrink-0">
                  Live
                </span>
              </div>
              <p className="text-xs text-gray-300 font-medium truncate mt-0.5">
                {client?.name ? `To: ${client.name}` : 'Direct Client Message'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer shrink-0 ml-2"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body Content */}
        <div className="p-5 overflow-y-auto space-y-4 text-[#0B4550]">

          {/* Client & Phone Banner */}
          <div className="bg-[#F9F7F2] rounded-2xl p-3.5 border border-gray-150 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#898A8D] uppercase tracking-wider">Client Recipient</span>
              <span className="font-extrabold text-[#0B4550]">{client?.name || 'Client'}</span>
            </div>
            <div className="flex items-center gap-2 pt-1 border-t border-gray-200/60">
              <Phone size={14} className="text-[#898A8D] shrink-0" />
              <input
                type="text"
                value={customPhone}
                onChange={(e) => setCustomPhone(e.target.value)}
                placeholder="Enter Malaysian Phone (e.g. 012-345 6789)"
                className="w-full bg-transparent font-bold text-xs text-[#0B4550] outline-none placeholder-gray-400"
              />
              {hasValidPhone ? (
                <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md shrink-0 border border-emerald-100">
                  {formatDisplayPhone(activePhone)}
                </span>
              ) : (
                <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md shrink-0 border border-rose-100">
                  Phone Missing
                </span>
              )}
            </div>
          </div>

          {/* Template Selectors */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[11px] font-extrabold text-[#898A8D] uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles size={13} className="text-[#0B4550]" /> Message Category
              </label>
              <button
                type="button"
                onClick={handleResetToDefault}
                className="text-[11px] font-bold text-[#0B4550] hover:text-emerald-600 flex items-center gap-1 transition-colors"
                title="Reset message text to default"
              >
                <RefreshCw size={11} /> Reset template
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {availableTypes.map(t => {
                const isSelected = selectedType === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleTypeChange(t)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#0B4550] text-[#E6FF2B] shadow-sm scale-[1.02]'
                        : 'bg-[#F9F7F2] text-[#0B4550]/70 hover:bg-gray-200/70 hover:text-[#0B4550]'
                    }`}
                  >
                    {TEMPLATE_LABELS[t] || t}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Editable Text Area */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-extrabold text-[#898A8D] uppercase tracking-wider">
                Message Content (Editable)
              </label>
              <span className="text-[10px] font-semibold text-gray-400">
                {messageText.length} characters
              </span>
            </div>
            <textarea
              rows="6"
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              className="w-full bg-[#F9F7F2]/60 border border-gray-200 rounded-2xl p-3.5 text-xs font-medium text-[#0B4550] leading-relaxed outline-none focus:border-[#25D366] focus:bg-white transition-all resize-none"
              placeholder="Type your message here..."
            />
          </div>

          {!hasValidPhone && (
            <div className="p-3 bg-amber-50 border border-amber-200/80 rounded-2xl flex items-start gap-2.5 text-amber-800">
              <AlertCircle size={16} className="text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs">
                <p className="font-bold">No valid phone number detected</p>
                <p className="text-[11px] text-amber-700 mt-0.5">
                  Enter the phone number above to launch directly into WhatsApp, or click <strong>Copy Message</strong> to paste it manually.
                </p>
              </div>
            </div>
          )}

        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-gray-50 border-t border-gray-150 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={handleCopyMessage}
            className={`px-4 py-3 rounded-2xl text-xs font-bold transition-all flex items-center gap-1.5 border ${
              copied
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 shadow-sm'
                : 'bg-white text-[#0B4550] border-gray-200 hover:bg-gray-100'
            }`}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? 'Copied to Clipboard!' : 'Copy Text'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-3 rounded-2xl text-xs font-bold text-[#898A8D] hover:text-[#0B4550] hover:bg-gray-100 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!hasValidPhone}
              onClick={handleOpenWhatsApp}
              className="px-5 py-3 rounded-2xl text-xs font-black text-white bg-[#25D366] hover:bg-[#20bd5a] disabled:opacity-40 disabled:hover:bg-[#25D366] shadow-md hover:shadow-lg active:scale-95 transition-all flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              <Send size={15} />
              Open in WhatsApp
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
