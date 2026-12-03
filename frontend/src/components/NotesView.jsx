import React, { useState } from 'react';
import {
  FileText, Clock, User, Pin, Search, X, Plus, Trash2,
  PenTool, CheckCircle2, RotateCw, CheckSquare, Square, MessageSquare
} from 'lucide-react';
import {
  NOTE_CATEGORIES,
  getCategoryMeta,
  getColorMeta,
  formatNoteForWhatsApp
} from '../lib/notesConfig';
import { getPaperBackgroundStyle } from './HandwritingCanvas';

export default function NotesView({
  notes = [],
  clients = [],
  todayDateStr,
  noteFilter,
  setNoteFilter,
  noteSearchQuery,
  setNoteSearchQuery,
  formatNoteDate,
  onOpenEditor,
  onTogglePin,
  onDelete,
  onToggleReminderDone,
  onSnoozeReminder,
  onToggleChecklistOnCard,
  onJumpToClient,
  onSendNoteWhatsApp
}) {
  const [categoryFilter, setCategoryFilter] = useState('all');

  const pendingRemindersCount = notes.filter((n) => n.isReminder && !n.reminderDone).length;
  const handwrittenCount = notes.filter((n) => !!n.drawing).length;

  const query = noteSearchQuery.toLowerCase().trim();
  const filtered = notes.filter((n) => {
    if (noteFilter === 'reminders' && !n.isReminder) return false;
    if (noteFilter === 'clients' && !n.clientId) return false;
    if (noteFilter === 'handwritten' && !n.drawing) return false;
    if (noteFilter === 'pinned' && !n.isPinned) return false;

    if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;

    if (query) {
      const matchTitle = (n.title || '').toLowerCase().includes(query);
      const matchBody = (n.body || '').toLowerCase().includes(query);
      const matchClient = (n.clientName || '').toLowerCase().includes(query);
      const matchChecklist = Array.isArray(n.checklist)
        ? n.checklist.some((item) => (item.text || '').toLowerCase().includes(query))
        : false;
      const catMeta = getCategoryMeta(n.category);
      const matchCat = catMeta ? catMeta.label.toLowerCase().includes(query) : false;
      if (!matchTitle && !matchBody && !matchClient && !matchChecklist && !matchCat) return false;
    }
    return true;
  });

  const pinnedNotes = filtered.filter((n) => n.isPinned);
  const otherNotes = filtered.filter((n) => !n.isPinned);

  const renderNoteCard = (note) => {
    const isDoneReminder = note.isReminder && note.reminderDone;
    const isOverdueReminder = note.isReminder && !isDoneReminder && note.reminderDate && note.reminderDate < todayDateStr;
    const isTodayReminder = note.isReminder && !isDoneReminder && note.reminderDate && note.reminderDate === todayDateStr;

    const catMeta = getCategoryMeta(note.category);
    const colorMeta = getColorMeta(note.color);
    const checklist = Array.isArray(note.checklist) ? note.checklist : [];
    const doneChecks = checklist.filter((c) => c.done).length;
    const linkedClient = note.clientId ? clients.find((cl) => cl.id === note.clientId) : null;

    return (
      <div
        key={note.id}
        onClick={() => onOpenEditor(note)}
        className={`${colorMeta.cardBg} rounded-3xl p-5 border ${colorMeta.border} shadow-xs hover:shadow-md hover:border-[#0B4550]/30 transition-all cursor-pointer flex flex-col justify-between group relative overflow-hidden`}
      >
        <div>
          {/* Top Bar: Category Pill + Always-Accessible Actions */}
          <div className="flex items-start justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
              {catMeta && (
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border ${catMeta.pill}`}>
                  <span>{catMeta.emoji}</span>
                  <span>{catMeta.label}</span>
                </span>
              )}
              {note.drawing && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-[#0B4550]/10 text-[#0B4550] border border-[#0B4550]/15">
                  <PenTool size={10} /> Ink
                </span>
              )}
            </div>

            {/* Always visible on touch devices (iPad/iPhone), subtle hover reveal on desktop */}
            <div className="flex items-center gap-1 shrink-0">
              {linkedClient && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSendNoteWhatsApp(linkedClient, formatNoteForWhatsApp(note));
                  }}
                  className="p-1.5 rounded-xl text-[#25D366] bg-emerald-50/80 hover:bg-[#25D366] hover:text-white transition-all cursor-pointer"
                  title={`Send note to ${linkedClient.name} via WhatsApp`}
                >
                  <MessageSquare size={14} />
                </button>
              )}
              <button
                type="button"
                onClick={(e) => onTogglePin(note.id, e)}
                className={`p-1.5 rounded-xl transition-all cursor-pointer ${
                  note.isPinned
                    ? 'text-amber-500 bg-amber-50'
                    : 'text-gray-400 md:text-gray-300 hover:text-gray-600 hover:bg-gray-100 opacity-100 md:opacity-0 md:group-hover:opacity-100'
                }`}
                title={note.isPinned ? 'Unpin note' : 'Pin note'}
              >
                <Pin size={14} className={note.isPinned ? 'fill-amber-500' : ''} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(note.id);
                }}
                className="p-1.5 rounded-xl text-gray-400 md:text-gray-300 hover:text-red-500 hover:bg-red-50 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-all cursor-pointer"
                title="Delete note"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>

          {/* Title */}
          <h4 className="font-black text-base sm:text-lg text-[#0B4550] leading-snug truncate mb-1.5">
            {note.title || (note.drawing ? 'Handwritten Note' : 'Untitled Note')}
          </h4>

          {/* Body snippet */}
          {note.body && (
            <p className="text-xs md:text-sm text-[#898A8D] font-medium line-clamp-3 leading-relaxed mb-3 whitespace-pre-line">
              {note.body}
            </p>
          )}

          {/* Handwritten Drawing Preview */}
          {note.drawing && (
            <div
              className="mb-3 rounded-2xl border border-gray-200/80 overflow-hidden h-28 flex items-center justify-center"
              style={getPaperBackgroundStyle(note.drawingPaper || 'lined')}
            >
              <img
                src={note.drawing}
                alt="Handwritten sketch"
                className="w-full h-full object-contain"
              />
            </div>
          )}

          {/* Interactive Checklist Preview */}
          {checklist.length > 0 && (
            <div className="mb-3 space-y-1.5 bg-white/70 rounded-2xl p-2.5 border border-gray-200/60">
              <div className="flex items-center justify-between text-[10px] font-black text-[#0B4550] mb-1">
                <span>Checklist</span>
                <span className={doneChecks === checklist.length ? 'text-emerald-600' : 'text-[#898A8D]'}>
                  {doneChecks}/{checklist.length} done
                </span>
              </div>
              <div className="w-full h-1.5 bg-gray-200/80 rounded-full overflow-hidden mb-1.5">
                <div
                  className={`h-full transition-all duration-300 ${
                    doneChecks === checklist.length ? 'bg-emerald-500' : 'bg-[#0B4550]'
                  }`}
                  style={{ width: `${Math.round((doneChecks / checklist.length) * 100)}%` }}
                />
              </div>
              {checklist.slice(0, 3).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleChecklistOnCard(note.id, item.id);
                  }}
                  className="w-full flex items-center gap-1.5 text-left text-[11px] font-semibold text-[#0B4550] hover:opacity-80 cursor-pointer"
                >
                  {item.done ? (
                    <CheckSquare size={13} className="text-emerald-600 shrink-0" />
                  ) : (
                    <Square size={13} className="text-[#898A8D] shrink-0" />
                  )}
                  <span className={`truncate ${item.done ? 'line-through text-gray-400' : ''}`}>
                    {item.text}
                  </span>
                </button>
              ))}
              {checklist.length > 3 && (
                <p className="text-[10px] text-[#898A8D] font-bold pl-5">
                  +{checklist.length - 3} more item{checklist.length - 3 > 1 ? 's' : ''}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Smart Reminder Quick Actions + Metadata Footer */}
        <div className="pt-3 border-t border-gray-200/70 space-y-2">
          {note.isReminder && note.reminderDate && (
            <div className="flex items-center justify-between gap-1.5 flex-wrap">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-black text-[10px] ${
                  isDoneReminder
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : isOverdueReminder
                      ? 'bg-rose-50 text-rose-600 border border-rose-200'
                      : isTodayReminder
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-gray-100 text-[#0B4550]'
                }`}
              >
                {isDoneReminder ? <CheckCircle2 size={11} /> : <Clock size={11} />}
                <span>
                  {isDoneReminder
                    ? 'Done'
                    : isOverdueReminder
                      ? `Overdue • ${note.reminderDate}`
                      : isTodayReminder
                        ? 'Due Today'
                        : note.reminderDate}
                </span>
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleReminderDone(note.id);
                  }}
                  className={`px-2 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer flex items-center gap-1 ${
                    isDoneReminder
                      ? 'bg-gray-100 text-[#898A8D] hover:text-[#0B4550]'
                      : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white border border-emerald-200'
                  }`}
                  title={isDoneReminder ? 'Reopen reminder' : 'Mark reminder done'}
                >
                  <CheckCircle2 size={11} />
                  <span>{isDoneReminder ? 'Reopen' : 'Done'}</span>
                </button>

                {!isDoneReminder && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSnoozeReminder(note.id, 1);
                    }}
                    className="px-2 py-1 rounded-lg bg-amber-50 text-amber-800 hover:bg-amber-200 border border-amber-200 text-[10px] font-black flex items-center gap-0.5 cursor-pointer"
                    title="Snooze to tomorrow"
                  >
                    <RotateCw size={10} /> +1d
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-[#898A8D]">
            <span className="text-[#898A8D]/80">{formatNoteDate(note.updatedAt)}</span>

            {note.clientId && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (linkedClient) onJumpToClient(linkedClient);
                }}
                className="inline-flex items-center gap-1 bg-[#0B4550]/5 text-[#0B4550] hover:bg-[#0B4550] hover:text-[#E6FF2B] px-2.5 py-1 rounded-full font-black text-[10px] border border-[#0B4550]/10 transition-colors cursor-pointer"
                title="Open Client Profile"
              >
                <User size={11} />
                <span className="truncate max-w-[115px]">{note.clientName || 'Client'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="animate-in fade-in duration-500 flex flex-col h-full space-y-5">
      {/* TOP CONTROLS, FOLDERS & SEARCH */}
      <div className="flex flex-col gap-3 bg-white p-4 md:p-5 rounded-[2rem] border border-gray-150 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Primary Folder Pills */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
            {[
              { id: 'all', label: 'All Notes', count: notes.length, icon: <FileText size={15} /> },
              { id: 'reminders', label: 'Reminders', count: pendingRemindersCount, icon: <Clock size={15} /> },
              { id: 'clients', label: 'Client Notes', count: notes.filter((n) => n.clientId).length, icon: <User size={15} /> },
              { id: 'handwritten', label: 'Handwritten', count: handwrittenCount, icon: <PenTool size={15} /> },
              { id: 'pinned', label: 'Pinned', count: notes.filter((n) => n.isPinned).length, icon: <Pin size={15} /> }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setNoteFilter(tab.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-black transition-all whitespace-nowrap cursor-pointer ${
                  noteFilter === tab.id
                    ? 'bg-[#0B4550] text-[#E6FF2B] shadow-md scale-[1.02]'
                    : 'bg-[#F9F7F2] text-[#898A8D] hover:text-[#0B4550]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                    noteFilter === tab.id ? 'bg-white/20 text-white' : 'bg-gray-200/70 text-[#0B4550]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {/* Search + New Note / Handwrite CTAs */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <div className="relative flex-1 sm:w-56">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#898A8D]" size={15} />
              <input
                type="text"
                placeholder="Search notes, checklists, clients..."
                value={noteSearchQuery}
                onChange={(e) => setNoteSearchQuery(e.target.value)}
                className="w-full bg-[#F9F7F2] border border-gray-150 text-[#0B4550] pl-9 pr-8 py-2.5 rounded-2xl font-bold text-xs outline-none focus:border-[#0B4550]"
              />
              {noteSearchQuery && (
                <button
                  onClick={() => setNoteSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#898A8D] hover:text-[#0B4550]"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <button
              onClick={() => onOpenEditor(null, null, 'handwrite')}
              className="bg-[#F9F7F2] hover:bg-[#E6FF2B] text-[#0B4550] border border-gray-200 px-3.5 py-2.5 rounded-2xl font-black text-xs flex items-center gap-1.5 shadow-xs active:scale-95 transition-all shrink-0 cursor-pointer"
              title="Open Apple Pencil / Tablet Handwriting Pad"
            >
              <PenTool size={15} />
              <span>Handwrite</span>
            </button>

            <button
              onClick={() => onOpenEditor(null, null, 'text')}
              className="bg-[#0B4550] text-[#E6FF2B] px-4 py-2.5 rounded-2xl font-black text-xs flex items-center gap-1.5 shadow-md hover:scale-105 active:scale-95 transition-all shrink-0 cursor-pointer"
            >
              <Plus size={16} strokeWidth={3} />
              <span>New Note</span>
            </button>
          </div>
        </div>

        {/* Category Filter Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-2 border-t border-gray-100">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1 rounded-full text-[11px] font-black transition-all whitespace-nowrap cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-[#0B4550]/10 text-[#0B4550] border border-[#0B4550]/20'
                : 'text-[#898A8D] hover:text-[#0B4550]'
            }`}
          >
            All Categories
          </button>
          {NOTE_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(categoryFilter === cat.id ? 'all' : cat.id)}
              className={`px-3 py-1 rounded-full text-[11px] font-black transition-all whitespace-nowrap cursor-pointer flex items-center gap-1 border ${
                categoryFilter === cat.id
                  ? 'bg-[#0B4550] text-[#E6FF2B] border-[#0B4550]'
                  : 'bg-white text-[#898A8D] border-gray-150 hover:text-[#0B4550]'
              }`}
            >
              <span>{cat.emoji}</span>
              <span>{cat.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* NOTES GRID */}
      {filtered.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-3xl border border-gray-150 shadow-sm flex flex-col items-center justify-center p-8">
          <div className="w-16 h-16 rounded-full bg-[#F9F7F2] flex items-center justify-center text-[#0B4550] mb-4">
            {noteFilter === 'handwritten' ? <PenTool size={30} /> : <FileText size={32} />}
          </div>
          <h3 className="text-2xl font-black text-[#0B4550] mb-1">
            {noteSearchQuery ? 'No matching notes found' : 'No Notes Here Yet'}
          </h3>
          <p className="text-sm font-medium text-[#898A8D] max-w-md mb-6">
            {noteSearchQuery
              ? `No notes matching "${noteSearchQuery}". Try a different keyword.`
              : 'Capture class plans, checklists, voice notes, client remarks, or handwrite directly with your Apple Pencil.'}
          </p>
          <div className="flex items-center gap-3 flex-wrap justify-center">
            <button
              onClick={() => onOpenEditor(null, null, 'text')}
              className="bg-[#0B4550] text-[#E6FF2B] px-5 py-3 rounded-2xl font-bold text-sm shadow-md hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
            >
              <Plus size={18} strokeWidth={3} /> Create Note
            </button>
            <button
              onClick={() => onOpenEditor(null, null, 'handwrite')}
              className="bg-[#F9F7F2] text-[#0B4550] border border-gray-200 px-5 py-3 rounded-2xl font-bold text-sm hover:bg-[#E6FF2B] transition-all flex items-center gap-2 cursor-pointer"
            >
              <PenTool size={16} /> Start Handwriting
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-8 pb-12">
          {/* Pinned Section */}
          {noteFilter === 'all' && pinnedNotes.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 px-1 text-xs font-black text-[#898A8D] uppercase tracking-widest">
                <Pin size={13} className="text-amber-500 fill-amber-500" />
                <span>Pinned ({pinnedNotes.length})</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {pinnedNotes.map(renderNoteCard)}
              </div>
            </div>
          )}

          {/* Unpinned / Filtered Section */}
          <div className="space-y-3">
            {noteFilter === 'all' && pinnedNotes.length > 0 && otherNotes.length > 0 && (
              <div className="flex items-center gap-2 px-1 text-xs font-black text-[#898A8D] uppercase tracking-widest">
                <FileText size={13} />
                <span>Notes ({otherNotes.length})</span>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(noteFilter === 'all' && pinnedNotes.length > 0 ? otherNotes : filtered).map(renderNoteCard)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
