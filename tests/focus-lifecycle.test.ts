import { describe, expect, it, vi } from "vitest";
import { startFocusLifecycle } from "@/components/focus/focus-lifecycle";
import { CHECKPOINT_EVERY_MS } from "@/features/focus/focus-policy";

class Page extends EventTarget { visibilityState: DocumentVisibilityState = "visible"; }
class BrowserWindow extends EventTarget {
  timers = new Map<number, { callback: () => void; milliseconds: number }>();
  sequence = 0;
  setInterval(callback: () => void, milliseconds: number) { const id = ++this.sequence; this.timers.set(id, { callback, milliseconds }); return id; }
  clearInterval(id: number) { this.timers.delete(id); }
  heartbeat() { for (const timer of this.timers.values()) if (timer.milliseconds === CHECKPOINT_EVERY_MS) timer.callback(); }
}
function fixture(hidden = false) {
  const page = new Page(), window = new BrowserWindow();
  if (hidden) page.visibilityState = "hidden";
  const state = { recovered: false, failed: false, running: false };
  const send = vi.fn(), display = vi.fn();
  const stop = startFocusLifecycle({ page, window, state: () => state, send, display });
  return { page, window, state, send, display, stop };
}

describe("background focus browser lifecycle (simulated browser events)", () => {
  it("claims and starts a new timer even when its document starts hidden", () => {
    const app = fixture(true);
    expect(app.send).toHaveBeenCalledExactlyOnceWith("recover");
    app.stop();
  });
  it("checkpoints instead of pausing on a switch to another browser tab", () => {
    const app = fixture(); app.state.recovered = app.state.running = true; app.send.mockClear();
    app.page.visibilityState = "hidden";
    app.page.dispatchEvent(new Event("visibilitychange"));
    expect(app.send).toHaveBeenCalledExactlyOnceWith("checkpoint");
    app.window.heartbeat();
    expect(app.send.mock.calls).toEqual([["checkpoint"], ["checkpoint"]]);
    app.stop();
  });
  it.each(["VS Code", "PDF reader", "minimized window"])("does not pause when switching to %s", () => {
    const app = fixture(); app.state.recovered = app.state.running = true; app.send.mockClear();
    app.window.dispatchEvent(new Event("blur"));
    app.page.visibilityState = "hidden";
    app.page.dispatchEvent(new Event("visibilitychange"));
    // Model intensive throttling: only one heartbeat callback per minute.
    for (let minute = 0; minute < 8; minute++) app.window.heartbeat();
    expect(app.send.mock.calls.every(([operation]) => operation === "checkpoint")).toBe(true);
    expect(app.send).toHaveBeenCalledTimes(9);
    app.stop();
  });
  it("reconciles immediately on return/focus/BFCache restore, without waiting for the next timer tick", () => {
    const app = fixture(true); app.state.recovered = app.state.running = true; app.send.mockClear(); app.display.mockClear();
    app.page.visibilityState = "visible";
    app.page.dispatchEvent(new Event("visibilitychange"));
    app.window.dispatchEvent(new Event("focus"));
    app.window.dispatchEvent(new Event("pageshow"));
    expect(app.display).toHaveBeenCalledTimes(3);
    expect(app.send.mock.calls).toEqual([["checkpoint"], ["checkpoint"], ["checkpoint"]]);
    app.stop();
  });
  it("never resumes an explicit pause or a completed interval just because visibility changes", () => {
    const app = fixture(); app.state.recovered = true; app.state.running = false; app.send.mockClear();
    app.page.visibilityState = "hidden";
    app.page.dispatchEvent(new Event("visibilitychange"));
    app.page.visibilityState = "visible";
    app.page.dispatchEvent(new Event("visibilitychange"));
    app.window.heartbeat(); app.window.dispatchEvent(new Event("focus"));
    expect(app.send).not.toHaveBeenCalled();
    app.stop();
  });
  it("does not keep acknowledging after a persistence error", () => {
    const app = fixture(); app.state.recovered = app.state.running = app.state.failed = true; app.send.mockClear();
    app.window.heartbeat(); app.window.dispatchEvent(new Event("focus"));
    expect(app.send).not.toHaveBeenCalled();
    app.stop();
  });
  it("reserves a best-effort pause for actual document navigation/close, and removes all listeners on cleanup", () => {
    const app = fixture(); app.state.recovered = app.state.running = true; app.send.mockClear();
    app.window.dispatchEvent(new Event("pagehide"));
    expect(app.send).toHaveBeenCalledExactlyOnceWith("pause", "LEFT");
    app.stop(); app.send.mockClear();
    expect(app.window.timers.size).toBe(0);
    app.page.dispatchEvent(new Event("visibilitychange"));
    app.window.dispatchEvent(new Event("pageshow"));
    app.window.dispatchEvent(new Event("focus"));
    app.window.dispatchEvent(new Event("pagehide"));
    expect(app.send).not.toHaveBeenCalled();
  });
});
