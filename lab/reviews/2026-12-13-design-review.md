# Design review, 2026-12-13

**Verdict: PASS for the deployed bytes.** Given by main on five frames captured from
`41f4916`, whose `index.html` is byte-identical to the live build (`sha256 08c387f668af`). No new
screen is introduced by that deploy, so gate 3 was NOT APPLICABLE for it; this is a review of the
live page as it stands, and the list below is a work list, not a blocker.

Frames reviewed:

- `design-20261213T011130Z-phone-390x844-1-top.png`
- `design-20261213T011130Z-phone-390x844-3-lab.png`
- `design-20261213T011130Z-desktop-1280x800-1-top.png`
- `design-20261213T011130Z-desktop-1280x800-3-lab.png`
- `gate5-20261213T011151Z-5-replied.png` (the touch loop's reply frame)

## What holds up

The type system does real work: serif display against monospace labels against sans body, on
near-black, with one accent. The wordmark, the eyebrow-and-headline rhythm, the card borders and the
single orange left rule read as one hand. The desktop two-column grid on the lab screen uses the width
rather than stretching a phone. The tab bar is consistent across both widths and all five screens.

## Five defects, in the order to fix them

1. **Desktop measure too long.** At 1280 the body paragraph under the headline and the body inside the
   CPU CLASS card both run to about 120 characters per line. Past about 75 is hard to read. Constrain
   the text column inside the wider layout; do not widen the text.
2. **"Choose Files" is the browser's own control.** On the desktop lab frame it is the only unstyled
   element on the page: white button, black text, default border, inside an otherwise custom dark
   design. Replace it with a styled control that opens the same picker, and the same for the "No file
   chosen" text beside it.
3. **The composer placeholder is clipped mid-word.** On the phone work screen it reads "Say something.
   It never leaves this d" and stops at the field edge. Shorten it or let the field size to it.
4. **A widow at 390.** The probe headline wraps as "What can this phone actually / run?", leaving a
   single word on the last line. Tighten it or break it deliberately.
5. **The thermal-loop toggle is detached from its label.** On the phone lab card it sits at the far
   right, vertically centred against a two-line description, with no visual tie to "Thermal loop". Move
   it to sit with its label, or give the row a shape that binds the two.

## Two notes, not defects

The reply block on the work screen, an orange left rule and no container, is the best thing in the set.
The model list's right-aligned sizes are doing what a benchmark table should.

## How this record is used

The next ledger whose change touches the interface cites this verdict by date rather than asserting
one, and a fresh verdict is asked for after the five defects are fixed, because a review of the old
bytes is not a review of the new ones.

## Second pass, same date

**Verdict: PASS on the fixed bytes** (`a2fb1a8`). Given by main on five frames from
`design-20261213T011430Z-*`: phone top, phone lab, desktop lab, and the work screen with a model
loaded at both widths. Each of the five defects was checked against the frame rather than the
description. Recorded as "main's verdict, 2026-12-13 (second)".

Two notes from the second pass, neither a blocker:

1. **The desktop work screen is mostly void.** With a model loaded at 1280 the content stops about a
   third of the way down. A single honest line where the first message will go - what this model is
   good at, or one example prompt - would fill it.
2. **The composer spans the full column at 1280**, so typed text would run to about 100 characters a
   line while the body beside it stops at 70. Constrain it to the same measure; an input is read as
   much as a paragraph is.

Both are work for the next page change, and the deploy of `a2fb1a8` does not wait on them.
