import { Router } from 'express';
import { type AuthenticatedRequest, requireAuth, requireRole } from '../auth.ts';
import { db, recalculateLeaderboard } from '../db.ts';

const router = Router();

router.get('/citizen/scorecard', requireAuth, (req: AuthenticatedRequest, res) => {
  const targetUserId =
    req.user!.role === 'admin' && req.query.userId ? Number(req.query.userId) : req.user!.id;

  const user = db
    .prepare('SELECT id, name, email, role, avatar_url, neighborhood, total_xp, created_at FROM Users WHERE id = ?')
    .get(targetUserId) as
    | {
        id: number;
        name: string;
        email: string;
        role: string;
        avatar_url: string;
        neighborhood: string;
        total_xp: number;
        created_at: string;
      }
    | undefined;

  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const counts = db
    .prepare(
      `SELECT
        COUNT(*) AS total_reports,
        SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending_reports,
        SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) AS approved_reports,
        SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) AS rejected_reports,
        SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) AS resolved_reports
      FROM GarbageReports WHERE user_id = ?`
    )
    .get(targetUserId) as {
    total_reports: number;
    pending_reports: number;
    approved_reports: number;
    rejected_reports: number;
    resolved_reports: number;
  };

  const approvedTotal = (counts.approved_reports || 0) + (counts.resolved_reports || 0);

  const rankRow = db
    .prepare('SELECT rank_position, weekly_xp, monthly_xp, all_time_xp, badge_count FROM Leaderboard WHERE user_id = ?')
    .get(targetUserId) as
    | { rank_position: number; weekly_xp: number; monthly_xp: number; all_time_xp: number; badge_count: number }
    | undefined;

  const totalCitizens = (db.prepare(`SELECT COUNT(*) AS c FROM Users WHERE role = 'citizen'`).get() as { c: number }).c;

  // Estimated environmental contribution (explicitly labeled as model estimates)
  const impact = db
    .prepare(
      `SELECT
        COALESCE(SUM(c.estimated_co2_kg_per_report), 0) AS est_co2_kg,
        COALESCE(SUM(c.estimated_kg_diverted), 0) AS est_waste_kg
      FROM GarbageReports g
      JOIN WasteCategories c ON c.id = g.category_id
      WHERE g.user_id = ? AND g.status IN ('Approved', 'Resolved')`
    )
    .get(targetUserId) as { est_co2_kg: number; est_waste_kg: number };

  const monthlySeries = db
    .prepare(
      `SELECT
        strftime('%Y-%m', created_at) AS month,
        COUNT(*) AS submitted,
        SUM(CASE WHEN status IN ('Approved', 'Resolved') THEN 1 ELSE 0 END) AS approved,
        COALESCE(SUM(xp_awarded), 0) AS xp_earned
      FROM GarbageReports
      WHERE user_id = ?
      GROUP BY strftime('%Y-%m', created_at)
      ORDER BY month ASC`
    )
    .all(targetUserId);

  const nextBadge = db
    .prepare(
      `SELECT * FROM Badges
       WHERE id NOT IN (SELECT badge_id FROM UserBadges WHERE user_id = ?)
       ORDER BY required_approved_reports ASC LIMIT 1`
    )
    .get(targetUserId);

  const methodologyCfg = db
    .prepare(`SELECT value FROM SystemConfig WHERE key = 'impact_methodology_note'`)
    .get() as { value: string } | undefined;

  const monthlyGoalCfg = db
    .prepare(`SELECT value FROM SystemConfig WHERE key = 'monthly_citizen_xp_goal'`)
    .get() as { value: string } | undefined;

  res.json({
    user,
    stats: {
      total_xp: user.total_xp,
      total_reports: counts.total_reports || 0,
      pending_reports: counts.pending_reports || 0,
      approved_reports: counts.approved_reports || 0,
      rejected_reports: counts.rejected_reports || 0,
      resolved_reports: counts.resolved_reports || 0,
      verified_reports: approvedTotal,
      badges_unlocked: rankRow?.badge_count ?? 0,
      leaderboard_rank: rankRow?.rank_position ?? null,
      total_citizens: totalCitizens,
      weekly_xp: rankRow?.weekly_xp ?? 0,
      monthly_xp: rankRow?.monthly_xp ?? 0,
      monthly_xp_goal: Number(monthlyGoalCfg?.value || 500),
    },
    estimated_impact: {
      estimated_co2_saved_kg: Number((impact.est_co2_kg || 0).toFixed(2)),
      estimated_waste_diverted_kg: Number((impact.est_waste_kg || 0).toFixed(2)),
      is_estimate: true,
      methodology_note:
        methodologyCfg?.value ||
        'Estimated savings derived from configurable per-category conversion assumptions.',
    },
    monthly_contributions: monthlySeries,
    next_badge: nextBadge || null,
  });
});

router.get('/badges', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const approvedRow = db
    .prepare(`SELECT COUNT(*) AS c FROM GarbageReports WHERE user_id = ? AND status IN ('Approved', 'Resolved')`)
    .get(userId) as { c: number };

  const badges = db
    .prepare(
      `SELECT
        b.*,
        ub.unlocked_at
      FROM Badges b
      LEFT JOIN UserBadges ub ON ub.badge_id = b.id AND ub.user_id = ?
      ORDER BY b.required_approved_reports ASC`
    )
    .all(userId) as Array<{
    id: number;
    slug: string;
    name: string;
    description: string;
    required_approved_reports: number;
    icon_key: string;
    tier: string;
    unlocked_at: string | null;
  }>;

  const enriched = badges.map((b) => ({
    ...b,
    unlocked: Boolean(b.unlocked_at),
    current_approved_reports: approvedRow.c,
    progress_pct: Math.min(100, Math.round((approvedRow.c / Math.max(1, b.required_approved_reports)) * 100)),
  }));

  res.json({ badges: enriched, approved_reports: approvedRow.c });
});

