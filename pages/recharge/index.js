const {
  clearRechargeReturnContext,
  confirmRechargeResult,
  createRechargeOrder,
  ensureLoggedIn,
  fetchRechargeProducts,
  fetchUserProfile,
  getRechargeReturnContext,
  requestWechatPayment,
  setRechargeSuccessPayload,
  unifiedOrder
} = require('../../utils/pay');

function buildProfileWithBalance(profile = {}, balance = 0) {
  return {
    ...profile,
    wallet: {
      ...((profile && profile.wallet) || {}),
      coin_balance: balance
    }
  };
}

function formatPrice(priceFen) {
  const value = Number(priceFen || 0) / 100;
  if (value < 1) {
    return value.toFixed(2);
  }
  return value.toFixed(1).replace(/\.0$/, '');
}

function getMiniProgramEnv() {
  try {
    const accountInfo = wx.getAccountInfoSync();
    if (accountInfo && accountInfo.miniProgram && accountInfo.miniProgram.envVersion) {
      return accountInfo.miniProgram.envVersion;
    }
  } catch (error) {
    console.warn('Failed to read mini program env version:', error);
  }

  try {
    const systemInfo = wx.getSystemInfoSync();
    if (systemInfo && systemInfo.platform === 'devtools') {
      return 'develop';
    }
  } catch (error) {
    console.warn('Failed to detect devtools platform:', error);
  }

  return 'release';
}

