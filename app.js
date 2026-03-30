// app.js
App({
  onLaunch() {
    // 登录
    wx.login({
      success: res => {
        // 发送 res.code 到后台换取 openId, sessionKey, unionId
        console.log('wx.login code:', res.code)
      }
    });

    // 获取设备信息，用于错误上报
    try {
      this.globalData.systemInfo = wx.getSystemInfoSync();
    } catch (e) {
      console.error('Failed to get system info', e);
    }
  },

  // 全局错误监听
  onError(error) {
    this.reportError({
      error_type: 'Uncaught_Error',
      message: '小程序全局未捕获异常',
      stack_trace: typeof error === 'string' ? error : JSON.stringify(error)
    });
  },

  // 全局 Promise 拒绝监听
  onUnhandledRejection(res) {
    this.reportError({
      error_type: 'Unhandled_Rejection',
      message: res.reason ? res.reason.message || 'Promise Rejected' : 'Unknown Rejection',
      stack_trace: JSON.stringify(res.reason)
    });
  },

  /**
   * 统一错误上报方法
   * @param {Object} params - 错误参数
   * @param {string} params.error_type - 错误分类 (如: Network, JS, API)
   * @param {string} params.message - 错误简述
   * @param {string} [params.stack_trace] - 详细堆栈
   * @param {string} [params.route] - 当前页面路径
   */
  reportError(params) {
    // 尝试获取当前页面路径
    let currentRoute = 'unknown';
    try {
      const pages = getCurrentPages();
      if (pages && pages.length > 0) {
        currentRoute = pages[pages.length - 1].route;
      }
    } catch (e) {
      // 忽略获取页面的错误
    }

    const payload = {
      client_type: 'miniprogram',
      error_type: params.error_type || 'Unknown',
      message: params.message || 'No message provided',
      stack_trace: params.stack_trace || '',
      route: params.route || currentRoute,
      system_info: this.globalData.systemInfo || {},
      user_id: 'anonymous' // 如果后续有登录态，这里替换为真实的 user_id / openid
    };

    wx.request({
      url: `${this.globalData.baseUrl}/api/report-error`,
      method: 'POST',
      data: payload,
      success: () => {
        console.log('[Error Reported]', payload.error_type);
      },
      fail: (err) => {
        console.error('[Error Report Failed]', err);
      }
    });
  },

  globalData: {
    userInfo: null,
    systemInfo: null,
    // baseUrl: 'http://127.0.0.1:30001' // 本地开发环境 API (请确保后端已启动)
    baseUrl: 'https://metal-anchor.site' // 生产环境 API
  }
})
