"use strict";

const app = document.getElementById("app");
const localWords = [
  ["Pizza", "Food"], ["Pancake", "Food"], ["Avocado", "Food"], ["Popcorn", "Food"],
  ["Sushi", "Food"], ["Watermelon", "Food"], ["Honey", "Food"], ["Pretzel", "Food"],
  ["Dolphin", "Animal"], ["Kangaroo", "Animal"], ["Penguin", "Animal"], ["Octopus", "Animal"],
  ["Giraffe", "Animal"], ["Butterfly", "Animal"], ["Koala", "Animal"], ["Crocodile", "Animal"],
  ["Umbrella", "Object"], ["Toothbrush", "Object"], ["Backpack", "Object"], ["Telescope", "Object"],
  ["Bicycle", "Object"], ["Lantern", "Object"], ["Pillow", "Object"], ["Skateboard", "Object"],
  ["Beach", "Place"], ["Library", "Place"], ["Airport", "Place"], ["Museum", "Place"],
  ["Volcano", "Place"], ["Playground", "Place"], ["Desert", "Place"], ["Lighthouse", "Place"],
];
let page = "home", error = "", local = null, online = null, room = null, poll = null, peeked = false, drag = null, busy = false, previous = "", hintsEnabled = true;

function secretCard(name, word, note) {
  return `<div class="peek"><div class="peek-secret"><div class="eyebrow">YOUR SECRET CARD</div><div class="secret-word">${word}</div><p class="muted">${note}</p></div>
    <button class="peek-cover" type="button" aria-label="${esc(name)}: hold and slide up to see your card"><span class="peek-name">${esc(name)}</span><span class="peek-arrow" aria-hidden="true">↑</span><span class="peek-hold">Hold and slide up</span><span>Only ${esc(name)} should see this</span></button></div>`;
}

function liftCover(cover, distance) {
  const max = cover.offsetHeight - 24;
  const lift = Math.min(Math.max(distance, 0), max);
  cover.style.transform = `translateY(${-lift}px)`;
  cover.parentElement.classList.toggle("lifting", lift > 0);
  if (lift >= max * 0.7) {
    peeked = true;
    const next = document.querySelector('[data-action="local-next"]');
    if (next) next.disabled = false;
  }
}

function dropCover() {
  if (!drag) return;
  const { cover } = drag;
  drag = null;
  cover.classList.remove("held");
  liftCover(cover, 0);
}
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const button = (text, action, extra = "", cls = "") => `<button class="btn ${cls}" data-action="${action}" ${extra}>${text}</button>`;
const back = `<button class="back" data-action="home">← Back to home</button>`;
const nameInput = `<label for="nickname">Your nickname</label><input id="nickname" maxlength="20" autocomplete="nickname" placeholder="What should everyone call you?">`;
const hintInput = () => `<label class="check"><input id="hints" type="checkbox" ${hintsEnabled ? "checked" : ""}> Give the imposter a category hint</label>`;
const getName = (id) => room.players.find((p) => p.id === id)?.name || "Unknown";

function randomIndex(max) {
  const limit = Math.floor(4294967296 / max) * max;
  const value = new Uint32Array(1);
  do { crypto.getRandomValues(value); } while (value[0] >= limit);
  return value[0] % max;
}

function showError(message) {
  error = message;
  const old = document.getElementById("error");
  if (old) { old.textContent = message; old.hidden = !message; }
}

function render() {
  let html = "";
  if (page === "home") {
    html = `<div class="eyebrow">A LITTLE GAME OF DECEPTION</div><h1>One word.<br>One <span class="accent">imposter.</span></h1>
      <p class="intro">Most of you know the secret word. One of you doesn't. Give a clue, read the room, and find the imposter.</p>
      <div class="cards"><button class="card" data-action="local-setup"><span class="emoji">📱</span><strong>Pass the device →</strong><small>In the same room? Play together on one screen.</small></button>
      <button class="card" data-action="online-setup"><span class="emoji">🌐</span><strong>Play online →</strong><small>Create a private room and share the code.</small></button></div>
      <div class="how"><span class="pill">3–20 players</span><span class="pill">No accounts</span><span class="pill">Speak your clues</span></div>`;
  } else if (page === "local-setup") {
    html = `${back}<h2>Pass the device</h2><p class="intro">Add everyone playing. Each person will privately reveal their card.</p>
      <div class="panel"><div class="row"><div class="grow"><label for="local-name">Player nickname</label><input id="local-name" maxlength="20" placeholder="Add a player"></div></div>
      <div class="footer-link">${button("Add player", "local-add", "", "secondary full")}</div>
      <div class="list">${local.players.map((name, i) => `<div class="person"><span>${esc(name)}</span><button class="back" data-action="local-remove" data-index="${i}" aria-label="Remove ${esc(name)}">Remove</button></div>`).join("")}</div>
      ${hintInput()}${button("Deal cards", "local-start", "", "full")}<p class="muted small">At least 3 players. The device needs to be passed privately.</p></div>`;
  } else if (page === "online-setup") {
    html = `${back}<h2>Play online</h2><p class="intro">Everyone joins on their own device. Use a call or meet in person to speak your clues.</p>
      <div class="panel">${nameInput}<label for="code">Room code <span class="muted small">(only needed to join)</span></label><input id="code" maxlength="6" autocomplete="off" autocapitalize="characters" placeholder="ABC234">
      <div class="stack footer-link">${button("Create a room", "create", "", "full")}${button("Join a room", "join", "", "secondary full")}</div></div>`;
  } else if (page === "local") {
    html = localView();
  } else if (page === "online") {
    html = room ? onlineView() : `<p class="muted">Connecting to your room…</p>`;
  }
  app.innerHTML = `${html}<div id="error" class="error" role="alert" ${error ? "" : "hidden"}>${esc(error)}</div>`;
}

