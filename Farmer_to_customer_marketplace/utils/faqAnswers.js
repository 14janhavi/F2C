// utils/faqAnswers.js
const faqAnswers = [
    {
      keywords: ['withdraw', 'payment', 'bank', 'credited'],
      answer: "Withdrawals are credited to your registered bank account within 2-3 business days.",
    },
    {
      keywords: ['delivery', 'charges', 'shipping'],
      answer: "Delivery charges depend on distance and weight, shown before order confirmation.",
    },
    {
      keywords: ['list', 'product', 'sell', 'upload'],
      answer: "To list a product, go to your dashboard > 'Add Product' and fill the details.",
    },
    {
      keywords: ['support', 'contact'],
      answer: "You can contact our support at 1800-123-4567 or email farmercare@yourwebsite.com.",
    },
  ];
  
  function getCustomAnswer(userQuestion) {
    const lower = userQuestion.toLowerCase();
    for (const faq of faqAnswers) {
      if (faq.keywords.some(kw => lower.includes(kw))) {
        return faq.answer;
      }
    }
    return null;
  }
  
  module.exports = { getCustomAnswer };
  