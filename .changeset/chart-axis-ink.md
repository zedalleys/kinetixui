---
"@kinetixui/ui": patch
---

Chart axis labels use the theme's muted colour again on Recharts 3.11, and a colour you set on an axis is kept.

Recharts 3.11 writes its default grey on each label, which beat the theme and left dark-mode labels at 2.5:1 on a
card. They are 7.3:1 now. On Recharts 3.10 the theme colour also replaced a `fill` or `stroke` you set on `<XAxis>` or
`<YAxis>`. Your colour now wins on both.
