import json
import time

from fastapi import HTTPException
from google import genai
from google.genai import types

from app.config import get_settings
from app.agent.prompts import SYSTEM_PROMPT
from app.services.cart_service import (
    add_to_cart as add_to_cart_service,
    clear_cart as clear_cart_service,
    get_user_cart,
    remove_cart_item as remove_cart_item_service,
)
from app.services.menu_service import get_restaurant_menu
from app.services.order_service import (
    cancel_order as cancel_order_service,
    place_order as place_order_service,
    preview_order as preview_order_service,
    track_order as track_order_service,
)
from app.services.restaurant_service import (
    search_restaurants as search_restaurants_service,
)


settings = get_settings()
client = genai.Client(api_key=settings.gemini_api_key)


FUNCTIONS = [
    types.FunctionDeclaration(
        name="search_restaurants",
        description="Search restaurants in a city.",
        parameters_json_schema={
            "type": "object",
            "properties": {
                "city": {"type": "string"},
                "cuisine": {"type": "string"},
                "is_open": {"type": "boolean"},
                "query": {"type": "string"},
                "limit": {"type": "integer"},
                "skip": {"type": "integer"},
            },
        },
    ),
    types.FunctionDeclaration(
        name="get_menu",
        description="Get dishes from a restaurant menu.",
        parameters_json_schema={
            "type": "object",
            "properties": {
                "restaurant_id": {"type": "string"},
                "query": {"type": "string"},
                "min_price": {"type": "number"},
                "max_price": {"type": "number"},
                "limit": {"type": "integer"},
                "skip": {"type": "integer"},
            },
            "required": ["restaurant_id"],
        },
    ),
    types.FunctionDeclaration(
        name="add_to_cart",
        description="Add a dish to the authenticated user's cart.",
        parameters_json_schema={
            "type": "object",
            "properties": {
                "dish_id": {"type": "string"},
                "quantity": {"type": "integer"},
            },
            "required": ["dish_id"],
        },
    ),
    types.FunctionDeclaration(
        name="view_cart",
        description="View the authenticated user's cart.",
        parameters_json_schema={
            "type": "object",
            "properties": {},
        },
    ),
    types.FunctionDeclaration(
        name="clear_cart",
        description=(
            "Clear the authenticated user's entire cart. "
            "Use only after the user explicitly confirms the assistant's "
            "immediately preceding request to clear the existing cart."
        ),
        parameters_json_schema={
            "type": "object",
            "properties": {},
        },
    ),
    types.FunctionDeclaration(
        name="remove_from_cart",
        description=(
            "Remove one complete dish entry from the user's cart. "
            "Use only when the user explicitly asks to remove that dish. "
            "This removes the dish and all its quantity; it does not clear "
            "other dishes or the entire cart."
        ),
        parameters_json_schema={
            "type": "object",
            "properties": {
                "dish_id": {
                    "type": "string",
                    "description": "The exact ID of the dish to remove.",
                },
            },
            "required": ["dish_id"],
        },
    ),
    types.FunctionDeclaration(
        name="preview_order",
        description=(
            "Preview the current cart and generate an order confirmation ID. "
            "This does not place the order. Use only when the user explicitly "
            "requests checkout or an order preview."
        ),
        parameters_json_schema={
            "type": "object",
            "properties": {},
        },
    ),
    types.FunctionDeclaration(
        name="place_order",
        description=(
            "Place the order only after the user explicitly confirms "
            "the previously generated order preview."
        ),
        parameters_json_schema={
            "type": "object",
            "properties": {},
        },
    ),
    types.FunctionDeclaration(
        name="track_order",
        description="Track an existing order.",
        parameters_json_schema={
            "type": "object",
            "properties": {
                "order_id": {"type": "string"},
            },
            "required": ["order_id"],
        },
    ),
    types.FunctionDeclaration(
        name="cancel_order",
        description="Cancel an eligible existing order.",
        parameters_json_schema={
            "type": "object",
            "properties": {
                "order_id": {"type": "string"},
            },
            "required": ["order_id"],
        },
    ),
]

GEMINI_TOOLS = [types.Tool(function_declarations=FUNCTIONS)]


def has_explicit_order_intent(message: str) -> bool:
    """Return True only when the current message clearly requests checkout."""
    text = " ".join(message.lower().strip().split())

    order_phrases = (
        "checkout",
        "check out",
        "proceed to checkout",
        "let's checkout",
        "lets checkout",
        "ready to pay",
        "show me the final bill",
        "generate order preview",
        "preview my order",
        "show order preview",
        "place an order",
        "place my order",
        "i want to order",
        "i want to buy",
        "order these",
        "order this",
    )

    return any(phrase in text for phrase in order_phrases)


