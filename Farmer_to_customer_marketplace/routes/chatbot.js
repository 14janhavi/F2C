const express = require('express');
const router = express.Router();
const axios = require('axios');
require("dotenv").config(); // Load environment variables
const { getCustomAnswer } = require('../utils/faqAnswers');

router.get('/', (req, res) => {
  res.render('chatbot', { response: null });
});


router.post('/ask', async (req, res) => {
  const question = req.body.question;

  const customAnswer = getCustomAnswer(question);
  if (customAnswer) {
    return res.render('chatbot', { response: customAnswer });
  }

  // fallback to Cohere AI
  try {
    const response = await axios.post(
      'https://api.cohere.ai/v1/chat',
      {
        message: question,
        model: 'command-r-plus',
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.COHERE_API_KEY}`,
          'Content-Type': 'application/json',
        },
      }
    );

    const answer = response.data.text || 'No reply';
    res.render('chatbot', { response: answer });

  } catch (error) {
    console.error('Cohere error:', error.response?.data || error.message);
    res.render('chatbot', { response: 'Failed to get a response from AI.' });
  }
});

module.exports = router;
