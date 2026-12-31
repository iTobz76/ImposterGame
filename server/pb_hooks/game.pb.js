routerAdd("POST", "/api/undercover/create", (e) => {
  const lib = require(`${__hooks}/game_lib.js`);
  const name = lib.requireName(e.requestInfo().body.name);
  const state = { phase: "lobby", players: [], votes: {}, notice: "" };
  const host = lib.addPlayer(state, name);
  state.host = host.id;
  const code = $security.randomStringWithAlphabet(6, lib.alphabet);
  const record = new Record($app.findCollectionByNameOrId("game_rooms"));
  record.set("code", code);
  record.set("state", JSON.stringify(state));
  record.set("touched", Date.now());
  $app.save(record);
  e.response.header().set("Cache-Control", "no-store");
  return e.json(200, { token: host.token, room: lib.view(state, host, code) });
}, $apis.bodyLimit(4096));

routerAdd("POST", "/api/undercover/join", (e) => {
  const lib = require(`${__hooks}/game_lib.js`);
  const body = e.requestInfo().body;
  const name = lib.requireName(body.name);
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  if (!/^[A-Z2-9]{6}$/.test(code)) throw new BadRequestError("Enter a six-character room code.");
  let response;
  $app.runInTransaction((tx) => {
    const records = tx.findRecordsByFilter("game_rooms", "code = {:code}", "", 1, 0, { code: code });
    if (!records.length) throw new NotFoundError("Room not found.");
    const record = records[0];
    if (Date.now() - record.getInt("touched") > 86400000) throw new NotFoundError("This room has expired.");
    const state = JSON.parse(record.getString("state"));
    const me = lib.addPlayer(state, name);
    record.set("state", JSON.stringify(state));
    record.set("touched", Date.now());
    tx.save(record);
    response = { token: me.token, room: lib.view(state, me, code) };
  });
  e.response.header().set("Cache-Control", "no-store");
  return e.json(200, response);
}, $apis.bodyLimit(4096));

routerAdd("POST", "/api/undercover/room/{code}", (e) => {
  const lib = require(`${__hooks}/game_lib.js`);
  const code = e.request.pathValue("code");
  const token = e.request.header.get("X-Player-Token");
  const body = e.requestInfo().body;
  let response;
  $app.runInTransaction((tx) => {
    const records = tx.findRecordsByFilter("game_rooms", "code = {:code}", "", 1, 0, { code: code });
    if (!records.length) throw new NotFoundError("Room not found.");
    const record = records[0];
    if (Date.now() - record.getInt("touched") > 86400000) throw new NotFoundError("This room has expired.");
    const state = JSON.parse(record.getString("state"));
    const me = lib.player(state, token);
    if (body.action !== "state") {
      lib.act(state, me, body);
      record.set("state", JSON.stringify(state));
      record.set("touched", Date.now());
      tx.save(record);
    }
    response = lib.view(state, me, code);
  });
  e.response.header().set("Cache-Control", "no-store");
  return e.json(200, response);
}, $apis.bodyLimit(4096));

// Readable player list for the superuser dashboard.
onRecordCreate((e) => {
  e.record.set("nicknames", JSON.parse(e.record.getString("state")).players.map((p) => p.name).join(", "));
  e.next();
}, "game_rooms");

onRecordUpdate((e) => {
  e.record.set("nicknames", JSON.parse(e.record.getString("state")).players.map((p) => p.name).join(", "));
  e.next();
}, "game_rooms");

cronAdd("expired_rooms", "0 * * * *", () => {
  $app.db().newQuery("DELETE FROM game_rooms WHERE touched < {:cutoff}").bind({ cutoff: Date.now() - 86400000 }).execute();
});
