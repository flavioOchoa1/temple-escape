import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js";

(() => {
  "use strict";

  const game = {
    phase: "booting",
    stopped: false,
    rafId: 0,
    lastTime: performance.now(),
    elapsed: 0,
    distance: 0,
    score: 0,
    relics: 0,
    best: 0,
    speed: 15,
    targetLane: 1,
    verticalVelocity: 0,
    playerY: 0,
    sliding: false,
    slideTimer: 0,
    nextObstacleZ: -45,
    nextCoinZ: -28,
    toastTimer: 0,
  };

  const refs = {};
  let scene = null;
  let camera = null;
  let renderer = null;
  let player = null;
  let playerBody = null;
  let leftArm = null;
  let rightArm = null;
  let leftLeg = null;
  let rightLeg = null;
  let world = null;
  let dust = null;
  let dustPositions = null;
  let rafId = 0;
  const floorSegments = [];
  const torchRows = [];
  const obstacles = [];
  const coins = [];
  const lanes = [-3.1, 0, 3.1];
  const clock = new THREE.Clock();

  function requiredElement(id) {
    const node = document.getElementById(id);
    if (!node) throw new Error(`Falta el elemento requerido: #${id}`);
    return node;
  }

  function cacheDom() {
    refs.shell = requiredElement("game-shell");
    refs.viewport = requiredElement("viewport");
    refs.hud = requiredElement("hud");
    refs.start = requiredElement("start-screen");
    refs.gameOver = requiredElement("game-over-screen");
    refs.error = requiredElement("error-screen");
    refs.errorMessage = requiredElement("error-message");
    refs.boot = requiredElement("boot-status");
    refs.score = requiredElement("score");
    refs.distance = requiredElement("distance");
    refs.relics = requiredElement("relic-count");
    refs.finalScore = requiredElement("final-score");
    refs.bestScore = requiredElement("best-score");
    refs.toast = requiredElement("toast");
    refs.touch = requiredElement("touch-controls");
    refs.startButton = requiredElement("start-button");
    refs.restartButton = requiredElement("restart-button");
    refs.reloadButton = requiredElement("reload-button");
  }

  function setVisible(node, visible) {
    if (!node) return;
    node.classList.toggle("screen-visible", visible);
    node.setAttribute("aria-hidden", String(!visible));
  }

  function safeText(node, value) {
    if (node) node.textContent = String(value);
  }

  function fatalError(message, error) {
    game.phase = "error";
    game.stopped = true;
    if (rafId) cancelAnimationFrame(rafId);
    if (refs.hud) refs.hud.classList.remove("active");
    if (refs.touch) refs.touch.classList.remove("active");
    if (refs.start) setVisible(refs.start, false);
    if (refs.gameOver) setVisible(refs.gameOver, false);
    if (refs.boot) refs.boot.classList.add("hidden");
    safeText(refs.errorMessage, message || "Ocurrió un error inesperado y el juego se pausó de forma segura.");
    if (refs.error) setVisible(refs.error, true);
    if (error) console.error("Temple Escape se pausó:", error);
  }

  window.onerror = function onTempleError(message, source, line, column, error) {
    const details = typeof message === "string" ? message : "Error inesperado";
    fatalError(`El juego encontró un problema inesperado (${details}) y se pausó de forma segura. Recarga para intentarlo de nuevo.`, error || new Error(details));
    return true;
  };

  window.addEventListener("unhandledrejection", (event) => {
    const reason = event && event.reason instanceof Error ? event.reason : new Error("Promesa rechazada");
    fatalError("No pudimos completar la carga de un recurso del templo. Revisa tu conexión y recarga la experiencia.", reason);
  });

  class TempleAudio {
    constructor() {
      this.context = null;
      this.master = null;
      this.music = null;
      this.timer = 0;
      this.step = 0;
      this.started = false;
    }

    async ensure() {
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        if (!this.context) {
          this.context = new AudioContextClass();
          this.master = this.context.createGain();
          this.music = this.context.createGain();
          if (!this.master || !this.music) throw new Error("No se pudo crear la mezcla de audio");
          this.master.gain.value = 0.32;
          this.music.gain.value = 0.16;
          this.music.connect(this.master);
          this.master.connect(this.context.destination);
        }
        if (this.context.state === "suspended") await this.context.resume();
        if (!this.started) this.startMusic();
      } catch (error) {
        console.warn("Audio no disponible; el juego continuará en silencio.", error);
      }
    }

    tone(frequency, duration, type = "sine", volume = 0.08, delay = 0, destination = null) {
      if (!this.context || !this.master) return;
      const now = this.context.currentTime + delay;
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      if (!oscillator || !gain) return;
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume), now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      oscillator.connect(gain);
      gain.connect(destination || this.master);
      oscillator.start(now);
      oscillator.stop(now + duration + 0.03);
    }

    jump() {
      if (!this.context || !this.master) return;
      const now = this.context.currentTime;
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      if (!oscillator || !gain) return;
      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(280, now);
      oscillator.frequency.exponentialRampToValueAtTime(720, now + 0.18);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      oscillator.connect(gain);
      gain.connect(this.master);
      oscillator.start(now);
      oscillator.stop(now + 0.27);
    }

    collect() {
      this.tone(740, 0.12, "sine", 0.1);
      this.tone(1110, 0.18, "sine", 0.07, 0.07);
    }

    collide() {
      if (!this.context || !this.master) return;
      this.tone(75, 0.55, "sawtooth", 0.2);
      const length = Math.floor(this.context.sampleRate * 0.35);
      const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
      const data = buffer ? buffer.getChannelData(0) : null;
      if (!buffer || !data) return;
      for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const source = this.context.createBufferSource();
      const gain = this.context.createGain();
      if (!source || !gain) return;
      source.buffer = buffer;
      gain.gain.value = 0.16;
      source.connect(gain);
      gain.connect(this.master);
      source.start();
    }

    startMusic() {
      if (this.started) return;
      this.started = true;
      const notes = [73.42, 87.31, 98, 87.31, 65.41, 87.31, 110, 98];
      const pulse = () => {
        if (game.phase === "running" && this.context && this.music) {
          const note = notes[this.step % notes.length];
          this.tone(note, 0.38, "triangle", 0.13, 0, this.music);
          if (this.step % 2 === 0) this.tone(note * 2, 0.12, "sine", 0.035, 0.04, this.music);
          this.step += 1;
        }
      };
      pulse();
      this.timer = window.setInterval(pulse, 430);
    }
  }

  const audio = new TempleAudio();

  function createStoneTexture(base, grout, seed = 1) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.fillStyle = base;
    context.fillRect(0, 0, 256, 256);
    let random = seed * 9973;
    const rnd = () => {
      random = (random * 48271) % 2147483647;
      return random / 2147483647;
    };
    for (let y = 0; y < 256; y += 32) {
      const offset = (y / 32) % 2 ? -22 : 0;
      for (let x = offset; x < 256; x += 64) {
        const light = 22 + Math.floor(rnd() * 18);
        context.fillStyle = `rgb(${light + 14},${light + 10},${light + 5})`;
        context.fillRect(x + 2, y + 2, 60, 28);
      }
    }
    context.strokeStyle = grout;
    context.lineWidth = 3;
    for (let y = 0; y <= 256; y += 32) {
      context.beginPath(); context.moveTo(0, y); context.lineTo(256, y); context.stroke();
    }
    for (let y = 0; y < 256; y += 32) {
      const offset = (y / 32) % 2 ? 42 : 0;
      for (let x = offset; x <= 256; x += 64) {
        context.beginPath(); context.moveTo(x, y); context.lineTo(x, y + 32); context.stroke();
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    if (!texture) return null;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  function material(color, roughness = 0.85, metalness = 0.05, map = null) {
    const options = { color, roughness, metalness };
    if (map) options.map = map;
    return new THREE.MeshStandardMaterial(options);
  }

  function mesh(geometry, meshMaterial, cast = true, receive = true) {
    if (!geometry || !meshMaterial) throw new Error("No se pudo crear un recurso 3D");
    const result = new THREE.Mesh(geometry, meshMaterial);
    result.castShadow = cast;
    result.receiveShadow = receive;
    return result;
  }

  function addTempleSegment(index, stoneMaterial, floorMaterial) {
    if (!world) return;
    const segment = new THREE.Group();
    segment.position.z = -index * 8;

    const floor = mesh(new THREE.BoxGeometry(11, 0.45, 8), floorMaterial, false, true);
    floor.position.y = -0.25;
    segment.add(floor);

    for (const side of [-1, 1]) {
      const wall = mesh(new THREE.BoxGeometry(0.7, 5.6, 8), stoneMaterial, false, true);
      wall.position.set(side * 5.65, 2.45, 0);
      segment.add(wall);
      if (index % 2 === 0) {
        const pillar = mesh(new THREE.CylinderGeometry(0.5, 0.62, 5.4, 8), stoneMaterial);
        pillar.position.set(side * 4.95, 2.45, -3.55);
        segment.add(pillar);
      }
    }

    const ceilingRib = mesh(new THREE.BoxGeometry(11.8, 0.5, 0.65), stoneMaterial, false, true);
    ceilingRib.position.set(0, 5.25, -3.7);
    segment.add(ceilingRib);
    world.add(segment);
    floorSegments.push(segment);
  }

  function addTorchRow(index, metalMaterial) {
    if (!world) return;
    const row = new THREE.Group();
    row.position.z = -8 - index * 16;
    const lights = [];
    for (const side of [-1, 1]) {
      const bracket = mesh(new THREE.CylinderGeometry(0.07, 0.11, 1.15, 6), metalMaterial);
      bracket.rotation.z = side * 0.75;
      bracket.position.set(side * 4.9, 2.6, 0);
      row.add(bracket);
      const flameMaterial = new THREE.MeshBasicMaterial({ color: 0xff9a32 });
      const flame = mesh(new THREE.ConeGeometry(0.18, 0.55, 7), flameMaterial, false, false);
      flame.position.set(side * 4.47, 3.03, 0);
      row.add(flame);
      const light = new THREE.PointLight(0xff6a16, 9, 15, 2);
      light.position.set(side * 4.35, 3.05, 0);
      row.add(light);
      lights.push({ light, flame, seed: index * 3 + side });
    }
    world.add(row);
    torchRows.push({ group: row, lights });
  }

  function createPlayer() {
    if (!scene) return null;
    const group = new THREE.Group();
    group.position.set(0, 0, 0.4);
    const cloth = material(0x763b25, 0.9, 0);
    const leather = material(0x241b16, 0.72, 0.04);
    const skin = material(0xb47d52, 0.82, 0);
    const gold = material(0xb98230, 0.38, 0.55);

    playerBody = mesh(new THREE.BoxGeometry(0.9, 1.2, 0.55), cloth);
    playerBody.position.y = 1.55;
    group.add(playerBody);
    const head = mesh(new THREE.SphereGeometry(0.38, 16, 12), skin);
    head.position.y = 2.48;
    group.add(head);
    const scarf = mesh(new THREE.BoxGeometry(0.98, 0.18, 0.68), gold);
    scarf.position.y = 2.13;
    group.add(scarf);

    leftArm = mesh(new THREE.CapsuleGeometry(0.13, 0.72, 5, 8), leather);
    rightArm = mesh(new THREE.CapsuleGeometry(0.13, 0.72, 5, 8), leather);
    leftArm.position.set(-0.62, 1.55, 0);
    rightArm.position.set(0.62, 1.55, 0);
    group.add(leftArm, rightArm);
    leftLeg = mesh(new THREE.CapsuleGeometry(0.16, 0.7, 5, 8), leather);
    rightLeg = mesh(new THREE.CapsuleGeometry(0.16, 0.7, 5, 8), leather);
    leftLeg.position.set(-0.25, 0.53, 0);
    rightLeg.position.set(0.25, 0.53, 0);
    group.add(leftLeg, rightLeg);

    const glow = new THREE.PointLight(0xffb36a, 0.7, 4);
    glow.position.set(0, 1.8, 1);
    group.add(glow);
    scene.add(group);
    return group;
  }

  function buildObstacle(type, laneIndex, z, materials) {
    if (!world) return null;
    const group = new THREE.Group();
    group.position.set(lanes[laneIndex], 0, z);
    group.userData = { type, laneIndex, hit: false };

    if (type === "spikes") {
      const base = mesh(new THREE.BoxGeometry(2.25, 0.18, 1.25), materials.metal);
      base.position.y = 0.08;
      group.add(base);
      for (let x = -0.75; x <= 0.75; x += 0.5) {
        const spike = mesh(new THREE.ConeGeometry(0.2, 1.1, 6), materials.metal);
        spike.position.set(x, 0.68, 0);
        group.add(spike);
      }
    } else if (type === "beam") {
      for (const side of [-1, 1]) {
        const support = mesh(new THREE.BoxGeometry(0.25, 2.5, 0.45), materials.wood);
        support.position.set(side * 1.15, 1.25, 0);
        group.add(support);
      }
      const beam = mesh(new THREE.BoxGeometry(2.75, 0.55, 0.72), materials.wood);
      beam.position.y = 1.65;
      group.add(beam);
      for (let x = -1; x <= 1; x += 0.5) {
        const tooth = mesh(new THREE.ConeGeometry(0.11, 0.35, 5), materials.metal);
        tooth.rotation.z = Math.PI;
        tooth.position.set(x, 1.2, 0);
        group.add(tooth);
      }
    } else {
      const idol = mesh(new THREE.BoxGeometry(2.05, 2.65, 1.15), materials.stone);
      idol.position.y = 1.33;
      group.add(idol);
      const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0xff4b16 });
      for (const x of [-0.38, 0.38]) {
        const eye = mesh(new THREE.SphereGeometry(0.09, 8, 6), eyeMaterial, false, false);
        eye.position.set(x, 1.72, 0.59);
        group.add(eye);
      }
    }
    world.add(group);
    return group;
  }

  function buildCoin(laneIndex, z, coinMaterial) {
    if (!world) return null;
    const coin = mesh(new THREE.TorusGeometry(0.34, 0.1, 8, 18), coinMaterial);
    coin.position.set(lanes[laneIndex], 1.05, z);
    coin.rotation.y = Math.PI / 2;
    coin.userData = { laneIndex, collected: false };
    world.add(coin);
    return coin;
  }

  function createDust() {
    if (!scene) return;
    const count = 260;
    dustPositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      dustPositions[i * 3] = (Math.random() - 0.5) * 11;
      dustPositions[i * 3 + 1] = Math.random() * 5;
      dustPositions[i * 3 + 2] = -Math.random() * 80;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
    const dustMaterial = new THREE.PointsMaterial({ color: 0xc4884b, size: 0.035, transparent: true, opacity: 0.44, depthWrite: false });
    dust = new THREE.Points(geometry, dustMaterial);
    scene.add(dust);
  }

  function initThree() {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2", { failIfMajorPerformanceCaveat: false });
    if (!gl) throw new Error("WebGL 2 no está disponible en este navegador");
    if (!refs.viewport) throw new Error("No se encontró el contenedor del juego");

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x080604);
    scene.fog = new THREE.Fog(0x100b07, 12, 76);
    camera = new THREE.PerspectiveCamera(58, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 140);
    camera.position.set(0, 4.1, 8.3);
    camera.lookAt(0, 1.45, -8);

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance", alpha: false });
    } catch (error) {
      throw new Error(`No se pudo crear el contexto WebGL: ${error instanceof Error ? error.message : "error desconocido"}`);
    }
    if (!renderer || !renderer.domElement) throw new Error("Three.js no pudo crear el lienzo WebGL");
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.domElement.setAttribute("aria-label", "Vista 3D del corredor del templo");
    refs.viewport.appendChild(renderer.domElement);

    renderer.domElement.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      fatalError("La conexión con la tarjeta gráfica se perdió. El juego se pausó para proteger tu progreso.", new Error("Contexto WebGL perdido"));
    });

    world = new THREE.Group();
    scene.add(world);
    scene.add(new THREE.HemisphereLight(0x5c6880, 0x1f0f07, 1.45));
    const rim = new THREE.DirectionalLight(0x9db8d2, 1.7);
    rim.position.set(-4, 8, 5);
    rim.castShadow = true;
    rim.shadow.mapSize.set(1024, 1024);
    scene.add(rim);
    const entranceGlow = new THREE.PointLight(0xff5b13, 8, 26, 2);
    entranceGlow.position.set(0, 2, -18);
    scene.add(entranceGlow);

    const stoneTexture = createStoneTexture("#2c2923", "#11100e", 3);
    const floorTexture = createStoneTexture("#25221d", "#0c0b0a", 7);
    if (stoneTexture) stoneTexture.repeat.set(2, 2);
    if (floorTexture) floorTexture.repeat.set(3, 4);
    const materials = {
      stone: material(0x3a352d, 0.96, 0.02, stoneTexture),
      floor: material(0x27231e, 0.98, 0.01, floorTexture),
      metal: material(0x4d463b, 0.34, 0.68),
      wood: material(0x3b2013, 0.9, 0.01),
      coin: material(0xf0a32e, 0.28, 0.78),
    };

    for (let i = 0; i < 13; i += 1) addTempleSegment(i, materials.stone, materials.floor);
    for (let i = 0; i < 6; i += 1) addTorchRow(i, materials.metal);
    player = createPlayer();
    if (!player) throw new Error("No se pudo crear el explorador");

    const types = ["spikes", "beam", "idol", "spikes", "beam", "idol"];
    for (let i = 0; i < 7; i += 1) {
      const obstacle = buildObstacle(types[i % types.length], i % 3, -34 - i * 15, materials);
      if (obstacle) obstacles.push(obstacle);
    }
    for (let i = 0; i < 14; i += 1) {
      const coin = buildCoin((i + 1) % 3, -22 - i * 7.5, materials.coin);
      if (coin) coins.push(coin);
    }
    createDust();
  }

  function resetEntities() {
    game.nextObstacleZ = -72;
    obstacles.forEach((obstacle, index) => {
      game.nextObstacleZ -= 13 + (index % 3) * 2;
      obstacle.position.z = game.nextObstacleZ;
      const laneIndex = (index * 2 + 1) % 3;
      obstacle.position.x = lanes[laneIndex];
      obstacle.userData.laneIndex = laneIndex;
      obstacle.userData.hit = false;
      obstacle.visible = true;
    });
    game.nextCoinZ = -20;
    coins.forEach((coin, index) => {
      game.nextCoinZ -= 6.2;
      const laneIndex = (index + 2) % 3;
      coin.position.set(lanes[laneIndex], 1.05, game.nextCoinZ);
      coin.userData.laneIndex = laneIndex;
      coin.userData.collected = false;
      coin.visible = true;
    });
  }

  function updateHud() {
    safeText(refs.score, String(game.score).padStart(6, "0"));
    safeText(refs.distance, Math.floor(game.distance));
    safeText(refs.relics, game.relics);
  }

  function showToast(text) {
    safeText(refs.toast, text);
    if (refs.toast) refs.toast.classList.add("show");
    game.toastTimer = 0.75;
  }

  async function startGame() {
    await audio.ensure();
    game.phase = "running";
    game.stopped = false;
    game.distance = 0;
    game.score = 0;
    game.relics = 0;
    game.speed = 15;
    game.targetLane = 1;
    game.playerY = 0;
    game.verticalVelocity = 0;
    game.sliding = false;
    game.slideTimer = 0;
    if (player) {
      player.position.set(0, 0, 0.4);
      player.scale.set(1, 1, 1);
      player.rotation.set(0, 0, 0);
    }
    resetEntities();
    floorSegments.forEach((segment, index) => { segment.position.z = -index * 8; });
    torchRows.forEach((row, index) => { row.group.position.z = -8 - index * 16; });
    setVisible(refs.start, false);
    setVisible(refs.gameOver, false);
    setVisible(refs.error, false);
    if (refs.hud) refs.hud.classList.add("active");
    if (refs.touch) refs.touch.classList.add("active");
    updateHud();
    showToast("ESCAPA");
    clock.getDelta();
  }

  function endGame() {
    if (game.phase !== "running") return;
    game.phase = "gameover";
    audio.collide();
    if (refs.shell) {
      refs.shell.classList.remove("shake");
      void refs.shell.offsetWidth;
      refs.shell.classList.add("shake");
    }
    try {
      const storedBest = Number(localStorage.getItem("temple-escape-best") || 0);
      game.best = Math.max(Number.isFinite(storedBest) ? storedBest : 0, game.score);
      localStorage.setItem("temple-escape-best", String(game.best));
    } catch (error) {
      game.best = Math.max(game.best, game.score);
      console.warn("No se pudo guardar la mejor marca.", error);
    }
    safeText(refs.finalScore, game.score.toLocaleString("es-ES"));
    safeText(refs.bestScore, game.best.toLocaleString("es-ES"));
    if (refs.hud) refs.hud.classList.remove("active");
    if (refs.touch) refs.touch.classList.remove("active");
    window.setTimeout(() => setVisible(refs.gameOver, true), 420);
  }

  function moveLane(direction) {
    if (game.phase !== "running") return;
    game.targetLane = THREE.MathUtils.clamp(game.targetLane + direction, 0, 2);
  }

  function jump() {
    if (game.phase !== "running" || game.playerY > 0.05 || game.sliding) return;
    game.verticalVelocity = 8.2;
    audio.jump();
  }

  function slide() {
    if (game.phase !== "running" || game.playerY > 0.12) return;
    game.sliding = true;
    game.slideTimer = 0.72;
  }

  function performAction(action) {
    if (action === "left") moveLane(-1);
    else if (action === "right") moveLane(1);
    else if (action === "jump") jump();
    else if (action === "slide") slide();
  }

  function updatePlayer(dt) {
    if (!player) return;
    const targetX = lanes[game.targetLane];
    player.position.x = THREE.MathUtils.damp(player.position.x, targetX, 13, dt);
    player.rotation.z = THREE.MathUtils.damp(player.rotation.z, (targetX - player.position.x) * -0.06, 10, dt);
    game.verticalVelocity -= 21 * dt;
    game.playerY = Math.max(0, game.playerY + game.verticalVelocity * dt);
    if (game.playerY <= 0) game.verticalVelocity = Math.max(0, game.verticalVelocity);
    player.position.y = game.playerY;

    if (game.sliding) {
      game.slideTimer -= dt;
      player.scale.y = THREE.MathUtils.damp(player.scale.y, 0.48, 18, dt);
      player.rotation.x = THREE.MathUtils.damp(player.rotation.x, -0.45, 15, dt);
      if (game.slideTimer <= 0) game.sliding = false;
    } else {
      player.scale.y = THREE.MathUtils.damp(player.scale.y, 1, 14, dt);
      player.rotation.x = THREE.MathUtils.damp(player.rotation.x, 0, 14, dt);
    }

    const gait = Math.sin(game.elapsed * 13) * 0.72;
    if (leftArm) leftArm.rotation.x = gait;
    if (rightArm) rightArm.rotation.x = -gait;
    if (leftLeg) leftLeg.rotation.x = -gait;
    if (rightLeg) rightLeg.rotation.x = gait;
    if (playerBody) playerBody.rotation.z = Math.sin(game.elapsed * 6.5) * 0.025;
  }

  function recycleWorld(dt) {
    const travel = game.speed * dt;
    floorSegments.forEach((segment) => {
      segment.position.z += travel;
      if (segment.position.z > 12) segment.position.z -= floorSegments.length * 8;
    });
    torchRows.forEach((row, index) => {
      row.group.position.z += travel;
      if (row.group.position.z > 12) row.group.position.z -= torchRows.length * 16;
      row.lights.forEach((entry) => {
        const flicker = 0.82 + Math.sin(game.elapsed * 17 + entry.seed + index) * 0.15 + Math.random() * 0.09;
        entry.light.intensity = 11 * flicker;
        entry.flame.scale.y = flicker;
      });
    });
  }

  function updateObstacles(dt) {
    let furthest = Math.min(...obstacles.map((item) => item.position.z));
    obstacles.forEach((obstacle) => {
      obstacle.position.z += game.speed * dt;
      const sameLane = player && Math.abs(obstacle.position.x - player.position.x) < 1.15;
      const crossing = obstacle.position.z > -0.65 && obstacle.position.z < 1.05;
      if (!obstacle.userData.hit && sameLane && crossing) {
        const type = obstacle.userData.type;
        const collision = type === "idol" || (type === "spikes" && game.playerY < 1.18) || (type === "beam" && !game.sliding);
        if (collision) {
          obstacle.userData.hit = true;
          endGame();
        }
      }
      if (obstacle.position.z > 13) {
        const gap = 13 + Math.random() * Math.max(5, 10 - game.speed * 0.18);
        furthest -= gap;
        const laneIndex = Math.floor(Math.random() * 3);
        obstacle.position.set(lanes[laneIndex], 0, furthest);
        obstacle.userData.laneIndex = laneIndex;
        obstacle.userData.hit = false;
        obstacle.visible = true;
      }
    });
  }

  function updateCoins(dt) {
    let furthest = Math.min(...coins.map((item) => item.position.z));
    coins.forEach((coin) => {
      coin.position.z += game.speed * dt;
      coin.rotation.y += dt * 4.6;
      coin.rotation.z = Math.sin(game.elapsed * 3 + coin.position.z) * 0.15;
      const sameLane = player && Math.abs(coin.position.x - player.position.x) < 1.0;
      const crossing = Math.abs(coin.position.z) < 0.9;
      const reachable = Math.abs((game.playerY + 1.0) - coin.position.y) < 1.2;
      if (!coin.userData.collected && sameLane && crossing && reachable) {
        coin.userData.collected = true;
        coin.visible = false;
        game.relics += 1;
        audio.collect();
        showToast("+ RELIQUIA");
      }
      if (coin.position.z > 12) {
        furthest -= 5.5 + Math.random() * 5;
        const laneIndex = Math.floor(Math.random() * 3);
        coin.position.set(lanes[laneIndex], Math.random() > 0.8 ? 1.8 : 1.05, furthest);
        coin.userData.laneIndex = laneIndex;
        coin.userData.collected = false;
        coin.visible = true;
      }
    });
  }

  function updateDust(dt) {
    if (!dust || !dustPositions) return;
    const positionAttribute = dust.geometry ? dust.geometry.getAttribute("position") : null;
    if (!positionAttribute) return;
    for (let i = 0; i < dustPositions.length; i += 3) {
      dustPositions[i + 2] += game.speed * dt * 0.55;
      dustPositions[i + 1] += Math.sin(game.elapsed + i) * dt * 0.03;
      if (dustPositions[i + 2] > 9) dustPositions[i + 2] = -80;
    }
    positionAttribute.needsUpdate = true;
  }

  function updateGame(dt) {
    game.elapsed += dt;
    game.speed = Math.min(27, 15 + game.distance * 0.012);
    game.distance += game.speed * dt * 0.36;
    game.score = Math.floor(game.distance * 10 + game.relics * 75);
    updatePlayer(dt);
    recycleWorld(dt);
    updateObstacles(dt);
    updateCoins(dt);
    updateDust(dt);
    updateHud();
    if (game.toastTimer > 0) {
      game.toastTimer -= dt;
      if (game.toastTimer <= 0 && refs.toast) refs.toast.classList.remove("show");
    }
    if (camera && player) {
      camera.position.x = THREE.MathUtils.damp(camera.position.x, player.position.x * 0.22, 4, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, 4.1 + game.playerY * 0.08, 4, dt);
    }
  }

  function updateIdle(dt) {
    game.elapsed += dt;
    torchRows.forEach((row, index) => row.lights.forEach((entry) => {
      const flicker = 0.86 + Math.sin(game.elapsed * 15 + entry.seed + index) * 0.12 + Math.random() * 0.06;
      entry.light.intensity = 9.5 * flicker;
      entry.flame.scale.y = flicker;
    }));
    if (player) {
      player.position.y = Math.sin(game.elapsed * 1.8) * 0.025;
      player.rotation.y = Math.sin(game.elapsed * 0.7) * 0.025;
    }
    updateDust(dt * 0.15);
  }

  function animate(now) {
    if (game.stopped) return;
    rafId = requestAnimationFrame(animate);
    try {
      const dt = Math.min(0.05, Math.max(0.001, (now - game.lastTime) / 1000));
      game.lastTime = now;
      if (game.phase === "running") updateGame(dt);
      else updateIdle(dt);
      if (!renderer || !scene || !camera) throw new Error("El renderizador perdió un recurso esencial");
      renderer.render(scene, camera);
    } catch (error) {
      fatalError("El loop principal encontró un problema y se pausó de forma segura. Recarga para volver a intentarlo.", error);
    }
  }

  function onResize() {
    if (!camera || !renderer) return;
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height);
  }

  function bindEvents() {
    refs.startButton.addEventListener("click", startGame);
    refs.restartButton.addEventListener("click", startGame);
    refs.reloadButton.addEventListener("click", () => window.location.reload());
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("pointerdown", () => { void audio.ensure(); }, { once: true, passive: true });
    window.addEventListener("keydown", (event) => {
      void audio.ensure();
      const key = event.key;
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(key)) event.preventDefault();
      if (game.phase === "ready" && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "Enter"].includes(key)) {
        void startGame().then(() => {
          if (key === "ArrowLeft") moveLane(-1);
          else if (key === "ArrowRight") moveLane(1);
          else if (key === "ArrowUp" || key === " ") jump();
          else if (key === "ArrowDown") slide();
        });
        return;
      }
      if (game.phase === "gameover" && key.toLowerCase() === "r") { void startGame(); return; }
      if (event.repeat) return;
      if (key === "ArrowLeft") moveLane(-1);
      else if (key === "ArrowRight") moveLane(1);
      else if (key === "ArrowUp" || key === " ") jump();
      else if (key === "ArrowDown") slide();
    }, { passive: false });

    const buttons = refs.touch.querySelectorAll("button[data-action]");
    buttons.forEach((button) => {
      button.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        void audio.ensure();
        const action = button.getAttribute("data-action");
        if (game.phase === "ready") void startGame().then(() => performAction(action));
        else performAction(action);
      });
    });
  }

  function boot() {
    try {
      cacheDom();
      initThree();
      bindEvents();
      game.phase = "ready";
      game.lastTime = performance.now();
      try {
        const stored = Number(localStorage.getItem("temple-escape-best") || 0);
        game.best = Number.isFinite(stored) ? stored : 0;
      } catch (error) {
        console.warn("Almacenamiento local no disponible.", error);
      }
      refs.boot.classList.add("hidden");
      window.__TEMPLE_ESCAPE_READY__ = true;
      animate(performance.now());
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Error de inicialización desconocido";
      fatalError(`No pudimos iniciar los gráficos 3D: ${detail}. Comprueba que WebGL esté habilitado o prueba con un navegador actualizado.`, error);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
})();
