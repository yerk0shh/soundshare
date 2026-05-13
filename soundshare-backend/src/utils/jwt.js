const jwt = require("jsonwebtoken");
const { config } = require("../config");

function signAccessToken(user) {
  return jwt.sign(
    { sub: user.id.toString(), email: user.email, role: user.role },
    config.JWT_SECRET,
    { expiresIn: `${config.JWT_ACCESS_MINUTES}m` }
  );
}

function verifyAccessToken(token) {
  return jwt.verify(token, config.JWT_SECRET);
}

module.exports = { signAccessToken, verifyAccessToken };
