-- Soft-hide packages (keep order history) and two homepage video slots (top, bottom).

ALTER TABLE package_catalog
  ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;

-- Existing 'home' showcase becomes the top slot; add an empty bottom slot.
UPDATE category_showcase_videos SET category = 'top' WHERE category = 'home';

INSERT INTO category_showcase_videos (id, category)
SELECT 'scv_slot_top_default', 'top'
 WHERE NOT EXISTS (SELECT 1 FROM category_showcase_videos WHERE category = 'top');

INSERT INTO category_showcase_videos (id, category)
SELECT 'scv_slot_bottom_default', 'bottom'
 WHERE NOT EXISTS (SELECT 1 FROM category_showcase_videos WHERE category = 'bottom');

ALTER TABLE category_showcase_videos
  ADD COLUMN IF NOT EXISTS heading TEXT;
