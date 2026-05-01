const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { body } = require("express-validator");
const { get, run } = require("../db");
const handleValidation = require("../utils/validation");
const authenticate = require("../middleware/auth");

const router = express.Router();

router.post(
  "/signup",
  [
    body("name").trim().notEmpty().withMessage("Name is required."),
    body("email").isEmail().withMessage("Valid email is required."),
    body("password").isLength({ min: 6 }).withMessage("Password must be at least 6 characters."),
    body("role").isIn(["Admin", "Member"]).withMessage("Role must be Admin or Member.")
  ],
  handleValidation,
  async (req, res) => {
    try {
      const { name, email, password, role } = req.body;
      const existingUser = await get("SELECT id FROM users WHERE email = ?", [email.toLowerCase()]);
      if (existingUser) {
        return res.status(409).json({ message: "Email already registered." });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const created = await run(
        "INSERT INTO users(name, email, password_hash, role) VALUES (?, ?, ?, ?)",
        [name, email.toLowerCase(), passwordHash, role]
      );

      const token = jwt.sign({ id: created.id, email: email.toLowerCase(), role }, process.env.JWT_SECRET, {
        expiresIn: "12h"
      });

      return res.status(201).json({
        message: "User created successfully.",
        token,
        user: {
          id: created.id,
          name,
          email: email.toLowerCase(),
          role
        }
      });
    } catch (error) {
      return res.status(500).json({ message: "Failed to create user.", error: error.message });
    }
  }
);

router.post(
  "/login",
  [
    body("email").isEmail().withMessage("Valid email is required."),
    body("password").notEmpty().withMessage("Password is required.")
  ],
  handleValidation,
  async (req, res) => {
    try {
      const { email, password } = req.body;
      const user = await get("SELECT * FROM users WHERE email = ?", [email.toLowerCase()]);
      if (!user) {
        return res.status(401).json({ message: "Invalid credentials." });
      }

      const validPassword = await bcrypt.compare(password, user.password_hash);
      if (!validPassword) {
        return res.status(401).json({ message: "Invalid credentials." });
      }

      const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, process.env.JWT_SECRET, {
        expiresIn: "12h"
      });

      return res.json({
        message: "Login successful.",
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role
        }
      });
    } catch (error) {
      return res.status(500).json({ message: "Failed to login.", error: error.message });
    }
  }
);

router.post(
  "/forgot-password/request",
  [body("email").isEmail().withMessage("Valid email is required.")],
  handleValidation,
  async (req, res) => {
    try {
      const { email } = req.body;
      const normalizedEmail = email.toLowerCase();
      const user = await get("SELECT id FROM users WHERE email = ?", [normalizedEmail]);

      if (!user) {
        return res.json({
          message: "If the email exists, a reset token has been generated."
        });
      }

      await run("DELETE FROM password_reset_tokens WHERE user_id = ? OR expires_at <= CURRENT_TIMESTAMP", [user.id]);

      const resetToken = crypto.randomBytes(24).toString("hex");
      await run(
        "INSERT INTO password_reset_tokens(user_id, token, expires_at) VALUES (?, ?, datetime('now', '+15 minutes'))",
        [user.id, resetToken]
      );

      return res.json({
        message: "Reset token generated. Use it to set a new password.",
        resetToken
      });
    } catch (error) {
      return res.status(500).json({ message: "Failed to generate reset token.", error: error.message });
    }
  }
);

router.post(
  "/forgot-password/reset",
  [
    body("email").isEmail().withMessage("Valid email is required."),
    body("resetToken").notEmpty().withMessage("Reset token is required."),
    body("newPassword").isLength({ min: 6 }).withMessage("New password must be at least 6 characters.")
  ],
  handleValidation,
  async (req, res) => {
    try {
      const { email, resetToken, newPassword } = req.body;
      const normalizedEmail = email.toLowerCase();
      const user = await get("SELECT id FROM users WHERE email = ?", [normalizedEmail]);
      if (!user) {
        return res.status(404).json({ message: "User not found." });
      }

      const tokenRow = await get(
        `
          SELECT id
          FROM password_reset_tokens
          WHERE user_id = ? AND token = ? AND used_at IS NULL AND expires_at > CURRENT_TIMESTAMP
        `,
        [user.id, resetToken]
      );

      if (!tokenRow) {
        return res.status(400).json({ message: "Reset token is invalid or expired." });
      }

      const passwordHash = await bcrypt.hash(newPassword, 10);
      await run("UPDATE users SET password_hash = ? WHERE id = ?", [passwordHash, user.id]);
      await run("UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP WHERE id = ?", [tokenRow.id]);

      return res.json({ message: "Password reset successful. Please login with new password." });
    } catch (error) {
      return res.status(500).json({ message: "Failed to reset password.", error: error.message });
    }
  }
);

router.get("/me", authenticate, async (req, res) => {
  try {
    const user = await get("SELECT id, name, email, role, created_at FROM users WHERE id = ?", [req.user.id]);
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }
    return res.json(user);
  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch profile.", error: error.message });
  }
});

module.exports = router;
