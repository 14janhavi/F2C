// routes/passwordRoutes.js
const express = require("express");
const router = express.Router();
const crypto = require("crypto");
const db = require("../config/db");
const { sendPasswordResetEmail } = require("../services/emailServices");

// ⭐ STEP 1 — User enters email → Send reset link
router.post("/forgot-password", (req, res) => {
  const email = req.body.email;

  // Generate token
  const token = crypto.randomBytes(32).toString("hex");
  const expiry = Date.now() + 10 * 60 * 1000; // 10 minutes

  // Save token in DB
  db.query(
    "UPDATE customers SET reset_token=?, reset_token_expiry=? WHERE email=?",
    [token, expiry, email],
    (err, result) => {
      if (err) return res.send("DB Error: " + err);
      if (result.affectedRows === 0)
        return res.send("Email not found!");

      const resetLink = `http://localhost:3000/reset-password/${token}`;
      
      // Send Email
      sendPasswordResetEmail(email, resetLink, (err) => {
        if (err) return res.send("Email error: " + err);
        res.send("Password reset link sent! Check your email.");
      });
    }
  );
});

// ⭐ STEP 2 — User clicks link → Reset page
router.get("/reset-password/:token", (req, res) => {
  const token = req.params.token;

  db.query(
    "SELECT * FROM customers WHERE reset_token=? AND reset_token_expiry > ?",
    [token, Date.now()],
    (err, result) => {
      if (err) return res.send("DB Error");
      if (result.length === 0) return res.send("Invalid or expired link");

      res.render("reset-password", { token });
    }
  );
});

// ⭐ STEP 3 — User submits new password
router.post("/reset-password", (req, res) => {
  const { token, password } = req.body;

  db.query(
    "UPDATE customers SET password=?, reset_token=NULL, reset_token_expiry=NULL WHERE reset_token=?",
    [password, token],
    (err, result) => {
      if (err) return res.send("DB Error");
      res.send("Password successfully updated!");
    }
  );
});

module.exports = router;
