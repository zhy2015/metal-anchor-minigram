function getAppInstance() {
  return getApp();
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

async function ensureLoggedIn() {
  const app = getAppInstance();
  if (typeof app.ensureLoggedIn === 'function') {
    return app.ensureLoggedIn();
  }

  const resolvedUserId = app.getUserId ? app.getUserId() : Number(wx.getStorageSync('user_id')) || 0;
  if (!resolvedUserId) {
    throw new Error('用户未登录，请重新进入小程序后重试');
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

async function createRechargeOrder(productId) {
  await ensureLoggedIn();
  const payload = await request({
    url: '/api/pay/recharge/create',
    method: 'POST',
    data: {
      product_id: productId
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

function navigateToRecharge() {
  wx.navigateTo({
    url: '/pages/recharge/index'
  });
}

function showRechargePrompt(content, options = {}) {
  const {
    title = '灵石不足',
    confirmText = '去充值',
    cancelText = '再看看'
  } = options;

  return new Promise((resolve) => {
    wx.showModal({
      title,
      content: content || '灵石余额不足，请先充值。',
      confirmText,
      cancelText,
      success: (res) => {
        if (res.confirm) {
          navigateToRecharge();
          resolve(true);
          return;
        }
        resolve(false);
      },
      fail: () => resolve(false)
    });
  });
}

async function confirmRechargeResult(orderNo, delays = [800, 1200, 1800, 2400]) {
  let latestStatus = null;

  for (let index = 0; index < delays.length; index += 1) {
    latestStatus = await queryRechargeStatus(orderNo);
    if (latestStatus && latestStatus.paid) {
      return latestStatus;
    }
    await delay(delays[index]);
  }

  return latestStatus;
}

module.exports = {
  confirmRechargeResult,
  createRechargeOrder,
  ensureLoggedIn,
  fetchRechargeProducts,
  fetchUserProfile,
  navigateToRecharge,
  queryRechargeStatus,
  requestWechatPayment,
  showRechargePrompt,
  unifiedOrder
};
