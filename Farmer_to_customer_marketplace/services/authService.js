const db = require("../config/db");  // your database connection

exports.findUserByEmail = async (email) => {
    const [rows] = await db.query("SELECT * FROM customers WHERE email = ?", [email]);
    return rows[0];
};

exports.storeResetToken = async (email, token, expiresAt) => {
    await db.query(
        "INSERT INTO password_reset_tokens (email, token, expires_at) VALUES (?, ?, ?)",
        [email, token, expiresAt]
    );
};

exports.findToken = async (token) => {
    const [rows] = await db.query(
        "SELECT * FROM password_reset_tokens WHERE token = ? AND expires_at > NOW()",
        [token]
    );
    return rows[0];
};

exports.updatePassword = async (email, hashedPassword) => {
    await db.query(
        "UPDATE customers SET password = ? WHERE email = ?",
        [hashedPassword, email]
    );
};

exports.deleteToken = async (token) => {
    await db.query("DELETE FROM password_reset_tokens WHERE token = ?", [token]);
};
