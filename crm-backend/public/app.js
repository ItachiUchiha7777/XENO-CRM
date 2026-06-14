// Global State
let state = {
  activeTab: 'dashboard',
  customers: [],
  campaigns: [],
  selectedCampaignId: null,
  copilotMessages: [
    {
      id: 'welcome',
      sender: 'bot',
      text: "Hello! I am your AI Campaign Copilot. ⚡\n\nTell me what you'd like to accomplish, and I will automatically structure your segment audience, recommend the best messaging channel, and draft the template body for you.\n\nHere are some ideas to try:\n• *'Re-engage inactive customers who haven't ordered in the last 60 days via WhatsApp.'*\n• *'Send an email discount to high-value shoppers who spent more than $200.'*\n• *'Announce a new winter catalog to our customers in Chicago.'*"
    }
  ],
  filters: {
    minSpend: '',
    maxSpend: '',
    minOrders: '',
    city: '',
    inactiveDays: '',
    newCustomerDays: ''
  },
  aiPrompt: '',
  aiResult: null,
  detailPollingInterval: null
};

// Start Up
document.addEventListener('DOMContentLoaded', () => {
  syncData();
  
  // Set up WebSocket connection for real-time updates
  const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsPort = '5000'; // backend port
  const wsUrl = window.location.port === '5173'
    ? `ws://${window.location.hostname}:${wsPort}`
    : `${wsProtocol}//${window.location.host}`;

  console.log('[WebSocket] Connecting to:', wsUrl);
  const ws = new WebSocket(wsUrl);

  ws.onmessage = async (event) => {
    try {
      const msg = JSON.parse(event.data);
      console.log('[WebSocket] Received event:', msg.event, msg.data);

      if (msg.event === 'campaign_created' || msg.event === 'campaign_updated' || msg.event === 'log_updated') {
        // Silently reload campaigns list
        const res = await fetch('/api/campaigns');
        state.campaigns = await res.json();
        
        // If on dashboard or campaigns list, render silently
        if (state.activeTab === 'dashboard' || (state.activeTab === 'campaigns' && !state.selectedCampaignId)) {
          renderView(true);
        }
        
        // If viewing this campaign's detail, refresh immediately
        if (state.selectedCampaignId && state.activeCampaignDetailRefresh) {
          const isMatch = (msg.event === 'campaign_updated' && (msg.data.id === state.selectedCampaignId || msg.data._id === state.selectedCampaignId)) ||
                          (msg.event === 'log_updated' && msg.data.campaign_id === state.selectedCampaignId);
          if (isMatch) {
            state.activeCampaignDetailRefresh(true);
          }
        }
      }

      if (msg.event === 'customer_added') {
        // Silently reload customers list
        const res = await fetch('/api/customers');
        state.customers = await res.json();
        
        // If on dashboard or customers list, render silently
        if (state.activeTab === 'dashboard' || state.activeTab === 'customers') {
          renderView(true);
        }
      }
    } catch (err) {
      console.error('[WebSocket] Error processing message:', err);
    }
  };

  ws.onerror = (error) => {
    console.error('[WebSocket] Error:', error);
  };

  ws.onclose = () => {
    console.log('[WebSocket] Connection closed');
  };
});

// Navigate tabs
function navigate(tabName) {
  state.activeTab = tabName;
  state.selectedCampaignId = null;
  state.activeCampaignDetailRefresh = null;
  
  // Clear any active detail view intervals
  if (state.detailPollingInterval) {
    clearInterval(state.detailPollingInterval);
    state.detailPollingInterval = null;
  }

  // Update navigation visual classes
  const tabs = ['dashboard', 'customers', 'copilot', 'campaigns'];
  tabs.forEach(t => {
    const btn = document.getElementById(`nav-${t}`);
    const mBtn = document.getElementById(`m-nav-${t}`);
    
    if (t === tabName) {
      if (btn) btn.className = "w-full flex items-center px-4 py-2.5 text-xs font-semibold rounded-lg transition duration-200 gap-3 bg-indigo-600/10 text-indigo-400 border-l-2 border-indigo-500";
      if (mBtn) mBtn.className = "p-2 rounded text-indigo-400 bg-indigo-500/10";
    } else {
      if (btn) btn.className = "w-full flex items-center px-4 py-2.5 text-xs font-semibold rounded-lg transition duration-200 gap-3 text-gray-400 hover:bg-gray-800/40 hover:text-white";
      if (mBtn) mBtn.className = "p-2 rounded text-gray-400";
    }
  });

  renderView();
}

// Global data synchronization
async function syncData() {
  const mainView = document.getElementById('main-view');
  mainView.innerHTML = `
    <div class="flex items-center justify-center min-h-[400px]">
      <div class="text-center space-y-3">
        <div class="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
        <p class="text-gray-400 text-sm">Refreshing customer database...</p>
      </div>
    </div>
  `;

  try {
    const [custRes, campRes] = await Promise.all([
      fetch('/api/customers'),
      fetch('/api/campaigns')
    ]);
    
    if (!custRes.ok || !campRes.ok) {
      const custErr = !custRes.ok ? await custRes.json().catch(() => ({})) : {};
      const campErr = !campRes.ok ? await campRes.json().catch(() => ({})) : {};
      throw new Error(custErr.error || campErr.error || 'API server returned an error');
    }
    
    state.customers = await custRes.json();
    state.campaigns = await campRes.json();
    
    renderView();
  } catch (err) {
    console.error('Sync failed:', err);
    mainView.innerHTML = `
      <div class="p-6 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-lg text-center max-w-md mx-auto mt-20">
        <p class="font-bold">Sync Error</p>
        <p class="text-xs mt-1">${err.message || 'Unable to connect to CRM backend API. Please make sure server.js is running.'}</p>
      </div>
    `;
  }
}

// Background sync
async function quietPollCampaigns() {
  try {
    const res = await fetch('/api/campaigns');
    state.campaigns = await res.json();
    // If we are currently looking at the dashboard or campaigns list, trigger re-render silently
    if (state.activeTab === 'dashboard' || (state.activeTab === 'campaigns' && !state.selectedCampaignId)) {
      renderView(true); // silent re-render without loader
    }
  } catch (err) {
    console.error('Quiet poll error:', err);
  }
}

// Toggle Add Shopper Modal
function toggleIngestModal(open) {
  const modal = document.getElementById('ingest-modal');
  const errorDiv = document.getElementById('ingest-error');
  if (errorDiv) errorDiv.classList.add('hidden');
  
  if (open) {
    modal.classList.remove('hidden');
    document.getElementById('ingest-form').reset();
  } else {
    modal.classList.add('hidden');
  }
}

// Submit custom shopper ingestion
async function submitIngest(e) {
  e.preventDefault();
  const submitBtn = document.getElementById('ingest-submit-btn');
  const errorDiv = document.getElementById('ingest-error');
  const errorText = document.getElementById('ingest-error-text');
  
  submitBtn.disabled = true;
  submitBtn.innerText = 'Ingesting...';
  
  const payload = {
    first_name: document.getElementById('ing-first-name').value,
    last_name: document.getElementById('ing-last-name').value,
    email: document.getElementById('ing-email').value,
    phone: document.getElementById('ing-phone').value,
    city: document.getElementById('ing-city').value,
    orders: []
  };
  
  const orderAmount = parseFloat(document.getElementById('ing-amount').value);
  if (!isNaN(orderAmount) && orderAmount > 0) {
    payload.orders.push({
      amount: orderAmount,
      purchase_date: new Date().toISOString().split('T')[0],
      status: 'completed'
    });
  }

  try {
    const res = await fetch('/api/customers/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to ingest customer');
    }
    
    // Success
    toggleIngestModal(false);
    syncData(); // Full refresh
  } catch (err) {
    errorDiv.classList.remove('hidden');
    errorText.innerText = err.message;
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerText = 'Add Shopper';
  }
}

