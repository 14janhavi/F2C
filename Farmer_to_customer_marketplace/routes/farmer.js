const express = require("express");
const router = express.Router();
const db = require("../config/db");
const multer = require("multer");
const path = require("path");
const bcrypt = require("bcrypt");
const { sendEmail } = require("../services/emailServices");

// ================= MULTER =================
const storage = multer.diskStorage({
    destination: "./public/uploads/",
    filename: (req, file, cb) => {
        cb(null, Date.now() + path.extname(file.originalname));
    },
});

const upload = multer({ storage });

// ================= AUTH =================
const isFarmerAuthenticated = (req, res, next) => {
    if (req.session.farmer) {
        next();
    } else {
        res.redirect("/farmers/login");
    }
};

// ================= REGISTER =================
router.get("/register", (req, res) => {
    res.render("farmer_register");
});

router.post("/register", async (req, res) => {

    const { name, email, phone, password, address } = req.body;

    db.query("SELECT * FROM farmers WHERE email = ?", [email], async (err, results) => {

        if (results.length > 0) {
            return res.render("farmer_register", { error: "Email already registered" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        db.query(
            "INSERT INTO farmers (name,email,phone,password,address) VALUES (?,?,?,?,?)",
            [name, email, phone, hashedPassword, address],
            (err, result) => {

                const farmerId = result.insertId;

                db.query("INSERT INTO wallets (farmer_id,balance) VALUES (?,0)", [farmerId]);

                res.redirect("/farmers/login");
            }
        );
    });
});

// ================= LOGIN =================
router.get("/login", (req, res) => {
    res.render("farmer_login");
});

router.post("/login", (req, res) => {

    const { email, password } = req.body;

    db.query("SELECT * FROM farmers WHERE email = ?", [email], async (err, results) => {

        if (results.length === 0) {
            return res.render("farmer_login", { error: "Invalid email or password" });
        }

        const farmer = results[0];

        const isMatch = await bcrypt.compare(password, farmer.password);

        if (!isMatch) {
            return res.render("farmer_login", { error: "Invalid email or password" });
        }

        req.session.farmer = {
            id: farmer.id,
            name: farmer.name,
            email: farmer.email
        };

        res.redirect("/farmers/dashboard");
    });
});

// ================= DASHBOARD =================
router.get("/dashboard", isFarmerAuthenticated, (req, res) => {

    const farmerId = req.session.farmer.id;

    const productsQuery = "SELECT * FROM products WHERE farmer_id = ?";

    const topProductsQuery = `
        SELECT 
            p.id,
            p.name,
            SUM(o.quantity) AS total_sold,
            SUM(o.total_price) AS total_revenue
        FROM orders o
        JOIN products p ON o.product_id = p.id
        WHERE o.farmer_id = ?
        GROUP BY p.id
        ORDER BY total_sold DESC
        LIMIT 3
    `;

    db.query(productsQuery, [farmerId], (err, products) => {

        db.query(topProductsQuery, [farmerId], (err, topProducts) => {

            res.render("farmer/dashboard", {
                farmer: req.session.farmer,
                products,
                topProducts
            });

        });

    });

});
// ================= PROFILE =================
router.get("/profile", isFarmerAuthenticated, (req, res) => {

    const farmerId = req.session.farmer.id;

    db.query(
        "SELECT * FROM farmers WHERE id = ?",
        [farmerId],
        (err, results) => {

            if (err) {
                console.error(err);
                return res.status(500).send("Server Error");
            }

            if (results.length === 0) {
                return res.send("Farmer not found");
            }

            res.render("farmer/profile", {
                farmer: results[0]
            });

        }
    );

});
// ================= UPDATE PROFILE =================
router.post("/profile/update", isFarmerAuthenticated, (req, res) => {

    const { name, email, phone, address } = req.body;
    const farmerId = req.session.farmer.id;

    db.query(
        "UPDATE farmers SET name=?, email=?, phone=?, address=? WHERE id=?",
        [name, email, phone, address, farmerId],
        (err) => {

            if (err) {
                console.error("Profile update error:", err);
                return res.status(500).send("Error updating profile");
            }

            // Update session values
            req.session.farmer.name = name;
            req.session.farmer.email = email;

            res.redirect("/farmers/profile");
        }
    );
});
router.get("/orders", (req, res) => {

    if (!req.session.farmer) {
        return res.redirect("/farmers/login");
    }

    const farmerId = req.session.farmer.id;

    const sql = `
        SELECT 
            o.id,
            c.name AS customer_name,
            p.name AS product_name,
            o.quantity,
            o.total_price,
            o.status,
            o.payment_status
        FROM orders o
        JOIN customers c ON o.customer_id = c.id
        JOIN products p ON o.product_id = p.id
        WHERE p.farmer_id = ?
        ORDER BY o.id DESC
    `;

    db.query(sql, [farmerId], (err, results) => {

        if (err) {
            console.error(err);
            return res.status(500).send("Error loading orders");
        }

        res.render("orders", { orders: results });

    });

});
router.get("/orders/invoice/latest", async (req, res) => {

const customerId = req.session.customer.id;

const [rows] = await db.promise().query(
`SELECT * FROM orders
 WHERE customer_id = ?
 ORDER BY created_at DESC
 LIMIT 1`,
[customerId]
);

res.render("customer/invoice", {
order: rows[0]
});

});
// ================= ADD PRODUCT PAGE =================
router.get("/add-product", isFarmerAuthenticated, (req, res) => {
    res.render("farmer/add-product");
});

// ================= ADD PRODUCT =================
router.post("/add-product", isFarmerAuthenticated, upload.single("image"), (req, res) => {

    const { name, category, price, quantity, description } = req.body;
    const imageUrl = "/uploads/" + req.file.filename;

    const farmerId = req.session.farmer.id;
    const farmerEmail = req.session.farmer.email;

    db.query(
        "INSERT INTO products (farmer_id,name,category,price,quantity,description,image_url) VALUES (?,?,?,?,?,?,?)",
        [farmerId, name, category, price, quantity, description, imageUrl],
        () => {

            sendEmail(
                farmerEmail,
                "Product Added Successfully",
                `Hello ${req.session.farmer.name},
Your product has been successfully added to the Farmer Marketplace.

Product Details:
Name: ${name}
Category: ${category}
Price: ₹${price}
Quantity: ${quantity}

Your product is now visible to customers.

Thank you for using our platform!`
            );

            res.redirect("/farmers/my-products");
        }
    );
});

// ================= MY PRODUCTS =================
router.get("/my-products", isFarmerAuthenticated, (req, res) => {

    const farmerId = req.session.farmer.id;

    db.query(
        "SELECT * FROM products WHERE farmer_id=?",
        [farmerId],
        (err, results) => {

            res.render("farmer/my-products", { products: results });

        }
    );
});
// ================= EDIT PRODUCT PAGE =================
router.get("/edit-product/:id", isFarmerAuthenticated, (req, res) => {

    const productId = req.params.id;

    db.query(
        "SELECT * FROM products WHERE id=?",
        [productId],
        (err, results) => {

            if (err) {
                console.log(err);
                return res.status(500).send("Database error");
            }

            res.render("farmer/edit-product", {
                product: results[0]
            });

        }
    );

});
router.post("/update-product/:id", isFarmerAuthenticated, (req, res) => {

    const { name, category, price, quantity, description } = req.body;

    db.query(
        "UPDATE products SET name=?, category=?, price=?, quantity=?, description=? WHERE id=?",
        [name, category, price, quantity, description, req.params.id],
        (err) => {

            if (err) {
                console.log(err);
                return res.send("Error updating product");
            }

            res.redirect("/farmers/my-products");

        }
    );

});
// ================= DELETE PRODUCT =================
router.get("/delete-product/:id", isFarmerAuthenticated, (req, res) => {

    db.query(
        "DELETE FROM products WHERE id=?",
        [req.params.id],
        () => {
            res.redirect("/farmers/my-products");
        }
    );

});

// ================= SALES =================
router.get("/sales", isFarmerAuthenticated, (req, res) => {

    const farmerId = req.session.farmer.id;

    db.query(
        `SELECT COUNT(id) AS total_orders,
        COALESCE(SUM(total_price),0) AS total_earnings
        FROM orders WHERE farmer_id = ?`,
        [farmerId],
        (err, results) => {

            res.render("sales", { sales: results[0] });

        }
    );
});

// ================= SUPPORT =================
router.get("/support", isFarmerAuthenticated, (req, res) => {
    res.render("support");
});

// ================= LOGOUT =================
router.get("/logout", (req, res) => {

    req.session.destroy(() => {
        res.redirect("/farmers/login");
    });

});

module.exports = router;