const API = {
  getToken() {
    return localStorage.getItem('jt_token');
  },

  setToken(token) {
    if (token) {
      localStorage.setItem('jt_token', token);
    } else {
      localStorage.removeItem('jt_token');
    }
  },

  getUser() {
    try {
      const u = localStorage.getItem('jt_user');
      return u ? JSON.parse(u) : null;
    } catch (e) {
      return null;
    }
  },

  setUser(user) {
    if (user) {
      localStorage.setItem('jt_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('jt_user');
    }
  },

  async request(path, options = {}) {
    const headers = options.headers || {};
    const token = this.getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    if (options.body && !(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(options.body);
    }
    options.headers = headers;

    const res = await fetch(path, options);
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      if (res.status === 401) {
        this.setToken(null);
        this.setUser(null);
        window.dispatchEvent(new CustomEvent('auth:expired'));
      }
      throw new Error(data.error || 'Server request failed');
    }

    return data;
  },

  // Auth methods
  async login(username, password, expectedRole) {
    const data = await this.request('/api/auth/login', {
      method: 'POST',
      body: { username, password, expectedRole }
    });
    this.setToken(data.token);
    this.setUser(data.user);
    return data;
  },

  async getMe() {
    const data = await this.request('/api/auth/me');
    this.setUser(data.user);
    return data.user;
  },

  async logout() {
    try {
      await this.request('/api/auth/logout', { method: 'POST' });
    } catch (e) {
      // ignore
    }
    this.setToken(null);
    this.setUser(null);
  },

  // Admin methods
  async getDrivers() {
    return this.request('/api/admin/drivers');
  },

  async addDriver(driverData) {
    return this.request('/api/admin/drivers', {
      method: 'POST',
      body: driverData
    });
  },

  async updateDriverStatus(driverId, isBlocked) {
    return this.request(`/api/admin/drivers/${driverId}/status`, {
      method: 'PATCH',
      body: { isBlocked }
    });
  },

  async resetDriverPassword(driverId, newPassword) {
    return this.request(`/api/admin/drivers/${driverId}/reset-password`, {
      method: 'POST',
      body: { newPassword }
    });
  },

  async getInspections(filterParams = {}) {
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(filterParams)) {
      if (v !== undefined && v !== null && v !== '') {
        query.set(k, v);
      }
    }
    return this.request(`/api/admin/inspections?${query.toString()}`);
  },

  async getInspectionDetail(id) {
    return this.request(`/api/admin/inspections/${id}`);
  },

  async getRetentionStats() {
    return this.request('/api/admin/retention-stats');
  },

  async getVehicles() {
    return this.request('/api/admin/vehicles');
  },

  async addVehicle(vehicleData) {
    return this.request('/api/admin/vehicles', {
      method: 'POST',
      body: vehicleData
    });
  },

  // Driver methods
  async getDriverVehicles() {
    return this.request('/api/driver/vehicles');
  },

  async submitInspection(inspectionData) {
    return this.request('/api/driver/inspections', {
      method: 'POST',
      body: inspectionData
    });
  },

  async getMyInspections() {
    return this.request('/api/driver/my-inspections');
  },

  async getMyInspectionDetail(id) {
    return this.request(`/api/driver/my-inspections/${id}`);
  }
};

