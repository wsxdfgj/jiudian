import type { NextFunction, Response } from 'express';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { bookingDraftSchema, createBooking, createBookingSchema, payBooking, toBookingDto, validateBookingDraft } from '../services/bookingService';
import { listStayDates } from '../services/dateService';

export const publicRouter = Router();

const parseJsonArray = <T>(value: string): T[] => {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const toRoomDto = (room: {
  id: string;
  hotelId: string;
  name: string;
  bed: string;
  area: number;
  breakfast: string;
  cancelRule: string;
  capacity: number;
  baseStock: number;
  price: number;
  image: string;
}, availability?: { stock: number; price: number }) => ({
  id: room.id.replace(`${room.hotelId}-`, ''),
  name: room.name,
  bed: room.bed,
  area: room.area,
  breakfast: room.breakfast,
  cancel: room.cancelRule,
  capacity: room.capacity,
  stock: availability?.stock ?? room.baseStock,
  price: availability?.price ?? room.price,
  image: room.image,
});

const toHotelDto = (hotel: {
  id: string;
  cityId: string;
  name: string;
  area: string;
  address: string;
  stars: number;
  rating: number;
  reviewCount: number;
  tags: string;
  facilities: string;
  description: string;
  images: string;
  rooms: Array<Parameters<typeof toRoomDto>[0]>;
}) => ({
  id: hotel.id,
  city: hotel.cityId,
  name: hotel.name,
  area: hotel.area,
  address: hotel.address,
  stars: hotel.stars,
  rating: hotel.rating,
  reviewCount: hotel.reviewCount,
  tags: parseJsonArray<string>(hotel.tags),
  facilities: parseJsonArray<string>(hotel.facilities),
  description: hotel.description,
  images: parseJsonArray<string>(hotel.images),
  rooms: hotel.rooms.map((room) => toRoomDto(room)),
});

const withAvailability = async <T extends { rooms: Array<Parameters<typeof toRoomDto>[0]> }>(hotel: T, checkIn?: string, checkOut?: string) => {
  const dates = checkIn && checkOut ? listStayDates(checkIn, checkOut) : [];
  if (!dates.length) return hotel;

  const inventories = await prisma.inventory.findMany({
    where: {
      roomId: { in: hotel.rooms.map((room) => room.id) },
      date: { in: dates },
    },
  });

  const byRoom = new Map<string, typeof inventories>();
  for (const item of inventories) {
    byRoom.set(item.roomId, [...(byRoom.get(item.roomId) ?? []), item]);
  }

  return {
    ...hotel,
    rooms: hotel.rooms.map((room) => {
      const roomInventory = byRoom.get(room.id) ?? [];
      if (roomInventory.length !== dates.length) return { ...room, baseStock: 0 };
      return {
        ...room,
        baseStock: Math.min(...roomInventory.map((item) => item.stock)),
        price: Math.min(...roomInventory.map((item) => item.price)),
      };
    }),
  };
};

const handleRouteError = (error: unknown, res: Response, next: NextFunction) => {
  if (error instanceof z.ZodError) {
    res.status(400).json({ error: { message: error.issues[0]?.message ?? '请求参数错误' } });
    return;
  }

  if (error instanceof Error) {
    res.status(400).json({ error: { message: error.message } });
    return;
  }

  next(error);
};

publicRouter.get('/cities', async (_req, res, next) => {
  try {
    const cities = await prisma.city.findMany({ orderBy: { name: 'asc' } });
    res.json({ data: cities });
  } catch (error) {
    next(error);
  }
});

publicRouter.get('/hotels', async (req, res, next) => {
  try {
    const city = typeof req.query.city === 'string' ? req.query.city : undefined;
    const stars = typeof req.query.stars === 'string' ? req.query.stars.split(',').map(Number).filter(Boolean) : [];
    const minRating = typeof req.query.minRating === 'string' ? Number(req.query.minRating) : 0;
    const maxPrice = typeof req.query.maxPrice === 'string' ? Number(req.query.maxPrice) : Number.POSITIVE_INFINITY;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'recommended';
    const checkIn = typeof req.query.checkIn === 'string' ? req.query.checkIn : undefined;
    const checkOut = typeof req.query.checkOut === 'string' ? req.query.checkOut : undefined;

    const hotels = await prisma.hotel.findMany({
      where: {
        isActive: true,
        ...(city ? { OR: [{ cityId: city }, { city: { name: city } }] } : {}),
        ...(stars.length ? { stars: { in: stars } } : {}),
        rating: { gte: minRating },
      },
      include: {
        rooms: { where: { isActive: true } },
      },
    });

    const hotelsWithAvailability = await Promise.all(hotels.map((hotel) => withAvailability(hotel, checkIn, checkOut)));

    const filtered = hotelsWithAvailability
      .map(toHotelDto)
      .filter((hotel) => hotel.rooms.length > 0)
      .filter((hotel) => Math.min(...hotel.rooms.map((room) => room.price)) <= maxPrice)
      .sort((a, b) => {
        const aPrice = Math.min(...a.rooms.map((room) => room.price));
        const bPrice = Math.min(...b.rooms.map((room) => room.price));
        if (sort === 'price_asc') return aPrice - bPrice;
        if (sort === 'rating_desc') return b.rating - a.rating;
        return b.rating * 100 - a.rating * 100;
      });

    res.json({ data: filtered });
  } catch (error) {
    next(error);
  }
});

publicRouter.get('/hotels/:id', async (req, res, next) => {
  try {
    const checkIn = typeof req.query.checkIn === 'string' ? req.query.checkIn : undefined;
    const checkOut = typeof req.query.checkOut === 'string' ? req.query.checkOut : undefined;
    const hotel = await prisma.hotel.findFirst({
      where: { id: req.params.id, isActive: true },
      include: {
        rooms: { where: { isActive: true } },
      },
    });

    if (!hotel) {
      res.status(404).json({ error: { message: '酒店不存在或已下架' } });
      return;
    }

    const hotelWithAvailability = await withAvailability(hotel, checkIn, checkOut);
    res.json({ data: toHotelDto(hotelWithAvailability) });
  } catch (error) {
    next(error);
  }
});

publicRouter.post('/bookings/draft/validate', async (req, res, next) => {
  try {
    const input = bookingDraftSchema.parse(req.body);
    const result = await validateBookingDraft(input);
    res.json({
      data: {
        nights: result.nights,
        roomTotal: result.totals.roomTotal,
        serviceFee: result.totals.serviceFee,
        total: result.totals.total,
      },
    });
  } catch (error) {
    handleRouteError(error, res, next);
  }
});

publicRouter.post('/bookings', async (req, res, next) => {
  try {
    const input = createBookingSchema.parse(req.body);
    const booking = await createBooking(input);
    res.status(201).json({ data: toBookingDto(booking) });
  } catch (error) {
    handleRouteError(error, res, next);
  }
});

publicRouter.post('/payments/mock', async (req, res, next) => {
  try {
    const input = z.object({ orderNo: z.string().min(1) }).parse(req.body);
    const booking = await payBooking(input.orderNo);
    res.json({ data: toBookingDto(booking) });
  } catch (error) {
    handleRouteError(error, res, next);
  }
});

publicRouter.get('/bookings/lookup', async (req, res, next) => {
  try {
    const orderNo = typeof req.query.orderNo === 'string' ? req.query.orderNo.trim() : '';
    const phone = typeof req.query.phone === 'string' ? req.query.phone.trim() : '';

    if (!orderNo || !phone) {
      res.status(400).json({ error: { message: '请填写订单号和手机号' } });
      return;
    }

    const booking = await prisma.booking.findFirst({ where: { id: orderNo, phone } });
    if (!booking) {
      res.status(404).json({ error: { message: '没有找到对应订单' } });
      return;
    }

    res.json({ data: toBookingDto(booking) });
  } catch (error) {
    next(error);
  }
});
