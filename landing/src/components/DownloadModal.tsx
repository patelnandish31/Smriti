import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Sparkles, Star, X } from 'lucide-react';
import { getCountdown, LAUNCH_AT } from '../launch';

const WAITLIST_EMAIL = 'mrprathamesh085@gmail.com';

export const DownloadModal = ({ onClose }: { onClose: () => void }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const [remaining, setRemaining] = useState(() => getCountdown(Date.now()));

  useEffect(() => {
    const previouslyFocused = document.activeElement;
    dialog.current?.showModal();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setInterval(() => setRemaining(getCountdown(Date.now())), 1000);
    return () => {
      window.clearInterval(timer);
      document.body.style.overflow = prev;
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className="launch-modal"
      aria-labelledby="launch-title"
      aria-describedby="launch-description"
      onCancel={onClose}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="launch-modal__card">
        <button type="button" className="launch-modal__close" onClick={onClose} aria-label="Close launch countdown">
          <X size={20} />
        </button>
        <div className="launch-modal__badge"><span /> THE COUNTDOWN IS ON</div>
        <div className="launch-modal__icon" aria-hidden="true"><Sparkles size={28} /></div>
        <h2 id="launch-title">Your AI’s next<br /><span>chapter starts here.</span></h2>
        <p id="launch-description" className="launch-modal__description">
          We’re putting the final touches on Smriti for Windows.
          Join the waitlist and be first to hear when it’s ready.
        </p>
        {remaining.total > 0 ? (
          <>
            <div className="launch-countdown" role="timer" aria-label="Time until the planned launch">
              {(['days', 'hours', 'minutes', 'seconds'] as const).map(unit => (
                <div key={unit} className="launch-countdown__unit">
                  <strong>{String(remaining[unit]).padStart(2, '0')}</strong>
                  <span>{unit}</span>
                </div>
              ))}
            </div>
            <p className="launch-modal__date">Planned launch · <time dateTime={LAUNCH_AT}>October 14, 2026 · 6 PM IST</time></p>
          </>
        ) : (
          <p className="launch-modal__ready" role="status">The countdown is complete. Stay tuned for the release!</p>
        )}
        <form className="launch-waitlist" action={`https://formsubmit.co/${WAITLIST_EMAIL}`} method="POST">
          <input type="hidden" name="_subject" value="New Smriti launch waitlist signup" />
          <input type="hidden" name="_template" value="table" />
          <input type="text" name="_honey" tabIndex={-1} autoComplete="off" className="launch-waitlist__honeypot" aria-hidden="true" />
          <label htmlFor="waitlist-email">Be there from day one.</label>
          <input id="waitlist-email" name="email" type="email" placeholder="Your email address" autoComplete="email" required maxLength={254} aria-describedby="waitlist-note" />
          <button type="submit">Join the waitlist <ArrowRight size={18} aria-hidden="true" /></button>
          <p id="waitlist-note">Just launch news. No spam. Signup handled by FormSubmit.</p>
        </form>
        <a className="launch-modal__github" href="https://github.com/Prathamesh603/Smriti" target="_blank" rel="noreferrer">
          <Star size={14} aria-hidden="true" /> Follow the build on GitHub <ArrowRight size={14} aria-hidden="true" />
        </a>
      </div>
    </dialog>
  );
};
