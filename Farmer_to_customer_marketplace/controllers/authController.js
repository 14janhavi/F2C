const crypto = require('crypto');
const authService = require('../services/authService');
const sendEmail = require('../utils/sendEmail');
const bcrypt = require('bcrypt');

exports.forgotPassword = async (req, res) => {
    const { email } = req.body;

    const user = await authService.findUserByEmail(email);
    if (!user) return res.json({ message: "Email does not exist!" });

    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 3600000); // valid for 1 hour

    await authService.storeResetToken(email, token, expiresAt);

    const resetLink = `http://localhost:5000/auth/reset-password/${token}`;

    await sendEmail(
        email,
        "Password Reset Request",
        `Click the link to reset your password: ${resetLink}`
    );

    res.json({ message: "Password reset link sent to email!" });
};

exports.showResetPage = async (req, res) => {
    const { token } = req.params;

    const record = await authService.findToken(token);
    if (!record) return res.send("Invalid or expired token");

    res.render("reset-password", { token });
};

exports.resetPassword = async (req, res) => {
    const { token } = req.params;
    const { password } = req.body;

    const record = await authService.findToken(token);
    if (!record) return res.send("Invalid or expired token");

    const hashed = await bcrypt.hash(password, 10);

    await authService.updatePassword(record.email, hashed);
    await authService.deleteToken(token);

    res.send("Password successfully reset!");
};
