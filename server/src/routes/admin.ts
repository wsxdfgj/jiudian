import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { BookingStatus, UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db';
import { canAccessHotel, requireAuth, requireRoles, signAdminToken, type AuthRequest } from '../middleware/auth';

export const adminRouter = Router();

const jsonArray = (value: unknown) => JSON.stringify(Array.isArray(value) ? value : []);
const parseArray = <T>(value: string): T[] => {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const audit = async (userId: string | undefined, action: string, target: string, detail: unknown = {}) => {
  await prisma.auditLog.create({
    data: {
      userId,
      action,
      target,
      detail: JSON.stringify(detail),
    },
  });
};

const handleError = (error: unknown, res: Parameters<Parameters<typeof adminRouter.get>[1]>[1]) => {
  if (error instanceof z.ZodError) {
    res.status(400).json({ error: { message: error.issues[0]?.message ?? '请求参数错误' } });
    return;
  }

  if (error instanceof Error) {
    res.status(400).json({ error: { message: error.message } });
    return;
  }

  res.status(500).json({ error: { message: '服务器内部错误' } });
};

const routeParam = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] ?? '' : value ?? '';

const adminHotelWhere = (req: AuthRequest) => req.user?.role === UserRole.SUPER_ADMIN ? {} : { id: req.user?.hotelId ?? '__none__' };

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
  isActive: boolean;
}) => ({
  ...hotel,
  city: hotel.cityId,
  tags: parseArray<string>(hotel.tags),
  facilities: parseArray<string>(hotel.facilities),
  images: parseArray<string>(hotel.images),
});

adminRouter.post('/auth/login', async (req, res) => {
  try {
    const input = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: input.email } });
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
      res.status(401).json({ error: { message: '邮箱或密码错误' } });
      return;
    }

    const token = signAdminToken(user);
    await audit(user.id, 'LOGIN', 'User', { email: user.email });
    res.json({
      data: {
        token,
        user: { id: user.id, email: user.email, name: user.name, role: user.role, hotelId: user.hotelId },
      },
    });
  } catch (error) {
    handleError(error, res);
  }
});

adminRouter.use(requireAuth);

adminRouter.get('/me', (req: AuthRequest, res) => {
  res.json({ data: req.user });
});

adminRouter.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    const hotelFilter = req.user?.role === UserRole.SUPER_ADMIN ? {} : { hotelId: req.user?.hotelId ?? '__none__' };
    const [bookingCount, confirmedCount, revenue, lowInventory] = await Promise.all([
      prisma.booking.count({ where: hotelFilter }),
      prisma.booking.count({ where: { ...hotelFilter, status: BookingStatus.CONFIRMED } }),
      prisma.booking.aggregate({ where: { ...hotelFilter, status: BookingStatus.CONFIRMED }, _sum: { total: true } }),
      prisma.inventory.count({ where: { stock: { lte: 1 }, room: { hotel: adminHotelWhere(req) } } }),
    ]);

    res.json({
      data: {
        bookingCount,
        confirmedCount,
        revenue: revenue._sum.total ?? 0,
        lowInventory,
      },
    });
  } catch (error) {
    handleError(error, res);
  }
});

const hotelSchema = z.object({
  cityId: z.string().min(1),
  name: z.string().min(1),
  area: z.string().min(1),
  address: z.string().min(1),
  stars: z.number().int().min(1).max(5),
  rating: z.number().min(0).max(5),
  reviewCount: z.number().int().min(0),
  tags: z.array(z.string()).default([]),
  facilities: z.array(z.string()).default([]),
  description: z.string().min(1),
  images: z.array(z.string()).default([]),
  isActive: z.boolean().optional(),
});

adminRouter.get('/hotels', async (req: AuthRequest, res) => {
  const hotels = await prisma.hotel.findMany({ where: adminHotelWhere(req), orderBy: { updatedAt: 'desc' } });
  res.json({ data: hotels.map(toHotelDto) });
});

adminRouter.post('/hotels', requireRoles(UserRole.SUPER_ADMIN), async (req: AuthRequest, res) => {
  try {
    const input = hotelSchema.parse(req.body);
    const hotel = await prisma.hotel.create({
      data: {
        id: `hotel-${Date.now()}`,
        cityId: input.cityId,
        name: input.name,
        area: input.area,
        address: input.address,
        stars: input.stars,
        rating: input.rating,
        reviewCount: input.reviewCount,
        tags: jsonArray(input.tags),
        facilities: jsonArray(input.facilities),
        description: input.description,
        images: jsonArray(input.images),
        isActive: input.isActive ?? true,
      },
    });
    await audit(req.user?.id, 'CREATE_HOTEL', 'Hotel', { hotelId: hotel.id });
    res.status(201).json({ data: toHotelDto(hotel) });
  } catch (error) {
    handleError(error, res);
  }
});

