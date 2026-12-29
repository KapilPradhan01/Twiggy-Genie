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


// Render Genie replies with lightweight Markdown formatting. This is deliberately
// limited to message content; chat actions, API calls, and the surrounding UI stay unchanged.
function formatGenieInline(text, keyPrefix) {
  const parts = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={`${keyPrefix}-${index}`}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={`${keyPrefix}-${index}`} className="genie-inline-code">{part.slice(1, -1)}</code>;
    }
    return part;
  });
}

function GenieMessageText({ text }) {
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let paragraph = [];
  let list = [];
  let listType = "ul";

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ type: "p", lines: paragraph });
      paragraph = [];
    }
  };
  const flushList = () => {
    if (list.length) {
      blocks.push({ type: listType, lines: list });
      list = [];
    }
  };

  lines.forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      return;
    }
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push({ type: `h${heading[1].length}`, lines: [heading[2]] });
      return;
    }
    const bullet = line.match(/^(?:[-*•])\s+(.+)$/);
    const numbered = line.match(/^\d+[.)]\s+(.+)$/);
    if (bullet || numbered) {
      flushParagraph();
      const nextType = numbered ? "ol" : "ul";
      if (list.length && listType !== nextType) flushList();
      listType = nextType;
      list.push((bullet || numbered)[1]);
      return;
    }
    flushList();
    paragraph.push(line);
  });
  flushParagraph();
  flushList();

  return (
    <div className="genie-formatted-text" style={{ fontSize: 13, lineHeight: 1.55, overflowWrap: "anywhere" }}>
      {blocks.map((block, index) => {
        if (block.type === "ul" || block.type === "ol") {
          const ListTag = block.type;
          return (
            <ListTag key={index} style={{ margin: "5px 0 9px", paddingLeft: 20 }}>
              {block.lines.map((line, lineIndex) => (
                <li key={lineIndex} style={{ margin: "3px 0", paddingLeft: 2 }}>{formatGenieInline(line, `${index}-${lineIndex}`)}</li>
              ))}
            </ListTag>
          );
        }
        const Tag = block.type;
        const blockStyle = block.type.startsWith("h")
          ? { margin: "10px 0 5px", fontSize: 14, lineHeight: 1.35, fontWeight: 700, color: "#244b34" }
          : { margin: "0 0 8px", fontSize: 13, lineHeight: 1.55 };
        return (
          <Tag key={index} style={blockStyle}>
            {block.lines.map((line, lineIndex) => (
              <span key={lineIndex}>
                {lineIndex > 0 && <br />}
                {formatGenieInline(line, `${index}-${lineIndex}`)}
              </span>
            ))}
          </Tag>
        );
      })}
    </div>
  );
}

