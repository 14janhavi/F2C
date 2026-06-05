// utils/cron.js
const cron = require('node-cron');
const db = require('../config/db'); // adjust to your DB config path

function startDeliveryStatusCron() {
  cron.schedule('* * * * *', () => {
    console.log('🕒 Running cron job to auto-update delivery status...');

    const step1 = `
      UPDATE orders
      SET delivery_status = 'Out for delivery'
      WHERE delivery_status = 'Placed'
      AND TIMESTAMPDIFF(MINUTE, created_at, NOW()) >= 1
    `;

    const step2 = `
      UPDATE orders
      SET delivery_status = 'Delivered'
      WHERE delivery_status = 'Out for delivery'
      AND TIMESTAMPDIFF(MINUTE, created_at, NOW()) >= 2
    `;

    db.query(step1, (err, result1) => {
      if (err) console.error('❌ Step 1 error:', err);
      else if (result1.affectedRows > 0) console.log(`✅ ${result1.affectedRows} orders moved to 'Out for delivery'`);
    });

    db.query(step2, (err, result2) => {
      if (err) console.error('❌ Step 2 error:', err);
      else if (result2.affectedRows > 0) console.log(`✅ ${result2.affectedRows} orders moved to 'Delivered'`);
    });
  });
}

module.exports = startDeliveryStatusCron;
