# Viewport: what these frames and numbers were taken at

## The device

The user tests on a **Pixel 6**: 1080x2400 physical at dpr 2.625, which is **411.42857 x 914.28571
CSS px**. Neither 390x844 nor 412x915. 412 sits on the wrong side of a `max-width:412` breakpoint,
so a 412-wide harness fires a query the real phone would not.

## What this lane captured at, and the correction

Every frame and page measurement in this lane before 2026-12-12 ~11:30 was taken at **390x844** - an
iPhone-class viewport, not the phone he owns. Those captures are still valid as *rendering* evidence
for a 390-wide viewport, but any phone conclusion drawn from them is about a device he does not have.
Where a number is viewport-sensitive (layout, breakpoints, occlusion) it must be re-taken at 411.

Inference rates are not viewport-sensitive in the same way - 135M at 11.6-14.3 tok/s does not depend
on the window width - but the record should say which viewport the run used.

## The method that works, and the one that fails silently

- **Fails silently:** `Emulation.setDeviceMetricsOverride` (puppeteer's `setViewport`) is accepted
  and then ignored in this harness - `innerWidth` comes back 500 and `dpr` 1. A run then reports a
  plausible capture at the wrong size. Two lanes observed this; one measured a census of 101/41/11
  under the override against a true 138x305 census.
- **Works:** put the page in an **iframe** sized to 411.4286 x 914.28571 and read `innerWidth`,
  `innerHeight`, `devicePixelRatio` and `matchMedia` back from *inside* the iframe. Fail the run if
  they are not what was asked for.
- `clientWidth` and `innerWidth` round; `getBoundingClientRect().width` does not; the media-query
  viewport is fractional. A breakpoint check must use the fractional width or it will disagree with
  the device by one pixel at exactly the wrong place.

## Assertion to carry into every frame

```js
const vp = await frame.evaluate(() => ({
  iw: innerWidth, ih: innerHeight, dpr: devicePixelRatio,
  rect: document.documentElement.getBoundingClientRect().width,
  mq412: matchMedia('(max-width: 412px)').matches,
}));
if (Math.abs(vp.rect - 411.4286) > 0.01 || Math.abs(vp.dpr - 2.625) > 0.01) throw new Error('not a Pixel 6: ' + JSON.stringify(vp));
```
