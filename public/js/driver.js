const DriverView = {
  currentView: 'dashboard', // 'dashboard', 'walkaround', 'history', 'detail'
  currentCheckType: 'before_work', // 'before_work' or 'after_work'
  assignedVehicle: '',
  fleetVehicles: [],
  photos: [], // Array of { photoType, caption, base64Data, fileName, mimeType, previewUrl }
  signatureDataUrl: null,
  checklistState: {},
  canvasRef: null,
  isDrawing: false,

  // Standard DVSA / Safety walk-around items
  checklistCategories: [
    {
      name: 'Exterior Lights & Signals',
      items: [
        'Headlights & Main Beam function',
        'Stop & Brake Lights illumination',
        'Turn Indicators & Hazard Warning Lights',
        'Rear Marker & Number Plate Lights'
      ]
    },
    {
      name: 'Tires, Wheels & Braking',
      items: [
        'Tire Tread Depth (min legal depth) & Condition',
        'Tire Pressure & Sidewall integrity',
        'Wheel Nuts & Rims securely torqued',
        'Footbrake & Handbrake / Airbrake hold'
      ]
    },
    {
      name: 'Fluids & Engine Bay',
      items: [
        'Engine Oil & Coolant Levels adequate',
        'Windscreen Washer Fluid topped up',
        'No visible fluid leaks under vehicle/chassis'
      ]
    },
    {
      name: 'Visibility & Cab Environment',
      items: [
        'Windscreen free of vision-obscuring chips/cracks',
        'Wipers & Screen Washers operating smoothly',
        'Mirrors & Reversing Cameras clean and adjusted',
        'Horn & Dashboard Warning Lights status',
        'Seatbelts latches & tensioners working'
      ]
    },
    {
      name: 'Bodywork, Cargo & Safety Kit',
      items: [
        'Doors, Emergency Exits & Tail-Lift latches secure',
        'Exterior Body Panels (no loose trim or dangerous damage)',
        'Cargo Area clean & load-securing straps ready',
        'First Aid Kit, Warning Triangle & Fire Extinguisher'
      ]
    }
  ],

  postTripExtraItems: [
    'Cab swept and clean of rubbish/trash',
    'Windows rolled up and doors locked',
    'Keys handed over or deposited in key safe',
    'Defects incurred during shift noted for mechanic'
  ],

  async render(container) {
    const user = API.getUser();
    this.assignedVehicle = user?.assignedVehicle || '';

    try {
      const vData = await API.getDriverVehicles();
      this.fleetVehicles = vData.vehicles || [];
    } catch (e) {
      console.error('Failed to fetch fleet vehicles:', e);
    }

    if (this.currentView === 'walkaround') {
      this.renderWalkaroundForm(container);
    } else if (this.currentView === 'history') {
      await this.renderHistory(container);
    } else {
      this.renderDashboard(container);
    }
  },

  // ----------------------------------------------------
  // DRIVER DASHBOARD
  // ----------------------------------------------------
  renderDashboard(container) {
    const user = API.getUser() || { fullName: 'Driver' };

    container.innerHTML = `
      <div class="driver-welcome-card">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem;">
          <div>
            <h2 style="font-size: 1.5rem; font-weight: 800;">Welcome, ${user.fullName}</h2>
            <p style="font-size: 0.95rem; opacity: 0.9; margin-top: 0.25rem;">
              Assigned Vehicle: <strong style="background: rgba(255,255,255,0.2); padding: 2px 8px; border-radius: 4px;">${this.assignedVehicle || 'None Assigned'}</strong>
            </p>
          </div>
          <button class="btn btn-secondary btn-sm" onclick="DriverView.openHistory()" style="background: rgba(255,255,255,0.9); border: none;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 8v4l3 3"/><circle cx="12" cy="12" r="9"/></svg>
            My Past Submissions
          </button>
        </div>
      </div>

      <div style="margin-bottom: 1.5rem;">
        <h3 style="font-size: 1.15rem; font-weight: 700; color: var(--slate-900); margin-bottom: 0.5rem;">
          Mandatory Vehicle Walk-Around Tasks
        </h3>
        <p style="font-size: 0.875rem; color: var(--slate-500);">
          Select your inspection task. Data and photos are held securely for 3 months in compliance with transport safety standards.
        </p>
      </div>

      <div class="driver-actions-grid">
        <!-- Before Work (Pre-Trip) -->
        <div class="check-starter-card pre-trip" onclick="DriverView.startInspection('before_work')">
          <div>
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.75rem;">
              <span class="type-pill before_work" style="font-size: 0.85rem; padding: 0.35rem 0.75rem;">
                🚚 Shift Commencement
              </span>
              <span style="font-size: 0.8rem; color: #16a34a; font-weight: 700;">REQUIRED DAILY</span>
            </div>
            <h4 class="check-starter-title">Before-Work (Pre-Trip) Check</h4>
            <p class="check-starter-desc">
              Complete standard safety walk-around before driving: verify tires, exterior lights, fluids, glass, brakes, and snap an odometer photo.
            </p>
          </div>
          <button class="btn btn-success btn-block" style="font-size: 1rem; padding: 0.85rem;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
            Start Before-Work Check
          </button>
        </div>

        <!-- After Work (Post-Trip) -->
        <div class="check-starter-card post-trip" onclick="DriverView.startInspection('after_work')">
          <div>
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.75rem;">
              <span class="type-pill after_work" style="font-size: 0.85rem; padding: 0.35rem 0.75rem;">
                🏁 Shift Completion
              </span>
              <span style="font-size: 0.8rem; color: #7c3aed; font-weight: 700;">END OF SHIFT</span>
            </div>
            <h4 class="check-starter-title">After-Work (Post-Trip) Check</h4>
            <p class="check-starter-desc">
              Log end-of-shift odometer, record remaining fuel/battery, verify cab cleanliness, report any defects sustained during the day, and sign off.
            </p>
          </div>
          <button class="btn btn-primary btn-block" style="font-size: 1rem; padding: 0.85rem; background: #7c3aed; border-color: #7c3aed;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
            Start After-Work Check
          </button>
        </div>
      </div>

      <!-- Quick Tips Box -->
      <div style="background: #ffffff; border: 1px solid var(--slate-200); border-radius: var(--radius-lg); padding: 1.5rem;">
        <h4 style="font-size: 1rem; font-weight: 700; color: var(--slate-900); margin-bottom: 0.5rem; display: flex; align-items: center; gap: 0.5rem;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
          Driver Inspection Instructions
        </h4>
        <ul style="padding-left: 1.5rem; font-size: 0.875rem; color: var(--slate-600); line-height: 1.7;">
          <li>Walk completely around the vehicle in a clockwise direction.</li>
          <li>Tap <strong>OK</strong> for passed items, or <strong>DEFECT</strong> if any issue is observed.</li>
          <li>Whenever a defect is found, add a description and snap a photo directly using your camera.</li>
          <li>All uploaded inspections and photos are archived for at least 3 months for compliance audits.</li>
        </ul>
      </div>
    `;
  },

  startInspection(type) {
    this.currentCheckType = type;
    this.photos = [];
    this.checklistState = {};
    this.signatureDataUrl = null;
    this.currentView = 'walkaround';

    // Prepopulate default checklist state to 'pass'
    this.checklistCategories.forEach(cat => {
      cat.items.forEach(item => {
        this.checklistState[item] = { status: 'pass', notes: '', category: cat.name };
      });
    });

    if (type === 'after_work') {
      this.postTripExtraItems.forEach(item => {
        this.checklistState[item] = { status: 'pass', notes: '', category: 'End of Shift Handover' };
      });
    }

    const container = document.querySelector('.main-content');
    if (container) this.renderWalkaroundForm(container);
  },

  // ----------------------------------------------------
  // INTERACTIVE WALKAROUND FORM
  // ----------------------------------------------------
  renderWalkaroundForm(container) {
    const isPreTrip = this.currentCheckType === 'before_work';

    let vehicleOptions = '';
    this.fleetVehicles.forEach(v => {
      const selected = v.registration === this.assignedVehicle ? 'selected' : '';
      vehicleOptions += `<option value="${v.registration}" ${selected}>${v.registration} (${v.make_model || v.vehicle_type})</option>`;
    });

    container.innerHTML = `
      <div style="margin-bottom: 1rem; display: flex; align-items: center; justify-content: space-between;">
        <button class="btn btn-secondary btn-sm" onclick="DriverView.cancelInspection()">
          ← Back to Dashboard
        </button>
        <span class="type-pill ${this.currentCheckType}" style="font-size: 0.85rem; padding: 0.35rem 0.8rem;">
          ${isPreTrip ? '🚚 Before-Work (Pre-Trip) Inspection' : '🏁 After-Work (Post-Trip) Inspection'}
        </span>
      </div>

      <form id="walkaround-form" onsubmit="DriverView.submitInspectionForm(event)">
        <!-- Step 1: Vehicle & Shift Basics -->
        <div class="walkaround-form-card">
          <div class="form-step-title">
            <span class="step-num">1</span> Vehicle & Odometer Details
          </div>

          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 1rem;">
            <div class="form-group">
              <label class="form-label">Vehicle Registration Plate *</label>
              <div style="display: flex; gap: 0.5rem;">
                <select class="form-select" id="insp-vehicle-select" onchange="DriverView.handleVehicleSelect(this.value)">
                  ${vehicleOptions}
                  <option value="__other__">+ Enter Other Registration</option>
                </select>
              </div>
              <input type="text" class="form-input" id="insp-vehicle-custom" placeholder="e.g. AB12 CDE" style="display: none; margin-top: 0.5rem;" />
            </div>

            <div class="form-group">
              <label class="form-label">Current Odometer Reading (km) *</label>
              <input type="number" step="0.1" class="form-input" id="insp-odometer" placeholder="e.g. 48250.0" required />
            </div>

            <div class="form-group">
              <label class="form-label">Fuel / Battery Level: <strong id="fuel-display">100%</strong></label>
              <input type="range" class="form-input" id="insp-fuel" min="0" max="100" value="100" oninput="document.getElementById('fuel-display').textContent = this.value + '%'" style="cursor: pointer;" />
            </div>
          </div>
        </div>

        <!-- Step 2: Walk-Around Checklist -->
        <div class="walkaround-form-card">
          <div class="form-step-title">
            <span class="step-num">2</span> Walk-Around Physical Inspection
          </div>
          <p style="font-size: 0.875rem; color: var(--slate-500); margin-bottom: 1.25rem;">
            Verify each item. If any defect or fault is detected, tap <strong>DEFECT</strong> and enter details.
          </p>

          <div id="checklist-render-area">
            ${this.renderChecklistItems()}
          </div>
        </div>

        <!-- Step 3: Photos Upload Section -->
        <div class="walkaround-form-card">
          <div class="form-step-title">
            <span class="step-num">3</span> Upload Inspection & Defect Pictures
          </div>
          <p style="font-size: 0.875rem; color: var(--slate-500); margin-bottom: 1rem;">
            Upload photos of odometer, vehicle condition, or specific defects. Images are held for 3 months with this inspection.
          </p>

          <!-- Dropzone & Camera Trigger -->
          <div class="upload-dropzone" onclick="document.getElementById('camera-file-input').click()">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="2" style="margin-bottom: 0.5rem;"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
            <div style="font-weight: 700; font-size: 1.05rem; color: var(--slate-900);">
              Tap to Take Photo or Upload Pictures
            </div>
            <div style="font-size: 0.8rem; color: var(--slate-500); margin-top: 0.25rem;">
              Supports Camera Snap & Gallery (JPEG, PNG, WebP)
            </div>
            <input type="file" id="camera-file-input" accept="image/*" multiple capture="environment" style="display: none;" onchange="DriverView.handlePhotoUpload(event)" />
          </div>

          <!-- Uploaded Thumbnails Preview -->
          <div id="photos-preview-container" class="thumbnails-preview-list">
            ${this.renderPhotoThumbnails()}
          </div>
        </div>

        <!-- Step 4: Driver Declaration & Signature -->
        <div class="walkaround-form-card">
          <div class="form-step-title">
            <span class="step-num">4</span> Driver Remarks & Digital Signature
          </div>

          <div class="form-group">
            <label class="form-label">Driver Notes / General Remarks (Optional)</label>
            <textarea class="form-textarea" id="insp-notes" placeholder="e.g. Replaced wiper fluid. Depots clear. Road conditions good."></textarea>
          </div>

          <div class="form-group">
            <label class="form-label">Digital Signature *</label>
            <div class="signature-canvas-container">
              <canvas id="signature-canvas" class="signature-canvas"></canvas>
            </div>
            <div class="signature-footer">
              <span>Sign using touch screen or mouse pointer</span>
              <button type="button" class="btn btn-secondary btn-sm" onclick="DriverView.clearSignature()">
                Clear Signature
              </button>
            </div>
          </div>

          <div style="margin: 1.5rem 0; background: var(--slate-50); padding: 1rem; border-radius: var(--radius-md); border: 1px solid var(--slate-200); font-size: 0.85rem; color: var(--slate-700);">
            <label style="display: flex; align-items: flex-start; gap: 0.6rem; cursor: pointer;">
              <input type="checkbox" id="insp-declaration" required style="margin-top: 3px;" />
              <span>
                <strong>Driver Declaration:</strong> I confirm that I have carried out a visual and physical walk-around inspection of this vehicle in accordance with company safety procedures, and all defects or issues noted have been recorded truthfully.
              </span>
            </label>
          </div>

          <div id="submit-error-box"></div>

          <button type="submit" class="btn btn-primary btn-lg btn-block" id="submit-insp-btn">
            Submit Walk-Around Check
          </button>
        </div>
      </form>
    `;

    setTimeout(() => {
      this.initSignatureCanvas();
    }, 100);
  },

  renderChecklistItems() {
    let html = '';
    this.checklistCategories.forEach((cat, catIdx) => {
      html += `
        <div style="margin-bottom: 1.25rem;">
          <h4 class="checklist-group-title">${cat.name}</h4>
          ${cat.items.map(item => this.renderSingleCheckItem(item)).join('')}
        </div>
      `;
    });

    if (this.currentCheckType === 'after_work') {
      html += `
        <div style="margin-bottom: 1.25rem;">
          <h4 class="checklist-group-title" style="color: #7c3aed;">End of Shift Handover</h4>
          ${this.postTripExtraItems.map(item => this.renderSingleCheckItem(item)).join('')}
        </div>
      `;
    }

    return html;
  },

  renderSingleCheckItem(itemName) {
    const current = this.checklistState[itemName] || { status: 'pass', notes: '' };
    const safeName = itemName.replace(/"/g, '&quot;');
    const isDefect = current.status === 'defect';

    return `
      <div class="check-item-card" id="item-card-${btoa(encodeURIComponent(itemName)).replace(/=/g, '')}">
        <div class="check-item-header">
          <div class="check-item-name">${itemName}</div>
          <div class="check-item-btns">
            <button type="button" class="toggle-btn ${current.status === 'pass' ? 'active-pass' : ''}" onclick="DriverView.setItemStatus('${safeName}', 'pass')">
              ✔ OK
            </button>
            <button type="button" class="toggle-btn ${current.status === 'defect' ? 'active-defect' : ''}" onclick="DriverView.setItemStatus('${safeName}', 'defect')">
              ⚠ Defect
            </button>
            <button type="button" class="toggle-btn ${current.status === 'na' ? 'active-na' : ''}" onclick="DriverView.setItemStatus('${safeName}', 'na')">
              N/A
            </button>
          </div>
        </div>

        <div class="defect-input-box" id="defect-box-${btoa(encodeURIComponent(itemName)).replace(/=/g, '')}" style="display: ${isDefect ? 'block' : 'none'};">
          <label style="font-size: 0.8rem; font-weight: 600; color: #b91c1c;">Defect Description / Observations *</label>
          <input type="text" class="form-input" placeholder="Explain defect (e.g. cracked lens, low pressure, squeaking)" value="${current.notes || ''}" oninput="DriverView.setItemNotes('${safeName}', this.value)" style="border-color: var(--danger-border); margin-top: 0.25rem;" />
        </div>
      </div>
    `;
  },

  setItemStatus(itemName, status) {
    if (!this.checklistState[itemName]) {
      this.checklistState[itemName] = { status: 'pass', notes: '' };
    }
    this.checklistState[itemName].status = status;

    const key = btoa(encodeURIComponent(itemName)).replace(/=/g, '');
    const defectBox = document.getElementById(`defect-box-${key}`);
    const card = document.getElementById(`item-card-${key}`);
    if (defectBox) defectBox.style.display = status === 'defect' ? 'block' : 'none';

    // Update buttons in this card
    if (card) {
      const btns = card.querySelectorAll('.toggle-btn');
      btns[0].className = `toggle-btn ${status === 'pass' ? 'active-pass' : ''}`;
      btns[1].className = `toggle-btn ${status === 'defect' ? 'active-defect' : ''}`;
      btns[2].className = `toggle-btn ${status === 'na' ? 'active-na' : ''}`;
    }
  },

  setItemNotes(itemName, notes) {
    if (this.checklistState[itemName]) {
      this.checklistState[itemName].notes = notes;
    }
  },

  handleVehicleSelect(val) {
    const customInput = document.getElementById('insp-vehicle-custom');
    if (val === '__other__') {
      customInput.style.display = 'block';
      customInput.required = true;
      customInput.focus();
    } else {
      customInput.style.display = 'none';
      customInput.required = false;
    }
  },

  // ----------------------------------------------------
  // PHOTO UPLOADER
  // ----------------------------------------------------
  handlePhotoUpload(event) {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const reader = new FileReader();
      reader.onload = (e) => {
        this.photos.push({
          photoType: this.photos.length === 0 ? 'odometer' : 'defect',
          caption: file.name,
          base64Data: e.target.result,
          fileName: file.name,
          mimeType: file.type || 'image/jpeg',
          previewUrl: e.target.result
        });
        this.updatePhotosPreview();
      };
      reader.readAsDataURL(file);
    }
    event.target.value = '';
  },

  updatePhotosPreview() {
    const el = document.getElementById('photos-preview-container');
    if (el) el.innerHTML = this.renderPhotoThumbnails();
  },

  renderPhotoThumbnails() {
    if (this.photos.length === 0) {
      return `<div style="font-size:0.85rem; color:var(--slate-400); width:100%; text-align:center; padding:1rem;">No photos attached yet.</div>`;
    }

    return this.photos.map((p, idx) => `
      <div class="thumb-preview-item">
        <img src="${p.previewUrl}" class="thumb-preview-img" alt="Preview"/>
        <button type="button" class="thumb-delete-btn" onclick="DriverView.removePhoto(${idx})" title="Remove photo">&times;</button>
        <div style="position: absolute; bottom: 0; left: 0; right: 0; background: rgba(0,0,0,0.7); color: #fff; font-size: 0.65rem; padding: 2px 4px; text-overflow: ellipsis; white-space: nowrap; overflow: hidden;">
          ${p.photoType}
        </div>
      </div>
    `).join('');
  },

  removePhoto(idx) {
    this.photos.splice(idx, 1);
    this.updatePhotosPreview();
  },

  // ----------------------------------------------------
  // SIGNATURE CANVAS
  // ----------------------------------------------------
  initSignatureCanvas() {
    const canvas = document.getElementById('signature-canvas');
    if (!canvas) return;
    this.canvasRef = canvas;

    const ctx = canvas.getContext('2d');
    canvas.width = canvas.parentElement.clientWidth;
    canvas.height = 160;

    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const getPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return {
        x: clientX - rect.left,
        y: clientY - rect.top
      };
    };

    const startDraw = (e) => {
      e.preventDefault();
      this.isDrawing = true;
      const pos = getPos(e);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
    };

    const draw = (e) => {
      if (!this.isDrawing) return;
      e.preventDefault();
      const pos = getPos(e);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    };

    const stopDraw = () => {
      if (this.isDrawing) {
        this.isDrawing = false;
        this.signatureDataUrl = canvas.toDataURL('image/png');
      }
    };

    canvas.addEventListener('mousedown', startDraw);
    canvas.addEventListener('mousemove', draw);
    window.addEventListener('mouseup', stopDraw);

    canvas.addEventListener('touchstart', startDraw, { passive: false });
    canvas.addEventListener('touchmove', draw, { passive: false });
    window.addEventListener('touchend', stopDraw);
  },

  clearSignature() {
    if (this.canvasRef) {
      const ctx = this.canvasRef.getContext('2d');
      ctx.clearRect(0, 0, this.canvasRef.width, this.canvasRef.height);
      this.signatureDataUrl = null;
    }
  },

  // ----------------------------------------------------
  // SUBMISSION LOGIC
  // ----------------------------------------------------
  async submitInspectionForm(e) {
    e.preventDefault();
    const btn = document.getElementById('submit-insp-btn');
    const errBox = document.getElementById('submit-error-box');
    errBox.innerHTML = '';

    // Get Vehicle
    const selectVal = document.getElementById('insp-vehicle-select').value;
    const customVal = document.getElementById('insp-vehicle-custom').value;
    const vehicleRegistration = selectVal === '__other__' ? customVal : selectVal;

    if (!vehicleRegistration) {
      errBox.innerHTML = `<div class="alert alert-danger">Please enter vehicle registration plate.</div>`;
      return;
    }

    const odometerReading = document.getElementById('insp-odometer').value;
    const fuelLevelPercent = document.getElementById('insp-fuel').value;
    const driverNotes = document.getElementById('insp-notes').value;

    // Check signature
    if (!this.signatureDataUrl) {
      errBox.innerHTML = `<div class="alert alert-danger">Please provide your signature in the signature box before submitting.</div>`;
      return;
    }

    // Prepare checklist payload & calculate defects
    const checklist = [];
    const defects = [];
    for (const [item, data] of Object.entries(this.checklistState)) {
      checklist.push({
        category: data.category || 'General',
        item,
        status: data.status,
        notes: data.notes || ''
      });
      if (data.status === 'defect') {
        defects.push(`${item}: ${data.notes || 'Defect flagged'}`);
      }
    }

    const overallStatus = defects.length > 0 ? 'defect_minor' : 'passed';
    const defectsSummary = defects.join('; ');

    btn.disabled = true;
    btn.textContent = 'Submitting Walk-Around Check...';

    try {
      const res = await API.submitInspection({
        vehicleRegistration,
        checkType: this.currentCheckType,
        odometerReading,
        fuelLevelPercent,
        status: overallStatus,
        checklist,
        defectsSummary,
        driverNotes,
        driverSignature: this.signatureDataUrl,
        photos: this.photos
      });

      this.renderSuccessReceipt(res.inspectionCode, vehicleRegistration, overallStatus);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Submit Walk-Around Check';
      errBox.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
    }
  },

  renderSuccessReceipt(code, vehicle, status) {
    const container = document.querySelector('.main-content');
    if (!container) return;

    container.innerHTML = `
      <div class="auth-card" style="max-width: 600px; margin: 2rem auto; text-align: center;">
        <div style="width: 64px; height: 64px; background: #dcfce7; color: #16a34a; border-radius: 9999px; display: flex; align-items: center; justify-content: center; margin: 0 auto 1.25rem;">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
        </div>

        <h3 style="font-size: 1.5rem; font-weight: 800; color: var(--slate-900);">Walk-Around Check Completed!</h3>
        <p style="color: var(--slate-600); margin: 0.5rem 0 1.5rem;">
          Your inspection and photos have been securely logged into the transport safety registry (held for 3 months).
        </p>

        <div style="background: var(--slate-50); border: 1px solid var(--slate-200); border-radius: var(--radius-md); padding: 1.25rem; text-align: left; margin-bottom: 1.75rem;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem;">
            <span style="color: var(--slate-500); font-size: 0.85rem;">Inspection Reference:</span>
            <strong style="font-family: monospace; font-size: 0.95rem;">${code}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem;">
            <span style="color: var(--slate-500); font-size: 0.85rem;">Vehicle Registration:</span>
            <strong style="background: #fef08a; padding: 1px 6px; border-radius: 4px; border: 1px solid #eab308; color: #000;">${vehicle}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem;">
            <span style="color: var(--slate-500); font-size: 0.85rem;">Check Type:</span>
            <span class="type-pill ${this.currentCheckType}">${this.currentCheckType === 'before_work' ? 'Pre-Trip (Before Work)' : 'Post-Trip (After Work)'}</span>
          </div>
          <div style="display: flex; justify-content: space-between;">
            <span style="color: var(--slate-500); font-size: 0.85rem;">Safety Outcome:</span>
            <span class="status-badge ${status}">${status === 'passed' ? '✔ Passed' : '⚠ Defect Logged'}</span>
          </div>
        </div>

        <div style="display: flex; gap: 1rem; justify-content: center;">
          <button class="btn btn-primary" onclick="DriverView.openDashboard()">
            Return to Dashboard
          </button>
          <button class="btn btn-secondary" onclick="DriverView.openHistory()">
            View My Past Checks
          </button>
        </div>
      </div>
    `;
  },

  // ----------------------------------------------------
  // DRIVER HISTORY (READ-ONLY RECEIPT VIEW)
  // ----------------------------------------------------
  async renderHistory(container) {
    container.innerHTML = `<div style="text-align:center; padding: 2rem;">Loading your inspection history...</div>`;

    try {
      const data = await API.getMyInspections();
      const inspections = data.inspections || [];

      container.innerHTML = `
        <div style="margin-bottom: 1.5rem; display: flex; justify-content: space-between; align-items: center;">
          <div>
            <h3 style="font-size: 1.25rem; font-weight: 700;">My Inspection Submissions</h3>
            <p style="font-size: 0.85rem; color: var(--slate-500);">Review your logged pre-work and post-work check receipts</p>
          </div>
          <button class="btn btn-secondary btn-sm" onclick="DriverView.openDashboard()">
            ← Back to Tasks
          </button>
        </div>

        <div class="table-container">
          <table class="data-table">
            <thead>
              <tr>
                <th>Date & Time</th>
                <th>Check Code</th>
                <th>Vehicle</th>
                <th>Type</th>
                <th>Odometer</th>
                <th>Status</th>
                <th>Photos</th>
              </tr>
            </thead>
            <tbody>
              ${inspections.length === 0 ? `
                <tr><td colspan="7" style="text-align:center; padding: 3rem; color: var(--slate-500);">No inspections submitted yet.</td></tr>
              ` : inspections.map(item => `
                <tr>
                  <td>
                    <div style="font-weight: 600;">${item.created_at.slice(0, 10)}</div>
                    <div style="font-size: 0.75rem; color: var(--slate-500);">${item.created_at.slice(11, 16)} UTC</div>
                  </td>
                  <td><code>${item.inspection_code}</code></td>
                  <td>
                    <span style="font-weight: 700; background: #fef08a; padding: 2px 6px; border-radius: 4px; border: 1px solid #eab308; font-size: 0.8rem;">
                      ${item.vehicle_registration}
                    </span>
                  </td>
                  <td>
                    <span class="type-pill ${item.check_type}">
                      ${item.check_type === 'before_work' ? 'Pre-Trip' : 'Post-Trip'}
                    </span>
                  </td>
                  <td>${Number(item.odometer_reading).toLocaleString()} km</td>
                  <td>
                    <span class="status-badge ${item.status}">
                      ${item.status === 'passed' ? '✔ Passed' : '⚠ Defect'}
                    </span>
                  </td>
                  <td>
                    ${item.photos_count > 0 ? `📷 ${item.photos_count}` : '—'}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } catch (e) {
      container.innerHTML = `<div class="alert alert-danger">Error: ${e.message}</div>`;
    }
  },

  openDashboard() {
    this.currentView = 'dashboard';
    const container = document.querySelector('.main-content');
    if (container) this.renderDashboard(container);
  },

  openHistory() {
    this.currentView = 'history';
    const container = document.querySelector('.main-content');
    if (container) this.renderHistory(container);
  },

  cancelInspection() {
    if (confirm('Cancel walk-around inspection and return to dashboard?')) {
      this.openDashboard();
    }
  }
};

