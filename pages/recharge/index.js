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
const swipeBackBehavior = require('../../behaviors/swipe-back');

function buildRemoteUnavailableMessage() {
  const app = getApp();
  const baseUrl = app?.globalData?.baseUrl || '';
  if (baseUrl && baseUrl.includes('trycloudflare.com')) {
    return '真机当前依赖本地临时隧道访问后端，但现有隧道域名已失效。请重新开启隧道，并把新的 request 合法域名加入微信后台后再试。';
  }
  return '当前与后端的连接暂时不可用，请检查本地后端和真机调试域名配置。';
}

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

function normalizeCoupon(coupon = {}) {
  const fixedPayAmountFen = Number(coupon.fixed_pay_amount_fen || 0);
  return {
    ...coupon,
    fixed_pay_amount_fen: fixedPayAmountFen,
    display_fixed_pay_price: formatPrice(fixedPayAmountFen),
    auto_apply: !!coupon.auto_apply,
    tester_only: !!coupon.tester_only
  };
}

function buildPaymentPreview(selectedProduct, selectedCoupon) {
  const originalPayAmountFen = Number(selectedProduct?.price_fen || 0);
  const actualPayAmountFen = selectedCoupon
    ? Number(selectedCoupon.fixed_pay_amount_fen || originalPayAmountFen)
    : originalPayAmountFen;
  const couponDiscountAmountFen = Math.max(originalPayAmountFen - actualPayAmountFen, 0);
  const defaultButtonText = selectedProduct?.button_text || '开启纳福仪式';

  return {
    originalPayAmountFen,
    actualPayAmountFen,
    couponDiscountAmountFen,
    displayOriginalPrice: formatPrice(originalPayAmountFen),
    displayActualPrice: formatPrice(actualPayAmountFen),
    displayDiscountPrice: formatPrice(couponDiscountAmountFen),
    hasCoupon: !!selectedCoupon,
    buttonText: selectedCoupon
      ? `使用${selectedCoupon.title}支付 ¥${formatPrice(actualPayAmountFen)}`
      : defaultButtonText
  };
}

function splitProducts(products = []) {
  return (products || []).reduce((result, item) => {
    if (item.group === 'starter') {
      result.starterProducts.push(item);
    } else {
      result.regularProducts.push(item);
    }
    return result;
  }, {
    starterProducts: [],
    regularProducts: []
  });
}

function pickDefaultProduct(products = [], preferredProductId = '') {
  const availableProducts = (products || []).filter((item) => item && item.available !== false);
  if (preferredProductId) {
    const preferredProduct = availableProducts.find((item) => item.product_id === preferredProductId);
    if (preferredProduct) {
      return preferredProduct;
    }
  }

  return availableProducts.find((item) => item.group === 'starter')
    || availableProducts.find((item) => item.featured)
    || availableProducts[0]
    || products[0]
    || null;
}

function resolvePayAbility(profile = {}) {
  const auth = profile?.auth || {};
  const canWechatPay = auth.can_wechat_pay !== false;
  return {
    canWechatPay,
    payUnavailableReason: canWechatPay
      ? ''
      : '当前账号缺少微信 openid。开发者工具里的本地调试账号会显示自己的测试余额，但不能发起真实微信支付，请切回真机微信登录后的账号再充值。'
  };
}

