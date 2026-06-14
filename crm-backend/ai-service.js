const { GoogleGenAI } = require('@google/genai');

/**
 * Parses a natural language campaign intent query
 * Returns: { explanation, filters, channel, message }
 */
async function processCampaignIntent(userInput) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey && apiKey.trim() !== '') {
    try {
      console.log('[AI Service] Key found. Executing Live Gemini LLM request...');
      return await callGeminiLLM(apiKey, userInput);
    } catch (error) {
      console.error('[AI Service] Gemini API failed, falling back to local NLP rules:', error.message);
      return executeLocalNLP(userInput);
    }
  } else {
    console.log('[AI Service] No Gemini API Key. Using offline Local NLP fallback.');
    return executeLocalNLP(userInput);
  }
}

async function callGeminiLLM(apiKey, userInput) {
  const ai = new GoogleGenAI({ apiKey });
  
  const systemInstruction = `
    You are an AI Campaign Copilot inside a marketing CRM.
    Your job is to translate a marketer's marketing goal or customer segment request into a structured JSON filter object, choose a messaging channel, and draft a high-converting message template.
    
    Database schema fields available:
    - customers: id, first_name, last_name, email, phone, city, created_at
    - orders: id, customer_id, amount, purchase_date, status ('completed', 'pending', 'returned')
    
    Available channels: 'whatsapp', 'email', 'sms', 'rcs'
    
    Variables available in messages: {{first_name}}
    
    Output JSON format EXACTLY matching this structure:
    {
      "explanation": "A user-friendly description of what segment you have filtered and why you chose the message/channel.",
      "filters": {
        "minTotalSpent": null | number (total sum spent by customer),
        "maxTotalSpent": null | number,
        "minOrders": null | number (total count of orders),
        "lastPurchaseDaysAgo": null | number (customers whose LAST purchase was at least X days ago),
        "recentPurchaseDaysAgo": null | number (customers whose LAST purchase was within the last X days),
        "city": null | string (exact city name match),
        "newCustomerDays": null | number (registered in the last X days)
      },
      "channel": "whatsapp" | "email" | "sms" | "rcs",
      "message": "The personalized message draft. Use {{first_name}}."
    }
  `;

  const prompt = `Analyze this campaign request and fill out the JSON schema.
  User Campaign Request: "${userInput}"`;

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
    config: {
      systemInstruction: systemInstruction,
      responseMimeType: 'application/json'
    }
  });

  const responseText = response.text;
  return JSON.parse(responseText);
}

