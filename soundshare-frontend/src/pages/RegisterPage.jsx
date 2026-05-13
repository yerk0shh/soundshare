import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { api } from "../api/client";
import { notify } from "../app/store";

export default function RegisterPage() {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const dispatch = useDispatch();
  const navigate = useNavigate();

  async function submit(e) {
    e.preventDefault();
    setLoading(true);
    try {
      await api("/auth/register", {
        method: "POST",
        body: JSON.stringify({ username, email, password }),
      });
      setDone(true);
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    try {
      await api("/auth/resend-verification", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      dispatch(notify({ text: "Verification email resent!", type: "ok" }));
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  if (done) {
    return (
      <div className="authPage">
        <div className="authCard">
          <div className="authLogo">📬</div>
          <h1 className="authTitle">Check your email</h1>
          <p className="authSub">
            We sent a verification link to <strong>{email}</strong>.<br />
            Click it to activate your account, then log in.
          </p>
          <div style={{ marginTop: "20px", display: "flex", flexDirection: "column", gap: "10px" }}>
            <button className="authBtn" onClick={() => navigate("/login")}>
              Go to Login
            </button>
            <button
              className="authBtn"
              style={{ background: "transparent", color: "var(--brand)", border: "1px solid var(--brand)", marginTop: 0 }}
              onClick={resend}
            >
              Resend verification email
            </button>
          </div>
          <p className="authFooter" style={{ marginTop: "16px" }}>
            Wrong email?{" "}
            <button
              onClick={() => setDone(false)}
              style={{ background: "none", border: "none", color: "var(--brand)", cursor: "pointer", padding: 0, font: "inherit" }}
            >
              Go back
            </button>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="authPage">
      <div className="authCard">
        <div className="authLogo">🎵</div>
        <h1 className="authTitle">Create your account</h1>
        <p className="authSub">Join SoundShare and start sharing your music taste.</p>

        <form className="authForm" onSubmit={submit}>
          <div className="authField">
            <label className="authLabel">Username</label>
            <input type="text" value={username} onChange={(e) => setUsername(e.target.value)}
              placeholder="cooluser123" required minLength={3} maxLength={40} className="authInput" />
          </div>
          <div className="authField">
            <label className="authLabel">Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com" required className="authInput" />
          </div>
          <div className="authField">
            <label className="authLabel">Password</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 8 chars, letters and numbers" required minLength={8} className="authInput" />
            <p className="authHint">Must include uppercase, lowercase and a number</p>
          </div>
          <button className="authBtn" disabled={loading}>
            {loading ? "Creating account..." : "Create account"}
          </button>
        </form>

        <p className="authFooter">
          Already have an account?{" "}<Link to="/login" className="authLink">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
