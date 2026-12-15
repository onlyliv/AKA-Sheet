# 1.11.5-beta.1 · Android note input fixes

## Text note

Window resize invalidated ReaderSelection, which also cancelled Notes. A second settings resize listener independently did the same. Both now retain text drafts on height-only resize at the original window width. Keyboard layout updates reposition the editor without changing stored anchors or reflowing the EPUB frame. A delayed pointercancel from an already-finished region selection cannot cancel the newly opened editor.

Width changes, book/page changes, explicit cancel and normal save still use existing invalidation. Width changes are not claimed to be keyboard-only.

## Drawing

Both region notes and whole-page mode use DrawingInput from note-drawing.js. With no pen observed in Auto, one finger inks, two fingers pan; the provisional stroke is rolled back before panning. An incomplete two-finger gesture cannot leave a saved dot or resume drawing until all contacts lift. Actual pen events select pen-priority behavior: pen draws, fingers pan, resting palms do not move the page during a pen stroke. Coordinates, undo, cancellation, limits and durable stroke saving remain in their existing owners.

Input selectors share Auto / Finger / Pen priority for this page session. No local storage preference or Drive record was added. Web pointerType identifies the event device; it is not a connected-pen inventory. A connected but unused pen may not yet be observed; after removing a pen, Finger can be selected explicitly. No physical attachment/detachment detection is claimed.

References inspected 2026-12-14:
- https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/pointerType
- https://www.w3.org/TR/pointerevents/

## Validation

- drawing-input.cjs: finger ink, two-finger rollback/centroid pan, suppression after lifting one contact, pen detection/palm blocking, explicit finger override, cancellation/reset.
- drawing-mode.cjs: actual whole-page touch handlers, cancelled two-finger stroke never saves, finger stroke persistence, existing pen/mouse, undo/redo, store failure and concurrent fork protection.
- notes.cjs: actual region handlers, finger drawing/two-finger rollback, keyboard resize in both app/settings paths keeps editor, width-change policy, existing editing/save/delete/position tests.
- Full tests/*.cjs suite and server/i18n build run before publication.

No Y700/Android hardware is available in this environment. Actual keyboard animations, stylus hover and OEM event ordering require device confirmation. Main is unchanged.
