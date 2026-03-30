// pages/face/index.js
const app = getApp();

Page({
  data: {
    loading: false,
    result: null,
    faceImage: null,
    completedAction: false,
    activeTab: 'wealth',
    expandedPanels: {
      bone: false,
      eyes: false,
      time: false
    },
    loadingTextIndex: 0,
    loadingTexts: [
      "正在观察三停五眼与骨相...",
      "正在分析眼神流转与气色...",
      "正在结合《冰鉴》与《柳庄相法》...",
      "正在洞察面具背后的真我...",
      "宗师正在斟酌断语..."
    ]
  },

  onLoad() {
    // 页面加载时
  },

  chooseImage() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: (res) => {
        const tempFilePath = res.tempFiles[0].tempFilePath;
        const size = res.tempFiles[0].size;
        
        if (size > 10 * 1024 * 1024) {
          return wx.showToast({ title: '图片大小不能超过 10MB', icon: 'none' });
        }

        this.setData({ 
          faceImage: tempFilePath,
          loading: true,
          result: null,
          completedAction: false,
          activeTab: 'wealth',
          expandedPanels: {
            bone: false,
            eyes: false,
            time: false
          }
        });

        this.startLoadingAnimation();
        this.uploadAndAnalyze(tempFilePath);
      }
    });
  },

  startLoadingAnimation() {
    this.loadingTimer = setInterval(() => {
      this.setData({
        loadingTextIndex: (this.data.loadingTextIndex + 1) % this.data.loadingTexts.length
      });
    }, 3000);
  },

  stopLoadingAnimation() {
    if (this.loadingTimer) {
      clearInterval(this.loadingTimer);
    }
  },

  uploadAndAnalyze(filePath) {
    // 因为面相推演开启了 thinking 模式，非常耗时，我们手动增加一个前台超时容错时间
    // 小程序 request 默认超时是 60s，我们通过 config 或者自定义处理一下。这里依赖 app.json 中的 networkTimeout 设置
    wx.uploadFile({
      url: `${app.globalData.baseUrl}/api/analyze-face`,
      filePath: filePath,
      name: 'image',
      timeout: 120000, // 设置两分钟超时
      success: (res) => {
        try {
          const data = JSON.parse(res.data);
          if (data.success) {
            this.setData({
              loading: false,
              result: data.analysis
            });
          } else {
            wx.showToast({ title: data.message || '分析失败', icon: 'none', duration: 3000 });
            this.setData({ loading: false });
            
            // 业务级错误上报
            app.reportError({
              error_type: 'API_Business_Error',
              message: data.message || '分析失败(后端返回success:false)',
              stack_trace: JSON.stringify(data)
            });
          }
        } catch (e) {
          wx.showToast({ title: '解析数据失败', icon: 'none' });
          this.setData({ loading: false });
          
          // JSON解析错误上报
          app.reportError({
            error_type: 'JSON_Parse_Error',
            message: '面相分析接口返回非合法JSON',
            stack_trace: `Exception: ${e.message}\nRaw Data: ${res.data}`
          });
        }
      },
      fail: (err) => {
        console.error('Upload failed:', err);
        let errMsg = '网络请求失败，请检查网络';
        let errorType = 'Network_Error';
        
        if (err.errMsg && err.errMsg.includes('timeout')) {
          errMsg = '天机推演耗时过长，请稍候再试';
          errorType = 'Timeout_Error';
        }
        
        wx.showToast({ title: errMsg, icon: 'none', duration: 3000 });
        this.setData({ loading: false });
        
        // 网络层错误上报
        app.reportError({
          error_type: errorType,
          message: err.errMsg || errMsg,
          stack_trace: JSON.stringify(err)
        });
      },
      complete: () => {
        this.stopLoadingAnimation();
      }
    });
  },

  switchTab(e) {
    this.setData({
      activeTab: e.currentTarget.dataset.tab
    });
  },

  toggleAccordion(e) {
    const panel = e.currentTarget.dataset.panel;
    this.setData({
      [`expandedPanels.${panel}`]: !this.data.expandedPanels[panel]
    });
  },

  toggleAction() {
    this.setData({
      completedAction: !this.data.completedAction
    });
  },

  reset() {
    this.setData({
      result: null,
      faceImage: null,
      loading: false,
      completedAction: false,
      activeTab: 'wealth',
      expandedPanels: {
        bone: false,
        eyes: false,
        time: false
      }
    });
  },

  onShareAppMessage() {
    return {
      title: '面相解析 - 人格面具',
      path: '/pages/face/index'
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