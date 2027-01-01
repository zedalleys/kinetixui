import "@kinetixui/tokens/css";
import "@kinetixui/tokens/css/dark";
import "./globals.css";

export default function Layout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
