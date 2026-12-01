// The only bridge between the window and the app: a fixed list of calls.
"use strict";
const { contextBridge, ipcRenderer } = require("electron");

const call = name => (...args) => ipcRenderer.invoke(name, ...args);

contextBridge.exposeInMainWorld("api", {
  state: call("state"),
  setLang: call("set-lang"),
  setServer: call("set-server"),
  pairStart: call("pair-start"),
  pairPoll: call("pair-poll"),
  openSite: call("open-site"),
  openPairUrl: call("open-pair-url"),
  python: call("python"),
  installPythonTools: call("install-python-tools"),
  install: call("install"),
  syncNow: call("sync-now"),
  uninstall: call("uninstall"),
  disconnect: call("disconnect"),
  onProgress: fn => {
    const h = (_e, line) => fn(line);
    ipcRenderer.on("progress", h);
    return () => ipcRenderer.removeListener("progress", h);
  },
});
