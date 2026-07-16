import { prisma } from '../db';
import { listStayDates } from './dateService';

export const getRoomInventoryForStay = async (roomId: string, checkIn: string, checkOut: string) => {
  const dates = listStayDates(checkIn, checkOut);
  if (!dates.length) return [];

  return prisma.inventory.findMany({
    where: {
      roomId,
      date: { in: dates },
    },
    orderBy: { date: 'asc' },
  });
};

export const assertInventoryAvailable = async (roomId: string, checkIn: string, checkOut: string, rooms: number) => {
  const dates = listStayDates(checkIn, checkOut);
  if (!dates.length) {
    throw new Error('退房日期必须晚于入住日期');
  }

  const inventories = await getRoomInventoryForStay(roomId, checkIn, checkOut);
  if (inventories.length !== dates.length) {
    throw new Error('所选日期暂无可订库存');
  }

  const insufficient = inventories.find((item) => item.stock < rooms);
  if (insufficient) {
    throw new Error(`${insufficient.date} 房型余量不足`);
  }

  return inventories;
};

export const decrementInventoryForStay = async (roomId: string, checkIn: string, checkOut: string, rooms: number) => {
  const dates = listStayDates(checkIn, checkOut);

  for (const date of dates) {
    const result = await prisma.inventory.updateMany({
      where: {
        roomId,
        date,
        stock: { gte: rooms },
      },
      data: {
        stock: { decrement: rooms },
      },
    });

    if (result.count !== 1) {
      throw new Error(`${date} 房型余量不足`);
    }
  }
};