function MainApp({ token, user, onLogout }) {
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState({ items: [], item_count: 0, total: 0 });
  const [cartLoading, setCartLoading] = useState(false);
  const [cartBusyDish, setCartBusyDish] = useState("");
  const [cartError, setCartError] = useState("");
  const [cartNotice, setCartNotice] = useState("");
  const [chatOpen, setChatOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [genieLoading, setGenieLoading] = useState(false);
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
      if (!token) {
        setLoadingRestaurants(false);
        return;
      }
      try {
        setLoadingRestaurants(true);
        setApiError("");

        if (!token) return;

        const [restaurantData, cartData] = await Promise.all([
          apiRequest(
            "/api/restaurants/search?city=Bengaluru&limit=20",
            token
          ),
          apiRequest("/api/cart", token),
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
  }, [token]);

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
      setCartNotice("");

      if (/restaurant is closed/i.test(error.message || "")) {
        setCartError("");
        window.alert(
          `Restaurant currently closed!\n\n${error.message}\n\nPlease try again during the restaurant's operating hours.`
        );
      } else {
        setCartError(error.message || "Could not add this dish. Please try again.");
      }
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
          <button
            type="button"
            className="icon-button"
            onClick={onLogout}
            title="Log out"
            aria-label="Log out"
            style={{ width: "auto", padding: "0 12px", fontSize: 13, fontWeight: 600 }}
          >
            Logout
          </button>
          <div className="avatar">{(user?.name || user?.email || "U").charAt(0).toUpperCase()}</div>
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
                        loading="lazy"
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
                <GenieMessageText text={item.text} />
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
    if (busy) return;
    setBusy(true);
    setError("");
    const isSignup = mode === "signup";
    const endpoint = isSignup ? "/api/auth/register" : "/api/auth/login";
    const body = isSignup
      ? { name: name.trim(), email: email.trim(), password, city, diet, allergens: [] }
      : { email: email.trim(), password };

    try {
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = typeof data.detail === "string"
          ? data.detail
          : Array.isArray(data.detail)
            ? data.detail.map((item) => item.msg).join(", ")
            : data.message;
        throw new Error(detail || `Authentication failed (${response.status})`);
      }
      if (!data.token) throw new Error("The server response did not include an authentication token.");

      localStorage.setItem("twiggy_genie_token", data.token);
      let profile = data.user || null;
      if (!profile) {
        try {
          profile = await apiRequest("/api/users/me", data.token);
        } catch {
          profile = { name: name.trim() || email.split("@")[0], email };
        }
      }
      onAuthenticated(data.token, profile);
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const fieldStyle = {
    width: "100%", boxSizing: "border-box", padding: "13px 14px",
    border: "1px solid #dce6dd", borderRadius: 11, fontSize: 14,
    outlineColor: "#43875a", background: "#fff",
  };
  const labelStyle = {
    display: "block", marginBottom: 7, color: "#425348",
    fontSize: 13, fontWeight: 600,
  };

  return (
    <main style={{
      minHeight: "100vh", display: "grid", placeItems: "center",
      padding: 24, boxSizing: "border-box",
      background: "linear-gradient(135deg, #f2f7f0 0%, #fbfaf5 55%, #edf5ed 100%)",
    }}>
      <section style={{
        width: "min(440px, 100%)", background: "#fff",
        border: "1px solid #e5ece5", borderRadius: 24,
        padding: "clamp(24px, 5vw, 38px)", boxSizing: "border-box",
        boxShadow: "0 22px 70px rgba(31, 65, 43, .10)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 28, color: "#173b29", fontSize: 23, fontWeight: 800 }}>
          <span style={{ display: "grid", placeItems: "center", width: 42, height: 42, borderRadius: 14, background: "#e8f3e9", color: "#34734a" }}>
            <Leaf size={23} />
          </span>
          <span>twiggy<span style={{ color: "#75a27e", fontWeight: 500 }}>genie</span></span>
        </div>
        <span className="section-kicker">{mode === "login" ? "WELCOME BACK" : "JOIN THE TABLE"}</span>
        <h1 style={{ margin: "7px 0 8px", color: "#173b29", fontSize: 30 }}>
          {mode === "login" ? "Good to see you." : "Create your account."}
        </h1>
        <p style={{ margin: "0 0 24px", color: "#718076", lineHeight: 1.6, fontSize: 14 }}>
          {mode === "login" ? "Log in to discover meals picked just for you." : "Sign up to save your preferences and start ordering."}
        </p>
        <form onSubmit={submit} style={{ display: "grid", gap: 15 }}>
          {mode === "signup" && <>
            <label><span style={labelStyle}>Full name</span>
              <input style={fieldStyle} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" required />
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <label><span style={labelStyle}>City</span>
                <input style={fieldStyle} value={city} onChange={(e) => setCity(e.target.value)} required />
              </label>
              <label><span style={labelStyle}>Diet</span>
                <select style={fieldStyle} value={diet} onChange={(e) => setDiet(e.target.value)}>
                  <option value="veg">Vegetarian</option>
                  <option value="non_veg">Non-vegetarian</option>
                  <option value="vegan">Vegan</option>
                </select>
              </label>
            </div>
          </>}
          <label><span style={labelStyle}>Email address</span>
            <input style={fieldStyle} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required />
          </label>
          <label><span style={labelStyle}>Password</span>
            <input style={fieldStyle} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={6} required />
          </label>
          {error && <p role="alert" className="error-message" style={{ margin: 0 }}>{error}</p>}
          <button type="submit" className="checkout-button" disabled={busy} style={{ marginTop: 4, minHeight: 48 }}>
            {busy ? "Please wait..." : mode === "login" ? "Log in" : "Create account"}
            <ArrowRight size={17} />
          </button>
        </form>
        <p style={{ textAlign: "center", margin: "22px 0 0", color: "#718076", fontSize: 14 }}>
          {mode === "login" ? "New to Twiggy Genie?" : "Already have an account?"}{" "}
          <button type="button"
            onClick={() => { setMode(mode === "login" ? "signup" : "login"); setError(""); }}
            style={{ border: 0, padding: 0, background: "none", color: "#34734a", fontWeight: 700, cursor: "pointer" }}>
            {mode === "login" ? "Create an account" : "Log in"}
          </button>
        </p>
      </section>
    </main>
  );
}

function App() {
  const [session, setSession] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function restoreSession() {
      const savedToken = localStorage.getItem("twiggy_genie_token");
      if (!savedToken) {
        if (!cancelled) setCheckingSession(false);
        return;
      }
      try {
        const profile = await apiRequest("/api/users/me", savedToken);
        if (!cancelled) setSession({ token: savedToken, user: profile });
      } catch {
        localStorage.removeItem("twiggy_genie_token");
      } finally {
        if (!cancelled) setCheckingSession(false);
      }
    }
    restoreSession();
    return () => { cancelled = true; };
  }, []);

  function handleAuthenticated(token, user) {
    setSession({ token, user });
  }

  function logout() {
    localStorage.removeItem("twiggy_genie_token");
    setSession(null);
  }

  if (checkingSession) {
    return <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", color: "#55705d" }}>Loading Twiggy Genie...</div>;
  }
  if (!session) return <AuthScreen onAuthenticated={handleAuthenticated} />;

  return <MainApp key={session.token} token={session.token} user={session.user} onLogout={logout} />;
}

export default App;