router.post('/admin/badges', requireAuth, requireRole('admin'), (req, res) => {
  const { name, description, required_approved_reports, icon_key, tier } = req.body as {
    name?: string;
    description?: string;
    required_approved_reports?: number;
    icon_key?: string;
    tier?: string;
  };
  const cleanName = String(name || '').trim();
  const reqCount = Number(required_approved_reports);
  if (cleanName.length < 2 || !Number.isInteger(reqCount) || reqCount < 1) {
    res.status(400).json({ error: 'Badge name and positive integer report threshold are required.' });
    return;
  }
  const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const result = db
    .prepare(
      `INSERT INTO Badges (slug, name, description, required_approved_reports, icon_key, tier)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(slug, cleanName, String(description || ''), reqCount, icon_key || 'award', tier || 'Custom');
  res.status(201).json({ id: Number(result.lastInsertRowid) });
});

router.patch('/admin/badges/:id', requireAuth, requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const { name, description, required_approved_reports, tier } = req.body as {
    name?: string;
    description?: string;
    required_approved_reports?: number;
    tier?: string;
  };
  const existing = db.prepare('SELECT * FROM Badges WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Badge not found.' });
    return;
  }
  db.prepare(
    `UPDATE Badges
     SET name = COALESCE(?, name),
         description = COALESCE(?, description),
         required_approved_reports = COALESCE(?, required_approved_reports),
         tier = COALESCE(?, tier)
     WHERE id = ?`
  ).run(name || null, description || null, required_approved_reports || null, tier || null, id);
  res.json({ success: true });
});

router.get('/rewards', requireAuth, (req: AuthenticatedRequest, res) => {
  const isAdmin = req.user!.role === 'admin' && req.query.scope === 'all';
  const rows = isAdmin
    ? db
        .prepare(
          `SELECT r.*, u.name AS user_name, g.location_description, c.name AS category_name
           FROM Rewards r
           JOIN Users u ON u.id = r.user_id
           LEFT JOIN GarbageReports g ON g.id = r.report_id
           LEFT JOIN WasteCategories c ON c.id = g.category_id
           ORDER BY r.created_at DESC, r.id DESC`
        )
        .all()
    : db
        .prepare(
          `SELECT r.*, g.location_description, g.status AS report_status, c.name AS category_name
           FROM Rewards r
           LEFT JOIN GarbageReports g ON g.id = r.report_id
           LEFT JOIN WasteCategories c ON c.id = g.category_id
           WHERE r.user_id = ?
           ORDER BY r.created_at DESC, r.id DESC`
        )
        .all(req.user!.id);

  res.json({ rewards: rows, total_xp: req.user!.total_xp });
});

router.get('/leaderboard', requireAuth, (req: AuthenticatedRequest, res) => {
  recalculateLeaderboard(false);
  const period = req.query.period === 'weekly' ? 'weekly' : req.query.period === 'monthly' ? 'monthly' : 'all';
  const orderCol =
    period === 'weekly' ? 'l.weekly_xp' : period === 'monthly' ? 'l.monthly_xp' : 'l.all_time_xp';

  const top10 = db
    .prepare(
      `SELECT
        l.user_id,
        u.name,
        u.avatar_url,
        u.neighborhood,
        l.weekly_xp,
        l.monthly_xp,
        l.all_time_xp,
        ${orderCol} AS period_xp,
        l.approved_count,
        l.badge_count
      FROM Leaderboard l
      JOIN Users u ON u.id = l.user_id
      WHERE u.role = 'citizen'
      ORDER BY ${orderCol} DESC, l.approved_count DESC, u.id ASC
      LIMIT 10`
    )
    .all()
    .map((row, idx) => ({ ...row, period_rank: idx + 1 }));

  let myEntry = null;
  if (req.user!.role === 'citizen') {
    const allOrdered = db
      .prepare(
        `SELECT l.user_id, u.name, u.avatar_url, u.neighborhood, l.weekly_xp, l.monthly_xp, l.all_time_xp,
                ${orderCol} AS period_xp, l.approved_count, l.badge_count
         FROM Leaderboard l
         JOIN Users u ON u.id = l.user_id
         WHERE u.role = 'citizen'
         ORDER BY ${orderCol} DESC, l.approved_count DESC, u.id ASC`
      )
      .all() as Array<{ user_id: number }>;
    const idx = allOrdered.findIndex((r) => r.user_id === req.user!.id);
    if (idx !== -1) {
      myEntry = { ...allOrdered[idx], period_rank: idx + 1 };
    }
  }

  res.json({ period, top10, currentUserRank: myEntry });
});

router.get('/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(`SELECT * FROM Notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 50`)
    .all(req.user!.id);
  const unreadCount = (
    db.prepare(`SELECT COUNT(*) AS c FROM Notifications WHERE user_id = ? AND is_read = 0`).get(req.user!.id) as {
      c: number;
    }
  ).c;
  res.json({ notifications: rows, unreadCount });
});

router.patch('/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare(`UPDATE Notifications SET is_read = 1 WHERE id = ? AND user_id = ?`).run(id, req.user!.id);
  res.json({ success: true });
});

router.post('/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare(`UPDATE Notifications SET is_read = 1 WHERE user_id = ?`).run(req.user!.id);
  res.json({ success: true });
});

export default router;
