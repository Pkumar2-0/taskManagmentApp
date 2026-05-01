const { run } = require("../db");

async function logActivity({ actorId, actorRole, action, entityType, entityId = null, projectId = null, details = null }) {
  await run(
    `
      INSERT INTO activity_logs(actor_id, actor_role, project_id, action, entity_type, entity_id, details)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    [actorId, actorRole, projectId, action, entityType, entityId, details]
  );
}

module.exports = logActivity;