// Main View Router
function renderView(isSilent = false) {
  const mainView = document.getElementById('main-view');
  
  if (state.activeTab === 'dashboard') {
    renderDashboardView(mainView, isSilent);
  } else if (state.activeTab === 'customers') {
    renderCustomersView(mainView);
  } else if (state.activeTab === 'copilot') {
    renderCopilotView(mainView);
  } else if (state.activeTab === 'campaigns') {
    if (state.selectedCampaignId) {
      renderCampaignDetailView(mainView, state.selectedCampaignId);
    } else {
      renderCampaignListView(mainView);
    }
  }

  // Auto-initialize Lucide Icons on newly injected templates
  lucide.createIcons();
}

// ==========================================
// 1. DASHBOARD VIEW
// ==========================================
function renderDashboardView(container, isSilent) {
  const totalCustomers = state.customers.length;
  const totalCampaigns = state.campaigns.length;
  
  let totalSent = 0;
  let totalDelivered = 0;
  let totalOpened = 0;
  let totalClicked = 0;

  state.campaigns.forEach(c => {
    totalSent += c.total_sent || 0;
    totalDelivered += c.total_delivered || 0;
    totalOpened += c.total_opened || 0;
    totalClicked += c.total_clicked || 0;
  });

  const deliveryRate = totalSent ? ((totalDelivered / totalSent) * 100).toFixed(1) : '0.0';
  const openRate = totalDelivered ? ((totalOpened / totalDelivered) * 100).toFixed(1) : '0.0';
  const clickRate = totalOpened ? ((totalClicked / totalOpened) * 100).toFixed(1) : '0.0';

  const totalValue = state.customers.reduce((sum, c) => sum + (c.total_spend || 0), 0);
  const avgOrderValue = totalCustomers ? (totalValue / state.customers.reduce((sum, c) => sum + (c.total_orders || 0), 1)).toFixed(2) : '0.00';

  if (isSilent && document.getElementById('total-shoppers-count')) {
    // Just update values directly in DOM to avoid flashing
    document.getElementById('total-shoppers-count').innerText = totalCustomers;
    document.getElementById('total-campaigns-count').innerText = totalCampaigns;
    document.getElementById('total-sent-subcount').innerText = totalSent;
    document.getElementById('total-value-count').innerText = `$${totalValue.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
    document.getElementById('avg-order-subcount').innerText = avgOrderValue;
    return;
  }

  container.innerHTML = `
    <div class="space-y-6">
      <!-- Welcome Header -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 class="text-3xl font-extrabold tracking-tight text-white">Dashboard</h1>
          <p class="text-gray-400 mt-1">Overview of marketing performance and customer conversion lifecycles.</p>
        </div>
        <div class="flex gap-3 text-xs md:text-sm">
          <button onclick="navigate('copilot')" class="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-semibold rounded-lg shadow-lg transition duration-200">
            <i data-lucide="bot" class="w-4 h-4"></i>
            <span>AI Copilot</span>
          </button>
          <button onclick="navigate('customers')" class="flex items-center gap-2 px-4 py-2.5 bg-gray-800 hover:bg-gray-700 border border-gray-700 text-white font-semibold rounded-lg transition duration-200">
            <i data-lucide="users" class="w-4 h-4"></i>
            <span>Shoppers</span>
          </button>
        </div>
      </div>

      // KPI CARDS
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <div class="glass-panel-glow rounded-xl p-5 relative overflow-hidden">
          <div class="flex justify-between items-start">
            <div>
              <p class="text-sm font-medium text-gray-400">Total Shoppers</p>
              <h3 class="text-2xl font-bold text-white mt-1" id="total-shoppers-count">${totalCustomers}</h3>
            </div>
            <div class="p-2.5 bg-indigo-500/10 text-indigo-400 rounded-lg border border-indigo-500/20">
              <i data-lucide="users" class="w-5 h-5"></i>
            </div>
          </div>
          <p class="text-xs text-gray-500 mt-4">Total active shoppers in SQLite</p>
        </div>

        <div class="glass-panel rounded-xl p-5 relative overflow-hidden">
          <div class="flex justify-between items-start">
            <div>
              <p class="text-sm font-medium text-gray-400">Campaigns Sent</p>
              <h3 class="text-2xl font-bold text-white mt-1" id="total-campaigns-count">${totalCampaigns}</h3>
            </div>
            <div class="p-2.5 bg-purple-500/10 text-purple-400 rounded-lg border border-purple-500/20">
              <i data-lucide="megaphone" class="w-5 h-5"></i>
            </div>
          </div>
          <p class="text-xs text-gray-500 mt-4">Total dispatches: <b id="total-sent-subcount">${totalSent}</b> messages</p>
        </div>

        <div class="glass-panel rounded-xl p-5 relative overflow-hidden">
          <div class="flex justify-between items-start">
            <div>
              <p class="text-sm font-medium text-gray-400">CRM Sales Value</p>
              <h3 class="text-2xl font-bold text-emerald-400 mt-1" id="total-value-count">$${totalValue.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</h3>
            </div>
            <div class="p-2.5 bg-emerald-500/10 text-emerald-400 rounded-lg border border-emerald-500/20">
              <i data-lucide="dollar-sign" class="w-5 h-5"></i>
            </div>
          </div>
          <p class="text-xs text-gray-500 mt-4">Avg Order Value: $&nbsp;<span id="avg-order-subcount">${avgOrderValue}</span></p>
        </div>

        <div class="glass-panel rounded-xl p-5 relative overflow-hidden">
          <div class="flex justify-between items-start">
            <div>
              <p class="text-sm font-medium text-gray-400">Engagement Rates</p>
              <div class="flex gap-2 items-baseline mt-1">
                <span class="text-lg font-bold text-white">${openRate}% <span class="text-[10px] text-gray-400 font-normal">Open</span></span>
                <span class="text-lg font-bold text-indigo-400">${clickRate}% <span className="text-[10px]" style="font-size:10px">CTR</span></span>
              </div>
            </div>
            <div class="p-2.5 bg-sky-500/10 text-sky-400 rounded-lg border border-sky-500/20">
              <i data-lucide="trending-up" class="w-5 h-5"></i>
            </div>
          </div>
          <p class="text-xs text-gray-500 mt-4">Delivery Success Rate: <b>${deliveryRate}%</b></p>
        </div>
      </div>

      {/* Main Charts Row */}
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        // Chart.js Container 
        <div class="lg:col-span-2 glass-panel rounded-xl p-6 flex flex-col justify-between">
          <div class="flex items-center justify-between mb-4">
            <div>
              <h3 class="text-lg font-bold text-white">Campaign Conversion Stats</h3>
              <p class="text-xs text-gray-400 mt-0.5">Metrics progression for the past campaigns.</p>
            </div>
            <span class="text-xs bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2.5 py-1 rounded-full font-medium">Real-time callbacks</span>
          </div>
          
          <div class="h-64 w-full relative">
            <canvas id="engagement-chart" class="w-full h-full"></canvas>
          </div>
        </div>

        {/* Custom Funnel Dashboard */}
        <div class="glass-panel rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h3 class="text-lg font-bold text-white mb-1">Global Pipeline Funnel</h3>
            <p class="text-xs text-gray-400 mb-6">Aggregate shopper conversion rates from sent to clicked.</p>
          </div>

          <div class="space-y-4 text-xs font-semibold">
            {/* Sent */}
            <div>
              <div class="flex justify-between text-gray-300 mb-1 px-1">
                <span>1. Dispatched</span>
                <span>${totalSent} messages</span>
              </div>
              <div class="w-full h-2.5 bg-gray-900 rounded-full overflow-hidden">
                <div class="h-full bg-slate-500 rounded-full" style="width: 100%"></div>
              </div>
            </div>

            {/* Delivered */}
            <div>
              <div class="flex justify-between text-gray-300 mb-1 px-1">
                <span>2. Delivered</span>
                <span>${totalDelivered} (${deliveryRate}%)</span>
              </div>
              <div class="w-full h-2.5 bg-gray-900 rounded-full overflow-hidden">
                <div class="h-full bg-indigo-500 rounded-full" style="width: ${deliveryRate}%"></div>
              </div>
            </div>

            {/* Opened */}
            <div>
              <div class="flex justify-between text-gray-300 mb-1 px-1">
                <span>3. Opened</span>
                <span>${totalOpened} (${totalSent ? ((totalOpened / totalSent) * 100).toFixed(1) : 0}%)</span>
              </div>
              <div class="w-full h-2.5 bg-gray-900 rounded-full overflow-hidden">
                <div class="h-full bg-purple-500 rounded-full" style="width: ${totalSent ? (totalOpened / totalSent) * 100 : 0}%"></div>
              </div>
            </div>

            {/* Clicked */}
            <div>
              <div class="flex justify-between text-gray-300 mb-1 px-1">
                <span>4. Clicked</span>
                <span>${totalClicked} (${totalSent ? ((totalClicked / totalSent) * 100).toFixed(1) : 0}%)</span>
              </div>
              <div class="w-full h-2.5 bg-gray-900 rounded-full overflow-hidden">
                <div class="h-full bg-teal-400 rounded-full" style="width: ${totalSent ? (totalClicked / totalSent) * 100 : 0}%"></div>
              </div>
            </div>
          </div>

          <div class="mt-6 border-t border-gray-800 pt-3 text-[10px] text-gray-500 text-center">
            Calculated automatically via async callback webhooks.
          </div>
        </div>
      </div>

      {/* Recent Activity / Campaigns */}
      <div class="glass-panel rounded-xl p-6">
        <div class="flex justify-between items-center mb-4">
          <h3 class="text-lg font-bold text-white">Recent Campaigns</h3>
          <button onclick="navigate('campaigns')" class="text-xs text-indigo-400 hover:text-indigo-300 font-semibold flex items-center gap-0.5">
            <span>View All</span>
            <i data-lucide="arrow-right" class="w-3.5 h-3.5"></i>
          </button>
        </div>

        <div class="overflow-x-auto">
          ${renderRecentCampaignsTable()}
        </div>
      </div>
    </div>
  `;

  // Draw Chart.js Line Graph
  initDashboardChart();
}

function renderRecentCampaignsTable() {
  if (state.campaigns.length === 0) {
    return `<div class="text-center py-10 text-gray-500 text-sm">No campaigns built yet. Ask the AI Copilot to launch a campaign!</div>`;
  }

  let rows = '';
  state.campaigns.slice(0, 5).forEach(c => {
    const cDeliv = c.total_sent ? ((c.total_delivered / c.total_sent) * 100).toFixed(0) : '0';
    const cOpen = c.total_delivered ? ((c.total_opened / c.total_delivered) * 100).toFixed(0) : '0';
    const cClick = c.total_opened ? ((c.total_clicked / c.total_opened) * 100).toFixed(0) : '0';

    rows += `
      <tr onclick="selectCampaign(${c.id})" class="hover:bg-gray-800/20 cursor-pointer border-b border-gray-800/40 text-xs md:text-sm transition duration-150">
        <td class="py-3.5 font-semibold text-white">${c.name}</td>
        <td class="py-3.5 text-gray-400 max-w-[150px] truncate">${c.segment_query_desc}</td>
        <td class="py-3.5 text-gray-300 capitalize">${c.channel}</td>
        <td class="py-3.5">
          <span class="px-2 py-0.5 rounded-full text-[9px] font-semibold ${
            c.status === 'completed' 
              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
              : 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 animate-pulse'
          }">${c.status}</span>
        </td>
        <td class="py-3.5 text-right font-medium text-gray-300">
          ${c.total_sent > 0 
            ? `<span class="text-[10px] text-gray-400">Sent: ${c.total_sent} &rarr; Delivered: <b class="text-indigo-400">${cDeliv}%</b> &rarr; Open: <b class="text-purple-400">${cOpen}%</b></span>` 
            : '<span class="text-gray-500">Pending</span>'}
        </td>
        <td class="py-3.5 text-right font-bold text-teal-400">${c.total_opened > 0 ? `${cClick}%` : '0%'}</td>
      </tr>
    `;
  });

  return `
    <table class="w-full text-left border-collapse">
      <thead>
        <tr class="border-b border-gray-800 text-gray-500 text-[10px] uppercase font-bold tracking-wider">
          <th class="pb-3">Campaign Name</th>
          <th class="pb-3">Audience Description</th>
          <th class="pb-3">Channel</th>
          <th class="pb-3">Status</th>
          <th class="pb-3 text-right">Performance Path</th>
          <th class="pb-3 text-right">CTR</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-gray-800/40">
        ${rows}
      </tbody>
    </table>
  `;
}

function initDashboardChart() {
  const canvas = document.getElementById('engagement-chart');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  
  // Get past 7 campaigns
  const chartCampaigns = [...state.campaigns].reverse().slice(-7);
  const labels = chartCampaigns.map(c => c.name.length > 12 ? c.name.substring(0, 12) + '...' : c.name);
  const deliveredData = chartCampaigns.map(c => c.total_delivered || 0);
  const openedData = chartCampaigns.map(c => c.total_opened || 0);
  const clickedData = chartCampaigns.map(c => c.total_clicked || 0);

  if (labels.length === 0) return;

  new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [
        {
          label: 'Delivered',
          data: deliveredData,
          borderColor: '#818cf8',
          backgroundColor: 'rgba(129, 140, 248, 0.1)',
          fill: true,
          tension: 0.3
        },
        {
          label: 'Opened',
          data: openedData,
          borderColor: '#c084fc',
          backgroundColor: 'rgba(192, 132, 252, 0.1)',
          fill: true,
          tension: 0.3
        },
        {
          label: 'Clicked',
          data: clickedData,
          borderColor: '#2dd4bf',
          backgroundColor: 'rgba(45, 212, 191, 0.1)',
          fill: true,
          tension: 0.3
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          labels: { color: '#9ca3af', font: { size: 10 } }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#6b7280', font: { size: 9 } } },
        y: { grid: { color: '#1f2937' }, ticks: { color: '#6b7280', font: { size: 9 } } }
      }
    }
  });
}

// ==========================================
// 2. SHOPPER DIRECTORY VIEW
// ==========================================
function renderCustomersView(container) {
  container.innerHTML = `
    <div class="space-y-6">
      <div class="flex justify-between items-center">
        <div>
          <h1 class="text-3xl font-extrabold tracking-tight text-white">Shopper Directory</h1>
          <p class="text-gray-400 mt-1">Filter audiences by shopping metrics or describe segments to the AI Assistant.</p>
        </div>
        <button onclick="toggleIngestModal(true)" class="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-lg shadow transition duration-200 text-xs md:text-sm">
          <i data-lucide="plus" class="w-4 h-4"></i>
          <span>Ingest Shopper</span>
        </button>
      </div>

      <!-- AI Prompt Bar -->
      <div class="glass-panel rounded-xl p-5 border border-indigo-500/20">
        <h3 class="text-xs font-semibold tracking-wide text-indigo-400 uppercase flex items-center gap-1.5 mb-3">
          <i data-lucide="sparkles" class="w-4 h-4"></i>
          AI Segment Assistant
        </h3>
        <form onsubmit="submitAiSegmentFilter(event)" class="flex flex-col md:flex-row gap-3">
          <input 
            type="text" 
            id="ai-segment-prompt"
            placeholder="E.g., 'Target high-value customers who spent over $150' or 'People in London with at least 1 order'"
            value="${state.aiPrompt}"
            class="flex-grow px-4 py-2.5 rounded-lg glass-input text-white text-xs md:text-sm"
          />
          <button 
            type="submit"
            id="ai-segment-btn"
            class="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs md:text-sm rounded-lg transition duration-150 shrink-0"
          >
            Filter with AI
          </button>
        </form>

        <div id="ai-segment-result" class="mt-4 p-4 bg-indigo-950/20 border border-indigo-500/15 rounded-lg hidden text-xs">
          <!-- Suggested outline goes here -->
        </div>
      </div>

      <!-- Filter Controls & Shopper Table Grid -->
      <div class="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        <!-- Manual Filters -->
        <div class="glass-panel rounded-xl p-5 space-y-4 text-xs font-medium">
          <div class="flex justify-between items-center border-b border-gray-800 pb-2.5">
            <h3 class="font-bold text-white flex items-center gap-1.5">
              <i data-lucide="filter" class="w-4 h-4 text-gray-400"></i>
              Filters
            </h3>
            <button onclick="clearManualFilters()" class="text-gray-400 hover:text-white transition">Reset</button>
          </div>

          <div class="space-y-3">
            <div>
              <label class="block text-gray-400 mb-1">Min Spend ($)</label>
              <input type="number" id="filt-min-spend" onchange="updateFilt('minSpend', this.value)" value="${state.filters.minSpend}" placeholder="e.g. 100" class="w-full px-3 py-1.5 rounded-lg glass-input text-xs">
            </div>
            <div>
              <label class="block text-gray-400 mb-1">Max Spend ($)</label>
              <input type="number" id="filt-max-spend" onchange="updateFilt('maxSpend', this.value)" value="${state.filters.maxSpend}" placeholder="e.g. 500" class="w-full px-3 py-1.5 rounded-lg glass-input text-xs">
            </div>
            <div>
              <label class="block text-gray-400 mb-1">Min Orders count</label>
              <input type="number" id="filt-min-orders" onchange="updateFilt('minOrders', this.value)" value="${state.filters.minOrders}" placeholder="e.g. 2" class="w-full px-3 py-1.5 rounded-lg glass-input text-xs">
            </div>
            <div>
              <label class="block text-gray-400 mb-1">City</label>
              <input type="text" id="filt-city" onchange="updateFilt('city', this.value)" value="${state.filters.city}" placeholder="e.g. Mumbai" class="w-full px-3 py-1.5 rounded-lg glass-input text-xs">
            </div>
            <div>
              <label class="block text-gray-400 mb-1">Inactive days count</label>
              <input type="number" id="filt-inactive" onchange="updateFilt('inactiveDays', this.value)" value="${state.filters.inactiveDays}" placeholder="e.g. 30" class="w-full px-3 py-1.5 rounded-lg glass-input text-xs">
            </div>
            <div>
              <label class="block text-gray-400 mb-1">New Shopper (Registered within)</label>
              <input type="number" id="filt-new-days" onchange="updateFilt('newCustomerDays', this.value)" value="${state.filters.newCustomerDays}" placeholder="e.g. 15" class="w-full px-3 py-1.5 rounded-lg glass-input text-xs">
            </div>
          </div>
        </div>

        <!-- Shopper Table -->
        <div class="lg:col-span-3 glass-panel rounded-xl overflow-hidden flex flex-col">
          <div class="p-4 border-b border-gray-800 flex flex-col sm:flex-row gap-3 justify-between items-center bg-gray-900/40 text-xs">
            <div class="relative w-full sm:max-w-xs">
              <input 
                type="text" 
                id="shopper-search"
                oninput="applyShopperSearch(this.value)"
                placeholder="Search name, email, phone..." 
                class="w-full px-3 py-2 rounded-lg glass-input text-xs"
              />
            </div>
            <div class="text-gray-400 font-medium">
              Found <span id="filt-count" class="text-white font-bold">${state.customers.length}</span> shopper records.
            </div>
          </div>

          <div class="overflow-x-auto min-h-[300px]">
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr class="border-b border-gray-800 text-gray-400 uppercase font-bold tracking-wider bg-gray-900/10">
                  <th class="p-3.5">Customer Details</th>
                  <th class="p-3.5">Location</th>
                  <th class="p-3.5 text-center">Orders</th>
                  <th class="p-3.5 text-right">Total Spent</th>
                  <th class="p-3.5 text-right">Last Active Date</th>
                </tr>
              </thead>
              <tbody id="shopper-rows" class="divide-y divide-gray-800/50">
                <!-- Row nodes get appended dynamically -->
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;

  // Draw customer list rows
  renderShopperRows();
}

function updateFilt(key, val) {
  state.filters[key] = val;
  renderShopperRows();
}

function clearManualFilters() {
  state.filters = { minSpend: '', maxSpend: '', minOrders: '', city: '', inactiveDays: '', newCustomerDays: '' };
  state.aiPrompt = '';
  state.aiResult = null;
  
  // Reset fields in DOM
  document.getElementById('filt-min-spend').value = '';
  document.getElementById('filt-max-spend').value = '';
  document.getElementById('filt-min-orders').value = '';
  document.getElementById('filt-city').value = '';
  document.getElementById('filt-inactive').value = '';
  document.getElementById('filt-new-days').value = '';
  document.getElementById('ai-segment-prompt').value = '';
  
  const resultDiv = document.getElementById('ai-segment-result');
  if (resultDiv) resultDiv.classList.add('hidden');
  
  renderShopperRows();
}

async function renderShopperRows() {
  const tbody = document.getElementById('shopper-rows');
  const countSpan = document.getElementById('filt-count');
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="5" class="text-center py-10 text-gray-500">Querying dynamic segments...</td></tr>`;

  try {
    const params = new URLSearchParams();
    if (state.filters.minSpend) params.append('minTotalSpent', state.filters.minSpend);
    if (state.filters.maxSpend) params.append('maxTotalSpent', state.filters.maxSpend);
    if (state.filters.minOrders) params.append('minOrders', state.filters.minOrders);
    if (state.filters.city) params.append('city', state.filters.city);
    if (state.filters.inactiveDays) params.append('lastPurchaseDaysAgo', state.filters.inactiveDays);
    if (state.filters.newCustomerDays) params.append('newCustomerDays', state.filters.newCustomerDays);

    const res = await fetch(`/api/customers?${params.toString()}`);
    const data = await res.json();
    
    // Apply search filter in memory
    const searchVal = (document.getElementById('shopper-search')?.value || '').toLowerCase();
    const finalData = data.filter(c => {
      const name = `${c.first_name} ${c.last_name}`.toLowerCase();
      const email = (c.email || '').toLowerCase();
      const phone = (c.phone || '').toLowerCase();
      return name.includes(searchVal) || email.includes(searchVal) || phone.includes(searchVal);
    });

    countSpan.innerText = finalData.length;
    
    if (finalData.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center py-10 text-gray-500">No shoppers match these segmentation conditions.</td></tr>`;
      return;
    }

    let rowsHtml = '';
    finalData.forEach(c => {
      const spend = c.total_spend || 0;
      const tier = spend > 300 ? 'VIP' : (spend > 100 ? 'Loyal' : 'Standard');
      let badgeColor = 'bg-gray-800 text-gray-400';
      if (tier === 'VIP') badgeColor = 'bg-amber-500/10 text-amber-400 border border-amber-500/20';
      else if (tier === 'Loyal') badgeColor = 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20';

      rowsHtml += `
        <tr class="hover:bg-gray-800/10 transition">
          <td class="p-3.5">
            <div class="flex flex-col">
              <span class="font-bold text-white text-sm flex items-center gap-1.5">
                ${c.first_name} ${c.last_name}
                <span class="px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider ${badgeColor}">${tier}</span>
              </span>
              <span class="text-[10px] text-gray-500 mt-1 flex items-center gap-3">
                <span><i data-lucide="mail" class="w-3 h-3 inline mr-1 text-gray-600"></i>${c.email}</span>
                <span><i data-lucide="phone" class="w-3 h-3 inline mr-1 text-gray-600"></i>${c.phone}</span>
              </span>
            </div>
          </td>
          <td class="p-3.5 text-gray-300">
            <span class="flex items-center gap-1"><i data-lucide="map-pin" class="w-3.5 h-3.5 text-gray-500"></i>${c.city || 'N/A'}</span>
          </td>
          <td class="p-3.5 text-center font-semibold text-gray-300">${c.total_orders}</td>
          <td class="p-3.5 text-right font-bold text-emerald-400">${spend.toFixed(2)}</td>
          <td class="p-3.5 text-right text-gray-400 font-mono text-[10px]">${c.last_purchase_date || 'N/A'}</td>
        </tr>
      `;
    });

    tbody.innerHTML = rowsHtml;
    lucide.createIcons();
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center py-10 text-rose-400">Failed to query customer database records.</td></tr>`;
  }
}

