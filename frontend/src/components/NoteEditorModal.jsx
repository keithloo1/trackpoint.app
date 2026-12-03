import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft, Pin, Trash2, Check, User, Clock, Plus, X,
  Mic, MicOff, CheckSquare, Square, PenTool, FileText,
  MessageSquare, Lock, Sparkles, CheckCircle2, RotateCw
} from 'lucide-react';
import HandwritingCanvas from './HandwritingCanvas';
import {
  NOTE_CATEGORIES,
  NOTE_COLORS,
  NOTE_TEMPLATES,
  getColorMeta,
  addDaysToDateStr,
  formatNoteForWhatsApp
} from '../lib/notesConfig';

export default function NoteEditorModal({
  isOpen,
  onClose,
  editingNote,
  noteFormData,
  setNoteFormData,
  clients = [],
  todayDateStr,
  formatNoteDate,
  onSave,
  onDelete,
  onSendWhatsApp,
  initialMode = 'text' // 'text' | 'handwrite'
}) {
  const [editorTab, setEditorTab] = useState('text'); // 'text' | 'handwrite'
  const [newChecklistText, setNewChecklistText] = useState('');
  const [showTemplates, setShowTemplates] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState('');
  const recognitionRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      // If opening an existing note that ONLY has a drawing and no typed body, jump straight to Handwriting tab!
      if (initialMode === 'handwrite') {
        setEditorTab('handwrite');
      } else if (editingNote && editingNote.drawing && !editingNote.body?.trim()) {
        setEditorTab('handwrite');
      } else {
        setEditorTab('text');
      }
      setShowTemplates(!editingNote);
      setNewChecklistText('');
      setSpeechError('');
    } else {
      // Stop dictation if modal closes
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch (e) {}
        recognitionRef.current = null;
      }
      setIsListening(false);
    }
  }, [isOpen, editingNote, initialMode]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch (e) {}
      }
    };
  }, []);

  if (!isOpen) return null;

  const SpeechRecognitionAPI =
    typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

  const handleToggleDictation = () => {
    setSpeechError('');
    if (!SpeechRecognitionAPI) {
      setSpeechError('Voice dictation is not supported in this browser. Try Safari or Chrome.');
      return;
    }

    if (isListening && recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch (e) {}
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.lang = 'en-US';

      recognition.onstart = () => setIsListening(true);
      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };
      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed') {
          setSpeechError('Microphone permission blocked. Allow mic access in browser settings.');
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setSpeechError(`Voice input error: ${event.error}`);
        }
      };
      recognition.onresult = (event) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            transcript += event.results[i][0].transcript;
          }
        }
        if (transcript.trim()) {
          setNoteFormData((prev) => ({
            ...prev,
            body: prev.body ? `${prev.body.trimEnd()} ${transcript.trim()}` : transcript.trim()
          }));
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (e) {
      setSpeechError('Could not start voice dictation.');
      setIsListening(false);
    }
  };

  const checklist = Array.isArray(noteFormData.checklist) ? noteFormData.checklist : [];
  const completedChecklistCount = checklist.filter((i) => i.done).length;

  const handleAddChecklistItem = () => {
    const trimmed = newChecklistText.trim();
    if (!trimmed) return;
    const item = { id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, text: trimmed, done: false };
    setNoteFormData((prev) => ({
      ...prev,
      checklist: [...(Array.isArray(prev.checklist) ? prev.checklist : []), item]
    }));
    setNewChecklistText('');
  };

  const handleToggleChecklistItem = (id) => {
    setNoteFormData((prev) => ({
      ...prev,
      checklist: (prev.checklist || []).map((item) =>
        item.id === id ? { ...item, done: !item.done } : item
      )
    }));
  };

  const handleUpdateChecklistText = (id, text) => {
    setNoteFormData((prev) => ({
      ...prev,
      checklist: (prev.checklist || []).map((item) =>
        item.id === id ? { ...item, text } : item
      )
    }));
  };

  const handleRemoveChecklistItem = (id) => {
    setNoteFormData((prev) => ({
      ...prev,
      checklist: (prev.checklist || []).filter((item) => item.id !== id)
    }));
  };

  const handleApplyTemplate = (tpl) => {
    const hasExisting =
      noteFormData.title.trim() ||
      noteFormData.body.trim() ||
      checklist.length > 0;
    if (hasExisting && !window.confirm(`Apply "${tpl.label}" template? This will replace the current text.`)) {
      return;
    }
    setNoteFormData((prev) => ({
      ...prev,
      title: tpl.title + (prev.clientName && tpl.title.endsWith('— ') ? prev.clientName : ''),
      body: tpl.body,
      category: tpl.category,
      color: tpl.color,
      checklist: tpl.checklist.map((c, idx) => ({
        ...c,
        id: `chk-${Date.now()}-${idx}`
      }))
    }));
    setShowTemplates(false);
    setEditorTab('text');
  };

  const matchedClient = noteFormData.clientId
    ? clients.find((cl) => cl.id === noteFormData.clientId)
    : null;

  const colorMeta = getColorMeta(noteFormData.color);

  const handleShareWhatsApp = () => {
    if (!matchedClient) return;
    const messageBody = formatNoteForWhatsApp(noteFormData);
    if (onSendWhatsApp) {
      onSendWhatsApp(matchedClient, messageBody);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-[#0B4550]/45 backdrop-blur-sm z-[110] flex items-center justify-center p-2 sm:p-5 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className={`${colorMeta.cardBg} rounded-[2rem] sm:rounded-[2.5rem] w-full max-w-3xl max-h-[94vh] overflow-y-auto p-4 sm:p-7 shadow-2xl flex flex-col relative border border-gray-200 animate-in zoom-in-95 duration-200`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* MODAL HEADER */}
        <div className="flex items-center justify-between pb-3.5 border-b border-gray-200/80 mb-3.5 gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="text-[#898A8D] hover:text-[#0B4550] p-2 bg-white/80 rounded-xl border border-gray-200/80 transition-colors cursor-pointer"
              title="Cancel / Close"
            >
              <ArrowLeft size={18} />
            </button>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0B4550]/5 text-[#0B4550] text-[10px] font-black uppercase tracking-wider border border-[#0B4550]/10">
              <Lock size={10} /> Coach Private
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            {/* Templates Toggle */}
            <button
              type="button"
              onClick={() => setShowTemplates((v) => !v)}
              className={`px-2.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border transition-all cursor-pointer ${
                showTemplates
                  ? 'bg-[#0B4550] text-[#E6FF2B] border-[#0B4550]'
                  : 'bg-white/80 text-[#0B4550] border-gray-200 hover:bg-white'
              }`}
              title="Muay Thai & Coach Templates"
            >
              <Sparkles size={14} />
              <span className="hidden sm:inline">Templates</span>
            </button>

            {/* Send via WhatsApp (only if linked to client) */}
            {matchedClient && (
              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="px-3 py-2 rounded-xl bg-[#25D366] hover:brightness-105 text-white text-xs font-black flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                title={`Send this note to ${matchedClient.name} via WhatsApp`}
              >
                <MessageSquare size={14} />
                <span className="hidden sm:inline">WhatsApp</span>
              </button>
            )}

            {/* Pin Button */}
            <button
              type="button"
              onClick={() => setNoteFormData((prev) => ({ ...prev, isPinned: !prev.isPinned }))}
              className={`p-2 rounded-xl transition-all flex items-center gap-1.5 text-xs font-bold cursor-pointer border ${
                noteFormData.isPinned
                  ? 'bg-amber-100 text-amber-800 border-amber-300'
                  : 'bg-white/80 text-[#898A8D] border-gray-200 hover:text-[#0B4550]'
              }`}
              title={noteFormData.isPinned ? 'Pinned to top & Home' : 'Pin to top & Home'}
            >
              <Pin size={15} className={noteFormData.isPinned ? 'fill-amber-600 text-amber-600' : ''} />
              <span className="hidden sm:inline">{noteFormData.isPinned ? 'Pinned' : 'Pin'}</span>
            </button>

            {/* Delete Button */}
            {editingNote && (
              <button
                type="button"
                onClick={() => onDelete(editingNote.id)}
                className="p-2 bg-rose-50 text-rose-600 rounded-xl hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                title="Delete Note"
              >
                <Trash2 size={15} />
              </button>
            )}

            {/* Save Note Button */}
            <button
              type="button"
              onClick={onSave}
              className="bg-[#0B4550] text-[#E6FF2B] px-4 sm:px-5 py-2 rounded-xl font-black text-xs hover:brightness-110 active:scale-95 transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Check size={16} />
              <span>Save</span>
            </button>
          </div>
        </div>

        {/* 1-TAP COACH TEMPLATES BAR */}
        {showTemplates && (
          <div className="mb-4 p-3 bg-white/90 rounded-2xl border border-gray-200 animate-in fade-in duration-150">
            <p className="text-[10px] font-black uppercase tracking-widest text-[#898A8D] mb-2">
              Quick Coach Templates
            </p>
            <div className="flex flex-wrap gap-2">
              {NOTE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleApplyTemplate(tpl)}
                  className="px-3 py-1.5 rounded-xl bg-[#F9F7F2] hover:bg-[#0B4550] text-[#0B4550] hover:text-[#E6FF2B] text-xs font-bold border border-gray-200 transition-all cursor-pointer"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* METADATA TIMESTAMP */}
        <p className="text-[11px] font-bold text-[#898A8D] uppercase tracking-wider mb-2">
          {editingNote
            ? `Last modified ${formatNoteDate(editingNote.updatedAt)}`
            : `New Note • ${new Date().toLocaleDateString('en-US', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                year: 'numeric'
              })}`}
        </p>

        {/* TITLE INPUT */}
        <input
          type="text"
          placeholder="Note Title (optional for handwritten notes)"
          value={noteFormData.title}
          onChange={(e) => setNoteFormData({ ...noteFormData, title: e.target.value })}
          className="text-xl sm:text-3xl font-black text-[#0B4550] bg-transparent w-full outline-none placeholder-gray-300 pb-3 border-b border-gray-200/80 mb-4"
        />

        {/* CATEGORY & COLOR ACCENT BAR */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-1.5 flex-wrap">
            {NOTE_CATEGORIES.map((cat) => {
              const active = noteFormData.category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() =>
                    setNoteFormData((prev) => ({
                      ...prev,
                      category: active ? '' : cat.id
                    }))
                  }
                  className={`px-2.5 py-1 rounded-full text-[11px] font-black border transition-all cursor-pointer flex items-center gap-1 ${
                    active
                      ? 'bg-[#0B4550] text-[#E6FF2B] border-[#0B4550] shadow-xs'
                      : 'bg-white/80 text-[#0B4550] border-gray-200 hover:border-[#0B4550]/40'
                  }`}
                >
                  <span>{cat.emoji}</span>
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          {/* Card Color Swatches */}
          <div className="flex items-center gap-1.5 bg-white/80 px-2.5 py-1.5 rounded-full border border-gray-200 w-fit">
            {NOTE_COLORS.map((col) => (
              <button
                key={col.id}
                type="button"
                onClick={() => setNoteFormData((prev) => ({ ...prev, color: col.id }))}
                className={`w-4 h-4 rounded-full border transition-transform cursor-pointer ${
                  (noteFormData.color || 'white') === col.id
                    ? 'scale-125 border-[#0B4550] ring-2 ring-[#E6FF2B]'
                    : 'border-gray-300'
                }`}
                style={{ backgroundColor: col.swatch }}
                title={`Card color: ${col.label}`}
              />
            ))}
          </div>
        </div>

        {/* CLIENT ASSIGNMENT & REMINDER CONTROLS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4 bg-white/80 p-3.5 rounded-2xl border border-gray-200/80">
          {/* Client Picker */}
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-[#898A8D] flex items-center gap-1">
              <User size={12} /> Assign to Client
            </label>
            <select
              value={noteFormData.clientId}
              onChange={(e) => {
                const cId = e.target.value;
                const matched = clients.find((cl) => cl.id === cId);
                setNoteFormData((prev) => ({
                  ...prev,
                  clientId: cId,
                  clientName: matched ? matched.name : '',
                  category: cId && !prev.category ? 'client' : prev.category
                }));
              }}
              className="bg-white border border-gray-200 text-[#0B4550] px-3 py-2 rounded-xl text-xs font-bold outline-none cursor-pointer"
            >
              <option value="">No Client (Personal / Gym Note)</option>
              {clients
                .slice()
                .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.package ? `(${c.package})` : ''}
                  </option>
                ))}
            </select>
          </div>

          {/* Reminder Switch */}
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-[#898A8D] flex items-center gap-1">
              <Clock size={12} /> Reminder
            </label>
            <button
              type="button"
              onClick={() =>
                setNoteFormData((prev) => ({
                  ...prev,
                  isReminder: !prev.isReminder,
                  reminderDone: false,
                  reminderDate: prev.reminderDate || todayDateStr
                }))
              }
              className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer border ${
                noteFormData.isReminder
                  ? noteFormData.reminderDone
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : 'bg-amber-100 text-amber-900 border-amber-300'
                  : 'bg-white text-[#898A8D] border-gray-200'
              }`}
            >
              <span>
                {!noteFormData.isReminder
                  ? 'Add Reminder'
                  : noteFormData.reminderDone
                    ? 'Reminder Completed ✓'
                    : 'Reminder Active'}
              </span>
              <span
                className={`w-3.5 h-3.5 rounded-full border ${
                  !noteFormData.isReminder
                    ? 'bg-gray-200 border-gray-300'
                    : noteFormData.reminderDone
                      ? 'bg-emerald-500 border-emerald-600'
                      : 'bg-amber-600 border-amber-700'
                }`}
              ></span>
            </button>
          </div>
        </div>

        {/* SMART REMINDER SUB-PANEL (Date, Time, Done & Snooze) */}
        {noteFormData.isReminder && (
          <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-2xl mb-4 flex flex-col gap-2.5 animate-in fade-in duration-150">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2 flex-1 min-w-[140px]">
                <span className="text-[10px] font-black text-amber-800 uppercase tracking-wider">Date:</span>
                <input
                  type="date"
                  value={noteFormData.reminderDate}
                  onChange={(e) =>
                    setNoteFormData({ ...noteFormData, reminderDate: e.target.value, reminderDone: false })
                  }
                  className="bg-white border border-amber-200 rounded-xl px-2.5 py-1.5 text-xs font-bold text-amber-900 outline-none w-full"
                />
              </div>
              <div className="flex items-center gap-2 flex-1 min-w-[130px]">
                <span className="text-[10px] font-black text-amber-800 uppercase tracking-wider">Time:</span>
                <input
                  type="text"
                  value={noteFormData.reminderTime}
                  placeholder="09:00 AM"
                  onChange={(e) => setNoteFormData({ ...noteFormData, reminderTime: e.target.value })}
                  className="bg-white border border-amber-200 rounded-xl px-2.5 py-1.5 text-xs font-bold text-amber-900 outline-none w-full"
                />
              </div>
            </div>

            {/* Smart 1-Tap Actions: Done / Snooze */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-200/70">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() =>
                    setNoteFormData((prev) => ({ ...prev, reminderDone: !prev.reminderDone }))
                  }
                  className={`px-3 py-1 rounded-lg text-[11px] font-black flex items-center gap-1 transition-all cursor-pointer ${
                    noteFormData.reminderDone
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white text-emerald-700 border border-emerald-200 hover:bg-emerald-50'
                  }`}
                >
                  <CheckCircle2 size={12} />
                  <span>{noteFormData.reminderDone ? 'Completed ✓' : 'Mark Done'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setNoteFormData((prev) => ({
                      ...prev,
                      reminderDate: addDaysToDateStr(prev.reminderDate, 1),
                      reminderDone: false
                    }))
                  }
                  className="px-2.5 py-1 rounded-lg bg-white text-amber-800 border border-amber-200 hover:bg-amber-100 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <RotateCw size={11} /> Tomorrow
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setNoteFormData((prev) => ({
                      ...prev,
                      reminderDate: addDaysToDateStr(prev.reminderDate, 7),
                      reminderDone: false
                    }))
                  }
                  className="px-2.5 py-1 rounded-lg bg-white text-amber-800 border border-amber-200 hover:bg-amber-100 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <RotateCw size={11} /> Next Week
                </button>
              </div>
              <span className="text-[10px] text-amber-700 font-semibold">
                🔔 Syncs to Morning Briefing
              </span>
            </div>
          </div>
        )}

        {/* MODE SWITCHER: TYPED + CHECKLIST vs IPAD HANDWRITING */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center bg-white/90 p-1 rounded-2xl border border-gray-200 gap-1">
            <button
              type="button"
              onClick={() => setEditorTab('text')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                editorTab === 'text' ? 'bg-[#0B4550] text-[#E6FF2B] shadow-xs' : 'text-[#898A8D] hover:text-[#0B4550]'
              }`}
            >
              <FileText size={14} />
              <span>Type & Checklist</span>
            </button>
            <button
              type="button"
              onClick={() => setEditorTab('handwrite')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                editorTab === 'handwrite' ? 'bg-[#0B4550] text-[#E6FF2B] shadow-xs' : 'text-[#898A8D] hover:text-[#0B4550]'
              }`}
            >
              <PenTool size={14} />
              <span>Handwrite (iPad / Pencil)</span>
              {noteFormData.drawing && (
                <span className="w-2 h-2 rounded-full bg-[#E6FF2B] border border-[#0B4550]"></span>
              )}
            </button>
          </div>

          {/* VOICE-TO-TEXT DICTATION BUTTON */}
          {editorTab === 'text' && (
            <button
              type="button"
              onClick={handleToggleDictation}
              className={`px-3.5 py-2 rounded-2xl text-xs font-black flex items-center gap-1.5 border transition-all cursor-pointer ${
                isListening
                  ? 'bg-rose-600 text-white border-rose-600 animate-pulse shadow-md'
                  : 'bg-white text-[#0B4550] border-gray-200 hover:border-[#0B4550]'
              }`}
              title="Tap to dictate your note hands-free"
            >
              {isListening ? <MicOff size={14} /> : <Mic size={14} />}
              <span>{isListening ? 'Listening... Tap to Stop' : 'Voice Dictate'}</span>
            </button>
          )}
        </div>

        {speechError && (
          <div className="mb-3 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
            {speechError}
          </div>
        )}

        {/* TAB 1: TYPED BODY + INTERACTIVE CHECKLIST */}
        {editorTab === 'text' && (
          <div className="flex flex-col gap-4">
            <textarea
              placeholder="Write or voice-dictate your coaching notes, class drills, client remarks..."
              value={noteFormData.body}
              onChange={(e) => setNoteFormData({ ...noteFormData, body: e.target.value })}
              className="w-full min-h-[160px] sm:min-h-[200px] bg-white/70 border border-gray-200/80 rounded-2xl p-3.5 text-sm sm:text-base text-[#0B4550] font-medium outline-none focus:border-[#0B4550] resize-y leading-relaxed placeholder-gray-300"
            />

            {/* INTERACTIVE APPLE-STYLE CHECKLIST */}
            <div className="bg-white/80 border border-gray-200/80 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-widest text-[#0B4550] flex items-center gap-1.5">
                  <CheckSquare size={14} className="text-[#0B4550]" />
                  <span>Checklist</span>
                </span>
                {checklist.length > 0 && (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#0B4550]/10 text-[#0B4550]">
                    {completedChecklistCount}/{checklist.length} done
                  </span>
                )}
              </div>

              {checklist.length > 0 && (
                <div className="space-y-1.5">
                  {checklist.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-2 bg-[#F9F7F2] px-2.5 py-2 rounded-xl border border-gray-150 group"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleChecklistItem(item.id)}
                        className={`shrink-0 transition-colors cursor-pointer ${
                          item.done ? 'text-emerald-600' : 'text-[#898A8D] hover:text-[#0B4550]'
                        }`}
                      >
                        {item.done ? <CheckSquare size={18} /> : <Square size={18} />}
                      </button>
                      <input
                        type="text"
                        value={item.text}
                        onChange={(e) => handleUpdateChecklistText(item.id, e.target.value)}
                        className={`flex-1 bg-transparent text-xs sm:text-sm font-semibold outline-none ${
                          item.done ? 'line-through text-gray-400' : 'text-[#0B4550]'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveChecklistItem(item.id)}
                        className="p-1 text-gray-400 hover:text-rose-500 transition-colors cursor-pointer"
                        title="Remove item"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Add Checklist Item Input */}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newChecklistText}
                  onChange={(e) => setNewChecklistText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddChecklistItem();
                    }
                  }}
                  placeholder="Add a checklist item and press Enter..."
                  className="flex-1 bg-white border border-gray-200 focus:border-[#0B4550] rounded-xl px-3 py-2 text-xs font-bold text-[#0B4550] outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddChecklistItem}
                  className="px-3 py-2 rounded-xl bg-[#0B4550] text-[#E6FF2B] text-xs font-black flex items-center gap-1 hover:brightness-110 cursor-pointer shrink-0"
                >
                  <Plus size={14} strokeWidth={3} /> Add
                </button>
              </div>
            </div>

            {/* Thumbnail Preview if a Handwritten Sketch is also attached */}
            {noteFormData.drawing && (
              <div
                onClick={() => setEditorTab('handwrite')}
                className="cursor-pointer bg-white border border-gray-200 rounded-2xl p-2.5 hover:border-[#0B4550] transition-all group"
              >
                <div className="flex items-center justify-between mb-1.5 px-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#0B4550] flex items-center gap-1">
                    <PenTool size={11} /> Attached Handwritten Page
                  </span>
                  <span className="text-[10px] font-bold text-[#898A8D] group-hover:text-[#0B4550]">
                    Tap to keep writing →
                  </span>
                </div>
                <img
                  src={noteFormData.drawing}
                  alt="Handwritten note preview"
                  className="w-full max-h-40 object-contain rounded-xl bg-[#FFFDF7] border border-gray-100"
                />
              </div>
            )}
          </div>
        )}

        {/* TAB 2: IPAD / APPLE PENCIL HANDWRITING CANVAS */}
        {editorTab === 'handwrite' && (
          <HandwritingCanvas
            key={editingNote?.id || 'new-note-canvas'}
            value={noteFormData.drawing || ''}
            paper={noteFormData.drawingPaper || 'lined'}
            onChange={(drawingDataUrl) =>
              setNoteFormData((prev) => ({ ...prev, drawing: drawingDataUrl }))
            }
            onPaperChange={(paperStyle) =>
              setNoteFormData((prev) => ({ ...prev, drawingPaper: paperStyle }))
            }
          />
        )}
      </div>
    </div>
  );
}
