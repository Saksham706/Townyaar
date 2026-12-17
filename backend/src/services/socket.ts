import { Server as HttpServer } from 'http';
import { Server as SocketServer, Socket } from 'socket.io';
import { Types } from 'mongoose';
import { env } from '../config/env';
import { verifyAccessTokenAndLoadUser } from '../middleware/auth';
import { Store } from '../models/Store';
import { Order } from '../models/Order';
import { UserRole } from '../models/User';

let io: SocketServer | null = null;

interface SocketUser {
  id: string;
  phone: string;
  name: string;
  role: UserRole;
  cityId?: string;
  assignedGridIds?: string[];
}

async function canJoinRoom(user: SocketUser | undefined, room: string): Promise<boolean> {
  if (typeof room !== 'string' || !room || room.length > 100) return false;

  // Public city-level catalog & store status updates
  if (room.startsWith('city:')) {
    const cityId = room.slice(5);
    return Types.ObjectId.isValid(cityId);
  }

  if (!user) return false;

  if (room === 'admin') {
    return user.role === 'super_admin' || user.role === 'city_manager';
  }

  if (room.startsWith('user:')) {
    return room.slice(5) === user.id;
  }

  if (room.startsWith('rider:')) {
    return (
      (user.role === 'delivery_partner' && room.slice(6) === user.id) ||
      user.role === 'super_admin' ||
      user.role === 'city_manager'
    );
  }

  if (room.startsWith('grid:')) {
    if (user.role === 'super_admin') return true;
    if (user.role === 'city_manager') {
      const gridId = room.slice(5);
      return !user.assignedGridIds?.length || user.assignedGridIds.includes(gridId);
    }
    return false;
  }

  if (room.startsWith('store:')) {
    const storeId = room.slice(6);
    if (!Types.ObjectId.isValid(storeId)) return false;
    if (user.role === 'super_admin') return true;
    const store = await Store.findById(storeId).select('ownerId cityId').lean();
    if (!store) return false;
    if (user.role === 'store_owner') return String(store.ownerId) === user.id;
    if (user.role === 'city_manager') return !user.cityId || String(store.cityId) === user.cityId;
    return false;
  }

  if (room.startsWith('order:')) {
    const orderId = room.slice(6);
    if (!Types.ObjectId.isValid(orderId)) return false;
    if (user.role === 'super_admin') return true;
    const order = await Order.findById(orderId)
      .select('customerId deliveryPartnerId storeId cityId')
      .lean();
    if (!order) return false;
    if (String(order.customerId) === user.id) return true;
    if (order.deliveryPartnerId && String(order.deliveryPartnerId) === user.id) return true;
    if (user.role === 'city_manager') return !user.cityId || String(order.cityId) === user.cityId;
    if (user.role === 'store_owner') {
      const store = await Store.findById(order.storeId).select('ownerId').lean();
      return Boolean(store && String(store.ownerId) === user.id);
    }
    return false;
  }

  return false;
}

export function initSocket(server: HttpServer): SocketServer {
  io = new SocketServer(server, {
    cors: {
      origin: env.allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  io.use(async (socket: Socket, next) => {
    try {
      const authToken =
        (socket.handshake.auth?.token as string | undefined) ||
        (socket.handshake.headers.authorization?.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice(7)
          : undefined);

      if (authToken) {
        socket.data.user = await verifyAccessTokenAndLoadUser(authToken);
      }
      next();
    } catch {
      // Allow connection as guest (only city:* rooms permitted) if token is expired/invalid,
      // rather than crashing the socket handshake loop.
      socket.data.user = undefined;
      next();
    }
  });

  io.on('connection', (socket) => {
    socket.on('join', async (rooms: string | string[]) => {
      const list = Array.isArray(rooms) ? rooms : [rooms];
      const limited = list.filter((r): r is string => typeof r === 'string' && Boolean(r)).slice(0, 20);
      for (const room of limited) {
        try {
          if (await canJoinRoom(socket.data.user as SocketUser | undefined, room)) {
            socket.join(room);
          }
        } catch {
          // ignore invalid room join attempts
        }
      }
    });

    socket.on('leave', (rooms: string | string[]) => {
      const list = Array.isArray(rooms) ? rooms : [rooms];
      list
        .filter((r): r is string => typeof r === 'string' && Boolean(r))
        .slice(0, 20)
        .forEach((room) => socket.leave(room));
    });
  });

  return io;
}

export function getIO(): SocketServer | null {
  return io;
}

function extractId(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && '_id' in (val as Record<string, unknown>)) {
    return String((val as Record<string, unknown>)._id);
  }
  return String(val);
}

export function emitOrderEvent(
  event: 'order:created' | 'order:updated' | 'rider:assigned',
  order: {
    _id: unknown;
    cityId: unknown;
    storeId: unknown;
    customerId: unknown;
    deliveryPartnerId?: unknown;
    storeGridId?: string;
    customerGridId?: string;
  } & Record<string, unknown>
): void {
  if (!io) return;
  const cityId = extractId(order.cityId);
  const storeId = extractId(order.storeId);
  const customerId = extractId(order.customerId);
  const orderId = extractId(order._id);
  const riderId = extractId(order.deliveryPartnerId);

  const rooms = [
    cityId ? `city:${cityId}` : '',
    storeId ? `store:${storeId}` : '',
    customerId ? `user:${customerId}` : '',
    orderId ? `order:${orderId}` : '',
    order.storeGridId ? `grid:${order.storeGridId}` : '',
    order.customerGridId ? `grid:${order.customerGridId}` : '',
    'admin',
  ].filter(Boolean);

  if (riderId) {
    rooms.push(`rider:${riderId}`);
  }
  const uniqueRooms = Array.from(new Set(rooms));
  uniqueRooms.forEach((room) => {
    io!.to(room).emit(event, order);
  });
}

export function emitCityEvent(
  cityId: unknown,
  event: 'catalog:updated' | 'store:updated',
  payload: Record<string, unknown> = {}
): void {
  const id = extractId(cityId);
  if (!io || !id) return;
  io.to(`city:${id}`).emit(event, payload);
}

export function emitUserEvent(
  userId: unknown,
  event: string,
  payload: Record<string, unknown> = {}
): void {
  const id = extractId(userId);
  if (!io || !id) return;
  io.to(`user:${id}`).emit(event, payload);
}

export function emitActivityEvent(activity: {
  cityId?: unknown;
  gridId?: string;
} & Record<string, unknown>): void {
  if (!io) return;
  const cityId = extractId(activity.cityId);
  const rooms = ['admin'];
  if (cityId) rooms.push(`city:${cityId}`);
  if (activity.gridId) rooms.push(`grid:${activity.gridId}`);
  Array.from(new Set(rooms)).forEach((room) => {
    io!.to(room).emit('activity:new', activity);
  });
}

export function emitRiderLocationEvent(payload: {
  riderId: string;
  cityId?: unknown;
  gridId?: string;
  lat: number;
  lng: number;
  name?: string;
}): void {
  if (!io) return;
  const cityId = extractId(payload.cityId);
  const rooms = ['admin'];
  if (cityId) rooms.push(`city:${cityId}`);
  if (payload.gridId) rooms.push(`grid:${payload.gridId}`);
  Array.from(new Set(rooms)).forEach((room) => {
    io!.to(room).emit('rider:location', payload);
  });
}
