import { Router } from 'express';
import { type AuthenticatedRequest, requireAuth, requireRole } from '../auth.ts';
import { db, getDustbinStatus } from '../db.ts';

const router = Router();

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function notifyFullDustbin(binId: number, binCode: string, binName: string, fillLevel: number): void {
  const opsUsers = db.prepare(`SELECT id FROM Users WHERE role IN ('admin', 'authority')`).all() as Array<{ id: number }>;
  const insertNotif = db.prepare(
    `INSERT INTO Notifications (user_id, type, title, message, related_entity_id)
     VALUES (?, 'dustbin_full', ?, ?, ?)`
  );
  for (const u of opsUsers) {
    insertNotif.run(
      u.id,
      `Smart Dustbin Alert: ${binCode} Full (${fillLevel}%)`,
      `${binName} (${binCode}) reached ${fillLevel}% capacity and requires collection dispatch.`,
      binId
    );
  }
}

router.get('/dustbins', requireAuth, (req, res) => {
  const lat = req.query.lat !== undefined ? Number(req.query.lat) : null;
  const lng = req.query.lng !== undefined ? Number(req.query.lng) : null;

  const bins = db.prepare('SELECT * FROM Dustbins ORDER BY fill_level DESC, bin_code ASC').all() as Array<{
    id: number;
    bin_code: string;
    name: string;
    zone: string;
    latitude: number;
    longitude: number;
    fill_level: number;
    status: string;
    sensor_mode: string;
    battery_pct: number;
    last_updated: string;
  }>;

  const recentReadings = db
    .prepare(
      `SELECT r.*, d.bin_code
       FROM IoTSensorReadings r
       JOIN Dustbins d ON d.id = r.dustbin_id
       ORDER BY r.recorded_at DESC, r.id DESC
       LIMIT 60`
    )
    .all();

  const enriched = bins.map((b) => ({
    ...b,
    distance_km:
      lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng)
        ? Number(haversineKm(lat, lng, b.latitude, b.longitude).toFixed(2))
        : null,
  }));

  if (lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng)) {
    enriched.sort((a, b) => (a.distance_km ?? 9999) - (b.distance_km ?? 9999));
  }

  res.json({ dustbins: enriched, recentReadings });
});

router.post('/admin/dustbins', requireAuth, requireRole('admin'), (req, res) => {
  const { bin_code, name, zone, latitude, longitude, fill_level } = req.body as {
    bin_code?: string;
    name?: string;
    zone?: string;
    latitude?: number;
    longitude?: number;
    fill_level?: number;
  };
  const code = String(bin_code || '').trim().toUpperCase();
  const cleanName = String(name || '').trim();
  const cleanZone = String(zone || '').trim();
  const lat = Number(latitude);
  const lng = Number(longitude);
  const fill = Math.max(0, Math.min(100, Math.round(Number(fill_level ?? 15))));

  if (!code || !cleanName || !cleanZone || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    res.status(400).json({ error: 'Bin code, name, zone, and valid GPS coordinates are required.' });
    return;
  }

  const exists = db.prepare('SELECT id FROM Dustbins WHERE bin_code = ?').get(code);
  if (exists) {
    res.status(409).json({ error: `Dustbin code ${code} already exists.` });
    return;
  }

  const status = getDustbinStatus(fill);
  const result = db
    .prepare(
      `INSERT INTO Dustbins (bin_code, name, zone, latitude, longitude, fill_level, status, sensor_mode, battery_pct)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'simulated', 98)`
    )
    .run(code, cleanName, cleanZone, lat, lng, fill, status);

  const binId = Number(result.lastInsertRowid);
  db.prepare(
    `INSERT INTO IoTSensorReadings (dustbin_id, fill_level, temperature_c, battery_pct, source_mode)
     VALUES (?, ?, 22.0, 98, 'simulated')`
  ).run(binId, fill);

  res.status(201).json({ id: binId });
});

