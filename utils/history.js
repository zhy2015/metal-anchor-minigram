const LEGACY_HISTORY_KEY = 'history_records';
const HISTORY_KEY_PREFIX = 'history_records_user_';
const GUEST_HISTORY_KEY = `${HISTORY_KEY_PREFIX}guest`;
const CURRENT_HISTORY_RECORD_KEY = 'current_history_record';
const HISTORY_RECOVERY_SKEW_MS = 5000;
const HISTORY_MERGE_WINDOW_MS = 2 * 60 * 1000;
const HISTORY_RECOVERY_INTERVAL_MS = 2500;
const HISTORY_RECOVERY_MAX_WAIT_MS = 5 * 60 * 1000;
const HISTORY_RECOVERY_RETRIES = Math.ceil(HISTORY_RECOVERY_MAX_WAIT_MS / HISTORY_RECOVERY_INTERVAL_MS);

function pad2(value) {
  return String(value).padStart(2, '0');
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeText(value) {
  return String(value || '').trim();
}

function normalizeModuleKey(moduleName = '') {
  const module = normalizeText(moduleName);
  if (!module) return '';
  if (module.includes('手相')) return 'hand';
  if (module.includes('面相')) return 'face';
  if (module.includes('梦')) return 'dream';
  if (module.includes('决策')) return 'decision';
  if (module.includes('关系')) return 'relationship';
  if (module.includes('塔罗') || module.includes('投射')) return 'tarot';
  if (module.includes('八字') || module.includes('生命说明书')) return 'bazi';
  if (module.includes('每日')) return 'daily';
  return module;
}

function normalizeCardsValue(value) {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeText(item)).filter(Boolean).join(',');
  }
  return normalizeText(value).replace(/\s+/g, '');
}

function buildBaziBirthDate(input = {}) {
  if (normalizeText(input.birthDate)) {
    return normalizeText(input.birthDate);
  }

  const year = normalizeText(input.birth_year);
  const month = normalizeText(input.birth_month);
  const day = normalizeText(input.birth_day);
  const hour = normalizeText(input.birth_hour);
  if (!year || !month || !day || !hour) {
    return '';
  }

  return `${year}年${month}月${day}日 ${hour.padStart(2, '0')}:00`;
}

function getDreamValue(record = {}) {
  return normalizeText(record?.input?.dream || record?.input?.dream_desc);
}

function getDecisionQuestion(record = {}) {
  return normalizeText(record?.input?.question);
}

function getRelationshipNames(record = {}) {
  return {
    personA: normalizeText(record?.input?.personA || record?.input?.person_a_info?.name),
    personB: normalizeText(record?.input?.personB || record?.input?.person_b_info?.name)
  };
}

function getDailyKeys(record = {}) {
  return {
    birthInfo: normalizeText(record?.input?.birthInfo || record?.input?.birth_info),
    clientDate: normalizeText(record?.input?.clientDate || record?.input?.client_date)
  };
}

function getHistoryTimeDiff(left, right) {
  const leftTime = resolveHistoryTimestamp(left);
  const rightTime = resolveHistoryTimestamp(right);
  return Math.abs(leftTime - rightTime);
}

function isHistoryPairMatched(localRecord = {}, cloudRecord = {}) {
  const moduleKey = normalizeModuleKey(localRecord.module);
  if (!moduleKey || moduleKey !== normalizeModuleKey(cloudRecord.module)) {
    return false;
  }

  const timeDiff = getHistoryTimeDiff(localRecord, cloudRecord);
  const withinWindow = timeDiff <= HISTORY_MERGE_WINDOW_MS;

  if (moduleKey === 'hand' || moduleKey === 'face') {
    return withinWindow;
  }

  if (moduleKey === 'dream') {
    return getDreamValue(localRecord) && getDreamValue(localRecord) === getDreamValue(cloudRecord);
  }

  if (moduleKey === 'decision') {
    return getDecisionQuestion(localRecord) && getDecisionQuestion(localRecord) === getDecisionQuestion(cloudRecord);
  }

  if (moduleKey === 'relationship') {
    const localNames = getRelationshipNames(localRecord);
    const cloudNames = getRelationshipNames(cloudRecord);
    return !!localNames.personA && !!localNames.personB
      && localNames.personA === cloudNames.personA
      && localNames.personB === cloudNames.personB
      && withinWindow;
  }

  if (moduleKey === 'tarot') {
    return getDecisionQuestion(localRecord) === getDecisionQuestion(cloudRecord)
      && normalizeCardsValue(localRecord?.input?.cards) === normalizeCardsValue(cloudRecord?.input?.cards);
  }

  if (moduleKey === 'bazi') {
    return buildBaziBirthDate(localRecord.input) === buildBaziBirthDate(cloudRecord.input)
      && normalizeText(localRecord?.input?.gender) === normalizeText(cloudRecord?.input?.gender);
  }

  if (moduleKey === 'daily') {
    const localKeys = getDailyKeys(localRecord);
    const cloudKeys = getDailyKeys(cloudRecord);
    return !!localKeys.birthInfo
      && localKeys.birthInfo === cloudKeys.birthInfo
      && localKeys.clientDate === cloudKeys.clientDate;
  }

  return withinWindow;
}

