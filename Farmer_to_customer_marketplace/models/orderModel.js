const db = require('../config/db');

const Order = {
  create: (customerId, totalAmount, callback) => {
    db.query('INSERT INTO orders (customer_id, total_amount) VALUES (?, ?)', 
      [customerId, totalAmount], 
      callback);
  }
};

module.exports = Order;