router.patch('/admin/dustbins/:id', requireAuth, requireRole('admin', 'authority'), (req, res) => {
  const id = Number(req.params.id);
  const { name, zone, fill_level, sensor_mode } = req.body as {
    name?: string;
    zone?: string;
    fill_level?: number;
    sensor_mode?: string;
  };
  const existing = db.prepare('SELECT * FROM Dustbins WHERE id = ?').get(id) as
    | { id: number; bin_code: string; name: string; fill_level: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Dustbin not found.' });
    return;
  }

  const nextFill =
    fill_level !== undefined ? Math.max(0, Math.min(100, Math.round(Number(fill_level)))) : existing.fill_level;
  const nextStatus = getDustbinStatus(nextFill);
  const nextMode = sensor_mode === 'iot_webhook' ? 'iot_webhook' : 'simulated';

  db.prepare(
    `UPDATE Dustbins
     SET name = COALESCE(?, name),
         zone = COALESCE(?, zone),
         fill_level = ?,
         status = ?,
         sensor_mode = ?,
         last_updated = datetime('now')
     WHERE id = ?`
  ).run(name || null, zone || null, nextFill, nextStatus, nextMode, id);

  db.prepare(
    `INSERT INTO IoTSensorReadings (dustbin_id, fill_level, temperature_c, battery_pct, source_mode)
     VALUES (?, ?, 22.4, 92, ?)`
  ).run(id, nextFill, nextMode);

  if (nextFill >= 76 && existing.fill_level < 76) {
    notifyFullDustbin(id, existing.bin_code, name || existing.name, nextFill);
  }

  res.json({ success: true, fill_level: nextFill, status: nextStatus });
});

router.delete('/admin/dustbins/:id', requireAuth, requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const del = db.prepare('DELETE FROM Dustbins WHERE id = ?').run(id);
  if (del.changes === 0) {
    res.status(404).json({ error: 'Dustbin not found.' });
    return;
  }
  res.json({ success: true });
});

// Simulated sensor mode for demonstrations (clearly labeled)
router.post('/iot/simulate', requireAuth, requireRole('admin', 'authority'), (_req, res) => {
  const bins = db.prepare('SELECT * FROM Dustbins').all() as Array<{
    id: number;
    bin_code: string;
    name: string;
    fill_level: number;
    battery_pct: number;
  }>;

  const updateBin = db.prepare(
    `UPDATE Dustbins
     SET fill_level = ?, status = ?, battery_pct = ?, sensor_mode = 'simulated', last_updated = datetime('now')
     WHERE id = ?`
  );
  const insertReading = db.prepare(
    `INSERT INTO IoTSensorReadings (dustbin_id, fill_level, temperature_c, battery_pct, source_mode)
     VALUES (?, ?, ?, ?, 'simulated')`
  );

  const newlyFull: string[] = [];
  for (const bin of bins) {
    const delta = Math.floor(Math.random() * 19) - 3; // -3% to +15% fill simulation
    const nextFill = Math.max(5, Math.min(100, bin.fill_level + delta));
    const nextStatus = getDustbinStatus(nextFill);
    const nextBattery = Math.max(40, Math.min(100, bin.battery_pct - (Math.random() > 0.7 ? 1 : 0)));
    const temp = Number((20 + Math.random() * 6).toFixed(1));

    updateBin.run(nextFill, nextStatus, nextBattery, bin.id);
    insertReading.run(bin.id, nextFill, temp, nextBattery);

    if (nextFill >= 76 && bin.fill_level < 76) {
      newlyFull.push(bin.bin_code);
      notifyFullDustbin(bin.id, bin.bin_code, bin.name, nextFill);
    }
  }

  res.json({
    mode: 'simulated',
    note: 'Simulated ultrasonic fill-level telemetry cycle recorded for demonstration.',
    updatedCount: bins.length,
    newlyFullBins: newlyFull,
  });
});

