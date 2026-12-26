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
    newAccountNote:
      "New Google accounts are registered as citizens. Authority access is assigned separately by the project owner.",
    cancelled: "Google sign-in was cancelled. No session was created.",
    failed: "Unable to complete Google sign-in. Please try again.",
    sessionExpired: "Your session has expired. Sign in again to continue.",
    accessDenied: "Access to this workspace is restricted to authorized roles.",
  },
  map: {
    useMyLocation: "Use my location",
    locating: "Locating…",
    locationDenied:
      "Location permission was denied. Browse by city instead.",
    locationUnavailable:
      "Location is unavailable. Browse by city instead.",
    locationTimeout:
      "Location request timed out. Select a city or try again.",
    locationGranted: "Map centered near your approximate location.",
    outsideAreas:
      "Location outside the map area. Showing the selected city.",
    allCategories: "All categories",
    allStatuses: "All statuses",
    loadMore: "Load more",
    loadingHazards: "Loading public hazards…",
    noHazards: "No published hazards match this view",
    noHazardsHint: "Move the map or choose another city to see more of the area.",
    serviceAreasError: "Unable to load supported service areas.",
    reportingAreasError:
      "Reporting is temporarily unavailable because service area coverage could not be verified. You can still browse the map.",
    reportingDisabled: (cityName: string) =>
      `New hazard reporting is currently disabled for ${cityName}.`,
    reportingUnconfigured: (cityName: string) =>
      `No active reporting area is configured for ${cityName}.`,
    publicPrivacyNote:
      "Only reviewed details appear here. A pin may show the exact location or an approximate area.",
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
