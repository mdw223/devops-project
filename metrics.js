
const client = require('prom-client');

const register = new client.Registry();

// Collect Node.js metrics (memory, CPU, event loop, etc.)
client.collectDefaultMetrics({ register });

// Count HTTP requests
const httpRequests = new client.Counter({
    name: 'coffee_http_requests_total',
    help: 'Total number of HTTP requests',
    labelNames: ['method', 'route', 'status_code'],
    registers: [register]
});

module.exports = {
    register,
    httpRequests
};
