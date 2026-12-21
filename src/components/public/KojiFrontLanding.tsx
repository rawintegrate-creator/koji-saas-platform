import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  MapPin,
  Moon,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import { KojiLogoMark } from '../shared/KojiBrand';
import {
  buildKojiScene,
  KOJI_HOTSPOTS,
  type KojiHotspotId,
  type KojiMood,
} from './koji3d/buildKojiScene';
import { KojiAmbienceEngine } from './koji3d/kojiAmbience';

interface KojiFrontLandingProps {
  lang: 'ID' | 'EN';
  onToggleLang: () => void;
  onExplore: () => void;
  customLogoUrl?: string;
}

type CameraPresetId = 'hero' | 'bar' | 'bench' | 'aerial';

const CAMERA_PRESETS: Record<
  CameraPresetId,
  {
    pos: [number, number, number];
    target: [number, number, number];
    labelID: string;
    labelEN: string;
  }
> = {
  hero: {
    pos: [3.2, 3.1, 11.4],
    target: [0, 2.25, -0.35],
    labelID: 'Hero',
    labelEN: 'Hero',
  },
  bar: {
    pos: [-0.25, 2.05, 5.1],
    target: [-0.35, 1.55, -0.9],
    labelID: 'Bar',
    labelEN: 'Bar',
  },
  bench: {
    pos: [3.1, 1.95, 4.9],
    target: [1.05, 0.9, 1.2],
    labelID: 'Teras',
    labelEN: 'Porch',
  },
  aerial: {
    pos: [-9.2, 8.8, 12.2],
    target: [0, 2.0, -0.2],
    labelID: 'Atas',
    labelEN: 'Aerial',
  },
};

const MAPS_URL =
  'https://maps.google.com/?q=Perumahan+Griya+Shanta+Blok+K+No+360+Malang';

// Reusable transition vectors (zero GC in render loop)
const _goalPos = new THREE.Vector3(3.2, 3.1, 11.4);
const _goalTarget = new THREE.Vector3(0, 2.25, -0.35);
const _pointer = new THREE.Vector2();

