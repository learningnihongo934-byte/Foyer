# Foyer

One console-style launcher for every game on your Mac. It's laid out like a games console's home screen: the focused game's trailer plays behind it, with rows of your games below. You can drive all of it with a controller.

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

- Home screen in console style: hero trailers (from each game's Steam store page), Jump back in, Favorites, a row per store, Launchers, and News from your games
- Game pages with trailers, screenshots (lightbox), store description, patch notes and news, achievements, playtime and details
- Launch through the store app (keeps cloud saves and DRM) or start the game directly. Set the default, or override it per game.
- Playtime tracking for every game: Foyer watches the game's process. Foyer minimises while you play and comes back when the game closes.
- Favorites, collections, hide, custom cover art, search, sort and filters
- Full controller support:
  - **A** select, **B** back, **X** details, **Y** favorite, **Menu** options
  - **LB/RB** switch tabs, **LT/RT** page up and down
  - **View** search, **Guide** (or **View + Menu**) brings Foyer back
- Keyboard: arrow keys, Enter, Esc, `/` search, `F` favorite, `I` details, `M` options, `[` `]` switch tabs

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
