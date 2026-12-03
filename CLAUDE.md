# Debugging CI failures

A build runs one pipeline per arch (amd64, arm64, ...) **in parallel**. One arch can pass while another fails — always inspect every pipeline, not just the first.

List failures grouped by arch (prints `<arch> <step> <status>` for any non-success step):
```
curl -s "http://ci.syncloud.org:8080/api/repos/syncloud/openwebui/builds/{N}" | python3 -c "
import json,sys
b=json.load(sys.stdin)
for stage in b.get('stages',[]):
    arch = stage.get('name')
    for step in stage.get('steps',[]):
        st = step.get('status')
        if st not in ('success','skipped'):
            print(arch, step.get('number'), step.get('name'), '-', st)
"
```

Then get the step log (stage=pipeline number from `stages[].number`, step=step number from above):
```
curl -s "http://ci.syncloud.org:8080/api/repos/syncloud/openwebui/builds/{N}/logs/{stage}/{step}" | python3 -c "
import json,sys; [print(l.get('out',''), end='') for l in json.load(sys.stdin)]
" | tail -80
```

**Live log tail (SSE, no auth):** while a step is `running`, the JSON `/logs/...` endpoint above only contains what's been flushed so far. To watch a step in real time, use Drone's Server-Sent Events stream:

```
curl -sN "http://ci.syncloud.org:8080/api/stream/syncloud/openwebui/{N}/{stage}/{step}" \
  | python3 -c "import sys,json
for line in sys.stdin:
    if line.startswith('data: '):
        e=json.loads(line[6:]); sys.stdout.write(e.get('out',''))" 
```

Each event is `data: {\"pos\":N,\"out\":\"...\",\"time\":S}`. The stream ends when the step finishes. Useful when artifact upload is broken and you can't read `journalctl.log` after the fact — anything the test prints to stdout is visible immediately.

# CI

http://ci.syncloud.org:8080/syncloud/openwebui

CI is Drone CI (JS SPA). Check builds via API:
```
curl -s "http://ci.syncloud.org:8080/api/repos/syncloud/openwebui/builds?limit=5"
```

Each build contains multiple pipelines (one per arch: amd64, arm64, etc). To check status, look inside `stages` for each pipeline:
```
curl -s "http://ci.syncloud.org:8080/api/repos/syncloud/openwebui/builds/{N}" | python3 -c "
import json,sys
b=json.load(sys.stdin)
for s in b.get('stages',[]):
    print(f\"{s['name']}: {s['status']}\")
"
```

## CI Artifacts

Artifacts are served at `http://ci.syncloud.org:8081` (returns JSON directory listings).

Browse the top level for a build (returns distro subdirs + snap file):
```
curl -s "http://ci.syncloud.org:8081/files/openwebui/{build}-{arch}/"
```

**For integration test failures, fetch `journalctl.log` directly from the artifact server — do not add stdout dumps to the test teardown.** The teardown already captures the journal and `scp_from_device`s it into the artifact dir; the drone-scp `artifact` step then uploads the whole directory to `ci.syncloud.org:8081`. Only when port 8081 is itself down (rare; the artifact step will be in `failure`) do you need an alternative.

Each distro dir contains `app/` and `platform/`; the upgrade tests add `refresh.journalctl.log` / `upgrade-prev.journalctl.log`. Playwright (amd64 only) writes `screenshots/` and `log/ui.journalctl.log` at the top level:
```
curl -s "http://ci.syncloud.org:8081/files/openwebui/{build}-{arch}/{distro}/"
curl -s "http://ci.syncloud.org:8081/files/openwebui/{build}-{arch}/{distro}/app/"
curl -s "http://ci.syncloud.org:8081/files/openwebui/{build}-amd64/screenshots/"
```

Directory structure:
```
{build}-{arch}/
  {distro}/
    app/
      journalctl.log          # full journal from integration test teardown
      ps.log, netstat.log     # process/network state at teardown
    platform/                 # platform logs
    refresh.journalctl.log    # full journal from upgrade test (pre/post-refresh)
  screenshots/                # Playwright screenshots, failed-<spec>-line-<n>.png on failure
  log/ui.journalctl.log       # device journal captured by the Playwright teardown
```

Download a file directly:
```
curl -O "http://ci.syncloud.org:8081/files/openwebui/282-amd64/buster/app/journalctl.log"
curl -O "http://ci.syncloud.org:8081/files/openwebui/282-amd64/log/ui.journalctl.log"
```

# Running Drone builds locally

The `drone` CLI is not on $PATH. It lives at `../drone-cli/drone` (sibling project). Either prefix calls with that path, or add a shell alias.

Generate `.drone.yml` from jsonnet (run from project root):
```
../drone-cli/drone jsonnet --stdout --stream > .drone.yml
```

Run a specific pipeline with selected steps (e.g. amd64 up to `test bookworm`):
```
../drone-cli/drone exec --pipeline amd64 --trusted \
  --include ollama \
  --include "ollama test bookworm" \
  --include openwebui \
  --include "openwebui test bookworm" \
  --include cli \
  --include "cli test bookworm" \
  --include package \
  --include "test bookworm" \
  .drone.yml
```

Notes:
- every step is a committed script, so a single step also runs without drone, e.g. `docker run --rm -v $PWD:/drone/src -w /drone/src golang:1.25 ./cli/build.sh`
- `--trusted` is required for privileged/volume steps
- `--include` selects only listed steps (in pipeline order); omit to run all steps
- `drone jsonnet --stdout --stream` sends stderr to stderr (proto warnings are harmless)
