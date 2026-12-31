migrate((app) => {
  const rooms = app.findCollectionByNameOrId("game_rooms");
  rooms.fields.add(new TextField({ name: "nicknames", max: 1000 }));
  app.save(rooms);
}, (app) => {
  const rooms = app.findCollectionByNameOrId("game_rooms");
  rooms.fields.removeByName("nicknames");
  app.save(rooms);
});
