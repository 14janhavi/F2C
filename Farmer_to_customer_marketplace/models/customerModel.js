const db = require('../config/db');

const Customer = {
  create: (name, email, phone, password, address, callback) => {
    const query = 'INSERT INTO customers (name, email, phone, password, address) VALUES (?, ?, ?, ?, ?)';
    db.query(query, [name, email, phone, password, address], callback);
  },

  findByEmail: (email, callback) => {
    db.query('SELECT * FROM customers WHERE email = ?', [email], callback);
  }
};

module.exports = Customer;
