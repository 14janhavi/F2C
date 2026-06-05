
const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 587,
  secure: false,
  auth: {
    user: "yourgmail@gmail.com",
    pass: "your_app_password"
  }
});

module.exports = async function sendEmail(to, subject, text) {
  try {

    console.log("📧 Sending email to:", to);

    const info = await transporter.sendMail({
      from: "FarmConnect <yourgmail@gmail.com>",
      to: to,
      subject: subject,
      text: text
    });

    console.log("✅ Email sent:", info.response);

  } catch (error) {

    console.log("❌ Email error:", error);

  }
};

