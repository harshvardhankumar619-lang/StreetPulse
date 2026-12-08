/**
 * Civic issue categories for StreetPulse.
 *
 * This is the single source of truth for all categories and subcategories.
 * Both the reporting form and the database migration derive from this structure.
 * To add a new category, add it here — no other file needs changing.
 */

export interface IssueSubcategory {
  slug: string;
  label: string;
}

export interface IssueCategory {
  id: string;          // matches the slug stored in the DB
  slug: string;
  label: string;
  description: string;
  icon: string;        // MUI icon name string — resolved in the UI layer
  subcategories: IssueSubcategory[];
}

export const ISSUE_CATEGORIES: IssueCategory[] = [
  {
    id: 'roads',
    slug: 'roads',
    label: 'Roads & Infrastructure',
    description: 'Potholes, damaged roads, broken footpaths and road dividers.',
    icon: 'RoadIcon',
    subcategories: [
      { slug: 'pothole', label: 'Pothole' },
      { slug: 'damaged_road', label: 'Damaged road surface' },
      { slug: 'broken_footpath', label: 'Broken footpath' },
      { slug: 'damaged_divider', label: 'Damaged road divider' },
      { slug: 'damaged_public_infra', label: 'Damaged public infrastructure' },
    ],
  },
  {
    id: 'garbage',
    slug: 'garbage',
    label: 'Garbage & Sanitation',
    description: 'Garbage accumulation, overflowing dustbins, illegal dumping and unclean areas.',
    icon: 'DeleteIcon',
    subcategories: [
      { slug: 'garbage_accumulation', label: 'Garbage accumulation' },
      { slug: 'overflowing_dustbin', label: 'Overflowing dustbin' },
      { slug: 'illegal_dumping', label: 'Illegal garbage dumping' },
      { slug: 'unclean_area', label: 'Unclean public area' },
    ],
  },
  {
    id: 'water',
    slug: 'water',
    label: 'Water Supply',
    description: 'Water leakage, broken pipelines, water wastage and infrastructure damage.',
    icon: 'WaterIcon',
    subcategories: [
      { slug: 'water_leakage', label: 'Water leakage' },
      { slug: 'broken_pipeline', label: 'Broken pipeline' },
      { slug: 'water_wastage', label: 'Water wastage' },
      { slug: 'water_infra_damage', label: 'Water supply infrastructure damage' },
    ],
  },
  {
    id: 'drainage',
    slug: 'drainage',
    label: 'Drainage & Sewage',
    description: 'Blocked drainage, sewage overflow, open drains and damaged drainage systems.',
    icon: 'DrainageIcon',
    subcategories: [
      { slug: 'blocked_drainage', label: 'Blocked drainage' },
      { slug: 'sewage_overflow', label: 'Sewage overflow' },
      { slug: 'open_drain', label: 'Open drain' },
      { slug: 'damaged_drainage', label: 'Damaged drainage system' },
    ],
  },
  {
    id: 'streetlight',
    slug: 'streetlight',
    label: 'Streetlights & Electricity',
    description: 'Streetlight faults, damaged poles and exposed electrical infrastructure.',
    icon: 'LightbulbIcon',
    subcategories: [
      { slug: 'light_not_working', label: 'Streetlight not working' },
      { slug: 'flickering_light', label: 'Flickering light' },
      { slug: 'damaged_pole', label: 'Damaged streetlight pole' },
      { slug: 'exposed_electrical', label: 'Exposed public electrical infrastructure' },
      { slug: 'light_on_daytime', label: 'Light on during daylight' },
    ],
  },
  {
    id: 'public_property',
    slug: 'public_property',
    label: 'Public Property',
    description: 'Damaged bus stops, benches and other public facilities.',
    icon: 'ChairIcon',
    subcategories: [
      { slug: 'damaged_bus_stop', label: 'Damaged bus stop' },
      { slug: 'damaged_bench', label: 'Damaged bench' },
      { slug: 'damaged_public_facility', label: 'Damaged public facility' },
    ],
  },
  {
    id: 'parks',
    slug: 'parks',
    label: 'Parks & Gardens',
    description: 'Poorly maintained parks, damaged playground equipment and broken garden infrastructure.',
    icon: 'ParkIcon',
    subcategories: [
      { slug: 'poorly_maintained_park', label: 'Poorly maintained park' },
      { slug: 'damaged_playground', label: 'Damaged playground equipment' },
      { slug: 'broken_garden_infra', label: 'Broken garden infrastructure' },
    ],
  },
  {
    id: 'public_toilets',
    slug: 'public_toilets',
    label: 'Public Toilets',
    description: 'Unclean facilities, damaged infrastructure and water supply problems.',
    icon: 'ToiletIcon',
    subcategories: [
      { slug: 'unclean_toilet', label: 'Unclean public toilet' },
      { slug: 'damaged_toilet_facility', label: 'Damaged facility' },
      { slug: 'toilet_water_problem', label: 'Water supply problem' },
    ],
  },
  {
    id: 'environment',
    slug: 'environment',
    label: 'Environmental Issues',
    description: 'Illegal waste dumping, public-area pollution and burning of waste.',
    icon: 'EcoIcon',
    subcategories: [
      { slug: 'illegal_waste_dump', label: 'Illegal waste dumping' },
      { slug: 'public_pollution', label: 'Public-area pollution' },
      { slug: 'waste_burning', label: 'Burning of waste' },
    ],
  },
  {
    id: 'stray_animals',
    slug: 'stray_animals',
    label: 'Stray Animals',
    description: 'Stray animal-related public concerns and sanitation problems.',
    icon: 'PetsIcon',
    subcategories: [
      { slug: 'stray_animal_concern', label: 'Stray animal public concern' },
      { slug: 'animal_sanitation', label: 'Animal-related sanitation problem' },
    ],
  },
  {
    id: 'encroachment',
    slug: 'encroachment',
    label: 'Encroachment',
    description: 'Footpath obstructions, public-space obstructions and unauthorized occupation.',
    icon: 'BlockIcon',
    subcategories: [
      { slug: 'footpath_obstruction', label: 'Footpath obstruction' },
      { slug: 'public_space_obstruction', label: 'Public-space obstruction' },
      { slug: 'unauthorized_occupation', label: 'Unauthorized occupation of public infrastructure' },
    ],
  },
  {
    id: 'public_safety',
    slug: 'public_safety',
    label: 'Public Safety',
    description: 'Open manholes, damaged barriers and unsafe public infrastructure.',
    icon: 'SecurityIcon',
    subcategories: [
      { slug: 'open_manhole', label: 'Open manhole' },
      { slug: 'damaged_barrier', label: 'Damaged public barrier' },
      { slug: 'unsafe_infra', label: 'Unsafe public infrastructure' },
    ],
  },
];

