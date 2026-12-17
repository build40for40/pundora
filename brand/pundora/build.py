"""Builds everything that comes from brand/brand.json. Run it after any change there:

    python3 brand/build.py

It checks the contrast ratios, then writes brand/tokens.css, the sample story cards in brand/samples/ and
brand/pundora-brand-guidelines.pdf. Needs Google Chrome and the internet (for Google Fonts), nothing else.
Set CHROME if Chrome isn't in the usual macOS place.
"""
import html, json, math, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
FONTS = "https://fonts.googleapis.com/css2?family=Figtree:wght@500;600;700&family=Shrikhand&display=block"
b = json.load(open(os.path.join(HERE, "brand.json")))
PAL = b["colour"]["palette"]
HEX = {c["name"]: c["hex"] for c in PAL}
SHORT = {"Violet": "Parma Violet", "Faded": "Faded Port"}
W, T, K, G, Y, L = (HEX[n] for n in ("Paper", "Tissue", "Port", "Baize", "Custard", "Parma Violet"))
LOGO = {W: "white", T: "white", K: "maroon", G: "green", Y: "yellow", L: "lilac"}
e = html.escape


# --- contrast -------------------------------------------------------------
def luminance(h):
    v = [int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    v = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v]
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]


def ratio(x, y):
    hi, lo = sorted((luminance(x), luminance(y)), reverse=True)
    return math.floor((hi + 0.05) / (lo + 0.05) * 10) / 10


def colour(name):
    return HEX[SHORT.get(name, name)]


for p in b["colour"]["contrast"]:
    real = ratio(colour(p["text"]), colour(p["on"]))
    if real != p["ratio"]:
        sys.exit(f"brand.json says {p['text']} on {p['on']} is {p['ratio']}, but it's {real}")
if sum(b["colour"]["proportions"][g] for g in ("base", "anchor", "accent")) != 100:
    sys.exit("The colour proportions don't add up to 100")


# --- tokens.css -----------------------------------------------------------
def tokens():
    o = ["/* Made by brand/build.py from brand/brand.json. Change that, not this. */", ":root {"]
    o += [f"  --{c['token']}: {c['hex'].lower()};" for c in PAL]
    o += ["", '  --font-display: "Shrikhand", "Georgia", serif;', '  --font-body: "Figtree", system-ui, sans-serif;', ""]
    for s in b["typography"]["scale"]:
        fam = "display" if s["family"] == "Shrikhand" else "body"
        n = s["name"].lower()
        o += [f"  --text-{n}: {s['weight']} {s['size'] / 16:g}rem/{s['lineHeight']} var(--font-{fam});", f"  --tracking-{n}: {s['tracking']};"]
    o += [""] + [f"  --space-{i}: {v}px;" for i, v in enumerate(b["layout"]["spacing"], 1)]
    o += [""] + [f"  --radius-{k}: {v};" for k, v in b["layout"]["radii"].items()] + ["}", ""]
    open(os.path.join(HERE, "tokens.css"), "w").write("\n".join(o))


# --- sample story cards (made up chat, made up people) ----------------------
def text(x, y, s, size, fill, anchor="start", weight=600):
    return f'<text x="{x:.1f}" y="{y:.1f}" text-anchor="{anchor}" font-size="{size}" font-weight="{weight}" fill="{fill}">{s}</text>'


def at(cls, top, body, style="", left=22):
    return f'<div class="{cls}" style="left:{left}px;top:{top}px;{style}">{body}</div>'


def block(css):
    return f'<i style="{css}"></i>'


def pic(name, css):
    return f'<img src="imagery/{name}.webp" style="{css}">'


def card(bg, fg, *body, svg=""):
    logo = f'<img src="logo/pundora-on-{LOGO[bg]}.svg" style="left:18px;top:18px;width:156px">'
    return f'<div class="card" style="background:{bg};color:{fg}">{"".join(body)}<svg width="360" height="640">{svg}</svg>{logo}</div>'


