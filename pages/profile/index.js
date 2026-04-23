const app = getApp();
const { handleRechargeReturn, navigateToRecharge } = require('../../utils/pay');
import {
  fetchCloudHistory,
  formatHistoryDate,
  getHistory,
  mergeLocalAndCloudHistory,
  removeHistoryRecord,
  resolveHistoryTimestamp,
  setCurrentHistoryRecord,
  setHistory
} from '../../utils/history';

const DELETE_ACTION_WIDTH_RPX = 164;
const SWIPE_OPEN_THRESHOLD_RPX = 82;
const ELEMENT_SEQUENCE = ['water', 'wood', 'fire', 'earth', 'metal'];
const ELEMENT_SINGLE_IMPRESSIONS = {
  wood: '木气舒展',
  fire: '火意渐明',
  earth: '土厚气定',
  metal: '金意清峻',
  water: '水势潜行'
};
const ELEMENT_PAIR_IMPRESSIONS = {
  'water-wood': '水旺木浮',
  'wood-fire': '木盛火明',
  'fire-earth': '火暖土厚',
  'earth-metal': '土厚金藏',
  'metal-water': '金清水静',
  'water-fire': '水火既济',
  'water-earth': '土润水宁',
  'wood-earth': '木舒土稳',
  'wood-metal': '木隐金鸣',
  'fire-metal': '火炼金成'
};

function normalizeBirthKey(value = '') {
  const match = String(value || '').match(/(\d{4})年(\d{1,2})月(\d{1,2})日(?:\s*(\d{1,2}))?/);
  if (!match) return '';

  const [, year, month, day, hour = '0'] = match;
  return `${year}年${Number(month)}月${Number(day)}日${Number(hour)}`;
}

function getElementImpression(fiveElements = {}) {
  const ordered = ELEMENT_SEQUENCE
    .map((element) => [element, Number(fiveElements[element] || 0)])
    .sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return ELEMENT_SEQUENCE.indexOf(a[0]) - ELEMENT_SEQUENCE.indexOf(b[0]);
    });

  if (!ordered.length || ordered[0][1] <= 0) {
    return '气机待启';
  }

  const dominant = [ordered[0][0]];
  for (let index = 1; index < ordered.length; index += 1) {
    if (ordered[index][1] === ordered[0][1]) {
      dominant.push(ordered[index][0]);
    }
    if (dominant.length === 2) {
      break;
    }
  }

  if (dominant.length === 1) {
    const second = ordered.find(([element, count]) => element !== dominant[0] && count > 0);
    if (second) {
      const pairKey = [dominant[0], second[0]]
        .sort((left, right) => ELEMENT_SEQUENCE.indexOf(left) - ELEMENT_SEQUENCE.indexOf(right))
        .join('-');
      if (ELEMENT_PAIR_IMPRESSIONS[pairKey]) {
        return ELEMENT_PAIR_IMPRESSIONS[pairKey];
      }
    }
    return ELEMENT_SINGLE_IMPRESSIONS[dominant[0]] || '气机待启';
  }

  const pairKey = dominant
    .slice(0, 2)
    .sort((left, right) => ELEMENT_SEQUENCE.indexOf(left) - ELEMENT_SEQUENCE.indexOf(right))
    .join('-');

  return ELEMENT_PAIR_IMPRESSIONS[pairKey] || '气机待启';
}

function resolveProfilePhraseFromHistory(birthInfo = '') {
  const targetKey = normalizeBirthKey(birthInfo);
  if (!targetKey) return '';

  const history = getHistory();
  const record = history.find((item) => (
    item.module === '八字命理' &&
    normalizeBirthKey(item?.input?.birthDate) === targetKey &&
    item?.result?.chart_info
  ));

  if (!record) return '';

  const chartInfo = record.result.chart_info || {};
  return record.result.imprint_phrase || getElementImpression(chartInfo.five_elements);
}

function getSeasonElement(month) {
  const monthNumber = Number(month);
  if (monthNumber >= 2 && monthNumber <= 4) return 'wood';
  if (monthNumber >= 5 && monthNumber <= 6) return 'fire';
  if (monthNumber >= 7 && monthNumber <= 8) return 'earth';
  if (monthNumber >= 9 && monthNumber <= 10) return 'metal';
  return 'water';
}

