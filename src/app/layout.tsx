import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PairSpace — Meet. Code. Share. Ask AI.",
  description: "Pair programming made simple.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
