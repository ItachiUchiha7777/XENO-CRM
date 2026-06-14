const mongoose = require('mongoose');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/xeno_crm';

// Define schemas
const customerSchema = new mongoose.Schema({
  first_name: { type: String, required: true },
  last_name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  phone: { type: String, required: true },
  city: { type: String },
  created_at: { type: Date, default: Date.now }
}, {
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

const orderSchema = new mongoose.Schema({
  customer_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
  campaign_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign' },
  amount: { type: Number, required: true },
  purchase_date: { type: String, required: true }, // 'YYYY-MM-DD'
  status: { type: String, required: true }
}, {
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

const campaignSchema = new mongoose.Schema({
  name: { type: String, required: true },
  segment_query_desc: { type: String, required: true },
  message_template: { type: String, required: true },
  channel: { type: String, required: true },
  status: { type: String, default: 'draft' },
  created_at: { type: Date, default: Date.now }
}, {
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

const messageLogSchema = new mongoose.Schema({
  _id: { type: String, required: true }, // msg_UUID custom generated ID
  campaign_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', required: true },
  customer_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
  recipient: { type: String, required: true },
  channel: { type: String, required: true },
  status: { type: String, required: true },
  error_reason: { type: String },
  last_updated: { type: Date, default: Date.now }
}, {
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Models
const Customer = mongoose.models.Customer || mongoose.model('Customer', customerSchema);
const Order = mongoose.models.Order || mongoose.model('Order', orderSchema);
const Campaign = mongoose.models.Campaign || mongoose.model('Campaign', campaignSchema);
const MessageLog = mongoose.models.MessageLog || mongoose.model('MessageLog', messageLogSchema);

let isConnected = false;
let mongodServer = null;

async function getDb() {
  if (!isConnected) {
    const connectionUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/xeno_crm';
    try {
      console.log(`[CRM DB] Attempting to connect to MongoDB URI: ${connectionUri}...`);
      await mongoose.connect(connectionUri, {
        serverSelectionTimeoutMS: 3000
      });
      isConnected = true;
      console.log('[CRM DB] Connected to MongoDB via Mongoose');
    } catch (err) {
      console.error(`[CRM DB] MongoDB connection failed: ${err.message}`);
      console.log('[CRM DB] Falling back to local in-memory MongoDB server (MongoMemoryServer)...');
      
      const { MongoMemoryServer } = require('mongodb-memory-server');
      mongodServer = await MongoMemoryServer.create({
        binary: {
          version: '6.0.14'
        }
      });
      const memoryUri = mongodServer.getUri();
      console.log(`[CRM DB] In-memory MongoDB started at: ${memoryUri}`);
      
      await mongoose.connect(memoryUri);
      isConnected = true;
      console.log('[CRM DB] Connected to in-memory MongoDB successfully!');
    }
  }
  return { Customer, Order, Campaign, MessageLog };
}

async function initDb() {
  await getDb();

  // Check if seeding is required
  const customerCount = await Customer.countDocuments();
  if (customerCount === 0) {
    console.log('[CRM DB] Seeding database with 100 mock customers and orders...');
    await seedDatabase();
    console.log('[CRM DB] Database seeded successfully!');
  } else {
    console.log('[CRM DB] Database connection verified. Data exists.');
  }
}

async function seedDatabase() {
  const firstNames = [
    'Aarav', 'Ananya', 'Vivaan', 'Diya', 'Aditya', 'Ishaan', 'Meera', 'Rohan', 'Neha', 'Kabir',
    'Liam', 'Olivia', 'Noah', 'Emma', 'Oliver', 'Ava', 'Elijah', 'Charlotte', 'William', 'Sophia',
    'James', 'Amelia', 'Benjamin', 'Isabella', 'Lucas', 'Mia', 'Henry', 'Evelyn', 'Alexander', 'Harper',
    'John', 'Sarah', 'Michael', 'David', 'Jessica', 'Robert', 'Karen', 'Daniel', 'Emily', 'James'
  ];
  const lastNames = [
    'Sharma', 'Verma', 'Patel', 'Gupta', 'Mehta', 'Reddy', 'Rao', 'Singh', 'Sen', 'Joshi',
    'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Rodriguez', 'Martinez',
    'Hernandez', 'Lopez', 'Gonzalez', 'Wilson', 'Anderson', 'Thomas', 'Taylor', 'Moore', 'Jackson', 'Martin',
    'Lee', 'Perez', 'Thompson', 'White', 'Harris', 'Sanchez', 'Clark', 'Ramirez', 'Lewis', 'Robinson'
  ];
  const cities = ['New York', 'Mumbai', 'London', 'San Francisco', 'Bengaluru', 'Delhi', 'Chicago', 'Los Angeles', 'Seattle', 'Boston', 'Austin', 'Toronto'];
  const emailDomains = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com', 'protonmail.com'];

  const customerDocs = [];
  for (let i = 0; i < 100; i++) {
    const fn = firstNames[Math.floor(Math.random() * firstNames.length)];
    const ln = lastNames[Math.floor(Math.random() * lastNames.length)];
    const city = cities[Math.floor(Math.random() * cities.length)];
    const email = `${fn.toLowerCase()}.${ln.toLowerCase()}.${i + 1}@${emailDomains[Math.floor(Math.random() * emailDomains.length)]}`;
    const phone = `+1${Math.floor(1000000000 + Math.random() * 9000000000)}`;

    const regDaysAgo = Math.floor(Math.random() * 180);
    const regDate = new Date();
    regDate.setDate(regDate.getDate() - regDaysAgo);

    customerDocs.push({
      first_name: fn,
      last_name: ln,
      email,
      phone,
      city,
      created_at: regDate
    });
  }

  // Insert all customers
  const createdCustomers = await Customer.insertMany(customerDocs);

  const orderDocs = [];
  const today = new Date();

  for (let i = 0; i < createdCustomers.length; i++) {
    const customer = createdCustomers[i];
    let orderCount = 0;
    let minDaysAgo = 0;
    let maxDaysAgo = 120;

    if (i < 20) {
      orderCount = Math.floor(Math.random() * 5) + 4; // 4 to 8
      minDaysAgo = 1;
      maxDaysAgo = 20;
    } else if (i < 50) {
      orderCount = Math.floor(Math.random() * 3) + 1; // 1 to 3
      minDaysAgo = 35;
      maxDaysAgo = 120;
    } else if (i < 80) {
      orderCount = 1;
      minDaysAgo = 60;
      maxDaysAgo = 150;
    } else {
      orderCount = 0;
    }

    for (let o = 0; o < orderCount; o++) {
      const daysAgo = Math.floor(Math.random() * (maxDaysAgo - minDaysAgo)) + minDaysAgo;
      const orderDate = new Date();
      orderDate.setDate(today.getDate() - daysAgo);

      const amount = parseFloat((Math.random() * 235 + 15).toFixed(2));
      const status = Math.random() < 0.05 ? 'returned' : 'completed';

      orderDocs.push({
        customer_id: customer._id,
        amount,
        purchase_date: orderDate.toISOString().split('T')[0],
        status
      });
    }
  }

  // Insert all orders
  await Order.insertMany(orderDocs);
}

module.exports = {
  getDb,
  initDb,
  Customer,
  Order,
  Campaign,
  MessageLog
};
