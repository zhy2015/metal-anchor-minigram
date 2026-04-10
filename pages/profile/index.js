import { getHistory } from '../../utils/history';
const app = getApp();

Page({
  data: {
    userInfo: null,
    userProfile: {
      wallet: { coin_balance: 0, cash_balance: '0.00' },
      promoter: { is_promoter: false, level: 0 }
    }, // 提供默认结构，防止 WXML 渲染时报错导致白屏
    historyData: [],
    showDetailModal: false,
    currentDetail: null,
    
    // 编辑档案相关状态
    showEditModal: false,
    userName: '',
    userGender: 'female',
    birthDateStr: '',
    dateRange: [[], [], [], []],
    dateIndex: [0, 0, 0, 0]
  },

  onShow() {
    this.loadData();
    this.initDateRange();
  },

  loadData() {
    const userInfo = wx.getStorageSync('user_basic_info');
    const hasProfile = !!(userInfo && userInfo.name && (userInfo.birthDate || userInfo.birthDateStr));
    
    // 1. 获取本地旧版历史记录作为后备
    const localHistory = wx.getStorageSync('history_records') || [];

    this.setData({ 
      userInfo,
      userProfile: hasProfile ? this.data.userProfile : {
        wallet: { coin_balance: 0, cash_balance: 0, cash_balance_yuan: '0.00', frozen_cash_yuan: '0.00' },
        promoter: { is_promoter: false, level: 0 }
      }
    });

    // 2. 从后端获取云端历史记录 (结合 MySQL 库)
    wx.request({
      url: `${app.globalData.baseUrl}/api/history`,
      method: 'GET',
      header: app.buildHeaders(),
      success: (res) => {
        if (res.data && res.data.success) {
          // 格式化日期
          const cloudHistory = res.data.data.map(item => {
            const d = new Date(item.created_at);
            item.dateStr = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            return item;
          });
          
          // 合并云端和本地记录 (根据 ID 去重)
          const mergedHistory = [...cloudHistory];
          const cloudIds = new Set(cloudHistory.map(h => h.id));
          localHistory.forEach(lh => {
            if (!cloudIds.has(lh.id)) {
              mergedHistory.push(lh);
            }
          });
          
          // 按日期降序
          mergedHistory.sort((a, b) => new Date(b.created_at || b.id) - new Date(a.created_at || a.id));

          this.setData({
            historyData: mergedHistory
          });
          
          // 顺便把合并后的记录同步回本地缓存供其他页面跳转使用
          wx.setStorageSync('history_records', mergedHistory);
        } else {
          this.setData({ historyData: localHistory });
        }
      },
      fail: (err) => {
        console.error('Failed to fetch cloud history:', err);
        this.setData({ historyData: localHistory });
      }
    });

    // 只有完善过档案后，才展示并拉取后端用户资产，避免未建档先看到体验灵石
    if (!hasProfile) {
      return;
    }

    wx.request({
      url: `${app.globalData.baseUrl}/api/user/profile`,
      method: 'GET',
      header: app.buildHeaders(),
      success: (res) => {
        if (res.data && res.data.success) {
          const profile = res.data.data;
          if (profile.wallet) {
            profile.wallet.cash_balance_yuan = (profile.wallet.cash_balance / 100).toFixed(2);
            profile.wallet.frozen_cash_yuan = (profile.wallet.frozen_cash / 100).toFixed(2);
          }
          this.setData({
            userProfile: profile
          });
        }
      },
      fail: (err) => {
        console.error('Failed to fetch user profile:', err);
      }
    });
  },

  goToPromoterCenter() {
    if (!this.data.userProfile) return;
    if (this.data.userProfile.promoter.is_promoter) {
      wx.navigateTo({ url: '/pages/promoter/index' });
    } else {
      wx.showModal({
        title: '申请成为推广合伙人',
        content: '开启纯CPS分润模式，最高可享70%高客单价提成！是否立即申请？',
        confirmText: '立即申请',
        success: (res) => {
          if (res.confirm) {
            wx.showToast({ title: '提交申请成功，等待审核', icon: 'none' });
          }
        }
      });
    }
  },

  viewDetail(e) {
    const id = e.currentTarget.dataset.id;
    const record = this.data.historyData.find(r => r.id === id);
    if (!record) return;

    const moduleMap = {
      '八字命理': '/pages/bazi/index',
      '生命说明书': '/pages/bazi/index',
      '灵觉手相': '/pages/hand/index',
      '玄机面相': '/pages/face/index',
      '潜意识投射': '/pages/tarot/index',
      '梦境解码器': '/pages/dream/index',
      '决策推演': '/pages/decision/index',
      '亲密关系': '/pages/relationship/index'
    };

    const path = moduleMap[record.module];
    if (path) {
      wx.navigateTo({
        url: `${path}?historyId=${id}`
      });
    } else {
      // 兜底：如果找不到对应页面，则显示弹窗
      this.setData({
        currentDetail: record,
        showDetailModal: true
      });
    }
  },

  closeDetailModal() {
    this.setData({
      showDetailModal: false,
      currentDetail: null
    });
  },

  deleteHistory(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;

    wx.showModal({
      title: '确认删除',
      content: '确定要删除这条心智档案吗？',
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '删除中...' });
          // Check if it is a cloud record (usually string like CO_xxx)
          if (typeof id === 'string' && id.startsWith('CO_')) {
            wx.request({
              url: `${app.globalData.baseUrl}/api/history/${id}`,
              method: 'DELETE',
              success: (apiRes) => {
                if (apiRes.statusCode === 200 && apiRes.data.success) {
                  this.removeHistoryFromList(id);
                } else {
                  // Fallback for local testing or CORS issues
                  this.removeHistoryFromList(id);
                }
              },
              fail: () => {
                // Fallback for network issues, still remove locally
                this.removeHistoryFromList(id);
              },
              complete: () => wx.hideLoading()
            });
          } else {
            // Just a local record
            this.removeHistoryFromList(id);
            wx.hideLoading();
          }
        }
      }
    });
  },

  removeHistoryFromList(id) {
    // 1. Remove from data
    const newData = this.data.historyData.filter(item => item.id !== id);
    this.setData({ historyData: newData });
    
    // 2. Remove from local storage
    const localHistory = wx.getStorageSync('history_records') || [];
    const newLocalHistory = localHistory.filter(item => item.id !== id);
    wx.setStorageSync('history_records', newLocalHistory);
    
    wx.showToast({ title: '已删除', icon: 'success' });
  },

  editProfile() {
    const userInfo = this.data.userInfo || {};
    this.setData({
      showEditModal: true,
      userName: userInfo.name || '',
      userGender: userInfo.gender || 'female',
      birthDateStr: userInfo.birthDate || userInfo.birthDateStr || ''
    });
  },

  closeEditModal() {
    this.setData({ showEditModal: false });
  },

  onNameInput(e) {
    this.setData({ userName: e.detail.value });
  },

  onGenderSelect(e) {
    this.setData({ userGender: e.currentTarget.dataset.gender });
  },

  initDateRange() {
    const years = [];
    const months = [];
    const days = [];
    const hours = [];

    const currentYear = new Date().getFullYear();
    for (let i = currentYear; i >= 1900; i--) years.push(i + '年');
    for (let i = 1; i <= 12; i++) months.push(i + '月');
    for (let i = 1; i <= 31; i++) days.push(i + '日');
    for (let i = 0; i < 24; i++) hours.push(i + ':00');

    this.setData({
      dateRange: [years, months, days, hours],
      dateIndex: [30, 0, 0, 12] // 默认选中 1990左右
    });
  },

  onBirthDateChange(e) {
    const val = e.detail.value;
    this.setData({ dateIndex: val });
    this.updateBirthDateStr();
  },

  onBirthDateColumnChange(e) {
    // 处理大小月等逻辑
  },

  updateBirthDateStr() {
    const [y, m, d, h] = this.data.dateIndex;
    const year = parseInt(this.data.dateRange[0][y]);
    const month = parseInt(this.data.dateRange[1][m]);
    const day = parseInt(this.data.dateRange[2][d]);
    const hour = parseInt(this.data.dateRange[3][h]);

    const dateStr = `${year}年${month}月${day}日 ${hour}:00`;

    this.setData({
      birthDateStr: dateStr
    });
  },

  async confirmEditInfo() {
    if (!this.data.userName) {
      return wx.showToast({ title: '请输入姓名/称呼', icon: 'none' });
    }
    if (!this.data.birthDateStr) {
      return wx.showToast({ title: '请选择出生时间', icon: 'none' });
    }

    const userInfo = {
      name: this.data.userName,
      gender: this.data.userGender,
      birthDate: this.data.birthDateStr,
      birthDateStr: this.data.birthDateStr
    };

    // 存储到本地
    wx.setStorageSync('user_basic_info', userInfo);
    wx.setStorageSync('user_birth_info', this.data.birthDateStr);

    wx.request({
      url: `${app.globalData.baseUrl}/api/user/upsert_profile`,
      method: 'POST',
      header: app.buildHeaders(),
      data: { nickname: this.data.userName },
      complete: () => {
        this.setData({
          userInfo: userInfo,
          showEditModal: false
        });

        wx.showToast({
          title: '档案已保存',
          icon: 'success'
        });
      }
    });
  }
});