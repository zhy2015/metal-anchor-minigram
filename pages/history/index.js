import { getHistory } from '../../utils/history';

Page({
  data: {
    records: [],
    showDetailModal: false,
    currentDetail: null
  },

  onShow() {
    this.loadHistory();
  },

  loadHistory() {
    const records = getHistory();
    this.setData({ records });
  },

  viewDetail(e) {
    const id = e.currentTarget.dataset.id;
    const record = this.data.records.find(r => r.id === id);
    if (record) {
      this.setData({
        currentDetail: record,
        showDetailModal: true
      });
    }
  },

  closeDetailModal() {
    this.setData({
      showDetailModal: false,
      currentDetail: null
    });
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
