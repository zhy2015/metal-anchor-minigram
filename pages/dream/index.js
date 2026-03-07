// pages/dream/index.js
Page({
  data: {
    dreamDesc: '',
    loading: false,
    showResult: false,
    result: null
  },

  // 开始解析 (Mock)
  analyzeDream() {
    const desc = this.data.dreamDesc.trim();
    if (desc.length < 10) {
      return wx.showToast({ title: '请至少输入10个字', icon: 'none' });
    }

    this.setData({ loading: true, showResult: false });

    // 模拟 API 请求
    setTimeout(() => {
      // 这里的 Mock 数据结构与 Web 端一致
      const mockResult = {
        title: "深海中的孤独者",
        narrative: "水通常象征着潜意识的情感领域。下沉的感觉暗示着你正被某种压倒性的情绪（可能是焦虑、悲伤或无力感）所淹没。岸上的人群代表着社会环境或周围的人，他们的'旁观'反映了你内心深处的疏离感——即使身处人群，依然感到孤立无援。",
        key_symbols: [
          {
            symbol: "深水/下沉",
            traditional: "通常预示着困难或危险。",
            psychological: "代表潜意识深处的情感吞噬，或面对生活重压时的失控感。",
            message: "允许自己感受情绪，不要抗拒下沉，海底也许有珍珠。"
          },
          {
            symbol: "旁观的人群",
            traditional: "可能意味着小人或流言蜚语。",
            psychological: "投射了你对'求助'的恐惧，或者认为他人无法理解你的痛苦。",
            message: "也许是你关闭了沟通的大门，而非他人冷漠。"
          }
        ],
        ignored_reality: "你可能在现实生活中习惯了独自承担所有责任，甚至拒绝承认自己需要帮助。这种'坚强'正在成为你的负担。",
        subconscious_message: "示弱不是软弱，而是连接的开始。",
        actionable_advice: [
          "尝试向一个信任的朋友倾诉你最近的一件烦心事，只表达感受，不求解决。",
          "每天花10分钟进行自由书写，将内心的焦虑具象化到纸上。",
          "练习深呼吸，想象自己在水中学会了游泳，而不是下沉。"
        ],
        stress_indicator: "高压力预警 - 建议进行情绪疏导"
      };

      this.setData({
        loading: false,
        showResult: true,
        result: mockResult
      });
      
      // 滚动到顶部
      if (wx.pageScrollTo) {
        wx.pageScrollTo({ scrollTop: 0 });
      }
    }, 2000);
  },

  reset() {
    this.setData({
      showResult: false,
      result: null,
      dreamDesc: ''
    });
  }
});