// pages/tarot/index.js
import { addHistory, getHistoryRecord, recoverHistoryRecord } from '../../utils/history';
const { handleRechargeReturn, navigateToRecharge } = require('../../utils/pay');
const swipeBackBehavior = require('../../behaviors/swipe-back');

const tarotData = [
  { name: '愚者', icon: '🃏' }, { name: '魔术师', icon: '🎭' }, { name: '女祭司', icon: '🔮' },
  { name: '皇后', icon: '👑' }, { name: '皇帝', icon: '⚔️' }, { name: '教皇', icon: '📿' },
  { name: '恋人', icon: '💞' }, { name: '战车', icon: '🏎️' }, { name: '力量', icon: '🦁' },
  { name: '隐者', icon: '🕯️' }, { name: '命运之轮', icon: '☸️' }, { name: '正义', icon: '⚖️' },
  { name: '倒吊人', icon: '🙃' }, { name: '死神', icon: '🃃' }, { name: '节制', icon: '🏵️' },
  { name: '恶魔', icon: '😈' }, { name: '塔', icon: '🗼' }, { name: '星星', icon: '🌟' },
  { name: '月亮', icon: '🌙' }, { name: '太阳', icon: '☀️' }, { name: '审判', icon: '📨' },
  { name: '世界', icon: '🌏' }
];

Page({
  behaviors: [swipeBackBehavior],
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
      const record = getHistoryRecord(options.historyId);
      if (record) {
        const rawCards = record?.input?.cards;
        const cardsArr = (Array.isArray(rawCards) ? rawCards : String(rawCards || '').split(','))
          .map((card) => String(card || '').trim())
          .filter(Boolean);
        const mockDrawn = cardsArr.map((card, index) => ({
          name: card.replace(/(正位|逆位)/, ''),
          position: card.includes('逆位') ? '逆位' : '正位',
          revealed: true,
          positionLabel: ['过去/根源', '现在/课题', '未来/方向'][index] || ''
        }));
        this.setData({
          question: record.input.question || '',
          drawnCards: mockDrawn.length ? mockDrawn : this.data.drawnCards,
          allRevealed: mockDrawn.length > 0,
          showResult: true,
          analysisResult: this.formatTarotResult(record.result)
        });
      }
    }
  },

  onShow() {
    handleRechargeReturn();
  },

  resetCards() {
    this.setData({
      drawnCards: [
        { revealed: false, positionLabel: '过去/根源' },
        { revealed: false, positionLabel: '现在/课题' },
        { revealed: false, positionLabel: '未来/方向' }
      ],
      allRevealed: false,
      showResult: false,
      analysisResult: []
    });
  },

  drawSingleCard(e) {
    const index = e.currentTarget.dataset.index;
    const cards = this.data.drawnCards;
    if (cards[index].revealed) return;

    const cardIndex = Math.floor(Math.random() * tarotData.length);
    const isReversed = Math.random() < 0.3;
    const cardInfo = tarotData[cardIndex];

    const newDrawnCards = [...cards];
    newDrawnCards[index] = {
      ...cardInfo,
      revealed: true,
      reversed: isReversed,
      position: isReversed ? '逆位' : '正位',
      positionLabel: cards[index].positionLabel
    };

    this.setData({
      drawnCards: newDrawnCards,
      allRevealed: newDrawnCards.every((card) => card.revealed)
    });
  },

  drawAllCards() {
    if (this.data.allRevealed) return;
    for (let i = 0; i < 3; i += 1) {
      if (!this.data.drawnCards[i].revealed) {
        setTimeout(() => {
          this.drawSingleCard({ currentTarget: { dataset: { index: i } } });
        }, i * 300);
      }
    }
  },

  formatTarotResult(resultData = {}) {
    if (Array.isArray(resultData)) {
      return resultData;
    }

    if (typeof resultData === 'string') {
      return [{
        title: '🔭 潜意识投射',
        content: resultData
      }];
    }

    const formattedResult = [
      {
        title: `🔭 ${resultData.title || '潜意识投射'}`,
        content: resultData.narrative || ''
      }
    ];

    (resultData.card_insights || []).forEach((insight, index) => {
      formattedResult.push({
        title: `🃏 第${index + 1}张：${insight.card}`,
        content: `【心理投射】${insight.projection}\n【阴影面】${insight.shadow}\n【原型】${insight.archetype || '无'}`
      });
    });

    if (resultData.core_conflict) {
      formattedResult.push({
        title: '⚡ 核心冲突',
        content: resultData.core_conflict
      });
    }

    if (Array.isArray(resultData.actionable_advice)) {
      formattedResult.push({
        title: '🕯 行动建议',
        content: resultData.actionable_advice.join('\n')
      });
    }

    if (resultData.psychological_note) {
      formattedResult.push({
        title: '🧠 心理学洞察',
        content: resultData.psychological_note
      });
    }

    return formattedResult;
  },

  async tryRecoverTarotResult(question, cards, requestStartedAt) {
    const record = await recoverHistoryRecord({
      moduleNames: ['潜意识投射'],
      since: requestStartedAt,
      startedAt: requestStartedAt,
      predicate: (item) => {
        const historyCards = Array.isArray(item?.input?.cards) ? item.input.cards.join(', ') : item?.input?.cards || '';
        return (item?.input?.question || '') === question && historyCards === cards.join(', ');
      }
    });

    if (!record) {
      return false;
    }

    this.setData({
      showResult: true,
      analysisResult: this.formatTarotResult(record.result)
    });

    wx.pageScrollTo({ selector: '.result-card', duration: 300 });
    return true;
  },

  analyzeProjection() {
    if (!this.data.allRevealed) return;

    this.setData({ loading: true });
    const app = getApp();
    const question = this.data.question || '请为我做一次潜意识投射解读';
    const cards = this.data.drawnCards.map((card) => `${card.name}${card.position}`);
    const requestStartedAt = Date.now();

    wx.request({
      url: `${app.globalData.baseUrl}/api/tarot`,
      method: 'POST',
      header: app.buildHeaders(),
      data: {
        question,
        cards,
        spread_type: 'past_present_future'
      },
      success: (res) => {
        if (res.data && res.data.success) {
          const formattedResult = this.formatTarotResult(res.data.result || res.data.analysis);

          this.setData({
            loading: false,
            showResult: true,
            analysisResult: formattedResult
          });

          addHistory('潜意识投射', { question, cards: cards.join(', ') }, formattedResult);
          wx.pageScrollTo({ selector: '.result-card', duration: 300 });
          return;
        }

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
      },
      fail: async (err) => {
        console.error(err);
        const recovered = await this.tryRecoverTarotResult(question, cards, requestStartedAt);
        if (!recovered) {
          wx.showToast({ title: '已等待5分钟，结果稍后可在历史查看', icon: 'none' });
        }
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