// Real IoT Hardware Webhook Endpoint (for ESP32 / LoRaWAN / MQTT bridges)
router.post('/iot/readings', (req, res) => {
  const configuredKey = (process.env.IOT_INGEST_KEY || '').trim();
  if (configuredKey) {
    const provided = req.headers['x-iot-key'];
    if (provided !== configuredKey) {
      res.status(401).json({ error: 'Invalid X-IoT-Key header.' });
      return;
    }
  }

  const { bin_code, fill_level, temperature_c, battery_pct } = req.body as {
    bin_code?: string;
    fill_level?: number;
    temperature_c?: number;
    battery_pct?: number;
  };

  const code = String(bin_code || '').trim().toUpperCase();
  const fill = Number(fill_level);
  if (!code || !Number.isFinite(fill) || fill < 0 || fill > 100) {
    res.status(400).json({ error: 'Valid bin_code and fill_level (0-100) are required.' });
    return;
  }

  const bin = db.prepare('SELECT id, name, fill_level FROM Dustbins WHERE bin_code = ?').get(code) as
    | { id: number; name: string; fill_level: number }
    | undefined;
  if (!bin) {
    res.status(404).json({ error: `Dustbin ${code} is not registered.` });
    return;
  }

  const roundedFill = Math.round(fill);
  const status = getDustbinStatus(roundedFill);
  const temp = Number.isFinite(Number(temperature_c)) ? Number(temperature_c) : 22.0;
  const battery = Number.isFinite(Number(battery_pct)) ? Math.max(0, Math.min(100, Math.round(Number(battery_pct)))) : 90;

  db.prepare(
    `UPDATE Dustbins
     SET fill_level = ?, status = ?, battery_pct = ?, sensor_mode = 'iot_webhook', last_updated = datetime('now')
     WHERE id = ?`
  ).run(roundedFill, status, battery, bin.id);

  db.prepare(
    `INSERT INTO IoTSensorReadings (dustbin_id, fill_level, temperature_c, battery_pct, source_mode)
     VALUES (?, ?, ?, ?, 'iot_webhook')`
  ).run(bin.id, roundedFill, temp, battery);

  if (roundedFill >= 76 && bin.fill_level < 76) {
    notifyFullDustbin(bin.id, code, bin.name, roundedFill);
  }

  res.status(201).json({
    accepted: true,
    bin_code: code,
    fill_level: roundedFill,
    status,
    source_mode: 'iot_webhook',
  });
});

// Authority Collection Tasks & Resolution
router.get('/authority/tasks', requireAuth, requireRole('authority', 'admin'), (_req, res) => {
  const tasks = db
    .prepare(
      `SELECT
        t.*,
        g.location_description AS report_location,
        g.latitude AS report_lat,
        g.longitude AS report_lng,
        g.status AS report_status,
        g.image_url AS report_image,
        c.name AS category_name,
        d.bin_code,
        d.name AS dustbin_name,
        d.fill_level AS dustbin_fill,
        d.latitude AS dustbin_lat,
        d.longitude AS dustbin_lng,
        u.name AS assignee_name
      FROM CollectionTasks t
      LEFT JOIN GarbageReports g ON g.id = t.report_id
      LEFT JOIN WasteCategories c ON c.id = g.category_id
      LEFT JOIN Dustbins d ON d.id = t.dustbin_id
      LEFT JOIN Users u ON u.id = t.assigned_to
      ORDER BY
        CASE t.task_status WHEN 'Assigned' THEN 1 WHEN 'In Progress' THEN 2 ELSE 3 END,
        t.created_at DESC`
    )
    .all();

  res.json({ tasks });
});

router.post('/authority/tasks', requireAuth, requireRole('authority', 'admin'), (req: AuthenticatedRequest, res) => {
  const { report_id, dustbin_id, priority, resolution_notes } = req.body as {
    report_id?: number;
    dustbin_id?: number;
    priority?: string;
    resolution_notes?: string;
  };
  if (!report_id && !dustbin_id) {
    res.status(400).json({ error: 'Provide either report_id or dustbin_id.' });
    return;
  }
  const cleanPriority = ['Low', 'Normal', 'High', 'Urgent'].includes(priority || '') ? priority : 'Normal';
  const result = db
    .prepare(
      `INSERT INTO CollectionTasks (report_id, dustbin_id, assigned_to, priority, task_status, resolution_notes)
       VALUES (?, ?, ?, ?, 'Assigned', ?)`
    )
    .run(report_id || null, dustbin_id || null, req.user!.id, cleanPriority, String(resolution_notes || ''));
  res.status(201).json({ id: Number(result.lastInsertRowid) });
});

