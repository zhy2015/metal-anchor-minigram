const app = getApp();

const DELETE_ACTION_WIDTH_RPX = 164;
const SWIPE_OPEN_THRESHOLD_RPX = 82;
const DELETE_TRIGGER_THRESHOLD_RPX = 128;
const HEAVENLY_STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const EARTHLY_BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];

function extractBirthMeta(value = '') {
  const text = String(value || '').trim();
  const match = text.match(/(\d{4})年(\d{1,2})月(\d{1,2})日(?:\s*(\d{1,2}:\d{2}))?/);

  if (!match) {
    return {
      profileBirthDate: '',
      profileBirthTime: '',
      profileMysticPattern: ''
    };
  }

  const [, year, month, day, time = ''] = match;
  const digits = `${year}${month}${day}${time}`.replace(/\D/g, '');
  const seed = digits.split('').reduce((sum, char, index) => sum + Number(char) * (index + 3), 0) || 17;
  const profileMysticPattern = Array.from({ length: 8 }, (_, index) => (
    `${HEAVENLY_STEMS[(seed + index * 3) % HEAVENLY_STEMS.length]}${EARTHLY_BRANCHES[(seed + index * 5) % EARTHLY_BRANCHES.length]}`
  )).join('  ');

  return {
    profileBirthDate: `${year}.${String(Number(month)).padStart(2, '0')}.${String(Number(day)).padStart(2, '0')}`,
    profileBirthTime: time,
    profileMysticPattern
  };
}

