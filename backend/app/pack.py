"""Regulatory-readiness decision pack: HTML built only from engine output and stored facts."""
from __future__ import annotations

from html import escape as e

from .orchestrator import DOC_TYPES, PATHWAY_EN, inr, view

CSS = """
*{box-sizing:border-box}body{margin:0;background:#f6f6f4;color:#111;font:14px/1.55 Inter,"Segoe UI",system-ui,sans-serif}
.page{max-width:860px;margin:32px auto;background:#fff;padding:48px 56px;position:relative;border:1px solid #e6e6e2;border-radius:12px;overflow:hidden}
.wm{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;font:800 84px/1 Inter,sans-serif;color:rgba(220,40,40,.06);transform:rotate(-22deg);letter-spacing:-2px}
.kicker{font:600 11px/1 "JetBrains Mono",Consolas,monospace;letter-spacing:.12em;text-transform:uppercase;color:#777}
h1{font-size:30px;letter-spacing:-.02em;margin:10px 0 4px}h2{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#666;margin:30px 0 10px;border-top:1px solid #eee;padding-top:16px}
.warn{background:#fff1f0;color:#b42318;border:1px solid #fecdca;border-radius:8px;padding:10px 14px;font-weight:600;margin:16px 0}
.verdict{display:flex;gap:16px;align-items:baseline}.big{font-size:26px;font-weight:700;letter-spacing:-.02em}
table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:8px 6px;border-bottom:1px solid #eee;vertical-align:top;font-size:13px}
th{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#888}
.pill{display:inline-block;padding:1px 8px;border-radius:99px;font-size:11px;font-weight:600}
.applicable{background:#e7f6ee;color:#17784a}.conditional{background:#fdf3dc;color:#8a5a00}.inapplicable{background:#f0f0f0;color:#777}.unresolved{background:#f0eafc;color:#6d3fb0}
.missing,.not_met{color:#b42318;font-weight:600}.provided,.met{color:#17784a}
.grid{display:grid;grid-template-columns:240px 1fr;border:1px solid #eee;border-radius:8px;overflow:hidden}.grid div{padding:8px 12px;border-bottom:1px solid #eee}.grid div:nth-child(odd){background:#fafaf8;color:#666}
.mono{font-family:"JetBrains Mono",Consolas,monospace;font-size:12px}
@media print{body{background:#fff}.page{border:none;margin:0}}
"""


