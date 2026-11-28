#!/bin/sh
# Run every built Postman collection against one base URL.
# Collections call {{STAGING_URL}}. Staging and production both pass their
# target through that variable. The second argument is only a log label.
set -eu

if [ "$#" -ne 2 ] || [ -z "$1" ] || [ -z "$2" ]; then
	echo "Usage: scripts/newman.sh <base-url> <label>" >&2
	exit 1
fi

base_url=$1
label=$2
status=0

for collection in build/postman/*.postman_collection.json; do
	name=$(basename "$collection" .postman_collection.json)
	echo "::group::newman: $name ($label)"
	npx newman run "$collection" \
		--env-var "STAGING_URL=${base_url}" \
		--reporters cli,junit \
		--reporter-junit-export "newman-${name}-results.xml" || status=1
	echo "::endgroup::"
done

exit "$status"
