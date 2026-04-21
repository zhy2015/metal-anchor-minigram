const app = getApp();
const { consumeRechargeSuccess, navigateToRecharge } = require('../../utils/pay');
const ENERGY_CANVAS_MAX_DPR = 2;
const ENERGY_FRAME_MS = 16;
const ENERGY_TAU = Math.PI * 2;
const INNER_LAYER_COUNT = 3;
const OUTER_LAYER_COUNT = 6;
const INNER_PULSE_MS = 4000;
const OUTER_PULSE_MS = 6000;
const REMOTE_ASSET_BASE = 'https://ly-1367377246.cos.ap-guangzhou.myqcloud.com/metal-anchor/y20260420';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function lerp(start, end, amount) {
  return start + (end - start) * amount;
}

function pulseWave(now, duration, phase = 0) {
  return (Math.sin((now / duration) * ENERGY_TAU + phase) + 1) * 0.5;
}

function buildLayerAnchorAngle(layer, index, count) {
  const baseAngle = (ENERGY_TAU / Math.max(count, 1)) * index;

  if (layer === 'inner') {
    const offsets = [-0.32, 0.14, 0.38];
    return baseAngle + (offsets[index] || 0);
  }

  const offsets = [-0.12, 0.05, 0.16, -0.08, 0.11, -0.06];
  return baseAngle + (offsets[index] || 0);
}

