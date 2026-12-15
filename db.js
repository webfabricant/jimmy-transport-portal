const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');

const DB_PATH = path.join(__dirname, 'data', 'transport.db');
const UPLOADS_DIR = path.join(__dirname, 'uploads');

if (!fs.existsSync(path.dirname(DB_PATH))) {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const db = new DatabaseSync(DB_PATH);

// Initialize schema
db.exec(`
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin', 'driver')),
    full_name TEXT NOT NULL,
    phone TEXT,
    license_number TEXT,
    assigned_vehicle TEXT,
    is_blocked INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    expires_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS vehicles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    registration TEXT UNIQUE NOT NULL COLLATE NOCASE,
    make_model TEXT,
    vehicle_type TEXT,
    status TEXT DEFAULT 'Active',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS inspections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inspection_code TEXT UNIQUE NOT NULL,
    driver_id INTEGER NOT NULL,
    driver_name TEXT NOT NULL,
    vehicle_registration TEXT NOT NULL,
    check_type TEXT NOT NULL CHECK(check_type IN ('before_work', 'after_work')),
    odometer_reading REAL NOT NULL,
    fuel_level_percent INTEGER DEFAULT 100,
    status TEXT NOT NULL CHECK(status IN ('passed', 'defect_minor', 'defect_major', 'unsafe')),
    checklist_json TEXT NOT NULL,
    defects_summary TEXT,
    driver_notes TEXT,
    driver_signature TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY(driver_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS inspection_photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inspection_id INTEGER NOT NULL,
    photo_type TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_size INTEGER,
    mime_type TEXT,
    caption TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY(inspection_id) REFERENCES inspections(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    action TEXT NOT NULL,
    performed_by INTEGER,
    details TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

// Password hashing utilities
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return { hash, salt };
}

function verifyPassword(password, hash, salt) {
  const verifyHash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(verifyHash, 'hex'));
}

// Helper to create sample SVG images for seed inspections
function createSampleImage(filename, title, subtitle, bgColor = '#1e293b') {
  const filePath = path.join(UPLOADS_DIR, filename);
  if (!fs.existsSync(filePath)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
      <defs>
        <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${bgColor}" />
          <stop offset="100%" stop-color="#0f172a" />
        </linearGradient>
      </defs>
      <rect width="800" height="600" fill="url(#g)" />
      <rect x="40" y="40" width="720" height="520" rx="16" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="8 8" opacity="0.6"/>
      <circle cx="400" cy="240" r="70" fill="#38bdf8" opacity="0.15" />
      <path d="M370 240 L430 240 M400 210 L400 270" stroke="#38bdf8" stroke-width="4" stroke-linecap="round"/>
      <text x="400" y="360" font-family="system-ui, sans-serif" font-size="28" font-weight="bold" fill="#f8fafc" text-anchor="middle">${title}</text>
      <text x="400" y="405" font-family="system-ui, sans-serif" font-size="18" fill="#94a3b8" text-anchor="middle">${subtitle}</text>
      <text x="400" y="460" font-family="system-ui, sans-serif" font-size="14" fill="#64748b" text-anchor="middle">Jimmy Transport Portal • Vehicle Walk-Around Inspection Evidence</text>
    </svg>`;
    fs.writeFileSync(filePath, svg);
  }
  return `/uploads/${filename}`;
}

