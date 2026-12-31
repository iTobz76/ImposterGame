migrate((app) => {
  const rooms = new Collection({
    name: "game_rooms",
    type: "base",
    fields: [
      { name: "code", type: "text", required: true, min: 6, max: 6 },
      { name: "state", type: "text", required: true, max: 50000 },
      { name: "touched", type: "number", required: true },
    ],
    indexes: ["CREATE UNIQUE INDEX idx_game_rooms_code ON game_rooms (code)"],
  });
  app.save(rooms);
}, (app) => {
  app.delete(app.findCollectionByNameOrId("game_rooms"));
});
