/**
 * Centralized English UI copy structured for future localization (bn, hi).
 */
export const messages = {
  app: {
    name: "CivicShield",
    disclaimerShort: "Academic project · No municipal affiliation",
    disclaimerFull:
      "Academic civic-hazard prototype covering Durgapur and Burdwan, West Bengal. Not affiliated with any municipality or government dispatch service.",
    reportHazard: "Report a hazard",
    reportingPaused: "Reporting paused",
    reportUnavailable: "Reporting unavailable",
    checkingCoverage: "Checking area…",
    signIn: "Sign in",
    signOut: "Sign out",
    myReports: "My reports",
    mapView: "Public map",
  },
  theme: {
    label: "Theme",
    system: "System",
    light: "Light",
    dark: "Dark",
  },
  auth: {
    title: "Sign in with Google",
    subtitle:
      "Sign in to submit hazard reports, track your submissions, or access your assigned workspace.",
    googleButton: "Continue with Google",
    privacyNote:
      "Public browsing requires no account. Google authentication is used only to verify your identity for submissions and private tracking.",
    newAccountNote:
      "New Google accounts are registered as citizens. Authority access is assigned separately by the project owner.",
    cancelled: "Google sign-in was cancelled. No session was created.",
    failed: "Unable to complete Google sign-in. Please try again.",
    sessionExpired: "Your session has expired. Sign in again to continue.",
    accessDenied: "Access to this workspace is restricted to authorized roles.",
  },
  map: {
    locationPromptTitle: "Location access",
    locationPromptBody:
      "Allow location once to center the map near you in Durgapur or Burdwan. Location is not stored.",
    useMyLocation: "Use my location",
    recenter: "Recenter",
    locating: "Locating…",
    locationDenied:
      "Location permission was denied. Choose a city or pan the map manually.",
    locationUnavailable:
      "Location is unavailable on this device. Browse by city or move the map.",
    locationTimeout:
      "Location request timed out. Select a city or try again.",
    locationGranted: "Map centered near your approximate location.",
    outsideAreas:
      "Your current location is outside Durgapur and Burdwan. Showing the selected city.",
    filters: "Filters",
    allCategories: "All categories",
    allStatuses: "All statuses",
    loadMore: "Load more",
    loadingHazards: "Loading public hazards…",
    noHazards: "No published hazards match this view and filter.",
    noHazardsHint: "Try moving the map, switching cities, or clearing filters.",
    serviceAreasError: "Unable to load supported service areas.",
    reportingAreasError:
      "Reporting is temporarily unavailable because service area coverage could not be verified. You can still browse the map.",
    reportingDisabled: (cityName: string) =>
      `New hazard reporting is currently disabled for ${cityName}. Choose another enabled city to report a hazard.`,
    reportingUnconfigured: (cityName: string) =>
      `No active reporting area is configured for ${cityName}.`,
    publicPrivacyNote:
      "Public markers show only verifier-approved hazards with generalized coordinates. Reporter details, descriptions, and photos are excluded.",
  },
  report: {
    outsideServiceArea: (cityName: string) =>
      `The selected pin is outside supported reporting areas (${cityName}). Move the pin inside ${cityName} or switch cities.`,
    areaDisabled: (cityName: string) =>
      `New hazard reporting is currently disabled for ${cityName}.`,
    areasLoadFailed:
      "Service area coverage could not be loaded. Retry before submitting a report.",
    wardNote:
      "The server checks the pin against verified wards. Unmapped reports go to manual assignment.",
  },
} as const;
