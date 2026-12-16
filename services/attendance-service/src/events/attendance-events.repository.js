'use strict';

async function findSessionRun(client, sessionId, { forUpdate = false } = {}) {
  const { rows } = await client.query(
    `SELECT session_id, tenant_id, status, checked_in_at
       FROM session_runs WHERE session_id = $1${forUpdate ? ' FOR UPDATE' : ''}`,
    [sessionId],
  );
  return rows[0] || null;
}

async function updateRunStatus(client, sessionId, fromStatus, toStatus) {
  const { rows } = await client.query(
    `UPDATE session_runs SET status = $3
      WHERE session_id = $1 AND status = $2 RETURNING session_id, status`,
    [sessionId, fromStatus, toStatus],
  );
  return rows[0] || null;
}

module.exports = { findSessionRun, updateRunStatus };
