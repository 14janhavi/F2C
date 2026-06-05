const express = require("express");
const router = express.Router();
const db = require("../config/db");

// 🏡 Home Page Route
router.get("/", (req, res) => {
    db.query("SELECT * FROM products", (err, products) => {
        if (err) throw err;
        res.render("home", { products });
    });
});
router.get("/product/:id", (req, res) => {
    const productId = req.params.id;
    const sqlProduct = "SELECT * FROM products WHERE id = ?";
    const sqlReviews = "SELECT * FROM reviews WHERE product_id = ?";

    db.query(sqlProduct, [productId], (err, result) => {
        if (err) {
            console.error("DB error:", err);
            return res.status(500).send("Server error");
        }

        if (result.length === 0) {
            return res.status(404).send("Product not found");
        }

        const product = result[0];

        // Fetch reviews for this product
        db.query(sqlReviews, [productId], (err, reviewsResult) => {
            if (err) {
                console.error("DB error (reviews):", err);
                return res.status(500).send("Server error");
            }

            res.render("productDetail", { product, reviews: reviewsResult });
        });
    });
});

module.exports = router;
