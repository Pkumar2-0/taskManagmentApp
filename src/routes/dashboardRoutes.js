const express = require("express");
const { all, get } = require("../db");
const authenticate = require("../middleware/auth");

const router = express.Router();

router.use(authenticate);

router.get("/", async (req, res) => {
  try {
    const taskSummary = await get(
      `
        SELECT
          COUNT(*) AS totalTasks,
          SUM(CASE WHEN status = 'Todo' THEN 1 ELSE 0 END) AS todoCount,
          SUM(CASE WHEN status = 'In Progress' THEN 1 ELSE 0 END) AS inProgressCount,
          SUM(CASE WHEN status = 'Done' THEN 1 ELSE 0 END) AS doneCount,
          SUM(CASE WHEN due_date IS NOT NULL AND DATE(due_date) < DATE('now') AND status != 'Done' THEN 1 ELSE 0 END) AS overdueCount
        FROM tasks t
        INNER JOIN project_members pm ON pm.project_id = t.project_id
        WHERE pm.user_id = ?
      `,
      [req.user.id]
    );

    const upcomingTasks = await all(
      `
        SELECT t.id, t.title, t.status, t.priority, t.due_date, p.name AS project_name
        FROM tasks t
        INNER JOIN project_members pm ON pm.project_id = t.project_id
        INNER JOIN projects p ON p.id = t.project_id
        WHERE pm.user_id = ? AND t.status != 'Done'
        ORDER BY t.due_date ASC
        LIMIT 10
      `,
      [req.user.id]
    );

    return res.json({
      stats: taskSummary,
      upcomingTasks
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch dashboard.", error: error.message });
  }
});

module.exports = router;
