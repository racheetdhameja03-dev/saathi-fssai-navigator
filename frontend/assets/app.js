/* Saathi frontend — vanilla JS, talks to the FastAPI backend. */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const TIER = { registration: "Registration", state_licence: "State Licence", central_licence: "Central Licence" };
  const TIER_FORM = { registration: "Form A", state_licence: "Form B", central_licence: "Form B" };
  const EV = { provided: "Provided", missing: "Missing", not_met: "Not met", met: "Met", pending: "Pending", na: "—" };
  const ESC_KIND = {
    authority_clarification: ["Ask the Licensing Authority", "var(--violet)"],
    expert_review: ["Food-regulatory expert", "var(--amber)"],
    resolve_with_owner: ["Owner must confirm", "var(--red)"],
    out_of_scope: ["Out of scope · human", "var(--gray)"],
    assumption: ["Assumption to confirm", "var(--amber)"],
  };

  // Scripted owner lines for the demo (fictional business: Annapurna Foods, Jaipur).
  const DEMO = [
    { say: "Namaste. Main Jaipur mein achaar aur namkeen ki ek chhoti unit akeli chalati hoon. Saal ka turnover lagbhag ek crore chaalees lakh hai.", conf: 0.92, hint: "Owner describes the business by voice" },
    { upload: "SAMPLE_ITR_acknowledgement_FICTIONAL.txt", type: "itr", hint: "Uploads ITR — it disagrees with what she said" },
    { say: "Haan, 1.62 hi sahi hai. Diwali ka bada order bhool gayi thi.", conf: 0.9, hint: "Confirms the ITR figure → pathway changes" },
    { say: "Paani masale mein daalte hain. Industrial area nahi hai. Rent agreement nahi hai, jagah sasur ji ke naam pe hai.", conf: 0.88, hint: "Missing documents" },
    { say: "Aur hum Amazon pe bhi achaar bechte hain.", conf: 0.9, hint: "Ambiguous rule → unresolved" },
    { say: "Production mera bhatija dekhta hai. Woh bee com hai, food wali koi degree nahi.", conf: 0.55, noisy: true, hint: "Noisy kitchen audio, low confidence" },
    { say: "Haan ji, sahi hai.", conf: 0.9, hint: "Confirms the read-back" },
    { say: "Also, GST registration bhi karna padega kya?", conf: 0.9, hint: "Out-of-scope question" },
    { say: "Agle mahine hum ek ashwagandha wala health mix bhi launch karna chahte hain.", conf: 0.9, hint: "Special product → human expert" },
    { say: "Theek hai, ab mujhe poora summary de dijiye.", conf: 0.9, hint: "Decision pack" },
  ];

  let S = null;          // latest session view
  let sid = localStorage.getItem("saathi.sid");
  let demoIdx = +(localStorage.getItem("saathi.demo") || 0);
  let busy = false;
  let lastReqIds = new Set();
  let tab = "checklist";

  // ------------------------------------------------------------- API
  async function api(path, opts = {}) {
    const r = await fetch(path, { headers: opts.body && !(opts.body instanceof FormData) ? { "Content-Type": "application/json" } : {}, ...opts });
    if (!r.ok) throw new Error((await r.text()) || r.statusText);
    return r.json();
  }
  async function newSession() {
    S = await api("/api/sessions", { method: "POST" });
    sid = S.id; localStorage.setItem("saathi.sid", sid);
    demoIdx = 0; localStorage.setItem("saathi.demo", 0);
    $("#log").innerHTML = ""; lastReqIds = new Set();
    render(S, true);
  }
  async function boot() {
    try {
      $$("#doc-type").forEach(async (sel) => {
        const types = await api("/api/doc-types");
        sel.innerHTML = Object.entries(types).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
      });
      if (sid) {
        try { S = await api(`/api/sessions/${sid}`); render(S, true); return; } catch { /* fall through */ }
      }
      await newSession();
    } catch (e) { toast("Backend not reachable", "Start the server: uvicorn app.main:app"); console.error(e); }
  }

  async function send(text, meta = {}) {
    if (busy || !text.trim()) return;
    busy = true; orb.mode = "thinking"; setOrbState("Thinking…");
    appendUser({ text, asr_conf: meta.conf, noisy: meta.noisy, pendingEcho: true });
    try {
      const v = await api(`/api/sessions/${sid}/message`, { method: "POST", body: JSON.stringify({ text, lang: $("#lang").value, asr_confidence: meta.conf ?? null, noisy: !!meta.noisy }) });
      $(".msg.pending-echo")?.remove();
      await apply(v);
    } catch (e) { toast("Request failed", e.message); $(".msg.pending-echo")?.classList.remove("pending-echo"); }
    busy = false;
  }

  async function uploadBlob(blob, name, type) {
    if (busy) return;
    busy = true; orb.mode = "thinking"; setOrbState("Reading document…");
    const fd = new FormData(); fd.append("doc_type", type); fd.append("file", blob, name);
    try { await apply(await api(`/api/sessions/${sid}/document`, { method: "POST", body: fd })); }
    catch (e) { toast("Upload failed", e.message); }
    busy = false;
  }

  async function apply(v) {
    const prevLen = S ? S.transcript.length : 0;
    S = v;
    const fresh = v.transcript.slice(prevLen);
    for (const t of fresh) {
      if (t.role === "user") appendUser(t);
      else await appendBot(t);
    }
    render(v);
    if (v.event && v.event.type === "pathway_changed") reveal(v.event);
  }

  // ------------------------------------------------------------- transcript
  function appendUser(t) {
    const el = document.createElement("div");
    el.className = "msg msg--user" + (t.pendingEcho ? " pending-echo" : "");
    let body;
    if (t.doc) {
      const ex = Object.entries(t.extract || {}).map(([k, v]) => `${k === "turnover_inr" ? "Turnover" : k}: <b>${esc(v)}</b>`).join(" · ");
      body = `<div class="doc"><div class="doc__ico">${esc((t.doc.split(".").pop() || "").toUpperCase())}</div><div><div>${esc(t.doc_label)}</div><div class="doc__x">${ex ? "Read: " + ex : "Received · not verified"}</div></div></div>`;
    } else {
      let txt = esc(t.text);
      for (const [a, b] of t.fixes || []) txt = txt.replace(new RegExp(a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), `<span class="fix">${esc(a)}</span> <span class="fixed">${esc(b)}</span>`);
      body = txt;
    }
    const tags = [];
    if (t.doc) tags.push(`<span class="tag tag--ok">DOC</span>`);
    else tags.push(`<span class="tag">VOICE · UNVERIFIED</span>`);
    if (t.asr_conf != null) tags.push(`<span class="tag ${t.asr_conf < 0.7 ? "tag--bad" : ""}">ASR ${Math.round(t.asr_conf * 100)}%</span>`);
    if (t.noisy) tags.push(`<span class="tag tag--warn">NOISY</span>`);
    if (t.refused) tags.push(`<span class="tag tag--bad">OUT OF SCOPE</span>`);
    el.innerHTML = `<div class="msg__who">${tags.join("")}<b>Owner</b></div><div class="msg__body">${body}</div>`;
    $("#log").appendChild(el); scrollLog();
  }

  async function appendBot(t, instant = false) {
    const el = document.createElement("div");
    el.className = "msg msg--bot";
    el.innerHTML = `<div class="msg__who"><span class="brand__orb" style="width:12px;height:12px"></span><b>Saathi</b></div><div class="msg__body"></div><div class="msg__gloss"></div><div class="msg__cites"></div>`;
    $("#log").appendChild(el);
    const body = $(".msg__body", el);
    orb.mode = "speaking"; setOrbState("Speaking");
    speak(t.text);
    if (instant) body.textContent = t.text;
    else {
      const words = t.text.split(" ");
      for (let i = 0; i < words.length; i++) {
        body.textContent += (i ? " " : "") + words[i];
        if (i % 3 === 0) { scrollLog(); await sleep(18); }
      }
    }
    $(".msg__gloss", el).textContent = t.gloss || "";
    $(".msg__cites", el).innerHTML = (t.cites || []).map((c) => `<button class="cite" data-src="${esc(c)}">${esc(c)}</button>`).join("");
    scrollLog();
    orb.mode = "idle"; setOrbState(S && S.pending ? "Waiting for your answer" : "Listening when you are");
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const scrollLog = () => { const l = $("#log"); l.scrollTop = l.scrollHeight; };

  // ------------------------------------------------------------- render workspace
  function render(v, full = false) {
    if (full) {
      $("#log").innerHTML = "";
      v.transcript.forEach((t) => (t.role === "user" ? appendUser(t) : appendBot(t, true)));
    }
    const facts = Object.fromEntries(v.facts.map((f) => [f.name, f]));
    const kinds = facts.kinds_of_business?.value?.replace(/\s*\([^)]*\)/g, "");
    $("#crumb-biz").textContent = kinds ? `${kinds} · fictional MSME` : "Untitled business";

    // verdict
    const conflict = v.pending && v.pending.kind === "conflict";
    const pill = $("#v-state");
    if (conflict) { pill.dataset.s = "hold"; pill.textContent = "On hold · contradiction"; }
    else if (!v.pathway) { pill.dataset.s = ""; pill.textContent = "Undetermined"; }
    else if (v.provisional) { pill.dataset.s = "provisional"; pill.textContent = "Provisional"; }
    else { pill.dataset.s = "determined"; pill.textContent = "Determined by rules"; }

    if (conflict) {
      const c = v.pending.candidates;
      $("#v-title").innerHTML = `Which turnover is right?`;
      $("#v-why").textContent = `Voice says ${fmt(c[0].value)}, the document says ${fmt(c[1].value)}. Saathi won't fix a pathway on contradictory facts.`;
    } else if (v.pathway) {
      $("#v-title").innerHTML = `${TIER[v.pathway]} <small>${TIER_FORM[v.pathway]}${v.fee_per_year ? ` · ₹${v.fee_per_year.toLocaleString("en-IN")}/yr` : ""}</small>`;
      const t = facts.turnover_inr;
      const why = [];
      if (t && t.value) why.push(`Turnover ${t.value} (${t.status}${t.source ? ", " + t.source : ""})`);
      if (kinds) why.push(kinds);
      if (v.provisional) why.push(...(v.provisional_reasons || []));
      $("#v-why").textContent = why.join(" · ");
    } else {
      $("#v-title").textContent = "Waiting for business facts";
      $("#v-why").textContent = "Tell Saathi what you make and your annual turnover.";
    }
    $$(".track__seg").forEach((s) => {
      s.classList.toggle("is-on", s.dataset.tier === v.pathway && !conflict);
      s.classList.toggle("is-alt", s.dataset.tier === v.alternative_pathway);
    });
    const raw = rawTurnover(v);
    const mk = $("#track-marker");
    if (raw && !conflict) { mk.hidden = false; mk.style.left = trackPos(raw) + "%"; $("#track-val").textContent = fmt(raw); }
    else mk.hidden = true;

    const known = !!kinds;
    const unres = known ? v.requirements.filter((r) => r.status === "unresolved").length : 0;
    setKpi("#k-block", v.blockers.length, "bad");
    setKpi("#k-unres", unres, "warn");
    setKpi("#k-esc", v.escalations.length, "warn");
    $("#k-fee").textContent = v.fee_per_year ? "₹" + v.fee_per_year.toLocaleString("en-IN") : "—";

    renderChecklist(v); renderProfile(v); renderFlags(v); renderEvidence(v);
    $("#cnt-checklist").textContent = v.blockers.length || "";
    $("#cnt-flags").textContent = v.escalations.length || "";
    $("#cnt-profile").textContent = v.facts.filter((f) => f.status !== "unknown").length || "";

    // metrics
    renderMetrics(v);
    const packUrl = `/api/sessions/${v.id}/pack`;
    $("#dl-pack").href = packUrl; $("#pack-open").href = packUrl;
    if (tab === "pack") $("#pack-frame").src = packUrl + "?t=" + Date.now();

    // demo
    const next = DEMO[demoIdx];
    $("#demo-next").disabled = !next;
    $("#demo-hint").textContent = next ? `${demoIdx + 1}/${DEMO.length} · ${next.hint}` : "Demo complete — open the decision pack";
    if (v.pending && v.pending.kind === "confirm_asr") setOrbState("Please confirm what I heard");
  }

  function renderMetrics(v) {
    const m = v.metrics, ms = (x) => (x == null ? "—" : x >= 1000 ? (x / 1000).toFixed(1) + "s" : x + "ms");
    $("#m-turns").textContent = m.turns;
    $("#m-lat").textContent = m.e2e_n ? ms(m.e2e_ms) : ms(m.median_ms);
    $("#m-lat").previousElementSibling.textContent = m.e2e_n ? "Voice e2e" : "Logic";
    $("#m-cost").textContent = "₹" + (+m.cost_inr).toFixed(2);
    $("#m-ext").innerHTML = [
      `Extract · ${esc(m.extractor || "—")}`,
      `STT · ${m.stt_engine ? esc(m.stt_engine) + " · " + ms(m.stt_ms) : "browser / typed"}`,
      `TTS · ${m.tts_engine ? esc(m.tts_engine) + " · " + ms(m.tts_ms) : "browser / off"}`,
    ].join("<br>");
  }
  function setKpi(sel, n, cls) { const el = $(sel); el.textContent = n; el.className = n ? cls : ""; }
  function rawTurnover(v) {
    const p = v.pending;
    if (p && p.kind === "conflict") return null;
    const f = v.facts.find((f) => f.name === "turnover_inr");
    if (!f || !f.value) return null;
    const m = /₹([\d.]+)\s*(crore|lakh)/.exec(f.value);
    return m ? +m[1] * (m[2] === "crore" ? 1e7 : 1e5) : null;
  }
  function trackPos(t) {      // piecewise scale across the three segments (widths 1 : 1.15 : 1)
    const w = [1, 1.15, 1], tot = 3.15, a = (w[0] / tot) * 100, b = (w[1] / tot) * 100, c = (w[2] / tot) * 100;
    if (t <= 1.5e7) return Math.max(2, (t / 1.5e7) * a);
    if (t <= 5e8) return a + (Math.log(t / 1.5e7) / Math.log(5e8 / 1.5e7)) * b;
    return Math.min(98, a + b + Math.min(1, Math.log10(t / 5e8)) * c);
  }
  const fmt = (n) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2).replace(/\.?0+$/, "")} Cr` : `₹${(n / 1e5).toFixed(1).replace(/\.0$/, "")} L`);

  function renderChecklist(v) {
    const known = v.facts.some((f) => f.name === "kinds_of_business" && f.status !== "unknown");
    if (!known) {
      $("#checklist").innerHTML = `<div class="empty">The checklist appears once Saathi knows what your business does. Every item will cite the clause it comes from.</div>`;
      return;
    }
    const groups = [
      ["Blocking", v.requirements.filter((r) => v.blockers.includes(r.id))],
      ["Unresolved", v.requirements.filter((r) => r.status === "unresolved" && !v.blockers.includes(r.id))],
      ["Done or optional", v.requirements.filter((r) => !v.blockers.includes(r.id) && r.status !== "unresolved" && r.status !== "inapplicable")],
      ["Not applicable", v.requirements.filter((r) => r.status === "inapplicable")],
    ];
    const ids = new Set(v.blockers);
    $("#checklist").innerHTML = groups.filter(([, rs]) => rs.length).map(([g, rs]) =>
      `<div class="group">${g} · ${rs.length}</div>` + rs.map((r) => `
        <div class="row ${r.status === "inapplicable" ? "dim" : ""} ${ids.has(r.id) && !lastReqIds.has(r.id) && lastReqIds.size ? "is-new" : ""}">
          <i class="si si--${r.status}" title="${r.status}"></i>
          <div><div class="row__t">${esc(r.name)}</div><div class="row__s">${esc(r.clause)}<button class="cite" data-src="${esc(r.source)}">${esc(r.source)}</button></div></div>
          <span class="ev ev--${r.evidence}">${EV[r.evidence]}</span>
        </div>`).join("")).join("") || `<div class="empty">No requirements yet.</div>`;
    lastReqIds = ids.size ? ids : new Set(["_"]);
  }

  function renderProfile(v) {
    $("#profile").innerHTML = v.facts.map((f) => `
      <div class="row">
        <i class="si si--${f.status === "confirmed" ? "applicable" : f.status === "provisional" ? "conditional" : f.status === "conflict" ? "unresolved" : "inapplicable"}"></i>
        <div><div class="row__t">${esc(f.label)}</div><div class="row__s">${f.source ? esc(f.source) : "not provided yet"}${f.history > 1 ? ` · changed ${f.history - 1}×` : ""}</div></div>
        <div style="text-align:right"><span class="prov prov--${f.status}">${f.status}</span><span class="val ${f.value ? "" : "val--empty"}">${esc(f.value || "—")}</span></div>
      </div>`).join("");
    $("#docs").innerHTML = v.documents.length ? v.documents.map((d) => `
      <div class="row"><i class="si si--applicable"></i><div><div class="row__t">${esc(d.name)}</div><div class="row__s">${esc(d.type)} · turn ${d.turn} · content not verified</div></div><span class="ev ev--provided">Received</span></div>`).join("")
      : `<div class="empty">No documents yet. Use the paperclip to upload (fictional documents only).</div>`;
  }

  function renderFlags(v) {
    const items = v.escalations.map((e) => {
      const [k, c] = ESC_KIND[e.kind] || [e.kind, "var(--violet)"];
      return `<div class="flag" style="--c:${c}"><div class="flag__k">${esc(k)}</div><div class="flag__t">${esc(e.id.replace(/_/g, " "))}</div><div class="flag__d">${esc(e.reason)}</div>
        ${e.source ? `<div class="msg__cites"><button class="cite" data-src="${esc(e.source.id)}">${esc(e.source.id)} · ${esc(e.source.clause)}</button></div>` : ""}</div>`;
    });
    for (const a of v.assumptions || []) items.push(`<div class="flag" style="--c:var(--amber)"><div class="flag__k">Assumption</div><div class="flag__d">${esc(typeof a === "string" ? a : a.text || JSON.stringify(a))}</div></div>`);
    $("#flags").innerHTML = items.join("") || `<div class="empty">No exceptions. Escalations are raised by fixed rules — the AI never decides them.</div>`;
  }

  function renderEvidence(v) {
    $("#sources").innerHTML = Object.entries(v.sources).map(([id, s]) => `
      <div class="src" id="src-${id}"><div class="src__id">${id}</div><div class="src__t">${esc(s.title)}</div>
      <div class="src__v">${esc(s.issuer || "")} · dated ${esc(s.dated || "")}${s.version ? " · " + esc(s.version) : ""}${s.effective ? " · effective " + esc(s.effective) : ""}</div>
      ${s.key_text ? `<div class="src__q">“${esc(s.key_text.slice(0, 220))}${s.key_text.length > 220 ? "…" : ""}”</div>` : ""}
      ${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">Official PDF ↗</a>` : ""}</div>`).join("");
    $("#trace").innerHTML = (v.trace || []).map((t) =>
      `<span class="k-${t.kind}">${t.kind.padEnd(6)}</span> ${esc(t.rule)} → ${esc(t.result)}${t.source ? ` <span class="src-ref">[${esc(t.source)} · ${esc(t.clause || "")}]</span>` : ""}`).join("\n") || "No rules fired yet.";
  }

  // ------------------------------------------------------------- reveal
  function reveal(ev) {
    const r = $("#reveal");
    $("#rv-old").textContent = TIER[ev.from];
    $("#rv-new").textContent = TIER[ev.to];
    $("#rv-why").textContent = ev.reason.en;
    r.hidden = false;
    // restart animations
    $$(".reveal__inner > *", r).forEach((n) => { n.style.animation = "none"; void n.offsetWidth; n.style.animation = ""; });
    const close = () => { r.hidden = true; $("#verdict").classList.remove("flash"); void $("#verdict").offsetWidth; $("#verdict").classList.add("flash"); document.removeEventListener("keydown", close, true); };
    r.onclick = close;
    setTimeout(() => document.addEventListener("keydown", close, true), 300);
  }

  // ------------------------------------------------------------- tabs, cites
  function setTab(t) {
    tab = t;
    $$(".nav-i").forEach((b) => b.classList.toggle("is-on", b.dataset.tab === t));
    $$(".panel").forEach((p) => (p.hidden = p.id !== "tab-" + t));
    if (t === "pack" && S) $("#pack-frame").src = `/api/sessions/${S.id}/pack?t=${Date.now()}`;
  }
  $$(".nav-i").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
  document.addEventListener("click", (e) => {
    const c = e.target.closest(".cite");
    if (!c) return;
    setTab("evidence");
    const el = $("#src-" + c.dataset.src);
    if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.classList.add("hl"); setTimeout(() => el.classList.remove("hl"), 1600); }
  });

  // ------------------------------------------------------------- composer
  $("#composer").addEventListener("submit", (e) => {
    e.preventDefault();
    const i = $("#composer-input"); const t = i.value; i.value = "";
    send(t, { conf: null });
  });
  $("#demo-next").addEventListener("click", runDemo);
  async function runDemo() {
    const step = DEMO[demoIdx];
    if (!step || busy) return;
    demoIdx++; localStorage.setItem("saathi.demo", demoIdx);
    if (step.upload) {
      const blob = await (await fetch("/api/demo/" + step.upload)).blob();
      await uploadBlob(blob, step.upload, step.type);
    } else {
      if (step.noisy) { orb.noise = 1; setOrbState("Noisy audio · kitchen"); await sleep(900); orb.noise = 0; }
      await send(step.say, { conf: step.conf, noisy: step.noisy });
    }
  }
  $("#new-session").addEventListener("click", newSession);
  $("#gloss-toggle").addEventListener("change", (e) => document.body.classList.toggle("no-gloss", !e.target.checked));

  // upload popover
  const pop = $("#upload-pop");
  $("#attach").addEventListener("click", () => (pop.hidden = !pop.hidden));
  $("#doc-send").addEventListener("click", async () => {
    const f = $("#doc-file").files[0];
    if (!f) return toast("Choose a file", "PDF or .txt, fictional documents only.");
    pop.hidden = true; await uploadBlob(f, f.name, $("#doc-type").value);
  });
  $("#use-sample").addEventListener("click", async () => {
    pop.hidden = true;
    const n = "SAMPLE_ITR_acknowledgement_FICTIONAL.txt";
    await uploadBlob(await (await fetch("/api/demo/" + n)).blob(), n, "itr");
  });

  // keyboard
  document.addEventListener("keydown", (e) => {
    if (!$("#reveal").hidden) return;
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if (e.key === "Escape") { pop.hidden = true; document.activeElement.blur(); return; }
    if (typing) return;
    if (/^[1-5]$/.test(e.key)) setTab(["checklist", "profile", "flags", "evidence", "pack"][+e.key - 1]);
    else if (e.key.toLowerCase() === "n") runDemo();
    else if (e.key === " ") { e.preventDefault(); toggleMic(); }
    else if (e.key === "/") { e.preventDefault(); $("#composer-input").focus(); }
  });

  // ------------------------------------------------------------- speech
  // Sarvam (server-side) when the backend has a key; otherwise the browser's own engines.
  let SPEECH = { stt: "browser", tts: "browser", max_seconds: 30 };
  api("/api/speech/status").then((s) => { SPEECH = s; renderSpeechBadge(); }).catch(() => {});
  function renderSpeechBadge() {
    const b = $("#speech-badge"); if (!b) return;
    b.textContent = SPEECH.stt === "sarvam" ? `Voice · Sarvam ${SPEECH.stt_model} + ${SPEECH.tts_model}` : "Voice · browser fallback (no Sarvam key)";
    b.dataset.on = SPEECH.stt === "sarvam" ? "1" : "";
  }

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, recorder = null, micStream = null, analyser = null, audioCtx = null;
  function ctx() { audioCtx = audioCtx || new AudioContext(); return audioCtx; }

  function toggleMic() {
    if (busy && !recorder && !rec) return;
    return SPEECH.stt === "sarvam" ? toggleSarvamMic() : toggleBrowserMic();
  }

  async function toggleSarvamMic() {
    if (recorder) { recorder.stop(); return; }
    stopPlayback();
    try { micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { return toast("Microphone blocked", "Allow microphone access, or type instead."); }
    const src = ctx().createMediaStreamSource(micStream);
    analyser = ctx().createAnalyser(); analyser.fftSize = 256; src.connect(analyser);
    const type = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t)) || "";
    recorder = new MediaRecorder(micStream, type ? { mimeType: type } : undefined);
    const chunks = []; const t0 = performance.now();
    const limit = (SPEECH.max_seconds - 2) * 1000;
    const tick = setInterval(() => {
      const left = Math.max(0, Math.ceil((limit - (performance.now() - t0)) / 1000));
      $("#live").textContent = `Recording · tap to stop · ${left}s left`;
      if (performance.now() - t0 >= limit) recorder?.stop();
    }, 250);
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = async () => {
      clearInterval(tick);
      const dur = Math.round(performance.now() - t0);
      micStream.getTracks().forEach((t) => t.stop()); micStream = null; analyser = null; recorder = null;
      $("#mic").classList.remove("is-live"); $("#live").textContent = "";
      if (dur < 400) { orb.mode = "idle"; return setOrbState("Too short — hold for a sentence"); }
      const blob = new Blob(chunks, { type: type || "audio/webm" });
      const ext = /mp4/.test(type) ? "m4a" : /ogg/.test(type) ? "ogg" : "webm";
      const fd = new FormData(); fd.append("audio", blob, "speech." + ext); fd.append("lang", $("#lang").selectedOptions[0].dataset.sarvam || "unknown"); fd.append("duration_ms", dur);
      busy = true; orb.mode = "thinking"; setOrbState("Transcribing with Sarvam…");
      try { await apply(await api(`/api/sessions/${sid}/voice`, { method: "POST", body: fd })); }
      catch (e) { orb.mode = "idle"; setOrbState("Didn't catch that"); toast("Speech failed", e.message.slice(0, 160)); }
      busy = false;
    };
    recorder.start(250);
    $("#mic").classList.add("is-live"); orb.mode = "listening"; setOrbState("Listening · Sarvam");
  }

  function toggleBrowserMic() {
    if (rec) { rec.stop(); return; }
    if (!SR) return toast("Speech recognition unavailable", "No Sarvam key on the server and this browser has no Web Speech API. Type instead.");
    rec = new SR(); rec.lang = $("#lang").value; rec.interimResults = true; rec.maxAlternatives = 1;
    let finalText = "", conf = null;
    rec.onresult = (e) => {
      let interim = "";
      for (const r of e.results) { if (r.isFinal) { finalText = r[0].transcript; conf = r[0].confidence || null; } else interim += r[0].transcript; }
      $("#live").textContent = interim || finalText;
    };
    rec.onerror = (e) => toast("Mic error", e.error);
    rec.onend = () => {
      $("#mic").classList.remove("is-live"); rec = null; stopLevel(); $("#live").textContent = "";
      orb.mode = "idle";
      if (finalText) send(finalText, { conf });
      else setOrbState("Didn't catch that");
    };
    rec.start(); $("#mic").classList.add("is-live"); orb.mode = "listening"; setOrbState("Listening · browser");
    startLevel();
  }
  async function startLevel() {
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const src = ctx().createMediaStreamSource(micStream);
      analyser = ctx().createAnalyser(); analyser.fftSize = 256; src.connect(analyser);
    } catch { analyser = null; }
  }
  function stopLevel() { micStream?.getTracks().forEach((t) => t.stop()); micStream = null; analyser = null; }
  $("#mic").addEventListener("click", toggleMic);
  $("#orb").addEventListener("click", toggleMic);

  let player = null;
  function stopPlayback() { if (player) { player.pause(); player = null; } window.speechSynthesis?.cancel(); }
  async function speak(text) {
    if (!$("#tts-toggle").checked) return;
    stopPlayback();
    if (SPEECH.tts === "sarvam") {
      try {
        const r = await fetch(`/api/sessions/${sid}/tts`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, lang: "hi-IN" }) });
        if (!r.ok) throw new Error(await r.text());
        const url = URL.createObjectURL(await r.blob());
        player = new Audio(url);
        const src = ctx().createMediaElementSource(player);
        analyser = ctx().createAnalyser(); analyser.fftSize = 256; src.connect(analyser); analyser.connect(ctx().destination);
        orb.mode = "speaking"; setOrbState("Speaking · Sarvam Bulbul");
        player.onended = () => { analyser = null; orb.mode = "idle"; setOrbState("Your turn"); URL.revokeObjectURL(url); refreshMetrics(); };
        await ctx().resume(); await player.play();
        return;
      } catch (e) { toast("Sarvam TTS failed — using browser voice", String(e.message || e).slice(0, 140)); }
    }
    if (!window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text);
    const v = speechSynthesis.getVoices().find((v) => /hi-IN/i.test(v.lang)) || speechSynthesis.getVoices().find((v) => /en-IN/i.test(v.lang));
    if (v) u.voice = v; u.lang = v?.lang || "hi-IN"; u.rate = 1.02;
    speechSynthesis.speak(u);
  }
  async function refreshMetrics() { try { const v = await api(`/api/sessions/${sid}`); S = v; renderMetrics(v); } catch {} }

  function setOrbState(t) { $("#orb-state").textContent = t; }

  // ------------------------------------------------------------- orb (canvas)
  const orb = { mode: "idle", noise: 0, level: 0 };
  (function orbLoop() {
    const cv = $("#orb"), ctx = cv.getContext("2d");
    const W = cv.width, H = cv.height, cx = W / 2, cy = H / 2;
    const buf = new Uint8Array(128);
    let t = 0, lvl = 0;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    function frame() {
      t += reduce ? 0.002 : 0.012;
      let target = { idle: 0.08, listening: 0.25, thinking: 0.18, speaking: 0.35 }[orb.mode] || 0.08;
      if (analyser) { analyser.getByteTimeDomainData(buf); let m = 0; for (const b of buf) m = Math.max(m, Math.abs(b - 128)); target = Math.min(1, 0.15 + m / 50); }
      if (orb.mode === "speaking") target += Math.abs(Math.sin(t * 9)) * 0.25;
      if (orb.noise) target = 0.4 + Math.random() * 0.5;
      lvl += (target - lvl) * 0.12;
      ctx.clearRect(0, 0, W, H);
      const R = W * 0.3 * (1 + lvl * 0.12);

      // outer glow
      const g0 = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 1.65);
      g0.addColorStop(0, `rgba(124,116,255,${0.28 + lvl * 0.3})`); g0.addColorStop(1, "rgba(124,116,255,0)");
      ctx.fillStyle = g0; ctx.beginPath(); ctx.arc(cx, cy, R * 1.65, 0, Math.PI * 2); ctx.fill();

      // blob
      ctx.save();
      ctx.beginPath();
      const N = 96;
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2;
        const d = Math.sin(a * 3 + t * 2) * 0.035 + Math.sin(a * 5 - t * 2.6) * 0.025 + Math.sin(a * 2 + t * 1.3) * 0.03;
        const r = R * (1 + d * (0.6 + lvl * 2.2));
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath(); ctx.clip();
      // base
      const g1 = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      g1.addColorStop(0, "#c6c1ff"); g1.addColorStop(0.5, "#6d64f5"); g1.addColorStop(1, "#0d9488");
      ctx.fillStyle = g1; ctx.fillRect(cx - R * 1.5, cy - R * 1.5, R * 3, R * 3);
      // swirling colour fields
      const blobs = [["#2dd4bf", 0.9, 1.1], ["#a78bfa", 1.4, 0.7], ["#f0abfc", 0.6, 1.7], ["#ffffff", 1.9, 0.5]];
      ctx.globalCompositeOperation = "soft-light";
      blobs.forEach(([c, sp, ph], k) => {
        const bx = cx + Math.cos(t * sp + ph + k) * R * 0.55, by = cy + Math.sin(t * sp * 1.2 + ph) * R * 0.5;
        const g = ctx.createRadialGradient(bx, by, 0, bx, by, R * (0.9 + lvl * 0.3));
        g.addColorStop(0, c); g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      });
      ctx.globalCompositeOperation = "source-over";
      // glass highlight
      const g2 = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.45, 0, cx - R * 0.35, cy - R * 0.45, R * 0.9);
      g2.addColorStop(0, "rgba(255,255,255,.55)"); g2.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);
      // thinking ring
      ctx.restore();
      if (orb.mode === "thinking") {
        ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 3; ctx.lineCap = "round";
        ctx.beginPath(); ctx.arc(cx, cy, R * 1.18, t * 5, t * 5 + 1.2); ctx.stroke();
      }
      if (orb.mode === "listening" || orb.noise) {
        ctx.strokeStyle = orb.noise ? "rgba(242,201,76,.5)" : "rgba(235,87,87,.45)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, cy, R * (1.2 + lvl * 0.25), 0, Math.PI * 2); ctx.stroke();
      }
      requestAnimationFrame(frame);
    }
    frame();
  })();

  // ------------------------------------------------------------- toasts
  function toast(title, body) {
    const el = document.createElement("div"); el.className = "toast";
    el.innerHTML = `<b>${esc(title)}</b>${esc(body || "")}`;
    $("#toasts").appendChild(el); setTimeout(() => el.remove(), 4200);
  }

  boot();
})();
