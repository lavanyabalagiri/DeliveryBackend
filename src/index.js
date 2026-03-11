require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const { PrismaClient } = require('@prisma/client');

const authRoutes = require('./routes/auth');
const orderRoutes = require('./routes/orders');
const driverRoutes = require('./routes/drivers');
const pricingRoutes = require('./routes/pricing');

const app = express();
const server = http.createServer(app);
const prisma = new PrismaClient({
  datasourceUrl: process.env.DATABASE_URL,
});

const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:3000',
    methods: ['GET', 'POST'],
  },
});

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:3000' }));
app.use(express.json());

// Make io and prisma available in routes
app.use((req, res, next) => {
  req.io = io;
  req.prisma = prisma;
  next();
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/drivers', driverRoutes);
app.use('/api/pricing', pricingRoutes);

app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date() }));

// Socket.IO for real-time tracking
const activeDrivers = new Map(); // driverId -> socketId
const activeOrders = new Map();  // orderId -> { customerSocketId, driverSocketId }

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  socket.on('driver:register', (driverId) => {
    activeDrivers.set(driverId, socket.id);
    socket.data.driverId = driverId;
    console.log(`Driver ${driverId} registered`);
  });

  socket.on('customer:register', ({ customerId, orderId }) => {
    socket.data.customerId = customerId;
    socket.data.orderId = orderId;
    if (orderId) {
      socket.join(`order:${orderId}`);
    }
  });

  socket.on('driver:location', async ({ driverId, lat, lng, orderId }) => {
    // Update driver location in DB
    try {
      await prisma.driver.update({
        where: { id: driverId },
        data: { currentLat: lat, currentLng: lng },
      });
    } catch (e) {}

    // Broadcast to order room
    if (orderId) {
      io.to(`order:${orderId}`).emit('driver:location:update', { lat, lng, driverId });
    }
  });

  socket.on('order:status', async ({ orderId, status, message, lat, lng }) => {
    try {
      await prisma.order.update({
        where: { id: orderId },
        data: { status },
      });
      await prisma.trackingEvent.create({
        data: { orderId, status, message: message || status, lat, lng },
      });
      io.to(`order:${orderId}`).emit('order:status:update', { status, message, lat, lng, time: new Date() });
    } catch (e) {
      console.error(e);
    }
  });

  socket.on('driver:join:order', ({ orderId }) => {
    socket.join(`order:${orderId}`);
  });

  socket.on('disconnect', () => {
    if (socket.data.driverId) {
      activeDrivers.delete(socket.data.driverId);
    }
    console.log('Client disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 5001;
server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});

process.on('beforeExit', async () => {
  await prisma.$disconnect();
});