function applyShopperSearch(search) {
  renderShopperRows();
}

async function submitAiSegmentFilter(e) {
  e.preventDefault();
  const promptVal = document.getElementById('ai-segment-prompt').value;
  if (!promptVal.trim()) return;

  const btn = document.getElementById('ai-segment-btn');
  const resultDiv = document.getElementById('ai-segment-result');
  
  btn.disabled = true;
  btn.innerText = 'Analyzing...';
  resultDiv.classList.add('hidden');

  try {
    const res = await fetch('/api/ai/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: promptVal })
    });
    
    const data = await res.json();
    state.aiPrompt = promptVal;
    
    // Auto-update standard states
    const filters = data.filters || {};
    state.filters.minSpend = filters.minTotalSpent !== null ? filters.minTotalSpent.toString() : '';
    state.filters.maxSpend = filters.maxTotalSpent !== null ? filters.maxTotalSpent.toString() : '';
    state.filters.minOrders = filters.minOrders !== null ? filters.minOrders.toString() : '';
    state.filters.city = filters.city !== null ? filters.city : '';
    state.filters.inactiveDays = filters.lastPurchaseDaysAgo !== null ? filters.lastPurchaseDaysAgo.toString() : '';
    state.filters.newCustomerDays = filters.newCustomerDays !== null ? filters.newCustomerDays.toString() : '';

    // Update form elements
    document.getElementById('filt-min-spend').value = state.filters.minSpend;
    document.getElementById('filt-max-spend').value = state.filters.maxSpend;
    document.getElementById('filt-min-orders').value = state.filters.minOrders;
    document.getElementById('filt-city').value = state.filters.city;
    document.getElementById('filt-inactive').value = state.filters.inactiveDays;
    document.getElementById('filt-new-days').value = state.filters.newCustomerDays;

    // Show suggestion card
    state.aiResult = data;
    
    resultDiv.classList.remove('hidden');
    resultDiv.innerHTML = `
      <div class="space-y-2.5">
        <div>
          <p class="font-bold text-indigo-400">Campaign Proposal Summary</p>
          <p class="text-gray-300 mt-0.5">${data.explanation}</p>
        </div>
        <div class="flex items-center justify-between pt-2 border-t border-indigo-500/10">
          <span class="text-gray-500 font-semibold">Matched segment count: <b class="text-white font-bold" id="ai-segment-count-val">...</b> shoppers</span>
          <button onclick="navigateDraftCampaign()" class="text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-1">
            <span>Compose Draft Campaign</span>
            <i data-lucide="arrow-right" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      </div>
    `;

    // Perform query count check and insert in suggestion card
    renderShopperRows().then(() => {
      const countVal = document.getElementById('filt-count').innerText;
      const cardCount = document.getElementById('ai-segment-count-val');
      if (cardCount) cardCount.innerText = countVal;
    });

  } catch (err) {
    console.error('AI filter error:', err);
  } finally {
    btn.disabled = false;
    btn.innerText = 'Filter with AI';
    lucide.createIcons();
  }
}

