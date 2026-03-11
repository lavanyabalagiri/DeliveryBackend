const express = require('express');
const { authenticate } = require('../middleware/auth');
const { calculateCost, estimateTime, haversineDistance } = require('../utils/pricing');

const router = express.Router();

// Get price estimate
router.post('/estimate', authenticate, async (req, res) => {
  const { pickupLat, pickupLng, dropLat, dropLng, vehicleType } = req.body;
  const prisma = req.prisma;

  try {
    const pricing = await prisma.pricingConfig.findUnique({ where: { vehicleType } });
    if (!pricing) return res.status(400).json({ error: 'Invalid vehicle type' });

    const distanceKm = haversineDistance(pickupLat, pickupLng, dropLat, dropLng);
    const estimatedTime = estimateTime(distanceKm, vehicleType);

    const cost = calculateCost({
      baseFare: pricing.baseFare,
      perKmRate: pricing.perKmRate,
      perMinuteRate: pricing.perMinuteRate,
      minFare: pricing.minFare,
      distanceKm,
      timeMin: estimatedTime,
    });

    const seasonReasons = {
      1.4: '🎉 Festival Season Surge',
      1.2: '🌧️ Monsoon Surcharge',
      1.1: '☀️ Summer Demand',
      1.0: 'Normal',
    };

    const surgeReasons = {
      1.5: '🔥 Peak Hour Rush',
      1.3: '🌙 Late Night',
      1.0: 'Normal',
    };

    res.json({
      ...cost,
      distanceKm: parseFloat(distanceKm.toFixed(2)),
      estimatedTime,
      vehicleType,
      surgeReason: surgeReasons[cost.surgeMultiplier] || 'Normal',
      seasonReason: seasonReasons[cost.seasonMultiplier] || 'Normal',
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all estimates for all vehicle types
router.post('/estimate/all', authenticate, async (req, res) => {
  const { pickupLat, pickupLng, dropLat, dropLng } = req.body;
  const prisma = req.prisma;

  try {
    const pricings = await prisma.pricingConfig.findMany();
    const distanceKm = haversineDistance(pickupLat, pickupLng, dropLat, dropLng);

    const estimates = pricings.map((pricing) => {
      const estimatedTime = estimateTime(distanceKm, pricing.vehicleType);
      const cost = calculateCost({
        baseFare: pricing.baseFare,
        perKmRate: pricing.perKmRate,
        perMinuteRate: pricing.perMinuteRate,
        minFare: pricing.minFare,
        distanceKm,
        timeMin: estimatedTime,
      });
      return {
        vehicleType: pricing.vehicleType,
        estimatedTime,
        distanceKm: parseFloat(distanceKm.toFixed(2)),
        ...cost,
      };
    });

    res.json(estimates);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Create order
router.post('/', authenticate, async (req, res) => {
  const {
    pickupAddress, pickupLat, pickupLng,
    dropAddress, dropLat, dropLng,
    vehicleType, packageWeight, packageDesc,
    paymentMethod = 'CARD',
  } = req.body;
  const prisma = req.prisma;

  try {
    const pricing = await prisma.pricingConfig.findUnique({ where: { vehicleType } });
    if (!pricing) return res.status(400).json({ error: 'Invalid vehicle type' });

    const distanceKm = haversineDistance(pickupLat, pickupLng, dropLat, dropLng);
    const estimatedTime = estimateTime(distanceKm, vehicleType);
    const cost = calculateCost({
      baseFare: pricing.baseFare,
      perKmRate: pricing.perKmRate,
      perMinuteRate: pricing.perMinuteRate,
      minFare: pricing.minFare,
      distanceKm,
      timeMin: estimatedTime,
    });

    // Find nearest available driver with matching vehicle
    const driver = await prisma.driver.findFirst({
      where: { vehicleType, isAvailable: true },
      orderBy: { rating: 'desc' },
    });

    const order = await prisma.order.create({
      data: {
        customerId: req.user.id,
        driverId: driver?.id || null,
        pickupAddress, pickupLat, pickupLng,
        dropAddress, dropLat, dropLng,
        vehicleType,
        packageWeight: packageWeight ? parseFloat(packageWeight) : null,
        packageDesc,
        baseCost: cost.baseCost,
        surgeMultiplier: cost.surgeMultiplier,
        seasonMultiplier: cost.seasonMultiplier,
        totalCost: cost.totalCost,
        estimatedTime,
        estimatedDistance: parseFloat(distanceKm.toFixed(2)),
        paymentMethod,
        status: driver ? 'DRIVER_ASSIGNED' : 'PENDING',
      },
      include: { driver: { include: { user: true } }, customer: true },
    });

    // Create initial tracking event
    await prisma.trackingEvent.create({
      data: {
        orderId: order.id,
        status: 'PENDING',
        message: driver ? '🎉 Driver assigned! Getting ready to pick up your parcel.' : '🔍 Looking for available drivers...',
      },
    });

    if (driver) {
      await prisma.driver.update({ where: { id: driver.id }, data: { isAvailable: false } });
    }

    // Notify via socket
    req.io.emit('new:order', { orderId: order.id, driverId: driver?.id });

    res.status(201).json(order);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get my orders
router.get('/my', authenticate, async (req, res) => {
  const prisma = req.prisma;
  try {
    const orders = await prisma.order.findMany({
      where: { customerId: req.user.id },
      include: { driver: { include: { user: true } }, trackingEvents: { orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Get driver's orders
router.get('/driver', authenticate, async (req, res) => {
  const prisma = req.prisma;
  try {
    const driver = await prisma.driver.findUnique({ where: { userId: req.user.id } });
    if (!driver) return res.status(404).json({ error: 'Driver not found' });

    const orders = await prisma.order.findMany({
      where: { driverId: driver.id, status: { in: ['DRIVER_ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'] } },
      include: { customer: true, trackingEvents: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Get single order
router.get('/:id', authenticate, async (req, res) => {
  const prisma = req.prisma;
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: {
        driver: { include: { user: true } },
        customer: true,
        trackingEvents: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    res.json(order);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Update order status (driver)
router.patch('/:id/status', authenticate, async (req, res) => {
  const { status, message, lat, lng } = req.body;
  const prisma = req.prisma;

  const validTransitions = {
    DRIVER_ASSIGNED: ['PICKED_UP'],
    PICKED_UP: ['IN_TRANSIT'],
    IN_TRANSIT: ['DELIVERED'],
  };

  try {
    const order = await prisma.order.findUnique({ where: { id: req.params.id } });
    if (!order) return res.status(404).json({ error: 'Order not found' });

    const allowed = validTransitions[order.status] || [];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: `Cannot transition from ${order.status} to ${status}` });
    }

    const updateData = { status };
    if (status === 'PICKED_UP') updateData.pickedAt = new Date();
    if (status === 'DELIVERED') {
      updateData.deliveredAt = new Date();
      // Free up driver
      const driver = await prisma.driver.findUnique({ where: { id: order.driverId } });
      if (driver) await prisma.driver.update({ where: { id: driver.id }, data: { isAvailable: true, totalTrips: { increment: 1 } } });
    }

    const updated = await prisma.order.update({
      where: { id: req.params.id },
      data: updateData,
      include: { driver: { include: { user: true } }, customer: true },
    });

    await prisma.trackingEvent.create({
      data: { orderId: order.id, status, message: message || status, lat, lng },
    });

    req.io.to(`order:${order.id}`).emit('order:status:update', {
      status, message, lat, lng, time: new Date(),
    });

    res.json(updated);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Payment
router.post('/:id/pay', authenticate, async (req, res) => {
  const prisma = req.prisma;
  try {
    const order = await prisma.order.update({
      where: { id: req.params.id },
      data: { paymentStatus: 'PAID' },
    });
    res.json({ success: true, order });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
