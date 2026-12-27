import "server-only";

// Bound each outbound Auth, database and Storage exchange, including body reads.
// A deadline never retries a write. The client retains the operation receipt ID.
export function upstream(signal?:AbortSignal):typeof fetch {
  return (input,init) => {
    const deadline=AbortSignal.timeout(10_000);
    const requestSignal=init?.signal ?? (input instanceof Request ? input.signal : undefined);
    const signals=[deadline];
    if(signal) signals.push(signal);
    if(requestSignal) signals.push(requestSignal);
    return fetch(input,{...init,cache:"no-store",signal:AbortSignal.any(signals)});
  };
}
