(function () {
  'use strict';

  // ============================================================================
  // CONFIGURATION & CONSTANTS
  // ============================================================================
  const CONFIG = {
    scene: {
      fov: 50,
      near: 0.1,
      far: 200,
      background: 0x070b14,
    },
    camera: {
      basePosition: new THREE.Vector3(0, 2.5, 8),
      parallaxIntensity: 0.15,
      scrollRotationSpeed: 0.0008,
      scrollZoomSpeed: 0.0003,
      minZoom: 4,
      maxZoom: 14,
    },
    pavilion: {
      baseRotation: new THREE.Euler(0, 0.3, 0),
      floatAmplitude: 0.15,
      floatSpeed: 0.4,
      rotateSpeed: 0.02,
    },
    dust: {
      count: 800,
      radius: 12,
      speed: 0.0003,
    },
    lighting: {
      presets: {
        golden: {
          sunColor: 0xffb347,
          sunIntensity: 3.5,
          sunPosition: new THREE.Vector3(8, 6, 5),
          fillColor: 0xff8c3a,
          fillIntensity: 1.2,
          fillPosition: new THREE.Vector3(-6, 3, -4),
          rimColor: 0xffd700,
          rimIntensity: 2.8,
          rimPosition: new THREE.Vector3(0, 8, -8),
          ambientColor: 0x2a1f14,
          ambientIntensity: 0.6,
          fogColor: 0x1a1208,
          fogDensity: 0.025,
        },
        twilight: {
          sunColor: 0x4a6fa5,
          sunIntensity: 1.8,
          sunPosition: new THREE.Vector3(-5, 3, 8),
          fillColor: 0x6b8fd1,
          fillIntensity: 1.5,
          fillPosition: new THREE.Vector3(6, 2, -5),
          rimColor: 0x8b9dc3,
          rimIntensity: 1.2,
          rimPosition: new THREE.Vector3(0, 6, -10),
          ambientColor: 0x14182a,
          ambientIntensity: 0.8,
          fogColor: 0x0a0d1a,
          fogDensity: 0.035,
        },
        studio: {
          sunColor: 0xf5f0e8,
          sunIntensity: 4.2,
          sunPosition: new THREE.Vector3(0, 12, 0),
          fillColor: 0xe8e0d0,
          fillIntensity: 2.0,
          fillPosition: new THREE.Vector3(-8, 4, 6),
          rimColor: 0xd4c8b0,
          rimIntensity: 1.8,
          rimPosition: new THREE.Vector3(8, 5, -6),
          ambientColor: 0x3a3530,
          ambientIntensity: 1.0,
          fogColor: 0x1a1816,
          fogDensity: 0.015,
        },
      },
      transitionDuration: 1.5,
    },
    audio: {
      enabled: true,
      masterVolume: 0.15,
      chimeFrequencies: {
        hover: [660, 880, 1100],
        click: [440, 550, 660],
        success: [523, 659, 784],
        error: [220, 185, 165],
      },
      durations: {
        hover: 0.12,
        click: 0.18,
        success: 0.4,
        error: 0.35,
      },
    },
    scroll: {
      revealThreshold: 0.12,
      revealRootMargin: '0px 0px -80px 0px',
    },
    stats: {
      duration: 2.2,
      easing: 'easeOutCubic',
    },
  };

  // ============================================================================
  // UTILITY FUNCTIONS
  // ============================================================================
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOutCubic = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  function debounce(fn, ms) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), ms);
    };
  }

  function throttle(fn, ms) {
    let last = 0;
    return (...args) => {
      const now = performance.now();
      if (now - last >= ms) {
        last = now;
        fn(...args);
      }
    };
  }

  // ============================================================================
  // WEB AUDIO ENGINE
  // ============================================================================
  class AudioEngine {
    constructor(config) {
      this.config = config;
      this.ctx = null;
      this.masterGain = null;
      this.enabled = config.enabled;
      this.unlocked = false;
    }

    init() {
      if (this.ctx) return;
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.config.masterVolume;
      this.masterGain.connect(this.ctx.destination);
      this.unlock();
    }

    unlock() {
      if (this.unlocked) return;
      const resume = () => {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        this.unlocked = true;
        document.removeEventListener('pointerdown', resume);
        document.removeEventListener('keydown', resume);
      };
      document.addEventListener('pointerdown', resume, { once: true });
      document.addEventListener('keydown', resume, { once: true });
    }

    setEnabled(enabled) {
      this.enabled = enabled;
      if (this.masterGain) this.masterGain.gain.value = enabled ? this.config.masterVolume : 0;
    }

    playChime(type) {
      if (!this.enabled || !this.ctx) return;
      const freqs = this.config.chimeFrequencies[type] || this.config.chimeFrequencies.hover;
      const duration = this.config.durations[type] || this.config.durations.hover;
      const now = this.ctx.currentTime;

      freqs.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.15, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now + i * 0.02);
        osc.stop(now + duration + 0.05);
      });
    }
  }

  // ============================================================================
  // THREE.JS SCENE MANAGER
  // ============================================================================
  class SceneManager {
    constructor(container, config) {
      this.container = container;
      this.config = config;
      this.scene = null;
      this.camera = null;
      this.renderer = null;
      this.composer = null;
      this.pavilion = null;
      this.dustParticles = null;
      this.lights = {};
      this.currentPreset = 'golden';
      this.targetPreset = 'golden';
      this.transitionProgress = 1;
      this.scrollY = 0;
      this.mouse = { x: 0, y: 0 };
      this.targetMouse = { x: 0, y: 0 };
      this.time = 0;
      this.animationId = null;
      this.resizeHandler = this.onResize.bind(this);
      this.mouseHandler = this.onMouseMove.bind(this);
      this.scrollHandler = this.onScroll.bind(this);
    }

    init() {
      this.createRenderer();
      this.createScene();
      this.createCamera();
      this.createPavilion();
      this.createDust();
      this.createLights();
      this.createFog();
      this.bindEvents();
      this.animate();
    }

    createRenderer() {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.1;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.container.appendChild(this.renderer.domElement);
    }

    createScene() {
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(this.config.scene.background);
    }

    createCamera() {
      const aspect = window.innerWidth / window.innerHeight;
      this.camera = new THREE.PerspectiveCamera(
        this.config.scene.fov,
        aspect,
        this.config.scene.near,
        this.config.scene.far
      );
      this.camera.position.copy(this.config.camera.basePosition);
      this.camera.lookAt(0, 1.5, 0);
    }

    createPavilion() {
      this.pavilion = new THREE.Group();
      this.pavilion.rotation.copy(this.config.pavilion.baseRotation);

      // Materials
      const concreteMat = new THREE.MeshStandardMaterial({
        color: 0x7a7a7a,
        roughness: 0.85,
        metalness: 0.05,
        envMapIntensity: 0.3,
      });

      const brassMat = new THREE.MeshStandardMaterial({
        color: 0xc9a84c,
        roughness: 0.35,
        metalness: 0.85,
        envMapIntensity: 1.2,
      });

      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0x1a1a2e,
        roughness: 0.05,
        metalness: 0.0,
        transmission: 0.92,
        thickness: 0.5,
        ior: 1.52,
        envMapIntensity: 1.5,
        clearcoat: 1.0,
        clearcoatRoughness: 0.1,
      });

      // Base platform
      const baseGeo = new THREE.BoxGeometry(6, 0.3, 4);
      const base = new THREE.Mesh(baseGeo, concreteMat);
      base.position.y = -0.15;
      base.receiveShadow = true;
      this.pavilion.add(base);

      // Main brutalist volumes
      const volumes = [
        { w: 2.8, h: 3.2, d: 2.2, x: -1.6, z: -0.8 },
        { w: 2.2, h: 4.5, d: 1.8, x: 1.8, z: -0.5 },
        { w: 1.8, h: 2.8, d: 2.5, x: -0.2, z: 1.2 },
        { w: 1.5, h: 3.8, d: 1.5, x: 2.5, z: 1.5 },
      ];

      volumes.forEach((v, i) => {
        const geo = new THREE.BoxGeometry(v.w, v.h, v.d);
        const mesh = new THREE.Mesh(geo, concreteMat);
        mesh.position.set(v.x, v.h / 2 - 0.15, v.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.pavilion.add(mesh);

        // Brass joints at corners
        const jointGeo = new THREE.BoxGeometry(0.12, v.h + 0.1, 0.12);
        const corners = [
          [-v.w / 2, 0, -v.d / 2],
          [v.w / 2, 0, -v.d / 2],
          [-v.w / 2, 0, v.d / 2],
          [v.w / 2, 0, v.d / 2],
        ];
        corners.forEach(([jx, jy, jz]) => {
          const joint = new THREE.Mesh(jointGeo, brassMat);
          joint.position.set(v.x + jx, v.h / 2 - 0.15 + jy, v.z + jz);
          joint.castShadow = true;
          this.pavilion.add(joint);
        });

        // Horizontal brass bands
        const bandGeo = new THREE.BoxGeometry(v.w + 0.04, 0.08, v.d + 0.04);
        const bandCount = Math.floor(v.h / 0.8);
        for (let b = 1; b < bandCount; b++) {
          const band = new THREE.Mesh(bandGeo, brassMat);
          band.position.set(v.x, -v.h / 2 + b * 0.8 - 0.15, v.z);
          band.castShadow = true;
          this.pavilion.add(band);
        }

        // Glass panels on one face
        if (i % 2 === 0) {
          const glassGeo = new THREE.PlaneGeometry(v.w * 0.7, v.h * 0.6);
          const glass = new THREE.Mesh(glassGeo, glassMat);
          glass.position.set(v.x + v.w / 2 + 0.01, v.h / 2 - 0.15, v.z);
          glass.rotation.y = -Math.PI / 2;
          this.pavilion.add(glass);

          const glass2 = glass.clone();
          glass2.position.set(v.x - v.w / 2 - 0.01, v.h / 2 - 0.15, v.z);
          glass2.rotation.y = Math.PI / 2;
          this.pavilion.add(glass2);
        }
      });

      // Floating staircase
      const stepGeo = new THREE.BoxGeometry(1.2, 0.12, 0.35);
      for (let s = 0; s < 8; s++) {
        const step = new THREE.Mesh(stepGeo, concreteMat);
        step.position.set(-3.2, 0.3 + s * 0.35, -1.8 + s * 0.25);
        step.rotation.z = -0.15;
        step.castShadow = true;
        this.pavilion.add(step);

        const stepBrass = new THREE.Mesh(
          new THREE.BoxGeometry(1.24, 0.04, 0.39),
          brassMat
        );
        stepBrass.position.copy(step.position);
        stepBrass.position.y += 0.08;
        stepBrass.rotation.z = -0.15;
        this.pavilion.add(stepBrass);
      }

      // Cantilevered observation deck
      const deckGeo = new THREE.BoxGeometry(2.5, 0.15, 1.8);
      const deck = new THREE.Mesh(deckGeo, concreteMat);
      deck.position.set(2.8, 2.8, 1.2);
      deck.castShadow = true;
      this.pavilion.add(deck);

      const deckEdge = new THREE.Mesh(
        new THREE.BoxGeometry(2.54, 0.06, 1.84),
        brassMat
      );
      deckEdge.position.copy(deck.position);
      deckEdge.position.y += 0.1;
      this.pavilion.add(deckEdge);

      this.scene.add(this.pavilion);
    }

    createDust() {
      const geometry = new THREE.BufferGeometry();
      const count = this.config.dust.count;
      const positions = new Float32Array(count * 3);
      const sizes = new Float32Array(count);
      const alphas = new Float32Array(count);
      const speeds = new Float32Array(count);
      const phases = new Float32Array(count);

      for (let i = 0; i < count; i++) {
        const radius = Math.random() * this.config.dust.radius;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta) + 2;
        positions[i * 3 + 2] = radius * Math.cos(phi);
        sizes[i] = Math.random() * 0.04 + 0.015;
        alphas[i] = Math.random() * 0.4 + 0.1;
        speeds[i] = Math.random() * 0.5 + 0.5;
        phases[i] = Math.random() * Math.PI * 2;
      }

      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
      geometry.setAttribute('alpha', new THREE.BufferAttribute(alphas, 1));
      geometry.setAttribute('speed', new THREE.BufferAttribute(speeds, 1));
      geometry.setAttribute('phase', new THREE.BufferAttribute(phases, 1));

      const material = new THREE.PointsMaterial({
        size: 0.03,
        vertexColors: false,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      });

      // Custom shader for dust
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = { value: 0 };
        shader.uniforms.uColor = { value: new THREE.Color(0xffd700) };
        shader.vertexShader = `
          attribute float size;
          attribute float alpha;
          attribute float speed;
          attribute float phase;
          uniform float uTime;
          varying float vAlpha;
          varying float vSize;
          ${shader.vertexShader}
        `.replace(
          'void main() {',
          `void main() {
            vAlpha = alpha;
            vSize = size;
            vec3 pos = position;
            pos.y += sin(uTime * speed + phase) * 0.15;
            pos.x += cos(uTime * speed * 0.7 + phase) * 0.1;
            pos.z += sin(uTime * speed * 0.5 + phase * 1.3) * 0.08;
          `
        );
        shader.fragmentShader = `
          uniform vec3 uColor;
          varying float vAlpha;
          varying float vSize;
          ${shader.fragmentShader}
        `.replace(
          'gl_FragColor = vec4( diffuse, opacity );',
          `float dist = length(gl_PointCoord - 0.5);
            float alpha = smoothstep(0.5, 0.0, dist) * vAlpha;
            gl_FragColor = vec4(uColor, alpha);`
        );
      };

      this.dustParticles = new THREE.Points(geometry, material);
      this.scene.add(this.dustParticles);
    }

    createLights() {
      const preset = this.config.lighting.presets[this.currentPreset];

      // Sun (main directional)
      this.lights.sun = new THREE.DirectionalLight(preset.sunColor, preset.sunIntensity);
      this.lights.sun.position.copy(preset.sunPosition);
      this.lights.sun.castShadow = true;
      this.lights.sun.shadow.mapSize.set(2048, 2048);
      this.lights.sun.shadow.camera.near = 0.5;
      this.lights.sun.shadow.camera.far = 30;
      this.lights.sun.shadow.camera.left = -12;
      this.lights.sun.shadow.camera.right = 12;
      this.lights.sun.shadow.camera.top = 12;
      this.lights.sun.shadow.camera.bottom = -12;
      this.lights.sun.shadow.bias = -0.0005;
      this.lights.sun.shadow.normalBias = 0.02;
      this.scene.add(this.lights.sun);

      // Fill light
      this.lights.fill = new THREE.DirectionalLight(preset.fillColor, preset.fillIntensity);
      this.lights.fill.position.copy(preset.fillPosition);
      this.scene.add(this.lights.fill);

      // Rim light
      this.lights.rim = new THREE.DirectionalLight(preset.rimColor, preset.rimIntensity);
      this.lights.rim.position.copy(preset.rimPosition);
      this.scene.add(this.lights.rim);

      // Ambient
      this.lights.ambient = new THREE.AmbientLight(preset.ambientColor, preset.ambientIntensity);
      this.scene.add(this.lights.ambient);

      // Accent point lights for brass highlights
      this.lights.accents = [];
      const accentPositions = [
        { pos: new THREE.Vector3(-2, 2, -1), color: 0xffd700, intensity: 0.8 },
        { pos: new THREE.Vector3(3, 3, 1), color: 0xffb347, intensity: 0.6 },
        { pos: new THREE.Vector3(0, 4, 2), color: 0xc9a84c, intensity: 0.5 },
      ];
      accentPositions.forEach((a) => {
        const light = new THREE.PointLight(a.color, a.intensity, 8, 2);
        light.position.copy(a.pos);
        light.castShadow = false;
        this.scene.add(light);
        this.lights.accents.push(light);
      });
    }

    createFog() {
      const preset = this.config.lighting.presets[this.currentPreset];
      this.scene.fog = new THREE.FogExp2(preset.fogColor, preset.fogDensity);
      this.renderer.setClearColor(preset.fogColor, 1);
    }

    setLightingPreset(presetName) {
      if (!this.config.lighting.presets[presetName]) return;
      this.targetPreset = presetName;
      this.transitionProgress = 0;
    }

    updateLightingTransition(delta) {
      if (this.transitionProgress >= 1) return;

      this.transitionProgress = Math.min(1, this.transitionProgress + delta / this.config.lighting.transitionDuration);
      const t = easeInOutCubic(this.transitionProgress);

      const current = this.config.lighting.presets[this.currentPreset];
      const target = this.config.lighting.presets[this.targetPreset];

      if (t >= 1) {
        this.currentPreset = this.targetPreset;
        return;
      }

      // Interpolate light properties
      this.lights.sun.color.lerpColors(current.sunColor, target.sunColor, t);
      this.lights.sun.intensity = lerp(current.sunIntensity, target.sunIntensity, t);
      this.lights.sun.position.lerpVectors(current.sunPosition, target.sunPosition, t);
      this.lights.sun.shadow.camera.updateProjectionMatrix();

      this.lights.fill.color.lerpColors(current.fillColor, target.fillColor, t);
      this.lights.fill.intensity = lerp(current.fillIntensity, target.fillIntensity, t);
      this.lights.fill.position.lerpVectors(current.fillPosition, target.fillPosition, t);

      this.lights.rim.color.lerpColors(current.rimColor, target.rimColor, t);
      this.lights.rim.intensity = lerp(current.rimIntensity, target.rimIntensity, t);
      this.lights.rim.position.lerpVectors(current.rimPosition, target.rimPosition, t);

      this.lights.ambient.color.lerpColors(current.ambientColor, target.ambientColor, t);
      this.lights.ambient.intensity = lerp(current.ambientIntensity, target.ambientIntensity, t);

      // Fog
      const fogColor = new THREE.Color().lerpColors(current.fogColor, target.fogColor, t);
      const fogDensity = lerp(current.fogDensity, target.fogDensity, t);
      this.scene.fog.color.copy(fogColor);
      this.scene.fog.density = fogDensity;
      this.renderer.setClearColor(fogColor, 1);
    }

    bindEvents() {
      window.addEventListener('resize', this.resizeHandler);
      window.addEventListener('mousemove', this.mouseHandler);
      window.addEventListener('scroll', this.scrollHandler, { passive: true });
    }

    onResize() {
      const width = window.innerWidth;
      const height = window.innerHeight;
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    }

    onMouseMove(e) {
      this.targetMouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.targetMouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    }

    onScroll() {
      this.scrollY = window.scrollY;
    }

    animate() {
      this.animationId = requestAnimationFrame(this.animate.bind(this));
      const delta = Math.min(1 / 30, 1 / 60); // Fixed timestep for stability
      this.time += delta;
      this.update(delta);
      this.render();
    }

    update(delta) {
      // Update lighting transition
      this.updateLightingTransition(delta);

      // Smooth mouse follow
      this.mouse.x = lerp(this.mouse.x, this.targetMouse.x, 0.08);
      this.mouse.y = lerp(this.mouse.y, this.targetMouse.y, 0.08);

      // Camera parallax
      const parallaxX = this.mouse.x * this.config.camera.parallaxIntensity;
      const parallaxY = this.mouse.y * this.config.camera.parallaxIntensity * 0.5;

      // Scroll-based rotation and zoom
      const scrollRotation = this.scrollY * this.config.camera.scrollRotationSpeed;
      const scrollZoom = clamp(
        this.scrollY * this.config.camera.scrollZoomSpeed,
        this.config.camera.minZoom - this.config.camera.basePosition.z,
        this.config.camera.maxZoom - this.config.camera.basePosition.z
      );

      // Target camera position
      const targetX = parallaxX + Math.sin(scrollRotation) * 2;
      const targetZ = this.config.camera.basePosition.z + scrollZoom + Math.cos(scrollRotation) * 2;
      const targetY = this.config.camera.basePosition.y + parallaxY + Math.sin(this.time * 0.3) * 0.15;

      this.camera.position.x = lerp(this.camera.position.x, targetX, 0.05);
      this.camera.position.y = lerp(this.camera.position.y, targetY, 0.05);
      this.camera.position.z = lerp(this.camera.position.z, targetZ, 0.05);

      this.camera.lookAt(0, 1.5 + Math.sin(this.time * 0.2) * 0.1, 0);

      // Pavilion animation
      if (this.pavilion) {
        this.pavilion.rotation.y += this.config.pavilion.rotateSpeed * delta * 60;
        this.pavilion.position.y = Math.sin(this.time * this.config.pavilion.floatSpeed) * this.config.pavilion.floatAmplitude;
      }

      // Dust animation
      if (this.dustParticles && this.dustParticles.material.uniforms) {
        this.dustParticles.material.uniforms.uTime.value = this.time;
        this.dustParticles.rotation.y += this.config.dust.speed * delta * 60;
      }

      // Accent lights pulse
      this.lights.accents?.forEach((light, i) => {
        light.intensity = (0.5 + Math.sin(this.time * 1.5 + i * 2) * 0.3) * (this.currentPreset === 'golden' ? 1 : 0.6);
      });
    }

    render() {
      this.renderer.render(this.scene, this.camera);
    }

    destroy() {
      cancelAnimationFrame(this.animationId);
      window.removeEventListener('resize', this.resizeHandler);
      window.removeEventListener('mousemove', this.mouseHandler);
      window.removeEventListener('scroll', this.scrollHandler);
      this.renderer.dispose();
      this.container.innerHTML = '';
    }
  }

  // ============================================================================
  // PROJECT CARD 3D TILT EFFECT
  // ============================================================================
  class CardTiltEffect {
    constructor(card) {
      this.card = card;
      this.canvas = card.querySelector('.card-canvas');
      this.inner = card.querySelector('.card-inner');
      this.media = card.querySelector('.card-media');
      this.renderer = null;
      this.scene = null;
      this.camera = null;
      this.mesh = null;
      this.mouse = { x: 0, y: 0 };
      this.targetRotation = { x: 0, y: 0 };
      this.currentRotation = { x: 0, y: 0 };
      this.bounds = null;
      this.animationId = null;
      this.projectIndex = parseInt(card.dataset.project, 10);

      this.init();
    }

    init() {
      if (!this.canvas) return;
      this.createRenderer();
      this.createScene();
      this.createGeometry();
      this.bindEvents();
      this.animate();
    }

    createRenderer() {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        alpha: true,
      });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.renderer.setSize(this.canvas.clientWidth, this.canvas.clientHeight);
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.0;
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    }

    createScene() {
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50);
      this.camera.position.z = 4;
    }

    createGeometry() {
      // Create a mini architectural form per project
      const group = new THREE.Group();
      const materials = this.getProjectMaterials();

      const geo = new THREE.BoxGeometry(1.5, 1.8, 1.2);
      const main = new THREE.Mesh(geo, materials.concrete);
      group.add(main);

      // Brass edges
      const edgeGeo = new THREE.EdgesGeometry(geo);
      const edgeMat = new THREE.LineBasicMaterial({ color: 0xc9a84c, transparent: true, opacity: 0.6 });
      const edges = new THREE.LineSegments(edgeGeo, edgeMat);
      edges.scale.setScalar(1.005);
      group.add(edges);

      // Accent plane
      const accentGeo = new THREE.PlaneGeometry(1.2, 0.8);
      const accent = new THREE.Mesh(accentGeo, materials.brass);
      accent.position.z = 0.61;
      accent.position.y = 0.2;
      group.add(accent);

      this.mesh = group;
      this.scene.add(group);

      // Lighting
      const keyLight = new THREE.DirectionalLight(0xffd700, 2);
      keyLight.position.set(2, 3, 2);
      this.scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0x4a6fa5, 0.8);
      fillLight.position.set(-2, 1, -1);
      this.scene.add(fillLight);

      const ambient = new THREE.AmbientLight(0x2a1f14, 0.6);
      this.scene.add(ambient);
    }

    getProjectMaterials() {
      const palettes = [
        { concrete: 0x7a7a7a, brass: 0xc9a84c }, // Vitra
        { concrete: 0x6b6b6b, brass: 0xb8963a }, // Cliffside
        { concrete: 0x8a8278, brass: 0xd4b85c }, // Aesop
        { concrete: 0x757575, brass: 0xc0a048 }, // Serpentine
        { concrete: 0x6d6860, brass: 0xb09038 }, // Kyoto
        { concrete: 0x8c7d6b, brass: 0xd0b050 }, // Amanjena
      ];
      const p = palettes[this.projectIndex] || palettes[0];
      return {
        concrete: new THREE.MeshStandardMaterial({
          color: p.concrete,
          roughness: 0.85,
          metalness: 0.05,
        }),
        brass: new THREE.MeshStandardMaterial({
          color: p.brass,
          roughness: 0.35,
          metalness: 0.85,
        }),
      };
    }

    bindEvents() {
      this.media.addEventListener('mousemove', this.onMouseMove.bind(this));
      this.media.addEventListener('mouseleave', this.onMouseLeave.bind(this));
      this.media.addEventListener('mouseenter', this.onMouseEnter.bind(this));
      window.addEventListener('resize', this.onResize.bind(this));
    }

    onMouseMove(e) {
      this.updateBounds();
      const rect = this.bounds;
      this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.targetRotation.y = this.mouse.x * 0.35;
      this.targetRotation.x = this.mouse.y * 0.25;

      // CSS 3D tilt on card inner
      this.inner.style.transform = `perspective(1000px) rotateX(${-this.mouse.y * 8}deg) rotateY(${this.mouse.x * 8}deg) scale3d(1.02, 1.02, 1.02)`;
    }

    onMouseLeave() {
      this.targetRotation = { x: 0, y: 0 };
      this.inner.style.transform = 'perspective(1000px) rotateX(0) rotateY(0) scale3d(1, 1, 1)';
    }

    onMouseEnter() {
      this.inner.style.transition = 'transform 0.1s ease-out';
      setTimeout(() => { this.inner.style.transition = ''; }, 100);
    }

    onResize() {
      if (!this.canvas) return;
      this.renderer.setSize(this.canvas.clientWidth, this.canvas.clientHeight);
      this.camera.aspect = this.canvas.clientWidth / this.canvas.clientHeight;
      this.camera.updateProjectionMatrix();
    }

    updateBounds() {
      this.bounds = this.media.getBoundingClientRect();
    }

    animate() {
      this.animationId = requestAnimationFrame(this.animate.bind(this));

      // Smooth rotation for WebGL mesh
      this.currentRotation.x = lerp(this.currentRotation.x, this.targetRotation.x, 0.1);
      this.currentRotation.y = lerp(this.currentRotation.y, this.targetRotation.y, 0.1);

      if (this.mesh) {
        this.mesh.rotation.x = this.currentRotation.x;
        this.mesh.rotation.y = this.currentRotation.y + this.time * 0.15;
      }

      this.time = (this.time || 0) + 1 / 60;
      this.renderer.render(this.scene, this.camera);
    }

    destroy() {
      cancelAnimationFrame(this.animationId);
      this.renderer.dispose();
    }
  }

  // ============================================================================
  // PROJECT MODAL VIEWER
  // ============================================================================
  class ProjectModal {
    constructor() {
      this.modal = null;
      this.currentProject = null;
      this.projects = this.getProjectData();
      this.isOpen = false;
      this.trapFocus = this.trapFocus.bind(this);
      this.lastFocused = null;
    }

    getProjectData() {
      return [
        {
          id: 0,
          title: 'Vitra Pavilion Extension',
          category: 'Cultural Institution',
          location: 'Weil am Rhein, Germany',
          year: '2023',
          area: '2,400 m²',
          description: 'An extension to the iconic Vitra Campus, this pavilion explores the tension between brutalist mass and ethereal lightness. Raw concrete monoliths appear to float above the forest floor, connected by slender brass joints that catch and reflect the changing canopy light. The project redefines the relationship between architecture and landscape, creating a sequence of compressed and expanded spatial experiences.',
          images: ['concrete', 'brass', 'forest', 'light'],
          credits: 'Lead Architect: Herzog & de Meuron | Structural: Bollinger + Grohmann | Photography: Iwan Baan',
        },
        {
          id: 1,
          title: 'Cliffside Retreat',
          category: 'Private Residence',
          location: 'Big Sur, California',
          year: '2022',
          area: '680 m²',
          description: 'Carved directly into the coastal cliffs of Big Sur, this residence blurs the boundary between geology and architecture. Living spaces are oriented to frame the Pacific horizon through floor-to-ceiling glazing, while sleeping quarters are nestled into the rock for thermal stability. Patinated brass screens filter the intense coastal light, creating a warm glow that contrasts with the cool stone.',
          images: ['cliff', 'ocean', 'brass', 'stone'],
          credits: 'Architect: Olson Kundig | Landscape: Surfacedesign | Lighting: Arup',
        },
        {
          id: 2,
          title: 'Aesop Flagship Milan',
          category: 'Commercial',
          location: 'Brera District, Italy',
          year: '2023',
          area: '320 m²',
          description: 'A ritualistic retail experience housed in a 16th-century palazzo. Travertine walls bear the marks of centuries, while custom patinated brass fixtures introduce a contemporary material language. The spatial sequence guides visitors through a choreographed journey of scent, texture, and light — each threshold marked by a shift in materiality and illumination.',
          images: ['travertine', 'brass', 'heritage', 'ritual'],
          credits: 'Architect: Studiopepe | Lighting: iGuzzini | Fabrication: Zanotta',
        },
        {
          id: 3,
          title: 'Serpentine Summer Pavilion',
          category: 'Cultural Institution',
          location: 'London, UK',
          year: '2021',
          area: '450 m²',
          description: 'An ephemeral structure exploring the tension between mass and weightlessness. A field of slender concrete columns supports a seemingly floating roof plane, its edges defined by a continuous brass gutter that catches rainwater. The pavilion becomes a instrument for weather — rain, wind, and light all made visible through the architecture.',
          images: ['columns', 'roof', 'rain', 'brass'],
          credits: 'Architect: Junya Ishigami | Structural: AKT II | Engineering: Arup',
        },
        {
          id: 4,
          title: 'Kyoto Machiya Restoration',
          category: 'Private Residence',
          location: 'Gion District, Japan',
          year: '2022',
          area: '180 m²',
          description: 'A sensitive restoration of a 120-year-old machiya townhouse. Centuries-old timber structure is revealed and celebrated, while contemporary interventions — a brass-clad kitchen core, a concrete meditation courtyard — are inserted with surgical precision. The project embodies wabi-sabi: finding beauty in imperfection and the passage of time.',
          images: ['timber', 'courtyard', 'brass', 'patina'],
          credits: 'Architect: Tezuka Architects | Joinery: Local Master Craftsmen | Garden: Sone Zoen',
        },
        {
          id: 5,
          title: 'Four Seasons Amanjena',
          category: 'Commercial',
          location: 'Marrakech, Morocco',
          year: '2024',
          area: '12,000 m²',
          description: 'Rose-hued rammed earth walls enclose a sequence of courtyards and pavilions. Custom brass mashrabiya screens filter the intense Moroccan sun, casting intricate geometric shadows that move across surfaces throughout the day. The project reinterprets traditional Islamic spatial principles through a contemporary material palette.',
          images: ['rammed-earth', 'mashrabiya', 'courtyard', 'shadow'],
          credits: 'Architect: Jean-Michel Gathy | Landscape: Madison Cox | Lighting: Speirs + Major',
        },
      ];
    }

    open(projectIndex) {
      if (this.isOpen) return;
      this.currentProject = this.projects[projectIndex];
      this.lastFocused = document.activeElement;
      this.createModal();
      this.bindEvents();
      this.animateIn();
      document.body.style.overflow = 'hidden';
      this.isOpen = true;
    }

    createModal() {
      const p = this.currentProject;
      this.modal = document.createElement('div');
      this.modal.className = 'project-modal';
      this.modal.setAttribute('role', 'dialog');
      this.modal.setAttribute('aria-modal', 'true');
      this.modal.setAttribute('aria-labelledby', 'modal-title');
      this.modal.innerHTML = `
        <div class="modal-backdrop"></div>
        <div class="modal-content">
          <button class="modal-close" aria-label="Close project details">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
          <div class="modal-header">
            <span class="modal-category">${p.category}</span>
            <h2 id="modal-title" class="modal-title">${p.title}</h2>
            <p class="modal-location">${p.location}</p>
          </div>
          <div class="modal-body">
            <div class="modal-meta">
              <div class="meta-item"><span class="meta-label">Year</span><span class="meta-value">${p.year}</span></div>
              <div class="meta-item"><span class="meta-label">Area</span><span class="meta-value">${p.area}</span></div>
            </div>
            <div class="modal-description">
              <p>${p.description}</p>
            </div>
            <div class="modal-visual" aria-hidden="true">
              <canvas class="modal-canvas"></canvas>
            </div>
            <div class="modal-credits">
              <span class="credits-label">Credits</span>
              <p class="credits-text">${p.credits}</p>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(this.modal);

      // Initialize modal canvas
      this.initModalCanvas();
    }

    initModalCanvas() {
      const canvas = this.modal.querySelector('.modal-canvas');
      if (!canvas) return;

      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(canvas.clientWidth, canvas.clientHeight);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.outputColorSpace = THREE.SRGBColorSpace;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(40, canvas.clientWidth / canvas.clientHeight, 0.1, 50);
      camera.position.set(0, 1.5, 5);

      // Create project-specific geometry
      const group = new THREE.Group();
      const materials = this.getModalMaterials(this.currentProject.id);

      // Main form based on project
      const forms = this.getProjectForm(this.currentProject.id);
      forms.forEach((f) => {
        const geo = new THREE.BoxGeometry(f.w, f.h, f.d);
        const mesh = new THREE.Mesh(geo, materials.concrete);
        mesh.position.set(f.x, f.h / 2 + f.y, f.z);
        mesh.castShadow = true;
        group.add(mesh);

        // Brass edges
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(geo),
          new THREE.LineBasicMaterial({ color: 0xc9a84c, transparent: true, opacity: 0.4 })
        );
        edges.position.copy(mesh.position);
        edges.scale.setScalar(1.002);
        group.add(edges);
      });

      scene.add(group);

      // Lighting
      const key = new THREE.DirectionalLight(0xffd700, 2.5);
      key.position.set(4, 5, 3);
      key.castShadow = true;
      scene.add(key);

      const fill = new THREE.DirectionalLight(0x4a6fa5, 1);
      fill.position.set(-3, 2, -2);
      scene.add(fill);

      const ambient = new THREE.AmbientLight(0x2a1f14, 0.8);
      scene.add(ambient);

      // Rim
      const rim = new THREE.DirectionalLight(0xffd700, 1.5);
      rim.position.set(0, 6, -5);
      scene.add(rim);

      // Animation loop
      let time = 0;
      const animate = () => {
        if (!this.isOpen) {
          renderer.dispose();
          return;
        }
        requestAnimationFrame(animate);
        time += 1 / 60;
        group.rotation.y = Math.sin(time * 0.15) * 0.3;
        group.position.y = Math.sin(time * 0.5) * 0.05;
        renderer.render(scene, camera);
      };
      animate();

      // Handle resize
      const resizeObserver = new ResizeObserver(() => {
        renderer.setSize(canvas.clientWidth, canvas.clientHeight);
        camera.aspect = canvas.clientWidth / canvas.clientHeight;
        camera.updateProjectionMatrix();
      });
      resizeObserver.observe(canvas);
    }

    getModalMaterials(projectId) {
      const palettes = [
        { concrete: 0x7a7a7a, brass: 0xc9a84c },
        { concrete: 0x6b6b6b, brass: 0xb8963a },
        { concrete: 0x8a8278, brass: 0xd4b85c },
        { concrete: 0x757575, brass: 0xc0a048 },
        { concrete: 0x6d6860, brass: 0xb09038 },
        { concrete: 0x8c7d6b, brass: 0xd0b050 },
      ];
      const p = palettes[projectId] || palettes[0];
      return {
        concrete: new THREE.MeshStandardMaterial({ color: p.concrete, roughness: 0.85, metalness: 0.05 }),
        brass: new THREE.MeshStandardMaterial({ color: p.brass, roughness: 0.35, metalness: 0.85 }),
      };
    }

    getProjectForm(projectId) {
      const forms = [
        // Vitra
        [{ w: 2.5, h: 2.8, d: 1.8, x: -1.2, y: 0, z: 0 }, { w: 1.8, h: 3.5, d: 1.4, x: 1.4, y: 0, z: -0.3 }],
        // Cliffside
        [{ w: 2.2, h: 1.5, d: 2.5, x: 0, y: 0, z: 0 }, { w: 1.2, h: 2.8, d: 1.2, x: -1.8, y: 0, z: 0.8 }],
        // Aesop
        [{ w: 2.8, h: 2.2, d: 1.6, x: 0, y: 0, z: 0 }, { w: 1.0, h: 3.0, d: 0.15, x: 0, y: 0, z: 0.9 }],
        // Serpentine
        [{ w: 0.15, h: 3.5, d: 0.15, x: -1.5, y: 0, z: -1.5 }, { w: 0.15, h: 3.5, d: 0.15, x: 1.5, y: 0, z: -1.5 }, { w: 0.15, h: 3.5, d: 0.15, x: -1.5, y: 0, z: 1.5 }, { w: 0.15, h: 3.5, d: 0.15, x: 1.5, y: 0, z: 1.5 }, { w: 3.2, h: 0.12, d: 3.2, x: 0, y: 3.5, z: 0 }],
        // Kyoto
        [{ w: 2.0, h: 2.5, d: 2.2, x: 0, y: 0, z: 0 }, { w: 1.5, h: 0.2, d: 1.5, x: 0, y: 1.3, z: 0 }],
        // Amanjena
        [{ w: 3.0, h: 2.0, d: 2.5, x: 0, y: 0, z: 0 }, { w: 0.12, h: 2.5, d: 0.12, x: -1.4, y: 0, z: -1.1 }, { w: 0.12, h: 2.5, d: 0.12, x: 1.4, y: 0, z: -1.1 }, { w: 0.12, h: 2.5, d: 0.12, x: -1.4, y: 0, z: 1.1 }, { w: 0.12, h: 2.5, d: 0.12, x: 1.4, y: 0, z: 1.1 }],
      ];
      return forms[projectId] || forms[0];
    }

    bindEvents() {
      this.modal.querySelector('.modal-close').addEventListener('click', () => this.close());
      this.modal.querySelector('.modal-backdrop').addEventListener('click', () => this.close());
      this.modal.addEventListener('keydown', this.trapFocus);
      document.addEventListener('keydown', this.onKeyDown.bind(this));
    }

    onKeyDown(e) {
      if (e.key === 'Escape') this.close();
    }

    trapFocus(e) {
      if (e.key !== 'Tab') return;
      const focusable = this.modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    animateIn() {
      requestAnimationFrame(() => {
        this.modal.classList.add('open');
        this.modal.querySelector('.modal-close').focus();
      });
    }

    close() {
      if (!this.isOpen) return;
      this.modal.classList.remove('open');
      setTimeout(() => {
        this.modal.remove();
        this.modal = null;
        this.currentProject = null;
        this.isOpen = false;
        document.body.style.overflow = '';
        this.lastFocused?.focus();
      }, 350);
      document.removeEventListener('keydown', this.onKeyDown.bind(this));
    }
  }

  // ============================================================================
  // SCROLL REVEAL OBSERVER
  // ============================================================================
  class ScrollReveal {
    constructor(config) {
      this.config = config;
      this.observer = null;
      this.elements = [];
    }

    init() {
      this.elements = $$('[data-reveal], .section-header, .project-card, .service-card, .stat');
      this.observer = new IntersectionObserver(this.onIntersect.bind(this), {
        threshold: this.config.revealThreshold,
        rootMargin: this.config.revealRootMargin,
      });
      this.elements.forEach((el) => this.observer.observe(el));
    }

    onIntersect(entries) {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('revealed');
          this.observer.unobserve(entry.target);
        }
      });
    }

    destroy() {
      this.observer?.disconnect();
    }
  }

  // ============================================================================
  // STAT COUNTER ANIMATION
  // ============================================================================
  class StatCounter {
    constructor(config) {
      this.config = config;
      this.stats = $$('.stat-value[data-count]');
      this.animated = new Set();
      this.observer = new IntersectionObserver(this.onIntersect.bind(this), { threshold: 0.5 });
      this.stats.forEach((stat) => this.observer.observe(stat));
    }

    onIntersect(entries) {
      entries.forEach((entry) => {
        if (entry.isIntersecting && !this.animated.has(entry.target)) {
          this.animateStat(entry.target);
          this.animated.add(entry.target);
        }
      });
    }

    animateStat(el) {
      const target = parseInt(el.dataset.count, 10);
      const duration = this.config.duration;
      const startTime = performance.now();

      const tick = (now) => {
        const progress = Math.min(1, (now - startTime) / duration);
        const eased = easeOutCubic(progress);
        const current = Math.floor(target * eased);
        el.textContent = current.toLocaleString();
        if (progress < 1) requestAnimationFrame(tick);
        else el.textContent = target.toLocaleString();
      };
      requestAnimationFrame(tick);
    }
  }

  // ============================================================================
  // CONTACT FORM VALIDATION
  // ============================================================================
  class ContactForm {
    constructor(form, audioEngine) {
      this.form = form;
      this.audio = audioEngine;
      this.fields = {
        name: { el: form.querySelector('#name'), required: true, minLength: 2 },
        email: { el: form.querySelector('#email'), required: true, pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
        project: { el: form.querySelector('#project'), required: true, minLength: 20 },
        budget: { el: form.querySelector('#budget'), required: true },
        timeline: { el: form.querySelector('#timeline'), required: true },
      };
      this.submitBtn = form.querySelector('button[type="submit"]');
      this.statusEl = form.querySelector('.form-status');
      this.bindEvents();
    }

    bindEvents() {
      Object.values(this.fields).forEach((field) => {
        field.el.addEventListener('blur', () => this.validateField(field));
        field.el.addEventListener('input', () => this.clearError(field));
      });
      this.form.addEventListener('submit', this.onSubmit.bind(this));
    }

    validateField(field) {
      const { el, required, minLength, pattern } = field;
      const value = el.value.trim();
      let error = '';

      if (required && !value) {
        error = 'This field is required';
      } else if (minLength && value.length < minLength) {
        error = `Minimum ${minLength} characters required`;
      } else if (pattern && !pattern.test(value)) {
        error = 'Please enter a valid email address';
      }

      this.setFieldState(el, error ? 'error' : 'valid', error);
      return !error;
    }

    clearError(field) {
      if (field.el.classList.contains('error')) {
        this.setFieldState(field.el, 'default', '');
      }
    }

    setFieldState(el, state, message) {
      el.classList.remove('error', 'valid', 'default');
      el.classList.add(state);
      const errorEl = el.parentElement.querySelector('.field-error');
      if (errorEl) errorEl.textContent = message;
      el.setAttribute('aria-invalid', state === 'error' ? 'true' : 'false');
    }

    async onSubmit(e) {
      e.preventDefault();
      let isValid = true;

      Object.values(this.fields).forEach((field) => {
        if (!this.validateField(field)) isValid = false;
      });

      if (!isValid) {
        this.audio?.playChime('error');
        this.showStatus('error', 'Please correct the errors above');
        return;
      }

      this.submitBtn.disabled = true;
      this.submitBtn.textContent = 'Sending...';

      // Simulate API call
      await new Promise((resolve) => setTimeout(resolve, 1500));

      // Success
      this.audio?.playChime('success');
      this.showStatus('success', 'Thank you. We\'ll be in touch within 24 hours.');
      this.form.reset();
      Object.values(this.fields).forEach((f) => this.setFieldState(f.el, 'default', ''));
      this.submitBtn.disabled = false;
      this.submitBtn.textContent = 'Submit Inquiry';
    }

    showStatus(type, message) {
      this.statusEl.textContent = message;
      this.statusEl.className = `form-status ${type}`;
      this.statusEl.setAttribute('role', 'alert');
    }
  }

  // ============================================================================
  // NAVIGATION & UI CONTROLS
  // ============================================================================
  class UIControls {
    constructor(sceneManager, audioEngine, projectModal) {
      this.sceneManager = sceneManager;
      this.audio = audioEngine;
      this.projectModal = projectModal;
      this.nav = $('.nav');
      this.lightingBtns = $$('.lighting-btn');
      this.audioToggle = $('#audioToggle');
      this.navCta = $('#navCta');
      this.heroScroll = $('.hero-scroll');
      this.projectCards = $$('.project-card');
      this.cardTiltEffects = [];
      this.lastScrollY = 0;

      this.init();
    }

    init() {
      this.bindLightingControls();
      this.bindAudioToggle();
      this.bindNavCTA();
      this.bindHeroScroll();
      this.bindProjectCards();
      this.bindScrollNav();
      this.initCardTilts();
    }

    bindLightingControls() {
      this.lightingBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const preset = btn.dataset.preset;
          this.setActiveLighting(btn, preset);
          this.sceneManager.setLightingPreset(preset);
          this.audio.playChime('click');
        });
        btn.addEventListener('mouseenter', () => this.audio.playChime('hover'));
      });
    }

    setActiveLighting(activeBtn, preset) {
      this.lightingBtns.forEach((btn) => {
        btn.classList.toggle('active', btn === activeBtn);
        btn.setAttribute('aria-pressed', btn === activeBtn);
      });
    }

    bindAudioToggle() {
      this.audioToggle.addEventListener('click', () => {
        const enabled = !this.audio.enabled;
        this.audio.setEnabled(enabled);
        this.audioToggle.setAttribute('aria-pressed', enabled);
        this.audioToggle.classList.toggle('muted', !enabled);
        this.audio.playChime(enabled ? 'click' : 'hover');
      });
    }

    bindNavCTA() {
      this.navCta.addEventListener('click', (e) => {
        e.preventDefault();
        const contactSection = $('#contact');
        if (contactSection) {
          contactSection.scrollIntoView({ behavior: 'smooth' });
          setTimeout(() => $('#name')?.focus(), 600);
        }
        this.audio.playChime('click');
      });
      this.navCta.addEventListener('mouseenter', () => this.audio.playChime('hover'));
    }

    bindHeroScroll() {
      this.heroScroll?.addEventListener('click', () => {
        const workSection = $('#work');
        workSection?.scrollIntoView({ behavior: 'smooth' });
        this.audio.playChime('click');
      });
    }

    initCardTilts() {
      this.projectCards.forEach((card) => {
        this.cardTiltEffects.push(new CardTiltEffect(card));
      });
    }

    bindProjectCards() {
      this.projectCards.forEach((card) => {
        const link = card.querySelector('.card-link');
        link?.addEventListener('click', (e) => {
          e.preventDefault();
          const index = parseInt(card.dataset.project, 10);
          this.projectModal.open(index);
          this.audio.playChime('click');
        });
        link?.addEventListener('mouseenter', () => this.audio.playChime('hover'));
      });
    }

    bindScrollNav() {
      const onScroll = throttle(() => {
        const scrolled = window.scrollY > 80;
        this.nav.classList.toggle('scrolled', scrolled);
        this.lastScrollY = window.scrollY;
      }, 16);
      window.addEventListener('scroll', onScroll, { passive: true });
    }

    destroy() {
      this.cardTiltEffects.forEach((effect) => effect.destroy());
    }
  }

  // ============================================================================
  // MAIN APPLICATION CONTROLLER
  // ============================================================================
  class App {
    constructor() {
      this.sceneManager = null;
      this.audioEngine = null;
      this.projectModal = null;
      this.scrollReveal = null;
      this.statCounter = null;
      this.contactForm = null;
      this.uiControls = null;
      this.initialized = false;
    }

    init() {
      if (this.initialized) return;

      // Wait for Three.js to be available
      if (typeof THREE === 'undefined') {
        console.error('Three.js not loaded');
        return;
      }

      // Initialize audio engine first (needs user gesture)
      this.audioEngine = new AudioEngine(CONFIG.audio);
      this.audioEngine.init();

      // Initialize Three.js scene
      const sceneContainer = $('#scene');
      if (sceneContainer) {
        this.sceneManager = new SceneManager(sceneContainer, CONFIG);
        this.sceneManager.init();
      }

      // Initialize project modal
      this.projectModal = new ProjectModal();

      // Initialize UI controls
      this.uiControls = new UIControls(this.sceneManager, this.audioEngine, this.projectModal);

      // Initialize scroll reveal
      this.scrollReveal = new ScrollReveal(CONFIG.scroll);
      this.scrollReveal.init();

      // Initialize stat counters
      this.statCounter = new StatCounter(CONFIG.stats);

      // Initialize contact form
      const form = $('#contactForm');
      if (form) {
        this.contactForm = new ContactForm(form, this.audioEngine);
      }

      // Add reveal classes to elements
      this.prepareRevealElements();

      this.initialized = true;
      console.log('AURELIA ATELIER initialized');
    }

    prepareRevealElements() {
      // Section headers
      $$('.section-header').forEach((el) => el.setAttribute('data-reveal', ''));
      // Project cards
      $$('.project-card').forEach((el, i) => {
        el.setAttribute('data-reveal', '');
        el.style.transitionDelay = `${i * 80}ms`;
      });
      // Service cards
      $$('.service-card').forEach((el, i) => {
        el.setAttribute('data-reveal', '');
        el.style.transitionDelay = `${i * 100}ms`;
      });
      // Stats
      $$('.stat').forEach((el, i) => {
        el.setAttribute('data-reveal', '');
        el.style.transitionDelay = `${i * 60}ms`;
      });
    }

    destroy() {
      this.sceneManager?.destroy();
      this.scrollReveal?.destroy();
      this.uiControls?.destroy();
      this.initialized = false;
    }
  }

  // ============================================================================
  // INITIALIZATION
  // ============================================================================
  function initApp() {
    const app = new App();

    // Wait for DOM and Three.js
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => app.init());
    } else {
      app.init();
    }

    // Handle Three.js loading via CDN
    if (typeof THREE === 'undefined') {
      const checkThree = setInterval(() => {
        if (typeof THREE !== 'undefined') {
          clearInterval(checkThree);
          app.init();
        }
      }, 100);
      setTimeout(() => clearInterval(checkThree), 10000);
    }

    // Expose for debugging
    window.AURELIA_APP = app;
  }

  initApp();
})();