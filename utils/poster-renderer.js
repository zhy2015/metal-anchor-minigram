// miniprogram/utils/poster-renderer.js

/**
 * 一个轻量级的 Canvas 2D 海报绘制引擎 (模拟 Painter 的 JSON 配置风格)
 * 专门用于替代手写 Canvas API
 */
class PosterRenderer {
  constructor(canvas, width, height, pixelRatio) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = width;
    this.height = height;
    this.pixelRatio = pixelRatio;
    
    // 初始化画布尺寸
    canvas.width = width * pixelRatio;
    canvas.height = height * pixelRatio;
    this.ctx.scale(pixelRatio, pixelRatio);
  }

  /**
   * 绘制 Palette 配置
   * @param {Object} palette - 类似 Painter 的配置对象
   * {
   *   width: 750,
   *   height: 1334,
   *   background: '#000000',
   *   views: [
   *     { type: 'rect', css: { ... } },
   *     { type: 'text', text: '...', css: { ... } },
   *     { type: 'image', url: '...', css: { ... } },
   *     { type: 'arc', css: { ... } } // 简单圆/环
   *   ]
   * }
   */
  async draw(palette) {
    const { background, views } = palette;

    // 1. 绘制背景
    if (background) {
      this.ctx.fillStyle = background;
      this.ctx.fillRect(0, 0, this.width, this.height);
    }

    // 2. 绘制 Views
    for (const view of views) {
      await this.drawView(view);
    }
  }

  async drawView(view) {
    const { type, css, text, url } = view;
    // 基础定位
    const left = this.rpx2px(css.left || 0);
    const top = this.rpx2px(css.top || 0);
    const width = this.rpx2px(css.width || 0);
    const height = this.rpx2px(css.height || 0);
    const color = css.color || '#ffffff';
    const fontSize = this.rpx2px(css.fontSize || 28);
    const borderRadius = this.rpx2px(css.borderRadius || 0);

    this.ctx.save();

    if (type === 'rect') {
      this.ctx.fillStyle = color;
      if (borderRadius > 0) {
        this.roundRect(left, top, width, height, borderRadius);
        this.ctx.fill();
      } else {
        this.ctx.fillRect(left, top, width, height);
      }
    } else if (type === 'text') {
      this.ctx.font = `${css.fontWeight || 'normal'} ${fontSize}px sans-serif`;
      this.ctx.fillStyle = color;
      this.ctx.textBaseline = 'top';
      
      // 文本对齐
      const align = css.textAlign || 'left';
      this.ctx.textAlign = align;
      let x = left;
      if (align === 'center') x = left + width / 2;
      else if (align === 'right') x = left + width;

      // 自动换行处理
      if (css.maxLines) {
        this.wrapText(text, x, top, width, css.lineHeight ? this.rpx2px(css.lineHeight) : fontSize * 1.4, css.maxLines);
      } else {
        this.ctx.fillText(text, x, top);
      }
    } else if (type === 'image') {
      try {
        const img = await this.loadImage(url);
        
        // 圆角裁切
        if (borderRadius > 0) {
          this.ctx.beginPath();
          this.roundRect(left, top, width, height, borderRadius);
          this.ctx.clip();
        }
        
        // 透明度
        if (css.opacity !== undefined) {
          this.ctx.globalAlpha = css.opacity;
        }

        this.ctx.drawImage(img, left, top, width, height);
      } catch (e) {
        console.error('Image load failed', url, e);
      }
    } else if (type === 'arc') {
      // 绘制圆环或圆
      const centerX = left + width / 2;
      const centerY = top + height / 2;
      const radius = width / 2;
      
      this.ctx.beginPath();
      this.ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
      
      if (css.color) {
        this.ctx.fillStyle = css.color;
        this.ctx.fill();
      }
      if (css.borderColor) {
        this.ctx.lineWidth = this.rpx2px(css.borderWidth || 2);
        this.ctx.strokeStyle = css.borderColor;
        this.ctx.stroke();
      }
    }

    this.ctx.restore();
  }

  // 工具：加载图片
  loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = this.canvas.createImage();
      img.onload = () => resolve(img);
      img.onerror = (e) => reject(e);
      img.src = src;
    });
  }

  // 工具：绘制圆角矩形路径
  roundRect(x, y, w, h, r) {
    if (w < 2 * r) r = w / 2;
    if (h < 2 * r) r = h / 2;
    this.ctx.beginPath();
    this.ctx.moveTo(x + r, y);
    this.ctx.arcTo(x + w, y, x + w, y + h, r);
    this.ctx.arcTo(x + w, y + h, x, y + h, r);
    this.ctx.arcTo(x, y + h, x, y, r);
    this.ctx.arcTo(x, y, x + w, y, r);
    this.ctx.closePath();
  }

  // 工具：文本自动换行
  wrapText(text, x, y, maxWidth, lineHeight, maxLines) {
    const words = text.split('');
    let line = '';
    let lineCount = 0;

    for (let n = 0; n < words.length; n++) {
      const testLine = line + words[n];
      const metrics = this.ctx.measureText(testLine);
      const testWidth = metrics.width;
      
      if (testWidth > maxWidth && n > 0) {
        this.ctx.fillText(line, x, y);
        line = words[n];
        y += lineHeight;
        lineCount++;
        if (lineCount >= maxLines) {
          // 超出最大行数，最后一行加省略号（简化处理，暂不加省略号）
          return;
        }
      } else {
        line = testLine;
      }
    }
    this.ctx.fillText(line, x, y);
  }

  // 这里的 width 是设计稿宽度 (通常 750rpx)
  rpx2px(rpx) {
    return rpx * (this.width / 750);
  }
}

module.exports = { PosterRenderer };
