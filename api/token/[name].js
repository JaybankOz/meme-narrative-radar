// Vercel serverless function for GET /api/token/:name
// e.g. /api/token/FAKEDOG
const sample = require("../../data/sample.json");

module.exports = (req, res) => {
  const name = String(req.query?.name ?? "").toUpperCase();
  const all = [...(sample.bonding ?? []), ...(sample.rugs ?? [])];
  const token = all.find((t) => String(t.token).toUpperCase() === name);
  if (!token) return res.status(404).json({ error: "token not found", token: name });
  return res.status(200).json(token);
};
