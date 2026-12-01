import { useCallback, useEffect, useState } from "react";
import type { CalAccount, CalBooking, CalEventType } from "@pairspace/shared";

export type CalcomState = {
  status: "idle" | "loading" | "ready" | "error";
  connected: boolean;
  account: CalAccount | null;
  eventTypes: CalEventType[];
  bookings: CalBooking[];
  error: string | null;
  connect: (apiKey: string) => Promise<{ ok: boolean; error?: string }>;
  disconnect: () => Promise<void>;
  refresh: () => Promise<void>;
};

const POLL_MS = 120_000;

export function useCalcom(): CalcomState {
  const [status, setStatus] = useState<CalcomState["status"]>("idle");
  const [connected, setConnected] = useState(false);
  const [account, setAccount] = useState<CalAccount | null>(null);
  const [eventTypes, setEventTypes] = useState<CalEventType[]>([]);
  const [bookings, setBookings] = useState<CalBooking[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!window.pairspace?.cal) return;
    setError(null);
    try {
      const state = await window.pairspace.cal.state();
      setConnected(state.connected);
      setAccount(state.account);
      if (!state.connected) {
        setEventTypes([]);
        setBookings([]);
        setStatus("ready");
        return;
      }
      const [types, upcoming] = await Promise.all([
        window.pairspace.cal.eventTypes(),
        window.pairspace.cal.bookings(),
      ]);
      if (types.ok) setEventTypes(types.data);
      else setError(types.error);
      if (upcoming.ok) setBookings(upcoming.data);
      else if (!types.ok) setError(upcoming.error);
      setStatus("ready");
    } catch {
      setStatus("error");
      setError("Could not reach Cal.com.");
    }
  }, []);

  useEffect(() => {
    setStatus("loading");
    void load();
  }, [load]);

  useEffect(() => {
    if (!connected) return undefined;
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [connected, load]);

  const connect = useCallback(
    async (apiKey: string) => {
      if (!window.pairspace?.cal) return { ok: false, error: "Cal.com bridge unavailable." };
      setError(null);
      const result = await window.pairspace.cal.connect(apiKey);
      if (!result.ok) {
        setError(result.error);
        return { ok: false, error: result.error };
      }
      setAccount(result.data);
      setConnected(true);
      await load();
      return { ok: true };
    },
    [load],
  );

  const disconnect = useCallback(async () => {
    await window.pairspace.cal.disconnect();
    setConnected(false);
    setAccount(null);
    setEventTypes([]);
    setBookings([]);
    setError(null);
  }, []);

  return {
    status,
    connected,
    account,
    eventTypes,
    bookings,
    error,
    connect,
    disconnect,
    refresh: load,
  };
}
