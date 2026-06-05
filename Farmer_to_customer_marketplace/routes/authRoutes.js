const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');

// Forgot password (send reset email)
router.post('/forgot-password', authController.forgotPassword);

// Show reset password page
router.get('/reset-password/:token', authController.showResetPage);

// Reset password
router.post('/reset-password/:token', authController.resetPassword);

// Forgot Password Page
router.get("/forgot-password", (req, res) => {
    res.render("auth/forgot_password");
});

router.post("/forgot-password", authController.forgotPassword);


module.exports = router;
