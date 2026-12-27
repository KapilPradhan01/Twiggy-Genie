import { useEffect, useMemo, useState } from "react";
import {
  Search, ShoppingBag, MapPin, Clock, Star, Plus, Minus,
  Sparkles, Send, X, ChevronRight, Heart,
  Leaf, ArrowRight, ChefHat
} from "lucide-react";
import "./App.css";


// Stable, distinct Unsplash CDN photos. The item ID keeps each card's image
// consistent between renders while distributing different items across photos.
const UNSPLASH_FOOD_PHOTOS = [
  "photo-1546069901-ba9599a7e63c", // healthy bowl
  "photo-1565299624946-b28f40a0ae38", // pizza
  "photo-1568901346375-23c9450c58cd", // burger
  "photo-1555939594-58d7cb561ad1", // grilled food
  "photo-1540189549336-e6e99c3679fe", // salad
  "photo-1512621776951-a57141f2eefd", // fresh food
  "photo-1589302168068-964664d93dc0", // biryani
  "photo-1603894584373-5ac82b2ae398", // curry
  "photo-1571091718767-18b5b1457add", // burger meal
  "photo-1565958011703-44f9829ba187", // dessert
  "photo-1559847844-5315695dadae", // restaurant meal
  "photo-1517248135467-4c7edcad34c4", // restaurant interior
  "photo-1414235077428-338989a2e8c0", // restaurant dining
  "photo-1515003197210-e0cd7184f8b5", // food
  "photo-1504674900247-0877df9cc836", // meal
];

function foodImageUrl(description, uniqueKey, width = 800, height = 600) {
  const key = String(uniqueKey || description || "twiggy-genie");
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) >>> 0;
  }

  const text = String(description || "").toLowerCase();
  let preferred = -1;
  if (/pizza/.test(text)) preferred = 1;
  else if (/burger/.test(text)) preferred = 2;
  else if (/biryani/.test(text)) preferred = 6;
  else if (/curry|paneer|masala|dal|butter chicken/.test(text)) preferred = 7;
  else if (/salad|healthy|bowl/.test(text)) preferred = 4;
  else if (/dessert|cake|sweet|ice.?cream/.test(text)) preferred = 9;
  else if (/restaurant|cafe|café|dining/.test(text)) {
    preferred = 11 + (hash % 2);
  }

  const photoIndex = preferred >= 0
    ? (preferred + (hash % 3 === 0 ? 1 : 0)) % UNSPLASH_FOOD_PHOTOS.length
    : hash % UNSPLASH_FOOD_PHOTOS.length;

  const photoId = UNSPLASH_FOOD_PHOTOS[photoIndex];
  return `https://images.unsplash.com/${photoId}?auto=format&fit=crop&w=${width}&h=${height}&q=80`;
}


const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

async function apiRequest(endpoint, token, options = {}) {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : `Request failed: ${response.status}`
    );
  }

  return data;
}

