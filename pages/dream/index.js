// pages/dream/index.js
import { addHistory, getHistoryRecord, recoverHistoryRecord } from '../../utils/history';
const { handleRechargeReturn, navigateToRecharge } = require('../../utils/pay');
const swipeBackBehavior = require('../../behaviors/swipe-back');

Page({
  behaviors: [swipeBackBehavior],
  data: {
    dreamDesc: '',
    loading: false,
    showResult: false,
    result: null
  },

  onLoad(options) {
    if (options && options.historyId) {
      const record = getHistoryRecord(options.historyId);
      if (record) {
        this.setData({
          dreamDesc: record.input.dream || record.input.dream_desc || '',
          showResult: true,
          result: record.result
        });
      }
    }
  },

  onShow() {
    handleRechargeReturn();
  },

  analyzeDream() {
    const desc = this.data.dreamDesc.trim();
    if (desc.length < 10) {
      return wx.showToast({ title: '请输入至少10个字', icon: 'none' });
    }

    this.setData({ loading: true, showResult: false });
    const requestStartedAt = Date.now();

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
          return;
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
      },
      fail: async (err) => {
        console.error(err);
        const recovered = await this.tryRecoverDreamResult(desc, requestStartedAt);
        if (!recovered) {
          wx.showToast({ title: '已等待5分钟，结果稍后可在历史查看', icon: 'none' });
        }
        this.setData({ loading: false });
      }
    });
  },

  async tryRecoverDreamResult(desc, requestStartedAt) {
    const record = await recoverHistoryRecord({
      moduleNames: ['梦境解码器'],
      since: requestStartedAt,
      startedAt: requestStartedAt,
      predicate: (item) => {
        const dreamText = item?.input?.dream_desc || item?.input?.dream || '';
        return dreamText === desc;
      }
    });

    if (!record) {
      return false;
    }

    this.setData({
      showResult: true,
      result: record.result
    });

    if (wx.pageScrollTo) {
      wx.pageScrollTo({ selector: '.result-card', duration: 300 });
    }
    return true;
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
