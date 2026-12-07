"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.initSocket = initSocket;
exports.getIO = getIO;
exports.emitOrderEvent = emitOrderEvent;
const socket_io_1 = require("socket.io");
const env_1 = require("../config/env");
let io = null;
function initSocket(server) {
    io = new socket_io_1.Server(server, {
        cors: {
            origin: env_1.env.clientOrigin,
            methods: ['GET', 'POST'],
            credentials: true,
        },
    });
    io.on('connection', (socket) => {
        socket.on('join', (rooms) => {
            const list = Array.isArray(rooms) ? rooms : [rooms];
            list.filter(Boolean).forEach((room) => socket.join(room));
        });
        socket.on('leave', (rooms) => {
            const list = Array.isArray(rooms) ? rooms : [rooms];
            list.filter(Boolean).forEach((room) => socket.leave(room));
        });
    });
    return io;
}
function getIO() {
    return io;
}
function emitOrderEvent(event, order) {
    if (!io)
        return;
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
        io.to(room).emit(event, order);
    });
}
