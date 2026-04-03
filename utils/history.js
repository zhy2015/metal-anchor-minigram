export const getHistory = () => {
  return wx.getStorageSync('history_records') || [];
};

export const addHistory = (moduleName, inputData, resultData) => {
  const history = getHistory();
  const record = {
    id: Date.now().toString() + Math.floor(Math.random() * 1000),
    module: moduleName,
    input: inputData,
    result: resultData,
    timestamp: Date.now(),
    dateStr: new Date().toLocaleString()
  };
  history.unshift(record);
  wx.setStorageSync('history_records', history);
};
