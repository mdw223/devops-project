#!/usr/bin/env node
// Converts Postman's git-native collection format (the *.request.yaml files the
// Postman VS Code extension writes under postman/collections/<Name>/) into
// Collection v2.1 JSON that Newman can run. This keeps the YAML files the single
// source of truth: the JSON is generated at build/CI time and never committed.
//
// Usage: node scripts/postman-build.js [collectionsDir] [outDir]
//   collectionsDir  default: postman/collections
//   outDir          default: build/postman

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const collectionsDir = process.argv[2] || path.join('postman', 'collections');
const outDir = process.argv[3] || path.join('build', 'postman');

// afterResponse -> test tab, beforeRequest/prerequest -> pre-request tab.
function listenFor(scriptType) {
	return scriptType === 'afterResponse' ? 'test' : 'prerequest';
}

function toItem(requestFile) {
	const doc = yaml.load(fs.readFileSync(requestFile, 'utf8')) || {};
	const name = path.basename(requestFile, '.request.yaml');

	const events = (doc.scripts || []).map((s) => ({
		listen: listenFor(s.type),
		script: {
			type: s.language || 'text/javascript',
			exec: String(s.code || '').split('\n'),
		},
	}));

	const request = {
		method: doc.method || 'GET',
		header: [],
		// Collection v2.1 accepts a plain string URL; Newman normalizes it.
		url: doc.url || '',
	};

	if (doc.body && doc.body.type === 'json') {
		request.header.push({ key: 'Content-Type', value: 'application/json' });
		request.body = {
			mode: 'raw',
			raw: String(doc.body.content || ''),
			options: { raw: { language: 'json' } },
		};
	}

	return {
		order: typeof doc.order === 'number' ? doc.order : Number.MAX_SAFE_INTEGER,
		item: {
			name,
			event: events,
			request,
		},
	};
}

function buildCollection(dir) {
	const name = path.basename(dir);
	const items = fs
		.readdirSync(dir)
		.filter((f) => f.endsWith('.request.yaml'))
		.map((f) => toItem(path.join(dir, f)))
		.sort((a, b) => a.order - b.order)
		.map((entry) => entry.item);

	return {
		info: {
			name,
			schema:
				'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
		},
		item: items,
	};
}

function isCollectionDir(dir) {
	return fs.existsSync(path.join(dir, '.resources', 'definition.yaml'));
}

function main() {
	if (!fs.existsSync(collectionsDir)) {
		console.error(`No collections directory at ${collectionsDir}`);
		process.exit(1);
	}

	const dirs = fs
		.readdirSync(collectionsDir, { withFileTypes: true })
		.filter((d) => d.isDirectory())
		.map((d) => path.join(collectionsDir, d.name))
		.filter(isCollectionDir);

	if (dirs.length === 0) {
		console.error(`No collections found under ${collectionsDir}`);
		process.exit(1);
	}

	fs.mkdirSync(outDir, { recursive: true });

	for (const dir of dirs) {
		const collection = buildCollection(dir);
		const outFile = path.join(
			outDir,
			`${collection.info.name}.postman_collection.json`
		);
		fs.writeFileSync(outFile, JSON.stringify(collection, null, 2));
		console.log(
			`${path.basename(dir)}: ${collection.item.length} requests -> ${outFile}`
		);
	}
}

main();
