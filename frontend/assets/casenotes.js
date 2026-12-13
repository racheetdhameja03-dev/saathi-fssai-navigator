/* Saathi · Case Notes
   Welcome → workspace (documents · conversation · readiness) → case summary.
   Reuses the existing API: /api/sessions, /message, /document, /resolve, /voice, /pack.
   The ribbon is the owner's original image (assets/ribbon.webp); motion only moves, tilts and scales it. */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const RM = matchMedia("(prefers-reduced-motion: reduce)");
  const FINE = matchMedia("(hover: hover) and (pointer: fine)");
  const ss = sessionStorage;

  // ================================================================== strings
  const T = {
    en: {
      skip: "Skip to conversation", cnHint: "Open the case summary", langLabel: "Language",
      welcomeH: "Let’s talk.", welcomeQ: "What kind of food business do you run?",
      startVoice: "Start speaking", startText: "Start typing", attach: "Add document", composer: "Type your question…",
      composerLabel: "Your message", send: "Send", stop: "Stop listening", typeInstead: "Type instead", readAloud: "Read replies aloud",
      docsH: "Documents", readyH: "Your readiness", close: "Close", noDocs: "No documents yet.",
      sample: "Add the fictional sample ITR", docFine: "Use fictional documents only. A received file is not a verified requirement.",
      workH: "What would you like to know?", sug: "Which licence do I need?",
      back: "Back", proto: "Prototype · fictional business · nothing is submitted", sumH: "Case summary", officialSource: "Official source",
      requesting: "Asking for microphone permission…", listening: "Listening…", heard: (t) => `Heard: “${t}”`,
      srcBrowser: "browser speech recognition", srcSarvam: "Sarvam speech-to-text",
      micDenied: "Microphone blocked. You can type your question instead.",
      micMissing: "No microphone was found. You can type your question instead.",
      noRecognizer: "The microphone works, but this browser can’t turn speech into text. Type instead, or try Chrome or Edge.",
      noSpeech: "I didn’t catch anything. Try again or type instead.", voiceErr: "Voice didn’t work this time. Type instead, or try again.",
      thinking: "Saathi is checking…", sendErr: "Couldn’t reach Saathi. Your message is kept.", retry: "Retry",
      hiNote: "", heldLabel: "Your answer",
      st: { pending: "Waiting", uploading: "Uploading", received: "Received · not verified", failed: "Upload failed" },
      err: { 413: "Too large (10 MB max)", 400: "Not accepted", 404: "Case not found", net: "No connection" },
      remove: "Remove", open: "Open", readFrom: "Read from this file · not verified",
      noPreviewReload: "This file was received, but its preview isn’t kept after a page reload. Add it again to view it here.",
      unsupported: "Preview isn’t available for this file type. It is still listed as received.",
      notYetSent: "Not sent yet", pageWord: "page",
      g: ["Business profile", "Required documents", "Open questions"], quick: "Quick answers", yourCase: "Your case",
      ask: "Ask in chat", srcWord: "Source", underlying: "Underlying order",
      path: { registration: "Registration (Form A)", state_licence: "State Licence (Form B)", central_licence: "Central Licence (Form B)" },
      pathNone: "Not decided yet", provisional: "provisional", paused: "Paused: two turnover figures differ",
      fact: { confirmed: "confirmed", provisional: "provisional", conflict: "two figures", unknown: "not known yet" },
      app: { applicable: "applies", conditional: "conditional", unresolved: "unresolved", inapplicable: "not applicable" },
      evid: { missing: "not received", provided: "received · not verified", pending: "waiting for an answer", met: "condition met", not_met: "condition not met", na: "not needed" },
      nothingOpen: "Nothing open right now.", conflictItem: "Turnover: your figure and the ITR differ", jump: "Go to it",
      gapAsk: "Saathi still needs to know:", escTitle: "Needs an authorised person",
      draftExpert: "Draft a question for an expert", expertNote: "Editable. Saathi doesn’t send it anywhere.", copy: "Copy", copied: "Copied",
      holdKicker: "Pathway paused", holdH: "Same business and year?",
      holdWhy: "₹1.5 crore separates Registration from a State Licence. These figures fall on different sides, so nothing is decided until you answer.",
      saidFig: "You said", docFig: "ITR", period: "Period", business: "Business", source: "Source", notStated: "not stated",
      confirm: "Confirm ITR amount", correct: "Correct it", unsure: "Unsure", rightFig: "Right figure (optional)", markWrong: "Mark ITR as wrong", cancel: "Cancel",
      rejected: "You said this figure is wrong.", correction: "Your correction · no document yet", useItr: "Use the ITR amount after all", reupload: "Upload revised ITR or CA certificate",
      sum: { path: "Suggested pathway", facts: "Facts and where they came from", changed: "What changed", rule: "Rule applied", docs: "Documents", passages: "Official passages", pack: "Mock pack" },
      passageNote: "Quoted in the original English.", factCol: "Fact", valueCol: "Value", srcCol: "Source",
      packNote: "Every page is marked MOCK — NOT SUBMITTED. Nothing is filed anywhere.", download: "Download mock pack", openPack: "Open in new tab",
      noneYet: "Nothing yet.", turn: "turn", from: "from", to: "to", dated: "Dated", reference: "Reference", effective: "Effective",
      gaps: { kinds_of_business: "What the business does", turnover_inr: "Last year’s turnover", constitution: "Who owns the business", water_used_as_ingredient: "Whether water is an ingredient", in_notified_industrial_area: "Whether the unit is in a notified industrial area", sells_online: "Whether you sell online", has_qualified_technical_person: "Whether a qualified technical person supervises", states_of_operation: "How many states you operate in" },
      factLabel: { kinds_of_business: "Kind of business", turnover_inr: "Annual turnover", states_of_operation: "States", sells_online: "Sells online", water_used_as_ingredient: "Water as ingredient", in_notified_industrial_area: "Notified industrial area", constitution: "Constitution", has_qualified_technical_person: "Qualified technical person", product_category_uncertain: "Special product flagged" },
      docType: { itr: "ITR acknowledgement", photo_id: "Photo ID", photograph: "Photograph", premises_proof: "Proof of premises", water_report: "Water analysis report", layout_plan: "Layout plan", equipment_list: "Equipment list", food_categories: "Food categories list", authority_letter: "Authority letter", constitution_proof: "Proprietorship affidavit / deed", local_body_noc: "Municipal & pollution board NOC", fsms_plan: "FSMS plan", directors_list: "List of directors", other: "Other document" },
    },
    hi: {
      skip: "बातचीत पर जाएँ", cnHint: "केस का सारांश खोलें", langLabel: "भाषा",
      welcomeH: "चलिए, बात करें।", welcomeQ: "आपका खाने-पीने का क्या कारोबार है?",
      startVoice: "बोलकर शुरू करें", startText: "लिखकर शुरू करें", attach: "दस्तावेज़ जोड़ें", composer: "अपना सवाल लिखें…",
      composerLabel: "आपका संदेश", send: "भेजें", stop: "सुनना बंद करें", typeInstead: "लिखकर पूछें", readAloud: "जवाब पढ़कर सुनाएँ",
      docsH: "दस्तावेज़", readyH: "आपकी तैयारी", close: "बंद करें", noDocs: "अभी कोई दस्तावेज़ नहीं है।",
      sample: "काल्पनिक नमूना ITR जोड़ें", docFine: "सिर्फ़ काल्पनिक दस्तावेज़ इस्तेमाल करें। मिला हुआ दस्तावेज़ जाँची हुई ज़रूरत नहीं माना जाता।",
      workH: "आप क्या जानना चाहते हैं?", sug: "मुझे कौन सा लाइसेंस चाहिए?",
      back: "वापस", proto: "प्रोटोटाइप · काल्पनिक कारोबार · कुछ भी जमा नहीं होता", sumH: "केस का सारांश", officialSource: "आधिकारिक स्रोत",
      requesting: "माइक्रोफ़ोन की अनुमति माँगी जा रही है…", listening: "सुन रही हूँ…", heard: (t) => `सुना: “${t}”`,
      srcBrowser: "ब्राउज़र की वाक् पहचान", srcSarvam: "Sarvam वाक्-से-पाठ",
      micDenied: "माइक्रोफ़ोन बंद है। आप अपना सवाल लिख सकते हैं।",
      micMissing: "कोई माइक्रोफ़ोन नहीं मिला। आप अपना सवाल लिख सकते हैं।",
      noRecognizer: "माइक्रोफ़ोन चल रहा है, पर यह ब्राउज़र बोली को लिखे हुए शब्दों में नहीं बदल सकता। लिखकर पूछें, या Chrome/Edge आज़माएँ।",
      noSpeech: "कुछ सुनाई नहीं दिया। फिर से बोलें या लिखकर पूछें।", voiceErr: "इस बार आवाज़ काम नहीं आई। लिखकर पूछें या फिर कोशिश करें।",
      thinking: "साथी देख रही है…", sendErr: "साथी तक नहीं पहुँच सके। आपका संदेश सुरक्षित है।", retry: "फिर कोशिश करें",
      hiNote: "हिन्दी जवाब अभी उपलब्ध नहीं; जवाब Hinglish में है।", heldLabel: "आपका जवाब",
      st: { pending: "कतार में", uploading: "अपलोड हो रहा है", received: "मिल गया · जाँचा नहीं गया", failed: "अपलोड नहीं हुआ" },
      err: { 413: "बहुत बड़ी फ़ाइल (अधिकतम 10 MB)", 400: "स्वीकार नहीं हुई", 404: "केस नहीं मिला", net: "कनेक्शन नहीं है" },
      remove: "हटाएँ", open: "खोलें", readFrom: "इस फ़ाइल से पढ़ा गया · जाँचा नहीं गया",
      noPreviewReload: "यह फ़ाइल मिल चुकी है, पर पेज दोबारा खोलने पर उसका पूर्वावलोकन नहीं रहता। यहाँ देखने के लिए उसे फिर से जोड़ें।",
      unsupported: "इस तरह की फ़ाइल का पूर्वावलोकन उपलब्ध नहीं है। फ़ाइल फिर भी मिली हुई दर्ज है।",
      notYetSent: "अभी भेजा नहीं गया", pageWord: "पृष्ठ",
      g: ["कारोबार का ब्योरा", "ज़रूरी कागज़", "बाकी सवाल"], quick: "आम सवाल", yourCase: "आपका केस",
      ask: "चैट में पूछें", srcWord: "स्रोत", underlying: "मूल आदेश",
      path: { registration: "पंजीकरण (फ़ॉर्म A)", state_licence: "राज्य लाइसेंस (फ़ॉर्म B)", central_licence: "केंद्रीय लाइसेंस (फ़ॉर्म B)" },
      pathNone: "अभी तय नहीं", provisional: "अस्थायी", paused: "रुका हुआ: बिक्री के दो अलग आँकड़े",
      fact: { confirmed: "पक्का", provisional: "अस्थायी", conflict: "दो आँकड़े", unknown: "अभी पता नहीं" },
      app: { applicable: "लागू", conditional: "शर्त पर", unresolved: "तय नहीं", inapplicable: "लागू नहीं" },
      evid: { missing: "नहीं मिला", provided: "मिला · जाँचा नहीं गया", pending: "जवाब का इंतज़ार", met: "शर्त पूरी", not_met: "शर्त पूरी नहीं", na: "ज़रूरत नहीं" },
      nothingOpen: "अभी कुछ बाकी नहीं।", conflictItem: "बिक्री: आपका आँकड़ा और ITR अलग हैं", jump: "वहाँ जाएँ",
      gapAsk: "साथी को अभी यह जानना है:", escTitle: "अधिकृत व्यक्ति से पूछना ज़रूरी",
      draftExpert: "विशेषज्ञ के लिए सवाल तैयार करें", expertNote: "आप इसे बदल सकते हैं। साथी इसे कहीं नहीं भेजती।", copy: "कॉपी करें", copied: "कॉपी हो गया",
      holdKicker: "रास्ता रुका हुआ", holdH: "वही कारोबार और वही साल?",
      holdWhy: "₹1.5 करोड़ की सीमा पंजीकरण और राज्य लाइसेंस को अलग करती है। ये आँकड़े अलग-अलग तरफ़ हैं, इसलिए आपके जवाब तक कुछ तय नहीं होगा।",
      saidFig: "आपने बताया", docFig: "ITR", period: "अवधि", business: "कारोबार", source: "स्रोत", notStated: "नहीं बताया",
      confirm: "ITR की रकम सही है", correct: "इसे ठीक करें", unsure: "पक्का नहीं", rightFig: "सही आँकड़ा (वैकल्पिक)", markWrong: "ITR को गलत बताएँ", cancel: "रद्द करें",
      rejected: "आपने कहा यह आँकड़ा गलत है।", correction: "आपका सुधार · अभी कोई दस्तावेज़ नहीं", useItr: "फिर भी ITR की रकम मानें", reupload: "संशोधित ITR या CA प्रमाणपत्र अपलोड करें",
      sum: { path: "सुझाया गया रास्ता", facts: "तथ्य और उनका स्रोत", changed: "क्या बदला", rule: "लागू नियम", docs: "दस्तावेज़", passages: "आधिकारिक अंश", pack: "नमूना पैक" },
      passageNote: "मूल अंग्रेज़ी में उद्धृत।", factCol: "तथ्य", valueCol: "मान", srcCol: "स्रोत",
      packNote: "हर पृष्ठ पर MOCK — NOT SUBMITTED लिखा है। कहीं कुछ जमा नहीं होता।", download: "नमूना पैक डाउनलोड करें", openPack: "नए टैब में खोलें",
      noneYet: "अभी कुछ नहीं।", turn: "बारी", from: "से", to: "तक", dated: "दिनांक", reference: "संदर्भ", effective: "लागू",
      gaps: { kinds_of_business: "कारोबार क्या करता है", turnover_inr: "पिछले साल की बिक्री", constitution: "कारोबार किसके नाम है", water_used_as_ingredient: "क्या पानी सामग्री में जाता है", in_notified_industrial_area: "क्या इकाई अधिसूचित औद्योगिक क्षेत्र में है", sells_online: "क्या आप ऑनलाइन बेचते हैं", has_qualified_technical_person: "क्या योग्य तकनीकी व्यक्ति देखरेख करता है", states_of_operation: "कितने राज्यों में काम है" },
      factLabel: { kinds_of_business: "कारोबार का प्रकार", turnover_inr: "सालाना बिक्री", states_of_operation: "राज्य", sells_online: "ऑनलाइन बिक्री", water_used_as_ingredient: "पानी सामग्री में", in_notified_industrial_area: "अधिसूचित औद्योगिक क्षेत्र", constitution: "स्वामित्व", has_qualified_technical_person: "योग्य तकनीकी व्यक्ति", product_category_uncertain: "विशेष उत्पाद" },
      docType: { itr: "ITR पावती", photo_id: "फ़ोटो पहचान पत्र", photograph: "तस्वीर", premises_proof: "जगह का प्रमाण", water_report: "पानी जाँच रिपोर्ट", layout_plan: "लेआउट प्लान", equipment_list: "मशीनों की सूची", food_categories: "खाद्य श्रेणियों की सूची", authority_letter: "अधिकार पत्र", constitution_proof: "स्वामित्व शपथपत्र / डीड", local_body_noc: "नगर पालिका व प्रदूषण बोर्ड NOC", fsms_plan: "FSMS योजना", directors_list: "निदेशकों की सूची", other: "अन्य दस्तावेज़" },
    },
    hl: {
      skip: "Baatcheet par jaayein", cnHint: "Case ka saar kholein", langLabel: "Bhaasha",
      welcomeH: "Chaliye, baat karein.", welcomeQ: "Aapka khaane-peene ka kya kaarobaar hai?",
      startVoice: "Bolkar shuru karein", startText: "Likhkar shuru karein", attach: "Dastaavez jodein", composer: "Apna sawaal likhein…",
      composerLabel: "Aapka sandesh", send: "Bhejein", stop: "Sunna band karein", typeInstead: "Likhkar poochhein", readAloud: "Jawaab padhkar sunaayein",
      docsH: "Dastaavez", readyH: "Aapki taiyaari", close: "Band karein", noDocs: "Abhi koi dastaavez nahin hai.",
      sample: "Kaalpanik namoona ITR jodein", docFine: "Sirf kaalpanik (fictional) kaagaz istemaal karein. Mila hua kaagaz jaanchi hui zaroorat nahin maana jaata.",
      workH: "Aap kya jaanna chahte hain?", sug: "Mujhe kaunsa licence chahiye?",
      back: "Waapas", proto: "Prototype · kaalpanik kaarobaar · kuchh bhi jama nahin hota", sumH: "Case ka saar", officialSource: "Aadhikaarik srot",
      requesting: "Microphone ki anumati maangi ja rahi hai…", listening: "Sun rahi hoon…", heard: (t) => `Suna: “${t}”`,
      srcBrowser: "browser ki awaaz pehchaan", srcSarvam: "Sarvam speech-to-text",
      micDenied: "Microphone band hai. Aap apna sawaal likh sakte hain.",
      micMissing: "Koi microphone nahin mila. Aap apna sawaal likh sakte hain.",
      noRecognizer: "Microphone chal raha hai, par yeh browser boli ko likhe shabdon mein nahin badal sakta. Likhkar poochhein, ya Chrome/Edge aazmaayein.",
      noSpeech: "Kuchh sunaai nahin diya. Phir se bolein ya likhkar poochhein.", voiceErr: "Is baar awaaz kaam nahin aayi. Likhkar poochhein ya phir koshish karein.",
      thinking: "Saathi dekh rahi hai…", sendErr: "Saathi tak nahin pahunch sake. Aapka sandesh surakshit hai.", retry: "Phir koshish karein",
      hiNote: "", heldLabel: "Aapka jawaab",
      st: { pending: "Kataar mein", uploading: "Upload ho raha hai", received: "Mil gaya · jaancha nahin gaya", failed: "Upload nahin hua" },
      err: { 413: "Bahut badi file (zyada se zyada 10 MB)", 400: "Sweekaar nahin hui", 404: "Case nahin mila", net: "Connection nahin hai" },
      remove: "Hataayein", open: "Kholein", readFrom: "Is file se padha gaya · jaancha nahin gaya",
      noPreviewReload: "Yeh file mil chuki hai, par page dobaara kholne par uska preview nahin rehta. Yahaan dekhne ke liye use phir se jodein.",
      unsupported: "Is tarah ki file ka preview uplabdh nahin hai. File phir bhi mili hui darj hai.",
      notYetSent: "Abhi bheja nahin gaya", pageWord: "panna",
      g: ["Kaarobaar ka byaura", "Zaroori kaagaz", "Baaki sawaal"], quick: "Aam sawaal", yourCase: "Aapka case",
      ask: "Chat mein poochhein", srcWord: "Srot", underlying: "Mool aadesh",
      path: { registration: "Registration (Form A)", state_licence: "State Licence (Form B)", central_licence: "Central Licence (Form B)" },
      pathNone: "Abhi tay nahin", provisional: "abhi pakka nahin", paused: "Ruka hua: bikri ke do alag figure",
      fact: { confirmed: "pakka", provisional: "abhi pakka nahin", conflict: "do figure", unknown: "abhi pata nahin" },
      app: { applicable: "laagu", conditional: "shart par", unresolved: "tay nahin", inapplicable: "laagu nahin" },
      evid: { missing: "nahin mila", provided: "mila · jaancha nahin gaya", pending: "jawaab ka intezaar", met: "shart poori", not_met: "shart poori nahin", na: "zaroorat nahin" },
      nothingOpen: "Abhi kuchh baaki nahin.", conflictItem: "Bikri: aapka figure aur ITR alag hain", jump: "Wahaan jaayein",
      gapAsk: "Saathi ko abhi yeh jaanna hai:", escTitle: "Adhikrit vyakti se poochhna zaroori",
      draftExpert: "Expert ke liye sawaal taiyaar karein", expertNote: "Aap ise badal sakte hain. Saathi ise kahin nahin bhejti.", copy: "Copy karein", copied: "Copy ho gaya",
      holdKicker: "Raasta ruka hua", holdH: "Wahi kaarobaar aur wahi saal?",
      holdWhy: "₹1.5 crore ki seema Registration aur State Licence ko alag karti hai. Yeh figure alag-alag taraf hain, isliye aapke jawaab tak kuchh tay nahin hoga.",
      saidFig: "Aapne bataya", docFig: "ITR", period: "Avadhi", business: "Kaarobaar", source: "Srot", notStated: "nahin bataya",
      confirm: "ITR ki rakam sahi hai", correct: "Ise theek karein", unsure: "Pakka nahin", rightFig: "Sahi figure (zaroori nahin)", markWrong: "ITR ko galat batayein", cancel: "Radd karein",
      rejected: "Aapne kaha yeh figure galat hai.", correction: "Aapka sudhaar · abhi koi dastaavez nahin", useItr: "Phir bhi ITR ki rakam maanein", reupload: "Naya ITR ya CA certificate upload karein",
      sum: { path: "Sujhaaya gaya raasta", facts: "Tathya aur unka srot", changed: "Kya badla", rule: "Laagu niyam", docs: "Dastaavez", passages: "Aadhikaarik ansh", pack: "Namoona pack" },
      passageNote: "Mool angrezi mein uddhrit.", factCol: "Tathya", valueCol: "Maan", srcCol: "Srot",
      packNote: "Har panne par MOCK — NOT SUBMITTED likha hai. Kahin kuchh jama nahin hota.", download: "Namoona pack download karein", openPack: "Naye tab mein kholein",
      noneYet: "Abhi kuchh nahin.", turn: "baari", from: "se", to: "tak", dated: "Dinaank", reference: "Sandarbh", effective: "Laagu",
      gaps: { kinds_of_business: "Kaarobaar kya karta hai", turnover_inr: "Pichhle saal ki bikri", constitution: "Kaarobaar kiske naam hai", water_used_as_ingredient: "Kya paani saamagri mein jaata hai", in_notified_industrial_area: "Kya unit notified industrial area mein hai", sells_online: "Kya aap online bechte hain", has_qualified_technical_person: "Kya yogya technical vyakti dekhrekh karta hai", states_of_operation: "Kitne rajyon mein kaam hai" },
      factLabel: { kinds_of_business: "Kaarobaar ka prakaar", turnover_inr: "Saalana bikri", states_of_operation: "Rajya", sells_online: "Online bikri", water_used_as_ingredient: "Paani saamagri mein", in_notified_industrial_area: "Notified industrial area", constitution: "Swaamitva", has_qualified_technical_person: "Yogya technical vyakti", product_category_uncertain: "Vishesh utpaad" },
      docType: { itr: "ITR acknowledgement", photo_id: "Photo pehchaan patra", photograph: "Tasveer", premises_proof: "Jagah ka saboot", water_report: "Paani jaanch report", layout_plan: "Layout plan", equipment_list: "Machinon ki suchi", food_categories: "Khaadya shreniyon ki suchi", authority_letter: "Adhikaar patra", constitution_proof: "Swaamitva shapathpatra / deed", local_body_noc: "Nagar palika aur pollution board NOC", fsms_plan: "FSMS yojana", directors_list: "Directors ki suchi", other: "Anya dastaavez" },
    },
  };
  // Quick answers: FAQ_COPY.md, reviewed 13 December 2026. Curated, not ranked by search volume.
  const SRC = {
    A: [{ label: "FSSAI reform FAQ, Annexure 1 p. 2, Q2", url: "https://fssai.gov.in/upload/advisories/2026/03/69c6a23234827order_27032026.pdf#page=2" },
        { label: "Order dated 13 March 2026, paras 3–5", url: "https://www.fssai.gov.in/docs/food-law/advisory/69b4054bb6cd6Order%20dated%2013thMarch2026_Revised%20Turnover%20threshold.pdf#page=1", underlying: true }],
    B: [{ label: "FoSCoS, Documents required for Registration Certificate, p. 1, items 1–3", url: "https://foscos.fssai.gov.in/public/assets/docs/DocumentsrequiredforRegistrationCertificate.pdf#page=1" }],
    C: [{ label: "FoSCoS, Proof of possession of premises, p. 1", url: "https://foscos.fssai.gov.in/public/assets/docs/sample_docs/209_507_Proof_of_possession_of_premises.pdf#page=1" }],
    D: [{ label: "FoSCoS, Track Applications (reference number and captcha)", url: "https://foscos.fssai.gov.in/view-application" }],
    E: [{ label: "FSSAI reform FAQ, Annexure 1 p. 2, Q4", url: "https://fssai.gov.in/upload/advisories/2026/03/69c6a23234827order_27032026.pdf#page=2" }],
  };
  const FAQ = [
    [ // Business profile
      { ref: "A", q: { en: "Which turnover band applies?", hi: "मेरी सालाना बिक्री किस श्रेणी में आती है?", hl: "Meri saalana bikri kis shreni mein aati hai?" },
        a: { en: "For new applications from 1 April 2026, the turnover bands are Registration up to ₹1.5 crore, State above ₹1.5 crore through ₹50 crore, and Central above ₹50 crore. Check your business activity before confirming a personal recommendation.",
             hi: "1 अप्रैल 2026 से नए आवेदनों के लिए ₹1.5 करोड़ तक पंजीकरण, इससे अधिक और ₹50 करोड़ तक राज्य लाइसेंस, और ₹50 करोड़ से अधिक पर केंद्रीय लाइसेंस की बिक्री सीमा है। अपने कारोबार की गतिविधि भी जाँचें।",
             hl: "1 April 2026 se naye aavedan ke liye ₹1.5 crore tak panjikaran, usse zyada aur ₹50 crore tak rajya licence, aur ₹50 crore se zyada par kendriya licence ki bikri seema hai. Apne kaarobaar ka kaam bhi jaanch lein." } },
      { ref: "A", q: { en: "What if I am exactly on the limit?", hi: "मेरी बिक्री ठीक सीमा पर हो तो?", hl: "Meri bikri theek seema par ho toh?" },
        a: { en: "On turnover alone, exactly ₹1.5 crore falls in Registration and exactly ₹50 crore in State.",
             hi: "केवल बिक्री के आधार पर ठीक ₹1.5 करोड़ पंजीकरण में और ठीक ₹50 करोड़ राज्य लाइसेंस की श्रेणी में आते हैं।",
             hl: "Sirf bikri ke hisaab se theek ₹1.5 crore panjikaran mein aur theek ₹50 crore rajya licence ki shreni mein aate hain." } },
    ],
    [ // Required documents
      { ref: "B", q: { en: "What should I prepare for Registration?", hi: "पंजीकरण के लिए कौन से कागज़ चाहिए?", hl: "Panjikaran ke liye kaun se kaagaz chahiye?" },
        a: { en: "Prepare a photo and a government-issued photo ID. Include business address proof if the business address differs from the one on the ID.",
             hi: "अपनी तस्वीर और सरकारी फोटो पहचान पत्र तैयार रखें। कारोबार का पता पहचान पत्र से अलग है तो उस पते का प्रमाण भी रखें।",
             hl: "Apni tasveer aur sarkaari photo pehchaan patra taiyaar rakhein. Kaarobaar ka pata pehchaan patra se alag hai toh us pate ka saboot bhi rakhein." } },
      { ref: "C", q: { en: "Can I use a rent agreement?", hi: "किराये की दुकान का क्या प्रमाण दूँ?", hl: "Kiraaye ki dukaan ka kya saboot doon?" },
        a: { en: "Where proof of possession is required, FoSCoS lists a clear scan of the applicable rent or lease agreement as an example.",
             hi: "जहाँ परिसर पर अधिकार का प्रमाण माँगा गया है, वहाँ किराये या पट्टे के करार की साफ़ प्रति एक विकल्प है।",
             hl: "Jahaan jagah par adhikaar ka saboot maanga gaya hai, wahaan kiraaye ya patte ke karaar ki saaf prati ek vikalp hai." } },
    ],
    [ // Open questions
      { ref: "D", q: { en: "Where can I track a submitted application?", hi: "जमा किए गए आवेदन का हाल कहाँ देखूँ?", hl: "Jama kiye gaye aavedan ka haal kahaan dekhoon?" },
        a: { en: "Open Track Applications on FoSCoS. Enter the reference number of the submitted application and the displayed captcha. A Saathi mock pack does not generate this number.",
             hi: "FoSCoS पर आवेदन की स्थिति देखने वाला पृष्ठ खोलें। जमा किए गए आवेदन का संदर्भ क्रमांक और दिखाया गया कैप्चा भरें। साथी के नमूने से यह क्रमांक जारी नहीं होता।",
             hl: "FoSCoS par aavedan ki sthiti dekhne waala panna kholein. Jama kiye gaye aavedan ka sandarbh kramaank aur dikhaaya gaya captcha bharein. Saathi ke namoone se yeh kramaank jaari nahin hota." } },
      { ref: "E", q: { en: "Will I need to renew?", hi: "क्या नवीनीकरण कराना होगा?", hl: "Kya naveenikaran karaana hoga?" },
        a: { en: "Under the 2026 perpetual-validity reform, licences and registrations remain valid unless suspended, cancelled or surrendered. Ongoing compliance duties still apply. Check the current record for an existing case.",
             hi: "2026 की व्यवस्था में लाइसेंस और पंजीकरण निलंबन, रद्द होने या वापस किए जाने तक मान्य रहते हैं। बाकी नियमों का पालन जारी रखना होता है। पुराने मामले का मौजूदा रिकॉर्ड जाँचें।",
             hl: "2026 ki vyavastha mein licence aur panjikaran nilamban, radd hone ya waapas kiye jaane tak maanya rehte hain. Baaki niyamon ka paalan jaari rakhna hota hai. Puraane maamle ka maujooda record jaanchein." } },
    ],
  ];
  const GROUP_ICON = ["#i-shop", "#i-doc", "#i-dots"];
  const LANG_NAME = { en: "English", hi: "हिन्दी", hl: "Hinglish" };
  const HTML_LANG = { en: "en", hi: "hi", hl: "hi-Latn" };
  const SPEECH_LANG = { en: "en-IN", hi: "hi-IN", hl: "en-IN" };
  const LOCALE = { en: "en-IN", hi: "hi-IN", hl: "en-IN" };

  let lang = localStorage.getItem("cn.lang") || "hl";
  if (!T[lang]) lang = "hl";
  const t = (k) => T[lang][k] ?? T.en[k];

  // ================================================================== state
  let S = null;                       // server view
  let sid = localStorage.getItem("saathi.sid");
  let speechStatus = { stt: "browser" };
  let view = "welcome";
  let openGroup = -1;
  const openQ = new Set();
  const outbox = [];                  // messages not yet answered: {id, text, state: sending|failed}
  const docs = [];                    // client-side file list, one entry per selected file
  let docSeq = 0, uploading = false, readAloud = false, holdUi = null;

  // ================================================================== api
  async function api(path, opts = {}) {
    const r = await fetch(path, opts);
    if (!r.ok) { const e = new Error(`HTTP ${r.status}`); e.status = r.status; throw e; }
    return r.json();
  }
  const postJSON = (path, body) => api(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  async function ensureSession() {
    if (S) return S;
    if (sid) { try { return accept(await api(`/api/sessions/${sid}`), true); } catch (e) { if (e.status !== 404) throw e; } }
    const v = await postJSON("/api/sessions", {});
    sid = v.id; localStorage.setItem("saathi.sid", sid);
    return accept(v, true);
  }
  function accept(v, force) {
    if (!force && S && v.turn < S.turn) return S;   // an older response arrived late
    S = v; renderCase(); return S;
  }

  // ================================================================== ribbon motion
  const ribbon = $("#ribbon"), tiltEl = $("#ribbonTilt");
  const lowPower = !!(navigator.connection && navigator.connection.saveData) || (navigator.hardwareConcurrency || 8) <= 2 || (navigator.deviceMemory || 8) <= 2;
  let still = RM.matches || lowPower;
  if (navigator.getBattery) navigator.getBattery().then((b) => { const upd = () => setStill(RM.matches || lowPower || (!b.charging && b.level <= .2)); b.addEventListener("levelchange", upd); b.addEventListener("chargingchange", upd); upd(); }).catch(() => {});
  RM.addEventListener("change", () => setStill(RM.matches || lowPower));
  function setStill(v) { still = v; document.body.classList.toggle("still", v); if (v) { Object.assign(R, { rx: 0, ry: 0, rz: 0, rs: 1, vx: 0, vy: 0, vz: 0, vs: 0 }); applyR(); } }
  document.body.classList.toggle("still", still);
  const R = { rx: 0, ry: 0, rz: 0, rs: 1, vx: 0, vy: 0, vz: 0, vs: 0 };   // current + velocity
  const G = { pointer: { x: 0, y: 0 }, lean: { y: 0, z: 0 }, press: 1, amp: 1 }; // goals by source
  let rRaf = 0;
  function applyR() {
    tiltEl.style.setProperty("--rx", R.rx.toFixed(3) + "deg");
    tiltEl.style.setProperty("--ry", R.ry.toFixed(3) + "deg");
    tiltEl.style.setProperty("--rz", R.rz.toFixed(3) + "deg");
    tiltEl.style.setProperty("--rs", R.rs.toFixed(4));
  }
  function goal() {
    let x = G.pointer.x, y = G.pointer.y + G.lean.y;
    const m = Math.hypot(x, y); if (m > 3) { x *= 3 / m; y *= 3 / m; }   // never more than 3° of tilt
    return { rx: x, ry: y, rz: G.lean.z, rs: G.press * G.amp };
  }
  function stepR() {
    rRaf = 0;
    if (still || document.hidden) return;
    const g = goal(), k = .075, d = .8;          // spring: damped return, slight settle
    let moving = false;
    for (const [c, v] of [["rx", "vx"], ["ry", "vy"], ["rz", "vz"], ["rs", "vs"]]) {
      R[v] = (R[v] + (g[c] - R[c]) * k) * d; R[c] += R[v];
      if (Math.abs(g[c] - R[c]) > (c === "rs" ? 1e-4 : .005) || Math.abs(R[v]) > 1e-4) moving = true; else { R[c] = g[c]; R[v] = 0; }
    }
    applyR();
    if (moving) rRaf = requestAnimationFrame(stepR);
  }
  const kickR = () => { if (!rRaf && !still && !document.hidden) rRaf = requestAnimationFrame(stepR); };
  let pmRaf = 0, lastPt = null;
  addEventListener("pointermove", (e) => {
    if (!FINE.matches || e.pointerType !== "mouse") return;
    lastPt = e; if (pmRaf) return;
    pmRaf = requestAnimationFrame(() => {
      pmRaf = 0; const r = ribbon.getBoundingClientRect(); if (!r.width) return;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2, rad = r.width * .36;   // ribbon itself is ~72% of the image width
      const dx = (lastPt.clientX - cx) / rad, dy = (lastPt.clientY - cy) / rad, dist = Math.hypot(dx, dy);
      const prox = Math.max(0, Math.min(1, 1 - (dist - 1) / 2.2));                       // full inside the mark, fades by ~3 radii
      const cl = (v) => Math.max(-1, Math.min(1, v));
      G.pointer.x = -cl(dy) * 3 * prox; G.pointer.y = cl(dx) * 3 * prox; kickR();
    });
  }, { passive: true });
  document.addEventListener("pointerleave", () => { G.pointer.x = G.pointer.y = 0; kickR(); });
  addEventListener("blur", () => { G.pointer.x = G.pointer.y = 0; kickR(); });
  $$(".entry-btn").forEach((b) => {
    const lean = +b.dataset.lean;
    b.addEventListener("focus", () => { if (b.matches(":focus-visible")) { G.lean = { y: lean * 2.2, z: lean * 1.6 }; kickR(); } });
    b.addEventListener("blur", () => { G.lean = { y: 0, z: 0 }; kickR(); });
  });
  const pressOn = (e) => { if (e.pointerType === "touch" || e.pointerType === "pen") { G.press = .965; kickR(); } };
  const pressOff = () => { if (G.press !== 1) { G.press = 1; kickR(); } };
  for (const el of [ribbon.parentElement, ...$$(".entry-btn")]) { el.addEventListener("pointerdown", pressOn); }
  addEventListener("pointerup", pressOff); addEventListener("pointercancel", pressOff);
  document.addEventListener("visibilitychange", () => { document.body.classList.toggle("paused", document.hidden); if (!document.hidden) kickR(); });

  function placeRibbon(slot, animate) {
    if (ribbon.parentElement === slot) return;
    const first = ribbon.getBoundingClientRect();
    slot.appendChild(ribbon);
    if (!animate || still || !first.width) return;
    const last = ribbon.getBoundingClientRect();
    if (!last.width) return;
    ribbon.animate([{ transform: `translate(${first.left - last.left}px, ${first.top - last.top}px) scale(${first.width / last.width})` }, { transform: "none" }],
      { duration: 400, easing: "cubic-bezier(.2,.7,.2,1)" });
  }

  // ================================================================== views + history
  function show(v, { animate = false, push = false, focus = null } = {}) {
    const prev = view; view = v;
    const firstRect = ribbon.getBoundingClientRect();
    document.body.dataset.view = v;
    $("#welcome").hidden = v !== "welcome";
    $("#work").hidden = v !== "work";
    $("#summary").hidden = v !== "summary";
    if (push) history.pushState({ view: v }, "", v === "welcome" ? location.pathname : `#${v === "work" ? "case" : "summary"}`);
    if (v === "welcome") placeRibbon($("#slotWelcome"), false);
    if (v === "work") {
      if (animate && prev === "welcome" && !still && firstRect.width) {
        $("#slotWork").appendChild(ribbon);
        const last = ribbon.getBoundingClientRect();
        ribbon.animate([{ transform: `translate(${firstRect.left - last.left}px, ${firstRect.top - last.top}px) scale(${firstRect.width / last.width})` }, { transform: "none" }],
          { duration: 400, easing: "cubic-bezier(.2,.7,.2,1)" });
      } else placeRibbon($("#slotWork"), false);
    }
    if (v === "summary") renderSummary();
    closeDrawers(false);
    if (focus) requestAnimationFrame(() => focus.focus({ preventScroll: v !== "summary" }));
  }
  addEventListener("popstate", (e) => {
    const v = e.state?.view || viewFromHash();
    show(v, { focus: v === "work" ? $("#input") : v === "summary" ? $("#summary") : $("#startVoice") });
  });
  const viewFromHash = () => (location.hash === "#case" ? "work" : location.hash === "#summary" ? "summary" : "welcome");

  async function enter(mode) {
    stopVoiceNote();
    // controls respond at once: the workspace opens before any network or permission call
    show("work", { animate: true, push: view !== "work" });
    if (mode === "text") { $("#input").focus({ preventScroll: true }); }
    ensureSession().catch(() => {});
    if (mode === "voice") { readAloud = !!window.speechSynthesis; syncSpeakBtn(); startVoice(); }
  }
  $("#startVoice").addEventListener("click", () => enter("voice"));
  $("#startText").addEventListener("click", () => enter("text"));
  $("#brandLink").addEventListener("click", (e) => { e.preventDefault(); if (view !== "welcome") show("welcome", { push: true, focus: $("#startVoice") }); });
  $("#caseNotesBtn").addEventListener("click", async () => {
    if (view === "summary") return;
    show("summary", { push: true, focus: $("#summary") });
    try { await ensureSession(); renderSummary(); } catch { /* summary shows what it has */ }
  });
  $("#sumBack").addEventListener("click", () => { if (history.state?.view === "summary") history.back(); else show("work", { push: true, focus: $("#input") }); });

  // ================================================================== language
  function applyLang() {
    document.body.dataset.lang = lang;
    document.documentElement.lang = HTML_LANG[lang];
    $$("[data-t]").forEach((el) => { const v = t(el.dataset.t); if (typeof v === "string") el.textContent = v; });
    $("#input").placeholder = t("composer");
    $("#langName").textContent = LANG_NAME[lang];
    $$("#langMenu [data-lang]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.lang === lang)));
    buildGroups();
    renderCase();
    if (view === "summary") renderSummary();
  }
  const langBtn = $("#langBtn"), langMenu = $("#langMenu");
  function toggleLang(open) {
    langMenu.hidden = !open; langBtn.setAttribute("aria-expanded", String(open));
    if (open) (langMenu.querySelector("[aria-checked=true]") || langMenu.querySelector("button")).focus();
  }
  langBtn.addEventListener("click", () => toggleLang(langMenu.hidden));
  langMenu.addEventListener("click", (e) => {
    const b = e.target.closest("[data-lang]"); if (!b) return;
    const back = window.__lastFocus;
    lang = b.dataset.lang; localStorage.setItem("cn.lang", lang); toggleLang(false); applyLang();
    // keep focus where the person was (the draft, a question, a control)
    (back && document.contains(back) ? back : langBtn).focus({ preventScroll: true });
    announce(LANG_NAME[lang]);
  });
  langMenu.addEventListener("keydown", (e) => {
    const items = $$("button", langMenu), i = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    if (e.key === "Escape") { toggleLang(false); langBtn.focus(); }
    if (e.key === "Tab") toggleLang(false);
  });
  document.addEventListener("focusin", (e) => { if (!langMenu.contains(e.target) && e.target !== langBtn) window.__lastFocus = e.target; });
  document.addEventListener("pointerdown", (e) => { if (!langMenu.hidden && !e.target.closest(".lang")) toggleLang(false); });

  // ================================================================== composer + drafts
  const input = $("#input");
  input.value = ss.getItem("cn.draft") || "";
  const grow = () => { input.style.height = "auto"; const h = input.scrollHeight; input.style.height = Math.min(h, 200) + "px"; input.classList.toggle("scrolls", h > 200); };
  input.addEventListener("input", () => { ss.setItem("cn.draft", input.value); grow(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("#composer").requestSubmit(); }
  });
  $("#composer").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim(); if (!text) { input.focus(); return; }
    input.value = ""; ss.setItem("cn.draft", ""); grow();
    send(text);
  });
  $("#sugBtn").addEventListener("click", () => send(t("sug")));

  async function send(text, meta = {}) {
    const item = { id: `o${Date.now()}${Math.random().toString(16).slice(2, 6)}`, text, state: "sending", voice: !!meta.voice };
    outbox.push(item); renderLog(true);
    try {
      await ensureSession();
      const v = await postJSON(`/api/sessions/${sid}/message`, { text, lang: SPEECH_LANG[lang] });
      outbox.splice(outbox.indexOf(item), 1);
      accept(v); renderLog(true); speakLatest();
      announceReply();
    } catch (e) {
      item.state = "failed"; renderLog(true);
    }
  }

  // ================================================================== transcript
  const log = $("#log"), scroller = $("#chatScroll");
  const nearBottom = () => scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 80;
  function replyText(m) {
    if (lang === "en") return m.gloss || m.text;
    return m.text;
  }
  function fmtTime(ts) {
    try { return new Intl.DateTimeFormat(LOCALE[lang], { hour: "numeric", minute: "2-digit", day: "numeric", month: "short" }).format(new Date(ts)); } catch { return ""; }
  }
  function docIndexFor(entry) {
    if (!S) return -1;
    return S.documents.findIndex((d) => d.turn === entry.turn && d.name === entry.doc);
  }
  function renderLog(stick) {
    const keep = stick || nearBottom();
    const parts = [];
    const tr = (S?.transcript || []).filter((m) => !(m.role === "assistant" && m.turn === 0));
    for (const m of tr) {
      if (m.role === "user" && m.doc) {
        const di = docIndexFor(m);
        const ex = Object.entries(m.extract || {}).map(([k, v]) => `<div class="extract">${esc(t("factLabel")[k] || k)}: <b>${esc(v)}</b><small>${esc(t("readFrom"))}</small></div>`).join("");
        parts.push(`<li class="msg msg-doc"><button class="doc-chip" type="button" data-doc-server="${di}"><svg class="i"><use href="#i-doc"/></svg>${esc(m.doc)}</button>${ex}</li>`);
      } else if (m.role === "user") {
        parts.push(`<li class="msg msg-user">${esc(m.text)}</li>`);
      } else {
        const cites = (m.cites || []).map((c) => `<button class="cite" type="button" data-src="${esc(c)}">${esc(c)} ↗</button>`).join("");
        const note = lang === "hi" && t("hiNote") ? `<span class="note">${esc(t("hiNote"))}</span>` : "";
        parts.push(`<li class="msg msg-ai${cites ? " has-margin" : ""}"><p lang="${lang === "en" ? "en" : "hi-Latn"}">${esc(replyText(m))}</p>${note}${cites ? `<div class="margin">${cites}</div>` : ""}</li>`);
      }
    }
    for (const o of outbox) {
      parts.push(`<li class="msg msg-user ${o.state === "sending" ? "is-sending" : ""}">${esc(o.text)}${o.state === "failed" ? `<span class="meta">${esc(t("notYetSent"))}</span>` : ""}</li>`);
      if (o.state === "sending") parts.push(`<li class="msg msg-ai thinking" aria-hidden="true">${esc(t("thinking"))}</li>`);
      else parts.push(`<li class="msg msg-ai msg-err" role="alert">${esc(t("sendErr"))}<button class="textlink" type="button" data-retry="${o.id}">${esc(t("retry"))}</button></li>`);
    }
    if (S?.pending?.kind === "conflict") parts.push(holdCard());
    log.innerHTML = parts.join("");
    $("#suggest").hidden = tr.some((m) => m.role === "user") || outbox.length > 0;
    wireHold();
    if (keep) requestAnimationFrame(() => { scroller.scrollTop = scroller.scrollHeight; });
  }
  log.addEventListener("click", (e) => {
    const c = e.target.closest("[data-src]"); if (c) return openSource(c.dataset.src, c);
    const d = e.target.closest("[data-doc-server]"); if (d) return openDocByServer(+d.dataset.docServer, d);
    const r = e.target.closest("[data-retry]");
    if (r) { const o = outbox.find((x) => x.id === r.dataset.retry); if (o) { outbox.splice(outbox.indexOf(o), 1); send(o.text); } }
  });
  let lastAnnounced = 0;
  function announceReply() {
    const m = [...(S?.transcript || [])].reverse().find((x) => x.role === "assistant");
    if (m && m.turn !== lastAnnounced) { lastAnnounced = m.turn; $("#logLive").textContent = replyText(m); }
  }

  // ------------------------------------------------------------------ the hold (turnover discrepancy)
  const crore = (v) => {
    if (v == null) return "—";
    const n = v / 1e7; const s = n.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
    return lang === "hi" ? `₹${s} करोड़` : `₹${s} crore`;
  };
  function holdData() {
    const p = S?.pending; if (p?.kind !== "conflict") return null;
    const cands = p.candidates || [];
    const docC = [...cands].reverse().find((c) => c.source.startsWith("document"));
    const voiceC = [...cands].reverse().find((c) => !c.source.startsWith("document"));
    const docMeta = [...S.documents].reverse().find((d) => d.type === "itr")?.meta || {};
    const kind = S.facts.find((f) => f.name === "kinds_of_business")?.value;
    return { p, docC, voiceC, docMeta, kind, rejected: !!p.rejected, unsure: !!p.unsure };
  }
  function holdCard() {
    const d = holdData(); if (!d) return "";
    const ui = holdUi || "choices";
    const said = d.voiceC?.source.startsWith("owner correction") ? t("correction") : (d.voiceC?.source || "");
    const docStruck = d.rejected ? "struck" : "";
    const actions = d.rejected || d.unsure
      ? `<div class="hold-note" role="status">${esc(lastReply())}</div>
         <div class="hold-actions" style="margin-top:12px"><input type="file" class="sr-file" data-hold-upload multiple accept=".pdf,.txt,.png,.jpg,.jpeg,.webp" tabindex="-1" aria-hidden="true"><button class="btn" type="button" data-hold-pick>${esc(t("reupload"))}</button>
         <button class="textlink" type="button" data-resolve="confirm_document">${esc(t("useItr"))}</button></div>`
      : ui === "correct"
        ? `<form class="correct-form" data-correct><label for="corrIn">${esc(t("rightFig"))}</label><input id="corrIn" inputmode="decimal" placeholder="1.45 crore">
           <button class="btn btn-solid" type="submit">${esc(t("markWrong"))}</button><button class="textlink" type="button" data-cancel>${esc(t("cancel"))}</button></form>`
        : `<div class="hold-actions"><button class="btn btn-solid" type="button" data-resolve="confirm_document">${esc(t("confirm"))}</button>
           <button class="textlink" type="button" data-ui="correct">${esc(t("correct"))}</button>
           <button class="textlink" type="button" data-resolve="unsure">${esc(t("unsure"))}</button></div>`;
    return `<li class="msg case-hold" id="hold" tabindex="-1" aria-labelledby="holdH">
      <p class="kicker">${esc(t("holdKicker"))}</p><h3 id="holdH">${esc(t("holdH"))}</h3><p class="why">${esc(t("holdWhy"))}</p>
      <div class="figures">
        <div class="fig"><span class="src-k">${esc(t("saidFig"))}</span><b>${esc(crore(d.voiceC?.value))}</b>
          <dl><dt>${esc(t("source"))}</dt><dd>${esc(said)}</dd><dt>${esc(t("period"))}</dt><dd>${esc(t("notStated"))}</dd><dt>${esc(t("business"))}</dt><dd>${esc(d.kind || t("notStated"))}</dd></dl></div>
        <div class="fig"><span class="src-k">${esc(t("docFig"))} ${d.docMeta.assessment_year ? "· AY " + esc(d.docMeta.assessment_year) : ""}</span><b class="${docStruck}">${esc(crore(d.docC?.value))}</b>
          <dl><dt>${esc(t("source"))}</dt><dd>${esc(d.docC?.source || "")}</dd><dt>${esc(t("period"))}</dt><dd>${d.docMeta.financial_year ? "FY " + esc(d.docMeta.financial_year) : esc(t("notStated"))}</dd><dt>${esc(t("business"))}</dt><dd lang="en">${esc(d.docMeta.business || t("notStated"))}</dd></dl>
          ${d.rejected ? `<p class="kicker" style="color:var(--red);margin-top:6px;text-transform:none;letter-spacing:0">${esc(t("rejected"))}</p>` : ""}</div>
      </div>${actions}</li>`;
  }
  function lastReply() { const m = [...(S?.transcript || [])].reverse().find((x) => x.role === "assistant"); return m ? replyText(m) : ""; }
  function wireHold() {
    const h = $("#hold"); if (!h) return;
    $$("[data-resolve]", h).forEach((b) => b.addEventListener("click", () => resolve(b.dataset.resolve)));
    $("[data-ui=correct]", h)?.addEventListener("click", () => { holdUi = "correct"; renderLog(); $("#corrIn")?.focus(); });
    $("[data-cancel]", h)?.addEventListener("click", () => { holdUi = null; renderLog(); $("[data-ui=correct]", $("#hold"))?.focus(); });
    $("[data-correct]", h)?.addEventListener("submit", (e) => { e.preventDefault(); resolve("reject_document", parseAmount($("#corrIn").value)); });
    $("[data-hold-pick]", h)?.addEventListener("click", () => $("[data-hold-upload]", h).click());
    $("[data-hold-upload]", h)?.addEventListener("change", (e) => { addFiles(e.target.files, "itr"); e.target.value = ""; });
  }
  function parseAmount(s) {
    const m = String(s || "").replace(/,/g, "").match(/([\d.]+)\s*(crore|cr|करोड़|lakh|lac|लाख)?/i);
    if (!m) return null;
    const n = parseFloat(m[1]); if (!isFinite(n)) return null;
    const u = (m[2] || "").toLowerCase();
    return u.startsWith("l") || u === "लाख" ? n * 1e5 : u ? n * 1e7 : n >= 1e5 ? n : n * 1e7;
  }
  async function resolve(choice, value) {
    try {
      const v = await postJSON(`/api/sessions/${sid}/resolve`, value ? { choice, value } : { choice });
      holdUi = null; accept(v); renderLog(true); speakLatest(); announceReply();
      if (S.pending?.kind === "conflict") $("#hold")?.focus({ preventScroll: true });
    } catch (e) { announce(t("sendErr")); }
  }

  // ================================================================== documents
  const TYPE_RULES = [[/itr|acknowledg|income.?tax/i, "itr"], [/rent|lease|premis|possession|electric|bijli/i, "premises_proof"], [/aadhaar|aadhar|\bpan\b|voter|passport|photo.?id|\bid\b/i, "photo_id"],
    [/photo|selfie|passport.?size/i, "photograph"], [/water|paani/i, "water_report"], [/layout|blueprint/i, "layout_plan"], [/equipment|machine/i, "equipment_list"],
    [/categor/i, "food_categories"], [/authori[sz]/i, "authority_letter"], [/affidavit|deed|partnership/i, "constitution_proof"], [/noc/i, "local_body_noc"], [/fsms/i, "fsms_plan"], [/director/i, "directors_list"]];
  const guessType = (name) => (TYPE_RULES.find(([re]) => re.test(name)) || [0, "other"])[1];
  const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

  function addFiles(list, forceType) {
    const files = [...(list || [])]; if (!files.length) return;
    for (const f of files) {
      const sameName = docRows().filter((d) => d.name === f.name).length;   // same-name files stay separate items
      docs.push({ id: `d${++docSeq}`, file: f, name: f.name, dup: sameName ? sameName + 1 : 0, size: f.size, mime: f.type, type: forceType || guessType(f.name),
        status: "pending", progress: 0, error: null, serverIndex: -1, url: null, isNew: true, added: Date.now() });
    }
    renderDocs();
    announce(`${files.length} · ${t("st").pending}`);
    pump();
  }
  $("#fileA").addEventListener("change", (e) => { addFiles(e.target.files); e.target.value = ""; });
  $("#fileB").addEventListener("change", (e) => { addFiles(e.target.files); e.target.value = ""; });
  $("#sampleBtn").addEventListener("click", async () => {
    try {
      const txt = await (await fetch("/api/demo/SAMPLE_ITR_acknowledgement_FICTIONAL.txt")).text();
      addFiles([new File([txt], "SAMPLE_ITR_acknowledgement_FICTIONAL.txt", { type: "text/plain" })], "itr");
    } catch { announce(t("err").net); }
  });

  async function pump() {
    if (uploading) return;
    const d = docs.find((x) => x.status === "pending"); if (!d) return;
    uploading = true;
    try { await ensureSession(); await uploadOne(d); } catch (e) { d.status = "failed"; d.error = e.status || "net"; }
    uploading = false; renderDocs(); pump();
  }
  function uploadOne(d) {
    return new Promise((res) => {
      d.status = "uploading"; d.progress = 0; d.error = null; renderDocs();
      const fd = new FormData(); fd.append("doc_type", d.type); fd.append("file", d.file, d.name);
      const x = new XMLHttpRequest();
      x.open("POST", `/api/sessions/${sid}/document`);
      x.upload.onprogress = (e) => { if (e.lengthComputable) { d.progress = e.loaded / e.total; updateDocRow(d); } };
      x.onload = () => {
        if (x.status >= 200 && x.status < 300) {
          const v = JSON.parse(x.responseText);
          d.status = "received"; d.serverIndex = v.documents.length - 1;
          accept(v, true); renderLog(true); speakLatest(); announceReply();
          announce(`${d.name} · ${t("st").received}`);
        } else { d.status = "failed"; d.error = x.status; announce(`${d.name} · ${t("st").failed}`); }
        res();
      };
      x.onerror = () => { d.status = "failed"; d.error = "net"; announce(`${d.name} · ${t("st").failed}`); res(); };
      x.send(fd);
    });
  }
  function docRows() {
    // every selected file, plus documents the case already holds from before a reload
    const rows = [...docs];
    (S?.documents || []).forEach((sd, i) => { if (!docs.some((d) => d.serverIndex === i)) rows.push({ id: `s${i}`, name: sd.name, type: sd.type, status: "received", serverIndex: i, file: null, size: null, fromServer: true, turn: sd.turn }); });
    return rows;
  }
  function thumb(d) {
    const ext = (d.name.split(".").pop() || "").toUpperCase().slice(0, 4);
    if (d.file && /^image\//.test(d.mime)) { d.url = d.url || URL.createObjectURL(d.file); return `<span class="thumb"><img src="${d.url}" alt=""></span>`; }
    if (d.file && (/^text\//.test(d.mime) || /\.(txt|md|csv)$/i.test(d.name))) {
      if (d.peek == null) { d.peek = ""; d.file.slice(0, 600).text().then((s) => { d.peek = s; updateDocRow(d, true); }); }
      return `<span class="thumb"><pre>${esc(d.peek)}</pre><span class="tag">${esc(ext)}</span></span>`;
    }
    return `<span class="thumb"><span class="lines"></span><span class="tag">${esc(ext || "DOC")}</span></span>`;
  }
  function docRowHTML(d) {
    const st = t("st")[d.status];
    const cls = d.status === "received" ? "ok" : d.status === "failed" ? "fail" : "wait";
    const errTxt = d.status === "failed" ? ` · ${esc(t("err")[d.error] || t("err").net)}` : "";
    const pct = d.status === "uploading" ? ` ${Math.round(d.progress * 100)}%` : "";
    const meta = [t("docType")[d.type] || d.type, d.size != null ? kb(d.size) : null, d.dup ? `#${d.dup}` : null].filter(Boolean).join(" · ");
    return `<li class="doc ${d.isNew ? "is-new" : ""}" data-doc="${d.id}">
      <button class="doc-open" type="button" data-open="${d.id}">${thumb(d)}<span class="doc-text"><span class="doc-name">${esc(d.name)}</span><span class="doc-meta">${esc(meta)}</span></span></button>
      <div class="doc-state"><span class="doc-status ${cls}" data-st>${esc(st)}${pct}${errTxt}</span>
      ${d.status === "uploading" || d.status === "pending" ? `<span class="bar ${d.status === "pending" || !d.progress ? "indet" : ""}"><i style="width:${Math.round(d.progress * 100)}%"></i></span>` : ""}
      ${d.status === "failed" ? `<span class="doc-actions"><button class="textlink" type="button" data-retry-doc="${d.id}">${esc(t("retry"))}</button><button class="textlink" type="button" data-remove-doc="${d.id}">${esc(t("remove"))}</button></span>` : ""}</div></li>`;
  }
  function renderDocs() {
    const rows = docRows();
    $("#docList").innerHTML = rows.map(docRowHTML).join("");
    rows.forEach((d) => { d.isNew = false; });
    $("#docEmpty").hidden = rows.length > 0;
    $("#docCountBadge").textContent = rows.length || "";
  }
  function updateDocRow(d, full) {
    const li = $(`[data-doc="${d.id}"]`); if (!li) return;
    if (full) { li.outerHTML = docRowHTML(d); return; }
    const st = $("[data-st]", li); if (st) st.textContent = `${t("st")[d.status]} ${Math.round(d.progress * 100)}%`;
    const bar = $(".bar", li); if (bar) { bar.classList.toggle("indet", !d.progress); $("i", bar).style.width = `${Math.round(d.progress * 100)}%`; }
  }
  $("#docList").addEventListener("click", (e) => {
    const o = e.target.closest("[data-open]"); if (o) return openDoc(docRows().find((d) => d.id === o.dataset.open), o);
    const r = e.target.closest("[data-retry-doc]");
    if (r) { const d = docs.find((x) => x.id === r.dataset.retryDoc); if (d) { d.status = "pending"; d.error = null; renderDocs(); pump(); $(`[data-open="${d.id}"]`)?.focus(); } return; }
    const x = e.target.closest("[data-remove-doc]");
    if (x) { const i = docs.findIndex((d) => d.id === x.dataset.removeDoc); if (i >= 0) { if (docs[i].url) URL.revokeObjectURL(docs[i].url); docs.splice(i, 1); renderDocs(); $("#fileA").closest("label").focus?.(); } }
  });

  // ------------------------------------------------------------------ viewers
  let sheetReturn = null;
  function openSheet(id, from) { sheetReturn = from || document.activeElement; const s = $(id); s.showModal(); }
  $$("[data-close-sheet]").forEach((b) => b.addEventListener("click", () => b.closest("dialog").close()));
  $$("dialog.sheet").forEach((dlg) => {
    dlg.addEventListener("close", () => { $("#docSheetBody").innerHTML = ""; if (sheetReturn && document.contains(sheetReturn)) sheetReturn.focus({ preventScroll: true }); });
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  });
  function openDocByServer(i, from) {
    const d = docRows().find((x) => x.serverIndex === i);
    if (d) openDoc(d, from);
  }
  async function openDoc(d, from, page = 1) {
    if (!d) return;
    const sd = d.serverIndex >= 0 ? S?.documents[d.serverIndex] : null;
    $("#docSheetH").textContent = d.name;
    $("#docSheetSub").textContent = [t("docType")[d.type] || d.type, d.size != null ? kb(d.size) : null, t("st")[d.status], sd ? `${t("turn")} ${sd.turn}` : null].filter(Boolean).join(" · ");
    const body = $("#docSheetBody");
    const ex = sd && Object.keys(sd.extracted || {}).length
      ? `<p class="passage-note" style="margin:0 0 12px">${esc(t("readFrom"))}: ${Object.entries(sd.extracted).map(([k, v]) => `${esc(t("factLabel")[k] || k)} ${esc(k === "turnover_inr" ? crore(v) : v)}`).join(", ")}</p>` : "";
    if (!d.file) body.innerHTML = `${ex}<p class="unsupported">${esc(t("noPreviewReload"))}</p>`;
    else {
      d.url = d.url || URL.createObjectURL(d.file);
      if (/^image\//.test(d.mime)) body.innerHTML = `${ex}<img src="${d.url}" alt="${esc(d.name)}">`;
      else if (d.mime === "application/pdf" || /\.pdf$/i.test(d.name)) body.innerHTML = `${ex}<iframe src="${d.url}#page=${page}" title="${esc(d.name)}"></iframe>`;
      else if (/^text\//.test(d.mime) || /\.(txt|md|csv)$/i.test(d.name)) { const txt = await d.file.text(); body.innerHTML = `${ex}<pre>${esc(txt)}</pre>`; }
      else body.innerHTML = `${ex}<p class="unsupported">${esc(t("unsupported"))}</p>`;
    }
    openSheet("#docSheet", from);
  }
  function openSource(id, from) {
    const s = S?.sources?.[id]; if (!s) return;
    $("#srcSheetH").textContent = s.title;
    const date = (iso) => { try { return new Intl.DateTimeFormat(LOCALE[lang], { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso)); } catch { return iso; } };
    $("#srcSheetBody").innerHTML = `
      <table class="sum-table"><tr><th>${esc(t("reference"))}</th><td lang="en">${esc(s.reference || id)}</td></tr>
      ${s.dated ? `<tr><th>${esc(t("dated"))}</th><td>${esc(date(s.dated))}</td></tr>` : ""}${s.effective ? `<tr><th>${esc(t("effective"))}</th><td>${esc(date(s.effective))}</td></tr>` : ""}</table>
      ${s.key_text ? `<blockquote class="passage" lang="en">${esc(s.key_text)}</blockquote><p class="passage-note">${esc(t("passageNote"))}</p>` : ""}
      ${s.url ? `<p><a href="${esc(s.url)}" target="_blank" rel="noopener" lang="en">${esc(s.issuer || "Official copy")} ↗</a></p>` : ""}`;
    openSheet("#srcSheet", from);
  }

  // ================================================================== readiness column
  function buildGroups() {
    const ul = $("#groups");
    ul.innerHTML = FAQ.map((qs, gi) => `
      <li><button class="grp" type="button" id="grp${gi}" aria-expanded="${openGroup === gi}" aria-controls="gb${gi}">
        <svg class="i"><use href="${GROUP_ICON[gi]}"/></svg><span>${esc(t("g")[gi])}</span><span class="dot" data-dot="${gi}" hidden></span><svg class="i arrow"><use href="#i-right"/></svg></button>
        <div class="grp-body" id="gb${gi}" role="region" aria-labelledby="grp${gi}" ${openGroup === gi ? "" : "hidden"}>
          <div class="case-part" data-case="${gi}"></div>
          <h3>${esc(t("quick"))}</h3>
          <ul class="faq">${qs.map((f, qi) => {
            const k = `${gi}.${qi}`, open = openQ.has(k);
            const links = SRC[f.ref].map((s) => `<a class="src" href="${s.url}" target="_blank" rel="noopener"><span>${esc(s.underlying ? t("underlying") : t("srcWord"))}:</span> <span lang="en">${esc(s.label)}</span> ↗</a>`).join("");
            return `<li><button class="q" type="button" id="q${gi}-${qi}" aria-expanded="${open}" aria-controls="a${gi}-${qi}" data-q="${k}"><svg class="i"><use href="#i-right"/></svg><span>${esc(f.q[lang])}</span></button>
              <div class="a" id="a${gi}-${qi}" role="region" aria-labelledby="q${gi}-${qi}" ${open ? "" : "hidden"}><p>${esc(f.a[lang])}</p>${links}
              <button class="follow" type="button" data-follow="${k}">${esc(t("ask"))}<svg class="i"><use href="#i-right"/></svg></button></div></li>`;
          }).join("")}</ul>
        </div></li>`).join("");
    renderCaseParts();
  }
  $("#groups").addEventListener("click", (e) => {
    const g = e.target.closest(".grp");
    if (g) {
      const gi = +g.id.slice(3);
      openGroup = openGroup === gi ? -1 : gi;          // one group at a time
      $$(".grp").forEach((b, i) => { b.setAttribute("aria-expanded", String(i === openGroup)); $(`#gb${i}`).hidden = i !== openGroup; });
      return;
    }
    const q = e.target.closest("[data-q]");
    if (q) {
      const k = q.dataset.q, open = q.getAttribute("aria-expanded") !== "true";
      open ? openQ.add(k) : openQ.delete(k);
      q.setAttribute("aria-expanded", String(open)); $(`#${q.getAttribute("aria-controls")}`).hidden = !open;
      return;                                         // no message, no scroll of the transcript, draft untouched
    }
    const f = e.target.closest("[data-follow]");
    if (f) {
      const [gi, qi] = f.dataset.follow.split(".").map(Number);
      closeDrawers(false);
      send(FAQ[gi][qi].q[lang]);                     // the draft in the composer stays as it is
      return;
    }
    const j = e.target.closest("[data-jump]");
    if (j) { closeDrawers(false); const h = $("#hold"); if (h) { h.scrollIntoView({ block: "center", behavior: RM.matches ? "auto" : "smooth" }); h.focus({ preventScroll: true }); } return; }
    const c = e.target.closest("[data-copy]");
    if (c) { const ta = $("#expertTa"); navigator.clipboard?.writeText(ta.value).then(() => { c.textContent = t("copied"); setTimeout(() => (c.textContent = t("copy")), 1600); }); return; }
    const x = e.target.closest("[data-expert]");
    if (x) { const box = $("#expertBox"); box.hidden = !box.hidden; x.setAttribute("aria-expanded", String(!box.hidden)); if (!box.hidden) $("#expertTa").focus(); }
  });
  $("#groups").addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const body = e.target.closest(".grp-body"); if (!body) return;
    const gi = +body.id.slice(2); openGroup = -1;
    $(`#grp${gi}`).setAttribute("aria-expanded", "false"); body.hidden = true; $(`#grp${gi}`).focus();
  });

  function pathLine() {
    if (S?.pending?.kind === "conflict") return `<p class="path-line paused">${esc(t("paused"))}</p>`;
    if (!S?.pathway) return `<p class="path-line">${esc(t("pathNone"))}</p>`;
    return `<p class="path-line">${esc(t("path")[S.pathway] || S.pathway)}${S.provisional ? ` <span class="state st-provisional">${esc(t("provisional"))}</span>` : ""}</p>`;
  }
  function openItems() {
    const items = [];
    if (S?.pending?.kind === "conflict") items.push(`<li><b>${esc(t("conflictItem"))}</b><br><button class="textlink" type="button" data-jump>${esc(t("jump"))}</button></li>`);
    for (const e of S?.escalations || []) items.push(`<li><b>${esc(t("escTitle"))}</b><br><span lang="en">${esc(e.reason || e.id)}</span></li>`);
    const gaps = (S?.gaps || []).filter((g) => t("gaps")[g]);
    if (gaps.length) items.push(`<li>${esc(t("gapAsk"))}<br>${gaps.map((g) => esc(t("gaps")[g])).join("; ")}</li>`);
    return items;
  }
  function expertDraft() {
    const f = (n) => S?.facts.find((x) => x.name === n);
    const lines = [
      "Question for a food-safety consultant or the Designated Officer (draft, not sent):",
      "",
      `Business: ${f("kinds_of_business")?.value || "not stated"} (fictional demo case)`,
      `Turnover: ${f("turnover_inr")?.value || "not stated"} [${f("turnover_inr")?.status || "unknown"}]`,
      `Suggested pathway so far: ${S?.pathway ? T.en.path[S.pathway] : "not decided"}`,
    ];
    if (S?.pending?.kind === "conflict") lines.push("", "My stated turnover and my ITR differ, and they fall on different sides of the ₹1.5 crore line. Which figure should the application use, and what proof is accepted?");
    for (const e of S?.escalations || []) lines.push("", `Open issue: ${e.reason}`);
    lines.push("", "Please confirm which registration or licence applies and what documents I need.");
    return lines.join("\n");
  }
  function renderCaseParts() {
    const p0 = $("[data-case='0']"), p1 = $("[data-case='1']"), p2 = $("[data-case='2']");
    if (!p0) return;
    const known = (S?.facts || []).filter((f) => f.status !== "unknown");
    p0.innerHTML = `<h3>${esc(t("yourCase"))}</h3>${pathLine()}
      ${known.length ? `<dl class="facts">${known.map((f) => `<div><dt>${esc(t("factLabel")[f.name] || f.label)}</dt><dd>${esc(f.value)} <span class="state st-${f.status}">${esc(t("fact")[f.status] || f.status)}</span><br><span class="prov">${esc(f.source || "")}</span></dd></div>`).join("")}</dl>` : `<p class="prov">${esc(t("noneYet"))}</p>`}`;
    const reqs = (S?.requirements || []).filter((r) => r.status !== "inapplicable");
    p1.innerHTML = `<h3>${esc(t("yourCase"))}</h3>${reqs.length ? `<ul class="reqs">${reqs.map((r) => `<li><span lang="en">${esc(r.name)}</span>
        <span class="tags"><span class="state st-${r.status}">${esc(t("app")[r.status] || r.status)}</span><span class="state st-${r.evidence === "provided" ? "pending" : r.evidence === "met" ? "ok" : r.evidence === "not_met" ? "missing" : r.evidence}">${esc(t("evid")[r.evidence] || r.evidence)}</span></span></li>`).join("")}</ul>` : `<p class="prov">${esc(t("noneYet"))}</p>`}`;
    const items = openItems();
    const needsExpert = S && (S.pending?.kind === "conflict" || (S.escalations || []).length);
    p2.innerHTML = `<h3>${esc(t("yourCase"))}</h3>${items.length ? `<ul class="open-items">${items.join("")}</ul>` : `<p class="prov">${esc(t("nothingOpen"))}</p>`}
      ${needsExpert ? `<p style="margin:10px 0 0"><button class="textlink" type="button" data-expert aria-expanded="false" aria-controls="expertBox">${esc(t("draftExpert"))}</button></p>
      <div class="expert" id="expertBox" hidden><label class="sr" for="expertTa">${esc(t("draftExpert"))}</label><textarea id="expertTa" lang="en">${esc(expertDraft())}</textarea>
      <div class="row"><button class="pill-btn" type="button" data-copy>${esc(t("copy"))}</button><span>${esc(t("expertNote"))}</span></div></div>` : ""}`;
    const openCount = items.length;
    $("[data-dot='2']").hidden = !openCount;
    $("[data-dot='0']").hidden = S?.pending?.kind !== "conflict";
    $("#readyBadge").textContent = openCount || "";
  }
  function renderCase() { renderCaseParts(); renderDocs(); renderLog(); }

  // ================================================================== drawers (< 1000px)
  const NARROW = matchMedia("(max-width: 999px)");
  let drawerReturn = null;
  function openDrawer(col, from) {
    closeDrawers(false);
    drawerReturn = from; col.classList.add("open"); $("#scrim").hidden = false;
    $(`[aria-controls="${col.id}"]`)?.setAttribute("aria-expanded", "true");
    col.setAttribute("role", "dialog"); col.setAttribute("aria-modal", "true");
    requestAnimationFrame(() => col.focus());
  }
  function closeDrawers(restore = true) {
    for (const col of [$("#docsCol"), $("#readyCol")]) {
      if (!col.classList.contains("open")) continue;
      col.classList.remove("open"); col.removeAttribute("role"); col.removeAttribute("aria-modal");
      $(`[aria-controls="${col.id}"]`)?.setAttribute("aria-expanded", "false");
    }
    $("#scrim").hidden = true;
    if (restore && drawerReturn) { drawerReturn.focus(); drawerReturn = null; }
  }
  $("#openDocs").addEventListener("click", (e) => openDrawer($("#docsCol"), e.currentTarget));
  $("#openReady").addEventListener("click", (e) => openDrawer($("#readyCol"), e.currentTarget));
  $("#scrim").addEventListener("click", () => closeDrawers());
  $$("[data-close-drawer]").forEach((b) => b.addEventListener("click", () => closeDrawers()));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && NARROW.matches && $(".col.open") && !e.target.closest(".grp-body")) closeDrawers(); });
  // keep keyboard focus inside an open drawer
  document.addEventListener("keydown", (e) => {
    const col = $(".col.open"); if (e.key !== "Tab" || !col) return;
    const f = $$("button, a[href], input, textarea", col).filter((el) => el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === col)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  NARROW.addEventListener("change", () => closeDrawers(false));

  // ================================================================== voice
  let listening = false, rec = null, recorder = null, stream = null, ac = null, meterRaf = 0;
  const micBtn = $("#micBtn"), listenBar = $("#listenBar"), voiceNote = $("#voiceNote");
  function voiceMsg(s) { voiceNote.textContent = s; voiceNote.hidden = !s; }
  function stopVoiceNote() { voiceMsg(""); }
  async function startVoice() {
    if (listening) return;
    window.speechSynthesis?.cancel();                   // interrupt Saathi if she is speaking
    voiceMsg(t("requesting"));
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const sarvam = speechStatus.stt === "sarvam";
    if (!navigator.mediaDevices?.getUserMedia) { voiceMsg(t("micMissing")); input.focus(); return; }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { voiceMsg(e.name === "NotFoundError" ? t("micMissing") : t("micDenied")); input.focus(); return; }
    if (!sarvam && !SR) { endCapture(); voiceMsg(t("noRecognizer")); input.focus(); return; }
    startMeter();
    if (sarvam && window.MediaRecorder) {
      const chunks = []; const t0 = performance.now();
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.onstart = () => onCapture(t("srcSarvam"));
      recorder.onstop = async () => {
        const ms = Math.round(performance.now() - t0); endCapture();
        const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        const fd = new FormData(); fd.append("audio", blob, "speech.webm"); fd.append("lang", lang === "en" ? "en-IN" : "hi-IN"); fd.append("duration_ms", ms);
        try { await ensureSession(); const r = await fetch(`/api/sessions/${sid}/voice`, { method: "POST", body: fd }); if (!r.ok) throw new Error(r.status); accept(await r.json()); renderLog(true); speakLatest(); announceReply(); }
        catch { voiceMsg(t("voiceErr")); }
      };
      recorder.start();
      return;
    }
    rec = new SR(); rec.lang = SPEECH_LANG[lang]; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    let finalText = "";
    rec.onstart = () => onCapture(t("srcBrowser"));
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript; }
      $("#listenText").textContent = interim || finalText ? t("heard")((finalText + " " + interim).trim()) : t("listening");
    };
    rec.onerror = (e) => { voiceMsg(e.error === "not-allowed" ? t("micDenied") : e.error === "no-speech" ? t("noSpeech") : t("voiceErr")); };
    rec.onend = () => { endCapture(); const s = finalText.trim(); if (s) send(s, { voice: true }); else if (voiceNote.hidden || voiceNote.textContent === t("requesting")) voiceMsg(t("noSpeech")); };
    try { rec.start(); } catch { endCapture(); voiceMsg(t("voiceErr")); }
  }
  function onCapture(src) {
    // the listening indicator appears only once capture has actually begun
    listening = true; voiceMsg("");
    $("#listenText").textContent = t("listening"); $("#listenSrc").textContent = `· ${src}`;
    listenBar.hidden = false; micBtn.classList.add("is-live"); micBtn.setAttribute("aria-pressed", "true");
    $("#stopListen").focus({ preventScroll: true });
  }
  function startMeter() {
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const an = ac.createAnalyser(); an.fftSize = 1024; ac.createMediaStreamSource(stream).connect(an);
      const buf = new Float32Array(an.fftSize);
      const tick = () => {
        an.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v;
        const rms = Math.sqrt(s / buf.length);
        G.amp = listening ? 1 + Math.min(1, rms * 6) * .045 : 1;      // real input only, during listening only
        kickR(); meterRaf = requestAnimationFrame(tick);
      };
      tick();
    } catch { /* no meter: the ribbon simply stays at rest */ }
  }
  function endCapture() {
    listening = false; cancelAnimationFrame(meterRaf); G.amp = 1; kickR();
    stream?.getTracks().forEach((tr) => tr.stop()); stream = null;
    ac?.close().catch(() => {}); ac = null; rec = null; recorder = null;
    listenBar.hidden = true; micBtn.classList.remove("is-live"); micBtn.removeAttribute("aria-pressed");
  }
  function stopListening() { if (rec) rec.stop(); else if (recorder && recorder.state !== "inactive") recorder.stop(); else endCapture(); }
  micBtn.addEventListener("click", () => (listening ? stopListening() : startVoice()));
  $("#stopListen").addEventListener("click", () => { stopListening(); micBtn.focus(); });
  $("#typeInstead").addEventListener("click", () => { stopListening(); input.focus(); });

  // replies read aloud: browser speech synthesis, off unless the person started by voice or turned it on
  const speakBtn = $("#speakBtn");
  if (window.speechSynthesis) speakBtn.hidden = false;
  function syncSpeakBtn() { speakBtn.setAttribute("aria-pressed", String(readAloud)); }
  speakBtn.addEventListener("click", () => { readAloud = !readAloud; syncSpeakBtn(); if (!readAloud) speechSynthesis.cancel(); });
  function speakLatest() {
    if (!readAloud || !window.speechSynthesis) return;
    const m = [...(S?.transcript || [])].reverse().find((x) => x.role === "assistant"); if (!m) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(replyText(m)); u.lang = lang === "en" ? "en-IN" : "hi-IN"; speechSynthesis.speak(u);
  }

  // ================================================================== case summary
  function renderSummary() {
    const body = $("#sumBody");
    if (!S) { body.innerHTML = `<p>${esc(t("noneYet"))}</p>`; return; }
    const ev = (S.events || []).filter((e) => e.type === "pathway_changed");
    const cited = new Set(); (S.transcript || []).forEach((m) => (m.cites || []).forEach((c) => cited.add(c)));
    (S.trace || []).forEach((r) => r.source && cited.add(r.source));
    const facts = S.facts.filter((f) => f.status !== "unknown");
    const passages = [...cited].map((id) => [id, S.sources[id]]).filter(([, s]) => s && s.key_text);
    body.innerHTML = `
      <h2>${esc(t("sum").path)}</h2>
      ${S.pending?.kind === "conflict" ? `<p class="sum-path" style="color:var(--amber)">${esc(t("paused"))}</p>` : `<p class="sum-path">${esc(S.pathway ? t("path")[S.pathway] : t("pathNone"))}${S.provisional ? ` <span class="state st-provisional">${esc(t("provisional"))}</span>` : ""}</p>`}
      <h2>${esc(t("sum").changed)}</h2>
      ${ev.length ? `<table class="sum-table">${ev.map((e) => `<tr><th>${esc(t("turn"))} ${e.turn}</th><td>${esc(t("path")[e.from] || e.from || "—")} → <b>${esc(t("path")[e.to] || e.to)}</b><br><span class="prov">${esc(lang === "en" ? e.reason?.en : e.reason?.hi)}</span></td></tr>`).join("")}</table>` : `<p class="prov">${esc(t("noneYet"))}</p>`}
      <h2>${esc(t("sum").facts)}</h2>
      ${facts.length ? `<table class="sum-table"><tr><th>${esc(t("factCol"))}</th><th>${esc(t("valueCol"))}</th><th>${esc(t("srcCol"))}</th></tr>${facts.map((f) => `<tr><td>${esc(t("factLabel")[f.name] || f.label)}</td><td><b>${esc(f.value)}</b> <span class="state st-${f.status}">${esc(t("fact")[f.status] || f.status)}</span></td><td class="prov">${esc(f.source || "")}</td></tr>`).join("")}</table>` : `<p class="prov">${esc(t("noneYet"))}</p>`}
      <h2>${esc(t("sum").rule)}</h2>
      ${(S.trace || []).length ? `<pre class="trace" lang="en">${esc(S.trace.map((r) => `${r.rule} → ${r.result}${r.source ? `   [${r.source}${r.clause ? ` · ${r.clause}` : ""}]` : ""}`).join("\n"))}</pre>` : `<p class="prov">${esc(t("noneYet"))}</p>`}
      <h2>${esc(t("sum").docs)}</h2>
      ${S.documents.length ? `<table class="sum-table">${S.documents.map((d, i) => `<tr><td><button class="textlink" type="button" data-sum-doc="${i}">${esc(d.name)}</button><br><span class="prov">${esc(t("docType")[d.type] || d.type)} · ${esc(t("turn"))} ${d.turn}</span></td><td>${esc(t("st").received)}${d.meta?.financial_year ? `<br><span class="prov">FY ${esc(d.meta.financial_year)}${d.meta.business ? ` · <span lang="en">${esc(d.meta.business)}</span>` : ""}</span>` : ""}</td></tr>`).join("")}</table>` : `<p class="prov">${esc(t("noneYet"))}</p>`}
      <h2>${esc(t("sum").passages)}</h2>
      ${passages.length ? passages.map(([id, s]) => `<div style="margin:0 0 18px"><b lang="en">${esc(s.title)}</b><br><span class="prov" lang="en">${esc(id)} · ${esc(s.reference || "")}${s.dated ? ` · ${esc(s.dated)}` : ""}</span>
        <blockquote class="passage" lang="en">${esc(s.key_text)}</blockquote><p class="passage-note">${esc(t("passageNote"))} ${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(t("officialSource"))} ↗</a>` : ""}</p></div>`).join("") : `<p class="prov">${esc(t("noneYet"))}</p>`}
      <h2>${esc(t("sum").pack)}</h2>
      <p class="prov">${esc(t("packNote"))}</p>
      <div class="pack-row"><button class="btn btn-solid" type="button" id="dlPack">${esc(t("download"))}</button><a class="btn" href="/api/sessions/${sid}/pack" target="_blank" rel="noopener">${esc(t("openPack"))} ↗</a></div>
      <iframe class="pack-frame" src="/api/sessions/${sid}/pack" title="${esc(t("sum").pack)}" loading="lazy"></iframe>`;
    $$("[data-sum-doc]", body).forEach((b) => b.addEventListener("click", () => openDocByServer(+b.dataset.sumDoc, b)));
    $("#dlPack").addEventListener("click", async () => {
      const html = await (await fetch(`/api/sessions/${sid}/pack`)).text();
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([html], { type: "text/html" }));
      a.download = `saathi-MOCK-pack-${sid}.html`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    });
  }

  // ================================================================== misc
  function announce(s) { const a = $("#announce"); a.textContent = ""; setTimeout(() => (a.textContent = s), 30); }

  // ================================================================== boot
  (async function boot() {
    applyLang(); grow();
    const v = viewFromHash();
    show(v);
    history.replaceState({ view: v }, "", location.href);
    fetch("/api/speech/status").then((r) => r.json()).then((s) => (speechStatus = s)).catch(() => {});
    if (sid) { try { await ensureSession(); renderLog(true); if (view === "summary") renderSummary(); } catch { /* new case on first action */ } }
  })();

  window.__caseNotes = { get state() { return { view, lang, sid, docs: docs.map(({ id, name, status, error, serverIndex, type }) => ({ id, name, status, error, serverIndex, type })), pending: S?.pending?.kind || null, pathway: S?.pathway || null, openGroup, openQ: [...openQ], listening, still }; } };
})();
