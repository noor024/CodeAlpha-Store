import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import API from "../api/axios";
import Navbar from "../components/Navbar";
import "./Offers.css";

export default function ReturnPolicy() {
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    API.get("/return-policies")
      .then(({ data }) => setPolicies((data.policies || []).filter((p) => p.active !== false)))
      .catch(() => setError("Could not load return policies right now."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <Navbar />
      <main className="offers-page">
        <header className="offers-head">
          <h1>Return Policy</h1>
          <p>Return windows by product category.</p>
        </header>

        {loading && <p className="offers-state">Loading policies…</p>}
        {error && <p className="offers-state offers-error">{error}</p>}
        {!loading && !error && policies.length === 0 && (
          <p className="offers-state">Return policies are not published yet.</p>
        )}

        <div className="offers-grid">
          {policies.map((p) => (
            <article key={p._id} className="offer-card">
              <h2>{p.category}</h2>
              <p><strong>{p.returnWindowDays} days</strong> to return</p>
              {p.conditions && <small>{p.conditions}</small>}
            </article>
          ))}
        </div>

        <p className="offers-footer">
          Need help with a return? <Link to="/profile?tab=support">Contact support</Link>
        </p>
      </main>
    </>
  );
}
