# Cold-download frames: HEAD versus 6307632

The comparison was attempted and **not made**, for a reason worth recording rather than a pair of
frames that only look alike.

## What was set up

`6307632` checked out in a separate worktree at `/tmp/wt-6307632` and served on its own random local
port, so both builds go through the same harness, the same viewport (411x914 at dpr 2.625) and the
same fresh profile with no service worker or cache from an earlier run.

## What was established

| build | behaviour in a fresh profile |
|---|---|
| `6307632` | The transfer starts on load. About five seconds after navigation, with no click, the warm box already read "Downloaded. It is instant from now on." and the progress bar was displayed. |
| HEAD | Nothing starts until the button is pressed. After the click the pill reads LOADING and the card note reads "fetching generation_config.json" (frame: `edgeai-cold-HEAD.png`). |

That difference is the behaviour change the comparison was meant to show, and it is recorded from the
DOM state rather than from an image.

## Why no frame pair

On this machine a 180 MB cold download finishes inside the harness's own setup window - the isolation
wait plus a settle - so there is no moment left to photograph at `6307632` without slowing the network.
Network throttling through the page's CDP session does not reach the worker's own fetches, which is
where the weights are downloaded, so the throttle that works for the document does not slow the thing
that needs slowing. An attempt that polls from `waitUntil: 'commit'` failed before the page existed.

## What would make it possible

Throttling the worker target itself, or a network shape applied at the browser rather than the page.
Neither is built. Until one is, the honest state is: the behaviour difference is recorded, the frame
pair is not.
