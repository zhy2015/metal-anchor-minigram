// pages/bazi/index.js
const app = getApp();
import { addHistory } from '../../utils/history';
const { handleRechargeReturn, navigateToRecharge } = require('../../utils/pay');

Page({
  data: {
    name: '',
    birthDate: '',
    birthTime: '',
    loading: false,
    
    // 日期选择器相关
    dateRange: [[], [], [], []], // 年, 月, 日, 时
    dateIndex: [0, 0, 0, 0],
    birthDateStr: '',
    
    region: [],
    birthPlace: '',
    gender: 'female',
    
    // 结果展示
    showResult: false,
    baziResult: [],
    analysisResult: '',
    
    showShareModal: false
  },

  onLoad(options) {
    this.initDateRange();
    
    if (options && options.historyId) {
      const history = wx.getStorageSync('history_records') || [];
      const record = history.find(r => r.id === options.historyId);
      if (record) {
        this.setData({
          name: record.input.name || '',
          gender: record.input.gender || 'female',
          birthDateStr: record.input.birthDate || '',
          showResult: true,
          analysisResult: record.result
        });
        if (record.result.energy_radar) {
          setTimeout(() => {
            this.drawRadarChart(record.result.energy_radar);
          }, 200);
        }
      }
    }
  },

  onShow() {
    handleRechargeReturn();
  },

  // 初始化日期选择器数据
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

  // 日期选择变化
  onDateChange(e) {
    const val = e.detail.value;
    this.setData({ dateIndex: val });
    this.updateBirthDateStr();
  },

  onDateColumnChange(e) {
    // 可以在这里处理大小月逻辑，简化起见暂略
  },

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
    
    this.setData({
      birthDateStr: dateStr
    });
    
    // 保存到本地缓存
    wx.setStorageSync('user_birth_info', dateStr);
  },

  // 分析出生信息
  analyzeBirthInfo() {
    if (this.data.loading) return; // 正在加载中，拦截点击

    if (!this.data.birthDateStr) {
      return wx.showToast({ title: '请选择出生时间', icon: 'none' });
    }

    this.setData({ loading: true });
    
    // 构建请求数据
    const [y, m, d, h] = this.data.dateIndex;
    const year = parseInt(this.data.dateRange[0][y]);
    const month = parseInt(this.data.dateRange[1][m]);
    const day = parseInt(this.data.dateRange[2][d]);
    const hour = parseInt(this.data.dateRange[3][h]);
    
    wx.request({
      url: `${app.globalData.baseUrl}/api/bazi`,
      method: 'POST',
      header: app.buildHeaders(),
      timeout: 180000, // 增加超时时间到 3 分钟
      data: {
        birth_year: parseInt(this.data.dateRange[0][y]),
        birth_month: parseInt(this.data.dateRange[1][m]),
        birth_day: parseInt(this.data.dateRange[2][d]),
        birth_hour: parseInt(this.data.dateRange[3][h]),
        gender: this.data.gender,
        birth_place: this.data.birthPlace || '',
        name: '', 
        life_story: this.data.lifeStory || ''
      },
      success: (res) => {
        if (res.statusCode === 200) {
          let data = res.data;
          if (typeof data === 'string') {
            try { data = JSON.parse(data); } catch(e) {}
          }
          if (data.success) {
            const result = data.result || data.analysis;
            this.setData({
              loading: false,
              showResult: true,
              analysisResult: result
            });

            // Save history
            addHistory('八字命理', {
              name: this.data.name,
              gender: this.data.gender,
              birthDate: this.data.birthDateStr
            }, result);

            // 渲染雷达图
            if (result.energy_radar) {
              setTimeout(() => {
                this.drawRadarChart(result.energy_radar);
              }, 200);
            }
            
            wx.pageScrollTo({ selector: '.result-container', duration: 300 });
            return;
          }
        }
        
        // 拦截 402 等错误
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
      fail: (err) => {
        console.error(err);
        if (err.errMsg && err.errMsg.includes('timeout')) {
            wx.showModal({
                title: '推演超时',
                content: '心灵锚点正在进行深度运算，可能需要更长时间。请检查网络后重试。',
                showCancel: false
            });
        } else {
            wx.showToast({ title: '网络请求失败', icon: 'none' });
        }
        this.setData({ loading: false });
      }
    });
  },

  // 绘制雷达图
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
        
        // 绘制背景网格
        this.drawRadarGrid(ctx, center, radius);
        
        // 绘制数据区域
        this.drawRadarData(ctx, center, radius, data);
      });
  },

  drawRadarGrid(ctx, center, radius) {
    const levels = 4;
    const sides = 5;
    
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;
    
    for (let i = 1; i <= levels; i++) {
      const currentRadius = radius * (i / levels);
      ctx.beginPath();
      for (let j = 0; j < sides; j++) {
        const angle = (Math.PI * 2 / sides) * j - Math.PI / 2;
        const x = center.x + Math.cos(angle) * currentRadius;
        const y = center.y + Math.sin(angle) * currentRadius;
        if (j === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    }
    
    // 绘制轴线
    ctx.beginPath();
    for (let j = 0; j < sides; j++) {
      const angle = (Math.PI * 2 / sides) * j - Math.PI / 2;
      ctx.moveTo(center.x, center.y);
      ctx.lineTo(center.x + Math.cos(angle) * radius, center.y + Math.sin(angle) * radius);
    }
    ctx.stroke();
    
    // 绘制标签
    const labels = ['逻辑', '执行', '共情', '抗压', '创造'];
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    for (let j = 0; j < sides; j++) {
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
    for (let j = 0; j < sides; j++) {
      const angle = (Math.PI * 2 / sides) * j - Math.PI / 2;
      const value = values[j] / 100; // 归一化
      const x = center.x + Math.cos(angle) * radius * value;
      const y = center.y + Math.sin(angle) * radius * value;
      if (j === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    
    ctx.fillStyle = 'rgba(6, 182, 212, 0.4)'; // cyan-500 with opacity
    ctx.fill();
    ctx.strokeStyle = '#06b6d4'; // cyan-500
    ctx.lineWidth = 2;
    ctx.stroke();
    
    // 绘制数据点
    ctx.fillStyle = '#fff';
    for (let j = 0; j < sides; j++) {
      const angle = (Math.PI * 2 / sides) * j - Math.PI / 2;
      const value = values[j] / 100;
      const x = center.x + Math.cos(angle) * radius * value;
      const y = center.y + Math.sin(angle) * radius * value;
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  // 保存生命档案
  saveResult() {
    console.log('NEW SAVE RESULT EXECUTED'); // Debug Log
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

  // 返回上一页
  goBack() {
    // 判断当前页面栈，如果是第一个页面（比如直接分享进入的），则返回首页
    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack({ delta: 1 });
    } else {
      wx.reLaunch({ url: '/pages/index/index' });
    }
  }
});