function navigateDraftCampaign() {
  if (!state.aiResult) return;
  // Seed draft inside session cache and navigate
  sessionStorage.setItem('copilot_draft_segment', JSON.stringify({
    filters: state.aiResult.filters,
    explanation: state.aiResult.explanation,
    channel: state.aiResult.channel,
    message: state.aiResult.message
  }));
  navigate('copilot');
}

// ==========================================
// 3. CAMPAIGN COPILOT VIEW
// ==========================================
function renderCopilotView(container) {
  // Check if there is an inherited draft in cache
  const draftCache = sessionStorage.getItem('copilot_draft_segment');
  if (draftCache) {
    sessionStorage.removeItem('copilot_draft_segment');
    const draft = JSON.parse(draftCache);
    
    // Inject suggestion card to messages
    const botMsgId = 'draft-' + Date.now();
    
    // Append the card directly to history
    state.copilotMessages.push({
      id: botMsgId,
      sender: 'bot',
      type: 'campaign_recommendation',
      explanation: draft.explanation,
      audienceCount: state.customers.length, // fallback or direct match
      campaignData: {
        name: `Promo ${draft.channel ? draft.channel.toUpperCase() : 'Campaign'} #${Math.floor(100+Math.random()*900)}`,
        segment_query_desc: draft.explanation,
        filters: draft.filters,
        channel: draft.channel || 'whatsapp',
        message_template: draft.message
      }
    });
    
    // Instantly calculate the correct audience count for the segment
    fetchMatchingCountForCard(botMsgId, draft.filters);
  }

  container.innerHTML = `
    <div class="flex flex-col h-[calc(100vh-140px)] max-w-4xl mx-auto glass-panel rounded-xl overflow-hidden border border-gray-800 shadow-xl">
      <!-- Bot Header -->
      <div class="p-4 border-b border-gray-800 bg-gray-900/60 flex items-center justify-between">
        <div class="flex items-center space-x-3">
          <div class="p-2 bg-indigo-500/15 text-indigo-400 rounded-lg border border-indigo-500/20">
            <i data-lucide="bot" class="w-5 h-5 animate-pulse"></i>
          </div>
          <div>
            <h3 class="font-bold text-white flex items-center gap-1.5 text-sm">
              Campaign Copilot
              <span class="text-[10px] bg-indigo-500/20 text-indigo-400 px-1.5 py-0.5 rounded border border-indigo-500/30">AI Native</span>
            </h3>
            <p class="text-[10px] text-gray-400">Describe marketing goals in plain English to build campaigns</p>
          </div>
        </div>
        <div class="text-[10px] text-gray-500 font-medium">Dual-Mode LLM</div>
      </div>

      <!-- Messages Timeline -->
      <div id="chat-timeline" class="flex-grow overflow-y-auto p-6 space-y-4">
        <!-- Render history -->
      </div>

      <!-- Input Form -->
      <form onsubmit="submitCopilotChat(event)" class="p-4 border-t border-gray-800 bg-gray-950/60 flex gap-3 text-xs md:text-sm">
        <input 
          type="text" 
          id="copilot-input"
          placeholder="E.g. 'Draft an email campaign for high-value VIPs offering early catalog access...'" 
          class="flex-grow px-4 py-2.5 rounded-lg glass-input text-white bg-black"
        />
        <button type="submit" id="copilot-submit-btn" class="p-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg shrink-0">
          <i data-lucide="send" class="w-4 h-4"></i>
        </button>
      </form>
    </div>
  `;

  renderChatTimeline();
}

