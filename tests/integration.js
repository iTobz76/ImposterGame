"use strict";
const assert = require("node:assert/strict");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");

const binary = process.env.POCKETBASE_BIN;
if (!binary) throw new Error("Set POCKETBASE_BIN to the PocketBase 0.40.5 executable.");
const root = path.resolve(__dirname, "..", "server");
const data = fs.mkdtempSync(path.join(os.tmpdir(), "undercover-test-"));
let processHandle;

async function port() {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const value = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return value;
}

async function main() {
  const portNumber = await port();
  const base = `http://127.0.0.1:${portNumber}`;
  let logs = "";
  processHandle = spawn(binary, ["serve", `--http=127.0.0.1:${portNumber}`, `--dir=${data}`, `--hooksDir=${path.join(root, "pb_hooks")}`, `--migrationsDir=${path.join(root, "pb_migrations")}`, `--publicDir=${path.join(root, "pb_public")}`], { cwd: root });
  processHandle.stdout.on("data", (chunk) => { logs += chunk; });
  processHandle.stderr.on("data", (chunk) => { logs += chunk; });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(base + "/api/health")).ok) break; } catch {}
    if (processHandle.exitCode !== null) throw new Error(`PocketBase exited: ${logs}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (i === 99) throw new Error(`PocketBase did not start: ${logs}`);
  }
  async function req(route, payload, token, expected = 200) {
    const res = await fetch(base + "/api/undercover/" + route, {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { "x-player-token": token } : {}) },
      body: JSON.stringify(payload),
    });
    const body = await res.json();
    assert.equal(res.status, expected, JSON.stringify(body));
    if (expected === 200) assert.equal(res.headers.get("cache-control"), "no-store");
    return body;
  }
  const create = await req("create", { name: "Alex" });
  const code = create.room.code, host = create.token;
  const route = `room/${code}`;
  assert.match(code, /^[A-Z2-9]{6}$/);
  const [b, c] = await Promise.all([req("join", { code, name: "Bea" }), req("join", { code, name: "Cam" })]);
  const tokens = [host, b.token, c.token];
  await req("join", { code, name: "alex" }, null, 400);
  await req(route, { action: "state" }, "not-a-token", 403);
  await req(route, { action: "start", hints: true }, b.token, 403);
  await req(route, { action: "start", hints: true }, host);
  await req("join", { code, name: "Late" }, null, 400);
  const states = await Promise.all(tokens.map((token) => req(route, { action: "state" }, token)));
  assert.equal(states[0].players.length, 3, "concurrent joins both persist");
  assert.equal(states.filter((s) => s.role === "imposter").length, 1);
  assert.equal(states.filter((s) => s.role === "player").length, 2);
  const imp = states.findIndex((s) => s.role === "imposter");
  assert.equal(states[imp].word, undefined, "imposter must not receive the word");
  assert.ok(states[imp].hint);
  assert.ok(states.every((s) => !JSON.stringify(s).includes(host) && !JSON.stringify(s).includes(b.token) && !JSON.stringify(s).includes(c.token)), "state never exposes tokens");
  assert.equal(states[(imp + 1) % 3].word, states[(imp + 2) % 3].word);
  const ids = states.map((s) => s.me);
  await req(route, { action: "vote-start" }, host);
  await req(route, { action: "vote", target: ids[1] }, tokens[0]);
  await req(route, { action: "vote", target: ids[1] }, tokens[0], 400);
  await req(route, { action: "vote", target: ids[2] }, tokens[1]);
  const tie = await req(route, { action: "vote", target: ids[0] }, tokens[2]);
  assert.equal(tie.phase, "clues");
  assert.match(tie.notice, /tie/i);
  await req(route, { action: "vote-start" }, host);
  const regular = [0, 1, 2].filter((i) => i !== imp);
  await Promise.all(regular.map((i) => req(route, { action: "vote", target: ids[imp] }, tokens[i])));
  const guessPhase = await req(route, { action: "vote", target: ids[regular[0]] }, tokens[imp]);
  assert.equal(guessPhase.phase, "guess");
  await req(route, { action: "guess", guess: "no" }, tokens[regular[0]], 403);
  const secret = states[regular[0]].word;
  const result = await req(route, { action: "guess", guess: secret.toUpperCase() }, tokens[imp]);
  assert.equal(result.phase, "result");
  assert.equal(result.result, "imposter");
  assert.equal(result.word, secret);
  await req(route, { action: "start", hints: false }, host);
  const fresh = await Promise.all(tokens.map((token) => req(route, { action: "state" }, token)));
  const newImp = fresh.findIndex((s) => s.role === "imposter");
  assert.equal(fresh[newImp].hint, undefined);
  await req(route, { action: "vote-start" }, host);
  const wrong = [0, 1, 2].find((i) => i !== newImp);
  await Promise.all([0, 1, 2].filter((i) => i !== wrong).map((i) => req(route, { action: "vote", target: ids[wrong] }, tokens[i])));
  const wrongResult = await req(route, { action: "vote", target: ids[newImp] }, tokens[wrong]);
  assert.equal(wrongResult.phase, "result");
  assert.equal(wrongResult.result, "imposter");
  await req(route, { action: "start", hints: false }, host);
  const third = await Promise.all(tokens.map((token) => req(route, { action: "state" }, token)));
  const thirdImp = third.findIndex((s) => s.role === "imposter");
  const thirdRegular = [0, 1, 2].filter((i) => i !== thirdImp);
  await req(route, { action: "vote-start" }, host);
  await Promise.all(thirdRegular.map((i) => req(route, { action: "vote", target: ids[thirdImp] }, tokens[i])));
  await req(route, { action: "vote", target: ids[thirdRegular[0]] }, tokens[thirdImp]);
  const failedGuess = await req(route, { action: "guess", guess: "definitely-not-the-secret-word" }, tokens[thirdImp]);
  assert.equal(failedGuess.result, "players");
  await req(route, { action: "lobby" }, host);
  await req(route, { action: "remove", target: ids[1] }, host);
  await req(route, { action: "state" }, tokens[1], 403);
  const denied = await fetch(base + "/api/collections/game_rooms/records");
  assert.notEqual(denied.status, 200, "room state must not be publicly listable");
  const admin = { identity: "test@example.com", password: "local-test-only-123" };
  const made = spawnSync(binary, ["superuser", "upsert", admin.identity, admin.password, `--dir=${data}`, `--migrationsDir=${path.join(root, "pb_migrations")}`]);
  assert.equal(made.status, 0, String(made.stderr));
  const auth = await (await fetch(base + "/api/collections/_superusers/auth-with-password", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(admin) })).json();
  const rooms = await (await fetch(base + "/api/collections/game_rooms/records", { headers: { authorization: auth.token } })).json();
  assert.equal(rooms.items[0].nicknames, "Alex, Cam", "nicknames follow joins and removals");
  const shell = await fetch(base + "/");
  assert.match(await shell.text(), /Undercover Word/);
  console.log("Integration tests passed: roles, concurrent joins/votes, ties, guess, wrong vote, privacy and lobby.");
}

main().catch((err) => { console.error(err); process.exitCode = 1; }).finally(async () => {
  if (processHandle && processHandle.exitCode === null) {
    processHandle.kill();
    await new Promise((resolve) => processHandle.once("exit", resolve));
  }
  fs.rmSync(data, { recursive: true, force: true });
});
