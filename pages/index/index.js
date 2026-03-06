// pages/index/index.js
const app = getApp();

Page({
  data: {
    currentDate: '',
    displayEnergy: 0,
    dailyData: {
      energy_index: 0,
      core_keyword: '加载中...',
      do_advice: '...',
      dont_advice: '...',
      lucky_anchor: '...'
    },
    loading: false
  },

  onLoad() {
    this.updateDate();
    this.fetchDailyAnchor();
  },

  updateDate() {
    const now = new Date();
    const month = now.getMonth() + 1;
    const day = now.getDate();
    this.setData({
      currentDate: `${month}月${day}日`
    });
  },

  async fetchDailyAnchor() {
    this.setData({ loading: true });
    
    // 尝试从本地缓存获取出生信息
    // 如果没有，则使用默认值或提示用户设置（这里简化处理，使用默认值演示）
    let birthInfo = wx.getStorageSync('user_birth_info');
    if (!birthInfo) {
      // 默认：1990年1月1日 12:00
      birthInfo = "1990年1月1日 12:00"; 
    } else if (Array.isArray(birthInfo)) {
      // 如果是 index.js 中保存的数组格式 [yearIdx, monthIdx, ...] 需要转换
      // 这里暂且假设已经有格式化好的字符串，或者在真实逻辑中处理
      // 为演示方便，这里直接 mock 数据请求
    }

    // 获取今日日期 YYYY-MM-DD
    const now = new Date();
    const clientDate = `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}-${now.getDate().toString().padStart(2, '0')}`;

    try {
      // 调用后端 API
      const res = await new Promise((resolve, reject) => {
        wx.request({
          url: `${app.globalData.baseUrl}/api/daily-anchor`,
          method: 'POST',
          data: {
            birth_info: "1990年1月1日 12:00", // 暂死数据
            client_date: clientDate
          },
          success: resolve,
          fail: reject
        });
      });

      if (res.statusCode === 200 && res.data.success) {
        const result = res.data.result;
        this.setData({
          dailyData: result
        });
        
        // 启动数字滚动动画
        this.animateValue(0, result.energy_index, 1500);
      } else {
        // Fallback mock data if API fails or local env issue
        this.useMockData();
      }

    } catch (error) {
      console.error('Fetch daily anchor failed:', error);
      this.useMockData();
    } finally {
      this.setData({ loading: false });
    }
  },

  useMockData() {
    const targetEnergy = 78;
    this.setData({
      dailyData: {
        energy_index: targetEnergy,
        core_keyword: '深度聚焦',
        do_advice: '上午10点前完成高认知任务',
        dont_advice: '避免午餐时段无效社交',
        lucky_anchor: '一杯冰美式'
      }
    });
    this.animateValue(0, targetEnergy, 1500);
  },

  animateValue(start, end, duration) {
    let startTimestamp = null;
    const step = (timestamp) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);
      
      // easeOutQuart
      const ease = 1 - Math.pow(1 - progress, 4);
      
      const currentVal = Math.floor(progress * (end - start) + start);
      
      this.setData({
        displayEnergy: currentVal
      });
      
      if (progress < 1) {
        // 小程序中 requestAnimationFrame 是全局函数，不需要 this
        this.animationFrameId = this.animate(this, step); 
        // 修正: 小程序标准 API 是 canvas.requestAnimationFrame (2.9.0+) 
        // 但在 Page 实例中，推荐使用 this.animate (Keyframe Animation) 
        // 或者直接使用全局的 requestAnimationFrame (部分基础库支持)
        // 最稳妥的方式是使用 setTimeout 模拟或 skyline 下的 worklet
        
        // 这里为了兼容性，我们改回最简单的 setTimeout 模拟 rAF
        // 或者使用小程序的交互动画接口
        
        // 重新实现：使用 Timer
      }
    };
    
    // 重新实现：简易版
    this.simpleAnimate(start, end, duration);
  },

  simpleAnimate(start, end, duration) {
    const steps = 30; // 30 帧
    const interval = duration / steps;
    let currentStep = 0;
    
    if (this.timer) clearInterval(this.timer);
    
    this.timer = setInterval(() => {
      currentStep++;
      const progress = currentStep / steps;
      
      // easeOutQuart
      const ease = 1 - Math.pow(1 - progress, 4);
      const currentVal = Math.floor(ease * (end - start) + start);
      
      this.setData({ displayEnergy: currentVal });
      
      if (currentStep >= steps) {
        clearInterval(this.timer);
        this.setData({ displayEnergy: end });
      }
    }, interval);
  },

  // 导航函数
  navToDaily() {
    wx.navigateTo({ url: '/pages/daily-anchor/index' });
  },
  
  navToBazi() {
    wx.navigateTo({ url: '/pages/bazi/index' });
  },

  navToTarot() {
    wx.navigateTo({ url: '/pages/tarot/index' });
  },

  navToDream() {
    wx.navigateTo({ url: '/pages/dream/index' });
  },

  navToDecision() {
    wx.navigateTo({ url: '/pages/decision/index' });
  },
  
  navToRelationship() {
    wx.navigateTo({ url: '/pages/relationship/index' });
  }
});
