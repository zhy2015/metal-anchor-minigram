// pages/hand/index.js
const app = getApp();
import { addHistory, getHistoryRecord, recoverHistoryRecord } from '../../utils/history';
const { handleRechargeReturn, navigateToRecharge } = require('../../utils/pay');

Page({
  data: {
    loading: false,
    result: null,
    handImage: null,
    loadingTextIndex: 0,
    loadingTexts: [
      '正在观察掌丘起伏与气色...',
      '正在分析天纹、人纹、地纹...',
      '正在结合《麻衣相法》推演...',
      '正在洞察掌中丘坛与流年...',
      '宗师正在凝神断语...'
    ]
  },

  onLoad(options) {
    if (options && options.historyId) {
      const record = getHistoryRecord(options.historyId);
      if (record) {
        this.setData({
          result: record.result,
          handImage: record?.input?.image || record?.input?.image_preview || null
        });
      }
    }
  },

  onShow() {
    handleRechargeReturn();
  },

  chooseImage() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: (res) => {
        const tempFilePath = res.tempFiles[0].tempFilePath;
        const size = res.tempFiles[0].size;

        if (size > 10 * 1024 * 1024) {
          return wx.showToast({ title: '图片大小不能超过 10MB', icon: 'none' });
        }

        this.setData({
          handImage: tempFilePath,
          loading: true,
          result: null
        });

        this.startLoadingAnimation();
        this.uploadAndAnalyze(tempFilePath, Date.now());
      }
    });
  },

  startLoadingAnimation() {
    this.loadingTimer = setInterval(() => {
      this.setData({
        loadingTextIndex: (this.data.loadingTextIndex + 1) % this.data.loadingTexts.length
      });
    }, 3000);
  },

  stopLoadingAnimation() {
    if (this.loadingTimer) {
      clearInterval(this.loadingTimer);
    }
  },

  async tryRecoverHandResult(requestStartedAt, filePath) {
    const record = await recoverHistoryRecord({
      moduleNames: ['灵觉手相'],
      since: requestStartedAt
    });

    if (!record) {
      return false;
    }

    this.setData({
      result: record.result,
      handImage: filePath || this.data.handImage || null
    });
    return true;
  },

  uploadAndAnalyze(filePath, requestStartedAt = Date.now()) {
    wx.uploadFile({
      url: `${app.globalData.baseUrl}/api/analyze-hand`,
      filePath,
      name: 'image',
      header: app.buildHeaders(),
      success: (res) => {
        if (res.statusCode === 200) {
          let data = res.data;
          if (typeof data === 'string') {
            try {
              data = JSON.parse(data);
            } catch (e) {}
          }
          if (data.success) {
            this.setData({
              loading: false,
              result: data.analysis
            });
            addHistory('灵觉手相', { image: filePath }, data.analysis);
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
                  entry: 'hand_insufficient',
                  moduleId: 'hand',
                  moduleName: '灵觉手相'
                }).catch((error) => {
                  console.error('Failed to navigate to recharge page:', error);
                  wx.showToast({ title: '打开聚灵阵失败', icon: 'none' });
                });
              }
            }
          });
        } else {
          wx.showToast({ title: res.data.message || res.data.detail || '分析失败', icon: 'none' });
        }
        this.setData({ loading: false });
      },
      fail: async (err) => {
        console.error(err);
        const recovered = await this.tryRecoverHandResult(requestStartedAt, filePath);
        if (!recovered) {
          wx.showModal({
            title: '网络波动',
            content: '这次手相分析可能已经提交成功，但返回链路超时了。可稍后在测算历史中查看。',
            showCancel: false
          });
        }
        this.setData({ loading: false });
      },
      complete: () => {
        this.stopLoadingAnimation();
      }
    });
  },

  reset() {
    this.setData({
      result: null,
      handImage: null
    });
  },

  onShareAppMessage() {
    return {
      title: '手相解析 - 洞察命运密码',
      path: '/pages/hand/index'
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
