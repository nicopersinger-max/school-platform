import type { Metadata } from 'next';
import './globals.css';
import { Nav } from '@/components/nav';
import { ChatbotWidget } from '@/app/chatbot/chatbot-widget';
import { SessionProvider } from '@/lib/use-session';

export const metadata: Metadata = {
  title: 'School Portal',
  description: 'A Canvas-style school portal for Admins, Teachers, and Students.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <SessionProvider>
          <Nav />
          {children}
          <ChatbotWidget />
        </SessionProvider>
      </body>
    </html>
  );
}
