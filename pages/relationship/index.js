// pages/relationship/index.js
import { addHistory } from '../../utils/history';
const { handleRechargeReturn, navigateToRecharge } = require('../../utils/pay');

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

  onLoad(options) {
    if (options && options.historyId) {
      const history = wx.getStorageSync('history_records') || [];
      const record = history.find(r => r.id === options.historyId);
      if (record) {
        this.setData({
          myName: record.input.personA || '',
          otherName: record.input.personB || '',
          showResult: true,
          result: record.result
        });
      }
    }
  },

  onShow() {
    handleRechargeReturn();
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

    const app = getApp();
    wx.request({
      url: `${app.globalData.baseUrl}/api/marriage`,
      method: 'POST',
      header: app.buildHeaders(),
      data: {
        person_a_info: {
          name: this.data.myName,
          birth_info: this.data.myDate
        },
        person_b_info: {
          name: this.data.otherName,
          birth_info: this.data.otherDate
        },
        current_status: "dating", // 默认
        conflict_description: "想了解我们的关系动态"
      },
      success: (res) => {
        if (res.data && res.data.success) {
          const resultData = res.data.result || res.data.analysis;
          const avgScore = Math.floor((resultData.verdict?.scores?.compatibility || 85 + resultData.verdict?.scores?.stability || 80) / 2) || 85;
          
          const resultObj = {
            score: avgScore,
            relationType: resultData.title || resultData.verdict?.assessment || '深度羁绊',
            tags: ['能量交汇', '深度羁绊'],
            dynamics: resultData.narrative || '',
            challenges: `【核心冲突】\n${resultData.core_conflict?.description || ''}\n\n【相处建议】\n给${this.data.myName}：${resultData.operating_manual?.for_a?.[0] || ''}\n给${this.data.otherName}：${resultData.operating_manual?.for_b?.[0] || ''}`
          };

          this.setData({
            loading: false,
            showResult: true,
            result: resultObj
          });
          
          addHistory('亲密关系', { personA: this.data.myName, personB: this.data.otherName }, resultObj);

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
                      entry: 'relationship_insufficient',
                      moduleId: 'relationship',
                      moduleName: '亲密关系'
                    }).catch((error) => {
                      console.error('Failed to navigate to recharge page:', error);
                      wx.showToast({ title: '打开聚灵阵失败', icon: 'none' });
                    });
                  }
                }
             });
          } else {
             wx.showToast({ title: res.data.message || res.data.detail || '推演失败，请重试', icon: 'none' });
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
      title: '亲密关系动力学分析',
      path: '/pages/relationship/index'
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