async function getEvaluationToken() {
  const storageKey = "twiggy_genie_token";
  const savedToken = localStorage.getItem(storageKey);

  // Reuse the same evaluation identity across refreshes while its JWT is valid.
  if (savedToken) {
    try {
      const payload = JSON.parse(atob(savedToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      if (!payload.exp || payload.exp * 1000 > Date.now() + 30_000) {
        return savedToken;
      }
    } catch {
      // A malformed token is discarded and a fresh one is requested below.
    }
    localStorage.removeItem(storageKey);
  }

  const response = await fetch(`${API_BASE_URL}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      budget: 1000,
      address: "Bengaluru, India",
      latitude: 12.9716,
      longitude: 77.5946,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || "Could not authenticate");
  if (!data.token) throw new Error("Authentication response did not include a token");

  localStorage.setItem(storageKey, data.token);
  return data.token;
}


function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState("veg");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload = mode === "login"
        ? { email, password }
        : {
            name, email, password, city, diet, allergens: [],
            budget: 1000, address: `${city}, India`,
            latitude: 12.9716, longitude: 77.5946
          };
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail || "Authentication failed");
      if (!data.token) throw new Error("The server did not return an authentication token");
      localStorage.setItem("twiggy_genie_token", data.token);
      onAuthenticated(data.token, data.user);
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app-shell" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#f6f8f4" }}>
      <form onSubmit={submit} style={{ width: "min(430px, 100%)", background: "#fff", padding: 32, borderRadius: 22, boxShadow: "0 18px 55px rgba(20,50,30,.10)", boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#205c37", fontSize: 23, fontWeight: 800, marginBottom: 22 }}>
          <Leaf size={26}/> twiggy<span style={{ color: "#8ca895", marginLeft: -10 }}>genie</span>
        </div>
        <span style={{ color: "#6b806f", fontSize: 11, fontWeight: 800, letterSpacing: 1.5 }}>{mode === "login" ? "WELCOME BACK" : "JOIN TWIGGY GENIE"}</span>
        <h2 style={{ color: "#173b29", margin: "7px 0 8px" }}>{mode === "login" ? "Log in to your account" : "Create your account"}</h2>
        <p style={{ color: "#78847b", fontSize: 14, margin: "0 0 22px" }}>Your favourite meals are just a few clicks away.</p>
        {mode === "signup" && <>
          <label style={authLabel}>Full name</label>
          <input style={authInput} value={name} onChange={e => setName(e.target.value)} required minLength={2} placeholder="Your name"/>
          <label style={authLabel}>City</label>
          <input style={authInput} value={city} onChange={e => setCity(e.target.value)} required minLength={2} placeholder="Your city"/>
          <label style={authLabel}>Food preference</label>
          <select style={authInput} value={diet} onChange={e => setDiet(e.target.value)}>
            <option value="veg">Vegetarian</option><option value="jain">Jain</option><option value="eggetarian">Eggetarian</option><option value="nonveg">Non-vegetarian</option>
          </select>
        </>}
        <label style={authLabel}>Email</label>
        <input style={authInput} type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="you@example.com"/>
        <label style={authLabel}>Password</label>
        <input style={authInput} type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} required minLength={mode === "signup" ? 8 : 1} placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}/>
        {error && <p style={{ color: "#b42318", background: "#fff1f0", padding: 10, borderRadius: 8, fontSize: 13 }}>{error}</p>}
        <button type="submit" disabled={busy} style={{ width: "100%", border: 0, borderRadius: 10, padding: 14, marginTop: 12, background: "#205c37", color: "#fff", fontWeight: 700, cursor: "pointer" }}>{busy ? "Please wait..." : mode === "login" ? "Log in" : "Create account"}</button>
        <p style={{ textAlign: "center", color: "#78847b", fontSize: 13, marginTop: 20 }}>
          {mode === "login" ? "Don't have an account? " : "Already have an account? "}
          <button type="button" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setError(""); }} style={{ border: 0, background: "none", color: "#205c37", fontWeight: 700, cursor: "pointer" }}>{mode === "login" ? "Sign up" : "Log in"}</button>
        </p>
      </form>
    </div>
  );
}
const authLabel = { display: "block", color: "#344b39", fontSize: 13, fontWeight: 650, margin: "12px 0 6px" };
const authInput = { width: "100%", boxSizing: "border-box", border: "1px solid #dce5dc", borderRadius: 9, padding: "12px 13px", fontSize: 14, outlineColor: "#47865b" };



// Render Genie replies in a readable format. Supports Markdown-style bullets,
// numbered lists, headings, and bold text. Long plain-text recommendations
// are separated into bullet points automatically.
function renderChatText(text, role) {
  const raw = String(text || "").trim();
  if (!raw) return null;

  const lines = raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const hasList = lines.some((line) => /^([-*•]|\d+[.)])\s+/.test(line));

  let items = lines;
  if (!hasList && role === "assistant") {
    const sentences = raw.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [raw];
    if (sentences.length >= 3) items = sentences.map((sentence) => sentence.trim());
  }

  const renderInline = (value) =>
    value.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
      part.startsWith("**") && part.endsWith("**")
        ? <strong key={index}>{part.slice(2, -2)}</strong>
        : part
    );

  const listItems = items
    .map((line) => line.replace(/^([-*•]|\d+[.)])\s+/, "").trim())
    .filter(Boolean);

  if (hasList || (role === "assistant" && items.length >= 3)) {
    return (
      <ul className="genie-response-list">
        {listItems.map((line, index) => (
          <li key={index}>{renderInline(line)}</li>
        ))}
      </ul>
    );
  }

  return <div className="genie-response-text">{lines.map((line, index) => (
    <p key={index}>{renderInline(line)}</p>
  ))}</div>;
}

function App() {
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState({ items: [], item_count: 0, total: 0 });
  const [cartLoading, setCartLoading] = useState(false);
  const [cartBusyDish, setCartBusyDish] = useState("");
  const [cartError, setCartError] = useState("");
  const [cartNotice, setCartNotice] = useState("");
  const [chatOpen, setChatOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [genieLoading, setGenieLoading] = useState(false);
  const [genieError, setGenieError] = useState("");
  const [genieHistory, setGenieHistory] = useState([]);
  const [pendingConfirmationId, setPendingConfirmationId] = useState(null);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Hey there! 👋 I'm Genie, your personal food assistant. Tell me what you're craving, and I'll help you find something delicious!",
    },
  ]);
  const [showCart, setShowCart] = useState(false);
  const [orderPreview, setOrderPreview] = useState(null);
  const [orderLoading, setOrderLoading] = useState(false);
  const [orderPlacing, setOrderPlacing] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [highValueAcknowledged, setHighValueAcknowledged] = useState(false);
  const [placedOrder, setPlacedOrder] = useState(null);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [orderHistory, setOrderHistory] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState("");
  const [trackedOrder, setTrackedOrder] = useState(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [cancellingOrderId, setCancellingOrderId] = useState("");
  const [favorites, setFavorites] = useState([]);

  const [restaurants, setRestaurants] = useState([]);
  const [dishes, setDishes] = useState([]);
  const [selectedRestaurant, setSelectedRestaurant] = useState(null);
  const [showRestaurantMenu, setShowRestaurantMenu] = useState(false);
  const [token, setToken] = useState("");
  const [authUser, setAuthUser] = useState(null);
  const [loadingRestaurants, setLoadingRestaurants] = useState(true);
  const [loadingMenu, setLoadingMenu] = useState(false);
  const [apiError, setApiError] = useState("");

  const cartItems = cart.items || [];
  const cartCount = cart.item_count ?? cartItems.reduce(
    (sum, item) => sum + item.quantity, 0
  );
  const total = cart.total ?? cartItems.reduce(
    (sum, item) => sum + item.price * item.quantity, 0
  );

  const filteredDishes = useMemo(() => {
    return dishes.filter((dish) =>
      dish.name.toLowerCase().includes(search.toLowerCase())
    );
  }, [search, dishes]);

  const filteredRestaurants = useMemo(() => {
    return restaurants.filter((restaurant) =>
      `${restaurant.name} ${restaurant.cuisine}`
        .toLowerCase()
        .includes(search.toLowerCase())
    );
  }, [restaurants, search]);

  async function refreshCart(jwt = token) {
    if (!jwt) return;
    setCartLoading(true);
    try {
      const data = await apiRequest("/api/cart", jwt);
      setCart({
        ...data,
        items: data.items || [],
        item_count: data.item_count ?? 0,
        total: data.total ?? 0,
      });
      setCartError("");
    } catch (error) {
      console.error("Cart loading error:", error);
      setCartError(error.message);
    } finally {
      setCartLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function loadInitialData() {
      try {
        setLoadingRestaurants(true);
        setApiError("");

        const jwt = localStorage.getItem("twiggy_genie_token");
        if (!jwt) return;

        const profile = await apiRequest("/api/users/me", jwt);
        if (cancelled) return;
        // Evaluation-only identities should use the normal login/signup screen.
        if (!profile || profile.name === "Evaluation User" || profile.email?.endsWith("@twiggy.local")) {
          localStorage.removeItem("twiggy_genie_token");
          return;
        }
        setToken(jwt);
        setAuthUser(profile);

        const [restaurantData, cartData] = await Promise.all([
          apiRequest("/api/restaurants/search?city=Bengaluru&limit=20", jwt),
          apiRequest("/api/cart", jwt),
        ]);
        if (cancelled) return;
        setRestaurants(restaurantData.restaurants || []);
        setCart({
          ...cartData,
          items: cartData.items || [],
          item_count: cartData.item_count ?? 0,
          total: cartData.total ?? 0,
        });
      } catch (error) {
        if (cancelled) return;
        console.error("Initial loading error:", error);
        setApiError(error.message);
      } finally {
        if (!cancelled) setLoadingRestaurants(false);
      }
    }

    loadInitialData();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedRestaurant || !token || !showRestaurantMenu) return;

    let cancelled = false;

    async function loadMenu() {
      try {
        setLoadingMenu(true);
        setApiError("");
        setDishes([]);

        const data = await apiRequest(
          `/api/restaurants/${selectedRestaurant.id}/menu?limit=50&skip=0`,
          token
        );

        if (cancelled) return;

        const formattedDishes = (data.dishes || []).map((dish) => ({
          ...dish,
          restaurant: selectedRestaurant.name,
          description: `${dish.veg_type === "veg" ? "Vegetarian" : "Non-vegetarian"} · ${dish.prep_minutes} min preparation`,
          image: foodImageUrl(
            `${dish.name} ${dish.veg_type === "veg" ? "vegetarian food" : "food"}`,
            dish.id,
            700,
            520
          ),
          veg: dish.veg_type === "veg",
        }));

        setDishes(formattedDishes);
      } catch (error) {
        if (cancelled) return;
        console.error("Menu loading error:", error);
        setApiError(error.message);
        setDishes([]);
      } finally {
        if (!cancelled) setLoadingMenu(false);
      }
    }

    loadMenu();

    return () => {
      cancelled = true;
    };
  }, [selectedRestaurant, token, showRestaurantMenu]);

  function openRestaurantMenu(restaurant) {
    setSelectedRestaurant(restaurant);
    setShowRestaurantMenu(true);
    setSearch("");
    setDishes([]);
    setApiError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function backToRestaurants() {
    setShowRestaurantMenu(false);
    setSearch("");
    setApiError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function addToCart(dish) {
    if (!token || cartBusyDish) return;

    setCartBusyDish(dish.id);
    setCartError("");
    setCartNotice("");

    try {
      const updatedCart = await apiRequest("/api/cart/items", token, {
        method: "POST",
        body: JSON.stringify({
          dish_id: dish.id,
          quantity: 1,
        }),
      });

      setCart({
        ...updatedCart,
        items: updatedCart.items || [],
        item_count: updatedCart.item_count ?? 0,
        total: updatedCart.total ?? 0,
      });
      setCartNotice(`${dish.name} added to your cart.`);
    } catch (error) {
      console.error("Add to cart error:", error);
      setCartError(error.message);
      setCartNotice("");
    } finally {
      setCartBusyDish("");
    }
  }

  async function updateQuantity(dishId, quantity) {
    if (!token || cartBusyDish) return;

    setCartBusyDish(dishId);
    setCartError("");
    setCartNotice("");

    try {
      let updatedCart;

      if (quantity <= 0) {
        updatedCart = await apiRequest(
          `/api/cart/items/${encodeURIComponent(dishId)}`,
          token,
          { method: "DELETE" }
        );
      } else {
        updatedCart = await apiRequest(
          `/api/cart/items/${encodeURIComponent(dishId)}`,
          token,
          {
            method: "PATCH",
            body: JSON.stringify({ quantity }),
          }
        );
      }

      setCart({
        ...updatedCart,
        items: updatedCart.items || [],
        item_count: updatedCart.item_count ?? 0,
        total: updatedCart.total ?? 0,
      });
    } catch (error) {
      console.error("Cart update error:", error);
      setCartError(error.message);
      // Re-fetch the server version so the UI stays in sync after a failed update.
      await refreshCart(token);
    } finally {
      setCartBusyDish("");
    }
  }

  async function startCheckout() {
    if (!token || cartItems.length === 0 || orderLoading) return;
    setOrderLoading(true);
    setOrderError("");
    setOrderPreview(null);
    setPlacedOrder(null);
    setHighValueAcknowledged(false);

    try {
      const preview = await apiRequest("/api/orders/preview", token, {
        method: "POST",
      });
      setOrderPreview(preview);
    } catch (error) {
      setOrderError(error.message);
    } finally {
      setOrderLoading(false);
    }
  }

  async function confirmAndPlaceOrder() {
    if (!token || !orderPreview?.confirmation_id || orderPlacing) return;
    const requiresHighValueAck = Number(orderPreview.total) > 2000;
    if (requiresHighValueAck && !highValueAcknowledged) {
      setOrderError("Please acknowledge the high-value order before placing it.");
      return;
    }

    setOrderPlacing(true);
    setOrderError("");
    try {
      const result = await apiRequest("/api/orders/place", token, {
        method: "POST",
        body: JSON.stringify({
          confirmation_id: orderPreview.confirmation_id,
          high_value_acknowledged: requiresHighValueAck ? highValueAcknowledged : false,
        }),
      });
      setPlacedOrder(result);
      setOrderPreview(null);
      setHighValueAcknowledged(false);
      await refreshCart(token);
    } catch (error) {
      setOrderError(error.message);
      // The preview may be expired or invalid; user can request a fresh preview.
    } finally {
      setOrderPlacing(false);
    }
  }

  function returnToCart() {
    setOrderPreview(null);
    setPlacedOrder(null);
    setOrderError("");
    setHighValueAcknowledged(false);
  }

  async function loadOrderHistory() {
    if (!token) return;
    setOrdersLoading(true);
    setOrdersError("");
    setTrackedOrder(null);
    try {
      const data = await apiRequest("/api/orders", token);
      setOrderHistory(data.orders || []);
    } catch (error) {
      setOrdersError(error.message);
    } finally {
      setOrdersLoading(false);
    }
  }

  async function openOrderHistory() {
    setOrdersOpen(true);
    await loadOrderHistory();
  }

  async function trackOrder(orderId) {
    if (!token) return;
    setTrackingLoading(true);
    setOrdersError("");
    try {
      const data = await apiRequest(`/api/orders/${encodeURIComponent(orderId)}`, token);
      setTrackedOrder(data);
    } catch (error) {
      setOrdersError(error.message);
    } finally {
      setTrackingLoading(false);
    }
  }

  async function cancelOrder(orderId) {
    if (!token || !orderId || cancellingOrderId) return;
    const confirmed = window.confirm(`Cancel order ${orderId}?`);
    if (!confirmed) return;

    setCancellingOrderId(orderId);
    setOrdersError("");
    try {
      await apiRequest(`/api/orders/${encodeURIComponent(orderId)}/cancel`, token, {
        method: "POST",
      });
      await loadOrderHistory();
      if (trackedOrder?.order_id === orderId) {
        await trackOrder(orderId);
      }
    } catch (error) {
      setOrdersError(error.message);
    } finally {
      setCancellingOrderId("");
    }
  }

  function formatOrderDate(value) {
    if (!value) return "Date unavailable";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
  }

  function toggleFavorite(id) {
    setFavorites((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
    );
  }

  async function sendMessage(text = message, options = {}) {
    const clean = text.trim();
    if (!clean || !token || genieLoading) return;

    setMessages((current) => [...current, { role: "user", text: clean }]);
    setMessage("");
    setGenieLoading(true);
    setGenieError("");

    try {
      const payload = {
        message: clean,
        history: genieHistory,
      };
      const activeConfirmationId = options.confirmationId ?? pendingConfirmationId;
      if (activeConfirmationId) {
        payload.pending_confirmation_id = activeConfirmationId;
      }

      const result = await apiRequest("/api/agent/chat", token, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (Array.isArray(result.history)) setGenieHistory(result.history);
      if (result.confirmation_id) {
        setPendingConfirmationId(result.confirmation_id);
      }

      const assistantMessage = {
        role: "assistant",
        text: result.reply || "I'm here to help. What would you like to eat?",
        orderPreview: result.order_preview || null,
        order: result.order_placed ? result.order : null,
      };
      setMessages((current) => [...current, assistantMessage]);

      if (result.order_placed && result.order) {
        setPendingConfirmationId(null);
        setOrderPreview(null);
        setPlacedOrder(result.order);
        await refreshCart(token);
      }
    } catch (error) {
      console.error("Genie chat error:", error);
      setGenieError(error.message || "Genie could not respond. Please try again.");
      setMessages((current) => [
        ...current,
        { role: "assistant", text: `Sorry, I couldn't complete that request: ${error.message}` },
      ]);
    } finally {
      setGenieLoading(false);
    }
  }

  function confirmGenieOrder(confirmationId) {
    if (!confirmationId || genieLoading) return;
    sendMessage("yes, confirm", { confirmationId });
  }

  async function openCart() {
    setShowCart(true);
    setCartError("");
    await refreshCart(token);
  }

  async function handleAuthenticated(jwt, user) {
    setToken(jwt);
    setAuthUser(user || null);
    setLoadingRestaurants(true);
    try {
      const [restaurantData, cartData, profile] = await Promise.all([
        apiRequest("/api/restaurants/search?city=Bengaluru&limit=20", jwt),
        apiRequest("/api/cart", jwt),
        user ? Promise.resolve(user) : apiRequest("/api/users/me", jwt),
      ]);
      setAuthUser(profile);
      setRestaurants(restaurantData.restaurants || []);
      setCart({ ...cartData, items: cartData.items || [], item_count: cartData.item_count ?? 0, total: cartData.total ?? 0 });
    } catch (err) {
      localStorage.removeItem("twiggy_genie_token");
      setToken("");
      setAuthUser(null);
      setApiError(err.message);
    } finally {
      setLoadingRestaurants(false);
    }
  }

  function logout() {
    localStorage.removeItem("twiggy_genie_token");
    setToken("");
    setAuthUser(null);
    setRestaurants([]);
    setDishes([]);
    setCart({ items: [], item_count: 0, total: 0 });
    setMessages([{ role: "assistant", text: "Hey there! 👋 I'm Genie, your personal food assistant. Tell me what you're craving!" }]);
    setGenieHistory([]);
  }

  if (!token || !authUser) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a
          className="brand"
          href="#"
          onClick={(event) => {
            event.preventDefault();
            backToRestaurants();
          }}
        >
          <div className="brand-mark"><Leaf size={23} /></div>
          <span>twiggy<span className="brand-light">genie</span></span>
        </a>

        <div className="location">
          <MapPin size={17} />
          <div>
            <small>Delivering to</small>
            <strong>Bengaluru, India</strong>
          </div>
          <ChevronRight size={15} />
        </div>

        <div className="header-search">
          <Search size={18} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={showRestaurantMenu ? "Search this menu..." : "Search restaurants..."}
          />
          <kbd>⌘ K</kbd>
        </div>

        <div className="header-actions">
          <button className="icon-button favorite-header" aria-label="Favorites">
            <Heart size={20} />
          </button>
          <button className="icon-button" onClick={openOrderHistory} title="Order history" aria-label="Order history" style={{ width: "auto", padding: "0 12px", gap: 7 }}>
            <Clock size={18} /> <span style={{ fontSize: 13, fontWeight: 600 }}>Orders</span>
          </button>
          <button className="cart-button" onClick={openCart}>
            <ShoppingBag size={19} />
            <span>My cart</span>
            {cartCount > 0 && <b>{cartCount}</b>}
          </button>
          <button className="icon-button" onClick={logout} title={`Log out ${authUser?.name || ""}`} aria-label="Log out" style={{ width: "auto", padding: "0 10px", fontSize: 13 }}>Log out</button>
          <div className="avatar" title={authUser?.email || ""}>{(authUser?.name || "U").charAt(0).toUpperCase()}</div>
        </div>
      </header>

      <main className="main-content">
        {apiError && <p className="error-message">{apiError}</p>}

        {!showRestaurantMenu ? (
          <>
            <section className="hero">
              <div className="hero-copy">
                <div className="eyebrow"><Sparkles size={15} /> YOUR PERSONAL FOOD COMPANION</div>
                <h1>Good food.<br /><span>Good mood.</span></h1>
                <p>Tell us what you're craving. Let Genie find your next favourite meal.</p>
                <button className="hero-cta" onClick={() => setChatOpen(true)}>
                  <Sparkles size={17} /> Ask Genie
                  <ArrowRight size={17} />
                </button>
                <div className="hero-trust">
                  <span><Leaf size={14} /> Dietary-aware</span>
                  <span><Clock size={14} /> Smart delivery</span>
                  <span><Heart size={14} /> Made for you</span>
                </div>
              </div>
              <div className="hero-image">
                <img
                  src="https://images.unsplash.com/photo-1547592180-85f173990554?w=1200"
                  alt="Fresh healthy food bowl"
                  loading="lazy"
                  onError={(event) => {
                    event.currentTarget.onerror = null;
                    event.currentTarget.src =
                      "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1200&q=80";
                  }}
                />
                <div className="hero-image-label">
                  <span className="label-icon"><ChefHat size={19} /></span>
                  <div><strong>Freshly picked</strong><small>Something delicious awaits</small></div>
                </div>
                <div className="floating-rating"><Star size={15} fill="currentColor" /> 4.9 <span>Food lovers' choice</span></div>
              </div>
            </section>

            <section className="section">
              <div className="section-heading">
                <div>
                  <span className="section-kicker">RESTAURANTS NEAR YOU</span>
                  <h2>Choose a restaurant</h2>
                </div>
                <span className="muted-text">{restaurants.length} restaurants</span>
              </div>

              {loadingRestaurants ? (
                <p className="status-message">Loading restaurants...</p>
              ) : (
                <div className="restaurant-grid">
                  {filteredRestaurants.map((restaurant) => (
                    <article
                      className="restaurant-card"
                      key={restaurant.id}
                      onClick={() => openRestaurantMenu(restaurant)}
                      style={{ cursor: "pointer" }}
                    >
                      <div className="restaurant-image">
                        <img
                          src={foodImageUrl(
                            `${restaurant.cuisine} restaurant ${restaurant.name}`,
                            restaurant.id,
                            900,
                            650
                          )}
                          alt={restaurant.name}
                        />
                        <span className="restaurant-tag">
                          {restaurant.is_open ? "Open now" : "Closed"}
                        </span>
                        <button
                          className="heart-button"
                          aria-label="Add restaurant to favorites"
                          onClick={(event) => {
                            event.stopPropagation();
                            toggleFavorite(restaurant.id);
                          }}
                        >
                          <Heart
                            size={17}
                            fill={favorites.includes(restaurant.id) ? "currentColor" : "none"}
                          />
                        </button>
                      </div>
                      <div className="restaurant-info">
                        <div className="restaurant-title">
                          <h3>{restaurant.name}</h3>
                          <span><Star size={14} fill="currentColor" /> {restaurant.rating}</span>
                        </div>
                        <p>{restaurant.cuisine} · {restaurant.city}</p>
                        <div className="restaurant-meta">
                          <span><Clock size={14} /> {restaurant.open_hours}</span>
                          <span>{restaurant.is_open ? "Open" : "Closed"}</span>
                        </div>
                      </div>
                    </article>
                  ))}

                  {filteredRestaurants.length === 0 && (
                    <p className="empty-state">No restaurants found. Try another search.</p>
                  )}
                </div>
              )}
            </section>

            <section className="genie-banner">
              <div className="genie-orb"><Sparkles size={30} /></div>
              <div>
                <span className="section-kicker">NOT SURE WHAT TO EAT?</span>
                <h2>Let Genie decide.</h2>
                <p>Tell Genie your mood, budget, and preferences. Get a meal made for you.</p>
              </div>
              <button onClick={() => setChatOpen(true)}>Chat with Genie <ArrowRight size={17} /></button>
            </section>
          </>
        ) : (
          <section className="section restaurant-menu-page">
            <button className="text-link back-to-restaurants" onClick={backToRestaurants}>
              <ArrowRight size={16} style={{ transform: "rotate(180deg)" }} />
              Back to restaurants
            </button>

            <div className="section-heading">
              <div>
                <span className="section-kicker">YOU ARE VIEWING</span>
                <h2>{selectedRestaurant?.name}</h2>
                <p>{selectedRestaurant?.cuisine} · {selectedRestaurant?.city}</p>
              </div>
              <span className="muted-text">
                {loadingMenu ? "Loading menu..." : `${filteredDishes.length} dishes`}
              </span>
            </div>

            <div className="dish-grid">
              {loadingMenu ? (
                <p className="status-message">Loading this restaurant's menu...</p>
              ) : filteredDishes.length > 0 ? (
                filteredDishes.map((dish) => {
                  const existingCartItem = cartItems.find(
                    (item) => item.dish_id === dish.id
                  );

                  return (
                    <article className="dish-card" key={dish.id}>
                      <div className="dish-image">
                        <img src={dish.image} alt={dish.name} />
                        <span className="veg-mark"><span /></span>
                        <button
                          className="heart-button"
                          aria-label="Add dish to favorites"
                          onClick={() => toggleFavorite(dish.id)}
                        >
                          <Heart
                            size={17}
                            fill={favorites.includes(dish.id) ? "currentColor" : "none"}
                          />
                        </button>
                      </div>
                      <div className="dish-info">
                        <div className="dish-title-row">
                          <h3>{dish.name}</h3>
                          <span className="dish-rating">
                            <Star size={13} fill="currentColor" /> {dish.rating}
                          </span>
                        </div>
                        <p>{dish.description}</p>
                        <small>{dish.restaurant}</small>
                        <div className="dish-bottom">
                          <strong>₹{dish.price}</strong>
                          <button
                            className="add-button"
                            onClick={() => addToCart(dish)}
                            disabled={cartBusyDish === dish.id || Boolean(cartBusyDish)}
                          >
                            {cartBusyDish === dish.id ? (
                              "Adding..."
                            ) : existingCartItem ? (
                              `In cart (${existingCartItem.quantity}) · Add`
                            ) : (
                              <><Plus size={16} /> Add</>
                            )}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })
              ) : (
                <p className="empty-state">
                  No dishes found for this restaurant. Try changing your search.
                </p>
              )}
            </div>
          </section>
        )}

        {!showRestaurantMenu && (
          <footer className="footer">
            <a
              className="brand"
              href="#"
              onClick={(event) => {
                event.preventDefault();
                backToRestaurants();
              }}
            >
              <div className="brand-mark"><Leaf size={20} /></div>
              <span>twiggy<span className="brand-light">genie</span></span>
            </a>
            <span>Good food, thoughtfully found. © 2026 Twiggy Genie.</span>
            <span className="footer-note"><Leaf size={14} /> Eat well. Feel well.</span>
          </footer>
        )}
      </main>

      <button className="floating-genie" onClick={() => setChatOpen(true)}>
        <Sparkles size={21} /><span>Ask Genie</span>
      </button>

      {chatOpen && (
        <div className="chat-panel">
          <div className="chat-header">
            <div className="chat-avatar"><Sparkles size={20} /></div>
            <div><strong>Genie Assistant</strong><small><span className="online-dot" /> Here to help you eat well</small></div>
            <button onClick={() => setChatOpen(false)}><X size={19} /></button>
          </div>
          <div className="chat-messages">
            {messages.map((item, index) => (
              <div className={`chat-message ${item.role}`} key={index}>
                {item.role === "assistant" && <div className="mini-genie"><Sparkles size={14} /></div>}
                {renderChatText(item.text, item.role)}
                {item.orderPreview && (
                  <div style={{ margin: "10px 0 4px", padding: 13, border: "1px solid #dce9df", borderRadius: 12, background: "#f7fbf7", color: "#244b34", width: "100%", boxSizing: "border-box" }}>
                    <strong>Order preview</strong>
                    <div style={{ fontSize: 13, marginTop: 8 }}>{item.orderPreview.restaurant}</div>
                    {(item.orderPreview.items || []).map((dish) => (
                      <div key={dish.dish_id} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, marginTop: 6 }}>
                        <span>{dish.name} × {dish.quantity}</span>
                        <strong>₹{dish.subtotal ?? dish.price * dish.quantity}</strong>
                      </div>
                    ))}
                    <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid #dce9df", marginTop: 9, paddingTop: 9 }}>
                      <strong>Total</strong><strong>₹{item.orderPreview.total}</strong>
                    </div>
                    {item.orderPreview.eta?.total_eta_minutes != null && (
                      <div style={{ fontSize: 12, marginTop: 5 }}>Estimated time: {item.orderPreview.eta.total_eta_minutes} minutes</div>
                    )}
                    <button
                      type="button"
                      className="checkout-button"
                      style={{ marginTop: 11, padding: "10px 12px" }}
                      onClick={() => confirmGenieOrder(item.orderPreview.confirmation_id)}
                      disabled={genieLoading || !item.orderPreview.confirmation_id}
                    >
                      {genieLoading ? "Please wait..." : "Confirm and place order"}
                    </button>
                    <small style={{ display: "block", marginTop: 7, color: "#718076" }}>This preview expires at {formatOrderDate(item.orderPreview.expires_at)}. Your order is not placed until you confirm.</small>
                  </div>
                )}
                {item.order && (
                  <div style={{ marginTop: 8, padding: 11, borderRadius: 10, background: "#eaf5ec", color: "#205c37", fontSize: 13 }}>
                    <strong>Order placed: {item.order.order_id}</strong><br />Total: ₹{item.order.total}
                  </div>
                )}
              </div>
            ))}
            {genieLoading && <div className="chat-message assistant"><div className="mini-genie"><Sparkles size={14} /></div><p>Genie is thinking...</p></div>}
          </div>
          {genieError && <p className="error-message" style={{ margin: "0 16px 8px" }}>{genieError}</p>}
          <div className="chat-suggestions">
            {["Suggest something healthy", "Under ₹200", "I'm craving biryani"].map((suggestion) => (
              <button key={suggestion} onClick={() => sendMessage(suggestion)} disabled={genieLoading}>{suggestion}</button>
            ))}
          </div>
          <form className="chat-input" onSubmit={(e) => { e.preventDefault(); sendMessage(); }}>
            <input
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tell Genie what you're craving..."
              disabled={genieLoading || !token}
            />
            <button type="submit" disabled={!message.trim() || genieLoading || !token}><Send size={18} /></button>
          </form>
        </div>
      )}

      {showCart && (
        <div className="drawer-backdrop" onClick={() => setShowCart(false)}>
          <aside className="cart-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-heading">
              <div>
                <span className="section-kicker">YOUR SELECTION</span>
                <h2>Your cart ({cartCount})</h2>
                {cart.restaurant_name && <small>{cart.restaurant_name}</small>}
              </div>
              <button onClick={() => setShowCart(false)}><X /></button>
            </div>

            {cartError && <p className="error-message cart-error">{cartError}</p>}
            {cartNotice && <p className="success-message">{cartNotice}</p>}
            {orderError && <p className="error-message cart-error">{orderError}</p>}

            {placedOrder ? (
              <div className="cart-empty" style={{ textAlign: "left", alignItems: "stretch" }}>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: 42, marginBottom: 8 }}>🎉</div>
                  <h3>Order placed successfully!</h3>
                  <p>{placedOrder.message || "Your order has been confirmed."}</p>
                </div>
                <div className="cart-summary" style={{ marginTop: 18 }}>
                  <div><span>Order ID</span><strong>{placedOrder.order_id}</strong></div>
                  <div><span>Restaurant</span><strong>{placedOrder.restaurant}</strong></div>
                  <div><span>Status</span><strong>{placedOrder.status}</strong></div>
                  <div className="cart-total"><span>Total paid</span><strong>₹{placedOrder.total}</strong></div>
                </div>
                <button className="checkout-button" onClick={() => { setShowCart(false); returnToCart(); }}>
                  Continue exploring <ArrowRight size={17} />
                </button>
              </div>
            ) : orderPreview ? (
              <div className="cart-checkout-review">
                <button className="text-link" onClick={returnToCart} style={{ marginBottom: 14 }}>
                  <ArrowRight size={15} style={{ transform: "rotate(180deg)" }} /> Back to cart
                </button>
                <span className="section-kicker">REVIEW BEFORE CONFIRMING</span>
                <h3 style={{ margin: "6px 0 4px" }}>Order summary</h3>
                <p style={{ marginTop: 0 }}>{orderPreview.restaurant}</p>
                <div className="cart-items">
                  {(orderPreview.items || []).map((item) => (
                    <div className="cart-item" key={item.dish_id}>
                      <div className="cart-item-details">
                        <strong>{item.name}</strong>
                        <small>₹{item.price} × {item.quantity}</small>
                        <b>₹{item.subtotal ?? item.price * item.quantity}</b>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="cart-summary">
                  <div><span>Subtotal</span><strong>₹{orderPreview.total}</strong></div>
                  <div><span>Estimated delivery</span><strong>{orderPreview.eta?.total_eta_minutes ?? "—"} min</strong></div>
                  {orderPreview.eta?.travel_minutes != null && (
                    <div><span>Travel time</span><strong>{orderPreview.eta.travel_minutes} min</strong></div>
                  )}
                  <div className="cart-total"><span>Order total</span><strong>₹{orderPreview.total}</strong></div>
                </div>
                {Number(orderPreview.total) > 2000 && (
                  <label style={{ display: "flex", gap: 9, alignItems: "flex-start", margin: "16px 0", fontSize: 13 }}>
                    <input
                      type="checkbox"
                      checked={highValueAcknowledged}
                      onChange={(event) => setHighValueAcknowledged(event.target.checked)}
                      style={{ marginTop: 3 }}
                    />
                    I acknowledge that this order exceeds ₹2,000.
                  </label>
                )}
                <button
                  className="checkout-button"
                  onClick={confirmAndPlaceOrder}
                  disabled={orderPlacing || (Number(orderPreview.total) > 2000 && !highValueAcknowledged)}
                >
                  {orderPlacing ? "Placing order..." : "Confirm and place order"} <ArrowRight size={17} />
                </button>
                <p style={{ fontSize: 12, opacity: 0.75, marginTop: 10 }}>
                  Your order is placed only after you press the confirmation button. This preview expires at {orderPreview.expires_at ? new Date(orderPreview.expires_at).toLocaleTimeString() : "the stated expiry"}.
                </p>
              </div>
            ) : cartLoading ? (
              <p className="status-message">Loading your cart...</p>
            ) : cartItems.length === 0 ? (
              <div className="cart-empty">
                <ShoppingBag size={42} />
                <h3>Your cart is waiting</h3>
                <p>Add something delicious to get started.</p>
                <button onClick={() => setShowCart(false)}>Explore menu</button>
              </div>
            ) : (
              <>
                <div className="cart-items">
                  {cartItems.map((item) => (
                    <div className="cart-item" key={item.dish_id}>
                      <div className="cart-item-details">
                        <strong>{item.name}</strong>
                        <small>₹{item.price} each</small>
                        <b>₹{item.price * item.quantity}</b>
                      </div>
                      <div className="quantity-control">
                        <button
                          onClick={() => updateQuantity(item.dish_id, item.quantity - 1)}
                          disabled={Boolean(cartBusyDish)}
                          aria-label={`Decrease ${item.name} quantity`}
                        >
                          {item.quantity === 1 ? <X size={13} /> : <Minus size={13} />}
                        </button>
                        <span>{item.quantity}</span>
                        <button
                          onClick={() => updateQuantity(item.dish_id, item.quantity + 1)}
                          disabled={Boolean(cartBusyDish) || item.quantity >= 20}
                          aria-label={`Increase ${item.name} quantity`}
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="cart-summary">
                  <div><span>Items</span><strong>{cartCount}</strong></div>
                  <div><span>Subtotal</span><strong>₹{total}</strong></div>
                  <div><span>Delivery fee</span><strong>Calculated at checkout</strong></div>
                  <div className="cart-total"><span>Total</span><strong>₹{total}</strong></div>
                  <button
                    className="checkout-button"
                    onClick={startCheckout}
                    disabled={orderLoading || cartLoading || cartItems.length === 0}
                  >
                    {orderLoading ? "Preparing order..." : "Proceed to checkout"} <ArrowRight size={17} />
                  </button>
                  <p>You'll review your order before confirming.</p>
                </div>
              </>
            )}
          </aside>
        </div>
      )}

      {ordersOpen && (
        <div
          onClick={() => setOrdersOpen(false)}
          style={{ position: "fixed", inset: 0, zIndex: 1200, background: "rgba(20, 35, 27, 0.48)", display: "flex", justifyContent: "center", alignItems: "center", padding: 20 }}
        >
          <section
            onClick={(event) => event.stopPropagation()}
            style={{ width: "min(760px, 100%)", maxHeight: "88vh", overflowY: "auto", background: "#fff", borderRadius: 22, padding: 26, boxShadow: "0 24px 80px rgba(0,0,0,.2)" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, borderBottom: "1px solid #e8eee8", paddingBottom: 18, marginBottom: 18 }}>
              <div>
                <span className="section-kicker">YOUR ACTIVITY</span>
                <h2 style={{ margin: "5px 0 0", color: "#173b29" }}>My orders</h2>
                <p style={{ margin: "6px 0 0", color: "#78847b", fontSize: 14 }}>View past orders, check their status or cancel eligible orders.</p>
              </div>
              <button className="icon-button" onClick={() => setOrdersOpen(false)} aria-label="Close order history"><X size={21} /></button>
            </div>

            {ordersError && <p className="error-message">{ordersError}</p>}

            {trackedOrder && (
              <div style={{ border: "1px solid #dce9df", background: "#f7fbf7", borderRadius: 15, padding: 17, marginBottom: 18 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                  <div>
                    <span className="section-kicker">ORDER TRACKING</span>
                    <h3 style={{ margin: "5px 0", color: "#173b29" }}>{trackedOrder.order_id}</h3>
                  </div>
                  <span style={{ background: "#e3f1e6", color: "#23633d", borderRadius: 20, padding: "7px 12px", fontSize: 12, fontWeight: 700 }}>{trackedOrder.status}</span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, marginTop: 12, fontSize: 13 }}>
                  <div><span style={{ color: "#7c887e" }}>Restaurant</span><strong style={{ display: "block", marginTop: 4 }}>{trackedOrder.restaurant_name || "—"}</strong></div>
                  <div><span style={{ color: "#7c887e" }}>Order total</span><strong style={{ display: "block", marginTop: 4 }}>₹{trackedOrder.total}</strong></div>
                  <div><span style={{ color: "#7c887e" }}>Placed</span><strong style={{ display: "block", marginTop: 4 }}>{formatOrderDate(trackedOrder.created_at)}</strong></div>
                  <div><span style={{ color: "#7c887e" }}>Last updated</span><strong style={{ display: "block", marginTop: 4 }}>{formatOrderDate(trackedOrder.updated_at)}</strong></div>
                </div>
                <div style={{ marginTop: 14, borderTop: "1px solid #e0eae2", paddingTop: 12 }}>
                  <strong style={{ fontSize: 13 }}>Items</strong>
                  {(trackedOrder.items || []).map((item) => (
                    <div key={item.dish_id} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13, marginTop: 8 }}>
                      <span>{item.name} × {item.quantity}</span><strong>₹{item.subtotal ?? item.price * item.quantity}</strong>
                    </div>
                  ))}
                </div>
                <button className="text-link" style={{ marginTop: 14 }} onClick={() => setTrackedOrder(null)}>Close tracking details</button>
              </div>
            )}

            {ordersLoading ? (
              <p className="status-message">Loading your orders...</p>
            ) : orderHistory.length === 0 ? (
              <div className="cart-empty" style={{ padding: "34px 12px" }}>
                <ShoppingBag size={38} />
                <h3>No orders yet</h3>
                <p>Your placed orders will appear here.</p>
              </div>
            ) : (
              <div style={{ display: "grid", gap: 12 }}>
                {orderHistory.map((order) => {
                  const canCancel = ["PLACED", "ACCEPTED"].includes(order.status);
                  return (
                    <article key={order.order_id} style={{ border: "1px solid #e7ece7", borderRadius: 15, padding: 16 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                        <div>
                          <strong style={{ color: "#173b29" }}>{order.restaurant_name || order.restaurant || "Restaurant"}</strong>
                          <p style={{ margin: "5px 0", color: "#7b877d", fontSize: 12 }}>{order.order_id} · {formatOrderDate(order.created_at)}</p>
                        </div>
                        <span style={{ background: order.status === "CANCELLED" ? "#fcebea" : "#e9f3eb", color: order.status === "CANCELLED" ? "#a43c35" : "#28633e", borderRadius: 20, padding: "6px 10px", fontSize: 11, fontWeight: 700 }}>{order.status}</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginTop: 10, flexWrap: "wrap" }}>
                        <div>
                          <strong>₹{order.total}</strong>
                          <p style={{ margin: "4px 0 0", color: "#7b877d", fontSize: 12 }}>{(order.items || []).reduce((sum, item) => sum + (item.quantity || 0), 0)} item(s)</p>
                        </div>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          <button className="add-button" onClick={() => trackOrder(order.order_id)} disabled={trackingLoading}>
                            {trackingLoading && trackedOrder?.order_id === order.order_id ? "Loading..." : "Track order"}
                          </button>
                          {canCancel && (
                            <button className="add-button" style={{ color: "#a43c35", borderColor: "#e7c7c4" }} onClick={() => cancelOrder(order.order_id)} disabled={cancellingOrderId === order.order_id}>
                              {cancellingOrderId === order.order_id ? "Cancelling..." : "Cancel"}
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginTop: 20, borderTop: "1px solid #e8eee8", paddingTop: 16 }}>
              <span style={{ color: "#7b877d", fontSize: 12 }}>{orderHistory.length} order(s)</span>
              <button className="checkout-button" style={{ width: "auto", padding: "12px 18px" }} onClick={loadOrderHistory} disabled={ordersLoading}>Refresh orders</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default App;
