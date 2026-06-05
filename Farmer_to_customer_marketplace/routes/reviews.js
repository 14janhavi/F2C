const express = require('express');
const router = express.Router();
const db = require('../config/db'); // adjust this path if your db config is elsewhere
const { ensureAuthenticated } = require('../middlewares/auth'); // if using auth middleware


// routes/reviews.js
router.post('/submit', ensureAuthenticated, (req, res) => {
    const { product_id, rating, review, order_id } = req.body;
    const customer_id = req.session.customer.id;

    const insertQuery = `
        INSERT INTO reviews (product_id, customer_id, order_id, rating, review)
        VALUES (?, ?, ?, ?, ?)
    `;

    db.query(insertQuery, [product_id, customer_id, order_id, rating, review], (err, result) => {
        if (err) {
            console.error('Error inserting review:', err);
            return res.status(500).send('Error submitting review.');
        }

        const updateOrder = `UPDATE orders SET reviewed = 1 WHERE id = ?`;
        db.query(updateOrder, [order_id], () => {
            // Flash message using session
            req.session.reviewSubmitted = true;
            res.redirect(`/orders/${order_id}`);
        });
    });
});


module.exports = router;