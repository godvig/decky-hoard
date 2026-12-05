# CLAUDE.md

Instructions for AI coding assistants working in this repository. Hoard is built with AI
assistance; the architecture and the decisions are Adam Englund's, and `docs/decisions.md`
records them.

## What Hoard is

A Decky Loader plugin for SteamOS Gaming Mode about storage and library hygiene: how big each
game really is (mods included, non-Steam games too), what takes the space, and what can go.
A feature that answers none of those does not belong here.

## Commands

```
pnpm install                 # pnpm 9, lockfileVersion 9.0
pnpm lint && pnpm typecheck && pnpm test
python3 -m pytest -q tests   # backend, synthetic fixtures only
pnpm zip                     # build/Hoard.zip with a top-level Hoard/ folder
```

## Layout

- `main.py` Decky plugin class; `scanner.py`, `classify.py`, `cleanup.py` are pure modules.
- `src/index.tsx` wiring, `src/route.ts` the page route, `src/ui/` one file per area,
  `src/actions.ts` shared behaviour, `src/backend.ts` backend calls, `src/strings.ts` every string.
- `docs/TEST-MATRIX.md` manual checks in Gaming Mode, `docs/DEBUG-NOTES.md` how the game page
  patch was found.

## Rules

- No network access, no remote code, nothing downloaded or executed.
- Only `@decky/ui` components, everything reachable with a gamepad.
- Insert, never replace, on Steam's pages. If an anchor is missing, render nothing and log once.
  The Play/Install row must stay visible and focusable.
- `cleanup.py` is the only code that deletes anything. Its rules are at the top of the file and
  in the README: a dry run first, exact paths confirmed, a fresh check right before removal,
  never a symlink, nothing while a library is missing, every removal logged. Proton prefixes
  only with the user's switch on, one at a time. Game folders are never touched.
- Sizes: Steam's `SizeOnDisk` for the base game, folder walks only for mods and non-Steam games.
  Mods come from documented rules per game. Unknown is shown as unknown, never as zero.
- Scans must not block the event loop and must stop quickly on unload.
- Tests use invented games, sizes and appids. Never commit Steam IDs, usernames, avatars or
  real library data, in files or screenshots.
- Do not copy code from GPL plugins such as Storage Cleaner.

## Working with Adam

- Talk to Adam in Swedish. Everything in the repository is English.
- Work on a feature branch, show the diff before each commit, push only when asked.
- Adam is the author of every commit. No Co-Authored-By or session lines. Never rewrite
  published history.
- One commit per finished change, with a message that says why.
- Do not write `docs/decisions.md`. Offer options and a recommendation, and let Adam decide.
- Before anything hard to undo (settings keys, plugin name, file removal rules), stop and ask.
