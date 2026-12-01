# Controlled Calendar reference product

Synthetic fixtures, not a public block or booking service. The parent owns `selectedDate`, `month`, availability and callback acceptance; the reference can reject or delay updates. Calendar owns only transient focus. Month/date are strict Gregorian civil strings, locale is presentation and week start is explicit. No system picker, real user data or network operation.

For packed acceptance, copy this fixture into an isolated consumer, replace only `../../src/public-api` with `@kinetixui/angular`, install a content-addressed actual package tarball, then run `consumer-build.mjs` with that consumer root and output directory. Keep explicit UTC formatting and `calendar:gregory`, including Arabic. Existing tokens and package CSS are loaded from real installed exports.
