
require("dotenv").config();

const express = require("express");
const session = require("express-session");
const path = require("path");
const cors = require("cors");
const Razorpay = require("razorpay");
const crypto = require("crypto");
const db = require("./config/db");
const flash = require("connect-flash");
const i18n = require("i18n");
const cookieParser = require("cookie-parser");

const { sendEmail } = require("./services/emailServices");

const app = express();


// ==========================
// MIDDLEWARE
// ==========================
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static("uploads"));

app.use(cookieParser());

app.use(
  session({
    secret: process.env.SESSION_SECRET || "farmersecret",
    resave: false,
    saveUninitialized: true
  })
);

app.use(flash());

app.use((req, res, next) => {
  res.locals.success = req.flash("success");
  res.locals.error = req.flash("error");
  next();
});


// ==========================
// VIEW ENGINE
// ==========================
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));


// ==========================
// RAZORPAY
// ==========================
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET
});


// ==========================
// EMAIL TEST ROUTE
// ==========================
app.get("/test-email", async (req, res) => {

  try {

    await sendEmail(
      "janhavijanorkar858@gmail.com",
      "FarmConnect Email Test",
      "This is a test email from FarmConnect."
    );

    res.send("✅ Email sent successfully");

  } catch (err) {

    console.log("Email error:", err);
    res.send("❌ Email failed");

  }

});


// ==========================
// HOME
// ==========================
app.get("/", (req, res) => {

  db.query("SELECT * FROM products", (err, results) => {

    if (err) {
      console.error("Database error:", err);
      return res.status(500).send("Internal Server Error");
    }

    res.render("index", { products: results });

  });

});


// ==========================
// ROUTES
// ==========================
const farmerRoutes = require("./routes/farmer");
app.use("/farmers", farmerRoutes);

const orderRoutes = require("./routes/orders");
app.use("/", orderRoutes);

const farmersWallet = require("./routes/farmersWallet");
app.use("/farmers", farmersWallet);


const supportRoutes = require("./routes/support");
app.use("/support", supportRoutes);

const customerRoutes = require("./routes/customerRoutes");
app.use("/customers", customerRoutes);

const productRoutes = require("./routes/productRoutes");
app.use("/products", productRoutes);

const paymentRoutes = require("./routes/paymentRoutes");
app.use("/api/payment", paymentRoutes);

const reviewRoutes = require("./routes/reviews");
app.use("/reviews", reviewRoutes);

const indexRoutes = require("./routes/home");
app.use("/", indexRoutes);

const chatbotRoute = require("./routes/chatbot");
app.use("/chatbot", chatbotRoute);

const passwordRoutes = require("./routes/passwordRoutes");
app.use("/", passwordRoutes);

const authRoutes = require("./routes/authRoutes");
app.use("/", authRoutes);


// ==========================
// PAYMENT PAGE
// ==========================
app.get("/payment", (req, res) => {

  const amount = req.query.amount;

  res.render("payment", {
    razorpayKeyId: process.env.RAZORPAY_KEY_ID,
    amount: amount
  });

});

app.get("/orders/success", (req, res) => {
  res.send("Payment Successful! Your order has been placed.");
});


// ==========================
// CART SYSTEM
// ==========================
app.use((req, res, next) => {

  if (!req.session.cart) {
    req.session.cart = [];
  }

  next();

});

app.get("/cart", (req, res) => {

  const cart = req.session.cart;

  const cartTotal = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  res.render("cart", { cart, cartTotal });

});


// ==========================
// VERIFY PAYMENT
// ==========================
app.post("/verify-payment", async (req, res) => {

  const { order_id, payment_id, signature } = req.body;

  const generated_signature = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(order_id + "|" + payment_id)
    .digest("hex");

  if (generated_signature === signature) {

    db.query(
      "UPDATE payments SET status='completed' WHERE order_id=?",
      [order_id],
      (err) => {

        if (err) return res.status(500).send("Database error");

        res.json({ message: "Payment verified!" });

      }
    );

  } else {

    res.status(400).send("Payment verification failed");

  }

});


// ==========================
// LANGUAGE
// ==========================
i18n.configure({
  locales: ["en", "hi", "mr"],
  directory: __dirname + "/locales",
  defaultLocale: "en",
  cookie: "lang",
  queryParameter: "lang"
});

app.use(i18n.init);

app.use((req, res, next) => {
  res.locals.locale = req.getLocale();
  next();
});

app.get("/change-lang", (req, res) => {

  const lang = req.query.lang;

  res.cookie("lang", lang, { maxAge: 24 * 3600000 });

  res.redirect("/");

});


// ==========================
// CRON JOB
// ==========================
const startDeliveryStatusCron = require("./utils/cron");
startDeliveryStatusCron();


// ==========================
// START SERVER
// ==========================
db.query("SELECT 1", (err) => {

  if (err) {
    console.error("❌ Database Connection Failed:", err);
    process.exit(1);
  }

  const PORT = process.env.PORT || 5000;

  app.listen(PORT, () => {
    console.log(`✅ Server running on port ${PORT}`);
  });

});
