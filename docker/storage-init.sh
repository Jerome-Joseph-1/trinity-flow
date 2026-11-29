#!/bin/sh
# Waits for SeaweedFS, then creates the bucket if it doesn't exist yet.
set -e
shell() { echo "$1" | weed shell -master=storage:9333; }
until shell 's3.bucket.list' >/dev/null 2>&1; do sleep 2; done
if shell 's3.bucket.list' | grep -qw "$BUCKET"; then
  echo "bucket $BUCKET exists"
else
  shell "s3.bucket.create -name $BUCKET"
fi
