const nodemailer = require("nodemailer");
const { config } = require("../config");

let transporter = null;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: false,
      requireTLS: false,
      tls: {
        rejectUnauthorized: false,
        ciphers: "SSLv3",
      },
      auth: {
        user: config.SMTP_USER,
        pass: config.SMTP_PASS,
      },
    });
  }
  return transporter;
}

const templates = {
  verify: (payload) => ({
    subject: "Verify your SoundShare email",
    html: `
      <h2>Welcome to SoundShare!</h2>
      <p>Click the link below to verify your email address:</p>
      <a href="${config.APP_URL}/api/auth/verify-email?token=${payload.token}">Verify Email</a>
      <p>This link expires in 24 hours.</p>
    `,
  }),
  reset: (payload) => ({
    subject: "Reset your SoundShare password",
    html: `
      <h2>Password Reset</h2>
      <p>Click the link below to reset your password:</p>
      <a href="${config.APP_URL}/reset-password?token=${payload.token}">Reset Password</a>
      <p>This link expires in 1 hour. If you didn't request this, ignore this email.</p>
    `,
  }),
  welcome: (payload) => ({
    subject: "Welcome to SoundShare 🎵",
    html: `
      <h2>You're in, ${payload.username}!</h2>
      <p>Your email has been verified. Start discovering music with your friends.</p>
      <a href="${config.APP_URL}">Open SoundShare</a>
    `,
  }),
  weekly_recap: (payload) => ({
    subject: "Your Weekly SoundShare Recap 🎶",
    html: `
      <h2>Your week in music, ${payload.username}!</h2>
      <p>You played <strong>${payload.totalPlays}</strong> tracks this week.</p>
      <h3>Top Tracks</h3>
      <ul>${(payload.topTracks || []).map((t) => `<li>${t.title} by ${t.artist} (${t.count} plays)</li>`).join("")}</ul>
      <h3>Top Artists</h3>
      <ul>${(payload.topArtists || []).map((a) => `<li>${a.artist} (${a.count} plays)</li>`).join("")}</ul>
    `,
  }),
};

async function sendEmail(type, payload) {
  const t = transporter || getTransporter();
  const template = templates[type];
  if (!template) throw new Error(`Unknown email template: ${type}`);
  const { subject, html } = template(payload);
  await t.sendMail({
    from: config.SMTP_FROM || `"SoundShare" <noreply@soundshare.app>`,
    to: payload.to,
    subject,
    html,
  });
}

module.exports = { sendEmail };
