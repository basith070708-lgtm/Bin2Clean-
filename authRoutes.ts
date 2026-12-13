import crypto from 'crypto';
import { Router } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import {
  type AuthenticatedRequest,
  getUserById,
  hashPassword,
  requireAuth,
  signSessionToken,
  verifyPassword,
} from '../auth.ts';
import { db, recalculateLeaderboard } from '../db.ts';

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

const avatarUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
      const ext = EXT_MAP[file.mimetype] || '.jpg';
      cb(null, `avatar_${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      cb(new Error('Only JPG, PNG, and WebP images up to 5 MB are allowed.'));
      return;
    }
    cb(null, true);
  },
});

router.get('/status', (_req, res) => {
  const adminRow = db.prepare(`SELECT COUNT(*) AS c FROM Users WHERE role = 'admin'`).get() as { c: number };
  res.json({
    adminExists: adminRow.c > 0,
    adminPasscodeConfigured: Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
  });
});

router.post('/register', (req, res) => {
  try {
    const { name, email, password, role, neighborhood, adminPasscode } = req.body as {
      name?: string;
      email?: string;
      password?: string;
      role?: string;
      neighborhood?: string;
      adminPasscode?: string;
    };

    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanNeighborhood = String(neighborhood || 'Central Eco District').trim();
    const targetRole = role === 'authority' || role === 'admin' ? role : 'citizen';

    if (cleanName.length < 2 || cleanName.length > 80) {
      res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!password || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    if (targetRole === 'admin') {
      const configuredPasscode = (process.env.ADMIN_PASSCODE || '').trim();
      if (!configuredPasscode) {
        res.status(403).json({
          error: 'Admin registration requires ADMIN_PASSCODE in server environment, or use First-Run Admin Claim if no admin exists yet.',
        });
        return;
      }
      if (adminPasscode !== configuredPasscode) {
        res.status(403).json({ error: 'Invalid admin authorization passcode.' });
        return;
      }
    }

    const existing = db.prepare('SELECT id FROM Users WHERE email = ?').get(cleanEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const passwordHash = hashPassword(password);
    const result = db
      .prepare(
        `INSERT INTO Users (name, email, password_hash, role, neighborhood, total_xp)
         VALUES (?, ?, ?, ?, ?, 0)`
      )
      .run(cleanName, cleanEmail, passwordHash, targetRole, cleanNeighborhood);

    const newId = Number(result.lastInsertRowid);
    if (targetRole === 'citizen') {
      recalculateLeaderboard(false);
    }

    db.prepare(
      `INSERT INTO Notifications (user_id, type, title, message)
       VALUES (?, 'welcome', 'Welcome to Bin2Clean', 'Your account is active. Start reporting waste or monitoring smart dustbins.')`
    ).run(newId);

    const user = getUserById(newId)!;
    const token = signSessionToken(user);
    res.status(201).json({ token, user });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Registration failed.' });
  }
});

router.post('/claim-admin', (req, res) => {
  try {
    const configuredPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const adminRow = db.prepare(`SELECT COUNT(*) AS c FROM Users WHERE role = 'admin'`).get() as { c: number };

    if (adminRow.c > 0 && !configuredPasscode) {
      res.status(403).json({ error: 'An administrator account has already been claimed. Please sign in.' });
      return;
    }

    const { name, email, password, adminPasscode } = req.body as {
      name?: string;
      email?: string;
      password?: string;
      adminPasscode?: string;
    };

    if (configuredPasscode && adminPasscode !== configuredPasscode) {
      res.status(403).json({ error: 'Invalid ADMIN_PASSCODE.' });
      return;
    }

    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Please provide an administrator name.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (!password || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM Users WHERE email = ?').get(cleanEmail);
    if (existing) {
      res.status(409).json({ error: 'Email is already registered.' });
      return;
    }

    const hash = hashPassword(password);
    const result = db
      .prepare(
        `INSERT INTO Users (name, email, password_hash, role, neighborhood, total_xp)
         VALUES (?, ?, ?, 'admin', 'City Operations HQ', 0)`
      )
      .run(cleanName, cleanEmail, hash);

    const user = getUserById(Number(result.lastInsertRowid))!;
    const token = signSessionToken(user);
    res.status(201).json({ token, user });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Admin setup failed.' });
  }
});

router.post('/login', (req, res) => {
  try {
    const { email, password } = req.body as { email?: string; password?: string };
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const row = db
      .prepare('SELECT id, name, email, password_hash, role, avatar_url, neighborhood, total_xp FROM Users WHERE email = ?')
      .get(cleanEmail) as
      | {
          id: number;
          name: string;
          email: string;
          password_hash: string;
          role: 'citizen' | 'admin' | 'authority';
          avatar_url: string;
          neighborhood: string;
          total_xp: number;
        }
      | undefined;

    if (!row) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const configuredPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const isAdminPasscodeMatch =
      row.role === 'admin' && configuredPasscode.length > 0 && password === configuredPasscode;

    if (!isAdminPasscodeMatch && !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const user = {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      avatar_url: row.avatar_url,
      neighborhood: row.neighborhood,
      total_xp: row.total_xp,
    };
    const token = signSessionToken(user);
    res.json({ token, user });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Sign-in failed.' });
  }
});

// Sandbox quick sign-in strictly for seeded non-privileged demo Citizen & Authority accounts
router.post('/demo', (req, res) => {
  const { role } = req.body as { role?: string };
  if (role !== 'citizen' && role !== 'authority') {
    res.status(403).json({ error: 'Demo quick sign-in is only available for Citizen and Authority sandbox profiles.' });
    return;
  }
  const email = role === 'citizen' ? 'kavya.murugan@bin2clean.local' : 'selvi.natarajan@bin2clean.local';
  const row = db
    .prepare('SELECT id, name, email, role, avatar_url, neighborhood, total_xp FROM Users WHERE email = ? AND role = ?')
    .get(email, role) as
    | {
        id: number;
        name: string;
        email: string;
        role: 'citizen' | 'authority';
        avatar_url: string;
        neighborhood: string;
        total_xp: number;
      }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Demo profile not found.' });
    return;
  }
  const token = signSessionToken(row);
  res.json({ token, user: row });
});

router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

router.patch('/profile', requireAuth, avatarUpload.single('avatar'), (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id;
    const { name, neighborhood } = req.body as { name?: string; neighborhood?: string };
    const cleanName = String(name || req.user!.name).trim();
    const cleanNeighborhood = String(neighborhood || req.user!.neighborhood).trim();

    if (cleanName.length < 2 || cleanName.length > 80) {
      res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
      return;
    }

    let avatarUrl = req.user!.avatar_url;
    if (req.file) {
      avatarUrl = `/uploads/${req.file.filename}`;
    }

    db.prepare(`UPDATE Users SET name = ?, neighborhood = ?, avatar_url = ? WHERE id = ?`).run(
      cleanName,
      cleanNeighborhood,
      avatarUrl,
      userId
    );

    const updated = getUserById(userId);
    res.json({ user: updated });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Profile update failed.' });
  }
});

export default router;