function renderChatTimeline() {
  const timeline = document.getElementById('chat-timeline');
  if (!timeline) return;

  let timelineHtml = '';
  state.copilotMessages.forEach(msg => {
    const isBot = msg.sender === 'bot';
    
    if (msg.type === 'campaign_recommendation') {
      const c = msg.campaignData;
      const isZero = msg.audienceCount === 0;
      
      timelineHtml += `
        <div class="flex items-start space-x-3 max-w-[85%] text-xs">
          <div class="p-1.5 bg-indigo-500/15 text-indigo-400 rounded border border-indigo-500/20 shrink-0">
            <i data-lucide="bot" class="w-4 h-4"></i>
          </div>
          <div class="bg-[#0e1425] border border-indigo-500/30 rounded-xl p-5 shadow-lg space-y-4 w-full">
            <div class="flex items-center gap-1.5 text-indigo-400">
              <i data-lucide="sparkles" class="w-4 h-4"></i>
              <span class="font-bold text-[10px] uppercase tracking-wider">Copilot Suggested Campaign</span>
            </div>
            
            <p class="text-gray-300 italic">"${msg.explanation}"</p>
            
            <div class="space-y-3 pt-3 border-t border-gray-800">
              <div>
                <label class="block text-gray-400 font-semibold mb-1">Campaign Name</label>
                <input type="text" onchange="updateCardVal('${msg.id}', 'name', this.value)" value="${c.name}" class="w-full px-3 py-1.5 rounded-lg glass-input text-white text-xs">
              </div>
              
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-gray-400 font-semibold mb-1">Channel</label>
                  <select onchange="updateCardVal('${msg.id}', 'channel', this.value)" class="w-full px-3 py-1.5 rounded-lg glass-input text-xs text-white capitalize bg-gray-900">
                    <option value="whatsapp" ${c.channel === 'whatsapp' ? 'selected' : ''}>WhatsApp</option>
                    <option value="email" ${c.channel === 'email' ? 'selected' : ''}>Email</option>
                    <option value="sms" ${c.channel === 'sms' ? 'selected' : ''}>SMS</option>
                    <option value="rcs" ${c.channel === 'rcs' ? 'selected' : ''}>RCS</option>
                  </select>
                </div>
                <div>
                  <label class="block text-gray-400 font-semibold mb-1">Target Shoppers</label>
                  <div class="px-3 py-1.5 rounded-lg border font-bold text-xs bg-indigo-500/10 border-indigo-500/20 text-indigo-400" id="card-count-${msg.id}">
                    ${msg.audienceCount} shoppers
                  </div>
                </div>
              </div>
              
              <div>
                <label class="block text-gray-400 font-semibold mb-1">Message Body</label>
                <textarea rows="${c.channel==='email'?5:3}" onchange="updateCardVal('${msg.id}', 'message_template', this.value)" class="w-full px-3 py-1.5 rounded-lg glass-input text-xs text-white leading-relaxed font-mono">${c.message_template}</textarea>
              </div>
            </div>

            <div class="pt-2">
              <button onclick="launchCampaignFromCard('${msg.id}')" id="launch-btn-${msg.id}" class="w-full py-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold rounded-lg shadow transition uppercase tracking-wide">
                🚀 Launch Campaign Now
              </button>
            </div>
          </div>
        </div>
      `;
    } else if (msg.type === 'campaign_dispatched') {
      timelineHtml += `
        <div class="flex items-start space-x-3 max-w-[85%] text-xs">
          <div class="p-1.5 bg-emerald-500/15 text-emerald-400 rounded border border-emerald-500/20 shrink-0">
            <i data-lucide="check-circle" class="w-4 h-4"></i>
          </div>
          <div class="bg-[#0b101c] border border-emerald-500/20 rounded-xl p-4 shadow w-full">
            <p class="text-emerald-400 font-bold mb-1">CAMPAIGN DISPATCHED</p>
            <p class="text-gray-300">Campaign <b>"${msg.dispatchedName}"</b> was successfully sent to <b>${msg.dispatchedCount} shoppers</b> via ${msg.dispatchedChannel.toUpperCase()}.</p>
          </div>
        </div>
      `;
    } else {
      // Normal Message
      timelineHtml += `
        <div class="flex items-start space-x-3 max-w-[80%] ${!isBot ? 'ml-auto flex-row-reverse space-x-reverse' : ''}">
          <div class="p-1.5 rounded shrink-0 border ${isBot ? 'bg-gray-800 text-gray-400 border-gray-700' : 'bg-indigo-600/20 text-indigo-400 border-indigo-500/30'}">
            <i data-lucide="${isBot ? 'bot' : 'user'}" class="w-4 h-4"></i>
          </div>
          <div class="rounded-xl px-4 py-2.5 text-xs md:text-sm leading-relaxed whitespace-pre-wrap ${isBot ? 'bg-gray-900 border border-gray-800/80 text-gray-200' : 'bg-indigo-600 text-white'}">${msg.text}</div>
        </div>
      `;
    }
  });

  timeline.innerHTML = timelineHtml;
  timeline.scrollTop = timeline.scrollHeight;
  lucide.createIcons();
}