router.patch('/authority/tasks/:id', requireAuth, requireRole('authority', 'admin'), (req, res) => {
  const id = Number(req.params.id);
  const { task_status, resolution_notes } = req.body as {
    task_status?: string;
    resolution_notes?: string;
  };
  if (!task_status || !['Assigned', 'In Progress', 'Completed'].includes(task_status)) {
    res.status(400).json({ error: 'Valid task_status (Assigned, In Progress, Completed) is required.' });
    return;
  }

  const task = db.prepare('SELECT * FROM CollectionTasks WHERE id = ?').get(id) as
    | { id: number; report_id: number | null; dustbin_id: number | null }
    | undefined;
  if (!task) {
    res.status(404).json({ error: 'Collection task not found.' });
    return;
  }

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `UPDATE CollectionTasks
       SET task_status = ?,
           resolution_notes = COALESCE(?, resolution_notes),
           completed_at = CASE WHEN ? = 'Completed' THEN datetime('now') ELSE completed_at END
       WHERE id = ?`
    ).run(task_status, resolution_notes || null, task_status, id);

    if (task_status === 'Completed') {
      if (task.report_id) {
        db.prepare(`UPDATE GarbageReports SET status = 'Resolved', updated_at = datetime('now') WHERE id = ?`).run(
          task.report_id
        );
        const rep = db.prepare('SELECT user_id, location_description FROM GarbageReports WHERE id = ?').get(task.report_id) as
          | { user_id: number; location_description: string }
          | undefined;
        if (rep) {
          db.prepare(
            `INSERT INTO Notifications (user_id, type, title, message, related_entity_id)
             VALUES (?, 'report_resolved', 'Report Resolved', ?, ?)`
          ).run(
            rep.user_id,
            `Waste collection at ${rep.location_description} (Report #${task.report_id}) has been completed and resolved.`,
            task.report_id
          );
        }
      }
      if (task.dustbin_id) {
        db.prepare(
          `UPDATE Dustbins SET fill_level = 8, status = 'Empty', last_updated = datetime('now') WHERE id = ?`
        ).run(task.dustbin_id);
        db.prepare(
          `INSERT INTO IoTSensorReadings (dustbin_id, fill_level, temperature_c, battery_pct, source_mode)
           VALUES (?, 8, 21.5, 95, 'simulated')`
        ).run(task.dustbin_id);
      }
    }

    db.exec('COMMIT;');
    res.json({ success: true });
  } catch (err) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update task.' });
  }
});

// Direct authority resolve report endpoint
router.post('/authority/reports/:id/resolve', requireAuth, requireRole('authority', 'admin'), (req: AuthenticatedRequest, res) => {
  const reportId = Number(req.params.id);
  const { resolution_notes } = req.body as { resolution_notes?: string };

  const rep = db.prepare('SELECT id, user_id, status, location_description FROM GarbageReports WHERE id = ?').get(reportId) as
    | { id: number; user_id: number; status: string; location_description: string }
    | undefined;
  if (!rep) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  if (rep.status !== 'Approved' && rep.status !== 'Resolved') {
    res.status(400).json({ error: 'Only Approved reports can be marked Resolved by collection authorities.' });
    return;
  }

  db.prepare(`UPDATE GarbageReports SET status = 'Resolved', updated_at = datetime('now') WHERE id = ?`).run(reportId);
  db.prepare(
    `UPDATE CollectionTasks SET task_status = 'Completed', resolution_notes = COALESCE(?, resolution_notes), completed_at = datetime('now')
     WHERE report_id = ?`
  ).run(resolution_notes || 'Cleared by waste management crew.', reportId);

  db.prepare(
    `INSERT INTO Notifications (user_id, type, title, message, related_entity_id)
     VALUES (?, 'report_resolved', 'Report Resolved', ?, ?)`
  ).run(
    rep.user_id,
    `Your approved report #${reportId} at ${rep.location_description} has been cleared and marked Resolved.`,
    reportId
  );

  res.json({ success: true });
});