Page({
  data: {
    loading: true,
    paying: false,
    products: [],
    selectedProductId: '',
    selectedProduct: null,
    showDebugProducts: false,
    userProfile: {
      wallet: {
        coin_balance: 0
      }
    },
    displayBalance: 0,
    ritualVisible: false,
    ritualPhase: 'idle',
    ritualKicker: '',
    ritualTitle: '',
    ritualSubtitle: '',
    ritualPrimaryCoins: 0,
    ritualBonusCoins: 0,
    autoReturnText: ''
  },

  async onLoad(options = {}) {
    this.entry = options.entry || '';
    this.moduleId = options.moduleId || '';
    this.moduleName = options.moduleName || '';
    await this.loadPageData();
  },

  async onShow() {
    if (!this.data.loading && !this.data.paying && !this.data.ritualVisible) {
      await this.loadUserProfile();
    }
  },

  onUnload() {
    this.clearTimers();
  },

  clearTimers() {
    if (this.balanceTimer) {
      clearInterval(this.balanceTimer);
      this.balanceTimer = null;
    }
  },

  shouldShowDebugProducts() {
    return ['develop', 'trial'].includes(getMiniProgramEnv());
  },

  normalizeProducts(products = []) {
    const showDebugProducts = this.shouldShowDebugProducts();

    return (products || [])
      .filter((item) => showDebugProducts || !item.dev_only)
      .sort((left, right) => {
        const leftOrder = Number(left.sort_order || 0);
        const rightOrder = Number(right.sort_order || 0);
        return leftOrder - rightOrder;
      })
      .map((item) => ({
        ...item,
        display_price: formatPrice(item.price_fen),
        base_coins: Number(item.base_coins || 0),
        bonus_coins: Number(item.bonus_coins || 0),
        total_coins: Number(item.total_coins || item.coins || 0),
        featured: !!item.featured,
        dev_only: !!item.dev_only
      }));
  },

  async loadPageData() {
    this.setData({ loading: true });

    try {
      await ensureLoggedIn();
      const [products, profile] = await Promise.all([
        fetchRechargeProducts(),
        fetchUserProfile()
      ]);

      const normalizedProducts = this.normalizeProducts(products);
      const selectedProduct = normalizedProducts.find((item) => item.featured) || normalizedProducts[0] || null;
      const balance = Number(profile?.wallet?.coin_balance || 0);

      this.setData({
        loading: false,
        products: normalizedProducts,
        selectedProductId: selectedProduct ? selectedProduct.product_id : '',
        selectedProduct,
        showDebugProducts: this.shouldShowDebugProducts(),
        userProfile: buildProfileWithBalance(profile, balance),
        displayBalance: balance
      });
    } catch (error) {
      console.error('Failed to load recharge page:', error);
      this.setData({ loading: false });
      wx.showToast({
        title: error.message || '聚灵阵加载失败',
        icon: 'none'
      });
    }
  },

  async loadUserProfile() {
    try {
      const profile = await fetchUserProfile();
      const balance = Number(profile?.wallet?.coin_balance || 0);
      this.setData({
        userProfile: buildProfileWithBalance(profile, balance),
        displayBalance: balance
      });
    } catch (error) {
      console.error('Failed to refresh user profile:', error);
    }
  },

  syncSelectedProduct(selectedProductId) {
    const selectedProduct = this.data.products.find(
      (item) => item.product_id === selectedProductId
    ) || null;

    this.setData({
      selectedProductId,
      selectedProduct
    });

    return selectedProduct;
  },

  selectProduct(e) {
    const productId = e.currentTarget.dataset.productId;
    if (!productId || productId === this.data.selectedProductId) {
      return;
    }

    this.syncSelectedProduct(productId);
  },

  getSelectedProduct() {
    return this.data.selectedProduct || this.data.products.find(
      (item) => item.product_id === this.data.selectedProductId
    );
  },

  showConfirmingRitual(product) {
    this.setData({
      ritualVisible: true,
      ritualPhase: 'confirming',
      ritualKicker: product.badge || '结缘确认中',
      ritualTitle: product.ritual_title || '灵力回阵中',
      ritualSubtitle: product.ritual_subtitle || '星盘正在为你校准这份福缘。',
      ritualPrimaryCoins: Number(product.base_coins || product.total_coins || 0),
      ritualBonusCoins: Number(product.bonus_coins || 0),
      autoReturnText: ''
    });
  },

  showSuccessRitual(product) {
    const context = getRechargeReturnContext() || {};
    this.setData({
      ritualVisible: true,
      ritualPhase: 'success',
      ritualKicker: product.badge || '纳福已成',
      ritualTitle: product.ritual_title || '纳福已成',
      ritualSubtitle: product.bonus_coins > 0
        ? '主缘已入阵，福缘也已随之显现。'
        : '灵力已经稳稳归于当前账号。',
      ritualPrimaryCoins: Number(product.base_coins || product.total_coins || 0),
      ritualBonusCoins: Number(product.bonus_coins || 0),
      autoReturnText: context.returnRoute ? '即将回到刚才的推演页面' : '即将回到我的档案'
    });
  },

  hideRitual() {
    this.setData({
      ritualVisible: false,
      ritualPhase: 'idle',
      ritualKicker: '',
      ritualTitle: '',
      ritualSubtitle: '',
      ritualPrimaryCoins: 0,
      ritualBonusCoins: 0,
      autoReturnText: ''
    });
  },

  animateBalance(fromBalance, toBalance) {
    this.clearTimers();

    const start = Number(fromBalance || 0);
    const end = Number(toBalance || 0);
    if (end <= start) {
      this.setData({ displayBalance: end });
      return Promise.resolve();
    }

    const totalFrames = 22;
    let frame = 0;

    return new Promise((resolve) => {
      this.balanceTimer = setInterval(() => {
        frame += 1;
        const progress = Math.min(frame / totalFrames, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const nextValue = Math.round(start + (end - start) * eased);

        this.setData({ displayBalance: nextValue });

        if (progress >= 1) {
          this.clearTimers();
          this.setData({ displayBalance: end });
          resolve();
        }
      }, 40);
    });
  },

  async finishRechargeAndReturn(product, orderNo, status, finalBalance) {
    const context = getRechargeReturnContext() || {};
    setRechargeSuccessPayload({
      returnRoute: context.returnRoute || '',
      entry: context.entry || this.entry || '',
      moduleId: context.moduleId || this.moduleId || '',
      moduleName: context.moduleName || this.moduleName || '',
      reopenPayModal: !!context.reopenPayModal,
      orderNo,
      productId: product.product_id,
      coinBalance: Number(finalBalance || 0),
      totalCoins: Number(product.total_coins || status?.total_coins || status?.get_coins || 0),
      baseCoins: Number(product.base_coins || status?.base_coins || 0),
      bonusCoins: Number(product.bonus_coins || status?.bonus_coins || 0)
    });
    clearRechargeReturnContext();

    await new Promise((resolve) => setTimeout(resolve, 1100));

    await new Promise((resolve) => {
      const pages = getCurrentPages();
      if (pages.length > 1) {
        wx.navigateBack({
          delta: 1,
          complete: resolve
        });
        return;
      }

      wx.switchTab({
        url: '/pages/profile/index',
        complete: resolve
      });
    });
  },

  async handleRecharge() {
    if (this.data.paying) return;

    const selectedProduct = this.getSelectedProduct();
    if (!selectedProduct) {
      wx.showToast({
        title: '请选择结缘档位',
        icon: 'none'
      });
      return;
    }

    this.setData({ paying: true });

    try {
      await ensureLoggedIn(true);
      wx.showLoading({ title: '正在唤起纳福仪式...' });

      const order = await createRechargeOrder(selectedProduct.product_id);
      const payParams = await unifiedOrder(order.order_no);
      wx.hideLoading();

      await requestWechatPayment(payParams);

      this.showConfirmingRitual(selectedProduct);
      const status = await confirmRechargeResult(order.order_no);

      if (!status || !status.paid) {
        this.hideRitual();
        await this.loadUserProfile();
        wx.showModal({
          title: '福缘确认中',
          content: '微信支付已完成，灵石正在回路中。若余额没有立刻刷新，可稍后在“我的档案”查看。',
          showCancel: false
        });
        return;
      }

      const currentBalance = Number(this.data.displayBalance || 0);
      const finalBalance = Number(
        status.coin_balance || (currentBalance + Number(selectedProduct.total_coins || 0))
      );

      this.showSuccessRitual(selectedProduct);
      await this.animateBalance(currentBalance, finalBalance);
      this.setData({
        userProfile: buildProfileWithBalance(this.data.userProfile, finalBalance)
      });

      await this.finishRechargeAndReturn(selectedProduct, order.order_no, status, finalBalance);
    } catch (error) {
      console.error('Recharge flow failed:', error);
      this.hideRitual();
      wx.hideLoading();

      const errMsg = error && error.errMsg ? error.errMsg : error.message || '';
      if (errMsg.includes('cancel')) {
        wx.showToast({
          title: '你已取消本次纳福',
          icon: 'none'
        });
      } else {
        wx.showModal({
          title: '纳福未成',
          content: errMsg || '暂时无法发起微信支付，请稍后再试。',
          showCancel: false
        });
      }
    } finally {
      this.setData({ paying: false });
      wx.hideLoading();
    }
  },

  goBack() {
    if (this.data.paying) {
      return;
    }

    clearRechargeReturnContext();
    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack({ delta: 1 });
      return;
    }
    wx.switchTab({ url: '/pages/profile/index' });
  }
});
