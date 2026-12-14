"use client";

import { useState } from "react";

export function Portrait({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  // Agent photos may be served from any profile image provider.
  return <img src={url} alt="" onError={() => setFailed(true)} />;
}
