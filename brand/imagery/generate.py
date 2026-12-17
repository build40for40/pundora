"""Makes the photo cut-outs with OpenAI.

Needs OPENAI_API_KEY and `pip install pillow`. Pass the names to make, so you never redo the whole set by accident:
    python3 brand/imagery/generate.py owl thumb
To add one, put it in SUBJECTS and leave the shared wording alone, so the set keeps matching. Then list it in brand/brand.json.
"""
import base64, io, json, os, sys, urllib.request
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
CUT = " Cleanly cut out with scissors along its silhouette with crisp, slightly faceted cut edges, no white border. Fully transparent background, no shadow. Single subject, centred, filling the frame. No text, no logos."
BW = "Black and white documentary photograph, rich contrast, fine natural film grain, 1950s feel, of "
COLOUR = "Full colour studio photograph of "
SQUARE, TALL, WIDE = "1024x1024", "1024x1536", "1536x1024"

# People, hands and animals use BW. Food and objects use COLOUR.
SUBJECTS = {
    "man": (BW + "an invented older man with glasses, head and shoulders, head thrown back, laughing helplessly at a terrible joke.", SQUARE),
    "woman": (BW + "an invented woman in a plain dark jumper, waist up, one palm over her face, groaning and grinning at a terrible joke.", TALL),
    "wave": (BW + "an invented man in a doorman's plain uniform cap and coat, waist up, waving one open hand with a huge over-eager grin.", TALL),
    "hands": (BW + "two forearms and hands coming from the left and right edges, each gripping one end of a plain paper party cracker and pulling it apart, the middle just tearing.", WIDE),
    "owl": (BW + "a barn owl perched facing the camera with huge wide awake eyes, full body, deadpan.", TALL),
    "thumb": (BW + "one enormous human hand giving a thumbs up, wrist at the bottom, thumb upright, anatomically correct with one thumb and four curled fingers.", TALL),
    "loaf": (COLOUR + "a rustic crusty loaf of bread wearing a torn tissue paper party crown in plain cobalt blue, deadpan and slightly ridiculous, hard direct light.", SQUARE),
    "gift": (COLOUR + "one badly wrapped present in plain cobalt blue paper with a wonky sunflower yellow ribbon, crumpled corners and too much tape, hard direct light.", SQUARE),
    "pint": (COLOUR + "one full pint glass of amber ale with a foamy head, plain glass, hard direct light.", TALL),
    "ginger": (COLOUR + "one plain gingerbread man biscuit with a bite taken out of one leg, two simple icing dot eyes and a flat unimpressed icing mouth, hard direct light, no other decoration.", TALL),
}


def make(name):
    prompt, size = SUBJECTS[name]
    body = {"model": "gpt-image-2.6-flare", "prompt": prompt + CUT, "size": size, "quality": "medium", "background": "transparent", "output_format": "png"}
    request = urllib.request.Request(
        "https://api.openai.com/v1/images/generations",
        json.dumps(body).encode(),
        {"Content-Type": "application/json", "Authorization": "Bearer " + os.environ["OPENAI_API_KEY"]},
    )
    data = json.load(urllib.request.urlopen(request, timeout=400))["data"][0]["b64_json"]
    image = Image.open(io.BytesIO(base64.b64decode(data))).convert("RGBA")
    image = image.crop(image.getbbox())
    image.thumbnail((1000, 1000), Image.LANCZOS)
    image.save(os.path.join(HERE, name + ".webp"), quality=86, method=6)
    print("made", name)


if __name__ == "__main__":
    names = sys.argv[1:]
    unknown = [n for n in names if n not in SUBJECTS]
    if not names or unknown:
        sys.exit("Pick from: " + ", ".join(SUBJECTS))
    for n in names:
        make(n)
