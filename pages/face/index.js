// pages/face/index.js
const app = getApp();
import { addHistory, getHistoryRecord, recoverHistoryRecord } from '../../utils/history';
const { handleRechargeReturn, navigateToRecharge } = require('../../utils/pay');

Page({
  data: {
    loading: false,
    result: null,
    faceImage: null,
    completedAction: false,
    activeTab: 'five_elements',
    loadingTextIndex: 0,
    loadingTexts: [
      '正在观察三庭五眼与骨相...',
      '正在分析眼神流转与气色...',
      '正在结合《冰鉴》与《柳庄相法》...',
      '正在洞察面具背后的真我...',
      '宗师正在凝神断语...'
    ]
  },

  onLoad(options) {
    if (options && options.historyId) {
      const record = getHistoryRecord(options.historyId);
      if (record) {
        this.setData({
          result: record.result,
          faceImage: record?.input?.image || record?.input?.image_preview || null,
          activeTab: 'five_elements'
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
          faceImage: tempFilePath,
          loading: true,
          result: null,
          completedAction: false,
          activeTab: 'five_elements'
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

  async tryRecoverFaceResult(requestStartedAt, filePath) {
    const record = await recoverHistoryRecord({
      moduleNames: ['玄机面相'],
      since: requestStartedAt
    });

    if (!record) {
      return false;
    }

    this.setData({
      result: record.result,
      faceImage: filePath || this.data.faceImage || null
    });
    return true;
  },

  uploadAndAnalyze(filePath, requestStartedAt = Date.now()) {
    wx.uploadFile({
      url: `${app.globalData.baseUrl}/api/analyze-face`,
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
            addHistory('玄机面相', { image: filePath }, data.analysis);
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
                  entry: 'face_insufficient',
                  moduleId: 'face',
                  moduleName: '玄机面相'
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
        const recovered = await this.tryRecoverFaceResult(requestStartedAt, filePath);
        if (!recovered) {
          wx.showModal({
            title: '网络波动',
            content: '这次面相分析可能已经提交成功，但返回链路超时了。可稍后在测算历史中查看。',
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

  switchTab(e) {
    this.setData({
      activeTab: e.currentTarget.dataset.tab
    });
  },

  toggleAction() {
    this.setData({
      completedAction: !this.data.completedAction
    });
  },

  reset() {
    this.setData({
      result: null,
      faceImage: null
    });
  },

  onShareAppMessage() {
    return {
      title: '面相解析 - 人格面具',
      path: '/pages/face/index'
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
