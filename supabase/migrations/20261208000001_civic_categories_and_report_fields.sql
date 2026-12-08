/*
# Phase 1 — Civic Issue Categories & Extended Report Fields

## Summary
Extends StreetPulse from a streetlight-only system into a general civic issue
reporting platform by:

1. Creating an `issue_categories` table that stores the top-level civic issue
   categories (roads, garbage, water, etc.) with slugs and metadata.

2. Seeding all 12 initial categories defined in src/lib/categories.ts.

3. Adding two new nullable columns to `reports`:
   - `category_slug`  — references issue_categories(slug), replaces fault_category
     for new submissions. Old rows keep their fault_category value and have NULL here.
   - `subcategory`    — free-text slug for the sub-type within the category.

4. Creating a spatial index on (latitude, longitude) for future nearby-issue queries
   (Phase 3 PostGIS). Stored as separate numeric columns that already exist.

## Backward Compatibility
- `fault_category` column is NOT dropped. All existing reports keep their data.
- New reports write to `category_slug` + `subcategory`; `fault_category` receives
  a mapped fallback value for admin displays that still reference it.
- All existing RLS policies are unchanged.
- The reference_number trigger is unchanged.

## Security
- RLS on `issue_categories` allows any authenticated user to SELECT.
- No citizen can INSERT/UPDATE/DELETE categories (no policy granted).
*/

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. issue_categories table
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS issue_categories (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        text        NOT NULL UNIQUE,
  name        text        NOT NULL,
  description text,
  icon        text,
  is_active   boolean     NOT NULL DEFAULT true,
  sort_order  integer     NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE issue_categories ENABLE ROW LEVEL SECURITY;

-- Any authenticated user can read categories (needed for the report form)
DROP POLICY IF EXISTS "issue_categories_select_authenticated" ON issue_categories;
CREATE POLICY "issue_categories_select_authenticated" ON issue_categories
  FOR SELECT TO authenticated USING (true);

-- Public (anon) can also read — needed for the public issues discovery page (Phase 3)
DROP POLICY IF EXISTS "issue_categories_select_anon" ON issue_categories;
CREATE POLICY "issue_categories_select_anon" ON issue_categories
  FOR SELECT TO anon USING (is_active = true);

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Seed categories
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO issue_categories (slug, name, description, icon, sort_order) VALUES
  ('roads',          'Roads & Infrastructure',   'Potholes, damaged roads, broken footpaths and road dividers.',                           'road',           1),
  ('garbage',        'Garbage & Sanitation',      'Garbage accumulation, overflowing dustbins, illegal dumping and unclean areas.',          'delete',         2),
  ('water',          'Water Supply',              'Water leakage, broken pipelines, water wastage and infrastructure damage.',               'water',          3),
  ('drainage',       'Drainage & Sewage',         'Blocked drainage, sewage overflow, open drains and damaged drainage systems.',            'drainage',       4),
  ('streetlight',    'Streetlights & Electricity','Streetlight faults, damaged poles and exposed electrical infrastructure.',               'lightbulb',      5),
  ('public_property','Public Property',           'Damaged bus stops, benches and other public facilities.',                                 'chair',          6),
  ('parks',          'Parks & Gardens',           'Poorly maintained parks, damaged playground equipment and broken garden infrastructure.', 'park',           7),
  ('public_toilets', 'Public Toilets',            'Unclean facilities, damaged infrastructure and water supply problems.',                   'wc',             8),
  ('environment',    'Environmental Issues',      'Illegal waste dumping, public-area pollution and burning of waste.',                      'eco',            9),
  ('stray_animals',  'Stray Animals',             'Stray animal-related public concerns and sanitation problems.',                           'pets',          10),
  ('encroachment',   'Encroachment',              'Footpath obstructions, public-space obstructions and unauthorized occupation.',           'block',         11),
  ('public_safety',  'Public Safety',             'Open manholes, damaged barriers and unsafe public infrastructure.',                      'security',      12)
ON CONFLICT (slug) DO UPDATE SET
  name        = EXCLUDED.name,
  description = EXCLUDED.description,
  icon        = EXCLUDED.icon,
  sort_order  = EXCLUDED.sort_order;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Extend reports table
-- ─────────────────────────────────────────────────────────────────────────────

-- category_slug: references issue_categories.slug, nullable (legacy rows = NULL)
ALTER TABLE reports
  ADD COLUMN IF NOT EXISTS category_slug text REFERENCES issue_categories(slug) ON DELETE SET NULL;

-- subcategory: free-text slug, nullable
ALTER TABLE reports
  ADD COLUMN IF NOT EXISTS subcategory text;

-- Index to speed up category-based filtering
CREATE INDEX IF NOT EXISTS idx_reports_category_slug ON reports(category_slug);

-- Composite index for lat/lng — used by future spatial queries (Phase 3)
CREATE INDEX IF NOT EXISTS idx_reports_lat_lng ON reports(latitude, longitude)
  WHERE latitude IS NOT NULL AND longitude IS NOT NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Backfill category_slug for existing streetlight reports
-- ─────────────────────────────────────────────────────────────────────────────
UPDATE reports
SET
  category_slug = 'streetlight',
  subcategory   = CASE fault_category
    WHEN 'Streetlight not working'  THEN 'light_not_working'
    WHEN 'Flickering light'         THEN 'flickering_light'
    WHEN 'Damaged streetlight'      THEN 'damaged_pole'
    WHEN 'Light on during daylight' THEN 'light_on_daytime'
    ELSE 'light_not_working'
  END
WHERE category_slug IS NULL
  AND fault_category IS NOT NULL
  AND fault_category != '';

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Grant SELECT on issue_categories to authenticated + anon
-- ─────────────────────────────────────────────────────────────────────────────
GRANT SELECT ON issue_categories TO authenticated, anon;

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Extend the column-level UPDATE grant on reports to include new columns
--
-- Migration 20261101133350 revokes full UPDATE on reports and grants only
-- specific columns. The two new columns added above must be explicitly granted
-- or citizens will get a permission error when inserting/updating reports.
-- INSERT is not affected by column-level UPDATE grants, but explicit grants
-- keep the privilege model consistent and prevent surprises if UPDATE paths
-- are added later.
-- ─────────────────────────────────────────────────────────────────────────────
GRANT UPDATE (category_slug, subcategory) ON reports TO authenticated;
