const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Create pricing configs
  await prisma.pricingConfig.upsert({
    where: { vehicleType: 'BIKE' },
    update: {},
    create: {
      vehicleType: 'BIKE',
      baseFare: 30,
      perKmRate: 8,
      perMinuteRate: 1,
      minFare: 50,
    },
  });

  await prisma.pricingConfig.upsert({
    where: { vehicleType: 'CAR' },
    update: {},
    create: {
      vehicleType: 'CAR',
      baseFare: 60,
      perKmRate: 14,
      perMinuteRate: 2,
      minFare: 100,
    },
  });

  await prisma.pricingConfig.upsert({
    where: { vehicleType: 'TRUCK' },
    update: {},
    create: {
      vehicleType: 'TRUCK',
      baseFare: 150,
      perKmRate: 25,
      perMinuteRate: 3,
      minFare: 250,
    },
  });

  // Create sample customers
  const password = await bcrypt.hash('password123', 10);

  const customer1 = await prisma.user.upsert({
    where: { email: 'arjun@example.com' },
    update: {},
    create: {
      name: 'Arjun Sharma',
      email: 'arjun@example.com',
      phone: '+91 98765 43210',
      password,
      role: 'CUSTOMER',
    },
  });

  const customer2 = await prisma.user.upsert({
    where: { email: 'priya@example.com' },
    update: {},
    create: {
      name: 'Priya Patel',
      email: 'priya@example.com',
      phone: '+91 87654 32109',
      password,
      role: 'CUSTOMER',
    },
  });

  // Create sample drivers
  const driver1User = await prisma.user.upsert({
    where: { email: 'ravi.driver@example.com' },
    update: {},
    create: {
      name: 'Ravi Kumar',
      email: 'ravi.driver@example.com',
      phone: '+91 76543 21098',
      password,
      role: 'DRIVER',
    },
  });

  await prisma.driver.upsert({
    where: { userId: driver1User.id },
    update: {},
    create: {
      userId: driver1User.id,
      vehicleType: 'BIKE',
      vehiclePlate: 'KA 01 AB 1234',
      isAvailable: true,
      currentLat: 12.9716,
      currentLng: 77.5946,
      rating: 4.8,
      totalTrips: 234,
    },
  });

  const driver2User = await prisma.user.upsert({
    where: { email: 'suresh.driver@example.com' },
    update: {},
    create: {
      name: 'Suresh Nair',
      email: 'suresh.driver@example.com',
      phone: '+91 65432 10987',
      password,
      role: 'DRIVER',
    },
  });

  await prisma.driver.upsert({
    where: { userId: driver2User.id },
    update: {},
    create: {
      userId: driver2User.id,
      vehicleType: 'CAR',
      vehiclePlate: 'KA 02 CD 5678',
      isAvailable: true,
      currentLat: 12.9352,
      currentLng: 77.6245,
      rating: 4.6,
      totalTrips: 567,
    },
  });

  const driver3User = await prisma.user.upsert({
    where: { email: 'vijay.driver@example.com' },
    update: {},
    create: {
      name: 'Vijay Singh',
      email: 'vijay.driver@example.com',
      phone: '+91 54321 09876',
      password,
      role: 'DRIVER',
    },
  });

  await prisma.driver.upsert({
    where: { userId: driver3User.id },
    update: {},
    create: {
      userId: driver3User.id,
      vehicleType: 'TRUCK',
      vehiclePlate: 'KA 03 EF 9012',
      isAvailable: true,
      currentLat: 12.9010,
      currentLng: 77.5500,
      rating: 4.9,
      totalTrips: 123,
    },
  });

  console.log('✅ Seed complete!');
  console.log('📧 Test accounts:');
  console.log('   Customer: arjun@example.com / password123');
  console.log('   Driver:   ravi.driver@example.com / password123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