adminRouter.patch('/hotels/:id', async (req: AuthRequest, res) => {
  try {
    const hotelId = routeParam(req.params.id);
    if (!req.user || !canAccessHotel(req.user, hotelId)) {
      res.status(403).json({ error: { message: '当前账号不能操作该酒店' } });
      return;
    }

    const input = hotelSchema.partial().parse(req.body);
    const hotel = await prisma.hotel.update({
      where: { id: hotelId },
      data: {
        ...(input.cityId ? { cityId: input.cityId } : {}),
        ...(input.name ? { name: input.name } : {}),
        ...(input.area ? { area: input.area } : {}),
        ...(input.address ? { address: input.address } : {}),
        ...(input.stars !== undefined ? { stars: input.stars } : {}),
        ...(input.rating !== undefined ? { rating: input.rating } : {}),
        ...(input.reviewCount !== undefined ? { reviewCount: input.reviewCount } : {}),
        ...(input.tags ? { tags: jsonArray(input.tags) } : {}),
        ...(input.facilities ? { facilities: jsonArray(input.facilities) } : {}),
        ...(input.description ? { description: input.description } : {}),
        ...(input.images ? { images: jsonArray(input.images) } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });
    await audit(req.user?.id, 'UPDATE_HOTEL', 'Hotel', { hotelId: hotel.id });
    res.json({ data: toHotelDto(hotel) });
  } catch (error) {
    handleError(error, res);
  }
});

const roomSchema = z.object({
  name: z.string().min(1),
  bed: z.string().min(1),
  area: z.number().int().positive(),
  breakfast: z.string().min(1),
  cancelRule: z.string().min(1),
  capacity: z.number().int().positive(),
  baseStock: z.number().int().min(0),
  price: z.number().int().positive(),
  image: z.string().min(1),
  isActive: z.boolean().optional(),
});

adminRouter.get('/hotels/:id/rooms', async (req: AuthRequest, res) => {
  const hotelId = routeParam(req.params.id);
  if (!req.user || !canAccessHotel(req.user, hotelId)) {
    res.status(403).json({ error: { message: '当前账号不能查看该酒店房型' } });
    return;
  }
  const rooms = await prisma.roomType.findMany({ where: { hotelId }, orderBy: { updatedAt: 'desc' } });
  res.json({ data: rooms });
});

adminRouter.post('/hotels/:id/rooms', async (req: AuthRequest, res) => {
  try {
    const hotelId = routeParam(req.params.id);
    if (!req.user || !canAccessHotel(req.user, hotelId)) {
      res.status(403).json({ error: { message: '当前账号不能操作该酒店房型' } });
      return;
    }
    const input = roomSchema.parse(req.body);
    const room = await prisma.roomType.create({ data: { ...input, isActive: input.isActive ?? true, id: `${hotelId}-${Date.now()}`, hotelId } });
    await audit(req.user?.id, 'CREATE_ROOM', 'RoomType', { roomId: room.id });
    res.status(201).json({ data: room });
  } catch (error) {
    handleError(error, res);
  }
});

adminRouter.patch('/hotels/:id/rooms/:roomId', async (req: AuthRequest, res) => {
  try {
    const hotelId = routeParam(req.params.id);
    const roomId = routeParam(req.params.roomId);
    if (!req.user || !canAccessHotel(req.user, hotelId)) {
      res.status(403).json({ error: { message: '当前账号不能操作该酒店房型' } });
      return;
    }
    const input = roomSchema.partial().parse(req.body);
    const room = await prisma.roomType.update({ where: { id: roomId, hotelId }, data: input });
    await audit(req.user?.id, 'UPDATE_ROOM', 'RoomType', { roomId: room.id });
    res.json({ data: room });
  } catch (error) {
    handleError(error, res);
  }
});

adminRouter.get('/inventory', async (req: AuthRequest, res) => {
  const hotelId = typeof req.query.hotelId === 'string' ? req.query.hotelId : undefined;
  const roomId = typeof req.query.roomId === 'string' ? req.query.roomId : undefined;
  if (hotelId && req.user && !canAccessHotel(req.user, hotelId)) {
    res.status(403).json({ error: { message: '当前账号不能查看该酒店库存' } });
    return;
  }
  const inventory = await prisma.inventory.findMany({
    where: {
      ...(roomId ? { roomId } : {}),
      room: { hotel: hotelId ? { id: hotelId } : adminHotelWhere(req) },
    },
    include: { room: true },
    take: 200,
    orderBy: { date: 'asc' },
  });
  res.json({ data: inventory });
});

adminRouter.patch('/inventory', async (req: AuthRequest, res) => {
  try {
    const input = z.object({ roomId: z.string().min(1), date: z.string().min(1), stock: z.number().int().min(0).optional(), price: z.number().int().positive().optional() }).parse(req.body);
    const room = await prisma.roomType.findUnique({ where: { id: input.roomId } });
    if (!room || !req.user || !canAccessHotel(req.user, room.hotelId)) {
      res.status(403).json({ error: { message: '当前账号不能操作该库存' } });
      return;
    }
    const item = await prisma.inventory.update({ where: { roomId_date: { roomId: input.roomId, date: input.date } }, data: { ...(input.stock !== undefined ? { stock: input.stock } : {}), ...(input.price !== undefined ? { price: input.price } : {}) } });
    await audit(req.user?.id, 'UPDATE_INVENTORY', 'Inventory', input);
    res.json({ data: item });
  } catch (error) {
    handleError(error, res);
  }
});

adminRouter.get('/bookings', async (req: AuthRequest, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const hotelId = typeof req.query.hotelId === 'string' ? req.query.hotelId : undefined;
  const phone = typeof req.query.phone === 'string' ? req.query.phone : undefined;
  if (hotelId && req.user && !canAccessHotel(req.user, hotelId)) {
    res.status(403).json({ error: { message: '当前账号不能查看该酒店订单' } });
    return;
  }
  const bookings = await prisma.booking.findMany({
    where: {
      ...(status ? { status: status as BookingStatus } : {}),
      ...(phone ? { phone: { contains: phone } } : {}),
      ...(hotelId ? { hotelId } : req.user?.role === UserRole.SUPER_ADMIN ? {} : { hotelId: req.user?.hotelId ?? '__none__' }),
    },
    include: { hotel: true, room: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ data: bookings });
});

adminRouter.patch('/bookings/:id/status', async (req: AuthRequest, res) => {
  try {
    const bookingId = routeParam(req.params.id);
    const input = z.object({ status: z.nativeEnum(BookingStatus) }).parse(req.body);
    const existing = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!existing || !req.user || !canAccessHotel(req.user, existing.hotelId)) {
      res.status(403).json({ error: { message: '当前账号不能操作该订单' } });
      return;
    }
    const booking = await prisma.booking.update({ where: { id: bookingId }, data: { status: input.status } });
    await audit(req.user?.id, 'UPDATE_BOOKING_STATUS', 'Booking', { id: bookingId, status: input.status });
    res.json({ data: booking });
  } catch (error) {
    handleError(error, res);
  }
});

adminRouter.get('/users', requireRoles(UserRole.SUPER_ADMIN), async (_req, res) => {
  const users = await prisma.user.findMany({ select: { id: true, email: true, name: true, role: true, hotelId: true, createdAt: true, updatedAt: true }, orderBy: { createdAt: 'desc' } });
  res.json({ data: users });
});

adminRouter.post('/users', requireRoles(UserRole.SUPER_ADMIN), async (req: AuthRequest, res) => {
  try {
    const input = z.object({ email: z.string().email(), name: z.string().min(1), password: z.string().min(8), role: z.nativeEnum(UserRole), hotelId: z.string().nullable().optional() }).parse(req.body);
    const user = await prisma.user.create({ data: { email: input.email, name: input.name, passwordHash: await bcrypt.hash(input.password, 10), role: input.role, hotelId: input.hotelId ?? null } });
    await audit(req.user?.id, 'CREATE_USER', 'User', { userId: user.id });
    res.status(201).json({ data: { id: user.id, email: user.email, name: user.name, role: user.role, hotelId: user.hotelId } });
  } catch (error) {
    handleError(error, res);
  }
});

adminRouter.patch('/users/:id', requireRoles(UserRole.SUPER_ADMIN), async (req: AuthRequest, res) => {
  try {
    const userId = routeParam(req.params.id);
    const input = z.object({ email: z.string().email().optional(), name: z.string().min(1).optional(), password: z.string().min(8).optional(), role: z.nativeEnum(UserRole).optional(), hotelId: z.string().nullable().optional() }).parse(req.body);
    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.email ? { email: input.email } : {}),
        ...(input.name ? { name: input.name } : {}),
        ...(input.password ? { passwordHash: await bcrypt.hash(input.password, 10) } : {}),
        ...(input.role ? { role: input.role } : {}),
        ...(input.hotelId !== undefined ? { hotelId: input.hotelId } : {}),
      },
    });
    await audit(req.user?.id, 'UPDATE_USER', 'User', { userId: user.id });
    res.json({ data: { id: user.id, email: user.email, name: user.name, role: user.role, hotelId: user.hotelId } });
  } catch (error) {
    handleError(error, res);
  }
});

adminRouter.get('/audit-logs', requireRoles(UserRole.SUPER_ADMIN), async (_req, res) => {
  const logs = await prisma.auditLog.findMany({ include: { user: { select: { email: true, name: true } } }, orderBy: { createdAt: 'desc' }, take: 200 });
  res.json({ data: logs });
});