function localView() {
  const names = local.players;
  let content = "";
  if (local.phase === "deal") {
    const name = names[local.index];
    const isImposter = local.index === local.imposter;
    content = `<div class="eyebrow">CARD ${local.index + 1} OF ${names.length}</div><h2>Pass to ${esc(name)}</h2><p class="muted">Make sure no one else can see your screen.</p>
      <div class="panel secret">${secretCard(name, isImposter ? "You're the imposter!" : esc(local.word), isImposter ? (local.hints ? `Hint: ${esc(local.hint)}` : "You don't know the word. Blend in!") : "Don't show anyone your word.")}
      <div class="footer-link">${button(local.index === names.length - 1 ? "Start clues" : "Pass to the next player", "local-next", peeked ? "" : "disabled", "full")}</div></div>`;
  } else if (local.phase === "clues") {
    content = `<div class="eyebrow">TIME TO BLUFF</div><h2>Give your clues</h2><p class="intro">Take turns saying one word related to the secret word. Discuss, then vote together.</p>${local.notice ? `<div class="notice">${esc(local.notice)}</div>` : ""}
      <div class="panel"><p class="muted">Ready to vote? Choose the player who got the most votes. If there's a tie, keep going.</p><div class="votes">${names.map((n, i) => button(esc(n), "local-vote", `data-index="${i}"`, "secondary")).join("")}</div>${button("It's a tie — more clues", "local-tie", "", "secondary full")}</div>`;
  } else if (local.phase === "guess") {
    content = `<div class="eyebrow">CAUGHT!</div><h2>${esc(names[local.imposter])}, one last chance.</h2><p class="intro">You were voted out! Guess the secret word to steal the win.</p><div class="panel"><label for="guess">Your guess</label><input id="guess" maxlength="100" autocomplete="off" placeholder="Secret word"><div class="footer-link">${button("Reveal result", "local-guess", "", "full")}</div></div>`;
  } else if (local.phase === "result") {
    content = `<div class="eyebrow">ROUND COMPLETE</div><h2>${local.result === "imposter" ? "Imposter wins!" : "The group wins!"}</h2><div class="panel secret"><p class="muted">The imposter was</p><div class="secret-word">${esc(names[local.imposter])}</div><p>The word was <strong>${esc(local.word)}</strong></p>${local.guess ? `<p class="muted">Final guess: ${esc(local.guess)}</p>` : ""}</div><div class="stack footer-link">${button("Play another round", "local-restart", "", "full")}${button("Edit players", "local-edit", "", "secondary full")}</div>`;
  }
  return `${back}${content}`;
}

