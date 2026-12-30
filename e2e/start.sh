#!/usr/bin/env bash
# start.sh <Budibase version>: a fresh Budibase on port 10000
set -e
docker run -d --name budibase -p 10000:80 -e BB_ADMIN_USER_EMAIL=admin@example.com -e BB_ADMIN_USER_PASSWORD=supersecret12 "budibase/budibase:$1" > /dev/null
for i in $(seq 120); do
  curl -sf -o /dev/null -X POST -H 'content-type: application/json' -d '{"username":"admin@example.com","password":"supersecret12"}' \
    http://localhost:10000/api/global/auth/default/login && echo "Budibase $1 is up, Node $(docker exec budibase node -v)" && exit 0
  sleep 3
done
docker logs --tail 80 budibase; exit 1
