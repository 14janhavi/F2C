const mysql = require("mysql2");
require("dotenv").config();

// Create database connection
const db = mysql.createConnection({
    host: "localhost",
    user: "root",
    password: "12345678",
    database: "farmer_to_customer"
});

// Connect to MySQL
db.connect((err) => {
    if (err) {
        console.error("❌ Database Connection Failed:", err.message);
    } else {
        console.log("✅ Connected to MySQL Database");
    }
});

module.exports = db;