/**
 * Centralized English UI copy structured for future localization (bn, hi).
 */
export const messages = {
  app: {
    name: "CivicShield",
    disclaimerShort: "Academic project · No municipal affiliation",
    disclaimerFull:
      "Academic civic-hazard prototype covering Durgapur and Bardhaman, West Bengal. Not affiliated with any municipality or government dispatch service.",
    reportHazard: "Report a hazard",
    signIn: "Sign in",
    signOut: "Sign out",
    myReports: "My reports",
    mapView: "Public map",
  },
  auth: {
    title: "Sign in with Google",
    subtitle:
      "Sign in to submit hazard reports, track your submissions, or access your assigned workspace.",
    googleButton: "Continue with Google",
    privacyNote:
      "Public browsing requires no account. Google authentication is used only to verify your identity for submissions and private tracking.",
    newAccountNote:
      "New Google accounts are registered as citizens. Authority access is assigned separately by an administrator.",
    cancelled: "Google sign-in was cancelled. No session was created.",
    failed: "Unable to complete Google sign-in. Please try again.",
    sessionExpired: "Your session has expired. Sign in again to continue.",
    accessDenied: "Access to this workspace is restricted to authorized roles.",
  },
  map: {
    locationPromptTitle: "Location access",
    locationPromptBody:
      "Allow location once to center the map near you in Durgapur or Bardhaman. Location is not stored.",
    useMyLocation: "Use my location",
    recenter: "Recenter",
    locating: "Locating…",
    locationDenied:
      "Location permission was denied. Select a city or pan the map manually.",
    locationUnavailable:
      "Location is unavailable on this device. Browse by city or move the map.",
    locationTimeout:
      "Location request timed out. Select a city or try again.",
    locationGranted: "Map centered near your approximate location.",
    outsideAreas:
      "Your current location is outside Durgapur and Bardhaman. Showing the selected city.",
    filters: "Filters",
    allCategories: "All categories",
    allStatuses: "All statuses",
    loadMore: "Load more",
    loadingHazards: "Loading public hazards…",
    noHazards: "No published hazards match this view and filter.",
    noHazardsHint: "Try moving the map, switching cities, or clearing filters.",
    serviceAreasError: "Unable to load supported service areas.",
    reportingDisabled:
      "Hazard reporting is currently disabled for this service area.",
    publicPrivacyNote:
      "Public markers show only verifier-approved hazards with generalized coordinates. Reporter details, descriptions, and photos are excluded.",
  },
  report: {
    outsideServiceArea:
      "Selected coordinates are outside supported reporting areas (Durgapur and Bardhaman).",
    areaDisabled: "Reporting is currently disabled for the selected city.",
    wardNote:
      "Verified municipal ward boundaries are not loaded. Leave ward as unmapped for manual department routing, or enter a local reference.",
  },
} as const;
