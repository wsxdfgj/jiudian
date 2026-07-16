import type { Booking, City, Draft, GuestInfo, Hotel, PaymentMethod } from '../types';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api';

type ApiEnvelope<T> = { data: T };

type BookingTotals = {
  nights: number;
  roomTotal: number;
  serviceFee: number;
  total: number;
};

const request = async <T>(path: string, options: RequestInit = {}) => {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });

  const payload = (await response.json().catch(() => ({}))) as { data?: T; error?: { message?: string } };
  if (!response.ok) {
    throw new Error(payload.error?.message ?? '请求失败，请稍后重试');
  }

  return payload.data as T;
};

export const api = {
  cities: () => request<City[]>('/cities'),
  hotels: (query: { city?: string; stars?: number[]; minRating?: number; maxPrice?: number; sort?: string; checkIn?: string; checkOut?: string }) => {
    const params = new URLSearchParams();
    if (query.city) params.set('city', query.city);
    if (query.stars?.length) params.set('stars', query.stars.join(','));
    if (query.minRating) params.set('minRating', String(query.minRating));
    if (query.maxPrice) params.set('maxPrice', String(query.maxPrice));
    if (query.sort) params.set('sort', query.sort);
    if (query.checkIn) params.set('checkIn', query.checkIn);
    if (query.checkOut) params.set('checkOut', query.checkOut);
    return request<Hotel[]>(`/hotels?${params.toString()}`);
  },
  hotel: (id: string, query?: { checkIn?: string; checkOut?: string }) => {
    const params = new URLSearchParams();
    if (query?.checkIn) params.set('checkIn', query.checkIn);
    if (query?.checkOut) params.set('checkOut', query.checkOut);
    const suffix = params.toString() ? `?${params.toString()}` : '';
    return request<Hotel>(`/hotels/${encodeURIComponent(id)}${suffix}`);
  },
  validateBooking: (draft: Draft) => request<BookingTotals>('/bookings/draft/validate', {
    method: 'POST',
    body: JSON.stringify(draft),
  }),
  createBooking: (draft: Draft, guest: GuestInfo, payment: PaymentMethod) => request<Booking>('/bookings', {
    method: 'POST',
    body: JSON.stringify({ ...draft, guest, payment, payNow: true }),
  }),
  lookupBooking: (orderNo: string, phone: string) => {
    const params = new URLSearchParams({ orderNo, phone });
    return request<Booking>(`/bookings/lookup?${params.toString()}`);
  },
};

export type { ApiEnvelope, BookingTotals };
