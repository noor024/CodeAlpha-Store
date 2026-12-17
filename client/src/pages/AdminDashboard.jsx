import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Package,
  ShoppingBag,
  IndianRupee,
  RefreshCw,
  Plus,
  Pencil,
  Trash2,
  Search,
  X,
  Boxes,
  CheckCircle,
  XCircle,
  FileDown,
  Eye,
  MapPin,
  UserRound,
  CreditCard,
  Truck,
} from "lucide-react";

import API from "../api/axios";
import Navbar from "../components/Navbar";
import ImagePicker from "../components/ImagePicker";
import {
  formatSpecsText,
  formatVariantsText,
  parseLines,
  parseSpecsText,
  parseVariantsText,
} from "../utils/productFormHelpers";
import "./AdminDashboard.css";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

const emptyProduct = {
  name: "",
  description: "",
  price: "",
  originalPrice: "",
  category: "",
  brand: "",
  sku: "",
  image: "",
  galleryImagesText: "",
  highlightsText: "",
  variantsText: "",
  specsText: "",
  stock: "",
  rating: "0",
  isFeatured: false,
};

const CURRENT_YEAR = new Date().getFullYear();

function AdminDashboard() {
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);

  // Customer Management states
  const [customers, setCustomers] = useState([]);
  const [customerLoading, setCustomerLoading] = useState(true);
  const [customerError, setCustomerError] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState(null);

  const [loading, setLoading] = useState(true);
  const [productLoading, setProductLoading] = useState(true);
  const [error, setError] = useState("");
  const [productError, setProductError] = useState("");

  const [updating, setUpdating] = useState("");
  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState("thisYear");

  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("All");
  const [orderDateFilter, setOrderDateFilter] = useState("All");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [productForm, setProductForm] = useState(emptyProduct);
  const [savingProduct, setSavingProduct] = useState(false);

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderTracking, setOrderTracking] = useState({ carrier: "", trackingNumber: "" });

  // Fetch Orders
  const fetchOrders = async () => {
    try {
      const response = await API.get("/orders/admin/all");
      setOrders(response.data.orders || []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load orders.");
    } finally {
      setLoading(false);
    }
  };

  // Fetch Products
  const fetchProducts = async () => {
    try {
      setProductLoading(true);
      setProductError("");

      const response = await API.get("/products");
      setProducts(response.data.products || []);
    } catch (err) {
      setProductError(
        err.response?.data?.message || "Unable to load products."
      );
    } finally {
      setProductLoading(false);
    }
  };

  // Fetch Customers
  const fetchCustomers = async () => {
    try {
      setCustomerLoading(true);
      setCustomerError("");

      const response = await API.get("/auth/customers");
      setCustomers(response.data.customers || []);
    } catch (err) {
      setCustomerError(
        err.response?.data?.message || "Unable to load customers."
      );
    } finally {
      setCustomerLoading(false);
    }
  };

  useEffect(() => {
    Promise.resolve().then(() => {
      fetchOrders();
      fetchProducts();
      fetchCustomers();
    });
  }, []);

  // Update Order Status
  const updateStatus = async (orderId, status) => {
    try {
      setUpdating(orderId);

      const response = await API.put(
        `/orders/admin/${orderId}/status`,
        { status }
      );

      setOrders((previous) =>
        previous.map((order) =>
          order.orderId === orderId ? response.data.order : order
        )
      );

      // Customer spending depends on order status, so refresh its summary too.
      try {
        const customerResponse = await API.get("/auth/customers");
        const refreshedCustomers = customerResponse.data.customers || [];
        setCustomers(refreshedCustomers);
        setSelectedCustomer((previous) =>
          previous
            ? refreshedCustomers.find(
                (customer) => customer._id === previous._id
              ) || previous
            : previous
        );
      } catch {
        // Keep the successful order update even if customer stats fail to refresh.
      }

      setSelectedOrder((previous) =>
        previous?.orderId === orderId ? response.data.order : previous
      );
    } catch (err) {
      alert(err.response?.data?.message || "Unable to update order status.");
      fetchOrders();
    } finally {
      setUpdating("");
    }
  };

  // Export Orders CSV
  const exportOrdersToCSV = () => {
    if (orders.length === 0) {
      alert("There are no orders to export.");
      return;
    }

    const escapeCSV = (value) => {
      let text = String(value ?? "");

      if (/^[=+@\\-\\t\\r]/.test(text)) {
        text = `'${text}`;
      }

      return `"${text.replace(/"/g, '""')}"`;
    };

    const headers = [
      "Order ID",
      "Customer Name",
      "Customer Email",
      "Order Date",
      "Amount (INR)",
      "Payment Method",
      "Status",
    ];

    const rows = orders.map((order) => [
      order.orderId || order._id || "",
      order.customer?.fullName || "Customer",
      order.customer?.email || order.user?.email || "",
      order.createdAt
        ? new Date(order.createdAt).toLocaleString("en-IN")
        : "",
      Number(order.total || 0).toFixed(2),
      order.paymentMethod || "",
      order.status || "",
    ]);

    const csvContent = [
      headers.map(escapeCSV).join(","),
      ...rows.map((row) => row.map(escapeCSV).join(",")),
    ].join("\r\n");

    const blob = new Blob(["\uFEFF", csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const timestamp = new Date().toISOString().slice(0, 10);

    link.href = downloadUrl;
    link.download = `ecommerce-orders-${timestamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(downloadUrl);
  };

  // Product Form Functions
  const openAddForm = () => {
    setEditingId(null);
    setProductForm(emptyProduct);
    setShowForm(true);
  };

  const openEditForm = (product) => {
    setEditingId(product._id);

    setProductForm({
      name: product.name || "",
      description: product.description || "",
      price: String(product.price ?? ""),
      originalPrice: String(product.originalPrice || ""),
      category: product.category || "",
      brand: product.brand || "",
      sku: product.sku || "",
      image: product.image || "",
      galleryImagesText: (product.images || []).join("\n"),
      highlightsText: (product.highlights || []).join("\n"),
      variantsText: formatVariantsText(product.variants),
      specsText: formatSpecsText(product.specifications),
      stock: String(product.stock ?? 0),
      rating: String(product.rating ?? 0),
      isFeatured: Boolean(product.isFeatured),
    });

    setShowForm(true);
  };

  const handleProductChange = (event) => {
    const { name, value, type, checked } = event.target;

    setProductForm((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const saveProduct = async (event) => {
    event.preventDefault();

    if (
      !productForm.name.trim() ||
      !productForm.description.trim() ||
      !productForm.category.trim() ||
      productForm.price === "" ||
      productForm.stock === ""
    ) {
      alert("Please fill all required product fields.");
      return;
    }

    const price = Number(productForm.price);
    const originalPrice = Number(productForm.originalPrice) || 0;
    const stock = Number(productForm.stock);
    const rating = Number(productForm.rating);

    if (
      !Number.isFinite(price) ||
      !Number.isInteger(stock) ||
      !Number.isFinite(rating) ||
      price < 0 ||
      stock < 0 ||
      rating < 0 ||
      rating > 5
    ) {
      alert("Enter a valid price, stock and rating (0 to 5).");
      return;
    }

    const payload = {
      name: productForm.name.trim(),
      description: productForm.description.trim(),
      category: productForm.category.trim(),
      brand: productForm.brand.trim(),
      sku: productForm.sku.trim(),
      image: productForm.image,
      images: parseLines(productForm.galleryImagesText),
      highlights: parseLines(productForm.highlightsText),
      variants: parseVariantsText(productForm.variantsText),
      specifications: parseSpecsText(productForm.specsText),
      isFeatured: Boolean(productForm.isFeatured),
      price,
      originalPrice,
      stock,
      rating,
    };

    try {
      setSavingProduct(true);

      if (editingId) {
        await API.put(`/products/${editingId}`, payload);
        alert("Product updated successfully!");
      } else {
        await API.post("/products", payload);
        alert("Product added successfully!");
      }

      setShowForm(false);
      setEditingId(null);
      setProductForm(emptyProduct);

      await fetchProducts();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to save product.");
    } finally {
      setSavingProduct(false);
    }
  };

  const deleteProduct = async (productId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this product?"
    );

    if (!confirmed) return;

    try {
      await API.delete(`/products/${productId}`);

      setProducts((previous) =>
        previous.filter((product) => product._id !== productId)
      );

      alert("Product deleted successfully!");
    } catch (err) {
      alert(err.response?.data?.message || "Unable to delete product.");
    }
  };

  // Dashboard Analytics
  const totalOrders = orders.length;

  const totalRevenue = orders
    .filter((order) => order.status !== "Cancelled")
    .reduce((total, order) => total + Number(order.total || 0), 0);

  const pendingOrders = orders.filter(
    (order) => order.status === "Placed"
  ).length;

  const deliveredOrders = orders.filter(
    (order) => order.status === "Delivered"
  ).length;

  const cancelledOrders = orders.filter(
    (order) => order.status === "Cancelled"
  ).length;

  const totalProducts = products.length;
  const lowStockProducts = products.filter(
    (product) =>
      Number(product.stock) > 0 && Number(product.stock) <= 5
  ).length;
  const outOfStockProducts = products.filter(
    (product) => Number(product.stock) === 0
  ).length;

  // Customer Analytics
  const totalCustomerOrders = customers.reduce(
    (sum, customer) => sum + Number(customer.totalOrders || 0),
    0
  );

  const totalCustomerSpending = customers.reduce(
    (sum, customer) => sum + Number(customer.totalSpent || 0),
    0
  );

  // Chart Analytics
  const buildChartData = () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let startDate = new Date(today);
    let endDate = new Date(today);
    let groupByMonth = false;

    if (dateRange === "last7Days") {
      startDate.setDate(today.getDate() - 6);
    } else if (dateRange === "last30Days") {
      startDate.setDate(today.getDate() - 29);
    } else if (dateRange === "thisYear") {
      startDate = new Date(today.getFullYear(), 0, 1);
      endDate = new Date(today.getFullYear(), 11, 31);
      groupByMonth = true;
    }

    endDate.setHours(23, 59, 59, 999);

    const buckets = [];

    if (groupByMonth) {
      const monthNames = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
      ];

      monthNames.forEach((label, index) => {
        buckets.push({
          key: `${today.getFullYear()}-${index}`,
          label,
          revenue: 0,
          orders: 0,
        });
      });
    } else {
      const cursor = new Date(startDate);

      while (cursor <= today) {
        const key = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;

        buckets.push({
          key,
          label: cursor.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
          }),
          revenue: 0,
          orders: 0,
        });

        cursor.setDate(cursor.getDate() + 1);
      }
    }

    const bucketMap = new Map(
      buckets.map((bucket) => [bucket.key, bucket])
    );

    orders.forEach((order) => {
      if (!order.createdAt) return;

      const orderDate = new Date(order.createdAt);

      if (
        Number.isNaN(orderDate.getTime()) ||
        orderDate < startDate ||
        orderDate > endDate
      ) {
        return;
      }

      const key = groupByMonth
        ? `${orderDate.getFullYear()}-${orderDate.getMonth()}`
        : `${orderDate.getFullYear()}-${orderDate.getMonth()}-${orderDate.getDate()}`;

      const bucket = bucketMap.get(key);
      if (!bucket) return;

      bucket.orders += 1;

      if (order.status !== "Cancelled") {
        bucket.revenue += Number(order.total || 0);
      }
    });

    return buckets;
  };

  const chartData = buildChartData();

  const dateRangeLabel = {
    today: "Today",
    last7Days: "Last 7 Days",
    last30Days: "Last 30 Days",
    thisYear: `This Year (${CURRENT_YEAR})`,
  }[dateRange];

  // Product Search
  const filteredProducts = products.filter((product) => {
    const query = search.toLowerCase();

    return (
      product.name?.toLowerCase().includes(query) ||
      product.category?.toLowerCase().includes(query)
    );
  });

  // Customer Search
  const filteredCustomers = customers.filter((customer) => {
    const query = customerSearch.trim().toLowerCase();

    return (
      customer.name?.toLowerCase().includes(query) ||
      customer.email?.toLowerCase().includes(query)
    );
  });

  // Customer Details Helpers
  const getCustomerOrders = (customer) => {
    if (!customer) return [];

    return orders.filter((order) => {
      const orderUserId =
        typeof order.user === "object" && order.user !== null
          ? order.user._id
          : order.user;

      const matchesUser =
        orderUserId && String(orderUserId) === String(customer._id);

      const orderEmail =
        order.customer?.email || order.user?.email || "";

      const matchesEmail =
        orderEmail.toLowerCase() === String(customer.email || "").toLowerCase();

      return matchesUser || matchesEmail;
    });
  };

  const selectedCustomerOrders = selectedCustomer
    ? getCustomerOrders(selectedCustomer)
    : [];

  // Order Search and Filters
  const filteredOrders = orders.filter((order) => {
    const query = orderSearch.trim().toLowerCase();

    const customerName = order.customer?.fullName || "";
    const customerEmail =
      order.customer?.email || order.user?.email || "";
    const orderId = order.orderId || order._id || "";

    const matchesSearch =
      customerName.toLowerCase().includes(query) ||
      customerEmail.toLowerCase().includes(query) ||
      String(orderId).toLowerCase().includes(query);

    const matchesStatus =
      orderStatusFilter === "All" ||
      order.status === orderStatusFilter;

    let matchesDate = true;

    if (orderDateFilter !== "All") {
      if (!order.createdAt) {
        matchesDate = false;
      } else {
        const orderDate = new Date(order.createdAt);
        const today = new Date();

        today.setHours(0, 0, 0, 0);

        if (Number.isNaN(orderDate.getTime())) {
          matchesDate = false;
        } else if (orderDateFilter === "Today") {
          const tomorrow = new Date(today);
          tomorrow.setDate(tomorrow.getDate() + 1);

          matchesDate = orderDate >= today && orderDate < tomorrow;
        } else if (orderDateFilter === "Last 7 Days") {
          const start = new Date(today);
          start.setDate(start.getDate() - 6);
          matchesDate = orderDate >= start;
        } else if (orderDateFilter === "Last 30 Days") {
          const start = new Date(today);
          start.setDate(start.getDate() - 29);
          matchesDate = orderDate >= start;
        } else if (orderDateFilter === "This Year") {
          matchesDate =
            orderDate.getFullYear() === today.getFullYear();
        }
      }
    }

    return matchesSearch && matchesStatus && matchesDate;
  });

  const resetOrderFilters = () => {
    setOrderSearch("");
    setOrderStatusFilter("All");
    setOrderDateFilter("All");
  };

  const formatCurrency = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN")}`;

  const formatDate = (date) =>
    date
      ? new Date(date).toLocaleString("en-IN", {
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "N/A";

  const getStatusClass = (status) =>
    `admin-status ${String(status || "").toLowerCase()}`;

  return (
    <div className="admin-dashboard">
      <Navbar />

      <main className="admin-container">
        <div className="admin-heading">
          <div>
            <span className="admin-tag">ADMIN PANEL</span>
            <h1>Dashboard</h1>
            <p>Manage your store orders, products and customers.</p>
          </div>

          <div className="admin-heading-actions">
            <button
              className="admin-refresh"
              onClick={() => {
                setError("");
                setLoading(true);
                fetchOrders();
                fetchProducts();
                fetchCustomers();
              }}
              disabled={loading || productLoading || customerLoading}
            >
              <RefreshCw
                size={17}
                className={
                  loading || productLoading || customerLoading
                    ? "admin-refresh-icon"
                    : ""
                }
              />
              Refresh Data
            </button>
            <Link className="admin-refresh admin-tools-link" to="/admin/tools">
              Returns · Reviews · Coupons
            </Link>
          </div>
        </div>

        {/* Analytics Cards */}
        <div className="admin-stats">
          <div className="admin-stat-card">
            <div className="admin-stat-icon green">
              <IndianRupee />
            </div>
            <div>
              <span>Total Revenue</span>
              <h2>{formatCurrency(totalRevenue)}</h2>
            </div>
          </div>

          <div className="admin-stat-card">
            <div className="admin-stat-icon purple">
              <ShoppingBag />
            </div>
            <div>
              <span>Total Orders</span>
              <h2>{totalOrders}</h2>
            </div>
          </div>

          <div className="admin-stat-card">
            <div className="admin-stat-icon orange">
              <Package />
            </div>
            <div>
              <span>Pending Orders</span>
              <h2>{pendingOrders}</h2>
            </div>
          </div>

          <div className="admin-stat-card">
            <div className="admin-stat-icon blue">
              <CheckCircle />
            </div>
            <div>
              <span>Delivered Orders</span>
              <h2>{deliveredOrders}</h2>
            </div>
          </div>

          <div className="admin-stat-card">
            <div className="admin-stat-icon purple">
              <Boxes />
            </div>
            <div>
              <span>Total Products</span>
              <h2>{totalProducts}</h2>
            </div>
          </div>

          <div className="admin-stat-card">
            <div className="admin-stat-icon orange">
              <XCircle />
            </div>
            <div>
              <span>Cancelled Orders</span>
              <h2>{cancelledOrders}</h2>
            </div>
          </div>
        </div>

        {/* Analytics Date Filter */}
        <div className="admin-chart-toolbar">
          <div>
            <h2>Sales Analytics</h2>
            <p>Filter revenue and order trends by date.</p>
          </div>

          <select
            className="admin-date-filter"
            value={dateRange}
            onChange={(event) => setDateRange(event.target.value)}
          >
            <option value="today">Today</option>
            <option value="last7Days">Last 7 Days</option>
            <option value="last30Days">Last 30 Days</option>
            <option value="thisYear">This Year</option>
          </select>
        </div>

        {/* Charts */}
        <section className="admin-chart-grid">
          <div className="admin-chart-card">
            <div className="admin-chart-heading">
              <div>
                <h2>Monthly Revenue</h2>
                <p>Revenue generated · {dateRangeLabel}</p>
              </div>
            </div>

            <div className="admin-chart-container">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    interval={dateRange === "last30Days" ? 4 : 0}
                  />
                  <YAxis
                    tickFormatter={(value) =>
                      `₹${Number(value).toLocaleString("en-IN")}`
                    }
                    width={78}
                  />
                  <Tooltip
                    formatter={(value) => [
                      formatCurrency(value),
                      "Revenue",
                    ]}
                  />
                  <Legend />
                  <Bar
                    dataKey="revenue"
                    name="Revenue"
                    fill="#16a34a"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="admin-chart-card">
            <div className="admin-chart-heading">
              <div>
                <h2>Monthly Orders</h2>
                <p>Orders received · {dateRangeLabel}</p>
              </div>
            </div>

            <div className="admin-chart-container">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={chartData}
                  margin={{ top: 10, right: 16, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    interval={dateRange === "last30Days" ? 4 : 0}
                  />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="orders"
                    name="Orders"
                    stroke="#2563eb"
                    strokeWidth={3}
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        {/* Manage Products */}
        <section className="admin-orders-section admin-products-section">
          <div className="admin-section-heading">
            <div>
              <h2>Manage Products</h2>
              <p>
                Add, edit, delete and manage store inventory.
              </p>
              <div className="admin-inventory-alerts" aria-label="Inventory alerts">
                <span className="admin-inventory-alert low">
                  Low stock: {lowStockProducts}
                </span>
                <span className="admin-inventory-alert out">
                  Out of stock: {outOfStockProducts}
                </span>
              </div>
            </div>

            <button className="admin-add-button" onClick={openAddForm}>
              <Plus size={17} />
              Add Product
            </button>
          </div>

          <div className="admin-product-search">
            <Search size={19} />
            <input
              type="text"
              placeholder="Search by product name or category..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {search && (
              <button
                type="button"
                className="admin-search-clear"
                onClick={() => setSearch("")}
                aria-label="Clear product search"
              >
                <X size={16} />
              </button>
            )}
          </div>

          {productError ? (
            <div className="admin-message admin-error">{productError}</div>
          ) : productLoading ? (
            <div className="admin-message">Loading products...</div>
          ) : filteredProducts.length === 0 ? (
            <div className="admin-message">No products found.</div>
          ) : (
            <div className="admin-table-wrapper">
              <table className="admin-orders-table admin-products-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Stock</th>
                    <th>Rating</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredProducts.map((product) => (
                    <tr key={product._id}>
                      <td>
                        <div className="admin-product-info">
                          <img
                            src={product.image || "/product-placeholder.svg"}
                            alt={product.name}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = "/product-placeholder.svg";
                            }}
                          />
                          <div>
                            <strong>{product.name}</strong>
                            {product.brand && <small style={{ display: "block", color: "#667085" }}>{product.brand}</small>}
                          </div>
                        </div>
                      </td>

                      <td>{product.category}</td>
                      <td className="admin-amount">
                        {formatCurrency(product.price)}
                      </td>

                      <td>
                        <span
                          className={
                            Number(product.stock) === 0
                              ? "admin-stock out"
                              : Number(product.stock) <= 5
                              ? "admin-stock low"
                              : "admin-stock"
                          }
                        >
                          {product.stock}
                        </span>
                      </td>

                      <td>⭐ {product.rating || 0}</td>

                      <td>
                        <div className="admin-product-actions">
                          <button
                            className="admin-edit-button"
                            onClick={() => openEditForm(product)}
                            title="Edit Product"
                          >
                            <Pencil size={16} />
                          </button>

                          <button
                            className="admin-delete-button"
                            onClick={() => deleteProduct(product._id)}
                            title="Delete Product"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Product Form */}
        {showForm && (
          <div className="admin-modal-overlay">
            <div className="admin-product-modal">
              <div className="admin-modal-heading">
                <div>
                  <h2>{editingId ? "Edit Product" : "Add New Product"}</h2>
                  <p>Enter product details below.</p>
                </div>

                <button
                  className="admin-modal-close"
                  onClick={() => setShowForm(false)}
                  disabled={savingProduct}
                >
                  <X />
                </button>
              </div>

              <form onSubmit={saveProduct}>
                <label>Product Name *</label>
                <input
                  name="name"
                  value={productForm.name}
                  onChange={handleProductChange}
                  placeholder="Enter product name"
                  required
                />

                <label>Description *</label>
                <textarea
                  name="description"
                  value={productForm.description}
                  onChange={handleProductChange}
                  placeholder="Enter product description"
                  required
                />

                <div className="admin-form-grid">
                  <div>
                    <label>Selling Price (₹) *</label>
                    <input
                      type="number"
                      name="price"
                      min="0"
                      step="0.01"
                      value={productForm.price}
                      onChange={handleProductChange}
                      required
                    />
                  </div>

                  <div>
                    <label>Original MRP (₹)</label>
                    <input
                      type="number"
                      name="originalPrice"
                      min="0"
                      step="0.01"
                      value={productForm.originalPrice}
                      onChange={handleProductChange}
                      placeholder="Optional"
                    />
                  </div>

                  <div>
                    <label>Stock *</label>
                    <input
                      type="number"
                      name="stock"
                      min="0"
                      step="1"
                      value={productForm.stock}
                      onChange={handleProductChange}
                      required
                    />
                  </div>

                  <div>
                    <label>Category *</label>
                    <input
                      name="category"
                      value={productForm.category}
                      onChange={handleProductChange}
                      placeholder="Electronics"
                      required
                    />
                  </div>

                  <div>
                    <label>Brand</label>
                    <input
                      name="brand"
                      value={productForm.brand}
                      onChange={handleProductChange}
                      placeholder="Optional"
                    />
                  </div>

                  <div>
                    <label>SKU</label>
                    <input
                      name="sku"
                      value={productForm.sku}
                      onChange={handleProductChange}
                      placeholder="Optional"
                    />
                  </div>

                  <div>
                    <label>Rating (0–5)</label>
                    <input
                      type="number"
                      name="rating"
                      min="0"
                      max="5"
                      step="0.1"
                      value={productForm.rating}
                      onChange={handleProductChange}
                    />
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 8, paddingTop: 22 }}>
                    <input
                      id="admin-prod-featured"
                      type="checkbox"
                      name="isFeatured"
                      checked={productForm.isFeatured}
                      onChange={handleProductChange}
                      style={{ width: "auto", margin: 0 }}
                    />
                    <label htmlFor="admin-prod-featured" style={{ margin: 0 }}>Featured / Deal Item</label>
                  </div>
                </div>

                <ImagePicker value={productForm.image} onChange={(image) => setProductForm((previous) => ({ ...previous, image }))} />

                <label>Additional Gallery Image URLs (one per line)</label>
                <textarea
                  name="galleryImagesText"
                  rows={2}
                  value={productForm.galleryImagesText}
                  onChange={handleProductChange}
                  placeholder="https://..."
                />

                <label>Key Highlights (one per line)</label>
                <textarea
                  name="highlightsText"
                  rows={2}
                  value={productForm.highlightsText}
                  onChange={handleProductChange}
                  placeholder="Fast charging&#10;1-year warranty"
                />

                <label>Variants (Name: Option1, Option2 per line)</label>
                <textarea
                  name="variantsText"
                  rows={2}
                  value={productForm.variantsText}
                  onChange={handleProductChange}
                  placeholder="Size: S, M, L"
                />

                <label>Specifications (Key: Value per line)</label>
                <textarea
                  name="specsText"
                  rows={2}
                  value={productForm.specsText}
                  onChange={handleProductChange}
                  placeholder="Material: Aluminum&#10;Weight: 200g"
                />

                <div className="admin-modal-actions">
                  <button
                    type="button"
                    className="admin-cancel-button"
                    onClick={() => setShowForm(false)}
                    disabled={savingProduct}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="admin-add-button"
                    disabled={savingProduct}
                  >
                    {savingProduct
                      ? "Saving..."
                      : editingId
                      ? "Update Product"
                      : "Save Product"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Customer Management */}
        <section className="admin-orders-section admin-customers-section">
          <div className="admin-section-heading">
            <div>
              <h2>Customer Management</h2>
              <p>View registered customers and their purchase activity.</p>
            </div>

            <span>{customers.length} Customers</span>
          </div>

          <div className="admin-customer-summary">
            <div className="admin-customer-summary-card">
              <span>Registered Customers</span>
              <strong>{customers.length}</strong>
              <small>Total customer accounts</small>
            </div>

            <div className="admin-customer-summary-card">
              <span>Customer Orders</span>
              <strong>{totalCustomerOrders}</strong>
              <small>Orders placed by customers</small>
            </div>

            <div className="admin-customer-summary-card">
              <span>Customer Spending</span>
              <strong>{formatCurrency(totalCustomerSpending)}</strong>
              <small>Excluding cancelled orders</small>
            </div>
          </div>

          <div className="admin-product-search">
            <Search size={19} />
            <input
              type="text"
              placeholder="Search customer by name or email..."
              value={customerSearch}
              onChange={(event) => setCustomerSearch(event.target.value)}
            />
            {customerSearch && (
              <button
                type="button"
                className="admin-search-clear"
                onClick={() => setCustomerSearch("")}
                aria-label="Clear customer search"
              >
                <X size={16} />
              </button>
            )}
          </div>

          {customerLoading ? (
            <div className="admin-message">Loading customers...</div>
          ) : customerError ? (
            <div className="admin-message admin-error">{customerError}</div>
          ) : filteredCustomers.length === 0 ? (
            <div className="admin-message">
              {customers.length === 0
                ? "No registered customers found."
                : "No customers match your search."}
            </div>
          ) : (
            <div className="admin-table-wrapper">
              <table className="admin-orders-table admin-customer-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Email Address</th>
                    <th>Registration Date</th>
                    <th>Total Orders</th>
                    <th>Total Spending</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredCustomers.map((customer) => (
                    <tr
                      key={customer._id}
                      className="admin-customer-clickable-row"
                      tabIndex={0}
                      role="button"
                      onClick={() => setSelectedCustomer(customer)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedCustomer(customer);
                        }
                      }}
                      title="Click to view customer details"
                    >
                      <td>
                        <div className="admin-customer-name">
                          <div className="admin-customer-avatar">
                            {customer.name?.charAt(0)?.toUpperCase() || "U"}
                          </div>
                          <strong>
                            {customer.name || "Unknown Customer"}
                          </strong>
                        </div>
                      </td>

                      <td>{customer.email || "N/A"}</td>

                      <td>
                        {customer.createdAt
                          ? new Date(customer.createdAt).toLocaleDateString(
                              "en-IN",
                              {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              }
                            )
                          : "N/A"}
                      </td>

                      <td>
                        <span className="admin-customer-orders">
                          {customer.totalOrders || 0}
                        </span>
                      </td>

                      <td className="admin-customer-spending">
                        {formatCurrency(customer.totalSpent)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="admin-customer-note">
            Note: Cancelled orders are excluded from customer total spending.
          </p>
        </section>

        {/* Manage Orders */}
        <section className="admin-orders-section">
          <div className="admin-section-heading">
            <div>
              <h2>Manage Orders</h2>
              <p>View customer orders and update their status.</p>
            </div>

            <div className="admin-section-actions">
              <span className="admin-section-count">{orders.length} Orders</span>

              <button
                type="button"
                className="admin-add-button"
                onClick={exportOrdersToCSV}
                disabled={loading || orders.length === 0}
              >
                <FileDown size={17} />
                Export CSV
              </button>
            </div>
          </div>

          <div className="admin-order-filters">
            <div
              className="admin-product-search"
              style={{ margin: 0, minWidth: 0 }}
            >
              <Search size={19} />
              <input
                type="text"
                placeholder="Search customer, email or order ID..."
                value={orderSearch}
                onChange={(event) => setOrderSearch(event.target.value)}
              />
              {orderSearch && (
                <button
                  type="button"
                  className="admin-search-clear"
                  onClick={() => setOrderSearch("")}
                  aria-label="Clear order search"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            <select
              className="admin-date-filter"
              value={orderStatusFilter}
              onChange={(event) =>
                setOrderStatusFilter(event.target.value)
              }
            >
              <option value="All">All Statuses</option>
              <option value="Placed">Placed</option>
              <option value="Processing">Processing</option>
              <option value="Shipped">Shipped</option>
              <option value="Delivered">Delivered</option>
              <option value="Cancelled">Cancelled</option>
            </select>

            <select
              className="admin-date-filter"
              value={orderDateFilter}
              onChange={(event) =>
                setOrderDateFilter(event.target.value)
              }
            >
              <option value="All">All Dates</option>
              <option value="Today">Today</option>
              <option value="Last 7 Days">Last 7 Days</option>
              <option value="Last 30 Days">Last 30 Days</option>
              <option value="This Year">This Year</option>
            </select>

            <button
              type="button"
              className="admin-cancel-button"
              onClick={resetOrderFilters}
            >
              Reset
            </button>
          </div>

          <p className="admin-filter-result">
            Showing {filteredOrders.length} of {orders.length} orders
          </p>

          {loading ? (
            <div className="admin-message">Loading orders...</div>
          ) : error ? (
            <div className="admin-message admin-error">{error}</div>
          ) : orders.length === 0 ? (
            <div className="admin-message">No orders found.</div>
          ) : filteredOrders.length === 0 ? (
            <div className="admin-message">
              No orders match your search or filters.
            </div>
          ) : (
            <div className="admin-table-wrapper">
              <table className="admin-orders-table">
                <thead>
                  <tr>
                    <th>Order ID</th>
                    <th>Customer</th>
                    <th>Date</th>
                    <th>Amount</th>
                    <th>Payment</th>
                    <th>Status</th>
                    <th>Update Status</th>
                    <th>Details</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredOrders.map((order) => (
                    <tr key={order._id}>
                      <td>
                        <strong>{order.orderId}</strong>
                      </td>

                      <td>
                        <strong>
                          {order.customer?.fullName || "Customer"}
                        </strong>
                        <small>
                          {order.customer?.email ||
                            order.user?.email ||
                            "No email"}
                        </small>
                      </td>

                      <td>
                        {order.createdAt
                          ? new Date(order.createdAt).toLocaleDateString(
                              "en-IN"
                            )
                          : "N/A"}
                      </td>

                      <td className="admin-amount">
                        {formatCurrency(order.total)}
                      </td>

                      <td>{order.paymentMethod || "N/A"}</td>

                      <td>
                        <span className={getStatusClass(order.status)}>
                          {order.status}
                        </span>
                      </td>

                      <td>
                        <select
                          value={order.status}
                          disabled={updating === order.orderId}
                          onChange={(event) =>
                            updateStatus(order.orderId, event.target.value)
                          }
                        >
                          <option value="Placed">Placed</option>
                          <option value="Processing">Processing</option>
                          <option value="Shipped">Shipped</option>
                          <option value="Delivered">Delivered</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>

                        {updating === order.orderId && (
                          <small>Updating...</small>
                        )}
                      </td>

                      <td>
                        <button
                          type="button"
                          className="admin-view-details-button"
                          onClick={() => {
                            setSelectedOrder(order);
                            setOrderTracking({
                              carrier: order.tracking?.carrier || "",
                              trackingNumber: order.tracking?.trackingNumber || "",
                            });
                          }}
                          title="View Order Details"
                        >
                          <Eye size={16} />
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* Customer Details Modal */}
      {selectedCustomer && (
        <div
          className="admin-modal-overlay customer-details-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedCustomer(null);
            }
          }}
        >
          <div
            className="admin-customer-details-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-details-title"
          >
            <div className="admin-customer-details-header">
              <div className="admin-customer-profile">
                <div className="admin-customer-profile-avatar">
                  {selectedCustomer.name?.charAt(0)?.toUpperCase() || "U"}
                </div>
                <div>
                  <span className="admin-tag">CUSTOMER PROFILE</span>
                  <h2 id="customer-details-title">
                    {selectedCustomer.name || "Unknown Customer"}
                  </h2>
                  <p>{selectedCustomer.email || "No email available"}</p>
                </div>
              </div>

              <button
                type="button"
                className="admin-modal-close"
                onClick={() => setSelectedCustomer(null)}
                aria-label="Close customer details"
              >
                <X />
              </button>
            </div>

            <div className="admin-customer-details-body">
              <div className="admin-customer-detail-stats">
                <div>
                  <span>Total Orders</span>
                  <strong>{selectedCustomer.totalOrders || 0}</strong>
                </div>
                <div>
                  <span>Total Spending</span>
                  <strong>{formatCurrency(selectedCustomer.totalSpent)}</strong>
                </div>
                <div>
                  <span>Registration Date</span>
                  <strong>
                    {selectedCustomer.createdAt
                      ? new Date(selectedCustomer.createdAt).toLocaleDateString(
                          "en-IN",
                          { day: "2-digit", month: "short", year: "numeric" }
                        )
                      : "N/A"}
                  </strong>
                </div>
              </div>

              <div className="admin-details-section">
                <h3>
                  <ShoppingBag size={19} />
                  Customer Order History ({selectedCustomerOrders.length})
                </h3>

                {loading ? (
                  <div className="admin-message">Loading customer orders...</div>
                ) : error ? (
                  <div className="admin-message admin-error">{error}</div>
                ) : selectedCustomerOrders.length === 0 ? (
                  <div className="admin-message">
                    This customer has not placed any orders yet.
                  </div>
                ) : (
                  <div className="admin-table-wrapper admin-customer-history-wrapper">
                    <table className="admin-orders-table admin-customer-history-table">
                      <thead>
                        <tr>
                          <th>Order ID</th>
                          <th>Date</th>
                          <th>Amount</th>
                          <th>Payment</th>
                          <th>Status</th>
                          <th>Update Status</th>
                          <th>Details</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedCustomerOrders
                          .slice()
                          .sort(
                            (a, b) =>
                              new Date(b.createdAt || 0) -
                              new Date(a.createdAt || 0)
                          )
                          .map((order) => (
                            <tr key={order._id}>
                              <td>
                                <strong>{order.orderId || order._id}</strong>
                              </td>
                              <td>
                                {order.createdAt
                                  ? new Date(order.createdAt).toLocaleDateString(
                                      "en-IN",
                                      {
                                        day: "2-digit",
                                        month: "short",
                                        year: "numeric",
                                      }
                                    )
                                  : "N/A"}
                              </td>
                              <td className="admin-amount">
                                {formatCurrency(order.total)}
                              </td>
                              <td>{order.paymentMethod || "N/A"}</td>
                              <td>
                                <span className={getStatusClass(order.status)}>
                                  {order.status || "N/A"}
                                </span>
                              </td>
                              <td>
                                <select
                                  value={order.status}
                                  disabled={updating === order.orderId}
                                  onChange={(event) =>
                                    updateStatus(order.orderId, event.target.value)
                                  }
                                  aria-label={`Update status for order ${order.orderId}`}
                                >
                                  <option value="Placed">Placed</option>
                                  <option value="Processing">Processing</option>
                                  <option value="Shipped">Shipped</option>
                                  <option value="Delivered">Delivered</option>
                                  <option value="Cancelled">Cancelled</option>
                                </select>
                                {updating === order.orderId && <small>Updating...</small>}
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="admin-view-details-button"
                                  onClick={() => setSelectedOrder(order)}
                                  title={`View details for ${order.orderId}`}
                                >
                                  <Eye size={16} />
                                  View
                                </button>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <p className="admin-customer-note">
                  Total spending excludes cancelled orders. Cancelled orders
                  remain visible in the order history.
                </p>
              </div>
            </div>

            <div className="admin-order-details-footer">
              <button
                type="button"
                className="admin-cancel-button"
                onClick={() => setSelectedCustomer(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Order Details Modal */}
      {selectedOrder && (
        <div
          className="admin-modal-overlay order-details-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedOrder(null);
            }
          }}
        >
          <div
            className="admin-order-details-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-details-title"
          >
            <div className="admin-order-details-header">
              <div>
                <span className="admin-tag">ORDER INFORMATION</span>
                <h2 id="order-details-title">Order Details</h2>
                <p>{selectedOrder.orderId}</p>
              </div>

              <button
                type="button"
                className="admin-modal-close"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close order details"
              >
                <X />
              </button>
            </div>

            <div className="admin-order-details-body">
              <div className="admin-details-summary">
                <div>
                  <span>Order Date</span>
                  <strong>{formatDate(selectedOrder.createdAt)}</strong>
                </div>

                <div>
                  <span>Order Status</span>
                  <strong>
                    <span className={getStatusClass(selectedOrder.status)}>
                      {selectedOrder.status}
                    </span>
                  </strong>
                </div>

                <div>
                  <span>Order Total</span>
                  <strong className="admin-details-total">
                    {formatCurrency(selectedOrder.total)}
                  </strong>
                </div>
              </div>

              <div className="admin-details-section">
                <h3>
                  <UserRound size={19} />
                  Customer Information
                </h3>

                <div className="admin-details-info-grid">
                  <div>
                    <span>Full Name</span>
                    <strong>
                      {selectedOrder.customer?.fullName || "N/A"}
                    </strong>
                  </div>

                  <div>
                    <span>Email Address</span>
                    <strong>
                      {selectedOrder.customer?.email ||
                        selectedOrder.user?.email ||
                        "N/A"}
                    </strong>
                  </div>

                  <div>
                    <span>Phone Number</span>
                    <strong>
                      {selectedOrder.customer?.phone || "N/A"}
                    </strong>
                  </div>

                  <div>
                    <span>Customer Account</span>
                    <strong>
                      {selectedOrder.user?.name || "Registered Customer"}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="admin-details-section">
                <h3>
                  <MapPin size={19} />
                  Delivery Address
                </h3>

                <div className="admin-delivery-address">
                  <strong>
                    {selectedOrder.customer?.fullName || "Customer"}
                  </strong>

                  <p>{selectedOrder.customer?.address || "N/A"}</p>

                  <p>
                    {[
                      selectedOrder.customer?.city,
                      selectedOrder.customer?.state,
                      selectedOrder.customer?.pincode,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>

                  <p>
                    Phone: {selectedOrder.customer?.phone || "N/A"}
                  </p>
                </div>
              </div>

              <div className="admin-details-section">
                <h3>
                  <ShoppingBag size={19} />
                  Ordered Products
                </h3>

                <div className="admin-details-products">
                  {selectedOrder.items?.length > 0 ? (
                    selectedOrder.items.map((item, index) => (
                      <div
                        className="admin-details-product"
                        key={item._id || `${item.name}-${index}`}
                      >
                        <img
                          src={item.image || "/product-placeholder.svg"}
                          alt={item.name || "Product"}
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = "/product-placeholder.svg";
                          }}
                        />

                        <div className="admin-details-product-info">
                          <strong>{item.name}</strong>
                          <span>
                            Quantity: {item.quantity}
                            {item.variant ? ` · ${item.variant}` : ""}
                          </span>
                          <span>
                            Unit Price: {formatCurrency(item.price)}
                          </span>
                        </div>

                        <strong className="admin-details-product-total">
                          {formatCurrency(
                            Number(item.price || 0) *
                              Number(item.quantity || 0)
                          )}
                        </strong>
                      </div>
                    ))
                  ) : (
                    <p>No product information available.</p>
                  )}
                </div>
              </div>

              <div className="admin-details-section">
                <h3>
                  <CreditCard size={19} />
                  Payment Summary
                </h3>

                <div className="admin-payment-summary">
                  <div>
                    <span>Subtotal</span>
                    <strong>{formatCurrency(selectedOrder.subtotal)}</strong>
                  </div>

                  {Number(selectedOrder.discount) > 0 && (
                    <div>
                      <span>Discount ({selectedOrder.couponCode})</span>
                      <strong style={{ color: "#15803d" }}>−{formatCurrency(selectedOrder.discount)}</strong>
                    </div>
                  )}

                  <div>
                    <span>Shipping ({selectedOrder.shippingMethod || "Standard"})</span>
                    <strong>{Number(selectedOrder.shipping) > 0 ? formatCurrency(selectedOrder.shipping) : "FREE"}</strong>
                  </div>

                  <div className="admin-payment-total">
                    <span>Total Amount</span>
                    <strong>{formatCurrency(selectedOrder.total)}</strong>
                  </div>

                  <div>
                    <span>Payment Method</span>
                    <strong>
                      {selectedOrder.paymentMethod || "N/A"}
                    </strong>
                    <small>Payment status: {selectedOrder.paymentStatus === "Paid" ? "Successful" : selectedOrder.paymentStatus || "Pending"}</small>
                  </div>
                </div>
              </div>

              <div className="admin-details-section">
                <h3>
                  <Truck size={19} />
                  Shipment Tracking
                </h3>
                <form
                  style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      const { data } = await API.put(`/orders/admin/${selectedOrder.orderId}/tracking`, orderTracking);
                      setOrders((prev) => prev.map((o) => (o.orderId === selectedOrder.orderId ? data.order : o)));
                      setSelectedOrder(data.order);
                      alert("Shipment tracking saved.");
                    } catch (err) {
                      alert(err.response?.data?.message || "Unable to update tracking.");
                    }
                  }}
                >
                  <input
                    placeholder="Carrier (e.g. Delhivery)"
                    value={orderTracking.carrier}
                    onChange={(e) => setOrderTracking({ ...orderTracking, carrier: e.target.value })}
                    style={{ flex: 1, minWidth: 140, padding: "8px 10px", border: "1px solid #d0d5dd", borderRadius: 7 }}
                  />
                  <input
                    placeholder="Tracking number"
                    value={orderTracking.trackingNumber}
                    onChange={(e) => setOrderTracking({ ...orderTracking, trackingNumber: e.target.value })}
                    style={{ flex: 1, minWidth: 160, padding: "8px 10px", border: "1px solid #d0d5dd", borderRadius: 7 }}
                  />
                  <button type="submit" className="admin-add-button">Save Tracking</button>
                </form>
              </div>

              <div className="admin-details-section">
                <h3>
                  <Truck size={19} />
                  Order Status
                </h3>

                <div className="admin-details-status-row">
                  <span className={getStatusClass(selectedOrder.status)}>
                    {selectedOrder.status}
                  </span>

                  <span className="admin-details-status-note">
                    Update the status for this order
                  </span>
                  <select
                    value={selectedOrder.status}
                    disabled={updating === selectedOrder.orderId}
                    onChange={(event) =>
                      updateStatus(selectedOrder.orderId, event.target.value)
                    }
                    aria-label={`Update status for order ${selectedOrder.orderId}`}
                  >
                    <option value="Placed">Placed</option>
                    <option value="Processing">Processing</option>
                    <option value="Shipped">Shipped</option>
                    <option value="Delivered">Delivered</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                  {updating === selectedOrder.orderId && (
                    <span className="admin-details-status-note">Saving...</span>
                  )}
                </div>
              </div>
            </div>

            <div className="admin-order-details-footer">
              <button
                type="button"
                className="admin-cancel-button"
                onClick={() => setSelectedOrder(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminDashboard;
