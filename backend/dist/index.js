"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http_1 = __importDefault(require("http"));
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const morgan_1 = __importDefault(require("morgan"));
const env_1 = require("./config/env");
const db_1 = require("./config/db");
const socket_1 = require("./services/socket");
const errorHandler_1 = require("./middleware/errorHandler");
const auth_1 = __importDefault(require("./routes/auth"));
const cities_1 = __importDefault(require("./routes/cities"));
const categories_1 = __importDefault(require("./routes/categories"));
const masterCatalog_1 = __importDefault(require("./routes/masterCatalog"));
const stores_1 = __importDefault(require("./routes/stores"));
const products_1 = __importDefault(require("./routes/products"));
const addresses_1 = __importDefault(require("./routes/addresses"));
const orders_1 = __importDefault(require("./routes/orders"));
const riders_1 = __importDefault(require("./routes/riders"));
const ledger_1 = __importDefault(require("./routes/ledger"));
const admin_1 = __importDefault(require("./routes/admin"));
async function bootstrap() {
    await (0, db_1.connectDB)();
    const app = (0, express_1.default)();
    const server = http_1.default.createServer(app);
    (0, socket_1.initSocket)(server);
    app.use((0, helmet_1.default)({ crossOriginResourcePolicy: false }));
    app.use((0, cors_1.default)({ origin: env_1.env.clientOrigin, credentials: true }));
    app.use(express_1.default.json({ limit: '5mb' }));
    app.use((0, morgan_1.default)('dev'));
    app.get('/api/v1/health', (_req, res) => {
        res.json({ status: 'ok', service: 'townyaar-api', timestamp: new Date().toISOString() });
    });
    app.use('/api/v1/auth', auth_1.default);
    app.use('/api/v1/cities', cities_1.default);
    app.use('/api/v1/categories', categories_1.default);
    app.use('/api/v1/master-catalog', masterCatalog_1.default);
    app.use('/api/v1/stores', stores_1.default);
    app.use('/api/v1/products', products_1.default);
    app.use('/api/v1/addresses', addresses_1.default);
    app.use('/api/v1/orders', orders_1.default);
    app.use('/api/v1/riders', riders_1.default);
    app.use('/api/v1/ledger', ledger_1.default);
    app.use('/api/v1/admin', admin_1.default);
    app.use(errorHandler_1.errorHandler);
    server.listen(env_1.env.port, () => {
        console.log(`[API] TownYaar server running on http://localhost:${env_1.env.port}`);
    });
}
bootstrap().catch((err) => {
    console.error('[FATAL]', err);
    process.exit(1);
});
