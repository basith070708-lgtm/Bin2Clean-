import crypto from 'crypto';
import { Router } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import {
  classifyWasteWithDemoHeuristic,
  classifyWasteWithGemini,
  getMimeFromFilename,
} from '../aiClassifier.ts';
import { type AuthenticatedRequest, requireAuth, requireRole } from '../auth.ts';
import { db, evaluateAndUnlockBadges, recalculateLeaderboard } from '../db.ts';

const router = Router();

const uploadsDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const EXT_MAP: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const reportUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
      const ext = EXT_MAP[file.mimetype] || '.jpg';
      cb(null, `report_${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      cb(new Error('Invalid file type. Only JPG, PNG, and WebP images under 5 MB are allowed.'));
      return;
    }
    cb(null, true);
  },
});

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      cb(new Error('Invalid file type. Only JPG, PNG, and WebP images under 5 MB are allowed.'));
      return;
    }
    cb(null, true);
  },
});

router.get('/categories', (_req, res) => {
  const rows = db.prepare('SELECT * FROM WasteCategories ORDER BY id ASC').all();
  res.json({ categories: rows });
});

router.post('/ai/classify', requireAuth, memoryUpload.single('image'), async (req: AuthenticatedRequest, res) => {
  try {
    const requestedMode = req.body?.mode === 'demo_heuristic' ? 'demo_heuristic' : 'gemini_vision';

    let buffer: Buffer | null = null;
    let mimeType = 'image/jpeg';
    let filename = 'upload.jpg';

    if (req.file) {
      buffer = req.file.buffer;
      mimeType = req.file.mimetype;
      filename = req.file.originalname;
    } else if (typeof req.body?.sampleImage === 'string') {
      // Allow testing AI classifier on bundled sample images safely
      const allowedSamples: Record<string, string> = {
        plastic: 'src/assets/images/sample_plastic_waste_1796289228412.jpg',
        organic: 'src/assets/images/sample_organic_waste_1796289227846.jpg',
        metal_glass: 'src/assets/images/sample_metal_glass_waste_1796289227399.jpg',
      };
      const rel = allowedSamples[req.body.sampleImage];
      if (rel) {
        const resolved = path.resolve(process.cwd(), rel);
        if (fs.existsSync(resolved)) {
          buffer = fs.readFileSync(resolved);
          mimeType = getMimeFromFilename(resolved);
          filename = path.basename(resolved);
        }
      }
    }

    if (!buffer) {
      res.status(400).json({ error: 'Please upload a garbage photo to classify.' });
      return;
    }

    if (requestedMode === 'demo_heuristic') {
      const result = classifyWasteWithDemoHeuristic(filename, buffer);
      res.json({ classification: result });
      return;
    }

    const result = await classifyWasteWithGemini(buffer, mimeType);
    res.json({ classification: result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI classification failed.';
    res.status(502).json({ error: message });
  }
});

router.get('/reports', requireAuth, (req: AuthenticatedRequest, res) => {
  const statusFilter = typeof req.query.status === 'string' ? req.query.status : '';
  const scope = typeof req.query.scope === 'string' ? req.query.scope : '';
  const user = req.user!;

  let sql = `
    SELECT
      g.*,
      u.name AS reporter_name,
      u.neighborhood AS reporter_neighborhood,
      c.name AS category_name,
      c.base_xp AS category_base_xp,
      c.color_hex AS category_color,
      c.estimated_co2_kg_per_report,
      c.estimated_kg_diverted
    FROM GarbageReports g
    JOIN Users u ON u.id = g.user_id
    JOIN WasteCategories c ON c.id = g.category_id
  `;

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (user.role === 'citizen') {
    if (scope === 'map') {
      conditions.push(`(g.user_id = ? OR g.status IN ('Approved', 'Resolved'))`);
      params.push(user.id);
    } else {
      conditions.push(`g.user_id = ?`);
      params.push(user.id);
    }
  } else if (user.role === 'authority') {
    conditions.push(`g.status IN ('Approved', 'Resolved')`);
  }

  if (statusFilter && ['Pending', 'Approved', 'Rejected', 'Resolved'].includes(statusFilter)) {
    conditions.push(`g.status = ?`);
    params.push(statusFilter);
  }

  if (conditions.length > 0) {
    sql += ` WHERE ` + conditions.join(' AND ');
  }

  sql += ` ORDER BY g.created_at DESC, g.id DESC`;

  const rows = db.prepare(sql).all(...params);
  res.json({ reports: rows });
});

router.post('/reports', requireAuth, reportUpload.single('image'), (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const {
      category_id,
      latitude,
      longitude,
      location_description,
      notes,
      ai_predicted_category,
      ai_confidence,
      ai_classifier_mode,
      ai_reasoning,
      sample_image_url,
    } = req.body as Record<string, string | undefined>;

    const catId = Number(category_id);
    const lat = Number(latitude);
    const lng = Number(longitude);
    const locDesc = String(location_description || '').trim();
    const cleanNotes = String(notes || '').trim();

    if (!Number.isInteger(catId) || catId <= 0) {
      res.status(400).json({ error: 'Please select a valid waste category.' });
      return;
    }
    const categoryRow = db.prepare('SELECT id, name FROM WasteCategories WHERE id = ?').get(catId) as
      | { id: number; name: string }
      | undefined;
    if (!categoryRow) {
      res.status(400).json({ error: 'Selected waste category does not exist.' });
      return;
    }

    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid GPS latitude and longitude coordinates are required.' });
      return;
    }
    if (locDesc.length < 3 || locDesc.length > 240) {
      res.status(400).json({ error: 'Location description must be between 3 and 240 characters.' });
      return;
    }

    let imageUrl = '';
    if (req.file) {
      imageUrl = `/uploads/${req.file.filename}`;
    } else if (
      sample_image_url &&
      [
        '/src/assets/images/sample_plastic_waste_1796289228412.jpg',
        '/src/assets/images/sample_organic_waste_1796289227846.jpg',
        '/src/assets/images/sample_metal_glass_waste_1796289227399.jpg',
      ].includes(sample_image_url)
    ) {
      imageUrl = sample_image_url;
    } else {
      res.status(400).json({ error: 'Please upload a garbage photo for verification.' });
      return;
    }

    const parsedConfidence = ai_confidence !== undefined && ai_confidence !== '' && !Number.isNaN(Number(ai_confidence))
      ? Number(ai_confidence)
      : null;

    const insertRes = db
      .prepare(
        `INSERT INTO GarbageReports (
          user_id, category_id, ai_predicted_category, ai_confidence, ai_classifier_mode, ai_reasoning,
          image_url, latitude, longitude, location_description, notes, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')`
      )
      .run(
        user.id,
        catId,
        ai_predicted_category || null,
        parsedConfidence,
        ai_classifier_mode || 'manual',
        ai_reasoning || '',
        imageUrl,
        lat,
        lng,
        locDesc,
        cleanNotes
      );

    const reportId = Number(insertRes.lastInsertRowid);

    db.prepare(
      `INSERT INTO Notifications (user_id, type, title, message, related_entity_id)
       VALUES (?, 'report_submitted', 'Garbage Report Submitted', ?, ?)`
    ).run(user.id, `Report #${reportId} (${categoryRow.name}) at ${locDesc} is pending admin review.`, reportId);

    const created = db
      .prepare(
        `SELECT g.*, c.name AS category_name, c.color_hex AS category_color
         FROM GarbageReports g JOIN WasteCategories c ON c.id = g.category_id
         WHERE g.id = ?`
      )
      .get(reportId);

    res.status(201).json({ report: created });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to submit report.' });
  }
});

