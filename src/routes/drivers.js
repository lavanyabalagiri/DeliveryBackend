const express = require('express');
const { authenticate } = require('../middleware/auth');
const router = express.Router();

// Get all available drivers
router.get('/available', authenticate, async (req, res) => {
  const prisma = req.prisma;
  const { vehicleType } = req.query;
  try {
    const where = { isAvailable: true };
    if (vehicleType) where.vehicleType = vehicleType;
    const drivers = await prisma.driver.findMany({
      where,
      include: { user: { select: { name: true, phone: true } } },
    });
    res.json(drivers);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Update driver availability
router.patch('/availability', authenticate, async (req, res) => {
  const { isAvailable } = req.body;
  const prisma = req.prisma;
  try {
    const driver = await prisma.driver.update({
      where: { userId: req.user.id },
      data: { isAvailable },
    });
    res.json(driver);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Update driver location
router.patch('/location', authenticate, async (req, res) => {
  const { lat, lng } = req.body;
  const prisma = req.prisma;
  try {
    const driver = await prisma.driver.update({
      where: { userId: req.user.id },
      data: { currentLat: lat, currentLng: lng },
    });
    res.json(driver);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
