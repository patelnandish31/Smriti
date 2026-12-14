import { useEffect, useState } from 'react';
import './index.css';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { WorkspaceShowcase } from './components/WorkspaceShowcase';
import { DemoSection } from './components/DemoSection';
import { ActionCenterSection } from './components/ActionCenterSection';
import { AppTourSection } from './components/AppTourSection';
import { ExtensionSection } from './components/ExtensionSection';
import { PricingSection } from './components/PricingSection';
import { FAQSection } from './components/FAQSection';
import { CTASection } from './components/CTASection';
import { Footer } from './components/Footer';
import { DownloadModal } from './components/DownloadModal';

export default function App() {
  const [showDownload, setShowDownload] = useState(false);
  const openDownload = () => setShowDownload(true);
  /* ── Scroll-reveal observer ── */
  useEffect(() => {
    const obs = new IntersectionObserver(
      entries => entries.forEach(e => e.isIntersecting && e.target.classList.add('in')),
      { threshold: 0.08, rootMargin: '0px 0px -40px 0px' }
    );
    document.querySelectorAll('.rv').forEach(el => obs.observe(el));
    return () => obs.disconnect();
  }, []);

  return (
    <>
      <Navbar />
      <main>
        <Hero onDownload={openDownload} />
        <WorkspaceShowcase />
        <DemoSection />
        <ActionCenterSection />
        <AppTourSection />
        <ExtensionSection />
        <PricingSection onDownload={openDownload} />
        <FAQSection />
        <CTASection onDownload={openDownload} />
      </main>
      <Footer />
      {showDownload && <DownloadModal onClose={() => setShowDownload(false)} />}
    </>
  );
}
