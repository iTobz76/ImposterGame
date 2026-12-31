const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const words = [
  ["Pizza", "Food"], ["Pancake", "Food"], ["Avocado", "Food"], ["Popcorn", "Food"],
  ["Sushi", "Food"], ["Watermelon", "Food"], ["Honey", "Food"], ["Pretzel", "Food"],
  ["Dolphin", "Animal"], ["Kangaroo", "Animal"], ["Penguin", "Animal"], ["Octopus", "Animal"],
  ["Giraffe", "Animal"], ["Butterfly", "Animal"], ["Koala", "Animal"], ["Crocodile", "Animal"],
  ["Umbrella", "Object"], ["Toothbrush", "Object"], ["Backpack", "Object"], ["Telescope", "Object"],
  ["Bicycle", "Object"], ["Lantern", "Object"], ["Pillow", "Object"], ["Skateboard", "Object"],
  ["Beach", "Place"], ["Library", "Place"], ["Airport", "Place"], ["Museum", "Place"],
  ["Volcano", "Place"], ["Playground", "Place"], ["Desert", "Place"], ["Lighthouse", "Place"],
];

function randomIndex(max) {
  const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  // Rejection sampling avoids favouring particular indices.
  const limit = Math.floor(chars.length / max) * max;
  let value;
  do { value = chars.indexOf($security.randomStringWithAlphabet(1, chars)); } while (value >= limit);
  return value % max;
}

function requireName(value) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 20 || /[\x00-\x1f\x7f]/.test(value)) {
    throw new BadRequestError("Choose a nickname between 1 and 20 characters.");
  }
  return value.trim();
}

function player(state, token) {
  const found = state.players.find((p) => p.token === token);
  if (!found || typeof token !== "string" || !token) throw new ForbiddenError("Your player session is invalid.");
  return found;
}

function addPlayer(state, name) {
  if (state.phase !== "lobby") throw new BadRequestError("This round has already started.");
  if (state.players.length >= 20) throw new BadRequestError("This room is full.");
  if (state.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    throw new BadRequestError("That nickname is already in use.");
  }
  const p = { id: $security.randomString(16), token: $security.randomString(48), name: name };
  state.players.push(p);
  return p;
}

function view(state, me, code) {
  const out = {
    code: code, phase: state.phase, notice: state.notice || "", host: state.host === me.id,
    me: me.id, players: state.players.map((p) => ({ id: p.id, name: p.name })),
    voted: !!(state.votes && state.votes[me.id]),
    voteCount: state.votes ? Object.keys(state.votes).length : 0,
  };
  if (state.phase === "clues" || state.phase === "voting" || state.phase === "guess") {
    out.role = me.id === state.imposter ? "imposter" : "player";
    if (out.role === "player") out.word = state.word;
    else if (state.hints) out.hint = state.hint;
  }
  if (state.phase === "guess") out.guesser = state.imposter;
  if (state.phase === "result") {
    out.word = state.word;
    out.imposter = state.imposter;
    out.result = state.result;
    out.votedFor = state.votedFor;
    out.guess = state.guess || "";
  }
  return out;
}

function hostOnly(state, me) {
  if (state.host !== me.id) throw new ForbiddenError("Only the host can do that.");
}

function act(state, me, body) {
  switch (body.action) {
    case "start": {
      hostOnly(state, me);
      if (state.phase !== "lobby" && state.phase !== "result") throw new BadRequestError("Finish the current round first.");
      if (state.players.length < 3) throw new BadRequestError("At least 3 players are needed.");
      const selected = words[randomIndex(words.length)];
      state.word = selected[0];
      state.hint = selected[1];
      state.hints = body.hints === true;
      state.imposter = state.players[randomIndex(state.players.length)].id;
      state.phase = "clues";
      state.votes = {};
      state.notice = "";
      state.result = "";
      state.guess = "";
      state.votedFor = "";
      break;
    }
    case "vote-start":
      hostOnly(state, me);
      if (state.phase !== "clues") throw new BadRequestError("Voting cannot start now.");
      state.phase = "voting";
      state.votes = {};
      state.notice = "";
      break;
    case "vote": {
      if (state.phase !== "voting") throw new BadRequestError("Voting is not open.");
      if (state.votes[me.id]) throw new BadRequestError("You have already voted.");
      if (body.target === me.id || !state.players.some((p) => p.id === body.target)) throw new BadRequestError("Choose another player.");
      state.votes[me.id] = body.target;
      if (Object.keys(state.votes).length === state.players.length) {
        const counts = {};
        Object.keys(state.votes).forEach((id) => { const target = state.votes[id]; counts[target] = (counts[target] || 0) + 1; });
        const high = Math.max.apply(null, Object.keys(counts).map((id) => counts[id]));
        const winners = Object.keys(counts).filter((id) => counts[id] === high);
        if (winners.length !== 1) {
          state.phase = "clues";
          state.votes = {};
          state.notice = "It's a tie! Give more clues, then vote again.";
        } else {
          state.votedFor = winners[0];
          if (winners[0] === state.imposter) {
            state.phase = "guess";
          } else {
            state.phase = "result";
            state.result = "imposter";
          }
        }
      }
      break;
    }
    case "guess":
      if (state.phase !== "guess" || me.id !== state.imposter) throw new ForbiddenError("Only the caught imposter can guess.");
      if (typeof body.guess !== "string" || !body.guess.trim() || body.guess.length > 100) throw new BadRequestError("Enter your guess.");
      state.guess = body.guess.trim();
      state.result = state.guess.toLowerCase() === state.word.toLowerCase() ? "imposter" : "players";
      state.phase = "result";
      break;
    case "remove":
      hostOnly(state, me);
      if (state.phase !== "lobby") throw new BadRequestError("Players can only be removed in the lobby.");
      if (body.target === me.id || !state.players.some((p) => p.id === body.target)) throw new BadRequestError("Choose another player.");
      state.players = state.players.filter((p) => p.id !== body.target);
      break;
    case "lobby":
      hostOnly(state, me);
      state.phase = "lobby";
      state.votes = {};
      state.notice = "The host returned everyone to the lobby.";
      break;
    default:
      throw new BadRequestError("Unknown action.");
  }
}

module.exports = { alphabet, requireName, player, addPlayer, view, act };
