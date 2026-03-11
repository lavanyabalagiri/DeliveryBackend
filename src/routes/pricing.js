const express = require('express');
const { authenticate } = require('../middleware/auth');
const { getSurgeMultiplier, getSeasonMultiplier } = require('../utils/pricing');
const router = express.Router();

router.get('/config', authenticate, async (req, res) => {
  const prisma = req.prisma;
  try {
    const configs = await prisma.pricingConfig.findMany();
    res.json(configs);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/multipliers', authenticate, (req, res) => {
  const hour = new Date().getHours();
  const month = new Date().getMonth() + 1;

  const surge = getSurgeMultiplier();
  const season = getSeasonMultiplier();

  const surgeReason =
    surge === 1.5 ? 'Peak Hour Rush' :
    surge === 1.3 ? 'Late Night' : 'Normal';

  const seasonReason =
    season === 1.4 ? 'Festival Season' :
    season === 1.2 ? 'Monsoon' :
    season === 1.1 ? 'Summer Heat' : 'Normal';

  res.json({ surge, season, surgeReason, seasonReason, hour, month });
});

module.exports = router;
