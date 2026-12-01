const { contextBridge, ipcRenderer } = require('electron');
const inv = (ch) => (...a) => ipcRenderer.invoke(ch, ...a);
const on = (ch) => (cb) => ipcRenderer.on(ch, (_e, ...a) => cb(...a));

contextBridge.exposeInMainWorld('foyer', {
  get: inv('library:get'), rescan: inv('library:rescan'),
  launch: inv('game:launch'), quit: inv('game:quit'), details: inv('game:details'), newsFeed: inv('news:feed'),
  setState: inv('state:set'), reveal: inv('game:reveal'), openUrl: inv('open:url'), openPath: inv('open:path'), openLauncher: inv('launcher:open'),
  setCover: inv('cover:set'), resetCover: inv('cover:reset'), addGame: inv('game:add'), removeGame: inv('game:remove'), renameGame: inv('game:rename'),
  pickFolder: inv('pick:folder'), pickApp: inv('pick:app'), summon: inv('window:summon'), fullscreen: inv('window:fullscreen'), minimize: inv('window:minimize'),
  onRunning: on('running'), onState: on('state'), onLibrary: on('library'), onMetaId: on('meta:id'), onMenu: on('menu'),
});
