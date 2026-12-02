# P11 FileUpload integrity

Existing `KinetixFileUpload`, `KinetixFileUploadItem`, `KinetixUploadFile` and `formatBytes` identities and signatures are preserved.

- `size = 0L` is known and displays `0 B`; `null` and negative metadata stay unspecified (empty display), never invented zero. Valid nonzero formatting is unchanged.
- `progress` is a supplied percentage. Finite values from 0 through100 expose a determinate normalized accessibility range. Missing, negative, out-of-range and nonfinite values are indeterminate, never coerced to completed success. The track stays static; it does not simulate transport.
- Uploading, Uploaded and Error are supplied facts. Reaching100percent does not turn Loading into Uploaded; only the parent supplies that status.
- File rows use caller IDs as Compose keys, preserving the correct focused remove control when accepted records reorder. IDs must be unique and stable. Duplicate filenames remain distinct records; remove emits exact ID, accepted records remain controlled and errors persist until the parent changes them.
- Browse is an intent callback. No picker, actual file access, network upload, storage, document review or backend authority is implemented. Existing enabled behavior controls browsing; file action policy remains supplied by callbacks.

File names retain existing one-line presentation; full visual inspection of arbitrary long names is not claimed. Metadata uses existing localization/RTL conventions. A measured host RTL text-layout test passes without a new directional production override; a screenshot alone does not justify changing native bidi behavior.

`tools/p11-compose-consumer` builds an isolated Android application against the actual content-addressed AAR, never workspace library sources. The first consumer build refused offline because ActivityCompose1.11.0 requested uncached core1.13.0 AARs; only that disposable consumer pins installed core/core-ktx1.13.1. No production dependency, SDK or wrapper version changed. Its chooser adapter is synthetic, not actual native chooser acceptance.

The own-app instrumentation inspects Android `AccessibilityNodeInfo` state/range and controlled updates. It does not enable TalkBack, operate a physical device, alter system preferences or claim spoken output. Native OS trees are unmerged: associate Uploading groups with their own filename/progress descendants. Fresh inspection clears the public UiAutomation cache after updates; original association/cache failures remain retained.

Earlier dark screenshots used an unthemed Material Surface and are excluded from dark visual acceptance. Final consumers explicitly use Kinetix surface/content tokens and safe system insets. Production theme/token source is unchanged.
