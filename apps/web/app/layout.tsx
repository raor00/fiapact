/**
 * Root layout — stub.
 *
 * TODO(web): replace with the real shell (nav, session, devnet banner).
 * The banner text "Pilot MVP · devnet · test data" is a product requirement:
 * the funder must never mistake test tokens for real money.
 */
export const metadata = {
  title: "Fiapact — funder panel (skeleton)",
  description: "Pre-hackathon skeleton. Devnet only. Test data only.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {/* TODO(web): devnet banner component */}
        {children}
      </body>
    </html>
  );
}
