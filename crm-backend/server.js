require('dotenv').config();
const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const axios = require('axios');
const http = require('http');
const WebSocket = require('ws');
const mongoose = require('mongoose');
const { getDb, initDb } = require('./db');
const { processCampaignIntent } = require('./ai-service');

const app = express();
const PORT = process.env.PORT || 5000;
const CHANNEL_SERVICE_URL = process.env.CHANNEL_SERVICE_URL || 'http://localhost:5001';

app.use(cors());
app.use(express.json());
app.use(express.static(require('path').join(__dirname, 'public')));

// Create HTTP server and integrate WebSocket Server
const server = http.createServer(app);
const wss = new WebSocket.Server({ noServer: true });

let wClients = [];
wss.on('connection', (ws) => {
  wClients.push(ws);
  console.log(`[WebSocket] Client connected. Active clients: ${wClients.length}`);
  
  ws.on('close', () => {
    wClients = wClients.filter(c => c !== ws);
    console.log(`[WebSocket] Client disconnected. Active clients: ${wClients.length}`);
  });
});

server.on('upgrade', (request, socket, head) => {
  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit('connection', ws, request);
  });
});

// Broadcast helper function
function broadcast(event, data) {
  const payload = JSON.stringify({ event, data });
  wClients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  });
}

// Helper to build MongoDB aggregation pipeline based on filters
async function buildCustomerAggregation(filters) {
  const pipeline = [
    {
      $lookup: {
        from: 'orders',
        let: { customerId: '$_id' },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$customer_id', '$$customerId'] },
                  { $eq: ['$status', 'completed'] }
                ]
              }
            }
          }
        ],
        as: 'completed_orders'
      }
    },
    {
      $project: {
        _id: 1,
        id: '$_id',
        first_name: 1,
        last_name: 1,
        email: 1,
        phone: 1,
        city: 1,
        created_at: 1,
        total_orders: { $size: '$completed_orders' },
        total_spend: { $sum: '$completed_orders.amount' },
        last_purchase_date: { $max: '$completed_orders.purchase_date' }
      }
    }
  ];

  const matchStage = {};

  if (filters) {
    if (filters.minTotalSpent !== undefined && filters.minTotalSpent !== null) {
      matchStage.total_spend = { ...matchStage.total_spend, $gte: filters.minTotalSpent };
    }
    if (filters.maxTotalSpent !== undefined && filters.maxTotalSpent !== null) {
      matchStage.total_spend = { ...matchStage.total_spend, $lte: filters.maxTotalSpent };
    }
    if (filters.minOrders !== undefined && filters.minOrders !== null) {
      matchStage.total_orders = { ...matchStage.total_orders, $gte: filters.minOrders };
    }
    if (filters.city !== undefined && filters.city !== null && filters.city !== '') {
      matchStage.city = { $regex: new RegExp('^' + filters.city.trim() + '$', 'i') };
    }
    if (filters.lastPurchaseDaysAgo !== undefined && filters.lastPurchaseDaysAgo !== null) {
      const limitDate = new Date();
      limitDate.setDate(limitDate.getDate() - filters.lastPurchaseDaysAgo);
      const limitStr = limitDate.toISOString().split('T')[0];
      matchStage.$or = [
        { last_purchase_date: null },
        { last_purchase_date: { $lte: limitStr } }
      ];
    }
    if (filters.recentPurchaseDaysAgo !== undefined && filters.recentPurchaseDaysAgo !== null) {
      const limitDate = new Date();
      limitDate.setDate(limitDate.getDate() - filters.recentPurchaseDaysAgo);
      const limitStr = limitDate.toISOString().split('T')[0];
      matchStage.last_purchase_date = { ...matchStage.last_purchase_date, $gte: limitStr };
    }
    if (filters.newCustomerDays !== undefined && filters.newCustomerDays !== null) {
      const limitDate = new Date();
      limitDate.setDate(limitDate.getDate() - filters.newCustomerDays);
      matchStage.created_at = { $gte: limitDate };
    }
  }

  if (Object.keys(matchStage).length > 0) {
    pipeline.push({ $match: matchStage });
  }

  return pipeline;
}

