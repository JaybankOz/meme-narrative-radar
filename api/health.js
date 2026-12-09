// Vercel serverless function for GET /api/health
module.exports = (req, res) => {
  res.status(200).json({ ok: true, stage: 4, coingecko: false, updatedAt: new Date().toISOString() });
};
