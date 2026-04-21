// pages/dream/index.js
import { addHistory } from '../../utils/history';
const { handleRechargeReturn, navigateToRecharge } = require('../../utils/pay');

Page({
  data: {
    dreamDesc: '',
    loading: false,
    showResult: false,
    result: null
  },

  onLoad(options) {
    if (options && options.historyId) {
      const history = wx.getStorageSync('history_records') || [];
      const record = history.find(r => r.id === options.historyId);
      if (record) {
        this.setData({
          dreamDesc: record.input.dream || '',
          showResult: true,
          result: record.result
        });
      }
    }
  },

  onShow() {
    handleRechargeReturn();
  },

  // 开始解析
  analyzeDream() {
    const desc = this.data.dreamDesc.trim();
    if (desc.length < 10) {
      return wx.showToast({ title: '请至少输入10个字', icon: 'none' });
    }

    this.setData({ loading: true, showResult: false });

    const app = getApp();
    wx.request({
      url: `${app.globalData.baseUrl}/api/dream`,
      method: 'POST',
      header: app.buildHeaders(),
      data: {
        dream_desc: desc
      },
      success: (res) => {
        if (res.data && res.data.success) {
          this.setData({
            loading: false,
            showResult: true,
            result: res.data.result || res.data.analysis
          });
          
          addHistory('梦境解码器', { dream: desc }, res.data.result || res.data.analysis);

          if (wx.pageScrollTo) {
            wx.pageScrollTo({ selector: '.result-card', duration: 300 });
          }
        } else {
          if (res.statusCode === 402) {
             wx.showModal({
                title: '灵石不足',
                content: res.data.detail || '灵石余额不足，请先充值。',
                confirmText: '去充值',
                cancelText: '再看看',
                success: (modalRes) => {
                  if (modalRes.confirm) {
                    navigateToRecharge({
                      entry: 'dream_insufficient',
                      moduleId: 'dream',
                      moduleName: '梦境解码器'
                    }).catch((error) => {
                      console.error('Failed to navigate to recharge page:', error);
                      wx.showToast({ title: '打开聚灵阵失败', icon: 'none' });
                    });
                  }
                }
             });
          } else {
             wx.showToast({ title: res.data.message || res.data.detail || '解析失败，请重试', icon: 'none' });
          }
          this.setData({ loading: false });
        }
      },
      fail: (err) => {
        console.error(err);
        wx.showToast({ title: '网络请求失败', icon: 'none' });
        this.setData({ loading: false });
      }
    });
  },

  reset() {
    this.setData({
      showResult: false,
      result: null,
      dreamDesc: ''
    });
  },

  onShareAppMessage() {
    return {
      title: '周公解梦 - 梦境解码',
      path: '/pages/dream/index'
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
