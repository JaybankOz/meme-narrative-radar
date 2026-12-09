// Vercel serverless function for GET /api/health
module.exports = (req, res) => {
  res.status(200).json({
    ok: true,
    stage: 8,
    coingecko: Boolean((process.env.COINGECKO_API_KEY ?? "").trim()),
    updatedAt: new Date().toISOString(),
  });
};
