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
    baseUrl: 'http://localhost:30001' // 开发环境，生产环境需替换为 HTTPS
  }
})