// 1. Fetch filtered customers
app.get('/api/customers', async (req, res) => {
  try {
    const filters = {
      minTotalSpent: req.query.minTotalSpent ? parseFloat(req.query.minTotalSpent) : null,
      maxTotalSpent: req.query.maxTotalSpent ? parseFloat(req.query.maxTotalSpent) : null,
      minOrders: req.query.minOrders ? parseInt(req.query.minOrders, 10) : null,
      city: req.query.city || null,
      lastPurchaseDaysAgo: req.query.lastPurchaseDaysAgo ? parseInt(req.query.lastPurchaseDaysAgo, 10) : null,
      recentPurchaseDaysAgo: req.query.recentPurchaseDaysAgo ? parseInt(req.query.recentPurchaseDaysAgo, 10) : null,
      newCustomerDays: req.query.newCustomerDays ? parseInt(req.query.newCustomerDays, 10) : null
    };

    const { Customer } = await getDb();
    const pipeline = await buildCustomerAggregation(filters);
    const customers = await Customer.aggregate(pipeline);
    
    res.json(customers);
  } catch (error) {
    console.error('Error fetching customers:', error);
    res.status(500).json({ error: error.message });
  }
});

// 2. Custom Customer & Orders Ingestion
app.post('/api/customers/import', async (req, res) => {
  const { first_name, last_name, email, phone, city, orders } = req.body;
  
  if (!first_name || !last_name || !email || !phone) {
    return res.status(400).json({ error: 'Missing required customer details' });
  }

  const { Customer, Order } = await getDb();
  
  try {
    // Insert Customer
    const customer = await Customer.create({
      first_name,
      last_name,
      email,
      phone,
      city: city || null
    });
    
    // Insert Orders if provided
    if (orders && Array.isArray(orders) && orders.length > 0) {
      const orderDocs = orders.map(order => ({
        customer_id: customer._id,
        amount: order.amount,
        purchase_date: order.purchase_date || new Date().toISOString().split('T')[0],
        status: order.status || 'completed'
      }));
      await Order.create(orderDocs);
    }
    
    // Broadcast customer_added
    broadcast('customer_added', customer);

    res.status(201).json({ success: true, customerId: customer._id });
  } catch (error) {
    if (error.message.includes('duplicate key') || error.message.includes('E11000')) {
      return res.status(409).json({ error: 'Customer with this email already exists' });
    }
    console.error('Error importing customer:', error);
    res.status(500).json({ error: error.message });
  }
});

