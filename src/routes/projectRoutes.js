const express = require("express");
const { body, param } = require("express-validator");
const { all, get, run } = require("../db");
const authenticate = require("../middleware/auth");
const authorizeRoles = require("../middleware/authorize");
const handleValidation = require("../utils/validation");
const logActivity = require("../utils/activity");

const router = express.Router();

router.use(authenticate);

router.post(
  "/",
  authorizeRoles("Admin"),
  [body("name").trim().notEmpty().withMessage("Project name is required.")],
  handleValidation,
  async (req, res) => {
    try {
      const { name, description = "" } = req.body;
      const created = await run("INSERT INTO projects(name, description, owner_id) VALUES (?, ?, ?)", [
        name,
        description,
        req.user.id
      ]);

      await run("INSERT OR IGNORE INTO project_members(project_id, user_id) VALUES (?, ?)", [created.id, req.user.id]);
      await logActivity({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: "Created project",
        entityType: "project",
        entityId: created.id,
        projectId: created.id,
        details: name
      });
      return res.status(201).json({ message: "Project created.", projectId: created.id });
    } catch (error) {
      return res.status(500).json({ message: "Failed to create project.", error: error.message });
    }
  }
);

router.get("/", async (req, res) => {
  try {
    const projects = await all(
      `
      SELECT p.id, p.name, p.description, p.owner_id, p.created_at
      FROM projects p
      INNER JOIN project_members pm ON pm.project_id = p.id
      WHERE pm.user_id = ?
      ORDER BY p.created_at DESC
    `,
      [req.user.id]
    );
    return res.json(projects);
  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch projects.", error: error.message });
  }
});

router.post(
  "/:projectId/members",
  authorizeRoles("Admin"),
  [
    param("projectId").isInt({ min: 1 }).withMessage("Valid project ID is required."),
    body("userId").isInt({ min: 1 }).withMessage("Valid user ID is required.")
  ],
  handleValidation,
  async (req, res) => {
    try {
      const projectId = Number(req.params.projectId);
      const { userId } = req.body;

      const project = await get("SELECT id FROM projects WHERE id = ? AND owner_id = ?", [projectId, req.user.id]);
      if (!project) {
        return res.status(403).json({ message: "Only the project owner can add members." });
      }

      const targetUser = await get("SELECT id FROM users WHERE id = ?", [userId]);
      if (!targetUser) {
        return res.status(404).json({ message: "User not found." });
      }

      await run("INSERT OR IGNORE INTO project_members(project_id, user_id) VALUES (?, ?)", [projectId, userId]);
      await logActivity({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: "Added project member",
        entityType: "project_member",
        entityId: userId,
        projectId,
        details: `Added user ${userId}`
      });
      return res.json({ message: "Member added successfully." });
    } catch (error) {
      return res.status(500).json({ message: "Failed to add member.", error: error.message });
    }
  }
);

module.exports = router;
