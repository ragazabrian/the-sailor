import './styles.css';
import * as THREE from 'three';
import { AudioEngine } from './audio/AudioEngine';
import {
  CHAPTERS,
  clearSave,
  DEFAULT_SAVE,
  GameSettings,
  loadSave,
  loadSettings,
  persistSave,
  SaveData,
  saveSettings,
} from './engine/state';
import { createMaterialPalette } from './graphics/ProceduralTextures';
import { createOceanMaterial, createSkyMaterial } from './graphics/Shaders';
import { CharacterController } from './physics/CharacterController';
import { BASE_SEA_LEVEL, OceanField } from './physics/OceanField';
import { PendulumSolver } from './physics/PendulumSolver';
import { PlatformDynamics } from './physics/PlatformDynamics';
import {
  ACT2_COMPLETE_DIALOGUE,
  ACT2_DIALOGUE,
  ACT3_COMPLETE_DIALOGUE,
  DialogueLine,
  ENDINGS,
  INTRO_DIALOGUE,
  LOG_ENTRIES,
} from './story/StoryData';
import { buildStation, InteractableTarget } from './world/StationBuilder';

type GameMode = 'title' | 'playing' | 'paused' | 'radio' | 'choice' | 'ending';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

class TheSailorApp {
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private oceanMat!: THREE.ShaderMaterial;
  private skyMat!: THREE.ShaderMaterial;
  private fog!: THREE.FogExp2;

  private ocean = new OceanField();
  private platform = new PlatformDynamics();
  private pendulums = new PendulumSolver();
  private controller = new CharacterController();
  private audio = new AudioEngine();
  private station!: ReturnType<typeof buildStation>;

  private settings: GameSettings = loadSettings();
  private save: SaveData = loadSave() ?? { ...DEFAULT_SAVE };
  private mode: GameMode = 'title';
  private activeModal: string | null = null;

  private simTime = 0;
  private lastFrame = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private physicsMs = 0;
  private acousticCutoff = 900;

  private doorOpen = false;
  private doorAngle = 0;
  private lightning = 0;
  private nextLightning = 10;

  // Input state
  private keys = new Set<string>();
  private dragLook = false;
  private isDragging = false;
  private opticZoom = false;
  private autoWalkTarget: THREE.Vector3 | null = null;
  private focusedInteractable: InteractableTarget | null = null;

  // Radio mini-game state
  private radioFreq = 156.15;
  private readonly radioTargetFreq = 156.8;
  private radioHold = 0;

  // Dialogue queue
  private dialogueQueue: DialogueLine[] = [];
  private dialogueTimer = 0;
  private transcript: { speaker: string; text: string }[] = [];

  // Optical beacon hold
  private beaconLockTimer = 0;

  constructor() {
    this.init().catch((err) => {
      const el = $('error');
      el.classList.remove('hidden');
      el.textContent = `Fatal error initializing The Sailor:\n${err instanceof Error ? err.stack : String(err)}`;
    });
  }

