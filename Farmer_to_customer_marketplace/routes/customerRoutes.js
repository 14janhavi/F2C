const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("../config/db");
const { sendEmail } = require("../services/emailServices");
const router = express.Router();

// Customer Register Page
router.get("/register", (req, res) => {
    res.render("customer_register");
});

// Customer Registration Logic
router.post("/register", async (req, res) => {
    try {
        const { name, email, phone, password, address } = req.body;
        const hashedPassword = await bcrypt.hash(password, 10);

        const query = `
            INSERT INTO customers (name, email, phone, password, address, member_since) 
            VALUES (?, ?, ?, ?, ?, NOW())`;

        db.query(query, [name, email, phone, hashedPassword, address], (err, result) => {
            if (err) {
                console.error("Error registering customer:", err);
                return res.status(500).json({ error: err.message });
            }
            res.redirect("/customers/login");
        });
    } catch (error) {
        console.error("Error hashing password:", error);
        res.status(500).send("Server Error");
    }
});

// Customer Login Page
router.get("/login", (req, res) => {
    res.render("customer_login");
});

// Customer Login Logic
router.post("/login", (req, res) => {
    const { email, password } = req.body;

    db.query("SELECT id, name, email, password, member_since FROM customers WHERE email = ?", [email], async (err, results) => {
        if (err) {
            console.error("Database Error:", err);
            return res.status(500).json({ error: err.message });
        }

        if (results.length === 0) {
            return res.render("customer_login", { error: "Invalid email or password" });
        }

        const customer = results[0];
        const isMatch = await bcrypt.compare(password, customer.password);

        if (!isMatch) {
            return res.render("customer_login", { error: "Invalid email or password" });
        }

        req.session.customer = {
            id: customer.id,
            name: customer.name,
            email: customer.email,
            member_since: customer.member_since,
        };
        req.session.customer_id = customer.id;

        res.redirect("/customers/dashboard");
    });
});

// Customer Dashboard
// Customer Dashboard
/// ✅ Customer Dashboard with Search + Sort
router.get("/dashboard", (req, res) => {
    if (!req.session.customer) return res.redirect("/customers/login");

    const customerId = req.session.customer.id;
    const { search, sort } = req.query;

    let sql = 'SELECT * FROM products WHERE stock > 0';
    const params = [];

    // 🔍 Add search filter
    if (search) {
        sql += ' AND name LIKE ?';
        params.push(`%${search}%`);
    }

    // 🔃 Add sort logic
    if (sort === 'price_asc') {
        sql += ' ORDER BY price ASC';
    } else if (sort === 'price_desc') {
        sql += ' ORDER BY price DESC';
    } else if (sort === 'name_asc') {
        sql += ' ORDER BY name ASC';
    } else if (sort === 'name_desc') {
        sql += ' ORDER BY name DESC';
    } else if (sort === 'newest') {
        sql += ' ORDER BY id DESC'; // using `id` if `created_at` not available
    } else if (sort === 'oldest') {
        sql += ' ORDER BY id ASC';
    }

    db.query(sql, params, (err, products) => {
        if (err) {
            console.error("Error fetching products:", err);
            return res.status(500).send("Internal Server Error");
        }

        db.query(
            "SELECT COALESCE(SUM(quantity), 0) AS cartItemCount FROM cart WHERE customer_id = ?",
            [customerId],
            (err, cartResults) => {
                if (err) {
                    console.error("Error fetching cart count:", err);
                    return res.status(500).send("Internal Server Error");
                }

                const cartItemCount = cartResults[0].cartItemCount || 0;

                res.render("customer_dashboard", {
                    customer: req.session.customer,
                    products,
                    cartItemCount,
                    search: search || '',
                    sort: sort || ''
                });
            }
        );
    });
});