async function fetchMatchingCountForCard(msgId, filters) {
  try {
    const params = new URLSearchParams();
    if (filters.minTotalSpent !== null) params.append('minTotalSpent', filters.minTotalSpent);
    if (filters.maxTotalSpent !== null) params.append('maxTotalSpent', filters.maxTotalSpent);
    if (filters.minOrders !== null) params.append('minOrders', filters.minOrders);
    if (filters.city !== null) params.append('city', filters.city);
    if (filters.lastPurchaseDaysAgo !== null) params.append('lastPurchaseDaysAgo', filters.lastPurchaseDaysAgo);
    if (filters.newCustomerDays !== null) params.append('newCustomerDays', filters.newCustomerDays);

    const res = await fetch(`/api/customers?${params.toString()}`);
    const data = await res.json();
    
    // Update count in state and DOM
    state.copilotMessages = state.copilotMessages.map(msg => {
      if (msg.id === msgId) {
        return { ...msg, audienceCount: data.length };
      }
      return msg;
    });

    const countDiv = document.getElementById(`card-count-${msgId}`);
    if (countDiv) countDiv.innerText = `${data.length} shoppers`;

  } catch (err) {
    console.error('Failed fetching count for card:', err);
  }
}

function updateCardVal(msgId, field, val) {
  state.copilotMessages = state.copilotMessages.map(msg => {
    if (msg.id === msgId) {
      return {
        ...msg,
        campaignData: { ...msg.campaignData, [field]: val }
      };
    }
    return msg;
  });
}

async function submitCopilotChat(e) {
  e.preventDefault();
  const input = document.getElementById('copilot-input');
  const userText = input.value;
  if (!userText.trim()) return;

  input.value = '';
  
  // Add User Message
  const userMsgId = 'user-' + Date.now();
  state.copilotMessages.push({ id: userMsgId, sender: 'user', text: userText });
  renderChatTimeline();

  // Add Thinking Indicator in Chat
  const thinkingId = 'thinking-' + Date.now();
  const timeline = document.getElementById('chat-timeline');
  const thinkingDiv = document.createElement('div');
  thinkingDiv.id = thinkingId;
  thinkingDiv.className = "flex items-start space-x-3";
  thinkingDiv.innerHTML = `
    <div class="p-1.5 bg-gray-800 text-gray-400 border border-gray-700 rounded shrink-0">
      <i data-lucide="bot" class="w-4 h-4"></i>
    </div>
    <div class="bg-gray-900 border border-gray-800 rounded-xl px-4 py-3 text-xs text-gray-400 flex items-center space-x-2">
      <span class="inline-block w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" style="animation-delay:0ms"></span>
      <span class="inline-block w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" style="animation-delay:150ms"></span>
      <span class="inline-block w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" style="animation-delay:300ms"></span>
      <span class="pl-1">Structuring audience models...</span>
    </div>
  `;
  timeline.appendChild(thinkingDiv);
  timeline.scrollTop = timeline.scrollHeight;
  lucide.createIcons();

  try {
    const res = await fetch('/api/ai/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: userText })
    });
    
    const data = await res.json();
    
    // Remove thinking
    thinkingDiv.remove();

    // Add Copilot Suggestion Card
    const botMsgId = 'bot-rec-' + Date.now();
    state.copilotMessages.push({
      id: botMsgId,
      sender: 'bot',
      type: 'campaign_recommendation',
      explanation: data.explanation,
      audienceCount: 0,
      campaignData: {
        name: `Promo ${data.channel ? data.channel.toUpperCase() : 'Campaign'} #${Math.floor(100+Math.random()*900)}`,
        segment_query_desc: data.explanation,
        filters: data.filters,
        channel: data.channel || 'whatsapp',
        message_template: data.message
      }
    });

    renderChatTimeline();
    fetchMatchingCountForCard(botMsgId, data.filters);

  } catch (err) {
    thinkingDiv.remove();
    state.copilotMessages.push({
      id: 'error-' + Date.now(),
      sender: 'bot',
      text: "Unable to process AI models. Please check backend log streams."
    });
    renderChatTimeline();
  }
}

