# 🚚 Jimmy Transport Portal - Vehicle Walk-Around Safety System

A web application designed for fleet safety management and mandatory pre-work / post-work vehicle walk-around inspections. Built with **3-month statutory data retention**, photo capture/upload capabilities, driver management with block/unblock security, and a strictly **read-only audit trail** for fleet administrators.

---

## 🌟 Key Features

### 📅 1. 3-Month Data Retention Engine
- **90-Day (3-Month) Statutory Vault**: Automatically preserves and filters all vehicle inspection logs and attached evidence across a rolling 90-day compliance window.
- **Audit Logging**: Every walk-around inspection is cryptographically recorded with inspection codes (e.g. `CHK-20261112-AB12`), UTC timestamps, and vehicle registration numbers.
- **CSV Audit Export**: One-click download of the complete 3-month inspection history for DVSA, DOT, or insurance audits.

### 🚗 2. Vehicle Walk-Around Tasks (Before & After Work)
- **Before-Work (Pre-Trip) Inspection**:
  - Verification of **Exterior Lights & Signals** (headlights, brakes, indicators, hazards).
  - Verification of **Tires, Wheels & Braking** (tread depth, tire pressure, wheel nuts, handbrake).
  - Verification of **Fluids & Engine Bay** (oil, coolant, screenwash, fluid leaks).
  - Verification of **Visibility & Cab** (windscreen chips, wipers, mirrors, cameras, horn, seatbelts).
  - Verification of **Bodywork, Cargo & Safety Equipment** (latches, panel damage, fire extinguisher, first aid kit).
- **After-Work (Post-Trip) Inspection**:
  - Shift-end odometer reading & fuel/battery percentage.
  - End-of-shift handover checks (cab cleanliness, keys deposited, defects incurred during shift).
- **Fast Touch-Friendly Interface**: Drivers can rapidly tap **✔ OK**, **⚠ Defect**, or **N/A** for each item. Flagging a defect automatically expands a note field and prompts for photo evidence.

### 📷 3. Photo Capture & Evidence Upload
- **Mobile Camera & File Upload**: Direct camera access (`capture="environment"`) or gallery uploads (JPEG, PNG, WebP).
- **Categorized Photo Slots**: Odometer snapshot, Vehicle 360 (front, rear, sides), Defect close-ups with descriptions.
- **High-Resolution Lightbox**: Admin can click any photo in the inspection report to enlarge, zoom, and inspect damage details.

### 🛡️ 4. Role-Based Portals & Authentication
- **Dedicated Login Pages**:
  - `/driver/login` - Clean, touch-first driver login portal.
  - `/admin/login` - Secure fleet manager portal.
  - Instant portal switcher tab on the login screen.
- **Driver Management (Admin Only)**:
  - **Add Drivers**: Admin creates driver accounts, specifies name, username, contact number, license number, default vehicle, and sets their password.
  - **Block / Unblock Drivers**: One-click instantaneous block toggle. Blocked drivers have active sessions immediately terminated and cannot sign in or submit inspections.
  - **Reset Driver Passwords**: Admin can assign a new password whenever a driver requests a reset.
- **Strictly Read-Only Inspection Review**:
  - Admins can view all uploaded data and inspection records across all drivers in **read-only mode**.
  - Database schema and API endpoints intentionally enforce immutability: inspection logs cannot be altered, edited, or deleted once submitted.

### ✍️ 5. Digital Signature & Legal Declaration
- HTML5 touch/mouse signature pad for drivers to sign the statutory inspection declaration.
- Verified digital signature rendered on the read-only inspection certificate.

---

## 🚀 Quick Start Guide

### 1. Start the Server
```bash
npm start
```
The server will start on: **`http://localhost:3000`**

### 2. Demo Credentials

| Role | Username | Password | Notes |
| :--- | :--- | :--- | :--- |
| **Fleet Admin** | `admin` | `Admin1234!` | Full management & read-only inspection audit access |
| **Driver 1** | `driver.mike` | `Driver123!` | Active driver (Van: `JT-01-VAN`) |
| **Driver 2** | `driver.sarah` | `Driver123!` | Active driver (HGV Truck: `JT-02-HGV`) |
| **Driver 3 (Blocked Demo)** | `driver.john` | `Driver123!` | Blocked driver to test suspension warnings |

---

## 📁 Project Architecture

```
jimmy-transport-portal/
├── server.js               # Node.js HTTP server & REST API (node:http, node:sqlite, node:crypto)
├── db.js                   # SQLite database initialization, 3-month seed records & schema
├── auth.js                 # Session token management, PBKDF2 cryptography & authorization
├── package.json            # Scripts & metadata
├── uploads/                # Persistent storage for uploaded inspection pictures
├── data/
│   └── transport.db        # SQLite database file (auto-generated)
└── public/
    ├── index.html          # Main HTML entry point
    ├── css/
    │   └── style.css       # Responsive, modern styling (mobile/tablet/desktop & print)
    └── js/
        ├── api.js          # REST API client
        ├── app.js          # Main router & authentication state
        ├── admin.js        # Admin dashboard, driver management, read-only audit logs
        └── driver.js       # Driver dashboard, pre/post checklist, camera capture & signature
```

---

## 🔒 Security & Data Integrity

1. **Passwords**: Hashed with PBKDF2 using unique 16-byte cryptographic salts and 100,000 iterations via `node:crypto`.
2. **Session Security**: Cryptographically random 32-byte tokens with automatic expiration and instantaneous revocation upon driver blocking.
3. **Data Immutability**: All pre-trip and post-trip inspection reports are immutable audit records stored in SQLite with strict read-only access for admins and drivers.

