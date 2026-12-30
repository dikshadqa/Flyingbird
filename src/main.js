import "./style.css";
import QRCode from "qrcode";
import { loadProgress, saveAttempt } from "./storage.js";

const app = document.getElementById("app");
const state = { data: null, quiz: null };

function publicOrigin() {
  return `${location.origin}${location.pathname.replace(/index\.html$/, "")}`;
}

function moduleUrl(id) {
  return `${publicOrigin()}#/m/${id}`;
}

function parseHash() {
  const raw = location.hash.replace(/^#/, "") || "/";
  const parts = raw.split("/").filter(Boolean);
  if (parts[0] === "m" && parts[1]) return { name: "module", id: parts[1] };
  if (parts[0] === "print") return { name: "print" };
  return { name: "home" };
}

function findModule(idOrCode) {
  const key = String(idOrCode || "").trim().toLowerCase();
  return state.data.modules.find((m) => {
    return (
      m.id === key ||
      m.shortCode.toLowerCase() === key ||
      m.code.toLowerCase() === key ||
      String(m.number) === key.replace(/^u/, "").replace(/^m/, "")
    );
  });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function startQuiz(mod, questionIds = null) {
  state.quiz = {
    moduleId: mod.id,
    ids: questionIds || mod.questions.map((q) => q.id),
    index: 0,
    answers: {},
    checked: {},
  };
  renderQuestion();
}

function current() {
  const quiz = state.quiz;
  const mod = findModule(quiz.moduleId);
  const id = quiz.ids[quiz.index];
  return { mod, q: mod.questions.find((item) => item.id === id), quiz };
}

function renderQuestion() {
  const { mod, q, quiz } = current();
  const selected = quiz.answers[q.id];
  const checked = quiz.checked[q.id];
  const n = quiz.index + 1;
  const total = quiz.ids.length;
  const last = n === total;

  app.innerHTML = `
    <div class="quiz">
      <header class="quiz-top">
        <p class="quiz-kicker">${escapeHtml(mod.code)} · ${escapeHtml(mod.shortCode)}</p>
        <p class="unit">Unit ${mod.number}. ${escapeHtml(mod.title)}</p>
        <div class="q-meta"><span>Question ${n} of ${total}</span><span>${checked ? "Checked" : "Select one answer"}</span></div>
        <div class="bar"><span style="width:${((checked ? n : n - 1) / total) * 100}%"></span></div>
      </header>
      <div class="quiz-body">
        <h2 class="prompt">${escapeHtml(q.prompt)}</h2>
        <div class="choices">
          ${["A", "B", "C", "D"]
            .map((letter) => {
              let cls = "choice";
              if (selected === letter) cls += " selected";
              if (checked) {
                if (letter === q.correct) cls += " correct";
                else if (letter === selected) cls += " wrong";
              }
              return `<button class="${cls}" data-letter="${letter}" ${checked ? "disabled" : ""}>
                <span class="dot"></span>
                <span>${escapeHtml(q.choices[letter])}</span>
              </button>`;
            })
            .join("")}
        </div>
        ${
          checked
            ? `<div class="feedback ${selected === q.correct ? "ok" : "bad"}">
                <strong>${selected === q.correct ? "Correct" : "Incorrect"}</strong>
                ${escapeHtml(q.why)}
              </div>`
            : ""
        }
      </div>
      <div class="actions">
        <button class="btn" id="next" ${!selected ? "disabled" : ""}>
          ${checked ? (last ? "See results" : "Continue") : "Check answer"}
        </button>
      </div>
    </div>
  `;

  app.querySelectorAll(".choice").forEach((btn) => {
    btn.addEventListener("click", () => {
      quiz.answers[q.id] = btn.dataset.letter;
      renderQuestion();
    });
  });

  document.getElementById("next").addEventListener("click", () => {
    if (!quiz.answers[q.id]) return;
    if (!quiz.checked[q.id]) {
      quiz.checked[q.id] = true;
      renderQuestion();
      return;
    }
    if (quiz.index + 1 >= quiz.ids.length) renderResults();
    else {
      quiz.index += 1;
      renderQuestion();
    }
  });
}

function renderResults() {
  const { mod, quiz } = current();
  let score = 0;
  const missed = [];
  const review = quiz.ids.map((id) => {
    const q = mod.questions.find((item) => item.id === id);
    const picked = quiz.answers[id];
    const ok = picked === q.correct;
    if (ok) score += 1;
    else missed.push(id);
    return { q, picked, ok };
  });
  const total = quiz.ids.length;
  saveAttempt(mod.id, { score, total, missed, mode: "learn" });

  app.innerHTML = `
    <div class="quiz">
      <p class="quiz-kicker">${escapeHtml(mod.code)} · ${escapeHtml(mod.shortCode)}</p>
      <div class="score">
        <p>Quiz complete</p>
        <div class="big">${score} / ${total}</div>
        <p>Unit ${mod.number}. ${escapeHtml(mod.title)}</p>
        <div class="actions">
          ${missed.length ? `<button class="btn secondary" id="retry">Retry missed</button>` : ""}
          <button class="btn" id="again">Retake quiz</button>
        </div>
      </div>
      <div class="review">
        ${review
          .map(
            ({ q, picked, ok }) => `
          <article>
            <div class="${ok ? "ok" : "bad"}"><strong>Question ${q.id} · ${ok ? "Correct" : "Incorrect"}</strong></div>
            <p>${escapeHtml(q.prompt)}</p>
            <p>Your answer: ${picked || "—"}. Correct: ${q.correct}. ${escapeHtml(q.why)}</p>
          </article>`
          )
          .join("")}
      </div>
    </div>
  `;
  document.getElementById("again").addEventListener("click", () => startQuiz(mod));
  const retry = document.getElementById("retry");
  if (retry) retry.addEventListener("click", () => startQuiz(mod, missed));
}

function renderHome() {
  const progress = loadProgress();
  app.innerHTML = `
    <div class="author">
      <h1>Author tools</h1>
      <p>Readers never see this page. Kindle links and QR codes open one unit only at <code>#/m/u01</code> … <code>#/m/u28</code>.</p>
      <form class="code-form" id="code-form">
        <input name="code" maxlength="16" placeholder="Preview code: M01" autocomplete="off" />
        <button class="btn" type="submit">Open unit quiz</button>
      </form>
      <p><a href="#/print">QR sheet for the book</a></p>
      <div class="grid">
        ${state.data.modules
          .map((m) => {
            const p = progress[m.id];
            return `<a class="mod" href="#/m/${m.id}">
              <div class="code">${m.shortCode} · ${m.code}</div>
              <h2>Unit ${m.number}. ${escapeHtml(m.title)}</h2>
              <p>${p ? `${p.best}/${p.total || 10}` : "Not started"}</p>
            </a>`;
          })
          .join("")}
      </div>
    </div>
  `;
  document.getElementById("code-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const mod = findModule(new FormData(e.target).get("code"));
    if (!mod) {
      alert("No unit matches that code. Try M01 to M28.");
      return;
    }
    location.hash = `#/m/${mod.id}`;
  });
}

async function renderPrint() {
  app.innerHTML = `
    <div class="author">
      <div class="no-print">
        <h1>QR sheet</h1>
        <p>Each QR opens only that unit’s quiz. Print after the site is hosted so URLs are not localhost.</p>
        <button class="btn" onclick="window.print()">Print / save PDF</button>
      </div>
      <div class="qr-grid" id="qr-grid"></div>
    </div>
  `;
  const grid = document.getElementById("qr-grid");
  for (const m of state.data.modules) {
    const url = moduleUrl(m.id);
    const dataUrl = await QRCode.toDataURL(url, { margin: 1, width: 256 });
    const card = document.createElement("article");
    card.className = "qr-card";
    card.innerHTML = `<img alt="QR ${m.shortCode}" src="${dataUrl}" /><p><strong>${m.shortCode}</strong> · Unit ${m.number}<br>${escapeHtml(m.code)}<br><small>${escapeHtml(url)}</small></p>`;
    grid.appendChild(card);
  }
}

async function route() {
  if (!state.data) {
    state.data = await (await fetch("./data/modules.json")).json();
  }
  const loc = parseHash();
  if (loc.name === "print") {
    await renderPrint();
    return;
  }
  if (loc.name === "module") {
    const mod = findModule(loc.id);
    if (!mod) {
      app.innerHTML = `<div class="quiz"><p>This quiz link is not valid.</p></div>`;
      return;
    }
    startQuiz(mod);
    return;
  }
  renderHome();
}

window.addEventListener("hashchange", () => {
  state.quiz = null;
  route();
});
route();
