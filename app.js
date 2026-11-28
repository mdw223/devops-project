// app.js

const express = require('express');
const pool = require('./db/pool');
const { migrate } = require('./db/migrate');


const { register, httpRequests } = require('./metrics');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static('public'));


// Record HTTP requests
app.use((req, res, next) => {
    if (req.path === '/metrics') {
        return next();
    }

    res.on('finish', () => {
        httpRequests.inc({
            method: req.method,
            route: req.route?.path || 'unmatched',
            status_code: res.statusCode
        });
    });

    next();
});


function handle(fn) {
	return (req, res, next) => {
		fn(req, res, next).catch(next);
	};
}

function coffeeJson(row) {
	return {
		id: row.id,
		name: row.name,
		price: Number(row.price),
	};
}

function orderJson(row) {
	return {
		orderId: row.id,
		coffeeName: row.coffee_name,
		quantity: row.quantity,
		total: Number(row.total),
	};
}

// Expose metrics to Prometheus
app.get('/metrics', async (req, res, next) => {
    try {
        res.set('Content-Type', register.contentType);
        res.end(await register.metrics());
    } catch (error) {
        next(error);
    }
});

app.get('/coffees', handle(async (req, res) => {
	const result = await pool.query(
		'SELECT id, name, price FROM coffees ORDER BY id'
	);
	res.json(result.rows.map(coffeeJson));
}));

app.post('/order', handle(async (req, res) => {
	const { coffeeId, quantity } = req.body;
	const coffeeResult = await pool.query(
		'SELECT id, name, price FROM coffees WHERE id = $1',
		[coffeeId]
	);

	if (coffeeResult.rowCount === 0) {
		return res.status(400).json({ error: 'Invalid coffee ID' });
	}

	const coffee = coffeeResult.rows[0];
	const total = Number(coffee.price) * quantity;
	const orderResult = await pool.query(
		`INSERT INTO orders (coffee_id, coffee_name, quantity, total)
		 VALUES ($1, $2, $3, $4)
		 RETURNING id, coffee_name, quantity, total`,
		[coffee.id, coffee.name, quantity, total]
	);

	res.status(201).json(orderJson(orderResult.rows[0]));
}));

app.get('/orders', handle(async (req, res) => {
	const result = await pool.query(
		`SELECT id, coffee_name, quantity, total
		 FROM orders
		 ORDER BY id`
	);
	res.json(result.rows.map(orderJson));
}));

app.use((err, _req, res, _next) => {
	console.error(err);
	res.status(500).json({ error: 'Internal server error' });
});

async function start() {
	await migrate();
	app.listen(PORT, () => {
		console.log(`Server started on http://localhost:${PORT}`);
	});
}

if (require.main === module) {
	start().catch((err) => {
		console.error(err);
		process.exit(1);
	});
}

module.exports = app;
module.exports.start = start;
