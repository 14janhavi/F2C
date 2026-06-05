const pool = require('../config/db'); // Ensure this points to your database connection

// Get all cart items for a user
async function getCartItems(userId) {
    try {
        const [rows] = await pool.query('SELECT * FROM cart WHERE user_id = ?', [userId]);
        return rows;
    } catch (error) {
        console.error("Error fetching cart items:", error);
        return [];
    }
}

// Get farmer details by user ID
async function getFarmerDetails(userId) {
    try {
        const [rows] = await pool.query('SELECT * FROM farmers WHERE user_id = ?', [userId]);
        return rows.length > 0 ? rows[0] : null;
    } catch (error) {
        console.error("Error fetching farmer details:", error);
        return null;
    }
}

// Get customer details by user ID
async function getCustomerDetails(userId) {
    try {
        const [rows] = await pool.query('SELECT * FROM customers WHERE id = ?', [userId]);
        return rows.length > 0 ? rows[0] : null;
    } catch (error) {
        console.error("Error fetching customer details:", error);
        return null;
    }
}

// Remove a product from the cart
const removeFromCart = async (req, res) => {
    try {
        const { userId, productId } = req.params;

        // Check if the product exists in the user's cart
        const [cartItems] = await pool.query(
            'SELECT * FROM cart WHERE user_id = ? AND product_id = ?',
            [userId, productId]
        );

        if (cartItems.length === 0) {
            return res.status(404).json({ success: false, message: "Product not found in cart" });
        }

        // Remove product from cart
        await pool.query('DELETE FROM cart WHERE user_id = ? AND product_id = ?', [userId, productId]);

        res.json({ success: true, message: "Product removed successfully" });
    } catch (error) {
        console.error("Error removing product from cart:", error);
        res.status(500).json({ success: false, message: "Error removing product" });
    }
};

// Export all functions in a single statement
module.exports = { getCartItems, getFarmerDetails, getCustomerDetails, removeFromCart };