export function KojiFrontLanding({
  lang,
  onToggleLang,
  onExplore,
  customLogoUrl,
}: KojiFrontLandingProps) {
  const [mood, setMood] = useState<KojiMood>('morning');
  const [preset, setPreset] = useState<CameraPresetId>('hero');
  const [breeze, setBreeze] = useState(0.35);
  const [audioOn, setAudioOn] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [activeHotspot, setActiveHotspot] = useState<KojiHotspotId | null>(null);
  const [webglError, setWebglError] = useState(false);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const moodRef = useRef<KojiMood>(mood);
  const breezeRef = useRef<number>(breeze);
  const transitionActiveRef = useRef<boolean>(false);
  const ambienceRef = useRef<KojiAmbienceEngine | null>(null);

  useEffect(() => {
    moodRef.current = mood;
    ambienceRef.current?.setMood(mood);
  }, [mood]);

  useEffect(() => {
    breezeRef.current = breeze;
    ambienceRef.current?.setBreeze(breeze);
  }, [breeze]);

  const flyTo = useCallback((pos: [number, number, number], target: [number, number, number]) => {
    _goalPos.set(...pos);
    _goalTarget.set(...target);
    transitionActiveRef.current = true;
  }, []);

  const handleSelectPreset = useCallback(
    (id: CameraPresetId) => {
      setPreset(id);
      setActiveHotspot(null);
      flyTo(CAMERA_PRESETS[id].pos, CAMERA_PRESETS[id].target);
    },
    [flyTo]
  );

  const handleToggleAudio = useCallback(() => {
    if (!ambienceRef.current) {
      ambienceRef.current = new KojiAmbienceEngine();
    }
    setAudioOn((prev) => {
      const next = !prev;
      if (next) {
        ambienceRef.current?.start(moodRef.current);
        ambienceRef.current?.setBreeze(breezeRef.current);
      } else {
        ambienceRef.current?.stop();
      }
      return next;
    });
  }, []);

  // Keyboard shortcut: H to toggle bottom control dock (Zen mode)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockOpen((o) => !o);
      } else if (e.key === 'Escape') {
        setActiveHotspot(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Mount Three.js 5D Scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const kojiWorld = buildKojiScene(maxAniso, isSoftwareGl);
    kojiWorld.scene.environment = envTex;

    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    const camera = new THREE.PerspectiveCamera(42, aspect, 0.2, 160);
    // Start slightly wider on portrait mobile so full Griya Shanta house fits comfortably
    const isNarrow = aspect < 0.85;
    if (isNarrow) {
      camera.position.set(3.4, 3.6, 15.2);
      _goalPos.set(3.4, 3.6, 15.2);
    } else {
      camera.position.set(...CAMERA_PRESETS.hero.pos);
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.hero.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.055;
    controls.minDistance = 3.8;
    controls.maxDistance = 24;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.enablePan = false;
    controls.update();

    const onControlStart = () => {
      transitionActiveRef.current = false;
    };
    controls.addEventListener('start', onControlStart);

    // Pre-warm shaders on GPU
    if (!isSoftwareGl) {
      renderer.compile(kojiWorld.scene, camera);
    }

    // Interactive 5D raycasting on hotspot proxies (layer 1)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    let pointerDownPos = { x: 0, y: 0 };

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    let lastHoverCheck = 0;
    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 70) return;
      lastHoverCheck = now;
      updatePointer(ev);
      raycaster.setFromCamera(_pointer, camera);
      const hits = raycaster.intersectObjects(kojiWorld.hotspots, false);
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };

    const onPointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (dist > 6) return; // ignore orbit drags
      updatePointer(ev);
      raycaster.setFromCamera(_pointer, camera);
      const hits = raycaster.intersectObjects(kojiWorld.hotspots, false);
      if (hits.length > 0) {
        const id = hits[0].object.userData.hotspotId as KojiHotspotId;
        if (id && KOJI_HOTSPOTS[id]) {
          setActiveHotspot(id);
          flyTo(KOJI_HOTSPOTS[id].cameraPos, KOJI_HOTSPOTS[id].cameraTarget);
        }
      }
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Continuous render loop with software-WebGL pacing & hidden-tab pause
    let frameId = 0;
    let disposed = false;
    let paused = document.hidden;
    let lastTime = performance.now();
    let elapsed = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed || paused) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed || paused) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      if (transitionActiveRef.current) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _goalPos.x, 4.2, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _goalPos.y, 4.2, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _goalPos.z, 4.2, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _goalTarget.x, 4.8, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _goalTarget.y, 4.8, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _goalTarget.z, 4.8, dt);
        if (
          camera.position.distanceTo(_goalPos) < 0.04 &&
          controls.target.distanceTo(_goalTarget) < 0.03
        ) {
          transitionActiveRef.current = false;
        }
      }

      controls.update();
      kojiWorld.update(elapsed, dt, moodRef.current, breezeRef.current);
      renderer.render(kojiWorld.scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    const handleVisibility = () => {
      paused = document.hidden;
      if (!paused && !disposed) {
        lastTime = performance.now();
        tick();
      } else {
        window.cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      envTex.dispose();
      kojiWorld.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      ambienceRef.current?.dispose();
      ambienceRef.current = null;
    };
  }, [flyTo]);

  const isDarkUi = mood !== 'morning';

  const copy = useMemo(
    () =>
      lang === 'ID'
        ? {
            kicker: 'Griya Shanta Blok K-360 · Malang',
            headline: 'Take your Pleasure in your Leisure.',
            cta: 'EXPLORE KOJI',
            login: 'Masuk Member',
            hint: 'Geser untuk putar 360° · klik area rumah',
            maps: 'Google Maps',
            morning: 'Pagi',
            dusk: 'Senja',
            night: 'Malam',
            breeze: 'Angin',
            soundOn: 'Suara Aktif',
            soundOff: 'Suara',
            hideDock: 'Sembunyikan',
            showDock: 'Kontrol 5D',
            fallback: 'Browser Anda tidak mendukung WebGL 3D. Klik Explore untuk masuk ke KOJI SPACE.',
          }
        : {
            kicker: 'Griya Shanta Block K-360 · Malang',
            headline: 'Take your Pleasure in your Leisure.',
            cta: 'EXPLORE KOJI',
            login: 'Member Sign In',
            hint: 'Drag to orbit 360° · click parts of the house',
            maps: 'Google Maps',
            morning: 'Morning',
            dusk: 'Dusk',
            night: 'Night',
            breeze: 'Breeze',
            soundOn: 'Audio On',
            soundOff: 'Audio',
            hideDock: 'Hide',
            showDock: '5D Controls',
            fallback: 'WebGL 3D is unavailable in this browser. Click Explore to enter KOJI SPACE.',
          },
    [lang]
  );

  const hotspotData = activeHotspot ? KOJI_HOTSPOTS[activeHotspot] : null;

  return (
    <div
      className={`relative w-full max-w-full h-[100svh] max-h-[100svh] overflow-hidden overflow-x-clip select-none transition-colors duration-500 ${
        mood === 'night' ? 'bg-[#0E171D]' : mood === 'dusk' ? 'bg-[#4A4E69]' : 'bg-[#EFECE1]'
      }`}
    >
      {/* Dedicated WebGL Mount Container (NO backdrop-blur overlays above!) */}
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full z-0 touch-none"
        aria-label="Dunia 3D interaktif rumah KOJI SPACE Griya Shanta Blok K-360 Malang"
      />

      {webglError && (
        <div className="absolute inset-0 z-10 flex items-center justify-center p-6 text-center bg-[#F5F2EA] text-[#132217]">
          <div className="max-w-sm space-y-4">
            <p className="font-display font-bold text-lg">KOJI SPACE</p>
            <p className="text-sm text-[#132217]/75">{copy.fallback}</p>
            <button
              type="button"
              onClick={onExplore}
              className="h-11 px-7 rounded-full bg-[#132217] text-white font-semibold text-xs cursor-pointer"
            >
              {copy.cta}
            </button>
          </div>
        </div>
      )}

      {/* Subtle Top Readability Scrim (pure CSS gradient, no backdrop-filter) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-44 z-[1] transition-colors duration-500 ${
          isDarkUi
            ? 'bg-gradient-to-b from-black/55 via-black/18 to-transparent'
            : 'bg-gradient-to-b from-[#F6F2E7]/80 via-[#F6F2E7]/28 to-transparent'
        }`}
      />

      {/* Minimal 1-Row Floating Top Bar (opaque/rgba surface — no backdrop-blur over WebGL) */}
      <header className="relative z-10 w-full px-3 sm:px-6 pt-[max(12px,env(safe-area-inset-top))] pointer-events-none">
        <div
          className={`pointer-events-auto mx-auto max-w-6xl h-11 px-4 sm:px-5 rounded-full border shadow-[0_6px_22px_rgba(14,22,16,0.12)] flex items-center justify-between gap-3 transition-colors ${
            isDarkUi
              ? 'bg-[#121C16]/84 border-white/15 text-[#F5F2EA]'
              : 'bg-[#FAF8F2]/88 border-[#132217]/12 text-[#132217]'
          }`}
        >
          {/* Left: Brand Wordmark */}
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`w-6.5 h-6.5 rounded-full flex items-center justify-center shrink-0 border ${
                isDarkUi ? 'bg-white/10 border-white/15' : 'bg-white border-[#132217]/10'
              }`}
            >
              <KojiLogoMark
                variant="tri-color"
                darkMode={isDarkUi}
                customLogoUrl={customLogoUrl}
                className="w-4 h-4"
              />
            </span>
            <span className="koji-cond text-[17px] sm:text-[18px] tracking-wider leading-none whitespace-nowrap">
              KOJI SPACE
            </span>
          </div>

          {/* Right: single balanced cluster — Maps + divider + language + CTA */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <a
              href={MAPS_URL}
              target="_blank"
              rel="noreferrer"
              className={`hidden sm:inline-flex items-center gap-1 text-[11px] font-medium hover:underline underline-offset-2 whitespace-nowrap ${
                isDarkUi ? 'text-[#F5F2EA]/78' : 'text-[#132217]/75'
              }`}
            >
              <MapPin className="w-3 h-3" />
              {copy.maps}
            </a>
            <span
              aria-hidden="true"
              className={`hidden sm:block h-4 w-px ${
                isDarkUi ? 'bg-white/22' : 'bg-[#132217]/18'
              }`}
            />
            <button
              type="button"
              onClick={onToggleLang}
              aria-label="Ganti bahasa"
              className={`h-6.5 px-2.5 rounded-full text-[10px] font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isDarkUi
                  ? 'bg-white/10 hover:bg-white/20 border-white/18 text-[#F5F2EA]'
                  : 'bg-[#132217]/6 hover:bg-[#132217]/12 border-[#132217]/12 text-[#132217]'
              }`}
            >
              {lang}
            </button>
            <button
              type="button"
              onClick={onExplore}
              className={`h-7 sm:h-7.5 px-3 sm:px-4 rounded-full text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isDarkUi
                  ? 'bg-white/15 hover:bg-white/24 text-white border border-white/18'
                  : 'bg-[#132217] hover:bg-[#1E3526] text-white'
              }`}
            >
              {copy.login}
            </button>
          </div>
        </div>
      </header>

      {/* Upper-Left Unobstructive Title & Primary CTA (leaves center 3D house 100% open!) */}
      <div className="pointer-events-none fixed left-4 sm:left-8 top-[72px] sm:top-[78px] z-10 max-w-[min(390px,calc(100vw-32px))]">
        <p
          className={`text-[10px] sm:text-[11px] font-mono tracking-[0.12em] uppercase mb-1 ${
            isDarkUi ? 'text-amber-200' : 'text-[#132217]/78'
          }`}
        >
          {copy.kicker}
        </p>
        <h1
          className={`font-display font-extrabold text-[clamp(1.45rem,3.3vw,2.35rem)] leading-[1.06] tracking-tight [text-wrap:balance] ${
            isDarkUi ? 'text-[#F8F5EE]' : 'text-[#132217]'
          }`}
        >
          {copy.headline}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-2.5 pointer-events-auto">
          <button
            type="button"
            onClick={onExplore}
            className={`group inline-flex items-center justify-center gap-2 h-10 sm:h-11 px-6 rounded-full font-display font-bold text-xs tracking-[0.07em] shadow-[0_10px_24px_rgba(14,22,16,0.24)] hover:-translate-y-0.5 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8751A] ${
              isDarkUi
                ? 'bg-[#E8751A] hover:bg-[#F18329] text-white'
                : 'bg-[#132217] hover:bg-[#1E3526] text-[#FAF8F2]'
            }`}
          >
            <span>{copy.cta}</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
          </button>
          <span
            className={`hidden md:inline text-[10.5px] font-medium ${
              isDarkUi ? 'text-white/72' : 'text-[#132217]/68'
            }`}
          >
            {copy.hint}
          </span>
        </div>
      </div>

      {/* Interactive 5D Hotspot Callout Card (only appears when clicking a 3D zone!) */}
      {hotspotData && (
        <div
          className={`fixed left-4 sm:left-8 bottom-[132px] sm:bottom-[92px] z-20 max-w-[280px] rounded-2xl border p-3.5 shadow-[0_14px_34px_rgba(0,0,0,0.22)] transition-colors ${
            isDarkUi
              ? 'bg-[#131E17]/92 border-white/15 text-[#F5F2EA]'
              : 'bg-[#FAF8F2]/94 border-[#132217]/14 text-[#132217]'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="font-display font-bold text-xs leading-snug">
              {lang === 'ID' ? hotspotData.titleID : hotspotData.titleEN}
            </p>
            <button
              type="button"
              onClick={() => setActiveHotspot(null)}
              aria-label="Tutup info"
              className="w-5 h-5 rounded-full flex items-center justify-center opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed opacity-80">
            {lang === 'ID' ? hotspotData.descID : hotspotData.descEN}
          </p>
        </div>
      )}

      {/* Single Collapsible Bottom 5D Control Dock (Zen mode toggle + Mood + Camera + Breeze + Audio) */}
      <div
        className="fixed left-3 sm:left-1/2 sm:-translate-x-1/2 z-20 flex flex-col items-start sm:items-center gap-1.5 max-w-[calc(100vw-164px)] sm:max-w-[min(780px,calc(100vw-380px))]"
        style={{ bottom: 'max(12px, env(safe-area-inset-bottom, 0px))' }}
      >
        {/* Collapse / Expand Pill */}
        <button
          type="button"
          onClick={() => setDockOpen((o) => !o)}
          className={`inline-flex items-center gap-1 h-6.5 px-2.5 rounded-full text-[10px] font-semibold border shadow-sm transition-colors cursor-pointer whitespace-nowrap ${
            isDarkUi
              ? 'bg-[#121C16]/86 border-white/15 text-[#F5F2EA]/85 hover:bg-[#1A281F]'
              : 'bg-[#FAF8F2]/90 border-[#132217]/12 text-[#132217]/80 hover:bg-white'
          }`}
        >
          {dockOpen ? (
            <>
              <ChevronDown className="w-3 h-3" />
              <span>{copy.hideDock}</span>
            </>
          ) : (
            <>
              <ChevronUp className="w-3 h-3" />
              <span>{copy.showDock}</span>
            </>
          )}
        </button>

        {dockOpen && (
          <div
            className={`w-fit max-w-full rounded-2xl sm:rounded-full border px-2 py-1.5 sm:px-3 sm:py-1.5 shadow-[0_10px_30px_rgba(12,18,14,0.18)] flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2.5 transition-colors ${
              isDarkUi
                ? 'bg-[#121C16]/88 border-white/15 text-[#F5F2EA]'
                : 'bg-[#FAF8F2]/92 border-[#132217]/14 text-[#132217]'
            }`}
          >
            {/* Mood Tabs: Pagi / Senja / Malam */}
            <div className="flex items-center gap-0.5 shrink-0">
              {(
                [
                  { id: 'morning', label: copy.morning, Icon: Sun },
                  { id: 'dusk', label: copy.dusk, Icon: Sunset },
                  { id: 'night', label: copy.night, Icon: Moon },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = mood === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMood(id)}
                    className={`inline-flex items-center gap-1 h-7 px-2 rounded-full text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? id === 'morning'
                          ? 'bg-[#132217] text-white'
                          : 'bg-[#E8751A] text-white'
                        : isDarkUi
                        ? 'text-white/70 hover:text-white hover:bg-white/10'
                        : 'text-[#132217]/68 hover:text-[#132217] hover:bg-[#132217]/6'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                );
              })}
            </div>

            <span
              aria-hidden="true"
              className={`hidden sm:block h-4 w-px ${isDarkUi ? 'bg-white/15' : 'bg-[#132217]/12'}`}
            />

            {/* Camera View Presets */}
            <div className="hidden md:flex items-center gap-0.5 shrink-0">
              {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((id) => {
                const active = preset === id && !activeHotspot;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectPreset(id)}
                    className={`h-7 px-2.5 rounded-full text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? isDarkUi
                          ? 'bg-white/18 text-white'
                          : 'bg-[#132217]/12 text-[#132217]'
                        : isDarkUi
                        ? 'text-white/62 hover:text-white'
                        : 'text-[#132217]/62 hover:text-[#132217]'
                    }`}
                  >
                    {lang === 'ID' ? CAMERA_PRESETS[id].labelID : CAMERA_PRESETS[id].labelEN}
                  </button>
                );
              })}
            </div>

            <span
              aria-hidden="true"
              className={`hidden lg:block h-4 w-px ${isDarkUi ? 'bg-white/15' : 'bg-[#132217]/12'}`}
            />

            {/* Breeze Control Slider */}
            <label className="hidden lg:inline-flex items-center gap-1.5 text-[10.5px] font-medium shrink-0 cursor-pointer">
              <Wind className="w-3.5 h-3.5 opacity-75" />
              <span className="sr-only">{copy.breeze}</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={breeze}
                onChange={(e) => setBreeze(Number(e.target.value))}
                className="w-16 accent-[#E8751A] cursor-pointer"
              />
            </label>

            {/* Procedural Ambient Audio Toggle */}
            <button
              type="button"
              onClick={handleToggleAudio}
              aria-label={audioOn ? copy.soundOn : copy.soundOff}
              className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                audioOn
                  ? 'bg-[#1C6B3A] text-white'
                  : isDarkUi
                  ? 'bg-white/10 hover:bg-white/18 text-white/85'
                  : 'bg-[#132217]/8 hover:bg-[#132217]/14 text-[#132217]'
              }`}
            >
              {audioOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{audioOn ? copy.soundOn : copy.soundOff}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
