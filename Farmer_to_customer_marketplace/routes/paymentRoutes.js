const express = require("express");
const Razorpay = require("razorpay");
const crypto = require("crypto");
const db = require("../config/db");
require("dotenv").config();

const router = express.Router();
const { sendEmail } = require('../services/emailServices');
// Razorpay Configuration
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

// Middleware
const isCustomerAuthenticated = (req, res, next) => {
  if (!req.session.customer) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  next();
};

// ----------------------------------------------------------------------
// ✅ CREATE ORDER — FIXED (NO DOUBLE MULTIPLY)
// ----------------------------------------------------------------------
router.post("/create-order",  async (req, res) => {
  try {
    let { amount, currency } = req.body;

    // ❗ FIX: DO NOT MULTIPLY AGAIN → FRONTEND ALREADY SENDING IN PAISE
    amount = Number(amount);

    const options = {
      amount,
      currency: currency || "INR",
      receipt: `order_${Date.now()}`,
      payment_capture: 1,
    };

    const order = await razorpay.orders.create(options);

    res.json({ success: true, order });

  } catch (error) {
    console.error("Error creating Razorpay order:", error);
    res.status(500).json({ success: false, message: "Payment order creation failed" });
  }
});

// ----------------------------------------------------------------------
// ✅ VERIFY PAYMENT + INSERT ORDERS + UPDATE WALLETS
// ----------------------------------------------------------------------
router.post("/verify-payment", isCustomerAuthenticated, async (req, res) => {
  try {

    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      delivery_method
    } = req.body;

    // Verify Razorpay signature
    const generatedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(razorpay_order_id + "|" + razorpay_payment_id)
      .digest("hex");

    if (generatedSignature !== razorpay_signature) {
      return res.status(400).json({ success: false, message: "Payment verification failed" });
    }

    const customerId = req.session.customer.id;

    // Fetch cart items
    db.query(
      `SELECT c.product_id, c.quantity, p.price, p.farmer_id
       FROM cart c
       JOIN products p ON c.product_id = p.id
       WHERE c.customer_id = ?`,
      [customerId],
      async (err, cart) => {

        if (err) return res.status(500).json({ success: false });

        if (!cart.length) {
          return res.status(400).json({ success: false, message: "Cart is empty" });
        }

        // Insert orders
        const orderPromises = cart.map((item) => {

          const total = item.price * item.quantity;

          return new Promise((resolve, reject) => {
            db.query(
              `INSERT INTO orders
               (customer_id, farmer_id, product_id, quantity, total_price, status, payment_status)
               VALUES (?, ?, ?, ?, ?, 'Completed', 'Paid')`,
              [customerId, item.farmer_id, item.product_id, item.quantity, total],
              (err, result) => err ? reject(err) : resolve(result)
            );
          });

        });

        const orderResults = await Promise.all(orderPromises);

// Save latest order id in session
req.session.lastOrderId = orderResults[0].insertId;
        // Calculate product total
        const productTotal = cart.reduce((sum, item) => {
          return sum + item.price * item.quantity;
        }, 0);

        // Calculate delivery charge
        let deliveryCharge = 0;

        if (delivery_method === "express") {
          deliveryCharge = 50;
        }

        const finalTotal = productTotal + deliveryCharge;

        // Email data
        const customerEmail = req.session.customer.email;
        const customerName = req.session.customer.name;

        const orderSummary = cart.map(item => {
          return `
Product ID: ${item.product_id}
Quantity: ${item.quantity}
Price: ₹${item.price}
----------------------`;
        }).join("\n");

        // Send email
        sendEmail(
          customerEmail,
          "Order Confirmation - Farmer Marketplace",
`Hello ${customerName},

Your order has been placed successfully.

Order Details
-----------------------
${orderSummary}

Product Total: ₹${productTotal}
Delivery Charge: ₹${deliveryCharge}
Final Amount Paid: ₹${finalTotal}

Thank you for shopping with Farmer Marketplace.`,
          (err, info) => {
            if (err) {
              console.log("Customer email error:", err);
            } else {
              console.log("Customer email sent:", info.response);
            }
          }
        );

        // Update farmer wallets
        const earnings = new Map();

        cart.forEach((item) => {
          const total = item.price * item.quantity;
          earnings.set(item.farmer_id, (earnings.get(item.farmer_id) || 0) + total);
        });

        const walletUpdates = Array.from(earnings).map(([farmerId, total]) => {

          return new Promise((resolve, reject) => {
            db.query(
              "UPDATE wallets SET balance = balance + ? WHERE farmer_id = ?",
              [total, farmerId],
              (err) => err ? reject(err) : resolve()
            );
          });

        });

        await Promise.all(walletUpdates);

        // Save payment record
        db.query(
          `INSERT INTO payments
           (order_id, farmer_id, customer_id, amount, status)
           VALUES (?, ?, ?, ?, 'completed')`,
          [razorpay_order_id, cart[0].farmer_id, customerId, finalTotal]
        );

        // Clear cart
        db.query("DELETE FROM cart WHERE customer_id = ?", [customerId]);

        res.json({ success: true });

      }
    );

  } catch (error) {

    console.error("Error in verify-payment:", error);
    res.status(500).json({ success: false, message: "Server Error" });

  }
});
// Latest Invoice Route
router.get("/orders/invoice/latest", async (req, res) => {
  try {

    const customerId = req.session.customer.id;

    const [orders] = await db.promise().query(
      `SELECT * FROM orders 
       WHERE customer_id = ? 
       ORDER BY created_at DESC 
       LIMIT 1`,
      [customerId]
    );

    if (orders.length === 0) {
      return res.send("No orders found.");
    }

    const order = orders[0];

    res.render("customer/invoice", { order });

  } catch (error) {
    console.error(error);
    res.status(500).send("Server Error");
  }
});
// ----------------------------------------------------------------------
// THANK YOU PAGE
// ----------------------------------------------------------------------
router.get("/thank-you", isCustomerAuthenticated, (req, res) => {

  const orderId = req.session.lastOrderId;

  res.render("thank_you", {
    customerName: req.session.customer.name,
    orderId: orderId
  });

});
module.exports = router;
