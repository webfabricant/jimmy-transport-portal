const AdminView = {
  currentTab: 'inspections',
  drivers: [],
  inspections: [],
  retentionStats: null,
  activeFilter: {
    driver_id: 'all',
    vehicle: '',
    check_type: 'all',
    status: 'all',
    period: '90days' // Default to 3 months retention
  },

  async render(container) {
    container.innerHTML = `
      <div id="admin-retention-banner"></div>

      <div class="portal-tabs">
        <button class="portal-tab-btn ${this.currentTab === 'inspections' ? 'active' : ''}" onclick="AdminView.switchTab('inspections')">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
          Inspections Audit Log (Read-Only)
        </button>
        <button class="portal-tab-btn ${this.currentTab === 'drivers' ? 'active' : ''}" onclick="AdminView.switchTab('drivers')">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          Driver Management
        </button>
        <button class="portal-tab-btn ${this.currentTab === 'fleet' ? 'active' : ''}" onclick="AdminView.switchTab('fleet')">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>
          Fleet & Retention Settings
        </button>
      </div>

      <div id="admin-tab-content"></div>
      <div id="admin-modal-container"></div>
    `;

    await this.loadRetentionBanner();
    await this.renderCurrentTab();
  },

  async switchTab(tab) {
    this.currentTab = tab;
    document.querySelectorAll('.portal-tab-btn').forEach(btn => btn.classList.remove('active'));
    event.currentTarget.classList.add('active');
    await this.renderCurrentTab();
  },

  async loadRetentionBanner() {
    try {
      this.retentionStats = await API.getRetentionStats();
      const s = this.retentionStats;
      const bannerEl = document.getElementById('admin-retention-banner');
      if (!bannerEl) return;

      bannerEl.innerHTML = `
        <div class="retention-banner">
          <div class="retention-info">
            <span class="retention-badge">3-Month Retention Active</span>
            <div>
              <div class="retention-title">Vehicle Walk-Around Safety Vault (Read-Only)</div>
              <div class="retention-subtitle">
                Preserving pre-work and post-work inspection logs for at least 90 days • Oldest: ${s.oldestDate ? s.oldestDate.slice(0, 10) : 'N/A'} • Newest: ${s.newestDate ? s.newestDate.slice(0, 10) : 'N/A'}
              </div>
            </div>
          </div>
          <div class="retention-metrics">
            <div class="retention-metric-item">
              <div class="retention-metric-val">${s.count90Days}</div>
              <div class="retention-metric-lbl">In 90-Day Window</div>
            </div>
            <div class="retention-metric-item">
              <div class="retention-metric-val">${s.activeDrivers}</div>
              <div class="retention-metric-lbl">Active Drivers</div>
            </div>
            <div class="retention-metric-item">
              <div class="retention-metric-val" style="color: ${s.defectsCount > 0 ? '#f59e0b' : '#38bdf8'}">${s.defectsCount}</div>
              <div class="retention-metric-lbl">Defects Logged</div>
            </div>
          </div>
        </div>
      `;
    } catch (e) {
      console.error('Failed to load retention stats:', e);
    }
  },

  async renderCurrentTab() {
    const tabEl = document.getElementById('admin-tab-content');
    if (!tabEl) return;

    if (this.currentTab === 'inspections') {
      await this.renderInspectionsTab(tabEl);
    } else if (this.currentTab === 'drivers') {
      await this.renderDriversTab(tabEl);
    } else if (this.currentTab === 'fleet') {
      await this.renderFleetTab(tabEl);
    }
  },

  // ----------------------------------------------------
  // TAB 1: INSPECTIONS (READ-ONLY AUDIT LOG)
  // ----------------------------------------------------
  async renderInspectionsTab(container) {
    container.innerHTML = `<div style="text-align:center; padding: 2rem;">Loading inspection records...</div>`;

    try {
      const [driversData, inspData] = await Promise.all([
        API.getDrivers(),
        API.getInspections(this.activeFilter)
      ]);

      this.drivers = driversData.drivers || [];
      this.inspections = inspData.inspections || [];

      let driverOptions = `<option value="all">All Drivers</option>`;
      this.drivers.forEach(d => {
        const selected = this.activeFilter.driver_id == d.id ? 'selected' : '';
        driverOptions += `<option value="${d.id}" ${selected}>${d.full_name} (${d.username})</option>`;
      });

      container.innerHTML = `
        <div class="filter-toolbar">
          <div class="filter-group">
            <label class="filter-label">Retention Period:</label>
            <select class="form-select" id="filter-period" onchange="AdminView.applyFilter('period', this.value)" style="width: auto;">
              <option value="90days" ${this.activeFilter.period === '90days' ? 'selected' : ''}>★ Last 3 Months (90 Days)</option>
              <option value="30days" ${this.activeFilter.period === '30days' ? 'selected' : ''}>Last 30 Days</option>
              <option value="7days" ${this.activeFilter.period === '7days' ? 'selected' : ''}>Last 7 Days</option>
              <option value="today" ${this.activeFilter.period === 'today' ? 'selected' : ''}>Today</option>
              <option value="all" ${this.activeFilter.period === 'all' ? 'selected' : ''}>All Stored Records</option>
            </select>
          </div>

          <div class="filter-group">
            <label class="filter-label">Driver:</label>
            <select class="form-select" id="filter-driver" onchange="AdminView.applyFilter('driver_id', this.value)" style="width: auto;">
              ${driverOptions}
            </select>
          </div>

          <div class="filter-group">
            <label class="filter-label">Check Type:</label>
            <select class="form-select" id="filter-type" onchange="AdminView.applyFilter('check_type', this.value)" style="width: auto;">
              <option value="all" ${this.activeFilter.check_type === 'all' ? 'selected' : ''}>All Checks</option>
              <option value="before_work" ${this.activeFilter.check_type === 'before_work' ? 'selected' : ''}>Before Work (Pre-Trip)</option>
              <option value="after_work" ${this.activeFilter.check_type === 'after_work' ? 'selected' : ''}>After Work (Post-Trip)</option>
            </select>
          </div>

          <div class="filter-group">
            <label class="filter-label">Status:</label>
            <select class="form-select" id="filter-status" onchange="AdminView.applyFilter('status', this.value)" style="width: auto;">
              <option value="all" ${this.activeFilter.status === 'all' ? 'selected' : ''}>All Statuses</option>
              <option value="passed" ${this.activeFilter.status === 'passed' ? 'selected' : ''}>Passed (Roadworthy)</option>
              <option value="defect_minor" ${this.activeFilter.status === 'defect_minor' ? 'selected' : ''}>Defects Reported</option>
              <option value="unsafe" ${this.activeFilter.status === 'unsafe' ? 'selected' : ''}>Unsafe to Drive</option>
            </select>
          </div>

          <div style="margin-left: auto; display: flex; gap: 0.5rem;">
            <a href="/api/admin/export-csv" class="btn btn-secondary btn-sm" target="_blank" download>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              Export CSV
            </a>
          </div>
        </div>

        <div style="margin-bottom: 0.75rem; display: flex; justify-content: space-between; align-items: center;">
          <div style="font-size: 0.875rem; color: var(--slate-500);">
            Showing <strong>${this.inspections.length}</strong> inspection records (Read-Only Mode)
          </div>
          <div style="font-size: 0.8rem; color: #16a34a; font-weight: 600;">
            ✔ Tamper-Proof Audit Vault
          </div>
        </div>

        <div class="table-container">
          <table class="data-table">
            <thead>
              <tr>
                <th>Date & Time</th>
                <th>Check Code</th>
                <th>Driver</th>
                <th>Vehicle Reg</th>
                <th>Type</th>
                <th>Odometer</th>
                <th>Status</th>
                <th>Photos</th>
                <th style="text-align: right;">Action</th>
              </tr>
            </thead>
            <tbody>
              ${this.inspections.length === 0 ? `
                <tr>
                  <td colspan="9" style="text-align: center; padding: 3rem; color: var(--slate-500);">
                    No inspection records found for the selected filter.
                  </td>
                </tr>
              ` : this.inspections.map(item => `
                <tr>
                  <td>
                    <div style="font-weight: 600;">${item.created_at.slice(0, 10)}</div>
                    <div style="font-size: 0.75rem; color: var(--slate-500);">${item.created_at.slice(11, 16)} UTC</div>
                  </td>
                  <td>
                    <code style="font-size: 0.8rem; background: var(--slate-100); padding: 2px 6px; border-radius: 4px;">${item.inspection_code}</code>
                  </td>
                  <td>
                    <div style="font-weight: 600;">${item.driver_name}</div>
                  </td>
                  <td>
                    <span style="font-weight: 700; letter-spacing: 0.05em; background: #fef08a; padding: 2px 8px; border-radius: 4px; border: 1px solid #eab308; color: #000;">
                      ${item.vehicle_registration}
                    </span>
                  </td>
                  <td>
                    <span class="type-pill ${item.check_type}">
                      ${item.check_type === 'before_work' ? '🚚 Pre-Trip' : '🏁 Post-Trip'}
                    </span>
                  </td>
                  <td>
                    ${Number(item.odometer_reading).toLocaleString()} <span style="font-size:0.75rem; color:var(--slate-500);">km</span>
                  </td>
                  <td>
                    <span class="status-badge ${item.status}">
                      ${item.status === 'passed' ? '✔ Passed' : (item.status === 'defect_minor' ? '⚠ Defect' : '⛔ Unsafe')}
                    </span>
                  </td>
                  <td>
                    ${item.photos_count > 0 ? `
                      <span style="display:inline-flex; align-items:center; gap:0.25rem; font-size:0.8rem; font-weight:600; color:var(--primary); background:var(--primary-light); padding:2px 8px; border-radius:9999px;">
                        📷 ${item.photos_count} photo${item.photos_count > 1 ? 's' : ''}
                      </span>
                    ` : '<span style="color:var(--slate-400); font-size:0.8rem;">None</span>'}
                  </td>
                  <td style="text-align: right;">
                    <button class="btn btn-secondary btn-sm" onclick="AdminView.openInspectionDetail(${item.id})">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                      View Report
                    </button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } catch (e) {
      container.innerHTML = `<div class="alert alert-danger">Error loading inspections: ${e.message}</div>`;
    }
  },

  async applyFilter(key, value) {
    this.activeFilter[key] = value;
    const tabEl = document.getElementById('admin-tab-content');
    if (tabEl) await this.renderInspectionsTab(tabEl);
  },

  // Inspection Detail Modal (Read-Only)
  async openInspectionDetail(id) {
    const modalContainer = document.getElementById('admin-modal-container');
    modalContainer.innerHTML = `<div class="modal-overlay"><div class="modal-dialog" style="padding: 2rem;">Loading inspection report #${id}...</div></div>`;

    try {
      const data = await API.getInspectionDetail(id);
      const insp = data.inspection;

      modalContainer.innerHTML = `
        <div class="modal-overlay" onclick="if(event.target === this) AdminView.closeModal()">
          <div class="modal-dialog">
            <div class="modal-header">
              <div>
                <h3 class="modal-title">Walk-Around Inspection Report (Read-Only)</h3>
                <div style="font-size: 0.8rem; color: var(--slate-500); margin-top: 2px;">
                  Reference: <strong>${insp.inspection_code}</strong> • Submitted: ${insp.created_at} UTC
                </div>
              </div>
              <button class="modal-close-btn" onclick="AdminView.closeModal()">&times;</button>
            </div>

            <div class="modal-body">
              <!-- Summary Grid -->
              <div class="report-header-card">
                <div>
                  <div class="report-stat-lbl">Vehicle Registration</div>
                  <div class="report-stat-val">
                    <span style="background: #fef08a; padding: 2px 8px; border-radius: 4px; border: 1px solid #eab308; color: #000;">
                      ${insp.vehicle_registration}
                    </span>
                  </div>
                </div>
                <div>
                  <div class="report-stat-lbl">Check Type</div>
                  <div class="report-stat-val">
                    <span class="type-pill ${insp.check_type}">
                      ${insp.check_type === 'before_work' ? '🚚 Pre-Trip (Before Work)' : '🏁 Post-Trip (After Work)'}
                    </span>
                  </div>
                </div>
                <div>
                  <div class="report-stat-lbl">Driver Name</div>
                  <div class="report-stat-val">${insp.driver_name}</div>
                  <div style="font-size: 0.75rem; color: var(--slate-500);">License: ${insp.driver_license || 'N/A'}</div>
                </div>
                <div>
                  <div class="report-stat-lbl">Odometer & Fuel</div>
                  <div class="report-stat-val">${Number(insp.odometer_reading).toLocaleString()} km</div>
                  <div style="font-size: 0.75rem; color: var(--slate-500);">Fuel/Battery: ${insp.fuel_level_percent || 100}%</div>
                </div>
                <div>
                  <div class="report-stat-lbl">Safety Status</div>
                  <div class="report-stat-val">
                    <span class="status-badge ${insp.status}">
                      ${insp.status === 'passed' ? '✔ Passed' : (insp.status === 'defect_minor' ? '⚠ Minor Defect' : '⛔ Unsafe')}
                    </span>
                  </div>
                </div>
              </div>

              ${insp.defects_summary ? `
                <div class="alert alert-warning" style="margin-bottom: 1.5rem;">
                  <div>
                    <strong>Defect Summary Reported:</strong>
                    <p style="margin-top: 0.25rem;">${insp.defects_summary}</p>
                  </div>
                </div>
              ` : ''}

              <!-- Checklist Breakdown -->
              <h4 style="font-size: 1rem; font-weight: 700; margin-bottom: 0.75rem;">Walk-Around Verification Items</h4>
              <div class="checklist-view-group">
                ${insp.checklist && insp.checklist.length > 0 ? insp.checklist.map(item => `
                  <div class="checklist-item-row ${item.status === 'defect' ? 'defect' : ''}">
                    <div>
                      <span style="font-size: 0.75rem; color: var(--slate-500); text-transform: uppercase;">${item.category}</span>
                      <div style="font-weight: 600; font-size: 0.9rem;">${item.item}</div>
                      ${item.notes ? `<div style="font-size: 0.8rem; color: #b91c1c; margin-top: 2px;">Note: ${item.notes}</div>` : ''}
                    </div>
                    <div>
                      <span class="status-badge ${item.status === 'pass' ? 'passed' : (item.status === 'defect' ? 'defect_minor' : 'active')}">
                        ${item.status === 'pass' ? '✔ OK' : (item.status === 'defect' ? '⚠ DEFECT' : 'N/A')}
                      </span>
                    </div>
                  </div>
                `).join('') : '<p style="color:var(--slate-500);">No checklist items recorded.</p>'}
              </div>

              <!-- Driver Notes -->
              ${insp.driver_notes ? `
                <div style="margin-bottom: 1.5rem;">
                  <h4 style="font-size: 0.95rem; font-weight: 700; margin-bottom: 0.4rem;">Driver Remarks / Handover Notes</h4>
                  <div style="background: var(--slate-50); border: 1px solid var(--slate-200); padding: 0.75rem 1rem; border-radius: var(--radius-md); font-size: 0.9rem;">
                    ${insp.driver_notes}
                  </div>
                </div>
              ` : ''}

              <!-- Uploaded Inspection Photos -->
              <div style="margin-bottom: 1.5rem;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
                  <h4 style="font-size: 1rem; font-weight: 700;">Uploaded Photos (${insp.photos ? insp.photos.length : 0})</h4>
                  <span style="font-size: 0.8rem; color: var(--slate-500);">Click photo to enlarge</span>
                </div>

                ${insp.photos && insp.photos.length > 0 ? `
                  <div class="photo-gallery-grid">
                    ${insp.photos.map(p => `
                      <div class="photo-card" onclick="AdminView.openLightbox('${p.file_path}', '${p.caption || p.photo_type}')">
                        <img src="${p.file_path}" alt="${p.photo_type}" class="photo-card-img" onerror="this.src='/uploads/sample_archive_check.svg'"/>
                        <div class="photo-card-caption">
                          <span style="text-transform: capitalize;">${p.photo_type.replace('_', ' ')}</span>
                          ${p.caption ? `<div style="font-size:0.7rem; color:var(--slate-500); font-weight:normal;">${p.caption}</div>` : ''}
                        </div>
                      </div>
                    `).join('')}
                  </div>
                ` : `
                  <div style="background: var(--slate-50); border: 1px dashed var(--slate-200); padding: 1.5rem; text-align: center; border-radius: var(--radius-md); color: var(--slate-500); font-size: 0.875rem;">
                    No photos uploaded for this walk-around check.
                  </div>
                `}
              </div>

              <!-- Driver Signature & Legal Declaration -->
              <div style="border-top: 1px solid var(--slate-200); padding-top: 1.25rem;">
                <h4 style="font-size: 0.95rem; font-weight: 700; margin-bottom: 0.4rem;">Driver Declaration & Signature</h4>
                <p style="font-size: 0.8rem; color: var(--slate-500); margin-bottom: 0.75rem;">
                  "I hereby certify that I have conducted a visual and physical walk-around check of the vehicle above, and all defects or observations have been reported accurately."
                </p>

                <div style="display: flex; align-items: center; gap: 1.5rem; background: var(--slate-50); padding: 1rem; border-radius: var(--radius-md); border: 1px solid var(--slate-200);">
                  ${insp.driver_signature ? `
                    <div style="background: #ffffff; padding: 0.5rem; border: 1px solid var(--slate-300); border-radius: var(--radius-sm);">
                      <img src="${insp.driver_signature}" alt="Driver Signature" style="height: 60px; max-width: 200px; display: block;"/>
                    </div>
                  ` : '<div style="color:var(--slate-400); font-size:0.85rem;">[No Digital Signature on File]</div>'}
                  <div>
                    <div style="font-weight: 700; font-size: 0.95rem;">Signed by: ${insp.driver_name}</div>
                    <div style="font-size: 0.75rem; color: var(--slate-500);">Timestamp: ${insp.created_at} UTC</div>
                    <div style="font-size: 0.75rem; color: #16a34a; font-weight: 600;">Verified Digital Record</div>
                  </div>
                </div>
              </div>
            </div>

            <div class="modal-footer">
              <button class="btn btn-secondary" onclick="window.print()">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                Print / Save PDF
              </button>
              <button class="btn btn-primary" onclick="AdminView.closeModal()">Close</button>
            </div>
          </div>
        </div>
      `;
    } catch (e) {
      modalContainer.innerHTML = `<div class="modal-overlay"><div class="modal-dialog" style="padding: 2rem;"><div class="alert alert-danger">Error: ${e.message}</div><button class="btn btn-primary" onclick="AdminView.closeModal()">Close</button></div></div>`;
    }
  },

  openLightbox(src, caption) {
    const lightboxEl = document.createElement('div');
    lightboxEl.className = 'lightbox-overlay';
    lightboxEl.onclick = () => document.body.removeChild(lightboxEl);
    lightboxEl.innerHTML = `
      <img src="${src}" class="lightbox-img" alt="${caption}"/>
      <div class="lightbox-caption">${caption} (Click anywhere to close)</div>
    `;
    document.body.appendChild(lightboxEl);
  },

  closeModal() {
    const modalContainer = document.getElementById('admin-modal-container');
    if (modalContainer) modalContainer.innerHTML = '';
  },

  // ----------------------------------------------------
  // TAB 2: DRIVER MANAGEMENT
  // ----------------------------------------------------
  async renderDriversTab(container) {
    container.innerHTML = `<div style="text-align:center; padding: 2rem;">Loading drivers...</div>`;

    try {
      const data = await API.getDrivers();
      this.drivers = data.drivers || [];

      const activeCount = this.drivers.filter(d => !d.is_blocked).length;
      const blockedCount = this.drivers.filter(d => d.is_blocked).length;

      container.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem; flex-wrap: wrap; gap: 1rem;">
          <div>
            <h3 style="font-size: 1.25rem; font-weight: 700; color: var(--slate-900);">Fleet Drivers Roster</h3>
            <div style="font-size: 0.85rem; color: var(--slate-500);">
              ${activeCount} Active Drivers • ${blockedCount} Suspended/Blocked
            </div>
          </div>
          <button class="btn btn-primary" onclick="AdminView.openAddDriverModal()">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            Add New Driver
          </button>
        </div>

        <div id="driver-action-alert"></div>

        <div class="table-container">
          <table class="data-table">
            <thead>
              <tr>
                <th>Driver Name</th>
                <th>Username</th>
                <th>Contact & License</th>
                <th>Assigned Vehicle</th>
                <th>Status</th>
                <th>Walkarounds</th>
                <th>Last Inspection</th>
                <th style="text-align: right;">Driver Actions</th>
              </tr>
            </thead>
            <tbody>
              ${this.drivers.map(driver => `
                <tr style="${driver.is_blocked ? 'background: #fff1f2;' : ''}">
                  <td>
                    <div style="display: flex; align-items: center; gap: 0.75rem;">
                      <div style="width: 36px; height: 36px; border-radius: 9999px; background: ${driver.is_blocked ? '#fecaca' : '#bfdbfe'}; color: ${driver.is_blocked ? '#b91c1c' : '#1d4ed8'}; font-weight: 700; display: flex; align-items: center; justify-content: center; font-size: 0.875rem;">
                        ${driver.full_name.charAt(0)}
                      </div>
                      <div>
                        <div style="font-weight: 700; color: var(--slate-900);">${driver.full_name}</div>
                        <div style="font-size: 0.75rem; color: var(--slate-500);">Joined ${driver.created_at ? driver.created_at.slice(0, 10) : 'N/A'}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <code style="background: var(--slate-100); padding: 2px 6px; border-radius: 4px; font-size: 0.85rem;">${driver.username}</code>
                  </td>
                  <td>
                    <div style="font-size: 0.85rem;">${driver.phone || '—'}</div>
                    <div style="font-size: 0.75rem; color: var(--slate-500);">${driver.license_number || 'No license #'}</div>
                  </td>
                  <td>
                    ${driver.assigned_vehicle ? `
                      <span style="font-weight: 700; background: #fef08a; padding: 2px 6px; border-radius: 4px; border: 1px solid #eab308; font-size: 0.8rem;">
                        ${driver.assigned_vehicle}
                      </span>
                    ` : '<span style="color:var(--slate-400); font-size:0.8rem;">Unassigned</span>'}
                  </td>
                  <td>
                    <span class="status-badge ${driver.is_blocked ? 'blocked' : 'active'}">
                      ${driver.is_blocked ? '⛔ Blocked' : '✔ Active'}
                    </span>
                  </td>
                  <td>
                    <strong>${driver.total_inspections}</strong> checks
                  </td>
                  <td>
                    ${driver.last_inspection_date ? `
                      <div style="font-size: 0.85rem; font-weight: 500;">${driver.last_inspection_date.slice(0, 10)}</div>
                      <div style="font-size: 0.75rem; color: var(--slate-500);">${driver.last_vehicle || ''}</div>
                    ` : '<span style="color:var(--slate-400); font-size:0.8rem;">No activity</span>'}
                  </td>
                  <td style="text-align: right;">
                    <div style="display: inline-flex; gap: 0.5rem;">
                      <!-- Block / Unblock Toggle -->
                      ${driver.is_blocked ? `
                        <button class="btn btn-success btn-sm" onclick="AdminView.toggleBlockDriver(${driver.id}, false, '${driver.full_name}')" title="Unblock driver">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><polyline points="20 6 9 17 4 12"/></svg>
                          Unblock
                        </button>
                      ` : `
                        <button class="btn btn-danger btn-sm" onclick="AdminView.toggleBlockDriver(${driver.id}, true, '${driver.full_name}')" title="Block driver from logging in">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
                          Block
                        </button>
                      `}

                      <!-- Reset Password -->
                      <button class="btn btn-secondary btn-sm" onclick="AdminView.openResetPasswordModal(${driver.id}, '${driver.full_name}')" title="Reset driver password">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                        Password
                      </button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } catch (e) {
      container.innerHTML = `<div class="alert alert-danger">Error loading drivers: ${e.message}</div>`;
    }
  },

  // Add Driver Modal
  async openAddDriverModal() {
    const modalContainer = document.getElementById('admin-modal-container');
    let vehicles = [];
    try {
      const vData = await API.getVehicles();
      vehicles = vData.vehicles || [];
    } catch (e) {
      console.error('Failed to load vehicles for dropdown:', e);
    }

    const vehicleOptions = vehicles.map(v => {
      const label = v.make_model ? `${v.registration} — ${v.make_model}` : v.registration;
      return `<option value="${v.registration}">${label}</option>`;
    }).join('');

    modalContainer.innerHTML = `
      <div class="modal-overlay" onclick="if(event.target === this) AdminView.closeModal()">
        <div class="modal-dialog" style="max-width: 520px;">
          <div class="modal-header">
            <h3 class="modal-title">Add New Driver</h3>
            <button class="modal-close-btn" onclick="AdminView.closeModal()">&times;</button>
          </div>
          <form id="add-driver-form" onsubmit="AdminView.submitAddDriver(event)">
            <div class="modal-body">
              <div id="add-driver-error"></div>

              <div class="form-group">
                <label class="form-label">Full Name *</label>
                <input type="text" class="form-input" id="new-driver-name" placeholder="e.g. Liam Roberts" required />
              </div>

              <div class="form-group">
                <label class="form-label">Username (Login ID) *</label>
                <input type="text" class="form-input" id="new-driver-username" placeholder="e.g. driver.liam" required />
              </div>

              <div class="form-group">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.4rem;">
                  <label class="form-label" style="margin-bottom:0;">Initial Password *</label>
                  <button type="button" class="btn btn-secondary btn-sm" style="padding:2px 6px; font-size:0.75rem;" onclick="document.getElementById('new-driver-password').value = 'Drive' + Math.floor(1000 + Math.random()*9000) + '!'">
                    Generate Random
                  </button>
                </div>
                <input type="text" class="form-input" id="new-driver-password" placeholder="At least 6 characters" value="Driver123!" required />
              </div>

              <div class="form-group">
                <label class="form-label">Contact Phone</label>
                <input type="tel" class="form-input" id="new-driver-phone" placeholder="e.g. +44 7700 900555" />
              </div>

              <div class="form-group">
                <label class="form-label">Driver License Number</label>
                <input type="text" class="form-input" id="new-driver-license" placeholder="e.g. ROBER891234LR99" />
              </div>

              <div class="form-group">
                <label class="form-label">Default Assigned Vehicle</label>
                <select class="form-select" id="new-driver-vehicle" onchange="AdminView.handleDriverVehicleSelect(this.value)">
                  <option value="">-- Unassigned --</option>
                  ${vehicleOptions}
                  <option value="__other__">+ Enter Custom Registration</option>
                </select>
                <input type="text" class="form-input" id="new-driver-vehicle-custom" placeholder="e.g. AB12 CDE" style="display: none; margin-top: 0.5rem;" />
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" onclick="AdminView.closeModal()">Cancel</button>
              <button type="submit" class="btn btn-primary" id="add-driver-btn">Create Driver</button>
            </div>
          </form>
        </div>
      </div>
    `;
  },

  handleDriverVehicleSelect(val) {
    const customInput = document.getElementById('new-driver-vehicle-custom');
    if (!customInput) return;
    if (val === '__other__') {
      customInput.style.display = 'block';
      customInput.focus();
    } else {
      customInput.style.display = 'none';
      customInput.value = '';
    }
  },

  async submitAddDriver(e) {
    e.preventDefault();
    const btn = document.getElementById('add-driver-btn');
    const errEl = document.getElementById('add-driver-error');
    btn.disabled = true;
    btn.textContent = 'Creating...';
    errEl.innerHTML = '';

    const fullName = document.getElementById('new-driver-name').value;
    const username = document.getElementById('new-driver-username').value;
    const password = document.getElementById('new-driver-password').value;
    const phone = document.getElementById('new-driver-phone').value;
    const licenseNumber = document.getElementById('new-driver-license').value;
    const vehicleSelectVal = document.getElementById('new-driver-vehicle').value;
    const assignedVehicle = vehicleSelectVal === '__other__'
      ? document.getElementById('new-driver-vehicle-custom').value
      : vehicleSelectVal;

    try {
      await API.addDriver({
        fullName,
        username,
        password,
        phone,
        licenseNumber,
        assignedVehicle
      });

      this.closeModal();
      await this.loadRetentionBanner();
      const tabEl = document.getElementById('admin-tab-content');
      if (tabEl) await this.renderDriversTab(tabEl);
    } catch (err) {
      errEl.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
      btn.disabled = false;
      btn.textContent = 'Create Driver';
    }
  },

  // Toggle Driver Block / Unblock
  async toggleBlockDriver(driverId, block, driverName) {
    const action = block ? 'BLOCK' : 'UNBLOCK';
    const msg = block
      ? `Are you sure you want to BLOCK driver "${driverName}"? They will be immediately disconnected and prevented from conducting vehicle walkaround checks.`
      : `Are you sure you want to UNBLOCK driver "${driverName}"?`;

    if (!confirm(msg)) return;

    try {
      await API.updateDriverStatus(driverId, block);
      await this.loadRetentionBanner();
      const tabEl = document.getElementById('admin-tab-content');
      if (tabEl) await this.renderDriversTab(tabEl);
    } catch (e) {
      alert('Failed to update driver status: ' + e.message);
    }
  },

  // Reset Password Modal
  openResetPasswordModal(driverId, driverName) {
    const modalContainer = document.getElementById('admin-modal-container');
    modalContainer.innerHTML = `
      <div class="modal-overlay" onclick="if(event.target === this) AdminView.closeModal()">
        <div class="modal-dialog" style="max-width: 440px;">
          <div class="modal-header">
            <h3 class="modal-title">Reset Driver Password</h3>
            <button class="modal-close-btn" onclick="AdminView.closeModal()">&times;</button>
          </div>
          <form onsubmit="AdminView.submitResetPassword(event, ${driverId})">
            <div class="modal-body">
              <p style="font-size: 0.875rem; color: var(--slate-600); margin-bottom: 1rem;">
                Set a new login password for <strong>${driverName}</strong>. Active sessions will be terminated to require re-login.
              </p>
              <div id="reset-password-error"></div>
              <div class="form-group">
                <label class="form-label">New Password *</label>
                <input type="text" class="form-input" id="reset-new-password" value="Driver${Math.floor(1000 + Math.random()*9000)}!" required />
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" onclick="AdminView.closeModal()">Cancel</button>
              <button type="submit" class="btn btn-primary" id="reset-pwd-btn">Save New Password</button>
            </div>
          </form>
        </div>
      </div>
    `;
  },

  async submitResetPassword(e, driverId) {
    e.preventDefault();
    const newPassword = document.getElementById('reset-new-password').value;
    const btn = document.getElementById('reset-pwd-btn');
    const errEl = document.getElementById('reset-password-error');
    btn.disabled = true;
    errEl.innerHTML = '';

    try {
      await API.resetDriverPassword(driverId, newPassword);
      alert('Driver password has been updated successfully!');
      this.closeModal();
    } catch (err) {
      errEl.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
      btn.disabled = false;
    }
  },

  // ----------------------------------------------------
  // TAB 3: FLEET & RETENTION SETTINGS
  // ----------------------------------------------------
  async renderFleetTab(container) {
    container.innerHTML = `<div style="text-align:center; padding: 2rem;">Loading fleet...</div>`;
    try {
      const data = await API.getVehicles();
      const vehicles = data.vehicles || [];

      container.innerHTML = `
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 1.5rem;">
          <!-- Retention Policy Card -->
          <div class="auth-card" style="margin:0;">
            <div class="auth-card-header" style="text-align:left;">
              <h3 class="auth-card-title" style="font-size:1.15rem;">3-Month Data Retention Policy</h3>
              <p class="auth-card-desc">Vehicle inspection statutory record compliance</p>
            </div>

            <div style="font-size:0.9rem; color:var(--slate-700); line-height:1.6; display:flex; flex-direction:column; gap:0.75rem;">
              <div style="display:flex; justify-content:space-between; padding:0.5rem 0; border-bottom:1px solid var(--slate-100);">
                <span>Retention Horizon:</span>
                <strong>90 Days (3 Months)</strong>
              </div>
              <div style="display:flex; justify-content:space-between; padding:0.5rem 0; border-bottom:1px solid var(--slate-100);">
                <span>Storage Engine:</span>
                <strong>Persistent SQLite + Local Disk Uploads</strong>
              </div>
              <div style="display:flex; justify-content:space-between; padding:0.5rem 0; border-bottom:1px solid var(--slate-100);">
                <span>Inspection Records Access:</span>
                <strong style="color:#16a34a;">Strictly Read-Only (Tamper-Proof)</strong>
              </div>
              <div style="display:flex; justify-content:space-between; padding:0.5rem 0; border-bottom:1px solid var(--slate-100);">
                <span>Export Capabilities:</span>
                <strong>CSV & Printable DVSA Summary</strong>
              </div>
            </div>

            <div style="margin-top:1.5rem;">
              <a href="/api/admin/export-csv" class="btn btn-primary btn-block" target="_blank" download>
                Download Full 3-Month Audit Archive (CSV)
              </a>
            </div>
          </div>

          <!-- Company Fleet Registry -->
          <div class="auth-card" style="margin:0;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem;">
              <div>
                <h3 class="auth-card-title" style="font-size:1.15rem;">Company Fleet Registry</h3>
                <p class="auth-card-desc">Registered vehicles available for walkaround checks</p>
              </div>
              <button class="btn btn-secondary btn-sm" onclick="AdminView.openAddVehicleModal()">+ Add Vehicle</button>
            </div>

            <div style="max-height: 280px; overflow-y: auto;">
              ${vehicles.map(v => `
                <div style="display:flex; justify-content:space-between; align-items:center; padding:0.6rem 0.75rem; border-bottom:1px solid var(--slate-100);">
                  <div>
                    <span style="font-weight:700; background:#fef08a; padding:1px 6px; border-radius:4px; border:1px solid #eab308; font-size:0.8rem;">
                      ${v.registration}
                    </span>
                    <span style="font-size:0.85rem; color:var(--slate-600); margin-left:0.5rem;">${v.make_model || ''}</span>
                  </div>
                  <span class="status-badge active" style="font-size:0.7rem;">${v.vehicle_type}</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      `;
    } catch (e) {
      container.innerHTML = `<div class="alert alert-danger">Error loading fleet: ${e.message}</div>`;
    }
  },

  openAddVehicleModal() {
    const modalContainer = document.getElementById('admin-modal-container');
    modalContainer.innerHTML = `
      <div class="modal-overlay" onclick="if(event.target === this) AdminView.closeModal()">
        <div class="modal-dialog" style="max-width: 440px;">
          <div class="modal-header">
            <h3 class="modal-title">Add Fleet Vehicle</h3>
            <button class="modal-close-btn" onclick="AdminView.closeModal()">&times;</button>
          </div>
          <form onsubmit="AdminView.submitAddVehicle(event)">
            <div class="modal-body">
              <div id="add-vehicle-error"></div>
              <div class="form-group">
                <label class="form-label">Vehicle Registration Plate *</label>
                <input type="text" class="form-input" id="new-veh-reg" placeholder="e.g. JT-06-VAN" required />
              </div>
              <div class="form-group">
                <label class="form-label">Make & Model</label>
                <input type="text" class="form-input" id="new-veh-model" placeholder="e.g. Mercedes Sprinter 314" />
              </div>
              <div class="form-group">
                <label class="form-label">Vehicle Type</label>
                <select class="form-select" id="new-veh-type">
                  <option value="Van">Van</option>
                  <option value="HGV">HGV (Heavy Goods Vehicle)</option>
                  <option value="Curtainsider">Curtainsider</option>
                  <option value="Box Truck">Box Truck</option>
                  <option value="Electric Van">Electric Van</option>
                  <option value="Car / 4x4">Car / 4x4</option>
                </select>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" onclick="AdminView.closeModal()">Cancel</button>
              <button type="submit" class="btn btn-primary" id="add-veh-btn">Save Vehicle</button>
            </div>
          </form>
        </div>
      </div>
    `;
  },

  async submitAddVehicle(e) {
    e.preventDefault();
    const registration = document.getElementById('new-veh-reg').value;
    const makeModel = document.getElementById('new-veh-model').value;
    const vehicleType = document.getElementById('new-veh-type').value;
    const errEl = document.getElementById('add-vehicle-error');

    try {
      await API.addVehicle({ registration, makeModel, vehicleType });
      this.closeModal();
      const tabEl = document.getElementById('admin-tab-content');
      if (tabEl) await this.renderFleetTab(tabEl);
    } catch (err) {
      errEl.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
    }
  }
};

