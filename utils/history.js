const LEGACY_HISTORY_KEY = 'history_records';
const HISTORY_KEY_PREFIX = 'history_records_user_';
const GUEST_HISTORY_KEY = `${HISTORY_KEY_PREFIX}guest`;
const CURRENT_HISTORY_RECORD_KEY = 'current_history_record';

function pad2(value) {
  return String(value).padStart(2, '0');
}

export const resolveHistoryTimestamp = (valueOrRecord) => {
  const rawValue = valueOrRecord && typeof valueOrRecord === 'object'
    ? (
      valueOrRecord.created_at
      || valueOrRecord.create_time
      || valueOrRecord.timestamp
      || valueOrRecord.id
      || valueOrRecord.dateStr
    )
    : valueOrRecord;

  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return 0;
  }

  if (rawValue instanceof Date) {
    const timestamp = rawValue.getTime();
    return Number.isNaN(timestamp) ? 0 : timestamp;
  }

  if (typeof rawValue === 'number' && Number.isFinite(rawValue)) {
    return rawValue > 0 ? rawValue : 0;
  }

  const text = String(rawValue).trim();
  if (!text) {
    return 0;
  }

  if (/^\d{13}$/.test(text)) {
    return Number(text);
  }

  if (/^\d{10}$/.test(text)) {
    return Number(text) * 1000;
  }

  const directTimestamp = new Date(text).getTime();
  if (!Number.isNaN(directTimestamp)) {
    return directTimestamp;
  }

  const normalizedText = text.replace(/-/g, '/');
  const fallbackTimestamp = new Date(normalizedText).getTime();
  return Number.isNaN(fallbackTimestamp) ? 0 : fallbackTimestamp;
};

export const formatHistoryDate = (valueOrRecord) => {
  const timestamp = resolveHistoryTimestamp(valueOrRecord);
  if (!timestamp) {
    return '';
  }

  const date = new Date(timestamp);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}  ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
};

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
  const normalizedRecords = Array.isArray(records)
    ? records.map((item) => ({
      ...item,
      dateStr: formatHistoryDate(item) || item?.dateStr || ''
    }))
    : [];
  wx.setStorageSync(getHistoryStorageKey(), normalizedRecords);
  return normalizedRecords;
};

export const addHistory = (moduleName, inputData, resultData) => {
  const userId = resolveCurrentUserId();
  const history = getHistory();
  const timestamp = Date.now();
  const record = {
    id: timestamp.toString() + Math.floor(Math.random() * 1000),
    module: moduleName,
    input: inputData,
    result: resultData,
    timestamp,
    created_at: new Date(timestamp).toISOString(),
    dateStr: formatHistoryDate(timestamp),
    owner_user_id: userId > 0 ? userId : null
  };
  history.unshift(record);
  setHistory(history);
  return record;
};

export const setCurrentHistoryRecord = (record = null) => {
  if (!record) {
    wx.removeStorageSync(CURRENT_HISTORY_RECORD_KEY);
    return null;
  }

  wx.setStorageSync(CURRENT_HISTORY_RECORD_KEY, record);
  return record;
};

export const getHistoryRecord = (recordId) => {
  const normalizedId = String(recordId || '');
  if (!normalizedId) {
    return null;
  }

  const localRecord = getHistory().find((item) => String(item.id) === normalizedId);
  if (localRecord) {
    return localRecord;
  }

  const currentRecord = wx.getStorageSync(CURRENT_HISTORY_RECORD_KEY);
  if (currentRecord && String(currentRecord.id) === normalizedId) {
    return currentRecord;
  }

  return null;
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
