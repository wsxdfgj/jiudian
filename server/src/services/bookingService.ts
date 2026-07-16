import { BookingStatus, PaymentMethod, type Booking } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db';
import { listStayDates, toDateString } from './dateService';
import { assertInventoryAvailable, decrementInventoryForStay } from './inventoryService';
import { calculateTotals } from './pricingService';

export const bookingDraftSchema = z.object({
  hotelId: z.string().min(1),
  roomId: z.string().min(1),
  criteria: z.object({
    city: z.string().min(1),
    checkIn: z.string().min(1),
    checkOut: z.string().min(1),
    guests: z.number().int().positive(),
    rooms: z.number().int().positive(),
  }),
});

export const guestSchema = z.object({
  contactName: z.string().trim().min(1, '请填写联系人姓名'),
  phone: z.string().regex(/^1\d{10}$/, '请填写11位手机号'),
  guestNames: z.array(z.string().trim().min(1, '请填写入住人姓名')).min(1),
  note: z.string().optional().default(''),
});

export const createBookingSchema = bookingDraftSchema.extend({
  guest: guestSchema,
  payment: z.enum(['wechat', 'alipay', 'card']),
  payNow: z.boolean().optional().default(true),
});

const paymentMap: Record<'wechat' | 'alipay' | 'card', PaymentMethod> = {
  wechat: PaymentMethod.WECHAT,
  alipay: PaymentMethod.ALIPAY,
  card: PaymentMethod.CARD,
};

const statusText = (status: BookingStatus) => {
  if (status === BookingStatus.PENDING_PAYMENT) return '待支付';
  if (status === BookingStatus.CONFIRMED) return '预订成功';
  return '已取消';
};

const paymentText = (payment: PaymentMethod) => {
  if (payment === PaymentMethod.WECHAT) return 'wechat';
  if (payment === PaymentMethod.ALIPAY) return 'alipay';
  return 'card';
};

export const generateOrderNo = () => `QL${toDateString(new Date()).replaceAll('-', '')}${Math.floor(100000 + Math.random() * 900000)}`;

export const validateBookingDraft = async (input: z.infer<typeof bookingDraftSchema>) => {
  const dates = listStayDates(input.criteria.checkIn, input.criteria.checkOut);
  if (!dates.length) {
    throw new Error('退房日期必须晚于入住日期');
  }

  const roomId = input.roomId.includes('-') ? input.roomId : `${input.hotelId}-${input.roomId}`;
  const room = await prisma.roomType.findFirst({
    where: {
      id: roomId,
      hotelId: input.hotelId,
      isActive: true,
      hotel: { isActive: true },
    },
    include: { hotel: true },
  });

  if (!room) {
    throw new Error('房型不存在或已下架');
  }

  if (input.criteria.guests > room.capacity * input.criteria.rooms) {
    throw new Error(`最多入住 ${room.capacity * input.criteria.rooms} 人`);
  }

  const inventories = await assertInventoryAvailable(room.id, input.criteria.checkIn, input.criteria.checkOut, input.criteria.rooms);
  const totals = calculateTotals(inventories, input.criteria.rooms);

  return {
    room,
    hotel: room.hotel,
    nights: dates.length,
    totals,
  };
};

export const createBooking = async (input: z.infer<typeof createBookingSchema>) => {
  const validated = await validateBookingDraft(input);
  const status = input.payNow ? BookingStatus.CONFIRMED : BookingStatus.PENDING_PAYMENT;

  if (status === BookingStatus.CONFIRMED) {
    await decrementInventoryForStay(validated.room.id, input.criteria.checkIn, input.criteria.checkOut, input.criteria.rooms);
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const id = generateOrderNo();
    try {
      return prisma.booking.create({
        data: {
          id,
          hotelId: input.hotelId,
          roomId: validated.room.id,
          checkIn: input.criteria.checkIn,
          checkOut: input.criteria.checkOut,
          guests: input.criteria.guests,
          rooms: input.criteria.rooms,
          contactName: input.guest.contactName,
          phone: input.guest.phone,
          guestNames: JSON.stringify(input.guest.guestNames),
          note: input.guest.note ?? '',
          paymentMethod: paymentMap[input.payment],
          status,
          roomTotal: validated.totals.roomTotal,
          serviceFee: validated.totals.serviceFee,
          total: validated.totals.total,
        },
      });
    } catch (error: unknown) {
      if (attempt === 4) throw error;
    }
  }

  throw new Error('订单号生成失败');
};

export const payBooking = async (orderNo: string) => {
  const booking = await prisma.booking.findUnique({ where: { id: orderNo } });
  if (!booking) throw new Error('订单不存在');
  if (booking.status === BookingStatus.CONFIRMED) return booking;
  if (booking.status === BookingStatus.CANCELLED) throw new Error('已取消订单不能支付');

  await decrementInventoryForStay(booking.roomId, booking.checkIn, booking.checkOut, booking.rooms);

  return prisma.booking.update({
    where: { id: orderNo },
    data: { status: BookingStatus.CONFIRMED },
  });
};

export const toBookingDto = (booking: Booking) => ({
  id: booking.id,
  hotelId: booking.hotelId,
  roomId: booking.roomId.replace(`${booking.hotelId}-`, ''),
  criteria: {
    city: '',
    checkIn: booking.checkIn,
    checkOut: booking.checkOut,
    guests: booking.guests,
    rooms: booking.rooms,
  },
  guest: {
    contactName: booking.contactName,
    phone: booking.phone,
    guestNames: JSON.parse(booking.guestNames) as string[],
    note: booking.note,
  },
  payment: paymentText(booking.paymentMethod),
  status: statusText(booking.status),
  roomTotal: booking.roomTotal,
  serviceFee: booking.serviceFee,
  total: booking.total,
  createdAt: booking.createdAt.toISOString(),
});
