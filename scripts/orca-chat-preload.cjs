// A stand-in for OrcaSlicer's window.orca bridge and the BREPcodeOrca plugin behind it.
// Records what the page sends in window.__sent and answers the way brepcode_orca.py does.
const handlers = [];
const sent = [];
const jobs = new Map();
window.__sent = sent;
window.__pluginOld = /oldplugin=1/.test(location.search);
const reply = (d) => setTimeout(() => handlers.forEach((h) => h(d)), 5);
window.orca = {
  onMessage: (fn) => handlers.push(fn),
  postMessage: (d) => {
    sent.push(d);
    if (window.__pluginOld) return;
    const r = (body) => reply({ type: "claude:reply", id: d.id, ...body });
    if (d.type === "claude:hello") r({ ok: true });
    else if (d.type === "claude:info") r({ ok: true, found: true, path: "C:\\fake\\claude.exe", version: null, probeLog: [] });
    else if (d.type === "claude:ask") { jobs.set(d.id, { polls: 0, test: d.test }); r({ ok: true, started: true }); }
    else if (d.type === "claude:poll") {
      const job = jobs.get(d.ask);
      if (!job) return r({ ok: false, done: true, error: "That message is no longer running in OrcaSlicer." });
      job.polls++;
      if (job.polls < 2) return r({ ok: true, done: false, note: "writing… 120 characters" });
      r({ ok: true, done: true, sessionId: "fake-session", costUsd: 0.001,
        text: job.test ? "OK" : "Here is a plain block.\n\n```js\nreturn cube([31, 17, 9]);\n```" });
    } else if (d.type === "brepcode:open") reply({ type: "opened", ok: true, url: d.url });
  },
};
