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

export function emitOrderEvent(
  event: 'order:created' | 'order:updated' | 'rider:assigned',
  order: {
    _id: unknown;
    cityId: unknown;
    storeId: unknown;
    customerId: unknown;
    deliveryPartnerId?: unknown;
  } & Record<string, unknown>
): void {
  if (!io) return;
  const rooms = [
    `city:${String(order.cityId)}`,
    `store:${String(order.storeId)}`,
    `user:${String(order.customerId)}`,
    `order:${String(order._id)}`,
  ];
  if (order.deliveryPartnerId) {
    rooms.push(`rider:${String(order.deliveryPartnerId)}`);
  }
  rooms.forEach((room) => {
    io!.to(room).emit(event, order);
  });
}
