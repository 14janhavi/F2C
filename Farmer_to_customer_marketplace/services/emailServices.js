
// services/emailServices.js

const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: "janhavijanorkar858@gmail.com",
    pass: "zffwxcaiworcjaqe"
  }
});

// ================= RESET PASSWORD EMAIL =================
async function sendResetEmail(to, token) {

  const resetLink = `http://localhost:5000/reset-password/${token}`;

  try {

    const info = await transporter.sendMail({
      from: "janhavijanorkar858@gmail.com",
      to: to,
      subject: "Password Reset Link",
      html: `
        <h3>Reset Your Password</h3>
        <p>Click the link below to reset your password:</p>
        <a href="${resetLink}">${resetLink}</a>
      `
    });

    console.log("✅ Reset Email sent:", info.response);

  } catch (error) {
    console.log("❌ Reset Email error:", error);
  }
}


// ================= NORMAL EMAIL FUNCTION =================
async function sendEmail(to, subject, text) {

  try {

    console.log("📧 Sending email to:", to);

    const info = await transporter.sendMail({
      from: "janhavijanorkar858@gmail.com",
      to: to,
      subject: subject,
      text: text
    });

    console.log("✅ Email sent:", info.response);

  } catch (error) {

    console.log("❌ Email error:", error);

  }

}

module.exports = {
  sendResetEmail,
  sendEmail
};

