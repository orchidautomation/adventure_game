import { getClient, ok, bad } from './_db.js';

export const config = { runtime: 'edge' };

export default async function handler(req) {
  if (req.method !== 'GET') return bad('Method not allowed', 405);
  const url = new URL(req.url);
  const by = url.searchParams.get('by') === 'total_score' ? 'total_score' : 'high_score';
  const period = url.searchParams.get('period') || 'all'; // 'all', 'daily', 'weekly'
  const lim = Math.max(1, Math.min(50, Number(url.searchParams.get('limit') || 10)));

  if (!process.env.DATABASE_URL) return bad('Database not configured', 500);
  const sql = getClient();

  // For time-filtered leaderboards, query runs table
  if (period === 'daily' || period === 'weekly') {
    const interval = period === 'daily' ? '1 day' : '7 days';
    const scoreCol = by === 'total_score' ? 'SUM(r.score)' : 'MAX(r.score)';
    const rows = await sql(
      `SELECT u.username,
              ${scoreCol} as period_score,
              MAX(r.level_reached) as highest_level,
              COUNT(r.id) as runs
         FROM runs r
         JOIN users u ON r.user_id = u.id
        WHERE r.created_at >= NOW() - INTERVAL '${interval}'
          AND r.died = true
        GROUP BY u.id, u.username
        ORDER BY period_score DESC, u.username ASC
        LIMIT ${lim}`
    );
    // Map to consistent field names
    const results = rows.map(r => ({
      username: r.username,
      high_score: by === 'high_score' ? Number(r.period_score) : 0,
      total_score: by === 'total_score' ? Number(r.period_score) : 0,
      highest_level: r.highest_level,
      runs: Number(r.runs)
    }));
    return ok({ by, period, results });
  }

  // All-time leaderboard (original behavior)
  const rows = await sql(
    `SELECT username, high_score, total_score, highest_level, runs
       FROM users
      ORDER BY ${by} DESC, username ASC
      LIMIT ${lim}`
  );
  return ok({ by, period: 'all', results: rows });
}