/** Flat map for fast lookup: slug → category */
export const CATEGORY_BY_SLUG = new Map(
  ISSUE_CATEGORIES.map((c) => [c.slug, c]),
);

/** Get a category by slug */
export function getCategoryBySlug(slug: string): IssueCategory | undefined {
  return CATEGORY_BY_SLUG.get(slug);
}

/** Get a subcategory label from a category slug + subcategory slug */
export function getSubcategoryLabel(categorySlug: string, subcategorySlug: string): string {
  const cat = getCategoryBySlug(categorySlug);
  if (!cat) return subcategorySlug;
  return cat.subcategories.find((s) => s.slug === subcategorySlug)?.label ?? subcategorySlug;
}

/** Get the display label for a category slug */
export function getCategoryLabel(slug: string): string {
  return getCategoryBySlug(slug)?.label ?? slug;
}

/**
 * Legacy compatibility: maps old fault_category strings to new category slugs.
 * Used during migration period so old reports display correctly.
 */
export const LEGACY_CATEGORY_MAP: Record<string, { category: string; subcategory: string }> = {
  'Streetlight not working': { category: 'streetlight', subcategory: 'light_not_working' },
  'Flickering light': { category: 'streetlight', subcategory: 'flickering_light' },
  'Damaged streetlight': { category: 'streetlight', subcategory: 'damaged_pole' },
  'Light on during daylight': { category: 'streetlight', subcategory: 'light_on_daytime' },
  'Other': { category: 'streetlight', subcategory: 'light_not_working' },
};
