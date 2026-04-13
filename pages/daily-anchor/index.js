// pages/daily-anchor/index.js
const app = getApp();

Page({
  data: {
    dateTimeArray: [],
    dateTime: [],
    loading: false,
    showResult: false,
    result: {
      energy_index: 0,
      core_keyword: '待检测',
      narrative: '',
      do_advice: '',
      dont_advice: '',
      lucky_anchor: ''
    }
  },

  onLoad: function (options) {
    this._initDateTimePicker();
    
    // 尝试获取上次保存的日期
    const savedBirth = wx.getStorageSync('user_birth_info');
    if (savedBirth) {
      this.setData({
        dateTime: savedBirth
      });
    }
  },

  _initDateTimePicker() {
    // 简单的日期时间选择器初始化
    const years = [], months = [], days = [], hours = [], minutes = [];
    const now = new Date();
    
    for (let i = 1900; i <= now.getFullYear(); i++) years.push(i + '年');
    for (let i = 1; i <= 12; i++) months.push(i + '月');
    for (let i = 1; i <= 31; i++) days.push(i + '日');
    for (let i = 0; i <= 23; i++) hours.push(i + '时');
    for (let i = 0; i <= 59; i++) minutes.push(i + '分');

    // 默认选中 1990-01-01 12:00
    this.setData({
      dateTimeArray: [years, months, days, hours, minutes],
      dateTime: [90, 0, 0, 12, 0] // 索引值
    });
  },

  changeDateTime(e) {
    this.setData({ dateTime: e.detail.value });
    wx.setStorageSync('user_birth_info', e.detail.value);
  },

  changeDateTimeColumn(e) {
    const { column, value } = e.detail;
    const { dateTime } = this.data;
    dateTime[column] = value;
    this.setData({ dateTime });
  },

  async analyzeDaily() {
    this.setData({ loading: true, showResult: false });

    // 格式化日期
    const { dateTimeArray, dateTime } = this.data;
    const year = dateTimeArray[0][dateTime[0]].replace('年', '');
    const month = dateTimeArray[1][dateTime[1]].replace('月', '');
    const day = dateTimeArray[2][dateTime[2]].replace('日', '');
    const hour = dateTimeArray[3][dateTime[3]].replace('时', '');
    const minute = dateTimeArray[4][dateTime[4]].replace('分', '');

    const birthInfo = `${year}年${month}月${day}日 ${hour}:${minute}`;
    
    // 获取今日日期 YYYY-MM-DD
    const now = new Date();
    const clientDate = `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}-${now.getDate().toString().padStart(2, '0')}`;

    try {
      // 模拟请求 (实际应调用 wx.request)
      const res = await new Promise((resolve, reject) => {
        wx.request({
          url: `${app.globalData.baseUrl}/api/daily-anchor`,
          method: 'POST',
          header: app.buildHeaders(),
          data: {
            birth_info: birthInfo,
            client_date: clientDate
          },
          success: resolve,
          fail: reject
        });
      });

      if (res.statusCode === 200 && res.data.success) {
        this.setData({
          result: res.data.result,
          showResult: true
        });
      } else {
        wx.showToast({ title: '分析失败，请重试', icon: 'none' });
      }

    } catch (error) {
      console.error(error);
      wx.showToast({ title: '网络请求错误', icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  },

  onShareAppMessage() {
    return {
      title: '我的每日心智锚点',
      path: '/pages/daily-anchor/index'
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
