const LOCAL_DEVTOOLS_BASE_URL = 'http://127.0.0.1:30001';
const TUNNEL_BASE_URL = 'https://reg-speeches-hunter-entry.trycloudflare.com';
const PROD_BASE_URL = 'https://metal-anchor.site';
const DEVTOOLS_LOCAL_USER_KEY = 'devtools_local_user_id';

App({
  onLaunch() {
    this.globalData.baseUrl = this.resolveBaseUrl();
    const localDevtools = this.isLocalDevtools();
    this.globalData.userId = localDevtools ? null : (Number(wx.getStorageSync('user_id')) || null);
    this.globalData.authToken = localDevtools ? '' : (wx.getStorageSync('auth_token') || '');
    this.loginPromise = this.ensureLoggedIn(true).catch((error) => {
      console.error('Mini program login failed:', error);
      if (!this.isLocalDevtools()) {
        this.clearAuthState();
      } else {
        this.globalData.authToken = '';
        wx.removeStorageSync('auth_token');
      }
      return {
        user_id: this.getUserId(),
        token: ''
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

  clearUserLocalCaches() {
    const fixedKeys = [
      'history_records',
      'user_basic_info',
      'user_birth_info'
    ];

    fixedKeys.forEach((key) => wx.removeStorageSync(key));

    try {
      const storageInfo = wx.getStorageInfoSync();
      (storageInfo.keys || [])
        .filter((key) => String(key).startsWith('daily_anchor_'))
        .forEach((key) => wx.removeStorageSync(key));
    } catch (error) {
      console.warn('getStorageInfoSync failed while clearing user caches:', error);
    }
  },

  syncLocalCacheOwner(userId) {
    const normalizedUserId = Number(userId) || 0;
    if (normalizedUserId <= 0) {
      return;
    }

    const previousOwnerId = Number(wx.getStorageSync('local_cache_user_id')) || 0;
    if (previousOwnerId > 0 && previousOwnerId !== normalizedUserId) {
      this.clearUserLocalCaches();
    }

    wx.setStorageSync('local_cache_user_id', normalizedUserId);
  },

  ensureLocalUserId() {
    if (this.isLocalDevtools()) {
      const cachedDevtoolsUserId = Number(wx.getStorageSync(DEVTOOLS_LOCAL_USER_KEY)) || 0;
      if (cachedDevtoolsUserId > 0) {
        this.globalData.userId = cachedDevtoolsUserId;
        this.syncLocalCacheOwner(cachedDevtoolsUserId);
        return cachedDevtoolsUserId;
      }

      const generatedDevtoolsUserId = Date.now();
      wx.setStorageSync(DEVTOOLS_LOCAL_USER_KEY, generatedDevtoolsUserId);
      this.globalData.userId = generatedDevtoolsUserId;
      this.syncLocalCacheOwner(generatedDevtoolsUserId);
      return generatedDevtoolsUserId;
    }

    const cachedUserId = Number(wx.getStorageSync('user_id')) || 0;
    if (cachedUserId > 0) {
      wx.setStorageSync('user_id', cachedUserId);
      this.globalData.userId = cachedUserId;
      this.syncLocalCacheOwner(cachedUserId);
      return cachedUserId;
    }

    return null;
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
              this.syncLocalCacheOwner(this.globalData.userId);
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
