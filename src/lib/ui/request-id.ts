"use client";

import { useCallback, useRef } from "react";

/**
 * Generates a single UUID per logical submission attempt and reuses it on
 * retries of the same payload signature. Call reset() after success or when
 * starting a brand new submission.
 */
export function useRequestId() {
  const ref = useRef<{ signature: string; id: string } | null>(null);

  const getRequestId = useCallback((payloadSignature: string): string => {
    if (ref.current && ref.current.signature === payloadSignature) {
      return ref.current.id;
    }
    const id = crypto.randomUUID();
    ref.current = { signature: payloadSignature, id };
    return id;
  }, []);

  const reset = useCallback(() => {
    ref.current = null;
  }, []);

  return { getRequestId, reset };
}