function getHourElement(hour) {
  const value = Number(hour);
  if (value === 23 || value < 3) return 'water';
  if (value < 7) return 'wood';
  if (value < 11) return 'fire';
  if (value < 15) return 'earth';
  if (value < 19) return 'metal';
  return 'water';
}

function buildProfileFallbackPhrase(month, hour) {
  const seasonElement = getSeasonElement(month);
  const hourElement = getHourElement(hour);

  if (seasonElement === hourElement) {
    return ELEMENT_SINGLE_IMPRESSIONS[seasonElement] || '气机待启';
  }

  const pairKey = [seasonElement, hourElement]
    .sort((left, right) => ELEMENT_SEQUENCE.indexOf(left) - ELEMENT_SEQUENCE.indexOf(right))
    .join('-');

  return ELEMENT_PAIR_IMPRESSIONS[pairKey] || ELEMENT_SINGLE_IMPRESSIONS[seasonElement] || '气机待启';
}

function extractBirthMeta(value = '') {
  const text = String(value || '').trim();
  const match = text.match(/(\d{4})年(\d{1,2})月(\d{1,2})日(?:\s*(\d{1,2}:\d{2}))?/);

  if (!match) {
    return {
      profileBirthDate: '',
      profileBirthTime: '',
      profileDestinyPhrase: ''
    };
  }

  const [, year, month, day, time = ''] = match;
  const hour = time ? time.split(':')[0] : '0';
  const profileDestinyPhrase = resolveProfilePhraseFromHistory(text) || buildProfileFallbackPhrase(month, hour);

  return {
    profileBirthDate: `${year}.${String(Number(month)).padStart(2, '0')}.${String(Number(day)).padStart(2, '0')}`,
    profileBirthTime: time,
    profileDestinyPhrase
  };
}

function buildDailyDrawState(draw = {}) {
  return {
    hasDrawn: !!draw.has_drawn,
    reward: Number(draw.reward || 0),
    quote: draw.quote || '',
    drawDate: draw.draw_date || '',
    totalBalance: Number(draw.total_balance || 0),
  };
}

function buildTunnelUnavailableMessage() {
  const baseUrl = app?.globalData?.baseUrl || '';
  if (baseUrl && baseUrl.includes('trycloudflare.com')) {
    return '真机当前依赖本地临时隧道访问后端，现有隧道域名已失效。请重新开启隧道并把新的 request 合法域名加入微信后台后再重试。';
  }
  return '当前与后端的连接暂时不可用，请检查本地后端和真机调试域名配置后再重试。';
}

