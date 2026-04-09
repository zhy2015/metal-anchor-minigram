import { getHistory } from '../../utils/history';

Page({
  data: {
    userInfo: null,
    historyData: [],
    showDetailModal: false,
    currentDetail: null,
    
    // 编辑档案相关状态
    showEditModal: false,
    userName: '',
    userGender: 'female',
    birthDateStr: '',
    dateRange: [[], [], [], []],
    dateIndex: [0, 0, 0, 0]
  },

  onShow() {
    this.loadData();
    this.initDateRange();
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
    if (!record) return;

    const moduleMap = {
      '八字命理': '/pages/bazi/index',
      '生命说明书': '/pages/bazi/index',
      '灵觉手相': '/pages/hand/index',
      '玄机面相': '/pages/face/index',
      '潜意识投射': '/pages/tarot/index',
      '梦境解码器': '/pages/dream/index',
      '决策推演': '/pages/decision/index',
      '亲密关系': '/pages/relationship/index'
    };

    const path = moduleMap[record.module];
    if (path) {
      wx.navigateTo({
        url: `${path}?historyId=${id}`
      });
    } else {
      // 兜底：如果找不到对应页面，则显示弹窗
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
    const userInfo = this.data.userInfo || {};
    this.setData({
      showEditModal: true,
      userName: userInfo.name || '',
      userGender: userInfo.gender || 'female',
      birthDateStr: userInfo.birthDateStr || ''
    });
  },

  closeEditModal() {
    this.setData({ showEditModal: false });
  },

  onNameInput(e) {
    this.setData({ userName: e.detail.value });
  },

  onGenderSelect(e) {
    this.setData({ userGender: e.currentTarget.dataset.gender });
  },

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

  onBirthDateChange(e) {
    const val = e.detail.value;
    this.setData({ dateIndex: val });
    this.updateBirthDateStr();
  },

  onBirthDateColumnChange(e) {
    // 处理大小月等逻辑
  },

  updateBirthDateStr() {
    const [y, m, d, h] = this.data.dateIndex;
    const year = parseInt(this.data.dateRange[0][y]);
    const month = parseInt(this.data.dateRange[1][m]);
    const day = parseInt(this.data.dateRange[2][d]);
    const hour = parseInt(this.data.dateRange[3][h]);

    const dateStr = `${year}年${month}月${day}日 ${hour}:00`;

    this.setData({
      birthDateStr: dateStr
    });
  },

  confirmEditInfo() {
    if (!this.data.userName) {
      return wx.showToast({ title: '请输入姓名/称呼', icon: 'none' });
    }
    if (!this.data.birthDateStr) {
      return wx.showToast({ title: '请选择出生时间', icon: 'none' });
    }

    const userInfo = {
      name: this.data.userName,
      gender: this.data.userGender,
      birthDateStr: this.data.birthDateStr
    };

    // 存储到本地
    wx.setStorageSync('user_basic_info', userInfo);

    this.setData({
      userInfo: userInfo,
      showEditModal: false
    });

    wx.showToast({
      title: '档案已保存',
      icon: 'success'
    });
  }
});