// scripts/migrate.js

const pool = require('../db/pool');
const { migrate } = require('../db/migrate');

migrate()
	.then(() => pool.end())
	.catch((err) => {
		console.error(err);
		pool.end(() => process.exit(1));
	});
