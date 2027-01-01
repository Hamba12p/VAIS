import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import ScrollProgress from "@/components/ui/ScrollProgress";
import PageTransition from "@/components/layout/PageTransition";
import "@/styles/studio.css";
import "@/styles/gallery.css";
import "@/styles/instrument.css";
import "@/styles/signal-accents.css";
import "@/styles/dimensional.css";
import "@/styles/inquiry.css";
import "@/styles/field-journal.css";
import "@/styles/track-record.css";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return <>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <ScrollProgress /><Navbar />
    <main id="main-content" className="site-main flex-1" tabIndex={-1}>
      <PageTransition>{children}</PageTransition>
    </main>
    <Footer />
  </>;
}
