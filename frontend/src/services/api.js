
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

async function apiRequest(endpoint, options = {}) {
  const token = localStorage.getItem("access_token");

  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.detail || `API Error: ${response.status}`
    );
  }

  return data;
}

export const api = {
  // Authentication
  register: (payload) =>
    apiRequest("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  login: (payload) =>
    apiRequest("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Restaurants
  searchRestaurants: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/restaurants/search?${query}`);
  },

  // Restaurant menu
  getMenu: (restaurantId, params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiRequest(
      `/api/restaurants/${restaurantId}/menu?${query}`
    );
  },

  // Cart
  getCart: () => apiRequest("/api/cart"),

  addToCart: (payload) =>
    apiRequest("/api/cart/items", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Orders
  previewOrder: (payload) =>
    apiRequest("/api/orders/preview", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  placeOrder: (payload) =>
    apiRequest("/api/orders/place", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

export default api;
