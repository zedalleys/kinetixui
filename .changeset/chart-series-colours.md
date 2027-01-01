---
"@kinetixui/tokens": minor
"@kinetixui/ui": minor
---

The eight chart colours are easier to tell apart, on every platform.

- `chart-1` to `chart-8` have new values, except light `chart-1`. Each series keeps one hue in light and dark mode.
- Every colour has at least 3:1 contrast with the page and card backgrounds. Light amber had 1.66:1 before.
- Dark `chart-2` and `chart-3` were the same colours as `success` and `warning`. No series matches a status colour now.
- Neighbouring series stay distinct for readers with red, green or blue-yellow colour blindness.
- If you drew gains and losses with `chart-2` and `chart-4`, use `success` and `destructive` instead: those two series
  are no longer green and red.
- Names and usage do not change. If you set your own `--chart-*` values, nothing changes for you. Charts with many
  series still need labels or a table, because colour alone cannot separate all eight for every reader.
