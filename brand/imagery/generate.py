"""Makes the gift wrapped photo cut-outs with OpenAI.

Needs OPENAI_API_KEY and `pip install pillow`. Pass the names to make, so you never redo the whole set by accident:
    python3 brand/imagery/generate.py owl thumb
To add one, put it in SUBJECTS and leave the shared wording alone, so the set keeps matching. Then list it in brand/brand.json.
Wrapping paper is green, lilac, yellow or maroon, spotted or striped, with a ribbon in a different one of those colours.
"""
import base64, io, json, os, sys, urllib.request, uuid
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
CUT = " Cleanly cut out with scissors along its silhouette with crisp edges, no white border. Fully transparent background, no shadow. Single subject, centred, filling the frame. No text, no logos, no Christmas symbols."
BW = "Black and white documentary photograph, rich contrast, fine natural film grain, 1950s feel, of "
MIX = " The person, animal or hand stays strictly black and white. ONLY the gift wrapping, ribbon and bow are in full vivid colour, as if hand coloured."
COLOUR = "Full colour studio photograph "
KEEP = "Keep this exact subject, face, expression, pose, photographic look and transparent cut-out background unchanged. "
SQUARE, TALL, WIDE = "1024x1024", "1024x1536", "1536x1024"
FULL_BLEED = ("front", "torn")  # fill the frame, so they don't get the cut-out wording

# New pictures. People, hands and animals use BW and MIX. Food and objects use COLOUR.
SUBJECTS = {
    "loaf": (COLOUR + "of a rustic crusty loaf of bread badly gift wrapped: the bottom half is wrapped in crumpled glossy maroon wrapping paper with yellow spots and too much sticky tape, tied with a big wonky sunflower yellow ribbon bow, the paper torn open at the top so the crusty top half of the loaf bursts out. Deadpan and slightly ridiculous, hard direct light.", SQUARE),
    "pint": (COLOUR + "of a full pint glass of amber ale with a foamy head, the lower half of the glass badly gift wrapped in crumpled glossy lilac wrapping paper with maroon stripes, tied with a wonky green ribbon bow, beer and foam clearly visible above the torn paper edge, hard direct light.", TALL),
    "owl": (BW + "a barn owl with huge wide awake eyes, deadpan, facing the camera, its body gift wrapped like a present up to its neck in crumpled sunflower yellow wrapping paper with maroon stripes and tied with a lilac ribbon bow, only its head and feet sticking out." + MIX, TALL),
    "thumb": (BW + "one enormous human hand giving a thumbs up, wrist at the bottom, anatomically correct with one thumb and four curled fingers, a big green satin gift ribbon tied in a bow round the thumb." + MIX, TALL),
    "unwrap": (BW + "two forearms and hands coming from the left and right edges, eagerly tearing open a present wrapped in glossy sunflower yellow wrapping paper with maroon spots and a green ribbon, the paper ripping down the middle." + MIX, WIDE),
    "bubble": (COLOUR + "of a present in the shape of a chat speech bubble, a rounded rectangle with a small pointed tail at the bottom left, neatly gift wrapped in glossy green wrapping paper with fine white stripes and tied with a big sunflower yellow ribbon and bow, slightly crumpled corners, hard direct light.", SQUARE),
    "torn": ("Full colour studio photograph, flat lay, of one full square sheet of glossy pale lilac gift wrapping paper with a regular pattern of dark maroon spots, filling the whole frame edge to edge, with one very large round ragged hole ripped through the middle, about three quarters of the width, torn white paper edges curling outwards towards the viewer. Through the hole there is nothing at all: the hole is fully transparent. No text.", SQUARE),
    "front": ("Full colour studio photograph, straight on and perfectly flat, of the front face of a gift wrapped present filling the entire frame edge to edge with no background visible: glossy sunflower yellow wrapping paper with a regular pattern of dark maroon spots, one wide green satin ribbon running vertically down the centre and one horizontally, meeting in a big slightly wonky green bow in the upper middle, slightly crumpled, a few bits of clear sticky tape, hard direct light. No tag, no text.", TALL),
    "rotary-phone": (COLOUR + "of a burgundy mid-century rotary phone with a marking-free dial and its handset in place, its base half wrapped in crumpled Parma Violet and white striped paper with a Custard satin bow.", SQUARE),
    "desk-calendar": (COLOUR + "of a vintage standing flip calendar with one circle on an unnumbered grid, its stand wrapped in Custard paper with Port spots and a Parma Violet satin bow.", SQUARE),
    "film-camera": (COLOUR + "of an unbranded silver and black 1950s rangefinder film camera, the lower body half wrapped in Baize and white striped paper with a Parma Violet ribbon; keep the lens exposed.", SQUARE),
    "compass": (COLOUR + "of an open brass pocket compass, its simple needle visible, half wrapped in Port paper with Custard spots and a large Parma Violet satin bow.", SQUARE),
    "key-ring": (COLOUR + "of two brass house keys on one ring, one partly wrapped in Custard and Port spotted paper, with a large Parma Violet satin bow tied to the ring.", SQUARE),
    "trophy": (COLOUR + "of a small vintage silver two-handled trophy without any engraving, half wrapped in Parma Violet paper with Port stripes and a Custard satin bow.", TALL),
    "clinking-mugs": (COLOUR + "of an ivory mug and a lilac mug touching rims, their bases wrapped together in Baize and white striped paper and tied with a Custard satin bow.", SQUARE),
    "folded-umbrella": (COLOUR + "of an upright closed black umbrella with a curved wooden handle, its lower half wrapped in Port paper with Custard dots and tied with a paper-white satin bow.", TALL),
    "magnifying-glass": (COLOUR + "of a vintage magnifying glass and brown handle, with Baize and white striped wrapping, a narrow Parma Violet band and a large Baize satin bow.", TALL),
    "tortoise": (BW + "a small unimpressed tortoise with all four feet visible, its shell half wrapped in glossy Port paper with Parma Violet dots and tied with a large paper-white satin bow." + MIX, SQUARE),
}