def is_cart_clear_confirmation(message: str, history: list) -> bool:
    """
    Accept a short confirmation only when the latest assistant message
    explicitly asked the user to clear the existing cart.
    """
    normalized_message = " ".join(message.lower().strip().split())

    confirmation_phrases = {
        "yes",
        "yes please",
        "yes, please",
        "sure",
        "confirm",
        "go ahead",
        "clear it",
        "do it",
        "yes clear it",
        "yes, clear it",
        "clear the cart",
        "yes clear the cart",
        "yes, clear the cart",
    }

    if normalized_message not in confirmation_phrases or not history:
        return False

    last_assistant_message = next(
        (
            " ".join(item.get("text", "").lower().split())
            for item in reversed(history)
            if item.get("role") in ("assistant", "model")
            and isinstance(item.get("text"), str)
        ),
        "",
    )

    asks_to_clear_cart = (
        ("cart" in last_assistant_message)
        and (
            "clear" in last_assistant_message
            or "empty" in last_assistant_message
            or "remove all" in last_assistant_message
        )
        and (
            "?" in last_assistant_message
            or "would you like" in last_assistant_message
            or "should i" in last_assistant_message
            or "do you want" in last_assistant_message
        )
    )

    return asks_to_clear_cart


def execute_tool(
    name: str,
    args: dict,
    user: dict,
    pending_confirmation_id: str | None = None,
    message: str = "",
    cart_clear_confirmed: bool = False,
):
    """Execute a Gemini tool using the application's backend services."""

    if name == "search_restaurants":
        city = args.get("city") or user.get("city")

        if not city:
            raise HTTPException(400, "Please provide a city")

        return search_restaurants_service(
            city=city,
            cuisine=args.get("cuisine"),
            is_open=args.get("is_open"),
            query=args.get("query"),
            limit=args.get("limit", 10),
            skip=args.get("skip", 0),
            user_profile=user,
        )

    if name == "get_menu":
        query = args.get("query")

        if query and query.strip().lower() in {
            "jain",
            "jain food",
            "jain dishes",
            "vegetarian",
            "veg food",
            "veg dishes",
        }:
            query = None

        return get_restaurant_menu(
            restaurant_id=args["restaurant_id"],
            user_profile=user,
            query=query,
            min_price=args.get("min_price"),
            max_price=args.get("max_price"),
            limit=args.get("limit", 50),
            skip=args.get("skip", 0),
        )

    if name == "add_to_cart":
        return add_to_cart_service(
            user,
            args["dish_id"],
            args.get("quantity", 1),
        )

    if name == "view_cart":
        return get_user_cart(user)

    if name == "clear_cart":
        if not cart_clear_confirmed:
            raise HTTPException(
                status_code=400,
                detail=(
                    "The user has not explicitly confirmed clearing the cart. "
                    "Ask for confirmation before clearing it."
                ),
            )

        return clear_cart_service(user)

    if name == "remove_from_cart":
        dish_id = args.get("dish_id")
        if not dish_id:
            raise HTTPException(
                status_code=400,
                detail="A dish_id is required to remove an item.",
            )

        return remove_cart_item_service(user, dish_id)

    if name == "preview_order":
        if not has_explicit_order_intent(message):
            raise HTTPException(
                status_code=400,
                detail=(
                    "The user has not requested checkout or an order preview."
                ),
            )

        return preview_order_service(user)

    if name == "place_order":
        if not pending_confirmation_id:
            raise HTTPException(
                status_code=400,
                detail=(
                    "No pending order confirmation found. "
                    "Please generate a new preview."
                ),
            )

        approval = " ".join(message.strip().lower().split())

        approved_phrases = (
            "yes, confirm",
            "yes confirm",
            "yes, place",
            "yes place",
            "confirm and place",
            "place my order",
            "go ahead and place",
        )

        if not (
            approval in {"yes", "confirm", "proceed"}
            or any(approval.startswith(phrase) for phrase in approved_phrases)
        ):
            raise HTTPException(
                status_code=400,
                detail="Explicit order confirmation is required.",
            )

        return place_order_service(user, pending_confirmation_id)

    if name == "track_order":
        return track_order_service(user, args["order_id"])

    if name == "cancel_order":
        return cancel_order_service(user, args["order_id"])

    raise ValueError(f"Unknown tool: {name}")


