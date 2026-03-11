/**
 * Calculate surge & season multipliers
 * Surge: Based on current hour (rush hours) and demand
 * Season: Based on month (festival seasons, monsoon, etc.)
 */

function getSurgeMultiplier() {
  const hour = new Date().getHours();
  // Peak hours: 8-10 AM, 6-9 PM
  if ((hour >= 8 && hour <= 10) || (hour >= 18 && hour <= 21)) {
    return 1.5;
  }
  // Late night
  if (hour >= 23 || hour <= 5) {
    return 1.3;
  }
  return 1.0;
}

function getSeasonMultiplier() {
  const month = new Date().getMonth() + 1; // 1-12
  // Monsoon in India (Jun-Sep) - harder delivery
  if (month >= 6 && month <= 9) return 1.2;
  // Festival season (Oct-Nov: Diwali, Dussehra)
  if (month === 10 || month === 11) return 1.4;
  // Summer peak demand (Apr-May)
  if (month === 4 || month === 5) return 1.1;
  return 1.0;
}

function calculateCost({ baseFare, perKmRate, perMinuteRate, minFare, distanceKm, timeMin }) {
  const surgeMultiplier = getSurgeMultiplier();
  const seasonMultiplier = getSeasonMultiplier();
  
  const rawCost = baseFare + (perKmRate * distanceKm) + (perMinuteRate * timeMin);
  const adjustedCost = rawCost * surgeMultiplier * seasonMultiplier;
  const totalCost = Math.max(adjustedCost, minFare);

  return {
    baseCost: parseFloat(rawCost.toFixed(2)),
    surgeMultiplier,
    seasonMultiplier,
    totalCost: parseFloat(totalCost.toFixed(2)),
  };
}

function estimateTime(distanceKm, vehicleType) {
  // Average speeds: Bike 25kmh city, Car 20kmh, Truck 15kmh (traffic)
  const speeds = { BIKE: 25, CAR: 20, TRUCK: 15 };
  const speed = speeds[vehicleType] || 20;
  const travelMin = (distanceKm / speed) * 60;
  const pickupMin = 5; // avg pickup wait
  return Math.ceil(travelMin + pickupMin);
}

function haversineDistance(lat1, lng1, lat2, lng2) {
  const R = 6371; // Earth radius km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

module.exports = { getSurgeMultiplier, getSeasonMultiplier, calculateCost, estimateTime, haversineDistance };
