export const CATEGORY_LABELS = {
  "pothole": "Pothole",
  "damaged_road": "Damaged road",
  "footpath": "Damaged footpath",
  "signal": "Broken traffic signal",
  "road_sign": "Damaged road sign",
  "obstruction": "Road obstruction",
  "manhole": "Open or damaged manhole",
  "drain": "Blocked drain",
  "waterlogging": "Waterlogging",
  "pipe_leak": "Water pipe leakage",
  "sewage": "Sewage overflow",
  "wiring": "Exposed electrical wiring",
  "pole": "Damaged electrical pole",
  "streetlight": "Non-functional streetlight",
  "garbage": "Garbage accumulation",
  "fallen_tree": "Fallen tree",
  "structure": "Unsafe public structure",
  "facility": "Damaged public facility",
  "other": "Other hazard"
} as const;

export const categoryGroups = {
  "Roads and transport": [
    "pothole",
    "damaged_road",
    "footpath",
    "signal",
    "road_sign",
    "obstruction"
  ],
  "Water and drainage": [
    "manhole",
    "drain",
    "waterlogging",
    "pipe_leak",
    "sewage"
  ],
  "Electrical infrastructure": [
    "wiring",
    "pole",
    "streetlight"
  ],
  "Sanitation and public infrastructure": [
    "garbage",
    "fallen_tree",
    "structure",
    "facility"
  ]
} as const;
