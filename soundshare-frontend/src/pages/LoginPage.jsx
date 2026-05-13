import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { api } from "../api/client";
import { notify, setAuth } from "../app/store";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSent, setForgotSent] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);

  const dispatch = useDispatch();
  const navigate = useNavigate();

  async function submit(e) {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      dispatch(setAuth(data));
      dispatch(notify({ text: `Welcome back, ${data.user.username}!`, type: "ok" }));
      if (data.user.role === "ADMIN") navigate("/admin");
      else navigate("/");
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    } finally {
      setLoading(false);
    }
  }

  async function submitForgot(e) {
    e.preventDefault();
    setForgotLoading(true);
    try {
      await api("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: forgotEmail }),
      });
      setForgotSent(true);
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    } finally {
      setForgotLoading(false);
    }
  }

  if (showForgot) {
    return (
      <div className="authPage">
        <div className="authCard">
          <div className="authLogo">🔑</div>
          <h1 className="authTitle">Reset your password</h1>
          {forgotSent ? (
            <>
              <p className="authSub">
                If an account exists for <strong>{forgotEmail}</strong>, a reset link has been sent.
                Check your inbox (and spam folder).
              </p>
              <button className="authBtn" style={{ marginTop: "20px" }} onClick={() => { setShowForgot(false); setForgotSent(false); }}>
                Back to Login
              </button>
            </>
          ) : (
            <>
              <p className="authSub">Enter your email and we'll send you a reset link.</p>
              <form className="authForm" onSubmit={submitForgot}>
                <div className="authField">
                  <label className="authLabel">Email</label>
                  <input type="email" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="you@example.com" required className="authInput" />
                </div>
                <button className="authBtn" disabled={forgotLoading}>
                  {forgotLoading ? "Sending..." : "Send reset link"}
                </button>
              </form>
              <p className="authFooter">
                <button onClick={() => setShowForgot(false)}
                  style={{ background: "none", border: "none", color: "var(--brand)", cursor: "pointer", padding: 0, font: "inherit" }}>
                  ← Back to login
                </button>
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="authPage">
      <div className="authCard">
        <div className="authLogo">🎵</div>
        <h1 className="authTitle">Sign in to SoundShare</h1>
        <p className="authSub">Welcome back. Enter your credentials to continue.</p>

        <form className="authForm" onSubmit={submit}>
          <div className="authField">
            <label className="authLabel">Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com" required className="authInput" />
          </div>
          <div className="authField">
            <label className="authLabel">Password</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••" required className="authInput" />
          </div>
          <button className="authBtn" disabled={loading}>
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p className="authFooter" style={{ marginTop: "12px" }}>
          <button onClick={() => setShowForgot(true)} className="authLink"
            style={{ background: "none", border: "none", cursor: "pointer", font: "inherit", padding: 0 }}>
            Forgot password?
          </button>
        </p>
        <p className="authFooter">
          Don't have an account?{" "}<Link to="/register" className="authLink">Create one</Link>
        </p>
      </div>
    </div>
  );
}
