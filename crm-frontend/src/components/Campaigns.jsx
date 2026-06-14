import React, { useState, useEffect } from 'react';
import { 
  Megaphone, ArrowLeft, Send, CheckCircle, 
  Mail, MessageSquare, Phone, Smartphone, AlertCircle, 
  Clock, Activity, RefreshCw, ShoppingBag
} from 'lucide-react';

export default function Campaigns({ campaigns, selectedCampaignId, onBack, onSelectCampaign, wsEvent }) {
  const apiBase = import.meta.env.VITE_API_URL || '';
  const [detailData, setDetailData] = useState(null);
  const [loading, setLoading] = useState(false);

  // Poll for live status updates if campaign detail is open and not fully processed (e.g. recently dispatched)
  useEffect(() => {
    if (!selectedCampaignId) {
      setDetailData(null);
      return;
    }

    const fetchDetail = async () => {
      try {
        const res = await fetch(`${apiBase}/api/campaigns/${selectedCampaignId}`);
        const data = await res.json();
        setDetailData(data);
      } catch (err) {
        console.error('Error fetching campaign details:', err);
      }
    };

    if (wsEvent) {
      const isMatch = 
        (wsEvent.event === 'campaign_updated' && (wsEvent.data.id === selectedCampaignId || wsEvent.data._id === selectedCampaignId)) ||
        (wsEvent.event === 'log_updated' && wsEvent.data.campaign_id === selectedCampaignId);
      if (isMatch) {
        fetchDetail();
      }
    } else {
      fetchDetail();
    }
    
    // Setup interval for polling every 2000ms to see webhook outcomes in real time (fallback)
    const interval = setInterval(fetchDetail, 2000);

    return () => clearInterval(interval);
  }, [selectedCampaignId, wsEvent]);

  if (selectedCampaignId && detailData) {
    const { campaign, stats, logs, orders = [] } = detailData;

    // Calculate rates
    const delivRate = stats.sent ? ((stats.delivered / stats.sent) * 100).toFixed(0) : '0';
    const openRate = stats.delivered ? ((stats.opened / stats.delivered) * 100).toFixed(0) : '0';
    const clickRate = stats.opened ? ((stats.clicked / stats.opened) * 100).toFixed(0) : '0';
    const cvrRate = stats.clicked ? ((stats.converted / stats.clicked) * 100).toFixed(0) : '0';
    const failRate = stats.sent ? ((stats.failed / stats.sent) * 100).toFixed(0) : '0';

    return (
      <div className="space-y-6">
        {/* Detail Header */}
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 border-b border-gray-800 pb-5">
          <div className="flex items-center space-x-3">
            <button 
              onClick={onBack}
              className="p-2 bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white rounded-lg transition"
            >
              <ArrowLeft size={16} />
            </button>
            <div>
              <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                {campaign.name}
                <span className="text-xs bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2 py-0.5 rounded capitalize">
                  {campaign.channel}
                </span>
              </h2>
              <p className="text-xs text-gray-400 mt-1">Dispatched on {new Date(campaign.created_at).toLocaleString()}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-indigo-400 font-semibold bg-indigo-500/5 px-3 py-1.5 rounded-full border border-indigo-500/10">
            <RefreshCw size={12} className="animate-spin" />
            <span>Polling live simulator updates...</span>
          </div>
        </div>

        {/* Campaign Info & Template */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 glass-panel rounded-xl p-5 space-y-4">
            <h3 className="font-bold text-white text-sm">Campaign Draft Content</h3>
            <div className="p-4 bg-gray-950/50 rounded-lg border border-gray-800 text-xs md:text-sm font-mono text-gray-300 whitespace-pre-wrap leading-relaxed">
              {campaign.message_template}
            </div>
          </div>
          <div className="glass-panel rounded-xl p-5 space-y-3 text-xs">
            <h3 className="font-bold text-white text-sm mb-1">Target Segment</h3>
            <div>
              <span className="text-gray-400 font-semibold">Description:</span>
              <p className="text-gray-300 mt-0.5 italic">"{campaign.segment_query_desc}"</p>
            </div>
            <div>
              <span className="text-gray-400 font-semibold">Total Target Recipients:</span>
              <p className="text-white font-bold text-sm mt-0.5">{stats.sent} shoppers</p>
            </div>
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-4">
          <div className="bg-[#0e1424] border border-gray-800 rounded-xl p-4 text-center">
            <span className="text-xs text-gray-400">Total Sent</span>
            <h4 className="text-xl font-bold text-white mt-1">{stats.sent}</h4>
          </div>
          <div className="bg-[#0e1424] border border-gray-800 rounded-xl p-4 text-center">
            <span className="text-xs text-indigo-400">Delivered</span>
            <h4 className="text-xl font-bold text-indigo-400 mt-1">{stats.delivered}</h4>
            <span className="text-[10px] text-gray-500 block mt-0.5">{delivRate}% success</span>
          </div>
          <div className="bg-[#0e1424] border border-gray-800 rounded-xl p-4 text-center">
            <span className="text-xs text-purple-400">Opened</span>
            <h4 className="text-xl font-bold text-purple-400 mt-1">{stats.opened}</h4>
            <span className="text-[10px] text-gray-500 block mt-0.5">{openRate}% of delivered</span>
          </div>
          <div className="bg-[#0e1424] border border-gray-800 rounded-xl p-4 text-center">
            <span className="text-xs text-teal-400">Clicked</span>
            <h4 className="text-xl font-bold text-teal-400 mt-1">{stats.clicked}</h4>
            <span className="text-[10px] text-gray-500 block mt-0.5">{clickRate}% CTR</span>
          </div>
          <div className="bg-[#0e1424] border border-gray-800 rounded-xl p-4 text-center">
            <span className="text-xs text-emerald-400">Converted</span>
            <h4 className="text-xl font-bold text-emerald-400 mt-1">{stats.converted || 0}</h4>
            <span className="text-[10px] text-gray-500 block mt-0.5">{cvrRate}% CVR</span>
          </div>
          <div className="bg-[#0e1424] border border-gray-800 rounded-xl p-4 text-center">
            <span className="text-xs text-emerald-400">Revenue</span>
            <h4 className="text-xl font-bold text-white mt-1">${(stats.revenue || 0).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</h4>
            <span className="text-[10px] text-gray-500 block mt-0.5">attributed</span>
          </div>
          <div className="bg-[#0e1424] border border-gray-800 rounded-xl p-4 text-center">
            <span className="text-xs text-rose-400">Failed</span>
            <h4 className="text-xl font-bold text-rose-400 mt-1">{stats.failed}</h4>
            <span className="text-[10px] text-gray-500 block mt-0.5">{failRate}% error rate</span>
          </div>
        </div>

        {/* Funnel chart container */}
        <div className="glass-panel rounded-xl p-6">
          <h3 className="font-bold text-white text-sm mb-6">Delivery Funnel Visualization</h3>
          <div className="flex flex-col md:flex-row items-stretch justify-between gap-4">
            <div className="flex-1 bg-slate-900/40 border border-gray-800 rounded-lg p-4 text-center relative funnel-step flex flex-col justify-center min-h-[80px]">
              <span className="text-xs text-gray-400 uppercase font-semibold">1. Dispatched</span>
              <span className="text-lg font-bold text-white mt-1">{stats.sent}</span>
            </div>
            <div className="flex-1 bg-indigo-950/20 border border-indigo-500/20 rounded-lg p-4 text-center relative funnel-step flex flex-col justify-center min-h-[80px]">
              <span className="text-xs text-indigo-400 uppercase font-semibold">2. Delivered</span>
              <span className="text-lg font-bold text-indigo-300 mt-1">{stats.delivered}</span>
              <span className="text-[10px] text-gray-500 mt-0.5">{delivRate}% of Sent</span>
            </div>
            <div className="flex-1 bg-purple-950/20 border border-purple-500/20 rounded-lg p-4 text-center relative funnel-step flex flex-col justify-center min-h-[80px]">
              <span className="text-xs text-purple-400 uppercase font-semibold">3. Opened</span>
              <span className="text-lg font-bold text-purple-300 mt-1">{stats.opened}</span>
              <span className="text-[10px] text-gray-500 mt-0.5">{openRate}% of Delivered</span>
            </div>
            <div className="flex-1 bg-teal-950/20 border border-teal-500/20 rounded-lg p-4 text-center relative funnel-step flex flex-col justify-center min-h-[80px]">
              <span className="text-xs text-teal-400 uppercase font-semibold">4. Clicked</span>
              <span className="text-lg font-bold text-teal-300 mt-1">{stats.clicked}</span>
              <span className="text-[10px] text-gray-500 mt-0.5">{clickRate}% of Opened</span>
            </div>
            <div className="flex-1 bg-emerald-950/20 border border-emerald-500/20 rounded-lg p-4 text-center flex flex-col justify-center min-h-[80px]">
              <span className="text-xs text-emerald-400 uppercase font-semibold">5. Converted</span>
              <span className="text-lg font-bold text-emerald-300 mt-1">{stats.converted || 0}</span>
              <span className="text-[10px] text-gray-500 mt-0.5">{cvrRate}% of Clicked</span>
            </div>
          </div>
        </div>

        {/* Message Logs Table */}
        <div className="glass-panel rounded-xl overflow-hidden">
          <div className="p-4 border-b border-gray-800 bg-gray-900/60">
            <h3 className="font-bold text-white text-sm">Granular Dispatch Logs</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-800 text-gray-400 text-[10px] uppercase tracking-wider font-semibold bg-gray-900/20">
                  <th className="p-3">Shopper</th>
                  <th className="p-3">Destination</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Gateway Log Details</th>
                  <th className="p-3 text-right">Last Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800 text-xs">
                {logs.map(log => {
                  let statusBadge = '';
                  if (log.status === 'sent') {
                    statusBadge = 'bg-gray-800 text-gray-400 border border-gray-700';
                  } else if (log.status === 'delivered') {
                    statusBadge = 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20';
                  } else if (log.status === 'opened') {
                    statusBadge = 'bg-purple-500/10 text-purple-400 border border-purple-500/20';
                  } else if (log.status === 'clicked') {
                    statusBadge = 'bg-teal-500/10 text-teal-400 border border-teal-500/20';
                  } else if (log.status === 'converted') {
                    statusBadge = 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold';
                  } else {
                    statusBadge = 'bg-rose-500/10 text-rose-400 border border-rose-500/20 animate-pulse';
                  }

                  return (
                    <tr key={log.id} className="hover:bg-gray-800/10">
                      <td className="p-3 font-semibold text-white">
                        {log.first_name} {log.last_name}
                      </td>
                      <td className="p-3 text-gray-400 font-mono text-[10px]">{log.recipient}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${statusBadge}`}>
                          {log.status}
                        </span>
                      </td>
                      <td className="p-3 text-gray-400">
                        {log.status === 'failed' ? (
                          <span className="text-rose-400/90 flex items-center gap-1">
                            <AlertCircle size={12} />
                            {log.error_reason || 'Unknown gateway drop'}
                          </span>
                        ) : log.status === 'converted' ? (
                          (() => {
                            const matchingOrder = orders.find(o => String(o.customer_id) === String(log.customer_id));
                            const orderAmt = matchingOrder ? matchingOrder.amount : null;
                            return (
                              <span className="text-emerald-400/90 flex items-center gap-1.5 font-semibold">
                                <ShoppingBag size={12} />
                                {orderAmt !== null ? `Conversion purchase of $${orderAmt.toFixed(2)}` : 'Conversion purchase completed'}
                              </span>
                            );
                          })()
                        ) : (
                          <span className="text-gray-500 flex items-center gap-1">
                            <Clock size={12} />
                            Status simulated by simulator API callback.
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-right text-gray-500 font-mono text-[10px]">
                        {new Date(log.last_updated).toLocaleTimeString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // Campaigns list state
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-white font-sans">Campaign Analytics</h1>
        <p className="text-gray-400 mt-1">Review the transmission details, open rates, and click funnels of previous marketing campaigns.</p>
      </div>

      <div className="glass-panel rounded-xl overflow-hidden">
        {campaigns.length === 0 ? (
          <div className="text-center py-20 text-gray-500 text-sm">
            No marketing campaigns executed yet. Run a prompt in the AI Copilot tab to build and deploy your first campaign.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-800 text-gray-400 text-xs uppercase tracking-wider font-semibold bg-gray-900/20">
                  <th className="p-4">Campaign Name</th>
                  <th className="p-4">Shopper Segment</th>
                  <th className="p-4">Channel</th>
                  <th className="p-4 text-center">Status</th>
                  <th className="p-4 text-right">Recipient Count</th>
                  <th className="p-4 text-right">Conversions (CVR)</th>
                  <th className="p-4 text-right">Attributed Revenue</th>
                  <th className="p-4 text-right">Performance (Open / Click)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800 text-sm">
                {campaigns.map(c => {
                  const hasStats = c.total_sent > 0;
                  const openRate = hasStats ? ((c.total_opened / c.total_delivered) * 100).toFixed(0) : '0';
                  const clickRate = hasStats ? ((c.total_clicked / c.total_opened) * 100).toFixed(0) : '0';

                  let chanIcon = <Smartphone size={14} />;
                  if (c.channel === 'email') chanIcon = <Mail size={14} />;
                  else if (c.channel === 'whatsapp') chanIcon = <MessageSquare size={14} />;

                  return (
                    <tr 
                      key={c.id} 
                      onClick={() => onSelectCampaign(c.id)}
                      className="hover:bg-gray-800/15 cursor-pointer transition"
                    >
                      <td className="p-4 font-bold text-white hover:text-indigo-400 transition-colors">
                        {c.name}
                      </td>
                      <td className="p-4 text-gray-400 max-w-[200px] truncate">
                        {c.segment_query_desc}
                      </td>
                      <td className="p-4 text-gray-300">
                        <div className="flex items-center gap-1.5 capitalize text-xs">
                          {chanIcon}
                          <span>{c.channel}</span>
                        </div>
                      </td>
                      <td className="p-4 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                          c.status === 'completed' 
                             ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                            : 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 animate-pulse'
                        }`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="p-4 text-right text-gray-300 font-semibold">
                        {c.total_sent}
                      </td>
                      <td className="p-4 text-right">
                        {hasStats ? (
                          <div className="flex flex-col items-end">
                            <span className="text-emerald-400 font-bold">{c.total_conversions || 0}</span>
                            <span className="text-[10px] text-gray-500 font-medium">
                              {c.total_clicked ? ((c.total_conversions / c.total_clicked) * 100).toFixed(0) : '0'}% CVR
                            </span>
                          </div>
                        ) : (
                          <span className="text-gray-500 text-xs">-</span>
                        )}
                      </td>
                      <td className="p-4 text-right font-bold text-emerald-400">
                        {hasStats ? (
                          `$${(c.total_revenue || 0).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}`
                        ) : (
                          '$0.00'
                        )}
                      </td>
                      <td className="p-4 text-right">
                        {hasStats ? (
                          <div className="flex items-center justify-end space-x-2 text-xs">
                            <span className="text-purple-400 font-bold">{openRate}% open</span>
                            <span className="text-gray-600">/</span>
                            <span className="text-teal-400 font-bold">{c.total_opened > 0 ? `${clickRate}%` : '0%'} click</span>
                          </div>
                        ) : (
                          <span className="text-gray-500 text-xs">No records logged</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
