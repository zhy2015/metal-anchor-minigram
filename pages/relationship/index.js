// pages/relationship/index.js
Page({
  data: {
    myName: '',
    myDate: '',
    otherName: '',
    otherDate: '',
    loading: false,
    showResult: false,
    result: null
  },

  onMyDateChange(e) {
    this.setData({ myDate: e.detail.value });
  },

  onOtherDateChange(e) {
    this.setData({ otherDate: e.detail.value });
  },

  analyzeRelationship() {
    if (!this.data.myName || !this.data.myDate || !this.data.otherName || !this.data.otherDate) {
      return wx.showToast({ title: '请完善双方信息', icon: 'none' });
    }

    this.setData({ loading: true, showResult: false });

    // 模拟 API 请求
    setTimeout(() => {
      this.setData({
        loading: false,
        showResult: true,
        result: {
          score: 85,
          relationType: '灵魂伴侣 / 互补型',
          tags: ['深层共鸣', '相互成就', '沟通顺畅'],
          dynamics: '你们的关系建立在深层的理解之上。虽然性格上可能有差异，但这种差异恰好构成了完美的互补。一方的冷静可以安抚另一方的冲动，而一方的热情可以点燃另一方的灵感。',
          challenges: '虽然大方向契合，但在生活细节上可能会有摩擦。建议在处理金钱和家庭琐事时，保持更多的耐心和透明度，避免因小失大。'
        }
      });
      
      wx.pageScrollTo({ selector: '.result-card', duration: 300 });
    }, 2000);
  }
});