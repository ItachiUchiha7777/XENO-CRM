import React from 'react';
import { 
  Users, Megaphone, Send, CheckCircle, 
  MessageSquare, TrendingUp, ShoppingBag, DollarSign 
} from 'lucide-react';
import { 
  AreaChart, Area, XAxis, YAxis, 
  CartesianGrid, Tooltip, ResponsiveContainer 
} from 'recharts';

export default function Dashboard({ customers, campaigns, onNavigate }) {
  // Aggregate Stats
  const totalCustomers = customers.length;
  const totalCampaigns = campaigns.length;
  
  let totalSent = 0;
  let totalDelivered = 0;
  let totalOpened = 0;
  let totalClicked = 0;
  let totalConversions = 0;
  let totalCampaignRevenue = 0;

  campaigns.forEach(c => {
    totalSent += c.total_sent || 0;
    totalDelivered += c.total_delivered || 0;
    totalOpened += c.total_opened || 0;
    totalClicked += c.total_clicked || 0;
    totalConversions += c.total_conversions || 0;
    totalCampaignRevenue += c.total_revenue || 0;
  });

  const deliveryRate = totalSent ? ((totalDelivered / totalSent) * 100).toFixed(1) : '0.0';
  const openRate = totalDelivered ? ((totalOpened / totalDelivered) * 100).toFixed(1) : '0.0';
  const clickRate = totalOpened ? ((totalClicked / totalOpened) * 100).toFixed(1) : '0.0';
  const conversionRate = totalClicked ? ((totalConversions / totalClicked) * 100).toFixed(1) : '0.0';

  // Calculate total customer value
  const totalValue = customers.reduce((sum, c) => sum + (c.total_spend || 0), 0);
  const avgOrderValue = totalCustomers ? (totalValue / customers.reduce((sum, c) => sum + (c.total_orders || 0), 1)).toFixed(2) : '0.00';

  // Prepare chart data (past campaigns)
  const chartData = [...campaigns]
    .reverse()
    .slice(-7)
    .map(c => ({
      name: c.name.length > 15 ? c.name.substring(0, 15) + '...' : c.name,
      'Delivered': c.total_delivered || 0,
      'Opened': c.total_opened || 0,
      'Clicked': c.total_clicked || 0,
      'Converted': c.total_conversions || 0
    }));

  return (
    <div className="space-y-6">
      {/* Welcome & Quick Action */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white">Dashboard</h1>
          <p className="text-gray-400 mt-1">Overview of your marketing campaign performance and shopper metrics.</p>
        </div>
        <div className="flex gap-3">
          <button 
            onClick={() => onNavigate('copilot')} 
            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-semibold rounded-lg shadow-lg shadow-indigo-500/10 transition-all duration-200"
          >
            <Bot size={18} />
            <span>AI Copilot</span>
          </button>
          <button 
            onClick={() => onNavigate('customers')} 
            className="flex items-center gap-2 px-4 py-2.5 bg-gray-800 hover:bg-gray-700 border border-gray-700 text-white font-semibold rounded-lg transition-all duration-200"
          >
            <Users size={18} />
            <span>Shoppers</span>
          </button>
        </div>
      </div>

      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="glass-panel-glow rounded-xl p-5 relative overflow-hidden">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm font-medium text-gray-400">Total Shoppers</p>
              <h3 className="text-2xl font-bold text-white mt-1">{totalCustomers}</h3>
            </div>
            <div className="p-2.5 bg-indigo-500/10 text-indigo-400 rounded-lg">
              <Users size={20} />
            </div>
          </div>
          <div className="text-xs text-gray-500 mt-4">
            Total active registered customers in DB
          </div>
        </div>

        <div className="glass-panel rounded-xl p-5 relative overflow-hidden">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm font-medium text-gray-400">Campaigns Sent</p>
              <h3 className="text-2xl font-bold text-white mt-1">{totalCampaigns}</h3>
            </div>
            <div className="p-2.5 bg-purple-500/10 text-purple-400 rounded-lg">
              <Megaphone size={20} />
            </div>
          </div>
          <div className="text-xs text-gray-500 mt-4 flex items-center gap-1">
            <Send size={12} className="text-gray-400" />
            <span>Total dispatch count: <b>{totalSent}</b> messages</span>
          </div>
        </div>

        <div className="glass-panel rounded-xl p-5 relative overflow-hidden">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm font-medium text-gray-400">Campaign Attributed Revenue</p>
              <h3 className="text-2xl font-bold text-emerald-400 mt-1">${totalCampaignRevenue.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</h3>
            </div>
            <div className="p-2.5 bg-emerald-500/10 text-emerald-400 rounded-lg">
              <DollarSign size={20} />
            </div>
          </div>
          <div className="text-xs text-gray-500 mt-4">
            Overall CRM DB value: <b>${totalValue.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</b>
          </div>
        </div>

        <div className="glass-panel rounded-xl p-5 relative overflow-hidden">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm font-medium text-gray-400">Campaign Conversions</p>
              <div className="flex gap-2 items-baseline mt-1">
                <span className="text-lg font-bold text-white">{totalConversions} <span className="text-[10px] text-gray-400 font-normal">Orders</span></span>
                <span className="text-lg font-bold text-indigo-400">{conversionRate}% <span className="text-[10px] text-gray-400 font-normal">CVR</span></span>
              </div>
            </div>
            <div className="p-2.5 bg-sky-500/10 text-sky-400 rounded-lg">
              <TrendingUp size={20} />
            </div>
          </div>
          <div className="text-xs text-gray-500 mt-4">
            Average open: <b>{openRate}%</b> | CTR: <b>{clickRate}%</b>
          </div>
        </div>
      </div>

      {/* Main Charts Area */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Engagement Trend Chart */}
        <div className="lg:col-span-2 glass-panel rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-bold text-white">Campaign Engagement</h3>
              <p className="text-xs text-gray-400 mt-0.5">Performance indices of the last 7 executed campaigns.</p>
            </div>
            <span className="text-xs bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2.5 py-1 rounded-full font-medium">Real-time webhooks</span>
          </div>

          <div className="h-72 w-full">
            {chartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-gray-500 text-sm">
                Deploy campaigns to visualize conversion timelines.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorDelivered" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#818cf8" stopOpacity={0.2}/>
                      <stop offset="95%" stopColor="#818cf8" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="colorOpened" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#c084fc" stopOpacity={0.2}/>
                      <stop offset="95%" stopColor="#c084fc" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="colorClicked" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2dd4bf" stopOpacity={0.2}/>
                      <stop offset="95%" stopColor="#2dd4bf" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="colorConverted" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#34d399" stopOpacity={0.2}/>
                      <stop offset="95%" stopColor="#34d399" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
                  <XAxis dataKey="name" stroke="#6b7280" fontSize={10} tickLine={false} />
                  <YAxis stroke="#6b7280" fontSize={10} tickLine={false} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#0d1527', border: '1px solid #1f2937', borderRadius: '8px' }}
                    labelStyle={{ color: '#ffffff', fontWeight: 'bold' }}
                  />
                  <Area type="monotone" dataKey="Delivered" stroke="#818cf8" strokeWidth={2} fillOpacity={1} fill="url(#colorDelivered)" />
                  <Area type="monotone" dataKey="Opened" stroke="#c084fc" strokeWidth={2} fillOpacity={1} fill="url(#colorOpened)" />
                  <Area type="monotone" dataKey="Clicked" stroke="#2dd4bf" strokeWidth={2} fillOpacity={1} fill="url(#colorClicked)" />
                  <Area type="monotone" dataKey="Converted" stroke="#34d399" strokeWidth={2} fillOpacity={1} fill="url(#colorConverted)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Global Conversion Funnel */}
        <div className="glass-panel rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-lg font-bold text-white mb-1">Global Pipeline Funnel</h3>
            <p className="text-xs text-gray-400 mb-6">Aggregate customer conversion from delivery to clicked.</p>
          </div>

          <div className="space-y-4">
            {/* Sent */}
            <div className="relative">
              <div className="flex justify-between text-xs font-semibold text-gray-300 mb-1 px-1">
                <span>1. Sent</span>
                <span>{totalSent} messages</span>
              </div>
              <div className="w-full h-3 bg-gray-900 rounded-full overflow-hidden">
                <div className="h-full bg-slate-500 rounded-full" style={{ width: '100%' }}></div>
              </div>
            </div>

            {/* Delivered */}
            <div className="relative">
              <div className="flex justify-between text-xs font-semibold text-gray-300 mb-1 px-1">
                <span>2. Delivered</span>
                <span>{totalDelivered} ({deliveryRate}%)</span>
              </div>
              <div className="w-full h-3 bg-gray-900 rounded-full overflow-hidden">
                <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${deliveryRate}%` }}></div>
              </div>
            </div>

            {/* Opened */}
            <div className="relative">
              <div className="flex justify-between text-xs font-semibold text-gray-300 mb-1 px-1">
                <span>3. Opened</span>
                <span>{totalOpened} ({totalSent ? ((totalOpened / totalSent) * 100).toFixed(1) : 0}%)</span>
              </div>
              <div className="w-full h-3 bg-gray-900 rounded-full overflow-hidden">
                <div className="h-full bg-purple-500 rounded-full" style={{ width: `${totalSent ? (totalOpened / totalSent) * 100 : 0}%` }}></div>
              </div>
            </div>

            {/* Clicked */}
            <div className="relative">
              <div className="flex justify-between text-xs font-semibold text-gray-300 mb-1 px-1">
                <span>4. Clicked</span>
                <span>{totalClicked} ({totalSent ? ((totalClicked / totalSent) * 100).toFixed(1) : 0}%)</span>
              </div>
              <div className="w-full h-3 bg-gray-900 rounded-full overflow-hidden">
                <div className="h-full bg-teal-400 rounded-full" style={{ width: `${totalSent ? (totalClicked / totalSent) * 100 : 0}%` }}></div>
              </div>
            </div>

            {/* Converted */}
            <div className="relative">
              <div className="flex justify-between text-xs font-semibold text-gray-300 mb-1 px-1">
                <span>5. Converted</span>
                <span>{totalConversions} ({totalSent ? ((totalConversions / totalSent) * 100).toFixed(1) : 0}%)</span>
              </div>
              <div className="w-full h-3 bg-gray-900 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-400 rounded-full" style={{ width: `${totalSent ? (totalConversions / totalSent) * 100 : 0}%` }}></div>
              </div>
            </div>
          </div>

          <div className="mt-6 border-t border-gray-800 pt-4 text-[11px] text-gray-500 text-center">
            Conversion loop simulated by asynchronous webhooks.
          </div>
        </div>
      </div>

      {/* Recent Activity / Campaigns */}
      <div className="glass-panel rounded-xl p-6">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-bold text-white">Recent Campaigns</h3>
          <button 
            onClick={() => onNavigate('campaigns')} 
            className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold"
          >
            View All
          </button>
        </div>

        {campaigns.length === 0 ? (
          <div className="text-center py-10 text-gray-500 text-sm">
            No campaigns built yet. Head to the AI Copilot to launch your first marketing campaign!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-800 text-gray-400 text-xs uppercase tracking-wider font-semibold">
                  <th className="pb-3">Campaign Name</th>
                  <th className="pb-3">Audience Segment</th>
                  <th className="pb-3">Channel</th>
                  <th className="pb-3 text-center">Status</th>
                  <th className="pb-3 text-right">Delivery Funnel</th>
                  <th className="pb-3 text-right">CTR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800 text-sm">
                {campaigns.slice(0, 5).map(c => {
                  const cDeliv = c.total_sent ? ((c.total_delivered / c.total_sent) * 100).toFixed(0) : '0';
                  const cOpen = c.total_delivered ? ((c.total_opened / c.total_delivered) * 100).toFixed(0) : '0';
                  const cClick = c.total_opened ? ((c.total_clicked / c.total_opened) * 100).toFixed(0) : '0';
                  
                  return (
                    <tr key={c.id} className="hover:bg-gray-800/10">
                      <td className="py-3.5 font-semibold text-white">{c.name}</td>
                      <td className="py-3.5 text-gray-400 max-w-[180px] truncate">{c.segment_query_desc}</td>
                      <td className="py-3.5 text-gray-300 capitalize">{c.channel}</td>
                      <td className="py-3.5 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          c.status === 'completed' 
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                            : 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 animate-pulse'
                        }`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="py-3.5 text-right font-medium text-gray-300">
                        {c.total_sent > 0 ? (
                          <div className="flex items-center justify-end space-x-1.5 text-xs text-gray-400">
                            <span>S: {c.total_sent}</span>
                            <span>&rarr;</span>
                            <span className="text-indigo-400">D: {cDeliv}%</span>
                            <span>&rarr;</span>
                            <span className="text-purple-400">O: {cOpen}%</span>
                          </div>
                        ) : (
                          <span className="text-gray-500 font-normal">Pending dispatch</span>
                        )}
                      </td>
                      <td className="py-3.5 text-right font-bold text-teal-400">
                        {c.total_opened > 0 ? `${cClick}%` : '0%'}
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

// Inline definition of Bot component for standalone fallback if lucide-react is old
function Bot(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M12 8V4H8" />
      <rect width="16" height="12" x="4" y="8" rx="2" />
      <path d="M2 14h2" />
      <path d="M20 14h2" />
      <path d="M15 13v2" />
      <path d="M9 13v2" />
    </svg>
  );
}
