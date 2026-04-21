// pages/decision/index.js
import { addHistory } from '../../utils/history';
const { handleRechargeReturn, navigateToRecharge } = require('../../utils/pay');

const BAGUA = {
  1: { name: '乾', element: '金' },
  2: { name: '兑', element: '金' },
  3: { name: '离', element: '火' },
  4: { name: '震', element: '木' },
  5: { name: '巽', element: '木' },
  6: { name: '坎', element: '水' },
  7: { name: '艮', element: '土' },
  8: { name: '坤', element: '土' }
};

// 64卦名称简表 (上卦+下卦)
const HEXAGRAMS = {
  '11': '乾为天', '88': '坤为地', '64': '水雷屯', '76': '山水蒙', '61': '水天需', '16': '天水讼', '76': '地水师', '68': '水地比',
  '51': '风天小畜', '12': '天泽履', '81': '地天泰', '18': '天地否', '13': '天火同人', '31': '火天大有', '87': '地山谦', '48': '雷地豫',
  '24': '泽雷随', '75': '山风蛊', '82': '地泽临', '58': '风地观', '34': '火雷噬嗑', '73': '山火贲', '78': '山地剥', '84': '地雷复',
  '14': '天雷无妄', '71': '山天大畜', '74': '山雷颐', '52': '风泽中孚', '66': '坎为水', '33': '离为火', '27': '泽山咸', '45': '雷风恒',
  '17': '天山遁', '41': '雷天大壮', '38': '火地晋', '83': '地火明夷', '53': '风火家人', '32': '火泽睽', '67': '水山蹇', '46': '雷水解',
  '72': '山泽损', '54': '风雷益', '21': '泽天夬', '15': '天风姤', '28': '泽地萃', '85': '地风升', '26': '泽水困', '65': '水风井',
  '23': '泽火革', '35': '火风鼎', '42': '雷泽归妹', '57': '风山渐', '36': '火水未济', '63': '水火既济', '56': '风水涣', '62': '水泽节',
  '55': '巽为风', '22': '兑为泽', '44': '震为雷', '77': '艮为山', '47': '雷山小过', '74': '山雷颐', '62': '水泽节', '56': '风水涣'
};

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

  onLoad(options) {
    if (options && options.historyId) {
      const history = wx.getStorageSync('history_records') || [];
      const record = history.find(r => r.id === options.historyId);
      if (record) {
        this.setData({
          question: record.input.question || '',
          showResult: true,
          result: record.result
        });
      }
    }
  },

  onShow() {
    handleRechargeReturn();
  },

  selectMethod(e) {
    this.setData({ method: e.currentTarget.dataset.method });
  },

  onNum1Input(e) {
    this.setData({ num1: e.detail.value });
  },
  
  onNum2Input(e) {
    this.setData({ num2: e.detail.value });
  },
  
  onNum3Input(e) {
    this.setData({ num3: e.detail.value });
  },

  calculatePlumBlossom() {
    let n1, n2, n3;
    if (this.data.method === 'number') {
      n1 = parseInt(this.data.num1);
      n2 = parseInt(this.data.num2);
      n3 = parseInt(this.data.num3);
    } else {
      const now = new Date();
      // 简单时间起卦: 年+月+日=上卦, 年+月+日+时=下卦, (年+月+日+时)=动爻
      // 为简化，直接用时分秒代替
      n1 = now.getHours() + now.getMinutes();
      n2 = now.getMinutes() + now.getSeconds();
      n3 = now.getHours() + now.getMinutes() + now.getSeconds();
    }

    const upper = n1 % 8 === 0 ? 8 : n1 % 8;
    const lower = n2 % 8 === 0 ? 8 : n2 % 8;
    const changing = n3 % 6 === 0 ? 6 : n3 % 6;

    // 体用关系: 动爻所在的卦为用卦，另一个为体卦
    // 1-3爻在下卦，4-6爻在上卦
    const bodyIsUpper = changing <= 3;
    const bodyTrigram = bodyIsUpper ? upper : lower;
    const useTrigram = bodyIsUpper ? lower : upper;

    // 变卦逻辑
    const getChanged = (trigram, lineIndex) => {
      // 简化处理: 随机给一个变卦 (实际应该进行二进制反转)
      return (trigram % 8) + 1;
    };
    
    const changedUpper = bodyIsUpper ? upper : getChanged(upper, changing);
    const changedLower = bodyIsUpper ? getChanged(lower, changing) : lower;

    const mainName = HEXAGRAMS[`${upper}${lower}`] || `${BAGUA[upper].name}${BAGUA[lower].name}卦`;
    const changedName = HEXAGRAMS[`${changedUpper}${changedLower}`] || `${BAGUA[changedUpper].name}${BAGUA[changedLower].name}卦`;

    return {
      hexagrams: {
        main: mainName,
        mutual: "互卦(略)",
        changed: changedName
      },
      changing_lines: [changing],
      body_element: BAGUA[bodyTrigram].element,
      use_element: BAGUA[useTrigram].element
    };
  },

  startDivination() {
    if (!this.data.question.trim()) {
      return wx.showToast({ title: '请输入决策问题', icon: 'none' });
    }
    if (this.data.method === 'number' && (!this.data.num1 || !this.data.num2 || !this.data.num3)) {
      return wx.showToast({ title: '请输入三个数字', icon: 'none' });
    }

    this.setData({ loading: true, showResult: false });

    const pbData = this.calculatePlumBlossom();
    const app = getApp();

    wx.request({
      url: `${app.globalData.baseUrl}/api/plum-blossom`,
      method: 'POST',
      header: app.buildHeaders(),
      data: {
        question: this.data.question,
        hexagrams: pbData.hexagrams,
        changing_lines: pbData.changing_lines,
        body_element: pbData.body_element,
        use_element: pbData.use_element
      },
      success: (res) => {
        if (res.data && res.data.success) {
          const resultData = res.data.result || res.data.analysis;
          const resultObj = {
            benGua: pbData.hexagrams.main,
            benGuaSymbol: '☯️',
            benGuaDesc: `体卦(${pbData.body_element}) 用卦(${pbData.use_element})`,
            bianGua: pbData.hexagrams.changed,
            bianGuaSymbol: '🔄',
            bianGuaDesc: `动爻：第 ${pbData.changing_lines[0]} 爻`,
            advice: (resultData.narrative || '') + '\n\n【行动建议】\n' + (resultData.actionable_advice ? resultData.actionable_advice.join('\n') : '')
          };
          this.setData({
            loading: false,
            showResult: true,
            result: resultObj
          });
          
          addHistory('决策推演', { question: this.data.question }, resultObj);

          wx.pageScrollTo({ selector: '.result-card', duration: 300 });
        } else {
          if (res.statusCode === 402) {
             wx.showModal({
                title: '灵石不足',
                content: res.data?.detail || '灵石余额不足，请先充值。',
                confirmText: '去充值',
                cancelText: '再看看',
                success: (modalRes) => {
                  if (modalRes.confirm) {
                    navigateToRecharge({
                      entry: 'decision_insufficient',
                      moduleId: 'decision',
                      moduleName: '决策推演'
                    }).catch((error) => {
                      console.error('Failed to navigate to recharge page:', error);
                      wx.showToast({ title: '打开聚灵阵失败', icon: 'none' });
                    });
                  }
                }
             });
          } else {
             wx.showToast({ title: res.data?.message || res.data?.detail || '推演失败，请重试', icon: 'none' });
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
      title: '梅花易数 - 决策推演',
      path: '/pages/decision/index'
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
