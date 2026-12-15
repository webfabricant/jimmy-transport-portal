const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const url = require('node:url');
const crypto = require('node:crypto');

const { db, hashPassword, verifyPassword, UPLOADS_DIR } = require('./db.js');
const { createSession, getUserByToken, destroySession } = require('./auth.js');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

// Helper to send JSON responses
function sendJSON(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(data));
}

// Parse JSON request body
function parseRequestBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    // Allow up to 50MB for inspections with multiple images
    const MAX_SIZE = 50 * 1024 * 1024;
    let size = 0;

    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_SIZE) {
        req.destroy();
        reject(new Error('Payload too large (max 50MB)'));
        return;
      }
      body += chunk;
    });

    req.on('end', () => {
      if (!body.trim()) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(body);
        resolve(parsed);
      } catch (err) {
        reject(new Error('Invalid JSON format'));
      }
    });

    req.on('error', err => reject(err));
  });
}

// Extract authenticated user
function getAuthUser(req) {
  const authHeader = req.headers['authorization'];
  if (!authHeader) return null;
  const parts = authHeader.split(' ');
  if (parts.length === 2 && parts[0] === 'Bearer') {
    return getUserByToken(parts[1]);
  }
  return null;
}

// Save Base64 image to uploads directory
function saveBase64Image(base64Str, originalName = 'photo.jpg') {
  let mimeType = 'image/jpeg';
  let ext = '.jpg';
  let rawData = base64Str;

  const match = base64Str.match(/^data:([a-zA-Z0-9\/+-]+);base64,(.+)$/);
  if (match) {
    mimeType = match[1];
    rawData = match[2];
    if (mimeType.includes('png')) ext = '.png';
    else if (mimeType.includes('webp')) ext = '.webp';
    else if (mimeType.includes('svg')) ext = '.svg';
  } else if (originalName.endsWith('.png')) {
    mimeType = 'image/png';
    ext = '.png';
  }

  const filename = `photo_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
  const filePath = path.join(UPLOADS_DIR, filename);
  const buffer = Buffer.from(rawData, 'base64');
  fs.writeFileSync(filePath, buffer);

  return {
    filePath: `/uploads/${filename}`,
    fileName: filename,
    fileSize: buffer.length,
    mimeType
  };
}

// Static File Server
function serveStaticFile(res, filePath) {
  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      // Fallback to index.html for client side routing
      const indexPath = path.join(PUBLIC_DIR, 'index.html');
      fs.readFile(indexPath, (indexErr, indexData) => {
        if (indexErr) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not Found');
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(indexData);
      });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stats.size,
      'Cache-Control': ['.html', '.js', '.css'].includes(ext) ? 'no-cache' : 'public, max-age=86400'
    });

    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  });
}

// HTTP Server
const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  const method = req.method;

  // CORS headers for development/local testing
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    // ----------------------------------------------------
    // AUTHENTICATION ROUTES
    // ----------------------------------------------------
    if (pathname === '/api/auth/login' && method === 'POST') {
      const { username, password, expectedRole } = await parseRequestBody(req);

      if (!username || !password) {
        return sendJSON(res, 400, { error: 'Username and password are required' });
      }

      const cleanUsername = username.trim();
      const user = db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').get(cleanUsername);
      if (!user) {
        return sendJSON(res, 401, { error: 'Invalid username or password' });
      }

      if (!verifyPassword(password, user.password_hash, user.salt)) {
        return sendJSON(res, 401, { error: 'Invalid username or password' });
      }

      // Check role if expectedRole is passed (e.g., driver trying to log in at admin portal)
      if (expectedRole && user.role !== expectedRole) {
        return sendJSON(res, 403, { 
          error: `Access denied. This login is for ${expectedRole} accounts only.` 
        });
      }

      // Check if driver is blocked
      if (user.role === 'driver' && user.is_blocked === 1) {
        return sendJSON(res, 403, { 
          error: 'Your driver account has been suspended/blocked by the Administrator. Please contact Dispatch.' 
        });
      }

      const token = createSession(user.id, user.role);

      return sendJSON(res, 200, {
        token,
        user: {
          id: user.id,
          username: user.username,
          fullName: user.full_name,
          role: user.role,
          phone: user.phone,
          licenseNumber: user.license_number,
          assignedVehicle: user.assigned_vehicle,
          isBlocked: user.is_blocked
        }
      });
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      const user = getAuthUser(req);
      if (!user) {
        return sendJSON(res, 401, { error: 'Unauthorized or session expired' });
      }
      return sendJSON(res, 200, { user });
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      const authHeader = req.headers['authorization'];
      if (authHeader && authHeader.startsWith('Bearer ')) {
        destroySession(authHeader.split(' ')[1]);
      }
      return sendJSON(res, 200, { message: 'Logged out successfully' });
    }

    // ----------------------------------------------------
    // ADMIN ROUTES (ROLE: ADMIN ONLY)
    // ----------------------------------------------------
    if (pathname.startsWith('/api/admin/')) {
      const user = getAuthUser(req);
      if (!user || user.role !== 'admin') {
        return sendJSON(res, 403, { error: 'Forbidden: Admin access required' });
      }

      // 1. List All Drivers with Activity Metrics
      if (pathname === '/api/admin/drivers' && method === 'GET') {
        const drivers = db.prepare(`
          SELECT 
            u.id, u.username, u.full_name, u.phone, u.license_number, u.assigned_vehicle, 
            u.is_blocked, u.created_at,
            COUNT(i.id) as total_inspections,
            MAX(i.created_at) as last_inspection_date,
            (SELECT vehicle_registration FROM inspections WHERE driver_id = u.id ORDER BY id DESC LIMIT 1) as last_vehicle
          FROM users u
          LEFT JOIN inspections i ON u.id = i.driver_id
          WHERE u.role = 'driver'
          GROUP BY u.id
          ORDER BY u.is_blocked ASC, u.full_name ASC
        `).all();

        return sendJSON(res, 200, { drivers });
      }

      // 2. Add New Driver & Setup Initial Password
      if (pathname === '/api/admin/drivers' && method === 'POST') {
        const { username, password, fullName, phone, licenseNumber, assignedVehicle } = await parseRequestBody(req);

        if (!username || !password || !fullName) {
          return sendJSON(res, 400, { error: 'Full name, username, and password are required' });
        }

        if (password.length < 6) {
          return sendJSON(res, 400, { error: 'Password must be at least 6 characters long' });
        }

        const existing = db.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').get(username);
        if (existing) {
          return sendJSON(res, 409, { error: 'A driver with this username already exists' });
        }

        const { hash, salt } = hashPassword(password);
        const result = db.prepare(`
          INSERT INTO users (username, password_hash, salt, role, full_name, phone, license_number, assigned_vehicle, is_blocked)
          VALUES (?, ?, ?, 'driver', ?, ?, ?, ?, 0)
        `).run(
          username.trim(),
          hash,
          salt,
          fullName.trim(),
          phone ? phone.trim() : null,
          licenseNumber ? licenseNumber.trim() : null,
          assignedVehicle ? assignedVehicle.trim() : null
        );

        db.prepare(`
          INSERT INTO audit_logs (action, performed_by, details)
          VALUES ('ADD_DRIVER', ?, ?)
        `).run(user.id, `Created driver: ${fullName} (${username})`);

        return sendJSON(res, 201, {
          message: 'Driver added successfully',
          driverId: result.lastInsertRowid
        });
      }

      // 3. Block or Unblock Driver (Instant session termination if blocked)
      const blockMatch = pathname.match(/^\/api\/admin\/drivers\/(\d+)\/status$/);
      if (blockMatch && method === 'PATCH') {
        const driverId = parseInt(blockMatch[1], 10);
        const { isBlocked } = await parseRequestBody(req);

        const driver = db.prepare('SELECT id, full_name, username, role FROM users WHERE id = ?').get(driverId);
        if (!driver || driver.role !== 'driver') {
          return sendJSON(res, 404, { error: 'Driver not found' });
        }

        const blockedValue = isBlocked ? 1 : 0;
        db.prepare("UPDATE users SET is_blocked = ?, updated_at = datetime('now') WHERE id = ?").run(blockedValue, driverId);

        // If driver is blocked, instantly destroy their active sessions!
        if (blockedValue === 1) {
          db.prepare('DELETE FROM sessions WHERE user_id = ?').run(driverId);
        }

        db.prepare(`
          INSERT INTO audit_logs (action, performed_by, details)
          VALUES ('UPDATE_DRIVER_STATUS', ?, ?)
        `).run(user.id, `${blockedValue === 1 ? 'Blocked' : 'Unblocked'} driver ID ${driverId} (${driver.full_name})`);

        return sendJSON(res, 200, {
          message: `Driver ${blockedValue === 1 ? 'blocked' : 'unblocked'} successfully`,
          driverId,
          isBlocked: blockedValue === 1
        });
      }

      // 4. Reset Driver Password
      const resetPassMatch = pathname.match(/^\/api\/admin\/drivers\/(\d+)\/reset-password$/);
      if (resetPassMatch && method === 'POST') {
        const driverId = parseInt(resetPassMatch[1], 10);
        const { newPassword } = await parseRequestBody(req);

        if (!newPassword || newPassword.length < 6) {
          return sendJSON(res, 400, { error: 'Password must be at least 6 characters' });
        }

        const driver = db.prepare("SELECT id, full_name FROM users WHERE id = ? AND role = 'driver'").get(driverId);
        if (!driver) {
          return sendJSON(res, 404, { error: 'Driver not found' });
        }

        const { hash, salt } = hashPassword(newPassword);
        db.prepare("UPDATE users SET password_hash = ?, salt = ?, updated_at = datetime('now') WHERE id = ?").run(hash, salt, driverId);

        // Invalidate active sessions so they must re-login with the new password
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(driverId);

        db.prepare(`
          INSERT INTO audit_logs (action, performed_by, details)
          VALUES ('RESET_DRIVER_PASSWORD', ?, ?)
        `).run(user.id, `Reset password for driver ID ${driverId} (${driver.full_name})`);

        return sendJSON(res, 200, { message: `Password reset successfully for ${driver.full_name}` });
      }

      // 5. READ-ONLY Inspections Feed with 3-Month Retention Filtering
      // (NO edit, update, or delete endpoints exist - STRICTLY READ ONLY)
      if (pathname === '/api/admin/inspections' && method === 'GET') {
        const query = parsedUrl.query;
        let sql = `
          SELECT 
            i.id, i.inspection_code, i.driver_id, i.driver_name, i.vehicle_registration,
            i.check_type, i.odometer_reading, i.fuel_level_percent, i.status,
            i.defects_summary, i.driver_notes, i.driver_signature, i.created_at,
            (SELECT COUNT(*) FROM inspection_photos WHERE inspection_id = i.id) as photos_count
          FROM inspections i
          WHERE 1=1
        `;
        const params = [];

        // Driver filter
        if (query.driver_id && query.driver_id !== 'all') {
          sql += ` AND i.driver_id = ?`;
          params.push(parseInt(query.driver_id, 10));
        }

        // Vehicle filter
        if (query.vehicle && query.vehicle !== 'all') {
          sql += ` AND i.vehicle_registration LIKE ?`;
          params.push(`%${query.vehicle.trim()}%`);
        }

        // Check Type filter
        if (query.check_type && query.check_type !== 'all') {
          sql += ` AND i.check_type = ?`;
          params.push(query.check_type);
        }

        // Status filter
        if (query.status && query.status !== 'all') {
          sql += ` AND i.status = ?`;
          params.push(query.status);
        }

        // Time / Retention Period filter
        const period = query.period || '90days'; // Default to 3 months / 90 days retention view
        if (period === 'today') {
          sql += ` AND date(i.created_at) = date('now')`;
        } else if (period === '7days') {
          sql += ` AND i.created_at >= datetime('now', '-7 days')`;
        } else if (period === '30days') {
          sql += ` AND i.created_at >= datetime('now', '-30 days')`;
        } else if (period === '90days' || period === '3months') {
          // Explicit 3-month retention filter
          sql += ` AND i.created_at >= datetime('now', '-90 days')`;
        } else if (period === 'custom' && query.from && query.to) {
          sql += ` AND date(i.created_at) BETWEEN ? AND ?`;
          params.push(query.from, query.to);
        }

        sql += ` ORDER BY i.created_at DESC`;

        const inspections = db.prepare(sql).all(...params);

        return sendJSON(res, 200, {
          count: inspections.length,
          period,
          inspections
        });
      }

      // 6. Inspection Detail View (Read-Only)
      const inspDetailMatch = pathname.match(/^\/api\/admin\/inspections\/(\d+)$/);
      if (inspDetailMatch && method === 'GET') {
        const inspectionId = parseInt(inspDetailMatch[1], 10);
        const inspection = db.prepare(`
          SELECT i.*, u.phone as driver_phone, u.license_number as driver_license
          FROM inspections i
          LEFT JOIN users u ON i.driver_id = u.id
          WHERE i.id = ?
        `).get(inspectionId);

        if (!inspection) {
          return sendJSON(res, 404, { error: 'Inspection report not found' });
        }

        const photos = db.prepare(`
          SELECT id, photo_type, file_path, file_name, file_size, mime_type, caption, created_at
          FROM inspection_photos
          WHERE inspection_id = ?
          ORDER BY id ASC
        `).all(inspectionId);

        let checklist = [];
        try {
          checklist = JSON.parse(inspection.checklist_json);
        } catch (e) {
          checklist = [];
        }

        return sendJSON(res, 200, {
          inspection: {
            ...inspection,
            checklist,
            photos
          }
        });
      }

      // 7. Retention Statistics & Overview
      if (pathname === '/api/admin/retention-stats' && method === 'GET') {
        const totalCount = db.prepare('SELECT COUNT(*) as count FROM inspections').get().count;
        const count90Days = db.prepare(`
          SELECT COUNT(*) as count FROM inspections WHERE created_at >= datetime('now', '-90 days')
        `).get().count;
        const preTripCount = db.prepare(`
          SELECT COUNT(*) as count FROM inspections WHERE check_type = 'before_work'
        `).get().count;
        const postTripCount = db.prepare(`
          SELECT COUNT(*) as count FROM inspections WHERE check_type = 'after_work'
        `).get().count;
        const defectsCount = db.prepare(`
          SELECT COUNT(*) as count FROM inspections WHERE status != 'passed'
        `).get().count;
        const dateRange = db.prepare(`
          SELECT MIN(created_at) as oldest, MAX(created_at) as newest FROM inspections
        `).get();
        const driverStats = db.prepare(`
          SELECT 
            SUM(CASE WHEN is_blocked = 0 THEN 1 ELSE 0 END) as active_drivers,
            SUM(CASE WHEN is_blocked = 1 THEN 1 ELSE 0 END) as blocked_drivers
          FROM users WHERE role = 'driver'
        `).get();

        return sendJSON(res, 200, {
          totalCount,
          count90Days,
          preTripCount,
          postTripCount,
          defectsCount,
          oldestDate: dateRange.oldest,
          newestDate: dateRange.newest,
          activeDrivers: driverStats.active_drivers || 0,
          blockedDrivers: driverStats.blocked_drivers || 0,
          retentionPolicyDays: 90
        });
      }

      // 8. Fleet Vehicles Management
      if (pathname === '/api/admin/vehicles' && method === 'GET') {
        const vehicles = db.prepare('SELECT * FROM vehicles ORDER BY registration ASC').all();
        return sendJSON(res, 200, { vehicles });
      }

      if (pathname === '/api/admin/vehicles' && method === 'POST') {
        const { registration, makeModel, vehicleType } = await parseRequestBody(req);
        if (!registration) {
          return sendJSON(res, 400, { error: 'Registration is required' });
        }

        try {
          db.prepare(`
            INSERT INTO vehicles (registration, make_model, vehicle_type)
            VALUES (?, ?, ?)
          `).run(registration.toUpperCase().trim(), makeModel || '', vehicleType || 'Van');

          return sendJSON(res, 201, { message: 'Vehicle added successfully' });
        } catch (e) {
          return sendJSON(res, 409, { error: 'Vehicle registration already exists' });
        }
      }

      // 9. Export Inspections to CSV (Read-Only Export)
      if (pathname === '/api/admin/export-csv' && method === 'GET') {
        const inspections = db.prepare(`
          SELECT 
            i.inspection_code, i.created_at, i.check_type, i.driver_name, 
            i.vehicle_registration, i.odometer_reading, i.fuel_level_percent,
            i.status, i.defects_summary, i.driver_notes
          FROM inspections i
          WHERE i.created_at >= datetime('now', '-90 days')
          ORDER BY i.created_at DESC
        `).all();

        const headers = ['Inspection Code', 'Timestamp', 'Type', 'Driver', 'Vehicle', 'Odometer', 'Fuel %', 'Status', 'Defects', 'Notes'];
        const rows = inspections.map(r => [
          r.inspection_code,
          r.created_at,
          r.check_type === 'before_work' ? 'Before Work (Pre-Trip)' : 'After Work (Post-Trip)',
          `"${(r.driver_name || '').replace(/"/g, '""')}"`,
          r.vehicle_registration,
          r.odometer_reading,
          r.fuel_level_percent,
          r.status,
          `"${(r.defects_summary || '').replace(/"/g, '""')}"`,
          `"${(r.driver_notes || '').replace(/"/g, '""')}"`
        ]);

        const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="inspections_3month_audit.csv"'
        });
        return res.end(csvContent);
      }
    }

    // ----------------------------------------------------
    // DRIVER ROUTES (ROLE: DRIVER, NON-BLOCKED ONLY)
    // ----------------------------------------------------
    if (pathname.startsWith('/api/driver/')) {
      const user = getAuthUser(req);
      if (!user || user.role !== 'driver') {
        return sendJSON(res, 403, { error: 'Forbidden: Driver access required' });
      }

      // Strict check: if blocked, refuse immediately
      if (user.isBlocked === 1) {
        return sendJSON(res, 403, { error: 'Account suspended. Submissions blocked by Administrator.' });
      }

      // 1. Vehicles List for Dropdown
      if (pathname === '/api/driver/vehicles' && method === 'GET') {
        const vehicles = db.prepare("SELECT registration, make_model, vehicle_type FROM vehicles WHERE status = 'Active' ORDER BY registration ASC").all();
        return sendJSON(res, 200, { vehicles, assignedVehicle: user.assignedVehicle });
      }

      // 2. Submit Walk-Around Check (Pre or Post Work) with Photo Upload & Digital Signature
      if (pathname === '/api/driver/inspections' && method === 'POST') {
        const {
          vehicleRegistration,
          checkType,
          odometerReading,
          fuelLevelPercent,
          status,
          checklist,
          defectsSummary,
          driverNotes,
          driverSignature,
          photos
        } = await parseRequestBody(req);

        if (!vehicleRegistration || !checkType || odometerReading === undefined || !status) {
          return sendJSON(res, 400, { error: 'Missing required inspection parameters' });
        }

        if (!['before_work', 'after_work'].includes(checkType)) {
          return sendJSON(res, 400, { error: 'checkType must be before_work or after_work' });
        }

        // Generate unique readable inspection code
        const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const randomCode = crypto.randomBytes(3).toString('hex').toUpperCase();
        const inspectionCode = `CHK-${dateStr}-${randomCode}`;

        // Insert inspection record
        const insertStmt = db.prepare(`
          INSERT INTO inspections (
            inspection_code, driver_id, driver_name, vehicle_registration,
            check_type, odometer_reading, fuel_level_percent, status,
            checklist_json, defects_summary, driver_notes, driver_signature
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        const result = insertStmt.run(
          inspectionCode,
          user.id,
          user.fullName,
          vehicleRegistration.toUpperCase().trim(),
          checkType,
          parseFloat(odometerReading),
          parseInt(fuelLevelPercent || 100, 10),
          status,
          JSON.stringify(checklist || []),
          defectsSummary ? defectsSummary.trim() : '',
          driverNotes ? driverNotes.trim() : '',
          driverSignature || null
        );

        const inspectionId = result.lastInsertRowid;

        // Process uploaded photos
        if (Array.isArray(photos) && photos.length > 0) {
          const photoInsert = db.prepare(`
            INSERT INTO inspection_photos (
              inspection_id, photo_type, file_path, file_name, file_size, mime_type, caption
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
          `);

          for (const item of photos) {
            if (item && item.base64Data) {
              try {
                const saved = saveBase64Image(item.base64Data, item.fileName || 'photo.jpg');
                photoInsert.run(
                  inspectionId,
                  item.photoType || 'general',
                  saved.filePath,
                  saved.fileName,
                  saved.fileSize,
                  saved.mimeType,
                  item.caption ? item.caption.trim() : ''
                );
              } catch (imgErr) {
                console.error('Failed saving photo:', imgErr);
              }
            }
          }
        }

        return sendJSON(res, 201, {
          success: true,
          message: 'Inspection submitted successfully',
          inspectionCode,
          inspectionId
        });
      }

      // 3. Driver's Own Inspection History (Read-Only)
      if (pathname === '/api/driver/my-inspections' && method === 'GET') {
        const inspections = db.prepare(`
          SELECT 
            i.id, i.inspection_code, i.vehicle_registration, i.check_type, 
            i.odometer_reading, i.fuel_level_percent, i.status, i.defects_summary,
            i.created_at,
            (SELECT COUNT(*) FROM inspection_photos WHERE inspection_id = i.id) as photos_count
          FROM inspections i
          WHERE i.driver_id = ?
          ORDER BY i.created_at DESC
          LIMIT 50
        `).all(user.id);

        return sendJSON(res, 200, { inspections });
      }

      // 4. Driver's Own Inspection Details
      const driverDetailMatch = pathname.match(/^\/api\/driver\/my-inspections\/(\d+)$/);
      if (driverDetailMatch && method === 'GET') {
        const inspectionId = parseInt(driverDetailMatch[1], 10);
        const inspection = db.prepare(`
          SELECT * FROM inspections WHERE id = ? AND driver_id = ?
        `).get(inspectionId, user.id);

        if (!inspection) {
          return sendJSON(res, 404, { error: 'Inspection report not found' });
        }

        const photos = db.prepare(`
          SELECT id, photo_type, file_path, file_name, caption, created_at
          FROM inspection_photos
          WHERE inspection_id = ?
        `).all(inspectionId);

        let checklist = [];
        try {
          checklist = JSON.parse(inspection.checklist_json);
        } catch (e) {
          checklist = [];
        }

        return sendJSON(res, 200, {
          inspection: {
            ...inspection,
            checklist,
            photos
          }
        });
      }
    }

    // ----------------------------------------------------
    // UPLOADED PHOTO ASSETS SERVING (/uploads/*)
    // ----------------------------------------------------
    if (pathname.startsWith('/uploads/')) {
      const filename = path.basename(pathname);
      const safePath = path.join(UPLOADS_DIR, filename);
      return serveStaticFile(res, safePath);
    }

    // ----------------------------------------------------
    // STATIC FRONTEND ASSETS & SPA SERVING (/public/*)
    // ----------------------------------------------------
    let cleanPath = pathname === '/' ? '/index.html' : pathname;
    const requestedPath = path.normalize(path.join(PUBLIC_DIR, cleanPath));

    // Security check: prevent directory traversal
    if (!requestedPath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      return res.end('Access Denied');
    }

    return serveStaticFile(res, requestedPath);

  } catch (error) {
    console.error('Server error handling request:', error);
    sendJSON(res, 500, { error: 'Internal server error: ' + error.message });
  }
});

server.listen(PORT, () => {
  console.log(`=====================================================`);
  console.log(`🚗 Jimmy Transport Portal - Vehicle Walkaround System`);
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📋 Admin Login:   username: admin        password: Admin1234!`);
  console.log(`🚚 Driver Login:  username: driver.mike  password: Driver123!`);
  console.log(`📅 3-Month Data Retention Engine: ACTIVE`);
  console.log(`=====================================================`);
});
