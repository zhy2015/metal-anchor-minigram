import {
  addHistory,
  fetchCloudHistory,
  getHistory,
  getHistoryRecord,
  mergeLocalAndCloudHistory,
  setHistory
} from '../../utils/history';
const { handleRechargeReturn, navigateToRecharge } = require('../../utils/pay');
const swipeBackBehavior = require('../../behaviors/swipe-back');

const app = getApp();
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

Page({
  behaviors: [swipeBackBehavior],
  data: {
    dateTimeArray: [],
    dateTime: [],
    birthDisplayText: '',
    birthDisplayDate: '',
    birthDisplayTime: '',
    birthImprintPattern: '',
    birthImprintTag: '气机待启',
    loading: false,
    resultOnlyMode: false,
    showResult: false,
    fortuneClass: 'fortune-neutral',
    result: {
      lunar_label: '',
      day_pillars: '',
      fortune_level: '',
      energy_index: 0,
      core_theme: '水旺木浮',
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
    this.refreshBirthImprint();
    this.historyRecordId = options && options.historyId ? String(options.historyId) : '';

    if (this.historyRecordId) {
      const record = getHistoryRecord(this.historyRecordId);
      if (record) {
        this.applyDailyHistoryRecord(record, { resultOnlyMode: true });
      }
    }
  },

  async onShow() {
    handleRechargeReturn();
    if (this.historyRecordId) return;

    this.restoreBirthInfo();
    this.refreshBirthImprint();

    const restored = await this.restoreTodayUnlockedResult();
    if (!restored) {
      this.setData({
        showResult: false,
        resultOnlyMode: false
      });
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
    this.refreshBirthImprint();
  },

  changeDateTimeColumn(e) {
    const { column, value } = e.detail;
    const { dateTime } = this.data;
    dateTime[column] = value;
    this.setData({ dateTime });
    this.updateBirthDisplay(dateTime);
  },

  getBirthParts(dateTime = this.data.dateTime, dateTimeArray = this.data.dateTimeArray) {
    if (!dateTimeArray.length || !dateTime || dateTime.length !== 5) return null;

    return {
      year: dateTimeArray[0][dateTime[0]].replace('年', ''),
      month: dateTimeArray[1][dateTime[1]].replace('月', ''),
      day: dateTimeArray[2][dateTime[2]].replace('日', ''),
      hour: dateTimeArray[3][dateTime[3]].replace('时', ''),
      minute: dateTimeArray[4][dateTime[4]].replace('分', '')
    };
  },

  getShichenLabel(hour) {
    const value = Number(hour);
    if (value === 23 || value < 1) return '子时';
    if (value < 3) return '丑时';
    if (value < 5) return '寅时';
    if (value < 7) return '卯时';
    if (value < 9) return '辰时';
    if (value < 11) return '巳时';
    if (value < 13) return '午时';
    if (value < 15) return '未时';
    if (value < 17) return '申时';
    if (value < 19) return '酉时';
    if (value < 21) return '戌时';
    return '亥时';
  },

  buildBirthFallbackTag(month, hour) {
    const monthNumber = Number(month);
    let seasonTag = '冬水潜行';
    if (monthNumber >= 2 && monthNumber <= 4) seasonTag = '春木初舒';
    if (monthNumber >= 5 && monthNumber <= 7) seasonTag = '夏火渐明';
    if (monthNumber >= 8 && monthNumber <= 10) seasonTag = '秋金入序';
    return `${seasonTag} · ${this.getShichenLabel(hour)}入命`;
  },

  normalizeBirthKey(value = '') {
    const match = String(value || '').match(/(\d{4})年(\d{1,2})月(\d{1,2})日\s*(\d{1,2})/);
    if (!match) return '';

    const [, year, month, day, hour] = match;
    return `${year}年${Number(month)}月${Number(day)}日 ${Number(hour)}`;
  },

  formatImprintPattern(fullChart = '') {
    return String(fullChart || '').trim().split(/\s+/).filter(Boolean).slice(0, 4).join('  ');
  },

  getElementImpression(fiveElements = {}) {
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
  },

  resolveBirthImprintFromHistory(birthInfo) {
    const targetKey = this.normalizeBirthKey(birthInfo);
    if (!targetKey) return null;

    const history = getHistory();
    const record = history.find((item) => (
      item.module === '八字命理' &&
      this.normalizeBirthKey(item?.input?.birthDate) === targetKey &&
      item?.result?.chart_info
    ));

    if (!record) return null;

    const chartInfo = record.result.chart_info || {};
    const fullChart = chartInfo.full_chart || [
      chartInfo.year_pillar,
      chartInfo.month_pillar,
      chartInfo.day_pillar,
      chartInfo.hour_pillar
    ].filter(Boolean).join(' ');

    if (!fullChart) return null;

    return {
      birthImprintPattern: this.formatImprintPattern(fullChart),
      birthImprintTag: this.getElementImpression(chartInfo.five_elements)
    };
  },

  refreshBirthImprint() {
    const birthInfo = this.buildBirthInfo();
    const birthParts = this.getBirthParts();
    if (!birthInfo || !birthParts) return;

    const fallbackImprint = {
      birthImprintPattern: '',
      birthImprintTag: this.buildBirthFallbackTag(birthParts.month, birthParts.hour)
    };
    const historyImprint = this.resolveBirthImprintFromHistory(birthInfo);

    this.setData(historyImprint || fallbackImprint);

    this.imprintRequestId = (this.imprintRequestId || 0) + 1;
    const requestId = this.imprintRequestId;

    wx.request({
      url: `${app.globalData.baseUrl}/api/daily-anchor/imprint`,
      method: 'POST',
      header: app.buildHeaders(),
      data: { birth_info: birthInfo },
      success: (res) => {
        if (requestId !== this.imprintRequestId) return;

        if (res.statusCode === 200 && res.data?.success && res.data.result) {
          this.setData({
            birthImprintPattern: this.formatImprintPattern(res.data.result.full_chart),
            birthImprintTag: res.data.result.imprint_phrase || fallbackImprint.birthImprintTag
          });
          return;
        }

        if (!historyImprint) {
          this.setData(fallbackImprint);
        }
      },
      fail: () => {
        if (requestId !== this.imprintRequestId) return;
        if (!historyImprint) {
          this.setData(fallbackImprint);
        }
      }
    });
  },

  updateBirthDisplay(dateTime, dateTimeArray) {
    const birthParts = this.getBirthParts(dateTime, dateTimeArray);
    if (!birthParts) return;

    const { year, month, day, hour, minute } = birthParts;
    const timeText = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

    this.setData({
      birthDisplayText: `${year}年${month}月${day}日  ${timeText}`,
      birthDisplayDate: `${year}.${String(Number(month)).padStart(2, '0')}.${String(Number(day)).padStart(2, '0')}`,
      birthDisplayTime: `${timeText} · ${this.getShichenLabel(hour)}`
    });
  },

  buildBirthInfo() {
    const birthParts = this.getBirthParts();
    if (!birthParts) return '';

    const { year, month, day, hour, minute } = birthParts;
    return `${year}年${month}月${day}日 ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  },

  normalizeResult(result = {}) {
    return {
      suitable_actions: [],
      caution_actions: [],
      ...result
    };
  },

  getTodayClientDate() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  },

  findDailyRecord(records = [], birthInfo = '', clientDate = '') {
    return (records || []).find((item) => {
      const moduleName = String(item?.module || '');
      const recordBirthInfo = item?.input?.birthInfo || item?.input?.birth_info || '';
      const recordClientDate = item?.input?.clientDate || item?.input?.client_date || '';

      return moduleName.includes('每日')
        && recordBirthInfo === birthInfo
        && recordClientDate === clientDate
        && !!item?.result;
    }) || null;
  },

  applyDailyHistoryRecord(record, { resultOnlyMode = false } = {}) {
    const result = this.normalizeResult(record?.result);
    this.setData({
      result,
      fortuneClass: this.getFortuneClass(result.fortune_level),
      showResult: true,
      resultOnlyMode
    });
  },

  async restoreTodayUnlockedResult() {
    const birthInfo = this.buildBirthInfo();
    if (!birthInfo) {
      return false;
    }

    const clientDate = this.getTodayClientDate();
    const localHistory = getHistory();
    const localRecord = this.findDailyRecord(localHistory, birthInfo, clientDate);

    if (localRecord) {
      this.applyDailyHistoryRecord(localRecord, { resultOnlyMode: true });
      return true;
    }

    try {
      const cloudHistory = await fetchCloudHistory({ limit: 50 });
      const mergedHistory = mergeLocalAndCloudHistory(localHistory, cloudHistory);
      setHistory(mergedHistory);

      const mergedRecord = this.findDailyRecord(mergedHistory, birthInfo, clientDate);
      if (mergedRecord) {
        this.applyDailyHistoryRecord(mergedRecord, { resultOnlyMode: true });
        return true;
      }
    } catch (error) {
      console.warn('Failed to restore daily result from cloud history:', error);
    }

    return false;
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

    const clientDate = this.getTodayClientDate();
    const existingRecord = this.findDailyRecord(getHistory(), birthInfo, clientDate);
    if (existingRecord) {
      this.applyDailyHistoryRecord(existingRecord, { resultOnlyMode: true });
      return;
    }

    this.setData({ loading: true, showResult: false, resultOnlyMode: false });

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
          content: res.data.detail || '深化测算需 9 灵石，请先充值。',
          confirmText: '去充值',
          cancelText: '再看看',
          success: (modalRes) => {
            if (modalRes.confirm) {
              navigateToRecharge({
                entry: 'daily_anchor_insufficient',
                moduleId: 'daily-anchor',
                moduleName: '每日一签'
              }).catch((error) => {
                console.error('Failed to navigate to recharge page:', error);
                wx.showToast({ title: '打开聚灵阵失败', icon: 'none' });
              });
            }
          }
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
