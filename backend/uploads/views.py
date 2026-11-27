from django.http import JsonResponse
from rest_framework.decorators import api_view
from rest_framework.response import Response
from django.views.decorators.csrf import csrf_exempt
from .models import Sighting
from .firebase_auth import verify_token
import json
import os
from urllib.parse import urlparse, unquote


@api_view(["GET"])
def health(request):
    return Response({"status": "ok"})


@csrf_exempt
def upload_image(request):
    if request.method != "POST":
        return JsonResponse({"error": "Invalid request"}, status=400)

    uid, err = verify_token(request)
    if err:
        return err

    # Imported lazily: the Google Drive path needs googleapiclient, which the
    # live app no longer uses (images upload straight to Firebase Storage).
    from uploads.storage.drive import upload_bytes

    files = request.FILES.getlist("photos")
    if not files:
        return JsonResponse({"error": "No photos received"}, status=400)

    uploaded_files = []

    # Return JSON on failure: an uncaught error gives Django's HTML 500 page,
    # which the app can't parse, hiding the real cause.
    try:
        for file in files:
            file_bytes = file.read()
            filename = file.name
            result = upload_bytes(file_bytes, filename, uid)
            uploaded_files.append(result)
    except Exception as e:
        print(f"UPLOAD ERROR ({type(e).__name__}):", e)
        return JsonResponse(
            {"error": f"Upload to storage failed: {e}", "uploaded": uploaded_files},
            status=502,
        )

    return JsonResponse({"files": uploaded_files})


@csrf_exempt
def create_sighting(request):
    if request.method != "POST":
        return JsonResponse({"error": "Invalid request"}, status=400)

    uid, err = verify_token(request)
    if err:
        return err

    data = json.loads(request.body or "{}")

    sighting = Sighting.objects.create(
        firebase_uid=uid,
        image=data["image"],
        description=data.get("description", ""),
        prediction=data.get("prediction", {}),
        location=data.get("location"),
        date=data.get("date"),
    )

    print("CREATED:", sighting.id)
    return JsonResponse({"status": "ok"})


@csrf_exempt
def chat(request):
    if request.method != "POST":
        return JsonResponse({"error": "Invalid request"}, status=400)

    data = json.loads(request.body or "{}")
    message = (data.get("message") or "").strip()
    species = data.get("species") or "an unidentified Solidago (goldenrod) species"

    if not message:
        return JsonResponse({"error": "Empty message"}, status=400)

    # Model can be changed from Render's environment without a code change.
    model = os.environ.get("OPENAI_MODEL", "gpt-4o-mini").strip()

    client, setup_error = _openai_client(timeout=30)
    if setup_error:
        print("CHAT ERROR:", setup_error)
        return JsonResponse(
            {"response": f"Chat is unavailable: {setup_error}."},
            status=500,
        )

    try:
        completion = client.chat.completions.create(
            model=model,
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are a helpful botanist assistant for a pollinator health app. "
                        "Answer concisely and accurately about Solidago (goldenrod) species, "
                        "their identification, ecology, and value to pollinators. "
                        f"The plant in question was identified as: {species}."
                    ),
                },
                {"role": "user", "content": message},
            ],
            max_tokens=500,
        )
        text = completion.choices[0].message.content.strip()
        return JsonResponse({"response": text})
    except Exception as e:
        # Full detail goes to the Render logs.
        print(f"CHAT ERROR ({type(e).__name__}):", repr(e))
        reason = _openai_error_reason(e, model)
        return JsonResponse(
            {"response": f"Sorry, I couldn't process that request: {reason}."},
            status=502,
        )


# ---------------------------------------------------------------------------
# Photo screening: "is this plausibly a Solidago?" before species prediction.
# ---------------------------------------------------------------------------
# The on-device InceptionV3 model only knows the 18 Solidago species and its
# softmax always sums to 100%, so it confidently "identifies" mugs and roses.
# This endpoint asks a vision model whether the photo could be a goldenrod at
# all; the app only runs the species model when the answer is
# `possible_solidago` (or when this check is unavailable - it fails open).

SCREEN_CATEGORIES = ("not_flower", "flower_not_solidago", "possible_solidago")

FIREBASE_STORAGE_BUCKET = os.getenv(
    "FIREBASE_STORAGE_BUCKET", "pollinator-app-ede7c.firebasestorage.app"
)

SCREEN_SYSTEM_PROMPT = """You screen photos for a goldenrod (Solidago) identification app.
Classify the photo into exactly one category:

- "possible_solidago": ANYTHING that could plausibly be a goldenrod. This includes
  plume-, club-, wand- or flat-topped clusters of many small yellow flower heads;
  goldenrod-like leafy stems or foliage even when not in bloom, dried or gone to
  seed; blurry, distant, partial or poorly lit views where goldenrod is possible.
  Close relatives and look-alikes (e.g. Euthamia) also count. WHEN UNSURE, CHOOSE THIS.
- "flower_not_solidago": the photo clearly shows a flower or flowering plant that is
  confidently NOT a goldenrod (e.g. rose, tulip, sunflower, dandelion, daisy, lily, orchid).
- "not_flower": no plant at all (people, animals, objects, food, buildings, screenshots,
  documents, landscapes without a clear plant subject), or a plant that is clearly not
  flowering and clearly not goldenrod-like (e.g. lawn grass, tree trunk, cactus, fern).

Give a short, friendly reason (max ~15 words) describing what you see, e.g.
"This looks like a coffee mug, not a plant." or "This appears to be a red rose."
"""