  private async init(): Promise<void> {
    this.setLoader(18, 'Initializing WebGL2 maritime renderer…');
    const canvas = $<HTMLCanvasElement>('film');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.settings.exposure / 100;
    this.applyQualityPreset();

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0x0b161b, 0.0145);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 450);

    // Subtle global lights
    const hemi = new THREE.HemisphereLight(0x526b78, 0x0c1417, 0.65);
    const dir = new THREE.DirectionalLight(0x9fb8c9, 0.72);
    dir.position.set(-18, 28, -24);
    this.scene.add(hemi, dir);

    this.setLoader(42, 'Generating procedural PBR textures…');
    const mats = createMaterialPalette();

    this.setLoader(62, 'Building Kestrel Reef Station 09…');
    this.skyMat = createSkyMaterial();
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 18), this.skyMat);
    this.scene.add(skyDome);

    this.oceanMat = createOceanMaterial();
    const oceanGeo = new THREE.PlaneGeometry(340, 340, 110, 110);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMesh = new THREE.Mesh(oceanGeo, this.oceanMat);
    oceanMesh.position.y = BASE_SEA_LEVEL;
    this.scene.add(oceanMesh);

    this.station = buildStation(this.scene, mats, this.pendulums, () => this.doorOpen);
    this.controller.setColliders(this.station.colliders);

    this.buildSightTicks();
    this.bindUI();
    this.bindInputs();
    this.applyVisualSettings();
    this.refreshTitleMenu();

    this.setLoader(100, 'Ready for watch.');
    window.setTimeout(() => {
      $('loader').classList.remove('active');
      $('titleScreen').classList.add('active');
    }, 320);

    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  private setLoader(pct: number, text: string): void {
    $('loaderFill').style.width = `${pct}%`;
    $('loaderStatus').textContent = text;
  }

  private buildSightTicks(): void {
    const g = $('sightTicks');
    if (!g) return;
    let markup = '';
    for (let deg = 0; deg < 360; deg += 15) {
      const rad = ((deg - 90) * Math.PI) / 180;
      const r1 = deg % 45 === 0 ? 172 : 181;
      const r2 = 190;
      const x1 = 300 + Math.cos(rad) * r1;
      const y1 = 300 + Math.sin(rad) * r1;
      const x2 = 300 + Math.cos(rad) * r2;
      const y2 = 300 + Math.sin(rad) * r2;
      markup += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="rgba(238,233,217,0.42)" stroke-width="${deg % 45 === 0 ? 1.8 : 1}" />`;
    }
    g.innerHTML = markup;
  }

  private applyQualityPreset(): void {
    const pr = window.devicePixelRatio || 1;
    if (this.settings.quality === 'performance') {
      this.renderer.setPixelRatio(Math.min(1, pr));
    } else if (this.settings.quality === 'high') {
      this.renderer.setPixelRatio(Math.min(1.75, pr));
    } else {
      this.renderer.setPixelRatio(Math.min(2.25, pr));
    }
  }

  private applyVisualSettings(): void {
    document.documentElement.style.setProperty('--grain-opacity', String(this.settings.grain / 100));
    const sizes: Record<string, string> = {
      standard: '19px',
      large: '23px',
      xlarge: '27px',
      off: '0px',
    };
    document.documentElement.style.setProperty('--caption-size', sizes[this.settings.captions]);
    this.renderer.toneMappingExposure = this.settings.exposure / 100;
    this.applyQualityPreset();
    this.audio.applySettings(this.settings);
    $('fpsBadge').classList.toggle('hidden', !this.settings.showFps || this.mode !== 'playing');
  }

  private refreshTitleMenu(): void {
    const hasSave = loadSave() !== null && (this.save.chapter > 0 || this.save.mugsPoured);
    if (hasSave) {
      const ch = CHAPTERS[this.save.chapter] ?? CHAPTERS[0];
      $('btnPlayLabel').textContent = `CONTINUE · ${ch.title.toUpperCase()}`;
      $('btnNewWatch').classList.remove('hidden');
      $('btnReplay').classList.remove('hidden');
    } else {
      $('btnPlayLabel').textContent = 'BEGIN WATCH';
      $('btnNewWatch').classList.add('hidden');
      $('btnReplay').classList.add('hidden');
    }
  }

  private startGame(chapterIndex: number, fresh = false): void {
    this.audio.unlock();
    this.audio.applySettings(this.settings);
    if (fresh) {
      clearSave();
      this.save = { ...DEFAULT_SAVE, chapter: chapterIndex, highestChapter: chapterIndex };
      this.transcript = [];
      this.doorOpen = false;
      this.doorAngle = 0;
      this.station.teaSteamActive.value = false;
      this.station.mugLights.forEach((m) => (m.visible = false));
      this.station.beacons.forEach((b) => (b.locked = false));
    } else {
      this.save.chapter = chapterIndex;
    }

    // Apply chapter state
    if (chapterIndex >= 1) {
      this.save.mugsPoured = true;
      this.station.teaSteamActive.value = true;
      this.station.mugLights.forEach((m) => (m.visible = true));
    }
    if (chapterIndex >= 2) {
      this.save.radioTuned = true;
      this.doorOpen = true;
      this.doorAngle = 1.48;
    }
    if (chapterIndex >= 3) {
      this.save.beaconsLocked = 3;
      this.station.beacons.forEach((b) => (b.locked = true));
    }

    persistSave(this.save);
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.closeAllModals();
    $('titleScreen').classList.remove('active');
    $('hud').classList.remove('hidden');
    document.body.classList.add('playing');
    this.mode = 'playing';

    // Place player cleanly at chapter start
    if (chapterIndex === 0) {
      this.controller.teleport(-0.3, 1.45, Math.PI * 0.92, -0.08);
      this.enqueueDialogue(INTRO_DIALOGUE);
    } else if (chapterIndex === 1) {
      this.controller.teleport(0.4, 0.2, -Math.PI * 0.45, -0.05);
      this.enqueueDialogue(ACT2_DIALOGUE);
    } else if (chapterIndex === 2) {
      this.controller.teleport(0, -1.2, 0.0, -0.02);
    } else {
      this.controller.teleport(-1.2, -0.4, Math.PI * 0.48, -0.04);
    }

    this.updateHudMeta();
    this.showMouseToast();
    this.applyVisualSettings();
    this.tryPointerLock();
  }

  private tryPointerLock(): void {
    if (this.dragLook) return;
    try {
      const c = $('film');
      if (document.pointerLockElement !== c && c.requestPointerLock) {
        c.requestPointerLock();
      }
    } catch {
      // Fallback gracefully to drag look
    }
  }

  private showMouseToast(): void {
    const t = $('mouseToast');
    t.classList.remove('hidden');
    window.setTimeout(() => t.classList.add('hidden'), 4200);
  }

  private updateHudMeta(): void {
    const ch = CHAPTERS[this.save.chapter] ?? CHAPTERS[0];
    $('hudTime').textContent = ch.timeLabel;
    $('pauseChapter').textContent = ch.code;

    if (this.save.chapter === 2) {
      const left = this.station.beacons.filter((b) => !b.locked).length;
      $('hudZone').textContent = this.controller.isOutdoor ? 'EXTERIOR CATWALK' : 'AIRLOCK / GALLEY';
      $('hudTask').textContent =
        left > 0
          ? `Sight remaining beacons (${3 - left}/3) with Z / Right-Click`
          : 'Return to breaker bay on west wall';
    } else {
      $('hudZone').textContent = ch.zone;
      $('hudTask').textContent = ch.task;
    }
    $('logTask').textContent = $('hudTask').textContent ?? '';
  }

  private addLog(id: string): void {
    if (!this.save.discoveredLogs.includes(id)) {
      this.save.discoveredLogs.push(id);
      persistSave(this.save);
    }
  }

  private enqueueDialogue(lines: DialogueLine[]): void {
    this.dialogueQueue.push(...lines);
    if (this.dialogueTimer <= 0) {
      this.advanceDialogue();
    }
  }

  private advanceDialogue(): void {
    const next = this.dialogueQueue.shift();
    if (!next) {
      $('caption').classList.add('hidden');
      this.dialogueTimer = 0;
      return;
    }
    this.transcript.push({ speaker: next.speaker, text: next.text });
    if (this.transcript.length > 24) this.transcript.shift();

    if (this.settings.captions !== 'off') {
      $('speaker').textContent = next.speaker;
      $('speech').textContent = next.text;
      $('caption').classList.remove('hidden');
    }
    this.audio.playDialogueCue(Boolean(next.isCallum));
    this.dialogueTimer = next.duration;
  }

  private getCurrentWaypoint(): THREE.Vector3 {
    if (this.save.chapter === 0) return this.station.interactables.find((i) => i.id === 'tea')!.waypoint;
    if (this.save.chapter === 1) return this.station.interactables.find((i) => i.id === 'radio')!.waypoint;
    if (this.save.chapter === 2) {
      return this.doorOpen ? new THREE.Vector3(0, 1.62, -5.2) : this.station.interactables.find((i) => i.id === 'hatch')!.waypoint;
    }
    return this.station.interactables.find((i) => i.id === 'breaker')!.waypoint;
  }

  private interact(): void {
    if (this.mode === 'radio') {
      const lock = this.computeRadioLock();
      if (lock >= 0.86) {
        this.completeRadio();
      }
      return;
    }
    if (this.mode !== 'playing' || !this.focusedInteractable) return;

    const id = this.focusedInteractable.id;
    if (id === 'tea') {
      if (!this.save.mugsPoured) {
        this.audio.playTeaPour();
        this.save.mugsPoured = true;
        this.station.teaSteamActive.value = true;
        this.station.mugLights.forEach((m) => (m.visible = true));
        this.addLog('tea_poured');
        this.save.chapter = Math.max(this.save.chapter, 1);
        this.save.highestChapter = Math.max(this.save.highestChapter, 1);
        persistSave(this.save);
        this.updateHudMeta();
        this.enqueueDialogue(ACT2_DIALOGUE);
      } else {
        this.enqueueDialogue([{ speaker: 'ELLIS', text: 'Two mugs poured. Still steaming.', duration: 2.6 }]);
      }
    } else if (id === 'note') {
      this.addLog('note_galley');
      this.enqueueDialogue([
        { speaker: 'NOTE · C.', text: '“Check 156.800 before midnight. Do NOT ignore the return echo.”', duration: 4.5, isCallum: true },
      ]);
    } else if (id === 'chart') {
      this.addLog('chart_note');
      this.enqueueDialogue([
        { speaker: 'CHART 09', text: 'Margin pencil reads: “If auto transfer trips early, nobody hears Channel 16 from the tower.”', duration: 4.5 },
      ]);
    } else if (id === 'radio') {
      this.openRadio();
    } else if (id === 'hatch') {
      this.doorOpen = !this.doorOpen;
      this.audio.playHatchCreak(this.doorOpen);
      this.enqueueDialogue([
        {
          speaker: this.doorOpen ? 'HATCH' : 'HATCH',
          text: this.doorOpen ? 'Dog-wheel breaks free. North Atlantic gale floods the airlock.' : 'Bulkhead hatch bolted shut.',
          duration: 3.1,
        },
      ]);
    } else if (id === 'breaker') {
      if (this.save.chapter >= 3) {
        this.openChoice();
      } else {
        this.enqueueDialogue([
          { speaker: 'ELLIS', text: 'Dawn transfer interlock is still locked. Finish checking the radio and beacons first.', duration: 3.6 },
        ]);
      }
    }
  }

  private openRadio(): void {
    this.mode = 'radio';
    this.autoWalkTarget = null;
    if (document.pointerLockElement) document.exitPointerLock();
    $('freq').classList.remove('hidden');
    this.radioHold = 0;
  }

  private closeRadio(): void {
    if (this.mode !== 'radio') return;
    this.mode = 'playing';
    $('freq').classList.add('hidden');
    this.audio.updateRadio(false, 0, 0);
    this.tryPointerLock();
  }

  private computeRadioLock(): number {
    const diff = Math.abs(this.radioFreq - this.radioTargetFreq);
    return THREE.MathUtils.clamp(1 - diff / 0.36, 0, 1);
  }

  private completeRadio(): void {
    this.audio.playBeaconLock();
    this.closeRadio();
    if (!this.save.radioTuned) {
      this.save.radioTuned = true;
      this.addLog('radio_echo');
      this.save.chapter = Math.max(this.save.chapter, 2);
      this.save.highestChapter = Math.max(this.save.highestChapter, 2);
      persistSave(this.save);
      this.updateHudMeta();
      this.enqueueDialogue(ACT2_COMPLETE_DIALOGUE);
    }
  }

  private openChoice(): void {
    this.mode = 'choice';
    this.autoWalkTarget = null;
    if (document.pointerLockElement) document.exitPointerLock();
    const panel = $('choicePanel');
    const opts = $('choiceOptions');
    opts.innerHTML = '';

    const items = [
      {
        id: 'manual',
        title: 'HOLD THE MANUAL WATCH',
        desc: 'Lock the interlock out of automatic mode and keep a human hand on Kestrel Reef’s lantern until dawn.',
      },
      {
        id: 'auto',
        title: 'SWITCH TO AUTOMATIC',
        desc: 'Follow station orders. Pull the master breaker and let the unmanned relay take over the reef.',
      },
      {
        id: 'signal',
        title: 'ANSWER ON 156.800 MHz',
        desc: 'Key the shortwave transmitter and call the phantom freighter directly across bearing zero-two.',
      },
    ];

    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.innerHTML = `<strong>${item.title}</strong><span>${item.desc}</span>`;
      btn.addEventListener('click', () => {
        this.audio.playBreakerClunk();
        this.showEnding(item.id);
      });
      opts.appendChild(btn);
    }
    panel.classList.remove('hidden');
  }

  private showEnding(endingId: string): void {
    const end = ENDINGS[endingId] ?? ENDINGS.manual;
    this.save.ending = endingId;
    persistSave(this.save);
    $('choicePanel').classList.add('hidden');
    $('hud').classList.add('hidden');
    document.body.classList.remove('playing');
    this.mode = 'ending';

    $('endKicker').textContent = end.kicker;
    $('endTitle').textContent = end.title;
    $('endEpilogue').textContent = end.epilogue;

    const lockedCount = this.station.beacons.filter((b) => b.locked).length;
    $('endStats').innerHTML = `
      <div class="end-stat"><label>LOGS FOUND</label><span>${this.save.discoveredLogs.length} / ${Object.keys(LOG_ENTRIES).length}</span></div>
      <div class="end-stat"><label>BEACONS SIGHTED</label><span>${lockedCount} / 3</span></div>
      <div class="end-stat"><label>SEA STATE</label><span>GALE · 3.8M</span></div>
    `;
    $('finish').classList.remove('hidden');
  }

  private openModal(id: string): void {
    this.activeModal = id;
    $(id).classList.remove('hidden');
    if (id === 'logbook') this.populateLogbook();
    if (id === 'replay') this.populateReplay();
    if (document.pointerLockElement) document.exitPointerLock();
  }

  private closeModal(id: string): void {
    $(id).classList.add('hidden');
    if (this.activeModal === id) this.activeModal = null;
    if (this.mode === 'playing') this.tryPointerLock();
  }

  private closeAllModals(): void {
    ['logbook', 'pause', 'controls', 'settings', 'credits', 'replay', 'confirm', 'finish', 'choicePanel', 'freq'].forEach(
      (id) => $(id).classList.add('hidden'),
    );
    this.activeModal = null;
  }

  private populateLogbook(): void {
    const list = $('logEntries');
    list.innerHTML = '';
    if (this.save.discoveredLogs.length === 0) {
      list.innerHTML = '<li><strong>No entries yet</strong>Explore the galley, read Callum’s note, and listen to the shortwave.</li>';
    } else {
      for (const id of this.save.discoveredLogs) {
        const entry = LOG_ENTRIES[id];
        if (!entry) continue;
        const li = document.createElement('li');
        li.innerHTML = `<strong>${entry.title}</strong>${entry.body}`;
        list.appendChild(li);
      }
    }

    const tr = $('logTranscript');
    tr.innerHTML = '';
    for (const line of this.transcript.slice(-10)) {
      const div = document.createElement('div');
      div.innerHTML = `<strong>${line.speaker}</strong>${line.text}`;
      tr.appendChild(div);
    }
  }

  private populateReplay(): void {
    const list = $('replayList');
    list.innerHTML = '';
    const maxCh = Math.max(this.save.highestChapter, this.save.chapter);
    for (let i = 0; i <= maxCh; i++) {
      const ch = CHAPTERS[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'replay-item';
      btn.textContent = ch.code;
      btn.addEventListener('click', () => this.startGame(i, false));
      list.appendChild(btn);
    }
  }

  private togglePause(): void {
    if (this.mode === 'radio') {
      this.closeRadio();
      return;
    }
    if (this.activeModal && this.activeModal !== 'pause') {
      this.closeModal(this.activeModal);
      return;
    }
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.opticZoom = false;
      $('aiming').classList.add('hidden');
      this.openModal('pause');
    } else if (this.mode === 'paused') {
      this.closeModal('pause');
      this.mode = 'playing';
      this.tryPointerLock();
    }
  }

  private bindUI(): void {
    $('btnPlay').addEventListener('click', () => this.startGame(this.save.chapter, false));
    $('btnNewWatch').addEventListener('click', () => this.openModal('confirm'));
    $('btnReplay').addEventListener('click', () => this.openModal('replay'));
    $('btnControls').addEventListener('click', () => this.openModal('controls'));
    $('btnSettings').addEventListener('click', () => this.openModal('settings'));
    $('btnCredits').addEventListener('click', () => this.openModal('credits'));

    $('btnResume').addEventListener('click', () => this.togglePause());
    $('btnPauseNew').addEventListener('click', () => this.openModal('confirm'));
    $('btnPauseControls').addEventListener('click', () => this.openModal('controls'));
    $('btnPauseSettings').addEventListener('click', () => this.openModal('settings'));
    $('btnPauseTitle').addEventListener('click', () => {
      this.closeAllModals();
      $('hud').classList.add('hidden');
      document.body.classList.remove('playing');
      this.mode = 'title';
      this.refreshTitleMenu();
      $('titleScreen').classList.add('active');
    });

    $('btnConfirmNew').addEventListener('click', () => this.startGame(0, true));
    $('btnEndAgain').addEventListener('click', () => this.startGame(0, true));
    $('btnEndHome').addEventListener('click', () => {
      this.closeAllModals();
      this.mode = 'title';
      this.refreshTitleMenu();
      $('titleScreen').classList.add('active');
    });

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-close');
        if (target) this.closeModal(target);
      });
    });

    // Settings bindings
    const bindRange = (id: string, valId: string, key: keyof GameSettings) => {
      const input = $<HTMLInputElement>(id);
      input.value = String(this.settings[key]);
      $(valId).textContent = `${this.settings[key]}%`;
      input.addEventListener('input', () => {
        (this.settings as unknown as Record<string, number>)[key] = Number(input.value);
        $(valId).textContent = `${input.value}%`;
        saveSettings(this.settings);
        this.applyVisualSettings();
      });
    };
    bindRange('optMaster', 'valMaster', 'masterVolume');
    bindRange('optAmbience', 'valAmbience', 'ambienceVolume');
    bindRange('optDialogue', 'valDialogue', 'dialogueVolume');
    bindRange('optLookSpeed', 'valLookSpeed', 'lookSpeed');
    bindRange('optSway', 'valSway', 'sway');
    bindRange('optGrain', 'valGrain', 'grain');
    bindRange('optExposure', 'valExposure', 'exposure');

    const bindSelect = <T extends string>(id: string, key: keyof GameSettings) => {
      const sel = $<HTMLSelectElement>(id);
      sel.value = String(this.settings[key]);
      sel.addEventListener('change', () => {
        (this.settings as unknown as Record<string, T>)[key] = sel.value as T;
        saveSettings(this.settings);
        this.applyVisualSettings();
      });
    };
    bindSelect('optCaptions', 'captions');
    bindSelect('optGuidance', 'guidance');
    bindSelect('optQuality', 'quality');

    const bindCheck = (id: string, key: keyof GameSettings) => {
      const chk = $<HTMLInputElement>(id);
      chk.checked = Boolean(this.settings[key]);
      chk.addEventListener('change', () => {
        (this.settings as unknown as Record<string, boolean>)[key] = chk.checked;
        saveSettings(this.settings);
        this.applyVisualSettings();
      });
    };
    bindCheck('optInvertY', 'invertY');
    bindCheck('optLightning', 'lightning');
    bindCheck('optShowFps', 'showFps');
  }

  private bindInputs(): void {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);

      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (this.mode === 'playing' || this.mode === 'paused' || this.mode === 'radio' || this.activeModal) {
          this.togglePause();
        }
      } else if (e.code === 'Tab' && this.mode === 'playing') {
        if (this.activeModal === 'logbook') this.closeModal('logbook');
        else this.openModal('logbook');
      } else if (e.code === 'KeyE' || e.code === 'Space') {
        this.interact();
      } else if (e.code === 'KeyZ' && this.mode === 'playing') {
        this.opticZoom = !this.opticZoom;
      } else if (e.code === 'KeyL' && this.mode === 'playing') {
        this.dragLook = !this.dragLook;
        if (this.dragLook && document.pointerLockElement) document.exitPointerLock();
        $('mouseToast').innerHTML = this.dragLook
          ? 'Drag look enabled — hold mouse button to look.'
          : 'Mouse look enabled — click viewport to lock cursor.';
        this.showMouseToast();
      } else if (e.code === 'KeyF' && this.mode === 'playing' && !this.opticZoom) {
        this.autoWalkTarget = this.autoWalkTarget ? null : this.getCurrentWaypoint();
      } else if (e.code === 'KeyT') {
        this.settings.showFps = !this.settings.showFps;
        $<HTMLInputElement>('optShowFps').checked = this.settings.showFps;
        saveSettings(this.settings);
        this.applyVisualSettings();
      } else if (e.code === 'KeyV') {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen?.().catch(() => {});
        } else {
          document.exitFullscreen?.().catch(() => {});
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    const canvas = $('film');
    canvas.addEventListener('mousedown', (e) => {
      if (this.mode !== 'playing' || this.activeModal) return;
      this.audio.unlock();
      if (e.button === 2) {
        this.opticZoom = true;
        return;
      }
      if (!this.dragLook && document.pointerLockElement !== canvas) {
        this.tryPointerLock();
      } else if (this.focusedInteractable) {
        this.interact();
      }
      this.isDragging = true;
    });

    window.addEventListener('mouseup', (e) => {
      this.isDragging = false;
      if (e.button === 2) this.opticZoom = false;
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mousemove', (e) => {
      if (this.mode !== 'playing' || this.activeModal) return;
      const locked = document.pointerLockElement === canvas;
      if (!locked && !this.isDragging) return;
      const sens = 0.0022 * (this.settings.lookSpeed / 100) * (this.opticZoom ? 0.42 : 1);
      const inv = this.settings.invertY ? -1 : 1;
      this.controller.yaw -= e.movementX * sens;
      this.controller.pitch = THREE.MathUtils.clamp(
        this.controller.pitch - e.movementY * sens * inv,
        -1.22,
        1.12,
      );
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (this.mode === 'radio') {
          this.radioFreq = THREE.MathUtils.clamp(this.radioFreq + e.deltaY * 0.00055, 155.5, 157.4);
        }
      },
      { passive: true },
    );
  }

  private updateLightning(dt: number, storm: number): void {
    if (!this.settings.lightning) {
      this.lightning = 0;
      $('flash').style.opacity = '0';
      return;
    }
    if (this.simTime > this.nextLightning) {
      this.lightning = 0.85 + Math.random() * 0.35;
      const distance = 220 + Math.random() * 780;
      this.audio.playThunder(distance);
      this.nextLightning = this.simTime + (14 - storm * 6) + Math.random() * 14;
    }
    this.lightning = Math.max(0, this.lightning - dt * 2.9);
    $('flash').style.opacity = String(this.lightning * (this.controller.isOutdoor ? 0.34 : 0.12));
  }

  private updateRadioLoop(dt: number): void {
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.radioFreq -= dt * 0.42;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.radioFreq += dt * 0.42;
    this.radioFreq = THREE.MathUtils.clamp(this.radioFreq, 155.5, 157.4);

    const lock = this.computeRadioLock();
    const detune = (this.radioFreq - this.radioTargetFreq) / 0.8;
    this.audio.updateRadio(true, detune, lock);

    const pct = Math.round(lock * 100);
    const norm = (this.radioFreq - 155.5) / (157.4 - 155.5);
    const targetNorm = (this.radioTargetFreq - 155.5) / (157.4 - 155.5);
    $('freqMhz').textContent = `${this.radioFreq.toFixed(3)} MHz`;
    $('freqNeedle').style.left = `${norm * 100}%`;
    $('freqTargetZone').style.left = `${(targetNorm - 0.045) * 100}%`;
    $('freqTargetZone').style.width = `${0.09 * 100}%`;
    $('freqFill').style.width = `${pct}%`;
    $('freqPct').textContent = `${pct}%`;

    if (lock > 0.82) {
      this.radioHold += dt;
      $('freqMorse').textContent = 'HOLD THE LIGHT · · · — — — · · ·  [PRESS E TO LOCK]';
      if (this.radioHold > 1.35) {
        this.completeRadio();
      }
    } else {
      this.radioHold = 0;
      $('freqMorse').textContent = lock > 0.45 ? '— · ·  faint carrier detected…' : '· — ·  static floor…';
    }
  }

  private updateOpticLoop(dt: number): void {
    const showAim = this.mode === 'playing' && this.opticZoom && !this.activeModal;
    $('aiming').classList.toggle('hidden', !showAim);
    if (!showAim) return;

    const deg = (((-this.controller.yaw * 180) / Math.PI) % 360 + 360) % 360;
    $('lensWay').textContent = `${String(Math.round(deg)).padStart(3, '0')}° TRUE`;
    $('sightNeedle').setAttribute('transform', `translate(300,300) rotate(${deg})`);

    // Check if aiming closely at any unlocked beacon
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    let aimingAtBeacon = null;

    for (const b of this.station.beacons) {
      if (b.locked) continue;
      const toB = new THREE.Vector3(b.baseX, b.mesh.position.y + 5.4, b.baseZ).sub(this.camera.position).normalize();
      if (camDir.dot(toB) > 0.985) {
        aimingAtBeacon = b;
        break;
      }
    }

    if (aimingAtBeacon && this.controller.isOutdoor) {
      this.beaconLockTimer += dt;
      const pct = Math.min(100, Math.round((this.beaconLockTimer / 1.1) * 100));
      $('lensList').innerHTML = `Sighting <strong>${aimingAtBeacon.name}</strong> · ${pct}%`;
      if (this.beaconLockTimer >= 1.1) {
        aimingAtBeacon.locked = true;
        this.beaconLockTimer = 0;
        this.audio.playBeaconLock();
        const lockedCount = this.station.beacons.filter((b) => b.locked).length;
        this.save.beaconsLocked = lockedCount;
        persistSave(this.save);
        this.updateHudMeta();
        if (lockedCount >= 3) {
          this.addLog('beacons_sighted');
          this.save.chapter = Math.max(this.save.chapter, 3);
          this.save.highestChapter = Math.max(this.save.highestChapter, 3);
          persistSave(this.save);
          this.updateHudMeta();
          this.enqueueDialogue(ACT3_COMPLETE_DIALOGUE);
        }
      }
    } else {
      this.beaconLockTimer = Math.max(0, this.beaconLockTimer - dt * 2);
      const steady = this.keys.has('KeyF');
      $('lensList').innerHTML = steady
        ? 'Optic steadied — sweep the dark horizon for fog beacons'
        : 'Hold <strong>F</strong> to steady against deck sway';
    }
  }

  private loop(now: number): void {
    requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    this.simTime += dt;

    // FPS tracking
    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    const ch = CHAPTERS[this.save.chapter] ?? CHAPTERS[0];
    const storm = this.mode === 'title' ? 0.62 : ch.stormIntensity;

    const pStart = performance.now();
    this.platform.update(dt, this.simTime, this.ocean, storm);
    this.pendulums.update(dt, this.simTime, this.platform.state);
    this.station.updateBeacons(this.simTime, this.ocean, storm);
    this.station.updateParticles(
      dt,
      this.simTime,
      this.platform.state.windX,
      this.platform.state.windZ,
      this.platform.state.windSpeed,
      storm,
    );

    // Apply subtle 6-DOF deck heave/pitch/roll to offshore station
    const swayMult = this.settings.sway / 100;
    this.station.stationRoot.position.y = this.platform.state.heave * swayMult;
    this.station.stationRoot.rotation.x = this.platform.state.pitch * swayMult;
    this.station.stationRoot.rotation.z = this.platform.state.roll * swayMult;

    // Smooth hatch door swing
    const targetDoor = this.doorOpen ? 1.48 : 0;
    this.doorAngle += (targetDoor - this.doorAngle) * Math.min(1, dt * 4.5);
    this.station.hatchPivot.rotation.y = this.doorAngle;

    this.updateLightning(dt, storm);

    // Shaders
    this.oceanMat.uniforms.uTime.value = this.simTime;
    this.oceanMat.uniforms.uIntensity.value = storm;
    this.oceanMat.uniforms.uLightning.value = this.lightning;
    this.skyMat.uniforms.uTime.value = this.simTime;
    this.skyMat.uniforms.uStorm.value = storm;
    this.skyMat.uniforms.uLightning.value = this.lightning;

    // Lantern flicker
    if (this.settings.lightning) {
      const flick = 0.92 + Math.sin(this.simTime * 19.3) * 0.04 + Math.sin(this.simTime * 7.1) * 0.04;
      this.station.interiorLanternLight.intensity = 8.2 * flick;
      this.station.exteriorLanternLight.intensity = 10.5 * (0.94 + Math.sin(this.simTime * 14.2) * 0.06);
    }

    // Breaker bay LED state
    this.station.breakerLights.forEach((l, idx) => {
      const mat = l.material as THREE.MeshBasicMaterial;
      mat.color.setHex(this.save.chapter >= 3 ? 0x45d1a0 : idx === 0 ? 0xf4a442 : 0xe2553a);
    });

    // Title screen dramatic stormy catwalk orbit vs active gameplay camera
    if (this.mode === 'title' || this.mode === 'ending') {
      const t = this.simTime * 0.14;
      this.camera.position.set(
        Math.sin(t) * 2.8 - 1.2,
        1.78 + Math.sin(this.simTime * 0.7) * 0.08,
        -4.1 + Math.cos(t * 0.7) * 0.5,
      );
      this.camera.lookAt(Math.sin(t * 0.5) * 4.5, 0.9, -28);
      this.camera.fov = 56;
      this.camera.updateProjectionMatrix();
    } else if (this.mode === 'radio') {
      this.updateRadioLoop(dt);
    } else if (this.mode === 'playing' && !this.activeModal) {
      // Arrow look fallback
      const lookRate = 1.65 * (this.settings.lookSpeed / 100);
      if (this.keys.has('ArrowLeft')) this.controller.yaw += lookRate * dt;
      if (this.keys.has('ArrowRight')) this.controller.yaw -= lookRate * dt;
      if (this.keys.has('ArrowUp')) this.controller.pitch = Math.min(1.1, this.controller.pitch + lookRate * 0.7 * dt);
      if (this.keys.has('ArrowDown')) this.controller.pitch = Math.max(-1.2, this.controller.pitch - lookRate * 0.7 * dt);

      const forward = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
      const right = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
      if (forward !== 0 || right !== 0) this.autoWalkTarget = null;

      this.controller.update(
        dt,
        this.simTime,
        {
          forward,
          right,
          sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
          opticZoom: this.opticZoom,
          steadySight: this.keys.has('KeyF'),
          autoWalkTarget: this.autoWalkTarget,
        },
        this.platform.state,
        swayMult,
        (ev) => this.audio.playFootstep(ev.outdoor, ev.sprint),
        () => {
          this.autoWalkTarget = null;
        },
      );

      const swayReduction = this.opticZoom && this.keys.has('KeyF') ? 0.15 : 1;
      this.camera.position.set(
        this.controller.position.x + this.controller.bobOffsetX,
        this.controller.position.y + this.controller.bobOffsetY + this.platform.state.heave * swayMult * swayReduction,
        this.controller.position.z,
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.controller.yaw;
      this.camera.rotation.x = this.controller.pitch + this.platform.state.pitch * swayMult * swayReduction * 0.65;
      this.camera.rotation.z = this.platform.state.roll * swayMult * swayReduction * 0.85;
      if (Math.abs(this.camera.fov - this.controller.currentFov) > 0.05) {
        this.camera.fov = this.controller.currentFov;
        this.camera.updateProjectionMatrix();
      }

      // Detect nearest focused interactable
      this.focusedInteractable = null;
      let bestScore = -1;
      const forwardVec = new THREE.Vector3();
      this.camera.getWorldDirection(forwardVec);
      for (const item of this.station.interactables) {
        const dist = item.position.distanceTo(this.camera.position);
        if (dist > item.maxDist) continue;
        const dir = item.position.clone().sub(this.camera.position).normalize();
        const dot = forwardVec.dot(dir);
        if (dot > 0.72 && dot > bestScore) {
          bestScore = dot;
          this.focusedInteractable = item;
        }
      }

      const dotEl = $('dot');
      const promptEl = $('prompt');
      if (this.focusedInteractable && !this.opticZoom) {
        dotEl.classList.add('active');
        promptEl.classList.remove('hidden');
        $('promptText').textContent =
          this.focusedInteractable.id === 'hatch'
            ? this.doorOpen
              ? 'Close bulkhead hatch'
              : 'Open bulkhead hatch'
            : this.focusedInteractable.label;
      } else {
        dotEl.classList.remove('active');
        promptEl.classList.add('hidden');
      }

      this.updateOpticLoop(dt);
      this.updateHudMeta();
    }

    // Dialogue timer
    if (this.dialogueTimer > 0 && this.mode !== 'paused') {
      this.dialogueTimer -= dt;
      if (this.dialogueTimer <= 0) this.advanceDialogue();
    }

    // Acoustic occlusion update
    this.acousticCutoff = this.audio.update(
      dt,
      this.simTime,
      this.controller.isOutdoor || this.mode === 'title',
      this.doorOpen,
      storm,
    );

    this.physicsMs = performance.now() - pStart;

    if (this.settings.showFps && this.mode === 'playing') {
      const wave = this.ocean.sample(0, -10, this.simTime, storm);
      $('fpsBadge').textContent =
        `FPS: ${this.currentFps} | Sim: ${this.physicsMs.toFixed(2)}ms\n` +
        `Swell: ${(wave.height - BASE_SEA_LEVEL).toFixed(2)}m | Heel: ${(this.platform.state.roll * 57.3).toFixed(1)}°\n` +
        `Audio LP: ${this.acousticCutoff}Hz | ${this.controller.isOutdoor ? 'EXTERIOR' : 'INTERIOR'}`;
    }

    this.renderer.render(this.scene, this.camera);
  }
}

new TheSailorApp();
