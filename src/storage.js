const KEY = "fitter-quiz-progress-v1";

export function loadProgress() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
}

export function saveAttempt(moduleId, payload) {
  const all = loadProgress();
  const prev = all[moduleId] || { attempts: 0, best: 0, last: 0, missed: [] };
  all[moduleId] = {
    attempts: prev.attempts + 1,
    best: Math.max(prev.best, payload.score),
    last: payload.score,
    total: payload.total,
    missed: payload.missed,
    mode: payload.mode,
    at: Date.now(),
  };
  localStorage.setItem(KEY, JSON.stringify(all));
  return all[moduleId];
}
