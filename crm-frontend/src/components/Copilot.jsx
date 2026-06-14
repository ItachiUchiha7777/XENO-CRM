import React, { useState, useEffect, useRef } from 'react';
import { 
  Bot, Send, User, Sparkles, AlertCircle, 
  CheckCircle2, Megaphone, Smartphone, HelpCircle, 
  Mail, MessageSquare, ShieldAlert
} from 'lucide-react';

export default function Copilot({ onCampaignLaunched }) {
  const apiBase = import.meta.env.VITE_API_URL || '';
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      sender: 'bot',
      text: "Hello! I am your AI Campaign Copilot. ⚡\n\nTell me what you'd like to accomplish, and I will automatically structure your segment audience, recommend the best messaging channel, and draft the template body for you.\n\nHere are some ideas to try:\n• *'Re-engage inactive customers who haven't ordered in the last 60 days via WhatsApp.'*\n• *'Send an email discount to high-value shoppers who spent more than $200.'*\n• *'Announce a new winter catalog to our customers in Chicago.'*"
    }
  ]);
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);

  // Auto-scroll to bottom of chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!inputValue.trim() || loading) return;

    const userText = inputValue;
    setInputValue('');
    
    // Add user message to history
    const userMsgId = Math.random().toString(36).substring(2, 9);
    setMessages(prev => [...prev, { id: userMsgId, sender: 'user', text: userText }]);
    setLoading(true);

    try {
      // 1. Call AI parse endpoint
      const res = await fetch(`${apiBase}/api/ai/parse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: userText })
      });
      const aiData = await res.json();

      // 2. Fetch customer match count for preview
      const params = new URLSearchParams();
      const filters = aiData.filters || {};
      if (filters.minTotalSpent !== null) params.append('minTotalSpent', filters.minTotalSpent);
      if (filters.maxTotalSpent !== null) params.append('maxTotalSpent', filters.maxTotalSpent);
      if (filters.minOrders !== null) params.append('minOrders', filters.minOrders);
      if (filters.city !== null) params.append('city', filters.city);
      if (filters.lastPurchaseDaysAgo !== null) params.append('lastPurchaseDaysAgo', filters.lastPurchaseDaysAgo);
      if (filters.newCustomerDays !== null) params.append('newCustomerDays', filters.newCustomerDays);

      const custRes = await fetch(`${apiBase}/api/customers?${params.toString()}`);
      const custData = await custRes.json();
      const audienceCount = custData.length;

      // 3. Add AI suggestion card in message history
      const botMsgId = Math.random().toString(36).substring(2, 9);
      setMessages(prev => [...prev, {
        id: botMsgId,
        sender: 'bot',
        type: 'campaign_recommendation',
        explanation: aiData.explanation,
        audienceCount,
        campaignData: {
          name: generateCampaignName(aiData),
          segment_query_desc: aiData.explanation,
          filters: filters,
          channel: aiData.channel,
          message_template: aiData.message
        }
      }]);

    } catch (err) {
      console.error('Copilot processing error:', err);
      setMessages(prev => [...prev, {
        id: 'error-' + Date.now(),
        sender: 'bot',
        text: "I ran into an issue parsing your campaign request. Please check if the services are connected and try again."
      }]);
    } finally {
      setLoading(false);
    }
  };

  const generateCampaignName = (aiData) => {
    const channelName = aiData.channel ? aiData.channel.toUpperCase() : 'CRM';
    const randomSuffix = Math.floor(100 + Math.random() * 900);
    
    if (aiData.explanation.toLowerCase().includes('inactive')) {
      return `Re-engagement ${channelName} Campaign #${randomSuffix}`;
    }
    if (aiData.explanation.toLowerCase().includes('vip') || aiData.explanation.toLowerCase().includes('spent')) {
      return `VIP Rewards ${channelName} Campaign #${randomSuffix}`;
    }
    return `Promo ${channelName} Campaign #${randomSuffix}`;
  };

  // Launch campaign from within the chat window
  const triggerLaunchCampaign = async (msgId, finalCampaign) => {
    try {
      const res = await fetch(`${apiBase}/api/campaigns`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(finalCampaign)
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to dispatch campaign');
      }

      // Update card in chat history to display success
      setMessages(prev => prev.map(msg => {
        if (msg.id === msgId) {
          return {
            ...msg,
            type: 'campaign_dispatched',
            dispatchedName: finalCampaign.name,
            dispatchedCount: data.audienceCount,
            dispatchedChannel: finalCampaign.channel
          };
        }
        return msg;
      }));

      // Add a follow-up confirmation from copilot
      setTimeout(() => {
        setMessages(prev => [...prev, {
          id: 'confirm-' + Date.now(),
          sender: 'bot',
          text: `🚀 **Campaign "${finalCampaign.name}" launched successfully!**\n\nI dispatched personalized messages to **${data.audienceCount} shoppers** via ${finalCampaign.channel.toUpperCase()}.\n\nGo check the **Channel Simulator** terminal to watch the async webhooks simulate deliveries, opens, and clicks in real time! You can also view granular details on the **Campaigns** tab.`
        }]);
        if (onCampaignLaunched) onCampaignLaunched();
      }, 500);

    } catch (err) {
      console.error('Launch failed:', err);
      alert('Failed to launch campaign: ' + err.message);
    }
  };

  // Allow inline editing of the recommendation card before launching
  const updateCardState = (msgId, field, value) => {
    setMessages(prev => prev.map(msg => {
      if (msg.id === msgId) {
        return {
          ...msg,
          campaignData: {
            ...msg.campaignData,
            [field]: value
          }
        };
      }
      return msg;
    }));
  };

  return (
    <div className="flex flex-col h-[calc(100vh-140px)] max-w-4xl mx-auto glass-panel rounded-xl overflow-hidden border border-gray-800 shadow-xl">
      {/* Bot Chat Header */}
      <div className="p-4 border-b border-gray-800 bg-gray-900/60 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-indigo-500/15 text-indigo-400 rounded-lg border border-indigo-500/20">
            <Bot size={22} className="animate-pulse" />
          </div>
          <div>
            <h3 className="font-bold text-white flex items-center gap-1.5 text-sm">
              Campaign Copilot
              <span className="text-[10px] bg-indigo-500/20 text-indigo-400 px-1.5 py-0.5 rounded border border-indigo-500/30">AI Native</span>
            </h3>
            <p className="text-[10px] text-gray-400">Ask in natural language to target audiences and write content</p>
          </div>
        </div>
        <div className="text-[10px] text-gray-500 font-medium">
          Dual-mode (LLM / Rule)
        </div>
      </div>

      {/* Message Timeline */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {messages.map((msg) => {
          const isBot = msg.sender === 'bot';
          
          if (msg.type === 'campaign_recommendation') {
            const cData = msg.campaignData;
            const isZeroAudience = msg.audienceCount === 0;

            return (
              <div key={msg.id} className="flex items-start space-x-3 max-w-[85%]">
                <div className="p-1.5 bg-indigo-500/15 text-indigo-400 rounded border border-indigo-500/20 shrink-0">
                  <Bot size={16} />
                </div>
                <div className="bg-[#0e1425] border border-indigo-500/30 rounded-xl p-5 shadow-lg space-y-4 w-full">
                  <div className="flex items-center gap-1.5 text-indigo-400">
                    <Sparkles size={16} />
                    <span className="font-bold text-xs uppercase tracking-wider">Copilot Suggested Campaign</span>
                  </div>

                  <p className="text-xs text-gray-300 italic leading-relaxed">
                    "{msg.explanation}"
                  </p>

                  <div className="space-y-3 pt-3 border-t border-gray-800 text-xs">
                    {/* Campaign Name */}
                    <div>
                      <label className="block text-gray-400 font-semibold mb-1">Campaign Name</label>
                      <input 
                        type="text" 
                        value={cData.name} 
                        onChange={(e) => updateCardState(msg.id, 'name', e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg glass-input text-xs text-white"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      {/* Channel */}
                      <div>
                        <label className="block text-gray-400 font-semibold mb-1">Channel</label>
                        <select 
                          value={cData.channel} 
                          onChange={(e) => updateCardState(msg.id, 'channel', e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg glass-input text-xs text-white capitalize bg-gray-900"
                        >
                          <option value="whatsapp">WhatsApp</option>
                          <option value="email">Email</option>
                          <option value="sms">SMS</option>
                          <option value="rcs">RCS</option>
                        </select>
                      </div>

                      {/* Matching shoppers */}
                      <div>
                        <label className="block text-gray-400 font-semibold mb-1">Target Shoppers</label>
                        <div className={`px-3 py-1.5 rounded-lg border font-bold text-xs ${
                          isZeroAudience 
                            ? 'bg-rose-500/10 border-rose-500/20 text-rose-400' 
                            : 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400'
                        }`}>
                          {msg.audienceCount} shoppers
                        </div>
                      </div>
                    </div>

                    {/* Message Template */}
                    <div>
                      <label className="block text-gray-400 font-semibold mb-1">Message Content (variables: <code>{"{{first_name}}"}</code>)</label>
                      <textarea 
                        rows={cData.channel === 'email' ? 5 : 3}
                        value={cData.message_template} 
                        onChange={(e) => updateCardState(msg.id, 'message_template', e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg glass-input text-xs text-white leading-relaxed code-font"
                      />
                    </div>
                  </div>

                  {/* Launch Trigger */}
                  <div className="pt-2">
                    {isZeroAudience ? (
                      <div className="flex items-center gap-1.5 p-2 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded text-[10px]">
                        <ShieldAlert size={14} className="shrink-0" />
                        <span>Cannot launch: No customers match these segment conditions. Try broad prompt.</span>
                      </div>
                    ) : (
                      <button 
                        onClick={() => triggerLaunchCampaign(msg.id, cData)}
                        className="w-full py-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold text-xs rounded-lg shadow-md transition duration-200 uppercase tracking-wide"
                      >
                        🚀 Launch Campaign Now
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          }

          if (msg.type === 'campaign_dispatched') {
            return (
              <div key={msg.id} className="flex items-start space-x-3 max-w-[85%]">
                <div className="p-1.5 bg-emerald-500/15 text-emerald-400 rounded border border-emerald-500/20 shrink-0">
                  <CheckCircle2 size={16} />
                </div>
                <div className="bg-[#0b101c] border border-emerald-500/20 rounded-xl p-4 shadow w-full text-xs">
                  <div className="flex items-center gap-1.5 text-emerald-400 font-bold mb-1">
                    <CheckCircle2 size={14} />
                    <span>CAMPAIGN DISPATCHED</span>
                  </div>
                  <p className="text-gray-300">
                    Campaign <b>"{msg.dispatchedName}"</b> was sent to <b>{msg.dispatchedCount} shoppers</b> via {msg.dispatchedChannel.toUpperCase()}.
                  </p>
                </div>
              </div>
            );
          }

          // Render normal message
          return (
            <div 
              key={msg.id} 
              className={`flex items-start space-x-3 max-w-[80%] ${!isBot ? 'ml-auto flex-row-reverse space-x-reverse' : ''}`}
            >
              <div className={`p-1.5 rounded shrink-0 border ${
                isBot 
                  ? 'bg-gray-800 text-gray-400 border-gray-700' 
                  : 'bg-indigo-600/20 text-indigo-400 border-indigo-500/30'
              }`}>
                {isBot ? <Bot size={16} /> : <User size={16} />}
              </div>
              <div className={`rounded-xl px-4 py-2.5 text-xs md:text-sm leading-relaxed whitespace-pre-wrap ${
                isBot 
                  ? 'bg-gray-900 border border-gray-800/80 text-gray-200' 
                  : 'bg-indigo-600 text-white'
              }`}>
                {msg.text.split('\n').map((line, idx) => {
                  // Basic formatting for bullet points or bold markers
                  let content = line;
                  if (line.startsWith('• ')) {
                    content = <span className="pl-2 block">{line}</span>;
                  }
                  // Check for inline markdown bolding like **text** or *text*
                  const boldRegex = /\*\*(.*?)\*\*/g;
                  const bulletRegex = /\*(.*?)\*/g;
                  
                  return <p key={idx} className={idx > 0 ? 'mt-1.5' : ''}>{line}</p>;
                })}
              </div>
            </div>
          );
        })}

        {loading && (
          <div className="flex items-start space-x-3">
            <div className="p-1.5 bg-gray-800 text-gray-400 border border-gray-700 rounded shrink-0">
              <Bot size={16} />
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-xl px-4 py-3 text-xs text-gray-400 flex items-center space-x-2">
              <span className="inline-block w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
              <span className="inline-block w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
              <span className="inline-block w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
              <span className="pl-1">Structuring intelligence models...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Form */}
      <form onSubmit={handleSendMessage} className="p-4 border-t border-gray-800 bg-gray-950/60 flex gap-3">
        <input 
          type="text" 
          disabled={loading}
          placeholder="E.g. 'Draft an email campaign for users who spent > $100'" 
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          className="flex-1 px-4 py-2.5 rounded-lg glass-input text-white text-xs md:text-sm bg-black"
        />
        <button 
          type="submit"
          disabled={loading || !inputValue.trim()}
          className="p-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 text-white rounded-lg transition duration-150 shrink-0"
        >
          <Send size={18} />
        </button>
      </form>
    </div>
  );
}
