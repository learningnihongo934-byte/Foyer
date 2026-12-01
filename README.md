# Foyer

One launcher for every game on your Mac, laid out like Playnite. **Desktop mode** has a sidebar, a Details / Grid / List library, filters and a big details panel. **Fullscreen mode** is a couch view with full-bleed art and a cover carousel, driven by a controller. Trailers play when you hover a game.

## What it finds

- **Steam** for Mac, plus Windows Steam inside CrossOver bottles, with playtime, last played and local achievements
- **Epic, GOG and Amazon** through Heroic, Epic Games Launcher for Mac, and Windows Epic and GOG Galaxy in bottles
- **Battle.net** for Mac and in bottles (read from the Agent's `product.db`)
- **Ubisoft Connect, EA app and HoYoPlay** inside CrossOver bottles
- **PlayCover** iOS games, Sikarugir/Wineskin wrappers, and game `.app`s in `/Applications` and `~/Applications`
- **Nintendo ROMs** from `~/Documents/My Games/ROMs`:
  - NES, SNES, Game Boy, GBC, GBA, N64 and DS play inside Foyer (EmulatorJS)
  - GameCube and Wii open in Dolphin
  - Switch opens in Ryujinx (the Ryubing build)
- Anything else you add by hand

Only installed games are shown. Foyer reads local files, so there's nothing to sign into and it needs no API keys.

## Features

- Desktop mode: Details, Grid and List views, grouping by store or last played, sorting, a filter panel (stores, Nintendo systems, collections, favorites), and search
- Details panel: hover the artwork (or a cover in Grid) and the trailer plays; also screenshots in a lightbox, store description, patch notes and news, achievements, playtime and details
- Games installed several ways (for example Heroic and two CrossOver bottles) show once, with a Play with… menu
- Fullscreen mode (F11, or View on a controller): category tabs, a cover carousel, background art and trailers
- Launch through the store app (keeps cloud saves and DRM) or start the game directly. Set the default, or override it per game.
- Playtime tracking for every game: Foyer watches the game's process. Foyer minimises while you play and comes back when the game closes.
- Favorites, collections, hide, custom cover art, search, sort and filters
- Full controller support:
  - **A** select, **B** back, **X** details, **Y** favorite, **Menu** options
  - **LB/RB** switch view or category, **View** switches between Desktop and Fullscreen
  - **Guide** (or **View + Menu**) brings Foyer back
- Keyboard: arrow keys, Enter plays, Esc, `/` search, `F` favorite, `M` options, `[` `]` switch views, F11 for Fullscreen mode

Art and trailers come from Steam's public store pages, Heroic's cached store art, app icons, and libretro-thumbnails for ROMs.

## Build

```bash
./build.sh            # dist.noindex/mac-arm64/Foyer.app
./build.sh install    # build, copy to /Applications, open
./build.sh dev        # run from source
./build.sh scan       # print every game and launcher Foyer finds, then quit
./build.sh dmg        # also make a DMG
```

Data (favorites, playtime, cover art, metadata cache) lives in `~/Library/Application Support/Foyer`.

Made by **Virat Reddy Kaukuntla** ([@learningnihongo934-byte](https://github.com/learningnihongo934-byte)).
