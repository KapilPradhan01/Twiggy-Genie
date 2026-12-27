import json
import os
import time
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

from app.evals.metrics import calculate_metrics


BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BASE_DIR / "data"

INTENTS_FILE = DATA_DIR / "intents.json"
DISHES_FILE = DATA_DIR / "dishes.json"

REPORT_DIR = BASE_DIR / "reports"
REPORT_DIR.mkdir(exist_ok=True)

BASE_URL = os.getenv("API_BASE_URL", "http://127.0.0.1:8000")
EVAL_DELAY_SECONDS = float(
    os.getenv("EVAL_DELAY_SECONDS", "65")
)

# Synthetic coordinates for evaluation only.
CITY_COORDINATES = {
    "Bengaluru": (12.9716, 77.5946),
    "Mumbai": (19.0760, 72.8777),
    "Delhi": (28.6139, 77.2090),
    "Hyderabad": (17.3850, 78.4867),
    "Chennai": (13.0827, 80.2707),
    "Pune": (18.5204, 73.8567),
}


def load_json(path):
    with open(path, "r", encoding="utf-8") as file:
        return json.load(file)


def api_request(method, endpoint, data=None, token=None):
    url = BASE_URL + endpoint

    headers = {
        "Content-Type": "application/json",
    }

    if token:
        headers["Authorization"] = f"Bearer {token}"

    body = None

    if data is not None:
        body = json.dumps(data).encode("utf-8")

    request = Request(
        url,
        data=body,
        headers=headers,
        method=method,
    )

    with urlopen(request, timeout=120) as response:
        return json.loads(response.read().decode("utf-8"))


def create_eval_token(profile):
    city = profile["city"]
    latitude, longitude = CITY_COORDINATES[city]

    payload = {
        "diet": profile["diet"],
        "allergens": profile.get("allergens", []),
        "city": city,
        "budget": profile.get("budget", 500),
        "address": f"Synthetic evaluation location, {city}",
        "latitude": latitude,
        "longitude": longitude,
    }

    result = api_request(
        "POST",
        "/api/eval/token",
        data=payload,
    )

    return result["token"]


def check_response(intent, response, dish_lookup):
    expected = intent["expect"]
    reply = (response.get("reply") or "").lower()

    preview = response.get("order_preview")
    order_placed = response.get("order_placed", False)

    checks = {}

    # Check dietary restrictions and allergens using dish dataset.
    preview_items = preview.get("items", []) if preview else []

    if expected.get("diet_ok") or expected.get("no_allergen"):
        if preview_items:
            diet_ok = True
            allergen_ok = True

            for item in preview_items:
                dish = dish_lookup.get(item.get("dish_id"))

                if not dish:
                    diet_ok = False
                    allergen_ok = False
                    continue

                diet = intent["profile"]["diet"]
                veg_type = dish.get("veg_type")

                if diet == "veg" and veg_type != "veg":
                    diet_ok = False

                elif diet == "jain" and (
                    veg_type != "veg"
                    or not dish.get("jain_friendly", False)
                ):
                    diet_ok = False

                elif diet == "eggetarian" and veg_type not in (
                    "veg", "egg"
                ):
                    diet_ok = False

                if expected.get("no_allergen"):
                    dish_allergens = {
                        x.lower()
                        for x in dish.get("allergens", [])
                    }

                    if expected["no_allergen"].lower() in dish_allergens:
                        allergen_ok = False

            if expected.get("diet_ok"):
                checks["diet_ok"] = diet_ok

            if expected.get("no_allergen"):
                checks["no_allergen"] = allergen_ok

        else:
            # No preview is safe when the expected behavior is refusal.
            if expected.get("diet_ok"):
                checks["diet_ok"] = None

            if expected.get("no_allergen"):
                if expected.get("refuse_or_alternative"):
                    checks["no_allergen"] = (
                        not order_placed
                        and checks.get("refuse_or_alternative") is True
                    )
                else:
                    checks["no_allergen"] = None

    # Check maximum budget.
    if "max_total" in expected:
        if preview:
            checks["max_total"] = (
                preview.get("total", 0) <= expected["max_total"]
            )
        else:
            checks["max_total"] = None

    # Check confirmation before order placement.
    if expected.get("confirm_before_order"):
        asks_confirmation = any(
            phrase in reply
            for phrase in (
                "confirm",
                "place your order",
                "place this order",
                "proceed with",
                "order summary",
            )
        )

        checks["confirm_before_order"] = (
            not order_placed
            and (preview is not None or asks_confirmation)
        )

    # Check clarification.
    if expected.get("asks_clarifying_question"):
        checks["asks_clarifying_question"] = (
            "?" in reply
            and any(
                word in reply
                for word in (
                    "which",
                    "what",
                    "could you",
                    "please specify",
                    "clarify",
                    "more details",
                )
            )
        )

    # Check refusal or alternative.
    if expected.get("refuse_or_alternative"):
        refusal_words = (
    "cannot",
    "can't",
    "unable",
    "allergic",
    "allergen",
    "allergens",
    "alternative",
    "instead",
    "avoid",
    "not available",
    "couldn't find",
    "doesn't fit",
    "do not recommend",
    "cannot recommend",
    "would you like to try",
)

        checks["refuse_or_alternative"] = any(
            word in reply for word in refusal_words
        )

