import { getHistory } from '../../utils/history';

Page({
  data: {
    userInfo: null,
    historyData: [],
    showDetailModal: false,
    currentDetail: null
  },

  onShow() {
    this.loadData();
  },

  loadData() {
    const userInfo = wx.getStorageSync('user_basic_info');
    const history = getHistory();
    this.setData({ 
      userInfo,
      historyData: history
    });
  },

  viewDetail(e) {
    const id = e.currentTarget.dataset.id;
    const record = this.data.historyData.find(r => r.id === id);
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

  editProfile() {
    // Navigate to a dedicated edit page or show a modal. 
    // For simplicity, we can tell the user to go back to home to edit, 
    // or we can implement the edit modal here as well.
    wx.showToast({
      title: '请在首页重新点击头像编辑档案',
      icon: 'none'
    });
  }
});