def render(s: dict) -> str:
    v = view(s)
    reqs = v["requirements"]
    facts = {f["name"]: f for f in v["facts"]}
    ev_txt = {"provided": "Provided (not verified)", "missing": "MISSING", "not_met": "NOT MET", "met": "Met",
              "pending": "Pending", "na": "—"}
    rows = "".join(
        f"<tr><td>{e(r['name'])}</td><td><span class='pill {r['status']}'>{r['status']}</span></td>"
        f"<td class='{r['evidence']}'>{ev_txt[r['evidence']]}</td><td class='mono'>{e(r['source'])}<br>{e(r['clause'])}</td></tr>"
        for r in reqs)
    blockers = [r for r in reqs if r["id"] in v["blockers"]]
    path = PATHWAY_EN.get(v["pathway"], "Not yet determined")
    prov = " — provisional" if v["provisional"] else ""
    alt = (f"<p><b>Unresolved:</b> if the E-Commerce kind of business applies, a {PATHWAY_EN[v['alternative_pathway']]} is needed instead.</p>"
           if v["alternative_pathway"] else "")
    esc = "".join(f"<li><b>{e(x['kind'].replace('_', ' '))}:</b> {e(x['reason'])}</li>" for x in v["escalations"]) or "<li>None</li>"
    changes = "".join(f"<li>Turn {ev['turn']}: {PATHWAY_EN[ev['from']]} → {PATHWAY_EN[ev['to']]}. {e(ev['reason']['en'])}</li>"
                      for ev in v["events"]) or "<li>No pathway changes.</li>"
    fixes = [t for t in v["transcript"] if t.get("fixes")]
    changes += "".join(f"<li>Turn {t['turn']}: speech heard “{e(a)}”, read back as “{e(b)}” and confirmed by the owner.</li>"
                       for t in fixes for a, b in t["fixes"])
    refused = [t for t in v["transcript"] if t.get("refused")]
    changes += "".join(f"<li>Turn {t['turn']}: out-of-scope question refused (“{e(t['text'][:60])}”).</li>" for t in refused)
    srcs = "".join(f"<li><b>{k}</b> — {e(x['title'])} · {e(str(x.get('version') or x.get('dated')))}</li>" for k, x in v["sources"].items())
    factrows = "".join(f"<div>{e(f['label'])}</div><div>{e(str(f['value'] or '—'))} <span class='mono' style='color:#888'>· {e(f['status'])}"
                       f"{' · ' + e(f['source']) if f['source'] else ''}</span></div>" for f in v["facts"])
    docs = "".join(f"<li>{e(DOC_TYPES.get(d['type'], d['type']))} — {e(d['name'])} (turn {d['turn']}, not verified)</li>" for d in v["documents"]) or "<li>None</li>"

    turnover = facts.get("turnover_inr", {})
    form = f"""
    <div class="grid">
      <div>Applicant</div><div>Fictional owner (demo session {e(v['id'])})</div>
      <div>Kind of business</div><div>{e(facts['kinds_of_business']['value'] or '—')}</div>
      <div>Constitution</div><div>{e(facts['constitution']['value'] or '— (not stated)')}</div>
      <div>Annual turnover</div><div>{e(turnover.get('value') or '—')} · {e(turnover.get('status', ''))}</div>
      <div>Application type</div><div>{e(path)}{prov}</div>
      <div>Water analysis report</div><div>{'<i>blank — to be obtained</i>' if any(b['id']=='water_report' for b in blockers) else 'see checklist'}</div>
      <div>Technical person (Annexure 3, cond. 4)</div><div>{'<i>blank — requirement not met</i>' if any(b['id']=='technical_person' for b in blockers) else 'see checklist'}</div>
      <div>Excluded</div><div>{'Special product sent for expert review' if any(x['id']=='product_category' for x in v['escalations']) else '—'}</div>
    </div>"""
    verdict = ("Ready to apply (readiness only — not an approval)." if v["ready"]
               else f"Not ready to apply. {len(blockers)} blocker(s): " + "; ".join(e(b['name']) for b in blockers) + ".")

    return f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Saathi decision pack (MOCK)</title>
<style>{CSS}</style></head><body>
<div class="page"><div class="wm">MOCK · NOT SUBMITTED</div>
<span class="kicker">Saathi · regulatory-readiness decision pack · session {e(v['id'])}</span>
<h1>FSSAI readiness — fictional business</h1>
<div class="warn">This is not a registration, licence, approval or compliance certificate. It is a readiness assessment for a fictional business. Nothing has been submitted. Only the Licensing Authority can grant a licence.</div>
<h2>Pathway</h2><div class="verdict"><span class="big">{e(path)}</span><span>{e(prov)}{(' · fee ₹' + format(v['fee_per_year'], ',') + '/year') if v['fee_per_year'] else ''}</span></div>{alt}
<h2>Readiness verdict</h2><p><b>{verdict}</b></p>
<h2>Business facts and where they came from</h2><div class="grid">{factrows}</div>
<h2>Requirements</h2><table><thead><tr><th>Requirement</th><th>Class</th><th>Evidence</th><th>Source</th></tr></thead><tbody>{rows}</tbody></table>
<h2>Documents received</h2><ul>{docs}</ul>
<h2>Changes during the session</h2><ul>{changes}</ul>
<h2>Open escalations</h2><ul>{esc}</ul>
<h2>Mock Form B draft</h2>{form}
<h2>Sources</h2><ol>{srcs}</ol>
<p class="mono" style="color:#888">Generated by the deterministic rules engine. Every requirement cites the clause it relies on.</p>
</div></body></html>"""
