import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Route, Routes, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { io as connectSocket } from "socket.io-client";
import { dishImage, restaurantImage } from "./images";
import {
  ArrowLeft, ArrowRight, Bot, Check, ChevronRight, Clock3, Heart, LocateFixed, LogOut,
  MessageCircle, Minus, Plus, Search, ShoppingBag, Sparkles, Star, Utensils, X
} from "lucide-react";

const API = (import.meta.env.VITE_API_URL?.trim() || (import.meta.env.DEV ? "http://localhost:5000" : "")).replace(/\/+$/, "");
type User = { id: string; name?: string; email?: string; phone?: string; role: string };
type Restaurant = { id: string; name: string; cuisine: string; city: string; rating: number; isOpen: boolean; priceBand: number; description: string };
type Dish = { id: string; restaurantId: string; name: string; vegType: string; jainFriendly: boolean; spiceLevel: number; allergens: string[]; price: number; prepMinutes: number; rating: number; restaurant?: Restaurant };
type Cart = { id: string; items: { id: string; dishId: string; quantity: number; dish: Dish & { restaurant: Restaurant } }[] };
type Address = { id: string; label: string; line1: string; city: string; latitude: number | null; longitude: number | null; isDefault: boolean };
type AddressDraft = { label: string; line1: string; city: string; latitude?: number; longitude?: number };
type ChatMessage = { id?: string; role: string; content: string; toolTrace?: { tool: string; status: string; count?: number }[] };
type Conversation = { id: string; title: string; messages: { content: string }[] };

