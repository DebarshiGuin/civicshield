const destinations = new Set(["/", "/citizen", "/citizen/report", "/citizen/profile", "/citizen/preferences", "/authority",
  "/authority/profile", "/authority/preferences", "/authority/admin", "/authority/staff", "/authority/supervisor", "/authority/verifier"]);

export function safeNext(value: string) {
  return destinations.has(value) || /^\/citizen\/tickets\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
}

export function matchesRole(role: string, path: string) {
  if (path === "/") return true;
  if (role === "citizen") return path === "/citizen" || path.startsWith("/citizen/");
  return path === "/authority" || path === "/authority/profile" || path === "/authority/preferences" || path === "/authority/" + role;
}

export function loginDestination(role:string,next:string) {
  if(next!=="/"&&safeNext(next)&&matchesRole(role,next))return next;
  return role==="citizen"?"/":"/authority/"+role;
}

export function safeInternalPath(value: string | null, fallback = "/citizen") {
  return value && safeNext(value) ? value : safeNext(fallback) ? fallback : "/citizen";
}