function mergeHistoryPair(localRecord = {}, cloudRecord = {}) {
  return {
    ...cloudRecord,
    input: {
      ...(cloudRecord.input || {}),
      ...(localRecord.input || {})
    },
    result: localRecord.result || cloudRecord.result,
    source: 'cloud',
    dateStr: formatHistoryDate(cloudRecord),
    local_backup_id: localRecord.id || null,
    owner_user_id: cloudRecord.owner_user_id || localRecord.owner_user_id || null
  };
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

export const upsertHistoryRecord = (record = {}) => {
  const normalizedId = String(record?.id || '');
  if (!normalizedId) {
    return null;
  }

  const history = getHistory();
  const existingIndex = history.findIndex((item) => String(item.id) === normalizedId);
  const normalizedRecord = {
    ...record,
    dateStr: formatHistoryDate(record) || record?.dateStr || ''
  };

  let nextHistory = [...history];
  if (existingIndex >= 0) {
    const existingRecord = history[existingIndex] || {};
    nextHistory[existingIndex] = {
      ...existingRecord,
      ...normalizedRecord,
      input: {
        ...(existingRecord.input || {}),
        ...(normalizedRecord.input || {})
      },
      result: normalizedRecord.result || existingRecord.result,
      owner_user_id: normalizedRecord.owner_user_id || existingRecord.owner_user_id || null
    };
  } else {
    nextHistory.unshift(normalizedRecord);
  }

  nextHistory = nextHistory.sort(
    (left, right) => (resolveHistoryTimestamp(right) || 0) - (resolveHistoryTimestamp(left) || 0)
  );
  const savedHistory = setHistory(nextHistory);
  return savedHistory.find((item) => String(item.id) === normalizedId) || normalizedRecord;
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

export const fetchCloudHistory = ({ limit = 20 } = {}) => {
  const app = getApp();

  return new Promise((resolve, reject) => {
    wx.request({
      url: `${app.globalData.baseUrl}/api/history`,
      method: 'GET',
      header: app.buildHeaders(),
      data: { limit },
      success: (res) => {
        if (res.statusCode === 200 && res.data?.success && Array.isArray(res.data.data)) {
          const records = res.data.data.map((item) => ({
            ...item,
            dateStr: formatHistoryDate(item)
          }));
          resolve(records);
          return;
        }

        reject(new Error(res.data?.detail || res.data?.message || `fetch_history_failed_${res.statusCode}`));
      },
      fail: reject
    });
  });
};

export const mergeLocalAndCloudHistory = (localRecords = [], cloudRecords = []) => {
  const localList = Array.isArray(localRecords) ? localRecords : [];
  const cloudList = Array.isArray(cloudRecords) ? cloudRecords : [];
  const matchedLocalIndexes = new Set();

  const mergedCloudRecords = cloudList.map((cloudRecord) => {
    let matchedIndex = -1;
    let bestDiff = Number.POSITIVE_INFINITY;

    localList.forEach((localRecord, index) => {
      if (matchedLocalIndexes.has(index)) {
        return;
      }

      if (!isHistoryPairMatched(localRecord, cloudRecord)) {
        return;
      }

      const diff = getHistoryTimeDiff(localRecord, cloudRecord);
      if (diff < bestDiff) {
        bestDiff = diff;
        matchedIndex = index;
      }
    });

    if (matchedIndex >= 0) {
      matchedLocalIndexes.add(matchedIndex);
      return mergeHistoryPair(localList[matchedIndex], cloudRecord);
    }

    return {
      ...cloudRecord,
      source: cloudRecord.source || 'cloud',
      dateStr: formatHistoryDate(cloudRecord)
    };
  });

  const localOnlyRecords = localList
    .filter((_, index) => !matchedLocalIndexes.has(index))
    .map((record) => ({
      ...record,
      source: record.source || 'local',
      dateStr: formatHistoryDate(record)
    }));

  return [...mergedCloudRecords, ...localOnlyRecords].sort(
    (left, right) => (resolveHistoryTimestamp(right) || 0) - (resolveHistoryTimestamp(left) || 0)
  );
};

export const recoverHistoryRecord = async ({
  moduleNames = [],
  predicate,
  since = 0,
  startedAt = 0,
  maxWaitMs = HISTORY_RECOVERY_MAX_WAIT_MS,
  retries = HISTORY_RECOVERY_RETRIES,
  interval = HISTORY_RECOVERY_INTERVAL_MS,
  limit = 100
} = {}) => {
  const safePredicate = typeof predicate === 'function' ? predicate : () => true;
  const minTimestamp = Math.max(0, Number(since) - HISTORY_RECOVERY_SKEW_MS);
  const normalizedStartedAt = Math.max(0, Number(startedAt) || 0);
  const normalizedInterval = Math.max(1, Number(interval) || HISTORY_RECOVERY_INTERVAL_MS);
  const normalizedMaxWaitMs = Math.max(0, Number(maxWaitMs) || 0);
  let effectiveRetries = Math.max(1, Number(retries) || HISTORY_RECOVERY_RETRIES);
  let lastError = null;

  if (normalizedStartedAt && normalizedMaxWaitMs) {
    const elapsedMs = Math.max(0, Date.now() - normalizedStartedAt);
    const remainingMs = normalizedMaxWaitMs - elapsedMs;
    effectiveRetries = remainingMs > 0
      ? Math.max(1, Math.ceil(remainingMs / normalizedInterval))
      : 1;
  }

  for (let attempt = 0; attempt < effectiveRetries; attempt += 1) {
    try {
      const records = await fetchCloudHistory({ limit });
      const matchedRecord = records.find((item) => {
        const matchedModule = !moduleNames.length || moduleNames.includes(item.module);
        const matchedTime = !minTimestamp || resolveHistoryTimestamp(item) >= minTimestamp;
        return matchedModule && matchedTime && safePredicate(item);
      });

      if (matchedRecord) {
        const cachedRecord = upsertHistoryRecord(matchedRecord) || matchedRecord;
        setCurrentHistoryRecord(cachedRecord);
        return cachedRecord;
      }
    } catch (error) {
      lastError = error;
    }

    if (attempt < effectiveRetries - 1) {
      await wait(normalizedInterval);
    }
  }

  if (lastError) {
    console.warn('recoverHistoryRecord failed:', lastError);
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
