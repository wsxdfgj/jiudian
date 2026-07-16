import { useEffect, useState } from 'react';
import { Link, Route, Routes, useNavigate } from 'react-router-dom';
import { BarChart3, BedDouble, Building2, ClipboardList, Database, History, Hotel, LogOut, TriangleAlert, Users } from 'lucide-react';
import { adminApi, adminAuth, type AdminBooking, type AdminHotel, type AdminInventory, type AdminRoom, type AdminUser, type AuditLog } from '../api/admin';

const money = (c: number) => `¥${(c / 100).toLocaleString('zh-CN')}`;
const statusText = (status: AdminBooking['status']) => status === 'CONFIRMED' ? '预订成功' : status === 'PENDING_PAYMENT' ? '待支付' : '已取消';

function useAdminGuard() {
  const nav = useNavigate();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    adminApi.me().then(setUser).catch(() => nav('/admin/login')).finally(() => setLoading(false));
  }, [nav]);
  return { user, loading };
}

function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAdminGuard();
  const nav = useNavigate();
  if (loading) return <main className="page"><div className="empty tall"><Hotel /><h2>正在进入后台…</h2></div></main>;
  if (!user) return null;
  const links = [
    ['仪表盘', '/admin/dashboard', BarChart3],
    ['酒店', '/admin/hotels', Building2],
    ['房型', '/admin/rooms', BedDouble],
    ['库存', '/admin/inventory', Database],
    ['订单', '/admin/bookings', ClipboardList],
    ['用户', '/admin/users', Users],
    ['日志', '/admin/audit-logs', History],
  ] as const;
  return <main className="page adminPage"><div className="wrap adminShell"><aside className="adminSide"><Link className="brand" to="/admin/dashboard"><span className="brandmark"><Hotel /></span><span>栖旅后台</span></Link><p className="muted">{user.name} · {user.role}</p><nav>{links.map(([label, href, Icon]) => <Link key={href} to={href}><Icon />{label}</Link>)}</nav><button className="secondary full" onClick={() => { adminAuth.clear(); nav('/admin/login'); }}><LogOut />退出登录</button></aside><section className="adminContent">{children}</section></div></main>;
}

export function AdminApp() {
  return <Routes><Route path="login" element={<AdminLogin />} /><Route path="dashboard" element={<AdminLayout><Dashboard /></AdminLayout>} /><Route path="hotels" element={<AdminLayout><Hotels /></AdminLayout>} /><Route path="rooms" element={<AdminLayout><Rooms /></AdminLayout>} /><Route path="inventory" element={<AdminLayout><Inventory /></AdminLayout>} /><Route path="bookings" element={<AdminLayout><Bookings /></AdminLayout>} /><Route path="users" element={<AdminLayout><UsersPage /></AdminLayout>} /><Route path="audit-logs" element={<AdminLayout><AuditLogs /></AdminLayout>} /><Route path="*" element={<AdminLayout><Dashboard /></AdminLayout>} /></Routes>;
}

function AdminLogin() {
  const nav = useNavigate();
  const [email, setEmail] = useState('admin@example.com');
  const [password, setPassword] = useState('ChangeMe123!');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    setLoading(true); setError('');
    try {
      const result = await adminApi.login(email, password);
      adminAuth.setToken(result.token);
      nav('/admin/dashboard');
    } catch (e) {
      setError(e instanceof Error ? e.message : '登录失败');
    } finally { setLoading(false); }
  };
  return <main className="page"><div className="wrap narrow"><section className="formCard adminLogin"><h1>后台管理登录</h1><p className="muted">默认演示账号 admin@example.com / ChangeMe123!</p><label><span>邮箱</span><input value={email} onChange={e => setEmail(e.target.value)} /></label><label><span>密码</span><input type="password" value={password} onChange={e => setPassword(e.target.value)} /></label>{error && <p className="formError">{error}</p>}<button className="primary full" disabled={loading} onClick={submit}>{loading ? '正在登录…' : '登录后台'}</button></section></div></main>;
}

function Dashboard() {
  const [data, setData] = useState<{ bookingCount: number; confirmedCount: number; revenue: number; lowInventory: number } | null>(null);
  useEffect(() => { adminApi.dashboard().then(setData); }, []);
  const cards = data ? [
    ['订单总数', data.bookingCount, ClipboardList],
    ['成功订单', data.confirmedCount, BarChart3],
    ['收入', money(data.revenue), Database],
    ['库存预警', data.lowInventory, TriangleAlert],
  ] as const : [];
  return <><h1>后台仪表盘</h1><div className="adminCards">{cards.map(([label, value, Icon]) => <div className="adminCard" key={label}><Icon /><span>{label}</span><strong>{value}</strong></div>)}</div></>;
}

function Hotels() {
  const [hotels, setHotels] = useState<AdminHotel[]>([]);
  useEffect(() => { adminApi.hotels().then(setHotels); }, []);
  const toggle = async (h: AdminHotel) => {
    const updated = await adminApi.updateHotel(h.id, { isActive: !h.isActive });
    setHotels(v => v.map(x => x.id === updated.id ? updated : x));
  };
  return <><h1>酒店管理</h1><div className="adminTable">{hotels.map(h => <div className="adminRow" key={h.id}><div><strong>{h.name}</strong><span>{h.city} · {h.area} · {h.stars}星 · {h.rating}分</span></div><button className="secondary" onClick={() => toggle(h)}>{h.isActive ? '下架' : '上架'}</button></div>)}</div></>;
}