function onlineView() {
  let content = `<div class="eyebrow">PRIVATE ROOM</div><div class="row wrap"><h2 class="grow">Room <span class="code">${esc(room.code)}</span></h2></div><p class="muted">Share this code with your friends. Clues are spoken, not typed.</p>`;
  if (room.notice) content += `<div class="notice">${esc(room.notice)}</div>`;
  if (room.phase === "lobby") {
    content += `<div class="panel"><h3>Players (${room.players.length}/20)</h3><div class="list">${room.players.map((p) => `<div class="person"><span>${esc(p.name)} ${p.id === room.me ? '<span class="tag">YOU</span>' : ""}</span>${room.host && p.id !== room.me ? `<button class="back" data-action="remove" data-id="${esc(p.id)}">Remove</button>` : ""}</div>`).join("")}</div>${room.host ? `${hintInput()}${button("Start round", "start", "", "full")}` : `<p class="muted">Waiting for the host to start…</p>`}</div>`;
  } else if (room.phase === "clues" || room.phase === "voting" || room.phase === "guess") {
    const isImposter = room.role === "imposter";
    content += `<div class="panel secret">${secretCard(getName(room.me), isImposter ? "You're the imposter!" : esc(room.word), isImposter ? (room.hint ? `Hint: ${esc(room.hint)}` : "You don't know the word. Blend in!") : "Keep this to yourself.")}</div>`;
    if (room.phase === "clues") content += `<div class="panel"><h3>Give your clues</h3><p class="muted">Take turns saying one word aloud. Discuss and vote when you're ready.</p>${room.host ? `<div class="footer-link">${button("Open voting", "vote-start", "", "full")}</div>` : `<p class="muted">The host will open voting.</p>`}</div>`;
    if (room.phase === "voting") content += `<div class="panel"><h3>Who is the imposter?</h3><p class="muted">${room.voteCount} of ${room.players.length} votes received.</p>${room.voted ? `<p class="notice">Vote submitted. Waiting for the others…</p>` : `<div class="votes">${room.players.filter((p) => p.id !== room.me).map((p) => button(esc(p.name), "vote", `data-id="${esc(p.id)}"`, "secondary")).join("")}</div>`}</div>`;
    if (room.phase === "guess") content += `<div class="panel"><h3>The imposter was caught!</h3>${room.guesser === room.me ? `<p class="muted">Guess the word to steal the win.</p><label for="guess">Your guess</label><input id="guess" maxlength="100" autocomplete="off"><div class="footer-link">${button("Submit my guess", "guess", "", "full")}</div>` : `<p class="muted">Waiting for ${esc(getName(room.guesser))} to guess the word.</p>`}</div>`;
  } else if (room.phase === "result") {
    content += `<div class="panel secret"><div class="eyebrow">ROUND COMPLETE</div><h2>${room.result === "imposter" ? "Imposter wins!" : "The group wins!"}</h2><p class="muted">The imposter was</p><div class="secret-word">${esc(getName(room.imposter))}</div><p>The word was <strong>${esc(room.word)}</strong></p><p class="muted">The group voted for ${esc(getName(room.votedFor))}.${room.guess ? ` Final guess: ${esc(room.guess)}.` : ""}</p></div>${room.host ? `<div class="panel">${hintInput()}${button("Play another round", "start", "", "full")}</div>` : `<p class="muted">Waiting for the host to start another round.</p>`}`;
  }
  if (room.host && room.phase !== "lobby") content += `<div class="footer-link">${button("End round and return to lobby", "lobby", "", "secondary full")}</div>`;
  content += `<div class="footer-link">${button("Leave on this device", "leave", "", "danger full")}<p class="muted small">The host can remove players from the lobby.</p></div>`;
  return content;
}

