import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useDispatch } from "react-redux";
import { api } from "../api/client";
import { notify } from "../app/store";

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  async function submit(e) {
    e.preventDefault();
    if (newPassword !== confirm) {
      dispatch(notify({ text: "Passwords don't match", type: "error" }));
      return;
    }
    setLoading(true);
    try {
      await api("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, newPassword }),
      });
      setDone(true);
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <div className="authPage">
        <div className="authCard">
          <div className="authLogo">⚠️</div>
          <h1 className="authTitle">Invalid link</h1>
          <p className="authSub">This password reset link is invalid or has expired.</p>
          <button className="authBtn" style={{ marginTop: "20px" }} onClick={() => navigate("/login")}>
            Back to Login
          </button>
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div className="authPage">
        <div className="authCard">
          <div className="authLogo">✅</div>
          <h1 className="authTitle">Password reset!</h1>
          <p className="authSub">Your password has been updated. You can now sign in with your new password.</p>
          <button className="authBtn" style={{ marginTop: "20px" }} onClick={() => navigate("/login")}>
            Go to Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="authPage">
      <div className="authCard">
        <div className="authLogo">🔐</div>
        <h1 className="authTitle">Set new password</h1>
        <p className="authSub">Choose a strong password for your account.</p>

        <form className="authForm" onSubmit={submit}>
          <div className="authField">
            <label className="authLabel">New password</label>
            <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 8 chars, letters and numbers" required minLength={8} className="authInput" />
            <p className="authHint">Must include uppercase, lowercase and a number</p>
          </div>
          <div className="authField">
            <label className="authLabel">Confirm password</label>
            <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)}
              placeholder="Repeat your new password" required minLength={8} className="authInput" />
          </div>
          <button className="authBtn" disabled={loading}>
            {loading ? "Saving..." : "Set new password"}
          </button>
        </form>
      </div>
    </div>
  );
}