// Seed initial data if empty
function seedDatabase() {
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;

  if (userCount === 0) {
    console.log('Seeding initial data for Jimmy Transport Portal...');

    // 1. Admin User
    const adminPass = hashPassword('Admin1234!');
    db.prepare(`
      INSERT INTO users (username, password_hash, salt, role, full_name, phone, license_number, is_blocked)
      VALUES (?, ?, ?, 'admin', 'Fleet Safety Manager', '+44 20 7946 0991', 'MGR-ADMIN-01', 0)
    `).run('admin', adminPass.hash, adminPass.salt);

    // 2. Sample Drivers
    const driverPass1 = hashPassword('Driver123!');
    db.prepare(`
      INSERT INTO users (username, password_hash, salt, role, full_name, phone, license_number, assigned_vehicle, is_blocked)
      VALUES (?, ?, ?, 'driver', ?, ?, ?, ?, 0)
    `).run('driver.mike', driverPass1.hash, driverPass1.salt, 'Michael Davies', '+44 7700 900123', 'DAVIE781290MD99', 'JT-01-VAN');

    const driverPass2 = hashPassword('Driver123!');
    db.prepare(`
      INSERT INTO users (username, password_hash, salt, role, full_name, phone, license_number, assigned_vehicle, is_blocked)
      VALUES (?, ?, ?, 'driver', ?, ?, ?, ?, 0)
    `).run('driver.sarah', driverPass2.hash, driverPass2.salt, 'Sarah Jenkins', '+44 7700 900456', 'JENKI883412SJ88', 'JT-02-HGV');

    const driverPass3 = hashPassword('Driver123!');
    db.prepare(`
      INSERT INTO users (username, password_hash, salt, role, full_name, phone, license_number, assigned_vehicle, is_blocked)
      VALUES (?, ?, ?, 'driver', ?, ?, ?, ?, 0)
    `).run('driver.david', driverPass3.hash, driverPass3.salt, "David O'Connor", '+44 7700 900789', 'OCONN901234DO77', 'JT-03-SPR');

    // Blocked Driver to demonstrate admin blocking capability
    const driverPass4 = hashPassword('Driver123!');
    db.prepare(`
      INSERT INTO users (username, password_hash, salt, role, full_name, phone, license_number, assigned_vehicle, is_blocked)
      VALUES (?, ?, ?, 'driver', ?, ?, ?, ?, 1)
    `).run('driver.john', driverPass4.hash, driverPass4.salt, 'John Smith (Blocked)', '+44 7700 900999', 'SMITH654321JS66', 'JT-04-LUT');

    // 3. Company Fleet Vehicles
    const insertVehicle = db.prepare(`
      INSERT INTO vehicles (registration, make_model, vehicle_type, status)
      VALUES (?, ?, ?, ?)
    `);
    insertVehicle.run('JT-01-VAN', 'Ford Transit Custom 300 EcoBlue', 'Van', 'Active');
    insertVehicle.run('JT-02-HGV', 'Mercedes-Benz Actros 1845 LS', 'HGV', 'Active');
    insertVehicle.run('JT-03-SPR', 'Mercedes-Benz Sprinter 315 CDI', 'Curtainsider', 'Active');
    insertVehicle.run('JT-04-LUT', 'DAF LF 180 FA Box Truck', 'Box Truck', 'Active');
    insertVehicle.run('JT-05-EV', 'Renault Trucks E-Tech Master', 'Electric Van', 'Active');

    // 4. Seed 3-Month Historical Walk-Around Checks
    // We create realistic inspections from:
    // - Today (Pre-work & Post-work)
    // - 7 days ago
    // - 25 days ago
    // - 55 days ago
    // - 80 days ago (Demonstrating 3-month retention)
    const sampleChecklist = [
      { category: 'Lights & Indicators', item: 'Headlights & Main Beam', status: 'pass', notes: '' },
      { category: 'Lights & Indicators', item: 'Stop & Brake Lights', status: 'pass', notes: '' },
      { category: 'Lights & Indicators', item: 'Indicators & Hazard Warning', status: 'pass', notes: '' },
      { category: 'Tires, Wheels & Brakes', item: 'Tire Tread Depth & Condition', status: 'pass', notes: '' },
      { category: 'Tires, Wheels & Brakes', item: 'Wheel Nuts & Security', status: 'pass', notes: '' },
      { category: 'Tires, Wheels & Brakes', item: 'Service & Parking Brakes', status: 'pass', notes: '' },
      { category: 'Fluids & Engine', item: 'Engine Oil & Coolant Levels', status: 'pass', notes: '' },
      { category: 'Fluids & Engine', item: 'Windscreen Washer Fluid', status: 'pass', notes: '' },
      { category: 'Fluids & Engine', item: 'Fluid Leaks Under Vehicle', status: 'pass', notes: '' },
      { category: 'Visibility & Cab', item: 'Windscreen & Side Windows', status: 'pass', notes: '' },
      { category: 'Visibility & Cab', item: 'Mirrors & Reversing Cameras', status: 'pass', notes: '' },
      { category: 'Visibility & Cab', item: 'Horn & Dashboard Warning Lights', status: 'pass', notes: '' },
      { category: 'Visibility & Cab', item: 'Seatbelts & Cab Cleanliness', status: 'pass', notes: '' },
      { category: 'Bodywork & Safety', item: 'Bodywork, Doors & Latches', status: 'pass', notes: '' },
      { category: 'Bodywork & Safety', item: 'Emergency Kit & Fire Extinguisher', status: 'pass', notes: '' }
    ];

    const insertInsp = db.prepare(`
      INSERT INTO inspections (
        inspection_code, driver_id, driver_name, vehicle_registration,
        check_type, odometer_reading, fuel_level_percent, status,
        checklist_json, defects_summary, driver_notes, driver_signature, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?))
    `);

    const insertPhoto = db.prepare(`
      INSERT INTO inspection_photos (
        inspection_id, photo_type, file_path, file_name, file_size, mime_type, caption, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now', ?))
    `);

    // Sample signature SVG data url
    const sampleSignature = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60"><path d="M10,40 Q50,5 90,30 T170,25" fill="none" stroke="%232563eb" stroke-width="2.5"/></svg>';

    // Inspection 1: Today - Before Work (Pre-Trip) by Mike (PASSED)
    const insp1 = insertInsp.run(
      'CHK-20261112-001', 2, 'Michael Davies', 'JT-01-VAN',
      'before_work', 48210.5, 95, 'passed',
      JSON.stringify(sampleChecklist), '', 'Vehicle clean, all lights and fluid levels verified.', sampleSignature, '-2 hours'
    );
    const p1 = createSampleImage('sample_odo_today.svg', 'Odometer Reading: 48,210.5 km', 'JT-01-VAN • Pre-Trip Check', '#0f766e');
    const p2 = createSampleImage('sample_front_today.svg', 'Vehicle Front 360 Check', 'Clean lenses, intact bumper', '#1e293b');
    insertPhoto.run(insp1.lastInsertRowid, 'odometer', p1, 'sample_odo_today.svg', 12400, 'image/svg+xml', 'Dashboard Odometer Check', '-2 hours');
    insertPhoto.run(insp1.lastInsertRowid, 'front', p2, 'sample_front_today.svg', 14200, 'image/svg+xml', 'Front Exterior Walkaround', '-2 hours');

    // Inspection 2: Today - After Work (Post-Trip) by Sarah (PASSED)
    const insp2 = insertInsp.run(
      'CHK-20261112-002', 3, 'Sarah Jenkins', 'JT-02-HGV',
      'after_work', 114520.0, 70, 'passed',
      JSON.stringify(sampleChecklist), '', 'Shift completed. Cab swept, keys placed in dispatch safe.', sampleSignature, '-30 minutes'
    );
    const p3 = createSampleImage('sample_hgv_post.svg', 'Post-Shift HGV Inspection', 'JT-02-HGV • Secure Parking Bay 4', '#1e3a8a');
    insertPhoto.run(insp2.lastInsertRowid, 'odometer', p3, 'sample_hgv_post.svg', 13500, 'image/svg+xml', 'End of Shift Odometer & Fuel', '-30 minutes');

    // Inspection 3: 7 Days Ago - Before Work by David (DEFECT REPORTED - Minor)
    const defectChecklist1 = JSON.parse(JSON.stringify(sampleChecklist));
    defectChecklist1[0].status = 'defect';
    defectChecklist1[0].notes = 'Nearside low-beam bulb flickers intermittently.';
    const insp3 = insertInsp.run(
      'CHK-20261105-003', 4, 'David O\'Connor', 'JT-03-SPR',
      'before_work', 79340.2, 85, 'defect_minor',
      JSON.stringify(defectChecklist1), 'Nearside headlight bulb intermittent', 'Bulb replacement requested with fleet mechanic.', sampleSignature, '-7 days'
    );
    const p4 = createSampleImage('sample_headlight_defect.svg', 'Nearside Headlight Defect', 'JT-03-SPR • Intermittent contact', '#b91c1c');
    insertPhoto.run(insp3.lastInsertRowid, 'defect', p4, 'sample_headlight_defect.svg', 15100, 'image/svg+xml', 'Close-up of nearside lamp fixture', '-7 days');

    // Inspection 4: 28 Days Ago (approx 1 month) - After Work by Mike (PASSED)
    const insp4 = insertInsp.run(
      'CHK-20261015-004', 2, 'Michael Davies', 'JT-01-VAN',
      'after_work', 46900.0, 60, 'passed',
      JSON.stringify(sampleChecklist), '', 'Routine deliveries completed. No damage observed.', sampleSignature, '-28 days'
    );
    const p5 = createSampleImage('sample_month1.svg', 'Month 1 Post-Work Walkaround', 'JT-01-VAN • Verified Clean', '#334155');
    insertPhoto.run(insp4.lastInsertRowid, 'back', p5, 'sample_month1.svg', 12900, 'image/svg+xml', 'Rear cargo doors secure', '-28 days');

    // Inspection 5: 58 Days Ago (approx 2 months) - Before Work by Sarah (DEFECT REPORTED - Minor)
    const defectChecklist2 = JSON.parse(JSON.stringify(sampleChecklist));
    defectChecklist2[3].status = 'defect';
    defectChecklist2[3].notes = 'Offside rear tyre pressure slightly low (28 PSI vs 35 PSI).';
    const insp5 = insertInsp.run(
      'CHK-20260915-005', 3, 'Sarah Jenkins', 'JT-02-HGV',
      'before_work', 110200.0, 90, 'defect_minor',
      JSON.stringify(defectChecklist2), 'Offside rear tyre pressure low (28 PSI)', 'Topped up with depot compressor before departure.', sampleSignature, '-58 days'
    );
    const p6 = createSampleImage('sample_tyre_defect.svg', 'Tyre Pressure Gauge Evidence', 'JT-02-HGV • 28 PSI Recorded', '#c2410c');
    insertPhoto.run(insp5.lastInsertRowid, 'defect', p6, 'sample_tyre_defect.svg', 14800, 'image/svg+xml', 'Offside rear tyre photo', '-58 days');

    // Inspection 6: 82 Days Ago (Month 3 retention test) - Before Work by David (PASSED)
    const insp6 = insertInsp.run(
      'CHK-20260822-006', 4, 'David O\'Connor', 'JT-03-SPR',
      'before_work', 74100.8, 100, 'passed',
      JSON.stringify(sampleChecklist), '', '3-month archived check: Fully roadworthy.', sampleSignature, '-82 days'
    );
    const p7 = createSampleImage('sample_archive_check.svg', '3-Month Historical Archive Record', 'JT-03-SPR • Archived Proof', '#1e293b');
    insertPhoto.run(insp6.lastInsertRowid, 'odometer', p7, 'sample_archive_check.svg', 11900, 'image/svg+xml', 'Odometer archive photo', '-82 days');

    console.log('Database seeded successfully with Admin, Drivers, Vehicles, and 3-Month Inspection Records.');
  }
}

// Auto seed on initial load
seedDatabase();

module.exports = {
  db,
  hashPassword,
  verifyPassword,
  UPLOADS_DIR
};
