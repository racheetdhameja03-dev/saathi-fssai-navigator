/* Saathi — red-handset motion preview.
   One continuous interaction: entry → talk → compare → verdict, driven by the real session API.
   The handset is its own element; the cord is one SVG path that morphs coil → waveform → underline → sweep. */
(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const RM = matchMedia("(prefers-reduced-motion: reduce)");
  const store = sessionStorage;
  const SCRIPTED = "Main Jaipur mein achaar aur namkeen ki unit akeli chalati hoon. Turnover lagbhag ₹1.40 crore hai.";
  const SAMPLE_ITR = "SAMPLE_ITR_acknowledgement_FICTIONAL.txt";

  // ------------------------------------------------------------------ words
  const T = {
    en: {
      boliye: "Boliye.", lede: "Food licence taiyaari, aapki bhaasha mein.", talk: "Talk to Saathi", typeInstead: "Type instead",
      saathiAsks: "Saathi asks", saathi: "Saathi",
      q1: "Tell me about your food business: what you make, where, and your yearly turnover.",
      simulated: "Simulated input · scripted line, no microphone", speak: "Speak", stop: "Stop", type: "Type",
      uploadItr: "Upload ITR", sampleItr: "Use fictional sample ITR", simLine: "Play scripted line (simulated)",
      typeLabel: "Type your answer", send: "Send", voice: "Voice", same: "Same business and year?",
      consequence: "₹1.5 crore separates Registration from a State Licence. These two figures fall on different sides, so no pathway is decided until you answer.",
      confirmItr: "Confirm ITR amount", correct: "Correct it", unsure: "Unsure",
      correctExplain: "Tell Saathi the ITR figure is wrong. The decision stays on hold until the right figure has proof.",
      rightFigure: "Right figure, if you know it (optional)", keepHold: "Mark ITR as wrong", cancel: "Cancel",
      onHold: "On hold · no pathway decided", uploadProof: "Upload revised ITR or CA certificate", reconfirm: "Use the ITR amount after all",
      suggested: "Suggested pathway", why: "What changed and why", viewChecklist: "View updated checklist",
      legal: "A readiness suggestion, not an approval. Only the Licensing Authority grants a licence. Nothing has been submitted.",
      mock: "Prototype · fictional business · nothing is submitted", menu: "Menu", judge: "Evidence",
      mTalk: "Talk", mVerdict: "Verdict", mChecklist: "Checklist", mProfile: "Profile", mFlags: "Flags", mEvidence: "Judge evidence", mPack: "Pack (mock)",
      menuNote: "Checklist, Profile and Evidence open the current workspace until their new design is approved.",
      restart: "Start a new demo session",
      st: { idle: "Ready · tap Speak or type", requesting: "Asking for microphone permission…", listening: "Listening · Tap to stop",
            processing: "Working it out…", speaking: "Saathi is speaking · Stop to interrupt", interrupted: "Stopped · speak again or type",
            unavailable: "Microphone unavailable · type instead, or play the scripted line" },
      youConfirmed: (a) => `You confirmed ${a}.`, said: "You said", voiceSrc: "your estimate", period: "Period", business: "Business", source: "Source",
      notStated: "not stated", fictionalSample: "fictional sample · not verified", notVerified: "not verified",
      rejectedNote: "You said this figure is wrong.", correctedNote: "Your correction · no document yet",
      unsureNote: "You weren't sure. Nothing is decided.", latestDoc: "Latest document", confirmedNote: "Confirmed by you.",
      settledDoc: (a) => `Settled: turnover ${a}, from the ITR, confirmed by you.`,
      settledSame: (a, p) => `Turnover updated to ${a}. Pathway unchanged: ${p}.`,
      nextAction: (n, first) => `${n} item${n === 1 ? "" : "s"} to prepare before applying. Start with: ${first}.`,
      fee: (f) => `₹${f.toLocaleString("en-IN")} a year`,
      wFact: "Fact", wRule: "Rule", wSource: "Official source", wChecklist: "Checklist", wOpen: "Still open",
      noSource: "Source link not recorded", none: "Nothing open on this pathway.",
      checklistDiff: (a, b) => `${a} requirements now apply; ${b} are blockers.`,
      factLine: (v, d) => `${v} → ${d}`, voiceEst: "your voice estimate", itrConfirmed: "ITR, confirmed by you",
      docFailed: "That file could not be read. Nothing was recorded. Try a PDF or TXT, or use the fictional sample.",
      netFailed: "Couldn't reach Saathi. Nothing was recorded. Check the connection and try again.",
      noSpeech: "I didn't catch any words. Try again, or type.",
    },
    hi: {
      boliye: "बोलिए।", lede: "फ़ूड लाइसेंस की तैयारी, आपकी भाषा में।", talk: "साथी से बात करें", typeInstead: "टाइप करें",
      saathiAsks: "साथी पूछ रही है", saathi: "साथी",
      q1: "अपने फ़ूड बिज़नेस के बारे में बताइए — आप क्या बनाते हैं, कहाँ, और सालाना टर्नओवर कितना है?",
      simulated: "नकली इनपुट · लिखी हुई लाइन, माइक नहीं", speak: "बोलिए", stop: "रोकें", type: "टाइप करें",
      uploadItr: "ITR अपलोड करें", sampleItr: "काल्पनिक नमूना ITR लें", simLine: "लिखी हुई लाइन चलाएँ (नकली)",
      typeLabel: "अपना जवाब टाइप करें", send: "भेजें", voice: "आवाज़", same: "वही बिज़नेस और वही साल?",
      consequence: "₹1.5 करोड़ की सीमा रजिस्ट्रेशन और स्टेट लाइसेंस को अलग करती है। ये दोनों आँकड़े अलग-अलग तरफ़ हैं, इसलिए आपके जवाब तक कोई रास्ता तय नहीं होगा।",
      confirmItr: "ITR की रकम सही है", correct: "इसे ठीक करें", unsure: "पक्का नहीं",
      correctExplain: "साथी को बताइए कि ITR का आँकड़ा गलत है। सही आँकड़े का सबूत मिलने तक फ़ैसला रुका रहेगा।",
      rightFigure: "सही आँकड़ा, अगर पता हो (वैकल्पिक)", keepHold: "ITR को गलत मानें", cancel: "रद्द करें",
      onHold: "रुका हुआ · कोई रास्ता तय नहीं", uploadProof: "संशोधित ITR या CA प्रमाणपत्र अपलोड करें", reconfirm: "फिर भी ITR की रकम मानें",
      suggested: "सुझाया गया रास्ता", why: "क्या बदला और क्यों", viewChecklist: "नई चेकलिस्ट देखें",
      legal: "यह तैयारी का सुझाव है, मंज़ूरी नहीं। लाइसेंस केवल लाइसेंसिंग अथॉरिटी देती है। कुछ भी जमा नहीं किया गया है।",
      mock: "प्रोटोटाइप · काल्पनिक बिज़नेस · कुछ भी जमा नहीं होता", menu: "मेन्यू", judge: "सबूत",
      mTalk: "बातचीत", mVerdict: "नतीजा", mChecklist: "चेकलिस्ट", mProfile: "प्रोफ़ाइल", mFlags: "सवाल", mEvidence: "जज के लिए सबूत", mPack: "पैक (नमूना)",
      menuNote: "नया डिज़ाइन मंज़ूर होने तक चेकलिस्ट, प्रोफ़ाइल और सबूत मौजूदा वर्कस्पेस में खुलते हैं।",
      restart: "नया डेमो शुरू करें",
      st: { idle: "तैयार · बोलिए या टाइप कीजिए", requesting: "माइक की अनुमति माँगी जा रही है…", listening: "सुन रही हूँ · रोकने के लिए टैप करें",
            processing: "समझ रही हूँ…", speaking: "साथी बोल रही है · रोकने के लिए Stop", interrupted: "रुक गया · फिर से बोलिए या टाइप कीजिए",
            unavailable: "माइक उपलब्ध नहीं · टाइप कीजिए या लिखी हुई लाइन चलाइए" },
      youConfirmed: (a) => `आपने ${a} की पुष्टि की।`, said: "आपने कहा", voiceSrc: "आपका अंदाज़ा", period: "अवधि", business: "बिज़नेस", source: "स्रोत",
      notStated: "नहीं बताया", fictionalSample: "काल्पनिक नमूना · जाँचा नहीं गया", notVerified: "जाँचा नहीं गया",
      rejectedNote: "आपने कहा यह आँकड़ा गलत है।", correctedNote: "आपका सुधार · अभी कोई दस्तावेज़ नहीं",
      unsureNote: "आप पक्के नहीं थे। कुछ तय नहीं हुआ।", latestDoc: "नया दस्तावेज़", confirmedNote: "आपने पुष्टि की।",
      settledDoc: (a) => `तय: टर्नओवर ${a}, ITR से, आपकी पुष्टि के साथ।`,
      settledSame: (a, p) => `टर्नओवर ${a} किया गया। रास्ता वही है: ${p}।`,
      nextAction: (n, first) => `आवेदन से पहले ${n} चीज़ें तैयार करनी हैं। शुरुआत: ${first}।`,
      fee: (f) => `₹${f.toLocaleString("en-IN")} सालाना`,
      wFact: "तथ्य", wRule: "नियम", wSource: "आधिकारिक स्रोत", wChecklist: "चेकलिस्ट", wOpen: "अभी खुला",
      noSource: "स्रोत का लिंक दर्ज नहीं", none: "इस रास्ते पर कुछ खुला नहीं है।",
      checklistDiff: (a, b) => `अब ${a} ज़रूरतें लागू हैं; ${b} बाकी हैं।`,
      factLine: (v, d) => `${v} → ${d}`, voiceEst: "आपका अंदाज़ा (आवाज़)", itrConfirmed: "ITR, आपने पुष्टि की",
      docFailed: "यह फ़ाइल पढ़ी नहीं जा सकी। कुछ दर्ज नहीं हुआ। PDF या TXT आज़माइए, या काल्पनिक नमूना लीजिए।",
      netFailed: "साथी तक नहीं पहुँच पाए। कुछ दर्ज नहीं हुआ। कनेक्शन देखकर फिर कोशिश कीजिए।",
      noSpeech: "कोई शब्द सुनाई नहीं दिया। फिर से बोलिए या टाइप कीजिए।",
    },
  };
  const PATH = {
    en: { registration: "Registration", state_licence: "State Licence", central_licence: "Central Licence" },
    hi: { registration: "पंजीकरण", state_licence: "राज्य लाइसेंस", central_licence: "केंद्रीय लाइसेंस" },
  };
  let lang = store.getItem("sp.lang") || "en";
  const t = (k) => T[lang][k] ?? T.en[k];

  function crore(v) {
    if (v == null) return "—";
    const unit = lang === "hi" ? "करोड़" : "crore", lakhU = lang === "hi" ? "लाख" : "lakh";
    if (v < 1e7) return `₹${+(v / 1e5).toFixed(2)} ${lakhU}`;
    let s = (v / 1e7).toFixed(3).replace(/0$/, "");
    return `₹${s} ${unit}`;
  }
  const amtHTML = (v) => { const [n, ...u] = crore(v).split(" "); return `<span class="num">${n}</span> <span class="unit">${u.join(" ")}</span>`; };
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ------------------------------------------------------------------ API
  let sid = store.getItem("sp.sid");
  let S = null;
  async function api(path, opts = {}) {
    const r = await fetch(path, opts);
    if (!r.ok) { const e = new Error(await r.text()); e.status = r.status; throw e; }
    return r.headers.get("content-type")?.includes("json") ? r.json() : r;
  }
  const post = (path, body) => api(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  async function ensureSession() {
    if (sid) return;
    S = await api("/api/sessions", { method: "POST" });
    sid = S.id; store.setItem("sp.sid", sid);
  }

  // ------------------------------------------------------------------ cord engine
  const cordPath = $("#cord"), cordSvg = $("#cordSvg"), anchorEl = $("#cordAnchor");
  const N = 760;
  let pts = null, from = null, mode = "coil", tStart = 0, dur = 0, raf = 0, followUntil = 0;
  let gap = 0, gapFrom = 0, gapTo = 0, gapStart = 0;
  const amp = new Float32Array(150);
  let level = 0, listening = false, simOn = false;   // simOn: synthetic level, labelled on screen
  const cfg = { lineL: null, lineR: null, gapX: null, sweepY: null };

  const ease = (x) => 1 - Math.pow(1 - x, 3);
  const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  function anchor() { const r = anchorEl.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  function bez(p0, p1, p2, p3, u) {
    const v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u;
    return [a * p0.x + b * p1.x + c * p2.x + d * p3.x, a * p0.y + b * p1.y + c * p2.y + d * p3.y];
  }
  function bezD(p0, p1, p2, p3, u) {
    const v = 1 - u;
    const x = 3 * v * v * (p1.x - p0.x) + 6 * v * u * (p2.x - p1.x) + 3 * u * u * (p3.x - p2.x);
    const y = 3 * v * v * (p1.y - p0.y) + 6 * v * u * (p2.y - p1.y) + 3 * u * u * (p3.y - p2.y);
    const l = Math.hypot(x, y) || 1; return [x / l, y / l];
  }
  function target() {
    const W = innerWidth, H = innerHeight, out = new Float32Array(N * 2), k = Math.min(1, Math.max(.6, W / 1440));
    if (mode === "coil" || mode === "wave") {
      // talk: the handset has lifted out of frame, so the line enters from the left edge
      const A = mode === "coil" ? anchor() : { x: -40, y: waveY() };
      let P0 = A, P1, P2, P3;
      if (mode === "coil") {
        P3 = W < 760 ? { x: W + 40, y: A.y + H * .32 } : { x: W + 60, y: H * .94 };
        P1 = { x: A.x + 20, y: A.y + 170 * k }; P2 = { x: P3.x - 300 * k, y: P3.y + 30 };
      } else {
        const wy = waveY();
        P3 = { x: W + 30, y: wy }; P1 = { x: A.x + 120, y: wy }; P2 = { x: W * .14, y: wy };
      }
      const L = mode === "coil" ? (W < 760 ? 11 : 15) : 9, r = 21 * k, Amax = Math.min(70, H * .075);
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1);
        const [bx, by] = bez(P0, P1, P2, P3, u), [tx, ty] = bezD(P0, P1, P2, P3, u), nx = -ty, ny = tx;
        let cw, ww;
        if (mode === "coil") { cw = smooth(0, .07, u); ww = 0; }
        else { cw = 1 - smooth(.08, .22, u); ww = smooth(.16, .26, u); }
        const th = 2 * Math.PI * L * u;
        let ox = tx * r * .95 * Math.cos(th) * cw + nx * r * Math.sin(th) * cw;
        let oy = ty * r * .95 * Math.cos(th) * cw + ny * r * Math.sin(th) * cw;
        if (ww > 0) {
          const pos = Math.min(amp.length - 1, Math.max(0, ((u - .26) / .74) * amp.length));
          const j = pos | 0, e = (amp[j] + (amp[j + 1] ?? amp[j]) + (amp[j - 1] ?? amp[j])) / 3;
          const z = (i % 2 ? 1 : -1) * (0.015 + e * (i % 6 < 2 ? 1 : .22)) * Amax * ww;   // tall strokes with short gaps read as bars
          ox += nx * z; oy += ny * z;
        }
        out[2 * i] = bx + ox; out[2 * i + 1] = by + oy;
      }
    } else if (mode === "line" || mode === "full") {
      const L = mode === "full" ? { x: -30, y: cfg.sweepY } : cfg.lineL, R = mode === "full" ? { x: W + 30, y: cfg.sweepY } : cfg.lineR;
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1);
        out[2 * i] = L.x + (R.x - L.x) * u;
        out[2 * i + 1] = L.y + (R.y - L.y) * u + (mode === "line" ? 1.6 * Math.sin(u * 9) : 0);
      }
    }
    return out;
  }
  function waveY() { const r = $("#waveSlot").getBoundingClientRect(); return r.top + r.height / 2; }
  function render(now) {
    if (mode === "none") { cordPath.setAttribute("d", ""); return false; }
    const tg = target();
    let moving = false;
    if (from && dur > 0) {
      const e = ease(Math.min(1, (now - tStart) / dur));
      for (let i = 0; i < tg.length; i++) tg[i] = from[i] + (tg[i] - from[i]) * e;
      if (e >= 1) from = null; else moving = true;
    } else from = null;
    if (gapStart) {
      const e = ease(Math.min(1, (now - gapStart) / (RM.matches ? 1 : 320)));
      gap = gapFrom + (gapTo - gapFrom) * e;
      if (e >= 1) gapStart = 0; else moving = true;
    }
    pts = tg;
    let d = "", gx0 = Infinity, gx1 = -Infinity;
    if (mode === "line" && gap > 0.5 && cfg.gapX != null) { gx0 = cfg.gapX - gap; gx1 = cfg.gapX + gap; }
    let pen = false;
    for (let i = 0; i < N; i++) {
      const x = pts[2 * i], y = pts[2 * i + 1];
      if (x > gx0 && x < gx1) { pen = false; continue; }
      d += (pen ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
      pen = true;
    }
    cordPath.setAttribute("d", d);
    return moving;
  }
  let lastWy = 0, lastAmpT = 0;
  function loop(now) {
    raf = 0;
    if (mode === "wave") {
      const wy = waveY() + scrollY;
      if (Math.abs(wy - lastWy) > 4) {   // the caption grew or shrank: the handset and waveform follow it
        lastWy = wy; document.documentElement.style.setProperty("--wave-y", `${Math.round(wy)}px`);
        followUntil = Math.max(followUntil, now + (RM.matches ? 50 : 700));
      }
      // history advances by elapsed time, not frame count, so it scrolls at the same speed at 30, 60 or 120 Hz
      const steps = Math.min(amp.length, Math.max(0, Math.round((now - (lastAmpT || now)) / 16.7)));
      if (steps) { amp.copyWithin(steps, 0); for (let k = 0; k < steps; k++) amp[k] = simOn ? level * (.12 + .88 * Math.pow(Math.random(), .6)) : level; lastAmpT = now; if (!listening) level *= Math.pow(.86, steps); }
      else if (!lastAmpT) lastAmpT = now;
    }
    const moving = render(now);
    const waveAlive = mode === "wave" && (listening || amp.some((a) => a > .004));
    if (moving || waveAlive || now < followUntil) raf = requestAnimationFrame(loop);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(loop); }
  function morph(to, ms) {
    from = pts ? pts.slice() : null;
    mode = to; tStart = performance.now(); dur = RM.matches ? 0 : ms; kick();
  }
  function follow(ms) { followUntil = performance.now() + (RM.matches ? 50 : ms); kick(); }
  function setGap(px) { gapFrom = gap; gapTo = px; gapStart = performance.now(); kick(); }
  addEventListener("resize", () => { if (mode === "line") measureLine(); if (mode !== "none") kick(); });
  addEventListener("scroll", () => {
    document.body.classList.toggle("scrolled", scrollY > 8);
    if (mode === "line") { measureLine(); kick(); }
  }, { passive: true });

  // ------------------------------------------------------------------ scenes
  let scene = "entry";
  function show(next, { push = true } = {}) {
    scene = next;
    document.body.dataset.scene = next;
    document.body.classList.toggle("revealed", next === "verdict");
    if (push) history.pushState({ scene: next }, "", `#${next}`);
    else history.replaceState({ scene: next }, "", `#${next}`);
    $("#cordSvg").style.opacity = next === "verdict" ? 0 : 1;
    follow(700);
  }
  addEventListener("popstate", (e) => {
    const sc = e.state?.scene || "entry";
    renderScene(sc, { push: false, animate: false });
  });

  function renderScene(sc, { push = true, animate = true } = {}) {
    if (sc === "compare" && !hasCompare()) sc = S && S.turn ? "talk" : "entry";
    if (sc === "verdict" && !lastChange()) sc = hasCompare() ? "compare" : (S && S.turn ? "talk" : "entry");
    show(sc, { push });
    if (sc === "entry") { morph("coil", animate ? 500 : 0); }
    if (sc === "talk") { fillTalk(); requestAnimationFrame(() => { lastWy = 0; morph("wave", animate ? 420 : 0); }); }
    if (sc === "compare") { fillCompare(); requestAnimationFrame(() => { measureLine(); morph("line", animate ? 420 : 0); }); }
    if (sc === "verdict") { fillVerdict(); mode = "none"; cordPath.setAttribute("d", ""); }
  }

  // ------------------------------------------------------------------ talk
  const statusEl = $(".status"), statusText = $("#statusText");
  let vstate = "idle";
  function setState(st, { sim = false } = {}) {
    vstate = st;
    statusEl.dataset.state = st;
    statusText.textContent = t("st")[st];
    $("#simLabel").hidden = !sim;
    const busy = st === "listening" || st === "requesting" || st === "speaking";
    $("#stopBtn").hidden = !busy;
    $("#micBtn").hidden = busy;
    if (busy) $("#simBtn").hidden = true;
    $("#micBtn").disabled = st === "processing";
    kick();
  }
  function lastAssistant() { return [...(S?.transcript || [])].reverse().find((m) => m.role === "assistant"); }
  function lastUserText() { return [...(S?.transcript || [])].reverse().find((m) => m.role === "user" && m.text)?.text; }
  function fillTalk() {
    const a = lastAssistant();
    if (a) {
      $(".asks-k").textContent = t("saathi");
      $("#question").textContent = lang === "hi" ? a.text : a.gloss;
      $("#reply").hidden = false;
      $("#replyText").hidden = true;
      $("#replyGloss").textContent = lang === "hi" ? a.gloss : a.text;
      $("#replyCites").innerHTML = (a.cites || []).map((c) => {
        const src = S.sources?.[c];
        return src?.url ? `<a href="${esc(src.url)}" target="_blank" rel="noopener">${esc(c)}</a>` : `<span>${esc(c)}</span>`;
      }).join("");
    } else {
      $(".asks-k").textContent = t("saathiAsks");
      $("#question").textContent = t("q1");
      $("#reply").hidden = true;
    }
    const said = lastUserText();
    if (said && !listening) showCaption(said, false);
    const turnover = S?.facts?.find((f) => f.name === "turnover_inr");
    const needsDoc = turnover && turnover.status === "provisional";
    $("#sampleItrBtn").hidden = !needsDoc;
    $("#uploadLbl").classList.toggle("act-primary", !!needsDoc);
    $("#simBtn").hidden = !!S?.turn;
    if (vstate !== "listening") setState(micAvailable === false ? "unavailable" : "idle");
  }
  function showCaption(text, interim) {
    const parts = text.trim().split(/(?<=[.!?।])\s+/);
    const last = parts.filter(Boolean).pop() || "";
    $("#caption").innerHTML = interim ? `<span>${esc(last)}</span>` : esc(last);
    $("#saidFull").textContent = parts.length > 1 ? text : "";
    kick();
  }

  // voice input: Sarvam (server) if configured, else browser speech recognition. Never starts without a tap.
  let speechCfg = null, micAvailable = null, stream = null, actx = null, analyser = null, rec = null, sr = null, chunks = [], recStart = 0, simTimer = 0;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  async function startListening() {
    await ensureSession();
    stopAll(true);
    setState("requesting");
    speechCfg = speechCfg || await api("/api/speech/status").catch(() => ({ stt: "browser" }));
    const useServer = speechCfg.stt === "sarvam";
    if (!useServer && !SR) return unavailable();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch { return unavailable(); }
    micAvailable = true;
    meter(stream);
    listening = true; setState("listening"); showCaption("", true);
    if (useServer) {
      const type = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"].find((x) => MediaRecorder.isTypeSupported(x)) || "";
      rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      chunks = []; recStart = performance.now();
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = async () => {
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        const fd = new FormData();
        fd.append("audio", blob, "speech.webm"); fd.append("lang", lang === "hi" ? "hi-IN" : "unknown");
        fd.append("duration_ms", Math.round(performance.now() - recStart));
        await turn(() => api(`/api/sessions/${sid}/voice`, { method: "POST", body: fd }));
      };
      rec.start();
      setTimeout(() => rec && rec.state === "recording" && stopListening(), 28000);
    } else {
      sr = new SR(); sr.lang = lang === "hi" ? "hi-IN" : "en-IN"; sr.interimResults = true; sr.continuous = false;
      let finalText = "";
      sr.onresult = (e) => {
        let interim = ""; finalText = "";
        for (const r of e.results) (r.isFinal ? (finalText += r[0].transcript) : (interim += r[0].transcript));
        showCaption((finalText + " " + interim).trim(), !!interim);
      };
      sr.onerror = (e) => { if (e.error === "not-allowed" || e.error === "service-not-allowed") unavailable(); };
      sr.onend = async () => {
        releaseMic();
        if (!listening) return;
        listening = false;
        if (!finalText.trim()) { setState("interrupted"); $("#saidFull").textContent = t("noSpeech"); return; }
        await sendText(finalText.trim(), false);
      };
      sr.start();
    }
  }
  function meter(s) {
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      analyser = actx.createAnalyser(); analyser.fftSize = 512;
      actx.createMediaStreamSource(s).connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      const tick = () => {
        if (!analyser || !listening) return;
        analyser.getFloatTimeDomainData(buf);
        let sum = 0; for (const v of buf) sum += v * v;
        level = Math.min(1, Math.sqrt(sum / buf.length) * 5.5);
        requestAnimationFrame(tick);
      };
      tick();
    } catch { /* no meter: waveform stays flat, which is honest */ }
  }
  function releaseMic() {
    stream?.getTracks().forEach((x) => x.stop()); stream = null;
    actx?.close().catch(() => {}); actx = null; analyser = null;
  }
  function unavailable() { listening = false; releaseMic(); micAvailable = false; setState("unavailable"); }
  function stopListening() {
    if (!listening) return;
    listening = false;
    if (rec && rec.state === "recording") { setState("processing"); rec.stop(); rec = null; releaseMic(); }
    else if (sr) { sr.stop(); setState("processing"); }
    else if (simTimer) { clearInterval(simTimer); simTimer = 0; simOn = false; setState("interrupted"); }
  }
  function stopAll(silent) {
    window.speechSynthesis?.cancel(); player?.pause(); player = null;
    if (listening) stopListening();
    if (!silent && vstate === "speaking") setState("interrupted");
  }

  // Simulated input: clearly labelled, plays the scripted owner line word by word with a synthetic level.
  async function playScripted() {
    await ensureSession();
    stopAll(true);
    listening = true; simOn = true; setState("listening", { sim: true });
    const words = SCRIPTED.split(" ");
    let i = 0; showCaption("", true);
    simTimer = setInterval(() => {
      if (i >= words.length) {
        clearInterval(simTimer); simTimer = 0; listening = false; simOn = false;
        setState("processing", { sim: true });
        sendText(SCRIPTED, false, true);
        return;
      }
      i++;
      showCaption(words.slice(0, i).join(" "), i < words.length);
      level = .35 + .55 * Math.abs(Math.sin(i * 1.7)) * (words[i - 1].length > 3 ? 1 : .5);
    }, RM.matches ? 60 : 210);
  }

  async function sendText(text, typed, sim = false) {
    await turn(() => post(`/api/sessions/${sid}/message`, { text, lang: lang === "hi" ? "hi" : "auto" }), { speak: !typed, sim });
  }
  async function turn(call, { speak = true, sim = false } = {}) {
    setState("processing", { sim });
    try { S = await call(); }
    catch (e) {
      setState("interrupted");
      $("#saidFull").textContent = e.status === 422 ? t("noSpeech") : t("netFailed");
      return;
    }
    afterUpdate({ speak });
  }
  function afterUpdate({ speak = false } = {}) {
    if (S.pending?.kind === "conflict") return renderScene("compare");
    if (S.event?.type === "pathway_changed") return reveal();
    if (scene !== "talk") renderScene("talk");
    fillTalk();
    if (speak) say(lastAssistant());
  }

  // Saathi's voice: Sarvam TTS when configured, else the browser's own voice if it has one.
  let player = null;
  async function say(msg) {
    if (!msg) return;
    const text = msg.text;
    try {
      if (speechCfg?.tts === "sarvam") {
        setState("speaking");
        const r = await fetch(`/api/sessions/${sid}/tts`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, lang: "hi-IN" }) });
        if (!r.ok) throw new Error("tts");
        player = new Audio(URL.createObjectURL(await r.blob()));
        player.onended = () => vstate === "speaking" && setState("idle");
        await player.play();
        return;
      }
      if (!window.speechSynthesis) return setState("idle");
      const voices = speechSynthesis.getVoices();
      const v = voices.find((x) => /hi-IN/i.test(x.lang)) || voices.find((x) => /en-IN/i.test(x.lang));
      if (!v) return setState("idle");
      const u = new SpeechSynthesisUtterance(lang === "hi" ? text : msg.gloss); u.voice = v; u.lang = v.lang;
      u.onend = () => vstate === "speaking" && setState("idle");
      setState("speaking"); speechSynthesis.speak(u);
    } catch { setState("idle"); }
  }

  // documents
  async function uploadFile(file) {
    if (!file) return;
    await ensureSession();
    const fd = new FormData(); fd.append("doc_type", "itr"); fd.append("file", file, file.name);
    await docTurn(fd);
  }
  async function uploadSample() {
    await ensureSession();
    const blob = await (await fetch(`/api/demo/${SAMPLE_ITR}`)).blob();
    const fd = new FormData(); fd.append("doc_type", "itr"); fd.append("file", blob, SAMPLE_ITR);
    await docTurn(fd);
  }
  async function docTurn(fd) {
    setState("processing");
    try { S = await api(`/api/sessions/${sid}/document`, { method: "POST", body: fd }); }
    catch { setState("interrupted"); $("#saidFull").textContent = t("docFailed"); return; }
    const doc = S.documents.at(-1);
    if (doc && !Object.keys(doc.extracted || {}).length) { $("#saidFull").textContent = t("docFailed"); }
    afterUpdate();
  }

  // ------------------------------------------------------------------ compare
  const hasCompare = () => !!(S && (S.pending?.kind === "conflict" || store.getItem("sp.cmp")));
  function cmpData() {
    if (S?.pending?.kind === "conflict") {
      const c = S.pending.candidates;
      const voice = c.filter((x) => !x.source.startsWith("document")).at(-1);
      const firstVoice = c.find((x) => x.source.startsWith("voice"));
      const docs = c.filter((x) => x.source.startsWith("document"));
      const d = { voice, firstVoice, doc: docs.at(-1), docCount: docs.length, rejected: !!S.pending.rejected, unsure: !!S.pending.unsure, open: true };
      store.setItem("sp.cmp", JSON.stringify({ ...d, open: false }));
      return d;
    }
    return JSON.parse(store.getItem("sp.cmp") || "null");
  }
  function docMeta() { return [...(S?.documents || [])].reverse().find((d) => d.type === "itr")?.meta || {}; }
  function fillCompare() {
    const d = cmpData(); if (!d) return;
    const m = docMeta();
    const biz = S?.facts?.find((f) => f.name === "kinds_of_business")?.value;
    $("#voiceAmt").innerHTML = amtHTML(d.voice?.value);
    const vsrc = d.voice?.source || "";
    const vwhen = vsrc.startsWith("owner correction") ? t("correctedNote") : `${t("voiceSrc")} · ${vsrc.split("·").slice(1).join("·").trim()}`;
    $("#voiceMeta").innerHTML = `<dt>${t("source")}</dt><dd>${esc(vwhen)}</dd>
      <dt>${t("period")}</dt><dd>${t("notStated")}</dd>${biz ? `<dt>${t("business")}</dt><dd>${esc(biz)}</dd>` : ""}`;
    $("#voiceNote").textContent = "";
    $("#docAy").textContent = m.assessment_year ? `AY ${m.assessment_year}` : "";
    $("#docAmt").innerHTML = amtHTML(d.doc?.value);
    const showReject = d.open && d.rejected && d.docCount < 2;
    $("#docAmt").classList.toggle("struck", showReject);
    $("#docMeta").innerHTML = `${m.financial_year ? `<dt>${t("period")}</dt><dd>FY ${esc(m.financial_year)}</dd>` : `<dt>${t("period")}</dt><dd>${t("notStated")}</dd>`}
      ${m.business ? `<dt>${t("business")}</dt><dd>${esc(m.business)}</dd>` : ""}
      <dt>${t("source")}</dt><dd>${esc((S?.documents?.at(-1)?.name || "").includes("FICTIONAL") ? t("fictionalSample") : t("notVerified"))}</dd>`;
    $("#docNote").textContent = showReject ? t("rejectedNote") : !d.open ? t("confirmedNote") : d.docCount > 1 ? t("latestDoc") : "";
    const held = d.open && (d.rejected || d.unsure);
    $("#choices").hidden = !d.open || held;
    $("#hold").hidden = !held;
    $("#consequence").hidden = held || !d.open;
    $("#correctForm").hidden = true; $("#correctBtn").setAttribute("aria-expanded", "false");
    if (held) {
      const a = lastAssistant();
      $("#holdText").textContent = a ? (lang === "hi" ? a.text : a.gloss) : "";
    }
    cordSvg.classList.toggle("dim", d.open && d.unsure && !d.rejected);
    $("#settled").hidden = d.open;
    if (!d.open) {
      const f = S?.facts?.find((x) => x.name === "turnover_inr");
      $("#settled").textContent = f ? t("settledDoc")(f.value) : "";
    }
    if (d.open && d.rejected && d.docCount < 2) requestAnimationFrame(() => { measureLine(); setGap(70); });
    else if (gap) setGap(0);
  }
  function measureLine() {
    // under the whole amount (on phones "crore" wraps below the number)
    const a = $("#voiceAmt .num")?.getBoundingClientRect(), b = $("#docAmt .unit")?.getBoundingClientRect();
    const ab = $("#voiceAmt .unit")?.getBoundingClientRect(), bb = $("#docAmt .num")?.getBoundingClientRect();
    if (!a || !b || !a.width) return;
    cfg.lineL = { x: a.left - 8, y: Math.max(a.bottom, ab.bottom) + 8 };
    cfg.lineR = { x: Math.max(b.right, bb.right) + 10, y: Math.max(b.bottom, bb.bottom) + 6 };
    const vs = $(".slip-voice").getBoundingClientRect(), ds = $(".slip-doc").getBoundingClientRect();
    cfg.gapX = (vs.right + ds.left) / 2;
  }
  async function resolve(choice, value) {
    $$(".s-compare button").forEach((b) => (b.disabled = true));
    try { S = await post(`/api/sessions/${sid}/resolve`, { choice, value }); }
    catch { $("#settled").hidden = false; $("#settled").textContent = t("netFailed"); return; }
    finally { $$(".s-compare button").forEach((b) => (b.disabled = false)); }
    if (S.event?.type === "pathway_changed") return reveal();
    if (S.pending?.kind === "conflict") {
      fillCompare();
      const h = $("#hold"); if (!h.hidden) { h.focus({ preventScroll: true }); h.scrollIntoView({ block: "nearest", behavior: RM.matches ? "auto" : "smooth" }); }
      return;
    }
    // confirmed, rule result unchanged: update quietly, no sweep
    const d = cmpData(); store.setItem("sp.cmp", JSON.stringify({ ...d, open: false }));
    fillCompare();
    const f = S.facts.find((x) => x.name === "turnover_inr");
    $("#settled").textContent = t("settledSame")(f?.value || "", PATH[lang][S.pathway] || "—");
  }
  function parseAmount(s) {
    s = String(s || "").toLowerCase().replace(/[,₹\s]/g, "");
    const n = parseFloat(s); if (!isFinite(n) || n <= 0) return null;
    if (/cr|करोड़/.test(s)) return Math.round(n * 1e7);
    if (/lakh|lac|लाख|l$/.test(s)) return Math.round(n * 1e5);
    return n < 1000 ? Math.round(n * 1e7) : Math.round(n);
  }

  // ------------------------------------------------------------------ verdict
  function lastChange() { return [...(S?.events || [])].reverse().find((e) => e.type === "pathway_changed"); }
  function fillVerdict() {
    const ev = lastChange(); if (!ev) return;
    const f = S.facts.find((x) => x.name === "turnover_inr");
    const d = cmpData();
    $("#vConfirmed").textContent = d?.doc ? t("youConfirmed")(crore(d.doc.value)) : f ? t("youConfirmed")(f.value) : "";
    $("#vPath").textContent = PATH[lang][ev.to] || ev.to;
    $("#vWas").textContent = PATH[lang][ev.from] || ev.from;
    $("#vNow").textContent = PATH[lang][ev.to] || ev.to;
    $("#vFee").textContent = S.fee_per_year ? t("fee")(S.fee_per_year) : "";
    $("#vReason").textContent = ev.reason?.[lang === "hi" ? "hi" : "en"] || "";
    const blockers = S.requirements.filter((r) => S.blockers.includes(r.id));
    $("#vNext").textContent = blockers.length ? t("nextAction")(blockers.length, blockers[0].name) : "";
    localStorage.setItem("saathi.sid", sid);   // the current workspace opens this same session
    $("#packLink").href = `/api/sessions/${sid}/pack`;
    const band = S.trace.find((x) => String(x.rule).startsWith("band:"));
    const src = (id) => S.sources?.[id];
    const srcLine = (id, clause) => {
      const s = src(id);
      if (!s) return `<span class="missing">${esc(id)} · ${t("noSource")}</span>`;
      return `${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>` : `${esc(s.title)} <span class="missing">· ${t("noSource")}</span>`}
        <br><span class="src">${[id, s.reference, s.dated, clause].filter(Boolean).map(esc).join(" · ")}</span>`;
    };
    const applicable = S.requirements.filter((r) => r.status === "applicable").length;
    const open = [...(S.provisional_reasons || []), ...S.escalations.map((e) => e.question || e.id)];
    $("#why").innerHTML = `<ol>
      <li><b>${t("wFact")}</b><span>${esc([`${crore(d?.firstVoice?.value ?? d?.voice?.value)} (${t("voiceEst")})`,
        ...(d?.voice?.source?.startsWith("owner correction") ? [`${crore(d.voice.value)} (${t("correctedNote")})`] : []),
        `${crore(d?.doc?.value)} (${t("itrConfirmed")})`].join(" → "))}</span></li>
      <li><b>${t("wRule")}</b><span><code>${esc(band?.rule || "pathway")}</code> → ${esc(band?.result || ev.to)}</span></li>
      <li><b>${t("wSource")}</b><span>${srcLine("S-ORDER-2026")}<br><br>${band ? srcLine(band.source, band.clause) : ""}</span></li>
      <li><b>${t("wChecklist")}</b><span>${esc(t("checklistDiff")(applicable, blockers.length))}</span></li>
      <li><b>${t("wOpen")}</b><span>${open.length ? open.map(esc).join("<br>") : t("none")}</span></li></ol>`;
  }
  function reveal() {
    const ev = lastChange();
    const seenKey = `sp.seen.${ev?.turn}`;
    const animate = !RM.matches && !store.getItem(seenKey);
    store.setItem(seenKey, "1");
    const d = cmpData(); if (d) store.setItem("sp.cmp", JSON.stringify({ ...d, open: false }));
    if (!animate || scene !== "compare") return renderScene("verdict");
    // the underline runs across the canvas once, then the red fills from it
    measureLine();
    cfg.sweepY = cfg.lineL ? cfg.lineL.y : innerHeight / 2;
    morph("full", 170);
    const sw = $("#sweep"), y = cfg.sweepY, H = innerHeight;
    setTimeout(() => {
      sw.style.visibility = "visible"; sw.style.zIndex = "5";  // cover the question while it fills
      sw.animate([{ clipPath: `inset(${y - 3}px 0 ${H - y - 3}px 0)` }, { clipPath: "inset(0 0 0 0)" }],
        { duration: 280, easing: "cubic-bezier(.6,0,.2,1)", fill: "forwards" }).finished.then(() => {
        renderScene("verdict");
        sw.style.zIndex = "";  // back under the verdict text for the collapse
        scrollTo(0, 0);
        const top = $(".v-top").getBoundingClientRect().bottom;
        sw.animate([{ clipPath: "inset(0 0 0 0)" }, { clipPath: `inset(0 0 ${H - top}px 0)` }],
          { duration: 320, easing: "cubic-bezier(.3,.7,.2,1)", fill: "forwards" }).finished.then(() => {
          sw.style.visibility = "hidden"; sw.getAnimations().forEach((a) => a.cancel());
        });
      });
    }, 170);
  }

  // ------------------------------------------------------------------ language
  function applyLang() {
    document.body.dataset.lang = lang;
    document.documentElement.lang = lang === "hi" ? "hi" : "en";
    $$("[data-t]").forEach((el) => { const v = t(el.dataset.t); if (typeof v === "string") el.textContent = v; });
    $$("[data-lang-btn]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.langBtn === lang)));
    if (S) { if (scene === "talk") fillTalk(); if (scene === "compare") fillCompare(); if (scene === "verdict") fillVerdict(); }
    statusText.textContent = t("st")[vstate];
    if (scene === "compare") requestAnimationFrame(() => { measureLine(); kick(); });
    if (scene === "entry" || scene === "talk") kick();
  }

  // ------------------------------------------------------------------ wiring
  $("#talkBtn").addEventListener("click", async () => { await ensureSession(); renderScene("talk"); startListening(); });
  $("#micBtn").addEventListener("click", () => startListening());
  $("#stopBtn").addEventListener("click", () => (listening ? stopListening() : stopAll(false)));
  $("#simBtn").addEventListener("click", () => playScripted());
  $$("[data-action=type]").forEach((b) => b.addEventListener("click", async () => {
    await ensureSession();
    if (scene !== "talk") renderScene("talk");
    $("#typeBox").hidden = false; $("#typeIn").focus();
  }));
  $("#typeBox").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = $("#typeIn").value.trim(); if (!v) return;
    $("#typeIn").value = ""; showCaption(v, false); sendText(v, true);
  });
  $("#fileIn").addEventListener("change", (e) => uploadFile(e.target.files[0]).finally(() => (e.target.value = "")));
  $("#fileIn2").addEventListener("change", (e) => uploadFile(e.target.files[0]).finally(() => (e.target.value = "")));
  $("#sampleItrBtn").addEventListener("click", () => uploadSample());
  $("#confirmBtn").addEventListener("click", () => resolve("confirm_document"));
  $("#reconfirmBtn").addEventListener("click", () => resolve("confirm_document"));
  $("#unsureBtn").addEventListener("click", () => resolve("unsure"));
  $("#correctBtn").addEventListener("click", () => {
    const f = $("#correctForm"); f.hidden = !f.hidden;
    $("#correctBtn").setAttribute("aria-expanded", String(!f.hidden));
    if (!f.hidden) $("#correctIn").focus();
  });
  $("#correctCancel").addEventListener("click", () => { $("#correctForm").hidden = true; $("#correctBtn").setAttribute("aria-expanded", "false"); $("#correctBtn").focus(); });
  $("#correctForm").addEventListener("submit", (e) => { e.preventDefault(); resolve("reject_document", parseAmount($("#correctIn").value)); });
  $("#whyBtn").addEventListener("click", () => {
    const w = $("#why"); w.hidden = !w.hidden; $("#whyBtn").setAttribute("aria-expanded", String(!w.hidden));
  });
  $$("[data-lang-btn]").forEach((b) => b.addEventListener("click", () => { lang = b.dataset.langBtn; store.setItem("sp.lang", lang); applyLang(); }));
  const menu = $("#menu");
  $("#menuBtn").addEventListener("click", () => menu.showModal());
  $$("[data-goto]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); menu.close(); renderScene(a.dataset.goto, { animate: false }); }));
  $("#restartBtn").addEventListener("click", () => {
    Object.keys(store).filter((k) => k.startsWith("sp.") && k !== "sp.lang").forEach((k) => store.removeItem(k));
    location.href = "/preview";
  });
  $("#judgeLink").addEventListener("click", () => sid && localStorage.setItem("saathi.sid", sid));

  // ------------------------------------------------------------------ boot
  async function boot() {
    applyLang();
    if (sid) {
      try { S = await api(`/api/sessions/${sid}`); }
      catch { sid = null; store.removeItem("sp.sid"); }
    }
    let sc = "entry";
    if (S?.pending?.kind === "conflict") sc = "compare";
    else if (lastChange()) sc = "verdict";
    else if (S?.turn) sc = "talk";
    const want = location.hash.slice(1);
    if (["entry", "talk", "compare", "verdict"].includes(want) && S) sc = want;
    document.body.classList.add("no-anim");          // restoring a session: no replayed transitions
    renderScene(sc, { push: false, animate: false });
    requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove("no-anim")));
    // the handset swings once on first arrival; re-entry skips it
    if (sc === "entry" && !store.getItem("sp.intro") && !RM.matches) {
      store.setItem("sp.intro", "1");
      $("#handsetSwing").animate([
        { transform: "rotate(-15deg) translate(-2%, -9%)" }, { transform: "rotate(5deg) translate(0, 1%)", offset: .55 },
        { transform: "rotate(-1.6deg)", offset: .8 }, { transform: "rotate(0)" }],
        { duration: 550, easing: "cubic-bezier(.3,.6,.3,1)" });
      follow(600);
    }
    window.__saathiPreview = {
      get state() { return { scene, vstate, mode, sid, pending: S?.pending?.kind || null, pathway: S?.pathway || null }; },
      // measures the cord's own per-frame cost (path maths + DOM write + forced layout), independent of rAF throttling
      bench(n = 200) {
        const keep = mode, out = {};
        for (const m of ["coil", "wave", "line"]) {
          if (m === "line" && !cfg.lineL) continue;
          mode = m; amp.fill(.5);
          const t0 = performance.now();
          for (let i = 0; i < n; i++) { render(performance.now()); cordPath.getBBox(); }
          out[m] = +((performance.now() - t0) / n).toFixed(3);
        }
        mode = keep; amp.fill(0); render(performance.now());
        return { ms_per_frame: out, points: N };
      },
    };
  }
  boot();
})();