async function request(path, body, token) {
  const response = await fetch(`/api/undercover/${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { "X-Player-Token": token } : {}) }, body: JSON.stringify(body), cache: "no-store" });
  let data;
  try { data = await response.json(); } catch { throw new Error("The server returned an unexpected response."); }
  if (!response.ok) throw new Error(data.message || `Request failed (${response.status}).`);
  return data;
}

function beginPolling() {
  clearInterval(poll);
  poll = setInterval(async () => {
    if (!online || page !== "online" || busy || drag || document.hidden) return;
    try {
      const fresh = await request(`room/${encodeURIComponent(online.code)}`, { action: "state" }, online.token);
      // A re-render would snap a held card shut, so the next poll applies the update instead.
      if (drag && room && room.phase === fresh.phase) return;
      if (JSON.stringify(fresh) !== previous) { drag = null; room = fresh; previous = JSON.stringify(fresh); error = ""; render(); }
      else if (error) showError("");
    } catch (err) { showError(`Connection problem: ${err.message} Your room will retry automatically.`); }
  }, 2500);
}

async function roomAction(action, extra = {}) {
  const fresh = await request(`room/${encodeURIComponent(online.code)}`, { action, ...extra }, online.token);
  room = fresh; previous = JSON.stringify(fresh); error = ""; render();
}

function startLocal() {
  if (local.players.length < 3) throw new Error("Add at least 3 players.");
  const [word, hint] = localWords[randomIndex(localWords.length)];
  Object.assign(local, { phase: "deal", index: 0, imposter: randomIndex(local.players.length), word, hint, notice: "", guess: "" });
  peeked = false; page = "local";
}

document.addEventListener("pointerdown", (event) => {
  const cover = event.target.closest(".peek-cover");
  if (!cover || drag || event.button !== 0) return;
  drag = { cover, id: event.pointerId, y: event.clientY };
  cover.setPointerCapture(event.pointerId);
  cover.classList.add("held");
});
document.addEventListener("pointermove", (event) => {
  if (drag && event.pointerId === drag.id) liftCover(drag.cover, drag.y - event.clientY);
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) document.addEventListener(type, dropCover);
window.addEventListener("blur", dropCover);
document.addEventListener("visibilitychange", dropCover);

// Keyboard equivalent: hold Space or Enter on the card.
document.addEventListener("keydown", (event) => {
  const cover = event.target.closest(".peek-cover");
  if (!cover || (event.key !== " " && event.key !== "Enter")) return;
  event.preventDefault();
  drag = { cover };
  liftCover(cover, cover.offsetHeight);
});
document.addEventListener("keyup", (event) => {
  if (event.key === " " || event.key === "Enter") dropCover();
});

document.addEventListener("change", (event) => {
  if (event.target.id === "hints") hintsEnabled = event.target.checked;
});

document.addEventListener("click", async (event) => {
  const target = event.target.closest("[data-action]");
  if (!target || busy) return;
  const action = target.dataset.action;
  error = "";
  try {
    if (action === "home") { if (page === "online" && !confirm("Leave this room on this device? The host can remove you from the lobby.")) return; clearInterval(poll); online = null; sessionStorage.removeItem("undercover.session"); room = null; page = "home"; }
    else if (action === "local-setup") { local = { players: [], hints: true }; page = "local-setup"; }
    else if (action === "online-setup") page = "online-setup";
    else if (action === "local-add") {
      const input = document.getElementById("local-name"), name = input.value.trim();
      if (!name || name.length > 20) throw new Error("Enter a nickname of up to 20 characters.");
      if (local.players.length >= 20) throw new Error("A game can have up to 20 players.");
      if (local.players.some((p) => p.toLowerCase() === name.toLowerCase())) throw new Error("That nickname is already in use.");
      local.players.push(name);
    } else if (action === "local-remove") local.players.splice(Number(target.dataset.index), 1);
    else if (action === "local-start") { local.hints = document.getElementById("hints").checked; startLocal(); }
    else if (action === "local-restart") startLocal();
    else if (action === "local-edit") page = "local-setup";
    else if (action === "local-next") { peeked = false; if (++local.index === local.players.length) local.phase = "clues"; }
    else if (action === "local-tie") local.notice = "It's a tie! Give more clues, then vote again.";
    else if (action === "local-vote") { local.phase = Number(target.dataset.index) === local.imposter ? "guess" : "result"; local.result = "imposter"; }
    else if (action === "local-guess") {
      const guess = document.getElementById("guess").value.trim();
      if (!guess) throw new Error("Enter a guess.");
      local.guess = guess; local.result = guess.toLowerCase() === local.word.toLowerCase() ? "imposter" : "players"; local.phase = "result";
    } else if (action === "leave") {
      if (!confirm("Leave this room on this device? The host can remove you from the lobby.")) return;
      clearInterval(poll); online = null; room = null; sessionStorage.removeItem("undercover.session"); page = "home";
    } else if (action === "create" || action === "join") {
      const name = document.getElementById("nickname").value.trim(), code = document.getElementById("code").value.trim().toUpperCase();
      busy = true;
      const data = await request(action, action === "create" ? { name } : { name, code });
      online = { code: data.room.code, token: data.token };
      sessionStorage.setItem("undercover.session", JSON.stringify(online));
      room = data.room; previous = JSON.stringify(room); page = "online"; beginPolling();
    } else if (["start", "vote-start", "vote", "guess", "remove", "lobby"].includes(action)) {
      const extra = action === "start" ? { hints: document.getElementById("hints").checked } : action === "guess" ? { guess: document.getElementById("guess").value } : action === "vote" || action === "remove" ? { target: target.dataset.id } : {};
      if (action === "lobby" && !confirm("End this round and return everyone to the lobby?")) return;
      busy = true; await roomAction(action, extra); return;
    }
    render();
  } catch (err) { showError(err.message || "Something went wrong."); }
  finally { busy = false; }
});

try {
  const saved = sessionStorage.getItem("undercover.session");
  if (saved) {
    online = JSON.parse(saved);
    if (!online || typeof online.code !== "string" || typeof online.token !== "string") throw new Error("Invalid saved session.");
    page = "online"; beginPolling();
    request(`room/${encodeURIComponent(online.code)}`, { action: "state" }, online.token).then((data) => { room = data; previous = JSON.stringify(data); render(); }).catch((err) => showError(`Connection problem: ${err.message} Your room will retry automatically.`));
  }
} catch (err) {
  sessionStorage.removeItem("undercover.session");
  error = `Could not restore the room: ${err.message}`;
}
render();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch((err) => console.error("Offline support could not be registered:", err));
