// pages/bazi/index.js
const app = getApp();
import { addHistory, getHistoryRecord, recoverHistoryRecord } from '../../utils/history';
const { handleRechargeReturn, navigateToRecharge } = require('../../utils/pay');
const swipeBackBehavior = require('../../behaviors/swipe-back');

Page({
  behaviors: [swipeBackBehavior],
  data: {
    name: '',
    birthDate: '',
    birthTime: '',
    loading: false,
    isStreaming: false,
    dateRange: [[], [], [], []],
    dateIndex: [0, 0, 0, 0],
    birthDateStr: '',
    region: [],
    birthPlace: '',
    gender: 'female',
    showResult: false,
    baziResult: [],
    analysisResult: '',
    showShareModal: false
  },

  onLoad(options) {
    this.initDateRange();

    if (options && options.historyId) {
      const record = getHistoryRecord(options.historyId);
      if (record) {
        this.applyBaziRecord(record);
      }
    }
  },

  onShow() {
    handleRechargeReturn();
  },

  initDateRange() {
    const years = [];
    const months = [];
    const days = [];
    const hours = [];
    const currentYear = new Date().getFullYear();

    for (let i = currentYear; i >= 1900; i -= 1) years.push(`${i}年`);
    for (let i = 1; i <= 12; i += 1) months.push(`${i}月`);
    for (let i = 1; i <= 31; i += 1) days.push(`${i}日`);
    for (let i = 0; i < 24; i += 1) hours.push(`${i}:00`);

    this.setData({
      dateRange: [years, months, days, hours],
      dateIndex: [30, 0, 0, 12]
    });
  },

  onDateChange(e) {
    this.setData({ dateIndex: e.detail.value });
    this.updateBirthDateStr();
  },

  onDateColumnChange() {},

  onRegionChange(e) {
    this.setData({
      region: e.detail.value,
      birthPlace: e.detail.value.join(' ')
    });
  },

  onGenderChange(e) {
    this.setData({ gender: e.detail.value });
  },

  updateBirthDateStr() {
    const [y, m, d, h] = this.data.dateIndex;
    const year = this.data.dateRange[0][y];
    const month = this.data.dateRange[1][m];
    const day = this.data.dateRange[2][d];
    const hour = this.data.dateRange[3][h];
    const dateStr = `${year}${month}${day} ${hour}`;

    this.setData({ birthDateStr: dateStr });
    wx.setStorageSync('user_birth_info', dateStr);
  },

  buildBirthDateFromInput(input = {}) {
    if (input.birthDate) {
      return input.birthDate;
    }

    const year = input.birth_year;
    const month = input.birth_month;
    const day = input.birth_day;
    const hour = input.birth_hour;
    if ([year, month, day, hour].some((value) => value === undefined || value === null || value === '')) {
      return '';
    }

    return `${year}年${month}月${day}日 ${String(hour).padStart(2, '0')}:00`;
  },

  applyBaziRecord(record) {
    this.setData({
      name: record?.input?.name || '',
      gender: record?.input?.gender || 'female',
      birthDateStr: this.buildBirthDateFromInput(record?.input || {}),
      showResult: true,
      analysisResult: record.result
    });
  },

  async tryRecoverBaziResult(requestStartedAt) {
    const record = await recoverHistoryRecord({
      moduleNames: ['八字命理', '生命说明书'],
      since: requestStartedAt,
      startedAt: requestStartedAt,
      predicate: (item) => {
        const birthDate = this.buildBirthDateFromInput(item?.input || {});
        const gender = item?.input?.gender || '';
        return birthDate === this.data.birthDateStr && gender === this.data.gender;
      }
    });

    if (!record) {
      return false;
    }

    this.applyBaziRecord(record);
    wx.pageScrollTo({ selector: '.result-container', duration: 300 });
    return true;
  },

  analyzeBirthInfo() {
    if (this.data.loading) return;
    if (!this.data.birthDateStr) {
      return wx.showToast({ title: '请选择出生时间', icon: 'none' });
    }

    this.setData({ loading: true, isStreaming: true, showResult: false, analysisResult: {} });
    const [y, m, d, h] = this.data.dateIndex;
    const requestStartedAt = Date.now();

    const requestTask = wx.request({
      url: `${app.globalData.baseUrl}/api/bazi/stream`,
      method: 'POST',
      header: app.buildHeaders(),
      timeout: 180000,
      enableChunked: true,
      data: {
        birth_year: parseInt(this.data.dateRange[0][y], 10),
        birth_month: parseInt(this.data.dateRange[1][m], 10),
        birth_day: parseInt(this.data.dateRange[2][d], 10),
        birth_hour: parseInt(this.data.dateRange[3][h], 10),
        gender: this.data.gender,
        birth_place: this.data.birthPlace || '',
        name: '',
        life_story: this.data.lifeStory || ''
      },
      success: (res) => {
        if (res.statusCode === 402) {
          wx.showModal({
            title: '灵石不足',
            content: res.data.detail || '灵石余额不足，请先充值。',
            confirmText: '去充值',
            cancelText: '再看看',
            success: (modalRes) => {
              if (modalRes.confirm) {
                navigateToRecharge({
                  entry: 'bazi_insufficient',
                  moduleId: 'bazi',
                  moduleName: '生命说明书'
                }).catch((error) => {
                  console.error('Failed to navigate to recharge page:', error);
                  wx.showToast({ title: '打开聚灵阵失败', icon: 'none' });
                });
              }
            }
          });
          this.setData({ loading: false, isStreaming: false });
          return;
        }
        
        if (res.statusCode !== 200) {
          wx.showToast({ title: '分析失败，请重试', icon: 'none' });
          this.setData({ loading: false, isStreaming: false });
          return;
        }

        // Stream completed successfully
        this.setData({ loading: false, isStreaming: false });
        
        const result = this.data.analysisResult;
        addHistory('八字命理', {
          name: this.data.name,
          gender: this.data.gender,
          birthDate: this.data.birthDateStr
        }, result);
      },
      fail: async (err) => {
        console.error(err);
        const recovered = await this.tryRecoverBaziResult(requestStartedAt);
        if (!recovered) {
          wx.showToast({ title: '已等待5分钟，结果稍后可在历史查看', icon: 'none' });
        }
        this.setData({ loading: false, isStreaming: false });
      }
    });

    // Handle streamed chunks
    let buffer = '';
    let decoder = null;
    if (typeof TextDecoder !== 'undefined') {
      decoder = new TextDecoder('utf-8');
    }

    requestTask.onChunkReceived((res) => {
      const arrayBuffer = res.data;
      let text = '';
      if (decoder) {
        text = decoder.decode(arrayBuffer, { stream: true });
      } else {
        // Fallback for older miniprogram versions
        const uint8Array = new Uint8Array(arrayBuffer);
        for (let i = 0; i < uint8Array.length; i++) {
          text += String.fromCharCode(uint8Array[i]);
        }
        try {
          text = decodeURIComponent(escape(text));
        } catch (e) {
          // Ignore URIError if chunk splits a multibyte character
        }
      }
      
      buffer += text;
      const lines = buffer.split('\n');
      buffer = lines.pop() || ''; // Keep the incomplete line in buffer

      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const chunk = JSON.parse(line);
          this.handleStreamChunk(chunk);
        } catch (e) {
          console.error('Error parsing chunk:', e, line);
        }
      }
    });
  },

  handleStreamChunk(chunk) {
    const { type, data } = chunk;
    let currentResult = this.data.analysisResult || {};

    if (type === 'chart_info') {
      currentResult.chart_info = data;
      // Show result container immediately when chart info is ready
      this.setData({ 
        analysisResult: currentResult,
        showResult: true,
        loading: false // Hide full screen loading
      });
      wx.pageScrollTo({ selector: '.result-container', duration: 300 });
    } else if (type === 'task_a') {
      currentResult = { ...currentResult, ...data };
      this.setData({ analysisResult: currentResult });
    } else if (type === 'task_b') {
      currentResult = { ...currentResult, ...data };
      this.setData({ analysisResult: currentResult });
    }
  },

  saveResult() {
    if (!this.data.analysisResult) {
      return wx.showToast({ title: '暂无数据可保存', icon: 'none' });
    }

    this.setData({ showShareModal: true });
  },

  onShareClose() {
    this.setData({ showShareModal: false });
  },

  onShareAppMessage() {
    return {
      title: '我的生命说明书',
      path: '/pages/bazi/index'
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
