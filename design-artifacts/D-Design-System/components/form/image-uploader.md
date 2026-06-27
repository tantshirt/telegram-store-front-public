# ImageUploader [[image-uploader]]

**Type:** Form
**Category:** Upload
**Purpose:** Product image upload to R2.

---

## Overview

Presigned R2 uploads, client-side downscale before upload (stack spec). Thumbnails + remove.

---

## Variants

This component has no variants.

---

## States

- empty
- uploading
- uploaded
- error

---

## Styling

Thumbnail grid gap `space-sm`; add tile dashed; progress in `accent`.

---

## Behavior

Client downscale → presigned PUT to R2; reorder/remove; reactive images.

---

## Accessibility

**ARIA:** button 'Upload image'; progress announced; alt prompt.

---

## Usage

### When to Use
Product editor.

### When Not to Use
Private/small assets (Convex File Storage).

### Best Practices
- Downscale before upload
- Show progress

---

## Used In

**Pages:** 1

- 5.2 product-editor

---

## Related Components

FormField

---

## Version History

**Created:** 2026-06-27 (extracted from Phase 4 specs)
**Last Updated:** 2026-06-27

---

## Notes

Public images → R2.
