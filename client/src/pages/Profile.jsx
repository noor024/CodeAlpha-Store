import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Camera,
  CheckCircle2,
  Coins,
  CreditCard,
  Crown,
  Download,
  Gift,
  Heart,
  HelpCircle,
  KeyRound,
  LifeBuoy,
  MapPin,
  MessageCircleQuestion,
  Package,
  Pencil,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Trash2,
  User,
  Wallet,
} from "lucide-react";
import API from "../api/axios";
import Navbar from "../components/Navbar";
import { clearAuthSession, getAuthToken, getAuthUser, saveAuthSession } from "../utils/authStorage";
import { compressProductImage } from "../utils/imageUpload";
import "./Profile.css";

const EMPTY_ADDRESS = {
  label: "Home",
  fullName: "",
  phone: "",
  email: "",
  address: "",
  city: "",
  state: "",
  pincode: "",
  isDefault: false,
};

const EMPTY_PAYMENT = {
  type: "UPI",
  label: "Personal UPI",
  upiId: "",
  cardBrand: "Visa",
  cardLast4: "",
  expiry: "",
  isDefault: true,
};

const EMPTY_TICKET = {
  category: "Order Issue",
  orderId: "",
  subject: "",
  message: "",
};

const TABS = [
  { id: "overview", label: "Personal Info", icon: User },
  { id: "wallet", label: "Pay Wallet & Coins", icon: Wallet },
  { id: "addresses", label: "Saved Addresses", icon: MapPin },
  { id: "payments", label: "Saved UPI & Cards", icon: CreditCard },
  { id: "activity", label: "Reviews, Q&A & Alerts", icon: Star },
  { id: "support", label: "24×7 Help Center", icon: LifeBuoy },
  { id: "security", label: "Security & Data", icon: KeyRound },
];

const formatPrice = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "—";

