// pages/index/index.js
const app = getApp();

Page({
  data: {
    currentDate: '',
    displayEnergy: 0,
    userName: '', // 新增
    userGender: '', // 新增
    dailyData: {
      energy_index: 0,
      core_keyword: '加载中...',
      do_advice: '...',
      dont_advice: '...',
      lucky_anchor: '...',
      narrative: '' // 新增 narrative 字段
    },
    loading: false,
    showDetail: false, // 控制 Bottom Sheet 显示
    showBirthModal: false, // 控制生日设置弹窗
    showPayModal: false, // 控制付费解锁弹窗
    currentPayModule: null, // 当前要支付的模块信息
    
    // 日期选择器相关 (与 Bazi 模块保持一致)
    dateRange: [[], [], [], []], 
    dateIndex: [0, 0, 0, 0],
    birthDateStr: '',
    
    modules: [
      {
        id: 'bazi',
        name: '生命说明书',
        desc: '解码你的出厂设置与天赋蓝图',
        bgImage: 'https://ly-1367377246.cos.ap-guangzhou.myqcloud.com/metal-anchor/bazi.jpeg',
        path: '/pages/bazi/index',
        isLarge: true,
        price: '19'
      },
      {
        id: 'hand',
        name: '灵觉手相',
        desc: '掌纹肌理的岁月密码',
        bgImage: 'https://ly-1367377246.cos.ap-guangzhou.myqcloud.com/metal-anchor/HandAnalysis.jpg',
        path: '/pages/hand/index',
        isLarge: false,
        price: '19'
      },
      {
        id: 'face',
        name: '玄机面相',
        desc: '五官气色的隐秘启示',
        bgImage: 'https://ly-1367377246.cos.ap-guangzhou.myqcloud.com/metal-anchor/FaceAnalysis.jpg',
        path: '/pages/face/index',
        isLarge: false,
        price: '19'
      },
      {
        id: 'tarot',
        name: '潜意识投射',
        desc: '直面内心的镜像',
        bgImage: 'https://ly-1367377246.cos.ap-guangzhou.myqcloud.com/metal-anchor/tarot.jpg',
        path: '/pages/tarot/index',
        isLarge: false,
        price: '9'
      },
      {
        id: 'dream',
        name: '梦境解码器',
        desc: '解析潜意识信号',
        bgImage: 'https://ly-1367377246.cos.ap-guangzhou.myqcloud.com/metal-anchor/dream.jpg',
        path: '/pages/dream/index',
        isLarge: false,
        price: '9'
      },
      {
        id: 'decision',
        name: '决策推演',
        desc: '时空态势感知',
        bgImage: 'https://ly-1367377246.cos.ap-guangzhou.myqcloud.com/metal-anchor/decision.jpg',
        path: '/pages/decision/index',
        isLarge: false,
        price: '9'
      },
      {
        id: 'relationship',
        name: '亲密关系',
        desc: '双人磁场动力学',
        bgImage: 'https://ly-1367377246.cos.ap-guangzhou.myqcloud.com/metal-anchor/relationship.jpg',
        path: '/pages/relationship/index',
        isLarge: false,
        price: '9'
      }
    ]
  },

  onLoad(options) {
    if (options && options.inviter_id) {
      this.handleInvite(options.inviter_id);
    }
    this.initDateRange();
    this.updateDate(new Date());
    this.fetchDailyAnchor();
  },

  handleInvite(inviterId) {
    // 延迟一点执行，确保用户体系已经初始化 (真实场景应该是登录后执行)
    setTimeout(() => {
      wx.request({
        url: `${app.globalData.baseUrl}/api/user/bind_inviter`,
        method: 'POST',
        header: app.buildHeaders(),
        data: { inviter_id: parseInt(inviterId) },
        success: (res) => {
          if (res.data && res.data.success) {
            console.log('预绑定成功:', res.data.message);
          }
        }
      });
    }, 1500);
  },

  // 初始化日期选择器数据
  initDateRange() {
    const years = [];
    const months = [];
    const days = [];
    const hours = [];
    
    const currentYear = new Date().getFullYear();
    for (let i = currentYear; i >= 1900; i--) years.push(i + '年');
    for (let i = 1; i <= 12; i++) months.push(i + '月');
    for (let i = 1; i <= 31; i++) days.push(i + '日');
    for (let i = 0; i < 24; i++) hours.push(i + ':00');
    
    this.setData({
      dateRange: [years, months, days, hours],
      dateIndex: [30, 0, 0, 12] // 默认选中 1990左右
    });
  },

  // 弹窗逻辑
  openBirthModal() {
    // 回显已有的信息
    const userInfo = wx.getStorageSync('user_basic_info') || {};
    this.setData({ 
      showBirthModal: true,
      userName: userInfo.name || '',
      userGender: userInfo.gender || ''
    });
    if (userInfo.birthDate) {
      this.setData({ birthDateStr: userInfo.birthDate });
    }
  },

  closeBirthModal() {
    this.setData({ showBirthModal: false });
  },

  onNameInput(e) {
    this.setData({ userName: e.detail.value });
  },

  onGenderSelect(e) {
    this.setData({ userGender: e.currentTarget.dataset.gender });
  },

  onBirthDateChange(e) {
    const val = e.detail.value;
    this.setData({ dateIndex: val });
    this.updateBirthDateStr();
  },

  onBirthDateColumnChange(e) {
    // 简化处理
  },

  updateBirthDateStr() {
    const [y, m, d, h] = this.data.dateIndex;
    const year = this.data.dateRange[0][y];
    const month = this.data.dateRange[1][m];
    const day = this.data.dateRange[2][d];
    const hour = this.data.dateRange[3][h];
    const dateStr = `${year}${month}${day} ${hour}`;
    
    this.setData({
      birthDateStr: dateStr
    });
  },

  confirmBirthInfo() {
    if (!this.data.userName) {
      return wx.showToast({ title: '请输入姓名/称呼', icon: 'none' });
    }
    if (!this.data.userGender) {
      return wx.showToast({ title: '请选择性别', icon: 'none' });
    }

    if (!this.data.birthDateStr) {
      this.updateBirthDateStr();
    }
    
    const dateStr = this.data.birthDateStr;
    
    // 1. 组装用户信息并保存到本地缓存
    const userInfo = {
      name: this.data.userName,
      gender: this.data.userGender,
      birthDate: dateStr
    };
    wx.setStorageSync('user_basic_info', userInfo);
    // 兼容老版本的逻辑
    wx.setStorageSync('user_birth_info', dateStr);
    
    // 2. 关闭弹窗
    this.closeBirthModal();
    
    // 3. 刷新数据
    wx.showToast({ title: '档案建立中...', icon: 'loading' });
    this.fetchDailyAnchor();
  },

  // 更新日期显示
  updateDate(date) {
    const month = date.getMonth() + 1;
    const day = date.getDate();
    this.setData({
      currentDate: `${month}月${day}日`
    });
  },

  // 日期选择器回调
  onDateChange(e) {
    const selectedDateStr = e.detail.value; // YYYY-MM-DD
    const selectedDate = new Date(selectedDateStr);
    
    this.updateDate(selectedDate);
    // 这里可以传入 selectedDateStr 重新请求数据
    this.fetchDailyAnchor(selectedDateStr);
  },

  // 打开详情弹窗
  openDailyDetail() {
    this.setData({ showDetail: true });
  },

  goToDailyFortune() {
    const userInfo = wx.getStorageSync('user_basic_info');
    if (!userInfo || !userInfo.name || !userInfo.birthDate) {
      wx.showModal({
        title: '需要建立档案',
        content: '进入【每日一算】深化版前，请先完善你的心智档案。',
        confirmText: '去完善',
        success: (res) => {
          if (res.confirm) {
            this.openBirthModal();
          }
        }
      });
      return;
    }

    wx.navigateTo({ url: '/pages/daily-anchor/index' });
  },

  goToHistory() {
    wx.navigateTo({ url: '/pages/history/index' });
  },

  // 关闭详情弹窗
  closeDailyDetail() {
    this.setData({ showDetail: false });
  },

  // 模块跳转
  navigateToModule(e) {
    // 微信小程序中 bindtap 绑定的元素，如果在子元素上点击，e.currentTarget.dataset 才能获取到绑定的 data-
    // 如果子元素没有绑定，会向上冒泡。为了安全，如果获取不到可以从 e.target.dataset 中获取
    let dataset = e.currentTarget.dataset;
    if (!dataset.path) {
      dataset = e.target.dataset;
    }

    const { path, name, id } = dataset;
    
    if (!path) {
       console.error('No path found in dataset', e);
       return;
    }
    
    // 检查是否已经完善了基本信息
    const userInfo = wx.getStorageSync('user_basic_info');
    if (!userInfo || !userInfo.name || !userInfo.birthDate) {
      wx.showModal({
        title: '需要建立档案',
        content: `进入【${name}】模块前，请先完善你的心智档案。`,
        confirmText: '去完善',
        success: (res) => {
          if (res.confirm) {
            this.openBirthModal();
          }
        }
      });
      return;
    }

    // 每次进入模块都需要付费解锁
    const moduleInfo = this.data.modules.find(m => m.id === id);
    if (moduleInfo) {
      this.setData({
        showPayModal: true,
        currentPayModule: moduleInfo
      });
    }
    return;
  },

  // 支付逻辑
  closePayModal() {
    this.setData({ showPayModal: false, currentPayModule: null });
  },

  async handlePayment() {
    const module = this.data.currentPayModule;
    if (!module) return;

    wx.showLoading({ title: '正在校验灵石...' });

    try {
      // 从后端获取用户资产信息
      const res = await new Promise((resolve, reject) => {
        wx.request({
          url: `${app.globalData.baseUrl}/api/user/profile`,
          method: 'GET',
          header: app.buildHeaders(),
          success: resolve,
          fail: reject
        });
      });

      wx.hideLoading();

      if (res.statusCode === 200 && res.data.success) {
        const coinBalance = res.data.data.wallet.coin_balance || 0;
        const requiredCoins = parseInt(module.price);

        if (coinBalance < requiredCoins) {
          wx.showModal({
            title: '灵石不足',
            content: `【${module.name}】需要 ${requiredCoins} 灵石，您当前余额为 ${coinBalance} 灵石，请先充值。`,
            showCancel: false
          });
          this.setData({ showPayModal: false });
          return;
        }

        // 余额充足，允许跳转。实际扣除在后端生成测算结果时发生
        wx.showToast({ title: '校验通过，即将推演', icon: 'success' });
        
        this.setData({ 
          showPayModal: false 
        });

        // 跳转到对应模块
        setTimeout(() => {
          wx.navigateTo({
            url: module.path,
            fail: (err) => {
              console.error('Navigation failed:', err);
              wx.showToast({
                title: `${module.name} 模块开发中`,
                icon: 'none'
              });
            }
          });
        }, 1000);
      } else {
        wx.showToast({ title: '校验失败，请重试', icon: 'none' });
      }
    } catch (error) {
      console.error('Payment validation failed:', error);
      wx.hideLoading();
      wx.showToast({ title: '网络请求失败', icon: 'none' });
    }
  },

  async fetchDailyAnchor(targetDateStr = null) {
    this.setData({ loading: true });
    
    let birthInfo = wx.getStorageSync('user_birth_info');
    let userInfo = wx.getStorageSync('user_basic_info');
    
    // 防御性编程：确保 birthInfo 是字符串，防止脏数据导致 422 错误
    if (typeof birthInfo !== 'string') {
      console.warn('Invalid birthInfo type:', typeof birthInfo);
      birthInfo = '';
      wx.removeStorageSync('user_birth_info');
    }
    
    // 如果没有出生信息，显示引导状态，不请求 API
    if (!birthInfo || !userInfo) {
      console.log('No birth info found, skipping API request');
      this.setData({
        dailyData: {
          energy_index: 0,
          core_keyword: '待激活',
          do_advice: '请先建立心智档案',
          dont_advice: '请先建立心智档案',
          lucky_anchor: '点击去设置',
          narrative: '你需要先在首页完善【心智档案】（包含姓名、性别和出生时间），才能解锁专属的每日能量指引。'
        },
        displayEnergy: 0,
        loading: false
      });
      return;
    }

    // 构造请求日期
    let clientDate = targetDateStr;
    if (!clientDate) {
      const now = new Date();
      clientDate = `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}-${now.getDate().toString().padStart(2, '0')}`;
    }

    // 1. 检查本地缓存
    const cacheKey = `daily_anchor_${clientDate}`;
    const cachedData = wx.getStorageSync(cacheKey);
    
    if (cachedData) {
      console.log('Using cached daily anchor data');
      this.setData({
        dailyData: cachedData,
        loading: false
      });
      this.animateValue(0, cachedData.energy_index, 1000); // 缓存数据动画快一点
      return;
    }

    try {
      // 调用后端 API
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
        const result = res.data.result;
        // 确保 narrative 存在
        if (!result.narrative) {
           result.narrative = "今日星象显示，你的潜意识正在试图与表意识对话。建议保持开放心态，记录下任何突如其来的灵感。避免在情绪波动时做重大决定。";
        }
        
        // 2. 写入缓存 (有效期至次日0点)
        wx.setStorageSync(cacheKey, result);
        
        this.setData({
          dailyData: result
        });
        
        // 启动数字滚动动画
        this.animateValue(0, result.energy_index, 1500);
      } else if (res.statusCode === 429) {
        wx.showToast({
          title: '请求太频繁，请稍后再试',
          icon: 'none'
        });
        this.useMockData();
      } else {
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
        do_advice: '上午10点前完成高认知任务，利用心流窗口期。',
        dont_advice: '避免午餐时段无效社交，保护注意力。',
        lucky_anchor: '一杯冰美式',
        narrative: '今日你的精神能量处于高位，适合攻克那些长期拖延的硬骨头任务。此时此刻，宇宙的频率与你的脑波共振，直觉力将达到峰值。请务必抓住那些闪现的念头。'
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
    // 移除频繁的 setData 调用，防止微信小程序出现闪屏和白屏（渲染层通信拥堵导致崩溃）
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.setData({ displayEnergy: end });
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
  },

  // 生成海报
  async generatePoster() {
    wx.showLoading({ title: '绘制能量中...' });
    
    try {
      // 修正：使用相对路径引用工具类
      const { PosterRenderer } = require('../../utils/poster-renderer');
      const { generatePosterData } = require('../../utils/poster-config');

      // 1. 获取 Canvas 节点
      const canvas = await new Promise((resolve) => {
        const query = wx.createSelectorQuery();
        query.select('#posterCanvas')
          .fields({ node: true, size: true })
          .exec((res) => resolve(res[0].node));
      });

      if (!canvas) throw new Error('Canvas not found');

      // 2. 初始化渲染器
      const dpr = wx.getSystemInfoSync().pixelRatio;
      // 海报设计尺寸 750x1334 (9:16)
      // 实际渲染尺寸设为 375x667 (逻辑像素)，内部会自动乘 dpr
      const renderer = new PosterRenderer(canvas, 375, 667, dpr);

      // 3. 生成配置
      // 小程序码路径 (本地路径)
      const qrcodePath = '/assets/qrcode.jpg'; 
      const palette = generatePosterData(this.data.dailyData, qrcodePath, this.data.currentDate);

      // 4. 绘制
      await renderer.draw(palette);

      // 5. 生成临时文件 (canvasToTempFilePath)
      // 需要在 draw 完成后等待一小段时间或确保绘制完成，Canvas 2D 应该是同步的(绘制指令)但 drawImage 是异步的(await 已处理)
      
      // 注意：canvas 2d 导出需要传 canvas 实例
      const tempFilePath = await new Promise((resolve, reject) => {
        wx.canvasToTempFilePath({
          canvas, // Canvas 2D 必须传这个
          destWidth: 750, // 输出高分辨率
          destHeight: 1334,
          success: (res) => resolve(res.tempFilePath),
          fail: (err) => reject(err)
        });
      });

      // 6. 保存到相册
      await this.saveToAlbum(tempFilePath);

      wx.hideLoading();
      wx.showToast({ title: '已保存到相册', icon: 'success' });

    } catch (error) {
      console.error('Poster generation failed:', error);
      wx.hideLoading();
      if (!error.errMsg || !error.errMsg.includes('auth deny')) {
         wx.showToast({ title: '生成失败', icon: 'none' });
      }
    }
  },

  async saveToAlbum(filePath) {
    try {
      await wx.saveImageToPhotosAlbum({ filePath });
    } catch (error) {
      // 处理权限拒绝
      if (error.errMsg.includes('auth deny') || error.errMsg.includes('auth denied')) {
        wx.showModal({
          title: '提示',
          content: '需要保存相册权限才能导出海报',
          confirmText: '去授权',
          success: (res) => {
            if (res.confirm) {
              wx.openSetting();
            }
          }
        });
      }
      throw error;
    }
  },

  onShareAppMessage() {
    const inviterId = app.getUserId();
    return {
      title: '来测算你的专属心智档案',
      path: `/pages/index/index?inviter_id=${inviterId}`,
      imageUrl: '/assets/share-poster.jpg' // 可选
    };
  }
});