async function launchCampaignFromCard(msgId) {
  const msg = state.copilotMessages.find(m => m.id === msgId);
  if (!msg) return;

  const btn = document.getElementById(`launch-btn-${msgId}`);
  btn.disabled = true;
  btn.innerText = 'Dispatching campaign...';

  try {
    const res = await fetch('/api/campaigns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(msg.campaignData)
    });
    
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to trigger dispatch');

    // Replace Suggestion Card with Dispatched Card in State
    state.copilotMessages = state.copilotMessages.map(m => {
      if (m.id === msgId) {
        return {
          id: msgId,
          sender: 'bot',
          type: 'campaign_dispatched',
          dispatchedName: msg.campaignData.name,
          dispatchedCount: data.audienceCount,
          dispatchedChannel: msg.campaignData.channel
        };
      }
      return m;
    });

    renderChatTimeline();

    // Append bot response following dispatch
    setTimeout(() => {
      state.copilotMessages.push({
        id: 'confirm-' + Date.now(),
        sender: 'bot',
        text: `🚀 **Campaign "${msg.campaignData.name}" launched successfully!**\n\nI dispatched personalized templates to **${data.audienceCount} shoppers** via ${msg.campaignData.channel.toUpperCase()}.\n\nGo check the **Channel Simulator** dashboard to watch delivery, open, and click states update in real time! You can track campaign charts on the **Campaign Analytics** tab.`
      });
      renderChatTimeline();
      
      // Sync DB lists
      syncCampaignsOnly();
    }, 500);

  } catch (err) {
    alert('Failed to dispatch campaign: ' + err.message);
    btn.disabled = false;
    btn.innerText = '🚀 Launch Campaign Now';
  }
}

async function syncCampaignsOnly() {
  try {
    const res = await fetch('/api/campaigns');
    state.campaigns = await res.json();
  } catch (err) {
    console.error(err);
  }
}

