import { Server as HttpServer } from 'http';
import { Server as SocketServer } from 'socket.io';
import { env } from '../config/env';

let io: SocketServer | null = null;

export function initSocket(server: HttpServer): SocketServer {
  io = new SocketServer(server, {
    cors: {
      origin: env.clientOrigin,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    socket.on('join', (rooms: string | string[]) => {
      const list = Array.isArray(rooms) ? rooms : [rooms];
      list.filter(Boolean).forEach((room) => socket.join(room));
    });

    socket.on('leave', (rooms: string | string[]) => {
      const list = Array.isArray(rooms) ? rooms : [rooms];
      list.filter(Boolean).forEach((room) => socket.leave(room));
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
