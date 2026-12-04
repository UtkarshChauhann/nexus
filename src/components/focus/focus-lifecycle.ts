import { CHECKPOINT_EVERY_MS } from "@/features/focus/focus-policy";

type EventSource = Pick<EventTarget, "addEventListener" | "removeEventListener">;
type Lifecycle = {
  page: EventSource & { readonly visibilityState: DocumentVisibilityState };
  window: EventSource & { setInterval(callback: () => void, milliseconds: number): number; clearInterval(id: number): void };
  state(): { recovered: boolean; failed: boolean; running: boolean };
  send(operation: "recover" | "checkpoint" | "pause", reason?: "LEFT"): void;
  display(): void;
};

/** Visibility is a reconciliation signal, never evidence that studying stopped. */
export function startFocusLifecycle(lifecycle: Lifecycle) {
  const { page, window, state, send, display } = lifecycle;
  function reconcile() {
    display();
    const current = state();
    if (current.failed) return;
    if (!current.recovered) send("recover");
    else if (current.running) send("checkpoint");
  }
  function heartbeat() {
    const current = state();
    if (current.recovered && !current.failed && current.running) send("checkpoint");
  }
  function pageHide() {
    // Actual document navigation/close is different from switching tabs/apps.
    // Delivery is best-effort; owner recovery still discards an uncertain tail.
    const current = state();
    if (current.recovered && !current.failed && current.running) send("pause", "LEFT");
  }
  reconcile(); // Also claim/start a new session opened in a background tab.
  page.addEventListener("visibilitychange", reconcile);
  window.addEventListener("focus", reconcile);
  window.addEventListener("pageshow", reconcile);
  window.addEventListener("pagehide", pageHide);
  const heartbeatTimer = window.setInterval(heartbeat, CHECKPOINT_EVERY_MS);
  const displayTimer = window.setInterval(() => { if (page.visibilityState === "visible") display(); }, 250);
  return () => {
    page.removeEventListener("visibilitychange", reconcile);
    window.removeEventListener("focus", reconcile);
    window.removeEventListener("pageshow", reconcile);
    window.removeEventListener("pagehide", pageHide);
    window.clearInterval(heartbeatTimer);
    window.clearInterval(displayTimer);
  };
}
