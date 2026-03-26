// app.js
App({
  onLaunch() {
    // 登录
    wx.login({
      success: res => {
        // 发送 res.code 到后台换取 openId, sessionKey, unionId
        console.log('wx.login code:', res.code)
      }
    })
  },
  globalData: {
    userInfo: null,
    baseUrl: 'http://127.0.0.1:30001' // 本地开发环境 API (请确保后端已启动)
    // baseUrl: 'https://metal-anchor.site' // 生产环境 API
  }
})
