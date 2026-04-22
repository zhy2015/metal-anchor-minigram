// pages/bazi/index.js
const app = getApp();
import { addHistory, getHistoryRecord, recoverHistoryRecord } from '../../utils/history';
const { handleRechargeReturn, navigateToRecharge } = require('../../utils/pay');

Page({
  data: {
    name: '',
    birthDate: '',
    birthTime: '',
    loading: false,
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

    if (record?.result?.energy_radar) {
      setTimeout(() => {
        this.drawRadarChart(record.result.energy_radar);
      }, 200);
    }
  },

  async tryRecoverBaziResult(requestStartedAt) {
    const record = await recoverHistoryRecord({
      moduleNames: ['八字命理', '生命说明书'],
      since: requestStartedAt,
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

    this.setData({ loading: true });
    const [y, m, d, h] = this.data.dateIndex;
    const requestStartedAt = Date.now();

    wx.request({
      url: `${app.globalData.baseUrl}/api/bazi`,
      method: 'POST',
      header: app.buildHeaders(),
      timeout: 180000,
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
        if (res.statusCode === 200) {
          let data = res.data;
          if (typeof data === 'string') {
            try {
              data = JSON.parse(data);
            } catch (e) {}
          }

          if (data.success) {
            const result = data.result || data.analysis;
            this.setData({
              loading: false,
              showResult: true,
              analysisResult: result
            });

            addHistory('八字命理', {
              name: this.data.name,
              gender: this.data.gender,
              birthDate: this.data.birthDateStr
            }, result);

            if (result.energy_radar) {
              setTimeout(() => {
                this.drawRadarChart(result.energy_radar);
              }, 200);
            }

            wx.pageScrollTo({ selector: '.result-container', duration: 300 });
            return;
          }
        }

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
        } else {
          wx.showToast({ title: res.data.message || res.data.detail || '分析失败，请重试', icon: 'none' });
        }
        this.setData({ loading: false });
      },
      fail: async (err) => {
        console.error(err);
        const recovered = await this.tryRecoverBaziResult(requestStartedAt);
        if (!recovered) {
          wx.showModal({
            title: err.errMsg && err.errMsg.includes('timeout') ? '推演超时' : '网络波动',
            content: '这次八字测算可能已经提交成功，但返回链路超时了。可稍后在测算历史中查看。',
            showCancel: false
          });
        }
        this.setData({ loading: false });
      }
    });
  },

  drawRadarChart(data) {
    const query = wx.createSelectorQuery();
    query.select('#radarCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res[0]) return;
        const canvas = res[0].node;
        const ctx = canvas.getContext('2d');
        const dpr = wx.getSystemInfoSync().pixelRatio;

        canvas.width = res[0].width * dpr;
        canvas.height = res[0].height * dpr;
        ctx.scale(dpr, dpr);

        const width = res[0].width;
        const height = res[0].height;
        const center = { x: width / 2, y: height / 2 };
        const radius = Math.min(width, height) / 2 * 0.8;

        this.drawRadarGrid(ctx, center, radius);
        this.drawRadarData(ctx, center, radius, data);
      });
  },

  drawRadarGrid(ctx, center, radius) {
    const levels = 4;
    const sides = 5;

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;

    for (let i = 1; i <= levels; i += 1) {
      const currentRadius = radius * (i / levels);
      ctx.beginPath();
      for (let j = 0; j < sides; j += 1) {
        const angle = (Math.PI * 2 / sides) * j - Math.PI / 2;
        const x = center.x + Math.cos(angle) * currentRadius;
        const y = center.y + Math.sin(angle) * currentRadius;
        if (j === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    }

    ctx.beginPath();
    for (let j = 0; j < sides; j += 1) {
      const angle = (Math.PI * 2 / sides) * j - Math.PI / 2;
      ctx.moveTo(center.x, center.y);
      ctx.lineTo(center.x + Math.cos(angle) * radius, center.y + Math.sin(angle) * radius);
    }
    ctx.stroke();

    const labels = ['逻辑', '执行', '共情', '抗压', '创造'];
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let j = 0; j < sides; j += 1) {
      const angle = (Math.PI * 2 / sides) * j - Math.PI / 2;
      const x = center.x + Math.cos(angle) * (radius + 15);
      const y = center.y + Math.sin(angle) * (radius + 15);
      ctx.fillText(labels[j], x, y);
    }
  },

  drawRadarData(ctx, center, radius, data) {
    const values = [
      data.logic || 0,
      data.execution || 0,
      data.empathy || 0,
      data.resilience || 0,
      data.creativity || 0
    ];

    const sides = 5;
    ctx.beginPath();
    for (let j = 0; j < sides; j += 1) {
      const angle = (Math.PI * 2 / sides) * j - Math.PI / 2;
      const value = values[j] / 100;
      const x = center.x + Math.cos(angle) * radius * value;
      const y = center.y + Math.sin(angle) * radius * value;
      if (j === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();

    ctx.fillStyle = 'rgba(6, 182, 212, 0.4)';
    ctx.fill();
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#fff';
    for (let j = 0; j < sides; j += 1) {
      const angle = (Math.PI * 2 / sides) * j - Math.PI / 2;
      const value = values[j] / 100;
      const x = center.x + Math.cos(angle) * radius * value;
      const y = center.y + Math.sin(angle) * radius * value;
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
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
