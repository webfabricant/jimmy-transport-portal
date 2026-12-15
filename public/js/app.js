const App = {
  currentRole: 'driver', // Default login tab: 'driver' or 'admin'

  async init() {
    // Listen for auth expiration
    window.addEventListener('auth:expired', () => {
      this.render();
    });

    // Check URL query or hash for direct role routing (e.g. ?role=admin or #/admin)
    const params = new URLSearchParams(window.location.search);
    if (params.get('role') === 'admin' || window.location.hash.includes('admin')) {
      this.currentRole = 'admin';
    }

    // Check existing auth
    const token = API.getToken();
    if (token) {
      try {
        const user = await API.getMe();
        if (user) {
          this.renderAuthenticated(user);
          return;
        }
      } catch (e) {
        console.warn('Existing session invalid:', e);
        API.setToken(null);
        API.setUser(null);
      }
    }

    this.renderLogin();
  },

  renderHeader(user) {
    const headerContainer = document.querySelector('.header-container');
    if (!headerContainer) return;

    if (!user) {
      headerContainer.innerHTML = `
        <div class="brand" onclick="App.renderLogin()">
          <div class="brand-icon">🚚</div>
          <div>
            Jimmy Transport
            <span class="brand-subtitle">Vehicle Walk-Around Safety Portal</span>
          </div>
        </div>
        <div class="header-right">
          <div style="font-size: 0.8rem; color: #16a34a; font-weight: 600; display: flex; align-items: center; gap: 0.35rem;">
            <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:#16a34a;"></span>
            3-Month Vault Active
          </div>
        </div>
      `;
      return;
    }

    headerContainer.innerHTML = `
      <div class="brand" onclick="App.init()">
        <div class="brand-icon">🚚</div>
        <div>
          Jimmy Transport
          <span class="brand-subtitle">${user.role === 'admin' ? 'Fleet Management & Safety' : 'Driver Walk-Around Portal'}</span>
        </div>
      </div>
      <div class="header-right">
        <div class="user-badge">
          <span>${user.fullName}</span>
          <span class="role-pill ${user.role}">${user.role}</span>
        </div>
        <button class="btn btn-secondary btn-sm" onclick="App.logout()">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          Sign Out
        </button>
      </div>
    `;
  },

  renderAuthenticated(user) {
    this.renderHeader(user);
    const main = document.querySelector('.main-content');
    if (!main) return;

    if (user.role === 'admin') {
      AdminView.render(main);
    } else {
      DriverView.render(main);
    }
  },

  renderLogin(role = this.currentRole) {
    this.currentRole = role;
    this.renderHeader(null);

    const main = document.querySelector('.main-content');
    if (!main) return;

    const isAdmin = role === 'admin';

    main.innerHTML = `
      <div class="auth-wrapper">
        <!-- Switcher for Login Pages -->
        <div class="auth-tabs">
          <div class="auth-tab ${!isAdmin ? 'active' : ''}" onclick="App.renderLogin('driver')">
            🚚 Driver Login
          </div>
          <div class="auth-tab ${isAdmin ? 'active' : ''}" onclick="App.renderLogin('admin')">
            🛡️ Admin Login
          </div>
        </div>

        <div class="auth-card">
          <div class="auth-card-header">
            <h2 class="auth-card-title">${isAdmin ? 'Fleet Admin Portal' : 'Driver Walk-Around Portal'}</h2>
            <p class="auth-card-desc">
              ${isAdmin ? 'Inspect 3-month walk-around history, manage drivers, and oversee fleet safety' : 'Log your pre-work and post-work vehicle walk-around checks with photos'}
            </p>
          </div>

          <div id="auth-alert-box"></div>

          <form id="login-form" onsubmit="App.handleLogin(event)">
            <div class="form-group">
              <label class="form-label">${isAdmin ? 'Admin Username' : 'Driver Login ID / Username'}</label>
              <input type="text" class="form-input" id="login-username" placeholder="${isAdmin ? 'admin' : 'driver.mike'}" required />
            </div>

            <div class="form-group">
              <label class="form-label">Password</label>
              <input type="password" class="form-input" id="login-password" placeholder="••••••••" required />
            </div>

            <button type="submit" class="btn btn-primary btn-block btn-lg" id="login-submit-btn" style="margin-top: 1.5rem;">
              Sign In to ${isAdmin ? 'Admin Dashboard' : 'Driver Portal'}
            </button>
          </form>

          <!-- Quick Test Credentials Box -->
          <div class="demo-box">
            <div class="demo-box-title">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>
              Quick Demo Accounts (Click to Fill):
            </div>
            <div class="demo-account-list">
              ${isAdmin ? `
                <div class="demo-btn" onclick="App.fillLogin('admin', 'Admin1234!')">
                  <div>
                    <strong>admin</strong> <span style="color:var(--slate-500);">(Fleet Safety Admin)</span>
                  </div>
                  <span style="font-size:0.75rem; color:var(--primary); font-weight:600;">Use →</span>
                </div>
              ` : `
                <div class="demo-btn" onclick="App.fillLogin('driver.mike', 'Driver123!')">
                  <div>
                    <strong>driver.mike</strong> <span style="color:var(--slate-500);">(Active • Ford Transit)</span>
                  </div>
                  <span style="font-size:0.75rem; color:var(--primary); font-weight:600;">Use →</span>
                </div>
                <div class="demo-btn" onclick="App.fillLogin('driver.sarah', 'Driver123!')">
                  <div>
                    <strong>driver.sarah</strong> <span style="color:var(--slate-500);">(Active • HGV Truck)</span>
                  </div>
                  <span style="font-size:0.75rem; color:var(--primary); font-weight:600;">Use →</span>
                </div>
                <div class="demo-btn" onclick="App.fillLogin('driver.john', 'Driver123!')" style="border-left: 3px solid var(--danger);">
                  <div>
                    <strong style="color:var(--danger);">driver.john</strong> <span style="color:var(--slate-500);">(Blocked Demo)</span>
                  </div>
                  <span style="font-size:0.75rem; color:var(--danger); font-weight:600;">Test Blocked →</span>
                </div>
              `}
            </div>
          </div>
        </div>
      </div>
    `;
  },

  fillLogin(u, p) {
    document.getElementById('login-username').value = u;
    document.getElementById('login-password').value = p;
  },

  async handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('login-username').value;
    const password = document.getElementById('login-password').value;
    const btn = document.getElementById('login-submit-btn');
    const alertBox = document.getElementById('auth-alert-box');

    alertBox.innerHTML = '';
    btn.disabled = true;
    btn.textContent = 'Authenticating...';

    try {
      const data = await API.login(username, password, this.currentRole);
      this.renderAuthenticated(data.user);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = `Sign In to ${this.currentRole === 'admin' ? 'Admin Dashboard' : 'Driver Portal'}`;
      alertBox.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
    }
  },

  async logout() {
    await API.logout();
    this.renderLogin();
  }
};

window.addEventListener('DOMContentLoaded', () => {
  App.init();
});

