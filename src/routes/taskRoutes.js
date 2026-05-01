const express = require("express");
const { body, param } = require("express-validator");
const { all, get, run } = require("../db");
const authenticate = require("../middleware/auth");
const authorizeRoles = require("../middleware/authorize");
const handleValidation = require("../utils/validation");
const logActivity = require("../utils/activity");

const router = express.Router();

async function isProjectMember(userId, projectId) {
  const member = await get("SELECT id FROM project_members WHERE user_id = ? AND project_id = ?", [userId, projectId]);
  return Boolean(member);
}

router.use(authenticate);

router.post(
  "/",
  authorizeRoles("Admin"),
  [
    body("title").trim().notEmpty().withMessage("Task title is required."),
    body("projectId").isInt({ min: 1 }).withMessage("Valid project ID is required."),
    body("assignedTo").optional().isInt({ min: 1 }).withMessage("Assigned user ID must be valid."),
    body("priority").isIn(["Low", "Medium", "High"]).withMessage("Priority must be Low, Medium or High."),
    body("status").optional().isIn(["Todo", "In Progress", "Done"]).withMessage("Status is invalid."),
    body("dueDate").optional().isISO8601().withMessage("dueDate must be a valid date.")
  ],
  handleValidation,
  async (req, res) => {
    try {
      const { title, details = "", projectId, assignedTo = null, priority, status = "Todo", dueDate = null } = req.body;

      const member = await isProjectMember(req.user.id, projectId);
      if (!member) {
        return res.status(403).json({ message: "You are not part of this project." });
      }

      if (assignedTo) {
        const assigneeMember = await isProjectMember(assignedTo, projectId);
        if (!assigneeMember) {
          return res.status(400).json({ message: "Assigned user is not a member of this project." });
        }
      }

      const created = await run(
        `
          INSERT INTO tasks(title, details, project_id, created_by, assigned_to, priority, status, due_date)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [title, details, projectId, req.user.id, assignedTo, priority, status, dueDate]
      );
      await logActivity({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: "Created task",
        entityType: "task",
        entityId: created.id,
        projectId,
        details: title
      });

      return res.status(201).json({ message: "Task created.", taskId: created.id });
    } catch (error) {
      return res.status(500).json({ message: "Failed to create task.", error: error.message });
    }
  }
);

router.get("/project/:projectId", [param("projectId").isInt({ min: 1 })], handleValidation, async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const member = await isProjectMember(req.user.id, projectId);
    if (!member) {
      return res.status(403).json({ message: "You are not part of this project." });
    }

    const tasks = await all(
      `
        SELECT t.*, u1.name AS creator_name, u2.name AS assignee_name
        FROM tasks t
        LEFT JOIN users u1 ON u1.id = t.created_by
        LEFT JOIN users u2 ON u2.id = t.assigned_to
        WHERE t.project_id = ?
        ORDER BY t.created_at DESC
      `,
      [projectId]
    );

    return res.json(tasks);
  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch tasks.", error: error.message });
  }
});

router.patch(
  "/:taskId/status",
  [
    param("taskId").isInt({ min: 1 }).withMessage("Valid task ID is required."),
    body("status").isIn(["Todo", "In Progress", "Done"]).withMessage("Status is invalid.")
  ],
  handleValidation,
  async (req, res) => {
    try {
      const taskId = Number(req.params.taskId);
      const { status } = req.body;

      const task = await get("SELECT * FROM tasks WHERE id = ?", [taskId]);
      if (!task) {
        return res.status(404).json({ message: "Task not found." });
      }

      const member = await isProjectMember(req.user.id, task.project_id);
      if (!member) {
        return res.status(403).json({ message: "You are not part of this project." });
      }

      if (req.user.role === "Member" && task.assigned_to !== req.user.id) {
        return res.status(403).json({ message: "Members can only update their assigned tasks." });
      }

      await run("UPDATE tasks SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [status, taskId]);
      await logActivity({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: "Updated task status",
        entityType: "task",
        entityId: taskId,
        projectId: task.project_id,
        details: status
      });
      return res.json({ message: "Task status updated." });
    } catch (error) {
      return res.status(500).json({ message: "Failed to update task status.", error: error.message });
    }
  }
);

module.exports = router;
