import { addHistory } from '../../utils/history';

const app = getApp();

Page({
  data: {
    dateTimeArray: [],
    dateTime: [],
    birthDisplayText: '',
    loading: false,
    showResult: false,
    fortuneClass: 'fortune-neutral',
    result: {
      lunar_label: '',
      day_pillars: '',
      fortune_level: '',
      energy_index: 0,
      core_theme: '',
      summary: '',
      suitable_actions: [],
      caution_actions: [],
      work_focus: '',
      relation_focus: '',
      money_focus: '',
      health_focus: '',
      best_window: '',
      lucky_anchor: ''
    }
  },

  onLoad(options) {
    this.initDateTimePicker();
    this.restoreBirthInfo();

    if (options && options.historyId) {
      const history = wx.getStorageSync('history_records') || [];
      const record = history.find(item => item.id === options.historyId);
      if (record) {
        this.setData({
          result: this.normalizeResult(record.result),
          fortuneClass: this.getFortuneClass(record.result && record.result.fortune_level),
          showResult: true
        });
      }
    }
  },

  initDateTimePicker() {
    const years = [];
    const months = [];
    const days = [];
    const hours = [];
    const minutes = [];
    const now = new Date();

    for (let i = 1900; i <= now.getFullYear(); i++) years.push(i + '年');
    for (let i = 1; i <= 12; i++) months.push(i + '月');
    for (let i = 1; i <= 31; i++) days.push(i + '日');
    for (let i = 0; i <= 23; i++) hours.push(i + '时');
    for (let i = 0; i <= 59; i++) minutes.push(i + '分');

    this.setData({
      dateTimeArray: [years, months, days, hours, minutes],
      dateTime: [90, 0, 0, 12, 0]
    });
    this.updateBirthDisplay([90, 0, 0, 12, 0], [years, months, days, hours, minutes]);
  },

  restoreBirthInfo() {
    const savedBirth = wx.getStorageSync('user_birth_info');
    if (savedBirth && Array.isArray(savedBirth) && savedBirth.length === 5) {
      this.setData({ dateTime: savedBirth });
      this.updateBirthDisplay(savedBirth);
      return;
    }

    const userInfo = wx.getStorageSync('user_basic_info') || {};
    if (!userInfo.birthDate) return;

    const match = userInfo.birthDate.match(/(\d+)年(\d+)月(\d+)日\s+(\d+):(\d+)/);
    if (!match) return;

    const [, year, month, day, hour, minute] = match.map(Number);
    this.setData({
      dateTime: [year - 1900, month - 1, day - 1, hour, minute]
    });
    this.updateBirthDisplay([year - 1900, month - 1, day - 1, hour, minute]);
  },

  changeDateTime(e) {
    this.setData({ dateTime: e.detail.value });
    wx.setStorageSync('user_birth_info', e.detail.value);
    this.updateBirthDisplay(e.detail.value);
  },

  changeDateTimeColumn(e) {
    const { column, value } = e.detail;
    const { dateTime } = this.data;
    dateTime[column] = value;
    this.setData({ dateTime });
    this.updateBirthDisplay(dateTime);
  },

  updateBirthDisplay(dateTime, dateTimeArray) {
    const ranges = dateTimeArray || this.data.dateTimeArray;
    if (!ranges.length || !dateTime || dateTime.length !== 5) return;

    const year = ranges[0][dateTime[0]].replace('年', '');
    const month = ranges[1][dateTime[1]].replace('月', '');
    const day = ranges[2][dateTime[2]].replace('日', '');
    const hour = ranges[3][dateTime[3]].replace('时', '');
    const minute = ranges[4][dateTime[4]].replace('分', '');

    this.setData({
      birthDisplayText: `${year}年${month}月${day}日  ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
    });
  },

  buildBirthInfo() {
    const { dateTimeArray, dateTime } = this.data;
    const year = dateTimeArray[0][dateTime[0]].replace('年', '');
    const month = dateTimeArray[1][dateTime[1]].replace('月', '');
    const day = dateTimeArray[2][dateTime[2]].replace('日', '');
    const hour = dateTimeArray[3][dateTime[3]].replace('时', '');
    const minute = dateTimeArray[4][dateTime[4]].replace('分', '');
    return `${year}年${month}月${day}日 ${hour}:${minute}`;
  },

  normalizeResult(result = {}) {
    return {
      suitable_actions: [],
      caution_actions: [],
      ...result
    };
  },

  getFortuneClass(level = '') {
    if (level.includes('大吉') || level.includes('吉')) return 'fortune-good';
    if (level.includes('凶') || level.includes('忌')) return 'fortune-risk';
    return 'fortune-neutral';
  },

  async analyzeDaily() {
    const birthInfo = this.buildBirthInfo();
    if (!birthInfo) {
      wx.showToast({ title: '请先完善出生时间', icon: 'none' });
      return;
    }

    const now = new Date();
    const clientDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    this.setData({ loading: true, showResult: false });

    try {
      const res = await new Promise((resolve, reject) => {
        wx.request({
          url: `${app.globalData.baseUrl}/api/daily-anchor/deep`,
          method: 'POST',
          header: app.buildHeaders(),
          data: {
            birth_info: birthInfo,
            client_date: clientDate
          },
          success: resolve,
          fail: reject
        });
      });

      if (res.statusCode === 200 && res.data.success) {
        const result = this.normalizeResult(res.data.result);
        this.setData({
          result,
          fortuneClass: this.getFortuneClass(result.fortune_level),
          showResult: true
        });

        addHistory('每日一算', { birthInfo, clientDate }, result);
        return;
      }

      if (res.statusCode === 402) {
        wx.showModal({
          title: '灵石不足',
          content: res.data.detail || '每日一算深化版需要 9 灵石，请先充值。',
          showCancel: false
        });
      } else {
        wx.showToast({
          title: res.data?.message || res.data?.detail || '测算失败，请重试',
          icon: 'none'
        });
      }
    } catch (error) {
      console.error(error);
      wx.showToast({ title: '网络请求错误', icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  },

  onShareAppMessage() {
    return {
      title: '我的每日一算结果',
      path: '/pages/daily-anchor/index'
    };
  },

  goBack() {
    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack({ delta: 1 });
    } else {
      wx.reLaunch({ url: '/pages/index/index' });
    }
  }
});
