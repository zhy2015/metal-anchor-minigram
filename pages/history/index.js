import {
  fetchCloudHistory,
  formatHistoryDate,
  getHistory,
  mergeLocalAndCloudHistory,
  removeHistoryRecord,
  resolveHistoryTimestamp,
  setCurrentHistoryRecord,
  setHistory
} from '../../utils/history';

const DELETE_ACTION_WIDTH_RPX = 164;
const SWIPE_OPEN_THRESHOLD_RPX = 82;
const app = getApp();

Page({
  data: {
    historyData: [],
    showDetailModal: false,
    currentDetail: null,
    deleteActionWidth: 132
  },

  async onShow() {
    this.ensureSwipeMetrics();
    await Promise.resolve(
      app.loginPromise || (typeof app.ensureLoggedIn === 'function' ? app.ensureLoggedIn() : null)
    ).catch((error) => {
      console.warn('History page login bootstrap failed:', error);
    });
    await this.loadHistory();
  },

  ensureSwipeMetrics() {
    if (this.deleteActionWidthPx) return;

    const systemInfo = wx.getSystemInfoSync();
    const toPx = (rpx) => (systemInfo.windowWidth * rpx) / 750;

    this.deleteActionWidthPx = toPx(DELETE_ACTION_WIDTH_RPX);
    this.swipeOpenThresholdPx = toPx(SWIPE_OPEN_THRESHOLD_RPX);

    this.setData({
      deleteActionWidth: this.deleteActionWidthPx
    });
  },

  normalizeHistory(records) {
    return (records || []).map((item) => ({
      ...item,
      swipeX: 0,
      swipeOpen: false,
      swipeTransition: true
    }));
  },

  decorateHistoryRecords(records = []) {
    return (records || []).map((item) => ({
      ...item,
      dateStr: formatHistoryDate(item)
    }));
  },

  async loadHistory() {
    const localHistory = this.decorateHistoryRecords(getHistory());
    const records = [...localHistory];
    records.sort((left, right) => (resolveHistoryTimestamp(right) || 0) - (resolveHistoryTimestamp(left) || 0));
    this.setData({
      historyData: this.normalizeHistory(records)
    });

    try {
      const cloudHistory = this.decorateHistoryRecords(await fetchCloudHistory({ limit: 100 }));
      const mergedHistory = this.decorateHistoryRecords(
        mergeLocalAndCloudHistory(localHistory, cloudHistory)
      );
      this.setData({
        historyData: this.normalizeHistory(mergedHistory)
      });
      setHistory(mergedHistory.map(({ swipeX, swipeOpen, swipeTransition, ...item }) => item));
    } catch (error) {
      console.warn('Failed to fetch cloud history on history page:', error);
    }
  },

  updateHistorySwipes(targetId, nextX) {
    this.ensureSwipeMetrics();
    const normalizedTargetId = String(targetId);
    const limitedX = Math.max(-this.deleteActionWidthPx, Math.min(0, Number(nextX) || 0));
    const historyData = this.data.historyData.map((item) => ({
      ...item,
      swipeX: String(item.id) === normalizedTargetId ? limitedX : 0,
      swipeOpen: String(item.id) === normalizedTargetId ? limitedX <= -this.swipeOpenThresholdPx : false,
      swipeTransition: true
    }));

    this.setData({ historyData });
  },

  onRecordTouchStart(e) {
    this.ensureSwipeMetrics();
    const id = String(e.currentTarget.dataset.id || '');
    const touch = e.touches && e.touches[0];
    if (!id || !touch) return;

    const currentItem = this.data.historyData.find((item) => String(item.id) === id);
    if (!currentItem) return;

    this.activeSwipe = {
      id,
      startX: touch.pageX,
      startY: touch.pageY,
      initialX: currentItem.swipeX || 0,
      mode: 'pending'
    };

    if (currentItem.swipeOpen) {
      this.updateHistorySwipes(id, currentItem.swipeX || 0);
      return;
    }

    const historyData = this.data.historyData.map((item) => ({
      ...item,
      swipeX: String(item.id) === id ? (item.swipeX || 0) : 0,
      swipeOpen: String(item.id) === id ? !!item.swipeOpen : false,
      swipeTransition: false
    }));
    this.setData({ historyData });
  },

  onRecordTouchMove(e) {
    if (!this.activeSwipe) return;
    const touch = e.touches && e.touches[0];
    if (!touch) return;

    const deltaX = touch.pageX - this.activeSwipe.startX;
    const deltaY = touch.pageY - this.activeSwipe.startY;

    if (this.activeSwipe.mode === 'pending') {
      if (Math.abs(deltaX) < 8 && Math.abs(deltaY) < 8) {
        return;
      }

      if (Math.abs(deltaX) > Math.abs(deltaY)) {
        this.activeSwipe.mode = 'horizontal';
      } else {
        this.activeSwipe.mode = 'vertical';
        return;
      }
    }

    if (this.activeSwipe.mode !== 'horizontal') {
      return;
    }

    const nextX = Math.max(
      -this.deleteActionWidthPx,
      Math.min(0, this.activeSwipe.initialX + deltaX)
    );
    const id = this.activeSwipe.id;

    const historyData = this.data.historyData.map((item) => ({
      ...item,
      swipeX: String(item.id) === id ? nextX : 0,
      swipeOpen: false,
      swipeTransition: false
    }));
    this.setData({ historyData });
  },

  onRecordTouchEnd() {
    if (!this.activeSwipe) return;

    const { id, mode } = this.activeSwipe;
    this.activeSwipe = null;

    if (mode !== 'horizontal') {
      this.setData({
        historyData: this.data.historyData.map((item) => ({
          ...item,
          swipeTransition: true
        }))
      });
      return;
    }

    const currentItem = this.data.historyData.find((item) => String(item.id) === id);
    if (!currentItem) return;

    const shouldOpen = currentItem.swipeX <= -this.swipeOpenThresholdPx;
    this.updateHistorySwipes(id, shouldOpen ? -this.deleteActionWidthPx : 0);
  },

  viewDetail(e) {
    const id = String(e.currentTarget.dataset.id || '');
    const record = this.data.historyData.find((item) => String(item.id) === id);
    if (!record) return;
    if (record.swipeOpen) {
      this.updateHistorySwipes(id, 0);
      return;
    }

    const moduleMap = {
      '八字命理': '/pages/bazi/index',
      '生命说明书': '/pages/bazi/index',
      '每日一算': '/pages/daily-anchor/index',
      '灵觉手相': '/pages/hand/index',
      '玄机面相': '/pages/face/index',
      '潜意识投射': '/pages/tarot/index',
      '梦境解码器': '/pages/dream/index',
      '决策推演': '/pages/decision/index',
      '亲密关系': '/pages/relationship/index'
    };

    const path = moduleMap[record.module];
    if (path) {
      setCurrentHistoryRecord(record);
      wx.navigateTo({
        url: `${path}?historyId=${id}`
      });
      return;
    }

    this.setData({
      currentDetail: record,
      showDetailModal: true
    });
  },

  closeDetailModal() {
    this.setData({
      showDetailModal: false,
      currentDetail: null
    });
  },

  deleteHistory(e) {
    const id = String(e.currentTarget.dataset.id || '');
    if (!id) return;

    this.requestDeleteHistory(id);
  },

  requestDeleteHistory(id) {
    const normalizedId = String(id);
    const record = this.data.historyData.find((item) => String(item.id) === normalizedId);

    wx.showModal({
      title: '确认删除',
      content: '确定要删除这条测算历史吗？',
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '删除中...' });
          if (record && record.source === 'cloud') {
            wx.request({
              url: `${app.globalData.baseUrl}/api/history/${encodeURIComponent(normalizedId)}`,
              method: 'DELETE',
              header: app.buildHeaders(),
              success: (apiRes) => {
                if (apiRes.statusCode === 200 && apiRes.data && apiRes.data.success) {
                  this.removeHistoryFromList(normalizedId);
                  return;
                }
                if (apiRes.statusCode === 404) {
                  this.removeHistoryFromList(normalizedId);
                  return;
                }
                wx.showToast({ title: '鍒犻櫎澶辫触锛岃绋嶅悗閲嶈瘯', icon: 'none' });
              },
              fail: () => {
                wx.showToast({ title: '鍒犻櫎澶辫触锛岃绋嶅悗閲嶈瘯', icon: 'none' });
              },
              complete: () => {
                wx.hideLoading();
                this.updateHistorySwipes(normalizedId, 0);
              }
            });
            return;
          }

          this.removeHistoryFromList(normalizedId);
          wx.hideLoading();
        } else {
          this.updateHistorySwipes(normalizedId, 0);
        }
      }
    });
  },

  removeHistoryFromList(id) {
    const normalizedId = String(id);
    const newData = this.data.historyData.filter((item) => String(item.id) !== normalizedId);
    this.setData({ historyData: newData });

    removeHistoryRecord(normalizedId);

    wx.showToast({ title: '已删除', icon: 'success' });
  }
});
