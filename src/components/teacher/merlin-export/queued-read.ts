// The server keeps preparing the ZIP independently. Only the next automatic
// read waits for a visible, online tab. A new queued answer schedules the next one.
export function scheduleQueuedRead(read: () => void, delay: number): () => void {
  function stop() {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", resume);
    window.removeEventListener("online", resume);
  }

  function resume() {
    if (document.hidden || !navigator.onLine) return;
    stop();
    read();
  }

  const timer = setTimeout(() => {
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    resume();
  }, delay);
  return stop;
}
