import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Copy, Tag } from "lucide-react";
import API from "../api/axios";
import Navbar from "../components/Navbar";
import "./Offers.css";

const money = (value) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    Number(value) || 0
  );

const describe = (c) => {
  const off = c.type === "percent" ? `${c.value}% off` : `${money(c.value)} off`;
  const cap = c.type === "percent" && c.maximumDiscount ? ` (up to ${money(c.maximumDiscount)})` : "";
  const min = c.minimumSubtotal ? ` on orders above ${money(c.minimumSubtotal)}` : "";
  return `${off}${cap}${min}`;
};

export default function Offers() {
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    API.get("/orders/coupons/available")
      .then(({ data }) => setCoupons(data.coupons || []))
      .catch(() => setError("Could not load offers right now."))
      .finally(() => setLoading(false));
  }, []);

  const copyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      setCopied("");
    }
  };

  return (
    <>
      <Navbar />
      <main className="offers-page">
        <header className="offers-head">
          <h1>Offers &amp; Coupons</h1>
          <p>Copy a code and apply it at checkout.</p>
        </header>

        {loading && <p className="offers-state">Loading offers…</p>}
        {error && <p className="offers-state offers-error">{error}</p>}
        {!loading && !error && coupons.length === 0 && (
          <p className="offers-state">No active offers right now. Check back soon.</p>
        )}

        <div className="offers-grid">
          {coupons.map((c) => (
            <article key={c._id} className="offer-card">
              <div className="offer-icon"><Tag size={20} /></div>
              <h2>{describe(c)}</h2>
              <div className="offer-code-row">
                <code>{c.code}</code>
                <button type="button" onClick={() => copyCode(c.code)}>
                  <Copy size={14} /> {copied === c.code ? "Copied" : "Copy"}
                </button>
              </div>
              {c.expiresAt && (
                <small>Valid till {new Date(c.expiresAt).toLocaleDateString("en-IN")}</small>
              )}
            </article>
          ))}
        </div>

        <p className="offers-footer">
          Ready to shop? <Link to="/">Browse products</Link>
        </p>
      </main>
    </>
  );
}
