# pictoqr (vendored)

The QR-art core of https://github.com/nejcar20/picto-qr (MIT, see LICENSE),
commit c8de73cf519292707bc450e0671654d67b23efe5 (2026-11-29). Only `src/art/`
and `src/qr/` are copied, unchanged. BREPcode's Picture QR maker
(viewer/pictureqr.js) imports `art/create.js` on demand; nothing here loads at startup.
