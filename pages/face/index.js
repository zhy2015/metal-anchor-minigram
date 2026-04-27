// pages/face/index.js
const app = getApp();
import { addHistory, getHistoryRecord, recoverHistoryRecord, upsertHistoryRecord } from '../../utils/history';
const { handleRechargeReturn, navigateToRecharge } = require('../../utils/pay');
const swipeBackBehavior = require('../../behaviors/swipe-back');

Page({
  behaviors: [swipeBackBehavior],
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
          faceImage: record?.input?.image_preview || record?.input?.image || null,
          activeTab: 'five_elements'
        });
      }
    }
  },

  onShow() {
    handleRechargeReturn();
  },

  onUnload() {
    this.stopLoadingAnimation();
  },

  persistImage(filePath) {
    return new Promise((resolve) => {
      wx.saveFile({
        tempFilePath: filePath,
        success: (res) => {
          resolve(res.savedFilePath || filePath);
        },
        fail: (error) => {
          console.warn('Failed to persist face image:', error);
          resolve(filePath);
        }
      });
    });
  },

  chooseImage() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: async (res) => {
        const tempFilePath = res.tempFiles[0].tempFilePath;
        const size = res.tempFiles[0].size;

        if (size > 10 * 1024 * 1024) {
          return wx.showToast({ title: '图片大小不能超过 10MB', icon: 'none' });
        }

        const savedFilePath = await this.persistImage(tempFilePath);

        this.setData({
          faceImage: savedFilePath,
          loading: true,
          result: null,
          completedAction: false,
          activeTab: 'five_elements'
        });

        this.startLoadingAnimation();
        this.uploadAndAnalyze(savedFilePath, Date.now());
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
      this.loadingTimer = null;
    }
  },

  async tryRecoverFaceResult(requestStartedAt, filePath) {
    const record = await recoverHistoryRecord({
      moduleNames: ['玄机面相'],
      since: requestStartedAt,
      startedAt: requestStartedAt
    });

    if (!record) {
      return false;
    }

    const imagePath = filePath || this.data.faceImage || null;
    const cachedRecord = upsertHistoryRecord({
      ...record,
      input: {
        ...(record.input || {}),
        image: imagePath,
        image_preview: imagePath
      }
    }) || record;

    this.setData({
      result: cachedRecord.result,
      faceImage: imagePath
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
            this.stopLoadingAnimation();
            this.setData({
              loading: false,
              result: data.analysis
            });
            addHistory('玄机面相', {
              image: filePath,
              image_preview: filePath
            }, data.analysis);
            return;
          }
        }

        this.stopLoadingAnimation();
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
        this.stopLoadingAnimation();
        if (!recovered) {
          wx.showToast({ title: '已等待5分钟，结果稍后可在历史查看', icon: 'none' });
        }
        this.setData({ loading: false });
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
