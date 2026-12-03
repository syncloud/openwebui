#!/bin/bash -e

DIR=$( cd "$( dirname "$0" )" && cd .. && pwd )

$DIR/bin/wait-for-configure.sh
cd $DIR/ollama
source $SNAP_DATA/config/ollama.env
exec $DIR/ollama/bin/ollama serve
