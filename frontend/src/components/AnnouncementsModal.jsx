import React, { useState } from 'react';
import { X, Plus, Trash2, Megaphone, Calendar } from 'lucide-react';

const TAGS = ['Gym Notice', 'Holiday Hours', 'Sparring Night', 'Event', 'Merch Drop', 'Schedule Update'];

export default function AnnouncementsModal({
  isOpen,
  onClose,
  announcements = [],
  onSaveAnnouncements
}) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tag, setTag] = useState('Gym Notice');
  const [expiresAt, setExpiresAt] = useState('');

  if (!isOpen) return null;

  const handleAdd = (e) => {
    e.preventDefault();
    if (!title.trim()) {
      alert('Please enter an announcement headline.');
      return;
    }
    const next = [
      {
        id: `ann-${Date.now()}`,
        title: title.trim(),
        body: body.trim(),
        tag,
        expiresAt: expiresAt || '',
        createdAt: new Date().toISOString()
      },
      ...(announcements || [])
    ];
    onSaveAnnouncements(next);
    setTitle('');
    setBody('');
    setExpiresAt('');
  };

  const handleDelete = (id) => {
    const next = (announcements || []).filter((a) => a.id !== id);
    onSaveAnnouncements(next);
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-[2.5rem] p-6 sm:p-8 max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-150 relative animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 w-10 h-10 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center cursor-pointer"
        >
          <X size={18} />
        </button>

        <div className="mb-5">
          <div className="flex items-center gap-2 mb-1">
            <span className="w-9 h-9 rounded-2xl bg-[#E6FF2B] text-[#0B4550] flex items-center justify-center shadow-xs">
              <Megaphone size={18} />
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-[#0B4550]">
              BKYD Gym Noticeboard
            </h2>
          </div>
          <p className="text-xs text-[#898A8D] font-medium">
            Announcements posted here appear live at the top of every member's BKYD app.
          </p>
        </div>

        {/* Create Announcement Form */}
        <form onSubmit={handleAdd} className="bg-[#F9F7F2] rounded-3xl p-4 border border-gray-150 space-y-3 mb-6">
          <div className="flex flex-wrap gap-1.5">
            {TAGS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTag(t)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-black transition-all cursor-pointer ${
                  tag === t ? 'bg-[#0B4550] text-[#E6FF2B]' : 'bg-white text-[#898A8D] border border-gray-200'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <input
            type="text"
            placeholder="Headline (e.g. Friday Sparring Night 🥊 or Holiday Hours)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full bg-white border border-gray-200 focus:border-[#0B4550] rounded-xl px-3.5 py-2.5 text-sm font-bold text-[#0B4550] outline-none"
          />

          <textarea
            rows={2}
            placeholder="Short details (optional — e.g. Bring 16oz gloves & shin guards!)"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full bg-white border border-gray-200 focus:border-[#0B4550] rounded-xl px-3.5 py-2 text-xs font-medium text-[#0B4550] outline-none resize-none"
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <Calendar size={14} className="text-[#898A8D]" />
              <span className="text-[10px] font-black uppercase text-[#898A8D]">Auto-hide after:</span>
              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="bg-white border border-gray-200 rounded-xl px-2.5 py-1 text-xs font-bold text-[#0B4550] outline-none"
              />
            </div>

            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#0B4550] text-[#E6FF2B] font-black text-xs flex items-center justify-center gap-1.5 hover:brightness-110 cursor-pointer"
            >
              <Plus size={14} strokeWidth={3} /> Post to Member App
            </button>
          </div>
        </form>

        {/* Active Announcements List */}
        <div className="space-y-2.5">
          <p className="text-[10px] font-black uppercase tracking-widest text-[#898A8D]">
            Live Announcements ({(announcements || []).length})
          </p>
          {(announcements || []).length === 0 ? (
            <div className="py-8 text-center text-xs font-bold text-[#898A8D] bg-[#F9F7F2] rounded-2xl border border-dashed border-gray-200">
              No active announcements. Post one above to display on the BKYD app!
            </div>
          ) : (
            announcements.map((a) => (
              <div
                key={a.id}
                className="p-3.5 rounded-2xl bg-white border border-gray-200 flex items-start justify-between gap-3 shadow-2xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-0.5">
                    <span className="px-2 py-0.5 rounded-full bg-[#E6FF2B] text-[#0B4550] text-[9px] font-black uppercase">
                      {a.tag || 'Notice'}
                    </span>
                    <h4 className="text-sm font-black text-[#0B4550]">{a.title}</h4>
                  </div>
                  {a.body && <p className="text-xs text-[#898A8D] font-medium">{a.body}</p>}
                  {a.expiresAt && (
                    <p className="text-[10px] font-bold text-amber-700 mt-1">Expires: {a.expiresAt}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(a.id)}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                  title="Remove Announcement"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
