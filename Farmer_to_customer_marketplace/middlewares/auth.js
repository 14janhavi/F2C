function isAuthenticated(req, res, next) {
    if (req.session && req.session.farmerId) {
        next();
    } else {
        req.flash("error", "Please log in to continue.");
        res.redirect("/farmers/login");
    }
}

function ensureAuthenticated(req, res, next) {
    if (req.session && req.session.customer) {
        return next();
    }
    res.redirect('/login'); // or send 401 for APIs
}

// ✅ Export both functions in one object
module.exports = {
    isAuthenticated,
    ensureAuthenticated
};
