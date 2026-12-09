// Vercel serverless function for GET /api/snapshot
// Serves the same sample snapshot as the Node backend in Stage 4.
const sample = require("../data/sample.json");

module.exports = (req, res) => {
  res.status(200).json({ ...sample, cached: false });
};
