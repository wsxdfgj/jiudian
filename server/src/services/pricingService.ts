import type { Inventory } from '@prisma/client';

export const calculateTotals = (inventories: Inventory[], rooms: number) => {
  const roomTotal = inventories.reduce((sum, item) => sum + item.price * rooms, 0);
  const serviceFee = Math.round(roomTotal * 0.06);
  return {
    roomTotal,
    serviceFee,
    total: roomTotal + serviceFee,
  };
};
