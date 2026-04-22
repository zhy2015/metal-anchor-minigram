const LEGACY_HISTORY_KEY = 'history_records';
const HISTORY_KEY_PREFIX = 'history_records_user_';
const GUEST_HISTORY_KEY = `${HISTORY_KEY_PREFIX}guest`;

function resolveCurrentUserId() {
  try {
    const app = getApp();
    if (app) {
      if (typeof app.getUserId === 'function') {
        return Number(app.getUserId()) || 0;
      }
      return Number(app?.globalData?.userId) || 0;
    }
  } catch (error) {
    console.warn('resolveCurrentUserId failed:', error);
  }

  return Number(wx.getStorageSync('user_id')) || 0;
}

export const getHistoryStorageKey = () => {
  const userId = resolveCurrentUserId();
  return userId > 0 ? `${HISTORY_KEY_PREFIX}${userId}` : GUEST_HISTORY_KEY;
};

function cleanupLegacyHistoryIfNeeded() {
  const legacyHistory = wx.getStorageSync(LEGACY_HISTORY_KEY);
  if (legacyHistory !== '' && legacyHistory !== undefined) {
    wx.removeStorageSync(LEGACY_HISTORY_KEY);
  }
}

export const getHistory = () => {
  cleanupLegacyHistoryIfNeeded();
  const history = wx.getStorageSync(getHistoryStorageKey());
  return Array.isArray(history) ? history : [];
};

export const setHistory = (records = []) => {
  cleanupLegacyHistoryIfNeeded();
  const normalizedRecords = Array.isArray(records) ? records : [];
  wx.setStorageSync(getHistoryStorageKey(), normalizedRecords);
  return normalizedRecords;
};

export const addHistory = (moduleName, inputData, resultData) => {
  const userId = resolveCurrentUserId();
  const history = getHistory();
  const record = {
    id: Date.now().toString() + Math.floor(Math.random() * 1000),
    module: moduleName,
    input: inputData,
    result: resultData,
    timestamp: Date.now(),
    dateStr: new Date().toLocaleString(),
    owner_user_id: userId > 0 ? userId : null
  };
  history.unshift(record);
  setHistory(history);
  return record;
};

export const getHistoryRecord = (recordId) => {
  const normalizedId = String(recordId || '');
  if (!normalizedId) {
    return null;
  }
  return getHistory().find((item) => String(item.id) === normalizedId) || null;
};

export const removeHistoryRecord = (recordId) => {
  const normalizedId = String(recordId || '');
  if (!normalizedId) {
    return getHistory();
  }

  const nextHistory = getHistory().filter((item) => String(item.id) !== normalizedId);
  setHistory(nextHistory);
  return nextHistory;
};
