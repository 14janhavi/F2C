const express = require("express");
const router = express.Router();
const db = require("../config/db");
const { sendEmail } = require("../services/emailServices");

// ================= SUBMIT SUPPORT TICKET =================
router.post("/submit", (req, res) => {

    if (!req.session.farmer) {
        return res.json({ success:false, message:"Farmer not logged in" });
    }

    const farmerId = req.session.farmer.id;
    const farmerName = req.session.farmer.name;
    const farmerEmail = req.session.farmer.email;

    const { subject, message } = req.body;

    const sql = `
        INSERT INTO support_tickets (farmer_id, subject, message, status)
        VALUES (?, ?, ?, 'open')
    `;

    db.query(sql, [farmerId, subject, message], (err) => {

        if (err) {
            console.error(err);
            return res.json({ success:false, message:"Database error" });
        }

        // ================= SEND EMAIL TO ADMIN =================

        const adminEmail = "janhavijanorkar858@gmail.com";

        const emailSubject = "🚨 New Support Ticket from Farmer";

        const emailText = `
A farmer has submitted a support request.

Farmer Name: ${farmerName}
Farmer Email: ${farmerEmail}
Farmer ID: ${farmerId}

Subject:
${subject}

Message:
${message}

Please check the admin panel to respond.
`;

        sendEmail(adminEmail, emailSubject, emailText);

        res.json({ success:true });

    });

});


// ================= GET FARMER TICKETS =================
router.get("/my-tickets", (req, res) => {

    if (!req.session.farmer) {
        return res.json([]);
    }

    const farmerId = req.session.farmer.id;

    db.query(
        "SELECT * FROM support_tickets WHERE farmer_id=? ORDER BY created_at DESC",
        [farmerId],
        (err, results) => {

            if (err) {
                console.error(err);
                return res.json([]);
            }

            res.json(results);

        }
    );

});

module.exports = router;