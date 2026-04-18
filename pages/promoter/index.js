const app = getApp();

Page({
  data: {
    dashboardData: null,
    currentTab: 'referrals'
  },

  onShow() {
    this.fetchDashboardData();
  },

  fetchDashboardData() {
    wx.showLoading({ title: '加载中...' });
    wx.request({
      url: `${app.globalData.baseUrl}/api/user/promoter_dashboard`,
      method: 'GET',
      header: app.buildHeaders(),
      success: (res) => {
        if (res.data && res.data.success) {
          const data = res.data.data;
          
          // 分转元处理
          if (data.wallet) {
            data.wallet.cash_balance_yuan = Math.trunc((data.wallet.cash_balance || 0) / 100);
            data.wallet.frozen_cash_yuan = Math.trunc((data.wallet.frozen_cash || 0) / 100);
            data.wallet.total_earned_yuan = Math.trunc((data.wallet.total_earned || 0) / 100);
          }
          
          // 格式化时间与分转元
          if (data.referrals) {
            data.referrals = data.referrals.map(item => ({
              ...item,
              created_at_fmt: this.formatTime(item.created_at)
            }));
          }
          
          if (data.commissions) {
            data.commissions = data.commissions.map(item => ({
              ...item,
              amount_yuan: Math.trunc((item.amount || 0) / 100),
              created_at_fmt: this.formatTime(item.created_at)
            }));
          }

          this.setData({ dashboardData: data });
        } else {
          wx.showToast({ title: '加载失败', icon: 'none' });
        }
      },
      fail: () => {
        wx.showToast({ title: '网络异常', icon: 'none' });
      },
      complete: () => {
        wx.hideLoading();
      }
    });
  },

  formatTime(isoString) {
    if (!isoString) return '';
    const date = new Date(isoString);
    return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    this.setData({ currentTab: tab });
  },

  onWithdraw() {
    if (!this.data.dashboardData || !this.data.dashboardData.wallet) return;
    const balance = this.data.dashboardData.wallet.cash_balance;
    if (balance < 5000) {
      wx.showToast({ title: '提现门槛为50元', icon: 'none' });
      return;
    }
    wx.showToast({ title: '提现接口建设中...', icon: 'none' });
  },

  onShareAppMessage() {
    // 获取当前用户ID作为邀请人ID
    const inviterId = app.getUserId();
    return {
      title: '来测算你的专属心智档案',
      path: `/pages/index/index?inviter_id=${inviterId}`,
      imageUrl: '/assets/share-poster.jpg' // 可选，替换为真实的海报图
    };
  }
});