function Rooms() {
  const [hotels, setHotels] = useState<AdminHotel[]>([]);
  const [hotelId, setHotelId] = useState('');
  const [rooms, setRooms] = useState<AdminRoom[]>([]);
  useEffect(() => { adminApi.hotels().then(list => { setHotels(list); setHotelId(list[0]?.id ?? ''); }); }, []);
  useEffect(() => { if (hotelId) adminApi.rooms(hotelId).then(setRooms); }, [hotelId]);
  const updatePrice = async (room: AdminRoom, price: number) => {
    const updated = await adminApi.updateRoom(room.hotelId, room.id, { price });
    setRooms(v => v.map(x => x.id === updated.id ? updated : x));
  };
  return <><h1>房型管理</h1><select value={hotelId} onChange={e => setHotelId(e.target.value)}>{hotels.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}</select><div className="adminTable">{rooms.map(r => <div className="adminRow" key={r.id}><div><strong>{r.name}</strong><span>{r.bed} · {r.area}㎡ · 底价 {money(r.price)}</span></div><input type="number" value={r.price} onChange={e => updatePrice(r, Number(e.target.value))} /></div>)}</div></>;
}

function Inventory() {
  const [hotels, setHotels] = useState<AdminHotel[]>([]);
  const [hotelId, setHotelId] = useState('');
  const [items, setItems] = useState<AdminInventory[]>([]);
  useEffect(() => { adminApi.hotels().then(list => { setHotels(list); setHotelId(list[0]?.id ?? ''); }); }, []);
  useEffect(() => { if (hotelId) adminApi.inventory(hotelId).then(setItems); }, [hotelId]);
  const updateStock = async (item: AdminInventory, stock: number) => {
    const updated = await adminApi.updateInventory({ roomId: item.roomId, date: item.date, stock });
    setItems(v => v.map(x => x.id === updated.id ? { ...x, stock: updated.stock } : x));
  };
  return <><h1>库存与价格</h1><select value={hotelId} onChange={e => setHotelId(e.target.value)}>{hotels.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}</select><div className="adminTable compact">{items.slice(0, 60).map(item => <div className="adminRow" key={item.id}><div><strong>{item.room.name}</strong><span>{item.date} · {money(item.price)}</span></div><input type="number" value={item.stock} onChange={e => updateStock(item, Number(e.target.value))} /></div>)}</div></>;
}

function Bookings() {
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  useEffect(() => { adminApi.bookings().then(setBookings); }, []);
  const updateStatus = async (booking: AdminBooking, status: AdminBooking['status']) => {
    const updated = await adminApi.updateBookingStatus(booking.id, status);
    setBookings(v => v.map(x => x.id === updated.id ? updated : x));
  };
  return <><h1>订单管理</h1><div className="adminTable">{bookings.map(b => <div className="adminRow" key={b.id}><div><strong>{b.id} · {b.contactName}</strong><span>{b.hotel?.name} · {b.checkIn} 至 {b.checkOut} · {money(b.total)}</span></div><select value={b.status} onChange={e => updateStatus(b, e.target.value as AdminBooking['status'])}><option value="PENDING_PAYMENT">待支付</option><option value="CONFIRMED">预订成功</option><option value="CANCELLED">已取消</option></select><span>{statusText(b.status)}</span></div>)}</div></>;
}

function UsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [hotels, setHotels] = useState<AdminHotel[]>([]);
  const [form, setForm] = useState({ email: '', name: '', password: 'ChangeMe123!', role: 'OPERATOR' as AdminUser['role'], hotelId: '' });
  const [error, setError] = useState('');
  useEffect(() => { adminApi.users().then(setUsers).catch(e => setError(e instanceof Error ? e.message : '无权查看用户')); adminApi.hotels().then(setHotels); }, []);
  const create = async () => {
    setError('');
    try {
      const user = await adminApi.createUser({ ...form, hotelId: form.hotelId || null });
      setUsers(v => [user, ...v]);
    } catch (e) { setError(e instanceof Error ? e.message : '创建失败'); }
  };
  return <><h1>用户管理</h1>{error && <p className="formError">{error}</p>}<div className="adminForm"><input placeholder="邮箱" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /><input placeholder="姓名" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /><select value={form.role} onChange={e => setForm({ ...form, role: e.target.value as AdminUser['role'] })}><option value="OPERATOR">OPERATOR</option><option value="HOTEL_ADMIN">HOTEL_ADMIN</option><option value="SUPER_ADMIN">SUPER_ADMIN</option></select><select value={form.hotelId} onChange={e => setForm({ ...form, hotelId: e.target.value })}><option value="">不绑定酒店</option>{hotels.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}</select><button className="primary" onClick={create}>新增用户</button></div><div className="adminTable">{users.map(u => <div className="adminRow" key={u.id}><div><strong>{u.name}</strong><span>{u.email} · {u.role} · {u.hotelId || '全部酒店'}</span></div></div>)}</div></>;
}

function AuditLogs() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [error, setError] = useState('');
  useEffect(() => { adminApi.auditLogs().then(setLogs).catch(e => setError(e instanceof Error ? e.message : '无权查看日志')); }, []);
  return <><h1>审计日志</h1>{error && <p className="formError">{error}</p>}<div className="adminTable compact">{logs.map(log => <div className="adminRow" key={log.id}><div><strong>{log.action}</strong><span>{log.user?.name || '系统'} · {log.target} · {new Date(log.createdAt).toLocaleString('zh-CN')}</span></div><code>{log.detail}</code></div>)}</div></>;
}