async function api<T>(path: string, token?: string | null, init: RequestInit = {}): Promise<T> {
  if (!API) throw new Error("The API URL is not configured. Set VITE_API_URL and rebuild the frontend.");
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...init.headers
    }
  });
  if (response.status === 204) return undefined as T;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status})`);
  return data as T;
}

function Logo() {
  return <Link className="logo" to="/" aria-label="Twiggy Genie home">
    <span className="logo-mark"><Sparkles size={18} /></span><span>Twiggy <b>Genie</b></span>
  </Link>;
}

function Layout({ children, token, user, onSignOut }: { children: ReactNode; token: string | null; user: User | null; onSignOut: () => void }) {
  return <div className="app-shell">
    <header className="nav">
      <Logo />
      <nav><Link to="/restaurants">Restaurants</Link><Link to="/genie">Genie AI</Link><Link to="/orders">My orders</Link></nav>
      <div className="nav-actions">
        <Link className="icon-button" to="/cart" aria-label="Cart"><ShoppingBag size={20} /></Link>
        {token && user
          ? <button className="button small signout" onClick={onSignOut}><LogOut size={15} /> {user.name?.split(" ")[0] ?? "Sign out"}</button>
          : <><Link className="button small outline-button" to="/signup">Sign up</Link><Link className="button small" to="/login">Sign in</Link></>}
      </div>
    </header>
    {children}
  </div>;
}

function RestaurantCard({ item, index, favourite, onToggleFavourite }: { item: Restaurant; index: number; favourite: boolean; onToggleFavourite: (restaurantId: string) => void }) {
  return <motion.div className="restaurant-card" initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} transition={{ delay: index % 8 * .035 }} viewport={{ once: true }}>
    <div className="restaurant-image-wrap"><Link to={`/restaurants/${item.id}`} className="restaurant-image-link">
      <img className="restaurant-image" src={restaurantImage(item.cuisine, item.id)} alt={`${item.cuisine} from ${item.name}`} loading="lazy" />
      <span className={item.isOpen ? "open-badge" : "closed-badge"}>{item.isOpen ? "Open now" : "Closed"}</span>
    </Link><button className={`favourite-button ${favourite ? "is-favourite" : ""}`} aria-label={favourite ? "Remove favourite" : "Add favourite"} aria-pressed={favourite} onClick={() => onToggleFavourite(item.id)}><Heart size={17} fill={favourite ? "currentColor" : "none"} /></button></div>
    <Link to={`/restaurants/${item.id}`} className="restaurant-info"><div><h3>{item.name}</h3><span className="rating"><Star size={13} fill="currentColor" /> {item.rating.toFixed(1)}</span></div>
      <p>{item.cuisine} · {item.city}</p><small><Clock3 size={13} /> 20–35 min · <b>{"₹".repeat(item.priceBand)}</b></small></Link>
  </motion.div>;
}

function Landing({ token, user, onSignOut }: { token: string | null; user: User | null; onSignOut: () => void }) {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [favourites, setFavourites] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  useEffect(() => { api<Restaurant[]>("/api/restaurants?open=true").then((list) => setRestaurants(list.slice(0, 8))).catch(() => setRestaurants([])); }, []);
  useEffect(() => {
    if (token) api<{ restaurantId: string }[]>("/api/favourites", token).then((list) => setFavourites(new Set(list.map((item) => item.restaurantId)))).catch(() => undefined);
    else setFavourites(new Set());
  }, [token]);
  async function toggleFavourite(restaurantId: string) {
    if (!token) { navigate("/login"); return; }
    const exists = favourites.has(restaurantId);
    try {
      await api(`/api/favourites/${restaurantId}`, token, { method: exists ? "DELETE" : "POST" });
      setFavourites((current) => { const next = new Set(current); exists ? next.delete(restaurantId) : next.add(restaurantId); return next; });
    } catch (e) { setNotice((e as Error).message); }
  }
  const search = () => navigate(`/restaurants?q=${encodeURIComponent(query)}`);
  return <Layout token={token} user={user} onSignOut={onSignOut}>
    <main>
      <section className="hero">
        <motion.div className="hero-copy" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
          <span className="eyebrow"><Sparkles size={15} /> AI-POWERED FOOD DELIVERY</span>
          <h1>Your Food. Your AI.<br /><em>Your Genie.</em></h1>
          <p>Tell Genie what you crave. Let AI find, personalize and organize your perfect meal.</p>
          <div className="search-box"><Search size={20} /><input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && search()} placeholder="Search biryani, dosa, restaurants..." /><button onClick={search}>Find food <ArrowRight size={17} /></button></div>
          <div className="trust"><span><b>120+</b> restaurants</span><span><b>3,000</b> dishes</span><span><b>6 cities</b> covered</span></div>
        </motion.div>
        <motion.div className="hero-card" initial={{ opacity: 0, scale: .96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: .12 }}>
          <div className="assistant-head"><span className="bot"><Bot size={20} /></span><div><b>Twiggy Genie</b><small><i /> Ready to help</small></div></div>
          <div className="chat-preview"><div className="bubble user">Spicy vegetarian dinner under ₹300</div><div className="bubble genie">I’ll check real menus against your dietary preferences and budget.</div>
            <div className="dish-preview"><img src={dishImage("Masala Dosa")} alt="Masala dosa" /><div><small>Real menu recommendations</small><b>Masala Dosa</b><span>Prices and availability from local menus</span></div></div>
          </div><Link className="assistant-link" to="/genie">Chat with Genie <ChevronRight size={18} /></Link>
        </motion.div>
      </section>
      <section className="section"><div className="section-head"><div><span className="kicker">NEAR YOU</span><h2>Popular restaurants</h2></div><Link to="/restaurants">Browse all <ArrowRight size={16} /></Link></div>
        {notice && <p className="error-message">{notice}</p>}{restaurants.length ? <div className="restaurant-grid">{restaurants.map((item, index) => <RestaurantCard key={item.id} item={item} index={index} favourite={favourites.has(item.id)} onToggleFavourite={toggleFavourite} />)}</div> : <p className="muted">Connect to the API to load live restaurant data.</p>}
      </section>
      <section className="how"><span className="kicker">HOW IT WORKS</span><h2>One conversation. Dinner sorted.</h2><div className="steps">
        {[["1","Tell Genie","Share your craving, budget and dietary needs."],["2","Explore real menus","Compare live dishes, cuisines and availability."],["3","Review and confirm","You always approve the final order."]].map((step) => <div key={step[0]}><span>{step[0]}</span><h3>{step[1]}</h3><p>{step[2]}</p></div>)}
      </div></section>
    </main>
  </Layout>;
}

function Restaurants({ token, user, onSignOut }: { token: string | null; user: User | null; onSignOut: () => void }) {
  const [items, setItems] = useState<Restaurant[]>([]);
  const [favourites, setFavourites] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState("");
  const [city, setCity] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [query, setQuery] = useState("");
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const cuisines = ["All", "South Indian", "Biryani", "North Indian", "Chinese", "Street Food", "Healthy", "Desserts"];
  useEffect(() => setQuery(searchParams.get("q") ?? ""), [searchParams]);
  useEffect(() => {
    if (token) api<{ restaurantId: string }[]>("/api/favourites", token).then((list) => setFavourites(new Set(list.map((item) => item.restaurantId)))).catch(() => undefined);
    else setFavourites(new Set());
  }, [token]);
  useEffect(() => {
    const params = new URLSearchParams();
    if (city) params.set("city", city);
    if (cuisine) params.set("cuisine", cuisine);
    if (query) params.set("q", query);
    api<Restaurant[]>(`/api/restaurants?${params}`).then(setItems).catch(() => setItems([]));
  }, [city, cuisine, query]);
  async function toggleFavourite(restaurantId: string) {
    if (!token) { navigate("/login"); return; }
    const exists = favourites.has(restaurantId);
    try {
      await api(`/api/favourites/${restaurantId}`, token, { method: exists ? "DELETE" : "POST" });
      setFavourites((current) => { const next = new Set(current); exists ? next.delete(restaurantId) : next.add(restaurantId); return next; });
    } catch (e) { setNotice((e as Error).message); }
  }
  return <Layout token={token} user={user} onSignOut={onSignOut}><main className="page">
    <div className="page-head"><div><span className="kicker">DISCOVER</span><h1>Find your next favourite</h1><p className="muted">Real restaurants and menus from the Twiggy Genie dataset.</p></div>
      <label className="location"><LocateFixed size={17} /><select aria-label="Filter by city" value={city} onChange={(e) => setCity(e.target.value)}><option value="">All cities</option>{["Bengaluru","Mumbai","Delhi","Hyderabad","Chennai","Pune"].map((c) => <option key={c}>{c}</option>)}</select></label>
    </div>
    <div className="discovery-search"><Search size={18} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search restaurant or cuisine" /><button onClick={() => { setCuisine(""); setCity(""); setQuery(""); }}>Clear</button></div>
    <div className="filter-row">{cuisines.map((filter) => <button className={(filter === "All" ? !cuisine : cuisine === filter) ? "active" : ""} key={filter} onClick={() => setCuisine(filter === "All" ? "" : filter)}>{filter}</button>)}</div>
    {notice && <p className="error-message">{notice}</p>}{items.length ? <div className="restaurant-grid large">{items.map((item, index) => <RestaurantCard key={item.id} item={item} index={index} favourite={favourites.has(item.id)} onToggleFavourite={toggleFavourite} />)}</div> : <div className="empty-state"><Search size={28} /><h3>No restaurants match those filters</h3><p>Try another cuisine or city.</p></div>}
  </main></Layout>;
}

function RestaurantDetails({ token, user, onSignOut }: { token: string | null; user: User | null; onSignOut: () => void }) {
  const { id = "" } = useParams();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cartError, setCartError] = useState("");
  const navigate = useNavigate();
  useEffect(() => {
    Promise.all([api<Restaurant>(`/api/restaurants/${id}`), api<Dish[]>(`/api/restaurants/${id}/menu`)])
      .then(([place, menu]) => { setRestaurant(place); setDishes(menu); })
      .catch((e: Error) => setError(e.message));
  }, [id]);
  async function add(dishId: string) {
    if (!token) { navigate(`/login?returnTo=${encodeURIComponent(`/restaurants/${id}`)}`); return; }
    setNotice(""); setCartError("");
    try { await api("/api/cart/items", token, { method: "POST", body: JSON.stringify({ dishId, quantity: 1 }) }); setNotice("Added to your cart."); }
    catch (e) { setCartError((e as Error).message); }
  }
  return <Layout token={token} user={user} onSignOut={onSignOut}><main className="page">
    <Link className="back-link" to="/restaurants"><ArrowLeft size={16} /> All restaurants</Link>
    {error ? <p className="error-message">{error}</p> : restaurant && <>
      <div className="restaurant-banner"><img src={restaurantImage(restaurant.cuisine, restaurant.id)} alt={restaurant.name} /><div className="restaurant-banner-shade" /><div className="restaurant-banner-text"><span className="eyebrow">MENU · {restaurant.city.toUpperCase()}</span><h1>{restaurant.name}</h1><p>{restaurant.cuisine} <span>·</span> <Star size={15} fill="currentColor" /> {restaurant.rating.toFixed(1)} <span>·</span> {restaurant.isOpen ? "Open now" : "Currently closed"}</p></div></div>
      <div className="section-head menu-heading"><div><span className="kicker">FRESH FROM THE MENU</span><h2>Choose your dish</h2></div><span className="muted">{dishes.length} menu items</span></div>
      {notice && <p className="notice" role="status">{notice}</p>}
      {cartError && <p className="error-message" role="alert">{cartError}</p>}
      <div className="dish-grid">{dishes.map((dish) => <article className="dish-card" key={dish.id}><img src={dishImage(dish.name)} alt={dish.name} loading="lazy" /><div className="dish-card-body"><div className="dish-label-row"><span className={dish.vegType === "nonveg" ? "food-dot nonveg" : "food-dot"} />{dish.jainFriendly && <span className="tag">Jain-friendly</span>}<span className="dish-rating"><Star size={12} fill="currentColor" /> {dish.rating.toFixed(1)}</span></div><h3>{dish.name}</h3><div className="dish-meta"><b>₹{dish.price}</b><span><Clock3 size={13} /> {dish.prepMinutes} min</span></div><p className="dish-tags">{dish.spiceLevel >= 4 ? "🌶 Spicy" : `Spice ${dish.spiceLevel}/5`} {dish.allergens.length ? `· Contains ${dish.allergens.join(", ")}` : "· No listed allergens"}</p>
        <button className="add-dish" disabled={!restaurant.isOpen} onClick={() => add(dish.id)}>{restaurant.isOpen ? <><Plus size={15} /> Add to cart</> : "Restaurant closed"}</button></div></article>)}</div>
    </>}
  </main></Layout>;
}

function AuthPage({ mode, onAuthenticated }: { mode: "login" | "signup"; onAuthenticated: (token: string, user: User) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ name: "", email: "", password: "", city: "", diet: "veg" });
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const signup = mode === "signup";
  const requestedReturn = searchParams.get("returnTo") ?? "";
  const returnTo = ["/restaurants", "/genie", "/cart", "/orders"].some((path) =>
    requestedReturn === path || requestedReturn.startsWith(`${path}/`)
  ) ? requestedReturn : "/restaurants";
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      const result = await api<{ token: string; user: User }>(signup ? "/api/auth/signup" : "/api/auth/login", null, {
        method: "POST",
        body: JSON.stringify({
          email: form.email,
          password: form.password,
          ...(signup ? { name: form.name.trim() || undefined, city: form.city || undefined, diet: form.diet } : {})
        })
      });
      onAuthenticated(result.token, result.user);
      navigate(returnTo);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <main className="auth-shell"><div className="auth-logo"><Logo /></div><section className="auth-card">
    <span className="kicker">{signup ? "CREATE YOUR ACCOUNT" : "WELCOME BACK"}</span><h1>{signup ? "Join Twiggy Genie" : "Sign in to Twiggy"}</h1><p className="muted">{signup ? "Create your account with an email and password." : "Use the email and password you signed up with."}</p>
    <form onSubmit={submit}>
      {signup && <label>Full name (optional)<input minLength={2} autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your name" /></label>}
      <label>Email address<input required type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /></label>
      <label>Password<input required minLength={signup ? 8 : 1} type="password" autoComplete={signup ? "new-password" : "current-password"} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder={signup ? "At least 8 characters" : "Your password"} /></label>
      {signup && <div className="auth-two"><label>City (optional)<select value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })}><option value="">Choose your city</option>{["Bengaluru","Mumbai","Delhi","Hyderabad","Chennai","Pune"].map((c) => <option key={c}>{c}</option>)}</select></label><label>Diet<select value={form.diet} onChange={(e) => setForm({ ...form, diet: e.target.value })}>{["veg","nonveg","jain","eggetarian"].map((d) => <option key={d} value={d}>{d}</option>)}</select></label></div>}
      {error && <p className="error-message" role="alert">{error}</p>}
      <button className="button auth-submit" disabled={busy}>{busy ? "Please wait..." : signup ? "Create account" : "Sign in"} <ArrowRight size={17} /></button>
    </form>
    <p className="auth-foot">{signup ? "Already have an account?" : "New to Twiggy Genie?"} <Link to={`${signup ? "/login" : "/signup"}?returnTo=${encodeURIComponent(returnTo)}`}>{signup ? "Sign in" : "Create an account"}</Link></p>
  </section><p className="auth-legal">Your password is securely protected.</p></main>;
}

function Genie({ token, user, onSignOut }: { token: string | null; user: User | null; onSignOut: () => void }) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationId, setConversationId] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [providers, setProviders] = useState<string[]>([]);
  const [providerMessage, setProviderMessage] = useState("");
  const [provider, setProvider] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [recommendations, setRecommendations] = useState<Dish[]>([]);
  const [notice, setNotice] = useState("");
  const [cartError, setCartError] = useState("");
  const navigate = useNavigate();
  async function loadConversations(selectFirst = false) {
    const list = await api<Conversation[]>("/api/genie/conversations", token);
    setConversations(list);
    if (selectFirst && list[0]) await openConversation(list[0].id);
  }
  async function openConversation(id: string) {
    try {
      const conversation = await api<{ id: string; messages: ChatMessage[] }>(`/api/genie/conversations/${id}`, token);
      setConversationId(conversation.id); setMessages(conversation.messages); setRecommendations([]);
    } catch (e) { setError((e as Error).message); }
  }
  useEffect(() => {
    if (!token) return;
    api<{ providers: string[]; selected: string; message?: string }>("/api/genie/providers", token)
      .then((result) => { setProviders(result.providers); setProvider(result.providers.includes(result.selected) ? result.selected : ""); setProviderMessage(result.message ?? ""); })
      .catch((e) => setError((e as Error).message));
    loadConversations(true).catch((e) => setError((e as Error).message));
  }, [token]);
  async function newConversation() {
    if (!token) { navigate("/login"); return; }
    const conversation = await api<{ id: string }>("/api/genie/conversations", token, { method: "POST", body: "{}" });
    setConversationId(conversation.id); setMessages([]); setRecommendations([]); setError("");
    await loadConversations();
  }
  async function send(message = text) {
    if (!token) { navigate("/login"); return; }
    if (!message.trim() || busy) return;
    setText(""); setError(""); setNotice(""); setBusy(true);
    setMessages((old) => [...old, { role: "user", content: message }]);
    try {
      const result = await api<{ conversationId: string; message: ChatMessage; recommendations: Dish[]; trace: ChatMessage["toolTrace"] }>("/api/genie/chat", token, {
        method: "POST", body: JSON.stringify({ message, conversationId: conversationId || undefined, provider: provider || undefined })
      });
      setConversationId(result.conversationId);
      setMessages((old) => [...old, result.message]);
      setRecommendations(result.recommendations);
      await loadConversations();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function addDish(dishId: string) {
    setNotice(""); setCartError("");
    try { await api("/api/cart/items", token, { method: "POST", body: JSON.stringify({ dishId, quantity: 1 }) }); setNotice("Added to your cart."); }
    catch (e) { setCartError((e as Error).message); }
  }
  if (!token) return <Layout token={token} user={user} onSignOut={onSignOut}><main className="page auth-required"><MessageCircle size={32} /><h1>Sign in to chat with Genie</h1><p>Your conversations are private and saved to your account.</p><Link className="button" to="/login?returnTo=/genie">Sign in</Link></main></Layout>;
  return <Layout token={token} user={user} onSignOut={onSignOut}><main className="genie-page">
    <aside className="chat-sidebar"><div className="chat-sidebar-head"><b>Your conversations</b><button className="new-chat" onClick={() => void newConversation()}><Plus size={16} /> New chat</button></div>
      {conversations.map((item) => <button className={`history ${conversationId === item.id ? "current" : ""}`} key={item.id} onClick={() => void openConversation(item.id)}><MessageCircle size={14} /><span>{item.title}</span></button>)}
    </aside>
    <section className="chat-panel"><div className="chat-title"><div><span className="bot"><Bot size={18} /></span><b>Twiggy Genie</b><span className="status"><i /> Online</span></div><label className="provider-select">Provider<select aria-label="AI provider" value={provider} onChange={(e) => setProvider(e.target.value)} disabled={!providers.length}>{providers.length ? providers.map((name) => <option key={name} value={name}>{name}</option>) : <option value="">Not configured</option>}</select></label></div>
      {!providers.length && <div className="provider-warning">{providerMessage || "Genie is using its built-in menu assistant. Add a newly rotated provider key to backend .env and enable AI_ENABLED for generated responses."}</div>}
      <div className="messages">{messages.length === 0 && <div className="chat-welcome"><span className="bot"><Sparkles size={19} /></span><h2>What are you craving?</h2><p>I’ll search live menus and keep your saved dietary preferences in mind.</p></div>}
        {messages.map((message, index) => <div key={message.id ?? index} className={`bubble ${message.role === "user" ? "user" : "genie"}`}>{message.content}</div>)}
        {busy && <div className="bubble genie typing"><i /><i /><i /></div>}
      </div>
      {messages.some((message) => message.toolTrace?.length) && <details className="trace"><summary><Sparkles size={15} /> Genie activity</summary>{messages.flatMap((message) => message.toolTrace ?? []).map((step, index) => <div key={`${step.tool}-${index}`}><span>✓</span>{step.tool} {step.count !== undefined && `· ${step.count} results`}</div>)}</details>}
      {!!recommendations.length && <div className="chat-recommendations"><h3>Safe menu matches</h3><div className="recommendation-list">{recommendations.map((dish) => <article className="recommendation" key={dish.id}><img src={dishImage(dish.name)} alt={dish.name} /><div><b>{dish.name}</b><small>{dish.restaurant?.name} · ₹{dish.price}</small><small>{dish.prepMinutes} min · {dish.allergens.length ? `Contains ${dish.allergens.join(", ")}` : "No listed allergens"}</small></div><button onClick={() => void addDish(dish.id)} aria-label={`Add ${dish.name}`}><Plus size={17} /></button></article>)}</div></div>}
      {notice && <p className="notice chat-notice" role="status">{notice}</p>}
      {cartError && <p className="error-message chat-notice" role="alert">{cartError}</p>}
      <div className="prompt-row">{["Vegetarian under ₹300","Jain-friendly lunch","No peanuts, please"].map((prompt) => <button key={prompt} onClick={() => void send(prompt)}>{prompt}</button>)}</div>
      {error && <div className="chat-error"><span>{error}</span><button onClick={() => void send(messages.filter((m) => m.role === "user").at(-1)?.content ?? text)}>Retry</button></div>}
      <div className="chat-input"><input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void send()} placeholder="Ask Genie for your perfect meal..." /><button disabled={busy || !text.trim()} onClick={() => void send()} aria-label="Send"><ArrowRight size={19} /></button></div>
    </section>
  </main></Layout>;
}

function CartPage({ token, user, onSignOut }: { token: string | null; user: User | null; onSignOut: () => void }) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressId, setAddressId] = useState("");
  const [addressDraft, setAddressDraft] = useState<AddressDraft>({ label: "Home", line1: "", city: "" });
  const [locationMessage, setLocationMessage] = useState("");
  const [locating, setLocating] = useState(false);
  const [preview, setPreview] = useState<{ confirmationId: string; expiresAt: string; total: number; estimatedMinutes: number } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  async function load() {
    if (!token) return;
    const [nextCart, savedAddresses] = await Promise.all([
      api<Cart | null>("/api/cart", token),
      api<Address[]>("/api/addresses", token)
    ]);
    setCart(nextCart);
    setAddresses(savedAddresses);
    setAddressId((current) => current || savedAddresses.find((address) => address.isDefault)?.id || savedAddresses[0]?.id || "__new__");
  }
  useEffect(() => { load().catch((e) => setError(e.message)); }, [token]);
  async function changeQuantity(id: string, quantity: number) {
    try {
      if (quantity === 0) await api(`/api/cart/items/${id}`, token, { method: "DELETE" });
      else await api(`/api/cart/items/${id}`, token, { method: "PUT", body: JSON.stringify({ quantity }) });
      setPreview(null); await load();
    } catch (e) { setError((e as Error).message); }
  }
  async function previewOrder() {
    const creatingAddress = !addresses.some((address) => address.id === addressId);
    if (creatingAddress && (addressDraft.line1.trim().length < 5 || addressDraft.city.trim().length < 2)) {
      setError("Enter your delivery address and city before continuing.");
      return;
    }
    setBusy(true); setError("");
    try {
      let selectedAddressId = addressId;
      if (creatingAddress) {
        const savedAddress = await api<Address>("/api/addresses", token, { method: "POST", body: JSON.stringify(addressDraft) });
        setAddresses((current) => [savedAddress, ...current]);
        setAddressId(savedAddress.id);
        selectedAddressId = savedAddress.id;
      }
      setPreview(await api("/api/orders/preview", token, { method: "POST", body: JSON.stringify({ addressId: selectedAddressId }) }));
    }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  function useCurrentLocation() {
    if (!navigator.geolocation) { setLocationMessage("This browser does not support location access."); return; }
    setLocating(true); setLocationMessage("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setAddressDraft((current) => ({
          ...current,
          line1: current.line1 || "Current location",
          latitude: coords.latitude,
          longitude: coords.longitude
        }));
        setLocationMessage("Current location captured. Add a street address or landmark for delivery.");
        setLocating(false);
      },
      (error) => {
        setLocationMessage(`Could not get your location: ${error.message}`);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  }
  async function placeOrder() {
    if (!preview) return;
    setBusy(true);
    try {
      await api("/api/orders", token, { method: "POST", body: JSON.stringify({ confirmationId: preview.confirmationId }) });
      navigate("/orders");
    } catch (e) { setError((e as Error).message); setPreview(null); }
    finally { setBusy(false); }
  }
  const subtotal = cart?.items.reduce((sum, item) => sum + item.dish.price * item.quantity, 0) ?? 0;
  if (!token) return <Layout token={token} user={user} onSignOut={onSignOut}><main className="page auth-required"><ShoppingBag size={32} /><h1>Your cart is waiting</h1><p>Sign in to add food and check out securely.</p><Link className="button" to="/login?returnTo=/cart">Sign in</Link></main></Layout>;
  return <Layout token={token} user={user} onSignOut={onSignOut}><main className="page cart-page"><div className="page-head"><div><span className="kicker">YOUR ORDER</span><h1>Shopping cart</h1></div><Link to="/restaurants" className="back-link"><ArrowLeft size={16} /> Add more food</Link></div>
    {error && <p className="error-message">{error}</p>}
    {!cart?.items.length ? <div className="empty-state"><ShoppingBag size={30} /><h2>Your cart is empty</h2><p>Find a restaurant and add your favourite dishes.</p><Link className="button" to="/restaurants">Explore restaurants</Link></div> : <div className="cart-layout">
      <section className="cart-items">{cart.items.map((item) => <article className="cart-item" key={item.id}><img src={dishImage(item.dish.name)} alt={item.dish.name} /><div className="cart-item-info"><b>{item.dish.name}</b><small>{item.dish.restaurant.name}</small><span>₹{item.dish.price}</span></div><div className="quantity-control"><button onClick={() => void changeQuantity(item.id, item.quantity - 1)} aria-label="Remove one"><Minus size={15} /></button><b>{item.quantity}</b><button onClick={() => void changeQuantity(item.id, item.quantity + 1)} aria-label="Add one"><Plus size={15} /></button></div></article>)}</section>
      <aside className="bill-card">
        <h2>Delivery details</h2>
        {addresses.length > 0 && <label className="delivery-field">Saved address<select value={addressId || "__new__"} onChange={(event) => { setAddressId(event.target.value); setPreview(null); }}>
          {addresses.map((address) => <option key={address.id} value={address.id}>{address.label}: {address.line1}, {address.city}</option>)}
          <option value="__new__">Add a new address</option>
        </select></label>}
        {(!addressId || addressId === "__new__" || !addresses.length) && <div className="delivery-form">
          <label className="delivery-field">Address / apartment / landmark<input required autoComplete="street-address" value={addressDraft.line1} onChange={(event) => setAddressDraft({ ...addressDraft, line1: event.target.value })} placeholder="House number, street, landmark" /></label>
          <label className="delivery-field">City<input required autoComplete="address-level2" value={addressDraft.city} onChange={(event) => setAddressDraft({ ...addressDraft, city: event.target.value })} placeholder="Your city" /></label>
          <button className="location-button" type="button" onClick={useCurrentLocation} disabled={locating}><LocateFixed size={15} /> {locating ? "Finding location..." : "Use my current location"}</button>
          {locationMessage && <p className="location-message" role="status">{locationMessage}</p>}
          {addressDraft.latitude !== undefined && addressDraft.longitude !== undefined && <small className="coordinates">Location pinned: {addressDraft.latitude.toFixed(5)}, {addressDraft.longitude.toFixed(5)}</small>}
        </div>}
        {addresses.some((address) => address.id === addressId) && (() => {
          const selected = addresses.find((address) => address.id === addressId)!;
          return <p className="selected-address">{selected.line1}, {selected.city}{selected.latitude !== null && selected.longitude !== null ? ` · ${selected.latitude.toFixed(5)}, ${selected.longitude.toFixed(5)}` : ""}</p>;
        })()}
        <div className="payment-method"><b>Payment method</b><span>Cash on delivery</span><small>Pay your delivery partner when the order arrives.</small></div>
        <h2>Bill details</h2><div><span>Subtotal</span><b>₹{subtotal}</b></div><div><span>Delivery</span><b>{subtotal > 500 ? "Free" : "₹49"}</b></div><div><span>Taxes</span><b>₹{Math.round(subtotal * .05)}</b></div><div className="bill-total"><b>Total</b><b>₹{subtotal + (subtotal > 500 ? 0 : 49) + Math.round(subtotal * .05)}</b></div>
        {preview ? <div className="confirmation-box"><p><Check size={16} /> Preview ready · arrives in about {preview.estimatedMinutes} min</p><small>Confirm this order before {new Date(preview.expiresAt).toLocaleTimeString()}.</small><button className="button" disabled={busy} onClick={() => void placeOrder()}>{busy ? "Placing..." : `Place COD order · ₹${preview.total}`}</button><button className="text-action" onClick={() => setPreview(null)}>Review cart again</button></div> : <button className="button checkout-button" disabled={busy} onClick={() => void previewOrder()}>{busy ? "Preparing preview..." : "Review checkout"} <ArrowRight size={17} /></button>}
      </aside></div>}
  </main></Layout>;
}

function OrdersPage({ token, user, onSignOut }: { token: string | null; user: User | null; onSignOut: () => void }) {
  const [orders, setOrders] = useState<any[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!token) return;
    if (!API) { setError("The API URL is not configured. Set VITE_API_URL and rebuild the frontend."); return; }
    api<any[]>("/api/orders", token).then(setOrders).catch((e) => setError(e.message));
    const socket = connectSocket(API, { auth: { token } });
    socket.on("order.status", (event: { orderId: string; status: string }) => {
      setOrders((current) => current.map((order) => order.id === event.orderId ? { ...order, status: event.status } : order));
    });
    return () => { socket.disconnect(); };
  }, [token]);
  if (!token) return <Layout token={token} user={user} onSignOut={onSignOut}><main className="page auth-required"><Utensils size={32} /><h1>Your order history</h1><p>Sign in to see your previous orders.</p><Link className="button" to="/login">Sign in</Link></main></Layout>;
  return <Layout token={token} user={user} onSignOut={onSignOut}><main className="page"><div className="page-head"><div><span className="kicker">YOUR ORDERS</span><h1>Order history</h1></div></div>{error && <p className="error-message">{error}</p>}
    {!orders.length ? <div className="empty-state"><Utensils size={30} /><h2>No orders yet</h2><p>When you place an order, live status and receipts appear here.</p><Link className="button" to="/restaurants">Find a meal</Link></div> : <div className="orders-list">{orders.map((order) => <article className="order-card" key={order.id}><div><b>{order.restaurant.name}</b><span>{order.number} · {new Date(order.createdAt).toLocaleString()} · {order.paymentMethod === "CASH_ON_DELIVERY" ? "Cash on delivery" : order.paymentMethod}</span></div><span className="order-status">{order.status.replaceAll("_", " ")}</span><b>₹{order.total}</b></article>)}</div>}
  </main></Layout>;
}

export default function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("twiggy-token"));
  const [user, setUser] = useState<User | null>(null);
  useEffect(() => {
    if (!token) { setUser(null); return; }
    api<User>("/api/users/me", token).then(setUser).catch(() => { localStorage.removeItem("twiggy-token"); setToken(null); });
  }, [token]);
  function authenticated(nextToken: string, nextUser: User) {
    localStorage.setItem("twiggy-token", nextToken); setToken(nextToken); setUser(nextUser);
  }
  function signOut() {
    localStorage.removeItem("twiggy-token"); setToken(null); setUser(null);
  }
  return <Routes>
    <Route path="/" element={<Landing token={token} user={user} onSignOut={signOut} />} />
    <Route path="/restaurants" element={<Restaurants token={token} user={user} onSignOut={signOut} />} />
    <Route path="/restaurants/:id" element={<RestaurantDetails token={token} user={user} onSignOut={signOut} />} />
    <Route path="/genie" element={<Genie token={token} user={user} onSignOut={signOut} />} />
    <Route path="/cart" element={<CartPage token={token} user={user} onSignOut={signOut} />} />
    <Route path="/orders" element={<OrdersPage token={token} user={user} onSignOut={signOut} />} />
    <Route path="/login" element={<AuthPage mode="login" onAuthenticated={authenticated} />} />
    <Route path="/signup" element={<AuthPage mode="signup" onAuthenticated={authenticated} />} />
  </Routes>;
}