Page({
  data: {
    userInfo: null,
    hasProfile: false,
    userProfile: {
      wallet: {
        coin_balance: 0,
        cash_balance: 0,
        frozen_cash: 0,
        cash_balance_yuan: '0.00',
        frozen_cash_yuan: '0.00'
      },
      auth: null,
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
    profileDestinyPhrase: '',
    profileRemoteUnavailable: false,
    profileRemoteMessage: '',
    dailyDraw: buildDailyDrawState(),
    dailyDrawLoading: false,
    dailyDrawAnimating: false,
    dateRange: [[], [], [], []],
    dateIndex: [0, 0, 0, 0],
    deleteActionWidth: 132
  },

  async onShow() {
    await Promise.resolve(
      app.loginPromise || (typeof app.ensureLoggedIn === 'function' ? app.ensureLoggedIn() : null)
    ).catch((error) => {
      console.warn('Profile page login bootstrap failed:', error);
    });
    handleRechargeReturn({ successText: '灵石已到账' });
    this.loadData();
    this.initDateRange();
  },

  onUnload() {
    this.clearDailyDrawTimer();
  },

  ensureSwipeMetrics() {
    if (this.deleteActionWidthPx) return;

    const systemInfo = wx.getSystemInfoSync();
    const toPx = (rpx) => (systemInfo.windowWidth * rpx) / 750;

    this.deleteActionWidthPx = toPx(DELETE_ACTION_WIDTH_RPX);
    this.swipeOpenThresholdPx = toPx(SWIPE_OPEN_THRESHOLD_RPX);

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

  decorateHistoryRecords(records = [], source = 'local') {
    return (records || []).map((item) => ({
      ...item,
      source: item.source || source,
      dateStr: formatHistoryDate(item)
    }));
  },

  async loadHistoryRecords() {
    const localHistory = this.decorateHistoryRecords(getHistory(), 'local');
    this.setData({
      historyData: this.normalizeHistory(localHistory)
    });

    try {
      const cloudHistory = this.decorateHistoryRecords(await fetchCloudHistory({ limit: 100 }), 'cloud');
      const mergedHistory = this.decorateHistoryRecords(
        mergeLocalAndCloudHistory(localHistory, cloudHistory)
      );

      this.setData({
        historyData: this.normalizeHistory(mergedHistory)
      });
      setHistory(mergedHistory.map(({ swipeX, swipeOpen, swipeTransition, ...item }) => item));
    } catch (err) {
      console.warn('Failed to fetch cloud history:', err);
    }
  },

  loadData() {
    const userInfo = wx.getStorageSync('user_basic_info');
    const birthInfo = userInfo && (userInfo.birthDateStr || userInfo.birthDate);
    const birthMeta = extractBirthMeta(birthInfo);
    const hasProfile = !!(userInfo && userInfo.name && birthInfo);

    this.setData({
      userInfo,
      hasProfile,
      userProfile: hasProfile ? this.data.userProfile : {
        wallet: {
          coin_balance: 0,
          cash_balance: 0,
          frozen_cash: 0,
          cash_balance_yuan: '0.00',
          frozen_cash_yuan: '0.00'
        },
        auth: null,
        promoter: { is_promoter: false, level: 0, total_invited: 0 }
      },
      ...birthMeta
    });
    this.refreshProfileImpression(userInfo);

    wx.request({
      url: `${app.globalData.baseUrl}/api/user/profile`,
      method: 'GET',
      header: app.buildHeaders(),
      success: (res) => {
        if (res.data && res.data.success) {
          const profile = res.data.data;
          if (profile.wallet) {
            profile.wallet.cash_balance_yuan = ((profile.wallet.cash_balance || 0) / 100).toFixed(2);
            profile.wallet.frozen_cash_yuan = ((profile.wallet.frozen_cash || 0) / 100).toFixed(2);
          }
          this.setData({
            userProfile: profile,
            dailyDraw: buildDailyDrawState(profile.daily_draw || {}),
            profileRemoteUnavailable: false,
            profileRemoteMessage: ''
          });
          return;
        }

        this.setData({
          profileRemoteUnavailable: true,
          profileRemoteMessage: res?.data?.detail || res?.data?.message || buildTunnelUnavailableMessage()
        });
      },
      fail: (err) => {
        console.error('Failed to fetch user profile:', err);
        this.setData({
          profileRemoteUnavailable: true,
          profileRemoteMessage: buildTunnelUnavailableMessage()
        });
      }
    });
  },

  refreshProfileImpression(userInfo = this.data.userInfo) {
    const birthInfo = userInfo && (userInfo.birthDateStr || userInfo.birthDate);
    if (!birthInfo) return;

    const fallbackPhrase = extractBirthMeta(birthInfo).profileDestinyPhrase;
    if (!fallbackPhrase) return;

    this.setData({ profileDestinyPhrase: fallbackPhrase });

    wx.request({
      url: `${app.globalData.baseUrl}/api/daily-anchor/imprint`,
      method: 'POST',
      header: app.buildHeaders(),
      data: { birth_info: birthInfo },
      success: (res) => {
        if (res.statusCode === 200 && res.data?.success && res.data.result) {
          this.setData({
            profileDestinyPhrase: res.data.result.imprint_phrase || fallbackPhrase
          });
        }
      }
    });
  },

  goToRecharge() {
    if (this.data.userProfile?.auth?.can_wechat_pay === false) {
      wx.showModal({
        title: '当前账号不可充值',
        content: '当前账号缺少微信 openid，开发者工具里的本地调试账号会显示自己的测试余额，但不能发起真实微信支付。请切回真机微信登录后的账号再充值。',
        showCancel: false
      });
      return;
    }

    navigateToRecharge({
      entry: 'profile_wallet'
    }).catch((error) => {
      console.error('Failed to navigate to recharge page:', error);
      wx.showToast({ title: '打开聚灵阵失败', icon: 'none' });
    });
  },

  clearDailyDrawTimer() {
    if (this.dailyDrawTimer) {
      clearTimeout(this.dailyDrawTimer);
      this.dailyDrawTimer = null;
    }
  },

  waitDailyDrawAnimation(delay = 1100) {
    this.clearDailyDrawTimer();
    return new Promise((resolve) => {
      this.dailyDrawTimer = setTimeout(() => {
        this.dailyDrawTimer = null;
        resolve();
      }, delay);
    });
  },

  applyDailyDrawResult(drawPayload = {}) {
    const nextDailyDraw = buildDailyDrawState(drawPayload);
    const currentProfile = this.data.userProfile || {};
    const currentWallet = currentProfile.wallet || {};
    const nextBalance = Number(drawPayload.total_balance);

    this.setData({
      dailyDraw: nextDailyDraw,
      userProfile: {
        ...currentProfile,
        wallet: Number.isFinite(nextBalance)
          ? {
            ...currentWallet,
            coin_balance: nextBalance
          }
          : currentWallet
      }
    });
  },

  async onDraw() {
    if (this.data.dailyDrawLoading || this.data.dailyDrawAnimating) {
      return;
    }

    if (this.data.profileRemoteUnavailable) {
      wx.showToast({
        title: '后端连接不可用，请先恢复真机调试域名',
        icon: 'none'
      });
      return;
    }

    this.setData({
      dailyDrawLoading: true,
      dailyDrawAnimating: true
    });

    try {
      const res = await new Promise((resolve, reject) => {
        wx.request({
          url: `${app.globalData.baseUrl}/api/user/daily-draw`,
          method: 'POST',
          header: app.buildHeaders(),
          success: resolve,
          fail: reject
        });
      });

      if (res.statusCode === 200 && res.data?.success) {
        const drawPayload = res.data.data || {};
        await this.waitDailyDrawAnimation(drawPayload.already_drawn ? 240 : 1200);
        this.applyDailyDrawResult(drawPayload);
        wx.showToast({
          title: drawPayload.already_drawn
            ? '今日已领取'
            : `今日获赠 ${Number(drawPayload.reward || 0)} 灵石`,
          icon: 'none'
        });
        return;
      }

      wx.showToast({
        title: res.data?.detail || res.data?.message || '灵启失败，请稍后再试',
        icon: 'none'
      });
    } catch (error) {
      console.error('Daily draw failed:', error);
      wx.showToast({
        title: '网络稍慢，请稍后再试',
        icon: 'none'
      });
    } finally {
      this.clearDailyDrawTimer();
      this.setData({
        dailyDrawLoading: false,
        dailyDrawAnimating: false
      });
    }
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
      setCurrentHistoryRecord(record);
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
    const normalizedId = String(id);
    const record = this.data.historyData.find((item) => String(item.id) === normalizedId);

    wx.showModal({
      title: '确认删除',
      content: '确定要删除这条心智档案吗？',
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '删除中...' });

          if (record && record.source === 'cloud') {
            wx.request({
              url: `${app.globalData.baseUrl}/api/history/${encodeURIComponent(normalizedId)}`,
              method: 'DELETE',
              header: app.buildHeaders(),
              success: (apiRes) => {
                if (apiRes.statusCode === 200 && apiRes.data && apiRes.data.success) {
                  this.removeHistoryFromList(normalizedId);
                  return;
                }
                if (apiRes.statusCode === 404) {
                  this.removeHistoryFromList(normalizedId);
                  return;
                }
                wx.showToast({ title: '删除失败，请稍后重试', icon: 'none' });
              },
              fail: () => {
                wx.showToast({ title: '删除失败，请稍后重试', icon: 'none' });
              },
              complete: () => {
                wx.hideLoading();
                this.updateHistorySwipes(normalizedId, 0);
              }
            });
            return;
          }

          this.removeHistoryFromList(normalizedId);
          wx.hideLoading();
          return;
        }

        this.updateHistorySwipes(normalizedId, 0);
      }
    });
  },

  removeHistoryFromList(id) {
    const normalizedId = String(id);
    const newData = this.data.historyData.filter((item) => String(item.id) !== normalizedId);
    this.setData({ historyData: newData });

    removeHistoryRecord(normalizedId);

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

    wx.showLoading({ title: '保存中...' });
    wx.request({
      url: `${app.globalData.baseUrl}/api/user/upsert_profile`,
      method: 'POST',
      header: app.buildHeaders(),
      data: { nickname: this.data.userName },
      complete: () => {
        wx.hideLoading();
        this.setData({
          userInfo,
          hasProfile: true,
          showEditModal: false,
          ...extractBirthMeta(this.data.birthDateStr)
        });
        this.refreshProfileImpression(userInfo);
        this.loadData();

        wx.showToast({
          title: '档案已保存',
          icon: 'success'
        });
      }
    });
  }
});