// Place Order Route
// ================= PLACE ORDER =================
// ================= PLACE ORDER =================
router.post("/place-order", (req, res) => {
     console.log("PLACE ORDER ROUTE HIT");
    if (!req.session.customer) {
        return res.redirect("/customers/login");
    }

    const customerId = req.session.customer.id;
    const customerName = req.session.customer.name;
    const customerEmail = req.session.customer.email;

    const { product_id, farmer_id, quantity, total_price } = req.body;

    const orderQuery = `
        INSERT INTO orders 
        (customer_id, product_id, farmer_id, quantity, total_price, status, payment_status)
        VALUES (?, ?, ?, ?, ?, 'Pending', 'Paid')
    `;

    db.query(orderQuery, [customerId, product_id, farmer_id, quantity, total_price], (err, result) => {

        if (err) {
            console.error("Order insert error:", err);
            return res.status(500).send("Error placing order");
        }

        // Fetch product name
        db.query("SELECT name FROM products WHERE id = ?", [product_id], (err, productResult) => {

            if (err || productResult.length === 0) {
                console.error("Product fetch error:", err);
                return res.redirect("/customers/orders");
            }

            const productName = productResult[0].name;

            // ================= SEND EMAIL TO CUSTOMER =================
            sendEmail(
                customerEmail,
                "Order Confirmation",
                `Hello ${customerName},

Your order has been placed successfully.

Product: ${productName}
Quantity: ${quantity}
Total Price: ₹${total_price}

Thank you for shopping with Farmer Marketplace.`,
                (err, info) => {
                    if (err) {
                        console.log("Customer email error:", err);
                    } else {
                        console.log("Customer email sent:", info.response);
                    }
                }
            );

            // ================= SEND EMAIL TO FARMER =================
            db.query("SELECT email FROM farmers WHERE id = ?", [farmer_id], (err, farmerResult) => {

                if (!err && farmerResult.length > 0) {

                    const farmerEmail = farmerResult[0].email;

                    sendEmail(
                        farmerEmail,
                        "New Order Received",
                        `You have received a new order.

Customer: ${customerName}
Product: ${productName}
Quantity: ${quantity}
Total Price: ₹${total_price}`,
                        (err, info) => {
                            if (err) {
                                console.log("Farmer email error:", err);
                            } else {
                                console.log("Farmer email sent:", info.response);
                            }
                        }
                    );
                }
            });

            res.redirect("/customers/orders");

        });

    });

});
// Order History Route - Fetch Orders from DB
router.get("/orders", async (req, res) => {
    const customerId = req.session.customer_id; // Ensure session contains customer_id

    if (!customerId) {
        return res.redirect("/customers/login"); // Redirect if not logged in
    }

    try {
        db.query(
            `SELECT o.id, o.quantity, o.total_price, o.status, o.payment_status, p.name AS product_name 
            FROM orders o 
            JOIN products p ON o.product_id = p.id 
            WHERE o.customer_id = ? ORDER BY o.id DESC`,
            [customerId],
            (err, orders) => {
                if (err) {
                    console.error("Error fetching orders:", err);
                    return res.status(500).send("Server Error");
                }
                res.render("orderHistory", { orders }); // ✅ Renders order history page
            }
        );
    } catch (error) {
        console.error("Error fetching orders:", error);
        res.status(500).send("Server Error");
    }
});


// My Orders Page
router.get("/orders", (req, res) => {
    if (!req.session.customer) return res.redirect("/customers/login");

    const customerId = req.session.customer.id;

    const query = `
        SELECT 
            o.*, 
            p.name AS product_name, 
            p.image_url AS product_image_url,
            p.image AS product_image,
            f.name AS farmer_name
        FROM orders o
        JOIN products p ON o.product_id = p.id
        JOIN farmers f ON o.farmer_id = f.id
        WHERE o.customer_id = ?
        ORDER BY o.id DESC
    `;

    db.query(query, [customerId], (err, orders) => {
        if (err) {
            console.error("Error fetching orders:", err);
            return res.status(500).send("Internal Server Error");
        }

        // Process orders to ensure we have an image
        const processedOrders = orders.map(order => {
            return {
                ...order,
                // Use image_url if available, otherwise use image, otherwise use default
                image_url: order.product_image_url || order.product_image || null
            };
        });

        res.render("orderHistory", { 
            orders: processedOrders,
            customer: req.session.customer 
        });
    });
});

router.get('/profile', (req, res) => {
    const customerId = req.session.customer.id;
  
    db.query('SELECT * FROM customers WHERE id = ?', [customerId], (err, results) => {
      if (err) {
        console.error('Error fetching customer profile:', err);
        return res.status(500).send('Internal Server Error');
      }
  
      if (results.length > 0) {
        res.render('customer_profile', { customer: results[0] });
      } else {
        res.send('Customer not found');
      }
    });
  });

  router.get('/profile/edit', (req, res) => {
    const customer = req.session.customer;
  
    if (!customer) {
      return res.redirect('/customers/login');
    }
  
    res.render('customer_profile_edit', { customer });
  });
  
  router.post('/profile/update', (req, res) => {
    const { name, email, phone, address } = req.body;
    const customerId = req.session.customer?.id;
  
    // Basic input validation
    if (!name || !email || !customerId) {
      return res.status(400).send('Missing required fields');
    }
  
    const updateQuery = `
      UPDATE customers 
      SET name = ?, email = ?, phone = ?, address = ? 
      WHERE id = ?
    `;
  
    db.query(updateQuery, [name, email, phone, address, customerId], (err, result) => {
      if (err) {
        console.error('❌ Error updating profile:', err);
        return res.status(500).send('Something went wrong while updating your profile.');
      }
  
      // ✅ Optional: Update session data too (so dashboard uses updated name)
      req.session.customer.name = name;
      req.session.customer.email = email;
      req.session.customer.phone = phone;
      req.session.customer.address = address;
  
      // Redirect to profile with optional success message
      res.redirect('/customers/profile');
    });
  });
  

  // Contact Us page
router.get('/contact', (req, res) => {
    res.render('contact');
  });

  router.post('/contact', (req, res) => {
    const { name, email, message } = req.body;

    console.log('Received contact form:');
    console.log('Name:', name);
    console.log('Email:', email);
    console.log('Message:', message);

    // You can save to DB or send an email here.

    res.render('contactSuccess', { name });
});

// Logout Route
router.get("/logout", (req, res) => {
    req.session.destroy(() => {
        res.redirect("/customers/login");
    });
});

router.get("/forgot-password", (req, res) => {
  res.render("forgot_password");
});


module.exports = router;