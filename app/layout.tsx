import type { Metadata } from "next";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: "PAI (Paytm AI)",
  description: "Customer engagement workspace",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider attribute="data-theme" storageKey="pai-theme">
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