router.post('/admin/reports/:id/review', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const reportId = Number(req.params.id);
  const { decision, review_notes, custom_xp } = req.body as {
    decision?: string;
    review_notes?: string;
    custom_xp?: number;
  };

  if (!Number.isInteger(reportId) || reportId <= 0) {
    res.status(400).json({ error: 'Invalid report ID.' });
    return;
  }
  if (decision !== 'Approved' && decision !== 'Rejected') {
    res.status(400).json({ error: 'Decision must be Approved or Rejected.' });
    return;
  }

  const report = db
    .prepare(
      `SELECT g.*, c.base_xp, c.name AS category_name
       FROM GarbageReports g
       JOIN WasteCategories c ON c.id = g.category_id
       WHERE g.id = ?`
    )
    .get(reportId) as
    | {
        id: number;
        user_id: number;
        status: string;
        base_xp: number;
        category_name: string;
        location_description: string;
      }
    | undefined;

  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }

  try {
    db.exec('BEGIN IMMEDIATE;');

    const existingReward = db.prepare('SELECT id, points FROM Rewards WHERE report_id = ?').get(reportId) as
      | { id: number; points: number }
      | undefined;

    let xpCredited = 0;
    let unlockedBadges: Array<{ id: number; name: string; tier: string }> = [];

    if (decision === 'Approved') {
      const targetXp =
        typeof custom_xp === 'number' && Number.isFinite(custom_xp) && custom_xp >= 0 && custom_xp <= 500
          ? Math.round(custom_xp)
          : report.base_xp;

      db.prepare(
        `UPDATE GarbageReports
         SET status = 'Approved', reviewed_by = ?, review_notes = ?,
             xp_awarded = CASE WHEN xp_awarded = 0 THEN ? ELSE xp_awarded END,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(req.user!.id, String(review_notes || 'Verified by administrator.'), existingReward ? existingReward.points : targetXp, reportId);

      // Duplicate reward prevention check + UNIQUE(report_id) constraint
      if (!existingReward) {
        db.prepare(
          `INSERT INTO Rewards (user_id, report_id, points, reason, awarded_by)
           VALUES (?, ?, ?, ?, ?)`
        ).run(
          report.user_id,
          reportId,
          targetXp,
          `Approved ${report.category_name} report #${reportId}`,
          req.user!.id
        );
        db.prepare(`UPDATE Users SET total_xp = total_xp + ? WHERE id = ?`).run(targetXp, report.user_id);
        xpCredited = targetXp;

        db.prepare(
          `INSERT INTO Notifications (user_id, type, title, message, related_entity_id)
           VALUES (?, 'report_approved', 'Report Approved', ?, ?)`
        ).run(
          report.user_id,
          `Your ${report.category_name} report #${reportId} at ${report.location_description} was approved.`,
          reportId
        );
        db.prepare(
          `INSERT INTO Notifications (user_id, type, title, message, related_entity_id)
           VALUES (?, 'xp_credited', ?, ?, ?)`
        ).run(
          report.user_id,
          `+${targetXp} XP Credited`,
          `Earned ${targetXp} XP for verified ${report.category_name} report #${reportId}.`,
          reportId
        );
      }

      // Create a collection task if one doesn't exist yet for this report
      const existingTask = db.prepare('SELECT id FROM CollectionTasks WHERE report_id = ?').get(reportId);
      if (!existingTask) {
        const authority = db.prepare(`SELECT id FROM Users WHERE role = 'authority' ORDER BY id ASC LIMIT 1`).get() as
          | { id: number }
          | undefined;
        db.prepare(
          `INSERT INTO CollectionTasks (report_id, assigned_to, priority, task_status, resolution_notes)
           VALUES (?, ?, 'Normal', 'Assigned', 'Auto-queued upon admin report approval.')`
        ).run(reportId, authority?.id ?? null);
      }

      unlockedBadges = evaluateAndUnlockBadges(report.user_id, true);
      recalculateLeaderboard(true);
    } else {
      db.prepare(
        `UPDATE GarbageReports
         SET status = 'Rejected', reviewed_by = ?, review_notes = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(req.user!.id, String(review_notes || 'Report could not be verified.'), reportId);

      db.prepare(
        `INSERT INTO Notifications (user_id, type, title, message, related_entity_id)
         VALUES (?, 'report_rejected', 'Report Rejected', ?, ?)`
      ).run(
        report.user_id,
        `Report #${reportId} was marked Rejected. Note: ${String(review_notes || 'Please provide a clearer photo.')}`,
        reportId
      );
    }

    db.exec('COMMIT;');

    res.json({
      success: true,
      reportId,
      decision,
      xpCredited,
      duplicateRewardPrevented: decision === 'Approved' && Boolean(existingReward),
      unlockedBadges,
    });
  } catch (err) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Review failed.' });
  }
});

export default router;