// Analytics & Admin Overview
router.get('/analytics', requireAuth, (_req, res) => {
  const dailyReports = db
    .prepare(
      `SELECT strftime('%Y-%m-%d', created_at) AS day, COUNT(*) AS total
       FROM GarbageReports
       WHERE created_at >= datetime('now', '-21 days')
       GROUP BY strftime('%Y-%m-%d', created_at)
       ORDER BY day ASC`
    )
    .all();

  const monthlyReports = db
    .prepare(
      `SELECT
        strftime('%Y-%m', created_at) AS month,
        COUNT(*) AS total,
        SUM(CASE WHEN status IN ('Approved', 'Resolved') THEN 1 ELSE 0 END) AS approved
       FROM GarbageReports
       GROUP BY strftime('%Y-%m', created_at)
       ORDER BY month ASC`
    )
    .all();

  const categoryDistribution = db
    .prepare(
      `SELECT
        c.name,
        c.color_hex,
        c.base_xp,
        c.estimated_co2_kg_per_report,
        c.estimated_kg_diverted,
        COUNT(g.id) AS report_count,
        SUM(CASE WHEN g.status IN ('Approved', 'Resolved') THEN 1 ELSE 0 END) AS verified_count
      FROM WasteCategories c
      LEFT JOIN GarbageReports g ON g.category_id = c.id
      GROUP BY c.id
      ORDER BY report_count DESC, c.id ASC`
    )
    .all();

  const statusBreakdown = db
    .prepare(
      `SELECT status, COUNT(*) AS count
       FROM GarbageReports
       GROUP BY status`
    )
    .all();

  const dustbinStatus = db
    .prepare(
      `SELECT status, COUNT(*) AS count, ROUND(AVG(fill_level), 1) AS avg_fill
       FROM Dustbins
       GROUP BY status`
    )
    .all();

  const citizenParticipation = db
    .prepare(
      `SELECT u.neighborhood, COUNT(DISTINCT u.id) AS citizens, COUNT(g.id) AS reports
       FROM Users u
       LEFT JOIN GarbageReports g ON g.user_id = u.id
       WHERE u.role = 'citizen'
       GROUP BY u.neighborhood
       ORDER BY reports DESC`
    )
    .all();

  const impactTotals = db
    .prepare(
      `SELECT
        COUNT(g.id) AS verified_reports,
        COALESCE(SUM(c.estimated_co2_kg_per_report), 0) AS est_co2_kg,
        COALESCE(SUM(c.estimated_kg_diverted), 0) AS est_waste_kg
      FROM GarbageReports g
      JOIN WasteCategories c ON c.id = g.category_id
      WHERE g.status IN ('Approved', 'Resolved')`
    )
    .get() as { verified_reports: number; est_co2_kg: number; est_waste_kg: number };

  const methodologyCfg = db
    .prepare(`SELECT value FROM SystemConfig WHERE key = 'impact_methodology_note'`)
    .get() as { value: string } | undefined;

  res.json({
    dailyReports,
    monthlyReports,
    categoryDistribution,
    statusBreakdown,
    dustbinStatus,
    citizenParticipation,
    estimatedImpact: {
      verified_reports: impactTotals.verified_reports || 0,
      estimated_co2_saved_kg: Number((impactTotals.est_co2_kg || 0).toFixed(2)),
      estimated_waste_diverted_kg: Number((impactTotals.est_waste_kg || 0).toFixed(2)),
      is_estimate: true,
      methodology_note:
        methodologyCfg?.value ||
        'Values are planning estimates calculated from configurable per-category conversion assumptions.',
    },
  });
});

