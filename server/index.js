const express = require('express');
const cors = require('cors');
const axios = require('axios');
const auth = require('./auth');
const { toNodeHandler, fromNodeHeaders } = require('better-auth/node');
const { createSyncRouter } = require('./sync');

const app = express();
const port = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '50mb' }));

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

if (!GEMINI_API_KEY) {
  console.error('ERROR: GEMINI_API_KEY environment variable is not set!');
}

// better-auth handler using toNodeHandler(auth)
app.all(['/api/auth/*', '/auth/*'], toNodeHandler(auth));

// Better-Auth middleware to protect endpoints
const requireAuth = async (req, res, next) => {
  try {
    const headers = fromNodeHeaders ? fromNodeHeaders(req.headers) : req.headers;
    const session = await auth.api.getSession({
      headers,
    });
    if (!session || !session.user) {
      return res.status(401).json({ error: 'Unauthorized: Authentication required' });
    }
    req.user = session.user;
    req.session = session.session;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error.message);
    return res.status(401).json({ error: 'Unauthorized: Invalid or missing session' });
  }
};

// Sync Engine routes - using the SQLite DB from auth
const syncRouter = createSyncRouter({ db: auth.db, auth });
app.use('/api/sync', syncRouter);
app.use('/sync', syncRouter);

app.post(['/api/generate', '/generate'], requireAuth, async (req, res) => {
  try {
    const { prompt, systemInstruction } = req.body;

    const response = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-pro:generateContent?key=${GEMINI_API_KEY}`,
      {
        contents: [{
          role: 'user',
          parts: [{ text: `${systemInstruction}\n\nUser Request:\n${prompt}` }]
        }],
        generationConfig: {
          responseMimeType: 'application/json',
        }
      },
      {
        headers: { 'Content-Type': 'application/json' }
      }
    );

    res.json(response.data);
  } catch (error) {
    console.error('Proxy Error:', error.response?.data || error.message);
    res.status(error.response?.status || 500).json({
      error: error.response?.data || 'Internal Server Error'
    });
  }
});

app.get('/health', (req, res) => res.send('AI Proxy is healthy'));

if (require.main === module) {
  app.listen(port, () => {
    console.log(`AI Proxy running on port ${port}`);
  });
}

module.exports = { app, requireAuth };
