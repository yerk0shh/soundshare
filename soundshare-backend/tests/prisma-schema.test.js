const fs = require("fs");
const path = require("path");

test("baseline schema contains refresh tokens and follow/social tables", () => {
  const schema = fs.readFileSync(path.join(__dirname, "..", "prisma", "schema.prisma"), "utf8");
  expect(schema).toContain("model RefreshToken");
  expect(schema).toContain("model Follow");
  expect(schema).toContain("role          String");
});