function Profile() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const token = getAuthToken();

  const initialTab = TABS.some((t) => t.id === searchParams.get("tab"))
    ? searchParams.get("tab")
    : "overview";
  const [activeTab, setActiveTab] = useState(initialTab);

  const [user, setUser] = useState(getAuthUser);
  const [profileForm, setProfileForm] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
    bio: user?.bio || "",
    avatar: user?.avatar || "",
    gender: user?.gender || "",
    dateOfBirth: user?.dateOfBirth ? String(user.dateOfBirth).slice(0, 10) : "",
    preferences: {
      emailAlerts: user?.preferences?.emailAlerts !== false,
      smsAlerts: user?.preferences?.smsAlerts !== false,
      dealAlerts: user?.preferences?.dealAlerts !== false,
      language: user?.preferences?.language || "English",
    },
  });

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [deactivatePassword, setDeactivatePassword] = useState("");

  const [addresses, setAddresses] = useState(user?.addresses || []);
  const [addressOpen, setAddressOpen] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState("");
  const [addressForm, setAddressForm] = useState(EMPTY_ADDRESS);

  const [paymentForm, setPaymentForm] = useState(EMPTY_PAYMENT);
  const [topupAmount, setTopupAmount] = useState("500");
  const [giftCardCode, setGiftCardCode] = useState("");

  const [activity, setActivity] = useState({
    orderStats: { totalOrders: 0, activeOrders: 0, deliveredOrders: 0, totalSpent: 0 },
    wishlistCount: 0,
    reviews: [],
    questions: [],
    tickets: [],
    notifications: [],
  });
  const [myOrders, setMyOrders] = useState([]);
  const [ticketForm, setTicketForm] = useState(() => ({
    ...EMPTY_TICKET,
    orderId: searchParams.get("orderId") || "",
  }));

  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const [avatarWorking, setAvatarWorking] = useState(false);

  useEffect(() => {
    const paramTab = searchParams.get("tab");
    if (paramTab && TABS.some((t) => t.id === paramTab)) {
      setActiveTab(paramTab);
    }
    const paramOrder = searchParams.get("orderId");
    if (paramOrder) {
      setTicketForm((prev) => ({ ...prev, orderId: paramOrder }));
    }
  }, [searchParams]);

  const switchTab = (tabId) => {
    setActiveTab(tabId);
    setStatusMsg("");
    setErrorMsg("");
    const next = new URLSearchParams(searchParams);
    next.set("tab", tabId);
    setSearchParams(next, { replace: true });
  };

  const syncUserState = (updatedUser) => {
    setUser(updatedUser);
    setAddresses(updatedUser.addresses || []);
    setProfileForm({
      name: updatedUser.name || "",
      phone: updatedUser.phone || "",
      bio: updatedUser.bio || "",
      avatar: updatedUser.avatar || "",
      gender: updatedUser.gender || "",
      dateOfBirth: updatedUser.dateOfBirth ? String(updatedUser.dateOfBirth).slice(0, 10) : "",
      preferences: {
        emailAlerts: updatedUser.preferences?.emailAlerts !== false,
        smsAlerts: updatedUser.preferences?.smsAlerts !== false,
        dealAlerts: updatedUser.preferences?.dealAlerts !== false,
        language: updatedUser.preferences?.language || "English",
      },
    });
    saveAuthSession({ token, user: updatedUser });
    window.dispatchEvent(new Event("authChanged"));
  };

  const loadAccountData = async () => {
    if (!token) return;
    try {
      const [meRes, actRes, ordRes] = await Promise.allSettled([
        API.get("/auth/me"),
        API.get("/auth/my-activity"),
        API.get("/orders/my-orders"),
      ]);
      if (meRes.status === "fulfilled" && meRes.value.data.user) {
        syncUserState(meRes.value.data.user);
      }
      if (actRes.status === "fulfilled") {
        setActivity({
          orderStats: actRes.value.data.orderStats || {
            totalOrders: 0,
            activeOrders: 0,
            deliveredOrders: 0,
            totalSpent: 0,
          },
          wishlistCount: actRes.value.data.wishlistCount || 0,
          reviews: actRes.value.data.reviews || [],
          questions: actRes.value.data.questions || [],
          tickets: actRes.value.data.tickets || [],
          notifications: actRes.value.data.notifications || [],
        });
      }
      if (ordRes.status === "fulfilled") {
        const list = Array.isArray(ordRes.value.data)
          ? ordRes.value.data
          : ordRes.value.data.orders || [];
        setMyOrders(list);
      }
    } catch {
      // Keep cached user state on transient network failure.
    }
  };

  useEffect(() => {
    loadAccountData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const savedPayments = useMemo(() => user?.savedPayments || [], [user]);
  const walletTransactions = useMemo(() => user?.walletTransactions || [], [user]);

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  const userName =
    user.name || user.fullName || user.username || user.email?.split("@")[0] || "User";
  const isPlus = user.membershipTier === "CodeAlpha Plus";

  const handleAvatarUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      setAvatarWorking(true);
      setErrorMsg("");
      const compressed = await compressProductImage(file);
      setProfileForm((prev) => ({ ...prev, avatar: compressed }));
      const { data } = await API.put("/auth/profile", {
        ...profileForm,
        avatar: compressed,
      });
      syncUserState(data.user);
      setStatusMsg("Profile photo updated!");
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message || "Could not upload profile photo.");
    } finally {
      setAvatarWorking(false);
      event.target.value = "";
    }
  };

  const handleProfileSave = async (event) => {
    event.preventDefault();
    setStatusMsg("");
    setErrorMsg("");
    try {
      setSaving(true);
      const { data } = await API.put("/auth/profile", profileForm);
      syncUserState(data.user);
      setStatusMsg(data.message || "Profile updated.");
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Could not update profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleWalletTopup = async (amountOverride) => {
    const amount = Number(amountOverride ?? topupAmount);
    setStatusMsg("");
    setErrorMsg("");
    try {
      setSaving(true);
      const { data } = await API.post("/auth/wallet/topup", { amount });
      syncUserState(data.user);
      setStatusMsg(data.message);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Could not top up wallet.");
    } finally {
      setSaving(false);
    }
  };

  const handleRedeemGiftCard = async (event) => {
    event.preventDefault();
    setStatusMsg("");
    setErrorMsg("");
    try {
      setSaving(true);
      const { data } = await API.post("/auth/wallet/redeem-giftcard", { code: giftCardCode });
      syncUserState(data.user);
      setGiftCardCode("");
      setStatusMsg(data.message);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Could not redeem gift card.");
    } finally {
      setSaving(false);
    }
  };

  const handleActivatePlus = async () => {
    setStatusMsg("");
    setErrorMsg("");
    try {
      setSaving(true);
      const { data } = await API.post("/auth/membership/activate");
      syncUserState(data.user);
      setStatusMsg(data.message);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Could not activate CodeAlpha Plus.");
    } finally {
      setSaving(false);
    }
  };

  const openAddressModal = (addr = null) => {
    if (addr) {
      setEditingAddressId(addr._id);
      setAddressForm({
        label: addr.label || "Home",
        fullName: addr.fullName || "",
        phone: addr.phone || "",
        email: addr.email || user.email || "",
        address: addr.address || "",
        city: addr.city || "",
        state: addr.state || "",
        pincode: addr.pincode || "",
        isDefault: Boolean(addr.isDefault),
      });
    } else {
      setEditingAddressId("");
      setAddressForm({
        ...EMPTY_ADDRESS,
        fullName: user.name || "",
        phone: user.phone || "",
        email: user.email || "",
        isDefault: addresses.length === 0,
      });
    }
    setAddressOpen(true);
  };

  const saveAddress = async (event) => {
    event.preventDefault();
    setStatusMsg("");
    setErrorMsg("");
    try {
      setSaving(true);
      const res = editingAddressId
        ? await API.put(`/auth/addresses/${editingAddressId}`, addressForm)
        : await API.post("/auth/addresses", addressForm);
      if (res.data.user) syncUserState(res.data.user);
      setAddressOpen(false);
      setStatusMsg(res.data.message || "Address saved.");
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Could not save address.");
    } finally {
      setSaving(false);
    }
  };

  const setDefaultAddr = async (addressId) => {
    setStatusMsg("");
    setErrorMsg("");
    try {
      const { data } = await API.put(`/auth/addresses/${addressId}/default`);
      if (data.user) syncUserState(data.user);
      setStatusMsg(data.message || "Default address updated.");
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Could not update default address.");
    }
  };

  const removeAddress = async (addressId) => {
    try {
      const { data } = await API.delete(`/auth/addresses/${addressId}`);
      if (data.user) syncUserState(data.user);
      setStatusMsg("Address removed.");
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Could not delete address.");
    }
  };

  const savePaymentMethod = async (event) => {
    event.preventDefault();
    setStatusMsg("");
    setErrorMsg("");
    try {
      setSaving(true);
      const { data } = await API.post("/auth/payments", paymentForm);
      syncUserState(data.user);
      setPaymentForm({
        ...EMPTY_PAYMENT,
        type: paymentForm.type,
        label: paymentForm.type === "UPI" ? "Personal UPI" : "Primary Card",
      });
      setStatusMsg(data.message);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Could not save payment method.");
    } finally {
      setSaving(false);
    }
  };

  const setDefaultPayment = async (paymentId) => {
    try {
      const { data } = await API.put(`/auth/payments/${paymentId}/default`);
      syncUserState(data.user);
      setStatusMsg(data.message);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Could not set default payment method.");
    }
  };

  const removeSavedPayment = async (paymentId) => {
    try {
      const { data } = await API.delete(`/auth/payments/${paymentId}`);
      syncUserState(data.user);
      setStatusMsg(data.message);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Could not remove payment method.");
    }
  };

  const deleteReviewFromProfile = async (reviewId) => {
    try {
      await API.delete(`/reviews/${reviewId}`);
      setActivity((prev) => ({
        ...prev,
        reviews: prev.reviews.filter((r) => r._id !== reviewId),
      }));
      setStatusMsg("Your review was removed.");
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Could not remove review.");
    }
  };

  const submitSupportTicket = async (event) => {
    event.preventDefault();
    setStatusMsg("");
    setErrorMsg("");
    try {
      setSaving(true);
      const { data } = await API.post("/support", ticketForm);
      setActivity((prev) => ({ ...prev, tickets: [data.ticket, ...prev.tickets] }));
      setTicketForm(EMPTY_TICKET);
      setStatusMsg(data.message);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Could not create support ticket.");
    } finally {
      setSaving(false);
    }
  };

  const toggleTicketStatus = async (ticketId) => {
    try {
      const { data } = await API.put(`/support/${ticketId}/toggle`);
      setActivity((prev) => ({
        ...prev,
        tickets: prev.tickets.map((t) => (t.ticketId === ticketId ? data.ticket : t)),
      }));
      setStatusMsg(data.message);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Could not update ticket.");
    }
  };

  const handlePasswordSave = async (event) => {
    event.preventDefault();
    setStatusMsg("");
    setErrorMsg("");
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setErrorMsg("New passwords do not match.");
      return;
    }
    try {
      setSaving(true);
      const { data } = await API.put("/auth/password", {
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setStatusMsg(data.message || "Password updated.");
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Could not update password.");
    } finally {
      setSaving(false);
    }
  };

  const handleExportData = async () => {
    try {
      const { data } = await API.get("/auth/export-data");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `codealpha-account-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setStatusMsg("Your personal store data export has been downloaded.");
    } catch {
      setErrorMsg("Could not export your data right now.");
    }
  };

  const handleDeactivateAccount = async (event) => {
    event.preventDefault();
    if (!window.confirm("Deactivate your account? You will be signed out immediately.")) return;
    try {
      setSaving(true);
      await API.post("/auth/deactivate", { password: deactivatePassword });
      clearAuthSession();
      window.dispatchEvent(new Event("authChanged"));
      navigate("/", { replace: true });
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Could not deactivate account.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="profile-page">
      <Navbar />

      <div className="profile-container">
        <div className="profile-hero-banner">
          <div className="profile-hero-identity">
            <div className="profile-avatar-wrap">
              {profileForm.avatar ? (
                <img src={profileForm.avatar} alt={userName} className="profile-avatar-img" />
              ) : (
                <div className="profile-large-avatar">{userName.charAt(0).toUpperCase()}</div>
              )}
              <label className="profile-avatar-edit" title="Upload profile photo">
                <Camera size={14} />
                <input
                  type="file"
                  accept="image/*"
                  disabled={avatarWorking}
                  onChange={handleAvatarUpload}
                />
              </label>
            </div>

            <div>
              <div className="profile-name-row">
                <h1>{userName}</h1>
                {isPlus && (
                  <span className="profile-plus-badge">
                    <Crown size={13} /> CodeAlpha Plus
                  </span>
                )}
                <span className="profile-role-badge">
                  <ShieldCheck size={13} />{" "}
                  {user.role === "admin"
                    ? "Administrator"
                    : user.role === "seller"
                      ? "Verified Seller"
                      : "Customer"}
                </span>
              </div>
              <p className="profile-email">
                {user.email}
                {user.phone ? ` · ${user.phone}` : ""} · Member since {formatDate(user.createdAt)}
              </p>
            </div>
          </div>

          <div className="profile-quick-links">
            <Link to="/my-orders"><Package size={15} /> Orders</Link>
            <Link to="/wishlist"><Heart size={15} /> Wishlist</Link>
            <Link to="/cart">Cart</Link>
            {user.role === "seller" && <Link to="/seller">Seller Hub</Link>}
            {user.role === "admin" && <Link to="/admin">Admin Panel</Link>}
          </div>
        </div>

        <section className="profile-kpi-strip" aria-label="Account summary">
          <button type="button" className="profile-kpi-card" onClick={() => navigate("/my-orders")}>
            <Package size={19} />
            <div>
              <strong>{activity.orderStats.totalOrders}</strong>
              <span>Total Orders ({activity.orderStats.activeOrders} active)</span>
            </div>
          </button>
          <button type="button" className="profile-kpi-card" onClick={() => switchTab("wallet")}>
            <Wallet size={19} />
            <div>
              <strong>{formatPrice(user.walletBalance)}</strong>
              <span>CodeAlpha Pay Wallet</span>
            </div>
          </button>
          <button type="button" className="profile-kpi-card" onClick={() => switchTab("wallet")}>
            <Coins size={19} />
            <div>
              <strong>{Number(user.rewardCoins || 0)} Coins</strong>
              <span>SuperCoins (= {formatPrice(user.rewardCoins)})</span>
            </div>
          </button>
          <button type="button" className="profile-kpi-card" onClick={() => switchTab("addresses")}>
            <MapPin size={19} />
            <div>
              <strong>{addresses.length}</strong>
              <span>Saved Addresses</span>
            </div>
          </button>
          <button type="button" className="profile-kpi-card" onClick={() => navigate("/wishlist")}>
            <Heart size={19} />
            <div>
              <strong>{activity.wishlistCount}</strong>
              <span>Saved in Wishlist</span>
            </div>
          </button>
        </section>

        {statusMsg && <div className="profile-alert ok" role="status">{statusMsg}</div>}
        {errorMsg && <div className="profile-alert err" role="alert">{errorMsg}</div>}

        <div className="profile-workspace">
          <aside className="profile-sidebar" aria-label="Account sections">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                type="button"
                key={id}
                className={`profile-nav-btn ${activeTab === id ? "active" : ""}`}
                onClick={() => switchTab(id)}
              >
                <Icon size={17} />
                <span>{label}</span>
                {id === "support" && activity.tickets.filter((t) => t.status !== "Resolved").length > 0 && (
                  <small className="profile-nav-pill">
                    {activity.tickets.filter((t) => t.status !== "Resolved").length}
                  </small>
                )}
                {id === "activity" && activity.notifications.filter((n) => n.unread).length > 0 && (
                  <small className="profile-nav-pill">
                    {activity.notifications.filter((n) => n.unread).length}
                  </small>
                )}
              </button>
            ))}
          </aside>

          <div className="profile-main-col">
            {activeTab === "overview" && (
              <section className="profile-panel">
                <div className="profile-panel-head">
                  <div>
                    <h3><User size={18} /> Personal Information &amp; Preferences</h3>
                    <p>Keep your contact info, photo, and communication preferences up to date.</p>
                  </div>
                </div>

                <form className="profile-form" onSubmit={handleProfileSave}>
                  <div className="profile-form-grid">
                    <label>
                      Full Name *
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={profileForm.name}
                        onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                      />
                    </label>
                    <label>
                      Mobile Number
                      <input
                        type="tel"
                        placeholder="10-digit mobile number"
                        value={profileForm.phone}
                        onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                      />
                    </label>
                    <label>
                      Gender
                      <select
                        value={profileForm.gender}
                        onChange={(e) => setProfileForm({ ...profileForm, gender: e.target.value })}
                      >
                        <option value="">Select gender</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Non-binary">Non-binary</option>
                        <option value="Prefer not to say">Prefer not to say</option>
                      </select>
                    </label>
                    <label>
                      Date of Birth
                      <input
                        type="date"
                        value={profileForm.dateOfBirth}
                        onChange={(e) => setProfileForm({ ...profileForm, dateOfBirth: e.target.value })}
                      />
                    </label>
                    <label className="wide">
                      Profile Photo URL (or use camera icon above to upload)
                      <input
                        type="url"
                        placeholder="https://..."
                        value={profileForm.avatar.startsWith("data:") ? "" : profileForm.avatar}
                        onChange={(e) => setProfileForm({ ...profileForm, avatar: e.target.value })}
                      />
                    </label>
                    <label className="wide">
                      About / Delivery Preferences
                      <textarea
                        rows={2}
                        maxLength={300}
                        placeholder="Preferred delivery window, landmark notes, or bio"
                        value={profileForm.bio}
                        onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                      />
                    </label>
                  </div>

                  <div className="profile-prefs-box">
                    <h4>Communication &amp; Language Preferences</h4>
                    <div className="profile-prefs-grid">
                      <label className="profile-check">
                        <input
                          type="checkbox"
                          checked={profileForm.preferences.emailAlerts}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              preferences: { ...profileForm.preferences, emailAlerts: e.target.checked },
                            })
                          }
                        />
                        Order &amp; refund email updates
                      </label>
                      <label className="profile-check">
                        <input
                          type="checkbox"
                          checked={profileForm.preferences.smsAlerts}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              preferences: { ...profileForm.preferences, smsAlerts: e.target.checked },
                            })
                          }
                        />
                        Delivery SMS alerts
                      </label>
                      <label className="profile-check">
                        <input
                          type="checkbox"
                          checked={profileForm.preferences.dealAlerts}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              preferences: { ...profileForm.preferences, dealAlerts: e.target.checked },
                            })
                          }
                        />
                        Price drop &amp; festival deals
                      </label>
                      <label>
                        Preferred Language
                        <select
                          value={profileForm.preferences.language}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              preferences: { ...profileForm.preferences, language: e.target.value },
                            })
                          }
                        >
                          <option value="English">English</option>
                          <option value="Hindi">Hindi</option>
                          <option value="Hinglish">Hinglish</option>
                        </select>
                      </label>
                    </div>
                  </div>

                  <button type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Save Profile Changes"}
                  </button>
                </form>
              </section>
            )}

            {activeTab === "wallet" && (
              <div className="profile-stack">
                <section className="wallet-hero-grid">
                  <div className="wallet-balance-card">
                    <div className="wallet-card-top">
                      <span><Wallet size={17} /> CodeAlpha Pay Balance</span>
                      <small>Instant checkout &amp; fast refunds</small>
                    </div>
                    <strong>{formatPrice(user.walletBalance)}</strong>
                    <div className="wallet-quick-chips">
                      {[100, 500, 1000, 2500].map((amt) => (
                        <button
                          type="button"
                          key={amt}
                          disabled={saving}
                          onClick={() => handleWalletTopup(amt)}
                        >
                          +₹{amt.toLocaleString("en-IN")}
                        </button>
                      ))}
                    </div>
                    <form
                      className="wallet-topup-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleWalletTopup(topupAmount);
                      }}
                    >
                      <input
                        type="number"
                        min={50}
                        max={50000}
                        value={topupAmount}
                        onChange={(e) => setTopupAmount(e.target.value)}
                        placeholder="Amount (₹50 – ₹50,000)"
                        aria-label="Custom wallet top-up amount"
                      />
                      <button type="submit" disabled={saving}>Add Money</button>
                    </form>
                  </div>

                  <div className={`plus-membership-card ${isPlus ? "active" : ""}`}>
                    <div className="wallet-card-top">
                      <span><Crown size={17} /> {isPlus ? "CodeAlpha Plus Active" : "CodeAlpha Plus"}</span>
                      <small><Coins size={14} /> {Number(user.rewardCoins || 0)} SuperCoins</small>
                    </div>
                    <p>
                      {isPlus
                        ? `Member since ${formatDate(user.plusSince)}. Enjoy FREE Express delivery & 4% SuperCoins on every delivered order.`
                        : "Unlock FREE 1–2 day Express delivery on all orders + 2× SuperCoins (4% back) on every purchase!"}
                    </p>
                    <ul className="plus-perks">
                      <li><CheckCircle2 size={14} /> 1 SuperCoin = ₹1 discount at checkout (up to 20% off)</li>
                      <li><CheckCircle2 size={14} /> Free Express shipping (saves ₹99/order)</li>
                      <li><CheckCircle2 size={14} /> {activity.orderStats.deliveredOrders}/3 delivered orders toward free Plus</li>
                    </ul>
                    {!isPlus && (
                      <button
                        type="button"
                        className="plus-join-btn"
                        disabled={saving}
                        onClick={handleActivatePlus}
                      >
                        <Sparkles size={15} />{" "}
                        {activity.orderStats.deliveredOrders >= 3
                          ? "Claim Free Plus Membership"
                          : "Unlock with 50 SuperCoins"}
                      </button>
                    )}
                  </div>
                </section>

                <section className="profile-panel">
                  <h3><Gift size={18} /> Add Gift Card to Wallet</h3>
                  <form className="giftcard-redeem-form" onSubmit={handleRedeemGiftCard}>
                    <input
                      type="text"
                      required
                      minLength={4}
                      maxLength={24}
                      value={giftCardCode}
                      onChange={(e) => setGiftCardCode(e.target.value.toUpperCase())}
                      placeholder="Enter gift card code (e.g. CA-AB12CD-500)"
                    />
                    <button type="submit" disabled={saving}>Redeem to Wallet</button>
                  </form>
                </section>

                <section className="profile-panel">
                  <h3>Wallet Passbook &amp; Transactions ({walletTransactions.length})</h3>
                  {walletTransactions.length === 0 ? (
                    <p className="profile-empty-note">
                      No wallet transactions yet. Add money or redeem a gift card to get started.
                    </p>
                  ) : (
                    <div className="wallet-tx-list">
                      {walletTransactions.map((tx, idx) => (
                        <div key={`${tx.createdAt}-${idx}`} className="wallet-tx-row">
                          <span className={`wallet-tx-icon ${tx.type}`}>
                            {tx.type === "credit" ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                          </span>
                          <div>
                            <strong>{tx.description || (tx.type === "credit" ? "Wallet Credit" : "Wallet Debit")}</strong>
                            <small>{new Date(tx.createdAt).toLocaleString("en-IN")}</small>
                          </div>
                          <strong className={`wallet-tx-amt ${tx.type}`}>
                            {tx.type === "credit" ? "+" : "−"}
                            {formatPrice(tx.amount)}
                          </strong>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {activeTab === "addresses" && (
              <section className="profile-panel">
                <div className="profile-panel-head">
                  <div>
                    <h3><MapPin size={18} /> Saved Delivery Addresses ({addresses.length}/10)</h3>
                    <p>Choose your default address for 1-click checkout and accurate delivery dates.</p>
                  </div>
                  <button type="button" className="profile-add-btn" onClick={() => openAddressModal()}>
                    <Plus size={15} /> Add New Address
                  </button>
                </div>

                {addresses.length === 0 ? (
                  <p className="profile-empty-note">No saved addresses yet. Add one for faster checkout.</p>
                ) : (
                  <div className="address-list">
                    {addresses.map((addr) => (
                      <article key={addr._id} className={`address-card ${addr.isDefault ? "default" : ""}`}>
                        <div className="address-card-top">
                          <strong>{addr.label || "Home"}</strong>
                          {addr.isDefault && <span className="address-default-pill">Default</span>}
                        </div>
                        <p><strong>{addr.fullName}</strong> · {addr.phone}</p>
                        <p>{addr.address}</p>
                        <p>{addr.city}, {addr.state} - {addr.pincode}</p>
                        <div className="address-actions">
                          {!addr.isDefault && (
                            <button type="button" onClick={() => setDefaultAddr(addr._id)}>
                              Set Default
                            </button>
                          )}
                          <button type="button" onClick={() => openAddressModal(addr)}>
                            <Pencil size={14} /> Edit
                          </button>
                          <button type="button" className="danger" onClick={() => removeAddress(addr._id)}>
                            <Trash2 size={14} /> Delete
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {activeTab === "payments" && (
              <div className="profile-stack">
                <section className="profile-panel">
                  <div className="profile-panel-head">
                    <div>
                      <h3><CreditCard size={18} /> Saved UPI IDs &amp; Masked Cards ({savedPayments.length}/8)</h3>
                      <p>Save your preferred UPI ID or masked card reference (last 4 digits only) for quick checkout.</p>
                    </div>
                  </div>

                  {savedPayments.length === 0 ? (
                    <p className="profile-empty-note">No saved payment methods yet. Add a UPI ID or card below.</p>
                  ) : (
                    <div className="address-list">
                      {savedPayments.map((pm) => (
                        <article key={pm._id} className={`address-card ${pm.isDefault ? "default" : ""}`}>
                          <div className="address-card-top">
                            <strong>
                              {pm.type === "UPI" ? <Smartphone size={14} /> : <CreditCard size={14} />}{" "}
                              {pm.label}
                            </strong>
                            {pm.isDefault && <span className="address-default-pill">Default</span>}
                          </div>
                          {pm.type === "UPI" ? (
                            <p>UPI ID: <strong>{pm.upiId}</strong></p>
                          ) : (
                            <p>
                              <strong>{pm.cardBrand}</strong> •••• {pm.cardLast4} · Exp {pm.expiry}
                            </p>
                          )}
                          <div className="address-actions">
                            {!pm.isDefault && (
                              <button type="button" onClick={() => setDefaultPayment(pm._id)}>
                                Set Default
                              </button>
                            )}
                            <button type="button" className="danger" onClick={() => removeSavedPayment(pm._id)}>
                              <Trash2 size={14} /> Remove
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>

                <section className="profile-panel">
                  <h3><Plus size={17} /> Add New Payment Option</h3>
                  <form className="profile-form" onSubmit={savePaymentMethod}>
                    <div className="profile-form-grid">
                      <label>
                        Method Type
                        <select
                          value={paymentForm.type}
                          onChange={(e) =>
                            setPaymentForm({
                              ...paymentForm,
                              type: e.target.value,
                              label: e.target.value === "UPI" ? "Personal UPI" : "Primary Card",
                            })
                          }
                        >
                          <option value="UPI">UPI ID</option>
                          <option value="Card">Debit / Credit Card (Masked)</option>
                        </select>
                      </label>
                      <label>
                        Nickname / Label
                        <input
                          required
                          maxLength={30}
                          value={paymentForm.label}
                          onChange={(e) => setPaymentForm({ ...paymentForm, label: e.target.value })}
                          placeholder="e.g. GPay, HDFC Visa"
                        />
                      </label>

                      {paymentForm.type === "UPI" ? (
                        <label className="wide">
                          UPI ID *
                          <input
                            required
                            value={paymentForm.upiId}
                            onChange={(e) => setPaymentForm({ ...paymentForm, upiId: e.target.value })}
                            placeholder="yourname@okaxis"
                          />
                        </label>
                      ) : (
                        <>
                          <label>
                            Card Network
                            <select
                              value={paymentForm.cardBrand}
                              onChange={(e) => setPaymentForm({ ...paymentForm, cardBrand: e.target.value })}
                            >
                              <option value="Visa">Visa</option>
                              <option value="Mastercard">Mastercard</option>
                              <option value="RuPay">RuPay</option>
                              <option value="Amex">Amex</option>
                            </select>
                          </label>
                          <label>
                            Last 4 Digits *
                            <input
                              required
                              maxLength={4}
                              pattern="\d{4}"
                              value={paymentForm.cardLast4}
                              onChange={(e) =>
                                setPaymentForm({
                                  ...paymentForm,
                                  cardLast4: e.target.value.replace(/\D/g, "").slice(0, 4),
                                })
                              }
                              placeholder="4242"
                            />
                          </label>
                          <label>
                            Expiry (MM/YY) *
                            <input
                              required
                              maxLength={5}
                              value={paymentForm.expiry}
                              onChange={(e) => setPaymentForm({ ...paymentForm, expiry: e.target.value })}
                              placeholder="08/28"
                            />
                          </label>
                        </>
                      )}
                    </div>
                    <label className="profile-check">
                      <input
                        type="checkbox"
                        checked={paymentForm.isDefault}
                        onChange={(e) => setPaymentForm({ ...paymentForm, isDefault: e.target.checked })}
                      />
                      Set as default payment preference
                    </label>
                    <button type="submit" disabled={saving}>Save Payment Method</button>
                  </form>
                </section>
              </div>
            )}

            {activeTab === "activity" && (
              <div className="profile-stack">
                <section className="profile-panel">
                  <h3><Bell size={18} /> Recent Notifications ({activity.notifications.length})</h3>
                  {activity.notifications.length === 0 ? (
                    <p className="profile-empty-note">You’re all caught up! Order updates and price alerts appear here.</p>
                  ) : (
                    <div className="activity-list">
                      {activity.notifications.map((n) => (
                        <Link key={n.id} to={n.link} className={`activity-row ${n.unread ? "unread" : ""}`}>
                          <div>
                            <strong>{n.title}</strong>
                            <p>{n.message}</p>
                          </div>
                          <small>{formatDate(n.createdAt)}</small>
                        </Link>
                      ))}
                    </div>
                  )}
                </section>

                <section className="profile-panel">
                  <h3><Star size={18} /> My Product Reviews ({activity.reviews.length})</h3>
                  {activity.reviews.length === 0 ? (
                    <p className="profile-empty-note">You haven’t reviewed any delivered products yet.</p>
                  ) : (
                    <div className="activity-list">
                      {activity.reviews.map((r) => (
                        <article key={r._id} className="activity-review-card">
                          <div>
                            <Link to={`/product/${r.product?._id}`}>
                              <strong>{r.product?.name || "Product"}</strong>
                            </Link>
                            <span className="activity-stars">
                              {"★".repeat(r.rating)}
                              {"☆".repeat(5 - r.rating)}
                            </span>
                            {r.title && <p><strong>{r.title}</strong></p>}
                            <p>{r.comment}</p>
                          </div>
                          <button
                            type="button"
                            className="activity-del-btn"
                            onClick={() => deleteReviewFromProfile(r._id)}
                          >
                            <Trash2 size={14} /> Delete
                          </button>
                        </article>
                      ))}
                    </div>
                  )}
                </section>

                <section className="profile-panel">
                  <h3><MessageCircleQuestion size={18} /> My Product Questions ({activity.questions.length})</h3>
                  {activity.questions.length === 0 ? (
                    <p className="profile-empty-note">No questions asked yet.</p>
                  ) : (
                    <div className="activity-list">
                      {activity.questions.map((q) => (
                        <article key={q._id} className="activity-review-card">
                          <div>
                            <Link to={`/product/${q.product?._id}`}>
                              <strong>{q.product?.name || "Product"}</strong>
                            </Link>
                            <p><strong>Q:</strong> {q.question}</p>
                            {q.answer ? (
                              <p className="qa-ans-text">
                                <strong>A:</strong> {q.answer} — {q.answeredBy?.name || "Seller"}
                              </p>
                            ) : (
                              <small>Waiting for seller reply</small>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {activeTab === "support" && (
              <div className="profile-stack">
                <section className="profile-panel">
                  <div className="profile-panel-head">
                    <div>
                      <h3><LifeBuoy size={18} /> 24×7 Customer Support &amp; Help Center</h3>
                      <p>Raise a ticket for order tracking, refunds, returns, or wallet help.</p>
                    </div>
                  </div>

                  <div className="support-faq-pills">
                    <Link to="/my-orders"><HelpCircle size={14} /> Track / Cancel Orders</Link>
                    <Link to="/wishlist"><HelpCircle size={14} /> Price Drop Alerts</Link>
                    <button type="button" onClick={() => switchTab("wallet")}>
                      <HelpCircle size={14} /> Wallet &amp; SuperCoins FAQ
                    </button>
                  </div>

                  <form className="profile-form" onSubmit={submitSupportTicket}>
                    <div className="profile-form-grid">
                      <label>
                        Issue Category *
                        <select
                          value={ticketForm.category}
                          onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}
                        >
                          <option value="Order Issue">Order Issue</option>
                          <option value="Payment & Refund">Payment &amp; Refund</option>
                          <option value="Return & Replacement">Return &amp; Replacement</option>
                          <option value="Account & Wallet">Account &amp; Wallet</option>
                          <option value="General">General</option>
                        </select>
                      </label>
                      <label>
                        Related Order (Optional)
                        <select
                          value={ticketForm.orderId}
                          onChange={(e) => setTicketForm({ ...ticketForm, orderId: e.target.value })}
                        >
                          <option value="">Not linked to an order</option>
                          {myOrders.map((o) => (
                            <option key={o._id} value={o.orderId}>
                              {o.orderId} ({o.status} · {formatPrice(o.total)})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="wide">
                        Subject *
                        <input
                          required
                          minLength={4}
                          maxLength={140}
                          value={ticketForm.subject}
                          onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
                          placeholder="Brief summary of your issue"
                        />
                      </label>
                      <label className="wide">
                        Description *
                        <textarea
                          required
                          rows={3}
                          minLength={10}
                          maxLength={1500}
                          value={ticketForm.message}
                          onChange={(e) => setTicketForm({ ...ticketForm, message: e.target.value })}
                          placeholder="Share details so our support team can help you right away"
                        />
                      </label>
                    </div>
                    <button type="submit" disabled={saving}>
                      {saving ? "Submitting..." : "Submit Support Ticket"}
                    </button>
                  </form>
                </section>

                <section className="profile-panel">
                  <h3>My Support Tickets ({activity.tickets.length})</h3>
                  {activity.tickets.length === 0 ? (
                    <p className="profile-empty-note">You haven’t raised any support tickets yet.</p>
                  ) : (
                    <div className="ticket-list">
                      {activity.tickets.map((t) => (
                        <article key={t._id} className="ticket-card">
                          <div className="ticket-card-top">
                            <div>
                              <strong>{t.ticketId} · {t.subject}</strong>
                              <small>
                                {t.category}
                                {t.orderId ? ` · Order ${t.orderId}` : ""} · Opened {formatDate(t.createdAt)}
                              </small>
                            </div>
                            <span className={`ticket-status ${t.status.toLowerCase().replace(/\s+/g, "-")}`}>
                              {t.status}
                            </span>
                          </div>
                          <p>{t.message}</p>
                          {t.adminReply && (
                            <div className="ticket-admin-reply">
                              <strong>Support Team Response:</strong>
                              <p>{t.adminReply}</p>
                            </div>
                          )}
                          <button
                            type="button"
                            className="ticket-toggle-btn"
                            onClick={() => toggleTicketStatus(t.ticketId)}
                          >
                            {t.status === "Resolved" ? "Reopen Ticket" : "Mark as Resolved"}
                          </button>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {activeTab === "security" && (
              <div className="profile-stack">
                <section className="profile-panel">
                  <h3><KeyRound size={18} /> Change Password</h3>
                  <form className="profile-form" onSubmit={handlePasswordSave}>
                    <label>
                      Current Password
                      <input
                        type="password"
                        required
                        value={passwordForm.currentPassword}
                        onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                      />
                    </label>
                    <div className="profile-password-row">
                      <label>
                        New Password
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={passwordForm.newPassword}
                          onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                        />
                      </label>
                      <label>
                        Confirm New Password
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={passwordForm.confirmPassword}
                          onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                        />
                      </label>
                    </div>
                    <button type="submit" disabled={saving}>Update Password</button>
                  </form>
                </section>

                <section className="profile-panel">
                  <h3><Download size={18} /> Privacy &amp; Your Store Data</h3>
                  <p className="profile-empty-note">
                    Download a complete JSON copy of your profile, saved addresses, orders, reviews, Q&amp;A, and support tickets.
                  </p>
                  <button type="button" className="profile-add-btn" onClick={handleExportData}>
                    <Download size={15} /> Download My Data (JSON)
                  </button>
                </section>

                {user.role !== "admin" && (
                  <section className="profile-panel danger-panel">
                    <h3><ShieldAlert size={18} /> Deactivate Account</h3>
                    <p className="profile-empty-note">
                      Deactivating disables sign-in for this account. Contact an administrator if you want to reactivate later.
                    </p>
                    <form className="profile-form" onSubmit={handleDeactivateAccount}>
                      <label>
                        Confirm Current Password
                        <input
                          type="password"
                          required
                          value={deactivatePassword}
                          onChange={(e) => setDeactivatePassword(e.target.value)}
                          placeholder="Enter your password"
                        />
                      </label>
                      <button type="submit" className="danger-submit-btn" disabled={saving}>
                        Deactivate My Account
                      </button>
                    </form>
                  </section>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {addressOpen && (
        <div
          className="profile-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setAddressOpen(false);
          }}
        >
          <form className="profile-address-modal" onSubmit={saveAddress}>
            <h3>{editingAddressId ? "Edit Delivery Address" : "Add Delivery Address"}</h3>
            <div className="address-form-grid">
              <label>
                Label
                <select
                  value={addressForm.label}
                  onChange={(e) => setAddressForm({ ...addressForm, label: e.target.value })}
                >
                  <option value="Home">Home</option>
                  <option value="Work">Work</option>
                  <option value="Other">Other</option>
                </select>
              </label>
              <label>
                Full Name *
                <input
                  required
                  value={addressForm.fullName}
                  onChange={(e) => setAddressForm({ ...addressForm, fullName: e.target.value })}
                />
              </label>
              <label>
                Phone *
                <input
                  required
                  value={addressForm.phone}
                  placeholder="10-digit mobile"
                  onChange={(e) => setAddressForm({ ...addressForm, phone: e.target.value })}
                />
              </label>
              <label>
                Email
                <input
                  type="email"
                  value={addressForm.email}
                  onChange={(e) => setAddressForm({ ...addressForm, email: e.target.value })}
                />
              </label>
              <label className="wide">
                Street Address *
                <textarea
                  required
                  rows={2}
                  value={addressForm.address}
                  onChange={(e) => setAddressForm({ ...addressForm, address: e.target.value })}
                />
              </label>
              <label>
                City *
                <input
                  required
                  value={addressForm.city}
                  onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                />
              </label>
              <label>
                State *
                <input
                  required
                  value={addressForm.state}
                  onChange={(e) => setAddressForm({ ...addressForm, state: e.target.value })}
                />
              </label>
              <label>
                Pincode *
                <input
                  required
                  value={addressForm.pincode}
                  placeholder="6-digit pincode"
                  onChange={(e) => setAddressForm({ ...addressForm, pincode: e.target.value })}
                />
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={addressForm.isDefault}
                  onChange={(e) => setAddressForm({ ...addressForm, isDefault: e.target.checked })}
                />
                Set as default delivery address
              </label>
            </div>
            <div className="address-modal-actions">
              <button type="button" onClick={() => setAddressOpen(false)}>Cancel</button>
              <button type="submit" className="primary" disabled={saving}>Save address</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default Profile;
