// db/migrate.js

const pool = require('./pool');

async function migrate() {
	await pool.query(`
		CREATE TABLE IF NOT EXISTS coffees (
			id SERIAL PRIMARY KEY,
			name TEXT UNIQUE NOT NULL,
			price NUMERIC NOT NULL
		)
	`);

	await pool.query(`
		CREATE TABLE IF NOT EXISTS orders (
			id SERIAL PRIMARY KEY,
			coffee_id INT REFERENCES coffees(id),
			coffee_name TEXT NOT NULL,
			quantity INT NOT NULL,
			total NUMERIC NOT NULL,
			created_at TIMESTAMPTZ DEFAULT now()
		)
	`);

	const existing = await pool.query('SELECT 1 FROM coffees LIMIT 1');
	if (existing.rowCount === 0) {
		await pool.query(
			`INSERT INTO coffees (name, price)
			 VALUES ($1, $2), ($3, $4), ($5, $6)`,
			['Latte', 5, 'Espresso', 3, 'Cappuccino', 4]
		);
	}
}

module.exports = { migrate };
