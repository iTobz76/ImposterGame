# Undercover Word

An original social-deduction party game, inspired by the one-word imposter format. This first version is a website/PWA, with a separate PocketBase server in the same style as BuildPath. A native iPhone app is not included yet.

**Website: https://undercover-imposter.perthhomelab.dev**

## Play

- To see your card (in either mode), hold the card with your name on it and slide up. Let go and it covers itself again. With a keyboard, hold Space or Enter.
- Choose **Pass the device** for 3–20 people together. Add nicknames, then privately pass the device to reveal each card. Say clues aloud and vote together. Select the player who received the most votes; in a tie, give more clues.
- Choose **Play online** to create or join a room with a six-character code and a nickname. Every player uses their own device. This game does not provide voice chat: meet in person or use a separate call.
- The host opens voting after the clues. Everyone votes for another player. A tie means another clue round, then another vote. There are no eliminations.
- If the group votes for the wrong person, the imposter wins. If the group catches the imposter, they get one guess at the word. A correct guess wins for the imposter; otherwise the group wins. The host starts the next round.
- The host can enable or disable a category hint for the imposter. There is one imposter per round.

Online games need a connection. Pass-the-device games can run offline after the app has loaded and cached successfully over HTTPS (or localhost). The game must initially be visited online; offline installation and behaviour vary by browser. On iPhone, use Safari's Share menu > **Add to Home Screen**.

## Run it on an Ubuntu server

This is an early build. **Keep it on a trusted LAN for initial testing.** The Cloudflare setup below has not been verified.

1. On the **server**, install Git, and Docker if `docker compose version` or `docker buildx version` fails:

   ```bash
   sudo apt update
   sudo apt install -y git docker.io docker-compose-v2 docker-buildx
   ```

   If Docker was already installed from Docker's own repository, don't install `docker.io` over it.

2. Clone and start it:

   ```bash
   git clone https://github.com/iTobz76/ImposterGame.git ~/undercover
   cd ~/undercover/server
   sudo docker compose up -d --build
   sudo docker compose ps
   sudo docker compose logs --tail=50
   ```

   This uses port **8091**. If it is already in use, change the left side of `8091:8090` in `server/docker-compose.yml` before starting. Docker Compose with BuildKit is required to set the target architecture. The image downloads the pinned PocketBase release during build.

3. On a device connected to your LAN, open `http://YOUR_SERVER_LAN_IP:8091/`. Try a pass-the-device game and an online room with three browsers or devices. HTTP on a LAN is suitable only for this initial test: room tokens and game traffic are not encrypted, and offline installation requires HTTPS.

4. The PocketBase admin installer link appears in the startup logs. Open it **only on your trusted LAN** and create a superuser before exposing the service. Treat that link like a password; don't post or share the logs. Restrict access to `server/pb_data`, which contains room sessions and PocketBase settings. Do not copy it into a release ZIP.

To update later, back up `server/pb_data` first, then run `git pull` and `sudo docker compose up -d --build`. The website files are mounted live; hooks, migrations and Compose changes require a rebuild/restart. When changing the web shell, increment the cache name in `server/pb_public/sw.js`.

## Before making it public

The room code is a convenience, not strong access control. Anyone with the code can join a lobby. Players should only share it with people they trust. A player joining a room receives a private bearer token, so do not share screenshots or browser storage containing that token. Rooms expire 24 hours after their last state-changing action and are cleaned up hourly. The superuser dashboard shows each room's player nicknames in the `nicknames` column of `game_rooms`. The host's session is stored in the browser tab; closing the tab can lose host control. If a player disconnects, the host can end the round, return to the lobby, and remove them. There is currently no host transfer or session recovery across devices.

Do **not** expose this build publicly until all of these are configured and tested:

1. Put it behind HTTPS, for example a separate Cloudflare Tunnel hostname pointing to `http://YOUR_SERVER_LAN_IP:8091`. Keep the origin port inaccessible from the public internet.
2. Protect PocketBase's `/_/*` admin UI and `/api/collections/_superusers/*` with Cloudflare Access. Leave the game website and `/api/undercover/*` open to players. Verify both restrictions from outside your network and initialise the superuser first.
3. Configure and test rate limiting for room creation, joining, and game API traffic at the trusted edge or in PocketBase. Rate limits are **not configured by this project**. Check real-client-IP handling through the tunnel before relying on IP-based limits. The game has not had a production security audit.
4. Use only a single PocketBase instance with its own persistent `pb_data` volume. The game is designed for a small private group, not a high-availability or high-traffic service.

The server controls online roles and only sends a word to non-imposters until the result. This is a casual party game, not a cheat-proof system: someone can share a screen, share their token or join a room under another name. Pass-the-device play relies on players not inspecting the device or browser storage.

## Development and tests

PocketBase is pinned to 0.40.5. The frontend is vanilla HTML/CSS/JavaScript. The service worker never caches `/api/`. Online room state is kept in a locked PocketBase collection and changed in database transactions. The frontend polls while its tab is visible.

Run the integration suite in **Windows PowerShell** after downloading the official PocketBase 0.40.5 executable:

```powershell
$env:POCKETBASE_BIN = 'C:\path\to\pocketbase.exe'
node tests\integration.js
```

The test starts an isolated PocketBase instance and removes its temporary database when finished. It checks private role views, concurrent joins and votes, ties, final guesses, incorrect votes, host controls and collection access. No external API or real accounts are used.

## License

[MIT](LICENSE). The software is provided "as is", without warranty of any kind.
