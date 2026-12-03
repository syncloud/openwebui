#!/bin/bash -ex

DIR=$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )
SNAP=${DIR}/../build/snap

${SNAP}/bin/cli --help
for hook in install configure pre-refresh post-refresh; do
  ${SNAP}/meta/hooks/${hook} --help
done
