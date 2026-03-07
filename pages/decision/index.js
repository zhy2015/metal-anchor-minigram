// pages/decision/index.js
Page({
  data: {
    question: '',
    method: 'time', // time or number
    num1: '',
    num2: '',
    num3: '',
    loading: false,
    showResult: false,
    result: null
  },

  selectMethod(e) {
    this.setData({ method: e.currentTarget.dataset.method });
  },

  startDivination() {
    if (!this.data.question.trim()) {
      return wx.showToast({ title: '请输入决策问题', icon: 'none' });
    }
    if (this.data.method === 'number' && (!this.data.num1 || !this.data.num2 || !this.data.num3)) {
      return wx.showToast({ title: '请输入三个数字', icon: 'none' });
    }

    this.setData({ loading: true, showResult: false });

    // 模拟起卦逻辑
    setTimeout(() => {
      this.setData({
        loading: false,
        showResult: true,
        result: {
          benGua: '水火既济',
          benGuaSymbol: '☵☲',
          benGuaDesc: '水在火上，水火相交。象征事情已经成功，如同渡河成功。但也暗示盛极而衰，需防患于未然。',
          bianGua: '火水未济',
          bianGuaSymbol: '☲☵',
          bianGuaDesc: '火在水上，互不相交。象征事情尚未完成，新的循环即将开始。',
          advice: '当前的局势看似圆满，实则暗藏变数。如果你在考虑是否接受新机会，卦象建议这是一个打破现状、开启新征程的好时机，但初期可能会面临混乱，需有耐心。'
        }
      });
      
      wx.pageScrollTo({ selector: '.result-card', duration: 300 });
    }, 2000);
  }
});