# Toast/Alert [[toast-alert]]

**Type:** Feedback
**Category:** Notification
**Purpose:** Inline/transient feedback for success, error, notices.

---

## Overview

Surfaces correctness-critical feedback: payment confirmed, payment failed, illegal transition rejected, refund issued, retry. Tone: trustworthy, names the cause on errors (the DX promise).

---

## Variants

success · error · warning · info · inline vs toast.

---

## States

- success
- error
- warning
- info

---

## Styling

Semantic bg/border by type; message `text-sm`; error uses `error`/destructive.

---

## Behavior

Auto-dismiss success; persistent for errors needing action; never papers over money/error moments.

---

## Accessibility

**ARIA:** role=alert (errors) / status (success); dismissible.

---

## Usage

### When to Use
Any transactional feedback.

### When Not to Use
Empty data (use EmptyState).

### Best Practices
- Name the cause on errors
- No emoji-spam on money moments
- Outcome + next action

---

## Used In

**Pages:** 1

- many (checkout, dispatch, refund, auth, editor)

---

## Related Components

EmptyState

---

## Version History

**Created:** 2026-06-27 (extracted from Phase 4 specs)
**Last Updated:** 2026-06-27

---

## Notes

Embodies the provisional tone of voice.
