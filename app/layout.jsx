import './globals.css';

export const metadata = {
  title: 'Compliance Triage Engine',
  description: 'Corporate compliance triage powered by Gemini 2.5 Pro',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
