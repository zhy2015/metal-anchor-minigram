// pages/login/index.js
const app = getApp();

Page({
  data: {
    // 页面数据
  },

  onLoad(options) {
    // 检查是否已经登录过
    const isLoggedIn = wx.getStorageSync('is_logged_in');
    if (isLoggedIn) {
      wx.reLaunch({
        url: '/pages/index/index'
      });
    }
  },

  // 处理微信一键登录 (获取手机号)
  onGetPhoneNumber(e) {
    // 微信开发者工具中，如果用户没有配置真实的 AppID 或者使用测试号，可能会返回 'getPhoneNumber:fail no permission'
    // 为了方便开发测试，只要点击了按钮，我们就模拟登录成功
    
    wx.showLoading({ title: '正在登录...' });
    
    // 模拟后端请求延迟
    setTimeout(() => {
      wx.hideLoading();
      wx.setStorageSync('is_logged_in', true);
      wx.showToast({
        title: '登录成功',
        icon: 'success'
      });
      
      // 登录成功后跳转到首页
      setTimeout(() => {
        wx.reLaunch({
          url: '/pages/index/index'
        });
      }, 1000);
    }, 1000);
  },

  // 暂不登录
  skipLogin() {
    wx.setStorageSync('is_logged_in', false); // 游客模式
    wx.reLaunch({
      url: '/pages/index/index'
    });
  },

  // 查看用户协议
  viewTerms() {
    wx.showToast({
      title: '用户协议准备中',
      icon: 'none'
    });
  },

  // 查看隐私政策
  viewPrivacy() {
    wx.showToast({
      title: '隐私政策准备中',
      icon: 'none'
    });
  }
});