router.get('/admin/overview', requireAuth, requireRole('admin'), (_req, res) => {
  const citizens = (db.prepare(`SELECT COUNT(*) AS c FROM Users WHERE role = 'citizen'`).get() as { c: number }).c;
  const reports = db
    .prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending,
        SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) AS approved,
        SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) AS rejected,
        SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) AS resolved
       FROM GarbageReports`
    )
    .get() as Record<string, number>;
  const xpDistributed = (db.prepare(`SELECT COALESCE(SUM(points), 0) AS s FROM Rewards`).get() as { s: number }).s;
  const activeBins = (db.prepare(`SELECT COUNT(*) AS c FROM Dustbins`).get() as { c: number }).c;
  const fullBins = (db.prepare(`SELECT COUNT(*) AS c FROM Dustbins WHERE status = 'Full'`).get() as { c: number }).c;

  res.json({
    kpis: {
      total_citizens: citizens,
      total_reports: reports.total || 0,
      pending_reports: reports.pending || 0,
      approved_reports: reports.approved || 0,
      rejected_reports: reports.rejected || 0,
      resolved_reports: reports.resolved || 0,
      total_xp_distributed: xpDistributed || 0,
      active_dustbins: activeBins,
      full_dustbins: fullBins,
    },
  });
});

router.get('/admin/citizens', requireAuth, requireRole('admin'), (_req, res) => {
  const users = db
    .prepare(
      `SELECT
        u.id, u.name, u.email, u.role, u.avatar_url, u.neighborhood, u.total_xp, u.created_at,
        (SELECT COUNT(*) FROM GarbageReports g WHERE g.user_id = u.id) AS total_reports,
        (SELECT COUNT(*) FROM GarbageReports g WHERE g.user_id = u.id AND g.status IN ('Approved', 'Resolved')) AS approved_reports,
        (SELECT COUNT(*) FROM UserBadges ub WHERE ub.user_id = u.id) AS badge_count
      FROM Users u
      ORDER BY u.total_xp DESC, u.created_at DESC`
    )
    .all();
  res.json({ users });
});

router.patch('/admin/categories/:id', requireAuth, requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const { base_xp, estimated_co2_kg_per_report, estimated_kg_diverted } = req.body as {
    base_xp?: number;
    estimated_co2_kg_per_report?: number;
    estimated_kg_diverted?: number;
  };
  const existing = db.prepare('SELECT id FROM WasteCategories WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }
  db.prepare(
    `UPDATE WasteCategories
     SET base_xp = COALESCE(?, base_xp),
         estimated_co2_kg_per_report = COALESCE(?, estimated_co2_kg_per_report),
         estimated_kg_diverted = COALESCE(?, estimated_kg_diverted)
     WHERE id = ?`
  ).run(
    base_xp !== undefined ? Math.max(0, Math.round(Number(base_xp))) : null,
    estimated_co2_kg_per_report !== undefined ? Math.max(0, Number(estimated_co2_kg_per_report)) : null,
    estimated_kg_diverted !== undefined ? Math.max(0, Number(estimated_kg_diverted)) : null,
    id
  );
  res.json({ success: true });
});

router.get('/admin/config', requireAuth, (_req, res) => {
  const rows = db.prepare('SELECT key, value, updated_at FROM SystemConfig').all() as Array<{
    key: string;
    value: string;
  }>;
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value;
  res.json({ config: map });
});

router.patch('/admin/config', requireAuth, requireRole('admin'), (req, res) => {
  const updates = req.body as Record<string, unknown>;
  const allowedKeys = new Set([
    'impact_methodology_note',
    'ai_external_model_endpoint',
    'ai_default_mode',
    'monthly_citizen_xp_goal',
  ]);
  const upsert = db.prepare(
    `INSERT INTO SystemConfig (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  );
  for (const [k, v] of Object.entries(updates)) {
    if (allowedKeys.has(k)) {
      upsert.run(k, String(v ?? ''));
    }
  }
  res.json({ success: true });
});

export default router;
