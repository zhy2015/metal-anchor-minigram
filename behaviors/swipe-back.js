const EDGE_START_LIMIT = 64;
const MIN_TRIGGER_DISTANCE = 96;
const MAX_VERTICAL_DELTA = 88;
const HORIZONTAL_DOMINANCE_RATIO = 1.4;

function getTouchPoint(event, key) {
  const list = event && event[key];
  if (Array.isArray(list) && list.length > 0) {
    return list[0];
  }
  return null;
}

function readPoint(point, key) {
  if (!point) return 0;
  return Number(point[key] || point[`client${key.slice(4)}`] || 0);
}

module.exports = Behavior({
  lifetimes: {
    attached() {
      this.__swipeBackState = null;
    }
  },

  methods: {
    handleSwipeBackTouchStart(event) {
      const point = getTouchPoint(event, 'touches');
      const startX = readPoint(point, 'pageX');
      const startY = readPoint(point, 'pageY');

      this.__swipeBackState = {
        tracking: startX <= EDGE_START_LIMIT,
        startX,
        startY,
        lastX: startX,
        lastY: startY
      };
    },

    handleSwipeBackTouchMove(event) {
      if (!this.__swipeBackState || !this.__swipeBackState.tracking) {
        return;
      }

      const point = getTouchPoint(event, 'touches');
      if (!point) {
        return;
      }

      this.__swipeBackState.lastX = readPoint(point, 'pageX');
      this.__swipeBackState.lastY = readPoint(point, 'pageY');
    },

    handleSwipeBackTouchEnd(event) {
      const state = this.__swipeBackState;
      this.__swipeBackState = null;

      if (!state || !state.tracking) {
        return;
      }

      const point = getTouchPoint(event, 'changedTouches');
      const endX = point ? readPoint(point, 'pageX') : state.lastX;
      const endY = point ? readPoint(point, 'pageY') : state.lastY;
      const deltaX = endX - state.startX;
      const deltaY = endY - state.startY;

      if (deltaX < MIN_TRIGGER_DISTANCE) {
        return;
      }

      if (Math.abs(deltaY) > MAX_VERTICAL_DELTA) {
        return;
      }

      if (Math.abs(deltaX) < Math.abs(deltaY) * HORIZONTAL_DOMINANCE_RATIO) {
        return;
      }

      if (typeof this.goBack === 'function') {
        this.goBack();
        return;
      }

      const pages = getCurrentPages();
      if (pages.length > 1) {
        wx.navigateBack({ delta: 1 });
        return;
      }

      wx.reLaunch({ url: '/pages/index/index' });
    },

    handleSwipeBackTouchCancel() {
      this.__swipeBackState = null;
    }
  }
});
