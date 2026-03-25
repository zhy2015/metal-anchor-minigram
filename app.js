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
    baseUrl: 'https://metal-anchor.site' // 生产环境 API
  }
})