Page({
  data: {
    currentDate: '',
    displayEnergy: 0,
    energyFieldState: 'diffuse',
    energyGlowOpacity: 0.4,
    energyFieldScale: 0.92,
    showEnergyCanvas: true,
    userName: '',
    userGender: '',
    dailyData: {
      energy_index: 0,
      core_keyword: '加载中...',
      do_advice: '...',
      dont_advice: '...',
      lucky_anchor: '...',
      narrative: ''
    },
    loading: false,
    showDetail: false,
    showBirthModal: false,
    showPayModal: false,
    showPosterCanvas: false,
    currentPayModule: null,
    dateRange: [[], [], [], []],
    dateIndex: [0, 0, 0, 0],
    birthDateStr: '',
    modules: [
      {
        id: 'bazi',
        name: '生命说明书',
        desc: '解码你的出厂设置与天赋蓝图',
        bgImage: `${REMOTE_ASSET_BASE}/module-bazi.png`,
        iconImage: `${REMOTE_ASSET_BASE}/module-bazi.png`,
        path: '/pages/bazi/index',
        isLarge: true,
        price: '19'
      },
      {
        id: 'hand',
        name: '灵觉手相',
        desc: '掌纹肌理的岁月密码',
        bgImage: `${REMOTE_ASSET_BASE}/module-hand.png`,
        iconImage: `${REMOTE_ASSET_BASE}/module-hand.png`,
        path: '/pages/hand/index',
        isLarge: false,
        price: '19'
      },
      {
        id: 'face',
        name: '玄机面相',
        desc: '五官气色的隐秘启示',
        bgImage: `${REMOTE_ASSET_BASE}/module-face.png`,
        iconImage: `${REMOTE_ASSET_BASE}/module-face.png`,
        path: '/pages/face/index',
        isLarge: false,
        price: '19'
      },
      {
        id: 'tarot',
        name: '潜意识投射',
        desc: '直面内心的镜像',
        bgImage: `${REMOTE_ASSET_BASE}/module-tarot.png`,
        iconImage: `${REMOTE_ASSET_BASE}/module-tarot.png`,
        path: '/pages/tarot/index',
        isLarge: false,
        price: '9'
      },
      {
        id: 'dream',
        name: '梦境解码器',
        desc: '解析潜意识信号',
        bgImage: `${REMOTE_ASSET_BASE}/module-dream.png`,
        iconImage: `${REMOTE_ASSET_BASE}/module-dream.png`,
        path: '/pages/dream/index',
        isLarge: false,
        price: '9'
      },
      {
        id: 'decision',
        name: '决策推演',
        desc: '时空态势感知',
        bgImage: `${REMOTE_ASSET_BASE}/module-decision.png`,
        iconImage: `${REMOTE_ASSET_BASE}/module-decision.png`,
        path: '/pages/decision/index',
        isLarge: false,
        price: '9'
      },
      {
        id: 'relationship',
        name: '亲密关系',
        desc: '双人磁场动力学',
        bgImage: `${REMOTE_ASSET_BASE}/module-relationship.png`,
        iconImage: `${REMOTE_ASSET_BASE}/module-relationship.png`,
        path: '/pages/relationship/index',
        isLarge: false,
        price: '9',
        isRelationship: true
      }
    ]
  },

  async onLoad(options) {
    this.initDateRange();
    this.updateDate(new Date());
    await Promise.resolve(
      app.loginPromise || (typeof app.ensureLoggedIn === 'function' ? app.ensureLoggedIn() : null)
    ).catch((error) => {
      console.warn('Index page login bootstrap failed:', error);
    });
    if (options && options.inviter_id) {
      this.handleInvite(options.inviter_id);
    }
    this.fetchDailyAnchor();
  },

  onReady() {
    if (this.data.showEnergyCanvas) {
      this.setupEnergyCanvas();
    }
  },

  onShow() {
    const rechargePayload = consumeRechargeSuccess('/pages/index/index');
    if (rechargePayload) {
      const targetModule = this.data.modules.find(
        (item) => item.id === rechargePayload.moduleId
      ) || null;

      wx.showToast({
        title: '灵石已归位，可立即开启推演',
        icon: 'none',
        duration: 1800
      });

      if (targetModule && rechargePayload.reopenPayModal) {
        this.setOverlayState({
          showPayModal: true,
          currentPayModule: targetModule
        });
      }
    }

    if (!this.data.showEnergyCanvas) {
      return;
    }

    if (this.energyScene) {
      this.resumeEnergyAnimation();
      return;
    }

    this.setupEnergyCanvas();
  },

  onHide() {
    this.pauseEnergyAnimation();
  },

  onUnload() {
    this.pauseEnergyAnimation();
    this.energyScene = null;
    this.energySceneInitPromise = null;

    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  },

  handleInvite(inviterId) {
    setTimeout(() => {
      wx.request({
        url: `${app.globalData.baseUrl}/api/user/bind_inviter`,
        method: 'POST',
        header: app.buildHeaders(),
        data: { inviter_id: parseInt(inviterId) },
        success: (res) => {
          if (res.data && res.data.success) {
            console.log('预绑定成功:', res.data.message);
          }
        }
      });
    }, 1500);
  },

  initDateRange() {
    const years = [];
    const months = [];
    const days = [];
    const hours = [];
    const currentYear = new Date().getFullYear();

    for (let i = currentYear; i >= 1900; i--) years.push(i + '年');
    for (let i = 1; i <= 12; i++) months.push(i + '月');
    for (let i = 1; i <= 31; i++) days.push(i + '日');
    for (let i = 0; i < 24; i++) hours.push(i + ':00');

    this.setData({
      dateRange: [years, months, days, hours],
      dateIndex: [30, 0, 0, 12]
    });
  },

  async setupEnergyCanvas() {
    if (this.energyScene && this.energyScene.ctx) {
      this.resumeEnergyAnimation();
      return true;
    }

    if (this.energySceneInitPromise) {
      return this.energySceneInitPromise;
    }

    this.energySceneInitPromise = new Promise((resolve) => {
      const query = wx.createSelectorQuery();
      query.select('#energyCanvas').fields({ node: true, size: true }).exec((res) => {
        const canvasInfo = res && res[0];

        if (!canvasInfo || !canvasInfo.node) {
          console.warn('Energy canvas not found');
          this.energySceneInitPromise = null;
          resolve(false);
          return;
        }

        const canvas = canvasInfo.node;
        const ctx = canvas.getContext('2d');
        const systemInfo = wx.getSystemInfoSync();
        const dpr = Math.min(systemInfo.pixelRatio || 1, ENERGY_CANVAS_MAX_DPR);
        const width = canvasInfo.width;
        const height = canvasInfo.height;

        canvas.width = width * dpr;
        canvas.height = height * dpr;
        ctx.scale(dpr, dpr);

        const initialEnergy = Number(this.data.displayEnergy || this.data.dailyData.energy_index || 0);
        const particleCount = this.getEnergyParticleCount(systemInfo);
        const particles = this.createEnergyParticles(particleCount, width, height);
        const innerParticles = particles.slice(0, INNER_LAYER_COUNT);
        const outerParticles = particles.slice(INNER_LAYER_COUNT);

        this.energyScene = {
          canvas,
          ctx,
          width,
          height,
          dpr,
          particleCount,
          particles,
          innerParticles,
          outerParticles,
          active: false,
          frameHandle: null,
          frameMode: 'timeout',
          lastFrameAt: 0,
          currentEnergy: initialEnergy,
          targetEnergy: initialEnergy
        };

        this.resumeEnergyAnimation();
        this.energySceneInitPromise = null;
        resolve(true);
      });
    });

    return this.energySceneInitPromise;
  },

  getEnergyParticleCount(systemInfo = {}) {
    void systemInfo;
    return INNER_LAYER_COUNT + OUTER_LAYER_COUNT;
  },

  createEnergyParticles(count, width, height) {
    void count;
    const particles = [];
    const layers = [
      {
        name: 'inner',
        count: INNER_LAYER_COUNT,
        pulseBase: INNER_PULSE_MS,
        sizeMin: 4.8,
        sizeJitter: 1.8,
        haloMin: 4.8,
        haloJitter: 1.7,
        coreMin: 0.62,
        coreJitter: 0.16,
        driftMin: 4.2,
        driftJitter: 4.2
      },
      {
        name: 'outer',
        count: OUTER_LAYER_COUNT,
        pulseBase: OUTER_PULSE_MS,
        sizeMin: 3.1,
        sizeJitter: 1.1,
        haloMin: 3.2,
        haloJitter: 1.3,
        coreMin: 0.36,
        coreJitter: 0.18,
        driftMin: 6.4,
        driftJitter: 5.4
      }
    ];

    layers.forEach((layer) => {
      for (let index = 0; index < layer.count; index += 1) {
        const isInner = layer.name === 'inner';
        const particle = {
          layer: layer.name,
          slotIndex: index,
          slotCount: layer.count,
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          size: layer.sizeMin + Math.random() * layer.sizeJitter,
          coreAlpha: layer.coreMin + Math.random() * layer.coreJitter,
          haloScale: layer.haloMin + Math.random() * layer.haloJitter,
          brightness: isInner ? 0.84 + Math.random() * 0.18 : 0.58 + Math.random() * 0.2,
          pulseDuration: layer.pulseBase * (0.9 + Math.random() * 0.2),
          pulsePhase: Math.random() * ENERGY_TAU,
          pulseDepth: isInner ? 0.82 + Math.random() * 0.22 : 0.56 + Math.random() * 0.18,
          baseAngle: buildLayerAnchorAngle(layer.name, index, layer.count),
          angleJitter: isInner ? 0.18 + Math.random() * 0.12 : 0.08 + Math.random() * 0.08,
          angleDriftSpeed: isInner ? 0.00018 + Math.random() * 0.00008 : 0.00012 + Math.random() * 0.00006,
          angleDriftPhase: Math.random() * ENERGY_TAU,
          radiusBias: isInner ? 0.92 + Math.random() * 0.18 : 0.9 + Math.random() * 0.14,
          ellipseX: isInner ? 0.92 + Math.random() * 0.16 : 0.94 + Math.random() * 0.12,
          ellipseY: isInner ? 0.88 + Math.random() * 0.14 : 0.9 + Math.random() * 0.1,
          driftRange: layer.driftMin + Math.random() * layer.driftJitter,
          driftPhaseX: Math.random() * ENERGY_TAU,
          driftPhaseY: Math.random() * ENERGY_TAU,
          driftSpeedX: isInner ? 0.00028 + Math.random() * 0.0001 : 0.0002 + Math.random() * 0.00008,
          driftSpeedY: isInner ? 0.00024 + Math.random() * 0.00008 : 0.00017 + Math.random() * 0.00008,
          swirlPhase: Math.random() * ENERGY_TAU,
          swirlMix: 0.52 + Math.random() * 0.42
        };

        this.resetEnergyParticle(particle, width, height);
        particles.push(particle);
      }
    });

    return particles;
  },

  resetEnergyParticle(particle, width, height) {
    const centerX = width * 0.5;
    const centerY = height * 0.52;
    const baseRadius = particle.layer === 'inner'
      ? Math.min(width, height) * 0.31
      : Math.min(width, height) * 0.39;

    particle.x = centerX + Math.cos(particle.baseAngle) * baseRadius * particle.ellipseX;
    particle.y = centerY + Math.sin(particle.baseAngle) * baseRadius * particle.ellipseY;
    particle.vx = 0;
    particle.vy = 0;
  },

  resumeEnergyAnimation() {
    if (!this.energyScene) {
      return;
    }

    if (this.energyScene.active) {
      return;
    }

    this.energyScene.active = true;
    this.energyScene.lastFrameAt = 0;
    this.scheduleEnergyFrame();
  },

  pauseEnergyAnimation() {
    if (!this.energyScene) {
      return;
    }

    this.energyScene.active = false;
    this.cancelEnergyFrame();
  },

  scheduleEnergyFrame() {
    const scene = this.energyScene;

    if (!scene || !scene.active || scene.frameHandle) {
      return;
    }

    const tick = (now) => {
      const latestScene = this.energyScene;

      if (!latestScene) {
        return;
      }

      latestScene.frameHandle = null;

      if (!latestScene.active) {
        return;
      }

      this.renderEnergyScene(typeof now === 'number' ? now : Date.now());
      this.scheduleEnergyFrame();
    };

    if (scene.canvas && typeof scene.canvas.requestAnimationFrame === 'function') {
      scene.frameMode = 'raf';
      scene.frameHandle = scene.canvas.requestAnimationFrame(tick);
      return;
    }

    scene.frameMode = 'timeout';
    scene.frameHandle = setTimeout(() => tick(Date.now()), ENERGY_FRAME_MS);
  },

  cancelEnergyFrame() {
    const scene = this.energyScene;

    if (!scene || !scene.frameHandle) {
      return;
    }

    if (
      scene.frameMode === 'raf' &&
      scene.canvas &&
      typeof scene.canvas.cancelAnimationFrame === 'function'
    ) {
      scene.canvas.cancelAnimationFrame(scene.frameHandle);
    } else {
      clearTimeout(scene.frameHandle);
    }

    scene.frameHandle = null;
  },

  renderEnergyScene(now) {
    const scene = this.energyScene;

    if (!scene) {
      return;
    }

    const frameDelta = scene.lastFrameAt
      ? clamp((now - scene.lastFrameAt) / 16.67, 0.75, 1.8)
      : 1;

    scene.lastFrameAt = now;
    scene.currentEnergy = lerp(
      scene.currentEnergy,
      scene.targetEnergy,
      clamp(0.08 * frameDelta, 0.04, 0.18)
    );

    const {
      ctx,
      width,
      height,
      particles,
      innerParticles,
      outerParticles
    } = scene;
    const field = this.buildEnergyField(scene, now);

    ctx.clearRect(0, 0, width, height);
    this.drawEnergyBackdrop(scene, now, field);

    for (let index = 0; index < particles.length; index += 1) {
      const particle = particles[index];
      this.stepEnergyParticle(scene, particle, now, frameDelta, field);
    }

    this.drawEnergyConstellation(
      scene,
      outerParticles,
      {
        fillStyle: `rgba(185, 150, 103, ${0.014 + field.energyRatio * 0.02})`,
        strokeStyle: `rgba(220, 196, 154, ${0.04 + field.energyRatio * 0.06})`,
        lineWidth: Math.max(0.9, field.minSize * 0.004),
        shadowBlur: field.minSize * 0.05,
        shadowColor: `rgba(220, 196, 154, ${0.08 + field.energyRatio * 0.04})`
      }
    );
    this.drawEnergyConstellation(
      scene,
      innerParticles,
      {
        fillStyle: `rgba(242, 234, 219, ${0.026 + field.energyRatio * 0.034})`,
        strokeStyle: `rgba(255, 248, 238, ${0.08 + field.energyRatio * 0.1})`,
        lineWidth: Math.max(1.1, field.minSize * 0.005),
        shadowBlur: field.minSize * 0.08,
        shadowColor: `rgba(255, 247, 236, ${0.12 + field.energyRatio * 0.08})`
      }
    );

    for (let index = 0; index < particles.length; index += 1) {
      const particle = particles[index];
      this.drawEnergyParticle(scene, particle, now, field);
    }

    this.applyEnergyEdgeFade(scene, field);
  },

  buildEnergyField(scene, now) {
    const { width, height, currentEnergy } = scene;
    const minSize = Math.min(width, height);
    const energyRatio = clamp(currentEnergy / 100, 0, 1);
    const centerX = width * 0.5;
    const centerY = height * 0.52;
    const sharedDriftX = Math.sin(now * 0.00009 + 0.6) * lerp(minSize * 0.026, minSize * 0.012, energyRatio);
    const sharedDriftY = Math.cos(now * 0.00007 + 1.2) * lerp(minSize * 0.022, minSize * 0.011, energyRatio);

    return {
      minSize,
      energyRatio,
      centerX,
      centerY,
      coreLimit: minSize * 0.245,
      outerLimit: minSize * 0.46,
      inner: {
        centerX: centerX + sharedDriftX * 0.42 + Math.cos(now * 0.00017 + 0.4) * minSize * 0.01,
        centerY: centerY + sharedDriftY * 0.42 + Math.sin(now * 0.00015 + 1.9) * minSize * 0.008,
        rotation: -now * 0.000045 + Math.sin(now * 0.00013 + 1.2) * 0.18,
        baseRadius: lerp(minSize * 0.34, minSize * 0.29, energyRatio),
        scatter: lerp(minSize * 0.038, minSize * 0.018, energyRatio),
        breathAmplitude: lerp(minSize * 0.012, minSize * 0.032, energyRatio),
        glowBoost: lerp(0.92, 1.48, energyRatio),
        looseness: lerp(1.18, 0.78, energyRatio)
      },
      outer: {
        centerX: centerX + sharedDriftX * 0.9 + Math.cos(now * 0.00006 + 1.7) * minSize * 0.015,
        centerY: centerY + sharedDriftY * 0.9 + Math.sin(now * 0.00008 + 2.1) * minSize * 0.012,
        rotation: now * 0.000072 + Math.sin(now * 0.00011 + 0.4) * 0.16,
        baseRadius: lerp(minSize * 0.42, minSize * 0.35, energyRatio),
        scatter: lerp(minSize * 0.052, minSize * 0.024, energyRatio),
        breathAmplitude: lerp(minSize * 0.01, minSize * 0.024, energyRatio),
        glowBoost: lerp(0.78, 1.12, energyRatio),
        looseness: lerp(1.28, 0.88, energyRatio)
      }
    };
  },

  drawEnergyBackdrop(scene, now, field) {
    const { ctx, width, height } = scene;
    const { energyRatio, centerX, centerY, inner, outer, minSize } = field;

    const fieldGlow = ctx.createRadialGradient(
      width * 0.44,
      height * 0.42,
      0,
      width * 0.5,
      height * 0.52,
      width * 0.5
    );
    fieldGlow.addColorStop(0, `rgba(242, 234, 219, ${0.04 + energyRatio * 0.08})`);
    fieldGlow.addColorStop(0.4, `rgba(185, 150, 103, ${0.08 + energyRatio * 0.09})`);
    fieldGlow.addColorStop(1, 'rgba(8, 12, 15, 0)');
    ctx.fillStyle = fieldGlow;
    ctx.fillRect(0, 0, width, height);

    const undercurrent = ctx.createLinearGradient(
      width * 0.12,
      height * 0.76,
      width * 0.88,
      height * 0.24
    );
    undercurrent.addColorStop(0, 'rgba(12, 18, 22, 0)');
    undercurrent.addColorStop(0.42, `rgba(74, 92, 102, ${0.04 + energyRatio * 0.04})`);
    undercurrent.addColorStop(1, 'rgba(12, 18, 22, 0)');
    ctx.fillStyle = undercurrent;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(outer.centerX, outer.centerY);
    ctx.rotate(outer.rotation * 0.38);
    ctx.scale(1.1, 0.78);
    const outerAura = ctx.createRadialGradient(
      0,
      0,
      outer.baseRadius * 0.18,
      0,
      0,
      outer.baseRadius * 1.28
    );
    outerAura.addColorStop(0, `rgba(220, 196, 154, ${0.06 + energyRatio * 0.04})`);
    outerAura.addColorStop(0.5, `rgba(185, 150, 103, ${0.08 + energyRatio * 0.08})`);
    outerAura.addColorStop(1, 'rgba(185, 150, 103, 0)');
    ctx.fillStyle = outerAura;
    ctx.beginPath();
    ctx.arc(0, 0, outer.baseRadius * 1.28, 0, ENERGY_TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(inner.centerX, inner.centerY);
    ctx.rotate(inner.rotation * -0.52);
    ctx.scale(1.02, 0.84);
    const innerAura = ctx.createRadialGradient(
      0,
      0,
      inner.baseRadius * 0.14,
      0,
      0,
      inner.baseRadius * 1.18
    );
    innerAura.addColorStop(0, `rgba(255, 248, 238, ${0.08 + energyRatio * 0.08})`);
    innerAura.addColorStop(0.48, `rgba(242, 234, 219, ${0.08 + energyRatio * 0.12})`);
    innerAura.addColorStop(1, 'rgba(242, 234, 219, 0)');
    ctx.fillStyle = innerAura;
    ctx.beginPath();
    ctx.arc(0, 0, inner.baseRadius * 1.18, 0, ENERGY_TAU);
    ctx.fill();
    ctx.restore();

    const centerVeil = ctx.createRadialGradient(
      centerX,
      centerY,
      minSize * 0.04,
      centerX,
      centerY,
      minSize * 0.24
    );
    centerVeil.addColorStop(0, `rgba(255, 250, 242, ${0.06 + energyRatio * 0.08})`);
    centerVeil.addColorStop(1, 'rgba(255, 250, 242, 0)');
    ctx.fillStyle = centerVeil;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(Math.sin(now * 0.00006 + 0.8) * 0.18);
    const veil = ctx.createLinearGradient(-minSize * 0.32, 0, minSize * 0.32, 0);
    veil.addColorStop(0, 'rgba(242, 234, 219, 0)');
    veil.addColorStop(0.46, `rgba(242, 234, 219, ${0.02 + energyRatio * 0.04})`);
    veil.addColorStop(1, 'rgba(242, 234, 219, 0)');
    ctx.fillStyle = veil;
    ctx.fillRect(-minSize * 0.34, -minSize * 0.24, minSize * 0.68, minSize * 0.48);
    ctx.restore();
  },

  applyEnergyEdgeFade(scene, field) {
    const { ctx, width, height } = scene;
    const { centerX, centerY, minSize, energyRatio } = field;

    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';

    const edgeFade = ctx.createRadialGradient(
      centerX,
      centerY,
      minSize * 0.28,
      centerX,
      centerY,
      minSize * 0.58
    );
    edgeFade.addColorStop(0, 'rgba(0, 0, 0, 0)');
    edgeFade.addColorStop(0.58, 'rgba(0, 0, 0, 0)');
    edgeFade.addColorStop(0.78, `rgba(0, 0, 0, ${0.14 + (1 - energyRatio) * 0.08})`);
    edgeFade.addColorStop(0.92, `rgba(0, 0, 0, ${0.56 + (1 - energyRatio) * 0.12})`);
    edgeFade.addColorStop(1, 'rgba(0, 0, 0, 0.96)');
    ctx.fillStyle = edgeFade;
    ctx.fillRect(0, 0, width, height);

    const bottomFade = ctx.createLinearGradient(0, height * 0.62, 0, height);
    bottomFade.addColorStop(0, 'rgba(0, 0, 0, 0)');
    bottomFade.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
    ctx.fillStyle = bottomFade;
    ctx.fillRect(0, 0, width, height);

    ctx.restore();
  },

  drawEnergyConstellation(scene, particles, style = {}) {
    if (!scene || particles.length < 3) {
      return;
    }

    const { ctx } = scene;
    const ordered = particles;
    const firstMidX = (ordered[0].x + ordered[1].x) * 0.5;
    const firstMidY = (ordered[0].y + ordered[1].y) * 0.5;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(firstMidX, firstMidY);

    for (let index = 1; index <= ordered.length; index += 1) {
      const current = ordered[index % ordered.length];
      const next = ordered[(index + 1) % ordered.length];
      const midX = (current.x + next.x) * 0.5;
      const midY = (current.y + next.y) * 0.5;
      ctx.quadraticCurveTo(current.x, current.y, midX, midY);
    }

    ctx.closePath();

    if (style.fillStyle) {
      ctx.fillStyle = style.fillStyle;
      ctx.fill();
    }

    ctx.lineWidth = style.lineWidth || 1;
    ctx.strokeStyle = style.strokeStyle || 'rgba(255, 255, 255, 0.08)';
    ctx.shadowBlur = style.shadowBlur || 0;
    ctx.shadowColor = style.shadowColor || style.strokeStyle || 'rgba(255, 255, 255, 0)';
    ctx.stroke();
    ctx.restore();
  },

  stepEnergyParticle(scene, particle, now, frameDelta, field) {
    const layerField = field[particle.layer];
    const pulse = pulseWave(now, particle.pulseDuration, particle.pulsePhase);
    const pulseSwing = (pulse - 0.5) * 2;
    const angleDrift = Math.sin(now * particle.angleDriftSpeed + particle.angleDriftPhase) * particle.angleJitter;
    const swirlOffset = Math.cos(now * particle.driftSpeedX + particle.swirlPhase)
      * layerField.scatter
      * 0.34
      * particle.swirlMix;
    const driftX = Math.cos(now * particle.driftSpeedX + particle.driftPhaseX)
      * particle.driftRange
      * layerField.looseness;
    const driftY = Math.sin(now * particle.driftSpeedY + particle.driftPhaseY)
      * particle.driftRange
      * layerField.looseness;
    const angle = particle.baseAngle + layerField.rotation + angleDrift;
    const radius = layerField.baseRadius * particle.radiusBias
      + pulseSwing * layerField.breathAmplitude * particle.pulseDepth
      + Math.sin(now * particle.driftSpeedY + particle.swirlPhase) * layerField.scatter * 0.32;

    let targetX = layerField.centerX
      + Math.cos(angle) * radius * particle.ellipseX
      + Math.cos(angle + Math.PI / 2) * swirlOffset
      + driftX;
    let targetY = layerField.centerY
      + Math.sin(angle) * radius * particle.ellipseY
      + Math.sin(angle + Math.PI / 2) * swirlOffset * 0.84
      + driftY;

    const dx = targetX - field.centerX;
    const dy = targetY - field.centerY;
    const distance = Math.sqrt(dx * dx + dy * dy) || 1;

    if (distance < field.coreLimit) {
      const scale = field.coreLimit / distance;
      targetX = field.centerX + dx * scale;
      targetY = field.centerY + dy * scale;
    } else if (distance > field.outerLimit) {
      const scale = field.outerLimit / distance;
      targetX = field.centerX + dx * scale;
      targetY = field.centerY + dy * scale;
    }

    const spring = particle.layer === 'inner' ? 0.14 : 0.11;
    const drag = particle.layer === 'inner' ? 0.74 : 0.76;
    particle.vx = particle.vx * drag + (targetX - particle.x) * spring * frameDelta;
    particle.vy = particle.vy * drag + (targetY - particle.y) * spring * frameDelta;

    particle.x += particle.vx;
    particle.y += particle.vy;

    const currentDx = particle.x - field.centerX;
    const currentDy = particle.y - field.centerY;
    const currentDistance = Math.sqrt(currentDx * currentDx + currentDy * currentDy) || 1;

    if (currentDistance < field.coreLimit) {
      const scale = field.coreLimit / currentDistance;
      particle.x = field.centerX + currentDx * scale;
      particle.y = field.centerY + currentDy * scale;
      particle.vx *= 0.4;
      particle.vy *= 0.4;
    } else if (currentDistance > field.outerLimit) {
      const scale = field.outerLimit / currentDistance;
      particle.x = field.centerX + currentDx * scale;
      particle.y = field.centerY + currentDy * scale;
      particle.vx *= 0.55;
      particle.vy *= 0.55;
    }
  },

  drawEnergyParticle(scene, particle, now, field) {
    const { ctx } = scene;
    const energyRatio = field.energyRatio;
    const layerField = field[particle.layer];
    const isInner = particle.layer === 'inner';
    const pulse = pulseWave(now, particle.pulseDuration, particle.pulsePhase);
    const shimmer = pulseWave(now, particle.pulseDuration * 1.68, particle.angleDriftPhase);
    const glowRadius = particle.size
      * (
        particle.haloScale
        + layerField.glowBoost
        + pulse * (isInner ? 1.24 : 0.74)
        + shimmer * 0.32
      );
    const glowAlpha = clamp(
      (
        (isInner ? 0.18 : 0.1)
        + energyRatio * (isInner ? 0.22 : 0.12)
        + pulse * (isInner ? 0.1 : 0.06)
      ) * particle.coreAlpha * particle.brightness,
      isInner ? 0.2 : 0.12,
      isInner ? 0.72 : 0.46
    );
    const halo = ctx.createRadialGradient(
      particle.x,
      particle.y,
      0,
      particle.x,
      particle.y,
      glowRadius
    );

    if (isInner) {
      halo.addColorStop(0, `rgba(255, 251, 245, ${glowAlpha})`);
      halo.addColorStop(0.24, `rgba(250, 242, 231, ${glowAlpha * 0.88})`);
      halo.addColorStop(0.62, `rgba(235, 214, 185, ${glowAlpha * 0.34})`);
      halo.addColorStop(1, 'rgba(233, 212, 177, 0)');
    } else {
      halo.addColorStop(0, `rgba(255, 248, 239, ${glowAlpha})`);
      halo.addColorStop(0.38, `rgba(236, 214, 182, ${glowAlpha * 0.44})`);
      halo.addColorStop(1, 'rgba(227, 200, 162, 0)');
    }

    ctx.save();
    ctx.fillStyle = halo;
    ctx.shadowBlur = glowRadius * (isInner ? 0.34 : 0.2);
    ctx.shadowColor = isInner
      ? `rgba(255, 247, 236, ${glowAlpha * 0.66})`
      : `rgba(236, 214, 182, ${glowAlpha * 0.36})`;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, glowRadius, 0, ENERGY_TAU);
    ctx.fill();
    ctx.restore();

    const coreRadius = particle.size * (isInner ? 1.04 : 0.94) + pulse * (isInner ? 0.92 : 0.46);
    const core = ctx.createRadialGradient(
      particle.x,
      particle.y,
      0,
      particle.x,
      particle.y,
      coreRadius
    );
    const coreAlpha = clamp(
      (isInner ? 0.76 : 0.46) + pulse * 0.08 + shimmer * 0.06,
      isInner ? 0.68 : 0.38,
      isInner ? 0.96 : 0.78
    ) * particle.brightness;

    core.addColorStop(0, `rgba(255, 253, 248, ${coreAlpha})`);
    core.addColorStop(0.68, `rgba(255, 244, 226, ${coreAlpha * 0.66})`);
    core.addColorStop(1, 'rgba(255, 244, 226, 0)');

    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, coreRadius, 0, ENERGY_TAU);
    ctx.fill();
  },

  applyEnergyVisuals(energy) {
    const normalized = Math.max(0, Math.min(Number(energy) || 0, 100));
    let energyFieldState = 'diffuse';

    if (normalized >= 75) {
      energyFieldState = 'focused';
    } else if (normalized >= 45) {
      energyFieldState = 'balanced';
    }

    this.setData({
      displayEnergy: normalized,
      energyFieldState,
      energyGlowOpacity: (0.26 + normalized * 0.0062).toFixed(2),
      energyFieldScale: (0.9 + normalized * 0.0012).toFixed(2)
    });

    if (this.energyScene) {
      this.energyScene.targetEnergy = normalized;
    }
  },

  openBirthModal() {
    const userInfo = wx.getStorageSync('user_basic_info') || {};
    this.setOverlayState({
      showBirthModal: true,
      userName: userInfo.name || '',
      userGender: userInfo.gender || ''
    });
    if (userInfo.birthDate) {
      this.setData({ birthDateStr: userInfo.birthDate });
    }
  },

  closeBirthModal() {
    this.setOverlayState({ showBirthModal: false });
  },

  handleHeroTap() {
    if (this.data.dailyData.core_keyword === '待激活') {
      this.openBirthModal();
      return;
    }
    this.openDailyDetail();
  },

  onNameInput(e) {
    this.setData({ userName: e.detail.value });
  },

  onGenderSelect(e) {
    this.setData({ userGender: e.currentTarget.dataset.gender });
  },

  onBirthDateChange(e) {
    this.setData({ dateIndex: e.detail.value });
    this.updateBirthDateStr();
  },

  onBirthDateColumnChange() {},

  updateBirthDateStr() {
    const [y, m, d, h] = this.data.dateIndex;
    const year = this.data.dateRange[0][y];
    const month = this.data.dateRange[1][m];
    const day = this.data.dateRange[2][d];
    const hour = this.data.dateRange[3][h];

    this.setData({
      birthDateStr: `${year}${month}${day} ${hour}`
    });
  },

  confirmBirthInfo() {
    if (!this.data.userName) {
      return wx.showToast({ title: '请输入姓名/称呼', icon: 'none' });
    }
    if (!this.data.userGender) {
      return wx.showToast({ title: '请选择性别', icon: 'none' });
    }
    if (!this.data.birthDateStr) {
      this.updateBirthDateStr();
    }

    const dateStr = this.data.birthDateStr;
    const userInfo = {
      name: this.data.userName,
      gender: this.data.userGender,
      birthDate: dateStr,
      birthDateStr: dateStr
    };

    wx.setStorageSync('user_basic_info', userInfo);
    wx.setStorageSync('user_birth_info', dateStr);

    wx.showLoading({ title: '档案建立中...' });
    wx.request({
      url: `${app.globalData.baseUrl}/api/user/upsert_profile`,
      method: 'POST',
      header: app.buildHeaders(),
      data: { nickname: this.data.userName },
      complete: () => {
        wx.hideLoading();
        this.closeBirthModal();
        this.fetchDailyAnchor();
      }
    });
  },

  updateDate(date) {
    const month = date.getMonth() + 1;
    const day = date.getDate();
    this.setData({
      currentDate: `${month}月${day}日`
    });
  },

  onDateChange(e) {
    const selectedDateStr = e.detail.value;
    const selectedDate = new Date(selectedDateStr);

    this.updateDate(selectedDate);
    this.fetchDailyAnchor(selectedDateStr);
  },

  openDailyDetail() {
    this.setOverlayState({ showDetail: true });
  },

  closeDailyDetail() {
    this.setOverlayState({ showDetail: false });
  },

  goToDailyFortune() {
    const userInfo = wx.getStorageSync('user_basic_info');
    if (!userInfo || !userInfo.name || !userInfo.birthDate) {
      wx.showModal({
        title: '需要建立档案',
        content: '进入【每日一算】深化版前，请先完善你的心智档案。',
        confirmText: '去完善',
        success: (res) => {
          if (res.confirm) {
            this.openBirthModal();
          }
        }
      });
      return;
    }

    wx.navigateTo({ url: '/pages/daily-anchor/index' });
  },

  goToHistory() {
    wx.switchTab({ url: '/pages/history/index' });
  },

  navigateToModule(e) {
    let dataset = e.currentTarget.dataset;
    if (!dataset.path) {
      dataset = e.target.dataset;
    }

    const { path, name, id } = dataset;
    if (!path) {
      console.error('No path found in dataset', e);
      return;
    }

    if (path === 'wip' || path.includes('wip')) {
      wx.showToast({
        title: '还在完善，敬请期待',
        icon: 'none',
        duration: 2000
      });
      return;
    }

    const userInfo = wx.getStorageSync('user_basic_info');
    if (!userInfo || !userInfo.name || !userInfo.birthDate) {
      wx.showModal({
        title: '需要建立档案',
        content: `进入【${name}】模块前，请先完善你的心智档案。`,
        confirmText: '去完善',
        success: (res) => {
          if (res.confirm) {
            this.openBirthModal();
          }
        }
      });
      return;
    }

    const moduleInfo = this.data.modules.find((module) => module.id === id);
    if (moduleInfo) {
      this.setOverlayState({
        showPayModal: true,
        currentPayModule: moduleInfo
      });
    }
  },

  closePayModal() {
    this.setOverlayState({ showPayModal: false, currentPayModule: null });
  },

  async handlePayment() {
    const module = this.data.currentPayModule;
    if (!module) return;

    wx.showLoading({ title: '正在感应灵石...' });

    try {
      const res = await new Promise((resolve, reject) => {
        wx.request({
          url: `${app.globalData.baseUrl}/api/user/profile`,
          method: 'GET',
          header: app.buildHeaders(),
          success: resolve,
          fail: reject
        });
      });

      wx.hideLoading();

      if (res.statusCode === 200 && res.data.success) {
        const coinBalance = res.data.data.wallet.coin_balance || 0;
        const requiredCoins = parseInt(module.price, 10);

        if (coinBalance < requiredCoins) {
          wx.showModal({
            title: '灵石不足',
            content: `《${module.name}》需注入 ${requiredCoins} 灵石，当前仅余 ${coinBalance} 灵石，请先补足。`,
            confirmText: '去充值',
            cancelText: '再看看',
            success: (modalRes) => {
              if (modalRes.confirm) {
                navigateToRecharge({
                  entry: 'index_pay_modal',
                  moduleId: module.id,
                  moduleName: module.name,
                  reopenPayModal: true
                }).catch((error) => {
                  console.error('Failed to navigate to recharge page:', error);
                  wx.showToast({
                    title: '打开聚灵阵失败',
                    icon: 'none'
                  });
                });
              }
            }
          });
          this.setOverlayState({ showPayModal: false, currentPayModule: null });
          return;
        }

        wx.showToast({ title: '阵列已启，即将入局', icon: 'success' });
        this.setOverlayState({ showPayModal: false, currentPayModule: null });

        setTimeout(() => {
          wx.navigateTo({
            url: module.path,
            fail: (err) => {
              console.error('Navigation failed:', err);
              wx.showToast({
                title: `${module.name} 模块开发中`,
                icon: 'none'
              });
            }
          });
        }, 1000);
      } else {
        wx.showToast({ title: '校验失败，请重试', icon: 'none' });
      }
    } catch (error) {
      console.error('Payment validation failed:', error);
      wx.hideLoading();
      wx.showToast({ title: '网络请求失败', icon: 'none' });
    }
  },

  async fetchDailyAnchor(targetDateStr = null) {
    this.setData({ loading: true });

    let birthInfo = wx.getStorageSync('user_birth_info');
    const userInfo = wx.getStorageSync('user_basic_info');

    if (typeof birthInfo !== 'string') {
      console.warn('Invalid birthInfo type:', typeof birthInfo);
      birthInfo = '';
      wx.removeStorageSync('user_birth_info');
    }

    if (!birthInfo || !userInfo) {
      this.setData({
        dailyData: {
          energy_index: 0,
          core_keyword: '待激活',
          do_advice: '请先建立心智档案',
          dont_advice: '请先建立心智档案',
          lucky_anchor: '点击去设置',
          narrative: '你需要先在首页完善【心智档案】（包含姓名、性别和出生时间），才能解锁专属的每日能量指引。'
        },
        loading: false
      });
      this.applyEnergyVisuals(0);
      return;
    }

    let clientDate = targetDateStr;
    if (!clientDate) {
      const now = new Date();
      clientDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }

    const cacheKey = `daily_anchor_${clientDate}`;
    const cachedData = wx.getStorageSync(cacheKey);

    if (cachedData) {
      this.setData({
        dailyData: cachedData,
        loading: false
      });
      this.animateValue(0, cachedData.energy_index, 1000);
      return;
    }

    try {
      const res = await new Promise((resolve, reject) => {
        wx.request({
          url: `${app.globalData.baseUrl}/api/daily-anchor`,
          method: 'POST',
          header: app.buildHeaders(),
          data: {
            birth_info: birthInfo,
            client_date: clientDate
          },
          success: resolve,
          fail: reject
        });
      });

      if (res.statusCode === 200 && res.data.success) {
        const result = res.data.result;
        if (!result.narrative) {
          result.narrative = '今日星象显示，你的潜意识正在试图与表意识对话。建议保持开放心态，记录下任何突如其来的灵感。避免在情绪波动时做重大决定。';
        }

        wx.setStorageSync(cacheKey, result);
        this.setData({ dailyData: result });
        this.animateValue(0, result.energy_index, 1500);
      } else if (res.statusCode === 429) {
        wx.showToast({
          title: '请求太频繁，请稍后再试',
          icon: 'none'
        });
        this.useMockData();
      } else {
        this.useMockData();
      }
    } catch (error) {
      console.error('Fetch daily anchor failed:', error);
      this.useMockData();
    } finally {
      this.setData({ loading: false });
    }
  },

  useMockData() {
    const targetEnergy = 78;
    this.setData({
      dailyData: {
        energy_index: targetEnergy,
        core_keyword: '深度聚焦',
        do_advice: '上午10点前完成高认知任务，利用心流窗口期。',
        dont_advice: '避免午餐时段无效社交，保护注意力。',
        lucky_anchor: '一杯冰美式',
        narrative: '今日你的精神能量处于高位，适合攻克那些长期拖延的硬骨头任务。此时此刻，宇宙的频率与你的脑波共振，直觉力将达到峰值。请务必抓住那些闪现的念头。'
      }
    });
    this.animateValue(0, targetEnergy, 1500);
  },

  setOverlayState(patch = {}) {
    const overlayKeys = ['showDetail', 'showBirthModal', 'showPayModal'];
    const nextOverlayVisible = overlayKeys.some((key) => (
      Object.prototype.hasOwnProperty.call(patch, key) ? patch[key] : this.data[key]
    ));
    const nextData = {
      ...patch,
      showEnergyCanvas: !nextOverlayVisible
    };

    if (nextOverlayVisible) {
      this.pauseEnergyAnimation();
      this.energyScene = null;
      this.energySceneInitPromise = null;
      this.setData(nextData);
      return;
    }

    this.setData(nextData, () => {
      this.setupEnergyCanvas();
    });
  },

  animateValue(start, end, duration) {
    void start;
    void duration;
    this.simpleAnimate(start, end, duration);
  },

  simpleAnimate(start, end, duration) {
    void start;
    void duration;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.applyEnergyVisuals(end);
  },

  navToDaily() {
    wx.navigateTo({ url: '/pages/daily-anchor/index' });
  },

  navToBazi() {
    wx.navigateTo({ url: '/pages/bazi/index' });
  },

  navToTarot() {
    wx.navigateTo({ url: '/pages/tarot/index' });
  },

  navToDream() {
    wx.navigateTo({ url: '/pages/dream/index' });
  },

  navToDecision() {
    wx.navigateTo({ url: '/pages/decision/index' });
  },

  navToRelationship() {
    wx.navigateTo({ url: '/pages/relationship/index' });
  },

  getPosterCanvasNode() {
    const queryCanvas = (resolve, reject) => {
      const query = wx.createSelectorQuery();
      query.select('#posterCanvas').fields({ node: true, size: true }).exec((res) => {
        const canvasInfo = res && res[0];

        if (!canvasInfo || !canvasInfo.node) {
          reject(new Error('Canvas not found'));
          return;
        }

        resolve(canvasInfo.node);
      });
    };

    return new Promise((resolve, reject) => {
      if (this.data.showPosterCanvas) {
        wx.nextTick(() => queryCanvas(resolve, reject));
        return;
      }

      this.setData({ showPosterCanvas: true }, () => {
        wx.nextTick(() => queryCanvas(resolve, reject));
      });
    });
  },

  async generatePoster() {
    wx.showLoading({ title: '绘制能量中...' });

    try {
      const { PosterRenderer } = require('../../utils/poster-renderer');
      const { generatePosterData } = require('../../utils/poster-config');

      const canvas = await this.getPosterCanvasNode();
      const dpr = wx.getSystemInfoSync().pixelRatio;
      const renderer = new PosterRenderer(canvas, 375, 667, dpr);
      const qrcodePath = '/assets/qrcode.jpg';
      const palette = generatePosterData(this.data.dailyData, qrcodePath, this.data.currentDate);

      await renderer.draw(palette);

      const tempFilePath = await new Promise((resolve, reject) => {
        wx.canvasToTempFilePath({
          canvas,
          destWidth: 750,
          destHeight: 1334,
          success: (res) => resolve(res.tempFilePath),
          fail: (err) => reject(err)
        });
      });

      await this.saveToAlbum(tempFilePath);
      wx.hideLoading();
      wx.showToast({ title: '已保存到相册', icon: 'success' });
    } catch (error) {
      console.error('Poster generation failed:', error);
      wx.hideLoading();
      if (!error.errMsg || !error.errMsg.includes('auth deny')) {
        wx.showToast({ title: '生成失败', icon: 'none' });
      }
    } finally {
      if (this.data.showPosterCanvas) {
        this.setData({ showPosterCanvas: false });
      }
    }
  },

  async saveToAlbum(filePath) {
    try {
      await wx.saveImageToPhotosAlbum({ filePath });
    } catch (error) {
      if (error.errMsg.includes('auth deny') || error.errMsg.includes('auth denied')) {
        wx.showModal({
          title: '提示',
          content: '需要保存相册权限才能导出海报',
          confirmText: '去授权',
          success: (res) => {
            if (res.confirm) {
              wx.openSetting();
            }
          }
        });
      }
      throw error;
    }
  },

  onShareAppMessage() {
    const inviterId = app.getUserId();
    return {
      title: '来测算你的专属心智档案',
      path: `/pages/index/index?inviter_id=${inviterId}`,
      imageUrl: '/assets/share-poster.jpg'
    };
  }
});
