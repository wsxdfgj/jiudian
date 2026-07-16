const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api';
const TOKEN_KEY = 'jiudian-admin-token';

type LoginResponse = {
  token: string;
  user: AdminUser;
};

export type AdminUser = {
  id: string;
  email: string;
  name: string;
  role: 'SUPER_ADMIN' | 'HOTEL_ADMIN' | 'OPERATOR';
  hotelId: string | null;
};

export type AdminHotel = {
  id: string;
  city: string;
  cityId: string;
  name: string;
  area: string;
  address: string;
  stars: number;
  rating: number;
  reviewCount: number;
  tags: string[];
  facilities: string[];
  description: string;
  images: string[];
  isActive: boolean;
};

export type AdminRoom = {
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
  isActive: boolean;
};

export type AdminInventory = {
  id: string;
  roomId: string;
  date: string;
  stock: number;
  price: number;
  room: AdminRoom;
};

export type AdminBooking = {
  id: string;
  hotelId: string;
  roomId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  rooms: number;
  contactName: string;
  phone: string;
  guestNames: string;
  note: string;
  paymentMethod: string;
  status: 'PENDING_PAYMENT' | 'CONFIRMED' | 'CANCELLED';
  roomTotal: number;
  serviceFee: number;
  total: number;
  createdAt: string;
  hotel?: AdminHotel;
  room?: AdminRoom;
};

export type AuditLog = {
  id: string;
  action: string;
  target: string;
  detail: string;
  createdAt: string;
  user?: { email: string; name: string } | null;
};

export const adminAuth = {
  getToken: () => localStorage.getItem(TOKEN_KEY),
  setToken: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

const request = async <T>(path: string, options: RequestInit = {}) => {
  const token = adminAuth.getToken();
  const response = await fetch(`${API_BASE}/admin${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
  });
  const payload = (await response.json().catch(() => ({}))) as { data?: T; error?: { message?: string } };
  if (!response.ok) throw new Error(payload.error?.message ?? '后台请求失败');
  return payload.data as T;
};

export const adminApi = {
  login: (email: string, password: string) => request<LoginResponse>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  me: () => request<AdminUser>('/me'),
  dashboard: () => request<{ bookingCount: number; confirmedCount: number; revenue: number; lowInventory: number }>('/dashboard'),
  hotels: () => request<AdminHotel[]>('/hotels'),
  updateHotel: (id: string, body: Partial<AdminHotel>) => request<AdminHotel>(`/hotels/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  rooms: (hotelId: string) => request<AdminRoom[]>(`/hotels/${hotelId}/rooms`),
  updateRoom: (hotelId: string, roomId: string, body: Partial<AdminRoom>) => request<AdminRoom>(`/hotels/${hotelId}/rooms/${roomId}`, { method: 'PATCH', body: JSON.stringify(body) }),
  inventory: (hotelId?: string, roomId?: string) => {
    const params = new URLSearchParams();
    if (hotelId) params.set('hotelId', hotelId);
    if (roomId) params.set('roomId', roomId);
    return request<AdminInventory[]>(`/inventory?${params.toString()}`);
  },
  updateInventory: (body: { roomId: string; date: string; stock?: number; price?: number }) => request<AdminInventory>('/inventory', { method: 'PATCH', body: JSON.stringify(body) }),
  bookings: () => request<AdminBooking[]>('/bookings'),
  updateBookingStatus: (id: string, status: AdminBooking['status']) => request<AdminBooking>(`/bookings/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  users: () => request<AdminUser[]>('/users'),
  createUser: (body: { email: string; name: string; password: string; role: AdminUser['role']; hotelId?: string | null }) => request<AdminUser>('/users', { method: 'POST', body: JSON.stringify(body) }),
  auditLogs: () => request<AuditLog[]>('/audit-logs'),
};
