function serializeBigInt(value) {
  return JSON.parse(JSON.stringify(value, (_key, item) => (typeof item === "bigint" ? Number(item) : item)));
}

function toBigIntId(id, label = "id") {
  if (!/^\d+$/.test(String(id))) {
    const error = new Error(`Invalid ${label}`);
    error.status = 400;
    throw error;
  }
  return BigInt(id);
}

module.exports = { serializeBigInt, toBigIntId };
