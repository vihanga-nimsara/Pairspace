/// <reference types="vite/client" />

import type { PairSpaceBridge } from "@pairspace/shared";

declare global {
  interface Window {
    pairspace: PairSpaceBridge;
  }
}

export {};
