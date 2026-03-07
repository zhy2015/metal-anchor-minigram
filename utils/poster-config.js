/**
 * 生成海报配置 (Painter JSON)
 * @param {Object} dailyData 
 * @param {String} qrcodePath 
 */
function generatePosterData(dailyData, qrcodePath) {
  const energy = dailyData.energy_index || 0;
  const narrative = dailyData.narrative || '';
  const keyword = dailyData.core_keyword || '';
  const lucky = dailyData.lucky_anchor || '';
  const doText = dailyData.do_advice || '';
  const dontText = dailyData.dont_advice || '';

  // 1. 基础配置
  const palette = {
    width: 750,
    height: 1334, // 9:16
    background: '#0a0f1c', // 深色背景
    views: [
      // 背景纹理 (简化：深色矩形)
      {
        type: 'rect',
        css: { left: 0, top: 0, width: 750, height: 1334, color: '#0a0f1c' }
      },

      // --- Header ---
      {
        type: 'text',
        text: '心灵锚点',
        css: {
          left: 375, top: 80, fontSize: 36, color: 'rgba(255,255,255,0.8)',
          textAlign: 'center', fontWeight: 'bold'
        }
      },
      {
        type: 'text',
        text: 'MENTAL ANCHOR',
        css: {
          left: 375, top: 130, fontSize: 20, color: 'rgba(255,255,255,0.4)',
          textAlign: 'center', letterSpacing: '4rpx'
        }
      },

      // --- Core Energy Circle (简化版：画两个同心圆) ---
      // 外圆 (背景)
      {
        type: 'arc',
        css: {
          left: 255, top: 240, width: 240, height: 240,
          color: 'transparent', borderColor: 'rgba(255,255,255,0.1)', borderWidth: 16
        }
      },
      // 内圆 (进度条 - 实际上 Painter 支持 arc 进度，这里简化全圆示意，或者用文字代替)
      // 由于简化版 Renderer 不支持 arc 进度，我们直接展示文字
      {
        type: 'text',
        text: `${energy}`,
        css: {
          left: 375, top: 310, fontSize: 100, color: '#2ecc71',
          textAlign: 'center', fontWeight: 'bold'
        }
      },
      {
        type: 'text',
        text: 'ENERGY INDEX',
        css: {
          left: 375, top: 430, fontSize: 20, color: 'rgba(255,255,255,0.5)',
          textAlign: 'center'
        }
      },

      // --- Narrative (核心文案) ---
      {
        type: 'text',
        text: `“${narrative}”`,
        css: {
          left: 80, top: 600, width: 590, fontSize: 32, lineHeight: 54,
          color: 'rgba(255,255,255,0.9)', textAlign: 'center', maxLines: 5
        }
      },

      // --- Bottom Info ---
      // Keyword
      {
        type: 'rect',
        css: {
          left: 275, top: 520, width: 200, height: 60, color: 'rgba(255,255,255,0.1)',
          borderRadius: 30
        }
      },
      {
        type: 'text',
        text: keyword,
        css: {
          left: 375, top: 532, fontSize: 28, color: '#ffffff',
          textAlign: 'center'
        }
      },

      // Left Bottom: Advice & Lucky (Width 65% ~ 480px)
      {
        type: 'text',
        text: '宜',
        css: { left: 60, top: 980, fontSize: 24, color: '#34d399', fontWeight: 'bold' }
      },
      {
        type: 'text',
        text: doText,
        css: { left: 100, top: 980, width: 450, fontSize: 24, color: 'rgba(255,255,255,0.7)', maxLines: 2, lineHeight: 36 }
      },
      {
        type: 'text',
        text: '忌',
        css: { left: 60, top: 1060, fontSize: 24, color: '#fb7185', fontWeight: 'bold' }
      },
      {
        type: 'text',
        text: dontText,
        css: { left: 100, top: 1060, width: 450, fontSize: 24, color: 'rgba(255,255,255,0.7)', maxLines: 2, lineHeight: 36 }
      },
      
      {
        type: 'text',
        text: '⚓ 幸运锚点',
        css: { left: 60, top: 1150, fontSize: 24, color: '#60a5fa', fontWeight: 'bold' }
      },
      {
        type: 'rect',
        css: {
          left: 60, top: 1190, width: 240, height: 50, color: 'rgba(59,130,246,0.1)',
          borderRadius: 10
        }
      },
      {
        type: 'text',
        text: lucky,
        css: {
          left: 180, top: 1200, width: 220, fontSize: 24, color: '#93c5fd', textAlign: 'center', maxLines: 1
        }
      },

      // Right Bottom: QR Code (Fixed at Bottom Right)
      // QR Code Background
      {
        type: 'rect',
        css: {
          left: 560, top: 1070, width: 160, height: 160, color: '#ffffff',
          borderRadius: 16
        }
      },
      {
        type: 'image',
        url: qrcodePath,
        css: {
          left: 570, top: 1080, width: 140, height: 140, borderRadius: 0
        }
      },
      {
        type: 'text',
        text: '长按识别',
        css: {
          left: 640, top: 1240, fontSize: 20, color: 'rgba(255,255,255,0.4)',
          textAlign: 'center'
        }
      }
    ]
  };

  return palette;
}

module.exports = { generatePosterData };