// 3. AI Campaign Copilot Parse route
app.post('/api/ai/parse', async (req, res) => {
  const { prompt } = req.body;
  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required' });
  }
  
  try {
    const aiResponse = await processCampaignIntent(prompt);
    res.json(aiResponse);
  } catch (error) {
    console.error('AI parsing error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 4. Fetch campaigns with summary stats
app.get('/api/campaigns', async (req, res) => {
  try {
    const { Campaign } = await getDb();
    
    const campaigns = await Campaign.aggregate([
      {
        $lookup: {
          from: 'messagelogs',
          localField: '_id',
          foreignField: 'campaign_id',
          as: 'logs'
        }
      },
      {
        $lookup: {
          from: 'orders',
          localField: '_id',
          foreignField: 'campaign_id',
          as: 'orders'
        }
      },
      {
        $project: {
          _id: 1,
          id: '$_id',
          name: 1,
          segment_query_desc: 1,
          message_template: 1,
          channel: 1,
          status: 1,
          created_at: 1,
          total_sent: { $size: '$logs' },
          total_delivered: {
            $size: {
              $filter: {
                input: '$logs',
                cond: { $in: ['$$this.status', ['delivered', 'opened', 'clicked', 'converted']] }
              }
            }
          },
          total_opened: {
            $size: {
              $filter: {
                input: '$logs',
                cond: { $in: ['$$this.status', ['opened', 'clicked', 'converted']] }
              }
            }
          },
          total_clicked: {
            $size: {
              $filter: {
                input: '$logs',
                cond: { $in: ['$$this.status', ['clicked', 'converted']] }
              }
            }
          },
          total_conversions: { $size: '$orders' },
          total_revenue: { $sum: '$orders.amount' },
          total_failed: {
            $size: {
              $filter: {
                input: '$logs',
                cond: { $eq: ['$$this.status', 'failed'] }
              }
            }
          }
        }
      },
      { $sort: { created_at: -1 } }
    ]);
    
    res.json(campaigns);
  } catch (error) {
    console.error('Error fetching campaigns:', error);
    res.status(500).json({ error: error.message });
  }
});

// 5. Create and dispatch a campaign
app.post('/api/campaigns', async (req, res) => {
  const { name, segment_query_desc, filters, message_template, channel } = req.body;
  
  if (!name || !message_template || !channel) {
    return res.status(400).json({ error: 'Missing required campaign parameters' });
  }

  const { Customer, Campaign, MessageLog } = await getDb();
  
  try {
    // 1. Get targeted customers based on filters
    const pipeline = await buildCustomerAggregation(filters);
    const audience = await Customer.aggregate(pipeline);
    
    if (audience.length === 0) {
      return res.status(422).json({ error: 'No customers found matching this segment description.' });
    }

    // 2. Insert Campaign in database
    const campaign = await Campaign.create({
      name,
      segment_query_desc: segment_query_desc || 'Custom Segment',
      message_template,
      channel,
      status: 'sending'
    });

    // Broadcast new campaign event
    broadcast('campaign_created', campaign);

    // 3. Setup dispatch jobs
    const dispatchPromises = audience.map(async (customer) => {
      const messageId = `msg_${crypto.randomUUID()}`;
      
      // Personalize message body
      const personalizedBody = message_template
        .replace(/\{\{first_name\}\}/g, customer.first_name)
        .replace(/\{\{last_name\}\}/g, customer.last_name);
        
      const recipient = channel === 'email' ? customer.email : customer.phone;

      // Log the outgoing message inside database
      const log = await MessageLog.create({
        _id: messageId,
        campaign_id: campaign._id,
        customer_id: customer._id,
        recipient,
        channel,
        status: 'sent',
        last_updated: new Date()
      });

      // Broadcast log creation status
      broadcast('log_updated', {
        id: messageId,
        campaign_id: campaign._id,
        customer_id: customer._id,
        recipient,
        channel,
        status: 'sent',
        first_name: customer.first_name,
        last_name: customer.last_name,
        last_updated: log.last_updated
      });

      // Call Channel Service Send API
      const callbackUrl = `http://localhost:${PORT}/api/webhooks/channel-callback`;
      
      try {
        await axios.post(`${CHANNEL_SERVICE_URL}/api/send`, {
          messageId,
          campaignId: campaign._id,
          recipient,
          channel,
          body: personalizedBody,
          callbackUrl
        });
      } catch (err) {
        console.error(`[Dispatcher] Failed to connect to channel-service for message: ${messageId}`, err.message);
        const updatedLog = await MessageLog.findByIdAndUpdate(
          messageId,
          { status: 'failed', error_reason: 'Unable to reach delivery gateway service', last_updated: new Date() },
          { new: true }
        );
        
        broadcast('log_updated', {
          id: messageId,
          campaign_id: campaign._id,
          customer_id: customer._id,
          recipient,
          channel,
          status: 'failed',
          first_name: customer.first_name,
          last_name: customer.last_name,
          error_reason: 'Unable to reach delivery gateway service',
          last_updated: updatedLog.last_updated
        });
      }
    });

    // Run dispatches in background
    Promise.all(dispatchPromises).then(async () => {
      const updatedCampaign = await Campaign.findByIdAndUpdate(
        campaign._id,
        { status: 'completed' },
        { new: true }
      );
      
      broadcast('campaign_updated', updatedCampaign);
      console.log(`[Dispatcher] Campaign ${campaign._id} dispatch complete.`);
    });

    res.status(202).json({
      success: true,
      campaignId: campaign._id,
      audienceCount: audience.length,
      status: 'dispatching'
    });

  } catch (error) {
    console.error('Error creating campaign:', error);
    res.status(500).json({ error: error.message });
  }
});

// 6. Get single campaign details and funnel data
app.get('/api/campaigns/:id', async (req, res) => {
  const { id } = req.params;
  
  try {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid campaign ID' });
    }
    
    const { Campaign, MessageLog, Order } = await getDb();
    
    const campaign = await Campaign.findById(id);
    if (!campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }
    
    const logs = await MessageLog.find({ campaign_id: id })
      .populate('customer_id', 'first_name last_name')
      .lean();

    const orders = await Order.find({ campaign_id: id })
      .populate('customer_id', 'first_name last_name')
      .lean();

    // Map logs to structure matching SQL output
    const mappedLogs = logs.map(l => ({
      id: l._id,
      customer_id: l.customer_id ? l.customer_id._id : null,
      recipient: l.recipient,
      channel: l.channel,
      status: l.status,
      error_reason: l.error_reason,
      last_updated: l.last_updated,
      first_name: l.customer_id ? l.customer_id.first_name : '',
      last_name: l.customer_id ? l.customer_id.last_name : ''
    }));

    const mappedOrders = orders.map(o => ({
      id: o._id,
      customer_id: o.customer_id ? o.customer_id._id : null,
      first_name: o.customer_id ? o.customer_id.first_name : '',
      last_name: o.customer_id ? o.customer_id.last_name : '',
      amount: o.amount,
      purchase_date: o.purchase_date,
      status: o.status
    }));

    // Calculate aggregated metrics
    const stats = {
      sent: 0,
      delivered: 0,
      opened: 0,
      clicked: 0,
      converted: 0,
      failed: 0,
      revenue: 0
    };

    mappedLogs.forEach(log => {
      stats.sent++;
      if (log.status === 'delivered') stats.delivered++;
      else if (log.status === 'opened') {
        stats.delivered++;
        stats.opened++;
      } else if (log.status === 'clicked') {
        stats.delivered++;
        stats.opened++;
        stats.clicked++;
      } else if (log.status === 'converted') {
        stats.delivered++;
        stats.opened++;
        stats.clicked++;
        stats.converted++;
      } else if (log.status === 'failed') stats.failed++;
    });

    stats.revenue = mappedOrders.reduce((sum, o) => sum + (o.amount || 0), 0);
    stats.converted = mappedOrders.length;

    res.json({
      campaign,
      stats,
      logs: mappedLogs,
      orders: mappedOrders
    });
  } catch (error) {
    console.error('Error fetching campaign details:', error);
    res.status(500).json({ error: error.message });
  }
});

// 7. Webhook callback from Channel Service
app.post('/api/webhooks/channel-callback', async (req, res) => {
  const { messageId, campaignId, recipient, channel, status, reason, timestamp } = req.body;
  
  if (!messageId || !status) {
    return res.status(400).json({ error: 'Missing messageId or status' });
  }

  const { MessageLog, Order } = await getDb();
  
  try {
    const updateTime = timestamp ? new Date(timestamp) : new Date();
    
    // Check if message log exists
    const currentLog = await MessageLog.findById(messageId).populate('customer_id', 'first_name last_name');
    if (!currentLog) {
      return res.status(404).json({ error: 'Message log not found' });
    }

    const statusPriority = {
      'failed': 0,
      'sent': 1,
      'delivered': 2,
      'opened': 3,
      'clicked': 4,
      'converted': 5
    };

    const currentPriority = statusPriority[currentLog.status] || 0;
    const incomingPriority = statusPriority[status] || 0;

    if (incomingPriority > currentPriority || status === 'failed') {
      const updatedLog = await MessageLog.findByIdAndUpdate(
        messageId,
        { status, error_reason: reason || null, last_updated: updateTime },
        { new: true }
      );
      
      console.log(`[Webhook] Message ${messageId} updated to ${status}`);

      // Handle Campaign Conversion Purchase Creation
      if (status === 'converted' && currentLog.status !== 'converted') {
        const customerId = currentLog.customer_id ? currentLog.customer_id._id : null;
        if (customerId) {
          await Order.create({
            customer_id: customerId,
            campaign_id: new mongoose.Types.ObjectId(campaignId),
            amount: req.body.amount || parseFloat((Math.random() * 100 + 15).toFixed(2)),
            purchase_date: new Date().toISOString().split('T')[0],
            status: 'completed'
          });
          console.log(`[Webhook] Attributed conversion order created for shopper ${customerId} under campaign ${campaignId}`);
        }
      }

      // Broadcast update
      broadcast('log_updated', {
        id: messageId,
        campaign_id: campaignId,
        customer_id: currentLog.customer_id ? currentLog.customer_id._id : null,
        recipient,
        channel,
        status,
        error_reason: reason || null,
        first_name: currentLog.customer_id ? currentLog.customer_id.first_name : '',
        last_name: currentLog.customer_id ? currentLog.customer_id.last_name : '',
        last_updated: updateTime
      });
    } else {
      console.log(`[Webhook] Ignored status update from ${currentLog.status} to ${status} for ${messageId} (out of order)`);
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Webhook processing error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Start server first, then initialize database asynchronously
server.listen(PORT, () => {
  console.log(`[CRM Backend] Running on http://localhost:${PORT}`);
  initDb().catch(err => {
    console.error('[CRM Backend] Failed to initialize database:', err);
  });
});
