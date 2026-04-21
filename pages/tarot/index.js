// pages/tarot/index.js
const tarotData = [
  // 大阿尔卡纳 (22张) - 简化示例
  { name: "愚者", icon: "🃏" }, { name: "魔术师", icon: "🎩" }, { name: "女祭司", icon: "🌙" },
  { name: "皇后", icon: "👑" }, { name: "皇帝", icon: "⚔️" }, { name: "教皇", icon: "📿" },
  { name: "恋人", icon: "💕" }, { name: "战车", icon: "🏛️" }, { name: "力量", icon: "🦁" },
  { name: "隐者", icon: "🏔️" }, { name: "命运之轮", icon: "☸️" }, { name: "正义", icon: "⚖️" },
  { name: "倒吊人", icon: "🙃" }, { name: "死神", icon: "💀" }, { name: "节制", icon: "🏺" },
  { name: "恶魔", icon: "😈" }, { name: "塔", icon: "🗼" }, { name: "星星", icon: "⭐" },
  { name: "月亮", icon: "🌙" }, { name: "太阳", icon: "☀️" }, { name: "审判", icon: "📯" },
  { name: "世界", icon: "🌍" }
  // ... 可以继续补充小阿尔卡纳
];

import { addHistory } from '../../utils/history';
const { handleRechargeReturn, navigateToRecharge } = require('../../utils/pay');

Page({
  data: {
    question: '',
    drawnCards: [],
    allRevealed: false,
    loading: false,
    showResult: false,
    analysisResult: []
  },

  onLoad(options) {
    this.resetCards();
    if (options && options.historyId) {
      const history = wx.getStorageSync('history_records') || [];
      const record = history.find(r => r.id === options.historyId);
      if (record) {
        // mock drawn cards from record.input.cards (string like "愚者正位, 魔术师逆位")
        const cardsArr = (record.input.cards || "").split(",").map(c => c.trim());
        const mockDrawn = cardsArr.map((c, idx) => {
          return {
            name: c.replace(/(正位|逆位)/, ''),
            position: c.includes('逆位') ? '逆位' : '正位',
            revealed: true,
            positionLabel: ['过去/根源', '现在/课题', '未来/方向'][idx] || ''
          }
        });
        this.setData({
          question: record.input.question || '',
          drawnCards: mockDrawn.length ? mockDrawn : this.data.drawnCards,
          allRevealed: mockDrawn.length > 0,
          showResult: true,
          analysisResult: record.result
        });
      }
    }
  },

  onShow() {
    handleRechargeReturn();
  },

  // 重置状态
  resetCards() {
    const initCards = [
      { revealed: false, positionLabel: '过去/根源' },
      { revealed: false, positionLabel: '现在/课题' },
      { revealed: false, positionLabel: '未来/方向' }
    ];
    this.setData({
      drawnCards: initCards,
      allRevealed: false,
      showResult: false,
      analysisResult: []
    });
  },

  // 抽取单张牌
  drawSingleCard(e) {
    const index = e.currentTarget.dataset.index;
    const cards = this.data.drawnCards;
    
    // 如果已经翻开，不做操作
    if (cards[index].revealed) return;

    // 随机抽牌
    const cardIndex = Math.floor(Math.random() * tarotData.length);
    const isReversed = Math.random() < 0.3; // 30% 逆位
    const cardInfo = tarotData[cardIndex];

    const newCard = {
      ...cardInfo,
      revealed: true,
      reversed: isReversed,
      position: isReversed ? '逆位' : '正位',
      positionLabel: cards[index].positionLabel
    };

    // 更新数据
    const newDrawnCards = [...cards];
    newDrawnCards[index] = newCard;
    
    // 检查是否全部翻开
    const allRevealed = newDrawnCards.every(c => c.revealed);

    this.setData({
      drawnCards: newDrawnCards,
      allRevealed: allRevealed
    });
  },

  // 一键抽取
  drawAllCards() {
    if (this.data.allRevealed) return;
    
    // 依次触发翻牌，模拟动画间隔
    for (let i = 0; i < 3; i++) {
      if (!this.data.drawnCards[i].revealed) {
        setTimeout(() => {
          this.drawSingleCard({ currentTarget: { dataset: { index: i } } });
        }, i * 300);
      }
    }
  },

  // 开始解读
  analyzeProjection() {
    if (!this.data.allRevealed) return;
    
    this.setData({ loading: true });
    
    const app = getApp();
    const cards = this.data.drawnCards.map(c => `${c.name}${c.position}`);
    
    wx.request({
      url: `${app.globalData.baseUrl}/api/tarot`,
      method: 'POST',
      header: app.buildHeaders(),
      data: {
        question: this.data.question || "请为我做一次潜意识投射解读",
        cards: cards,
        spread_type: "past_present_future"
      },
      success: (res) => {
        if (res.data && res.data.success) {
          const resultData = res.data.result || res.data.analysis;
          
          const formattedResult = [
            {
              title: '🔮 ' + resultData.title,
              content: resultData.narrative
            }
          ];
          
          // 添加单张牌解析
          resultData.card_insights.forEach((insight, idx) => {
            formattedResult.push({
              title: `🎴 第 ${idx + 1} 张：${insight.card}`,
              content: `【心理投射】${insight.projection}\n【阴影面】${insight.shadow}\n【原型】${insight.archetype || '无'}`
            });
          });
          
          // 添加冲突与建议
          formattedResult.push({
            title: '⚠️ 核心冲突',
            content: resultData.core_conflict
          });
          
          formattedResult.push({
            title: '💡 行动建议',
            content: resultData.actionable_advice.join('\n')
          });
          
          if (resultData.psychological_note) {
            formattedResult.push({
              title: '🧠 心理学洞察',
              content: resultData.psychological_note
            });
          }

          this.setData({
            loading: false,
            showResult: true,
            analysisResult: formattedResult
          });
          
          addHistory('潜意识投射', { question: this.data.question || "请为我做一次潜意识投射解读", cards: cards.join(', ') }, formattedResult);

          wx.pageScrollTo({ selector: '.result-card', duration: 300 });
        } else {
          if (res.statusCode === 402) {
             wx.showModal({
                title: '灵石不足',
                content: res.data.detail || '灵石余额不足，请先充值。',
                confirmText: '去充值',
                cancelText: '再看看',
                success: (modalRes) => {
                  if (modalRes.confirm) {
                    navigateToRecharge({
                      entry: 'tarot_insufficient',
                      moduleId: 'tarot',
                      moduleName: '潜意识投射'
                    }).catch((error) => {
                      console.error('Failed to navigate to recharge page:', error);
                      wx.showToast({ title: '打开聚灵阵失败', icon: 'none' });
                    });
                  }
                }
             });
          } else {
             wx.showToast({ title: res.data?.message || res.data?.detail || '解读失败', icon: 'none' });
          }
          this.setData({ loading: false });
        }
      },
      fail: (err) => {
        console.error(err);
        wx.showToast({ title: '网络请求失败', icon: 'none' });
        this.setData({ loading: false });
      }
    });
  },

  onShareAppMessage() {
    return {
      title: '塔罗牌占卜 - 潜意识投射',
      path: '/pages/tarot/index'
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
