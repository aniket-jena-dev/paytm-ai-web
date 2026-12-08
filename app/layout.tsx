import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "PAI (Paytm AI)", description: "Customer engagement workspace" };
const restoreTheme = "try { const theme = localStorage.getItem('pai-theme'); if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme; } catch {}";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: restoreTheme }} /></head>
      <body>{children}</body>
    </html>
  );
}
