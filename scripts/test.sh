#!/bin/sh
compose="docker compose -p coffee-test -f compose.test.yml"

$compose up --build --abort-on-container-exit --exit-code-from test
status=$?
$compose down -v
exit $status