# Wrapping added to a picture from brand/pundora/imagery, so the same people stay in both apps.
WRAPPED = {
    "man": ("Add one big glossy sunflower yellow stick-on gift bow on top of his head, slightly wonky, in full vivid colour.", SQUARE),
    "woman": ("Wrap her loosely in one long lilac satin gift ribbon, round her shoulders and body, with a big bow at the front, in full vivid colour.", TALL),
    "wave": ("He is bursting out of the top of a present: from the chest down he is wrapped in crumpled glossy lilac wrapping paper with maroon spots, torn open at the top, with a big sunflower yellow ribbon bow, all in full vivid colour.", TALL),
    "ginger": ("Gift wrap the gingerbread man from the chest down in crumpled glossy green wrapping paper with white stripes, tied with a wonky lilac ribbon bow, torn at the top so his unimpressed face and arms stick out, all in full vivid colour. The biscuit keeps its natural colour.", TALL),
}


def ask(path, body, content_type):
    headers = {"Content-Type": content_type, "Authorization": "Bearer " + os.environ["OPENAI_API_KEY"]}
    request = urllib.request.Request("https://api.openai.com/v1/images/" + path, body, headers)
    data = json.load(urllib.request.urlopen(request, timeout=400))["data"][0]["b64_json"]
    return Image.open(io.BytesIO(base64.b64decode(data))).convert("RGBA")


def form(fields, name):
    """The same fields as a web form, with the Pundora picture attached."""
    picture = io.BytesIO()
    Image.open(os.path.join(HERE, "..", "pundora", "imagery", name + ".webp")).save(picture, "PNG")
    edge, out = uuid.uuid4().hex, b""
    for key, value in fields.items():
        out += f'--{edge}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n'.encode()
    out += f'--{edge}\r\nContent-Disposition: form-data; name="image"; filename="in.png"\r\nContent-Type: image/png\r\n\r\n'.encode()
    return out + picture.getvalue() + f"\r\n--{edge}--\r\n".encode(), "multipart/form-data; boundary=" + edge


def make(name):
    prompt, size = SUBJECTS.get(name) or WRAPPED[name]
    prompt = (KEEP if name in WRAPPED else "") + prompt + ("" if name in FULL_BLEED else CUT)
    fields = {"model": "gpt-image-2.6-flare", "prompt": prompt, "size": size, "quality": "medium", "background": "transparent", "output_format": "png"}
    image = ask("edits", *form(fields, name)) if name in WRAPPED else ask("generations", json.dumps(fields).encode(), "application/json")
    if name == "front":  # a solid sheet: fill any see-through specks
        sheet = Image.new("RGBA", image.size, "#F2BE0A")
        sheet.alpha_composite(image)
        image = sheet.convert("RGB").crop((8, 8, image.width - 8, image.height - 8))
    elif name != "torn":
        image = image.crop(image.getbbox())
    longest = 1400 if name in FULL_BLEED else 1000
    image.thumbnail((longest, longest), Image.LANCZOS)
    image.save(os.path.join(HERE, name + ".webp"), quality=86, method=6)
    print("made", name)


if __name__ == "__main__":
    names = sys.argv[1:]
    known = [*SUBJECTS, *WRAPPED]
    if not names or any(n not in known for n in names):
        sys.exit("Pick from: " + ", ".join(known))
    for n in names:
        make(n)
