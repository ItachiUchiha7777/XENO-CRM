import React, { useState, useEffect } from 'react';
import { 
  Search, Filter, Sparkles, Plus, 
  MapPin, ShoppingBag, Mail, Phone, Calendar,
  ArrowRight, X, AlertCircle
} from 'lucide-react';

export default function Customers({ customers, onRefresh, onCreateCampaignFromSegment }) {
  const apiBase = import.meta.env.VITE_API_URL || '';
  // Filter States
  const [searchTerm, setSearchTerm] = useState('');
  const [minSpend, setMinSpend] = useState('');
  const [maxSpend, setMaxSpend] = useState('');
  const [minOrders, setMinOrders] = useState('');
  const [city, setCity] = useState('');
  const [inactiveDays, setInactiveDays] = useState('');
  const [newCustomerDays, setNewCustomerDays] = useState('');

  // AI Prompt State
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState(null);

  // Ingestion Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newCustomer, setNewCustomer] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    city: '',
    amount: '', // Optional immediate order
  });
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState('');

  // Filtered List local to component
  const [filteredCustomers, setFilteredCustomers] = useState([]);
  const [listLoading, setListLoading] = useState(false);

  // Apply filters and fetch from backend
  const fetchFilteredCustomers = async () => {
    setListLoading(true);
    try {
      const params = new URLSearchParams();
      if (minSpend) params.append('minTotalSpent', minSpend);
      if (maxSpend) params.append('maxTotalSpent', maxSpend);
      if (minOrders) params.append('minOrders', minOrders);
      if (city) params.append('city', city);
      if (inactiveDays) params.append('lastPurchaseDaysAgo', inactiveDays);
      if (newCustomerDays) params.append('newCustomerDays', newCustomerDays);

      const res = await fetch(`${apiBase}/api/customers?${params.toString()}`);
      const data = await res.json();
      setFilteredCustomers(data);
    } catch (error) {
      console.error('Error filtering customers:', error);
    } finally {
      setListLoading(false);
    }
  };

  useEffect(() => {
    fetchFilteredCustomers();
  }, [minSpend, maxSpend, minOrders, city, inactiveDays, newCustomerDays]);

  // Run initial load and sync when global customers array changes
  useEffect(() => {
    if (customers && customers.length > 0) {
      fetchFilteredCustomers();
    }
  }, [customers]);

  // Handle AI Segmentation
  const handleAiSegment = async (e) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;

    setAiLoading(true);
    setAiResult(null);
    try {
      const res = await fetch(`${apiBase}/api/ai/parse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiPrompt })
      });
      const data = await res.json();
      
      // Update filter UI states to match AI results
      const filters = data.filters || {};
      setMinSpend(filters.minTotalSpent !== null ? filters.minTotalSpent.toString() : '');
      setMaxSpend(filters.maxTotalSpent !== null ? filters.maxTotalSpent.toString() : '');
      setMinOrders(filters.minOrders !== null ? filters.minOrders.toString() : '');
      setCity(filters.city !== null ? filters.city : '');
      setInactiveDays(filters.lastPurchaseDaysAgo !== null ? filters.lastPurchaseDaysAgo.toString() : '');
      setNewCustomerDays(filters.newCustomerDays !== null ? filters.newCustomerDays.toString() : '');

      setAiResult({
        explanation: data.explanation,
        channel: data.channel,
        message: data.message,
        rawFilters: filters
      });
    } catch (err) {
      console.error('AI segmentation parse failed:', err);
    } finally {
      setAiLoading(false);
    }
  };

  // Clear filters
  const resetFilters = () => {
    setMinSpend('');
    setMaxSpend('');
    setMinOrders('');
    setCity('');
    setInactiveDays('');
    setNewCustomerDays('');
    setSearchTerm('');
    setAiPrompt('');
    setAiResult(null);
  };

  // Import/Ingest Shopper
  const handleImportShopper = async (e) => {
    e.preventDefault();
    setImportError('');
    setImportLoading(true);

    const { first_name, last_name, email, phone, city, amount } = newCustomer;
    if (!first_name || !last_name || !email || !phone) {
      setImportError('Please fill out all required fields.');
      setImportLoading(false);
      return;
    }

    try {
      const orders = [];
      if (amount && parseFloat(amount) > 0) {
        orders.push({
          amount: parseFloat(amount),
          purchase_date: new Date().toISOString().split('T')[0],
          status: 'completed'
        });
      }

      const res = await fetch(`${apiBase}/api/customers/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ first_name, last_name, email, phone, city, orders })
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to ingest customer');
      }

      // Refresh list
      onRefresh();
      fetchFilteredCustomers();
      
      // Close Modal & Reset
      setIsModalOpen(false);
      setNewCustomer({
        first_name: '',
        last_name: '',
        email: '',
        phone: '',
        city: '',
        amount: ''
      });
    } catch (err) {
      setImportError(err.message);
    } finally {
      setImportLoading(false);
    }
  };

  // Search Filter (applied on top of DB filters in memory for instant feedback)
  const finalCustomersList = filteredCustomers.filter(c => {
    const fullName = `${c.first_name} ${c.last_name}`.toLowerCase();
    const emailStr = (c.email || '').toLowerCase();
    const phoneStr = (c.phone || '').toLowerCase();
    const search = searchTerm.toLowerCase();
    return fullName.includes(search) || emailStr.includes(search) || phoneStr.includes(search);
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white">Shopper Intelligence</h1>
          <p className="text-gray-400 mt-1">Manage database records, query dynamic segments, and ingest new shopper profiles.</p>
        </div>
        <button 
          onClick={() => setIsModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-lg shadow transition duration-200"
        >
          <Plus size={18} />
          <span>Ingest Shopper</span>
        </button>
      </div>

      {/* AI Segment Builder Prompt */}
      <div className="glass-panel rounded-xl p-5 border border-indigo-500/20">
        <h3 className="text-sm font-semibold tracking-wide text-indigo-400 uppercase flex items-center gap-1.5 mb-3">
          <Sparkles size={16} />
          AI Segment Copilot
        </h3>
        <form onSubmit={handleAiSegment} className="flex flex-col md:flex-row gap-3">
          <input 
            type="text" 
            placeholder="Type a goal (e.g., 'Target Seattle users who spent over $100' or 'Inactive email users who have at least 2 purchases')"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            className="flex-1 px-4 py-2.5 rounded-lg glass-input text-white text-sm"
          />
          <button 
            type="submit"
            disabled={aiLoading}
            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 disabled:opacity-50 text-white font-semibold text-sm rounded-lg transition duration-200 shrink-0"
          >
            {aiLoading ? 'Analyzing...' : 'Generate Segment'}
          </button>
        </form>

        {aiResult && (
          <div className="mt-4 p-4 bg-indigo-950/20 border border-indigo-500/15 rounded-lg space-y-3">
            <div>
              <p className="text-xs font-semibold text-indigo-400 uppercase tracking-wide">Suggested Audience Target</p>
              <p className="text-sm text-gray-300 mt-1">{aiResult.explanation}</p>
            </div>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-2 border-t border-indigo-500/10">
              <div className="text-xs text-gray-400">
                Segment matches: <span className="font-bold text-white text-sm">{filteredCustomers.length}</span> shoppers.
              </div>
              <button 
                onClick={() => onCreateCampaignFromSegment({
                  filters: aiResult.rawFilters,
                  explanation: aiResult.explanation,
                  channel: aiResult.channel,
                  message: aiResult.message
                })}
                className="flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-300 font-bold"
              >
                <span>Draft Campaign from Segment</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Manual Segmentation Filters & Customer Listing Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Visual Filters Bar */}
        <div className="glass-panel rounded-xl p-5 space-y-5">
          <div className="flex justify-between items-center border-b border-gray-800 pb-3">
            <h3 className="font-bold text-white flex items-center gap-1.5 text-sm">
              <Filter size={16} className="text-gray-400" />
              Segmentation Filters
            </h3>
            <button onClick={resetFilters} className="text-xs text-gray-400 hover:text-white transition">
              Reset All
            </button>
          </div>

          <div className="space-y-4 text-xs">
            {/* Min spend */}
            <div>
              <label className="block text-gray-400 font-medium mb-1.5">Min Spent ($)</label>
              <input 
                type="number" 
                value={minSpend} 
                onChange={(e) => setMinSpend(e.target.value)} 
                placeholder="e.g. 100" 
                className="w-full px-3 py-2 rounded-lg glass-input text-white text-xs"
              />
            </div>

            {/* Max spend */}
            <div>
              <label className="block text-gray-400 font-medium mb-1.5">Max Spent ($)</label>
              <input 
                type="number" 
                value={maxSpend} 
                onChange={(e) => setMaxSpend(e.target.value)} 
                placeholder="e.g. 500" 
                className="w-full px-3 py-2 rounded-lg glass-input text-white text-xs"
              />
            </div>

            {/* Min orders */}
            <div>
              <label className="block text-gray-400 font-medium mb-1.5">Min Orders</label>
              <input 
                type="number" 
                value={minOrders} 
                onChange={(e) => setMinOrders(e.target.value)} 
                placeholder="e.g. 3" 
                className="w-full px-3 py-2 rounded-lg glass-input text-white text-xs"
              />
            </div>

            {/* Location / City */}
            <div>
              <label className="block text-gray-400 font-medium mb-1.5">City</label>
              <input 
                type="text" 
                value={city} 
                onChange={(e) => setCity(e.target.value)} 
                placeholder="e.g. Mumbai" 
                className="w-full px-3 py-2 rounded-lg glass-input text-white text-xs"
              />
            </div>

            {/* Inactive Days */}
            <div>
              <label className="block text-gray-400 font-medium mb-1.5">Inactive Days (No purchase in)</label>
              <input 
                type="number" 
                value={inactiveDays} 
                onChange={(e) => setInactiveDays(e.target.value)} 
                placeholder="e.g. 30 days" 
                className="w-full px-3 py-2 rounded-lg glass-input text-white text-xs"
              />
            </div>

            {/* New Customer days */}
            <div>
              <label className="block text-gray-400 font-medium mb-1.5">New Shopper (Registered within)</label>
              <input 
                type="number" 
                value={newCustomerDays} 
                onChange={(e) => setNewCustomerDays(e.target.value)} 
                placeholder="e.g. 15 days" 
                className="w-full px-3 py-2 rounded-lg glass-input text-white text-xs"
              />
            </div>
          </div>
        </div>

        {/* Shoppers Table List */}
        <div className="lg:col-span-3 glass-panel rounded-xl overflow-hidden flex flex-col">
          {/* Table Search Header */}
          <div className="p-4 border-b border-gray-800 flex flex-col sm:flex-row gap-3 justify-between items-center bg-gray-900/40">
            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute left-3 top-2.5 text-gray-500" size={16} />
              <input 
                type="text" 
                placeholder="Search name, email, phone..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-xs rounded-lg glass-input text-white"
              />
            </div>
            <div className="text-xs text-gray-400 shrink-0 font-medium">
              Found <span className="text-white font-bold">{finalCustomersList.length}</span> shopper records matching filters.
            </div>
          </div>

          {/* Table content */}
          <div className="overflow-x-auto">
            {listLoading ? (
              <div className="text-center py-20 text-gray-500 text-sm">
                Refreshing segment matches...
              </div>
            ) : finalCustomersList.length === 0 ? (
              <div className="text-center py-20 text-gray-500 text-sm">
                No shoppers found matching these filter specifications. Try adjusting your parameters.
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-800 text-gray-400 text-xs uppercase tracking-wider font-semibold bg-gray-900/20">
                    <th className="p-4">Customer</th>
                    <th className="p-4">Location</th>
                    <th className="p-4 text-center">Orders</th>
                    <th className="p-4 text-right">Total Spent</th>
                    <th className="p-4 text-right">Last Purchase</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800/60 text-xs">
                  {finalCustomersList.map(c => {
                    const spend = c.total_spend || 0;
                    const tier = spend > 300 ? 'VIP' : (spend > 100 ? 'Loyal' : 'Standard');
                    let badgeColor = 'bg-gray-800 text-gray-400';
                    if (tier === 'VIP') badgeColor = 'bg-amber-500/10 text-amber-400 border border-amber-500/20';
                    else if (tier === 'Loyal') badgeColor = 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20';

                    return (
                      <tr key={c.id} className="hover:bg-gray-800/15">
                        <td className="p-4">
                          <div className="flex flex-col">
                            <span className="font-bold text-white text-sm flex items-center gap-1.5">
                              {c.first_name} {c.last_name}
                              <span className={`px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase ${badgeColor}`}>
                                {tier}
                              </span>
                            </span>
                            <span className="text-[10px] text-gray-500 mt-0.5 flex items-center gap-2">
                              <span className="flex items-center gap-0.5"><Mail size={10} />{c.email}</span>
                              <span className="flex items-center gap-0.5"><Phone size={10} />{c.phone}</span>
                            </span>
                          </div>
                        </td>
                        <td className="p-4 text-gray-300">
                          <span className="flex items-center gap-1"><MapPin size={12} className="text-gray-500" />{c.city || 'N/A'}</span>
                        </td>
                        <td className="p-4 text-center font-semibold text-gray-300">
                          {c.total_orders}
                        </td>
                        <td className="p-4 text-right font-bold text-emerald-400 text-sm">
                          ${spend.toFixed(2)}
                        </td>
                        <td className="p-4 text-right text-gray-400">
                          {c.last_purchase_date ? (
                            <span className="flex items-center justify-end gap-1"><Calendar size={10} />{c.last_purchase_date}</span>
                          ) : (
                            <span className="text-gray-600">Never purchased</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Ingest Customer Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-[#0e1424] border border-gray-800 rounded-xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-gray-800 flex justify-between items-center bg-gray-900/60">
              <h3 className="font-bold text-white text-lg">Ingest New Shopper</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-white">
                <X size={18} />
              </button>
            </div>
            
            <form onSubmit={handleImportShopper} className="p-5 space-y-4">
              {importError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-lg text-xs flex items-center gap-2">
                  <AlertCircle size={16} />
                  <span>{importError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-gray-400 font-semibold mb-1">First Name *</label>
                  <input 
                    type="text" 
                    required
                    value={newCustomer.first_name}
                    onChange={(e) => setNewCustomer({...newCustomer, first_name: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg glass-input text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 font-semibold mb-1">Last Name *</label>
                  <input 
                    type="text" 
                    required
                    value={newCustomer.last_name}
                    onChange={(e) => setNewCustomer({...newCustomer, last_name: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg glass-input text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-gray-400 font-semibold mb-1">Email Address *</label>
                <input 
                  type="email" 
                  required
                  value={newCustomer.email}
                  onChange={(e) => setNewCustomer({...newCustomer, email: e.target.value})}
                  className="w-full px-3 py-2 rounded-lg glass-input text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-gray-400 font-semibold mb-1">Phone Number (with Country Code) *</label>
                <input 
                  type="text" 
                  required
                  placeholder="+11234567890"
                  value={newCustomer.phone}
                  onChange={(e) => setNewCustomer({...newCustomer, phone: e.target.value})}
                  className="w-full px-3 py-2 rounded-lg glass-input text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-gray-400 font-semibold mb-1">City</label>
                <input 
                  type="text" 
                  value={newCustomer.city}
                  onChange={(e) => setNewCustomer({...newCustomer, city: e.target.value})}
                  className="w-full px-3 py-2 rounded-lg glass-input text-xs text-white"
                />
              </div>

              <div className="border-t border-gray-800 pt-3">
                <label className="block text-xs text-indigo-400 font-semibold mb-1">Seed Initial Purchase (Optional Order Amount)</label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs text-gray-500 font-bold">$</span>
                  <input 
                    type="number" 
                    step="0.01"
                    placeholder="0.00"
                    value={newCustomer.amount}
                    onChange={(e) => setNewCustomer({...newCustomer, amount: e.target.value})}
                    className="w-full pl-7 pr-3 py-2 rounded-lg glass-input text-xs text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button 
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-gray-800 hover:bg-gray-800 text-gray-400 hover:text-white rounded-lg text-xs font-semibold"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  disabled={importLoading}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 text-white rounded-lg text-xs font-semibold shadow"
                >
                  {importLoading ? 'Ingesting...' : 'Add Shopper'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
