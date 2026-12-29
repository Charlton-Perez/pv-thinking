/* Loaded straight after ../pv-website/js/shell.js. The tools register themselves exactly as they do on the
   separate site; here they go into a lookup by id, and path.js mounts each one inside its step. */
(function () {
  'use strict';
  const tools = {};
  PVSite.registerTab = t => { tools[t.id] = t; };
  PVSite.tools = tools;
})();
