const {
  confirmRechargeResult,
  createRechargeOrder,
  ensureLoggedIn,
  fetchRechargeProducts,
  fetchUserProfile,
  requestWechatPayment,
  unifiedOrder
} = require('../../utils/pay');

Page({
  data: {
    loading: true,
    paying: false,
    products: [],
    selectedProductId: '',
    userProfile: {
      wallet: {
        coin_balance: 0
      }
    }
  },

  async onLoad() {
    await this.loadPageData();
  },

  async onShow() {
    if (this.data.selectedProductId) {
      await this.loadUserProfile();
    }
  },

  async loadPageData() {
    this.setData({ loading: true });

    try {
      await ensureLoggedIn();
      const [products, profile] = await Promise.all([
        fetchRechargeProducts(),
        fetchUserProfile()
      ]);
      const normalizedProducts = (products || []).map((item) => ({
        ...item,
        display_price: (Number(item.price_fen || 0) / 100).toFixed(2)
      }));
      this.setData({
        products: normalizedProducts,
        selectedProductId: normalizedProducts[0] ? normalizedProducts[0].product_id : '',
        userProfile: profile,
        loading: false
      });
    } catch (error) {
      console.error('Failed to load recharge page:', error);
      this.setData({ loading: false });
      wx.showToast({
        title: error.message || '充值页加载失败',
        icon: 'none'
      });
    }
  },

  async loadUserProfile() {
    try {
      const profile = await fetchUserProfile();
      this.setData({
        userProfile: profile
      });
    } catch (error) {
      console.error('Failed to refresh user profile:', error);
    }
  },

  selectProduct(e) {
    const productId = e.currentTarget.dataset.productId;
    if (!productId) return;

    this.setData({
      selectedProductId: productId
    });
  },

  getSelectedProduct() {
    return this.data.products.find(
      (item) => item.product_id === this.data.selectedProductId
    );
  },

  async handleRecharge() {
    if (this.data.paying) return;

    const selectedProduct = this.getSelectedProduct();
    if (!selectedProduct) {
      wx.showToast({
        title: '请选择充值档位',
        icon: 'none'
      });
      return;
    }

    this.setData({ paying: true });
    wx.showLoading({ title: '正在唤起支付...' });

    try {
      await ensureLoggedIn(true);
      const order = await createRechargeOrder(selectedProduct.product_id);
      const payParams = await unifiedOrder(order.order_no);
      wx.hideLoading();

      await requestWechatPayment(payParams);
      wx.showLoading({ title: '正在确认到账...' });

      const status = await confirmRechargeResult(order.order_no);
      await this.loadUserProfile();
      wx.hideLoading();

      if (status && status.paid) {
        wx.showToast({
          title: '充值成功',
          icon: 'success'
        });
        return;
      }

      wx.showModal({
        title: '支付结果确认中',
        content: '微信支付已完成，余额可能会在几秒内刷新，请稍后在个人中心查看。',
        showCancel: false
      });
    } catch (error) {
      wx.hideLoading();
      const errMsg = error && error.errMsg ? error.errMsg : error.message || '';

      if (errMsg.includes('cancel')) {
        wx.showToast({
          title: '你已取消支付',
          icon: 'none'
        });
      } else {
        wx.showModal({
          title: '充值失败',
          content: errMsg || '暂时无法发起支付，请稍后再试。',
          showCancel: false
        });
      }
    } finally {
      this.setData({ paying: false });
    }
  },

  goBack() {
    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack({ delta: 1 });
      return;
    }
    wx.switchTab({ url: '/pages/profile/index' });
  }
});
