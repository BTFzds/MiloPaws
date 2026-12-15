import "./style.css";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { SevenPawsPet } from "./pet/sevenPaws.ts";
import { COATS } from "./pet/coats";
import { ReminderController } from "./reminder.ts";
import { defaultSettings } from "./defaults";
import { catAudio } from "./audio";
import { CAPTURE_BACKGROUNDS } from "./captureBackgrounds";
import { applyStaticI18n, resolveLanguage, setLanguage } from "./i18n";
import type { AppSettings, CatInput, CustomCat } from "./types";

const isTauri = "__TAURI_INTERNALS__" in window || "__TAURI__" in window;

const stage = document.getElementById("stage") as HTMLDivElement;
const permNotice = document.getElementById("permNotice") as HTMLDivElement;

let settings: AppSettings = { ...defaultSettings };
let customCats: CustomCat[] = [];
let scene: SevenPawsPet;
let win7Mode = false;
const reminder = new ReminderController((text) => {
  if (isTauri && settings.reminderTextEnabled) {
    void invoke("show_reminder_bubble", { text }).catch(() => undefined);
  }
});
let lastReminderKey = "";

function syncReminder() {
  const key = `${settings.reminderEnabled}|${settings.reminderText}|${settings.reminderIntervalMinutes}`;
  if (key === lastReminderKey) return;
  lastReminderKey = key;
  reminder.configure(settings.reminderEnabled, settings.reminderText, settings.reminderIntervalMinutes);
}

function applyLanguageSetting(setting: string) {
  setLanguage(resolveLanguage(setting));
  applyStaticI18n();
}

function sceneSettings(): AppSettings {
  // Chroma key needs an opaque scene; the user's opacity applies only to normal desktop use.
  return settings.streamGreenScreen ? { ...settings, opacity: 1 } : settings;
}

function applyStreamBackdrop() {
  const background = CAPTURE_BACKGROUNDS.find((c) => c.value === settings.captureBackground)
    ?? CAPTURE_BACKGROUNDS[0];
  document.documentElement.style.setProperty("--capture-background", background.color);
  document.body.classList.toggle("stream-green-screen", settings.streamGreenScreen);
}

function applySfx(next: AppSettings) {
  catAudio.setKeyboard((next.sfxKeyboard || "click") as Parameters<typeof catAudio.setKeyboard>[0], next.sfxVolume);
  catAudio.setSpecial({ Enter: next.sfxEnter || "", Space: next.sfxSpace || "" });
}

async function loadCustomSounds() {
  if (!isTauri) return;
  try {
    const list = await invoke<{ id: string; name: string; ext: string }[]>("list_sounds");
    const entries: { id: string; data: string }[] = [];
    for (const sound of list) {
      try {
        const data = await invoke<string>("read_sound", { id: sound.id });
        entries.push({ id: `custom:${sound.id}`, data });
      } catch {
        /* skip unreadable upload */
      }
    }
    catAudio.setCustomSounds(entries);
  } catch {
    /* old build or no uploads */
  }
}

function bindPointer() {
  const canvas = stage.querySelector("canvas");
  if (!canvas) return;
  let lastOverHead: boolean | null = null;

  canvas.addEventListener("pointerdown", async (e) => {
    if (e.button !== 0) return;
    if (scene.pickHead(e.clientX, e.clientY)) {
      catAudio.playMeow();
      return;
    }

    if (!isTauri) return;
    if (win7Mode) {
      await invoke("win7_begin_drag").catch(() => undefined);
      return;
    }
    try {
      await invoke("set_dragging", { dragging: true });
      catAudio.playMeow();
      await getCurrentWindow().startDragging();
    } catch {
      // The window position watcher persists the final position.
    } finally {
      await invoke("set_dragging", { dragging: false });
    }
  });

  canvas.addEventListener("dblclick", () => {
    catAudio.playMeow();
  });

  canvas.addEventListener("pointermove", (e) => {
    const overHead = !!scene.pickHead(e.clientX, e.clientY);
    canvas.style.cursor = overHead ? "pointer" : "default";
    if (win7Mode && overHead !== lastOverHead) {
      lastOverHead = overHead;
      void invoke("win7_set_over_head", { over: overHead });
    }
  });
}

