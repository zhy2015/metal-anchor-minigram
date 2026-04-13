/**
 * 生成更偏“杂志封面感”的分享海报
 * @param {Object} dailyData
 * @param {String} qrcodePath
 * @param {String} currentDate
 */
function generatePosterData(dailyData, qrcodePath, currentDate = '') {
  const energy = Number(dailyData.energy_index || 0);
  const keyword = dailyData.core_keyword || '今日轻签';
  const narrative = dailyData.narrative || '今天适合把注意力收回自己手里，先做好真正重要的事。';
  const lucky = dailyData.lucky_anchor || '先稳节奏，再做关键决定';
  const dateText = currentDate || 'TODAY';

  return {
    width: 750,
    height: 1334,
    background: '#080a0f',
    views: [
      {
        type: 'rect',
        css: { left: 0, top: 0, width: 750, height: 1334, color: '#080a0f' }
      },
      {
        type: 'rect',
        css: {
          left: 28,
          top: 28,
          width: 694,
          height: 1278,
          color: 'rgba(255,255,255,0.022)',
          borderRadius: 42
        }
      },

      {
        type: 'text',
        text: 'MENTAL ANCHOR',
        css: {
          left: 62,
          top: 88,
          width: 260,
          fontSize: 18,
          color: 'rgba(255,255,255,0.32)',
          letterSpacing: 6
        }
      },
      {
        type: 'text',
        text: dateText,
        css: {
          left: 500,
          top: 88,
          width: 188,
          fontSize: 20,
          color: 'rgba(255,255,255,0.34)',
          textAlign: 'right'
        }
      },

      {
        type: 'text',
        text: '今日轻签',
        css: {
          left: 62,
          top: 182,
          width: 300,
          fontSize: 72,
          color: '#ffffff',
          fontWeight: 'bold'
        }
      },
      {
        type: 'text',
        text: keyword,
        css: {
          left: 66,
          top: 286,
          width: 280,
          fontSize: 26,
          color: 'rgba(228,194,128,0.92)',
          fontWeight: 'bold'
        }
      },

      {
        type: 'arc',
        css: {
          left: 500,
          top: 176,
          width: 148,
          height: 148,
          color: 'transparent',
          borderColor: 'rgba(228,194,128,0.16)',
          borderWidth: 8
        }
      },
      {
        type: 'text',
        text: `${energy}`,
        css: {
          left: 500,
          top: 212,
          width: 148,
          fontSize: 62,
          color: '#e8c280',
          textAlign: 'center',
          fontWeight: 'bold'
        }
      },
      {
        type: 'text',
        text: '%',
        css: {
          left: 500,
          top: 286,
          width: 148,
          fontSize: 20,
          color: 'rgba(255,255,255,0.36)',
          textAlign: 'center'
        }
      },

      {
        type: 'rect',
        css: {
          left: 62,
          top: 420,
          width: 626,
          height: 1,
          color: 'rgba(255,255,255,0.06)'
        }
      },

      {
        type: 'text',
        text: narrative,
        css: {
          left: 62,
          top: 468,
          width: 540,
          fontSize: 42,
          lineHeight: 68,
          color: 'rgba(255,255,255,0.94)',
          maxLines: 4
        }
      },

      {
        type: 'text',
        text: 'TODAY ANCHOR',
        css: {
          left: 62,
          top: 884,
          width: 220,
          fontSize: 18,
          color: 'rgba(255,255,255,0.28)',
          letterSpacing: 5
        }
      },
      {
        type: 'text',
        text: lucky,
        css: {
          left: 62,
          top: 926,
          width: 420,
          fontSize: 30,
          lineHeight: 46,
          color: '#e8c280',
          maxLines: 2
        }
      },

      {
        type: 'rect',
        css: {
          left: 540,
          top: 1032,
          width: 116,
          height: 116,
          color: '#ffffff',
          borderRadius: 20
        }
      },
      {
        type: 'image',
        url: qrcodePath,
        css: {
          left: 550,
          top: 1042,
          width: 96,
          height: 96
        }
      },

      {
        type: 'text',
        text: 'SCAN FOR FULL READING',
        css: {
          left: 62,
          top: 1168,
          width: 320,
          fontSize: 18,
          color: 'rgba(255,255,255,0.28)',
          letterSpacing: 4
        }
      },
      {
        type: 'text',
        text: '把今天过顺一点',
        css: {
          left: 62,
          top: 1208,
          width: 320,
          fontSize: 34,
          color: '#ffffff',
          fontWeight: 'bold'
        }
      },
      {
        type: 'text',
        text: '长按识别查看完整每日一算',
        css: {
          left: 62,
          top: 1256,
          width: 320,
          fontSize: 22,
          color: 'rgba(255,255,255,0.42)'
        }
      }
    ]
  };
}

module.exports = { generatePosterData };
