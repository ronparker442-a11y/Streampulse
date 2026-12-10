# StreamPulse

A Stremio-style hub: profiles, Discover, Library, Calendar and Addons.
Metadata comes from TMDB. Catalogs and streams come from addons that follow the Stremio addon protocol.

## Run locally
1. Install Node 18 or newer.
2. Get a free TMDB key at https://www.themoviedb.org/settings/api
3. `TMDB_API_KEY=your_key npm start` and open http://localhost:3000

## Deploy
Any Node host works (Render, Railway, Fly.io, a VPS). Set `TMDB_API_KEY` as an environment variable and use `npm start`.
No dependencies to install.

## How it works
- `server.js` serves `public/`, proxies TMDB so the key stays on the server, and proxies addon JSON requests (private network addresses are blocked).
- Profiles, libraries and installed addons are stored in the browser's localStorage.
- Streams: addon results with a direct http(s) URL can be played in the browser or opened. Torrent-only results can't play in a browser.
- The Settings page carries the TMDB attribution notice that their terms require.
