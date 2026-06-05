const express = require("express");
const db = require("../config/db");
const ejs = require("ejs");
const pdf = require("html-pdf");
const path = require("path");

const router = express.Router();


// ================= CHECKOUT =================
router.post("/checkout", (req, res) => {

  if (!req.session.customer || !req.session.cart || req.session.cart.length === 0) {
    return res.redirect("/cart");
  }

  const customerId = req.session.customer.id;
  const cart = req.session.cart;

  const totalAmount = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  db.query(
    "INSERT INTO orders (customer_id, total_price) VALUES (?, ?)",
    [customerId, totalPrice],
    (err, result) => {

      if (err) {
        console.error(err);
        return res.status(500).send("Order creation failed");
      }

      const orderId = result.insertId;

      const orderItems = cart.map(item => [
        orderId,
        item.id,
        item.quantity,
        item.price
      ]);

      db.query(
        "INSERT INTO order_items (order_id, product_id, quantity, price) VALUES ?",
        [orderItems],
        (err) => {

          if (err) {
            console.error(err);
            return res.status(500).send("Order items failed");
          }

          req.session.cart = [];

          res.redirect(`/orders/success/${orderId}`);

        }
      );

    }
  );

});


// ================= SUCCESS PAGE =================
router.get("/orders/success/:id", (req, res) => {

  const orderId = req.params.id;

  res.render("thank_you", { orderId });

});


// ================= ORDER DETAILS =================
router.get("/orders/:id", (req, res) => {

  const orderId = req.params.id;

  const query = `
  SELECT 
  o.id,
  o.total_amount,
  o.created_at,
  p.name AS product_name,
  f.name AS farmer_name,
  oi.quantity,
  oi.price
  FROM orders o
  JOIN order_items oi ON o.id = oi.order_id
  JOIN products p ON oi.product_id = p.id
  JOIN farmers f ON p.farmer_id = f.id
  WHERE o.id = ?
  `;

  db.query(query, [orderId], (err, results) => {

    if (err) {
      console.error(err);
      return res.status(500).send("Internal Server Error");
    }

    if (results.length === 0) {
      return res.status(404).send("Order not found");
    }

    const order = results[0];

    const reviewQuery = `
      SELECT rating, review
      FROM reviews
      WHERE order_id = ?
      LIMIT 1
    `;

    db.query(reviewQuery, [orderId], (reviewErr, reviewResults) => {

      if (reviewErr) {
        console.error(reviewErr);
        return res.status(500).send("Review error");
      }

      if (reviewResults.length > 0) {
        order.review_rating = reviewResults[0].rating;
        order.review_text = reviewResults[0].review;
      }

      const showThanks = req.session.reviewSubmitted || false;
      req.session.reviewSubmitted = false;

      res.render("order_details", { order, showThanks });

    });

  });

});


// ================= DOWNLOAD INVOICE =================
router.get("/orders/invoice/:id", (req, res) => {

  const orderId = req.params.id;

  const orderQuery = `
SELECT o.id AS order_id,
       o.total_price,
       o.created_at,
       c.name AS customer_name
FROM orders o
JOIN customers c ON o.customer_id = c.id
WHERE o.id = ?
`;

  const orderItemsQuery = `
    SELECT p.name,
           oi.quantity AS qty,
           oi.price
    FROM order_items oi
    JOIN products p ON oi.product_id = p.id
    WHERE oi.order_id = ?
  `;

  db.query(orderQuery, [orderId], (err, orderResults) => {

    if (err || orderResults.length === 0) {
      console.error(err);
      return res.status(500).send("Order not found");
    }

    const order = orderResults[0];

    db.query(orderItemsQuery, [orderId], (itemErr, itemResults) => {

      if (itemErr) {
        console.error(itemErr);
        return res.status(500).send("Error fetching order items");
      }

      ejs.renderFile(
        path.join(__dirname, "../views/invoices/my-invoice-template.ejs"),
        {
          order: {
            id: order.order_id,
            customer_name: order.customer_name,
            created_at: new Date(order.created_at).toLocaleDateString(),
            total_price: order.total_price
          },
          items: itemResults
        },
        (renderErr, html) => {

          if (renderErr) {
            console.error(renderErr);
            return res.status(500).send("Invoice render error");
          }

          pdf.create(html).toBuffer((pdfErr, buffer) => {

            if (pdfErr) {
              console.error(pdfErr);
              return res.status(500).send("PDF generation failed");
            }

            res.setHeader(
              "Content-Disposition",
              `attachment; filename=invoice_${orderId}.pdf`
            );

            res.setHeader("Content-Type", "application/pdf");

            res.send(buffer);

          });

        }
      );

    });

  });

});

router.get("/invoice/latest", (req, res) => {

  if (!req.session.customer) {
    return res.redirect("/login");
  }

  const customerId = req.session.customer.id;

  const query = `
    SELECT id 
    FROM orders 
    WHERE customer_id = ? 
    ORDER BY created_at DESC 
    LIMIT 1
  `;

  db.query(query, [customerId], (err, result) => {

    if (err) {
      console.error(err);
      return res.status(500).send("Database Error");
    }

    if (result.length === 0) {
      return res.send("No invoices found.");
    }

    const latestOrderId = result[0].id;

    res.redirect(`/orders/invoice/${latestOrderId}`);

  });

});
// ================= TRACK ORDERS =================
router.get("/track-orders", (req, res) => {

  if (!req.session.customer) {
    return res.redirect("/login");
  }

  const customerId = req.session.customer.id;

  const query = `
SELECT 
o.id,
o.total_price,
o.created_at,
o.quantity,
o.delivery_status,
p.name AS product_name
FROM orders o
JOIN products p ON o.product_id = p.id
WHERE o.customer_id = ?
ORDER BY o.created_at DESC
`;

  db.query(query, [customerId], (err, results) => {

    if (err) {
      console.error(err);
      return res.status(500).send("Server error");
    }

    res.render("track-orders", { orders: results });

  });

});


module.exports = router;