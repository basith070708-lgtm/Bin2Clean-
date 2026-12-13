import { DatabaseSync } from 'node:sqlite';
import path from 'path';

const dbPath = path.resolve(process.cwd(), 'bin2clean.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function getDustbinStatus(fillLevel: number): 'Empty' | 'Half Full' | 'Full' {
  if (fillLevel <= 30) return 'Empty';
  if (fillLevel <= 75) return 'Half Full';
  return 'Full';
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS Users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('citizen', 'admin', 'authority')),
      avatar_url TEXT DEFAULT '',
      neighborhood TEXT DEFAULT 'Central Eco District',
      total_xp INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS WasteCategories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      base_xp INTEGER NOT NULL DEFAULT 25,
      estimated_co2_kg_per_report REAL NOT NULL DEFAULT 1.8,
      estimated_kg_diverted REAL NOT NULL DEFAULT 2.5,
      color_hex TEXT NOT NULL DEFAULT '#16A34A',
      description TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS GarbageReports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      category_id INTEGER NOT NULL,
      ai_predicted_category TEXT DEFAULT NULL,
      ai_confidence REAL DEFAULT NULL,
      ai_classifier_mode TEXT DEFAULT 'manual',
      ai_reasoning TEXT DEFAULT '',
      image_url TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      location_description TEXT NOT NULL,
      notes TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Resolved')),
      reviewed_by INTEGER DEFAULT NULL,
      review_notes TEXT DEFAULT '',
      xp_awarded INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES Users(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES WasteCategories(id),
      FOREIGN KEY (reviewed_by) REFERENCES Users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS Dustbins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bin_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      zone TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      fill_level INTEGER NOT NULL DEFAULT 0 CHECK (fill_level >= 0 AND fill_level <= 100),
      status TEXT NOT NULL DEFAULT 'Empty' CHECK (status IN ('Empty', 'Half Full', 'Full')),
      sensor_mode TEXT NOT NULL DEFAULT 'simulated' CHECK (sensor_mode IN ('simulated', 'iot_webhook')),
      battery_pct INTEGER NOT NULL DEFAULT 95,
      last_updated TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS IoTSensorReadings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dustbin_id INTEGER NOT NULL,
      fill_level INTEGER NOT NULL,
      temperature_c REAL NOT NULL DEFAULT 22.5,
      battery_pct INTEGER NOT NULL DEFAULT 95,
      source_mode TEXT NOT NULL DEFAULT 'simulated',
      recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (dustbin_id) REFERENCES Dustbins(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS Badges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      required_approved_reports INTEGER NOT NULL,
      icon_key TEXT NOT NULL,
      tier TEXT NOT NULL DEFAULT 'Standard'
    );

    CREATE TABLE IF NOT EXISTS UserBadges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      badge_id INTEGER NOT NULL,
      unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, badge_id),
      FOREIGN KEY (user_id) REFERENCES Users(id) ON DELETE CASCADE,
      FOREIGN KEY (badge_id) REFERENCES Badges(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS Rewards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      report_id INTEGER UNIQUE,
      points INTEGER NOT NULL,
      reason TEXT NOT NULL,
      awarded_by INTEGER DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES Users(id) ON DELETE CASCADE,
      FOREIGN KEY (report_id) REFERENCES GarbageReports(id) ON DELETE CASCADE,
      FOREIGN KEY (awarded_by) REFERENCES Users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS Leaderboard (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      weekly_xp INTEGER NOT NULL DEFAULT 0,
      monthly_xp INTEGER NOT NULL DEFAULT 0,
      all_time_xp INTEGER NOT NULL DEFAULT 0,
      approved_count INTEGER NOT NULL DEFAULT 0,
      badge_count INTEGER NOT NULL DEFAULT 0,
      rank_position INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES Users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS Notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      related_entity_id INTEGER DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES Users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS CollectionTasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_id INTEGER DEFAULT NULL,
      dustbin_id INTEGER DEFAULT NULL,
      assigned_to INTEGER DEFAULT NULL,
      priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ('Low', 'Normal', 'High', 'Urgent')),
      task_status TEXT NOT NULL DEFAULT 'Assigned' CHECK (task_status IN ('Assigned', 'In Progress', 'Completed')),
      resolution_notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT DEFAULT NULL,
      FOREIGN KEY (report_id) REFERENCES GarbageReports(id) ON DELETE SET NULL,
      FOREIGN KEY (dustbin_id) REFERENCES Dustbins(id) ON DELETE SET NULL,
      FOREIGN KEY (assigned_to) REFERENCES Users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS SystemConfig (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  seedInitialData();
}

function seedInitialData(): void {
  const catCount = db.prepare('SELECT COUNT(*) AS c FROM WasteCategories').get() as { c: number };
  if (catCount.c === 0) {
    const insertCat = db.prepare(`
      INSERT INTO WasteCategories (name, base_xp, estimated_co2_kg_per_report, estimated_kg_diverted, color_hex, description)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const categories = [
      ['Plastic', 35, 2.4, 3.2, '#16A34A', 'PET bottles, HDPE containers, packaging films, and rigid polymers'],
      ['Paper', 25, 1.6, 2.8, '#0D9488', 'Cardboard boxes, office paper, newspapers, and clean fiber packaging'],
      ['Metal', 45, 4.1, 2.1, '#2563EB', 'Aluminum beverage cans, tin containers, and scrap metal items'],
      ['Glass', 40, 1.9, 3.6, '#7C3AED', 'Clear, green, and amber glass bottles and jars'],
      ['Organic Waste', 30, 1.3, 4.5, '#65A30D', 'Food scraps, yard trimmings, leaves, and compostable organics'],
      ['General Waste', 20, 0.8, 2.0, '#64748B', 'Mixed residual street litter requiring municipal sweep or containment'],
    ] as const;
    for (const c of categories) {
      insertCat.run(...c);
    }
  }

  const badgeCount = db.prepare('SELECT COUNT(*) AS c FROM Badges').get() as { c: number };
  if (badgeCount.c === 0) {
    const insertBadge = db.prepare(`
      INSERT INTO Badges (slug, name, description, required_approved_reports, icon_key, tier)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const badges = [
      ['first-report', 'First Report', 'First approved garbage report verified by platform moderators.', 1, 'sprout', 'Bronze'],
      ['eco-starter', 'Eco Starter', 'Reached 5 approved garbage reports helping keep streets clean.', 5, 'leaf', 'Bronze'],
      ['eco-warrior', 'Eco Warrior', 'Reached 10 approved garbage reports with consistent civic impact.', 10, 'shield', 'Silver'],
      ['green-hero', 'Green Hero', 'Reached 25 approved garbage reports across city neighborhoods.', 25, 'award', 'Gold'],
      ['recycling-master', 'Recycling Master', 'Reached 50 approved garbage reports with verified categorization.', 50, 'recycle', 'Platinum'],
      ['clean-city-champion', 'Clean City Champion', 'Reached 100 approved garbage reports — apex urban sustainability leader.', 100, 'crown', 'Emerald'],
    ] as const;
    for (const b of badges) {
      insertBadge.run(...b);
    }
  }

  const cfgCount = db.prepare('SELECT COUNT(*) AS c FROM SystemConfig').get() as { c: number };
  if (cfgCount.c === 0) {
    const insertCfg = db.prepare('INSERT INTO SystemConfig (key, value) VALUES (?, ?)');
    insertCfg.run('impact_methodology_note', 'Estimated environmental savings use configurable municipal conversion factors per verified report (e.g., 2.4 kg CO2e & 3.2 kg material per Plastic report). Figures are planning estimates, not direct physical weighbridge measurements.');
    insertCfg.run('ai_external_model_endpoint', '');
    insertCfg.run('ai_default_mode', 'gemini_vision');
    insertCfg.run('monthly_citizen_xp_goal', '500');
  }

  const userCount = db.prepare('SELECT COUNT(*) AS c FROM Users').get() as { c: number };
  if (userCount.c === 0) {
    const insertUser = db.prepare(`
      INSERT INTO Users (name, email, password_hash, role, avatar_url, neighborhood, total_xp, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Demo sandbox accounts use sentinel '!demo_sandbox_only' (cannot be used with password login; accessed via /api/auth/demo for citizen/authority sandbox)
    const citizens = [
      ['Kavya Murugan', 'kavya.murugan@bin2clean.local', '!demo_sandbox_only', 'citizen', '/src/assets/images/avatar_citizen_maya_1796289225813.jpg', 'Anna Nagar', 0, '2026-10-04 09:15:00'],
      ['Aravind Subramanian', 'aravind.subramanian@bin2clean.local', '!demo_sandbox_only', 'citizen', '', 'Tallakulam', 0, '2026-10-08 11:20:00'],
      ['Divya Balasubramanian', 'divya.bala@bin2clean.local', '!demo_sandbox_only', 'citizen', '', 'Goripalayam', 0, '2026-10-12 14:40:00'],
      ['Karthik Pandian', 'karthik.pandian@bin2clean.local', '!demo_sandbox_only', 'citizen', '', 'Mattuthavani', 0, '2026-10-18 16:00:00'],
      ['Nandhini Rajendran', 'nandhini.r@bin2clean.local', '!demo_sandbox_only', 'citizen', '', 'Simmakkal', 0, '2026-10-22 08:30:00'],
      ['Senthil Kumar', 'senthil.kumar@bin2clean.local', '!demo_sandbox_only', 'citizen', '', 'Ellis Nagar', 0, '2026-10-29 10:15:00'],
      ['Priyadharshini Velu', 'priya.velu@bin2clean.local', '!demo_sandbox_only', 'citizen', '', 'SS Colony', 0, '2026-11-02 12:10:00'],
      ['Vigneshwaran Muthu', 'vignesh.muthu@bin2clean.local', '!demo_sandbox_only', 'citizen', '', 'KK Nagar', 0, '2026-11-05 15:45:00'],
      ['Aishwarya Ganesan', 'aishwarya.g@bin2clean.local', '!demo_sandbox_only', 'citizen', '', 'Villapuram', 0, '2026-11-09 17:05:00'],
      ['Praveen Sankar', 'praveen.sankar@bin2clean.local', '!demo_sandbox_only', 'citizen', '', 'Thiruparankundram', 0, '2026-11-12 13:00:00'],
    ] as const;

    const citizenIds: number[] = [];
    for (const c of citizens) {
      const res = insertUser.run(...c);
      citizenIds.push(Number(res.lastInsertRowid));
    }

    const authRes = insertUser.run(
      'Selvi Natarajan',
      'selvi.natarajan@bin2clean.local',
      '!demo_sandbox_only',
      'authority',
      '/src/assets/images/avatar_authority_marcus_1796289227160.jpg',
      'Madurai Corporation Fleet HQ',
      0,
      '2026-10-01 08:00:00'
    );
    const authorityId = Number(authRes.lastInsertRowid);

    // Seed 8 smart dustbins across Madurai, Tamil Nadu (9.9252, 78.1198)
    const insertBin = db.prepare(`
      INSERT INTO Dustbins (bin_code, name, zone, latitude, longitude, fill_level, status, sensor_mode, battery_pct, last_updated)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const bins = [
      ['BIN-101', 'Meenakshi East Tower Solar Compactor', 'Simmakkal', 9.9202, 78.1216, 88, 'Full', 'simulated', 94, '2026-12-03 00:50:00'],
      ['BIN-102', 'Periyar Bus Stand Transit Bin A', 'Ellis Nagar', 9.9154, 78.1135, 56, 'Half Full', 'simulated', 89, '2026-12-03 00:45:00'],
      ['BIN-103', 'Goripalayam Junction Smart Station', 'Goripalayam', 9.9320, 78.1286, 19, 'Empty', 'simulated', 98, '2026-12-03 00:40:00'],
      ['BIN-104', 'Mattuthavani MGR Terminus Bin', 'Mattuthavani', 9.9465, 78.1516, 92, 'Full', 'simulated', 82, '2026-12-03 00:55:00'],
      ['BIN-105', 'Vaigai Riverfront Causeway Unit', 'Tallakulam', 9.9278, 78.1252, 44, 'Half Full', 'simulated', 91, '2026-12-03 00:35:00'],
      ['BIN-106', 'Anna Nagar 80 Feet Rd Depot', 'Anna Nagar', 9.9225, 78.1489, 24, 'Empty', 'simulated', 97, '2026-12-03 00:30:00'],
      ['BIN-107', 'KK Nagar Lake View Smart Bin', 'KK Nagar', 9.9365, 78.1422, 81, 'Full', 'simulated', 76, '2026-12-03 00:52:00'],
      ['BIN-108', 'Madurai Junction West Veli Bank', 'SS Colony', 9.9197, 78.1103, 62, 'Half Full', 'simulated', 93, '2026-12-03 00:48:00'],
    ] as const;

    const binIds: number[] = [];
    for (const b of bins) {
      const res = insertBin.run(...b);
      binIds.push(Number(res.lastInsertRowid));
    }

    // Seed IoT reading history for charts
    const hoursAgo = [24, 18, 12, 6, 3, 1];
    const insertReadingWithTs = db.prepare(`
      INSERT INTO IoTSensorReadings (dustbin_id, fill_level, temperature_c, battery_pct, source_mode, recorded_at)
      VALUES (?, ?, ?, ?, ?, datetime('now', ?))
    `);
    binIds.forEach((binId, idx) => {
      const targetFill = bins[idx][5];
      hoursAgo.forEach((h, step) => {
        const val = step === hoursAgo.length - 1
          ? targetFill
          : Math.max(8, Math.min(99, Math.round(targetFill - (hoursAgo.length - 1 - step) * 8 + ((idx + step) % 3) * 2)));
        insertReadingWithTs.run(
          binId,
          val,
          Number((28.4 + (idx % 4) + step * 0.25).toFixed(1)),
          Math.max(72, 99 - step),
          'simulated',
          `-${h} hours`
        );
      });
    });

    // Seed reports across Madurai neighborhoods & categories with realistic timestamps
    const catRows = db.prepare('SELECT id, name, base_xp FROM WasteCategories').all() as Array<{ id: number; name: string; base_xp: number }>;
    const catMap = new Map(catRows.map((r) => [r.name, r]));

    const insertReport = db.prepare(`
      INSERT INTO GarbageReports (
        user_id, category_id, ai_predicted_category, ai_confidence, ai_classifier_mode, ai_reasoning,
        image_url, latitude, longitude, location_description, notes, status, review_notes, xp_awarded, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?), datetime('now', ?))
    `);

    const seededReports: Array<{
      citizenIdx: number;
      cat: string;
      aiCat: string;
      conf: number;
      mode: string;
      reason: string;
      img: string;
      lat: number;
      lng: number;
      loc: string;
      notes: string;
      status: 'Pending' | 'Approved' | 'Rejected' | 'Resolved';
      reviewNotes: string;
      daysAgo: number;
    }> = [
      {
        citizenIdx: 0, cat: 'Plastic', aiCat: 'Plastic', conf: 0.94, mode: 'gemini_vision',
        reason: 'Clear PET water bottles and polyethylene film bags visible along curb.',
        img: '/src/assets/images/sample_plastic_waste_1796289228412.jpg',
        lat: 9.9212, lng: 78.1182, loc: 'West Masi St & Town Hall Rd Junction, Madurai',
        notes: 'Accumulated plastic bottles near storm drain grate.',
        status: 'Approved', reviewNotes: 'Verified clear PET pile; scheduled for pickup.', daysAgo: 2
      },
      {
        citizenIdx: 0, cat: 'Organic Waste', aiCat: 'Organic Waste', conf: 0.91, mode: 'gemini_vision',
        reason: 'Overflowing compost bin with yard leaves and food scraps.',
        img: '/src/assets/images/sample_organic_waste_1796289227846.jpg',
        lat: 9.9328, lng: 78.1292, loc: 'Goripalayam Vaigai Bridge North Approach, Madurai',
        notes: 'Compost bin overflowing onto walkway.',
        status: 'Resolved', reviewNotes: 'Cleared and bin emptied by Madurai Ward 14 Crew.', daysAgo: 5
      },
      {
        citizenIdx: 0, cat: 'Metal', aiCat: 'Metal', conf: 0.88, mode: 'gemini_vision',
        reason: 'Crushed aluminum cans mixed with green glass bottles in collection crate.',
        img: '/src/assets/images/sample_metal_glass_waste_1796289227399.jpg',
        lat: 9.9162, lng: 78.1144, loc: 'Periyar Bus Stand East Service Lane, Madurai',
        notes: 'Uncollected metal and glass crate beside service lane.',
        status: 'Approved', reviewNotes: 'Confirmed recyclable aluminum & glass batch.', daysAgo: 9
      },
      {
        citizenIdx: 0, cat: 'Plastic', aiCat: 'Plastic', conf: 0.86, mode: 'demo_heuristic',
        reason: 'Demo Heuristic Classifier: high bright/clear pixel density matching plastic packaging.',
        img: '/src/assets/images/sample_plastic_waste_1796289228412.jpg',
        lat: 9.9205, lng: 78.1219, loc: 'East Chitrai St Temple Corridor, Madurai',
        notes: 'Bottles left after evening market.',
        status: 'Resolved', reviewNotes: 'Swept during morning shift.', daysAgo: 14
      },
      {
        citizenIdx: 0, cat: 'Organic Waste', aiCat: 'Organic Waste', conf: 0.90, mode: 'gemini_vision',
        reason: 'Fallen foliage and organic compost overflow near park path.',
        img: '/src/assets/images/sample_organic_waste_1796289227846.jpg',
        lat: 9.9295, lng: 78.1338, loc: 'Tallakulam Gandhi Museum Walkway, Madurai',
        notes: 'Needs compost haul before rain.',
        status: 'Approved', reviewNotes: 'Approved for green waste routing.', daysAgo: 19
      },
      {
        citizenIdx: 0, cat: 'Glass', aiCat: 'Glass', conf: 0.89, mode: 'gemini_vision',
        reason: 'Green glass beverage bottles clustered beside concrete depot.',
        img: '/src/assets/images/sample_metal_glass_waste_1796289227399.jpg',
        lat: 9.9188, lng: 78.1108, loc: 'Madurai Junction West Veli St Gate, Madurai',
        notes: 'Loose glass bottles near transit stop.',
        status: 'Pending', reviewNotes: '', daysAgo: 0
      },
      {
        citizenIdx: 0, cat: 'General Waste', aiCat: 'Plastic', conf: 0.62, mode: 'demo_heuristic',
        reason: 'Demo Heuristic Classifier: mixed lighting artifact.',
        img: '/src/assets/images/sample_plastic_waste_1796289228412.jpg',
        lat: 9.9234, lng: 78.1235, loc: 'Simmakkal Market Loading Zone, Madurai',
        notes: 'Duplicate report test.',
        status: 'Rejected', reviewNotes: 'Duplicate of report #1 in same ward.', daysAgo: 11
      },
      {
        citizenIdx: 1, cat: 'Metal', aiCat: 'Metal', conf: 0.93, mode: 'gemini_vision',
        reason: 'Aluminum cans and scrap metal items identified.',
        img: '/src/assets/images/sample_metal_glass_waste_1796289227399.jpg',
        lat: 9.9271, lng: 78.1246, loc: 'Albert Victor Bridge South Bank, Madurai',
        notes: 'Recyclable metal pile near bridge steps.', status: 'Approved', reviewNotes: 'Verified.', daysAgo: 1
      },
      {
        citizenIdx: 1, cat: 'Plastic', aiCat: 'Plastic', conf: 0.91, mode: 'gemini_vision',
        reason: 'Discarded plastic packaging and bottles.',
        img: '/src/assets/images/sample_plastic_waste_1796289228412.jpg',
        lat: 9.9262, lng: 78.1190, loc: 'Vaigai South Bank Road Stretch, Madurai',
        notes: 'Wind-blown plastic.', status: 'Resolved', reviewNotes: 'Collected.', daysAgo: 4
      },
      {
        citizenIdx: 1, cat: 'Organic Waste', aiCat: 'Organic Waste', conf: 0.87, mode: 'gemini_vision',
        reason: 'Yard waste overflow.',
        img: '/src/assets/images/sample_organic_waste_1796289227846.jpg',
        lat: 9.9288, lng: 78.1268, loc: 'Tamukkam Ground Perimeter Gate, Madurai',
        notes: 'Overflowing compost.', status: 'Approved', reviewNotes: 'Verified.', daysAgo: 8
      },
      {
        citizenIdx: 2, cat: 'Glass', aiCat: 'Glass', conf: 0.92, mode: 'gemini_vision',
        reason: 'Glass bottles stacked for pickup.',
        img: '/src/assets/images/sample_metal_glass_waste_1796289227399.jpg',
        lat: 9.9336, lng: 78.1304, loc: 'Alagar Kovil Main Rd Bus Stop, Goripalayam',
        notes: 'Needs glass collection bin.', status: 'Approved', reviewNotes: 'Verified.', daysAgo: 3
      },
      {
        citizenIdx: 2, cat: 'Paper', aiCat: 'Paper', conf: 0.84, mode: 'demo_heuristic',
        reason: 'Demo Heuristic Classifier: fiber packaging detected.',
        img: '/src/assets/images/sample_plastic_waste_1796289228412.jpg',
        lat: 9.9372, lng: 78.1415, loc: 'KK Nagar District Court Terrace, Madurai',
        notes: 'Wet cardboard stack.', status: 'Pending', reviewNotes: '', daysAgo: 0
      },
      {
        citizenIdx: 3, cat: 'Plastic', aiCat: 'Plastic', conf: 0.95, mode: 'gemini_vision',
        reason: 'PET bottles along market walkway.',
        img: '/src/assets/images/sample_plastic_waste_1796289228412.jpg',
        lat: 9.9458, lng: 78.1508, loc: 'Mattuthavani Flower Market Entrance, Madurai',
        notes: 'Plastic bottles near bus bay.', status: 'Approved', reviewNotes: 'Verified.', daysAgo: 2
      },
      {
        citizenIdx: 4, cat: 'Organic Waste', aiCat: 'Organic Waste', conf: 0.89, mode: 'gemini_vision',
        reason: 'Compostable leaves and scraps.',
        img: '/src/assets/images/sample_organic_waste_1796289227846.jpg',
        lat: 9.9229, lng: 78.1476, loc: 'Anna Nagar 80 Feet Rd Corner, Madurai',
        notes: 'Tree trimmings left overnight.', status: 'Resolved', reviewNotes: 'Resolved.', daysAgo: 12
      },
      {
        citizenIdx: 5, cat: 'Metal', aiCat: 'Metal', conf: 0.90, mode: 'gemini_vision',
        reason: 'Crushed cans at park corner.',
        img: '/src/assets/images/sample_metal_glass_waste_1796289227399.jpg',
        lat: 9.9145, lng: 78.1062, loc: 'SS Colony Bypass Rd Crossing, Madurai',
        notes: 'Roadside cleanup needed.', status: 'Approved', reviewNotes: 'Verified.', daysAgo: 6
      },
      {
        citizenIdx: 6, cat: 'Paper', aiCat: 'Paper', conf: 0.85, mode: 'gemini_vision',
        reason: 'Discarded cardboard cartons.',
        img: '/src/assets/images/sample_plastic_waste_1796289228412.jpg',
        lat: 9.9122, lng: 78.1095, loc: 'Ellis Nagar 70 Feet Rd Lane, Madurai',
        notes: 'Flattened cartons beside bin.', status: 'Approved', reviewNotes: 'Verified.', daysAgo: 22
      },
      {
        citizenIdx: 7, cat: 'Glass', aiCat: 'Glass', conf: 0.91, mode: 'gemini_vision',
        reason: 'Bottles and jars.',
        img: '/src/assets/images/sample_metal_glass_waste_1796289227399.jpg',
        lat: 9.9355, lng: 78.1440, loc: 'KK Nagar Park Corner, Madurai',
        notes: 'Glass crate full.', status: 'Approved', reviewNotes: 'Verified.', daysAgo: 27
      },
      {
        citizenIdx: 8, cat: 'Organic Waste', aiCat: 'Organic Waste', conf: 0.88, mode: 'gemini_vision',
        reason: 'Food & garden waste.',
        img: '/src/assets/images/sample_organic_waste_1796289227846.jpg',
        lat: 9.9035, lng: 78.1218, loc: 'Villapuram Main Rd Depot, Madurai',
        notes: 'Street bin overflowing.', status: 'Pending', reviewNotes: '', daysAgo: 1
      },
      {
        citizenIdx: 9, cat: 'Plastic', aiCat: 'Plastic', conf: 0.90, mode: 'gemini_vision',
        reason: 'Plastic bottles near bus terminal.',
        img: '/src/assets/images/sample_plastic_waste_1796289228412.jpg',
        lat: 9.9472, lng: 78.1524, loc: 'Mattuthavani Ring Rd Bay 2, Madurai',
        notes: 'Needs sweep.', status: 'Approved', reviewNotes: 'Verified.', daysAgo: 35
      },
    ];

    const insertReward = db.prepare(`
      INSERT INTO Rewards (user_id, report_id, points, reason, created_at)
      VALUES (?, ?, ?, ?, datetime('now', ?))
    `);
    const updateUserXp = db.prepare(`UPDATE Users SET total_xp = total_xp + ? WHERE id = ?`);

    const approvedReportIds: number[] = [];

    for (const r of seededReports) {
      const uid = citizenIds[r.citizenIdx];
      const catInfo = catMap.get(r.cat)!;
      const isRewarded = r.status === 'Approved' || r.status === 'Resolved';
      const xp = isRewarded ? catInfo.base_xp : 0;
      const timeModifier = `-${r.daysAgo} days`;

      const res = insertReport.run(
        uid,
        catInfo.id,
        r.aiCat,
        r.conf,
        r.mode,
        r.reason,
        r.img,
        r.lat,
        r.lng,
        r.loc,
        r.notes,
        r.status,
        r.reviewNotes,
        xp,
        timeModifier,
        timeModifier
      );
      const reportId = Number(res.lastInsertRowid);

      if (isRewarded) {
        insertReward.run(uid, reportId, xp, `Approved ${r.cat} report #${reportId}`, timeModifier);
        updateUserXp.run(xp, uid);
        if (r.status === 'Approved') {
          approvedReportIds.push(reportId);
        }
      }
    }

    // Evaluate badges for all seeded citizens
    for (const uid of citizenIds) {
      evaluateAndUnlockBadges(uid, false);
    }

    // Seed CollectionTasks for Authority dashboard
    const insertTask = db.prepare(`
      INSERT INTO CollectionTasks (report_id, dustbin_id, assigned_to, priority, task_status, resolution_notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now', ?))
    `);
    if (approvedReportIds[0]) {
      insertTask.run(approvedReportIds[0], null, authorityId, 'High', 'In Progress', 'Dispatching electric collection van to West Masi St, Madurai.', '-1 days');
    }
    if (approvedReportIds[1]) {
      insertTask.run(approvedReportIds[1], null, authorityId, 'Normal', 'Assigned', 'Scheduled for morning recycling route around Periyar Bus Stand.', '-2 days');
    }
    // Full dustbins tasks
    insertTask.run(null, binIds[0], authorityId, 'Urgent', 'Assigned', 'BIN-101 (Meenakshi East Tower) fill level exceeded 85% threshold.', '-2 hours');
    insertTask.run(null, binIds[3], authorityId, 'Urgent', 'In Progress', 'Mattuthavani MGR Terminus Bin at 92% capacity.', '-1 hours');

    // Seed Notifications for Maya Lin & Authority
    const insertNotif = db.prepare(`
      INSERT INTO Notifications (user_id, type, title, message, is_read, created_at)
      VALUES (?, ?, ?, ?, ?, datetime('now', ?))
    `);
    insertNotif.run(citizenIds[0], 'badge_unlocked', 'Badge Unlocked: Eco Starter', 'You reached 5 approved reports and unlocked the Eco Starter badge.', 0, '-1 days');
    insertNotif.run(citizenIds[0], 'xp_credited', '+35 XP Credited', 'Your Plastic waste report at West Masi St & Town Hall Rd, Madurai was approved.', 0, '-2 days');
    insertNotif.run(citizenIds[0], 'report_resolved', 'Report Resolved', 'Municipal crew cleared your Organic Waste report at Goripalayam Vaigai Bridge, Madurai.', 1, '-4 days');
    insertNotif.run(authorityId, 'dustbin_full', 'Smart Dustbin Alert: BIN-104 Full', 'Mattuthavani MGR Terminus Bin reached 92% fill level. Immediate dispatch recommended.', 0, '-1 hours');
    insertNotif.run(authorityId, 'dustbin_full', 'Smart Dustbin Alert: BIN-101 Full', 'Meenakshi East Tower Solar Compactor reached 88% fill level.', 0, '-2 hours');

    recalculateLeaderboard(false);
  }

  migrateLegacyDemoLocationsToMadurai();
  migrateLegacyDemoNamesToTamil();
}

function migrateLegacyDemoNamesToTamil(): void {
  const alreadyMigrated = db
    .prepare(`SELECT value FROM SystemConfig WHERE key = 'tamil_demo_names_v1'`)
    .get();
  if (alreadyMigrated) return;

  const userUpdates: Array<[string, string, string]> = [
    ['maya.lin@bin2clean.local', 'Kavya Murugan', 'kavya.murugan@bin2clean.local'],
    ['liam.oconnor@bin2clean.local', 'Aravind Subramanian', 'aravind.subramanian@bin2clean.local'],
    ['priya.nair@bin2clean.local', 'Divya Balasubramanian', 'divya.bala@bin2clean.local'],
    ['mateo.silva@bin2clean.local', 'Karthik Pandian', 'karthik.pandian@bin2clean.local'],
    ['elena.rostova@bin2clean.local', 'Nandhini Rajendran', 'nandhini.r@bin2clean.local'],
    ['noah.kim@bin2clean.local', 'Senthil Kumar', 'senthil.kumar@bin2clean.local'],
    ['sofia.alvarez@bin2clean.local', 'Priyadharshini Velu', 'priya.velu@bin2clean.local'],
    ['daniel.brooks@bin2clean.local', 'Vigneshwaran Muthu', 'vignesh.muthu@bin2clean.local'],
    ['amara.okafor@bin2clean.local', 'Aishwarya Ganesan', 'aishwarya.g@bin2clean.local'],
    ['lucas.meyer@bin2clean.local', 'Praveen Sankar', 'praveen.sankar@bin2clean.local'],
    ['ops.vance@bin2clean.local', 'Selvi Natarajan', 'selvi.natarajan@bin2clean.local'],
  ];

  const upd = db.prepare(`UPDATE Users SET name = ?, email = ? WHERE email = ?`);
  for (const [oldEmail, newName, newEmail] of userUpdates) {
    upd.run(newName, newEmail, oldEmail);
  }

  db.prepare(
    `INSERT OR IGNORE INTO SystemConfig (key, value) VALUES ('tamil_demo_names_v1', 'done')`
  ).run();
}

function migrateLegacyDemoLocationsToMadurai(): void {
  const alreadyMigrated = db
    .prepare(`SELECT value FROM SystemConfig WHERE key = 'madurai_demo_locations_v1'`)
    .get();
  if (alreadyMigrated) return;

  const citizenNeighborhoodUpdates: Array<[string, string]> = [
    ['maya.lin@bin2clean.local', 'Anna Nagar'],
    ['liam.oconnor@bin2clean.local', 'Tallakulam'],
    ['priya.nair@bin2clean.local', 'Goripalayam'],
    ['mateo.silva@bin2clean.local', 'Mattuthavani'],
    ['elena.rostova@bin2clean.local', 'Simmakkal'],
    ['noah.kim@bin2clean.local', 'Ellis Nagar'],
    ['sofia.alvarez@bin2clean.local', 'SS Colony'],
    ['daniel.brooks@bin2clean.local', 'KK Nagar'],
    ['amara.okafor@bin2clean.local', 'Villapuram'],
    ['lucas.meyer@bin2clean.local', 'Thiruparankundram'],
    ['ops.vance@bin2clean.local', 'Madurai Corporation Fleet HQ'],
  ];
  const updUser = db.prepare(`UPDATE Users SET neighborhood = ? WHERE email = ?`);
  for (const [email, hood] of citizenNeighborhoodUpdates) {
    updUser.run(hood, email);
  }

  const binUpdates: Array<[string, string, string, number, number]> = [
    ['BIN-101', 'Meenakshi East Tower Solar Compactor', 'Simmakkal', 9.9202, 78.1216],
    ['BIN-102', 'Periyar Bus Stand Transit Bin A', 'Ellis Nagar', 9.9154, 78.1135],
    ['BIN-103', 'Goripalayam Junction Smart Station', 'Goripalayam', 9.9320, 78.1286],
    ['BIN-104', 'Mattuthavani MGR Terminus Bin', 'Mattuthavani', 9.9465, 78.1516],
    ['BIN-105', 'Vaigai Riverfront Causeway Unit', 'Tallakulam', 9.9278, 78.1252],
    ['BIN-106', 'Anna Nagar 80 Feet Rd Depot', 'Anna Nagar', 9.9225, 78.1489],
    ['BIN-107', 'KK Nagar Lake View Smart Bin', 'KK Nagar', 9.9365, 78.1422],
    ['BIN-108', 'Madurai Junction West Veli Bank', 'SS Colony', 9.9197, 78.1103],
  ];
  const updBin = db.prepare(
    `UPDATE Dustbins SET name = ?, zone = ?, latitude = ?, longitude = ? WHERE bin_code = ?`
  );
  for (const [code, name, zone, lat, lng] of binUpdates) {
    updBin.run(name, zone, lat, lng, code);
  }

  const reportLocMap: Array<{ oldLoc: string; newLoc: string; lat: number; lng: number; oldReview?: string; newReview?: string }> = [
    { oldLoc: 'Corner of Larkin St & Grove St', newLoc: 'West Masi St & Town Hall Rd Junction, Madurai', lat: 9.9212, lng: 78.1182 },
    { oldLoc: 'Greenbelt North Park Trail', newLoc: 'Goripalayam Vaigai Bridge North Approach, Madurai', lat: 9.9328, lng: 78.1292, oldReview: 'Cleared and bin emptied by District Crew B.', newReview: 'Cleared and bin emptied by Madurai Ward 14 Crew.' },
    { oldLoc: 'Market St Alley Recycling Drop', newLoc: 'Periyar Bus Stand East Service Lane, Madurai', lat: 9.9162, lng: 78.1144 },
    { oldLoc: 'Civic Plaza East Steps', newLoc: 'East Chitrai St Temple Corridor, Madurai', lat: 9.9205, lng: 78.1219 },
    { oldLoc: 'Botanical Walkway South', newLoc: 'Tallakulam Gandhi Museum Walkway, Madurai', lat: 9.9295, lng: 78.1338 },
    { oldLoc: '8th & Mission Curbside', newLoc: 'Madurai Junction West Veli St Gate, Madurai', lat: 9.9188, lng: 78.1108 },
    { oldLoc: 'Fulton St Loading Zone', newLoc: 'Simmakkal Market Loading Zone, Madurai', lat: 9.9234, lng: 78.1235 },
    { oldLoc: 'Riverfront Pier 3', newLoc: 'Albert Victor Bridge South Bank, Madurai', lat: 9.9271, lng: 78.1246 },
    { oldLoc: 'Riverfront Bike Trail', newLoc: 'Vaigai South Bank Road Stretch, Madurai', lat: 9.9262, lng: 78.1190 },
    { oldLoc: 'Riverfront Park Bench 4', newLoc: 'Tamukkam Ground Perimeter Gate, Madurai', lat: 9.9288, lng: 78.1268 },
    { oldLoc: 'Greenbelt North Entrance', newLoc: 'Alagar Kovil Main Rd Bus Stop, Goripalayam', lat: 9.9336, lng: 78.1304 },
    { oldLoc: 'North Terrace', newLoc: 'KK Nagar District Court Terrace, Madurai', lat: 9.9372, lng: 78.1415 },
    { oldLoc: 'Harbor Pier West', newLoc: 'Mattuthavani Flower Market Entrance, Madurai', lat: 9.9458, lng: 78.1508 },
    { oldLoc: 'Civic Plaza Lawn', newLoc: 'Anna Nagar 80 Feet Rd Corner, Madurai', lat: 9.9229, lng: 78.1476 },
    { oldLoc: 'Midtown Park Gazebo', newLoc: 'SS Colony Bypass Rd Crossing, Madurai', lat: 9.9145, lng: 78.1062 },
    { oldLoc: 'Oakridge Market Lane', newLoc: 'Ellis Nagar 70 Feet Rd Lane, Madurai', lat: 9.9122, lng: 78.1095 },
    { oldLoc: 'Tech Corridor Atrium', newLoc: 'KK Nagar Park Corner, Madurai', lat: 9.9355, lng: 78.1440 },
    { oldLoc: 'Greenbelt West Loop', newLoc: 'Villapuram Main Rd Depot, Madurai', lat: 9.9035, lng: 78.1218 },
    { oldLoc: 'Harbor Berth 2', newLoc: 'Mattuthavani Ring Rd Bay 2, Madurai', lat: 9.9472, lng: 78.1524 },
  ];
  const updRep = db.prepare(
    `UPDATE GarbageReports SET location_description = ?, latitude = ?, longitude = ? WHERE location_description = ?`
  );
  const updRepRev = db.prepare(
    `UPDATE GarbageReports SET review_notes = ? WHERE review_notes = ?`
  );
  for (const r of reportLocMap) {
    updRep.run(r.newLoc, r.lat, r.lng, r.oldLoc);
    if (r.oldReview && r.newReview) {
      updRepRev.run(r.newReview, r.oldReview);
    }
  }

  db.prepare(`UPDATE CollectionTasks SET resolution_notes = ? WHERE resolution_notes = ?`).run(
    'Dispatching electric collection van to West Masi St, Madurai.',
    'Dispatching electric collection van to Civic Plaza.'
  );
  db.prepare(`UPDATE CollectionTasks SET resolution_notes = ? WHERE resolution_notes = ?`).run(
    'Scheduled for morning recycling route around Periyar Bus Stand.',
    'Scheduled for morning recycling route.'
  );
  db.prepare(`UPDATE CollectionTasks SET resolution_notes = ? WHERE resolution_notes = ?`).run(
    'BIN-101 (Meenakshi East Tower) fill level exceeded 85% threshold.',
    'BIN-101 fill level exceeded 85% threshold.'
  );
  db.prepare(`UPDATE CollectionTasks SET resolution_notes = ? WHERE resolution_notes = ?`).run(
    'Mattuthavani MGR Terminus Bin at 92% capacity.',
    'Harbor Promenade Smart Bin at 92% capacity.'
  );

  db.prepare(`UPDATE Notifications SET message = ? WHERE message = ?`).run(
    'Your Plastic waste report at West Masi St & Town Hall Rd, Madurai was approved.',
    'Your Plastic waste report at Larkin St & Grove St was approved.'
  );
  db.prepare(`UPDATE Notifications SET message = ? WHERE message = ?`).run(
    'Municipal crew cleared your Organic Waste report at Goripalayam Vaigai Bridge, Madurai.',
    'Municipal crew cleared your Organic Waste report at Greenbelt North.'
  );
  db.prepare(`UPDATE Notifications SET message = ? WHERE message = ?`).run(
    'Mattuthavani MGR Terminus Bin reached 92% fill level. Immediate dispatch recommended.',
    'Harbor Promenade Smart Bin reached 92% fill level. Immediate dispatch recommended.'
  );
  db.prepare(`UPDATE Notifications SET message = ? WHERE message = ?`).run(
    'Meenakshi East Tower Solar Compactor reached 88% fill level.',
    'Civic Plaza Solar Compactor reached 88% fill level.'
  );

  db.prepare(
    `INSERT OR IGNORE INTO SystemConfig (key, value) VALUES ('madurai_demo_locations_v1', 'done')`
  ).run();
}

export function evaluateAndUnlockBadges(userId: number, notify = true): Array<{ id: number; name: string; tier: string }> {
  const countRow = db.prepare(`
    SELECT COUNT(*) AS c FROM GarbageReports
    WHERE user_id = ? AND status IN ('Approved', 'Resolved')
  `).get(userId) as { c: number };

  const eligibleBadges = db.prepare(`
    SELECT id, name, tier, required_approved_reports FROM Badges
    WHERE required_approved_reports <= ?
    ORDER BY required_approved_reports ASC
  `).all(countRow.c) as Array<{ id: number; name: string; tier: string; required_approved_reports: number }>;

  const insertUserBadge = db.prepare(`
    INSERT OR IGNORE INTO UserBadges (user_id, badge_id) VALUES (?, ?)
  `);
  const insertNotif = db.prepare(`
    INSERT INTO Notifications (user_id, type, title, message, related_entity_id)
    VALUES (?, 'badge_unlocked', ?, ?, ?)
  `);

  const newlyUnlocked: Array<{ id: number; name: string; tier: string }> = [];
  for (const b of eligibleBadges) {
    const res = insertUserBadge.run(userId, b.id);
    if (res.changes > 0) {
      newlyUnlocked.push({ id: b.id, name: b.name, tier: b.tier });
      if (notify) {
        insertNotif.run(
          userId,
          `Badge Unlocked: ${b.name}`,
          `Congratulations! You reached ${b.required_approved_reports} approved reports and earned the ${b.name} badge.`,
          b.id
        );
      }
    }
  }
  return newlyUnlocked;
}

export function recalculateLeaderboard(notifyRankChanges = true): void {
  const prevRanksRows = db.prepare(`SELECT user_id, rank_position FROM Leaderboard`).all() as Array<{
    user_id: number;
    rank_position: number;
  }>;
  const prevRankMap = new Map(prevRanksRows.map((r) => [r.user_id, r.rank_position]));

  const citizenStats = db.prepare(`
    SELECT
      u.id AS user_id,
      COALESCE((SELECT SUM(points) FROM Rewards r WHERE r.user_id = u.id AND r.created_at >= datetime('now', '-7 days')), 0) AS weekly_xp,
      COALESCE((SELECT SUM(points) FROM Rewards r WHERE r.user_id = u.id AND r.created_at >= datetime('now', '-30 days')), 0) AS monthly_xp,
      u.total_xp AS all_time_xp,
      (SELECT COUNT(*) FROM GarbageReports g WHERE g.user_id = u.id AND g.status IN ('Approved', 'Resolved')) AS approved_count,
      (SELECT COUNT(*) FROM UserBadges ub WHERE ub.user_id = u.id) AS badge_count
    FROM Users u
    WHERE u.role = 'citizen'
    ORDER BY u.total_xp DESC, approved_count DESC, u.id ASC
  `).all() as Array<{
    user_id: number;
    weekly_xp: number;
    monthly_xp: number;
    all_time_xp: number;
    approved_count: number;
    badge_count: number;
  }>;

  const upsert = db.prepare(`
    INSERT INTO Leaderboard (user_id, weekly_xp, monthly_xp, all_time_xp, approved_count, badge_count, rank_position, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(user_id) DO UPDATE SET
      weekly_xp = excluded.weekly_xp,
      monthly_xp = excluded.monthly_xp,
      all_time_xp = excluded.all_time_xp,
      approved_count = excluded.approved_count,
      badge_count = excluded.badge_count,
      rank_position = excluded.rank_position,
      updated_at = datetime('now')
  `);

  const insertNotif = db.prepare(`
    INSERT INTO Notifications (user_id, type, title, message)
    VALUES (?, 'rank_change', ?, ?)
  `);

  citizenStats.forEach((row, index) => {
    const newRank = index + 1;
    const prevRank = prevRankMap.get(row.user_id);
    upsert.run(
      row.user_id,
      row.weekly_xp,
      row.monthly_xp,
      row.all_time_xp,
      row.approved_count,
      row.badge_count,
      newRank
    );
    if (notifyRankChanges && prevRank && newRank < prevRank) {
      insertNotif.run(
        row.user_id,
        `Leaderboard Rank Climbed to #${newRank}`,
        `Your civic contributions moved you up from #${prevRank} to #${newRank} on the All-Time Leaderboard.`
      );
    }
  });
}
