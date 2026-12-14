import { useEffect, useState } from 'react';
import { Sun, Moon, Menu, X } from 'lucide-react';

export const Navbar = () => {
  const [onHero, setOnHero] = useState(true);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      // Switch once the user has scrolled past ~80% of the viewport height
      setOnHero(window.scrollY < window.innerHeight * 0.8);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);
    if (nextTheme === 'dark') {
      document.body.classList.add('dark-theme');
    } else {
      document.body.classList.remove('dark-theme');
    }
  };

  return (
    <header className={`glass-nav${onHero ? ' glass-nav--hero' : ''}`}>
      <a className="glass-nav__brand" href="#" aria-label="Smriti home">
        <img src="/assets/blue_logo_png.png" alt="Smriti Logo" />
        <span>Smriti</span>
      </a>
      <nav aria-label="Primary navigation" className="glass-nav__links">
        {['Features', 'Pricing', 'FAQs'].map(link => <a key={link} href={`#${link.toLowerCase()}`}>{link}</a>)}
      </nav>
      <button
        onClick={toggleTheme}
        title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} Mode`}
        style={{
          background: 'rgba(255, 255, 255, 0.22)',
          border: '1px solid rgba(255, 255, 255, 0.35)',
          borderRadius: '9999px',
          padding: '6px 14px',
          color: 'inherit',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          fontSize: '12px',
          fontWeight: 600,
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          transition: 'all 0.2s ease',
        }}
      >
        {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
        <span>{theme === 'light' ? 'Dark' : 'Light'}</span>
      </button>
      <button
        className="glass-nav__menu-btn"
        onClick={() => setMenuOpen(o => !o)}
        aria-label={menuOpen ? 'Close menu' : 'Open menu'}
        aria-expanded={menuOpen}
        style={{
          background: 'transparent',
          border: 'none',
          cursor: 'pointer',
          color: 'inherit',
          display: 'none',
          alignItems: 'center',
          padding: 6,
        }}
      >
        {menuOpen ? <X size={20} /> : <Menu size={20} />}
      </button>
      {menuOpen && (
        <nav aria-label="Mobile navigation" className="glass-nav__menu">
          {['Features', 'Pricing', 'FAQs'].map(link => (
            <a key={link} href={`#${link.toLowerCase()}`} onClick={() => setMenuOpen(false)}>{link}</a>
          ))}
        </nav>
      )}
    </header>
  );
};
