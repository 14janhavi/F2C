const express = require('express');
const db = require('../config/db');

const router = express.Router();

// ✅ Auth middleware
function ensureAuthenticated(req, res, next) {
  if (req.session && req.session.customer) {
    return next();
  } else {
    res.redirect("/customers/login");
  }
}

// ✅ Fetch and display products with optional search and sorting
// ✅ Fetch and display products with optional search and sorting
router.get('/', (req, res) => {
  const searchQuery = req.query.search;
  const sort = req.query.sort;
  const category = req.query.category || 'All'; // Default to 'All' if not specified

  let sql = 'SELECT * FROM products';
  const params = [];

  const conditions = [];

  if (searchQuery) {
    conditions.push('(name LIKE ? OR description LIKE ?)');
    params.push(`%${searchQuery}%`, `%${searchQuery}%`);
  }

  if (category && category !== 'All') {
    conditions.push('category = ?');
    params.push(category);
  }

  if (conditions.length > 0) {
    sql += ' WHERE ' + conditions.join(' AND ');
  }

  switch (sort) {
    case 'price_asc':
      sql += ' ORDER BY price ASC';
      break;
    case 'price_desc':
      sql += ' ORDER BY price DESC';
      break;
    case 'name_asc':
      sql += ' ORDER BY name ASC';
      break;
    case 'name_desc':
      sql += ' ORDER BY name DESC';
      break;
    case 'newest':
      sql += ' ORDER BY id DESC'; // Using id instead of created_at
      break;
    case 'oldest':
      sql += ' ORDER BY id ASC'; // Using id instead of created_at
      break;
    default:
      // Default sorting if none specified - using id DESC as proxy for newest
      sql += ' ORDER BY id DESC';
  }

  db.query(sql, params, (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    
    res.render('products', {
      products: results,
      customer: req.session.customer,
      search: searchQuery,
      sort: sort || '',
      category: category
    });
  });
});





// ✅ Add product to cart
router.post("/add-to-cart", ensureAuthenticated, (req, res) => {
  const { productId, quantity } = req.body;
  const customerId = req.session.customer.id;

  console.log("Adding to cart:", { customerId, productId, quantity }); // Debugging

  const checkQuery = "SELECT * FROM cart WHERE customer_id = ? AND product_id = ?";
  db.query(checkQuery, [customerId, productId], (err, results) => {
    if (err) {
      console.error("DB Error (Checking cart):", err);
      return res.status(500).json({ error: err.message });
    }

    if (results.length > 0) {
      // Update quantity
      const updateQuery =
        "UPDATE cart SET quantity = quantity + ? WHERE customer_id = ? AND product_id = ?";
      db.query(updateQuery, [parseInt(quantity), customerId, productId], (err) => {
        if (err) {
          console.error("DB Error (Updating cart):", err);
          return res.status(500).json({ error: err.message });
        }
        console.log("Cart updated successfully!");
        res.redirect("/products/cart");
      });
    } else {
      // Insert new item
      const insertQuery =
        "INSERT INTO cart (customer_id, product_id, quantity) VALUES (?, ?, ?)";
      db.query(insertQuery, [customerId, productId, parseInt(quantity)], (err) => {
        if (err) {
          console.error("DB Error (Inserting into cart):", err);
          return res.status(500).json({ error: err.message });
        }
        console.log("Product added to cart successfully!");
        res.redirect("/products/cart");
      });
    }
  });
});

// ✅ View Cart
router.get('/cart', ensureAuthenticated, (req, res) => {
  const customerId = req.session.customer.id;

  const query = `
    SELECT 
      p.id, 
      p.name, 
      p.price, 
      p.image_url,   -- ✅ this is what was missing
      c.quantity,
      p.deliveryTime
    FROM cart c
    JOIN products p ON c.product_id = p.id
    WHERE c.customer_id = ?
  `;

  db.query(query, [customerId], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });

    const cartTotal = results.reduce((total, item) => total + item.price * item.quantity, 0);
    res.render('cart', { cart: results, cartTotal });
  });
});

// ✅ Remove item from cart (synchronous)
router.post('/remove-from-cart', ensureAuthenticated, (req, res) => {
  const { productId } = req.body;
  const customerId = req.session.customer.id;

  const deleteQuery = 'DELETE FROM cart WHERE customer_id = ? AND product_id = ?';
  db.query(deleteQuery, [customerId, productId], (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.redirect('/products/cart');
  });
});

// ✅ Remove item from cart (asynchronous)
router.delete('/remove-from-cart/:userId/:productId', ensureAuthenticated, (req, res) => {
  const { userId, productId } = req.params;

  const deleteQuery = 'DELETE FROM cart WHERE customer_id = ? AND product_id = ?';
  db.query(deleteQuery, [userId, productId], (err) => {
    if (err) return res.status(500).json({ success: false, message: 'Error removing product' });
    res.json({ success: true, message: 'Product removed successfully' });
  });
});

// 🧹 Empty the cart for the logged-in user
router.post('/empty-cart', ensureAuthenticated, (req, res) => {
  const customerId = req.session.customer.id;

  const deleteQuery = 'DELETE FROM cart WHERE customer_id = ?';

  db.query(deleteQuery, [customerId], (err, result) => {
    if (err) {
      console.error('Error emptying cart:', err);
      return res.status(500).send('Failed to empty cart.');
    }

    console.log(`Cart emptied for customer ${customerId}`);
    res.redirect('/products/cart'); // Reload the cart page
  });
});


// Full product detail page
// Full product detail page
router.get('/:id', (req, res) => {
  const productId = req.params.id;

  db.query("SELECT * FROM products WHERE id = ?", [productId], (err, result) => {
    if (err) {
      console.error("Error fetching product:", err);
      return res.status(500).send("Server error");
    }

    if (result.length === 0) {
      return res.status(404).send("Product not found");
    }

    // Fetch reviews for this product
    const reviewQuery = `
      SELECT r.rating, r.review, c.name, r.created_at 
      FROM reviews r 
      JOIN customers c ON r.customer_id = c.id 
      WHERE r.product_id = ?
      ORDER BY r.created_at DESC
    `;

    db.query(reviewQuery, [productId], (reviewErr, reviewResults) => {
      if (reviewErr) {
        console.error("Error fetching reviews:", reviewErr);
        return res.status(500).send("Error loading reviews");
      }

      res.render("productDetail", {
        product: result[0],
        reviews: reviewResults
      });
    });
  });
});

module.exports = router;
