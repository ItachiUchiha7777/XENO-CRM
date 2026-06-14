const express = require('express');
const cors = require('cors');
const axios = require('axios');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 5001;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// In-memory array of logs to display in the developer console UI
let logs = [];

// Helper to add logs and keep the size reasonable
function addLog(type, messageId, campaignId, recipient, channel, details) {
  const newLog = {
    id: Math.random().toString(36).substring(2, 9),
    timestamp: new Date().toISOString(),
    type,        // 'incoming_request', 'webhook_sent', 'simulation_update'
    messageId,
    campaignId,
    recipient,
    channel,
    details
  };
  logs.unshift(newLog);
  if (logs.length > 200) {
    logs.pop();
  }
}

// Endpoint to fetch real-time logs
app.get('/api/logs', (req, res) => {
  res.json(logs);
});

// Endpoint to clear logs
app.post('/api/logs/clear', (req, res) => {
  logs = [];
  res.json({ success: true });
});

// Send API: CRM calls this to send a message
app.post('/api/send', (req, res) => {
  const { messageId, campaignId, recipient, channel, body, callbackUrl } = req.body;

  if (!messageId || !recipient || !channel || !body || !callbackUrl) {
    return res.status(400).json({ error: 'Missing required parameters' });
  }

  addLog('incoming_request', messageId, campaignId, recipient, channel, `Accepted message body: "${body.substring(0, 40)}${body.length > 40 ? '...' : ''}"`);

  // Start the async simulation pipeline
  simulateLifecycle(messageId, campaignId, recipient, channel, callbackUrl);

  // Respond immediately with 202 Accepted, mimicking high-throughput message gateways
  res.status(202).json({
    status: 'accepted',
    messageId,
    queuedAt: new Date().toISOString()
  });
});

// Sends webhook callback back to the CRM
async function sendCallback(callbackUrl, payload) {
  try {
    const response = await axios.post(callbackUrl, payload, { timeout: 3000 });
    addLog('webhook_sent', payload.messageId, payload.campaignId, payload.recipient, payload.channel, `Callback successful: status=${payload.status}`);
    return true;
  } catch (error) {
    addLog('webhook_sent', payload.messageId, payload.campaignId, payload.recipient, payload.channel, `Callback FAILED: ${error.message}`);
    return false;
  }
}

// Lifecycle Simulation (Delivered -> Opened -> Clicked or Failed)
function simulateLifecycle(messageId, campaignId, recipient, channel, callbackUrl) {
  // 1. Delivery Simulation (1.5s delay)
  setTimeout(async () => {
    // Generate outcomes with specific probabilities
    const isFailed = Math.random() < 0.08; // 8% fail rate
    const status = isFailed ? 'failed' : 'delivered';
    const reason = isFailed ? 'Invalid destination address / route failure' : null;

    addLog('simulation_update', messageId, campaignId, recipient, channel, `Status changed to: ${status}`);
    
    const callbackPayload = {
      messageId,
      campaignId,
      recipient,
      channel,
      status,
      timestamp: new Date().toISOString(),
      ...(reason && { reason })
    };

    await sendCallback(callbackUrl, callbackPayload);

    if (isFailed) return; // Stop if failed

    // 2. Open Simulation (2.5s delay after delivery)
    setTimeout(async () => {
      // Channels have different open rates
      // WhatsApp & RCS: ~75%, SMS: ~45%, Email: ~22%
      let openRate = 0.45;
      if (channel === 'whatsapp' || channel === 'rcs') openRate = 0.75;
      else if (channel === 'email') openRate = 0.22;

      const isOpened = Math.random() < openRate;
      if (!isOpened) return; // Stop if not opened

      addLog('simulation_update', messageId, campaignId, recipient, channel, 'Status changed to: opened');
      
      const openPayload = {
        messageId,
        campaignId,
        recipient,
        channel,
        status: 'opened',
        timestamp: new Date().toISOString()
      };

      await sendCallback(callbackUrl, openPayload);

      // 3. Click Simulation (2s delay after open)
      setTimeout(async () => {
        // Click-through rate among opened messages (e.g. 35%)
        const isClicked = Math.random() < 0.35;
        if (!isClicked) return;

        addLog('simulation_update', messageId, campaignId, recipient, channel, 'Status changed to: clicked');

        const clickPayload = {
          messageId,
          campaignId,
          recipient,
          channel,
          status: 'clicked',
          timestamp: new Date().toISOString()
        };

        const clickSuccess = await sendCallback(callbackUrl, clickPayload);
        if (!clickSuccess) return;

        // 4. Conversion Simulation (2s delay after click)
        setTimeout(async () => {
          // 25% conversion rate for clicked messages
          const isConverted = Math.random() < 0.25;
          if (!isConverted) return;

          const orderAmount = parseFloat((Math.random() * 235 + 15).toFixed(2));
          addLog('simulation_update', messageId, campaignId, recipient, channel, `Status changed to: converted (order value: $${orderAmount})`);

          const conversionPayload = {
            messageId,
            campaignId,
            recipient,
            channel,
            status: 'converted',
            amount: orderAmount,
            timestamp: new Date().toISOString()
          };

          await sendCallback(callbackUrl, conversionPayload);
        }, 2000);

      }, 2000);

    }, 2500);

  }, 1500);
}

// Start the server
app.listen(PORT, () => {
  console.log(`[Channel Service Simulator] Running on http://localhost:${PORT}`);
});