function listenGlobalKeysForDev() {
  if (!new URLSearchParams(location.search).has("localinput")) return;
  window.addEventListener("keydown", (e) => {
    if (e.repeat) return;
    scene.handleInput({ kind: "keyDown", code: e.code, repeat: false });
  });
  window.addEventListener("keyup", (e) => {
    scene.handleInput({ kind: "keyUp", code: e.code });
  });
  window.addEventListener("wheel", (e) => {
    if (!e.deltaY) return;
    scene.handleInput({ kind: "mouseWheel", delta: e.deltaY < 0 ? 1 : -1 });
  }, { passive: true });
}

function runDemo() {
  const script = ["KeyH", "KeyE", "KeyL", "KeyL", "KeyO", "Space", "KeyC", "KeyA", "KeyT"];
  let step = 0;
  const type = () => {
    const code = script[step++ % script.length];
    scene.handleInput({ kind: "keyDown", code, repeat: false });
    window.setTimeout(() => scene.handleInput({ kind: "keyUp", code }), 100);
    window.setTimeout(type, step % script.length === 0 ? 1800 : 240);
  };
  window.setTimeout(type, 500);
}

async function boot() {
  if (!isTauri) {
    document.documentElement.style.background = "#f6d97a";
    document.body.style.position = "relative";
    document.body.style.width = "660px";
    document.body.style.height = "480px";
    document.body.style.margin = "0";
    document.body.style.boxShadow = "inset 0 0 0 1px rgba(0,0,0,0.35)";
  }

  if (isTauri) {
    try {
      settings = await invoke<AppSettings>("get_settings");
    } catch {
      settings = { ...defaultSettings };
    }
    try {
      customCats = await invoke<CustomCat[]>("get_custom_cats");
    } catch {
      customCats = [];
    }
  }
  applyLanguageSetting(settings.language);

  if (isTauri) {
    win7Mode = await invoke<boolean>("is_win7_mode").catch(() => false);
    if (win7Mode) {
      void invoke("win7_debug_log", { message: "frontend:win7_mode" }).catch(() => undefined);
    }
  }

  const params = new URLSearchParams(location.search);
  const debugCoat = params.get("previewCoat");
  if (debugCoat && COATS.some((c) => c.id === debugCoat)) settings.coat = debugCoat;
  // Dev-only: ?previewCat=<url-encoded JSON> renders a 「我的猫」 custom coat in the browser preview.
  const debugShape = params.get("shape");
  if (debugShape) {
    try {
      (window as unknown as { __MILO_SHAPE__?: unknown }).__MILO_SHAPE__ = JSON.parse(debugShape);
    } catch {
      /* ignore malformed shape payloads */
    }
  }
  const debugCat = params.get("previewCat");
  if (debugCat && !isTauri) {
    try {
      const cat = JSON.parse(debugCat) as CustomCat;
      customCats = [cat];
      settings.coat = cat.id;
    } catch {
      /* ignore malformed debug payloads */
    }
  }
  applyStreamBackdrop();

  try {
    applySfx(settings);
  void loadCustomSounds();
  scene = new SevenPawsPet(stage, sceneSettings(), customCats, (regions) => {
      if (isTauri) void invoke("set_hit_regions", { regions });
    }, win7Mode, true);
  } catch (error) {
    if (isTauri) {
      void invoke("win7_debug_log", { message: `scene:init ${String(error)}` }).catch(() => undefined);
    }
    throw error;
  }
  if (win7Mode) {
    void invoke("win7_debug_log", { message: "frontend:scene_created" }).catch(() => undefined);
  }

  bindPointer();
  listenGlobalKeysForDev();
  syncReminder();

  // [milo] baked hand-painted overlay shipped with the project (used until the user paints)
  const skipBakedPaint = (() => { try { return !!localStorage.getItem("milo-paint"); } catch { return false; } })();
  if (!skipBakedPaint && settings.coat === "milo") {
    scene.setPaint({ head: "coats/milo-head.png", body: "coats/milo-body.png" });
  }

  // [milo] a coat painted in the design window is stored next to settings.json
  if (isTauri) {
    void invoke<{ head: string; body: string; shape: string } | null>("load_paint_pack")
      .then((pack) => {
        if (!pack) return;
        scene.setPaint({ head: pack.head, body: pack.body });
        if (pack.shape) {
          try {
            scene.setShape(JSON.parse(pack.shape) as Record<string, number>);
          } catch {
            /* ignore a broken shape file */
          }
        }
      })
      .catch(() => undefined);
  }

  // [milo] hand-paint bridge: the paint page embeds this window and exchanges textures.
  const paintKey = "milo-paint";
  try {
    const saved = localStorage.getItem(paintKey);
    if (saved) {
      const paint = JSON.parse(saved);
      if (paint && (paint.head || paint.body)) scene.setPaint(paint);
    }
  } catch {
    /* ignore broken paint data */
  }
  window.addEventListener("message", (event) => {
    const data = event.data as { type?: string; head?: string; body?: string } | null;
    if (!data || typeof data.type !== "string") return;
    if (data.type === "milo-need-textures") {
      const t = scene.textures();
      (event.source as Window | null)?.postMessage({ type: "milo-textures", head: t.head, body: t.body }, "*");
    } else if (data.type === "milo-paint") {
      scene.setPaint({ head: data.head, body: data.body });
      try {
        localStorage.setItem(paintKey, JSON.stringify({ head: data.head, body: data.body }));
      } catch {
        /* quota exceeded: keep the live overlay only */
      }
    } else if (data.type === "milo-shape") {
      const shape = (data as unknown as { shape?: Record<string, number> }).shape;
      if (shape) scene.setShape(shape);
    } else if (data.type === "milo-paint-clear") {
      scene.setPaint(null);
      try { localStorage.removeItem(paintKey); } catch { /* ignore */ }
    }
  });

  document.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    if (isTauri) {
      void invoke("open_settings");
    } else {
      window.open("settings.html", "_blank", "width=268,height=540");
    }
  });

  if (isTauri) {
    await listen<CatInput>("cat-input", (ev) => {
      if (ev.payload.kind === "keyDown" && !ev.payload.repeat) catAudio.playKey(ev.payload.code);
      scene.handleInput(ev.payload);
    });
    if (win7Mode) {
      await listen<{ kind: "move" | "down" | "up"; x: number; y: number; button: number }>("win7-pointer", (ev) => {
        const canvas = stage.querySelector("canvas");
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const type = ev.payload.kind === "move" ? "pointermove" : ev.payload.kind === "down" ? "pointerdown" : "pointerup";
        canvas.dispatchEvent(new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 1,
          pointerType: "mouse",
          button: ev.payload.button,
          buttons: ev.payload.kind === "down" ? 1 : 0,
          clientX: rect.left + ev.payload.x * rect.width,
          clientY: rect.top + ev.payload.y * rect.height,
        }));
      });
    }
    await listen<AppSettings>("cat-settings", (ev) => {
      settings = ev.payload;
      applyLanguageSetting(settings.language);
      applyStreamBackdrop();
      scene.applySettings(sceneSettings(), customCats);
      applySfx(settings);
      syncReminder();
    });
    await listen<CustomCat[]>("cat-cats", (ev) => {
      customCats = ev.payload;
      scene.applySettings(sceneSettings(), customCats);
    });
    await listen<{ trusted: boolean }>("cat-input-status", (ev) => {
      permNotice.classList.toggle("hidden", ev.payload.trusted);
    });
  }

  window.addEventListener("resize", () => {
    scene.refreshHitRegions();
  });
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) scene.destroy();
  });

  if (params.get("demo") === "1") runDemo();
  if (!isTauri) (window as unknown as { __pet: SevenPawsPet }).__pet = scene;
  scene.refreshHitRegions();
}

void boot();
