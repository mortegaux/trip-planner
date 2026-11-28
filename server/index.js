const express = require('express');
const cors = require('cors');
const axios = require('axios');
const auth = require('./auth');

const app = express();
const port = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

if (!GEMINI_API_KEY) {
  console.error('ERROR: GEMINI_API_KEY environment variable is not set!');
}

// better-auth handler
app.all('/api/auth/*', async (req, res) => {
  try {
    const response = await auth.handler(req);
    return res.send(response);
  } catch (error) {
    console.error('Auth Error:', error);
    res.status(500).json({ error: 'Internal Auth Error' });
  }
});

app.post('/api/generate', async (req, res) => {
  try {
    const { prompt, systemInstruction } = req.body;

    const response = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-pro:generateContent?key=${GEMINI_API_KEY}`,
      {
        contents: [{
          role: 'user',
          parts: [{ text: `${systemInstruction}\\n\\nUser Request:\\n${prompt}` }]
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

app.listen(port, () => {
  console.log(`AI Proxy running on port ${port}`);
});