def chat_with_genie(
    message: str,
    history: list,
    user: dict,
    pending_confirmation_id: str | None = None,
):
    """Run Gemini with manually controlled and validated tool execution."""
    started_at = time.perf_counter()
    total_tool_calls = 0
    total_input_tokens = 0
    total_output_tokens = 0

    # This is true only when the current short reply answers the latest
    # assistant message that explicitly asked to clear the cart.
    cart_clear_confirmed = is_cart_clear_confirmation(message, history)

    profile_context = (
        "\nAuthenticated user profile:"
        f"\nDiet: {user.get('diet', 'veg')}"
        f"\nAllergens: {user.get('allergens', [])}"
        f"\nCity: {user.get('city', '')}"
        f"\nBudget: INR {user.get('budget', 500)}"
    )

    contents = []

    for item in history[-20:]:
        role = item.get("role")
        history_text = item.get("text", "")

        if role in ("user", "model") and isinstance(history_text, str):
            contents.append(
                types.Content(
                    role=role,
                    parts=[types.Part.from_text(text=history_text)],
                )
            )

    contents.append(
        types.Content(
            role="user",
            parts=[types.Part.from_text(text=message)],
        )
    )

    config = types.GenerateContentConfig(
        system_instruction=SYSTEM_PROMPT + profile_context,
        tools=GEMINI_TOOLS,
        temperature=0.3,
    )

    order_preview = None
    placed_order = None
    order_placed = False

    try:
        for iteration in range(12):
            print(f"\n[GENIE DEBUG] Gemini round: {iteration + 1}/12")

            response = client.models.generate_content(
                model=settings.gemini_model,
                contents=contents,
                config=config,
            )

            usage = response.usage_metadata
            if usage:
                total_input_tokens += usage.prompt_token_count or 0
                total_output_tokens += usage.candidates_token_count or 0

            function_calls = response.function_calls

            if not function_calls:
                final_reply = response.text or "How else can I help you?"

                updated_history = history[-18:] + [
                    {"role": "user", "text": message},
                    {"role": "model", "text": final_reply},
                ]

                return {
                    "reply": final_reply,
                    "history": updated_history,
                    "confirmation_id": (
                        order_preview.get("confirmation_id")
                        if order_preview
                        else pending_confirmation_id
                    ),
                    "order_preview": order_preview,
                    "order_placed": order_placed,
                    "order": placed_order,
                    "telemetry": {
                        "tool_calls": total_tool_calls,
                        "input_tokens": total_input_tokens,
                        "output_tokens": total_output_tokens,
                        "latency_ms": round(
                            (time.perf_counter() - started_at) * 1000,
                            2,
                        ),
                    },
                }

            model_content = response.candidates[0].content
            contents.append(model_content)

            for function_call in function_calls:
                total_tool_calls += 1
                tool_name = function_call.name
                tool_args = dict(function_call.args or {})

                print(
                    f"[GENIE DEBUG] Tool call #{total_tool_calls}: "
                    f"{tool_name}"
                )
                print(f"[GENIE DEBUG] Arguments: {tool_args}")

                try:
                    result = execute_tool(
                        name=tool_name,
                        args=tool_args,
                        user=user,
                        pending_confirmation_id=pending_confirmation_id,
                        message=message,
                        cart_clear_confirmed=cart_clear_confirmed,
                    )

                    normalized_result = json.loads(
                        json.dumps(result, default=str)
                    )

                    # Record only successful preview/place operations.
                    if (
                        tool_name == "preview_order"
                        and isinstance(normalized_result, dict)
                        and "error" not in normalized_result
                    ):
                        order_preview = normalized_result

                    if (
                        tool_name == "place_order"
                        and isinstance(normalized_result, dict)
                        and "error" not in normalized_result
                    ):
                        placed_order = normalized_result
                        order_placed = True

                    function_response = {"result": normalized_result}

                except Exception as exc:
                    print(
                        f"[GENIE TOOL ERROR] Tool: {tool_name} | "
                        f"Error: {repr(exc)}"
                    )
                    function_response = {"error": str(exc)}

                contents.append(
                    types.Content(
                        role="user",
                        parts=[
                            types.Part.from_function_response(
                                name=tool_name,
                                response=function_response,
                            )
                        ],
                    )
                )

        raise HTTPException(
            status_code=500,
            detail="Genie reached its maximum tool-call limit.",
        )

    except HTTPException:
        raise

    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Gemini request failed: {str(exc)}",
        )
