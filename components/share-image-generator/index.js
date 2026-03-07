const app = getApp();

const COLORS = {
  bgStart: '#0A0E1A',
  bgEnd: '#1A162B',
  neonBlue: '#2DE2E6', // 赛博蓝
  neonPurple: '#9055FF', // 紫罗兰
  textMain: '#FFFFFF',
  textSub: 'rgba(255, 255, 255, 0.6)',
  cardBg: 'rgba(255, 255, 255, 0.05)',
  tagBorder: 'rgba(45, 226, 230, 0.3)', // 蓝色的细描边
  divider: 'rgba(255, 255, 255, 0.1)',
  grid: 'rgba(255, 255, 255, 0.1)'
};

Component({
  properties: {
    visible: {
      type: Boolean,
      value: false,
      observer(newVal) {
        if (newVal && !this.data.imageUrl) {
          this.generateImage();
        }
      }
    },
    baziResult: {
      type: Object,
      value: null
    },
    userInfo: {
      type: Object,
      value: {
        nickName: '有缘人',
        avatarUrl: ''
      }
    }
  },

  data: {
    canvasWidth: 375,
    canvasHeight: 667,
    imageUrl: '',
    generating: false
  },

  methods: {
    preventTouchMove() {},

    closeModal() {
      this.triggerEvent('close');
    },

    async generateImage() {
      if (this.data.generating || !this.data.baziResult) return;
      
      this.setData({ generating: true });
      
      try {
        const dpr = wx.getSystemInfoSync().pixelRatio;
        const width = 375;
        
        // 预计算高度
        // 1. Header (Title 60 + Tags 40 + Spacing 40) = 140
        // 2. Pillars (Card Height 120 + Spacing 40) = 160
        // 3. Radar (Height 300 + Spacing 20) = 320
        // 4. Monologue (Dynamic)
        // 5. Footer (140)
        // Padding Top 40, Bottom 40
        
        const padding = 24;
        const contentWidth = width - padding * 2;
        
        // 计算 Monologue 高度
        const summary = this.data.baziResult.narrative_blueprint?.summary || '';
        // 模拟计算文字行数 (font 14px, line-height 1.6)
        // 粗略估算，Canvas context 还没拿到，这里先用经验值
        // 每行大概 22 个字 (375-48=327px / 14px ≈ 23)
        const charsPerLine = Math.floor(contentWidth / 14);
        const linesCount = Math.ceil(summary.length / charsPerLine);
        const lineHeight = 14 * 1.6;
        const monologueContentHeight = Math.max(linesCount * lineHeight, 60);
        const monologueCardHeight = monologueContentHeight + 40; // padding 20
        
        const totalHeight = 40 + 100 + 160 + 320 + monologueCardHeight + 40 + 140; 
        
        this.setData({
          canvasWidth: width,
          canvasHeight: totalHeight
        });

        const query = this.createSelectorQuery();
        query.select('#shareCanvas')
          .fields({ node: true, size: true })
          .exec(async (res) => {
            if (!res[0]) {
              this.setData({ generating: false });
              return;
            }

            const canvas = res[0].node;
            const ctx = canvas.getContext('2d');

            canvas.width = width * dpr;
            canvas.height = totalHeight * dpr;
            ctx.scale(dpr, dpr);

            // 1. Draw Background
            this.drawBackground(ctx, width, totalHeight);
            
            let currentY = 50;

            // 2. Draw Header
            currentY = this.drawHeader(ctx, width, currentY);
            
            // 3. Draw Pillars
            currentY = this.drawPillars(ctx, width, currentY + 30);
            
            // 4. Draw Radar
            currentY = this.drawRadar(ctx, width, currentY + 30);
            
            // 5. Draw Monologue
            currentY = this.drawMonologue(ctx, width, currentY + 20);
            
            // 6. Draw Footer
            await this.drawFooter(ctx, width, totalHeight, canvas);

            wx.canvasToTempFilePath({
              canvas: canvas,
              x: 0,
              y: 0,
              width: width * dpr,
              height: totalHeight * dpr,
              destWidth: width * dpr,
              destHeight: totalHeight * dpr,
              fileType: 'jpg',
              quality: 0.9,
              success: (res) => {
                this.setData({
                  imageUrl: res.tempFilePath,
                  generating: false
                });
              },
              fail: (err) => {
                console.error('Export failed:', err);
                this.setData({ generating: false });
                wx.showToast({ title: '生成图片失败', icon: 'none' });
              }
            }, this);
          });

      } catch (err) {
        console.error('Generation error:', err);
        this.setData({ generating: false });
        wx.showToast({ title: '生成出错', icon: 'none' });
      }
    },

    drawBackground(ctx, width, height) {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, COLORS.bgStart);
      grad.addColorStop(1, COLORS.bgEnd);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // 噪点/星光
      ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
      for (let i = 0; i < 60; i++) {
        const x = Math.random() * width;
        const y = Math.random() * height;
        const r = Math.random() * 1.2;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },

    drawHeader(ctx, width, startY) {
      const { title, core_tags } = this.data.baziResult;
      
      // Title
      ctx.fillStyle = COLORS.textMain;
      ctx.font = 'bold 26px "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(title || '命运蓝图', width / 2, startY);
      
      let nextY = startY + 50;

      // Tags
      if (core_tags && core_tags.length > 0) {
        const tagHeight = 26;
        const tagPaddingX = 14;
        const gap = 12;
        
        ctx.font = '12px sans-serif';
        const tagWidths = core_tags.map(tag => ctx.measureText(tag).width + tagPaddingX * 2);
        const totalTagsWidth = tagWidths.reduce((a, b) => a + b, 0) + (core_tags.length - 1) * gap;
        
        let currentX = (width - totalTagsWidth) / 2;
        
        core_tags.forEach((tag, index) => {
          const w = tagWidths[index];
          
          // Tag Style: Translucent bg + Thin border
          ctx.fillStyle = COLORS.cardBg;
          ctx.strokeStyle = COLORS.tagBorder;
          ctx.lineWidth = 0.5;
          
          this.roundRect(ctx, currentX, nextY, w, tagHeight, 13); // pill shape
          ctx.fill();
          ctx.stroke();
          
          // Text
          ctx.fillStyle = COLORS.neonBlue; // 使用赛博蓝
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tag, currentX + w / 2, nextY + tagHeight / 2);
          
          currentX += w + gap;
        });
        
        nextY += tagHeight;
      }
      
      return nextY;
    },

    drawPillars(ctx, width, startY) {
      const chart = this.data.baziResult.chart_info || {};
      const cardPadding = 24;
      const cardWidth = width - cardPadding * 2;
      const cardHeight = 110;
      
      // 1. Draw Card Background
      ctx.fillStyle = 'rgba(255, 255, 255, 0.03)'; // Very subtle
      this.roundRect(ctx, cardPadding, startY, cardWidth, cardHeight, 12);
      ctx.fill();
      
      // 2. Pillars Content
      const pillars = [
        { label: '年柱', value: chart.year || chart.year_pillar || '--' },
        { label: '月柱', value: chart.month || chart.month_pillar || '--' },
        { label: '日柱', value: chart.day || chart.day_pillar || '--' },
        { label: '时柱', value: chart.hour || chart.hour_pillar || '--' }
      ];
      
      const colWidth = cardWidth / 4;
      
      pillars.forEach((p, i) => {
        const x = cardPadding + i * colWidth + colWidth / 2;
        const centerY = startY + cardHeight / 2;
        
        // Label (Top)
        ctx.fillStyle = COLORS.textSub;
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(p.label, x, centerY - 15);
        
        // Value (Bottom) - Neon Colors
        // Alternating colors for visual interest
        ctx.fillStyle = (i % 2 === 0) ? COLORS.neonBlue : COLORS.neonPurple;
        ctx.font = 'bold 22px "Songti SC", serif';
        ctx.textBaseline = 'top';
        ctx.shadowColor = (i % 2 === 0) ? COLORS.neonBlue : COLORS.neonPurple;
        ctx.shadowBlur = 4; // Glow effect
        ctx.fillText(p.value, x, centerY - 5);
        ctx.shadowBlur = 0; // Reset
      });
      
      return startY + cardHeight;
    },

    drawRadar(ctx, width, startY) {
      const radarData = this.data.baziResult.energy_radar || {};
      const height = 300;
      const center = { x: width / 2, y: startY + height / 2 };
      const radius = 90;
      
      // 1. Grid (Subtle)
      const levels = 4;
      const sides = 5;
      
      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 0.5;
      
      for (let i = 1; i <= levels; i++) {
        const currentRadius = radius * (i / levels);
        ctx.beginPath();
        for (let j = 0; j < sides; j++) {
          const angle = (Math.PI * 2 / sides) * j - Math.PI / 2;
          const x = center.x + Math.cos(angle) * currentRadius;
          const y = center.y + Math.sin(angle) * currentRadius;
          if (j === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }
      
      // Axis
      ctx.beginPath();
      for (let j = 0; j < sides; j++) {
        const angle = (Math.PI * 2 / sides) * j - Math.PI / 2;
        ctx.moveTo(center.x, center.y);
        ctx.lineTo(center.x + Math.cos(angle) * radius, center.y + Math.sin(angle) * radius);
      }
      ctx.stroke();
      
      // 2. Labels
      const labels = ['逻辑', '执行', '共情', '抗压', '创造'];
      ctx.fillStyle = COLORS.textSub;
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      
      for (let j = 0; j < sides; j++) {
        const angle = (Math.PI * 2 / sides) * j - Math.PI / 2;
        const x = center.x + Math.cos(angle) * (radius + 25);
        const y = center.y + Math.sin(angle) * (radius + 25);
        ctx.fillText(labels[j], x, y);
      }
      
      // 3. Data Line (Neon Blue, No Fill)
      const values = [
        radarData.logic || 0,
        radarData.execution || 0,
        radarData.empathy || 0,
        radarData.resilience || 0,
        radarData.creativity || 0
      ];
      
      ctx.beginPath();
      const points = [];
      for (let j = 0; j < sides; j++) {
        const angle = (Math.PI * 2 / sides) * j - Math.PI / 2;
        const value = values[j] / 100;
        const x = center.x + Math.cos(angle) * radius * value;
        const y = center.y + Math.sin(angle) * radius * value;
        points.push({x, y});
        if (j === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      
      // Glow Line
      ctx.strokeStyle = COLORS.neonBlue;
      ctx.lineWidth = 2;
      ctx.shadowColor = COLORS.neonBlue;
      ctx.shadowBlur = 8;
      ctx.stroke();
      ctx.shadowBlur = 0; // Reset
      
      // 4. White Dots at Vertices
      ctx.fillStyle = '#FFFFFF';
      points.forEach(p => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      });
      
      return startY + height;
    },

    drawMonologue(ctx, width, startY) {
      const summary = this.data.baziResult.narrative_blueprint?.summary || '';
      const padding = 24;
      const contentWidth = width - padding * 2;
      const innerPadding = 20;
      const textWidth = contentWidth - innerPadding * 2;
      
      ctx.font = '14px "PingFang SC", sans-serif';
      const lines = this.getLines(ctx, summary, textWidth);
      const lineHeight = 14 * 1.6; // 1.6em
      const boxHeight = lines.length * lineHeight + innerPadding * 2;
      
      // Card Background
      ctx.fillStyle = COLORS.cardBg;
      this.roundRect(ctx, padding, startY, contentWidth, boxHeight, 12);
      ctx.fill();
      
      // Text
      ctx.fillStyle = COLORS.textSub; // 浅灰色
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      lines.forEach((line, i) => {
        ctx.fillText(line, padding + innerPadding, startY + innerPadding + i * lineHeight);
      });
      
      return startY + boxHeight;
    },

    async drawFooter(ctx, width, height, canvas) {
      const footerHeight = 120;
      const footerY = height - footerHeight;
      const contentWidth = width - 48; // padding 24
      const centerX = width / 2;
      
      // 1. Slogan Divider (Gradient)
      const grad = ctx.createLinearGradient(centerX - 100, 0, centerX + 100, 0);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.3)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(centerX - 100, footerY);
      ctx.lineTo(centerX + 100, footerY);
      ctx.stroke();
      
      // Slogan Text
      ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('知命造命，重塑你的生命算法', centerX, footerY + 20);
      
      // 2. Content Area (Flex Layout Simulation)
      const contentY = footerY + 50;
      const qrSize = 64;
      
      // Left: Avatar + Nickname (Vertically centered relative to QR)
      // Avatar
      const avatarSize = 40;
      const avatarX = 24;
      const avatarY = contentY + (qrSize - avatarSize) / 2;
      
      ctx.save();
      ctx.beginPath();
      ctx.arc(avatarX + avatarSize/2, avatarY + avatarSize/2, avatarSize/2, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#333';
      ctx.fillRect(avatarX, avatarY, avatarSize, avatarSize);
      // Try drawing first char if no image
      ctx.fillStyle = '#FFF';
      ctx.font = '20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.data.userInfo.nickName[0] || '命', avatarX + avatarSize/2, avatarY + avatarSize/2);
      ctx.restore();
      
      // Nickname
      ctx.fillStyle = COLORS.textMain;
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText((this.data.userInfo.nickName || '有缘人') + ' 的命运蓝图', avatarX + avatarSize + 12, avatarY + avatarSize/2);
      
      // Right: QR Code
      const qrX = width - 24 - qrSize;
      const qrY = contentY;
      
      // QR Background (Rounded Rect, Darker)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      this.roundRect(ctx, qrX, qrY, qrSize, qrSize, 8);
      ctx.fill();
      
      // Draw QR Image
      const padding = 6;
      const innerQrSize = qrSize - padding * 2;
      
      try {
        const qrImage = canvas.createImage();
        await new Promise((resolve, reject) => {
          qrImage.onload = resolve;
          qrImage.onerror = reject;
          qrImage.src = '../../assets/qrcode.jpg';
        });
        
        // Draw white bg for QR content only (optional, depends on QR transparency)
        ctx.fillStyle = '#FFFFFF';
        this.roundRect(ctx, qrX + padding, qrY + padding, innerQrSize, innerQrSize, 4);
        ctx.fill();

        ctx.drawImage(qrImage, qrX + padding, qrY + padding, innerQrSize, innerQrSize);
      } catch (e) {
        // Fallback
        ctx.fillStyle = '#FFF';
        ctx.fillRect(qrX + padding, qrY + padding, innerQrSize, innerQrSize);
        ctx.fillStyle = '#000';
        ctx.font = '8px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('QR', qrX + qrSize/2, qrY + qrSize/2);
      }
    },

    // 通用圆角矩形路径绘制
    roundRect(ctx, x, y, w, h, r) {
      if (w < 2 * r) r = w / 2;
      if (h < 2 * r) r = h / 2;
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    },

    // 自动换行计算
    getLines(ctx, text, maxWidth) {
      const words = text.split('');
      const lines = [];
      let currentLine = words[0];

      for (let i = 1; i < words.length; i++) {
        const word = words[i];
        const width = ctx.measureText(currentLine + word).width;
        if (width < maxWidth) {
          currentLine += word;
        } else {
          lines.push(currentLine);
          currentLine = word;
        }
      }
      lines.push(currentLine);
      return lines;
    },

    saveImage() {
      if (!this.data.imageUrl) return;
      
      wx.saveImageToPhotosAlbum({
        filePath: this.data.imageUrl,
        success: () => {
          wx.showToast({ title: '保存成功', icon: 'success' });
          this.closeModal();
        },
        fail: (err) => {
          if (err.errMsg.includes('auth deny') || err.errMsg.includes('auth denied')) {
            wx.showModal({
              title: '提示',
              content: '需要您授权保存图片到相册',
              success: (res) => {
                if (res.confirm) {
                  wx.openSetting({
                    success: (settingRes) => {
                      if (settingRes.authSetting['scope.writePhotosAlbum']) {
                        this.saveImage();
                      }
                    }
                  });
                }
              }
            });
          } else {
            wx.showToast({ title: '保存失败', icon: 'none' });
          }
        }
      });
    }
  }
});
