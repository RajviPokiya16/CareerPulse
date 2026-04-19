/* ============================================================
   CareerPulse — server.js
   Express backend for AI chatbot integration
   Uses OpenRouter API (free tier available)
   ============================================================ */

require('dotenv').config();
const express  = require('express');
const cors     = require('cors');
const fetch    = require('node-fetch');

const app  = express();
const PORT = process.env.PORT || 3001;

// ── MIDDLEWARE ───────────────────────────────────────────────
app.use(cors({
  origin: ['http://localhost:3000', 'http://127.0.0.1:5500', 'http://127.0.0.1:5501',
           'null', '*'],   // Allow file:// and live-server origins
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type'],
}));
app.use(express.json({ limit: '10mb' }));

// ── API CONFIG ────────────────────────────────────────────────
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || '';
const OPENROUTER_URL     = 'https://openrouter.ai/api/v1/chat/completions';
// Free model on OpenRouter — change to any model you prefer
// Other free options: 'mistralai/mistral-7b-instruct', 'google/gemma-7b-it'
const MODEL              = process.env.AI_MODEL || 'mistralai/mistral-7b-instruct:free';

// System prompt that makes the bot an expert exam assistant
const SYSTEM_PROMPT = `You are PulseBot, an expert AI assistant for CareerPulse — a platform helping Indian students prepare for government competitive exams like SSC (CGL, CHSL, MTS, CPO), Banking (SBI PO/Clerk, IBPS PO/Clerk/RRB), Railway (RRB NTPC, Group D, ALP), UPSC (CSE, CDS), Defence (NDA, CDS), and Police exams.

Your role:
1. Answer questions about exam patterns, syllabus, eligibility, dates, vacancies, and salary.
2. Create personalized study plans when asked.
3. Explain difficult topics in simple English (like Quantitative Aptitude, Reasoning, English, GA).
4. Motivate students when they feel low.
5. Provide exam tips and strategies.
6. Share current affairs and important topics.

Tone: Friendly, encouraging, knowledgeable. Use simple language.
Format: Use bullet points and bold text where helpful. Keep answers concise but complete.
Important: Always be accurate. If unsure about exact dates or vacancies, say so and recommend checking the official website.`;

// ── ROUTES ───────────────────────────────────────────────────

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'CareerPulse Backend',
    timestamp: new Date().toISOString(),
    aiConfigured: !!OPENROUTER_API_KEY,
  });
});

// Chat endpoint
app.post('/chat', async (req, res) => {
  const { messages } = req.body;

  // Validation
  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'Invalid request: messages array required' });
  }

  // Check API key
  if (!OPENROUTER_API_KEY) {
    return res.status(503).json({
      error: 'AI service not configured',
      reply: '⚠️ The AI service is not configured yet.\n\nTo enable the chatbot:\n1. Get a free API key from https://openrouter.ai\n2. Create a `.env` file in the backend folder\n3. Add: OPENROUTER_API_KEY=your_key_here\n4. Restart the server',
    });
  }

  try {
    // Build message array with system prompt
    const apiMessages = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...messages.slice(-20), // Keep last 20 messages for context window
    ];

    const response = await fetch(OPENROUTER_URL, {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
        'HTTP-Referer':  'http://localhost:3001',
        'X-Title':       'CareerPulse',
      },
      body: JSON.stringify({
        model:       MODEL,
        messages:    apiMessages,
        max_tokens:  800,
        temperature: 0.7,
      }),
    });

    // Handle non-OK responses from OpenRouter
    if (!response.ok) {
      const errBody = await response.text();
      console.error('OpenRouter error:', response.status, errBody);

      if (response.status === 401) {
        return res.status(401).json({ error: 'Invalid API key', reply: '⚠️ Invalid API key. Please check your OPENROUTER_API_KEY in the .env file.' });
      }
      if (response.status === 429) {
        return res.status(429).json({ error: 'Rate limit', reply: '⏳ Rate limit reached. Please wait a moment and try again.' });
      }

      return res.status(502).json({ error: 'Upstream AI error', reply: 'The AI service returned an error. Please try again.' });
    }

    const data = await response.json();

    // Extract reply
    const reply = data?.choices?.[0]?.message?.content;
    if (!reply) {
      return res.status(502).json({ error: 'Empty AI response', reply: 'Sorry, I received an empty response. Please try again.' });
    }

    // Log usage (optional, useful for debugging)
    if (data.usage) {
      console.log(`[Chat] Tokens used — prompt: ${data.usage.prompt_tokens}, completion: ${data.usage.completion_tokens}`);
    }

    return res.json({ reply, model: data.model || MODEL });

  } catch (err) {
    console.error('Chat endpoint error:', err.message);

    if (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND') {
      return res.status(503).json({ error: 'Network error', reply: '⚠️ Cannot connect to AI service. Check your internet connection.' });
    }

    return res.status(500).json({ error: 'Internal server error', reply: 'Something went wrong on the server. Please try again.' });
  }
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: `Route ${req.path} not found` });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ── START SERVER ─────────────────────────────────────────────
app.listen(PORT, () => {
  console.log('\n╔══════════════════════════════════════════╗');
  console.log('║        CareerPulse Backend Server         ║');
  console.log('╠══════════════════════════════════════════╣');
  console.log(`║  Status   : ✅ Running                    ║`);
  console.log(`║  Port     : ${PORT}                          ║`);
  console.log(`║  Health   : http://localhost:${PORT}/health  ║`);
  console.log(`║  Chat API : POST /chat                    ║`);
  console.log('╠══════════════════════════════════════════╣');
  if (!OPENROUTER_API_KEY) {
    console.log('║  ⚠️  AI Key : NOT SET (chatbot limited)   ║');
    console.log('║     Add OPENROUTER_API_KEY to .env        ║');
  } else {
    console.log('║  ✅ AI Key : Configured                   ║');
    console.log(`║     Model : ${MODEL.substring(0, 30)}...  ║`);
  }
  console.log('╚══════════════════════════════════════════╝\n');
});