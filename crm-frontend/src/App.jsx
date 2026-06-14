import React, { useState, useEffect } from 'react';
import { 
  Bot, LayoutDashboard, Users, Megaphone, 
  HelpCircle, Sparkles, RefreshCw
} from 'lucide-react';
import Dashboard from './components/Dashboard';
import Customers from './components/Customers';
import Copilot from './components/Copilot';
import Campaigns from './components/Campaigns';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [customers, setCustomers] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState(null);
  
  const [wsEvent, setWsEvent] = useState(null);
  const [loading, setLoading] = useState(false);

  // Sync data from Express API
  const refreshData = async () => {
    setLoading(true);
    const apiBase = import.meta.env.VITE_API_URL || '';
    try {
      const [custRes, campRes] = await Promise.all([
        fetch(`${apiBase}/api/customers`),
        fetch(`${apiBase}/api/campaigns`)
      ]);
      
      if (!custRes.ok || !campRes.ok) {
        throw new Error(`API error: ${custRes.status} / ${campRes.status}`);
      }
      
      const custData = await custRes.json();
      const campData = await campRes.json();
      
      setCustomers(Array.isArray(custData) ? custData : []);
      setCampaigns(Array.isArray(campData) ? campData : []);
    } catch (error) {
      console.error('Error synchronizing CRM data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshData();
    const apiBase = import.meta.env.VITE_API_URL || '';
    
    // Set up WebSocket connection for real-time updates
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsPort = '5000'; // backend port
    const wsUrl = import.meta.env.VITE_WS_URL || (
      window.location.port === '5173'
        ? `ws://${window.location.hostname}:${wsPort}`
        : `${wsProtocol}//${window.location.host}`
    );

    console.log('[WebSocket] Connecting to:', wsUrl);
    const ws = new WebSocket(wsUrl);

    ws.onmessage = async (event) => {
      try {
        const msg = JSON.parse(event.data);
        console.log('[WebSocket] Received event:', msg.event, msg.data);
        
        setWsEvent(msg);

        if (msg.event === 'campaign_created' || msg.event === 'campaign_updated' || msg.event === 'log_updated') {
          // Silently refresh campaigns
          const campRes = await fetch(`${apiBase}/api/campaigns`);
          if (campRes.ok) {
            const campData = await campRes.json();
            if (Array.isArray(campData)) setCampaigns(campData);
          }
        }

        if (msg.event === 'customer_added') {
          // Silently refresh customers
          const custRes = await fetch(`${apiBase}/api/customers`);
          if (custRes.ok) {
            const custData = await custRes.json();
            if (Array.isArray(custData)) setCustomers(custData);
          }
        }
      } catch (err) {
        console.error('[WebSocket] Error handling message:', err);
      }
    };

    ws.onerror = (error) => {
      console.error('[WebSocket] Error:', error);
    };

    ws.onclose = () => {
      console.log('[WebSocket] Connection closed');
    };

    return () => {
      ws.close();
    };
  }, []);

  const handleNavigate = (tab) => {
    setActiveTab(tab);
    setSelectedCampaignId(null);
    refreshData();
  };

  const handleCampaignSelect = (id) => {
    setActiveTab('campaigns');
    setSelectedCampaignId(id);
  };

  const handleCreateCampaignFromSegment = (segmentData) => {
    // Navigate to copilot chat directly
    setActiveTab('copilot');
    // We can interact with Copilot to seed its state by simulating a message
    // To make it simple, we can pass props or trigger global dispatch.
    // For now, let's navigate to Copilot and we will trigger the UI card!
    // Since Copilot has its own state, we can use a small trick: 
    // We can store a draft campaign in sessionStorage/localStorage and have Copilot read it on mount!
    // This is an incredibly smart, robust React pattern.
    sessionStorage.setItem('copilot_draft_segment', JSON.stringify(segmentData));
  };

  return (
    <div className="flex min-h-screen">
      {/* Sidebar Navigation */}
      <aside className="w-64 bg-[#0d1425] border-r border-gray-800 flex flex-col justify-between shrink-0 hidden md:flex">
        <div className="flex-1 flex flex-col pt-5 pb-4 overflow-y-auto">
          {/* Logo */}
          <div className="flex items-center px-6 mb-8 space-x-2.5">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-tr from-indigo-500 to-violet-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25">
              <Sparkles size={18} />
            </div>
            <div>
              <span className="font-extrabold text-white tracking-wide text-lg">XENO</span>
              <span className="text-[9px] block text-gray-500 font-bold tracking-widest uppercase">Marketing CRM</span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="flex-1 px-4 space-y-1">
            <button
              onClick={() => handleNavigate('dashboard')}
              className={`w-full flex items-center px-4 py-2.5 text-xs font-semibold rounded-lg transition duration-200 gap-3 ${
                activeTab === 'dashboard'
                  ? 'bg-indigo-600/10 text-indigo-400 border-l-2 border-indigo-500'
                  : 'text-gray-400 hover:bg-gray-800/40 hover:text-white'
              }`}
            >
              <LayoutDashboard size={16} />
              <span>Dashboard</span>
            </button>

            <button
              onClick={() => handleNavigate('customers')}
              className={`w-full flex items-center px-4 py-2.5 text-xs font-semibold rounded-lg transition duration-200 gap-3 ${
                activeTab === 'customers'
                  ? 'bg-indigo-600/10 text-indigo-400 border-l-2 border-indigo-500'
                  : 'text-gray-400 hover:bg-gray-800/40 hover:text-white'
              }`}
            >
              <Users size={16} />
              <span>Shopper Directory</span>
            </button>

            <button
              onClick={() => handleNavigate('copilot')}
              className={`w-full flex items-center px-4 py-2.5 text-xs font-semibold rounded-lg transition duration-200 gap-3 ${
                activeTab === 'copilot'
                  ? 'bg-indigo-600/10 text-indigo-400 border-l-2 border-indigo-500'
                  : 'text-gray-400 hover:bg-gray-800/40 hover:text-white'
              }`}
            >
              <Bot size={16} />
              <span>Campaign Copilot</span>
            </button>

            <button
              onClick={() => handleNavigate('campaigns')}
              className={`w-full flex items-center px-4 py-2.5 text-xs font-semibold rounded-lg transition duration-200 gap-3 ${
                activeTab === 'campaigns'
                  ? 'bg-indigo-600/10 text-indigo-400 border-l-2 border-indigo-500'
                  : 'text-gray-400 hover:bg-gray-800/40 hover:text-white'
              }`}
            >
              <Megaphone size={16} />
              <span>Campaign Analytics</span>
            </button>
          </nav>
        </div>

        {/* Sync Status / Footer */}
        <div className="p-4 border-t border-gray-800/60 bg-gray-900/10">
          <div className="flex items-center justify-between text-[10px] text-gray-500 font-medium">
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              Live Gateway Connected
            </span>
            <button 
              onClick={refreshData}
              disabled={loading}
              className="text-indigo-400 hover:text-indigo-300 flex items-center gap-0.5"
            >
              <RefreshCw size={10} className={loading ? 'animate-spin' : ''} />
              Sync
            </button>
          </div>
        </div>
      </aside>

      {/* Main Panel Content Area */}
      <div className="flex-1 flex flex-col overflow-y-auto min-h-screen">
        {/* Mobile Navbar header */}
        <header className="md:hidden border-b border-gray-800 bg-[#0d1425] py-3.5 px-4 flex justify-between items-center shadow-md">
          <div className="flex items-center space-x-2">
            <div className="h-7 w-7 rounded-lg bg-gradient-to-tr from-indigo-500 to-violet-600 flex items-center justify-center text-white text-xs">
              ⚡
            </div>
            <span className="font-extrabold text-white text-md tracking-wider">XENO</span>
          </div>

          <div className="flex gap-2">
            <button 
              onClick={() => handleNavigate('dashboard')} 
              className={`p-2 rounded ${activeTab === 'dashboard' ? 'text-indigo-400 bg-indigo-500/10' : 'text-gray-400'}`}
            >
              <LayoutDashboard size={16} />
            </button>
            <button 
              onClick={() => handleNavigate('customers')} 
              className={`p-2 rounded ${activeTab === 'customers' ? 'text-indigo-400 bg-indigo-500/10' : 'text-gray-400'}`}
            >
              <Users size={16} />
            </button>
            <button 
              onClick={() => handleNavigate('copilot')} 
              className={`p-2 rounded ${activeTab === 'copilot' ? 'text-indigo-400 bg-indigo-500/10' : 'text-gray-400'}`}
            >
              <Bot size={16} />
            </button>
            <button 
              onClick={() => handleNavigate('campaigns')} 
              className={`p-2 rounded ${activeTab === 'campaigns' ? 'text-indigo-400 bg-indigo-500/10' : 'text-gray-400'}`}
            >
              <Megaphone size={16} />
            </button>
          </div>
        </header>

        {/* Dynamic View Injection */}
        <main className="flex-1 p-6 md:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <Dashboard 
              customers={customers} 
              campaigns={campaigns} 
              onNavigate={handleNavigate}
            />
          )}

          {activeTab === 'customers' && (
            <Customers 
              customers={customers} 
              onRefresh={refreshData}
              onCreateCampaignFromSegment={handleCreateCampaignFromSegment}
            />
          )}

          {activeTab === 'copilot' && (
            <Copilot 
              onCampaignLaunched={refreshData}
            />
          )}

          {activeTab === 'campaigns' && (
            <Campaigns 
              campaigns={campaigns} 
              selectedCampaignId={selectedCampaignId}
              onBack={() => setSelectedCampaignId(null)}
              onSelectCampaign={handleCampaignSelect}
              wsEvent={wsEvent}
            />
          )}
        </main>
      </div>
    </div>
  );

}
