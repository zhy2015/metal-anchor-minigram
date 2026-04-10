// app.js
App({
  onLaunch() {
    this.ensureLocalUserId();

    wx.login({
      success: res => {
        console.log('wx.login code:', res.code)
      }
    })
  },

  ensureLocalUserId() {
    let userId = wx.getStorageSync('user_id');
    if (!userId) {
      userId = Date.now();
      wx.setStorageSync('user_id', userId);
    }
    this.globalData.userId = userId;
    return userId;
  },

  getUserId() {
    return this.globalData.userId || this.ensureLocalUserId();
  },

  buildHeaders(extra = {}) {
    return {
      'X-User-Id': String(this.getUserId()),
      ...extra
    };
  },

  globalData: {
    userInfo: null,
    userId: null,
    baseUrl: 'http://127.0.0.1:30001' // 本地开发环境 API (请确保后端已启动)
    // baseUrl: 'https://metal-anchor.site' // 生产环境 API
  }
})
