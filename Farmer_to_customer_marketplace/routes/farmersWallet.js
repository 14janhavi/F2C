const express = require("express");
const router = express.Router();
const db = require("../config/db");
const { sendEmail } = require("../services/emailServices");

console.log("✅ farmersWallet router loaded");

// ================= DEBUG =================
router.use((req, res, next) => {
  if (req.path.startsWith("/wallet")) {
    console.log("➡ farmersWallet route hit:", req.method, req.originalUrl);
  }
  next();
});

// ================= AUTH CHECK =================
const isFarmerAuthenticated = (req, res, next) => {
  if (!req.session.farmer) {
    return res.redirect("/farmers/login");
  }
  next();
};

// ================= GET WALLET =================
router.get("/wallet", isFarmerAuthenticated, (req, res) => {

  const farmer = req.session.farmer;
  const farmerId = farmer.id;

  db.query(
    "SELECT * FROM wallets WHERE farmer_id = ?",
    [farmerId],
    (err, walletResults) => {

      if (err || walletResults.length === 0) {
        console.error("Wallet fetch error:", err);

        return res.render("wallet", {
          error: "Could not load wallet",
          success: "",
          farmer: null,
          wallet: null,
          bank_details: null,
          transactions: []
        });
      }

      const wallet = walletResults[0];
      req.session.farmer.wallet_balance = wallet.balance;

      db.query(
        "SELECT * FROM bank_details WHERE farmer_id = ?",
        [farmerId],
        (err, bankResults) => {

          if (err) {
            console.error("Bank details error:", err);

            return res.render("wallet", {
              error: "Could not load bank details",
              success: "",
              farmer,
              wallet,
              bank_details: null,
              transactions: []
            });
          }

          const bank_details = bankResults[0] || null;

          db.query(
            "SELECT * FROM transactions WHERE farmer_id = ? ORDER BY date DESC",
            [farmerId],
            (err, txns) => {

              if (err) {
                console.error("Transaction fetch error:", err);

                return res.render("wallet", {
                  error: "Could not fetch transactions",
                  success: "",
                  farmer,
                  wallet,
                  bank_details,
                  transactions: []
                });
              }

              res.render("wallet", {
                error: req.flash("error"),
                success: req.flash("success"),
                farmer,
                wallet,
                bank_details,
                transactions: txns
              });

            }
          );
        }
      );
    }
  );
});

// ================= WITHDRAW MONEY =================
// ================= WITHDRAW MONEY =================
router.post("/wallet/withdraw", isFarmerAuthenticated, async (req, res) => {

  console.log("💰 Withdraw route triggered");

  const farmerId = req.session.farmer.id;
  const amount = parseFloat(req.body.amount);

  console.log("Farmer ID:", farmerId);
  console.log("Amount:", amount);

  if (isNaN(amount) || amount <= 0) {
    req.flash("error", "Invalid withdrawal amount.");
    return res.redirect("/farmers/wallet");
  }

  try {

    // Check wallet balance
    const [walletRows] = await db.promise().query(
      "SELECT balance FROM wallets WHERE farmer_id = ?",
      [farmerId]
    );

    console.log("Wallet rows:", walletRows);

    if (walletRows.length === 0) {
      req.flash("error", "Wallet not found.");
      return res.redirect("/farmers/wallet");
    }

    const currentBalance = parseFloat(walletRows[0].balance);

    if (amount > currentBalance) {
      req.flash("error", "Insufficient wallet balance.");
      return res.redirect("/farmers/wallet");
    }

    // Update wallet
    const newBalance = currentBalance - amount;

    await db.promise().query(
      "UPDATE wallets SET balance = ? WHERE farmer_id = ?",
      [newBalance, farmerId]
    );

    // Save transaction
    await db.promise().query(
      "INSERT INTO transactions (farmer_id, type, amount, status, date) VALUES (?, 'withdraw', ?, 'pending', NOW())",
      [farmerId, amount]
    );

    console.log("Wallet updated successfully");

    // ================= SEND EMAIL =================

    const farmerEmail = req.session.farmer.email;
    const farmerName = req.session.farmer.name;

    console.log("Email from session:", farmerEmail);

    if (!farmerEmail) {
      console.log("❌ No email found in session");
    } else {

      try {

        await sendEmail(
          farmerEmail,
          "Withdrawal Request Submitted",
          `Hello ${farmerName},

Your withdrawal request has been submitted successfully.

Withdrawal Amount: ₹${amount}

Our team will process your request soon.

Thank you for using FarmConnect.`
        );

        console.log("✅ Withdrawal email sent");

      } catch (emailErr) {

        console.log("❌ Email error:", emailErr);

      }

    }

    req.flash("success", "Withdrawal request submitted successfully.");
    res.redirect("/farmers/wallet");

  } catch (err) {

    console.error("Withdrawal error:", err);

    req.flash("error", "Something went wrong.");
    res.redirect("/farmers/wallet");

  }

});

module.exports = router;