Page({
  data: {
    userInfo: null,
    userProfile: {
      wallet: { coin_balance: 0, cash_balance: 0, frozen_cash: 0 },
      promoter: { is_promoter: false, level: 0 }
    },
    historyData: [],
    showDetailModal: false,
    currentDetail: null,
    showEditModal: false,
    userName: '',
    userGender: 'female',
    birthDateStr: '',
    profileBirthDate: '',
    profileBirthTime: '',
    profileMysticPattern: '',
    dateRange: [[], [], [], []],
    dateIndex: [0, 0, 0, 0],
    deleteActionWidth: 132
  },

  onShow() {
    this.loadData();
    this.initDateRange();
  },

  ensureSwipeMetrics() {
    if (this.deleteActionWidthPx) return;

    const systemInfo = wx.getSystemInfoSync();
    const toPx = (rpx) => (systemInfo.windowWidth * rpx) / 750;

    this.deleteActionWidthPx = toPx(DELETE_ACTION_WIDTH_RPX);
    this.swipeOpenThresholdPx = toPx(SWIPE_OPEN_THRESHOLD_RPX);
    this.deleteTriggerThresholdPx = toPx(DELETE_TRIGGER_THRESHOLD_RPX);

    this.setData({
      deleteActionWidth: this.deleteActionWidthPx
    });
  },

  normalizeHistory(records) {
    return (records || []).map((item) => ({
      ...item,
      swipeX: 0,
      swipeOpen: false,
      swipeTransition: true
    }));
  },

  loadData() {
    const userInfo = wx.getStorageSync('user_basic_info');
    const birthMeta = extractBirthMeta(userInfo && (userInfo.birthDateStr || userInfo.birthDate));

    this.setData({
      userInfo,
      ...birthMeta
    });

    wx.request({
      url: `${app.globalData.baseUrl}/api/user/profile`,
      method: 'GET',
      header: app.buildHeaders(),
      success: (res) => {
        if (res.data && res.data.success) {
          const profile = res.data.data;
          if (profile.wallet) {
            profile.wallet.cash_balance_yuan = Math.trunc((profile.wallet.cash_balance || 0) / 100);
            profile.wallet.frozen_cash_yuan = Math.trunc((profile.wallet.frozen_cash || 0) / 100);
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
      return;
    }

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
  },

  updateHistorySwipes(targetId, nextX) {
    this.ensureSwipeMetrics();
    const normalizedTargetId = String(targetId);
    const limitedX = Math.max(-this.deleteActionWidthPx, Math.min(0, Number(nextX) || 0));
    const historyData = this.data.historyData.map((item) => ({
      ...item,
      swipeX: String(item.id) === normalizedTargetId ? limitedX : 0,
      swipeOpen: String(item.id) === normalizedTargetId ? limitedX <= -this.swipeOpenThresholdPx : false,
      swipeTransition: true
    }));

    this.setData({ historyData });
  },

  onRecordTouchStart(e) {
    this.ensureSwipeMetrics();
    const id = String(e.currentTarget.dataset.id || '');
    const touch = e.touches && e.touches[0];
    if (!id || !touch) return;

    const currentItem = this.data.historyData.find((item) => String(item.id) === id);
    if (!currentItem) return;

    this.activeSwipe = {
      id,
      startX: touch.pageX,
      startY: touch.pageY,
      initialX: currentItem.swipeX || 0,
      mode: 'pending'
    };

    if (currentItem.swipeOpen) {
      this.updateHistorySwipes(id, currentItem.swipeX || 0);
      return;
    }

    const historyData = this.data.historyData.map((item) => ({
      ...item,
      swipeX: String(item.id) === id ? (item.swipeX || 0) : 0,
      swipeOpen: String(item.id) === id ? !!item.swipeOpen : false,
      swipeTransition: false
    }));
    this.setData({ historyData });
  },

  onRecordTouchMove(e) {
    if (!this.activeSwipe) return;
    const touch = e.touches && e.touches[0];
    if (!touch) return;

    const deltaX = touch.pageX - this.activeSwipe.startX;
    const deltaY = touch.pageY - this.activeSwipe.startY;

    if (this.activeSwipe.mode === 'pending') {
      if (Math.abs(deltaX) < 8 && Math.abs(deltaY) < 8) {
        return;
      }

      if (Math.abs(deltaX) > Math.abs(deltaY)) {
        this.activeSwipe.mode = 'horizontal';
      } else {
        this.activeSwipe.mode = 'vertical';
        return;
      }
    }

    if (this.activeSwipe.mode !== 'horizontal') {
      return;
    }

    const nextX = Math.max(
      -this.deleteActionWidthPx,
      Math.min(0, this.activeSwipe.initialX + deltaX)
    );
    const id = this.activeSwipe.id;

    const historyData = this.data.historyData.map((item) => ({
      ...item,
      swipeX: String(item.id) === id ? nextX : 0,
      swipeOpen: false,
      swipeTransition: false
    }));
    this.setData({ historyData });
  },

  onRecordTouchEnd() {
    if (!this.activeSwipe) return;

    const { id, mode } = this.activeSwipe;
    this.activeSwipe = null;

    if (mode !== 'horizontal') {
      this.setData({
        historyData: this.data.historyData.map((item) => ({
          ...item,
          swipeTransition: true
        }))
      });
      return;
    }

    const currentItem = this.data.historyData.find((item) => String(item.id) === id);
    if (!currentItem) return;

    if (currentItem.swipeX <= -this.deleteTriggerThresholdPx) {
      this.updateHistorySwipes(id, 0);
      this.requestDeleteHistory(id);
      return;
    }

    const shouldOpen = currentItem.swipeX <= -this.swipeOpenThresholdPx;
    this.updateHistorySwipes(id, shouldOpen ? -this.deleteActionWidthPx : 0);
  },

  viewDetail(e) {
    const id = String(e.currentTarget.dataset.id || '');
    const record = this.data.historyData.find((item) => String(item.id) === id);
    if (!record) return;
    if (record.swipeOpen) {
      this.updateHistorySwipes(id, 0);
      return;
    }

    const moduleMap = {
      '八字命理': '/pages/bazi/index',
      '生命说明书': '/pages/bazi/index',
      '每日一算': '/pages/daily-anchor/index',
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
      return;
    }

    this.setData({
      currentDetail: record,
      showDetailModal: true
    });
  },

  closeDetailModal() {
    this.setData({
      showDetailModal: false,
      currentDetail: null
    });
  },

  deleteHistory(e) {
    const id = String(e.currentTarget.dataset.id || '');
    if (!id) return;

    this.requestDeleteHistory(id);
  },

  requestDeleteHistory(id) {
    wx.showModal({
      title: '确认删除',
      content: '确定要删除这条心智档案吗？',
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '删除中...' });
          this.removeHistoryFromList(id);
          wx.hideLoading();
        } else {
          this.updateHistorySwipes(id, 0);
        }
      }
    });
  },

  removeHistoryFromList(id) {
    const normalizedId = String(id);
    const newData = this.data.historyData.filter((item) => String(item.id) !== normalizedId);
    this.setData({ historyData: newData });

    const localHistory = wx.getStorageSync('history_records') || [];
    const newLocalHistory = localHistory.filter((item) => String(item.id) !== normalizedId);
    wx.setStorageSync('history_records', newLocalHistory);

    wx.showToast({ title: '已删除', icon: 'success' });
  },

  editProfile() {
    const userInfo = this.data.userInfo || {};
    this.setData({
      showEditModal: true,
      userName: userInfo.name || '',
      userGender: userInfo.gender || 'female',
      birthDateStr: userInfo.birthDateStr || userInfo.birthDate || ''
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
      dateIndex: [30, 0, 0, 12]
    });
  },

  onBirthDateChange(e) {
    this.setData({ dateIndex: e.detail.value });
    this.updateBirthDateStr();
  },

  onBirthDateColumnChange() {},

  updateBirthDateStr() {
    const [y, m, d, h] = this.data.dateIndex;
    const year = parseInt(this.data.dateRange[0][y], 10);
    const month = parseInt(this.data.dateRange[1][m], 10);
    const day = parseInt(this.data.dateRange[2][d], 10);
    const hour = parseInt(this.data.dateRange[3][h], 10);

    this.setData({
      birthDateStr: `${year}年${month}月${day}日 ${hour}:00`
    });
  },

  confirmEditInfo() {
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

    wx.setStorageSync('user_basic_info', userInfo);
    wx.setStorageSync('user_birth_info', this.data.birthDateStr);

    this.setData({
      userInfo,
      showEditModal: false,
      ...extractBirthMeta(this.data.birthDateStr)
    });

    wx.showToast({
      title: '档案已保存',
      icon: 'success'
    });
  }
});