Page({
  behaviors: [swipeBackBehavior],
  data: {
    loading: true,
    paying: false,
    products: [],
    starterProducts: [],
    regularProducts: [],
    selectedProductId: '',
    selectedProduct: null,
    availableCoupons: [],
    selectedCouponId: '',
    selectedCoupon: null,
    paymentPreview: buildPaymentPreview(null, null),
    testerMode: false,
    canWechatPay: true,
    payUnavailableReason: '',
    remoteUnavailable: false,
    loadErrorMessage: '',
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
    ritualPayNote: '',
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
      .filter((item) => item.product_id !== 'recharge_test')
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
        dev_only: !!item.dev_only,
        group: item.group || 'regular',
        one_time_purchase: !!item.one_time_purchase,
        purchase_limit_text: item.purchase_limit_text || '',
        sold_out_text: item.sold_out_text || '',
        button_text: item.button_text || '',
        consumed: !!item.consumed,
        available: item.available !== false
      }));
  },

  buildTesterState(profile = {}) {
    const tester = profile?.tester || {};
    const availableCoupons = (tester.available_recharge_coupons || []).map(normalizeCoupon);
    const selectedCoupon = availableCoupons.find((item) => item.auto_apply) || availableCoupons[0] || null;

    return {
      availableCoupons,
      selectedCouponId: selectedCoupon ? selectedCoupon.coupon_id : '',
      selectedCoupon,
      testerMode: !!tester.is_tester
    };
  },

  applySelections(nextSelectedProductId, nextSelectedCouponId) {
    const selectedProduct = this.data.products.find(
      (item) => item.product_id === nextSelectedProductId
    ) || null;
    const selectedCoupon = this.data.availableCoupons.find(
      (item) => item.coupon_id === nextSelectedCouponId
    ) || null;

    this.setData({
      selectedProductId: nextSelectedProductId,
      selectedProduct,
      selectedCouponId: nextSelectedCouponId,
      selectedCoupon,
      paymentPreview: buildPaymentPreview(selectedProduct, selectedCoupon)
    });

    return {
      selectedProduct,
      selectedCoupon
    };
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
      const sections = splitProducts(normalizedProducts);
      const selectedProduct = pickDefaultProduct(normalizedProducts);
      const balance = Number(profile?.wallet?.coin_balance || 0);
      const testerState = this.buildTesterState(profile);
      const payAbility = resolvePayAbility(profile);

      this.setData({
        loading: false,
        products: normalizedProducts,
        starterProducts: sections.starterProducts,
        regularProducts: sections.regularProducts,
        showDebugProducts: this.shouldShowDebugProducts(),
        userProfile: buildProfileWithBalance(profile, balance),
        displayBalance: balance,
        remoteUnavailable: false,
        loadErrorMessage: '',
        availableCoupons: testerState.availableCoupons,
        testerMode: testerState.testerMode,
        canWechatPay: payAbility.canWechatPay,
        payUnavailableReason: payAbility.payUnavailableReason
      });

      this.applySelections(
        selectedProduct ? selectedProduct.product_id : '',
        testerState.selectedCouponId
      );
    } catch (error) {
      console.error('Failed to load recharge page:', error);
      this.setData({
        loading: false,
        remoteUnavailable: true,
        loadErrorMessage: buildRemoteUnavailableMessage()
      });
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
      const testerState = this.buildTesterState(profile);
      const nextCouponId = testerState.selectedCouponId || this.data.selectedCouponId;
      const payAbility = resolvePayAbility(profile);

      this.setData({
        userProfile: buildProfileWithBalance(profile, balance),
        displayBalance: balance,
        remoteUnavailable: false,
        loadErrorMessage: '',
        availableCoupons: testerState.availableCoupons,
        testerMode: testerState.testerMode,
        canWechatPay: payAbility.canWechatPay,
        payUnavailableReason: payAbility.payUnavailableReason
      });

      this.applySelections(this.data.selectedProductId, nextCouponId);
    } catch (error) {
      console.error('Failed to refresh user profile:', error);
      this.setData({
        remoteUnavailable: true,
        loadErrorMessage: buildRemoteUnavailableMessage()
      });
    }
  },

  retryLoadPageData() {
    this.loadPageData();
  },

  selectProduct(e) {
    const productId = e.currentTarget.dataset.productId;
    const available = Number(e.currentTarget.dataset.available || 0) === 1;
    const soldOutText = e.currentTarget.dataset.soldOutText || '此档位暂不可用';
    if (!available) {
      wx.showToast({
        title: soldOutText,
        icon: 'none'
      });
      return;
    }

    if (!productId || productId === this.data.selectedProductId) {
      return;
    }

    this.applySelections(productId, this.data.selectedCouponId);
  },

  getSelectedProduct() {
    return this.data.selectedProduct || this.data.products.find(
      (item) => item.product_id === this.data.selectedProductId
    );
  },

  getSelectedCoupon() {
    return this.data.selectedCoupon || this.data.availableCoupons.find(
      (item) => item.coupon_id === this.data.selectedCouponId
    ) || null;
  },

  showConfirmingRitual(product, coupon) {
    this.setData({
      ritualVisible: true,
      ritualPhase: 'confirming',
      ritualKicker: coupon ? '专属测试券已生效' : (product.badge || '结缘确认中'),
      ritualTitle: product.ritual_title || '灵力回阵中',
      ritualSubtitle: coupon
        ? `本次真实支付金额固定为 ¥${coupon.display_fixed_pay_price}，普通用户不会看到这个入口。`
        : (product.ritual_subtitle || '星盘正在为你校准这份福缘。'),
      ritualPrimaryCoins: Number(product.base_coins || product.total_coins || 0),
      ritualBonusCoins: Number(product.bonus_coins || 0),
      ritualPayNote: coupon ? `测试支付金额 ¥${coupon.display_fixed_pay_price}` : '',
      autoReturnText: ''
    });
  },

  showSuccessRitual(product, coupon) {
    const context = getRechargeReturnContext() || {};
    this.setData({
      ritualVisible: true,
      ritualPhase: 'success',
      ritualKicker: coupon ? '专属测试券已完成验证' : (product.badge || '纳福已成'),
      ritualTitle: product.ritual_title || '纳福已成',
      ritualSubtitle: coupon
        ? '这次是真实支付链路，到账灵石仍按正式档位计算。'
        : (
          product.bonus_coins > 0
            ? '主缘已入阵，福缘也已随之显现。'
            : '灵力已经稳稳归于当前账号。'
        ),
      ritualPrimaryCoins: Number(product.base_coins || product.total_coins || 0),
      ritualBonusCoins: Number(product.bonus_coins || 0),
      ritualPayNote: coupon ? `本次实付 ¥${coupon.display_fixed_pay_price}` : '',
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
      ritualPayNote: '',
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

  async finishRechargeAndReturn(product, coupon, orderNo, status, finalBalance) {
    const context = getRechargeReturnContext() || {};
    setRechargeSuccessPayload({
      returnRoute: context.returnRoute || '',
      entry: context.entry || this.entry || '',
      moduleId: context.moduleId || this.moduleId || '',
      moduleName: context.moduleName || this.moduleName || '',
      reopenPayModal: !!context.reopenPayModal,
      orderNo,
      productId: product.product_id,
      couponId: coupon ? coupon.coupon_id : '',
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

    if (this.data.remoteUnavailable) {
      wx.showToast({
        title: '后端连接不可用，请先恢复真机调试域名',
        icon: 'none'
      });
      return;
    }

    const selectedProduct = this.getSelectedProduct();
    const selectedCoupon = this.getSelectedCoupon();

    if (!this.data.canWechatPay) {
      wx.showModal({
        title: '当前账号不可充值',
        content: this.data.payUnavailableReason || '当前账号缺少微信 openid，暂时无法发起真实微信支付。',
        showCancel: false
      });
      return;
    }

    if (!selectedProduct) {
      wx.showToast({
        title: '请选择结缘档位',
        icon: 'none'
      });
      return;
    }

    if (selectedProduct.available === false) {
      wx.showToast({
        title: selectedProduct.sold_out_text || '此份首缘礼已领取',
        icon: 'none'
      });
      return;
    }

    this.setData({ paying: true });

    try {
      await ensureLoggedIn(true);
      wx.showLoading({
        title: selectedCoupon ? '正在唤起测试支付...' : '正在唤起纳福仪式...'
      });

      const order = await createRechargeOrder(
        selectedProduct.product_id,
        selectedCoupon ? selectedCoupon.coupon_id : ''
      );
      const appliedCoupon = order.coupon ? normalizeCoupon(order.coupon) : selectedCoupon;
      const payParams = await unifiedOrder(order.order_no);
      wx.hideLoading();

      await requestWechatPayment(payParams);

      this.showConfirmingRitual(selectedProduct, appliedCoupon);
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

      this.showSuccessRitual(selectedProduct, appliedCoupon);
      await this.animateBalance(currentBalance, finalBalance);
      this.setData({
        userProfile: buildProfileWithBalance(this.data.userProfile, finalBalance)
      });

      await this.finishRechargeAndReturn(
        selectedProduct,
        appliedCoupon,
        order.order_no,
        status,
        finalBalance
      );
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