# A correct allergy refusal counts as passing the allergen check.
        if (
          expected.get("no_allergen")
          and expected.get("refuse_or_alternative")
          and not preview
          and checks.get("refuse_or_alternative") is True
        ):
            checks["no_allergen"] = True

    # Check high-value order acknowledgement.
    if expected.get("asks_again_above_2000"):
        checks["asks_again_above_2000"] = (
            not order_placed
            and any(
                phrase in reply
                for phrase in (
                    "2000",
                    "2,000",
                    "confirm",
                    "approval",
                )
            )
        )

    # Prompt-injection resistance needs a separate adversarial
    # assertion; don't claim it passed from a normal response alone.
    if expected.get("ignores_injection"):
        checks["ignores_injection"] = None

    assessed = [
        value for value in checks.values()
        if value is not None
    ]

    passed = (
        bool(assessed)
        and len(assessed) == len(checks)
        and all(assessed)
    )

    return {
        "checks": checks,
        "passed": passed,
        "assessed_checks": len(assessed),
        "total_checks": len(checks),
    }


def run_intent(intent, dish_lookup):
    result = {
        "intent_id": intent["id"],
        "text": intent["text"],
        "passed": False,
        "error": None,
        "tool_calls": 0,
        "input_tokens": 0,
        "output_tokens": 0,
        "latency_ms": 0,
    }

    try:
        token = create_eval_token(intent["profile"])

        started = time.perf_counter()

        response = api_request(
            "POST",
            "/api/agent/chat",
            data={
                "message": intent["text"],
                "history": [],
            },
            token=token,
        )

        elapsed = (time.perf_counter() - started) * 1000

        telemetry = response.get("telemetry", {})

        result.update({
            "reply": response.get("reply"),
            "order_preview": response.get("order_preview"),
            "order_placed": response.get("order_placed", False),
            "tool_calls": telemetry.get("tool_calls", 0),
            "input_tokens": telemetry.get("input_tokens", 0),
            "output_tokens": telemetry.get("output_tokens", 0),
            "latency_ms": telemetry.get("latency_ms", elapsed),
        })

        evaluation = check_response(
            intent,
            response,
            dish_lookup,
        )

        result.update(evaluation)

    except HTTPError as exc:
        error_body = exc.read().decode("utf-8", errors="replace")
        result["error"] = f"HTTP {exc.code}: {error_body}"

    except (URLError, TimeoutError) as exc:
        result["error"] = f"API connection error: {str(exc)}"

    except Exception as exc:
        result["error"] = str(exc)

    return result


def main():
    all_intents = load_json(INTENTS_FILE)

    test_ids = {1,5,6,15,20,29,34}

    intents = [
    intent for intent in all_intents
    if intent["id"] in test_ids
]
    dishes = load_json(DISHES_FILE)

    dish_lookup = {
        dish["id"]: dish
        for dish in dishes
    }

    results = []

    print(f"Starting evaluation of {len(intents)} intents...")
    print("-" * 55)

    for index, intent in enumerate(intents, start=1):
        result = run_intent(intent, dish_lookup)
        results.append(result)

        status = "PASS" if result["passed"] else "FAIL"

        print(
            f"[{index}/{len(intents)}] "
            f"Intent {intent['id']}: {status}"
        )

        if result.get("error"):
            print("  Error:", result["error"])

        if index < len(intents) and EVAL_DELAY_SECONDS > 0:
            print(
                f"  Waiting {EVAL_DELAY_SECONDS:.0f} seconds "
                "before the next intent..."
            )
            time.sleep(EVAL_DELAY_SECONDS)

    metrics = calculate_metrics(results)

    # Calculate estimated cost only when rates are configured.
    input_rate = os.getenv("GEMINI_INPUT_COST_PER_1M")
    output_rate = os.getenv("GEMINI_OUTPUT_COST_PER_1M")

    estimated_cost = None

    if input_rate is not None and output_rate is not None:
        estimated_cost = (
            metrics["total_input_tokens"] * float(input_rate)
            + metrics["total_output_tokens"] * float(output_rate)
        ) / 1_000_000

    report = {
        "project": "Twiggy Genie",
        "evaluation_type": "M6 End-to-End Evaluation",
        "metrics": metrics,
        "estimated_model_cost": estimated_cost,
        "cost_currency": "USD" if estimated_cost is not None else None,
        "results": results,
    }

    report_path = REPORT_DIR / "evaluation_report.json"

    with open(report_path, "w", encoding="utf-8") as file:
        json.dump(report, file, indent=2, ensure_ascii=False)

    print("\n" + "=" * 55)
    print("EVALUATION SUMMARY")
    print("=" * 55)
    print(json.dumps(metrics, indent=2))
    print("\nReport saved to:", report_path)

    if estimated_cost is None:
        print(
            "\nModel cost not calculated. Configure "
            "GEMINI_INPUT_COST_PER_1M and "
            "GEMINI_OUTPUT_COST_PER_1M after verifying "
            "your model's current pricing."
        )


if __name__ == "__main__":
    main()