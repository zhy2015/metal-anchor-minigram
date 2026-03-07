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

Page({
  data: {
    question: '',
    drawnCards: [],
    allRevealed: false,
    loading: false,
    showResult: false,
    analysisResult: []
  },

  onLoad() {
    this.resetCards();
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

  // 开始解读 (Mock)
  analyzeProjection() {
    if (!this.data.allRevealed) return;
    
    this.setData({ loading: true });
    
    // 模拟 API 请求
    setTimeout(() => {
      const cards = this.data.drawnCards;
      const result = [
        {
          title: `1. 过去/根源：${cards[0].name} (${cards[0].position})`,
          content: `这张牌象征着你潜意识深处的出发点。${cards[0].position === '逆位' ? '逆位暗示着某种被压抑的能量或未解决的过去课题。' : '正位代表着清晰的起点和显化的力量。'} 它揭示了你当前困惑的根源可能源于...`
        },
        {
          title: `2. 现在/课题：${cards[1].name} (${cards[1].position})`,
          content: `这是你当前正在经历的核心挑战。${cards[1].name} 提醒你需要关注当下的...`
        },
        {
          title: `3. 未来/方向：${cards[2].name} (${cards[2].position})`,
          content: `如果保持当前的状态，这是最可能的演变方向。建议你...`
        },
        {
          title: '💡 综合指引',
          content: '这是一次关于自我认知的深刻对话。请记住，塔罗不是预言，而是镜子。你的意识改变，未来也会随之改变。'
        }
      ];

      this.setData({
        loading: false,
        showResult: true,
        analysisResult: result
      });

      wx.pageScrollTo({ selector: '.result-card', duration: 300 });
    }, 2000);
  }
});