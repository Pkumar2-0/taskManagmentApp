const express = require("express");
const { all } = require("../db");
const authenticate = require("../middleware/auth");
const authorizeRoles = require("../middleware/authorize");

const router = express.Router();

router.use(authenticate);
router.use(authorizeRoles("Admin"));

router.get("/", async (req, res) => {
  try {
    const role = req.query.role ? String(req.query.role) : null;
    if (role && !["Admin", "Member"].includes(role)) {
      return res.status(400).json({ message: "Invalid role filter." });
    }

    const users = role
      ? await all("SELECT id, name, email, role, created_at FROM users WHERE role = ? ORDER BY name ASC", [role])
      : await all("SELECT id, name, email, role, created_at FROM users ORDER BY name ASC");

    return res.json(users);
  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch users.", error: error.message });
  }
});

module.exports = router;