def noobs():
    words, fills, o = ["hi", "hey", "yo", "hiya"], [W, Y, K], ""
    for i in range(51):
        c = fills[(i * 2 + i // 9) % 3]
        x, y = 22 + (i % 9) * 35.4, 318 + (i // 9) * 27
        o += f'<path transform="translate({x:.1f} {y})" d="M0 0h31v18h-20l-6 6v-6h-5z" fill="{c}"/>'
        o += text(x + 15.5, y + 13, words[(i * 5 + i // 4) % 4], 11.5, W if c == K else K, "middle", 700)
    return card(G, W, block(f"right:-50px;top:70px;width:230px;height:230px;border-radius:50%;background:{Y}"),
        '<div class="crop" style="height:300px">' + pic("wave", "left:172px;top:66px;width:196px") + "</div>",
        at("num", 84, "51", "font-size:112px"), at("lab", 196, "noobs joined<br>your chat", left=24),
        at("pun", 490, "All 51 got a hello. That's proper hi fidelity."), at("note", 602, "One bubble for every welcome message"), svg=o)


def gifs():
    v, o = [28, 31, 35, 30, 38, 41, 44, 36, 39, 47, 52, 79], ""
    assert sum(v) == 500
    for i, n in enumerate(v):
        h, x = n * 1.25, 24 + i * 26.4
        o += f'<path d="M{x:.1f} 520v-{h - 4:.1f}q0-4 4-4h12q4 0 4 4v{h - 4:.1f}z" fill="{G if i == 11 else K}"/>' + text(x + 10, 535, "JFMAMJJASOND"[i], 11, K, "middle")
    o += text(24 + 11 * 26.4 + 10, 414, "79", 14, K, "middle", 700)
    return card(L, K, block(f"right:0;top:0;width:170px;height:235px;background:{Y}"), pic("gift", "left:170px;top:54px;width:184px"),
        at("num", 246, "500", "font-size:104px", 18), at("lab", 346, "GIFs shared. That's<br>more than one a day.", left=24),
        at("pun", 554, 'You lot are seriously <span class="nb">gif-ted.</span>'), svg=o)


def owls():
    v, o = [62, 30, 12, 5, 2, 1, 3, 10, 22, 28, 25, 30, 44, 36, 28, 26, 30, 42, 55, 60, 66, 78, 90, 100], ""
    for i, n in enumerate(v):
        a, r = math.radians(i * 15 - 90), 112 + n * 0.46
        o += f'<line x1="{180 + 112 * math.cos(a):.1f}" y1="{248 + 112 * math.sin(a):.1f}" x2="{180 + r * math.cos(a):.1f}" y2="{248 + r * math.sin(a):.1f}" stroke="{Y if i == 23 else W}" stroke-width="15"/>'
    for s, x, y in (("midnight", 180, 153), ("6am", 270, 252), ("noon", 180, 351), ("6pm", 90, 252)):
        o += text(x, y, s, 11, Y, "middle")
    return card(K, W, pic("owl", "left:142px;top:166px;height:166px"), at("num", 426, "11pm", f"font-size:66px;color:{Y}"),
        at("lab", 492, "is when your chat wakes up", left=24), at("pun", 530, "Owl be honest, you all need an early night."), at("note", 606, "Longer bar, more messages in that hour"), svg=o)


def thumbs():
    o = ""
    for i, (n, p) in enumerate((("Priya", 25), ("Dave", 18), ("Mo", 14), ("Jess", 11))):
        y, w = 372 + i * 34, p * 8.4
        o += text(24, y + 16, n, 15, K) + f'<path d="M78 {y}h{w - 4:.1f}q4 0 4 4v14q0 4-4 4h-{w - 4:.1f}z" fill="{G if i == 0 else K}"/>' + text(86 + w, y + 16, f"{p}%", 15, K, "start", 700)
    return card(Y, K, block(f"right:0;top:0;width:170px;height:345px;background:{L}"),
        '<div class="crop" style="height:345px">' + pic("thumb", "left:180px;top:92px;width:178px") + "</div>",
        at("num", 98, "25%", "font-size:56px"), at("lab", 164, "of all messages<br>came from Priya", left=24),
        at("pun", 526, "Thumb people just can't stop typing."), at("note", 604, "The other 32% was everybody else"), svg=o)


def pints():
    o = ""
    for i in range(37):
        x, y, full = 24 + (i % 10) * 31.8, 322 + (i // 10) * 42, i < 2
        o += f'<path d="M{x:.1f} {y}h22l-3 32h-16z" fill="{G if full else "none"}" stroke="{K}" stroke-width="2"/>'
        if full:
            o += f'<rect x="{x - 1:.1f}" y="{y - 3}" width="24" height="8" rx="4" fill="{W}" stroke="{K}" stroke-width="2"/>'
    return card(L, K, block(f"right:0;top:0;width:150px;height:292px;background:{Y}"), pic("pint", "left:228px;top:50px;height:216px"),
        at("num", 84, "37", "font-size:108px", 18), at("lab", 190, 'times someone said<br>"pub soon?"<br>You went twice.', left=24),
        at("pun", 506, "A classic case of pour planning."), at("note", 590, "Full pints are the ones that happened"), svg=o)


def quote():
    return card(G, K, block(f"left:40px;top:74px;width:280px;height:280px;border-radius:50%;background:{Y}"), block(f"left:0;top:316px;width:360px;height:64px;background:{L}"),
        block(f"left:0;top:380px;width:360px;height:260px;background:{W}"), pic("loaf", "left:40px;top:72px;width:280px"),
        at("pun", 402, "Dave never brought the bread. He's been loafing ever since.", "font-size:32px"),
        at("note", 582, '<b>Dave, 14 March:</b> "sorry all, never got round to the bread"', "font-size:14px"))


def summary():
    def tile(x, y, w, h, bg, fg, n, t, size=46):
        return f'<div class="tile" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px;background:{bg};color:{fg}"><b style="font-size:{size}px">{n}</b>{t}</div>'
    return card(W, K, at("pun", 64, "2026 is pun<br>and done.", "font-size:40px"), tile(22, 168, 316, 108, K, W, "19,248", "messages. You do have jobs, right?"),
        tile(22, 282, 155, 118, L, K, "500", "GIFs"), tile(183, 282, 155, 118, G, W, "51", "noobs, all greeted"), tile(22, 406, 155, 118, Y, K, "11pm", "peak nonsense", 40), tile(183, 406, 155, 118, T, K, "2", "pub trips out of 37"),
        at("btn", 540, "Pull your own cracker", "position:absolute;width:316px"), at("note", 608, "build40for40.com/pundora", "width:360px;text-align:center", 0))


CARDS = {"1-noobs": noobs(), "2-gifs": gifs(), "3-dave": quote(), "4-night-owls": owls(), "5-thumbs": thumbs(), "6-pub-soon": pints(), "7-summary": summary()}

CSS = f"""*{{box-sizing:border-box;margin:0}}html{{-webkit-print-color-adjust:exact}}body{{font:500 20px/1.45 Figtree;color:{K}}}
.card{{width:360px;height:640px;position:relative;overflow:hidden;flex:none}}.card>*,.crop>*{{position:absolute;display:block}}.card svg{{left:0;top:0;font-family:Figtree}}
.crop{{left:0;top:0;width:360px;overflow:hidden}}.num{{font:400 104px/.9 Shrikhand;letter-spacing:-.03em;white-space:nowrap}}.pun{{font:400 28px/1.06 Shrikhand;letter-spacing:-.01em;width:322px}}
.lab{{font:600 19px/1.2 Figtree}}.note{{font:500 13px/1.35 Figtree;width:320px}}.nb{{white-space:nowrap}}
.tile{{padding:14px;font:600 14px/1.3 Figtree}}.tile b{{display:block;font-family:Shrikhand;font-weight:400;line-height:.9;letter-spacing:-.03em;margin-bottom:8px}}
.btn{{display:inline-flex;align-items:center;justify-content:center;height:52px;padding:0 28px;border-radius:999px;background:{K};color:{W};font:600 17px/1 Figtree;white-space:nowrap}}"""

# --- the PDF ----------------------------------------------------------------
PAGE = f"""@page{{size:1600px 900px;margin:0}}.page{{width:1600px;height:900px;position:relative;overflow:hidden;break-after:page;padding:72px 80px;background:{W}}}.page:last-child{{break-after:auto}}
h1{{font:400 76px/1 Shrikhand;letter-spacing:-.015em;margin-bottom:36px}}h2{{font:700 20px/1.3 Figtree;margin-bottom:12px}}p.lead{{font-size:25px;line-height:1.4}}
ul,ol{{padding-left:24px}}li{{margin-bottom:11px}}.row{{display:flex;gap:56px}}.col{{flex:1;min-width:0}}.abs{{position:absolute;display:block}}.sm{{font-size:16px;line-height:1.4}}.sm li{{margin-bottom:8px}}
code{{font:600 15px Figtree}}"""


def ul(items, tag="ul", cls=""):
    return f'<{tag} class="{cls}">' + "".join(f"<li>{e(i)}</li>" for i in items) + f"</{tag}>"


def page(title, body, bg=W, fg=K):
    return f'<section class="page" style="background:{bg};color:{fg}"><h1>{title}</h1>{body}</section>'


def abs_pic(name, css):
    return f'<img class="abs" src="imagery/{name}.webp" style="{css}">'


def pages():
    I, C, V = b["idea"], b["colour"], b["voice"]
    out = [f"""<section class="page"><div class="abs" style="left:860px;top:0;width:740px;height:600px;background:{G}"></div><div class="abs" style="left:1000px;top:90px;width:480px;height:480px;border-radius:50%;background:{Y}"></div>
<div class="abs" style="left:860px;top:600px;width:740px;height:300px;background:{L}"></div><div class="abs" style="left:860px;top:0;width:740px;height:600px;overflow:hidden">{abs_pic("man", "left:75px;top:74px;width:590px")}</div>
{abs_pic("hands", "left:850px;top:620px;width:760px")}<img class="abs" src="logo/pundora-on-white.svg" style="left:72px;top:72px;width:700px">
<div class="abs" style="left:80px;top:330px;width:720px;font:400 82px/1.04 Shrikhand;letter-spacing:-.015em">You said it.<br>We made it<br>punderful.</div>
<p class="abs lead" style="left:80px;top:650px">{e(I['subline'])}</p><p class="abs" style="left:80px;top:790px">Brand guidelines {b['version']}, direction: {e(b['name']['direction'])}<br>Day 34 of 40 for 40, December 2026</p></section>"""]
    out.append(page("The idea", f"""<div class="row"><div class="col" style="flex:1.1"><h2>{e(I['metaphor'])}</h2><p class="lead">{e(I['summary'])}</p><h2 style="margin-top:34px">How it should feel</h2><p>{e(b['frame']['feeling'])}</p><h2 style="margin-top:34px">Who it's for</h2><p>{e(b['frame']['who'])}</p></div>
<div class="col"><h2>What we stick to</h2>{ul(b['principles']['items'], 'ol')}<h2 style="margin-top:30px">What it never is</h2><div class="sm">{ul(I['never'])}</div></div></div>""", Y))
    tiles = "".join(f'<div style="background:{bg};color:{fg};padding:40px 24px 18px;border:{"2px solid " + T if bg == W else "0"}"><img src="logo/pundora-on-{LOGO[bg]}.svg" style="display:block;width:100%;max-width:410px;margin:0 auto 26px"><code>pundora-on-{LOGO[bg]}.svg</code></div>' for bg, fg in ((W, K), (G, W), (L, K), (Y, K), (K, W)))
    out.append(page("The logo", f"""<p class="lead" style="width:1100px;margin:-12px 0 30px">{e(b['logo']['summary'])}</p><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:20px">{tiles}<div style="padding:6px 0 0 16px" class="sm"><h2>The rules</h2>{ul(b['logo']['rules'])}</div></div>"""))
    sw = ""
    for c in PAL:
        fg = W if c["name"] in ("Port", "Faded Port", "Baize") else K
        sw += f'<div style="background:{c["hex"]};color:{fg};padding:20px;height:290px;display:flex;flex-direction:column;border:{"2px solid " + T if c["hex"] == W else "0"}"><div style="font:400 29px/1.05 Shrikhand">{c["name"]}</div><div style="font:600 17px Figtree;margin-top:8px">{c["hex"]}</div><div style="font:500 15px/1.35 Figtree;margin-top:auto">{e(c["use"])}</div></div>'
    P = C["proportions"]
    bar = f'<div style="display:flex;height:60px;margin:26px 0 12px;border:2px solid {T};font:600 17px/56px Figtree">' + "".join(f'<div style="width:{w}%;background:{bg};color:{fg};padding-left:16px">{s}</div>' for w, bg, fg, s in ((P["base"], W, K, f"Base {P['base']}%"), (P["anchor"], K, W, f"Port {P['anchor']}%"), (P["accent"] / 3, G, W, f"Accents {P['accent']}%"), (P["accent"] / 3, Y, K, ""), (P["accent"] / 3, L, K, ""))) + "</div>"
    out.append(page("Colour", f"""<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:12px">{sw}</div>{bar}<p class="sm">{e(P['note'])}</p><div class="row" style="margin-top:22px"><div class="col sm"><h2>Do</h2>{ul(C['rules'])}</div><div class="col sm"><h2>Never</h2><ul style="columns:2">{"".join(f"<li>{e(n)}</li>" for n in C['never'])}</ul></div></div>"""))
    good = [p for p in C["contrast"] if p["ratio"] >= 4.5]
    rest = [p for p in C["contrast"] if p["ratio"] < 4.5]

    def pair(p, small=False):
        n = lambda s: SHORT.get(s, s)
        return f'<div style="background:{colour(p["on"])};color:{colour(p["text"])};padding:20px;height:{170 if small else 196}px;border:{"2px solid " + T if p["on"] == "Paper" else "0"}"><div style="font:400 {38 if small else 46}px/1 Shrikhand">{p["ratio"]}</div><div style="font:700 18px/1.25 Figtree;margin-top:12px">{n(p["text"])} on {n(p["on"])}</div><div style="font:500 16px/1.3 Figtree;margin-top:4px">{e(p["use"])}</div></div>'
    out.append(page("Which colours go together", f"""<h2>Good for any text (4.5 or more)</h2><div style="display:grid;grid-template-columns:repeat(5,1fr);gap:12px">{"".join(pair(p) for p in good)}</div>
<h2 style="margin-top:28px">Big numbers only, then three that are never text</h2><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px">{"".join(pair(p, True) for p in rest)}</div>"""))
    rows = "".join(f'<div style="display:flex;align-items:baseline;gap:24px;border-top:2px solid {K};padding:9px 0 10px"><div class="sm" style="width:210px;flex:none"><b>{s["name"]}</b><br>{s["size"]}px, {s["family"]} {s["weight"]}</div><div style="font:{s["weight"]} {s["size"]}px/{s["lineHeight"]} {s["family"]};letter-spacing:{s["tracking"]};white-space:nowrap">{e(s["sample"])}</div></div>' for s in b["typography"]["scale"])
    faces = "".join(f'<div style="margin-bottom:22px"><div style="font:{400 if f["family"] == "Shrikhand" else 700} 64px/1.1 {f["family"]}">{f["family"]}</div><p class="sm">{e(f["use"])}</p></div>' for f in b["typography"]["faces"])
    out.append(page("Type", f"""<div class="row"><div class="col" style="flex:.8">{faces}<div class="sm">{ul(b['typography']['rules'])}</div><p class="sm">Both free on Google Fonts.</p></div><div class="col" style="flex:1.2">{rows}</div></div>""", L))
    bgs = [G, L, Y, L, K, Y, G, Y, L, G]
    pics = "".join(f'<div><div style="background:{bgs[i]};height:210px;display:flex;align-items:flex-end;justify-content:center;overflow:hidden;padding-top:14px"><img src="{s["file"]}" style="max-width:94%;max-height:100%;display:block"></div><div style="font:600 15px/1.3 Figtree;margin-top:7px">{e(s["what"])}</div><div style="font:500 14px/1.3 Figtree">{e(s["use"])}</div></div>' for i, s in enumerate(b["imagery"]["set"]))
    out.append(page("Pictures", f"""<p style="width:1150px;margin:-14px 0 24px">{e(b['imagery']['summary'])}</p><div class="row" style="gap:40px"><div style="width:1000px;display:grid;grid-template-columns:repeat(5,1fr);gap:18px 14px">{pics}</div><div class="col sm"><h2>The rules</h2>{ul(b['imagery']['rules'])}<h2 style="margin-top:20px">Mood only</h2>{ul(b['imagery']['referenceOnly'])}</div></div>"""))
    names = list(CARDS)
    show = "".join(f'<div style="zoom:.78">{CARDS[n]}</div>' for n in names[:5])
    out.append(page("Story cards", f"""<div style="display:flex;justify-content:space-between">{show}</div><div class="row sm" style="margin-top:28px"><div class="col">{ul(b['layout']['rules'][1:4])}</div><div class="col">{ul(b['layout']['rules'][4:] + b['colour']['rules'][:1])}</div></div>""", T))
    comp = {i["name"]: i["spec"] for i in b["components"]["items"]}
    parts = "".join(f'<p class="sm" style="margin-bottom:10px"><b>{e(n)}.</b> {e(comp[n])}</p>' for n in comp if n not in ("Stat card", "Quote card", "Summary card"))
    btns = f'<div style="display:flex;flex-wrap:wrap;gap:14px;margin-bottom:24px"><span class="btn">Pull the cracker</span><span class="btn" style="background:none;color:{K};border:2px solid {K}">Not now</span><span class="btn" style="background:{T};color:{HEX["Faded Port"]}">Pull the cracker</span><span class="btn" style="outline:3px solid {K};outline-offset:3px">Next groan</span></div>'
    out.append(page("Last cards and app parts", f"""<div class="row"><div style="zoom:.98;display:flex;gap:20px">{CARDS[names[5]]}{CARDS[names[6]]}</div><div class="col">{btns}{parts}</div></div>"""))
    swap = "".join(f'<tr><td style="padding:12px 24px 12px 0;text-decoration:line-through">{e(x)}</td><td style="padding:12px 0;font-weight:700">{e(y)}</td></tr>' for x, y in V["insteadOf"])
    out.append(page("How it talks", f"""<div class="row"><div class="col">{ul(V['rules'])}<h2 style="margin-top:28px">Say this instead</h2><table style="border-collapse:collapse;font-size:19px;line-height:1.35">{swap}</table></div>
<div class="col" style="font:400 38px/1.1 Shrikhand">{"".join(f'<p style="margin-bottom:26px;color:{Y if i % 2 else W}">{e(s)}</p>' for i, s in enumerate(V['samples']))}</div></div>{abs_pic("ginger", "right:80px;bottom:-60px;height:330px")}""", K, W))
    q = b["openQuestions"]["items"]
    moves = ul(b["motion"]["rules"])
    files = "".join(f"<li><b>{f}</b>: {w}</li>" for f, w in (("brand.json", "every rule here, for people and coding agents. Change this one"), ("tokens.css", "colours, type and spacing for the web"), ("logo/", "five SVGs, one per background"), ("imagery/", "the cut-outs, and the script that makes more"), ("samples/", "the story cards at full size"), ("build.py", "rebuilds this PDF, the tokens and the samples")))
    out.append(page("Movement, files and what's left", f"""<div class="row"><div class="col"><h2>How it moves</h2>{moves}<h2 style="margin-top:30px">Still to decide</h2>{ul(q)}</div><div class="col"><h2>What's in the brand folder</h2><ul>{files}</ul></div></div>{abs_pic("woman", "right:120px;bottom:0;height:400px")}""", G, W))
    return "".join(out)


def chrome(markup, *args):
    doc = f'<!doctype html><meta charset="utf-8"><base href="file://{HERE}/"><title>Pundora brand guidelines</title><link rel="stylesheet" href="{FONTS}"><style>{CSS}{PAGE}</style>{markup}'
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False) as f:
        f.write(doc)
    try:
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--virtual-time-budget=9000", *args, "file://" + f.name], check=True, capture_output=True)
    finally:
        os.unlink(f.name)


if __name__ == "__main__":
    tokens()
    for name, markup in CARDS.items():
        chrome(f'<div style="zoom:3">{markup}</div>', "--window-size=1080,1920", f"--screenshot={HERE}/samples/{name}.png")
    chrome(pages(), "--no-pdf-header-footer", f"--print-to-pdf={HERE}/pundora-brand-guidelines.pdf")
    print("Built tokens.css, samples/ and pundora-brand-guidelines.pdf")