function executeLocalNLP(userInput) {
  const input = userInput.toLowerCase();
  
  // Default values
  const filters = {
    minTotalSpent: null,
    maxTotalSpent: null,
    minOrders: null,
    lastPurchaseDaysAgo: null,
    recentPurchaseDaysAgo: null,
    city: null,
    newCustomerDays: null
  };
  
  let explanation = "Targeted segment based on your prompt details.";
  let channel = "whatsapp"; // Default high open rate
  let message = "Hi {{first_name}}, check out our new arrivals! Enjoy a special discount code tailored for you: XENO10";

  // Check for spend conditions
  const spendMoreMatch = input.match(/(?:spent|spend|amount|value)\s*(?:more than|>|over|above|\$)\s*\$?([0-9]+)/);
  if (spendMoreMatch) {
    filters.minTotalSpent = parseFloat(spendMoreMatch[1]);
  }
  const spendLessMatch = input.match(/(?:spent|spend|amount|value)\s*(?:less than|<|under|below)\s*\$?([0-9]+)/);
  if (spendLessMatch) {
    filters.maxTotalSpent = parseFloat(spendLessMatch[1]);
  }

  // Check for orders count
  const ordersMatch = input.match(/(?:at least|more than|>)?\s*([0-9]+)\s*(?:orders|purchases|buys|transactions)/);
  if (ordersMatch) {
    filters.minOrders = parseInt(ordersMatch[1], 10);
  }

  // Check for inactive / time-based conditions
  const inactiveMatch = input.match(/(?:inactive|haven't bought|not purchased|no order|last order)\s*(?:in|for|since)?\s*([0-9]+)\s*(?:days|weeks|months)/);
  if (inactiveMatch) {
    const value = parseInt(inactiveMatch[1], 10);
    const unit = input.includes('month') ? 30 : (input.includes('week') ? 7 : 1);
    filters.lastPurchaseDaysAgo = value * unit;
  } else if (input.includes('inactive') || input.includes('lost shoppers') || input.includes('churned')) {
    filters.lastPurchaseDaysAgo = 30; // default to 30 days
  }

  // Check for new customers
  if (input.includes('new customer') || input.includes('recent signup') || input.includes('registered recently')) {
    filters.newCustomerDays = 30;
  }

  // Check for cities
  const cities = ['new york', 'mumbai', 'london', 'san francisco', 'bengaluru', 'delhi', 'chicago', 'los angeles', 'seattle', 'boston', 'austin', 'toronto'];
  for (const c of cities) {
    if (input.includes(c)) {
      // Capitalize city
      filters.city = c.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      break;
    }
  }

  // Channel classification
  if (input.includes('email') || input.includes('mail')) {
    channel = 'email';
  } else if (input.includes('sms') || input.includes('text')) {
    channel = 'sms';
  } else if (input.includes('rcs')) {
    channel = 'rcs';
  } else if (input.includes('whatsapp') || input.includes('wa')) {
    channel = 'whatsapp';
  }

  // Adjust templates and explanation based on segment categorization
  if (filters.lastPurchaseDaysAgo) {
    explanation = `Targeting shoppers who haven't ordered in at least ${filters.lastPurchaseDaysAgo} days to re-engage them.`;
    if (channel === 'email') {
      message = `Subject: We miss you, {{first_name}}! ❤️\n\nHi {{first_name}},\n\nIt's been a while since you last shopped with us. We want to welcome you back with a special 15% discount on your next order.\n\nUse code: COMEBACK15 at checkout.\n\nBest,\nThe Team`;
    } else {
      message = `Hey {{first_name}}, we miss you! It's been a while. Grab 15% off your next purchase with code: COMEBACK15. Shop now: xeno.co/back`;
    }
  } else if (filters.minTotalSpent && filters.minTotalSpent >= 150) {
    explanation = `Filtering high-value VIP customers who spent more than $${filters.minTotalSpent} to offer exclusive rewards.`;
    if (channel === 'email') {
      message = `Subject: Exclusive VIP Early Access just for you, {{first_name}} 🌟\n\nHi {{first_name}},\n\nBecause you are one of our top customers, we are thrilled to grant you early access to our seasonal vault.\n\nUse code: VIPACCESS at checkout.\n\nBest,\nMarketing Team`;
    } else {
      message = `Hi {{first_name}}, as a VIP shopper, you get early access to our new drop! Use code VIPACCESS for 15% off. Click here: xeno.co/vip`;
    }
  } else if (filters.newCustomerDays) {
    explanation = `Targeting onboarding users who registered in the last ${filters.newCustomerDays} days to drive their first order.`;
    message = `Welcome to the family, {{first_name}}! We are excited to have you. Enjoy 10% off your very first purchase with code: HELLO10. Shop now: xeno.co/start`;
  } else {
    // Standard template
    if (channel === 'email') {
      message = `Subject: Special promotion inside, {{first_name}}! 🎁\n\nHi {{first_name}},\n\nCheck out our handpicked recommendations just for you. Get 10% off this weekend with code: XENO10.\n\nShop here: xeno.co/offers`;
    } else {
      message = `Hi {{first_name}}! Grab our latest weekend deals. Save 10% on checkout with code: XENO10. Visit xeno.co/deals`;
    }
  }

  return {
    explanation,
    filters,
    channel,
    message
  };
}

module.exports = {
  processCampaignIntent
};
