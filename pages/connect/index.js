import { getHistory } from '../../utils/history';

Page({
  data: {
    historyData: [],
    userInfo: null,
    connectResult: null,
    loading: false
  },

  onShow() {
    this.loadLocalData();
  },

  loadLocalData() {
    const history = getHistory();
    const userInfo = wx.getStorageSync('user_basic_info');
    this.setData({ 
      historyData: history,
      userInfo: userInfo 
    });
  },

  generateConnect() {
    if (!this.data.userInfo) {
      return wx.showToast({
        title: '请先完善基本信息',
        icon: 'none'
      });
    }
    
    if (this.data.historyData.length === 0) {
      return wx.showToast({
        title: '暂无测算档案，快去体验一下吧',
        icon: 'none'
      });
    }

    this.setData({ loading: true });
    
    // 模拟调用后端进行关联解读
    setTimeout(() => {
      this.setData({
        loading: false,
        connectResult: {
          title: "综合心智能量场",
          content: "基于您的近期测算（八字、面相等）以及基础信息构建：您近期的能量场处于平稳上升期。建议在接下来的决策中，多听从直觉，同时结合您的面相显示出的坚定特质，可以尝试挑战一些以往犹豫不决的领域。"
        }
      });
    }, 1500);
  }
});
