import React, { useState, useMemo } from 'react';
import { supabase } from '../supabaseClient';
import {
  X, Send, CheckCircle2, Search, Share2, Copy, Check,
  ExternalLink, Sparkles, AlertCircle, ArrowRight, MessageSquare
} from 'lucide-react';
import { generateWhatsAppMessage, buildWhatsAppUrl, formatDisplayPhone } from '../lib/whatsapp';
import { isSystemClient } from '../lib/systemOps';

export default function PortalBroadcastModal({
  isOpen,
  onClose,
  clients = [],
  onClientUpdated,
  onBroadcastSent,
  customTemplates = {},
  initialCampaign = 'portal_invite'
}) {
  const [campaign, setCampaign] = useState(initialCampaign); // 'portal_invite' | 'wrapped_2026'
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState('not_sent'); // 'not_sent', 'all', 'sent'
  const [copiedId, setCopiedId] = useState(null);
  const [sentClientIds, setSentClientIds] = useState({});

  if (!isOpen) return null;

  const sentTag = campaign === 'wrapped_2026' ? '---WRAPPED_2026_SENT---' : '---PORTAL_SENT---';

  // Active real clients only (exclude archived & system records)
  const activeClients = useMemo(() => {
    return (clients || []).filter(c => c && c.status !== 'Archived' && !isSystemClient(c));
  }, [clients]);

  // Parse sent status from client notes + local session overrides
  const clientsWithStatus = useMemo(() => {
    const localSet = sentClientIds[campaign] || new Set();
    return activeClients.map(c => {
      let sentDate = '';
      if (c.notes && c.notes.includes(sentTag)) {
        try {
          sentDate = c.notes.split(sentTag)[1].split('---')[0].trim();
        } catch (e) {}
      }
      const isSent = !!sentDate || localSet.has(c.id);
      return {
        ...c,
        name: c.name || 'Member',
        isSent,
        sentDate: sentDate || (localSet.has(c.id) ? 'Today' : '')
      };
    });
  }, [activeClients, sentClientIds, campaign, sentTag]);

  // Counts
  const totalCount = clientsWithStatus.length;
  const sentCount = clientsWithStatus.filter(c => c.isSent).length;
  const notSentCount = totalCount - sentCount;
  const progressPercent = totalCount > 0 ? Math.round((sentCount / totalCount) * 100) : 0;

  // Filtered list
  const filteredList = useMemo(() => {
    let list = clientsWithStatus;
    if (filterTab === 'not_sent') list = list.filter(c => !c.isSent);
    if (filterTab === 'sent') list = list.filter(c => c.isSent);

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(c =>
        ((c.name || '').toLowerCase().includes(q)) ||
        ((c.phone || '').includes(q))
      );
    }
    return list;
  }, [clientsWithStatus, filterTab, searchQuery]);

  // The next client in line for rapid dispatch
  const nextClientInQueue = useMemo(() => {
    return clientsWithStatus.find(c => !c.isSent && c.phone);
  }, [clientsWithStatus]);

  // Mark client as sent in Supabase notes and local state
  const markClientAsSent = async (client) => {
    setSentClientIds(prev => {
      const nextSet = new Set(prev[campaign] || []);
      nextSet.add(client.id);
      return { ...prev, [campaign]: nextSet };
    });

    const todayStr = new Date().toLocaleDateString('en-CA');
    let rawNotes = client.notes || '';

    if (rawNotes.includes(sentTag)) {
      const parts = rawNotes.split(sentTag);
      const before = parts[0];
      const after = parts[1].includes('---') ? '---' + parts[1].split('---').slice(1).join('---') : '';
      rawNotes = `${before}${sentTag}\n${todayStr}\n\n${after}`;
    } else {
      rawNotes += `\n\n${sentTag}\n${todayStr}`;
    }

    try {
      await supabase.from('clients').update({ notes: rawNotes }).eq('id', client.id);
      if (onClientUpdated) onClientUpdated({ ...client, notes: rawNotes });
      if (onBroadcastSent) onBroadcastSent();
    } catch (e) {
      console.error("Error marking client as sent:", e);
    }
  };

  // Helper to build WhatsApp URL for a client
  const getClientWhatsAppUrl = (client) => {
    if (!client || !client.phone) return '';
    const portalLink = `${window.location.origin}/client/${client.id}`;
    const message = generateWhatsAppMessage(campaign, {
      client,
      name: client.name || 'there',
      portal_link: portalLink,
      gym_name: 'The Backyard Muay Thai'
    }, customTemplates);
    return buildWhatsAppUrl(client.phone, message);
  };

  // Dispatch message via WhatsApp
  const handleDispatch = (client) => {
    if (!client) return;
    const url = getClientWhatsAppUrl(client);
    if (url) {
      const win = window.open(url, '_blank', 'noopener,noreferrer');
      if (!win) {
        window.location.href = url;
      }
      markClientAsSent(client);
    } else {
      alert(`Client "${client.name || 'Member'}" does not have a valid phone number!`);
    }
  };

  const handleCopyLink = (client) => {
    const link = `${window.location.origin}/client/${client.id}`;
    navigator.clipboard.writeText(link);
    setCopiedId(client.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const nextFirstName = nextClientInQueue ? (nextClientInQueue.name || 'Member').trim().split(' ')[0] : '';
  const nextUrl = nextClientInQueue ? getClientWhatsAppUrl(nextClientInQueue) : '';

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-[2.5rem] p-6 sm:p-8 max-w-2xl w-full shadow-2xl relative border border-gray-100 flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 w-10 h-10 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 hover:text-gray-800 flex items-center justify-center transition-all cursor-pointer"
        >
          <X size={18} />
        </button>

        {/* HEADER */}
        <div className="mb-4">
          <div className="flex items-center gap-2 mb-1">
            <span className="w-8 h-8 rounded-xl bg-[#E6FF2B] text-[#0B4550] flex items-center justify-center text-sm shadow-sm font-black">
              {campaign === 'wrapped_2026' ? '🔥' : '📲'}
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-[#0B4550] tracking-tight">
              {campaign === 'wrapped_2026' ? 'Broadcast BKYD Wrapped 2026' : 'Broadcast BKYD App Links'}
            </h2>
          </div>
          <p className="text-xs text-gray-500 font-medium mb-3">
            {campaign === 'wrapped_2026'
              ? 'Send every member their 2026 BKYD Wrapped link so they can share their IG Story card!'
              : 'Send members their personalized link to The Backyard Muay Thai web app.'}
          </p>

          {/* Campaign Switcher */}
          <div className="flex items-center gap-2 p-1 bg-[#F9F7F2] rounded-2xl border border-gray-200 w-fit">
            <button
              type="button"
              onClick={() => setCampaign('portal_invite')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                campaign === 'portal_invite' ? 'bg-[#0B4550] text-[#E6FF2B] shadow-xs' : 'text-gray-500 hover:text-[#0B4550]'
              }`}
            >
              📲 Portal Invite
            </button>
            <button
              type="button"
              onClick={() => setCampaign('wrapped_2026')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                campaign === 'wrapped_2026' ? 'bg-[#0B4550] text-[#E6FF2B] shadow-xs' : 'text-gray-500 hover:text-[#0B4550]'
              }`}
            >
              🔥 BKYD Wrapped 2026
            </button>
          </div>
        </div>

        {/* PROGRESS BANNER */}
        <div className="bg-[#F9F7F2] rounded-3xl p-4 sm:p-5 border border-gray-100 mb-6 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-gray-400">Broadcast Progress</p>
              <p className="text-base font-black text-[#0B4550]">
                {sentCount} of {totalCount} sent ({progressPercent}%)
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-lg">
                {notSentCount} Pending
              </span>
              <span className="px-2.5 py-1 bg-[#0B4550] text-[#E6FF2B] rounded-lg">
                {sentCount} Sent
              </span>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="w-full h-2.5 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#0B4550] to-[#25D366] transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            ></div>
          </div>

          {/* Rapid Runner Button */}
          {nextClientInQueue && (
            <a
              href={nextUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => markClientAsSent(nextClientInQueue)}
              className="w-full mt-1 py-3 bg-[#25D366] hover:bg-[#20bd5a] text-white rounded-2xl text-xs font-black flex items-center justify-center gap-2 shadow-md hover:scale-[1.01] active:scale-[0.99] transition-all cursor-pointer text-center no-underline"
            >
              <Send size={15} />
              <span>Send Next to {nextFirstName} via WhatsApp →</span>
            </a>
          )}
        </div>

        {/* FILTER TABS & SEARCH */}
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          {/* Tabs */}
          <div className="flex items-center p-1 bg-[#F9F7F2] rounded-2xl border border-gray-150 shrink-0">
            <button
              onClick={() => setFilterTab('not_sent')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                filterTab === 'not_sent' ? 'bg-[#0B4550] text-white shadow-xs' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Pending ({notSentCount})
            </button>
            <button
              onClick={() => setFilterTab('sent')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                filterTab === 'sent' ? 'bg-[#0B4550] text-white shadow-xs' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Sent ({sentCount})
            </button>
            <button
              onClick={() => setFilterTab('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                filterTab === 'all' ? 'bg-[#0B4550] text-white shadow-xs' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              All ({totalCount})
            </button>
          </div>

          {/* Search */}
          <div className="relative flex-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search member name or phone..."
              className="w-full bg-[#F9F7F2] border border-gray-200 focus:border-[#0B4550] rounded-2xl py-2 pl-9 pr-3 text-xs font-bold text-[#0B4550] outline-none"
            />
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
          </div>
        </div>

        {/* CLIENT LIST */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[220px]">
          {filteredList.length === 0 ? (
            <div className="py-12 text-center text-gray-400 font-medium text-xs">
              No members found matching this filter.
            </div>
          ) : (
            filteredList.map((client) => {
              const isCopied = copiedId === client.id;
              const directUrl = getClientWhatsAppUrl(client);

              return (
                <div
                  key={client.id}
                  className="p-3 bg-white hover:bg-[#F9F7F2] rounded-2xl border border-gray-150 flex items-center justify-between gap-3 transition-all"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-black text-[#0B4550] truncate">{client.name}</h4>
                      {client.isSent ? (
                        <span className="text-[9px] font-black uppercase px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-md shrink-0">
                          Sent ✓ {client.sentDate ? `(${client.sentDate})` : ''}
                        </span>
                      ) : (
                        <span className="text-[9px] font-black uppercase px-2 py-0.5 bg-amber-100 text-amber-800 rounded-md shrink-0">
                          Pending
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-400 font-medium truncate mt-0.5">
                      {formatDisplayPhone(client.phone) || 'No phone number'}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => handleCopyLink(client)}
                      className="w-8 h-8 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-all cursor-pointer"
                      title="Copy Portal Link"
                    >
                      {isCopied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                    </button>

                    {directUrl ? (
                      <a
                        href={directUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => markClientAsSent(client)}
                        className="px-3 py-1.5 bg-[#25D366] hover:bg-[#20bd5a] text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-xs transition-all cursor-pointer no-underline"
                        title="Send via WhatsApp"
                      >
                        <MessageSquare size={13} />
                        <span>{client.isSent ? 'Resend' : 'Send'}</span>
                      </a>
                    ) : (
                      <button
                        onClick={() => alert(`Client "${client.name}" has no phone number entered.`)}
                        className="px-3 py-1.5 bg-gray-200 text-gray-400 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-not-allowed"
                        title="No phone number"
                      >
                        <MessageSquare size={13} />
                        <span>No Phone</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