// ==========================================
// 4. CAMPAIGN ANALYTICS VIEWS
// ==========================================
function renderCampaignListView(container) {
  let rowsHtml = '';
  
  if (state.campaigns.length === 0) {
    rowsHtml = `<tr><td colspan="6" class="text-center py-20 text-gray-500">No campaigns launched yet. Head to the AI Copilot tab to build and run one.</td></tr>`;
  } else {
    state.campaigns.forEach(c => {
      const hasStats = c.total_sent > 0;
      const openRate = hasStats ? ((c.total_opened / c.total_delivered) * 100).toFixed(0) : '0';
      const clickRate = hasStats ? ((c.total_clicked / c.total_opened) * 100).toFixed(0) : '0';

      rowsHtml += `
        <tr onclick="selectCampaign(${c.id})" class="hover:bg-gray-800/15 cursor-pointer border-b border-gray-800/40 text-xs md:text-sm transition">
          <td class="p-4 font-bold text-white hover:text-indigo-400 transition-colors">${c.name}</td>
          <td class="p-4 text-gray-400 max-w-[200px] truncate">${c.segment_query_desc}</td>
          <td class="p-4 text-gray-300 capitalize">${c.channel}</td>
          <td class="p-4">
            <span class="px-2 py-0.5 rounded-full text-[9px] font-semibold uppercase ${
              c.status === 'completed' 
                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                : 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 animate-pulse'
            }">${c.status}</span>
          </td>
          <td class="p-4 text-right text-gray-300 font-semibold">${c.total_sent}</td>
          <td class="p-4 text-right">
            ${hasStats 
              ? `<span class="text-purple-400 font-bold">${openRate}% open</span> <span class="text-gray-700">/</span> <span class="text-teal-400 font-bold">${c.total_opened > 0 ? clickRate : 0}% click</span>` 
              : '<span class="text-gray-500 text-xs">No records</span>'}
          </td>
        </tr>
      `;
    });
  }

  container.innerHTML = `
    <div class="space-y-6">
      <div>
        <h1 class="text-3xl font-extrabold tracking-tight text-white">Campaign Analytics</h1>
        <p class="text-gray-400 mt-1">Granular funnel metrics and delivery logs for all marketing dispatches.</p>
      </div>

      <div class="glass-panel rounded-xl overflow-hidden">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-gray-800 text-gray-500 text-[10px] uppercase font-bold tracking-wider bg-gray-900/10">
              <th class="p-4">Campaign Name</th>
              <th class="p-4">Audience Target</th>
              <th class="p-4">Channel</th>
              <th class="p-4">Status</th>
              <th class="p-4 text-right">Recipients</th>
              <th class="p-4 text-right">Performance Metrics</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-800/40">
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function selectCampaign(id) {
  state.selectedCampaignId = id;
  navigate('campaigns');
}

async function renderCampaignDetailView(container, campaignId) {
  // Clear any existing polling interval
  if (state.detailPollingInterval) {
    clearInterval(state.detailPollingInterval);
  }

  container.innerHTML = `
    <div class="flex items-center justify-center min-h-[300px]">
      <div class="text-center space-y-3">
        <div class="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
        <p class="text-gray-400 text-xs">Loading campaign metrics...</p>
      </div>
    </div>
  `;

  const fetchAndRenderDetail = async (isPollUpdate = false) => {
    try {
      const res = await fetch(`/api/campaigns/${campaignId}`);
      const data = await res.json();
      
      const { campaign, stats, logs } = data;
      
      const delivRate = stats.sent ? ((stats.delivered / stats.sent) * 100).toFixed(0) : '0';
      const openRate = stats.delivered ? ((stats.opened / stats.delivered) * 100).toFixed(0) : '0';
      const clickRate = stats.opened ? ((stats.clicked / stats.opened) * 100).toFixed(0) : '0';
      const failRate = stats.sent ? ((stats.failed / stats.sent) * 100).toFixed(0) : '0';

      const detailHtml = `
        <div class="space-y-6">
          <!-- Back button and Header -->
          <div class="flex flex-col sm:flex-row justify-between sm:items-center gap-4 border-b border-gray-800 pb-5">
            <div class="flex items-center space-x-3">
              <button onclick="state.selectedCampaignId=null; navigate('campaigns')" class="p-2 bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white rounded-lg transition">
                <i data-lucide="arrow-left" class="w-4 h-4"></i>
              </button>
              <div>
                <h2 class="text-2xl font-bold text-white flex items-center gap-2">
                  ${campaign.name}
                  <span class="text-xs bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2 py-0.5 rounded capitalize">${campaign.channel}</span>
                </h2>
                <p class="text-xs text-gray-400 mt-1">Dispatched on ${new Date(campaign.created_at).toLocaleString()}</p>
              </div>
            </div>
            
            <div class="flex items-center gap-2 text-xs text-indigo-400 font-semibold bg-indigo-500/5 px-3 py-1.5 rounded-full border border-indigo-500/10 shrink-0">
              <div class="w-2 h-2 rounded-full bg-indigo-400 animate-ping"></div>
              <span>Live feedback loop polling...</span>
            </div>
          </div>

          <!-- Content and Segment info -->
          <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div class="md:col-span-2 glass-panel rounded-xl p-5 space-y-3">
              <h3 class="font-bold text-white text-xs">Campaign Content Template</h3>
              <div class="p-4 bg-gray-950/50 rounded-lg border border-gray-800 text-xs md:text-sm font-mono text-gray-300 whitespace-pre-wrap leading-relaxed">${campaign.message_template}</div>
            </div>
            
            <div class="glass-panel rounded-xl p-5 space-y-3 text-xs">
              <h3 class="font-bold text-white text-sm mb-1">Target Segment Specs</h3>
              <div>
                <span class="text-gray-400 font-semibold">Scope:</span>
                <p class="text-gray-300 mt-0.5 italic">"${campaign.segment_query_desc}"</p>
              </div>
              <div>
                <span class="text-gray-400 font-semibold">Total Target Recipients:</span>
                <p class="text-white font-bold text-sm mt-0.5">${stats.sent} shoppers</p>
              </div>
            </div>
          </div>

          <!-- KPI stats row -->
          <div class="grid grid-cols-2 md:grid-cols-5 gap-4 text-center">
            <div class="bg-[#0e1424] border border-gray-800 rounded-xl p-4">
              <span class="text-xs text-gray-400">Total Sent</span>
              <h4 class="text-xl font-bold text-white mt-1">${stats.sent}</h4>
            </div>
            <div class="bg-[#0e1424] border border-gray-800 rounded-xl p-4">
              <span class="text-xs text-indigo-400">Delivered</span>
              <h4 class="text-xl font-bold text-indigo-400 mt-1">${stats.delivered}</h4>
              <span class="text-[9px] text-gray-500 block mt-0.5">${delivRate}% success</span>
            </div>
            <div class="bg-[#0e1424] border border-gray-800 rounded-xl p-4">
              <span class="text-xs text-purple-400">Opened</span>
              <h4 class="text-xl font-bold text-purple-400 mt-1">${stats.opened}</h4>
              <span class="text-[9px] text-gray-500 block mt-0.5">${openRate}% of deliv</span>
            </div>
            <div class="bg-[#0e1424] border border-gray-800 rounded-xl p-4">
              <span class="text-xs text-teal-400">Clicked</span>
              <h4 class="text-xl font-bold text-teal-400 mt-1">${stats.clicked}</h4>
              <span class="text-[9px] text-gray-500 block mt-0.5">${clickRate}% CTR</span>
            </div>
            <div class="bg-[#0e1424] border border-gray-800 rounded-xl p-4 col-span-2 md:col-span-1">
              <span class="text-xs text-rose-400">Failed</span>
              <h4 class="text-xl font-bold text-rose-400 mt-1">${stats.failed}</h4>
              <span class="text-[9px] text-gray-500 block mt-0.5">${failRate}% drop</span>
            </div>
          </div>

          <!-- Funnel Progressions -->
          <div class="glass-panel rounded-xl p-5">
            <h3 class="font-bold text-white text-xs mb-4">Pipeline Funnel Conversion</h3>
            <div class="flex flex-col md:flex-row justify-between gap-4 text-xs">
              <div class="flex-1 bg-slate-900/40 border border-gray-800 rounded-lg p-3 text-center flex flex-col justify-center min-h-[70px]">
                <span class="text-gray-400 uppercase font-semibold text-[9px]">1. Dispatched</span>
                <span class="text-lg font-bold text-white mt-1">${stats.sent}</span>
              </div>
              <div class="flex-1 bg-indigo-950/20 border border-indigo-500/20 rounded-lg p-3 text-center flex flex-col justify-center min-h-[70px]">
                <span class="text-indigo-400 uppercase font-semibold text-[9px]">2. Delivered</span>
                <span class="text-lg font-bold text-indigo-300 mt-1">${stats.delivered}</span>
                <span class="text-[9px] text-gray-500 mt-0.5">${delivRate}% of Sent</span>
              </div>
              <div class="flex-1 bg-purple-950/20 border border-purple-500/20 rounded-lg p-3 text-center flex flex-col justify-center min-h-[70px]">
                <span class="text-purple-400 uppercase font-semibold text-[9px]">3. Opened</span>
                <span class="text-lg font-bold text-purple-300 mt-1">${stats.opened}</span>
                <span class="text-[9px] text-gray-500 mt-0.5">${openRate}% of Deliv</span>
              </div>
              <div class="flex-1 bg-teal-950/20 border border-teal-500/20 rounded-lg p-3 text-center flex flex-col justify-center min-h-[70px]">
                <span class="text-teal-400 uppercase font-semibold text-[9px]">4. Clicked</span>
                <span class="text-lg font-bold text-teal-300 mt-1">${stats.clicked}</span>
                <span class="text-[9px] text-gray-500 mt-0.5">${clickRate}% of Opened</span>
              </div>
            </div>
          </div>

          <!-- Raw logs -->
          <div class="glass-panel rounded-xl overflow-hidden text-xs">
            <div class="p-4 border-b border-gray-800 bg-gray-900/60">
              <h3 class="font-bold text-white">Granular Webhook Dispatch Logs</h3>
            </div>
            
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="border-b border-gray-800 text-gray-500 text-[9px] uppercase font-bold tracking-wider bg-gray-900/10">
                  <th class="p-3">Customer</th>
                  <th class="p-3">Destination</th>
                  <th class="p-3">Status</th>
                  <th class="p-3">Log Details</th>
                  <th class="p-3 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-800/40">
                ${renderDetailLogsRows(logs)}
              </tbody>
            </table>
          </div>
        </div>
      `;

      container.innerHTML = detailHtml;
      lucide.createIcons();

    } catch (err) {
      console.error(err);
      if (!isPollUpdate) {
        container.innerHTML = `<div class="p-4 text-center text-rose-400">Failed to poll campaign detail.</div>`;
      }
    }
  };

  // Initial fetch
  await fetchAndRenderDetail();
  state.activeCampaignDetailRefresh = fetchAndRenderDetail;

  // Set up polling interval every 2000ms
  state.detailPollingInterval = setInterval(() => {
    fetchAndRenderDetail(true);
  }, 2000);
}

function renderDetailLogsRows(logs) {
  let rows = '';
  logs.forEach(log => {
    let statusBadge = '';
    if (log.status === 'sent') {
      statusBadge = 'bg-gray-800 text-gray-400 border border-gray-700';
    } else if (log.status === 'delivered') {
      statusBadge = 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20';
    } else if (log.status === 'opened') {
      statusBadge = 'bg-purple-500/10 text-purple-400 border border-purple-500/20';
    } else if (log.status === 'clicked') {
      statusBadge = 'bg-teal-500/10 text-teal-400 border border-teal-500/20';
    } else {
      statusBadge = 'bg-rose-500/10 text-rose-400 border border-rose-500/20 animate-pulse';
    }

    rows += `
      <tr class="hover:bg-gray-800/10 transition">
        <td class="p-3 font-semibold text-white">${log.first_name} ${log.last_name}</td>
        <td class="p-3 text-gray-400 font-mono text-[10px]">${log.recipient}</td>
        <td class="p-3">
          <span class="px-2 py-0.5 rounded-full text-[8px] font-bold uppercase ${statusBadge}">${log.status}</span>
        </td>
        <td class="p-3 text-gray-400">
          ${log.status === 'failed' 
            ? `<span class="text-rose-400/90 flex items-center gap-1"><i data-lucide="alert-circle" class="w-3.5 h-3.5"></i>${log.error_reason || 'Gateway drop'}</span>` 
            : `<span class="text-gray-500 flex items-center gap-1"><i data-lucide="clock" class="w-3.5 h-3.5"></i>Callback response logged.</span>`}
        </td>
        <td class="p-3 text-right text-gray-500 font-mono text-[9px]">${new Date(log.last_updated).toLocaleTimeString()}</td>
      </tr>
    `;
  });
  return rows;
}