SCREEN_RESPONSE_FORMAT = {
    "type": "json_schema",
    "json_schema": {
        "name": "plant_screen",
        "strict": True,
        "schema": {
            "type": "object",
            "properties": {
                "category": {"type": "string", "enum": list(SCREEN_CATEGORIES)},
                "reason": {"type": "string"},
            },
            "required": ["category", "reason"],
            "additionalProperties": False,
        },
    },
}


def _is_own_storage_url(image_url, uid):
    """
    Only screen images that live in this project's Firebase Storage bucket,
    under the signed-in user's own folder. Stops the endpoint (and our OpenAI
    credit) being used to classify arbitrary URLs.
    Download URLs look like:
      https://firebasestorage.googleapis.com/v0/b/<bucket>/o/<url-encoded path>?alt=media&token=...
    """
    try:
        parsed = urlparse(image_url)
    except ValueError:
        return False
    if parsed.scheme != "https" or parsed.netloc != "firebasestorage.googleapis.com":
        return False
    prefix = f"/v0/b/{FIREBASE_STORAGE_BUCKET}/o/"
    if not parsed.path.startswith(prefix):
        return False
    object_path = unquote(parsed.path[len(prefix):])
    return object_path.startswith(f"sightings/{uid}/")


@csrf_exempt
def screen_image(request):
    if request.method != "POST":
        return JsonResponse({"error": "Invalid request"}, status=400)

    uid, err = verify_token(request)
    if err:
        return err

    try:
        data = json.loads(request.body or "{}")
    except json.JSONDecodeError:
        return JsonResponse({"category": None, "error": "Invalid JSON"}, status=400)

    image_url = (data.get("image_url") or "").strip()
    if not image_url or not _is_own_storage_url(image_url, uid):
        return JsonResponse(
            {"category": None, "error": "image_url must be one of your uploaded sighting photos"},
            status=400,
        )

    model = os.environ.get("OPENAI_VISION_MODEL", "gpt-4o-mini").strip()

    client, setup_error = _openai_client(timeout=20)
    if setup_error:
        print("SCREEN ERROR:", setup_error)
        return JsonResponse({"category": None, "error": setup_error}, status=502)

    try:
        completion = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": SCREEN_SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": "Classify this photo."},
                        # "low" detail = one fixed 512px tile: cheap and fast,
                        # and plenty to tell a goldenrod from a mug or a rose.
                        {"type": "image_url", "image_url": {"url": image_url, "detail": "low"}},
                    ],
                },
            ],
            response_format=SCREEN_RESPONSE_FORMAT,
            max_tokens=100,
            temperature=0,
        )
        result = json.loads(completion.choices[0].message.content or "{}")
        category = result.get("category")
        if category not in SCREEN_CATEGORIES:
            raise ValueError(f"unexpected category {category!r}")
        reason = (result.get("reason") or "").strip()[:160]
    except Exception as e:
        print(f"SCREEN ERROR ({type(e).__name__}):", repr(e))
        return JsonResponse(
            {"category": None, "error": _openai_error_reason(e, model)},
            status=502,
        )

    print(f"SCREEN {uid}: {category} - {reason}")
    return JsonResponse({"category": category, "reason": reason})


# ---------------------------------------------------------------------------
# Shared OpenAI helpers
# ---------------------------------------------------------------------------

def _openai_client(timeout):
    """
    Returns (client, None) or (None, short_error_message).
    The key is read from the environment (backend/.env locally via load_dotenv
    in settings.py, Render's env settings in production) - never hardcoded.
    Whitespace/quotes that sneak in when pasting into Render are stripped.
    """
    api_key = (os.environ.get("OPENAI_API_KEY") or "").strip().strip('"').strip("'")
    if not api_key:
        return None, "the server is not configured (missing OPENAI_API_KEY)"
    try:
        from openai import OpenAI
    except ImportError:
        return None, "the server is missing the OpenAI library"
    return OpenAI(api_key=api_key, timeout=timeout), None


def _openai_error_reason(e, model):
    """Map an OpenAI failure to a short, user-safe reason (never includes the key)."""
    try:
        import openai
    except ImportError:
        return f"an unexpected server error occurred ({type(e).__name__})"
    error_reasons = [
        (openai.AuthenticationError, "the OpenAI API key was rejected (invalid or revoked)"),
        (openai.PermissionDeniedError, "the OpenAI key does not have access to this model"),
        (openai.NotFoundError, f"the model '{model}' is not available to this account"),
        (openai.RateLimitError, "the OpenAI account is out of credit or over its rate limit"),
        (openai.APITimeoutError, "the request to OpenAI timed out"),
        (openai.APIConnectionError, "the server could not reach OpenAI"),
        (openai.BadRequestError, "OpenAI rejected the request (or could not load the image)"),
    ]
    return next(
        (msg for exc_type, msg in error_reasons if isinstance(e, exc_type)),
        f"an unexpected server error occurred ({type(e).__name__})",
    )


def get_sightings(request):
    uid, err = verify_token(request)
    if err:
        return err

    sightings = Sighting.objects.filter(firebase_uid=uid)

    data = [
        {
            "image": s.image,
            "description": s.description,
            "prediction": s.prediction,
            "location": s.location,
            "date": s.date,
        }
        for s in sightings
    ]

    return JsonResponse(data, safe=False)
