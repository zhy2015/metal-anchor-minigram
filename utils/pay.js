const RECHARGE_RETURN_CONTEXT_KEY = 'recharge_return_context';
const RECHARGE_SUCCESS_PAYLOAD_KEY = 'recharge_success_payload';

function getAppInstance() {
  return getApp();
}

function getCurrentPageRoute() {
  const pages = getCurrentPages();
  const currentPage = pages[pages.length - 1];

  if (!currentPage || !currentPage.route) {
    return '';
  }

  return `/${currentPage.route}`;
}

function request(options = {}) {
  const app = getAppInstance();
  const {
    url,
    method = 'GET',
    data,
    header = {},
    timeout = 30000
  } = options;

  return new Promise((resolve, reject) => {
    wx.request({
      url: `${app.globalData.baseUrl}${url}`,
      method,
      data,
      timeout,
      header: app.buildHeaders({
        'Content-Type': 'application/json',
        ...header
      }),
      success: (res) => {
        const payload = res.data || {};
        if (res.statusCode >= 200 && res.statusCode < 300 && payload.success !== false) {
          resolve(payload);
          return;
        }

        const message = payload.detail || payload.message || '请求失败';
        const error = new Error(message);
        error.response = res;
        reject(error);
      },
      fail: reject
    });
  });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function ensureLoggedIn(force = false) {
  const app = getAppInstance();
  if (typeof app.ensureLoggedIn === 'function') {
    return app.ensureLoggedIn(force);
  }

  const resolvedUserId = app.getUserId ? app.getUserId() : Number(wx.getStorageSync('user_id')) || 0;
  if (!resolvedUserId) {
    throw new Error('用户未登录，请重新打开小程序后重试');
  }

  return {
    user_id: resolvedUserId
  };
}

async function fetchRechargeProducts() {
  await ensureLoggedIn();
  const payload = await request({
    url: '/api/pay/recharge/products'
  });
  return payload.data || [];
}

async function fetchUserProfile() {
  await ensureLoggedIn();
  const payload = await request({
    url: '/api/user/profile'
  });
  return payload.data || {};
}

async function createRechargeOrder(productId, couponId = '') {
  await ensureLoggedIn();
  const payload = await request({
    url: '/api/pay/recharge/create',
    method: 'POST',
    data: {
      product_id: productId,
      coupon_id: couponId || undefined
    }
  });
  return payload.data || {};
}

async function unifiedOrder(orderNo) {
  await ensureLoggedIn();
  const payload = await request({
    url: '/api/pay/wechat/unified-order',
    method: 'POST',
    data: {
      order_no: orderNo
    }
  });
  return payload.data || {};
}

async function queryRechargeStatus(orderNo) {
  await ensureLoggedIn();
  const payload = await request({
    url: `/api/pay/recharge/status?order_no=${encodeURIComponent(orderNo)}`
  });
  return payload.data || {};
}

function requestWechatPayment(payParams) {
  return new Promise((resolve, reject) => {
    wx.requestPayment({
      timeStamp: String(payParams.timeStamp),
      nonceStr: payParams.nonceStr,
      package: payParams.package,
      signType: payParams.signType || 'RSA',
      paySign: payParams.paySign,
      success: resolve,
      fail: reject
    });
  });
}

function buildRechargeUrl(options = {}) {
  const params = [];
  if (options.entry) {
    params.push(`entry=${encodeURIComponent(options.entry)}`);
  }
  if (options.moduleId) {
    params.push(`moduleId=${encodeURIComponent(options.moduleId)}`);
  }
  if (options.moduleName) {
    params.push(`moduleName=${encodeURIComponent(options.moduleName)}`);
  }
  return `/pages/recharge/index${params.length ? `?${params.join('&')}` : ''}`;
}

function saveRechargeReturnContext(options = {}) {
  const context = {
    returnRoute: options.returnRoute || getCurrentPageRoute(),
    entry: options.entry || '',
    moduleId: options.moduleId || '',
    moduleName: options.moduleName || '',
    reopenPayModal: !!options.reopenPayModal,
    createdAt: Date.now()
  };
  wx.setStorageSync(RECHARGE_RETURN_CONTEXT_KEY, context);
  return context;
}

function getRechargeReturnContext() {
  return wx.getStorageSync(RECHARGE_RETURN_CONTEXT_KEY) || null;
}

function clearRechargeReturnContext() {
  wx.removeStorageSync(RECHARGE_RETURN_CONTEXT_KEY);
}

function setRechargeSuccessPayload(payload) {
  wx.setStorageSync(RECHARGE_SUCCESS_PAYLOAD_KEY, payload);
}

function consumeRechargeSuccess(expectedRoute = '') {
  const payload = wx.getStorageSync(RECHARGE_SUCCESS_PAYLOAD_KEY);
  if (!payload) {
    return null;
  }

  if (expectedRoute && payload.returnRoute && payload.returnRoute !== expectedRoute) {
    return null;
  }

  wx.removeStorageSync(RECHARGE_SUCCESS_PAYLOAD_KEY);
  return payload;
}

function navigateToRecharge(options = {}) {
  saveRechargeReturnContext(options);

  return new Promise((resolve, reject) => {
    wx.navigateTo({
      url: buildRechargeUrl(options),
      success: () => resolve(true),
      fail: reject
    });
  });
}

function showRechargePrompt(content, options = {}) {
  const {
    title = '灵石不足',
    confirmText = '去聚灵阵',
    cancelText = '再想想'
  } = options;

  return new Promise((resolve) => {
    wx.showModal({
      title,
      content: content || '灵石余额不足，请先前往聚灵阵补充灵力。',
      confirmText,
      cancelText,
      success: async (res) => {
        if (!res.confirm) {
          resolve(false);
          return;
        }

        try {
          await navigateToRecharge(options);
          resolve(true);
        } catch (error) {
          console.error('Failed to navigate to recharge page:', error);
          wx.showToast({
            title: '打开聚灵阵失败',
            icon: 'none'
          });
          resolve(false);
        }
      },
      fail: () => resolve(false)
    });
  });
}

function handleRechargeReturn(options = {}) {
  const payload = consumeRechargeSuccess(options.route || getCurrentPageRoute());
  if (!payload) {
    return null;
  }

  if (!options.silent) {
    wx.showToast({
      title: options.successText || '灵石已到账，可继续开启推演',
      icon: 'none',
      duration: 1800
    });
  }

  if (typeof options.onSuccess === 'function') {
    options.onSuccess(payload);
  }

  return payload;
}

async function confirmRechargeResult(orderNo, delays = [0, 250, 350, 500, 700, 900, 1200, 1600]) {
  let latestStatus = null;
  let lastError = null;

  for (let index = 0; index < delays.length; index += 1) {
    if (delays[index] > 0) {
      await delay(delays[index]);
    }

    try {
      latestStatus = await queryRechargeStatus(orderNo);
      lastError = null;
    } catch (error) {
      lastError = error;
    }

    if (latestStatus && latestStatus.paid) {
      return latestStatus;
    }
  }

  if (!latestStatus && lastError) {
    throw lastError;
  }

  return latestStatus;
}

module.exports = {
  clearRechargeReturnContext,
  confirmRechargeResult,
  consumeRechargeSuccess,
  createRechargeOrder,
  ensureLoggedIn,
  fetchRechargeProducts,
  fetchUserProfile,
  getRechargeReturnContext,
  handleRechargeReturn,
  navigateToRecharge,
  queryRechargeStatus,
  requestWechatPayment,
  setRechargeSuccessPayload,
  showRechargePrompt,
  unifiedOrder
};
