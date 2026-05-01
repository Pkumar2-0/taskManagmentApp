const express = require("express");
const { all } = require("../db");
const authenticate = require("../middleware/auth");

const router = express.Router();

router.use(authenticate);

router.get("/", async (req, res) => {
  try {
    const activities = await all(
      `
        SELECT
          a.id,
          a.action,
          a.entity_type,
          a.entity_id,
          a.project_id,
          a.details,
          a.created_at,
          u.name AS actor_name,
          a.actor_role
        FROM activity_logs a
        INNER JOIN users u ON u.id = a.actor_id
        WHERE
          (a.project_id IS NULL AND a.actor_id = ?)
          OR EXISTS (
            SELECT 1
            FROM project_members pm
            WHERE pm.project_id = a.project_id AND pm.user_id = ?
          )
        ORDER BY a.created_at DESC
        LIMIT 100
      `,
      [req.user.id, req.user.id]
    );

    return res.json(activities);
  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch activities.", error: error.message });
  }
});

module.exports = router;
