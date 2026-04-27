// pages/relationship/index.js
import { addHistory, getHistoryRecord, recoverHistoryRecord } from '../../utils/history';
const { handleRechargeReturn, navigateToRecharge } = require('../../utils/pay');
const swipeBackBehavior = require('../../behaviors/swipe-back');

Page({
  behaviors: [swipeBackBehavior],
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
      const record = getHistoryRecord(options.historyId);
      if (record) {
        this.setData({
          myName: record.input.personA || record.input?.person_a_info?.name || '',
          otherName: record.input.personB || record.input?.person_b_info?.name || '',
          showResult: true,
          result: this.formatRelationshipResult(record.result, record.input)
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

  formatRelationshipResult(resultData = {}, inputData = {}) {
    if (resultData?.score || resultData?.relationType || resultData?.dynamics || resultData?.challenges) {
      return {
        tags: Array.isArray(resultData.tags) && resultData.tags.length ? resultData.tags : ['能量交汇', '深度羁绊'],
        ...resultData
      };
    }

    const compatibility = resultData?.verdict?.scores?.compatibility || 85;
    const stability = resultData?.verdict?.scores?.stability || 80;
    const avgScore = Math.floor((compatibility + stability) / 2) || 85;
    const myName = inputData.personA || inputData?.person_a_info?.name || this.data.myName;
    const otherName = inputData.personB || inputData?.person_b_info?.name || this.data.otherName;

    return {
      score: avgScore,
      relationType: resultData.title || resultData?.verdict?.assessment || '深度羁绊',
      tags: ['能量交汇', '深度羁绊'],
      dynamics: resultData.narrative || '',
      challenges: `【核心冲突】\n${resultData?.core_conflict?.description || ''}\n\n【相处建议】\n给${myName}：${resultData?.operating_manual?.for_a?.[0] || ''}\n给${otherName}：${resultData?.operating_manual?.for_b?.[0] || ''}`
    };
  },

  async tryRecoverRelationshipResult(requestStartedAt) {
    const record = await recoverHistoryRecord({
      moduleNames: ['亲密关系'],
      since: requestStartedAt,
      startedAt: requestStartedAt,
      predicate: (item) => {
        const personA = item?.input?.person_a_info?.name || '';
        const personB = item?.input?.person_b_info?.name || '';
        const dateA = item?.input?.person_a_info?.birth_info || '';
        const dateB = item?.input?.person_b_info?.birth_info || '';
        return personA === this.data.myName && personB === this.data.otherName && dateA === this.data.myDate && dateB === this.data.otherDate;
      }
    });

    if (!record) {
      return false;
    }

    this.setData({
      showResult: true,
      result: this.formatRelationshipResult(record.result, record.input)
    });

    wx.pageScrollTo({ selector: '.result-card', duration: 300 });
    return true;
  },

  analyzeRelationship() {
    if (!this.data.myName || !this.data.myDate || !this.data.otherName || !this.data.otherDate) {
      return wx.showToast({ title: '请完善双方信息', icon: 'none' });
    }

    this.setData({ loading: true, showResult: false });
    const requestStartedAt = Date.now();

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
        current_status: 'dating',
        conflict_description: '想了解我们的关系动态'
      },
      success: (res) => {
        if (res.data && res.data.success) {
          const resultObj = this.formatRelationshipResult(res.data.result || res.data.analysis);

          this.setData({
            loading: false,
            showResult: true,
            result: resultObj
          });

          addHistory('亲密关系', { personA: this.data.myName, personB: this.data.otherName }, resultObj);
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
      },
      fail: async (err) => {
        console.error(err);
        const recovered = await this.tryRecoverRelationshipResult(requestStartedAt);
        if (!recovered) {
          wx.showToast({ title: '已等待5分钟，结果稍后可在历史查看', icon: 'none' });
        }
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
