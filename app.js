const LOCAL_DEVTOOLS_BASE_URL = 'http://127.0.0.1:30001';
const TUNNEL_BASE_URL = 'https://levy-mpegs-bones-immunology.trycloudflare.com';
const PROD_BASE_URL = 'https://metal-anchor.site';

App({
  onLaunch() {
    this.globalData.baseUrl = this.resolveBaseUrl();
    this.globalData.userId = Number(wx.getStorageSync('user_id')) || null;
    this.globalData.authToken = wx.getStorageSync('auth_token') || '';
    this.loginPromise = this.ensureLoggedIn().catch((error) => {
      console.error('Mini program login failed:', error);
      if (!this.isLocalDevtools()) {
        this.clearAuthState();
      }
      return {
        user_id: this.getUserId(),
        token: this.globalData.authToken || ''
      };
    });
  },

  isLocalDevtools() {
    try {
      const systemInfo = wx.getSystemInfoSync();
      return systemInfo.platform === 'devtools';
    } catch (error) {
      console.warn('getSystemInfoSync failed:', error);
      return false;
    }
  },

  resolveBaseUrl() {
    const storedOverride = wx.getStorageSync('base_url_override');
    if (storedOverride) {
      return storedOverride;
    }

    try {
      const accountInfo = wx.getAccountInfoSync && wx.getAccountInfoSync();
      const envVersion = accountInfo && accountInfo.miniProgram
        ? accountInfo.miniProgram.envVersion
        : 'develop';

      if (envVersion === 'release' || envVersion === 'trial') {
        return PROD_BASE_URL;
      }
    } catch (error) {
      console.warn('getAccountInfoSync failed:', error);
    }

    return this.isLocalDevtools() ? LOCAL_DEVTOOLS_BASE_URL : TUNNEL_BASE_URL;
  },

  clearAuthState() {
    this.globalData.userId = null;
    this.globalData.authToken = '';
    wx.removeStorageSync('user_id');
    wx.removeStorageSync('auth_token');
  },

  ensureLocalUserId() {
    const cachedUserId = Number(wx.getStorageSync('user_id')) || 0;
    if (cachedUserId > 0) {
      wx.setStorageSync('user_id', cachedUserId);
      this.globalData.userId = cachedUserId;
      return cachedUserId;
    }

    if (!this.isLocalDevtools()) {
      return null;
    }

    const generatedUserId = Date.now();
    wx.setStorageSync('user_id', generatedUserId);
    this.globalData.userId = generatedUserId;
    return generatedUserId;
  },

  getUserId() {
    return this.globalData.userId || this.ensureLocalUserId();
  },

  getAuthToken() {
    return this.globalData.authToken || wx.getStorageSync('auth_token') || '';
  },

  buildHeaders(extra = {}) {
    const headers = {
      ...extra
    };
    const userId = this.getUserId();
    const authToken = this.getAuthToken();

    if (userId) {
      headers['X-User-Id'] = String(userId);
    }
    if (authToken) {
      headers['X-Auth-Token'] = authToken;
    }

    return headers;
  },

  ensureLoggedIn(forceRefresh = false) {
    if (!forceRefresh && this.globalData.userId && this.getAuthToken()) {
      return Promise.resolve({
        user_id: this.globalData.userId,
        token: this.getAuthToken()
      });
    }

    if (!forceRefresh && this.loginPromise) {
      return this.loginPromise;
    }

    this.loginPromise = new Promise((resolve, reject) => {
      wx.login({
        success: (loginRes) => {
          if (!loginRes.code) {
            reject(new Error('wx.login did not return a code'));
            return;
          }

          wx.request({
            url: `${this.globalData.baseUrl}/api/user/wechat-login`,
            method: 'POST',
            header: {
              'Content-Type': 'application/json'
            },
            data: {
              code: loginRes.code
            },
            success: (res) => {
              const payload = res.data || {};
              const result = payload.data || {};

              if (res.statusCode !== 200 || !payload.success || !result.user_id) {
                reject(new Error(payload.detail || payload.message || 'Mini program login failed'));
                return;
              }

              this.globalData.userId = Number(result.user_id);
              this.globalData.authToken = result.token || '';
              wx.setStorageSync('user_id', this.globalData.userId);
              wx.setStorageSync('auth_token', this.globalData.authToken);

              resolve(result);
            },
            fail: reject
          });
        },
        fail: reject
      });
    }).catch((error) => {
      console.error('ensureLoggedIn fallback:', error);
      if (!this.isLocalDevtools()) {
        this.clearAuthState();
        throw error;
      }
      return {
        user_id: this.ensureLocalUserId(),
        token: this.getAuthToken()
      };
    });

    return this.loginPromise;
  },

  globalData: {
    userInfo: null,
    userId: null,
    authToken: '',
    baseUrl: '',
    devBaseUrl: LOCAL_DEVTOOLS_BASE_URL,
    tunnelBaseUrl: TUNNEL_BASE_URL,
    prodBaseUrl: PROD_BASE_URL
  }
});
